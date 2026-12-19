import type { Express, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { getRbacSitemapData } from './serverRbac.ts';

interface FirebaseSitemapConfig {
  projectId: string;
  firestoreDatabaseId: string;
  apiKey?: string;
}

interface SitemapProductEntry {
  id: string;
  name: string;
  category: string;
  updatedAt: string;
}

interface SitemapBlogEntry {
  id: string;
  title: string;
  slug: string;
  updatedAt: string;
}

interface UrlEntry {
  loc: string;
  lastmod: string;
  changefreq: string;
  priority: string;
}

const DEFAULT_PUBLIC_ORIGIN = 'https://sahajcapitalautomobile.com';
const FIRESTORE_FETCH_TIMEOUT_MS = 5000;
const MAX_FIRESTORE_PAGES = 25;

const PRIVATE_DISALLOW_PATHS = [
  '/admin',
  '/admin/',
  '/login',
  '/signup',
  '/cart',
  '/checkout',
  '/api/',
];

const PUBLIC_STATIC_PAGES = [
  { path: '/', changefreq: 'daily', priority: '1.0' },
  { path: '/shop', changefreq: 'daily', priority: '0.95' },
  { path: '/track-order', changefreq: 'weekly', priority: '0.8' },
  { path: '/about', changefreq: 'monthly', priority: '0.8' },
  { path: '/why-us', changefreq: 'monthly', priority: '0.75' },
  { path: '/team', changefreq: 'monthly', priority: '0.7' },
  { path: '/returns', changefreq: 'monthly', priority: '0.75' },
  { path: '/blog', changefreq: 'weekly', priority: '0.8' },
  { path: '/contact', changefreq: 'monthly', priority: '0.75' },
  { path: '/shipping-policy', changefreq: 'monthly', priority: '0.65' },
  { path: '/return-policy', changefreq: 'monthly', priority: '0.65' },
  { path: '/privacy-policy', changefreq: 'monthly', priority: '0.6' },
];

function slugify(input: string): string {
  return String(input || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 100)
    .replace(/-+$/, '');
}

function buildProductSlug(id: string, name: string): string {
  const nameSlug = slugify(name);
  const idSlug = slugify(id);
  if (!nameSlug) return idSlug || 'spare-part';
  if (!idSlug) return nameSlug;
  if (nameSlug === idSlug || nameSlug.endsWith(`-${idSlug}`)) {
    return nameSlug;
  }
  return `${nameSlug}-${idSlug}`;
}

function formatIsoDate(value: unknown, fallbackDate: string): string {
  if (!value) return fallbackDate;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      return trimmed;
    }
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString().slice(0, 10);
    }
  }
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  return fallbackDate;
}

function maxIsoDate(dates: Array<string | undefined | null>, fallbackDate: string): string {
  let best = '';
  for (const raw of dates) {
    if (!raw) continue;
    const formatted = formatIsoDate(raw, '');
    if (formatted && formatted > best) {
      best = formatted;
    }
  }
  return best || fallbackDate;
}

function escapeXml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function isProductActiveForSitemap(d: Record<string, unknown>): boolean {
  if (!d) return false;
  if (d.isTestProduct === true) return false;
  if (d.deleted === true) return false;
  if (d.isDraft === true || d.draft === true) return false;
  if (d.isActive === false || d.active === false) return false;
  const status = typeof d.status === 'string' ? d.status.trim().toLowerCase() : '';
  if (['draft', 'inactive', 'archived', 'disabled', 'hidden'].includes(status)) {
    return false;
  }
  const id = String(d.id || '').trim();
  const name = String(d.name || '').trim();
  return Boolean(id && name);
}

function isBlogActiveForSitemap(d: Record<string, unknown>): boolean {
  if (!d) return false;
  if (d.deleted === true || d.isDraft === true || d.draft === true || d.isActive === false) {
    return false;
  }
  const status = typeof d.status === 'string' ? d.status.trim().toLowerCase() : '';
  if (['draft', 'inactive', 'archived', 'disabled', 'hidden'].includes(status)) {
    return false;
  }
  const id = String(d.id || '').trim();
  const slug = String(d.slug || '').trim();
  const title = String(d.title || '').trim();
  return Boolean(id || slug || title);
}

