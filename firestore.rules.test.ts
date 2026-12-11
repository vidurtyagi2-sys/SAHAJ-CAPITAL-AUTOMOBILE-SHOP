/**
 * Phase 0: Payload-First Security TDD Test Suite for firestore.rules
 *
 * Verifies that all 12 "Dirty Dozen" adversarial payloads return PERMISSION_DENIED
 * against the Firestore Security Rules emulator (`@firebase/rules-unit-testing`).
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  actor: {
    uid: string | null;
    email?: string;
    email_verified?: boolean;
  };
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_PAYLOADS: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Product Creation',
    actor: { uid: null },
    operation: 'create',
    path: 'products/part-hack',
    payload: { id: 'part-hack', name: 'Fake Part', price: 1 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Non-Admin Product Price Tampering',
    actor: { uid: 'cust-1', email: 'buyer@example.com', email_verified: true },
    operation: 'update',
    path: 'products/part-1',
    payload: { price: 1 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Product Shadow / Ghost Field Injection',
    actor: { uid: 'admin-1', email: 'vidurtyagi2@gmail.com', email_verified: true },
    operation: 'create',
    path: 'products/part-ghost',
    payload: {
      id: 'part-ghost',
      name: 'Chain Kit',
      partNumber: 'OEM-123',
      category: 'Transmission',
      brand: 'Hero',
      compatibleBikes: ['Hero Splendor Plus'],
      price: 899,
      mrp: 1099,
      stock: 10,
      imageUrl: 'https://example.com/a.jpg',
      images: ['https://example.com/a.jpg'],
      description: 'Genuine chain kit',
      specs: {},
      isGenuineOem: true,
      rating: 5,
      reviewCount: 1,
      isVerifiedHack: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Document ID Poisoning Attack (>128 chars / invalid chars)',
    actor: { uid: 'admin-1', email: 'vidurtyagi2@gmail.com', email_verified: true },
    operation: 'create',
    path: 'products/' + 'a'.repeat(140),
    payload: { id: 'a'.repeat(140), name: 'Poisoned' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Order Identity Spoofing (customerUid != auth.uid)',
    actor: { uid: 'cust-A', email: 'a@example.com', email_verified: true },
    operation: 'create',
    path: 'orders/SCA-ORD-5555',
    payload: {
      id: 'SCA-ORD-5555',
      customerUid: 'cust-B',
      orderStatus: 'pending',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Order PII Blanket Read by Non-Owner',
    actor: { uid: 'cust-A', email: 'a@example.com', email_verified: true },
    operation: 'get',
    path: 'orders/SCA-ORD-OWNED-BY-B',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Order Unfiltered List Scrape by Non-Owner',
    actor: { uid: 'cust-A', email: 'a@example.com', email_verified: true },
    operation: 'list',
    path: 'orders',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Order Payment Status Tampering by Customer',
    actor: { uid: 'cust-A', email: 'a@example.com', email_verified: true },
    operation: 'update',
    path: 'orders/SCA-ORD-OWNED-BY-A',
    payload: { paymentStatus: 'paid' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Order Terminal State Mutation (Delivered -> Cancelled)',
    actor: { uid: 'cust-A', email: 'a@example.com', email_verified: true },
    operation: 'update',
    path: 'orders/SCA-ORD-DELIVERED-A',
    payload: { orderStatus: 'cancelled' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Order Client Timestamp Forgery (Backdated createdAt)',
    actor: { uid: 'cust-A', email: 'a@example.com', email_verified: true },
    operation: 'create',
    path: 'orders/SCA-ORD-7777',
    payload: {
      id: 'SCA-ORD-7777',
      customerUid: 'cust-A',
      createdAt: '2020-01-01T00:00:00Z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Admin Email Spoofing Without email_verified == true',
    actor: { uid: 'spoof-1', email: 'vidurtyagi2@gmail.com', email_verified: false },
    operation: 'update',
    path: 'settings/store',
    payload: { upiId: 'attacker@upi' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Self-Assigned Admin Role Escalation',
    actor: { uid: 'cust-A', email: 'a@example.com', email_verified: true },
    operation: 'create',
    path: 'admins/cust-A',
    payload: { email: 'a@example.com', role: 'admin' },
    expected: 'PERMISSION_DENIED',
  },
];
