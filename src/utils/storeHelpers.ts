import {
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  getDoc,
  serverTimestamp,
  deleteField,
  Timestamp,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  SparePart,
  SelectedBike,
  CartItem,
  Order,
  StoreSettings,
  ShippingAddress,
  CustomerUser,
} from '../types';
import {
  INITIAL_PRODUCTS,
  INITIAL_SETTINGS,
  INITIAL_CATEGORIES,
} from '../data/initialProducts';
import {
  getValidProductImages,
  isHeavyBase64Image,
  getBase64ImageSizeKb,
  sanitizeRuntimeProductImage,
  FALLBACK_PRODUCT_IMAGE,
} from './imageUrl';
import { estimateDeliveryByPincode } from './shippingEstimator';
import { calculateGstBreakdown } from './gstCalculator';
import {
  db,
  auth,
  isAuthorizedAdminEmail,
  OperationType,
  handleFirestoreError,
  sanitizeProductForFirestore,
  sanitizeOrderForFirestore,
  buildOrderPaymentConfirmUpdate,
  sanitizeSettingsForFirestore,
  sanitizeFshipSecretsForFirestore,
} from '../firebase';
import { safeLocalGet, safeLocalRemove, safeLocalSet } from './safeStorage';
import recoveredProductImagesJson from '../data/recoveredProductImages.json';

export const RECOVERED_PRODUCT_IMAGES: Record<string, { imageUrl: string; images: string[] }> =
  recoveredProductImagesJson;

const WIPED_FALLBACK_IMAGE_PATH = '/assets/aistudio/fallback_engine_piston.webp';

export function isWipedFallbackImage(url: unknown): boolean {
  if (typeof url !== 'string') return true;
  const trimmed = url.trim();
  return !trimmed || trimmed === WIPED_FALLBACK_IMAGE_PATH || trimmed === 'assets/aistudio/fallback_engine_piston.webp';
}

export const DEMO_SEED_PRODUCT_IDS = new Set([
  'part-01',
  'part-02',
  'part-03',
  'part-04',
  'part-05',
  'part-06',
]);

const PENDING_CATEGORIES_STORAGE_KEY = 'sahaj_pending_local_categories_v1';
const PENDING_ORDERS_STORAGE_KEY = 'sahaj_pending_local_orders_v1';

// Strictly in-memory pending product queue (never written to localStorage/sessionStorage)
let inMemoryPendingLocalProducts: PendingLocalProducts = { upserts: {}, deletes: [] };

export interface PendingLocalProducts {
  upserts: Record<string, SparePart>;
  deletes: string[];
}

export interface OrderDocMeta {
  createdAt: Timestamp;
  customerUid: string;
}

// ============================================================================
// LocalStorage & Pending Offline Queue Helpers
// ============================================================================

export function safeReadLocalJson<T>(key: string, fallback: T): T {
  try {
    const saved = safeLocalGet(key);
    if (saved) return JSON.parse(saved) as T;
  } catch {
    // ignore storage/parse failures
  }
  return fallback;
}

export function readPendingLocalProducts(): PendingLocalProducts {
  return {
    upserts: { ...inMemoryPendingLocalProducts.upserts },
    deletes: [...inMemoryPendingLocalProducts.deletes],
  };
}

export function writePendingLocalProducts(pending: PendingLocalProducts): void {
  inMemoryPendingLocalProducts = {
    upserts: pending && typeof pending.upserts === 'object' ? { ...pending.upserts } : {},
    deletes: Array.isArray(pending?.deletes) ? pending.deletes.map(String) : [],
  };
}

export function readPendingLocalCategories(): string[] {
  try {
    const raw = safeLocalGet(PENDING_CATEGORIES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.map((c) => String(c).trim()).filter(Boolean);
    }
  } catch {
    // ignore
  }
  return [];
}

export function writePendingLocalCategories(cats: string[]): void {
  try {
    safeLocalSet(PENDING_CATEGORIES_STORAGE_KEY, JSON.stringify(cats));
  } catch {
    // ignore
  }
}

export function readPendingLocalOrders(): Record<string, Order> {
  try {
    const raw = safeLocalGet(PENDING_ORDERS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed as Record<string, Order>;
    }
  } catch {
    // ignore
  }
  return {};
}

export function writePendingLocalOrders(pending: Record<string, Order>): void {
  try {
    safeLocalSet(PENDING_ORDERS_STORAGE_KEY, JSON.stringify(pending));
  } catch {
    // ignore
  }
}

export function countPendingLocalChanges(): number {
  const p = readPendingLocalProducts();
  const c = readPendingLocalCategories();
  const o = readPendingLocalOrders();
  return Object.keys(p.upserts).length + p.deletes.length + c.length + Object.keys(o).length;
}

export function loadInitialProducts(): SparePart[] {
  // Never read or cache full product arrays or image URLs in localStorage.
  // Firestore real-time listener is the single source of truth for products.
  return INITIAL_PRODUCTS;
}

export function loadInitialSettings(): StoreSettings {
  try {
    const saved = safeLocalGet('sahaj_moto_settings');
    if (saved) {
      const parsed = JSON.parse(saved);
      const isOldStore = !parsed.storeName || parsed.storeName.toLowerCase().includes('tyagi');
      const isOldUpi = !parsed.upiId || parsed.upiId === '9548984717@upi' || !parsed.upiId.includes('@okbizaxis');
      const rawAddress = typeof parsed.address === 'string' ? parsed.address.trim() : '';
      const isLegacyBillingAddr =
        !rawAddress || /g\s*no[\s-]*3/i.test(rawAddress) || /kh\s*no[\s-]*529/i.test(rawAddress);
      const rawWarehouse = typeof parsed.warehouseAddress === 'string' ? parsed.warehouseAddress.trim() : '';
      const rawRto = typeof parsed.rtoAddress === 'string' ? parsed.rtoAddress.trim() : '';
      const rawSourcePin =
        typeof parsed.fshipSourcePincode === 'string' ? parsed.fshipSourcePincode.replace(/\D/g, '').slice(0, 6) : '';
      const resolvedSourcePin =
        rawSourcePin.length === 6 && !(rawSourcePin === '201009' && !rawWarehouse)
          ? rawSourcePin
          : '201016';
      const rawPhone = typeof parsed.phone === 'string' ? parsed.phone.trim() : '';
      const resolvedPhone =
        !rawPhone || rawPhone.replace(/\D/g, '').endsWith('9548984717')
          ? INITIAL_SETTINGS.phone
          : rawPhone;

      return {
        ...INITIAL_SETTINGS,
        ...parsed,
        storeName: isOldStore ? INITIAL_SETTINGS.storeName : parsed.storeName,
        gstin: parsed.gstin || '09BJDPT6746B1Z0',
        upiId: isOldUpi ? '9548984717@okbizaxis' : parsed.upiId,
        merchantName: 'SAHAJ CAPITAL AUTOMOBILE',
        address: isLegacyBillingAddr ? INITIAL_SETTINGS.address : rawAddress,
        warehouseAddress: rawWarehouse || INITIAL_SETTINGS.warehouseAddress,
        rtoAddress: rawRto || rawWarehouse || INITIAL_SETTINGS.rtoAddress,
        phone: resolvedPhone,
        secondaryPhone: '',
        whatsapp: INITIAL_SETTINGS.whatsapp,
        email: parsed.email ? String(parsed.email).trim() : INITIAL_SETTINGS.email,
        prepaidDiscountEnabled:
          typeof parsed.prepaidDiscountEnabled === 'boolean' ? parsed.prepaidDiscountEnabled : true,
        prepaidDiscountPercent:
          typeof parsed.prepaidDiscountPercent === 'number'
            ? Math.max(0, Math.min(50, parsed.prepaidDiscountPercent))
            : 10,
        enableCod: typeof parsed.enableCod === 'boolean' ? parsed.enableCod : true,
        enableUpiQr: typeof parsed.enableUpiQr === 'boolean' ? parsed.enableUpiQr : true,
        enableRazorpay:
          typeof parsed.enableRazorpay === 'boolean'
            ? parsed.enableRazorpay || !String(parsed.razorpayKeyId || '').trim()
            : true,
        razorpayKeyId:
          typeof parsed.razorpayKeyId === 'string' && parsed.razorpayKeyId.trim()
            ? parsed.razorpayKeyId.trim()
            : String(import.meta.env?.VITE_RAZORPAY_KEY_ID || INITIAL_SETTINGS.razorpayKeyId || '').trim(),
        fshipEnabled: typeof parsed.fshipEnabled === 'boolean' ? parsed.fshipEnabled : false,
        fshipEnv: parsed.fshipEnv === 'production' ? 'production' : 'staging',
        fshipPickupAddressId: typeof parsed.fshipPickupAddressId === 'string' ? parsed.fshipPickupAddressId : '',
        fshipSourcePincode: resolvedSourcePin,
        fshipPaymentModeAllowance:
          parsed.fshipPaymentModeAllowance === 'cod_and_prepaid' ? 'cod_and_prepaid' : 'cod_only',
      };
    }
  } catch {
    // ignore
  }
  return INITIAL_SETTINGS;
}