function resolveRequestOrigin(req: Request): string {
  const forwardedHostRaw = req.headers['x-forwarded-host'];
  const rawHost = String(
    Array.isArray(forwardedHostRaw) ? forwardedHostRaw[0] : forwardedHostRaw || req.headers.host || ''
  )
    .split(',')[0]
    .trim();

  const sanitizedHost = /^[a-zA-Z0-9.-]+(:\d{1,5})?$/.test(rawHost) ? rawHost : '';
  if (sanitizedHost) {
    const isLocal =
      sanitizedHost.startsWith('localhost') || sanitizedHost.startsWith('127.0.0.1');
    const forwardedProtoRaw = req.headers['x-forwarded-proto'];
    const rawProto = String(
      Array.isArray(forwardedProtoRaw)
        ? forwardedProtoRaw[0]
        : forwardedProtoRaw || req.protocol || (isLocal ? 'http' : 'https')
    )
      .split(',')[0]
      .trim()
      .toLowerCase();
    const proto = isLocal ? (rawProto === 'https' ? 'https' : 'http') : 'https';
    return `${proto}://${sanitizedHost}`;
  }

  const envUrl = (process.env.APP_URL || process.env.SITE_URL || '').trim().replace(/\/+$/, '');
  if (/^https?:\/\/[a-zA-Z0-9.-]+(:\d{1,5})?$/i.test(envUrl)) {
    return envUrl;
  }

  return DEFAULT_PUBLIC_ORIGIN;
}

function decodeFirestoreValue(val: unknown): unknown {
  if (!val || typeof val !== 'object') return undefined;
  const v = val as Record<string, unknown>;
  if ('stringValue' in v) return v.stringValue;
  if ('booleanValue' in v) return Boolean(v.booleanValue);
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('timestampValue' in v) return v.timestampValue;
  if ('nullValue' in v) return null;
  if ('arrayValue' in v) {
    const arrObj = v.arrayValue as { values?: unknown[] } | undefined;
    const values = Array.isArray(arrObj?.values) ? arrObj.values : [];
    return values.map(decodeFirestoreValue);
  }
  if ('mapValue' in v) {
    const mapObj = v.mapValue as { fields?: Record<string, unknown> } | undefined;
    const fields = mapObj?.fields || {};
    const out: Record<string, unknown> = {};
    for (const [k, fv] of Object.entries(fields)) {
      out[k] = decodeFirestoreValue(fv);
    }
    return out;
  }
  return undefined;
}

function decodeFirestoreDoc(docObj: Record<string, unknown>) {
  const docName = String(docObj?.name || '');
  const docId = docName.split('/').pop() || '';
  const fields = (docObj?.fields as Record<string, unknown> | undefined) || {};
  const data: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(fields)) {
    data[k] = decodeFirestoreValue(v);
  }
  return {
    id: String(data.id || docId),
    docId,
    updateTime: String(docObj?.updateTime || ''),
    createTime: String(docObj?.createTime || ''),
    data,
  };
}

