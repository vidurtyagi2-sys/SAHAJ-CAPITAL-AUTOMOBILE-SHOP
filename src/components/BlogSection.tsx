import React, { useState, useEffect } from 'react';
import { useStore } from '../context/StoreContext';
import { BlogPost } from '../types';
import { BookOpen, ArrowRight, X, Share2, Wrench, Calendar, Clock } from 'lucide-react';
import { buildBlogPath, findBlogBySlug, SITE_ORIGIN } from '../utils/seoRoutes';

const BlogCoverThumb: React.FC<{ post: BlogPost; className?: string }> = ({
  post,
  className = 'h-44',
}) => {
  const [imgError, setImgError] = useState(false);
  const showImage = Boolean(post.coverImageUrl?.trim()) && !imgError;

  if (showImage) {
    return (
      <div className={`w-full ${className} bg-slate-100 overflow-hidden relative`}>
        <img
          src={post.coverImageUrl}
          alt={post.title}
          referrerPolicy="no-referrer"
          loading="lazy"
          decoding="async"
          draggable={false}
          onError={() => setImgError(true)}
          className="w-full h-full object-cover select-none"
        />
      </div>
    );
  }

  return (
    <div
      className={`w-full ${className} bg-gradient-to-br from-[#0f1420] via-slate-900 to-slate-800 p-5 flex flex-col justify-between text-white relative overflow-hidden`}
    >
      <div className="flex items-center justify-between text-[11px] font-bold text-red-400">
        <span>{post.category}</span>
        <Wrench className="w-4 h-4 text-slate-500" />
      </div>
      <p className="text-sm sm:text-base font-black leading-snug text-white line-clamp-3">
        {post.title}
      </p>
      <span className="text-[10px] font-semibold text-slate-400">
        SAHAJ CAPITAL AUTOMOBILE · Technical Desk
      </span>
    </div>
  );
};

interface BlogSectionProps {
  onShopRelatedParts?: () => void;
  initialBlogSlug?: string | null;
  onActiveBlogChange?: (post: BlogPost | null) => void;
}

