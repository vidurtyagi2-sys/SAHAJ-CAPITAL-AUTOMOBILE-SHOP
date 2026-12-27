#!/usr/bin/env node
/**
 * Build-time Sitemap Generator for SAHAJ CAPITAL AUTOMOBILE
 *
 * Runs automatically before `vite build` via `npm run build`.
 * - Fetches all active products, categories, and blog posts from Firestore REST API
 *   (paginated so zero documents are missed).
 * - Gracefully falls back to local catalog data files (`src/data/initialProducts.ts`
 *   and `src/data/storeContent.ts`) if Firestore is unreachable at build time.
 * - Excludes internal test products (`isTestProduct: true`) from search engine indexing.
 * - Writes a clean, standards-compliant `public/sitemap.xml` copied into `dist/sitemap.xml`.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const SITE_ORIGIN = 'https://sahajcapitalautomobile.com';
const OUTPUT_SITEMAP_PATH = path.join(ROOT_DIR, 'public', 'sitemap.xml');
const FIREBASE_CONFIG_PATH = path.join(ROOT_DIR, 'firebase-applet-config.json');
const LOCAL_PRODUCTS_PATH = path.join(ROOT_DIR, 'src', 'data', 'initialProducts.ts');
const LOCAL_CONTENT_PATH = path.join(ROOT_DIR, 'src', 'data', 'storeContent.ts');

const FETCH_TIMEOUT_MS = 10000;
const MAX_FIRESTORE_PAGES = 25;

/**
 * Deterministic SEO slug generator (kept identical to `src/utils/seoRoutes.ts`).
 */
