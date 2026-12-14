import { doc, setDoc, deleteDoc, Timestamp, DocumentData } from 'firebase/firestore';
import { TeamMember, BlogPost } from '../types';
import {
  db,
  OperationType,
  handleFirestoreError,
  sanitizeTeamMemberForFirestore,
  sanitizeBlogPostForFirestore,
} from '../firebase';
import { INITIAL_TEAM_MEMBERS, INITIAL_BLOG_POSTS } from '../data/storeContent';
import { safeLocalGet, safeLocalSet } from './safeStorage';

const TEAM_STORAGE_KEY = 'sahaj_moto_team_v1';
const BLOGS_STORAGE_KEY = 'sahaj_moto_blogs_v1';

export function loadInitialTeamMembers(): TeamMember[] {
  try {
    const raw = safeLocalGet(TEAM_STORAGE_KEY);
    if (!raw) return INITIAL_TEAM_MEMBERS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return sortTeamMembers(parsed as TeamMember[]);
    }
  } catch {
    // ignore storage errors
  }
  return INITIAL_TEAM_MEMBERS;
}

export function saveLocalTeamMembers(members: TeamMember[]): void {
  try {
    safeLocalSet(TEAM_STORAGE_KEY, JSON.stringify(members));
  } catch {
    // ignore quota errors
  }
}

export function loadInitialBlogPosts(): BlogPost[] {
  try {
    const raw = safeLocalGet(BLOGS_STORAGE_KEY);
    if (!raw) return INITIAL_BLOG_POSTS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return sortBlogPosts(parsed as BlogPost[]);
    }
  } catch {
    // ignore storage errors
  }
  return INITIAL_BLOG_POSTS;
}

export function saveLocalBlogPosts(posts: BlogPost[]): void {
  try {
    safeLocalSet(BLOGS_STORAGE_KEY, JSON.stringify(posts));
  } catch {
    // ignore quota errors
  }
}

export function sortTeamMembers(members: TeamMember[]): TeamMember[] {
  return [...members].sort((a, b) => {
    const orderDiff = (a.order ?? 0) - (b.order ?? 0);
    if (orderDiff !== 0) return orderDiff;
    return (a.createdAt || '').localeCompare(b.createdAt || '');
  });
}

export function sortBlogPosts(posts: BlogPost[]): BlogPost[] {
  return [...posts].sort((a, b) => {
    const dateA = new Date(a.publishedDate || a.createdAt || 0).getTime();
    const dateB = new Date(b.publishedDate || b.createdAt || 0).getTime();
    return dateB - dateA;
  });
}

export function mapFirestoreTeamDoc(docId: string, d: DocumentData): TeamMember {
  return {
    id: String(d.id || docId),
    name: String(d.name || 'Team Member'),
    role: String(d.role || 'Specialist'),
    experience: String(d.experience || ''),
    specialty: String(d.specialty || ''),
    phone: d.phone ? String(d.phone) : undefined,
    whatsapp: d.whatsapp ? String(d.whatsapp) : undefined,
    photoUrl: String(d.photoUrl || ''),
    order: typeof d.order === 'number' ? d.order : 0,
    createdAt:
      d.createdAt && typeof d.createdAt.toDate === 'function'
        ? d.createdAt.toDate().toISOString()
        : new Date().toISOString(),
  };
}

export function mapFirestoreBlogDoc(docId: string, d: DocumentData): BlogPost {
  return {
    id: String(d.id || docId),
    title: String(d.title || 'Auto Care Guide'),
    slug: String(d.slug || docId),
    category: String(d.category || 'Maintenance'),
    readTime: String(d.readTime || '4 min read'),
    author: String(d.author || 'Vidur Tyagi'),
    excerpt: String(d.excerpt || ''),
    content: String(d.content || ''),
    coverImageUrl: String(d.coverImageUrl || ''),
    relatedSearchTerm: d.relatedSearchTerm ? String(d.relatedSearchTerm) : undefined,
    publishedDate: String(d.publishedDate || new Date().toISOString().slice(0, 10)),
    createdAt:
      d.createdAt && typeof d.createdAt.toDate === 'function'
        ? d.createdAt.toDate().toISOString()
        : new Date().toISOString(),
  };
}

export async function persistTeamMemberDoc(
  member: TeamMember,
  isAdmin: boolean,
  createdAtMap: Map<string, Timestamp>
): Promise<boolean> {
  if (!isAdmin) return false;
  const path = `teamMembers/${member.id}`;
  const existingCreatedAt = createdAtMap.get(member.id);
  const mode: 'create' | 'update' = existingCreatedAt ? 'update' : 'create';
  try {
    const payload = sanitizeTeamMemberForFirestore(member, mode, existingCreatedAt);
    await setDoc(doc(db, 'teamMembers', member.id), payload);
    return true;
  } catch (error) {
    handleFirestoreError(error, mode === 'create' ? OperationType.CREATE : OperationType.UPDATE, path);
    return false;
  }
}

export async function deleteTeamMemberDoc(
  memberId: string,
  isAdmin: boolean,
  createdAtMap: Map<string, Timestamp>
): Promise<boolean> {
  if (!isAdmin) return false;
  const path = `teamMembers/${memberId}`;
  try {
    await deleteDoc(doc(db, 'teamMembers', memberId));
    createdAtMap.delete(memberId);
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
    return false;
  }
}

export async function persistBlogPostDoc(
  post: BlogPost,
  isAdmin: boolean,
  createdAtMap: Map<string, Timestamp>
): Promise<boolean> {
  if (!isAdmin) return false;
  const path = `blogs/${post.id}`;
  const existingCreatedAt = createdAtMap.get(post.id);
  const mode: 'create' | 'update' = existingCreatedAt ? 'update' : 'create';
  try {
    const payload = sanitizeBlogPostForFirestore(post, mode, existingCreatedAt);
    await setDoc(doc(db, 'blogs', post.id), payload);
    return true;
  } catch (error) {
    handleFirestoreError(error, mode === 'create' ? OperationType.CREATE : OperationType.UPDATE, path);
    return false;
  }
}

export async function deleteBlogPostDoc(
  blogId: string,
  isAdmin: boolean,
  createdAtMap: Map<string, Timestamp>
): Promise<boolean> {
  if (!isAdmin) return false;
  const path = `blogs/${blogId}`;
  try {
    await deleteDoc(doc(db, 'blogs', blogId));
    createdAtMap.delete(blogId);
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
    return false;
  }
}
