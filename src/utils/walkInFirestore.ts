import { doc, setDoc, deleteDoc, Timestamp, DocumentData } from 'firebase/firestore';
import { WalkInSale, WalkInSaleItem, WalkInPaymentMethod } from '../types';
import {
  db,
  OperationType,
  handleFirestoreError,
  sanitizeWalkInSaleForFirestore,
} from '../firebase';
import { safeLocalGet, safeLocalSet } from './safeStorage';

const WALKIN_STORAGE_KEY = 'sahaj_walkin_sales_v1';

export function sortWalkInSales(sales: WalkInSale[]): WalkInSale[] {
  return [...sales].sort((a, b) => {
    const tA = new Date(a.date || a.createdAt || 0).getTime();
    const tB = new Date(b.date || b.createdAt || 0).getTime();
    return tB - tA;
  });
}

export function loadInitialWalkInSales(): WalkInSale[] {
  try {
    const raw = safeLocalGet(WALKIN_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return sortWalkInSales(parsed as WalkInSale[]);
    }
  } catch {
    // ignore storage errors
  }
  return [];
}

export function saveLocalWalkInSales(sales: WalkInSale[]): void {
  try {
    safeLocalSet(WALKIN_STORAGE_KEY, JSON.stringify(sales));
  } catch {
    // ignore quota errors
  }
}

export function mapFirestoreWalkInDoc(docId: string, d: DocumentData): WalkInSale {
  const rawItems = Array.isArray(d.items) ? d.items : [];
  const items: WalkInSaleItem[] = rawItems.map((it: Record<string, unknown>, idx: number) => ({
    id: String(it.id || `item-${idx + 1}`),
    productId: it.productId ? String(it.productId) : undefined,
    name: String(it.name || 'Spare Part'),
    partNumber: String(it.partNumber || 'COUNTER'),
    hsnCode: it.hsnCode ? String(it.hsnCode) : undefined,
    price: Number(it.price) || 0,
    quantity: Math.max(1, Number(it.quantity) || 1),
  }));

  const validMethods: WalkInPaymentMethod[] = [
    'Cash',
    'UPI',
    'Card',
    'NetBanking',
    'COD',
    'Udhaar / Credit',
  ];
  const paymentMethod: WalkInPaymentMethod = validMethods.includes(d.paymentMethod)
    ? d.paymentMethod
    : 'Cash';

  const paymentStatus: 'Paid' | 'Partial Paid' | 'Pending' =
    d.paymentStatus === 'Pending'
      ? 'Pending'
      : d.paymentStatus === 'Partial Paid'
        ? 'Partial Paid'
        : 'Paid';

  const gstMode =
    d.gstMode === 'none' || d.gstMode === 'inclusive' || d.gstMode === 'exclusive'
      ? d.gstMode
      : 'none';

  const billingType =
    d.billingType === 'Prepaid' || d.billingType === 'COD' || d.billingType === 'Partial COD'
      ? d.billingType
      : paymentMethod === 'COD'
        ? 'COD'
        : paymentStatus === 'Partial Paid'
          ? 'Partial COD'
          : 'Prepaid';

  return {
    id: String(d.id || docId),
    invoiceNumber: d.invoiceNumber ? String(d.invoiceNumber) : undefined,
    date: String(d.date || new Date().toISOString()),
    customerName: String(d.customerName || 'Walk-In Customer'),
    phone: String(d.phone || ''),
    email: d.email ? String(d.email) : undefined,
    address: d.address ? String(d.address) : undefined,
    city: d.city ? String(d.city) : undefined,
    state: d.state ? String(d.state) : undefined,
    pincode: d.pincode ? String(d.pincode) : undefined,
    customerGstin: d.customerGstin ? String(d.customerGstin) : undefined,
    bikeModel: d.bikeModel ? String(d.bikeModel) : undefined,
    items,
    subtotal: Number(d.subtotal) || 0,
    discount: Number(d.discount) || 0,
    shippingFee: typeof d.shippingFee === 'number' ? d.shippingFee : 0,
    gstMode,
    gstPercent: typeof d.gstPercent === 'number' ? d.gstPercent : 0,
    gstAmount: typeof d.gstAmount === 'number' ? d.gstAmount : 0,
    total: Number(d.total) || 0,
    billingType,
    paymentMethod,
    paymentStatus,
    advancePaid: typeof d.advancePaid === 'number' ? d.advancePaid : undefined,
    balanceDue: typeof d.balanceDue === 'number' ? d.balanceDue : undefined,
    courierName: d.courierName ? String(d.courierName) : undefined,
    trackingNumber: d.trackingNumber ? String(d.trackingNumber) : undefined,
    transactionRef: d.transactionRef ? String(d.transactionRef) : undefined,
    notes: d.notes ? String(d.notes) : undefined,
    deductedStock: typeof d.deductedStock === 'boolean' ? d.deductedStock : undefined,
    createdAt:
      d.createdAt && typeof d.createdAt.toDate === 'function'
        ? d.createdAt.toDate().toISOString()
        : String(d.date || new Date().toISOString()),
  };
}

export async function persistWalkInSaleDoc(
  sale: WalkInSale,
  isAdmin: boolean,
  createdAtMap: Map<string, Timestamp>
): Promise<boolean> {
  if (!isAdmin) return false;
  const path = `walkInSales/${sale.id}`;
  const existingCreatedAt = createdAtMap.get(sale.id);
  const mode: 'create' | 'update' = existingCreatedAt ? 'update' : 'create';
  try {
    const payload = sanitizeWalkInSaleForFirestore(sale, mode, existingCreatedAt);
    await setDoc(doc(db, 'walkInSales', sale.id), payload);
    return true;
  } catch (error) {
    handleFirestoreError(error, mode === 'create' ? OperationType.CREATE : OperationType.UPDATE, path);
    return false;
  }
}

export async function deleteWalkInSaleDoc(
  saleId: string,
  isAdmin: boolean,
  createdAtMap: Map<string, Timestamp>
): Promise<boolean> {
  if (!isAdmin) return false;
  const path = `walkInSales/${saleId}`;
  try {
    await deleteDoc(doc(db, 'walkInSales', saleId));
    createdAtMap.delete(saleId);
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
    return false;
  }
}