const FSHIP_SIGNATURE_STORAGE_KEY = 'sahaj_fship_admin_signature_v1';

export function loadLocalFshipSignature(): string {
  try {
    return (safeLocalGet(FSHIP_SIGNATURE_STORAGE_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function saveLocalFshipSignature(signature: string): void {
  try {
    const clean = signature.trim();
    if (clean) {
      safeLocalSet(FSHIP_SIGNATURE_STORAGE_KEY, clean);
    } else {
      safeLocalRemove(FSHIP_SIGNATURE_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
}

export function loadInitialSelectedBike(): SelectedBike | null {
  try {
    const saved = safeLocalGet('sahaj_selected_bike');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (
        parsed &&
        typeof parsed.brand === 'string' &&
        parsed.brand.trim() &&
        typeof parsed.model === 'string' &&
        parsed.model.trim()
      ) {
        return { brand: parsed.brand.trim(), model: parsed.model.trim() };
      }
    }
  } catch {
    // ignore
  }
  return null;
}

export function loadInitialCategories(): string[] {
  try {
    const saved = safeLocalGet('sahaj_moto_categories');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore
  }
  return INITIAL_CATEGORIES;
}

// ============================================================================
// Normalization, Merging & Snapshot Mappers
// ============================================================================

/**
 * Merges base category list with every category found on products and extra custom names,
 * deduplicating case-insensitively while preserving exact original casing and order.
 */
export function mergeCategoriesWithProducts(
  baseCategories: string[],
  productList: Pick<SparePart, 'category'>[],
  extraCategories: string[] = []
): string[] {
  const merged: string[] = [];
  const seen = new Set<string>();

  const pushUnique = (raw: unknown) => {
    const trimmed = typeof raw === 'string' ? raw.trim() : '';
    if (!trimmed) return;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      merged.push(trimmed);
    }
  };

  baseCategories.forEach(pushUnique);
  extraCategories.forEach(pushUnique);
  productList.forEach((p) => pushUnique(p.category));

  return merged.length > 0 ? merged : [...INITIAL_CATEGORIES];
}

/**
 * Keeps real store inventory at the top (newest first), placing legacy demo seed IDs
 * at the bottom so user-added spare parts are always featured first.
 */
export function sortStoreProducts(list: SparePart[]): SparePart[] {
  return [...list].sort((a, b) => {
    const aIsDemo = DEMO_SEED_PRODUCT_IDS.has(a.id) ? 1 : 0;
    const bIsDemo = DEMO_SEED_PRODUCT_IDS.has(b.id) ? 1 : 0;
    if (aIsDemo !== bIsDemo) return aIsDemo - bIsDemo;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}

export function timestampToIso(val: unknown): string {
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as Timestamp).toDate === 'function') {
    return (val as Timestamp).toDate().toISOString();
  }
  if (typeof val === 'string' && val.trim()) return val;
  return new Date().toISOString();
}

export function mapFirestoreProductDoc(docId: string, d: Record<string, unknown>): SparePart {
  const recovered = RECOVERED_PRODUCT_IMAGES[docId];
  const rawPrimary =
    typeof d.imageUrl === 'string' && d.imageUrl.trim()
      ? d.imageUrl
      : typeof d.image === 'string'
        ? d.image
        : '';
  const rawGallery = Array.isArray(d.images) ? (d.images as unknown[]) : [];

  let hasHeavyBase64Image = false;
  let heavyBase64SizeKb = 0;

  const inspectAndSanitize = (val: unknown): string => {
    if (typeof val !== 'string') return '';
    if (isHeavyBase64Image(val)) {
      hasHeavyBase64Image = true;
      heavyBase64SizeKb = Math.max(heavyBase64SizeKb, getBase64ImageSizeKb(val));
      return FALLBACK_PRODUCT_IMAGE;
    }
    return sanitizeRuntimeProductImage(val);
  };

  const useRecovered = Boolean(recovered && isWipedFallbackImage(rawPrimary));
  const safePrimary = useRecovered ? recovered.imageUrl : inspectAndSanitize(rawPrimary);
  const safeGallery = useRecovered
    ? recovered.images
    : rawGallery.map((entry) => inspectAndSanitize(entry)).filter(Boolean);

  const validImages = getValidProductImages(safePrimary, safeGallery);

  return {
    id: docId,
    name: String(d.name || ''),
    partNumber: String(d.partNumber || ''),
    category: String(d.category || 'Brakes').trim() || 'Brakes',
    brand: String(d.brand || 'Sahaj OEM Genuine'),
    compatibleBikes: Array.isArray(d.compatibleBikes) ? (d.compatibleBikes as string[]) : [],
    isUniversal: Boolean(d.isUniversal),
    isTestProduct: Boolean(d.isTestProduct),
    price: Number(d.price) || 0,
    mrp: Number(d.mrp) || 0,
    stock: Number(d.stock) || 0,
    imageUrl: validImages[0] || FALLBACK_PRODUCT_IMAGE,
    images: validImages,
    description: String(d.description || ''),
    specs: (d.specs && typeof d.specs === 'object' ? d.specs : {}) as SparePart['specs'],
    isGenuineOem: Boolean(d.isGenuineOem),
    rating: Number(d.rating) || 5,
    reviewCount: Number(d.reviewCount) || 1,
    createdAt: timestampToIso(d.createdAt),
    ...(hasHeavyBase64Image ? { hasHeavyBase64Image: true, heavyBase64SizeKb } : {}),
  };
}

export function mapFirestoreOrderDoc(docId: string, d: Record<string, unknown>): Order {
  const resolvedRzpId = d.razorpayPaymentId
    ? String(d.razorpayPaymentId)
    : d.razorpay_payment_id
      ? String(d.razorpay_payment_id)
      : undefined;

  return {
    id: docId,
    date: String(d.date || timestampToIso(d.createdAt)),
    customerId: d.customerId ? String(d.customerId) : undefined,
    customer: d.customer as ShippingAddress,
    items: Array.isArray(d.items) ? (d.items as Order['items']) : [],
    subtotal: Number(d.subtotal) || 0,
    discount: Number(d.discount) || 0,
    shippingFee: Number(d.shippingFee) || 0,
    total: Number(d.total) || 0,
    paymentMethod: d.paymentMethod as Order['paymentMethod'],
    paymentStatus: d.paymentStatus as Order['paymentStatus'],
    paymentMode:
      d.paymentMode === 'Full Prepaid' || d.paymentMode === 'Partial COD' || d.paymentMode === 'COD'
        ? d.paymentMode
        : undefined,
    advancePaid: typeof d.advancePaid === 'number' ? d.advancePaid : undefined,
    codBalanceDue: typeof d.codBalanceDue === 'number' ? d.codBalanceDue : undefined,
    refundDueIfAny: typeof d.refundDueIfAny === 'number' ? d.refundDueIfAny : undefined,
    orderStatus: d.orderStatus as Order['orderStatus'],
    status: typeof d.status === 'string' ? (d.status as Order['status']) : undefined,
    trackingNumber: d.trackingNumber ? String(d.trackingNumber) : undefined,
    courierName: d.courierName ? String(d.courierName) : undefined,
    fshipOrderId: d.fshipOrderId ? String(d.fshipOrderId) : undefined,
    pickupRegistered: typeof d.pickupRegistered === 'boolean' ? d.pickupRegistered : undefined,
    transactionRef: d.transactionRef ? String(d.transactionRef) : undefined,
    razorpayPaymentId: resolvedRzpId,
    razorpay_payment_id: resolvedRzpId,
    paidAt: d.paidAt ? timestampToIso(d.paidAt) : undefined,
    gstBillingAddress: d.gstBillingAddress ? String(d.gstBillingAddress) : undefined,
    pickupAddress: d.pickupAddress ? String(d.pickupAddress) : undefined,
    rtoAddress: d.rtoAddress ? String(d.rtoAddress) : undefined,
    invoiceNumber: d.invoiceNumber ? String(d.invoiceNumber) : undefined,
    customerGstin: d.customerGstin ? String(d.customerGstin) : undefined,
    gstMode:
      d.gstMode === 'inclusive' || d.gstMode === 'exclusive' || d.gstMode === 'none'
        ? d.gstMode
        : undefined,
    gstPercent: typeof d.gstPercent === 'number' ? d.gstPercent : undefined,
    gstAmount: typeof d.gstAmount === 'number' ? d.gstAmount : undefined,
    isWalkInBill: typeof d.isWalkInBill === 'boolean' ? d.isWalkInBill : undefined,
    notes: d.notes ? String(d.notes) : undefined,
    isDeleted: d.isDeleted === true,
    deletedAt: d.deletedAt ? timestampToIso(d.deletedAt) : undefined,
    statusHistory: Array.isArray(d.statusHistory) ? (d.statusHistory as Order['statusHistory']) : undefined,
  };
}

export function mergeFirestoreSettingsDoc(prev: StoreSettings, d: Record<string, unknown>): StoreSettings {
  const remoteEmail = String(d.email || '').trim();
  const normalizedEmail = remoteEmail || INITIAL_SETTINGS.email;

  const rawAddress = typeof d.address === 'string' ? d.address.trim() : '';
  const isLegacyBillingAddr =
    !rawAddress || /g\s*no[\s-]*3/i.test(rawAddress) || /kh\s*no[\s-]*529/i.test(rawAddress);
  const rawWarehouse = typeof d.warehouseAddress === 'string' ? d.warehouseAddress.trim() : '';
  const rawRto = typeof d.rtoAddress === 'string' ? d.rtoAddress.trim() : '';

  const rawSourcePin = typeof d.fshipSourcePincode === 'string' ? d.fshipSourcePincode.replace(/\D/g, '').slice(0, 6) : '';
  const resolvedSourcePin =
    rawSourcePin.length === 6 && !(rawSourcePin === '201009' && !rawWarehouse)
      ? rawSourcePin
      : prev.fshipSourcePincode || '201016';

  const remotePhone = String(d.phone || '').trim();
  const normalizedPhone = !remotePhone || remotePhone.replace(/\D/g, '').endsWith('9548984717')
    ? INITIAL_SETTINGS.phone
    : remotePhone;

  return {
    ...prev,
    storeName: String(d.storeName || prev.storeName),
    tagline: String(d.tagline || prev.tagline),
    phone: normalizedPhone,
    secondaryPhone: '',
    whatsapp: String(d.whatsapp || INITIAL_SETTINGS.whatsapp),
    gstin: d.gstin ? String(d.gstin) : prev.gstin,
    email: normalizedEmail,
    address: isLegacyBillingAddr ? INITIAL_SETTINGS.address : rawAddress,
    warehouseAddress: rawWarehouse || prev.warehouseAddress || INITIAL_SETTINGS.warehouseAddress,
    rtoAddress: rawRto || rawWarehouse || prev.rtoAddress || INITIAL_SETTINGS.rtoAddress,
    upiId: String(d.upiId || prev.upiId),
    merchantName: String(d.merchantName || prev.merchantName),
    freeShippingAbove: typeof d.freeShippingAbove === 'number' ? d.freeShippingAbove : prev.freeShippingAbove,
    standardShippingFee: typeof d.standardShippingFee === 'number' ? d.standardShippingFee : prev.standardShippingFee,
    prepaidDiscountEnabled:
      typeof d.prepaidDiscountEnabled === 'boolean' ? d.prepaidDiscountEnabled : prev.prepaidDiscountEnabled,
    prepaidDiscountPercent:
      typeof d.prepaidDiscountPercent === 'number' ? d.prepaidDiscountPercent : prev.prepaidDiscountPercent,
    announcement: String(d.announcement || prev.announcement),
    enableCod: typeof d.enableCod === 'boolean' ? d.enableCod : prev.enableCod !== false,
    enableUpiQr: typeof d.enableUpiQr === 'boolean' ? d.enableUpiQr : prev.enableUpiQr !== false,
    enableRazorpay:
      typeof d.enableRazorpay === 'boolean'
        ? d.enableRazorpay || !String(d.razorpayKeyId || '').trim()
        : prev.enableRazorpay !== false,
    razorpayKeyId:
      typeof d.razorpayKeyId === 'string' && d.razorpayKeyId.trim()
        ? d.razorpayKeyId.trim()
        : String(prev.razorpayKeyId || import.meta.env?.VITE_RAZORPAY_KEY_ID || INITIAL_SETTINGS.razorpayKeyId || '').trim(),
    fshipEnabled: typeof d.fshipEnabled === 'boolean' ? d.fshipEnabled : prev.fshipEnabled === true,
    fshipEnv: d.fshipEnv === 'production' || d.fshipEnv === 'staging' ? d.fshipEnv : prev.fshipEnv || 'staging',
    fshipPickupAddressId:
      typeof d.fshipPickupAddressId === 'string' ? d.fshipPickupAddressId : prev.fshipPickupAddressId || '',
    fshipSourcePincode: resolvedSourcePin,
    fshipPaymentModeAllowance:
      d.fshipPaymentModeAllowance === 'cod_and_prepaid' || d.fshipPaymentModeAllowance === 'cod_only'
        ? d.fshipPaymentModeAllowance
        : prev.fshipPaymentModeAllowance || 'cod_only',
    categoryPriorityOrder: Array.isArray(d.categoryPriorityOrder)
      ? d.categoryPriorityOrder.map((c) => String(c).trim()).filter(Boolean).slice(0, 50)
      : prev.categoryPriorityOrder,
    homePriorityCategories: Array.isArray(d.homePriorityCategories)
      ? d.homePriorityCategories.map((c) => String(c).trim()).filter(Boolean).slice(0, 50)
      : prev.homePriorityCategories,
  };
}

// ============================================================================
// Order Submission & Status History Builders
// ============================================================================

export function buildNewOrderRecord(params: {
  cart: CartItem[];
  customer: ShippingAddress;
  currentUser: CustomerUser | null;
  settings: StoreSettings;
  paymentMethod: Order['paymentMethod'];
  transactionRef?: string;
  shippingFeeOverride?: number;
  discountOverride?: number;
  razorpayPaymentId?: string;
  orderIdOverride?: string;
  isDraft?: boolean;
}): Order {
  const {
    cart,
    customer,
    currentUser,
    settings,
    paymentMethod,
    transactionRef,
    shippingFeeOverride,
    discountOverride,
    razorpayPaymentId,
    orderIdOverride,
    isDraft = false,
  } = params;

  const subtotal = cart.reduce((acc, item) => acc + item.part.price * item.quantity, 0);
  const hasTestProduct = cart.some((item) => Boolean(item.part?.isTestProduct));
  const freeShippingThreshold =
    typeof settings.freeShippingAbove === 'number' && settings.freeShippingAbove > 0
      ? settings.freeShippingAbove
      : 1000;
  const qualifiesFreeShipping = subtotal >= freeShippingThreshold;
  const pinEstimate = estimateDeliveryByPincode(customer.pincode, cart);
  const shippingFee =
    subtotal === 0 || hasTestProduct || qualifiesFreeShipping
      ? 0
      : typeof shippingFeeOverride === 'number' && shippingFeeOverride >= 0
        ? shippingFeeOverride
        : pinEstimate.valid
          ? pinEstimate.maxDeliveryCharge
          : settings.standardShippingFee;

  const isPartialCod = paymentMethod === 'Partial COD';
  const isPrepaid = paymentMethod !== 'cod' && !isPartialCod;
  const prepaidDiscountActive = settings.prepaidDiscountEnabled !== false;
  const prepaidPercent = Math.max(
    0,
    Math.min(50, typeof settings.prepaidDiscountPercent === 'number' ? settings.prepaidDiscountPercent : 10)
  );
  const autoPrepaidDiscount =
    !hasTestProduct && isPrepaid && prepaidDiscountActive && prepaidPercent > 0
      ? Math.round((subtotal * prepaidPercent) / 100)
      : 0;

  // Full Prepaid orders receive instant prepaid discount; Partial COD, COD & ₹1 Test Product receive ₹0 discount
  const discount = hasTestProduct
    ? 0
    : typeof discountOverride === 'number' && discountOverride >= 0
      ? isPrepaid
        ? Math.min(subtotal, Math.round(discountOverride))
        : 0
      : autoPrepaidDiscount;

  const total = Math.max(0, subtotal - discount + shippingFee);

  const PARTIAL_COD_TOKEN_ADVANCE = 150;
  const paymentMode: Order['paymentMode'] = isPartialCod
    ? 'Partial COD'
    : isPrepaid
      ? 'Full Prepaid'
      : 'COD';
  const advancePaid = isPartialCod ? PARTIAL_COD_TOKEN_ADVANCE : isPrepaid ? total : 0;
  const codBalanceDue = isPartialCod
    ? Math.max(0, total - PARTIAL_COD_TOKEN_ADVANCE)
    : isPrepaid
      ? 0
      : total;
  const refundDueIfAny = isPartialCod ? Math.max(0, PARTIAL_COD_TOKEN_ADVANCE - total) : 0;

  const cleanRzpPid = razorpayPaymentId?.trim() || '';
  const isPaidNow = !isDraft && (Boolean(cleanRzpPid) || paymentMethod !== 'cod');
  const resolvedPaymentStatus: Order['paymentStatus'] = isDraft
    ? 'pending'
    : isPartialCod
      ? codBalanceDue === 0
        ? 'Paid'
        : 'Partial Paid'
      : paymentMethod === 'cod'
        ? 'pending'
        : 'Paid';

  const resolvedOrderStatus: Order['orderStatus'] = isDraft
    ? 'pending'
    : cleanRzpPid
      ? 'confirmed'
      : 'pending';

  const resolvedStatus: NonNullable<Order['status']> = isDraft
    ? 'Pending Payment'
    : cleanRzpPid
      ? 'Confirmed'
      : 'Pending Payment';

  const formattedDate = new Date().toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const pickupPincode =
    typeof settings.fshipSourcePincode === 'string' && /^\d{6}$/.test(settings.fshipSourcePincode.trim())
      ? settings.fshipSourcePincode.trim()
      : '201016';
  const gstBillingAddress =
    (settings.address || '').trim() || INITIAL_SETTINGS.address;
  const rawPickupBase =
    (settings.warehouseAddress || '').trim() ||
    INITIAL_SETTINGS.warehouseAddress ||
    'Flat No. C-605, Tower C, Gardenia Square, Crossings Republik, Ghaziabad, Uttar Pradesh 201016';
  const rawRtoBase =
    (settings.rtoAddress || '').trim() ||
    rawPickupBase;
  const pickupAddress = rawPickupBase.includes(pickupPincode)
    ? rawPickupBase
    : `${rawPickupBase}, Pincode: ${pickupPincode}`;
  const rtoAddress = rawRtoBase.includes(pickupPincode)
    ? rawRtoBase
    : `${rawRtoBase}, Pincode: ${pickupPincode}`;

  const resolvedOrderId =
    (orderIdOverride || '').trim() || `SCA-ORD-${Math.floor(100000 + Math.random() * 900000)}`;
  const invoiceNumber = `INV-${resolvedOrderId.replace(/^#/, '')}`;
  const gstBreakdown = calculateGstBreakdown({
    subtotal,
    discount,
    shippingFee,
    total,
    state: customer.state,
    gstMode: 'inclusive',
    gstPercent: 18,
  });

  return {
    id: resolvedOrderId,
    invoiceNumber,
    date: new Date().toISOString(),
    customerId: currentUser?.id || `cust-${Date.now()}`,
    customer,
    items: cart.map((item) => ({
      id: item.part.id,
      name: item.part.name,
      partNumber: item.part.partNumber,
      price: item.part.price,
      quantity: item.quantity,
      imageUrl:
        typeof item.part.imageUrl === 'string' && item.part.imageUrl.trim().startsWith('data:')
          ? ''
          : item.part.imageUrl,
    })),
    subtotal,
    discount,
    shippingFee,
    total,
    gstMode: 'inclusive',
    gstPercent: 18,
    gstAmount: gstBreakdown.gstAmount,
    paymentMethod,
    paymentStatus: resolvedPaymentStatus,
    paymentMode,
    advancePaid,
    codBalanceDue,
    refundDueIfAny,
    orderStatus: resolvedOrderStatus,
    status: resolvedStatus,
    transactionRef: isDraft
      ? ''
      : transactionRef ||
        (cleanRzpPid
          ? `${isPartialCod ? 'RZP-ADV' : 'RZP'}: ${cleanRzpPid}`
          : paymentMethod === 'upi'
            ? `UPI/${Date.now().toString().slice(-8)}`
            : ''),
    razorpayPaymentId: isDraft ? '' : cleanRzpPid || undefined,
    razorpay_payment_id: isDraft ? '' : cleanRzpPid || undefined,
    paidAt: isPaidNow && cleanRzpPid ? new Date().toISOString() : undefined,
    gstBillingAddress,
    pickupAddress,
    rtoAddress,
    statusHistory: [
      {
        status: 'pending',
        title: isDraft ? 'Awaiting Payment' : 'New Order Received',
        timestamp: formattedDate,
        description: isDraft
          ? 'Draft order created. Waiting for Razorpay payment confirmation.'
          : 'Your order has been received by Sahaj Capital Automobile.',
        done: true,
      },
      {
        status: 'confirmed',
        title: 'Order Confirmed',
        timestamp: isPaidNow && cleanRzpPid ? formattedDate : 'Pending confirmation',
        description:
          isPaidNow && cleanRzpPid
            ? `Payment verified (${cleanRzpPid}). Preparing your genuine spare parts for dispatch.`
            : 'Store admin will confirm and pack your genuine spare parts.',
        done: Boolean(isPaidNow && cleanRzpPid),
      },
      {
        status: 'shipped',
        title: 'Dispatched via Courier',
        timestamp: 'Pending Dispatch',
        description: 'Package will be handed over to FShip / Delhivery courier.',
        done: false,
      },
      {
        status: 'delivered',
        title: 'Delivered',
        timestamp: 'Expected in 2-3 business days',
        description: 'Doorstep delivery at your address.',
        done: false,
      },
    ],
  };
}

export function buildUpdatedOrderStatusRecord(
  existing: Order,
  status: Order['orderStatus'],
  courierName?: string,
  trackingNumber?: string
): Order {
  const nowTime = new Date().toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const currentHistory = existing.statusHistory || [];
  const updatedHistory = currentHistory.map((step) => {
    if (step.status === 'confirmed' && status !== 'pending') {
      return { ...step, done: true, timestamp: step.done ? step.timestamp : nowTime };
    }
    if (step.status === 'packed' && (status === 'packed' || status === 'shipped' || status === 'delivered')) {
      return { ...step, done: true, timestamp: step.done ? step.timestamp : nowTime };
    }
    if (step.status === 'shipped' && (status === 'shipped' || status === 'delivered')) {
      return {
        ...step,
        done: true,
        timestamp: step.done ? step.timestamp : nowTime,
        description: `Dispatched via ${courierName || existing.courierName || 'FShip / Delhivery'} with AWB ${trackingNumber || existing.trackingNumber || 'Pending'}.`,
      };
    }
    if (step.status === 'delivered' && status === 'delivered') {
      return { ...step, done: true, timestamp: nowTime, description: 'Package successfully delivered to customer.' };
    }
    return step;
  });

  return {
    ...existing,
    orderStatus: status,
    courierName: courierName !== undefined ? courierName : existing.courierName,
    trackingNumber: trackingNumber !== undefined ? trackingNumber : existing.trackingNumber,
    statusHistory: updatedHistory,
  };
}

// ============================================================================
// Firestore Persistence & Full Cloud Sync Helpers
// ============================================================================

export async function persistProductDoc(
  part: SparePart,
  isFirebaseAdmin: boolean,
  productCreatedAtMap: Map<string, Timestamp>
): Promise<boolean> {
  if (!isFirebaseAdmin) return false;
  const path = `products/${part.id}`;
  const ref = doc(db, 'products', part.id);
  try {
    let existingTs = productCreatedAtMap.get(part.id);
    let docExists = Boolean(existingTs);

    if (!existingTs) {
      const snap = await getDoc(ref);
      docExists = snap.exists();
      if (snap.exists()) {
        const remoteCreatedAt = snap.data()?.createdAt as Timestamp | undefined;
        if (remoteCreatedAt) {
          existingTs = remoteCreatedAt;
          productCreatedAtMap.set(part.id, remoteCreatedAt);
        }
      }
    }

    if (docExists) {
      const updatePayload = sanitizeProductForFirestore(part, 'update', existingTs);
      delete updatePayload.id;
      delete updatePayload.createdAt;
      await updateDoc(ref, updatePayload);
    } else {
      const createPayload = sanitizeProductForFirestore(part, 'create');
      await setDoc(ref, createPayload);
    }
    return true;
  } catch (error) {
    console.warn(`[Firestore] Failed to persist ${path}:`, error);
    return false;
  }
}

export async function deleteProductDoc(
  productId: string,
  isFirebaseAdmin: boolean,
  productCreatedAtMap: Map<string, Timestamp>
): Promise<boolean> {
  if (!isFirebaseAdmin) return false;
  const path = `products/${productId}`;
  try {
    await deleteDoc(doc(db, 'products', productId));
    productCreatedAtMap.delete(productId);
    return true;
  } catch (error) {
    console.warn(`[Firestore] Failed to delete ${path}:`, error);
    return false;
  }
}

function resolveOrderOwnerUid(
  order: Order,
  firebaseUser: User | null,
  existingMeta?: OrderDocMeta
): string {
  const isVerifiedAuth = Boolean(firebaseUser && firebaseUser.emailVerified);
  if (isVerifiedAuth) {
    return existingMeta?.customerUid || firebaseUser!.uid;
  }
  const rawGuestSeed = String(order.customerId || order.id || Date.now())
    .replace(/^guest-?/i, '')
    .replace(/[^a-zA-Z0-9_-]/g, '');
  return `guest-${(rawGuestSeed || 'order').slice(0, 64)}`;
}

/**
 * Step A (Pre-Save Draft Order): Saves a sanitized `Pending Payment` document
 * to Firestore `orders/{order.id}` BEFORE opening Razorpay so mobile tab reloads
 * never lose the customer's checkout record.
 */
export async function createDraftOrderDoc(
  order: Order,
  options: {
    firebaseUser: User | null;
    orderMetaMap: Map<string, OrderDocMeta>;
  }
): Promise<{ synced: boolean }> {
  const { firebaseUser, orderMetaMap } = options;
  const path = `orders/${order.id}`;
  try {
    const ownerUid = resolveOrderOwnerUid(order, firebaseUser, orderMetaMap.get(order.id));
    const draftOrder: Order = {
      ...order,
      status: 'Pending Payment',
      orderStatus: 'pending',
      paymentStatus: 'pending',
      razorpayPaymentId: '',
      razorpay_payment_id: '',
      transactionRef: '',
    };
    const createPayload = sanitizeOrderForFirestore(draftOrder, ownerUid, 'create');
    await setDoc(doc(db, 'orders', order.id), createPayload);
    orderMetaMap.set(order.id, {
      createdAt: Timestamp.now(),
      customerUid: ownerUid,
    });
    return { synced: true };
  } catch (error) {
    console.warn(`[Firestore] Pre-save draft ${path} deferred (will save on payment):`, error);
    return { synced: false };
  }
}

/**
 * Step B (Confirm Draft Order on Payment): Updates the existing `orders/{order.id}`
 * draft document via `updateDoc` to `status: 'Confirmed'`, `paymentStatus: 'paid'`
 * (or `'Partial Paid'`), `razorpay_payment_id`, and `paidAt: serverTimestamp()`.
 * Automatically falls back to `setDoc` if the Step A draft doc was never written.
 */
export async function confirmDraftOrderDoc(
  confirmedOrder: Order,
  options: {
    razorpayPaymentId: string;
    firebaseUser: User | null;
    orderMetaMap: Map<string, OrderDocMeta>;
  }
): Promise<{ synced: boolean; queuedLocally: boolean }> {
  const { razorpayPaymentId, firebaseUser, orderMetaMap } = options;
  const cleanPid = razorpayPaymentId.trim();
  const path = `orders/${confirmedOrder.id}`;
  const isPartialCod = confirmedOrder.paymentMethod === 'Partial COD';

  try {
    const updatePayload = buildOrderPaymentConfirmUpdate({
      razorpayPaymentId: cleanPid,
      isPartialCod,
      codBalanceDue: confirmedOrder.codBalanceDue,
      statusHistory: confirmedOrder.statusHistory,
      invoiceNumber: confirmedOrder.invoiceNumber || `INV-${confirmedOrder.id.replace(/^#/, '')}`,
      gstMode: confirmedOrder.gstMode || 'inclusive',
      gstPercent: confirmedOrder.gstPercent ?? 18,
      gstAmount: confirmedOrder.gstAmount,
    });
    await updateDoc(doc(db, 'orders', confirmedOrder.id), updatePayload);
  } catch (updateErr) {
    console.warn(`[Firestore] updateDoc on ${path} fell back to setDoc:`, updateErr);
    try {
      const ownerUid = resolveOrderOwnerUid(
        confirmedOrder,
        firebaseUser,
        orderMetaMap.get(confirmedOrder.id)
      );
      const createPayload = sanitizeOrderForFirestore(confirmedOrder, ownerUid, 'create');
      await setDoc(doc(db, 'orders', confirmedOrder.id), createPayload);
    } catch (createErr) {
      console.warn(`[Firestore] Unable to sync confirmed ${path} immediately; queued locally:`, createErr);
      const pendingOrders = readPendingLocalOrders();
      pendingOrders[confirmedOrder.id] = confirmedOrder;
      writePendingLocalOrders(pendingOrders);
      return { synced: false, queuedLocally: true };
    }
  }

  const pendingOrders = readPendingLocalOrders();
  if (pendingOrders[confirmedOrder.id]) {
    delete pendingOrders[confirmedOrder.id];
    writePendingLocalOrders(pendingOrders);
  }
  return { synced: true, queuedLocally: false };
}

/**
 * Step C (Mobile Tab Reload Recovery): Fetches an order document by ID from Firestore.
 * Gracefully returns `null` if offline, not found, or `permission-denied` (guest session),
 * allowing callers to fall back to the saved local snapshot cleanly without crashing.
 */
export async function fetchOrderByIdDoc(orderId: string): Promise<Order | null> {
  const cleanId = orderId.trim();
  if (!cleanId) return null;
  try {
    const snap = await getDoc(doc(db, 'orders', cleanId));
    if (!snap.exists()) return null;
    return mapFirestoreOrderDoc(snap.id, snap.data() as Record<string, unknown>);
  } catch {
    return null;
  }
}

export async function persistOrderDoc(
  order: Order,
  options: {
    firebaseUser: User | null;
    isFirebaseAdmin: boolean;
    orderMetaMap: Map<string, OrderDocMeta>;
    forceCreate?: boolean;
  }
): Promise<{ synced: boolean; queuedLocally: boolean; errorCode?: string }> {
  const { firebaseUser, isFirebaseAdmin, orderMetaMap, forceCreate = false } = options;

  const isVerifiedAuth = Boolean(firebaseUser && firebaseUser.emailVerified);
  const hasRazorpayPid =
    (typeof order.razorpayPaymentId === 'string' && order.razorpayPaymentId.trim().length >= 4) ||
    (typeof order.razorpay_payment_id === 'string' && order.razorpay_payment_id.trim().length >= 4);
  const isPaidRazorpayOrder =
    hasRazorpayPid &&
    (order.paymentMethod === 'Online (Razorpay)' || order.paymentMethod === 'Partial COD');

  // Always allow immediate Firestore create for paid Razorpay / Partial COD orders (including mobile/guest UPI)
  if (!isVerifiedAuth && !(forceCreate && isPaidRazorpayOrder)) {
    const pendingOrders = readPendingLocalOrders();
    pendingOrders[order.id] = order;
    writePendingLocalOrders(pendingOrders);
    return { synced: false, queuedLocally: true };
  }

  const path = `orders/${order.id}`;
  try {
    const existingMeta = orderMetaMap.get(order.id);
    if (!forceCreate && existingMeta && isFirebaseAdmin && isVerifiedAuth) {
      const updatePayload = sanitizeOrderForFirestore(
        order,
        existingMeta.customerUid,
        'update',
        existingMeta.createdAt
      );
      delete updatePayload.id;
      delete updatePayload.customerUid;
      delete updatePayload.createdAt;
      delete updatePayload.date;
      delete updatePayload.customerId;
      await updateDoc(doc(db, 'orders', order.id), updatePayload);
    } else {
      const ownerUid = resolveOrderOwnerUid(order, firebaseUser, existingMeta);
      const createPayload = sanitizeOrderForFirestore(order, ownerUid, 'create');
      await setDoc(doc(db, 'orders', order.id), createPayload);
    }

    const pendingOrders = readPendingLocalOrders();
    if (pendingOrders[order.id]) {
      delete pendingOrders[order.id];
      writePendingLocalOrders(pendingOrders);
    }
    return { synced: true, queuedLocally: false };
  } catch (error) {
    const errCode = (error as { code?: string } | null)?.code;
    // Never infinitely re-queue an order permanently rejected by Firestore rules (e.g. deletedOrders tombstone)
    if (errCode === 'permission-denied' && isVerifiedAuth) {
      console.warn(`[Firestore] Order ${path} rejected by rules (likely permanently deleted); removing from local retry queue.`, error);
      const pendingOrders = readPendingLocalOrders();
      if (pendingOrders[order.id]) {
        delete pendingOrders[order.id];
        writePendingLocalOrders(pendingOrders);
      }
      return { synced: false, queuedLocally: false, errorCode: errCode };
    }
    // Never throw inside order persistence so the payment confirmation UI never freezes or crashes
    console.warn(`[Firestore] Unable to sync ${path} immediately; queued locally for retry:`, error);
    const pendingOrders = readPendingLocalOrders();
    pendingOrders[order.id] = order;
    writePendingLocalOrders(pendingOrders);
    return { synced: false, queuedLocally: true, errorCode: errCode };
  }
}

function canRunAdminOrderWrite(isFirebaseAdminFlag: boolean): boolean {
  if (isFirebaseAdminFlag) return true;
  const user = auth.currentUser;
  return Boolean(user && user.emailVerified && isAuthorizedAdminEmail(user.email));
}

async function formatAdminOrderWriteError(
  error: unknown,
  path: string,
  actionLabel: string
): Promise<string> {
  const errObj = error as { code?: string; message?: string } | null;
  const user = auth.currentUser;
  const authSummary = `email=${user?.email || 'none'}, verified=${Boolean(user?.emailVerified)}`;
  let docState = 'unknown';
  try {
    const snap = await getDoc(doc(db, ...path.split('/') as [string, string]));
    docState = snap.exists() ? 'exists' : 'missing';
  } catch (readErr) {
    const readCode = (readErr as { code?: string } | null)?.code || 'read-err';
    docState = readCode;
  }
  const baseMsg = errObj?.code
    ? `Firestore error (${errObj.code}): ${errObj.message || actionLabel}`
    : errObj?.message || actionLabel;
  return `${baseMsg} [${authSummary}, doc=${docState}]`;
}

export async function softDeleteOrderDoc(
  orderId: string,
  isFirebaseAdmin: boolean,
  orderMetaMap: Map<string, OrderDocMeta>
): Promise<{ ok: boolean; error?: string }> {
  if (!canRunAdminOrderWrite(isFirebaseAdmin)) {
    return { ok: false, error: 'Super Admin Google login required to delete orders from Firestore.' };
  }
  const path = `orders/${orderId}`;
  const orderRef = doc(db, 'orders', orderId);
  const payload = {
    isDeleted: true,
    deletedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const snap = await getDoc(orderRef);
    if (!snap.exists()) {
      orderMetaMap.delete(orderId);
      return { ok: true };
    }
  } catch {
    // Proceed to updateDoc attempt so exact write error surfaces if rules deny
  }

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      await updateDoc(orderRef, payload);
      return { ok: true };
    } catch (error) {
      const errObj = error as { code?: string; message?: string } | null;
      if (errObj?.code === 'not-found') {
        orderMetaMap.delete(orderId);
        return { ok: true };
      }
      if (errObj?.code === 'permission-denied' && attempt === 0 && auth.currentUser) {
        try {
          await auth.currentUser.getIdToken(true);
          continue;
        } catch {
          // Fall through to detailed error return
        }
      }
      console.warn(`[Firestore] Failed to soft-delete ${path}:`, error);
      return {
        ok: false,
        error: await formatAdminOrderWriteError(error, path, 'Could not move order to Recycle Bin.'),
      };
    }
  }
  return { ok: false, error: 'Could not move order to Recycle Bin.' };
}

export async function restoreOrderDoc(
  orderId: string,
  isFirebaseAdmin: boolean
): Promise<{ ok: boolean; error?: string }> {
  if (!canRunAdminOrderWrite(isFirebaseAdmin)) {
    return { ok: false, error: 'Super Admin Google login required to restore orders.' };
  }
  const path = `orders/${orderId}`;
  const orderRef = doc(db, 'orders', orderId);
  const payload = {
    isDeleted: false,
    deletedAt: deleteField(),
    updatedAt: serverTimestamp(),
  };

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      await updateDoc(orderRef, payload);
      return { ok: true };
    } catch (error) {
      const errObj = error as { code?: string; message?: string } | null;
      if (errObj?.code === 'permission-denied' && attempt === 0 && auth.currentUser) {
        try {
          await auth.currentUser.getIdToken(true);
          continue;
        } catch {
          // Fall through to detailed error return
        }
      }
      console.warn(`[Firestore] Failed to restore ${path}:`, error);
      return {
        ok: false,
        error: await formatAdminOrderWriteError(error, path, 'Could not restore order.'),
      };
    }
  }
  return { ok: false, error: 'Could not restore order.' };
}

export async function permanentlyDeleteOrderDoc(
  orderId: string,
  razorpayPaymentId: string | undefined,
  isFirebaseAdmin: boolean,
  orderMetaMap: Map<string, OrderDocMeta>
): Promise<{ ok: boolean; error?: string }> {
  if (!canRunAdminOrderWrite(isFirebaseAdmin)) {
    return { ok: false, error: 'Super Admin Google login required to permanently delete orders.' };
  }
  const path = `orders/${orderId}`;
  const cleanId = orderId.trim();
  const cleanRzpPid = (razorpayPaymentId || '').trim().slice(0, 100);
  try {
    // Write tombstone FIRST so Razorpay auto-sync never resurrects this order
    if (/^[a-zA-Z0-9_-]{1,128}$/.test(cleanId)) {
      const tombstone: Record<string, unknown> = {
        id: cleanId,
        deletedAt: serverTimestamp(),
      };
      if (cleanRzpPid) {
        tombstone.razorpayPaymentId = cleanRzpPid;
      }
      await setDoc(doc(db, 'deletedOrders', cleanId), tombstone);
    }
  } catch (tombErr) {
    console.warn(`[Firestore] Failed to write deletedOrders tombstone for ${cleanId}:`, tombErr);
  }
  try {
    await deleteDoc(doc(db, 'orders', orderId));
    orderMetaMap.delete(orderId);
    return { ok: true };
  } catch (error) {
    const errObj = error as { code?: string; message?: string } | null;
    if (errObj?.code === 'not-found') {
      orderMetaMap.delete(orderId);
      return { ok: true };
    }
    console.warn(`[Firestore] Failed to permanently delete ${path}:`, error);
    return {
      ok: false,
      error: errObj?.code
        ? `Firestore error (${errObj.code}): ${errObj.message || 'Could not permanently delete order.'}`
        : errObj?.message || 'Could not permanently delete order.',
    };
  }
}

export async function deleteOrderDoc(
  orderId: string,
  isFirebaseAdmin: boolean,
  orderMetaMap: Map<string, OrderDocMeta>
): Promise<boolean> {
  const res = await permanentlyDeleteOrderDoc(orderId, undefined, isFirebaseAdmin, orderMetaMap);
  return res.ok;
}

export async function persistSettingsDoc(
  nextSettings: StoreSettings,
  nextCategories: string[],
  currentProducts: SparePart[],
  isFirebaseAdmin: boolean
): Promise<boolean> {
  if (!isFirebaseAdmin) return false;
  const path = 'settings/store';
  try {
    const mergedCats = mergeCategoriesWithProducts(nextCategories, currentProducts);
    const payload = sanitizeSettingsForFirestore(nextSettings, mergedCats);
    await setDoc(doc(db, 'settings', 'store'), payload);
    writePendingLocalCategories([]);
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    return false;
  }
}

export async function persistFshipSecretsDoc(
  fshipApiSignature: string,
  isFirebaseAdmin: boolean
): Promise<boolean> {
  if (!isFirebaseAdmin) return false;
  const path = 'settings/fshipSecrets';
  try {
    const payload = sanitizeFshipSecretsForFirestore(fshipApiSignature);
    await setDoc(doc(db, 'settings', 'fshipSecrets'), payload);
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    return false;
  }
}

export async function syncAllLocalDataToFirestore(params: {
  firebaseUser: User | null;
  isFirebaseAdmin: boolean;
  hasLoadedCloudProducts: boolean;
  cloudProductsCount: number;
  settings: StoreSettings;
  effectiveCategories: string[];
  products: SparePart[];
  orders: Order[];
  productCreatedAtMap: Map<string, Timestamp>;
  orderMetaMap: Map<string, OrderDocMeta>;
}): Promise<{
  success: boolean;
  syncedProducts: number;
  syncedOrders: number;
  error?: string;
}> {
  const {
    firebaseUser,
    isFirebaseAdmin,
    hasLoadedCloudProducts,
    cloudProductsCount,
    settings,
    effectiveCategories,
    products,
    orders,
    productCreatedAtMap,
    orderMetaMap,
  } = params;

  if (!firebaseUser || !isFirebaseAdmin) {
    return {
      success: false,
      syncedProducts: 0,
      syncedOrders: 0,
      error: 'Please sign in with an authorized Store Admin account first.',
    };
  }

  if (!hasLoadedCloudProducts && cloudProductsCount === 0) {
    return {
      success: false,
      syncedProducts: 0,
      syncedOrders: 0,
      error: 'Cloud catalog is still loading. Please wait 2 seconds and try again so existing products are not overwritten.',
    };
  }

  let syncedProducts = 0;
  let syncedOrders = 0;

  try {
    // 1. Sync Store Settings & FULL Merged Categories (including all recovered custom categories)
    const mergedCategories = mergeCategoriesWithProducts(effectiveCategories, products);
    await persistSettingsDoc(settings, mergedCategories, products, isFirebaseAdmin);

    // 2. Apply any queued local product deletions first
    const pending = readPendingLocalProducts();
    for (const delId of pending.deletes) {
      try {
        await deleteDoc(doc(db, 'products', delId));
        productCreatedAtMap.delete(delId);
      } catch {
        // ignore if already deleted in cloud
      }
    }

    // 3. Sync All Active Products (skip un-saved demo seed items if real cloud inventory already exists)
    const hasRealInventory = products.some((p) => !DEMO_SEED_PRODUCT_IDS.has(p.id));
    for (const part of products) {
      const ref = doc(db, 'products', part.id);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        const ts = snap.data().createdAt as Timestamp | undefined;
        if (ts) productCreatedAtMap.set(part.id, ts);
        const payload = sanitizeProductForFirestore(part, 'update', ts);
        delete payload.id;
        delete payload.createdAt;
        await updateDoc(ref, payload);
        syncedProducts += 1;
      } else if (!hasRealInventory || !DEMO_SEED_PRODUCT_IDS.has(part.id)) {
        await setDoc(ref, sanitizeProductForFirestore(part, 'create'));
        syncedProducts += 1;
      }
    }

    // Clear local pending queues once successfully flushed to Firebase
    writePendingLocalProducts({ upserts: {}, deletes: [] });
    writePendingLocalCategories([]);
    writePendingLocalOrders({});

    // 4. Sync All Orders
    for (const order of orders) {
      const ref = doc(db, 'orders', order.id);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        const d = snap.data();
        const ts = d.createdAt as Timestamp | undefined;
        const uid = String(d.customerUid || firebaseUser.uid);
        if (ts) orderMetaMap.set(order.id, { createdAt: ts, customerUid: uid });
        const payload = sanitizeOrderForFirestore(order, uid, 'update', ts);
        delete payload.id;
        delete payload.customerUid;
        delete payload.createdAt;
        delete payload.date;
        delete payload.customerId;
        await updateDoc(ref, payload);
      } else {
        await setDoc(ref, sanitizeOrderForFirestore(order, firebaseUser.uid, 'create'));
      }
      syncedOrders += 1;
    }

    return { success: true, syncedProducts, syncedOrders };
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Firebase sync failed.';
    return { success: false, syncedProducts, syncedOrders, error: msg };
  }
}

