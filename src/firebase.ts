import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  setPersistence,
  browserSessionPersistence,
} from 'firebase/auth';
import { getFirestore, doc, getDocFromServer, serverTimestamp, deleteField, Timestamp } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import {
  SparePart,
  Order,
  StoreSettings,
  TeamMember,
  BlogPost,
  WalkInSale,
  CustomerAccount,
  ReturnRequest,
} from './types';

export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const FIREBASE_DATABASE_ID = firebaseConfig.firestoreDatabaseId;
export const BOOTSTRAPPED_ADMIN_EMAIL = 'vidurtyagi2@gmail.com';
export const AUTHORIZED_ADMIN_EMAILS = [
  'vidurtyagi2@gmail.com',
] as const;

export function isAuthorizedAdminEmail(email?: string | null): boolean {
  if (typeof email !== 'string') return false;
  const normalized = email.trim().toLowerCase();
  return (AUTHORIZED_ADMIN_EMAILS as readonly string[]).includes(normalized);
}

export function isSuperAdminEmail(email?: string | null): boolean {
  return isAuthorizedAdminEmail(email);
}

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

// Enforce tab-independent session persistence so tabs in the same browser don't overwrite each other
if (typeof window !== 'undefined') {
  setPersistence(auth, browserSessionPersistence).catch((err) => {
    console.warn('[Firebase Auth] Failed to initialize browserSessionPersistence:', err);
  });
}

export { setPersistence, browserSessionPersistence };

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Startup Firestore connectivity validation
export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    // Permission denied on /test/connection still confirms live server reachability
    return true;
  }
}

// Connectivity check is invoked cleanly by StoreContext on mount.

// ============================================================================
// Defensive Payload Sanitizers (strictly synchronized with firebase-blueprint.json)
// ============================================================================
function clampStr(val: unknown, maxLen: number, fallback = ''): string {
  const raw = typeof val === 'string' ? val.trim() : '';
  return (raw || fallback).slice(0, maxLen);
}

function sanitizeDocId(raw: string, prefix: string): string {
  const cleaned = (raw || '').replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  return cleaned || `${prefix}-${Date.now()}`;
}

export function sanitizeProductForFirestore(
  part: SparePart,
  mode: 'create' | 'update',
  existingCreatedAt?: Timestamp
): Record<string, unknown> {
  const id = sanitizeDocId(part.id, 'part');
  const bikes = (Array.isArray(part.compatibleBikes) ? part.compatibleBikes : [])
    .map((b) => clampStr(b, 120))
    .filter(Boolean)
    .slice(0, 50);

  const sanitizeImageUrl = (img: unknown): string => {
    if (typeof img !== 'string') return '';
    const trimmed = img.trim();
    // Strictly prevent Base64 data:image strings from ever being saved to Firestore
    if (/^data:image\//i.test(trimmed)) {
      return '';
    }
    return clampStr(trimmed, 2000);
  };

  const images = (Array.isArray(part.images) ? part.images : [])
    .map(sanitizeImageUrl)
    .filter(Boolean)
    .slice(0, 10);

  const cleanImageUrl = sanitizeImageUrl(part.imageUrl) || images[0] || '';

  const specsRaw = part.specs || {};
  const specs: Record<string, string> = {};
  if (specsRaw.material) specs.material = clampStr(specsRaw.material, 200);
  if (specsRaw.warranty) specs.warranty = clampStr(specsRaw.warranty, 200);
  if (specsRaw.origin) specs.origin = clampStr(specsRaw.origin, 100);
  if (specsRaw.placement) specs.placement = clampStr(specsRaw.placement, 200);
  if (specsRaw.boxContents) specs.boxContents = clampStr(specsRaw.boxContents, 200);

  const base: Record<string, unknown> = {
    id,
    name: clampStr(part.name, 200, 'Spare Part'),
    partNumber: clampStr(part.partNumber, 80, `OEM-${Date.now()}`),
    category: clampStr(part.category, 80, 'Brakes'),
    brand: clampStr(part.brand, 80, 'Sahaj OEM Genuine'),
    compatibleBikes: bikes,
    isUniversal: Boolean(part.isUniversal),
    isTestProduct: Boolean(part.isTestProduct),
    price: Math.max(0, Math.min(10000000, Number(part.price) || 0)),
    mrp: Math.max(0, Math.min(10000000, Number(part.mrp) || 0)),
    stock: Math.max(0, Math.min(1000000, Math.floor(Number(part.stock) || 0))),
    imageUrl: cleanImageUrl,
    images,
    description: clampStr(part.description, 2000),
    specs,
    isGenuineOem: Boolean(part.isGenuineOem),
    rating: Math.max(0, Math.min(5, Number(part.rating) || 5)),
    reviewCount: Math.max(0, Math.min(1000000, Math.floor(Number(part.reviewCount) || 1))),
    updatedAt: serverTimestamp(),
  };

  if (part.createdBy) {
    base.createdBy = clampStr(part.createdBy, 150);
  }
  if (part.createdByEmail) {
    base.createdByEmail = clampStr(part.createdByEmail, 120).toLowerCase();
  }

  if (mode === 'create') {
    base.createdAt = serverTimestamp();
  } else if (existingCreatedAt) {
    base.createdAt = existingCreatedAt;
  }

  return base;
}

