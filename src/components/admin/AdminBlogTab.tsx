import React, { useState, useRef } from 'react';
import { BlogPost } from '../../types';
import { compressImageFileToDataUrl } from '../../utils/photoCompress';
import {
  BookOpen,
  Plus,
  Edit3,
  Trash2,
  Upload,
  Link2,
  X,
  Check,
  Loader2,
  Calendar,
  CheckCircle2,
} from 'lucide-react';
import { AdminSaveButton, useSaveFeedback } from './AdminSaveButton';

interface AdminBlogTabProps {
  blogs: BlogPost[];
  onAddBlog: (post: Omit<BlogPost, 'id' | 'createdAt' | 'slug'> & { slug?: string }) => BlogPost;
  onUpdateBlog: (id: string, updates: Partial<BlogPost>) => void;
  onDeleteBlog: (id: string) => void;
  onNotify: (message: string, subText?: string) => void;
}

interface BlogFormState {
  title: string;
  category: string;
  readTime: string;
  author: string;
  publishedDate: string;
  relatedSearchTerm: string;
  excerpt: string;
  content: string;
  coverImageUrl: string;
}

const makeEmptyBlogForm = (): BlogFormState => ({
  title: '',
  category: '',
  readTime: '',
  author: '',
  publishedDate: new Date().toISOString().slice(0, 10),
  relatedSearchTerm: '',
  excerpt: '',
  content: '',
  coverImageUrl: '',
});

