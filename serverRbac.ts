import type { Express, Request, Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { getFirestoreServiceAccessToken } from './serverFirebaseAuth.ts';

export const SUPER_ADMIN_EMAIL = 'vidurtyagi2@gmail.com';

export type StaffStatus = 'Active' | 'Inactive';
export type ApprovalItemType =
  | 'product'
  | 'order'
  | 'walkin_sale'
  | 'customer'
  | 'return'
  | 'category'
  | 'team'
  | 'blog';
export type ApprovalActionType = 'edit' | 'delete';
export type ApprovalStatus = 'pending' | 'approved' | 'rejected';

export interface FirebaseRbacConfig {
  projectId: string;
  firestoreDatabaseId: string;
}

export interface ServerStaffRecord {
  id: string;
  name: string;
  email: string;
  passwordSalt: string;
  passwordHash: string;
  status: StaffStatus;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  lastLoginAt?: string;
  passwordChangedAt?: string;
}

export interface ServerApprovalRequest {
  id: string;
  itemType: ApprovalItemType;
  actionType: ApprovalActionType;
  itemId: string;
  itemName: string;
  reason: string;
  proposedChanges?: string;
  status: ApprovalStatus;
  requestedByName: string;
  requestedByEmail: string;
  createdAt: string;
  updatedAt: string;
  decidedBy?: string;
  decidedAt?: string;
  decisionNote?: string;
}

export type AuditEventType =
  | 'executive_login'
  | 'entry_created'
  | 'request_submitted'
  | 'request_approved'
  | 'request_rejected'
  | 'staff_created'
  | 'staff_updated'
  | 'staff_password_reset'
  | 'staff_deleted';

export interface ServerAuditLog {
  id: string;
  eventType: AuditEventType;
  actorEmail: string;
  actorName: string;
  actorRole: 'super_admin' | 'executive';
  targetType?: string;
  targetId?: string;
  targetName?: string;
  summary: string;
  details?: string;
  timestamp: string;
}

export interface PendingExecutiveEntry {
  id: string;
  entryType: 'product' | 'walkin_sale' | 'customer' | 'return';
  payload: Record<string, unknown>;
  createdBy: string;
  createdByEmail: string;
  createdAt: string;
}

export interface WorkspaceSnapshot {
  products: Record<string, unknown>[];
  orders: Record<string, unknown>[];
  walkInSales: Record<string, unknown>[];
  customerAccounts: Record<string, unknown>[];
  returnRequests: Record<string, unknown>[];
  categories: string[];
  teamMembers: Record<string, unknown>[];
  blogs: Record<string, unknown>[];
  settings: Record<string, unknown>;
  updatedAt: string;
}

interface RbacDatabase {
  staffAccounts: ServerStaffRecord[];
  approvalRequests: ServerApprovalRequest[];
  auditLogs: ServerAuditLog[];
  pendingExecutiveEntries: PendingExecutiveEntry[];
  workspaceSnapshot: WorkspaceSnapshot;
}

export interface StaffSessionEntry {
  staffId: string;
  email: string;
  name: string;
  createdAt: number;
  expiresAt: number;
}

const DATA_DIR = process.env.RBAC_DATA_DIR?.trim()
  ? path.resolve(process.env.RBAC_DATA_DIR.trim())
  : path.resolve(process.cwd(), '.data');
const DB_FILE = path.join(DATA_DIR, 'rbac-db.json');
const STAFF_SESSION_TTL_MS = 12 * 60 * 60 * 1000;

// Signed stateless staff session tokens (HMAC-SHA256) so sessions survive Render restarts/sleep
const STAFF_TOKEN_PREFIX = 'sx1';
const STAFF_SIGNING_KEY: Buffer = (() => {
  const explicit = (process.env.STAFF_SESSION_SECRET || process.env.SESSION_SECRET || '').trim();
  if (explicit) {
    return crypto.createHash('sha256').update(`sahaj-staff-session-v1:${explicit}`).digest();
  }
  const existingServerSecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  if (existingServerSecret) {
    return crypto
      .createHash('sha256')
      .update(`sahaj-staff-session-v1:${existingServerSecret}`)
      .digest();
  }
  return crypto.randomBytes(32);
})();

const staffSessions = new Map<string, StaffSessionEntry>();
const revokedStaffTokens = new Set<string>();
const revokedStaffBeforeMs = new Map<string, number>();
const deletedStaffIds = new Set<string>();

function createSignedStaffToken(entry: StaffSessionEntry): string {
  const payloadB64 = Buffer.from(JSON.stringify(entry), 'utf8').toString('base64url');
  const sigB64 = crypto
    .createHmac('sha256', STAFF_SIGNING_KEY)
    .update(`${STAFF_TOKEN_PREFIX}.${payloadB64}`)
    .digest('base64url');
  return `${STAFF_TOKEN_PREFIX}.${payloadB64}.${sigB64}`;
}

function verifySignedStaffToken(token: string): StaffSessionEntry | null {
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== STAFF_TOKEN_PREFIX) return null;
  const [, payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  const expectedSig = crypto
    .createHmac('sha256', STAFF_SIGNING_KEY)
    .update(`${STAFF_TOKEN_PREFIX}.${payloadB64}`)
    .digest('base64url');
  const bufA = Buffer.from(sigB64, 'utf8');
  const bufB = Buffer.from(expectedSig, 'utf8');
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as Partial<StaffSessionEntry>;
    if (
      typeof parsed.staffId !== 'string' ||
      typeof parsed.email !== 'string' ||
      typeof parsed.name !== 'string' ||
      typeof parsed.createdAt !== 'number' ||
      typeof parsed.expiresAt !== 'number'
    ) {
      return null;
    }
    return {
      staffId: parsed.staffId,
      email: parsed.email,
      name: parsed.name,
      createdAt: parsed.createdAt,
      expiresAt: parsed.expiresAt,
    };
  } catch {
    return null;
  }
}

export function getRbacSitemapData(): {
  workspaceSnapshot: WorkspaceSnapshot;
  pendingExecutiveProducts: Record<string, unknown>[];
} {
  const db = loadDatabase();
  return {
    workspaceSnapshot: db.workspaceSnapshot,
    pendingExecutiveProducts: db.pendingExecutiveEntries
      .filter((e) => e.entryType === 'product' && e.payload && typeof e.payload === 'object')
      .map((e) => e.payload),
  };
}

