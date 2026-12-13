import { doc, setDoc, deleteDoc, Timestamp, DocumentData } from 'firebase/firestore';
import { CustomerAccount } from '../types';
import {
  db,
  OperationType,
  handleFirestoreError,
  sanitizeCustomerProfileForFirestore,
} from '../firebase';

export function mapFirestoreCustomerDoc(
  docId: string,
  d: DocumentData,
  existingLocal?: CustomerAccount
): CustomerAccount {
  return {
    id: String(d.id || docId),
    email: String(d.email || ''),
    // Passwords are never stored in Firestore; preserve any local-only password if present
    password: existingLocal?.password || '',
    name: String(d.name || 'Customer'),
    phone: String(d.phone || ''),
    address: d.address ? String(d.address) : '',
    city: d.city ? String(d.city) : '',
    state: d.state ? String(d.state) : '',
    pincode: d.pincode ? String(d.pincode) : '',
    bikeModel: d.bikeModel ? String(d.bikeModel) : '',
    notes: d.notes ? String(d.notes) : undefined,
    deleted: d.deleted === true,
    createdAt:
      d.createdAt && typeof d.createdAt.toDate === 'function'
        ? d.createdAt.toDate().toISOString()
        : existingLocal?.createdAt || new Date().toISOString(),
  };
}

export async function persistCustomerProfileDoc(
  account: CustomerAccount,
  isAdmin: boolean,
  createdAtMap: Map<string, Timestamp>
): Promise<boolean> {
  if (!isAdmin) return false;
  const path = `customers/${account.id}`;
  const existingCreatedAt = createdAtMap.get(account.id);
  const mode: 'create' | 'update' = existingCreatedAt ? 'update' : 'create';
  try {
    const payload = sanitizeCustomerProfileForFirestore(account, mode, existingCreatedAt);
    await setDoc(doc(db, 'customers', account.id), payload);
    return true;
  } catch (error) {
    handleFirestoreError(
      error,
      mode === 'create' ? OperationType.CREATE : OperationType.UPDATE,
      path
    );
    return false;
  }
}

export async function deleteCustomerProfileDoc(
  customerId: string,
  isAdmin: boolean,
  createdAtMap: Map<string, Timestamp>
): Promise<boolean> {
  if (!isAdmin) return false;
  const path = `customers/${customerId}`;
  try {
    await deleteDoc(doc(db, 'customers', customerId));
    createdAtMap.delete(customerId);
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
    return false;
  }
}
