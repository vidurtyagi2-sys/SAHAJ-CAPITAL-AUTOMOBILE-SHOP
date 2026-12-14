import { doc, setDoc, deleteDoc, Timestamp, DocumentData } from 'firebase/firestore';
import { ReturnRequest, ReturnReason, ReturnStatus } from '../types';
import {
  db,
  OperationType,
  handleFirestoreError,
  sanitizeReturnRequestForFirestore,
} from '../firebase';
import { safeLocalGet, safeLocalSet } from './safeStorage';

const RETURNS_STORAGE_KEY = 'sahaj_return_requests_v1';

export function sortReturnRequests(items: ReturnRequest[]): ReturnRequest[] {
  return [...items].sort((a, b) => {
    const tA = new Date(a.createdAt || 0).getTime();
    const tB = new Date(b.createdAt || 0).getTime();
    return tB - tA;
  });
}

export function loadInitialReturnRequests(): ReturnRequest[] {
  try {
    const raw = safeLocalGet(RETURNS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return sortReturnRequests(parsed as ReturnRequest[]);
    }
  } catch {
    // ignore storage errors
  }
  return [];
}

export function saveLocalReturnRequests(items: ReturnRequest[]): void {
  try {
    safeLocalSet(RETURNS_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignore quota errors
  }
}

export function mapFirestoreReturnRequestDoc(docId: string, d: DocumentData): ReturnRequest {
  const validReasons: ReturnReason[] = [
    'wrong_fit',
    'wrong_item',
    'damaged',
    'ordered_wrong_part',
    'missing_item',
  ];
  const reason: ReturnReason = validReasons.includes(d.reason) ? d.reason : 'wrong_fit';

  const validStatuses: ReturnStatus[] = ['review', 'approved', 'refunded', 'rejected'];
  const status: ReturnStatus = validStatuses.includes(d.status) ? d.status : 'review';

  return {
    id: String(d.id || docId),
    orderNumber: String(d.orderNumber || ''),
    customerUid: d.customerUid ? String(d.customerUid) : undefined,
    customerName: String(d.customerName || 'Customer'),
    contact: String(d.contact || ''),
    phone: d.phone ? String(d.phone) : undefined,
    email: d.email ? String(d.email) : undefined,
    requestType: d.requestType === 'exchange' ? 'exchange' : 'return',
    reason,
    itemDetails: String(d.itemDetails || ''),
    refundUpiOrBank: d.refundUpiOrBank ? String(d.refundUpiOrBank) : undefined,
    customerNotes: d.customerNotes ? String(d.customerNotes) : undefined,
    status,
    returnTrackingNumber: d.returnTrackingNumber ? String(d.returnTrackingNumber) : undefined,
    refundAmount: typeof d.refundAmount === 'number' ? d.refundAmount : 0,
    refundRef: d.refundRef ? String(d.refundRef) : undefined,
    adminNotes: d.adminNotes ? String(d.adminNotes) : undefined,
    createdAt:
      d.createdAt && typeof d.createdAt.toDate === 'function'
        ? d.createdAt.toDate().toISOString()
        : new Date().toISOString(),
    updatedAt:
      d.updatedAt && typeof d.updatedAt.toDate === 'function'
        ? d.updatedAt.toDate().toISOString()
        : undefined,
  };
}

export async function createReturnRequestDoc(req: ReturnRequest): Promise<boolean> {
  const path = `returnRequests/${req.id}`;
  try {
    const payload = sanitizeReturnRequestForFirestore(req, 'create');
    await setDoc(doc(db, 'returnRequests', req.id), payload);
    return true;
  } catch (error) {
    console.warn('Return request Firestore create fallback to local:', error);
    try {
      handleFirestoreError(error, OperationType.CREATE, path);
    } catch {
      // swallow so customer flow still succeeds locally if offline
    }
    return false;
  }
}

export async function updateReturnRequestDoc(
  req: ReturnRequest,
  isAdmin: boolean,
  createdAtMap: Map<string, Timestamp>
): Promise<boolean> {
  if (!isAdmin) return false;
  const path = `returnRequests/${req.id}`;
  const existingCreatedAt = createdAtMap.get(req.id);
  const mode: 'create' | 'update' = existingCreatedAt ? 'update' : 'create';
  try {
    const payload = sanitizeReturnRequestForFirestore(req, mode, existingCreatedAt);
    await setDoc(doc(db, 'returnRequests', req.id), payload);
    return true;
  } catch (error) {
    handleFirestoreError(error, mode === 'create' ? OperationType.CREATE : OperationType.UPDATE, path);
    return false;
  }
}

export async function deleteReturnRequestDoc(
  requestId: string,
  isAdmin: boolean,
  createdAtMap: Map<string, Timestamp>
): Promise<boolean> {
  if (!isAdmin) return false;
  const path = `returnRequests/${requestId}`;
  try {
    await deleteDoc(doc(db, 'returnRequests', requestId));
    createdAtMap.delete(requestId);
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
    return false;
  }
}