async function fetchJsonWithTimeout(url: string, options: RequestInit = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FIRESTORE_FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: options.method || 'GET',
      headers: {
        Accept: 'application/json',
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: options.body,
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} ${res.statusText}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function fetchFirestoreCollection(
  baseUrl: string,
  apiKey: string,
  collectionName: string,
  pageSize = 300
) {
  const allDocs: ReturnType<typeof decodeFirestoreDoc>[] = [];
  let lastDocName = '';

  const params = new URLSearchParams();
  if (apiKey) params.set('key', apiKey);
  const queryUrl = `${baseUrl}:runQuery?${params.toString()}`;

  for (let page = 0; page < MAX_FIRESTORE_PAGES; page += 1) {
    const structuredQuery: Record<string, unknown> = {
      from: [{ collectionId: collectionName }],
      orderBy: [{ field: { fieldPath: '__name__' }, direction: 'ASCENDING' }],
      limit: pageSize,
    };

    if (lastDocName) {
      structuredQuery.startAt = {
        values: [{ referenceValue: lastDocName }],
        before: false,
      };
    }

    const rows = (await fetchJsonWithTimeout(queryUrl, {
      method: 'POST',
      body: JSON.stringify({ structuredQuery }),
    })) as Array<{ document?: Record<string, unknown> }>;

    const docs = Array.isArray(rows)
      ? rows.filter((row) => row && row.document).map((row) => row.document!)
      : [];

    for (const d of docs) {
      allDocs.push(decodeFirestoreDoc(d));
    }

    if (docs.length < pageSize) {
      break;
    }

    const nextCursor = String(docs[docs.length - 1]?.name || '');
    if (!nextCursor || nextCursor === lastDocName) {
      break;
    }
    lastDocName = nextCursor;
  }

  return allDocs;
}

async function fetchFirestoreDocument(baseUrl: string, apiKey: string, docPath: string) {
  const params = new URLSearchParams();
  if (apiKey) params.set('key', apiKey);
  const url = `${baseUrl}/${docPath}?${params.toString()}`;
  const json = (await fetchJsonWithTimeout(url)) as Record<string, unknown>;
  return decodeFirestoreDoc(json);
}

function loadLocalFallbackData() {
  const categories: string[] = [];
  const products: SitemapProductEntry[] = [];
  const blogs: SitemapBlogEntry[] = [];

  try {
    const productsSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src', 'data', 'initialProducts.ts'),
      'utf8'
    );

    const catBlockMatch = productsSrc.match(
      /export\s+const\s+INITIAL_CATEGORIES[^=]*=\s*\[([\s\S]*?)\];/
    );
    if (catBlockMatch) {
      for (const m of catBlockMatch[1].matchAll(/['"]([^'"]+)['"]/g)) {
        const val = m[1].trim();
        if (val) categories.push(val);
      }
    }

    const prodSectionMatch = productsSrc.match(
      /export\s+const\s+INITIAL_PRODUCTS[^=]*=\s*\[([\s\S]*?)\n\];/
    );
    if (prodSectionMatch) {
      const entryRegex =
        /\{\s*id:\s*["']([^"']+)["'][\s\S]*?name:\s*["']([^"']+)["'][\s\S]*?category:\s*["']([^"']+)["'][\s\S]*?createdAt:\s*["']([^"']+)["'][\s\S]*?\}/g;
      for (const m of prodSectionMatch[1].matchAll(entryRegex)) {
        const rawChunk = m[0];
        if (/isTestProduct\s*:\s*true/.test(rawChunk)) continue;
        products.push({
          id: m[1],
          name: m[2],
          category: m[3],
          updatedAt: m[4],
        });
      }
    }
  } catch {
    // Ignore missing local fallback
  }

  try {
    const contentSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src', 'data', 'storeContent.ts'),
      'utf8'
    );
    const blogSectionMatch = contentSrc.match(
      /export\s+const\s+INITIAL_BLOG_POSTS[^=]*=\s*\[([\s\S]*?)\n\];/
    );
    if (blogSectionMatch) {
      const blogRegex =
        /id:\s*['"]([^'"]+)['"][\s\S]*?title:\s*['"]([^'"]+)['"][\s\S]*?slug:\s*['"]([^'"]+)['"][\s\S]*?publishedDate:\s*['"]([^'"]+)['"]/g;
      for (const m of blogSectionMatch[1].matchAll(blogRegex)) {
        blogs.push({
          id: m[1],
          title: m[2],
          slug: m[3],
          updatedAt: m[4],
        });
      }
    }
  } catch {
    // Ignore missing local fallback
  }

  return { categories, products, blogs };
}