export interface ProductBackupRestoreResult {
  success: boolean;
  restoredCount: number;
  updatedCount: number;
  createdCount: number;
  skippedCount: number;
  failedCount: number;
  mergedProducts: SparePart[];
  error?: string;
}

function normalizeRestoredDocId(rawId: unknown, index: number): string {
  const cleaned =
    typeof rawId === 'string'
      ? rawId.trim().replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128)
      : '';
  return cleaned || `part-${Date.now()}-${index}`;
}

/**
 * Safely upserts an imported JSON backup array of products back into Firestore
 * without deleting any existing products or wiping unrelated/omitted fields.
 */
export async function restoreProductsBackupToFirestore(
  items: Partial<SparePart>[],
  options: {
    isFirebaseAdmin: boolean;
    existingProducts: SparePart[];
    productCreatedAtMap: Map<string, Timestamp>;
    onProgress?: (done: number, total: number) => void;
  }
): Promise<ProductBackupRestoreResult> {
  const { isFirebaseAdmin, existingProducts, productCreatedAtMap, onProgress } = options;

  if (!isFirebaseAdmin) {
    return {
      success: false,
      restoredCount: 0,
      updatedCount: 0,
      createdCount: 0,
      skippedCount: 0,
      failedCount: 0,
      mergedProducts: existingProducts,
      error: 'Please sign in with an authorized Store Admin account first to restore products to Firestore.',
    };
  }

  if (!Array.isArray(items) || items.length === 0) {
    return {
      success: false,
      restoredCount: 0,
      updatedCount: 0,
      createdCount: 0,
      skippedCount: 0,
      failedCount: 0,
      mergedProducts: existingProducts,
      error: 'The selected JSON file does not contain any products.',
    };
  }

  const existingById = new Map<string, SparePart>(existingProducts.map((p) => [p.id, p]));
  const upsertedMap = new Map<string, SparePart>();
  let updatedCount = 0;
  let createdCount = 0;
  let skippedCount = 0;
  let failedCount = 0;

  for (let i = 0; i < items.length; i += 1) {
    const raw = items[i];
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      skippedCount += 1;
      onProgress?.(i + 1, items.length);
      continue;
    }

    const hasIdentifier =
      (typeof raw.id === 'string' && raw.id.trim().length > 0) ||
      (typeof raw.name === 'string' && raw.name.trim().length > 0);
    if (!hasIdentifier) {
      skippedCount += 1;
      onProgress?.(i + 1, items.length);
      continue;
    }

    const docId = normalizeRestoredDocId(raw.id, i);
    const ref = doc(db, 'products', docId);

    try {
      const snap = await getDoc(ref);
      const localExisting = existingById.get(docId);

      if (snap.exists()) {
        const remoteData = snap.data() as Record<string, unknown>;
        const existingTs = remoteData.createdAt as Timestamp | undefined;
        if (existingTs) productCreatedAtMap.set(docId, existingTs);

        const baseExisting = mapFirestoreProductDoc(docId, remoteData);

        const hasIncomingImages = raw.images !== undefined || raw.imageUrl !== undefined;
        const resolvedImages = hasIncomingImages
          ? getValidProductImages(
              typeof raw.imageUrl === 'string' ? raw.imageUrl : baseExisting.imageUrl,
              Array.isArray(raw.images) ? raw.images : baseExisting.images
            )
          : baseExisting.images && baseExisting.images.length > 0
            ? baseExisting.images
            : getValidProductImages(baseExisting.imageUrl, []);

        const mergedSpecs: SparePart['specs'] = {
          ...(baseExisting.specs || {}),
          ...(raw.specs && typeof raw.specs === 'object' ? raw.specs : {}),
        };

        const mergedPart: SparePart = {
          ...baseExisting,
          id: docId,
          name:
            typeof raw.name === 'string' && raw.name.trim()
              ? raw.name.trim()
              : baseExisting.name,
          partNumber:
            typeof raw.partNumber === 'string' && raw.partNumber.trim()
              ? raw.partNumber.trim()
              : baseExisting.partNumber,
          category:
            typeof raw.category === 'string' && raw.category.trim()
              ? raw.category.trim()
              : baseExisting.category,
          brand:
            typeof raw.brand === 'string' && raw.brand.trim()
              ? raw.brand.trim()
              : baseExisting.brand,
          compatibleBikes: Array.isArray(raw.compatibleBikes)
            ? raw.compatibleBikes.map((b) => String(b).trim()).filter(Boolean)
            : baseExisting.compatibleBikes,
          isUniversal:
            typeof raw.isUniversal === 'boolean' ? raw.isUniversal : baseExisting.isUniversal,
          isTestProduct:
            typeof raw.isTestProduct === 'boolean'
              ? raw.isTestProduct
              : baseExisting.isTestProduct,
          price:
            typeof raw.price === 'number' && Number.isFinite(raw.price)
              ? Math.max(0, raw.price)
              : baseExisting.price,
          mrp:
            typeof raw.mrp === 'number' && Number.isFinite(raw.mrp)
              ? Math.max(0, raw.mrp)
              : baseExisting.mrp,
          stock:
            typeof raw.stock === 'number' && Number.isFinite(raw.stock)
              ? Math.max(0, Math.floor(raw.stock))
              : baseExisting.stock,
          imageUrl: resolvedImages[0] || baseExisting.imageUrl,
          images: resolvedImages,
          description:
            typeof raw.description === 'string' ? raw.description : baseExisting.description,
          specs: mergedSpecs,
          isGenuineOem:
            typeof raw.isGenuineOem === 'boolean' ? raw.isGenuineOem : baseExisting.isGenuineOem,
          rating:
            typeof raw.rating === 'number' && Number.isFinite(raw.rating)
              ? Math.max(0, Math.min(5, raw.rating))
              : baseExisting.rating,
          reviewCount:
            typeof raw.reviewCount === 'number' && Number.isFinite(raw.reviewCount)
              ? Math.max(0, Math.floor(raw.reviewCount))
              : baseExisting.reviewCount,
          createdAt: baseExisting.createdAt,
        };

        const updatePayload = sanitizeProductForFirestore(mergedPart, 'update', existingTs);
        delete updatePayload.id;
        delete updatePayload.createdAt;
        await updateDoc(ref, updatePayload);
        upsertedMap.set(docId, mergedPart);
        updatedCount += 1;
      } else {
        const resolvedImages = getValidProductImages(
          typeof raw.imageUrl === 'string' ? raw.imageUrl : localExisting?.imageUrl || '',
          Array.isArray(raw.images) ? raw.images : localExisting?.images || []
        );

        const newPart: SparePart = {
          id: docId,
          name:
            typeof raw.name === 'string' && raw.name.trim()
              ? raw.name.trim()
              : localExisting?.name || 'Spare Part',
          partNumber:
            typeof raw.partNumber === 'string' && raw.partNumber.trim()
              ? raw.partNumber.trim()
              : localExisting?.partNumber || `OEM-${Date.now()}-${i}`,
          category:
            typeof raw.category === 'string' && raw.category.trim()
              ? raw.category.trim()
              : localExisting?.category || 'Brakes',
          brand:
            typeof raw.brand === 'string' && raw.brand.trim()
              ? raw.brand.trim()
              : localExisting?.brand || 'Sahaj OEM Genuine',
          compatibleBikes: Array.isArray(raw.compatibleBikes)
            ? raw.compatibleBikes.map((b) => String(b).trim()).filter(Boolean)
            : localExisting?.compatibleBikes || [],
          isUniversal:
            typeof raw.isUniversal === 'boolean'
              ? raw.isUniversal
              : Boolean(localExisting?.isUniversal),
          isTestProduct:
            typeof raw.isTestProduct === 'boolean'
              ? raw.isTestProduct
              : Boolean(localExisting?.isTestProduct),
          price:
            typeof raw.price === 'number' && Number.isFinite(raw.price)
              ? Math.max(0, raw.price)
              : localExisting?.price || 0,
          mrp:
            typeof raw.mrp === 'number' && Number.isFinite(raw.mrp)
              ? Math.max(0, raw.mrp)
              : localExisting?.mrp || (typeof raw.price === 'number' ? Math.max(0, raw.price) : 0),
          stock:
            typeof raw.stock === 'number' && Number.isFinite(raw.stock)
              ? Math.max(0, Math.floor(raw.stock))
              : localExisting?.stock || 0,
          imageUrl: resolvedImages[0] || '',
          images: resolvedImages,
          description:
            typeof raw.description === 'string'
              ? raw.description
              : localExisting?.description || '',
          specs:
            raw.specs && typeof raw.specs === 'object'
              ? { ...(localExisting?.specs || {}), ...raw.specs }
              : localExisting?.specs || {},
          isGenuineOem:
            typeof raw.isGenuineOem === 'boolean'
              ? raw.isGenuineOem
              : localExisting?.isGenuineOem ?? true,
          rating:
            typeof raw.rating === 'number' && Number.isFinite(raw.rating)
              ? Math.max(0, Math.min(5, raw.rating))
              : localExisting?.rating || 5,
          reviewCount:
            typeof raw.reviewCount === 'number' && Number.isFinite(raw.reviewCount)
              ? Math.max(0, Math.floor(raw.reviewCount))
              : localExisting?.reviewCount || 1,
          createdAt:
            typeof raw.createdAt === 'string' && raw.createdAt.trim()
              ? raw.createdAt
              : localExisting?.createdAt || new Date().toISOString(),
        };

        const createPayload = sanitizeProductForFirestore(newPart, 'create');
        await setDoc(ref, createPayload, { merge: true });
        upsertedMap.set(docId, newPart);
        createdCount += 1;
      }
    } catch (err) {
      console.warn(`[RestoreProductsBackup] Failed to upsert products/${docId}:`, err);
      failedCount += 1;
    }

    onProgress?.(i + 1, items.length);
  }

  const mergedMap = new Map<string, SparePart>(existingProducts.map((p) => [p.id, p]));
  upsertedMap.forEach((part, id) => {
    mergedMap.set(id, part);
  });
  const mergedProducts = sortStoreProducts(Array.from(mergedMap.values()));

  const restoredCount = updatedCount + createdCount;
  return {
    success: restoredCount > 0 || (failedCount === 0 && skippedCount === 0),
    restoredCount,
    updatedCount,
    createdCount,
    skippedCount,
    failedCount,
    mergedProducts,
    error:
      restoredCount === 0 && failedCount > 0
        ? 'Failed to restore products to Firestore. Please verify your Admin login and JSON format.'
        : undefined,
  };
}