export const AdminBlogTab: React.FC<AdminBlogTabProps> = ({
  blogs,
  onAddBlog,
  onUpdateBlog,
  onDeleteBlog,
  onNotify,
}) => {
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<BlogFormState>(makeEmptyBlogForm);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [coverStatus, setCoverStatus] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const saveFeedback = useSaveFeedback();

  const openAddForm = () => {
    setEditingId(null);
    setForm(makeEmptyBlogForm());
    setCoverStatus(null);
    setFormError(null);
    saveFeedback.reset();
    setShowForm(true);
  };

  const openEditForm = (post: BlogPost) => {
    setEditingId(post.id);
    setForm({
      title: post.title,
      category: post.category,
      readTime: post.readTime,
      author: post.author,
      publishedDate: post.publishedDate,
      relatedSearchTerm: post.relatedSearchTerm || '',
      excerpt: post.excerpt,
      content: post.content,
      coverImageUrl: post.coverImageUrl || '',
    });
    setCoverStatus(null);
    setFormError(null);
    setShowForm(true);
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingCover(true);
    setFormError(null);
    setCoverStatus(null);
    try {
      const result = await compressImageFileToDataUrl(file, {
        maxWidth: 840,
        maxHeight: 480,
        quality: 0.78,
        maxDataUrlLength: 200000,
      });
      setForm((prev) => ({ ...prev, coverImageUrl: result.dataUrl }));
      setCoverStatus(`Cover compressed (${result.sizeKb} KB · ${result.width}×${result.height}px)`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to compress cover image.');
    } finally {
      setUploadingCover(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || !form.excerpt.trim() || !form.content.trim()) {
      setFormError('Title, Short Summary (Excerpt), and Full Article Content are required.');
      return;
    }

    const payload = {
      title: form.title.trim(),
      category: form.category.trim() || 'Maintenance Guide',
      readTime: form.readTime.trim() || '4 min read',
      author: form.author.trim() || 'Sahaj Capital Automobile',
      publishedDate: form.publishedDate || new Date().toISOString().slice(0, 10),
      relatedSearchTerm: form.relatedSearchTerm.trim() || undefined,
      excerpt: form.excerpt.trim(),
      content: form.content.trim(),
      coverImageUrl: form.coverImageUrl.trim(),
    };

    setFormError(null);

    saveFeedback.runSave(() => {
      if (editingId) {
        onUpdateBlog(editingId, payload);
        onNotify(
          `Saved successfully! Article "${payload.title}" updated`,
          'Synced to Firestore & live on the Blog section.'
        );
      } else {
        const created = onAddBlog(payload);
        if (created?.id) setEditingId(created.id);
        onNotify(
          `Saved successfully! Article "${payload.title}" published`,
          'Synced to Firestore & live on your storefront.'
        );
      }
    });
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="bg-[#141822] border border-slate-800 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-red-500" />
            <span>Auto Care &amp; Spare Parts Blog Manager</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Publish helpful bike &amp; car maintenance guides with optional cover photos. All articles sync automatically to Firestore (`/blogs`).
          </p>
        </div>

        <button
          type="button"
          onClick={openAddForm}
          className="px-4 py-2.5 bg-red-600 hover:bg-red-500 text-white text-xs font-extrabold rounded-xl flex items-center justify-center gap-1.5 shadow-md shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Write New Article</span>
        </button>
      </div>

      {/* Add / Edit Article Form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-[#141822] border border-slate-700 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xl"
        >
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h3 className="text-sm font-bold text-white">
              {editingId ? 'Edit Blog Article' : 'Publish New Maintenance Article'}
            </h3>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingId(null);
              }}
              aria-label="Close blog editor"
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Article Title *
              </label>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
                placeholder="Article Title"
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-red-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Category</label>
              <input
                type="text"
                value={form.category}
                onChange={(e) => setForm((prev) => ({ ...prev, category: e.target.value }))}
                placeholder="Category"
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-red-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Read Time</label>
                <input
                  type="text"
                  value={form.readTime}
                  onChange={(e) => setForm((prev) => ({ ...prev, readTime: e.target.value }))}
                  placeholder="Read Time"
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-red-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Published Date
                </label>
                <input
                  type="date"
                  value={form.publishedDate}
                  onChange={(e) => setForm((prev) => ({ ...prev, publishedDate: e.target.value }))}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-red-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Author</label>
              <input
                type="text"
                value={form.author}
                onChange={(e) => setForm((prev) => ({ ...prev, author: e.target.value }))}
                placeholder="Author"
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-red-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Related Parts Search Keyword
              </label>
              <input
                type="text"
                value={form.relatedSearchTerm}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, relatedSearchTerm: e.target.value }))
                }
                placeholder="Related Keyword"
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-red-500"
              />
            </div>
          </div>

          {/* Optional Cover Photo Upload / URL */}
          <div className="p-4 rounded-xl bg-slate-900/90 border border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-200">
                Optional Cover Photo (Upload or Paste Image URL)
              </span>
              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleCoverUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingCover}
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {uploadingCover ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  <span>{uploadingCover ? 'Compressing...' : 'Upload Cover Photo'}</span>
                </button>
                {form.coverImageUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setForm((prev) => ({ ...prev, coverImageUrl: '' }));
                      setCoverStatus(null);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-rose-950 text-slate-300 hover:text-rose-300 text-xs font-bold border border-slate-700 cursor-pointer"
                  >
                    Remove Cover
                  </button>
                )}
              </div>
            </div>

            {form.coverImageUrl && (
              <img
                src={form.coverImageUrl}
                alt="Cover preview"
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                className="w-full max-w-md h-36 object-cover rounded-lg border border-slate-700"
              />
            )}

            {coverStatus && (
              <p className="text-[11px] text-emerald-400 font-semibold flex items-center gap-1">
                <Check className="w-3.5 h-3.5" />
                <span>{coverStatus}</span>
              </p>
            )}

            <div className="flex items-center gap-2">
              <Link2 className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <input
                type="text"
                value={form.coverImageUrl.startsWith('data:image/') ? '' : form.coverImageUrl}
                onChange={(e) => {
                  setForm((prev) => ({ ...prev, coverImageUrl: e.target.value }));
                  setCoverStatus(null);
                }}
                placeholder="Cover Image URL"
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-red-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Short Summary / Excerpt *
            </label>
            <textarea
              rows={2}
              required
              value={form.excerpt}
              onChange={(e) => setForm((prev) => ({ ...prev, excerpt: e.target.value }))}
              placeholder="Short Summary"
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-red-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Full Article Content *
            </label>
            <textarea
              rows={9}
              required
              value={form.content}
              onChange={(e) => setForm((prev) => ({ ...prev, content: e.target.value }))}
              placeholder="Article Content"
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white leading-relaxed focus:outline-none focus:border-red-500"
            />
          </div>

          {formError && (
            <p className="text-xs text-rose-400 bg-rose-950/60 border border-rose-800 rounded-lg px-3 py-2 font-semibold">
              {formError}
            </p>
          )}

          <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800">
            <div className="text-[11px]">
              {saveFeedback.isSaved ? (
                <span className="inline-flex items-center gap-1.5 text-emerald-400 font-bold">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Saved successfully!</span>
                </span>
              ) : (
                <span className="text-slate-400">Saves directly to Firestore without closing the editor.</span>
              )}
            </div>
            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  setEditingId(null);
                }}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 hover:text-white cursor-pointer"
              >
                Close
              </button>
              <AdminSaveButton
                type="submit"
                state={saveFeedback.state}
                label={editingId ? 'Save Changes' : 'Save & Publish Article'}
                className="px-5 py-2.5 rounded-xl"
              />
            </div>
          </div>
        </form>
      )}

      {/* Existing Articles List */}
      {blogs.length === 0 ? (
        <div className="p-8 text-center bg-[#141822] border border-slate-800 rounded-xl text-xs text-slate-400">
          No articles yet
        </div>
      ) : (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {blogs.map((post) => (
          <div
            key={post.id}
            className="bg-[#141822] border border-slate-800 rounded-xl p-4 flex flex-col justify-between gap-4"
          >
            <div className="space-y-2">
              {post.coverImageUrl && (
                <img
                  src={post.coverImageUrl}
                  alt={post.title}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="w-full h-32 object-cover rounded-lg border border-slate-800"
                />
              )}
              <div className="flex items-center flex-wrap gap-2 text-[11px] text-slate-400">
                <span className="text-amber-400 font-bold">{post.category}</span>
                <span>·</span>
                <span>{post.readTime}</span>
                <span>·</span>
                <span className="inline-flex items-center gap-1">
                  <Calendar className="w-3 h-3" />
                  {post.publishedDate}
                </span>
              </div>
              <h4 className="text-sm font-bold text-white leading-snug">{post.title}</h4>
              <p className="text-xs text-slate-400 line-clamp-2">{post.excerpt}</p>
            </div>

            <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-500">By {post.author}</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => openEditForm(post)}
                  className="px-3 py-1.5 rounded-lg bg-sky-950/80 hover:bg-sky-900 text-sky-300 hover:text-white border border-sky-800 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Edit</span>
                </button>

                {confirmDeleteId === post.id ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteBlog(post.id);
                        setConfirmDeleteId(null);
                        onNotify(`Deleted article "${post.title}".`);
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold cursor-pointer"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="px-2 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-[11px] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(post.id)}
                    className="p-1.5 rounded-lg bg-rose-950/70 hover:bg-rose-900 text-rose-300 border border-rose-800 cursor-pointer"
                    title="Delete Article"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
      )}
    </div>
  );
};