function defaultDatabase(): RbacDatabase {
  return {
    staffAccounts: [],
    approvalRequests: [],
    auditLogs: [],
    pendingExecutiveEntries: [],
    workspaceSnapshot: {
      products: [],
      orders: [],
      walkInSales: [],
      customerAccounts: [],
      returnRequests: [],
      categories: ['Brakes', 'Engine', 'Filters', 'Suspension', 'Electrical', 'Body & Lights'],
      teamMembers: [],
      blogs: [],
      settings: {
        storeName: 'Sahaj Capital Automobile',
        tagline: 'Genuine OEM & OES Two-Wheeler Spare Parts',
        freeShippingAbove: 1499,
        standardShippingFee: 99,
        categories: ['Brakes', 'Engine', 'Filters', 'Suspension', 'Electrical', 'Body & Lights'],
      },
      updatedAt: new Date().toISOString(),
    },
  };
}

function loadDatabase(): RbacDatabase {
  try {
    if (!fs.existsSync(DB_FILE)) {
      return defaultDatabase();
    }
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<RbacDatabase>;
    const base = defaultDatabase();
    return {
      staffAccounts: Array.isArray(parsed.staffAccounts) ? parsed.staffAccounts : [],
      approvalRequests: Array.isArray(parsed.approvalRequests) ? parsed.approvalRequests : [],
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
      pendingExecutiveEntries: Array.isArray(parsed.pendingExecutiveEntries)
        ? parsed.pendingExecutiveEntries
        : [],
      workspaceSnapshot: parsed.workspaceSnapshot
        ? { ...base.workspaceSnapshot, ...parsed.workspaceSnapshot }
        : base.workspaceSnapshot,
    };
  } catch {
    return defaultDatabase();
  }
}

function saveDatabase(db: RbacDatabase): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

let dbCache: RbacDatabase = loadDatabase();

export function upsertOrderIntoRbacSnapshot(orderObj: Record<string, unknown>): void {
  const orderId = typeof orderObj?.id === 'string' ? orderObj.id.trim() : '';
  if (!orderId) return;
  const existingOrders = Array.isArray(dbCache.workspaceSnapshot.orders)
    ? dbCache.workspaceSnapshot.orders
    : [];
  const filtered = existingOrders.filter((o) => String(o?.id || '') !== orderId);
  dbCache.workspaceSnapshot.orders = [orderObj, ...filtered].slice(0, 600);
  dbCache.workspaceSnapshot.updatedAt = new Date().toISOString();
  try {
    saveDatabase(dbCache);
  } catch (err) {
    console.warn('[RBAC] Failed saving snapshot order:', err);
  }
}

function hashPassword(password: string, salt?: string): { salt: string; hash: string } {
  const actualSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, actualSalt, 64).toString('hex');
  return { salt: actualSalt, hash: derived };
}

function safeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function sanitizeStaffPublic(rec: ServerStaffRecord) {
  return {
    id: rec.id,
    name: rec.name,
    email: rec.email,
    status: rec.status,
    createdAt: rec.createdAt,
    updatedAt: rec.updatedAt,
    createdBy: rec.createdBy,
    lastLoginAt: rec.lastLoginAt,
  };
}

function getFirestoreString(field: unknown): string {
  if (field && typeof field === 'object' && 'stringValue' in field) {
    const val = (field as { stringValue?: unknown }).stringValue;
    return typeof val === 'string' ? val : '';
  }
  if (field && typeof field === 'object' && 'timestampValue' in field) {
    const val = (field as { timestampValue?: unknown }).timestampValue;
    return typeof val === 'string' ? val : '';
  }
  return '';
}

function extractBearerToken(authHeader: string | undefined): string {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return '';
  return authHeader.slice(7).trim();
}

async function listStaffAccountsFromFirestore(
  firebaseCfg: FirebaseRbacConfig | null,
  superAdminIdToken: string
): Promise<ServerStaffRecord[] | null> {
  if (!firebaseCfg?.projectId) return null;
  const serviceToken = await getFirestoreServiceAccessToken();
  const initialToken = serviceToken || superAdminIdToken;
  if (!initialToken) return null;

  const dbId = firebaseCfg.firestoreDatabaseId || '(default)';
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseCfg.projectId
  )}/databases/${encodeURIComponent(dbId)}/documents/staffAccounts?pageSize=200`;

  const doFetch = async (token: string): Promise<globalThis.Response> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    try {
      return await fetch(url, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  };

  try {
    let resp = await doFetch(initialToken);
    if (resp.status === 401 && serviceToken) {
      const refreshed = await getFirestoreServiceAccessToken(true);
      if (refreshed) resp = await doFetch(refreshed);
    }
    if (!resp.ok) {
      if (resp.status !== 404) {
        const body = await resp.text().catch(() => '');
        console.warn(`[RBAC/Firestore] List staffAccounts failed (${resp.status}):`, body.slice(0, 240));
      }
      return null;
    }
    const data = (await resp.json().catch(() => ({}))) as {
      documents?: Array<{ fields?: Record<string, unknown> }>;
    };
    const docs = Array.isArray(data.documents) ? data.documents : [];
    const results: ServerStaffRecord[] = [];
    for (const doc of docs) {
      const f = doc.fields || {};
      const id = getFirestoreString(f.id).trim();
      const name = getFirestoreString(f.name).trim();
      const email = getFirestoreString(f.email).trim().toLowerCase();
      const passwordSalt = getFirestoreString(f.passwordSalt);
      const passwordHash = getFirestoreString(f.passwordHash);
      const statusRaw = getFirestoreString(f.status);
      const status: StaffStatus = statusRaw === 'Inactive' ? 'Inactive' : 'Active';
      const createdBy = getFirestoreString(f.createdBy).trim() || SUPER_ADMIN_EMAIL;
      const createdAt = getFirestoreString(f.createdAt) || new Date().toISOString();
      const updatedAt = getFirestoreString(f.updatedAt) || createdAt;
      const lastLoginAt = getFirestoreString(f.lastLoginAt) || undefined;
      const passwordChangedAt = getFirestoreString(f.passwordChangedAt) || undefined;
      if (!id || !name || !email || !passwordSalt || !passwordHash) continue;
      results.push({
        id,
        name,
        email,
        passwordSalt,
        passwordHash,
        status,
        createdAt,
        updatedAt,
        createdBy,
        ...(lastLoginAt ? { lastLoginAt } : {}),
        ...(passwordChangedAt ? { passwordChangedAt } : {}),
      });
    }
    return results;
  } catch (err) {
    console.warn('[RBAC/Firestore] List staffAccounts error:', err);
    return null;
  }
}

async function upsertStaffAccountToFirestore(
  firebaseCfg: FirebaseRbacConfig | null,
  superAdminIdToken: string,
  rec: ServerStaffRecord,
  isNew: boolean
): Promise<boolean> {
  if (!firebaseCfg?.projectId) return false;
  const serviceToken = await getFirestoreServiceAccessToken();
  const initialToken = serviceToken || superAdminIdToken;
  if (!initialToken) return false;
  const dbId = firebaseCfg.firestoreDatabaseId || '(default)';
  const commitUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseCfg.projectId
  )}/databases/${encodeURIComponent(dbId)}/documents:commit`;
  const docName = `projects/${firebaseCfg.projectId}/databases/${dbId}/documents/staffAccounts/${rec.id}`;

  const fields: Record<string, { stringValue: string }> = {
    id: { stringValue: rec.id },
    name: { stringValue: rec.name.slice(0, 100) },
    email: { stringValue: rec.email.toLowerCase().slice(0, 120) },
    passwordSalt: { stringValue: rec.passwordSalt },
    passwordHash: { stringValue: rec.passwordHash },
    status: { stringValue: rec.status },
    createdBy: { stringValue: rec.createdBy.slice(0, 120) },
  };
  if (rec.lastLoginAt) fields.lastLoginAt = { stringValue: rec.lastLoginAt.slice(0, 64) };
  if (rec.passwordChangedAt) {
    fields.passwordChangedAt = { stringValue: rec.passwordChangedAt.slice(0, 64) };
  }

  const runWrite = async (createMode: boolean): Promise<number> => {
    const fieldTransforms = createMode
      ? [
          { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
          { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
        ]
      : [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }];

    const writeObj: Record<string, unknown> = {
      update: { name: docName, fields },
      updateTransforms: fieldTransforms,
    };
    if (createMode) {
      writeObj.currentDocument = { exists: false };
    } else {
      writeObj.updateMask = { fieldPaths: Object.keys(fields) };
    }

    const doWrite = async (token: string): Promise<globalThis.Response> => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 7000);
      try {
        return await fetch(commitUrl, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({ writes: [writeObj] }),
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timer);
      }
    };

    try {
      let resp = await doWrite(initialToken);
      if (resp.status === 401 && serviceToken) {
        const refreshed = await getFirestoreServiceAccessToken(true);
        if (refreshed) resp = await doWrite(refreshed);
      }
      if (!resp.ok && resp.status !== 404 && resp.status !== 409) {
        const body = await resp.text().catch(() => '');
        console.warn(`[RBAC/Firestore] Upsert staff (${createMode ? 'create' : 'update'}) failed (${resp.status}):`, body.slice(0, 260));
      }
      return resp.status;
    } catch (err) {
      console.warn('[RBAC/Firestore] Upsert staff error:', err);
      return 0;
    }
  };

  let status = await runWrite(isNew);
  if (!isNew && status === 404) {
    status = await runWrite(true);
  } else if (isNew && status === 409) {
    status = await runWrite(false);
  }
  return status >= 200 && status < 300;
}