export function slugify(input) {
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

export function buildProductSlug(id, name) {
  const nameSlug = slugify(name);
  const idSlug = slugify(id);
  if (!nameSlug) return idSlug || 'spare-part';
  if (!idSlug) return nameSlug;
  if (nameSlug === idSlug || nameSlug.endsWith(`-${idSlug}`)) {
    return nameSlug;
  }
  return `${nameSlug}-${idSlug}`;
}

function formatIsoDate(value, fallbackDate) {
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
  return fallbackDate;
}

function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Decode a Firestore REST API typed value object into plain JS values.
 */
function decodeFirestoreValue(val) {
  if (!val || typeof val !== 'object') return undefined;
  if ('stringValue' in val) return val.stringValue;
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('timestampValue' in val) return val.timestampValue;
  if ('nullValue' in val) return null;
  if ('arrayValue' in val) {
    const values = Array.isArray(val.arrayValue?.values) ? val.arrayValue.values : [];
    return values.map(decodeFirestoreValue);
  }
  if ('mapValue' in val) {
    const fields = val.mapValue?.fields || {};
    const out = {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = decodeFirestoreValue(v);
    }
    return out;
  }
  return undefined;
}

function decodeFirestoreDoc(docObj) {
  const docName = String(docObj?.name || '');
  const docId = docName.split('/').pop() || '';
  const fields = docObj?.fields || {};
  const data = {};
  for (const [k, v] of Object.entries(fields)) {
    data[k] = decodeFirestoreValue(v);
  }
  return {
    id: data.id || docId,
    docId,
    updateTime: docObj?.updateTime || '',
    createTime: docObj?.createTime || '',
    data,
  };
}

async function fetchJsonWithTimeout(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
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

function loadFirebaseConfig() {
  try {
    const raw = fs.readFileSync(FIREBASE_CONFIG_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed?.projectId || !parsed?.firestoreDatabaseId) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

async function fetchFirestoreCollection(baseUrl, apiKey, collectionName, pageSize = 500) {
  const allDocs = [];
  let lastDocName = '';

  const params = new URLSearchParams();
  if (apiKey) params.set('key', apiKey);
  const queryUrl = `${baseUrl}:runQuery?${params.toString()}`;

  for (let page = 0; page < MAX_FIRESTORE_PAGES; page += 1) {
    const structuredQuery = {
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

    const rows = await fetchJsonWithTimeout(queryUrl, {
      method: 'POST',
      body: JSON.stringify({ structuredQuery }),
    });

    const docs = Array.isArray(rows)
      ? rows.filter((row) => row && row.document).map((row) => row.document)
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

async function fetchFirestoreDocument(baseUrl, apiKey, docPath) {
  const params = new URLSearchParams();
  if (apiKey) params.set('key', apiKey);
  const url = `${baseUrl}/${docPath}?${params.toString()}`;
  const json = await fetchJsonWithTimeout(url);
  return decodeFirestoreDoc(json);
}

/**
 * Fallback parser for local TypeScript catalog files when Firestore is unavailable.
 */
function loadLocalFallbackData() {
  const categories = [];
  const products = [];
  const blogs = [];

  try {
    const productsSrc = fs.readFileSync(LOCAL_PRODUCTS_PATH, 'utf8');

    const catBlockMatch = productsSrc.match(/export\s+const\s+INITIAL_CATEGORIES[^=]*=\s*\[([\s\S]*?)\];/);
    if (catBlockMatch) {
      const catMatches = catBlockMatch[1].matchAll(/['"]([^'"]+)['"]/g);
      for (const m of catMatches) {
        const val = m[1].trim();
        if (val) categories.push(val);
      }
    }

    const prodSectionMatch = productsSrc.match(
      /export\s+const\s+INITIAL_PRODUCTS[^=]*=\s*\[([\s\S]*?)\n\];/
    );
    if (prodSectionMatch) {
      const block = prodSectionMatch[1];
      const entryRegex =
        /\{\s*id:\s*["']([^"']+)["'][\s\S]*?name:\s*["']([^"']+)["'][\s\S]*?category:\s*["']([^"']+)["'][\s\S]*?createdAt:\s*["']([^"']+)["'][\s\S]*?\}/g;
      for (const m of block.matchAll(entryRegex)) {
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
  } catch (err) {
    console.warn('[sitemap] Warning: Could not read local initialProducts.ts:', err?.message || err);
  }

  try {
    const contentSrc = fs.readFileSync(LOCAL_CONTENT_PATH, 'utf8');
    const blogSectionMatch = contentSrc.match(
      /export\s+const\s+INITIAL_BLOG_POSTS[^=]*=\s*\[([\s\S]*?)\n\];/
    );
    if (blogSectionMatch) {
      const block = blogSectionMatch[1];
      const blogRegex =
        /id:\s*['"]([^'"]+)['"][\s\S]*?title:\s*['"]([^'"]+)['"][\s\S]*?slug:\s*['"]([^'"]+)['"][\s\S]*?publishedDate:\s*['"]([^'"]+)['"]/g;
      for (const m of block.matchAll(blogRegex)) {
        blogs.push({
          id: m[1],
          title: m[2],
          slug: m[3],
          updatedAt: m[4],
        });
      }
    }
  } catch (err) {
    console.warn('[sitemap] Warning: Could not read local storeContent.ts:', err?.message || err);
  }

  return { categories, products, blogs };
}

function mergeUniqueCategories(primaryList, productList) {
  const seen = new Set();
  const result = [];

  const add = (raw) => {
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

async function collectCatalogData() {
  const fallback = loadLocalFallbackData();
  const config = loadFirebaseConfig();

  if (!config) {
    return {
      source: 'local-fallback',
      categories: mergeUniqueCategories(fallback.categories, fallback.products),
      products: fallback.products,
      blogs: fallback.blogs,
    };
  }

  const baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    config.projectId
  )}/databases/${encodeURIComponent(config.firestoreDatabaseId)}/documents`;
  const apiKey = config.apiKey || '';

  try {
    const [productDocsRes, settingsDocRes, blogDocsRes] = await Promise.allSettled([
      fetchFirestoreCollection(baseUrl, apiKey, 'products', 300),
      fetchFirestoreDocument(baseUrl, apiKey, 'settings/store'),
      fetchFirestoreCollection(baseUrl, apiKey, 'blogs', 100),
    ]);

    const firestoreProducts = [];
    if (productDocsRes.status === 'fulfilled') {
      for (const doc of productDocsRes.value) {
        const d = doc.data || {};
        const status = typeof d.status === 'string' ? d.status.trim().toLowerCase() : '';
        // Exclude internal test, inactive, deleted, or draft products from public SEO sitemap
        if (
          d.isTestProduct === true ||
          d.deleted === true ||
          d.isDeleted === true ||
          d.isDraft === true ||
          d.draft === true ||
          d.isActive === false ||
          d.active === false ||
          ['draft', 'inactive', 'archived', 'disabled', 'hidden'].includes(status)
        ) {
          continue;
        }
        const id = String(doc.id || doc.docId || '').trim();
        const name = String(d.name || '').trim();
        if (!id || !name) continue;
        firestoreProducts.push({
          id,
          name,
          category: String(d.category || '').trim(),
          updatedAt: d.updatedAt || doc.updateTime || d.createdAt || doc.createTime || '',
        });
      }
    }

    let firestoreCategories = [];
    if (settingsDocRes.status === 'fulfilled') {
      const cats = settingsDocRes.value?.data?.categories;
      if (Array.isArray(cats)) {
        firestoreCategories = cats.map((c) => String(c || '').trim()).filter(Boolean);
      }
    }

    const firestoreBlogs = [];
    if (blogDocsRes.status === 'fulfilled') {
      for (const doc of blogDocsRes.value) {
        const d = doc.data || {};
        const blogStatus = typeof d.status === 'string' ? d.status.trim().toLowerCase() : '';
        if (
          d.deleted === true ||
          d.isDeleted === true ||
          d.isDraft === true ||
          d.draft === true ||
          d.isActive === false ||
          ['draft', 'inactive', 'archived', 'disabled', 'hidden'].includes(blogStatus)
        ) {
          continue;
        }
        const id = String(doc.id || doc.docId || '').trim();
        const slug = String(d.slug || '').trim();
        const title = String(d.title || '').trim();
        if (!id && !slug && !title) continue;
        firestoreBlogs.push({
          id,
          title,
          slug: slug || slugify(title || id),
          updatedAt: d.updatedAt || doc.updateTime || d.publishedDate || d.createdAt || doc.createTime || '',
        });
      }
    }

    const hasLiveProducts = firestoreProducts.length > 0;
    const products = hasLiveProducts ? firestoreProducts : fallback.products;
    const baseCategories =
      firestoreCategories.length > 0 ? firestoreCategories : fallback.categories;
    const categories = mergeUniqueCategories(baseCategories, products);
    const blogs = firestoreBlogs.length > 0 ? firestoreBlogs : fallback.blogs;

    return {
      source: hasLiveProducts || firestoreCategories.length > 0 ? 'firestore' : 'local-fallback',
      categories,
      products,
      blogs,
    };
  } catch (err) {
    console.warn(
      '[sitemap] Firestore unavailable at build time, using local catalog fallback:',
      err?.message || err
    );
    return {
      source: 'local-fallback',
      categories: mergeUniqueCategories(fallback.categories, fallback.products),
      products: fallback.products,
      blogs: fallback.blogs,
    };
  }
}

function buildSitemapXml({ categories, products, blogs, today }) {
  const entries = [];
  const seenLocs = new Set();

  const addEntry = (pathname, lastmod, changefreq, priority) => {
    const cleanPath = pathname === '/' ? '/' : `/${pathname.replace(/^\/+/, '')}`;
    const loc = `${SITE_ORIGIN}${cleanPath}`;
    if (seenLocs.has(loc)) return;
    seenLocs.add(loc);
    entries.push({
      loc,
      lastmod: formatIsoDate(lastmod, today),
      changefreq,
      priority,
    });
  };

  // 1. Homepage & Core Static Pages
  const staticPages = [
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

  for (const page of staticPages) {
    addEntry(page.path, today, page.changefreq, page.priority);
  }

  // 2. Every Category URL
  const categoryLastmodMap = new Map();
  for (const product of products) {
    const cSlug = slugify(product.category);
    if (!cSlug) continue;
    const d = formatIsoDate(product.updatedAt, today);
    const prev = categoryLastmodMap.get(cSlug) || '';
    if (d > prev) categoryLastmodMap.set(cSlug, d);
  }
  const sortedCategories = [...categories].sort((a, b) => a.localeCompare(b));
  for (const category of sortedCategories) {
    const catSlug = slugify(category);
    if (!catSlug) continue;
    addEntry(
      `/category/${catSlug}`,
      categoryLastmodMap.get(catSlug) || today,
      'daily',
      '0.85'
    );
  }

  // 3. Every Individual Spare Part Product URL
  const sortedProducts = [...products].sort((a, b) =>
    String(a.name || '').localeCompare(String(b.name || ''))
  );
  for (const product of sortedProducts) {
    const prodSlug = buildProductSlug(product.id, product.name);
    if (!prodSlug) continue;
    addEntry(`/product/${prodSlug}`, product.updatedAt, 'weekly', '0.8');
  }

  // 4. Every Auto Care Blog Article URL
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
  return {
    xml: lines.join('\n'),
    counts: {
      total: entries.length,
      staticPages: staticPages.length,
      categories: sortedCategories.length,
      products: sortedProducts.length,
      blogs: sortedBlogs.length,
    },
  };
}

async function main() {
  const today = new Date().toISOString().slice(0, 10);
  const catalog = await collectCatalogData();
  const { xml, counts } = buildSitemapXml({
    categories: catalog.categories,
    products: catalog.products,
    blogs: catalog.blogs,
    today,
  });

  fs.mkdirSync(path.dirname(OUTPUT_SITEMAP_PATH), { recursive: true });
  fs.writeFileSync(OUTPUT_SITEMAP_PATH, xml, 'utf8');

  console.log(
    `[sitemap] Generated public/sitemap.xml (${counts.total} URLs: ${counts.staticPages} static, ${counts.categories} categories, ${counts.products} products, ${counts.blogs} blogs) [source: ${catalog.source}]`
  );
}

main().catch((err) => {
  console.error('[sitemap] Unexpected error:', err?.message || err);
  // Keep build green even on unexpected filesystem/network issues
  process.exitCode = 0;
});
