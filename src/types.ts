export interface SelectedBike {
  brand: string;
  model: string;
}

export interface SparePart {
  id: string;
  name: string;
  partNumber: string;
  category: string;
  brand: string;
  compatibleBikes: string[];
  isUniversal?: boolean;
  isTestProduct?: boolean;
  price: number;
  mrp: number;
  stock: number;
  imageUrl: string;
  images: string[]; // At least 4 images per product (Front, Angle, Packing/OEM, Accessories)
  description: string;
  specs: {
    material?: string;
    warranty?: string;
    origin?: string;
    placement?: string;
    boxContents?: string;
  };
  isGenuineOem: boolean;
  rating: number;
  reviewCount: number;
  createdAt: string;
  /** Runtime-only flag set when Firestore doc contains a >40 KB Base64 data:image string (never written back to Firestore) */
  hasHeavyBase64Image?: boolean;
  /** Runtime-only approximate KB size of the stripped Base64 string for Admin diagnostics */
  heavyBase64SizeKb?: number;
  createdBy?: string;
  createdByEmail?: string;
}

export interface CustomerUser {
  id: string;
  name: string;
  phone: string;
  email: string;
  password?: string;
  street?: string;
  address?: string;
  city?: string;
  state?: string;
  pincode?: string;
  bikeModel?: string;
  joinedAt: string;
}

export interface CustomerAccount {
  id: string;
  email: string;
  password: string;
  name?: string;
  phone?: string;
  address?: string;
  city?: string;
  state?: string;
  pincode?: string;
  bikeModel?: string;
  notes?: string;
  deleted?: boolean;
  createdAt: string;
  createdBy?: string;
  createdByEmail?: string;
}

export interface CartItem {
  part: SparePart;
  quantity: number;
}

export interface OrderItem {
  id: string;
  name: string;
  partNumber: string;
  hsnCode?: string;
  price: number;
  quantity: number;
  imageUrl: string;
}

export interface ShippingAddress {
  fullName: string;
  phone: string;
  email: string;
  street: string;
  city: string;
  state: string;
  pincode: string;
  bikeModel?: string;
}

export interface Order {
  id: string;
  date: string;
  customerId?: string;
  customer: ShippingAddress;
  items: OrderItem[];
  subtotal: number;
  discount: number;
  shippingFee: number;
  total: number;
  paymentMethod: 'upi' | 'card' | 'netbanking' | 'razorpay' | 'Online (Razorpay)' | 'Partial COD' | 'cod';
  paymentMode?: 'Full Prepaid' | 'Partial COD' | 'COD';
  paymentStatus: 'paid' | 'Paid' | 'Partial Paid' | 'pending' | 'failed';
  advancePaid?: number;
  codBalanceDue?: number;
  refundDueIfAny?: number;
  orderStatus: 'pending' | 'confirmed' | 'packed' | 'shipped' | 'delivered' | 'cancelled';
  status?: 'Pending Payment' | 'Confirmed' | 'Packed' | 'Shipped' | 'Delivered' | 'Cancelled';
  trackingNumber?: string;
  courierName?: string;
  fshipOrderId?: string;
  pickupRegistered?: boolean;
  transactionRef?: string;
  razorpayPaymentId?: string;
  razorpay_payment_id?: string;
  paidAt?: string;
  gstBillingAddress?: string;
  pickupAddress?: string;
  rtoAddress?: string;
  invoiceNumber?: string;
  customerGstin?: string;
  gstMode?: GstMode;
  gstPercent?: number;
  gstAmount?: number;
  isWalkInBill?: boolean;
  notes?: string;
  createdBy?: string;
  createdByEmail?: string;
  isDeleted?: boolean;
  deletedAt?: string;
  notifications?: {
    customerEmailSent?: boolean;
    ownerEmailSent?: boolean;
    emailSentAt?: string;
  };
  statusHistory?: Array<{
    status: string;
    title: string;
    timestamp: string;
    description: string;
    done: boolean;
  }>;
}

export type FshipEnvironment = 'staging' | 'production';
export type FshipPaymentModeAllowance = 'cod_only' | 'cod_and_prepaid';