async function deleteStaffAccountFromFirestore(
  firebaseCfg: FirebaseRbacConfig | null,
  superAdminIdToken: string,
  staffId: string
): Promise<boolean> {
  if (!firebaseCfg?.projectId || !staffId) return false;
  const serviceToken = await getFirestoreServiceAccessToken();
  const initialToken = serviceToken || superAdminIdToken;
  if (!initialToken) return false;
  const dbId = firebaseCfg.firestoreDatabaseId || '(default)';
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseCfg.projectId
  )}/databases/${encodeURIComponent(dbId)}/documents/staffAccounts/${encodeURIComponent(staffId)}`;

  const doDelete = async (token: string): Promise<globalThis.Response> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    try {
      return await fetch(url, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  };

  try {
    let resp = await doDelete(initialToken);
    if (resp.status === 401 && serviceToken) {
      const refreshed = await getFirestoreServiceAccessToken(true);
      if (refreshed) resp = await doDelete(refreshed);
    }
    return resp.ok || resp.status === 404;
  } catch (err) {
    console.warn('[RBAC/Firestore] Delete staff error:', err);
    return false;
  }
}

async function syncStaffCacheWithFirestore(
  firebaseCfg: FirebaseRbacConfig | null,
  superAdminIdToken: string
): Promise<boolean> {
  const remoteList = await listStaffAccountsFromFirestore(firebaseCfg, superAdminIdToken);
  if (remoteList === null) return false;

  const byId = new Map<string, ServerStaffRecord>();
  const remoteIds = new Set<string>();
  for (const r of remoteList) {
    remoteIds.add(r.id);
    byId.set(r.id, r);
  }

  let changed = false;
  for (const local of dbCache.staffAccounts) {
    if (deletedStaffIds.has(local.id)) continue;
    const remote = byId.get(local.id);
    if (!remote) {
      // Backfill legacy local-only executive account into Firestore
      byId.set(local.id, local);
      void upsertStaffAccountToFirestore(firebaseCfg, superAdminIdToken, local, true);
      changed = true;
    } else {
      const localMs = Date.parse(local.updatedAt || '') || 0;
      const remoteMs = Date.parse(remote.updatedAt || '') || 0;
      if (localMs > remoteMs) {
        byId.set(local.id, local);
      }
    }
  }

  const merged = Array.from(byId.values()).sort(
    (a, b) => (Date.parse(b.createdAt || '') || 0) - (Date.parse(a.createdAt || '') || 0)
  );
  if (merged.length !== dbCache.staffAccounts.length || changed || remoteIds.size > 0) {
    dbCache.staffAccounts = merged;
    saveDatabase(dbCache);
  }
  return true;
}

function appendAuditLog(entry: Omit<ServerAuditLog, 'id' | 'timestamp'>): ServerAuditLog {
  const log: ServerAuditLog = {
    id: `AUD-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    timestamp: new Date().toISOString(),
    ...entry,
  };
  dbCache.auditLogs = [log, ...dbCache.auditLogs].slice(0, 1000);
  return log;
}

export function maskPhoneServer(rawPhone: unknown): string {
  const s = typeof rawPhone === 'string' ? rawPhone.trim() : '';
  if (!s) return '';
  if (s.includes('****')) return s;
  const digits = s.replace(/\D/g, '');
  if (digits.length < 4) return '******';
  if (digits.length <= 6) return `${digits.slice(0, 1)}****${digits.slice(-1)}`;
  const localTen = digits.length > 10 ? digits.slice(-10) : digits;
  const firstTwo = localTen.slice(0, 2);
  const lastTwo = localTen.slice(-2);
  return `${firstTwo}${'*'.repeat(Math.max(4, localTen.length - 4))}${lastTwo}`;
}

export function maskEmailServer(rawEmail: unknown): string {
  const s = typeof rawEmail === 'string' ? rawEmail.trim() : '';
  if (!s) return '';
  if (s.includes('****@')) return s;
  const atIdx = s.indexOf('@');
  if (atIdx <= 0) return '****';
  const domain = s.slice(atIdx + 1);
  return `${s[0]}****@${domain}`;
}

function maskContactServer(rawContact: unknown): string {
  const s = typeof rawContact === 'string' ? rawContact.trim() : '';
  if (!s) return '';
  if (s.includes('@')) return maskEmailServer(s);
  return maskPhoneServer(s);
}

