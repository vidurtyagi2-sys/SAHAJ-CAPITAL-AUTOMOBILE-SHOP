import { BlogPost, SparePart } from '../types';
import { PolicyTab } from '../data/policiesData';

export const SITE_ORIGIN = 'https://sahajcapitalautomobile.com';
export const DEFAULT_SEO_TITLE =
  'SAHAJ CAPITAL AUTOMOBILE | Two-Wheeler Spare Parts Online';
export const DEFAULT_SEO_DESCRIPTION =
  'Buy genuine two-wheeler spare parts online at SAHAJ CAPITAL AUTOMOBILE. Fast delivery across India, trusted by mechanic workshops and riders in Ghaziabad & Noida.';
export const DEFAULT_OG_IMAGE = `${SITE_ORIGIN}/assets/aistudio/banner_engine_parts.webp`;

/**
 * Deterministic SEO slug generator (kept identical to `scripts/generate-sitemap.js`).
 */
export function slugify(input: string): string {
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

export function buildCategorySlug(category: string): string {
  return slugify(category);
}

export function buildCategoryPath(category: string): string {
  const slug = buildCategorySlug(category);
  return slug ? `/category/${slug}` : '/shop';
}

export function buildProductSlug(part: Pick<SparePart, 'id' | 'name'>): string {
  const nameSlug = slugify(part.name);
  const idSlug = slugify(part.id);
  if (!nameSlug) return idSlug || 'spare-part';
  if (!idSlug) return nameSlug;
  if (nameSlug === idSlug || nameSlug.endsWith(`-${idSlug}`)) {
    return nameSlug;
  }
  return `${nameSlug}-${idSlug}`;
}

export function buildProductPath(part: Pick<SparePart, 'id' | 'name'>): string {
  return `/product/${buildProductSlug(part)}`;
}

export function buildBlogSlug(post: Pick<BlogPost, 'id' | 'slug' | 'title'>): string {
  return slugify(post.slug || post.title || post.id);
}

export function buildBlogPath(post: Pick<BlogPost, 'id' | 'slug' | 'title'>): string {
  const slug = buildBlogSlug(post);
  return slug ? `/blog/${slug}` : '/blog';
}

export function findCategoryBySlug(categories: string[], slug: string): string | null {
  const target = slugify(decodeURIComponent(slug || ''));
  if (!target) return null;
  return categories.find((c) => slugify(c) === target) || null;
}

export function findProductBySlug(products: SparePart[], slug: string): SparePart | null {
  const decoded = decodeURIComponent(slug || '').trim();
  if (!decoded) return null;
  const target = slugify(decoded);

  return (
    products.find((p) => buildProductSlug(p) === target) ||
    products.find((p) => p.id.toLowerCase() === decoded.toLowerCase()) ||
    products.find((p) => {
      const idSlug = slugify(p.id);
      return Boolean(idSlug) && target.endsWith(`-${idSlug}`);
    }) ||
    products.find((p) => slugify(p.name) === target) ||
    products.find((p) => slugify(p.partNumber) === target) ||
    null
  );
}

export function findBlogBySlug(blogs: BlogPost[], slug: string): BlogPost | null {
  const decoded = decodeURIComponent(slug || '').trim();
  if (!decoded) return null;
  const target = slugify(decoded);

  return (
    blogs.find((b) => buildBlogSlug(b) === target) ||
    blogs.find((b) => b.id.toLowerCase() === decoded.toLowerCase()) ||
    blogs.find((b) => slugify(b.title) === target) ||
    null
  );
}

export type ParsedStoreRoute =
  | { type: 'home' }
  | { type: 'shop' }
  | { type: 'page'; page: 'about' | 'why-us' | 'team' | 'returns' | 'blog' }
  | { type: 'blog-post'; slug: string }
  | { type: 'track-order' }
  | { type: 'policy'; tab: PolicyTab }
  | { type: 'category'; slug: string }
  | { type: 'product'; slug: string };

export function parseStoreRoute(pathname: string): ParsedStoreRoute {
  const clean = (pathname || '/')
    .replace(/\/index\.html$/i, '/')
    .replace(/\/+$/, '') || '/';

  if (clean === '/') return { type: 'home' };
  if (clean === '/shop' || clean === '/products' || clean === '/catalog' || clean === '/parts') return { type: 'shop' };
  if (clean === '/about' || clean === '/about-us') return { type: 'page', page: 'about' };
  if (clean === '/why-us' || clean === '/why-choose-us') return { type: 'page', page: 'why-us' };
  if (clean === '/team' || clean === '/our-team') return { type: 'page', page: 'team' };
  if (clean === '/returns' || clean === '/returns-exchanges') return { type: 'page', page: 'returns' };
  if (clean === '/blog' || clean === '/blogs') return { type: 'page', page: 'blog' };
  if (clean === '/track-order' || clean === '/track') return { type: 'track-order' };
  if (clean === '/shipping-policy') return { type: 'policy', tab: 'shipping' };
  if (clean === '/return-policy' || clean === '/refund-policy') return { type: 'policy', tab: 'returns' };
  if (clean === '/privacy-policy') return { type: 'policy', tab: 'privacy' };
  if (clean === '/contact' || clean === '/contact-us') return { type: 'policy', tab: 'contact' };

  const catMatch = clean.match(/^\/category\/([^/]+)$/i);
  if (catMatch) return { type: 'category', slug: catMatch[1] };

  const prodMatch = clean.match(/^\/product\/([^/]+)$/i);
  if (prodMatch) return { type: 'product', slug: prodMatch[1] };

  const blogMatch = clean.match(/^\/blog\/([^/]+)$/i);
  if (blogMatch) return { type: 'blog-post', slug: blogMatch[1] };

  return { type: 'home' };
}

export function policyTabToPath(tab: PolicyTab): string {
  switch (tab) {
    case 'shipping':
      return '/shipping-policy';
    case 'returns':
      return '/return-policy';
    case 'privacy':
      return '/privacy-policy';
    case 'contact':
      return '/contact';
  }
}

export function pushCleanPath(pathname: string): void {
  if (typeof window === 'undefined' || !window.history?.pushState) return;
  // Never disturb Razorpay payment callback or order confirmation query params
  if (
    window.location.search.includes('razorpay_payment_id') ||
    window.location.search.includes('order_confirmed') ||
    window.location.search.includes('payment_failed') ||
    window.location.search.includes('orderSuccess') ||
    window.location.search.includes('payment_success')
  ) {
    return;
  }
  const target = pathname.startsWith('/') ? pathname : `/${pathname}`;
  const current = window.location.pathname.replace(/\/+$/, '') || '/';
  const normalizedTarget = target.replace(/\/+$/, '') || '/';
  if (current === normalizedTarget) return;
  try {
    window.history.pushState({ path: normalizedTarget }, '', normalizedTarget);
  } catch {
    // Ignore history API restrictions in sandboxed environments
  }
}

function upsertMetaTag(attr: 'name' | 'property', key: string, content: string): void {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonicalLink(href: string): void {
  if (typeof document === 'undefined') return;
  let link = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

function upsertDynamicJsonLd(data: Record<string, unknown> | null): void {
  if (typeof document === 'undefined') return;
  const existing = document.getElementById('dynamic-seo-jsonld');
  if (!data) {
    existing?.remove();
    return;
  }
  const script = existing || document.createElement('script');
  script.id = 'dynamic-seo-jsonld';
  script.setAttribute('type', 'application/ld+json');
  script.textContent = JSON.stringify(data);
  if (!existing) {
    document.head.appendChild(script);
  }
}

function toAbsoluteImageUrl(url?: string): string {
  if (!url) return DEFAULT_OG_IMAGE;
  if (/^https?:\/\//i.test(url)) return url;
  if (url.startsWith('data:')) return DEFAULT_OG_IMAGE;
  return `${SITE_ORIGIN}/${url.replace(/^\/+/, '')}`;
}

export function updateDocumentSeo(meta: {
  title: string;
  description: string;
  path: string;
  ogType?: 'website' | 'product' | 'article';
  image?: string;
  jsonLd?: Record<string, unknown> | null;
}): void {
  if (typeof document === 'undefined') return;
  const cleanPath = meta.path === '/' ? '/' : `/${meta.path.replace(/^\/+/, '')}`;
  const canonicalUrl = `${SITE_ORIGIN}${cleanPath}`;
  const imageUrl = toAbsoluteImageUrl(meta.image);

  document.title = meta.title;
  upsertCanonicalLink(canonicalUrl);
  upsertMetaTag('name', 'title', meta.title);
  upsertMetaTag('name', 'description', meta.description);

  upsertMetaTag('property', 'og:type', meta.ogType || 'website');
  upsertMetaTag('property', 'og:url', canonicalUrl);
  upsertMetaTag('property', 'og:title', meta.title);
  upsertMetaTag('property', 'og:description', meta.description);
  upsertMetaTag('property', 'og:image', imageUrl);

  upsertMetaTag('name', 'twitter:url', canonicalUrl);
  upsertMetaTag('name', 'twitter:title', meta.title);
  upsertMetaTag('name', 'twitter:description', meta.description);
  upsertMetaTag('name', 'twitter:image', imageUrl);

  upsertDynamicJsonLd(meta.jsonLd || null);
}

export function buildProductJsonLd(part: SparePart): Record<string, unknown> {
  const url = `${SITE_ORIGIN}${buildProductPath(part)}`;
  const image = toAbsoluteImageUrl(part.imageUrl || part.images?.[0]);
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: part.name,
    sku: part.partNumber,
    mpn: part.partNumber,
    category: part.category,
    image: [image],
    description: part.description || `${part.name} genuine OEM/OES spare part at SAHAJ CAPITAL AUTOMOBILE.`,
    brand: {
      '@type': 'Brand',
      name: part.brand || 'SAHAJ CAPITAL AUTOMOBILE',
    },
    offers: {
      '@type': 'Offer',
      url,
      priceCurrency: 'INR',
      price: String(part.price),
      availability:
        part.stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      seller: {
        '@type': 'Organization',
        name: 'SAHAJ CAPITAL AUTOMOBILE',
      },
    },
    ...(part.reviewCount > 0
      ? {
          aggregateRating: {
            '@type': 'AggregateRating',
            ratingValue: String(part.rating || 4.8),
            reviewCount: String(part.reviewCount),
          },
        }
      : {}),
  };
}