function mergeUniqueCategories(primaryList: string[], productList: SitemapProductEntry[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  const add = (raw: unknown) => {
    const name = String(raw || '').trim();
    if (!name || name.toLowerCase() === 'all') return;
    const key = name.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    result.push(name);
  };

  for (const cat of primaryList) add(cat);
  for (const p of productList) add(p.category);
  return result;
}

async function collectLiveSitemapCatalog(firebaseConfig: FirebaseSitemapConfig | null) {
  const today = new Date().toISOString().slice(0, 10);
  const rbacData = getRbacSitemapData();
  const fallback = loadLocalFallbackData();

  let products: SitemapProductEntry[] = [];
  let baseCategories: string[] = [];
  let blogs: SitemapBlogEntry[] = [];
  let settingsUpdatedAt = '';
  let firestoreReachable = false;

  if (firebaseConfig) {
    const baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      firebaseConfig.projectId
    )}/databases/${encodeURIComponent(firebaseConfig.firestoreDatabaseId)}/documents`;
    const apiKey = firebaseConfig.apiKey || '';

    const [productDocsRes, settingsDocRes, blogDocsRes] = await Promise.allSettled([
      fetchFirestoreCollection(baseUrl, apiKey, 'products', 300),
      fetchFirestoreDocument(baseUrl, apiKey, 'settings/store'),
      fetchFirestoreCollection(baseUrl, apiKey, 'blogs', 100),
    ]);

    if (productDocsRes.status === 'fulfilled') {
      firestoreReachable = true;
      for (const doc of productDocsRes.value) {
        const d: Record<string, unknown> = { ...(doc.data || {}), id: doc.id || doc.docId };
        if (!isProductActiveForSitemap(d)) continue;
        products.push({
          id: String(d.id).trim(),
          name: String(d.name).trim(),
          category: String(d.category || '').trim(),
          updatedAt: String(
            d.updatedAt || doc.updateTime || d.createdAt || doc.createTime || today
          ),
        });
      }
    }

    if (settingsDocRes.status === 'fulfilled') {
      const sd = settingsDocRes.value?.data || {};
      settingsUpdatedAt = String(
        sd.updatedAt || settingsDocRes.value?.updateTime || ''
      );
      if (Array.isArray(sd.categories)) {
        baseCategories = sd.categories.map((c) => String(c || '').trim()).filter(Boolean);
      }
    }

    if (blogDocsRes.status === 'fulfilled') {
      for (const doc of blogDocsRes.value) {
        const d: Record<string, unknown> = { ...(doc.data || {}), id: doc.id || doc.docId };
        if (!isBlogActiveForSitemap(d)) continue;
        const title = String(d.title || '').trim();
        const slug = String(d.slug || '').trim() || slugify(title || String(d.id));
        blogs.push({
          id: String(d.id || slug),
          title,
          slug,
          updatedAt: String(
            d.updatedAt || doc.updateTime || d.publishedDate || d.createdAt || doc.createTime || today
          ),
        });
      }
    }
  }

  // Fallback to server RBAC snapshot / local catalog only when Firestore is unavailable or empty
  if (!firestoreReachable) {
    const snap = rbacData.workspaceSnapshot;
    const snapProducts = Array.isArray(snap?.products)
      ? snap.products
          .filter(isProductActiveForSitemap)
          .map((p) => ({
            id: String(p.id).trim(),
            name: String(p.name).trim(),
            category: String(p.category || '').trim(),
            updatedAt: String(p.updatedAt || p.createdAt || snap.updatedAt || today),
          }))
      : [];

    products = snapProducts.length > 0 ? snapProducts : fallback.products;
    if (baseCategories.length === 0) {
      baseCategories =
        Array.isArray(snap?.categories) && snap.categories.length > 0
          ? snap.categories.map((c) => String(c || '').trim()).filter(Boolean)
          : fallback.categories;
    }
    if (!settingsUpdatedAt && snap?.updatedAt) {
      settingsUpdatedAt = snap.updatedAt;
    }
  } else if (products.length === 0 && rbacData.workspaceSnapshot.products.length === 0) {
    // Only use local products if Firestore has zero products AND no live snapshot was synced yet
    // If Super Admin intentionally cleared Firestore after syncing, keep empty rather than resurrecting deleted items
    if (fallback.products.length > 0 && !rbacData.workspaceSnapshot.updatedAt) {
      products = fallback.products;
    }
  }

  // Always overlay unacknowledged pending Executive product additions so newly created items appear immediately
  const seenProductIds = new Set(products.map((p) => p.id));
  for (const pendingProd of rbacData.pendingExecutiveProducts) {
    if (!isProductActiveForSitemap(pendingProd)) continue;
    const id = String(pendingProd.id || '').trim();
    if (!id || seenProductIds.has(id)) continue;
    seenProductIds.add(id);
    products.push({
      id,
      name: String(pendingProd.name).trim(),
      category: String(pendingProd.category || '').trim(),
      updatedAt: String(pendingProd.updatedAt || pendingProd.createdAt || today),
    });
  }

  if (blogs.length === 0) {
    const snapBlogs = Array.isArray(rbacData.workspaceSnapshot?.blogs)
      ? rbacData.workspaceSnapshot.blogs
          .filter(isBlogActiveForSitemap)
          .map((b) => {
            const title = String(b.title || '').trim();
            const slug = String(b.slug || '').trim() || slugify(title || String(b.id));
            return {
              id: String(b.id || slug),
              title,
              slug,
              updatedAt: String(b.updatedAt || b.publishedDate || b.createdAt || today),
            };
          })
      : [];
    blogs = snapBlogs.length > 0 ? snapBlogs : fallback.blogs;
  }

  if (baseCategories.length === 0) {
    baseCategories =
      Array.isArray(rbacData.workspaceSnapshot?.categories) &&
      rbacData.workspaceSnapshot.categories.length > 0
        ? rbacData.workspaceSnapshot.categories
        : fallback.categories;
  }

  const categories = mergeUniqueCategories(baseCategories, products);
  return {
    today,
    settingsUpdatedAt,
    categories,
    products,
    blogs,
  };
}

function buildDynamicSitemapXml(
  origin: string,
  catalog: Awaited<ReturnType<typeof collectLiveSitemapCatalog>>
): string {
  const { today, settingsUpdatedAt, categories, products, blogs } = catalog;
  const entries: UrlEntry[] = [];
  const seenLocs = new Set<string>();

  const latestProductDate = maxIsoDate(
    products.map((p) => p.updatedAt),
    ''
  );
  const latestBlogDate = maxIsoDate(
    blogs.map((b) => b.updatedAt),
    ''
  );
  const settingsDate = formatIsoDate(settingsUpdatedAt, today);
  const siteFreshDate = maxIsoDate([latestProductDate, latestBlogDate, settingsDate], today);

  const isExcludedPrivatePath = (cleanPath: string): boolean => {
    const lower = cleanPath.toLowerCase();
    return (
      lower === '/admin' ||
      lower.startsWith('/admin/') ||
      lower === '/login' ||
      lower === '/signup' ||
      lower === '/cart' ||
      lower === '/checkout' ||
      lower.startsWith('/api/')
    );
  };

  const addEntry = (pathname: string, lastmod: string, changefreq: string, priority: string) => {
    const cleanPath = pathname === '/' ? '/' : `/${pathname.replace(/^\/+/, '')}`;
    if (isExcludedPrivatePath(cleanPath)) return;
    const loc = `${origin}${cleanPath}`;
    if (seenLocs.has(loc)) return;
    seenLocs.add(loc);
    entries.push({
      loc,
      lastmod: formatIsoDate(lastmod, today),
      changefreq,
      priority,
    });
  };

  // 1. Homepage & Public Pages
  for (const page of PUBLIC_STATIC_PAGES) {
    let lastmod = settingsDate;
    if (page.path === '/' || page.path === '/shop') {
      lastmod = siteFreshDate;
    } else if (page.path === '/blog') {
      lastmod = latestBlogDate || settingsDate;
    }
    addEntry(page.path, lastmod, page.changefreq, page.priority);
  }

  // 2. Category Pages (lastmod reflects latest active product inside each category)
  const categoryLastmodMap = new Map<string, string>();
  for (const p of products) {
    const catSlug = slugify(p.category);
    if (!catSlug) continue;
    const d = formatIsoDate(p.updatedAt, today);
    const prev = categoryLastmodMap.get(catSlug) || '';
    if (d > prev) categoryLastmodMap.set(catSlug, d);
  }

  const sortedCategories = [...categories].sort((a, b) => a.localeCompare(b));
  for (const category of sortedCategories) {
    const catSlug = slugify(category);
    if (!catSlug) continue;
    addEntry(
      `/category/${catSlug}`,
      categoryLastmodMap.get(catSlug) || settingsDate,
      'daily',
      '0.85'
    );
  }

  // 3. Active Product Listings
  const sortedProducts = [...products].sort((a, b) =>
    String(a.name || '').localeCompare(String(b.name || ''))
  );
  for (const product of sortedProducts) {
    const prodSlug = buildProductSlug(product.id, product.name);
    if (!prodSlug) continue;
    addEntry(`/product/${prodSlug}`, product.updatedAt, 'weekly', '0.8');
  }

  // 4. Published Auto Care Blog Posts
  const sortedBlogs = [...blogs].sort((a, b) =>
    String(a.slug || a.title || '').localeCompare(String(b.slug || b.title || ''))
  );
  for (const blog of sortedBlogs) {
    const blogSlug = slugify(blog.slug || blog.title || blog.id);
    if (!blogSlug) continue;
    addEntry(`/blog/${blogSlug}`, blog.updatedAt, 'monthly', '0.7');
  }

  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ];

  for (const entry of entries) {
    lines.push('  <url>');
    lines.push(`    <loc>${escapeXml(entry.loc)}</loc>`);
    lines.push(`    <lastmod>${escapeXml(entry.lastmod)}</lastmod>`);
    lines.push(`    <changefreq>${escapeXml(entry.changefreq)}</changefreq>`);
    lines.push(`    <priority>${escapeXml(entry.priority)}</priority>`);
    lines.push('  </url>');
  }

  lines.push('</urlset>', '');
  return lines.join('\n');
}

export function registerSeoSitemapRoutes(
  app: Express,
  firebaseConfig: FirebaseSitemapConfig | null
): void {
  app.get('/robots.txt', (req: Request, res: Response) => {
    const origin = resolveRequestOrigin(req);
    const lines = [
      'User-agent: *',
      'Allow: /',
      ...PRIVATE_DISALLOW_PATHS.map((p) => `Disallow: ${p}`),
      '',
      `Sitemap: ${origin}/sitemap.xml`,
      '',
    ];
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, must-revalidate');
    res.send(lines.join('\n'));
  });

  app.get('/sitemap.xml', async (req: Request, res: Response) => {
    try {
      const origin = resolveRequestOrigin(req);
      const catalog = await collectLiveSitemapCatalog(firebaseConfig);
      const xml = buildDynamicSitemapXml(origin, catalog);
      res.setHeader('Content-Type', 'application/xml; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.send(xml);
    } catch (err) {
      console.error('[sitemap] Failed to generate dynamic sitemap:', err);
      const origin = resolveRequestOrigin(req);
      const today = new Date().toISOString().slice(0, 10);
      const fallbackXml = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        '  <url>',
        `    <loc>${escapeXml(`${origin}/`)}</loc>`,
        `    <lastmod>${today}</lastmod>`,
        '    <changefreq>daily</changefreq>',
        '    <priority>1.0</priority>',
        '  </url>',
        '</urlset>',
        '',
      ].join('\n');
      res.setHeader('Content-Type', 'application/xml; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.send(fallbackXml);
    }
  });
}