function redactSettingsForExecutive(raw: Record<string, unknown>): Record<string, unknown> {
  return {
    storeName: typeof raw.storeName === 'string' ? raw.storeName : 'Sahaj Capital Automobile',
    tagline: typeof raw.tagline === 'string' ? raw.tagline : '',
    freeShippingAbove: typeof raw.freeShippingAbove === 'number' ? raw.freeShippingAbove : 1499,
    standardShippingFee: typeof raw.standardShippingFee === 'number' ? raw.standardShippingFee : 99,
    categories: Array.isArray(raw.categories) ? raw.categories : [],
    categoryPriorityOrder: Array.isArray(raw.categoryPriorityOrder)
      ? raw.categoryPriorityOrder
      : [],
    homePriorityCategories: Array.isArray(raw.homePriorityCategories)
      ? raw.homePriorityCategories
      : [],
  };
}

function buildDlpMaskedWorkspace(snapshot: WorkspaceSnapshot) {
  const orders = (Array.isArray(snapshot.orders) ? snapshot.orders : [])
    .filter((order) => order?.isDeleted !== true)
    .map((order) => {
      const rawCust =
        order && typeof order.customer === 'object' && order.customer !== null
          ? (order.customer as Record<string, unknown>)
          : {};
      return {
        ...order,
        razorpayPaymentId: undefined,
        razorpay_payment_id: undefined,
        transactionRef: order.transactionRef ? 'REDACTED' : undefined,
        customer: {
          ...rawCust,
          phone: maskPhoneServer(rawCust.phone),
          email: maskEmailServer(rawCust.email),
        },
      };
    });

  const walkInSales = (Array.isArray(snapshot.walkInSales) ? snapshot.walkInSales : []).map(
    (sale) => ({
      ...sale,
      phone: maskPhoneServer(sale.phone),
      email: sale.email ? maskEmailServer(sale.email) : undefined,
      transactionRef: sale.transactionRef ? 'REDACTED' : undefined,
    })
  );

  const customerAccounts = (
    Array.isArray(snapshot.customerAccounts) ? snapshot.customerAccounts : []
  ).map((acc) => ({
    ...acc,
    password: '',
    phone: maskPhoneServer(acc.phone),
    email: maskEmailServer(acc.email),
  }));

  const returnRequests = (
    Array.isArray(snapshot.returnRequests) ? snapshot.returnRequests : []
  ).map((req) => ({
    ...req,
    contact: maskContactServer(req.contact),
    phone: req.phone ? maskPhoneServer(req.phone) : undefined,
    email: req.email ? maskEmailServer(req.email) : undefined,
    refundUpiOrBank: req.refundUpiOrBank ? 'REDACTED' : undefined,
    refundRef: req.refundRef ? 'REDACTED' : undefined,
  }));

  const teamMembers = (Array.isArray(snapshot.teamMembers) ? snapshot.teamMembers : []).map(
    (m) => ({
      ...m,
      phone: m.phone ? maskPhoneServer(m.phone) : undefined,
      whatsapp: m.whatsapp ? maskPhoneServer(m.whatsapp) : undefined,
    })
  );

  return {
    products: Array.isArray(snapshot.products) ? snapshot.products : [],
    orders,
    walkInSales,
    customerAccounts,
    returnRequests,
    categories: Array.isArray(snapshot.categories) ? snapshot.categories : [],
    teamMembers,
    blogs: Array.isArray(snapshot.blogs) ? snapshot.blogs : [],
    settings: redactSettingsForExecutive(snapshot.settings || {}),
    updatedAt: snapshot.updatedAt,
  };
}

function isStrictWebpUrlServer(raw: string): boolean {
  const s = raw.trim();
  if (!s || /^data:/i.test(s)) return false;
  if (/^\/assets\/[^\s?#]+\.webp(?:[?#][^\s]*)?$/i.test(s)) return true;
  try {
    const u = new URL(s);
    if (u.protocol !== 'https:') return false;
    return /\.webp$/i.test(u.pathname);
  } catch {
    return false;
  }
}

export function getActiveStaffSessionFromHeader(
  authHeader: string | undefined
): { session: StaffSessionEntry; staff: ServerStaffRecord } | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token || revokedStaffTokens.has(token)) return null;

  let session = staffSessions.get(token) || null;
  if (!session) {
    session = verifySignedStaffToken(token);
  }
  if (!session) return null;
  if (session.expiresAt < Date.now()) {
    staffSessions.delete(token);
    return null;
  }

  const revokedBefore = revokedStaffBeforeMs.get(session.staffId);
  if (revokedBefore && session.createdAt <= revokedBefore) {
    staffSessions.delete(token);
    return null;
  }
  if (deletedStaffIds.has(session.staffId)) {
    staffSessions.delete(token);
    return null;
  }

  const staff = dbCache.staffAccounts.find((s) => s.id === session.staffId);
  if (staff) {
    if (staff.status !== 'Active') {
      staffSessions.delete(token);
      return null;
    }
    if (staff.passwordChangedAt) {
      const changedMs = Date.parse(staff.passwordChangedAt);
      if (Number.isFinite(changedMs) && session.createdAt + 1000 < changedMs) {
        staffSessions.delete(token);
        return null;
      }
    }
    return { session, staff };
  }

  // After a cold server restart (empty local cache), accept valid HMAC-signed active session
  // until the Super Admin refreshes/syncs the staff registry.
  if (dbCache.staffAccounts.length === 0 && token.startsWith(`${STAFF_TOKEN_PREFIX}.`)) {
    const ephemeralStaff: ServerStaffRecord = {
      id: session.staffId,
      name: session.name,
      email: session.email,
      passwordSalt: '',
      passwordHash: '',
      status: 'Active',
      createdAt: new Date(session.createdAt).toISOString(),
      updatedAt: new Date(session.createdAt).toISOString(),
      createdBy: SUPER_ADMIN_EMAIL,
    };
    return { session, staff: ephemeralStaff };
  }

  staffSessions.delete(token);
  return null;
}

function revokeStaffTokensById(staffId: string) {
  revokedStaffBeforeMs.set(staffId, Date.now());
  for (const [token, session] of staffSessions.entries()) {
    if (session.staffId === staffId) {
      staffSessions.delete(token);
      revokedStaffTokens.add(token);
    }
  }
}