export interface StoreSettings {
  storeName: string;
  tagline: string;
  logoUrl?: string;
  signatoryStampUrl?: string;
  phone: string;
  secondaryPhone?: string;
  whatsapp: string;
  gstin?: string;
  email: string;
  address: string;
  warehouseAddress?: string;
  rtoAddress?: string;
  upiId: string;
  merchantName: string;
  freeShippingAbove: number;
  standardShippingFee: number;
  prepaidDiscountEnabled?: boolean;
  prepaidDiscountPercent?: number;
  announcement: string;
  // Plug-and-play Payment Methods (stored in public /settings/store + localStorage)
  enableCod?: boolean;
  enableUpiQr?: boolean;
  enableRazorpay?: boolean;
  razorpayKeyId?: string;
  // Fship Courier API V1.2.3.2 non-secret settings (signature key is stored separately in admin-only /settings/fshipSecrets)
  fshipEnabled?: boolean;
  fshipEnv?: FshipEnvironment;
  fshipPickupAddressId?: string;
  fshipSourcePincode?: string;
  fshipPaymentModeAllowance?: FshipPaymentModeAllowance;
  // Admin-controlled Category Display Order & Home Page / Page 1 Priority
  categoryPriorityOrder?: string[];
  homePriorityCategories?: string[];
}

export interface TeamMember {
  id: string;
  name: string;
  role: string;
  experience: string;
  specialty: string;
  phone?: string;
  whatsapp?: string;
  photoUrl: string;
  order: number;
  createdAt: string;
}

export interface BlogPost {
  id: string;
  title: string;
  slug: string;
  category: string;
  readTime: string;
  author: string;
  excerpt: string;
  content: string;
  coverImageUrl: string;
  relatedSearchTerm?: string;
  publishedDate: string;
  createdAt: string;
}

export type GstMode = 'none' | 'inclusive' | 'exclusive';

export type WalkInBillingType = 'Prepaid' | 'COD' | 'Partial COD';

export interface WalkInSaleItem {
  id: string;
  productId?: string;
  name: string;
  partNumber: string;
  hsnCode?: string;
  price: number;
  quantity: number;
}

export type WalkInPaymentMethod =
  | 'Cash'
  | 'UPI'
  | 'Card'
  | 'NetBanking'
  | 'COD'
  | 'Udhaar / Credit';

export interface WalkInSale {
  id: string;
  invoiceNumber?: string;
  date: string;
  customerName: string;
  phone: string;
  email?: string;
  address?: string;
  city?: string;
  state?: string;
  pincode?: string;
  customerGstin?: string;
  bikeModel?: string;
  items: WalkInSaleItem[];
  subtotal: number;
  discount: number;
  shippingFee?: number;
  gstMode?: GstMode;
  gstPercent?: number;
  gstAmount?: number;
  total: number;
  billingType?: WalkInBillingType;
  paymentMethod: WalkInPaymentMethod;
  paymentStatus: 'Paid' | 'Partial Paid' | 'Pending';
  advancePaid?: number;
  balanceDue?: number;
  courierName?: string;
  trackingNumber?: string;
  transactionRef?: string;
  notes?: string;
  deductedStock?: boolean;
  createdAt: string;
  createdBy?: string;
  createdByEmail?: string;
}

export type ReturnRequestType = 'return' | 'exchange';

export type ReturnReason =
  | 'wrong_fit'
  | 'wrong_item'
  | 'damaged'
  | 'ordered_wrong_part'
  | 'missing_item';

export type ReturnStatus = 'review' | 'approved' | 'refunded' | 'rejected';

export interface ReturnRequest {
  id: string;
  orderNumber: string;
  customerUid?: string;
  customerName: string;
  contact: string;
  phone?: string;
  email?: string;
  requestType: ReturnRequestType;
  reason: ReturnReason;
  itemDetails: string;
  refundUpiOrBank?: string;
  customerNotes?: string;
  status: ReturnStatus;
  returnTrackingNumber?: string;
  refundAmount: number;
  refundRef?: string;
  adminNotes?: string;
  createdAt: string;
  updatedAt?: string;
  createdBy?: string;
  createdByEmail?: string;
}

export type StaffStatus = 'Active' | 'Inactive';

export interface StaffAccount {
  id: string;
  name: string;
  email: string;
  status: StaffStatus;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  lastLoginAt?: string;
}

export interface StaffSession {
  token: string;
  role: 'executive';
  staff: StaffAccount;
  expiresInMs?: number;
}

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

export interface ApprovalRequest {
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

export interface AuditLogEntry {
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