export const BlogSection: React.FC<BlogSectionProps> = ({
  onShopRelatedParts,
  initialBlogSlug,
  onActiveBlogChange,
}) => {
  const { blogs, setSearchQuery, setSelectedCategory, setSelectedBike } = useStore();
  const [activePost, setActivePost] = useState<BlogPost | null>(null);

  const selectPost = (post: BlogPost | null) => {
    setActivePost(post);
    onActiveBlogChange?.(post);
  };

  useEffect(() => {
    if (!initialBlogSlug || !blogs.length) return;
    const matched = findBlogBySlug(blogs, initialBlogSlug);
    if (matched) {
      setActivePost(matched);
      onActiveBlogChange?.(matched);
    }
  }, [initialBlogSlug, blogs]);

  useEffect(() => {
    if (!activePost) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') selectPost(null);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [activePost]);

  if (!blogs || blogs.length === 0) return null;

  const formatDate = (dateStr: string) => {
    const parsed = new Date(dateStr);
    if (Number.isNaN(parsed.getTime())) return dateStr;
    return parsed.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  };

  const handleExploreRelatedParts = (post: BlogPost) => {
    const term = (post.relatedSearchTerm || '').trim();
    setSelectedBike(null);
    setSelectedCategory('All');
    setSearchQuery(term && term.toLowerCase() !== 'genuine' ? term : '');
    selectPost(null);
    if (onShopRelatedParts) {
      onShopRelatedParts();
    } else {
      setTimeout(() => {
        document.getElementById('catalog-section')?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    }
  };

  const buildWhatsAppShareUrl = (post: BlogPost) => {
    const shareText = `${post.title}\n\n${post.excerpt}\n\nRead genuine two-wheeler & car spare parts tips from SAHAJ CAPITAL AUTOMOBILE: ${SITE_ORIGIN}${buildBlogPath(post)}`;
    return `https://wa.me/?text=${encodeURIComponent(shareText)}`;
  };

  return (
    <section
      id="blog-section"
      aria-labelledby="blog-section-heading"
      className="bg-[#f8fafc] border-t border-slate-200 py-14 sm:py-18 scroll-mt-20"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div className="max-w-2xl space-y-2.5">
            <p className="text-xs font-bold tracking-wider text-red-600 uppercase">
              Auto Care &amp; Spare Parts Blog
            </p>
            <h2
              id="blog-section-heading"
              className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900 [text-wrap:balance]"
            >
              Bike &amp; Car Maintenance Guides for Indian Riders
            </h2>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              Practical tips on spotting genuine OEM parts, caring for BS6 engines, and knowing the right replacement intervals.
            </p>
          </div>
          <div className="text-xs text-slate-500 font-semibold flex items-center gap-1.5 shrink-0">
            <BookOpen className="w-4 h-4 text-red-600" />
            <span>{blogs.length} Technical Articles</span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {blogs.map((post) => (
            <article
              key={post.id}
              className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden flex flex-col justify-between hover:border-slate-300 transition-colors"
            >
              <div>
                <BlogCoverThumb post={post} className="h-44" />
                <div className="p-5 space-y-2.5">
                  <div className="flex items-center flex-wrap gap-1.5 text-[11px] text-slate-500 font-medium">
                    <span className="font-bold text-red-600">{post.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{post.readTime}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatDate(post.publishedDate)}</span>
                  </div>

                  <h3 className="text-base font-extrabold text-slate-900 leading-snug line-clamp-2">
                    {post.title}
                  </h3>

                  <p className="text-xs text-slate-600 leading-relaxed line-clamp-3">
                    {post.excerpt}
                  </p>
                </div>
              </div>

              <div className="px-5 pb-5 pt-2">
                <button
                  type="button"
                  onClick={() => selectPost(post)}
                  className="inline-flex items-center gap-1.5 text-xs font-extrabold text-red-600 hover:text-red-700 transition-colors cursor-pointer"
                >
                  <span>Read Full Article</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </article>
          ))}
        </div>
      </div>

      {/* Article Reader Modal with Sticky Header & Always-Visible Close (X) */}
      {activePost && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
          onClick={() => selectPost(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="blog-reader-title"
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-2xl max-h-[90dvh] bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden flex flex-col"
          >
            {/* Sticky Reader Header */}
            <div className="shrink-0 px-5 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center flex-wrap gap-2 text-[11px] text-slate-500 font-semibold">
                  <span className="text-red-600 font-bold">{activePost.category}</span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {activePost.readTime}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="w-3 h-3" />
                    {formatDate(activePost.publishedDate)}
                  </span>
                </div>
                <p className="text-xs font-bold text-slate-700 truncate mt-0.5">
                  By {activePost.author} · SAHAJ CAPITAL AUTOMOBILE
                </p>
              </div>
              <button
                type="button"
                onClick={() => selectPost(null)}
                aria-label="Close article reader"
                className="shrink-0 p-2 bg-slate-200/80 hover:bg-red-600 text-slate-700 hover:text-white rounded-xl transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Article Content */}
            <div className="flex-1 overflow-y-auto overscroll-contain p-5 sm:p-7 space-y-5">
              {activePost.coverImageUrl?.trim() && (
                <div className="rounded-xl overflow-hidden border border-slate-200">
                  <BlogCoverThumb post={activePost} className="h-52 sm:h-60" />
                </div>
              )}

              <h2
                id="blog-reader-title"
                className="text-xl sm:text-2xl font-black text-slate-900 leading-tight [text-wrap:balance]"
              >
                {activePost.title}
              </h2>

              <p className="text-sm text-slate-600 font-medium leading-relaxed border-b border-slate-200 pb-4">
                {activePost.excerpt}
              </p>

              <div className="space-y-4 text-sm text-slate-700 leading-relaxed">
                {activePost.content
                  .split(/\n{2,}/)
                  .map((block) => block.trim())
                  .filter(Boolean)
                  .map((paragraph, idx) => {
                    const lines = paragraph.split('\n');
                    const isSectionBlock = lines.length > 1 && lines[0].length < 90;
                    if (isSectionBlock) {
                      return (
                        <div key={idx} className="space-y-1.5">
                          <h3 className="text-base font-extrabold text-slate-900">{lines[0]}</h3>
                          <p className="text-sm text-slate-700 leading-relaxed">
                            {lines.slice(1).join(' ')}
                          </p>
                        </div>
                      );
                    }
                    return (
                      <p key={idx} className="text-sm text-slate-700 leading-relaxed">
                        {paragraph}
                      </p>
                    );
                  })}
              </div>

              {/* Reader Footer Actions: Share on WhatsApp + Related Genuine Spare Parts CTA */}
              <div className="pt-5 mt-6 border-t border-slate-200 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                <a
                  href={buildWhatsAppShareUrl(activePost)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors"
                >
                  <Share2 className="w-4 h-4" />
                  <span>Share on WhatsApp</span>
                </a>

                <button
                  type="button"
                  onClick={() => handleExploreRelatedParts(activePost)}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  <Wrench className="w-4 h-4" />
                  <span>
                    {activePost.relatedSearchTerm &&
                    activePost.relatedSearchTerm.toLowerCase() !== 'genuine'
                      ? `Shop Genuine ${activePost.relatedSearchTerm} Parts`
                      : 'Shop Genuine Spare Parts'}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