export function registerRbacRoutes(
  app: Express,
  isSuperAdminToken: (authHeader: string | undefined) => Promise<boolean>,
  firebaseCfg: FirebaseRbacConfig | null = null
) {
  const requireSuperAdmin = async (req: Request, res: Response): Promise<boolean> => {
    const ok = await isSuperAdminToken(req.headers.authorization);
    if (!ok) {
      res.status(403).json({ error: 'Super Admin authentication required.' });
      return false;
    }
    return true;
  };

  // ============================================================================
  // EXECUTIVE / STAFF AUTHENTICATION ROUTES
  // ============================================================================
  app.post('/api/staff/login', (req: Request, res: Response) => {
    dbCache = loadDatabase();
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    if (email === SUPER_ADMIN_EMAIL) {
      res.status(403).json({ error: 'Use Super Admin sign in for the owner account.' });
      return;
    }

    const staff = dbCache.staffAccounts.find((s) => s.email.toLowerCase() === email);
    if (!staff) {
      if (dbCache.staffAccounts.length === 0) {
        res.status(503).json({
          error:
            'Staff accounts are syncing after a server restart. Please ask Super Admin to open the Admin Panel once, then try signing in again.',
        });
        return;
      }
      res.status(401).json({ error: 'Invalid staff email or password.' });
      return;
    }

    const computedExact = hashPassword(password, staff.passwordSalt);
    let passwordMatches = safeEqualHex(computedExact.hash, staff.passwordHash);
    if (!passwordMatches && password.trim() !== password && password.trim().length > 0) {
      const computedTrimmed = hashPassword(password.trim(), staff.passwordSalt);
      passwordMatches = safeEqualHex(computedTrimmed.hash, staff.passwordHash);
    }
    if (!passwordMatches) {
      res.status(401).json({ error: 'Invalid staff email or password.' });
      return;
    }

    if (staff.status !== 'Active') {
      res.status(403).json({ error: 'This staff account is Inactive. Contact the Super Admin.' });
      return;
    }

    const now = Date.now();
    const sessionEntry: StaffSessionEntry = {
      staffId: staff.id,
      email: staff.email,
      name: staff.name,
      createdAt: now,
      expiresAt: now + STAFF_SESSION_TTL_MS,
    };
    const token = createSignedStaffToken(sessionEntry);
    staffSessions.set(token, sessionEntry);

    staff.lastLoginAt = new Date(now).toISOString();
    appendAuditLog({
      eventType: 'executive_login',
      actorEmail: staff.email,
      actorName: staff.name,
      actorRole: 'executive',
      summary: `Executive ${staff.name} (${staff.email}) signed in`,
    });
    saveDatabase(dbCache);

    res.json({
      success: true,
      token,
      expiresInMs: STAFF_SESSION_TTL_MS,
      role: 'executive',
      staff: sanitizeStaffPublic(staff),
    });
  });

  app.post('/api/staff/logout', (req: Request, res: Response) => {
    const authHeader = req.headers.authorization || '';
    if (authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      staffSessions.delete(token);
      revokedStaffTokens.add(token);
    }
    res.json({ success: true });
  });

  app.get('/api/staff/me', (req: Request, res: Response) => {
    const active = getActiveStaffSessionFromHeader(req.headers.authorization);
    if (!active) {
      res.status(401).json({ error: 'Unauthorized or expired staff session.' });
      return;
    }
    res.json({ role: 'executive', staff: sanitizeStaffPublic(active.staff) });
  });

  // Masked + secret-stripped workspace for Executive sessions ONLY
  app.get('/api/staff/workspace', (req: Request, res: Response) => {
    const active = getActiveStaffSessionFromHeader(req.headers.authorization);
    if (!active) {
      res.status(401).json({ error: 'Active executive session required.' });
      return;
    }

    const masked = buildDlpMaskedWorkspace(dbCache.workspaceSnapshot);
    const myRequests = dbCache.approvalRequests.filter(
      (r) => r.requestedByEmail.toLowerCase() === active.staff.email.toLowerCase()
    );

    res.json({
      ...masked,
      myApprovalRequests: myRequests,
    });
  });

  // Strictly CREATE-ONLY endpoint for Executives (rejects edits/deletes)
  app.post('/api/staff/entries', (req: Request, res: Response) => {
    const active = getActiveStaffSessionFromHeader(req.headers.authorization);
    if (!active) {
      res.status(401).json({ error: 'Active executive session required.' });
      return;
    }

    const entryType = req.body?.entryType;
    const rawPayload = req.body?.payload;
    if (
      !['product', 'walkin_sale', 'customer', 'return'].includes(String(entryType)) ||
      !rawPayload ||
      typeof rawPayload !== 'object'
    ) {
      res.status(400).json({ error: 'Invalid entry type or payload.' });
      return;
    }

    const staff = active.staff;
    const createdBy = `${staff.name} (${staff.email})`;
    const createdByEmail = staff.email;
    const nowIso = new Date().toISOString();

    if (entryType === 'product') {
      const p = rawPayload as Record<string, unknown>;
      const name = typeof p.name === 'string' ? p.name.trim().slice(0, 200) : '';
      const partNumber =
        typeof p.partNumber === 'string' ? p.partNumber.trim().slice(0, 80) : '';
      const imgs = (Array.isArray(p.images) ? p.images : [p.imageUrl])
        .map((x) => (typeof x === 'string' ? x.trim() : ''))
        .filter(Boolean);
      if (!name || !partNumber || imgs.length === 0 || !imgs.every(isStrictWebpUrlServer)) {
        res.status(400).json({
          error: 'Valid part name, part number, and lightweight .webp image URL(s) are required.',
        });
        return;
      }
      const newId = `part-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
      const record: Record<string, unknown> = {
        ...p,
        id: newId,
        name,
        partNumber,
        imageUrl: imgs[0],
        images: imgs.slice(0, 10),
        rating: 5,
        reviewCount: 1,
        createdAt: nowIso,
        createdBy,
        createdByEmail,
      };
      dbCache.workspaceSnapshot.products = [record, ...dbCache.workspaceSnapshot.products];
      dbCache.pendingExecutiveEntries.push({
        id: newId,
        entryType: 'product',
        payload: record,
        createdBy,
        createdByEmail,
        createdAt: nowIso,
      });
      appendAuditLog({
        eventType: 'entry_created',
        actorEmail: createdByEmail,
        actorName: staff.name,
        actorRole: 'executive',
        targetType: 'product',
        targetId: newId,
        targetName: name,
        summary: `Added new spare part "${name}" (${partNumber})`,
      });
      saveDatabase(dbCache);
      res.status(201).json({ success: true, entry: record });
      return;
    }

    if (entryType === 'walkin_sale') {
      const s = rawPayload as Record<string, unknown>;
      const customerName =
        typeof s.customerName === 'string' ? s.customerName.trim().slice(0, 120) : '';
      if (!customerName || !Array.isArray(s.items) || s.items.length === 0) {
        res.status(400).json({ error: 'Customer name and at least one item are required.' });
        return;
      }
      const newId = `SCA-SHOP-${Math.floor(10000 + Math.random() * 90000)}`;
      const record: Record<string, unknown> = {
        ...s,
        id: newId,
        invoiceNumber:
          typeof s.invoiceNumber === 'string' && s.invoiceNumber.trim()
            ? s.invoiceNumber.trim()
            : `INV-${newId}`,
        customerName,
        createdAt: nowIso,
        createdBy,
        createdByEmail,
      };
      dbCache.workspaceSnapshot.walkInSales = [record, ...dbCache.workspaceSnapshot.walkInSales];
      dbCache.pendingExecutiveEntries.push({
        id: newId,
        entryType: 'walkin_sale',
        payload: record,
        createdBy,
        createdByEmail,
        createdAt: nowIso,
      });
      appendAuditLog({
        eventType: 'entry_created',
        actorEmail: createdByEmail,
        actorName: staff.name,
        actorRole: 'executive',
        targetType: 'walkin_sale',
        targetId: newId,
        targetName: String(record.invoiceNumber),
        summary: `Created Walk-In Sale ${String(record.invoiceNumber)} (₹${Number(record.total) || 0})`,
      });
      saveDatabase(dbCache);
      res.status(201).json({
        success: true,
        entry: {
          ...record,
          phone: maskPhoneServer(record.phone),
          email: record.email ? maskEmailServer(record.email) : undefined,
        },
      });
      return;
    }

    if (entryType === 'customer') {
      const c = rawPayload as Record<string, unknown>;
      const name = typeof c.name === 'string' ? c.name.trim().slice(0, 120) : '';
      const email = typeof c.email === 'string' ? c.email.trim().toLowerCase().slice(0, 120) : '';
      const phone = typeof c.phone === 'string' ? c.phone.trim().slice(0, 30) : '';
      if (!name || (!email && !phone)) {
        res.status(400).json({ error: 'Customer name and phone or email are required.' });
        return;
      }
      const newId = `cust-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
      const record: Record<string, unknown> = {
        ...c,
        id: newId,
        name,
        email,
        phone,
        password: '',
        createdAt: nowIso,
        createdBy,
        createdByEmail,
      };
      dbCache.workspaceSnapshot.customerAccounts = [
        record,
        ...dbCache.workspaceSnapshot.customerAccounts,
      ];
      dbCache.pendingExecutiveEntries.push({
        id: newId,
        entryType: 'customer',
        payload: record,
        createdBy,
        createdByEmail,
        createdAt: nowIso,
      });
      appendAuditLog({
        eventType: 'entry_created',
        actorEmail: createdByEmail,
        actorName: staff.name,
        actorRole: 'executive',
        targetType: 'customer',
        targetId: newId,
        targetName: name,
        summary: `Added customer profile "${name}"`,
      });
      saveDatabase(dbCache);
      res.status(201).json({
        success: true,
        entry: {
          ...record,
          phone: maskPhoneServer(record.phone),
          email: maskEmailServer(record.email),
        },
      });
      return;
    }

    // return request
    const r = rawPayload as Record<string, unknown>;
    const orderNumber =
      typeof r.orderNumber === 'string' ? r.orderNumber.trim().slice(0, 80) : '';
    const customerName =
      typeof r.customerName === 'string' ? r.customerName.trim().slice(0, 120) : '';
    const contact = typeof r.contact === 'string' ? r.contact.trim().slice(0, 120) : '';
    const itemDetails =
      typeof r.itemDetails === 'string' ? r.itemDetails.trim().slice(0, 300) : '';
    if (!orderNumber || !customerName || !contact || !itemDetails) {
      res.status(400).json({ error: 'Order number, customer name, contact, and part details are required.' });
      return;
    }
    const newId = `RET-${Date.now().toString().slice(-6)}`;
    const record: Record<string, unknown> = {
      ...r,
      id: newId,
      orderNumber,
      customerName,
      contact,
      itemDetails,
      status: 'review',
      refundAmount: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
      createdBy,
      createdByEmail,
    };
    dbCache.workspaceSnapshot.returnRequests = [record, ...dbCache.workspaceSnapshot.returnRequests];
    dbCache.pendingExecutiveEntries.push({
      id: newId,
      entryType: 'return',
      payload: record,
      createdBy,
      createdByEmail,
      createdAt: nowIso,
    });
    appendAuditLog({
      eventType: 'entry_created',
      actorEmail: createdByEmail,
      actorName: staff.name,
      actorRole: 'executive',
      targetType: 'return',
      targetId: newId,
      targetName: `Order #${orderNumber}`,
      summary: `Logged return/exchange request ${newId} for Order #${orderNumber}`,
    });
    saveDatabase(dbCache);
    res.status(201).json({
      success: true,
      entry: {
        ...record,
        contact: maskContactServer(record.contact),
        phone: record.phone ? maskPhoneServer(record.phone) : undefined,
        email: record.email ? maskEmailServer(record.email) : undefined,
      },
    });
  });

  // Explicitly block any PUT/PATCH/DELETE attempt by an Executive against /api/staff/entries
  app.all('/api/staff/entries/*', (req: Request, res: Response) => {
    res.status(403).json({
      error: 'Executives cannot edit or delete records. Please submit a change/delete request.',
    });
  });

  // Submit Approval Request (Executive or Staff)
  app.post('/api/staff/approval-requests', (req: Request, res: Response) => {
    const active = getActiveStaffSessionFromHeader(req.headers.authorization);
    if (!active) {
      res.status(401).json({ error: 'Active executive session required.' });
      return;
    }

    const itemType = req.body?.itemType as ApprovalItemType;
    const actionType = req.body?.actionType as ApprovalActionType;
    const itemId = typeof req.body?.itemId === 'string' ? req.body.itemId.trim().slice(0, 128) : '';
    const itemName =
      typeof req.body?.itemName === 'string' ? req.body.itemName.trim().slice(0, 200) : '';
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 500) : '';
    const proposedChanges =
      typeof req.body?.proposedChanges === 'string'
        ? req.body.proposedChanges.trim().slice(0, 500)
        : undefined;

    const validItemTypes: ApprovalItemType[] = [
      'product',
      'order',
      'walkin_sale',
      'customer',
      'return',
      'category',
      'team',
      'blog',
    ];
    if (
      !validItemTypes.includes(itemType) ||
      (actionType !== 'edit' && actionType !== 'delete') ||
      !itemId ||
      !itemName ||
      reason.length < 3
    ) {
      res.status(400).json({ error: 'Item details and a short reason are required.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const requestRecord: ServerApprovalRequest = {
      id: `REQ-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
      itemType,
      actionType,
      itemId,
      itemName,
      reason,
      ...(proposedChanges ? { proposedChanges } : {}),
      status: 'pending',
      requestedByName: active.staff.name,
      requestedByEmail: active.staff.email,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    dbCache.approvalRequests = [requestRecord, ...dbCache.approvalRequests].slice(0, 500);
    appendAuditLog({
      eventType: 'request_submitted',
      actorEmail: active.staff.email,
      actorName: active.staff.name,
      actorRole: 'executive',
      targetType: itemType,
      targetId: itemId,
      targetName: itemName,
      summary: `Submitted ${actionType.toUpperCase()} request for ${itemType} "${itemName}"`,
      details: `Reason: ${reason}${proposedChanges ? ` · Notes: ${proposedChanges}` : ''}`,
    });
    saveDatabase(dbCache);

    res.status(201).json({ success: true, request: requestRecord });
  });

  // ============================================================================
  // SUPER ADMIN RBAC ROUTES (Strictly vidurtyagi2@gmail.com only)
  // ============================================================================

  // Sync StoreSnapshot from Super Admin session + return pending Executive entries
  app.post('/api/rbac/sync-snapshot', async (req: Request, res: Response) => {
    if (!(await requireSuperAdmin(req, res))) return;
    const superAdminIdToken = extractBearerToken(req.headers.authorization);
    await syncStaffCacheWithFirestore(firebaseCfg, superAdminIdToken);

    const body = req.body || {};
    const pendingEntries = [...dbCache.pendingExecutiveEntries];

    // Update snapshot from live Super Admin catalog/orders/etc., preserving any not-yet-synced executive entries
    if (Array.isArray(body.products)) dbCache.workspaceSnapshot.products = body.products;
    if (Array.isArray(body.orders)) dbCache.workspaceSnapshot.orders = body.orders;
    if (Array.isArray(body.walkInSales)) dbCache.workspaceSnapshot.walkInSales = body.walkInSales;
    if (Array.isArray(body.customerAccounts)) {
      dbCache.workspaceSnapshot.customerAccounts = body.customerAccounts.map(
        (c: Record<string, unknown>) => ({ ...c, password: '' })
      );
    }
    if (Array.isArray(body.returnRequests)) {
      dbCache.workspaceSnapshot.returnRequests = body.returnRequests;
    }
    if (Array.isArray(body.categories)) dbCache.workspaceSnapshot.categories = body.categories;
    if (Array.isArray(body.teamMembers)) dbCache.workspaceSnapshot.teamMembers = body.teamMembers;
    if (Array.isArray(body.blogs)) dbCache.workspaceSnapshot.blogs = body.blogs;
    if (body.settings && typeof body.settings === 'object') {
      dbCache.workspaceSnapshot.settings = redactSettingsForExecutive(
        body.settings as Record<string, unknown>
      );
    }
    dbCache.workspaceSnapshot.updatedAt = new Date().toISOString();

    // Clear queued entries once handed to Super Admin to merge & persist
    if (Array.isArray(body.acknowledgedEntryIds) && body.acknowledgedEntryIds.length > 0) {
      const ackSet = new Set(body.acknowledgedEntryIds.map(String));
      dbCache.pendingExecutiveEntries = dbCache.pendingExecutiveEntries.filter(
        (e) => !ackSet.has(e.id)
      );
    }

    saveDatabase(dbCache);
    res.json({
      success: true,
      pendingEntries,
      pendingApprovalsCount: dbCache.approvalRequests.filter((r) => r.status === 'pending').length,
    });
  });

  // List Staff Accounts (never returns passwordHash/passwordSalt)
  app.get('/api/rbac/staff', async (req: Request, res: Response) => {
    dbCache = loadDatabase();
    if (!(await requireSuperAdmin(req, res))) return;
    const superAdminIdToken = extractBearerToken(req.headers.authorization);
    const firestoreSynced = await syncStaffCacheWithFirestore(firebaseCfg, superAdminIdToken);
    res.json({
      staff: dbCache.staffAccounts.map(sanitizeStaffPublic),
      firestoreSynced,
    });
  });

  // Create Executive Account
  app.post('/api/rbac/staff', async (req: Request, res: Response) => {
    dbCache = loadDatabase();
    if (!(await requireSuperAdmin(req, res))) return;
    const superAdminIdToken = extractBearerToken(req.headers.authorization);
    await syncStaffCacheWithFirestore(firebaseCfg, superAdminIdToken);

    const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 100) : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';
    const password = rawPassword.trim();
    const status: StaffStatus = req.body?.status === 'Inactive' ? 'Inactive' : 'Active';

    if (!name || !email || !email.includes('@')) {
      res.status(400).json({ error: 'Valid staff name and email address are required.' });
      return;
    }
    if (email === SUPER_ADMIN_EMAIL) {
      res.status(400).json({ error: 'Cannot create a staff account with the Super Admin email.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    if (dbCache.staffAccounts.some((s) => s.email.toLowerCase() === email)) {
      res.status(409).json({ error: 'A staff account with this email already exists.' });
      return;
    }

    const { salt, hash } = hashPassword(password);
    const nowIso = new Date().toISOString();
    const rec: ServerStaffRecord = {
      id: `STF-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
      name,
      email,
      passwordSalt: salt,
      passwordHash: hash,
      status,
      createdAt: nowIso,
      updatedAt: nowIso,
      createdBy: SUPER_ADMIN_EMAIL,
      passwordChangedAt: nowIso,
    };

    deletedStaffIds.delete(rec.id);
    dbCache.staffAccounts = [rec, ...dbCache.staffAccounts];
    appendAuditLog({
      eventType: 'staff_created',
      actorEmail: SUPER_ADMIN_EMAIL,
      actorName: 'Super Admin',
      actorRole: 'super_admin',
      targetType: 'staff',
      targetId: rec.id,
      targetName: `${rec.name} (${rec.email})`,
      summary: `Created executive account for ${rec.name} (${rec.email}) [${rec.status}]`,
    });
    saveDatabase(dbCache);
    const firestoreSynced = await upsertStaffAccountToFirestore(
      firebaseCfg,
      superAdminIdToken,
      rec,
      true
    );

    res.status(201).json({
      success: true,
      staff: sanitizeStaffPublic(rec),
      firestoreSynced,
    });
  });

  // Update Executive Account (Name, Status, Password Reset)
  app.patch('/api/rbac/staff/:id', async (req: Request, res: Response) => {
    if (!(await requireSuperAdmin(req, res))) return;
    dbCache = loadDatabase();
    const superAdminIdToken = extractBearerToken(req.headers.authorization);
    await syncStaffCacheWithFirestore(firebaseCfg, superAdminIdToken);

    const targetId = req.params.id;
    const rec = dbCache.staffAccounts.find((s) => s.id === targetId);
    if (!rec) {
      res.status(404).json({ error: 'Staff account not found.' });
      return;
    }

    const nextName =
      typeof req.body?.name === 'string' && req.body.name.trim()
        ? req.body.name.trim().slice(0, 100)
        : undefined;
    const nextStatus =
      req.body?.status === 'Active' || req.body?.status === 'Inactive'
        ? (req.body.status as StaffStatus)
        : undefined;
    const rawNewPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    const newPassword = rawNewPassword.trim();

    const changes: string[] = [];
    if (nextName && nextName !== rec.name) {
      rec.name = nextName;
      changes.push(`name updated`);
    }
    if (nextStatus && nextStatus !== rec.status) {
      rec.status = nextStatus;
      changes.push(`status → ${nextStatus}`);
      if (nextStatus === 'Inactive') {
        revokeStaffTokensById(rec.id);
      }
    }
    if (rawNewPassword) {
      if (newPassword.length < 6) {
        res.status(400).json({ error: 'New password must be at least 6 characters.' });
        return;
      }
      const { salt, hash } = hashPassword(newPassword);
      rec.passwordSalt = salt;
      rec.passwordHash = hash;
      rec.passwordChangedAt = new Date().toISOString();
      revokeStaffTokensById(rec.id);
      appendAuditLog({
        eventType: 'staff_password_reset',
        actorEmail: SUPER_ADMIN_EMAIL,
        actorName: 'Super Admin',
        actorRole: 'super_admin',
        targetType: 'staff',
        targetId: rec.id,
        targetName: `${rec.name} (${rec.email})`,
        summary: `Reset password for executive ${rec.name} (${rec.email})`,
      });
    }

    rec.updatedAt = new Date().toISOString();
    if (changes.length > 0) {
      appendAuditLog({
        eventType: 'staff_updated',
        actorEmail: SUPER_ADMIN_EMAIL,
        actorName: 'Super Admin',
        actorRole: 'super_admin',
        targetType: 'staff',
        targetId: rec.id,
        targetName: `${rec.name} (${rec.email})`,
        summary: `Updated executive ${rec.name} (${changes.join(', ')})`,
      });
    }

    saveDatabase(dbCache);
    const firestoreSynced = await upsertStaffAccountToFirestore(
      firebaseCfg,
      superAdminIdToken,
      rec,
      false
    );
    res.json({ success: true, staff: sanitizeStaffPublic(rec), firestoreSynced });
  });

  // Delete Executive Account
  app.delete('/api/rbac/staff/:id', async (req: Request, res: Response) => {
    if (!(await requireSuperAdmin(req, res))) return;
    dbCache = loadDatabase();
    const superAdminIdToken = extractBearerToken(req.headers.authorization);

    const targetId = req.params.id;
    const idx = dbCache.staffAccounts.findIndex((s) => s.id === targetId);
    let removedName = targetId;
    if (idx !== -1) {
      const removed = dbCache.staffAccounts[idx];
      removedName = `${removed.name} (${removed.email})`;
      dbCache.staffAccounts.splice(idx, 1);
    }
    deletedStaffIds.add(targetId);
    revokeStaffTokensById(targetId);

    const firestoreDeleted = await deleteStaffAccountFromFirestore(
      firebaseCfg,
      superAdminIdToken,
      targetId
    );
    if (idx === -1 && !firestoreDeleted) {
      res.status(404).json({ error: 'Staff account not found.' });
      return;
    }

    appendAuditLog({
      eventType: 'staff_deleted',
      actorEmail: SUPER_ADMIN_EMAIL,
      actorName: 'Super Admin',
      actorRole: 'super_admin',
      targetType: 'staff',
      targetId,
      targetName: removedName,
      summary: `Deleted executive account ${removedName}`,
    });
    saveDatabase(dbCache);

    res.json({ success: true, firestoreSynced: firestoreDeleted });
  });

  // List All Approval Requests
  app.get('/api/rbac/approvals', async (req: Request, res: Response) => {
    if (!(await requireSuperAdmin(req, res))) return;
    res.json({ requests: dbCache.approvalRequests });
  });

  // Approve / Reject Approval Request (Super Admin Only)
  app.post('/api/rbac/approvals/:id/decide', async (req: Request, res: Response) => {
    if (!(await requireSuperAdmin(req, res))) return;

    const requestId = req.params.id;
    const decision = req.body?.decision === 'approve' ? 'approved' : req.body?.decision === 'reject' ? 'rejected' : null;
    const decisionNote =
      typeof req.body?.decisionNote === 'string' ? req.body.decisionNote.trim().slice(0, 300) : undefined;

    if (!decision) {
      res.status(400).json({ error: 'Decision must be "approve" or "reject".' });
      return;
    }

    const target = dbCache.approvalRequests.find((r) => r.id === requestId);
    if (!target) {
      res.status(404).json({ error: 'Approval request not found.' });
      return;
    }
    if (target.status !== 'pending') {
      res.status(409).json({ error: `Request has already been ${target.status}.` });
      return;
    }

    const nowIso = new Date().toISOString();
    target.status = decision;
    target.decidedBy = SUPER_ADMIN_EMAIL;
    target.decidedAt = nowIso;
    target.updatedAt = nowIso;
    if (decisionNote) target.decisionNote = decisionNote;

    // If approved & delete, also immediately remove from server workspaceSnapshot
    if (decision === 'approved' && target.actionType === 'delete') {
      const snap = dbCache.workspaceSnapshot;
      if (target.itemType === 'product') {
        snap.products = snap.products.filter((p) => p.id !== target.itemId);
      } else if (target.itemType === 'order') {
        snap.orders = snap.orders.filter((o) => o.id !== target.itemId);
      } else if (target.itemType === 'walkin_sale') {
        snap.walkInSales = snap.walkInSales.filter((s) => s.id !== target.itemId);
      } else if (target.itemType === 'customer') {
        snap.customerAccounts = snap.customerAccounts.filter((c) => c.id !== target.itemId);
      } else if (target.itemType === 'return') {
        snap.returnRequests = snap.returnRequests.filter((r) => r.id !== target.itemId);
      } else if (target.itemType === 'team') {
        snap.teamMembers = snap.teamMembers.filter((m) => m.id !== target.itemId);
      } else if (target.itemType === 'blog') {
        snap.blogs = snap.blogs.filter((b) => b.id !== target.itemId);
      }
      snap.updatedAt = nowIso;
    }

    appendAuditLog({
      eventType: decision === 'approved' ? 'request_approved' : 'request_rejected',
      actorEmail: SUPER_ADMIN_EMAIL,
      actorName: 'Super Admin',
      actorRole: 'super_admin',
      targetType: target.itemType,
      targetId: target.itemId,
      targetName: target.itemName,
      summary: `${decision === 'approved' ? 'Approved' : 'Rejected'} ${target.actionType} request for ${target.itemType} "${target.itemName}"`,
      details: `Requested by ${target.requestedByName} (${target.requestedByEmail}) · Reason: ${target.reason}${decisionNote ? ` · Note: ${decisionNote}` : ''}`,
    });
    saveDatabase(dbCache);

    res.json({ success: true, request: target });
  });

  // List Audit Logs
  app.get('/api/rbac/audit-logs', async (req: Request, res: Response) => {
    if (!(await requireSuperAdmin(req, res))) return;
    res.json({ logs: dbCache.auditLogs });
  });
}