export function sanitizeOrderForFirestore(
  order: Order,
  customerUid: string,
  mode: 'create' | 'update',
  existingCreatedAt?: Timestamp
): Record<string, unknown> {
  const id = sanitizeDocId(order.id, 'SCA-ORD');
  const safeUid = sanitizeDocId(customerUid, 'user');

  const rawPhone = clampStr(order.customer?.phone, 30, '0000000000');
  const rawPin = clampStr(order.customer?.pincode, 12, '201009');
  const customer: Record<string, string> = {
    fullName: clampStr(order.customer?.fullName, 120, 'Customer'),
    phone: rawPhone.length >= 6 ? rawPhone : '0000000000',
    email: clampStr(order.customer?.email, 120),
    street: clampStr(order.customer?.street, 300, 'India'),
    city: clampStr(order.customer?.city, 100, 'Ghaziabad'),
    state: clampStr(order.customer?.state, 100, 'Uttar Pradesh'),
    pincode: rawPin.length >= 4 ? rawPin : '201009',
  };
  if (order.customer?.bikeModel) {
    customer.bikeModel = clampStr(order.customer.bikeModel, 120);
  }

  const items = (Array.isArray(order.items) && order.items.length > 0
    ? order.items
    : [{ id: 'item-1', name: 'Spare Part', partNumber: 'OEM', price: order.total || 0, quantity: 1, imageUrl: '' }]
  )
    .slice(0, 50)
    .map((item) => ({
      id: clampStr(item.id, 128, 'item'),
      name: clampStr(item.name, 200, 'Spare Part'),
      partNumber: clampStr(item.partNumber, 80, 'OEM'),
      price: Math.max(0, Math.min(10000000, Number(item.price) || 0)),
      quantity: Math.max(1, Math.min(1000, Math.floor(Number(item.quantity) || 1))),
      imageUrl:
        typeof item.imageUrl === 'string' && item.imageUrl.trim().startsWith('data:')
          ? ''
          : clampStr(item.imageUrl, 1000),
    }));

  const paymentMethod = (
    ['upi', 'card', 'netbanking', 'razorpay', 'Online (Razorpay)', 'Partial COD', 'cod'] as const
  ).includes(order.paymentMethod)
    ? order.paymentMethod
    : 'Online (Razorpay)';
  const paymentStatus = (['paid', 'Paid', 'Partial Paid', 'pending', 'failed'] as const).includes(order.paymentStatus)
    ? order.paymentStatus
    : paymentMethod === 'Partial COD'
    ? 'Partial Paid'
    : paymentMethod === 'cod'
    ? 'pending'
    : paymentMethod === 'Online (Razorpay)'
    ? 'Paid'
    : 'paid';
  const orderStatus = (['pending', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled'] as const).includes(
    order.orderStatus
  )
    ? order.orderStatus
    : 'pending';

  const safeTotal = Math.max(0, Math.min(10000000, Number(order.total) || 0));
  const resolvedPaymentMode: 'Full Prepaid' | 'Partial COD' | 'COD' =
    order.paymentMode === 'Partial COD' || paymentMethod === 'Partial COD'
      ? 'Partial COD'
      : order.paymentMode === 'COD' || paymentMethod === 'cod'
        ? 'COD'
        : 'Full Prepaid';

  const resolvedStatus: NonNullable<Order['status']> =
    order.status &&
    (['Pending Payment', 'Confirmed', 'Packed', 'Shipped', 'Delivered', 'Cancelled'] as const).includes(
      order.status
    )
      ? order.status
      : orderStatus === 'confirmed'
        ? 'Confirmed'
        : orderStatus === 'packed'
          ? 'Packed'
          : orderStatus === 'shipped'
            ? 'Shipped'
            : orderStatus === 'delivered'
              ? 'Delivered'
              : orderStatus === 'cancelled'
                ? 'Cancelled'
                : paymentStatus === 'pending'
                  ? 'Pending Payment'
                  : 'Confirmed';

  const cleanRzpPid = clampStr(order.razorpayPaymentId || order.razorpay_payment_id || '', 100);

  const payload: Record<string, unknown> = {
    id,
    customerUid: safeUid,
    date: clampStr(order.date || new Date().toISOString(), 64),
    customer,
    items,
    subtotal: Math.max(0, Math.min(10000000, Number(order.subtotal) || 0)),
    discount: Math.max(0, Math.min(10000000, Number(order.discount) || 0)),
    shippingFee: Math.max(0, Math.min(100000, Number(order.shippingFee) || 0)),
    total: safeTotal,
    paymentMethod,
    paymentMode: resolvedPaymentMode,
    paymentStatus,
    orderStatus,
    status: resolvedStatus,
    trackingNumber: clampStr(order.trackingNumber || '', 80),
    transactionRef: clampStr(order.transactionRef || '', 120),
    razorpayPaymentId: cleanRzpPid,
    razorpay_payment_id: cleanRzpPid,
    updatedAt: serverTimestamp(),
  };

  if (typeof order.advancePaid === 'number' && Number.isFinite(order.advancePaid)) {
    payload.advancePaid = Math.max(0, Math.min(10000000, order.advancePaid));
  }
  if (typeof order.codBalanceDue === 'number' && Number.isFinite(order.codBalanceDue)) {
    payload.codBalanceDue = Math.max(0, Math.min(10000000, order.codBalanceDue));
  }
  if (typeof order.refundDueIfAny === 'number' && Number.isFinite(order.refundDueIfAny)) {
    payload.refundDueIfAny = Math.max(0, Math.min(10000000, order.refundDueIfAny));
  }

  if (order.customerId) payload.customerId = clampStr(order.customerId, 128);
  if (order.courierName) payload.courierName = clampStr(order.courierName, 100);
  if (order.fshipOrderId) payload.fshipOrderId = clampStr(order.fshipOrderId, 80);
  if (typeof order.pickupRegistered === 'boolean') payload.pickupRegistered = order.pickupRegistered;
  if (order.invoiceNumber) payload.invoiceNumber = clampStr(order.invoiceNumber, 64);
  if (order.customerGstin) payload.customerGstin = clampStr(order.customerGstin, 32).toUpperCase();
  if (order.gstMode && (['inclusive', 'exclusive', 'none'] as const).includes(order.gstMode)) {
    payload.gstMode = order.gstMode;
  } else if (!order.isWalkInBill) {
    payload.gstMode = 'inclusive';
  }
  if (typeof order.gstPercent === 'number' && Number.isFinite(order.gstPercent)) {
    payload.gstPercent = Math.max(0, Math.min(50, order.gstPercent));
  } else if (!order.isWalkInBill) {
    payload.gstPercent = 18;
  }
  if (typeof order.gstAmount === 'number' && Number.isFinite(order.gstAmount)) {
    payload.gstAmount = Math.max(0, Math.min(10000000, Math.round((order.gstAmount + Number.EPSILON) * 100) / 100));
  }
  if (order.gstBillingAddress) payload.gstBillingAddress = clampStr(order.gstBillingAddress, 400);
  if (order.pickupAddress) payload.pickupAddress = clampStr(order.pickupAddress, 400);
  if (order.rtoAddress) payload.rtoAddress = clampStr(order.rtoAddress, 400);
  if (order.notes) payload.notes = clampStr(order.notes, 500);
  if (Array.isArray(order.statusHistory) && order.statusHistory.length > 0) {
    payload.statusHistory = order.statusHistory.slice(0, 20).map((entry) => ({
      status: clampStr(entry.status, 40, 'pending'),
      title: clampStr(entry.title, 120, 'Order Update'),
      timestamp: clampStr(entry.timestamp, 64, ''),
      description: clampStr(entry.description, 300, ''),
      done: Boolean(entry.done),
    }));
  }

  if (cleanRzpPid && (paymentStatus === 'paid' || paymentStatus === 'Paid' || paymentStatus === 'Partial Paid')) {
    payload.paidAt = serverTimestamp();
  }

  if (order.createdBy) {
    payload.createdBy = clampStr(order.createdBy, 150);
  }
  if (order.createdByEmail) {
    payload.createdByEmail = clampStr(order.createdByEmail, 120).toLowerCase();
  }

  if (order.isDeleted === true) {
    payload.isDeleted = true;
    if (order.deletedAt) {
      const parsedMs = Date.parse(order.deletedAt);
      payload.deletedAt = Number.isFinite(parsedMs) ? Timestamp.fromMillis(parsedMs) : serverTimestamp();
    } else {
      payload.deletedAt = serverTimestamp();
    }
  } else if (order.isDeleted === false) {
    payload.isDeleted = false;
    if (mode === 'update') {
      payload.deletedAt = deleteField();
    }
  }

  if (mode === 'create') {
    payload.createdAt = serverTimestamp();
  } else if (existingCreatedAt) {
    payload.createdAt = existingCreatedAt;
  }

  return payload;
}

export function buildOrderPaymentConfirmUpdate(params: {
  razorpayPaymentId: string;
  isPartialCod: boolean;
  codBalanceDue?: number;
  statusHistory?: Order['statusHistory'];
  invoiceNumber?: string;
  gstMode?: Order['gstMode'];
  gstPercent?: number;
  gstAmount?: number;
}): Record<string, unknown> {
  const cleanPid = clampStr(params.razorpayPaymentId, 100);
  const paymentStatus: Order['paymentStatus'] = params.isPartialCod
    ? (params.codBalanceDue ?? 1) === 0
      ? 'Paid'
      : 'Partial Paid'
    : 'Paid';

  const payload: Record<string, unknown> = {
    status: 'Confirmed',
    orderStatus: 'confirmed',
    paymentStatus,
    razorpay_payment_id: cleanPid,
    razorpayPaymentId: cleanPid,
    transactionRef: clampStr(
      `${params.isPartialCod ? 'RZP-ADV' : 'RZP'}: ${cleanPid}`,
      120
    ),
    paidAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (params.invoiceNumber) {
    payload.invoiceNumber = clampStr(params.invoiceNumber, 64);
  }
  if (params.gstMode && (['inclusive', 'exclusive', 'none'] as const).includes(params.gstMode)) {
    payload.gstMode = params.gstMode;
  }
  if (typeof params.gstPercent === 'number' && Number.isFinite(params.gstPercent)) {
    payload.gstPercent = Math.max(0, Math.min(50, params.gstPercent));
  }
  if (typeof params.gstAmount === 'number' && Number.isFinite(params.gstAmount)) {
    payload.gstAmount = Math.max(0, Math.min(10000000, Math.round((params.gstAmount + Number.EPSILON) * 100) / 100));
  }

  if (Array.isArray(params.statusHistory) && params.statusHistory.length > 0) {
    payload.statusHistory = params.statusHistory.slice(0, 20).map((entry) => ({
      status: clampStr(entry.status, 40, 'confirmed'),
      title: clampStr(entry.title, 120, 'Order Confirmed'),
      timestamp: clampStr(entry.timestamp, 64, ''),
      description: clampStr(entry.description, 300, ''),
      done: Boolean(entry.done),
    }));
  }

  return payload;
}

export function sanitizeSettingsForFirestore(
  settings: StoreSettings,
  categories: string[]
): Record<string, unknown> {
  const safeCats = (Array.isArray(categories) && categories.length > 0 ? categories : ['Brakes'])
    .map((c) => clampStr(c, 80))
    .filter(Boolean)
    .slice(0, 50);

  const safeFshipEnv = settings.fshipEnv === 'production' ? 'production' : 'staging';
  const safeFshipAllowance =
    settings.fshipPaymentModeAllowance === 'cod_and_prepaid' ? 'cod_and_prepaid' : 'cod_only';
  const rawSourcePin = clampStr(settings.fshipSourcePincode || '201016', 12).replace(/\D/g, '').slice(0, 6);

  const payload: Record<string, unknown> = {
    storeName: clampStr(settings.storeName, 150, 'Sahaj Capital Automobile'),
    tagline: clampStr(settings.tagline, 200),
    ...(settings.logoUrl ? { logoUrl: clampStr(settings.logoUrl, 45000) } : {}),
    ...(settings.signatoryStampUrl
      ? { signatoryStampUrl: clampStr(settings.signatoryStampUrl, 45000) }
      : {}),
    phone: clampStr(settings.phone, 40),
    whatsapp: clampStr(settings.whatsapp, 40),
    email: clampStr(settings.email, 120),
    address: clampStr(settings.address, 400),
    warehouseAddress: clampStr(
      settings.warehouseAddress ||
        'Flat No. C-605, Tower C, Gardenia Square, Crossings Republik, Ghaziabad, Uttar Pradesh 201016',
      400
    ),
    rtoAddress: clampStr(
      settings.rtoAddress ||
        settings.warehouseAddress ||
        'Flat No. C-605, Tower C, Gardenia Square, Crossings Republik, Ghaziabad, Uttar Pradesh 201016',
      400
    ),
    upiId: clampStr(settings.upiId, 100),
    merchantName: clampStr(settings.merchantName, 120),
    freeShippingAbove: Math.max(0, Math.min(1000000, Number(settings.freeShippingAbove) || 0)),
    standardShippingFee: Math.max(0, Math.min(100000, Number(settings.standardShippingFee) || 0)),
    prepaidDiscountEnabled: settings.prepaidDiscountEnabled !== false,
    prepaidDiscountPercent: Math.max(
      0,
      Math.min(50, typeof settings.prepaidDiscountPercent === 'number' ? settings.prepaidDiscountPercent : 10)
    ),
    announcement: clampStr(settings.announcement, 300),
    enableCod: settings.enableCod !== false,
    enableUpiQr: settings.enableUpiQr !== false,
    enableRazorpay: settings.enableRazorpay === true,
    razorpayKeyId: clampStr(settings.razorpayKeyId || '', 100),
    fshipEnabled: settings.fshipEnabled === true,
    fshipEnv: safeFshipEnv,
    fshipPickupAddressId: clampStr(settings.fshipPickupAddressId || '', 64),
    fshipSourcePincode: rawSourcePin.length === 6 ? rawSourcePin : '201016',
    fshipPaymentModeAllowance: safeFshipAllowance,
    categories: safeCats,
    categoryPriorityOrder: (Array.isArray(settings.categoryPriorityOrder)
      ? settings.categoryPriorityOrder
      : safeCats
    )
      .map((c) => clampStr(c, 80))
      .filter(Boolean)
      .slice(0, 50),
    homePriorityCategories: (Array.isArray(settings.homePriorityCategories)
      ? settings.homePriorityCategories
      : []
    )
      .map((c) => clampStr(c, 80))
      .filter(Boolean)
      .slice(0, 50),
    updatedAt: serverTimestamp(),
  };

  if (settings.gstin) {
    payload.gstin = clampStr(settings.gstin, 32);
  }
  if (typeof settings.secondaryPhone === 'string' && settings.secondaryPhone.trim()) {
    payload.secondaryPhone = clampStr(settings.secondaryPhone, 40);
  }

  return payload;
}

export function sanitizeFshipSecretsForFirestore(fshipApiSignature: string): Record<string, unknown> {
  return {
    fshipApiSignature: clampStr(fshipApiSignature, 300),
    updatedAt: serverTimestamp(),
  };
}

export function sanitizeTeamMemberForFirestore(
  member: TeamMember,
  mode: 'create' | 'update',
  existingCreatedAt?: Timestamp
): Record<string, unknown> {
  const id = sanitizeDocId(member.id, 'team');
  const payload: Record<string, unknown> = {
    id,
    name: clampStr(member.name, 120, 'Team Member'),
    role: clampStr(member.role, 120, 'Automotive Specialist'),
    experience: clampStr(member.experience, 160),
    specialty: clampStr(member.specialty, 500),
    photoUrl: clampStr(member.photoUrl, 180000),
    order: Math.max(0, Math.min(1000, Math.floor(Number(member.order) || 0))),
    updatedAt: serverTimestamp(),
  };

  if (member.phone && member.phone.trim()) {
    payload.phone = clampStr(member.phone, 40);
  }
  if (member.whatsapp && member.whatsapp.trim()) {
    payload.whatsapp = clampStr(member.whatsapp, 40);
  }

  if (mode === 'create') {
    payload.createdAt = serverTimestamp();
  } else if (existingCreatedAt) {
    payload.createdAt = existingCreatedAt;
  }

  return payload;
}

export function sanitizeBlogPostForFirestore(
  post: BlogPost,
  mode: 'create' | 'update',
  existingCreatedAt?: Timestamp
): Record<string, unknown> {
  const id = sanitizeDocId(post.id, 'blog');
  const slugFallback = (post.title || 'auto-care-guide')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 140) || id;

  const payload: Record<string, unknown> = {
    id,
    title: clampStr(post.title, 200, 'Auto Care Guide'),
    slug: clampStr(post.slug || slugFallback, 160, slugFallback),
    category: clampStr(post.category, 80, 'Maintenance'),
    readTime: clampStr(post.readTime, 40, '4 min read'),
    author: clampStr(post.author, 100, 'Vidur Tyagi'),
    excerpt: clampStr(post.excerpt, 600),
    content: clampStr(post.content, 15000),
    coverImageUrl: clampStr(post.coverImageUrl, 240000),
    publishedDate: clampStr(post.publishedDate || new Date().toISOString().slice(0, 10), 40),
    updatedAt: serverTimestamp(),
  };

  if (post.relatedSearchTerm && post.relatedSearchTerm.trim()) {
    payload.relatedSearchTerm = clampStr(post.relatedSearchTerm, 100);
  }

  if (mode === 'create') {
    payload.createdAt = serverTimestamp();
  } else if (existingCreatedAt) {
    payload.createdAt = existingCreatedAt;
  }

  return payload;
}

export function sanitizeWalkInSaleForFirestore(
  sale: WalkInSale,
  mode: 'create' | 'update',
  existingCreatedAt?: Timestamp
): Record<string, unknown> {
  const id = sanitizeDocId(sale.id, 'SCA-SHOP');
  const safeItems = (Array.isArray(sale.items) && sale.items.length > 0
    ? sale.items
    : [{ id: 'item-1', name: 'Spare Part', partNumber: 'SHOP', price: sale.total || 0, quantity: 1 }]
  )
    .slice(0, 50)
    .map((item) => {
      const cleanedItem: Record<string, unknown> = {
        id: clampStr(item.id, 128, `item-${Date.now()}`),
        name: clampStr(item.name, 200, 'Spare Part'),
        partNumber: clampStr(item.partNumber, 80, 'COUNTER'),
        price: Math.max(0, Math.min(10000000, Number(item.price) || 0)),
        quantity: Math.max(1, Math.min(1000, Math.floor(Number(item.quantity) || 1))),
      };
      if (item.productId) {
        cleanedItem.productId = clampStr(item.productId, 128);
      }
      if (item.hsnCode && item.hsnCode.trim()) {
        cleanedItem.hsnCode = clampStr(item.hsnCode, 30);
      }
      return cleanedItem;
    });

  const paymentMethod = (
    ['Cash', 'UPI', 'Card', 'NetBanking', 'COD', 'Udhaar / Credit'] as const
  ).includes(sale.paymentMethod)
    ? sale.paymentMethod
    : 'Cash';
  const paymentStatus: 'Paid' | 'Partial Paid' | 'Pending' =
    sale.paymentStatus === 'Pending'
      ? 'Pending'
      : sale.paymentStatus === 'Partial Paid'
        ? 'Partial Paid'
        : 'Paid';

  const subtotal = Math.max(0, Math.min(10000000, Number(sale.subtotal) || 0));
  const discount = Math.max(0, Math.min(10000000, Number(sale.discount) || 0));
  const total = Math.max(0, Math.min(10000000, Number(sale.total) || 0));

  const payload: Record<string, unknown> = {
    id,
    date: clampStr(sale.date || new Date().toISOString(), 64),
    customerName: clampStr(sale.customerName, 120, 'Walk-In Customer'),
    phone: clampStr(sale.phone || '', 30),
    items: safeItems,
    subtotal,
    discount,
    total,
    paymentMethod,
    paymentStatus,
    updatedAt: serverTimestamp(),
  };

  if (sale.invoiceNumber && sale.invoiceNumber.trim()) {
    payload.invoiceNumber = clampStr(sale.invoiceNumber, 64);
  }
  if (sale.email && sale.email.trim()) {
    payload.email = clampStr(sale.email, 120);
  }
  if (sale.address && sale.address.trim()) {
    payload.address = clampStr(sale.address, 300);
  }
  if (sale.city && sale.city.trim()) {
    payload.city = clampStr(sale.city, 100);
  }
  if (sale.state && sale.state.trim()) {
    payload.state = clampStr(sale.state, 100);
  }
  if (sale.pincode && sale.pincode.trim()) {
    payload.pincode = clampStr(sale.pincode, 12);
  }
  if (sale.customerGstin && sale.customerGstin.trim()) {
    payload.customerGstin = clampStr(sale.customerGstin, 32).toUpperCase();
  }
  if (sale.bikeModel && sale.bikeModel.trim()) {
    payload.bikeModel = clampStr(sale.bikeModel, 120);
  }
  if (typeof sale.shippingFee === 'number' && Number.isFinite(sale.shippingFee)) {
    payload.shippingFee = Math.max(0, Math.min(100000, sale.shippingFee));
  }
  if (sale.gstMode && (['none', 'inclusive', 'exclusive'] as const).includes(sale.gstMode)) {
    payload.gstMode = sale.gstMode;
  }
  if (typeof sale.gstPercent === 'number' && Number.isFinite(sale.gstPercent)) {
    payload.gstPercent = Math.max(0, Math.min(50, sale.gstPercent));
  }
  if (typeof sale.gstAmount === 'number' && Number.isFinite(sale.gstAmount)) {
    payload.gstAmount = Math.max(0, Math.min(10000000, sale.gstAmount));
  }
  if (
    sale.billingType &&
    (['Prepaid', 'COD', 'Partial COD'] as const).includes(sale.billingType)
  ) {
    payload.billingType = sale.billingType;
  }
  if (typeof sale.advancePaid === 'number' && Number.isFinite(sale.advancePaid)) {
    payload.advancePaid = Math.max(0, Math.min(10000000, sale.advancePaid));
  }
  if (typeof sale.balanceDue === 'number' && Number.isFinite(sale.balanceDue)) {
    payload.balanceDue = Math.max(0, Math.min(10000000, sale.balanceDue));
  }
  if (sale.courierName && sale.courierName.trim()) {
    payload.courierName = clampStr(sale.courierName, 100);
  }
  if (sale.trackingNumber && sale.trackingNumber.trim()) {
    payload.trackingNumber = clampStr(sale.trackingNumber, 80);
  }
  if (sale.transactionRef && sale.transactionRef.trim()) {
    payload.transactionRef = clampStr(sale.transactionRef, 120);
  }
  if (sale.notes && sale.notes.trim()) {
    payload.notes = clampStr(sale.notes, 500);
  }
  if (typeof sale.deductedStock === 'boolean') {
    payload.deductedStock = sale.deductedStock;
  }

  if (sale.createdBy) {
    payload.createdBy = clampStr(sale.createdBy, 150);
  }
  if (sale.createdByEmail) {
    payload.createdByEmail = clampStr(sale.createdByEmail, 120).toLowerCase();
  }

  if (mode === 'create') {
    payload.createdAt = serverTimestamp();
  } else if (existingCreatedAt) {
    payload.createdAt = existingCreatedAt;
  }

  return payload;
}

export function sanitizeCustomerProfileForFirestore(
  account: CustomerAccount,
  mode: 'create' | 'update',
  existingCreatedAt?: Timestamp
): Record<string, unknown> {
  const id = sanitizeDocId(account.id, 'cust');
  const payload: Record<string, unknown> = {
    id,
    name: clampStr(account.name || 'Customer', 120, 'Customer'),
    email: clampStr(account.email || '', 120).toLowerCase(),
    phone: clampStr(account.phone || '', 30),
    updatedAt: serverTimestamp(),
  };

  if (account.address && account.address.trim()) {
    payload.address = clampStr(account.address, 300);
  }
  if (account.city && account.city.trim()) {
    payload.city = clampStr(account.city, 100);
  }
  if (account.state && account.state.trim()) {
    payload.state = clampStr(account.state, 100);
  }
  if (account.pincode && account.pincode.trim()) {
    payload.pincode = clampStr(account.pincode, 12);
  }
  if (account.bikeModel && account.bikeModel.trim()) {
    payload.bikeModel = clampStr(account.bikeModel, 120);
  }
  if (account.notes && account.notes.trim()) {
    payload.notes = clampStr(account.notes, 500);
  }
  if (typeof account.deleted === 'boolean') {
    payload.deleted = account.deleted;
  }

  if (account.createdBy) {
    payload.createdBy = clampStr(account.createdBy, 150);
  }
  if (account.createdByEmail) {
    payload.createdByEmail = clampStr(account.createdByEmail, 120).toLowerCase();
  }

  if (mode === 'create') {
    payload.createdAt = serverTimestamp();
  } else if (existingCreatedAt) {
    payload.createdAt = existingCreatedAt;
  }

  return payload;
}

export function sanitizeReturnRequestForFirestore(
  req: ReturnRequest,
  mode: 'create' | 'update',
  existingCreatedAt?: Timestamp
): Record<string, unknown> {
  const id = sanitizeDocId(req.id, 'RET');
  const validReasons = [
    'wrong_fit',
    'wrong_item',
    'damaged',
    'ordered_wrong_part',
    'missing_item',
  ] as const;
  const reason = validReasons.includes(req.reason) ? req.reason : 'wrong_fit';
  const requestType = req.requestType === 'exchange' ? 'exchange' : 'return';
  const validStatuses = ['review', 'approved', 'refunded', 'rejected'] as const;
  const status = validStatuses.includes(req.status) ? req.status : 'review';

  const payload: Record<string, unknown> = {
    id,
    orderNumber: clampStr(req.orderNumber, 80, 'UNKNOWN'),
    customerName: clampStr(req.customerName, 120, 'Customer'),
    contact: clampStr(req.contact, 120, 'N/A'),
    requestType,
    reason,
    itemDetails: clampStr(req.itemDetails, 300, 'Spare part return'),
    status,
    refundAmount: Math.max(0, Math.min(10000000, Number(req.refundAmount) || 0)),
    updatedAt: serverTimestamp(),
  };

  if (req.customerUid && req.customerUid.trim()) {
    payload.customerUid = clampStr(req.customerUid, 128);
  }
  if (req.phone && req.phone.trim()) {
    payload.phone = clampStr(req.phone, 30);
  }
  if (req.email && req.email.trim()) {
    payload.email = clampStr(req.email, 120).toLowerCase();
  }
  if (req.refundUpiOrBank && req.refundUpiOrBank.trim()) {
    payload.refundUpiOrBank = clampStr(req.refundUpiOrBank, 160);
  }
  if (req.customerNotes && req.customerNotes.trim()) {
    payload.customerNotes = clampStr(req.customerNotes, 600);
  }
  if (req.returnTrackingNumber && req.returnTrackingNumber.trim()) {
    payload.returnTrackingNumber = clampStr(req.returnTrackingNumber, 80);
  }
  if (req.refundRef && req.refundRef.trim()) {
    payload.refundRef = clampStr(req.refundRef, 120);
  }
  if (req.adminNotes && req.adminNotes.trim()) {
    payload.adminNotes = clampStr(req.adminNotes, 500);
  }

  if (req.createdBy) {
    payload.createdBy = clampStr(req.createdBy, 150);
  }
  if (req.createdByEmail) {
    payload.createdByEmail = clampStr(req.createdByEmail, 120).toLowerCase();
  }

  if (mode === 'create') {
    payload.createdAt = serverTimestamp();
  } else if (existingCreatedAt) {
    payload.createdAt = existingCreatedAt;
  }

  return payload;
}



