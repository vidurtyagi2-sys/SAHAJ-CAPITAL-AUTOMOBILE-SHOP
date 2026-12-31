import React, { createContext, useContext, useState, useEffect, useRef, useMemo } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  getDoc,
  getDocs,
  query,
  where,
  limit,
  Timestamp,
} from 'firebase/firestore';
import {
  onAuthStateChanged,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  updateProfile,
  signOut,
  setPersistence,
  browserSessionPersistence,
  User,
} from 'firebase/auth';
import {
  SparePart,
  SelectedBike,
  CartItem,
  Order,
  StoreSettings,
  ShippingAddress,
  CustomerUser,
  CustomerAccount,
  TeamMember,
  BlogPost,
  WalkInSale,
  ReturnRequest,
  StaffSession,
  ApprovalRequest,
  ApprovalItemType,
  ApprovalActionType,
} from '../types';
import { AdminRole, SUPER_ADMIN_EMAIL, isSuperAdminEmail } from '../utils/rbac';
import { apiUrl } from '../utils/apiBase';
import { setExecutiveExportBlocked } from '../utils/excelExport';
import {
  INITIAL_PRODUCTS,
  INITIAL_ORDERS,
  INITIAL_SETTINGS,
  INITIAL_CUSTOMER,
  INITIAL_ACCOUNTS,
  INITIAL_CATEGORIES,
} from '../data/initialProducts';
import {
  getValidProductImages,
  isHeavyBase64Image,
  getBase64ImageSizeKb,
} from '../utils/imageUrl';
import {
  db,
  auth,
  googleProvider,
  FIREBASE_PROJECT_ID,
  FIREBASE_DATABASE_ID,
  isAuthorizedAdminEmail,
  OperationType,
  handleFirestoreError,
  testConnection,
} from '../firebase';
import {
  OrderDocMeta,
  safeReadLocalJson,
  readPendingLocalProducts,
  writePendingLocalProducts,
  readPendingLocalCategories,
  writePendingLocalCategories,
  readPendingLocalOrders,
  writePendingLocalOrders,
  countPendingLocalChanges,
  loadInitialProducts,
  loadInitialSettings,
  loadLocalFshipSignature,
  saveLocalFshipSignature,
  loadInitialSelectedBike,
  loadInitialCategories,
  mergeCategoriesWithProducts,
  sortStoreProducts,
  RECOVERED_PRODUCT_IMAGES,
  isWipedFallbackImage,
  mapFirestoreProductDoc,
  mapFirestoreOrderDoc,
  mergeFirestoreSettingsDoc,
  buildNewOrderRecord,
  buildUpdatedOrderStatusRecord,
  persistProductDoc,
  deleteProductDoc,
  persistOrderDoc,
  createDraftOrderDoc,
  confirmDraftOrderDoc,
  fetchOrderByIdDoc,
  softDeleteOrderDoc,
  restoreOrderDoc,
  permanentlyDeleteOrderDoc,
  deleteOrderDoc,
  persistSettingsDoc,
  persistFshipSecretsDoc,
  syncAllLocalDataToFirestore,
  restoreProductsBackupToFirestore,
} from '../utils/storeHelpers';
import { triggerOrderSmsWebhook } from '../utils/orderWebhook';
import { hasOrderEmailBeenSent, sendOrderConfirmationEmail } from '../utils/orderEmail';
import {
  clearActiveOrderId,
  clearPendingRazorpayCheckout,
  getActiveOrderSnapshot,
  getCompletedOrderIdForPayment,
  recordCompletedRazorpayPayment,
  saveActiveOrderId,
} from '../utils/pendingRazorpayOrder';
import {
  purgeLegacyHeavyBrowserStorage,
  safeLocalGet,
  safeLocalRemove,
  safeLocalSet,
  safeSessionGet,
  safeSessionSet,
  safeSessionRemove,
  safeReadSessionJson,
  safeWriteSessionJson,
  sanitizeCartForStorage,
  stripLargeBase64ForStorage,
} from '../utils/safeStorage';
import {
  PRODUCT_CATALOG_CACHE_TTL_MS,
  clearCachedProductsFromIDB,
  readCachedProductsFromIDB,
  writeCachedProductsToIDB,
} from '../utils/productCatalogCache';
import {
  loadInitialTeamMembers,
  saveLocalTeamMembers,
  loadInitialBlogPosts,
  saveLocalBlogPosts,
  sortTeamMembers,
  sortBlogPosts,
  mapFirestoreTeamDoc,
  mapFirestoreBlogDoc,
  persistTeamMemberDoc,
  deleteTeamMemberDoc,
  persistBlogPostDoc,
  deleteBlogPostDoc,
} from '../utils/contentFirestore';
import {
  loadInitialWalkInSales,
  saveLocalWalkInSales,
  sortWalkInSales,
  mapFirestoreWalkInDoc,
  persistWalkInSaleDoc,
  deleteWalkInSaleDoc,
} from '../utils/walkInFirestore';
import {
  mapFirestoreCustomerDoc,
  persistCustomerProfileDoc,
  deleteCustomerProfileDoc,
} from '../utils/customerFirestore';
import {
  loadInitialReturnRequests,
  saveLocalReturnRequests,
  sortReturnRequests,
  mapFirestoreReturnRequestDoc,
  createReturnRequestDoc,
  updateReturnRequestDoc,
  deleteReturnRequestDoc,
} from '../utils/returnsFirestore';

export interface FirebaseCloudState {
  projectId: string;
  databaseId: string;
  connected: boolean;
  authReady: boolean;
  user: User | null;
  isAdmin: boolean;
  syncing: boolean;
  cloudProductsCount: number;
  cloudOrdersCount: number;
  settingsSynced: boolean;
  lastSyncedAt: string | null;
  authError: string | null;
  pendingLocalChangesCount: number;
  recoveredCategoriesCount: number;
}

interface StoreContextType {
  products: SparePart[];
  orders: Order[];
  deletedOrders: Order[];
  ordersCloudReady: boolean;
  cart: CartItem[];
  wishlist: string[];
  settings: StoreSettings;
  adminMode: boolean;
  currentUser: CustomerUser | null;
  customerAccounts: CustomerAccount[];
  selectedBike: SelectedBike | null;
  includeUniversalParts: boolean;
  setIncludeUniversalParts: (include: boolean) => void;
  searchQuery: string;
  selectedCategory: string;
  categories: string[];
  deliveryPincode: string;
  setDeliveryPincode: (pin: string) => void;
  preferredPaymentType: 'prepaid' | 'cod';
  setPreferredPaymentType: (mode: 'prepaid' | 'cod') => void;
  firebaseState: FirebaseCloudState;
  signInFirebaseWithGoogle: () => Promise<{ success: boolean; error?: string }>;
  signInFirebaseWithEmailPassword: (
    email: string,
    password: string
  ) => Promise<{ success: boolean; needsEmailVerification?: boolean; error?: string }>;
  signUpFirebaseWithEmailPassword: (
    email: string,
    password: string,
    name?: string
  ) => Promise<{ success: boolean; error?: string }>;
  sendFirebasePasswordReset: (email: string) => Promise<{ success: boolean; error?: string }>;
  resendFirebaseVerificationEmail: () => Promise<{ success: boolean; error?: string }>;
  refreshFirebaseAuthUser: () => Promise<{ isAdmin: boolean; emailVerified: boolean }>;
  signOutFirebase: () => Promise<void>;
  syncLocalDataToFirebase: () => Promise<{
    success: boolean;
    syncedProducts: number;
    syncedOrders: number;
    error?: string;
  }>;
  setAdminMode: (mode: boolean) => void;
  setSelectedBike: (bike: SelectedBike | null) => void;
  setSearchQuery: (q: string) => void;
  setSelectedCategory: (cat: string) => void;
  addCategory: (categoryName: string) => { success: boolean; message: string };
  editCategory: (oldName: string, newName: string) => { success: boolean; message: string };
  deleteCategory: (
    categoryName: string,
    moveProductsToCategory?: string
  ) => { success: boolean; message: string };
  loginCustomer: (data: {
    name: string;
    phone: string;
    email?: string;
    street?: string;
    city?: string;
    state?: string;
    pincode?: string;
    bikeModel?: string;
  }) => CustomerUser;
  signupWithEmailPassword: (
    email: string,
    password: string,
    name?: string
  ) => { success: boolean; message: string; user?: CustomerUser };
  loginWithEmailPassword: (
    email: string,
    password: string
  ) => { success: boolean; message: string; user?: CustomerUser };
  resetCustomerPassword: (email: string, newPassword: string) => { success: boolean; message: string };
  logoutCustomer: () => void;
  updateCustomerProfile: (data: Partial<CustomerUser>) => void;
  addProduct: (part: Omit<SparePart, 'id' | 'createdAt' | 'rating' | 'reviewCount'>) => SparePart;
  updateProduct: (id: string, part: Partial<SparePart>) => void;
  updateProductAndSync: (id: string, part: Partial<SparePart>) => Promise<boolean>;
  restoreProductsFromBackup: (
    items: Partial<SparePart>[],
    onProgress?: (done: number, total: number) => void
  ) => Promise<{
    success: boolean;
    restoredCount: number;
    updatedCount: number;
    createdCount: number;
    skippedCount: number;
    failedCount: number;
    error?: string;
  }>;
  deleteProduct: (id: string) => void;
  updateStock: (id: string, delta: number) => void;
  addToCart: (part: SparePart, quantity?: number) => void;
  removeFromCart: (partId: string) => void;
  updateCartQuantity: (partId: string, quantity: number) => void;
  clearCart: () => void;
  toggleWishlist: (partId: string) => void;
  placeOrder: (
    customer: ShippingAddress,
    paymentMethod: Order['paymentMethod'],
    transactionRef?: string,
    shippingFeeOverride?: number,
    discountOverride?: number,
    razorpayPaymentId?: string,
    cartOverride?: CartItem[],
    orderIdOverride?: string
  ) => Order;
  createDraftOrder: (params: {
    orderId: string;
    customer: ShippingAddress;
    paymentMethod: 'Online (Razorpay)' | 'Partial COD';
    shippingFeeOverride?: number;
    discountOverride?: number;
    cartOverride?: CartItem[];
  }) => Promise<{ order: Order; synced: boolean }>;
  confirmDraftOrderPayment: (params: {
    orderId: string;
    razorpayPaymentId: string;
    customer: ShippingAddress;
    paymentMethod: 'Online (Razorpay)' | 'Partial COD';
    shippingFeeOverride?: number;
    discountOverride?: number;
    cartOverride?: CartItem[];
    transactionRef?: string;
  }) => Promise<{ order: Order; synced: boolean }>;
  fetchOrderById: (orderId: string) => Promise<Order | null>;
  updateOrderStatus: (
    orderId: string,
    status: Order['orderStatus'],
    courierName?: string,
    trackingNumber?: string
  ) => void;
  updatePaymentStatus: (orderId: string, status: Order['paymentStatus']) => void;
  editOrder: (orderId: string, updatedOrder: Partial<Order>) => void;
  deleteOrder: (orderId: string) => Promise<{ ok: boolean; error?: string }>;
  restoreOrder: (orderId: string) => Promise<{ ok: boolean; error?: string }>;
  permanentlyDeleteOrder: (orderId: string) => Promise<{ ok: boolean; error?: string }>;
  emptyRecycleBin: () => Promise<{ deletedCount: number; failedCount?: number; error?: string }>;
  bulkDeleteProducts: (productIds: string[]) => void;
  updateSettings: (newSettings: Partial<StoreSettings>) => void;
  saveCategoryDisplayOrder: (
    priorityOrder: string[],
    homePriorityCategories: string[]
  ) => Promise<boolean>;
  fshipApiSignature: string;
  updateFshipApiSignature: (signature: string) => void;
  teamMembers: TeamMember[];
  addTeamMember: (member: Omit<TeamMember, 'id' | 'createdAt' | 'order'>) => TeamMember;
  updateTeamMember: (id: string, updates: Partial<TeamMember>) => void;
  deleteTeamMember: (id: string) => void;
  reorderTeamMember: (id: string, direction: 'up' | 'down') => void;
  blogs: BlogPost[];
  addBlogPost: (post: Omit<BlogPost, 'id' | 'createdAt' | 'slug'> & { slug?: string }) => BlogPost;
  updateBlogPost: (id: string, updates: Partial<BlogPost>) => void;
  deleteBlogPost: (id: string) => void;
  walkInSales: WalkInSale[];
  addWalkInSale: (
    sale: Omit<WalkInSale, 'id' | 'createdAt'>,
    deductStock?: boolean
  ) => WalkInSale;
  updateWalkInSale: (id: string, updates: Partial<WalkInSale>) => void;
  deleteWalkInSale: (id: string) => void;
  addCustomerDirectoryEntry: (
    input: Omit<CustomerAccount, 'id' | 'password' | 'createdAt'>
  ) => CustomerAccount;
  updateCustomerDirectoryEntry: (
    accountId: string | null,
    updates: Partial<CustomerAccount>,
    options?: {
      syncOrders?: boolean;
      matchEmail?: string;
      matchPhone?: string;
      orderIds?: string[];
    }
  ) => CustomerAccount;
  deleteCustomerDirectoryEntry: (target: {
    accountId?: string;
    email?: string;
    phone?: string;
    name?: string;
    orderIds?: string[];
    deleteOrders?: boolean;
  }) => void;
  returnRequests: ReturnRequest[];
  submitReturnRequest: (
    input: Omit<ReturnRequest, 'id' | 'status' | 'refundAmount' | 'createdAt' | 'updatedAt'> & {
      status?: ReturnRequest['status'];
      refundAmount?: number;
    }
  ) => ReturnRequest;
  updateReturnRequest: (id: string, updates: Partial<ReturnRequest>) => void;
  deleteReturnRequest: (id: string) => void;
  resetToDefaults: () => void;
  // RBAC & DLP additions
  adminRole: AdminRole | null;
  isSuperAdmin: boolean;
  isExecutive: boolean;
  staffSession: StaffSession | null;
  myApprovalRequests: ApprovalRequest[];
  pendingApprovalsCount: number;
  loginStaffExecutive: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  logoutStaffExecutive: () => Promise<void>;
  refreshExecutiveWorkspace: () => Promise<void>;
  submitApprovalRequest: (input: {
    itemType: ApprovalItemType;
    actionType: ApprovalActionType;
    itemId: string;
    itemName: string;
    reason: string;
    proposedChanges?: string;
  }) => Promise<{ success: boolean; request?: ApprovalRequest; error?: string }>;
  syncSnapshotWithRbacServer: (acknowledgedIds?: string[]) => Promise<void>;
  syncRazorpayOrders: (count?: number) => Promise<{
    success: boolean;
    syncedCount: number;
    matchedOrders: number;
    error?: string;
  }>;
}

const StoreContext = createContext<StoreContextType | undefined>(undefined);

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [products, setProducts] = useState<SparePart[]>(loadInitialProducts);
  const [orders, setOrders] = useState<Order[]>(INITIAL_ORDERS);
  const [settings, setSettings] = useState<StoreSettings>(loadInitialSettings);
  const [fshipApiSignature, setFshipApiSignature] = useState<string>(loadLocalFshipSignature);
  const [customerAccounts, setCustomerAccounts] = useState<CustomerAccount[]>(() =>
    safeReadLocalJson('sahaj_customer_accounts', INITIAL_ACCOUNTS)
  );
  const [currentUser, setCurrentUser] = useState<CustomerUser | null>(() =>
    safeReadSessionJson<CustomerUser | null>('sahaj_current_customer', null)
  );
  const [cart, setCart] = useState<CartItem[]>(() => safeReadLocalJson('sahaj_moto_cart', []));
  const [wishlist, setWishlist] = useState<string[]>(() => safeReadLocalJson('sahaj_moto_wishlist', []));
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>(loadInitialTeamMembers);
  const [blogs, setBlogs] = useState<BlogPost[]>(loadInitialBlogPosts);
  const [walkInSales, setWalkInSales] = useState<WalkInSale[]>(loadInitialWalkInSales);
  const [returnRequests, setReturnRequests] = useState<ReturnRequest[]>(loadInitialReturnRequests);
  const teamCreatedAtRef = useRef<Map<string, Timestamp>>(new Map());
  const blogCreatedAtRef = useRef<Map<string, Timestamp>>(new Map());
  const walkInCreatedAtRef = useRef<Map<string, Timestamp>>(new Map());
  const walkInSalesRef = useRef<WalkInSale[]>(walkInSales);
  const customerCreatedAtRef = useRef<Map<string, Timestamp>>(new Map());
  const customerAccountsRef = useRef<CustomerAccount[]>(customerAccounts);
  const returnCreatedAtRef = useRef<Map<string, Timestamp>>(new Map());
  const returnRequestsRef = useRef<ReturnRequest[]>(returnRequests);

  useEffect(() => {
    walkInSalesRef.current = walkInSales;
  }, [walkInSales]);

  useEffect(() => {
    customerAccountsRef.current = customerAccounts;
  }, [customerAccounts]);

  useEffect(() => {
    returnRequestsRef.current = returnRequests;
  }, [returnRequests]);

  const [adminMode, setAdminMode] = useState<boolean>(() => {
    return safeSessionGet('sahaj_admin_mode') === 'true';
  });
  // Tab-isolated session storage: keeps Executive session intact across reloads in this tab only
  const [staffSession, setStaffSession] = useState<StaffSession | null>(() => {
    return safeReadSessionJson<StaffSession | null>('sahaj_staff_session', null);
  });
  const [executiveWorkspace, setExecutiveWorkspace] = useState<{
    products: SparePart[];
    orders: Order[];
    walkInSales: WalkInSale[];
    customerAccounts: CustomerAccount[];
    returnRequests: ReturnRequest[];
    categories: string[];
    teamMembers: TeamMember[];
    blogs: BlogPost[];
    settings: StoreSettings;
    myApprovalRequests: ApprovalRequest[];
  } | null>(null);
  const [pendingApprovalsCount, setPendingApprovalsCount] = useState<number>(0);
  const processedPendingEntryIdsRef = useRef<Set<string>>(new Set());

  const [selectedBike, setSelectedBike] = useState<SelectedBike | null>(loadInitialSelectedBike);
  const [includeUniversalParts, setIncludeUniversalParts] = useState<boolean>(() => {
    const saved = safeLocalGet('sahaj_include_universal');
    if (saved !== null) return saved === 'true';
    return true;
  });
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [categories, setCategories] = useState<string[]>(loadInitialCategories);
  const [deliveryPincode, setDeliveryPincodeState] = useState<string>(() => {
    return safeLocalGet('sahaj_moto_pincode') || '';
  });
  const [preferredPaymentType, setPreferredPaymentType] = useState<'prepaid' | 'cod'>('prepaid');

  // Always derive active categories by merging saved categories + every product's category,
  // then ordering by admin's chosen Category Display Order / Home Page Priority.
  const effectiveCategories = useMemo(() => {
    const merged = mergeCategoriesWithProducts(categories, products, readPendingLocalCategories());
    const priorityOrder = Array.isArray(settings.categoryPriorityOrder)
      ? settings.categoryPriorityOrder
      : [];
    const homeFirstSet = new Set(
      (Array.isArray(settings.homePriorityCategories) ? settings.homePriorityCategories : []).map((c) =>
        c.trim().toLowerCase()
      )
    );
    if (priorityOrder.length === 0 && homeFirstSet.size === 0) {
      return merged;
    }

    const orderIndex = new Map<string, number>();
    priorityOrder.forEach((cat, idx) => {
      const key = cat.trim().toLowerCase();
      if (key && !orderIndex.has(key)) {
        orderIndex.set(key, idx);
      }
    });

    return [...merged].sort((a, b) => {
      const aKey = a.trim().toLowerCase();
      const bKey = b.trim().toLowerCase();
      const aHome = homeFirstSet.has(aKey) ? 0 : 1;
      const bHome = homeFirstSet.has(bKey) ? 0 : 1;
      if (aHome !== bHome) return aHome - bHome;
      const aIdx = orderIndex.has(aKey) ? orderIndex.get(aKey)! : Number.MAX_SAFE_INTEGER;
      const bIdx = orderIndex.has(bKey) ? orderIndex.get(bKey)! : Number.MAX_SAFE_INTEGER;
      return aIdx - bIdx;
    });
  }, [categories, products, settings.categoryPriorityOrder, settings.homePriorityCategories]);

  // Firebase Auth & Firestore live state
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [firebaseAuthReady, setFirebaseAuthReady] = useState<boolean>(false);
  const [isFirebaseAdmin, setIsFirebaseAdmin] = useState<boolean>(false);
  const [firebaseConnected, setFirebaseConnected] = useState<boolean>(false);
  const [firebaseSyncing, setFirebaseSyncing] = useState<boolean>(false);
  const [cloudProductsCount, setCloudProductsCount] = useState<number>(0);
  const [cloudOrdersCount, setCloudOrdersCount] = useState<number>(0);
  const [ordersCloudReady, setOrdersCloudReady] = useState<boolean>(false);
  const [settingsSynced, setSettingsSynced] = useState<boolean>(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [remoteSettingsCategories, setRemoteSettingsCategories] = useState<string[]>([]);
  const [pendingLocalChangesCount, setPendingLocalChangesCount] = useState<number>(countPendingLocalChanges);

  const isSuperAdmin = Boolean(isFirebaseAdmin && isSuperAdminEmail(firebaseUser?.email));
  const isExecutive = Boolean(!isSuperAdmin && staffSession);
  const adminRole: AdminRole | null = isSuperAdmin
    ? 'super_admin'
    : isExecutive
      ? 'executive'
      : null;

  useEffect(() => {
    setExecutiveExportBlocked(isExecutive);
  }, [isExecutive]);

  const productCreatedAtRef = useRef<Map<string, Timestamp>>(new Map());
  const orderMetaRef = useRef<Map<string, OrderDocMeta>>(new Map());
  const productsRef = useRef<SparePart[]>(products);
  const ordersRef = useRef<Order[]>(orders);
  const hasLoadedCloudProductsRef = useRef<boolean>(false);
  const healedCategoriesKeyRef = useRef<string>('');
  const wipedFirestoreProductIdsRef = useRef<Set<string>>(new Set());
  const autoRestoringImagesRef = useRef<boolean>(false);
  const [wipedImagesPendingCount, setWipedImagesPendingCount] = useState<number>(0);

  const [deletedOrderTombstones, setDeletedOrderTombstones] = useState<{
    ids: string[];
    paymentIds: string[];
  }>(() =>
    safeReadLocalJson<{ ids: string[]; paymentIds: string[] }>(
      'sahaj_deleted_orders_tombstones',
      { ids: [], paymentIds: [] }
    )
  );
  const deletedOrderTombstonesRef = useRef<{ ids: Set<string>; paymentIds: Set<string> }>({
    ids: new Set(deletedOrderTombstones.ids),
    paymentIds: new Set(deletedOrderTombstones.paymentIds),
  });

  useEffect(() => {
    deletedOrderTombstonesRef.current = {
      ids: new Set(deletedOrderTombstones.ids),
      paymentIds: new Set(deletedOrderTombstones.paymentIds),
    };
    try {
      safeLocalSet('sahaj_deleted_orders_tombstones', JSON.stringify(deletedOrderTombstones));
    } catch {
      // ignore storage quota errors
    }
  }, [deletedOrderTombstones]);

  const recordDeletedOrderTombstones = (entries: Array<{ id: string; razorpayPaymentId?: string }>) => {
    if (entries.length === 0) return;
    setDeletedOrderTombstones((prev) => {
      const idSet = new Set(prev.ids);
      const pidSet = new Set(prev.paymentIds);
      entries.forEach((entry) => {
        const cleanId = (entry.id || '').trim();
        if (cleanId) {
          idSet.add(cleanId);
          idSet.add(cleanId.replace(/-RZP$/, ''));
        }
        const cleanPid = (entry.razorpayPaymentId || '').trim();
        if (cleanPid) pidSet.add(cleanPid);
      });
      const next = {
        ids: Array.from(idSet).slice(-1000),
        paymentIds: Array.from(pidSet).slice(-1000),
      };
      deletedOrderTombstonesRef.current = {
        ids: new Set(next.ids),
        paymentIds: new Set(next.paymentIds),
      };
      try {
        safeLocalSet('sahaj_deleted_orders_tombstones', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  useEffect(() => {
    productsRef.current = products;
  }, [products]);

  useEffect(() => {
    ordersRef.current = orders;
  }, [orders]);

  const refreshPendingCounter = () => setPendingLocalChangesCount(countPendingLocalChanges());
  const markSyncedNow = () => setLastSyncedAt(new Date().toLocaleTimeString('en-IN'));

  const recoveredCategoriesCount = useMemo(() => {
    if (!settingsSynced || remoteSettingsCategories.length === 0) return 0;
    const remoteLower = new Set(remoteSettingsCategories.map((c) => c.trim().toLowerCase()));
    return effectiveCategories.filter((c) => !remoteLower.has(c.trim().toLowerCase())).length;
  }, [settingsSynced, remoteSettingsCategories, effectiveCategories]);

  const setDeliveryPincode = (pin: string) => {
    const clean = pin.replace(/\D/g, '').slice(0, 6);
    setDeliveryPincodeState(clean);
    safeLocalSet('sahaj_moto_pincode', clean);
  };

  // Purge any legacy product/Base64 cache left in mobile browser storage from prior visits
  useEffect(() => {
    purgeLegacyHeavyBrowserStorage();
  }, []);

  // Safe localStorage persistence: NEVER store product arrays, image URLs, or Base64 strings.
  // Only compact cart items, lightweight preferences, and session/auth metadata are persisted.
  useEffect(() => {
    try { safeLocalSet('sahaj_moto_categories', JSON.stringify(effectiveCategories)); } catch { /* ignore */ }
  }, [effectiveCategories]);
  useEffect(() => {
    try {
      safeLocalSet('sahaj_moto_settings', JSON.stringify(stripLargeBase64ForStorage(settings)));
    } catch { /* ignore */ }
  }, [settings]);
  useEffect(() => {
    try {
      if (currentUser) {
        safeWriteSessionJson('sahaj_current_customer', currentUser);
      } else {
        safeSessionRemove('sahaj_current_customer');
      }
    } catch { /* ignore */ }
  }, [currentUser]);
  useEffect(() => {
    safeSessionSet('sahaj_admin_mode', String(adminMode));
  }, [adminMode]);
  useEffect(() => {
    if (staffSession) {
      safeWriteSessionJson('sahaj_staff_session', staffSession);
    } else {
      safeSessionRemove('sahaj_staff_session');
    }
  }, [staffSession]);
  useEffect(() => {
    if (staffSession?.token) {
      void fetchExecutiveWorkspace(staffSession.token);
    }
  }, []);
  useEffect(() => {
    if (!adminMode && customerAccounts.length > 50) return;
    try { safeLocalSet('sahaj_customer_accounts', JSON.stringify(stripLargeBase64ForStorage(customerAccounts))); } catch { /* ignore */ }
  }, [customerAccounts, adminMode]);
  useEffect(() => {
    try {
      safeLocalSet('sahaj_moto_cart', JSON.stringify(sanitizeCartForStorage(cart)));
    } catch { /* ignore */ }
  }, [cart]);
  useEffect(() => {
    try { safeLocalSet('sahaj_moto_wishlist', JSON.stringify(wishlist)); } catch { /* ignore */ }
  }, [wishlist]);
  useEffect(() => {
    try {
      if (selectedBike) safeLocalSet('sahaj_selected_bike', JSON.stringify(selectedBike));
      else safeLocalRemove('sahaj_selected_bike');
    } catch {
      /* ignore */
    }
  }, [selectedBike]);
  useEffect(() => {
    safeLocalSet('sahaj_include_universal', String(includeUniversalParts));
  }, [includeUniversalParts]);

  // Hydrate in-memory cart thumbnails & latest stock/pricing from live Firestore products (never written back to localStorage)
  useEffect(() => {
    if (products.length === 0) return;
    const byId = new Map(products.map((p) => [p.id, p]));
    setCart((prev) => {
      if (prev.length === 0) return prev;
      let changed = false;
      const next = prev.map((item) => {
        const live = byId.get(item.part.id);
        if (!live) return item;
        if (
          item.part.imageUrl !== live.imageUrl ||
          item.part.price !== live.price ||
          item.part.stock !== live.stock
        ) {
          changed = true;
          return { ...item, part: live };
        }
        return item;
      });
      return changed ? next : prev;
    });
  }, [products]);

  // 1. Firebase Connectivity & Auth Listener
  useEffect(() => {
    testConnection().then((ok) => setFirebaseConnected(ok));

    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthError(null);

      if (!user || !user.emailVerified) {
        setIsFirebaseAdmin(false);
        setFirebaseAuthReady(true);
        return;
      }

      if (isAuthorizedAdminEmail(user.email)) {
        setIsFirebaseAdmin(true);
        setStaffSession(null);
        setExecutiveWorkspace(null);
        safeSessionRemove('sahaj_staff_session');
        setFirebaseAuthReady(true);
        return;
      }

      setIsFirebaseAdmin(false);
      setFirebaseAuthReady(true);
    });

    return () => unsubAuth();
  }, []);

  // 2. Scalable Products Catalog Loader (/products) — 2,000+ parts ready
  // Uses IndexedDB (15-minute TTL) + one-time getDocs for storefront visitors to protect
  // Firebase Spark free-tier read quotas and avoid localStorage limits; admins get live onSnapshot.
  useEffect(() => {
    const path = 'products';
    const PRODUCTS_QUERY_LIMIT = 3000;
    const productsQuery = query(collection(db, path), limit(PRODUCTS_QUERY_LIMIT));
    const useRealtimeAdminListener = adminMode && (isSuperAdmin || !isExecutive);
    let cancelled = false;
    let unsub: (() => void) | null = null;

    const sanitizeProductInMemory = (part: SparePart): SparePart => {
      const MAX_B64_CHARS = 40 * 1024;
      const FALLBACK_IMG = '/assets/aistudio/fallback_engine_piston.webp';
      let flaggedHeavy = Boolean(part.hasHeavyBase64Image);
      let heavyKb = part.heavyBase64SizeKb || 0;

      const cleanEntry = (raw: unknown): string => {
        if (typeof raw !== 'string') return '';
        const trimmed = raw.trim();
        if (/^data:image\//i.test(trimmed) && trimmed.length > MAX_B64_CHARS) {
          flaggedHeavy = true;
          heavyKb = Math.max(heavyKb, Math.round(trimmed.length / 1024));
          return FALLBACK_IMG;
        }
        return trimmed;
      };

      const nextImg = cleanEntry(part.imageUrl) || FALLBACK_IMG;
      const nextImages = Array.isArray(part.images)
        ? part.images.map(cleanEntry).filter(Boolean)
        : [nextImg];

      if (
        nextImg === part.imageUrl &&
        nextImages.length === part.images?.length &&
        nextImages.every((v, i) => v === part.images[i]) &&
        flaggedHeavy === Boolean(part.hasHeavyBase64Image)
      ) {
        return part;
      }

      return {
        ...part,
        imageUrl: nextImg,
        images: nextImages.length > 0 ? nextImages : [FALLBACK_IMG],
        ...(flaggedHeavy ? { hasHeavyBase64Image: true, heavyBase64SizeKb: heavyKb } : {}),
      };
    };

    const applyLocalPendingAndCommit = (
      baseProducts: SparePart[],
      cloudCount: number,
      persistToIdb: boolean
    ) => {
      const mergedMap = new Map<string, SparePart>();
      baseProducts.forEach((item) => mergedMap.set(item.id, sanitizeProductInMemory(item)));

      const pending = readPendingLocalProducts();
      const deleteSet = new Set(pending.deletes);
      deleteSet.forEach((delId) => mergedMap.delete(delId));
      Object.values(pending.upserts).forEach((localPart) => {
        if (!deleteSet.has(localPart.id)) mergedMap.set(localPart.id, sanitizeProductInMemory(localPart));
      });

      const nextProducts = sortStoreProducts(Array.from(mergedMap.values()));
      setProducts(nextProducts);
      setCategories((prev) =>
        mergeCategoriesWithProducts(prev, nextProducts, readPendingLocalCategories())
      );
      setCloudProductsCount(cloudCount);
      hasLoadedCloudProductsRef.current = true;
      markSyncedNow();

      if (persistToIdb && nextProducts.length > 0) {
        void writeCachedProductsToIDB(nextProducts, cloudCount);
      }
    };

    const handleSnapshot = (snapshot: {
      size: number;
      forEach: (cb: (docSnap: { id: string; data: () => Record<string, unknown> }) => void) => void;
    }) => {
      if (cancelled) return;
      setFirebaseConnected(true);
      setCloudProductsCount(snapshot.size);
      hasLoadedCloudProductsRef.current = true;
      if (snapshot.size > 0) {
        const cloudList: SparePart[] = [];
        const nextCreatedAtMap = new Map<string, Timestamp>();
        const nextWipedIds = new Set<string>();
        snapshot.forEach((docSnap) => {
          const d = docSnap.data();
          if (d.createdAt && typeof (d.createdAt as Timestamp).toDate === 'function') {
            nextCreatedAtMap.set(docSnap.id, d.createdAt as Timestamp);
          }
          if (isWipedFallbackImage(d.imageUrl) && RECOVERED_PRODUCT_IMAGES[docSnap.id]) {
            nextWipedIds.add(docSnap.id);
          }
          cloudList.push(mapFirestoreProductDoc(docSnap.id, d));
        });

        wipedFirestoreProductIdsRef.current = nextWipedIds;
        setWipedImagesPendingCount(nextWipedIds.size);
        productCreatedAtRef.current = nextCreatedAtMap;
        applyLocalPendingAndCommit(cloudList, snapshot.size, true);
      }
    };

    if (useRealtimeAdminListener) {
      unsub = onSnapshot(
        productsQuery,
        (snapshot) => handleSnapshot(snapshot),
        (error) => {
          console.warn(`[Firestore] Listener notice on ${path}:`, error);
        }
      );
    } else {
      void (async () => {
        const cached = await readCachedProductsFromIDB(PRODUCT_CATALOG_CACHE_TTL_MS);
        if (cancelled) return;

        if (cached && cached.products.length > 0) {
          setFirebaseConnected(true);
          applyLocalPendingAndCommit(cached.products, cached.cloudCount, false);
          // Skip Firestore reads completely while IndexedDB cache is fresh (< 15 minutes)
          if (cached.isFresh) {
            return;
          }
        }

        try {
          const snapshot = await getDocs(productsQuery);
          handleSnapshot(snapshot);
        } catch (error) {
          console.warn(`[Firestore] Products fetch notice on ${path}:`, error);
        }
      })();
    }

    return () => {
      cancelled = true;
      if (unsub) unsub();
    };
  }, [isFirebaseAdmin, adminMode, isSuperAdmin, isExecutive]);

  // Keep IndexedDB product cache fresh after local/admin edits without ever touching localStorage
  useEffect(() => {
    if (!hasLoadedCloudProductsRef.current || products.length === 0) return;
    const timer = window.setTimeout(() => {
      void writeCachedProductsToIDB(products, Math.max(cloudProductsCount, products.length));
    }, 600);
    return () => window.clearTimeout(timer);
  }, [products, cloudProductsCount]);

  // 3. Public Real-Time Listener: Store Settings & Categories (/settings/store)
  useEffect(() => {
    const path = 'settings/store';
    const unsub = onSnapshot(
      doc(db, 'settings', 'store'),
      (snap) => {
        setFirebaseConnected(true);
        setSettingsSynced(snap.exists());
        if (snap.exists()) {
          const d = snap.data();
          setSettings((prev) => mergeFirestoreSettingsDoc(prev, d));
          if (Array.isArray(d.categories) && d.categories.length > 0) {
            const remoteCats = d.categories.map((c: unknown) => String(c).trim()).filter(Boolean);
            setRemoteSettingsCategories(remoteCats);
            setCategories(() =>
              mergeCategoriesWithProducts(remoteCats, productsRef.current, readPendingLocalCategories())
            );
          }
          markSyncedNow();
        }
      },
      (error) => {
        console.warn(`[Firestore] Settings listener notice on ${path}:`, error);
      }
    );
    return () => unsub();
  }, []);

  // 3b. Admin-Only Real-Time Listener: Fship API Signature (/settings/fshipSecrets)
  useEffect(() => {
    if (!firebaseAuthReady || !isFirebaseAdmin || !adminMode) return;
    const unsub = onSnapshot(
      doc(db, 'settings', 'fshipSecrets'),
      (snap) => {
        if (snap.exists()) {
          const sig = typeof snap.data()?.fshipApiSignature === 'string' ? snap.data().fshipApiSignature.trim() : '';
          setFshipApiSignature(sig);
          saveLocalFshipSignature(sig);
        }
      },
      () => {
        // Ignore if admin has not created /settings/fshipSecrets yet
      }
    );
    return () => unsub();
  }, [firebaseAuthReady, isFirebaseAdmin, adminMode]);

  // 4. Authenticated Real-Time Listener: Orders (/orders)
  useEffect(() => {
    const isBootstrapped = isAuthorizedAdminEmail(firebaseUser?.email);
    setOrdersCloudReady(false);
    if (!firebaseAuthReady || !firebaseUser || (!isBootstrapped && !firebaseUser.emailVerified)) {
      setCloudOrdersCount(0);
      orderMetaRef.current.clear();
      setOrders([]);
      return;
    }

    let ordersSnapLoaded = false;
    let deletedSnapLoaded = !isBootstrapped;
    let latestRawOrderMap = new Map<string, Order>();
    let latestRawMeta = new Map<string, OrderDocMeta>();
    const markOrdersCloudReadyIfDone = () => {
      if (ordersSnapLoaded && deletedSnapLoaded) {
        setOrdersCloudReady(true);
      }
    };

    const getOrderBaseId = (id: string) => id.trim().replace(/-RZP$/, '');
    const isOrderTombstoned = (
      id: string,
      pid: string | undefined,
      tombIds: Set<string>,
      tombPids: Set<string>
    ) => {
      const cleanId = id.trim();
      const baseId = getOrderBaseId(cleanId);
      const cleanPid = (pid || '').trim();
      return (
        tombIds.has(cleanId) ||
        tombIds.has(baseId) ||
        (cleanPid.length >= 4 && tombPids.has(cleanPid))
      );
    };

    const commitFilteredOrders = () => {
      // Wait for BOTH orders and deletedOrders on initial admin load so tombstoned orders never flash on login
      if (!ordersSnapLoaded || !deletedSnapLoaded) return;

      const tombIds = new Set<string>();
      deletedOrderTombstonesRef.current.ids.forEach((id) => {
        const clean = id.trim();
        if (clean) {
          tombIds.add(clean);
          tombIds.add(getOrderBaseId(clean));
        }
      });
      const tombPids = deletedOrderTombstonesRef.current.paymentIds;
      const orderMap = new Map<string, Order>();
      const nextMeta = new Map<string, OrderDocMeta>();
      const trashedBaseIds = new Set<string>();
      const trashedPids = new Set<string>();

      latestRawOrderMap.forEach((mapped, docId) => {
        const pid = (mapped.razorpayPaymentId || mapped.razorpay_payment_id || '').trim();
        if (isOrderTombstoned(docId, pid, tombIds, tombPids)) return;
        const meta = latestRawMeta.get(docId);
        if (meta) nextMeta.set(docId, meta);
        if (mapped.isDeleted === true) {
          trashedBaseIds.add(getOrderBaseId(mapped.id));
          if (pid.length >= 4) trashedPids.add(pid);
        }
        orderMap.set(docId, mapped);
      });

      // Suppress any non-trashed duplicate (-RZP fallback) sharing the same baseId or paymentId as a trashed order
      orderMap.forEach((ord, key) => {
        if (ord.isDeleted === true) return;
        const pid = (ord.razorpayPaymentId || ord.razorpay_payment_id || '').trim();
        if (trashedBaseIds.has(getOrderBaseId(ord.id)) || (pid.length >= 4 && trashedPids.has(pid))) {
          orderMap.delete(key);
        }
      });

      setCloudOrdersCount(orderMap.size);
      orderMetaRef.current = nextMeta;
      const nextOrders = Array.from(orderMap.values()).sort(
        (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
      );
      setOrders(nextOrders);
      markSyncedNow();
    };

    const path = 'orders';
    const ordersQuery = isBootstrapped && adminMode
      ? query(collection(db, path), limit(500))
      : query(collection(db, path), where('customerUid', '==', firebaseUser.uid), limit(100));

    const unsub = onSnapshot(
      ordersQuery,
      (snapshot) => {
        const rawMap = new Map<string, Order>();
        const rawMeta = new Map<string, OrderDocMeta>();
        snapshot.forEach((docSnap) => {
          const d = docSnap.data();
          const mapped = mapFirestoreOrderDoc(docSnap.id, d);
          if (d.createdAt && typeof d.createdAt.toDate === 'function') {
            rawMeta.set(docSnap.id, {
              createdAt: d.createdAt as Timestamp,
              customerUid: String(d.customerUid || firebaseUser.uid),
            });
          }
          rawMap.set(docSnap.id, mapped);
        });
        latestRawOrderMap = rawMap;
        latestRawMeta = rawMeta;
        ordersSnapLoaded = true;
        commitFilteredOrders();
        markOrdersCloudReadyIfDone();
      },
      (error) => {
        console.warn(`[Firestore] Orders listener notice on ${path}:`, error);
        ordersSnapLoaded = true;
        commitFilteredOrders();
        markOrdersCloudReadyIfDone();
      }
    );

    let unsubDeletedTombstones: (() => void) | undefined;
    if (isBootstrapped) {
      unsubDeletedTombstones = onSnapshot(
        query(collection(db, 'deletedOrders'), limit(500)),
        (snap) => {
          const entries: Array<{ id: string; razorpayPaymentId?: string }> = [];
          snap.forEach((docSnap) => {
            const d = docSnap.data();
            entries.push({
              id: docSnap.id,
              razorpayPaymentId:
                typeof d.razorpayPaymentId === 'string' ? d.razorpayPaymentId : undefined,
            });
          });
          if (entries.length > 0) {
            recordDeletedOrderTombstones(entries);
            const tombIdSet = new Set<string>();
            const tombPidSet = new Set<string>();
            entries.forEach((e) => {
              const clean = e.id.trim();
              if (clean) {
                tombIdSet.add(clean);
                tombIdSet.add(getOrderBaseId(clean));
              }
              const pid = (e.razorpayPaymentId || '').trim();
              if (pid.length >= 4) tombPidSet.add(pid);
            });
            const pendingOrders = readPendingLocalOrders();
            let pendingDirty = false;
            Object.entries(pendingOrders).forEach(([key, ord]) => {
              const pid = (ord.razorpayPaymentId || ord.razorpay_payment_id || '').trim();
              if (
                isOrderTombstoned(key, pid, tombIdSet, tombPidSet) ||
                isOrderTombstoned(ord.id, pid, tombIdSet, tombPidSet)
              ) {
                delete pendingOrders[key];
                pendingDirty = true;
              }
            });
            if (pendingDirty) {
              writePendingLocalOrders(pendingOrders);
              refreshPendingCounter();
            }
          }
          deletedSnapLoaded = true;
          commitFilteredOrders();
          markOrdersCloudReadyIfDone();
        },
        (error) => {
          console.warn('[Firestore] deletedOrders listener notice:', error);
          deletedSnapLoaded = true;
          commitFilteredOrders();
          markOrdersCloudReadyIfDone();
        }
      );
    }

    return () => {
      unsub();
      if (unsubDeletedTombstones) unsubDeletedTombstones();
    };
  }, [firebaseAuthReady, firebaseUser, isFirebaseAdmin, adminMode]);

  // 4b. Public Real-Time Listener: Team Members (/teamMembers)
  useEffect(() => {
    const path = 'teamMembers';
    const teamQuery = query(collection(db, path), limit(100));
    const unsub = onSnapshot(
      teamQuery,
      (snapshot) => {
        if (snapshot.size > 0) {
          const nextMap = new Map<string, Timestamp>();
          const list: TeamMember[] = [];
          snapshot.forEach((docSnap) => {
            const d = docSnap.data();
            if (d.createdAt && typeof d.createdAt.toDate === 'function') {
              nextMap.set(docSnap.id, d.createdAt as Timestamp);
            }
            list.push(mapFirestoreTeamDoc(docSnap.id, d));
          });
          teamCreatedAtRef.current = nextMap;
          const sorted = sortTeamMembers(list);
          setTeamMembers(sorted);
          saveLocalTeamMembers(sorted);
        }
      },
      () => {
        // Fallback smoothly to cached/starter team cards if offline
      }
    );
    return () => unsub();
  }, []);

  // 4c. Public Real-Time Listener: Auto Care Blog Posts (/blogs)
  useEffect(() => {
    const path = 'blogs';
    const blogsQuery = query(collection(db, path), limit(100));
    const unsub = onSnapshot(
      blogsQuery,
      (snapshot) => {
        if (snapshot.size > 0) {
          const nextMap = new Map<string, Timestamp>();
          const list: BlogPost[] = [];
          snapshot.forEach((docSnap) => {
            const d = docSnap.data();
            if (d.createdAt && typeof d.createdAt.toDate === 'function') {
              nextMap.set(docSnap.id, d.createdAt as Timestamp);
            }
            list.push(mapFirestoreBlogDoc(docSnap.id, d));
          });
          blogCreatedAtRef.current = nextMap;
          const sorted = sortBlogPosts(list);
          setBlogs(sorted);
          saveLocalBlogPosts(sorted);
        }
      },
      () => {
        // Fallback smoothly to cached/starter blog posts if offline
      }
    );
    return () => unsub();
  }, []);

  // 4d. Admin-Only Real-Time Listener: Walk-In Shop Counter Sales (/walkInSales)
  useEffect(() => {
    if (
      !adminMode ||
      !firebaseAuthReady ||
      !isFirebaseAdmin ||
      !firebaseUser ||
      !firebaseUser.emailVerified ||
      !isAuthorizedAdminEmail(firebaseUser.email)
    ) {
      return;
    }

    const path = 'walkInSales';
    const walkInQuery = query(collection(db, path), limit(500));
    const unsub = onSnapshot(
      walkInQuery,
      (snapshot) => {
        const nextMap = new Map<string, Timestamp>();
        const list: WalkInSale[] = [];
        snapshot.forEach((docSnap) => {
          const d = docSnap.data();
          if (d.createdAt && typeof d.createdAt.toDate === 'function') {
            nextMap.set(docSnap.id, d.createdAt as Timestamp);
          }
          list.push(mapFirestoreWalkInDoc(docSnap.id, d));
        });
        walkInCreatedAtRef.current = nextMap;
        if (list.length > 0 || walkInSalesRef.current.length === 0) {
          const sorted = sortWalkInSales(list);
          setWalkInSales(sorted);
          saveLocalWalkInSales(sorted);
          markSyncedNow();
        }
      },
      (error) => {
        console.warn(`[Firestore] Walk-in sales listener notice on ${path}:`, error);
      }
    );
    return () => unsub();
  }, [firebaseAuthReady, firebaseUser, isFirebaseAdmin, adminMode]);

  // 4e. Admin-Only Real-Time Listener: Customers Directory (/customers)
  useEffect(() => {
    if (
      !adminMode ||
      !firebaseAuthReady ||
      !isFirebaseAdmin ||
      !firebaseUser ||
      !firebaseUser.emailVerified ||
      !isAuthorizedAdminEmail(firebaseUser.email)
    ) {
      return;
    }

    const path = 'customers';
    const customersQuery = query(collection(db, path), limit(500));
    const unsub = onSnapshot(
      customersQuery,
      (snapshot) => {
        const nextMap = new Map<string, Timestamp>();
        const localById = new Map(customerAccountsRef.current.map((a) => [a.id, a]));
        const cloudList: CustomerAccount[] = [];
        const cloudIds = new Set<string>();
        const cloudEmails = new Set<string>();
        const cloudPhones = new Set<string>();

        snapshot.forEach((docSnap) => {
          const d = docSnap.data();
          if (d.createdAt && typeof d.createdAt.toDate === 'function') {
            nextMap.set(docSnap.id, d.createdAt as Timestamp);
          }
          const mapped = mapFirestoreCustomerDoc(docSnap.id, d, localById.get(docSnap.id));
          cloudList.push(mapped);
          cloudIds.add(mapped.id);
          if (mapped.email.trim()) cloudEmails.add(mapped.email.trim().toLowerCase());
          const p = (mapped.phone || '').replace(/\D/g, '').slice(-10);
          if (p) cloudPhones.add(p);
        });

        customerCreatedAtRef.current = nextMap;

        if (cloudList.length > 0) {
          setCustomerAccounts((prev) => {
            const localOnly = prev.filter((acc) => {
              if (cloudIds.has(acc.id)) return false;
              const emailKey = (acc.email || '').trim().toLowerCase();
              const phoneKey = (acc.phone || '').replace(/\D/g, '').slice(-10);
              if (emailKey && cloudEmails.has(emailKey)) return false;
              if (phoneKey && cloudPhones.has(phoneKey)) return false;
              return true;
            });
            return [...cloudList, ...localOnly];
          });
          markSyncedNow();
        }
      },
      (error) => {
        console.warn(`[Firestore] Customers listener notice on ${path}:`, error);
      }
    );
    return () => unsub();
  }, [firebaseAuthReady, firebaseUser, isFirebaseAdmin, adminMode]);

  // 4f. Real-Time Listener: Return & Exchange Requests (/returnRequests)
  useEffect(() => {
    if (!firebaseAuthReady || !firebaseUser || !firebaseUser.emailVerified) {
      return;
    }

    const path = 'returnRequests';
    const isBootstrapped = isAuthorizedAdminEmail(firebaseUser.email);
    const returnsQuery = isBootstrapped && adminMode
      ? query(collection(db, path), limit(500))
      : query(collection(db, path), where('customerUid', '==', firebaseUser.uid), limit(50));

    const unsub = onSnapshot(
      returnsQuery,
      (snapshot) => {
        const nextMap = new Map<string, Timestamp>();
        const cloudList: ReturnRequest[] = [];
        const cloudIds = new Set<string>();
        snapshot.forEach((docSnap) => {
          const d = docSnap.data();
          if (d.createdAt && typeof d.createdAt.toDate === 'function') {
            nextMap.set(docSnap.id, d.createdAt as Timestamp);
          }
          const mapped = mapFirestoreReturnRequestDoc(docSnap.id, d);
          cloudList.push(mapped);
          cloudIds.add(mapped.id);
        });
        returnCreatedAtRef.current = nextMap;

        setReturnRequests((prev) => {
          const localOnly = prev.filter((item) => !cloudIds.has(item.id));
          const merged = sortReturnRequests(isBootstrapped ? [...cloudList] : [...cloudList, ...localOnly]);
          saveLocalReturnRequests(merged);
          return merged;
        });
        if (cloudList.length > 0) markSyncedNow();
      },
      (error) => {
        console.warn('Return requests listener notice:', error);
      }
    );
    return () => unsub();
  }, [firebaseAuthReady, firebaseUser, isFirebaseAdmin, adminMode]);

  // Firestore Write Wrappers (delegated to storeHelpers)
  const persistProductToFirestore = async (part: SparePart) => {
    const ok = await persistProductDoc(part, isFirebaseAdmin, productCreatedAtRef.current);
    if (ok) markSyncedNow();
  };

  const deleteProductFromFirestore = async (productId: string) => {
    const ok = await deleteProductDoc(productId, isFirebaseAdmin, productCreatedAtRef.current);
    if (ok) markSyncedNow();
  };

  const persistOrderToFirestore = async (order: Order, forceCreate = false) => {
    const res = await persistOrderDoc(order, {
      firebaseUser,
      isFirebaseAdmin,
      orderMetaMap: orderMetaRef.current,
      forceCreate,
    });
    refreshPendingCounter();
    if (res.synced) markSyncedNow();
  };

  const deleteOrderFromFirestore = async (orderId: string) => {
    const ok = await deleteOrderDoc(orderId, isFirebaseAdmin, orderMetaRef.current);
    if (ok) markSyncedNow();
  };
  void deleteOrderFromFirestore;

  const persistSettingsToFirestore = async (
    nextSettings: StoreSettings,
    nextCategories: string[],
    productsOverride?: SparePart[]
  ): Promise<boolean> => {
    const ok = await persistSettingsDoc(
      nextSettings,
      nextCategories,
      productsOverride ?? productsRef.current,
      isFirebaseAdmin
    );
    if (ok) {
      refreshPendingCounter();
      markSyncedNow();
    }
    return ok;
  };

  // Auto-heal Firestore /settings/store.categories when an authenticated Admin connects
  useEffect(() => {
    if (!isFirebaseAdmin || !settingsSynced || recoveredCategoriesCount <= 0) return;
    const key = effectiveCategories.join('|');
    if (healedCategoriesKeyRef.current === key) return;
    healedCategoriesKeyRef.current = key;
    void persistSettingsToFirestore(settings, effectiveCategories);
  }, [isFirebaseAdmin, settingsSynced, recoveredCategoriesCount, effectiveCategories]);

  // One-time auto-restore of accidentally cleared Firestore product images back to Firestore when Admin connects
  useEffect(() => {
    if (!firebaseAuthReady || !isFirebaseAdmin || wipedImagesPendingCount <= 0) return;
    if (autoRestoringImagesRef.current) return;
    autoRestoringImagesRef.current = true;

    const idsToRestore = Array.from(wipedFirestoreProductIdsRef.current);
    const restoreAll = async () => {
      for (const id of idsToRestore) {
        const part = productsRef.current.find((p) => p.id === id);
        const recovered = RECOVERED_PRODUCT_IMAGES[id];
        if (!part || !recovered) continue;
        try {
          await persistProductToFirestore({
            ...part,
            imageUrl: recovered.imageUrl,
            images: recovered.images,
          });
          wipedFirestoreProductIdsRef.current.delete(id);
        } catch (err) {
          console.warn(`[AutoRestoreImages] Failed restoring ${id}:`, err);
        }
      }
      setWipedImagesPendingCount(wipedFirestoreProductIdsRef.current.size);
    };
    void restoreAll();
  }, [firebaseAuthReady, isFirebaseAdmin, wipedImagesPendingCount]);

  // Auto-flush any recent locally queued active paid Razorpay orders to Firestore on load / reconnect
  useEffect(() => {
    if (!firebaseAuthReady) return;
    if (firebaseUser && !ordersCloudReady) return;
    const pendingMap = readPendingLocalOrders();
    const pendingOrders = Object.values(pendingMap);
    if (pendingOrders.length === 0) return;

    const MAX_PENDING_RETRY_AGE_MS = 24 * 60 * 60 * 1000;
    const nowMs = Date.now();
    const tombIds = new Set<string>();
    deletedOrderTombstonesRef.current.ids.forEach((id) => {
      tombIds.add(id.trim());
      tombIds.add(id.trim().replace(/-RZP$/, ''));
    });
    const tombPids = deletedOrderTombstonesRef.current.paymentIds;
    const existingIds = new Set<string>();
    const trashedBaseIds = new Set<string>();
    const trashedPids = new Set<string>();
    ordersRef.current.forEach((o) => {
      existingIds.add(o.id.trim());
      if (o.isDeleted === true) {
        trashedBaseIds.add(o.id.trim().replace(/-RZP$/, ''));
        const pid = (o.razorpayPaymentId || o.razorpay_payment_id || '').trim();
        if (pid.length >= 4) trashedPids.add(pid);
      }
    });

    let dirtyPending = false;
    const flushable = pendingOrders.filter((ord) => {
      const cleanId = ord.id.trim();
      const baseId = cleanId.replace(/-RZP$/, '');
      const pid = (ord.razorpayPaymentId || ord.razorpay_payment_id || '').trim();
      const ordTs = Date.parse(ord.date || '') || 0;
      const isTooOld = ordTs > 0 && nowMs - ordTs > MAX_PENDING_RETRY_AGE_MS;
      const blocked =
        ord.isDeleted === true ||
        isTooOld ||
        existingIds.has(cleanId) ||
        tombIds.has(cleanId) ||
        tombIds.has(baseId) ||
        trashedBaseIds.has(baseId) ||
        (pid.length >= 4 && (tombPids.has(pid) || trashedPids.has(pid)));
      if (blocked) {
        delete pendingMap[ord.id];
        dirtyPending = true;
        return false;
      }
      const isAdminSession = isAuthorizedAdminEmail(firebaseUser?.email);
      if (firebaseUser && !isAdminSession) {
        const userEmail = (firebaseUser.email || '').trim().toLowerCase();
        const ordEmail = (ord.customer?.email || '').trim().toLowerCase();
        const belongsToSignedInUser =
          ord.customerId === firebaseUser.uid ||
          (userEmail.length > 0 && ordEmail === userEmail);
        if (!belongsToSignedInUser) return false;
      }
      const hasPid = pid.length >= 4;
      const isRzp = ord.paymentMethod === 'Online (Razorpay)' || ord.paymentMethod === 'Partial COD';
      return (hasPid && isRzp) || Boolean(firebaseUser && firebaseUser.emailVerified);
    });
    if (dirtyPending) {
      writePendingLocalOrders(pendingMap);
      refreshPendingCounter();
    }
    if (flushable.length === 0) return;
    flushable.forEach((ord) => {
      void persistOrderToFirestore(ord, true);
    });
  }, [firebaseAuthReady, firebaseUser, isFirebaseAdmin, ordersCloudReady]);

  const syncFirebaseUserToCustomer = (user: User) => {
    const email = (user.email || '').trim().toLowerCase();
    const fallbackName =
      user.displayName?.trim() ||
      (email ? email.split('@')[0].replace(/[._]/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase()) : 'Customer');

    const newAccount: CustomerAccount = {
      id: user.uid,
      password: '',
      name: fallbackName,
      email: email || '',
      phone: user.phoneNumber || '',
      createdAt: new Date().toISOString(),
    };

    setCustomerAccounts((prev) => {
      const idx = prev.findIndex((a) => a.id === user.uid || (email && a.email.toLowerCase() === email));
      if (idx !== -1) {
        const existing = prev[idx];
        const updated = {
          ...existing,
          name: existing.name && existing.name !== 'Customer' ? existing.name : fallbackName,
          email: email || existing.email,
          phone: user.phoneNumber || existing.phone,
        };
        const next = [...prev];
        next[idx] = updated;
        try {
          safeLocalSet('sahaj_customer_accounts', JSON.stringify(stripLargeBase64ForStorage(next)));
        } catch { /* ignore */ }
        return next;
      }
      const next = [newAccount, ...prev];
      try {
        safeLocalSet('sahaj_customer_accounts', JSON.stringify(stripLargeBase64ForStorage(next)));
      } catch { /* ignore */ }
      return next;
    });

    setCurrentUser((prev) => ({
      id: user.uid,
      name: prev && prev.email?.toLowerCase() === email && prev.name ? prev.name : fallbackName,
      phone: prev && prev.email?.toLowerCase() === email ? prev.phone || '' : '',
      email: email || prev?.email || '',
      street: prev && prev.email?.toLowerCase() === email ? prev.street : undefined,
      address: prev && prev.email?.toLowerCase() === email ? prev.address : undefined,
      city: prev && prev.email?.toLowerCase() === email ? prev.city : '',
      state: prev && prev.email?.toLowerCase() === email ? prev.state : '',
      pincode: prev && prev.email?.toLowerCase() === email ? prev.pincode : deliveryPincode || '',
      bikeModel:
        prev && prev.email?.toLowerCase() === email
          ? prev.bikeModel
          : selectedBike
          ? `${selectedBike.brand} ${selectedBike.model}`
          : undefined,
      joinedAt: prev?.joinedAt || new Date().toISOString(),
    }));
  };

  const mapFirebaseAuthError = (err: unknown, fallback: string): string => {
    const code =
      typeof err === 'object' && err !== null && 'code' in err ? String((err as { code?: unknown }).code || '') : '';
    switch (code) {
      case 'auth/invalid-credential':
      case 'auth/wrong-password':
      case 'auth/user-not-found':
        return 'Incorrect email or password. Please verify your credentials or use Google Sign-In.';
      case 'auth/email-already-in-use':
        return 'An account with this email already exists. Please log in or use Google Sign-In.';
      case 'auth/weak-password':
        return 'Password must be at least 6 characters long.';
      case 'auth/invalid-email':
        return 'Please enter a valid email address.';
      case 'auth/too-many-requests':
        return 'Too many attempts. Please wait a moment and try again.';
      case 'auth/operation-not-allowed':
        return 'Email/Password sign-in is not yet enabled in Firebase Authentication Console. Use Google Sign-In or enable Email/Password under Firebase Console > Authentication > Sign-in method.';
      case 'auth/popup-closed-by-user':
        return 'Sign-in popup was closed before completing.';
      default:
        return err instanceof Error ? err.message : fallback;
    }
  };

  const signInFirebaseWithGoogle = async (): Promise<{ success: boolean; error?: string }> => {
    setAuthError(null);
    try {
      await setPersistence(auth, browserSessionPersistence);
      const result = await signInWithPopup(auth, googleProvider);
      if (!result.user.emailVerified) {
        setAuthError('Please use a verified Google account.');
        return { success: false, error: 'Google account email is not verified.' };
      }
      syncFirebaseUserToCustomer(result.user);
      return { success: true };
    } catch (err) {
      const msg = mapFirebaseAuthError(err, 'Google Sign-In failed.');
      setAuthError(msg);
      return { success: false, error: msg };
    }
  };

  const signInFirebaseWithEmailPassword = async (
    email: string,
    password: string
  ): Promise<{ success: boolean; needsEmailVerification?: boolean; error?: string }> => {
    setAuthError(null);
    try {
      await setPersistence(auth, browserSessionPersistence);
      const result = await signInWithEmailAndPassword(auth, email.trim(), password);
      syncFirebaseUserToCustomer(result.user);
      if (!result.user.emailVerified) {
        return {
          success: true,
          needsEmailVerification: true,
        };
      }
      return { success: true, needsEmailVerification: false };
    } catch (err) {
      const msg = mapFirebaseAuthError(err, 'Email/Password Sign-In failed.');
      setAuthError(msg);
      return { success: false, error: msg };
    }
  };

  const signUpFirebaseWithEmailPassword = async (
    email: string,
    password: string,
    name?: string
  ): Promise<{ success: boolean; error?: string }> => {
    setAuthError(null);
    try {
      await setPersistence(auth, browserSessionPersistence);
      const result = await createUserWithEmailAndPassword(auth, email.trim(), password);
      if (name?.trim()) {
        await updateProfile(result.user, { displayName: name.trim() }).catch(() => {
          // non-blocking profile update
        });
      }
      await sendEmailVerification(result.user).catch(() => {
        // non-blocking verification email
      });
      syncFirebaseUserToCustomer(result.user);
      return { success: true };
    } catch (err) {
      const msg = mapFirebaseAuthError(err, 'Unable to create Firebase account.');
      setAuthError(msg);
      return { success: false, error: msg };
    }
  };

  const sendFirebasePasswordReset = async (email: string): Promise<{ success: boolean; error?: string }> => {
    setAuthError(null);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      return { success: true };
    } catch (err) {
      const msg = mapFirebaseAuthError(err, 'Unable to send password reset email.');
      return { success: false, error: msg };
    }
  };

  const resendFirebaseVerificationEmail = async (): Promise<{ success: boolean; error?: string }> => {
    if (!auth.currentUser) {
      return { success: false, error: 'Please sign in first.' };
    }
    try {
      await sendEmailVerification(auth.currentUser);
      return { success: true };
    } catch (err) {
      return { success: false, error: mapFirebaseAuthError(err, 'Could not send verification email.') };
    }
  };

  const refreshFirebaseAuthUser = async (): Promise<{ isAdmin: boolean; emailVerified: boolean }> => {
    if (!auth.currentUser) {
      setIsFirebaseAdmin(false);
      return { isAdmin: false, emailVerified: false };
    }
    try {
      await auth.currentUser.reload();
      await auth.currentUser.getIdToken(true);
      const user = auth.currentUser;
      setFirebaseUser(user);
      if (!user.emailVerified) {
        setIsFirebaseAdmin(false);
        return { isAdmin: false, emailVerified: false };
      }
      if (isAuthorizedAdminEmail(user.email)) {
        setIsFirebaseAdmin(true);
        setStaffSession(null);
        setExecutiveWorkspace(null);
        return { isAdmin: true, emailVerified: true };
      }
      setIsFirebaseAdmin(false);
      return { isAdmin: false, emailVerified: true };
    } catch {
      return { isAdmin: false, emailVerified: Boolean(auth.currentUser?.emailVerified) };
    }
  };

  const signOutFirebase = async () => {
    setIsFirebaseAdmin(false);
    setAdminMode(false);
    safeSessionRemove('sahaj_admin_mode');
    await signOut(auth);
  };

  const fetchExecutiveWorkspace = async (
    tokenOverride?: string
  ): Promise<{ ok: boolean; unauthorized?: boolean }> => {
    const token = tokenOverride || staffSession?.token;
    if (!token) return { ok: false, unauthorized: true };
    try {
      const resp = await fetch(apiUrl('/api/staff/workspace'), {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      if (resp.status === 401) {
        setStaffSession(null);
        setExecutiveWorkspace(null);
        setAdminMode(false);
        safeSessionRemove('sahaj_staff_session');
        safeSessionRemove('sahaj_admin_mode');
        return { ok: false, unauthorized: true };
      }
      const data = await resp.json().catch(() => null);
      if (!resp.ok || !data) return { ok: false };
      setExecutiveWorkspace({
        products: Array.isArray(data.products) ? data.products : [],
        orders: Array.isArray(data.orders) ? data.orders : [],
        walkInSales: Array.isArray(data.walkInSales) ? data.walkInSales : [],
        customerAccounts: Array.isArray(data.customerAccounts) ? data.customerAccounts : [],
        returnRequests: Array.isArray(data.returnRequests) ? data.returnRequests : [],
        categories: Array.isArray(data.categories) ? data.categories : [],
        teamMembers: Array.isArray(data.teamMembers) ? data.teamMembers : [],
        blogs: Array.isArray(data.blogs) ? data.blogs : [],
        settings: data.settings ? mergeFirestoreSettingsDoc(INITIAL_SETTINGS, data.settings) : INITIAL_SETTINGS,
        myApprovalRequests: Array.isArray(data.myApprovalRequests) ? data.myApprovalRequests : [],
      });
      return { ok: true };
    } catch {
      // Ignore transient network errors without logging out active session
      return { ok: false };
    }
  };

  const loginStaffExecutive = async (
    email: string,
    password: string
  ): Promise<{ success: boolean; error?: string }> => {
    try {
      const resp = await fetch(apiUrl('/api/staff/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim().toLowerCase(), password: password.trim() }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        success?: boolean;
        token?: string;
        staff?: StaffSession['staff'];
        expiresInMs?: number;
        error?: string;
      };
      if (!resp.ok || !data.token || !data.staff) {
        return { success: false, error: data.error || 'Invalid executive credentials.' };
      }
      const nextSession: StaffSession = {
        token: data.token,
        role: 'executive',
        staff: data.staff,
        expiresInMs: data.expiresInMs || 12 * 60 * 60 * 1000,
      };
      // Verify session & load masked workspace BEFORE updating staffSession/adminMode
      // so the login modal never silently closes on a 401/expired token.
      const workspaceRes = await fetchExecutiveWorkspace(nextSession.token);
      if (workspaceRes.unauthorized) {
        return {
          success: false,
          error: 'Executive session could not be initialized. Please try signing in again.',
        };
      }
      setStaffSession(nextSession);
      safeWriteSessionJson('sahaj_staff_session', nextSession);
      setAdminMode(true);
      safeSessionSet('sahaj_admin_mode', 'true');
      return { success: true };
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : 'Unable to reach staff authentication service.',
      };
    }
  };

  const logoutStaffExecutive = async () => {
    const token = staffSession?.token;
    setStaffSession(null);
    setExecutiveWorkspace(null);
    setAdminMode(false);
    safeSessionRemove('sahaj_staff_session');
    safeSessionRemove('sahaj_admin_mode');
    if (!token) return;
    await fetch(apiUrl('/api/staff/logout'), {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    }).catch(() => {
      // Best-effort server revocation
    });
  };

  const refreshExecutiveWorkspace = async () => {
    if (!staffSession?.token) return;
    await fetchExecutiveWorkspace(staffSession.token);
  };

  const submitApprovalRequest: StoreContextType['submitApprovalRequest'] = async (input) => {
    if (!staffSession?.token) {
      return { success: false, error: 'Executive session expired. Please log in again.' };
    }
    try {
      const resp = await fetch(apiUrl('/api/staff/approval-requests'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${staffSession.token}`,
        },
        body: JSON.stringify(input),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        success?: boolean;
        request?: ApprovalRequest;
        error?: string;
      };
      if (resp.status === 401) {
        setStaffSession(null);
        setExecutiveWorkspace(null);
        setAdminMode(false);
        return { success: false, error: 'Your executive session was deactivated or expired.' };
      }
      if (!resp.ok || !data.success || !data.request) {
        return { success: false, error: data.error || 'Could not submit request.' };
      }
      const createdReq = data.request;
      setExecutiveWorkspace((prev) =>
        prev
          ? {
              ...prev,
              myApprovalRequests: [
                createdReq,
                ...prev.myApprovalRequests.filter((r) => r.id !== createdReq.id),
              ],
            }
          : prev
      );
      return { success: true, request: createdReq };
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : 'Unable to submit request right now.',
      };
    }
  };

  const syncSnapshotWithRbacServer = async (acknowledgedIds?: string[]) => {
    if (!isSuperAdmin || !auth.currentUser) return;
    try {
      const token = await auth.currentUser.getIdToken();
      if (!token) return;
      const resp = await fetch(apiUrl('/api/rbac/sync-snapshot'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          products: productsRef.current,
          orders: ordersRef.current.filter((o) => o.isDeleted !== true),
          walkInSales: walkInSalesRef.current,
          customerAccounts: customerAccountsRef.current,
          returnRequests: returnRequestsRef.current,
          categories: effectiveCategories,
          teamMembers,
          blogs,
          settings,
          ...(Array.isArray(acknowledgedIds) && acknowledgedIds.length > 0
            ? { acknowledgedEntryIds: acknowledgedIds }
            : {}),
        }),
      });
      if (!resp.ok) return;
      const data = (await resp.json().catch(() => null)) as {
        pendingApprovalsCount?: number;
        pendingEntries?: Array<{
          id: string;
          entryType: 'product' | 'walkin_sale' | 'customer' | 'return';
          payload: Record<string, unknown>;
          createdBy: string;
          createdByEmail: string;
          createdAt: string;
        }>;
      } | null;
      if (!data) return;
      if (typeof data.pendingApprovalsCount === 'number') {
        setPendingApprovalsCount(data.pendingApprovalsCount);
      }

      if (Array.isArray(data.pendingEntries) && data.pendingEntries.length > 0) {
        const newlyAckIds: string[] = [];
        for (const entry of data.pendingEntries) {
          newlyAckIds.push(entry.id);
          if (processedPendingEntryIdsRef.current.has(entry.id)) continue;
          processedPendingEntryIdsRef.current.add(entry.id);

          if (entry.entryType === 'product') {
            const p = mapFirestoreProductDoc(entry.id, entry.payload);
            p.createdBy = entry.createdBy;
            p.createdByEmail = entry.createdByEmail;
            if (!productsRef.current.some((cur) => cur.id === p.id)) {
              setProducts((prev) => sortStoreProducts([p, ...prev.filter((x) => x.id !== p.id)]));
              void persistProductDoc(p, true, productCreatedAtRef.current);
            }
          } else if (entry.entryType === 'walkin_sale') {
            const w = mapFirestoreWalkInDoc(entry.id, entry.payload);
            w.createdBy = entry.createdBy;
            w.createdByEmail = entry.createdByEmail;
            if (!walkInSalesRef.current.some((cur) => cur.id === w.id)) {
              const nextSales = sortWalkInSales([w, ...walkInSalesRef.current]);
              setWalkInSales(nextSales);
              saveLocalWalkInSales(nextSales);
              void persistWalkInSaleDoc(w, true, walkInCreatedAtRef.current);
            }
          } else if (entry.entryType === 'customer') {
            const c = mapFirestoreCustomerDoc(entry.id, entry.payload);
            c.createdBy = entry.createdBy;
            c.createdByEmail = entry.createdByEmail;
            if (!customerAccountsRef.current.some((cur) => cur.id === c.id)) {
              setCustomerAccounts((prev) => [c, ...prev.filter((x) => x.id !== c.id)]);
              void persistCustomerProfileDoc(c, true, customerCreatedAtRef.current);
            }
          } else if (entry.entryType === 'return') {
            const r = mapFirestoreReturnRequestDoc(entry.id, entry.payload);
            r.createdBy = entry.createdBy;
            r.createdByEmail = entry.createdByEmail;
            if (!returnRequestsRef.current.some((cur) => cur.id === r.id)) {
              const nextReqs = sortReturnRequests([r, ...returnRequestsRef.current]);
              setReturnRequests(nextReqs);
              saveLocalReturnRequests(nextReqs);
              void createReturnRequestDoc(r);
            }
          }
        }
        if (newlyAckIds.length > 0 && !acknowledgedIds) {
          window.setTimeout(() => {
            void syncSnapshotWithRbacServer(newlyAckIds);
          }, 250);
        }
      }
    } catch {
      // Non-blocking sync
    }
  };

  useEffect(() => {
    if (!isSuperAdmin) return;
    const timer = window.setTimeout(() => {
      void syncSnapshotWithRbacServer();
    }, 900);
    return () => window.clearTimeout(timer);
  }, [
    isSuperAdmin,
    adminMode,
    products,
    orders,
    walkInSales,
    customerAccounts,
    returnRequests,
    effectiveCategories,
    settings,
    teamMembers,
    blogs,
  ]);

  const syncLocalDataToFirebase = async () => {
    if (!isSuperAdmin) {
      return {
        success: false,
        syncedProducts: 0,
        syncedOrders: 0,
        error: 'Only Super Admin can sync directly to Firebase.',
      };
    }
    setFirebaseSyncing(true);
    try {
      const result = await syncAllLocalDataToFirestore({
        firebaseUser,
        isFirebaseAdmin,
        hasLoadedCloudProducts: hasLoadedCloudProductsRef.current,
        cloudProductsCount,
        settings,
        effectiveCategories,
        products,
        orders,
        productCreatedAtMap: productCreatedAtRef.current,
        orderMetaMap: orderMetaRef.current,
      });
      refreshPendingCounter();
      if (result.success) markSyncedNow();
      return result;
    } finally {
      setFirebaseSyncing(false);
    }
  };

  const syncRazorpayOrders: StoreContextType['syncRazorpayOrders'] = async (count = 35) => {
    if (!isSuperAdmin || !firebaseUser) {
      return {
        success: false,
        syncedCount: 0,
        matchedOrders: 0,
        error: 'Super Admin authentication required.',
      };
    }

    try {
      // Collect all soft-deleted & permanently deleted IDs/paymentIds so sync NEVER resurrects them
      const excludedOrderIds = new Set<string>();
      deletedOrderTombstonesRef.current.ids.forEach((id) => {
        const clean = id.trim();
        if (clean) {
          excludedOrderIds.add(clean);
          excludedOrderIds.add(clean.replace(/-RZP$/, ''));
        }
      });
      const excludedPaymentIds = new Set<string>(deletedOrderTombstonesRef.current.paymentIds);

      // Fetch fresh tombstones directly from Firestore right before syncing
      try {
        const tombSnap = await getDocs(query(collection(db, 'deletedOrders'), limit(500)));
        const freshEntries: Array<{ id: string; razorpayPaymentId?: string }> = [];
        tombSnap.forEach((docSnap) => {
          const d = docSnap.data();
          const cleanId = docSnap.id.trim();
          const pid = typeof d.razorpayPaymentId === 'string' ? d.razorpayPaymentId.trim() : '';
          if (cleanId) {
            excludedOrderIds.add(cleanId);
            excludedOrderIds.add(cleanId.replace(/-RZP$/, ''));
          }
          if (pid.length >= 4) excludedPaymentIds.add(pid);
          freshEntries.push({ id: cleanId, razorpayPaymentId: pid || undefined });
        });
        if (freshEntries.length > 0) {
          recordDeletedOrderTombstones(freshEntries);
        }
      } catch (tombReadErr) {
        console.warn('[RazorpaySync] Fresh deletedOrders read skipped:', tombReadErr);
      }

      ordersRef.current.forEach((o) => {
        if (o.isDeleted === true) {
          excludedOrderIds.add(o.id);
          excludedOrderIds.add(o.id.replace(/-RZP$/, ''));
          const pid = (o.razorpayPaymentId || o.razorpay_payment_id || '').trim();
          if (pid.length >= 4) excludedPaymentIds.add(pid);
        }
      });

      // First flush only recent non-deleted, non-tombstoned pending local orders to Firestore
      const pendingOrders = readPendingLocalOrders();
      const existingOrderIds = new Set<string>(ordersRef.current.map((o) => o.id.trim()));
      const maxRetryAgeMs = 24 * 60 * 60 * 1000;
      const nowMs = Date.now();
      for (const pendingOrd of Object.values(pendingOrders)) {
        const pId = pendingOrd.id.trim();
        const pBase = pId.replace(/-RZP$/, '');
        const pPid = (pendingOrd.razorpayPaymentId || pendingOrd.razorpay_payment_id || '').trim();
        const ordTs = Date.parse(pendingOrd.date || '') || 0;
        const isTooOld = ordTs > 0 && nowMs - ordTs > maxRetryAgeMs;
        if (
          pendingOrd.isDeleted === true ||
          isTooOld ||
          existingOrderIds.has(pId) ||
          excludedOrderIds.has(pId) ||
          excludedOrderIds.has(pBase) ||
          (pPid.length >= 4 && excludedPaymentIds.has(pPid))
        ) {
          delete pendingOrders[pendingOrd.id];
          writePendingLocalOrders(pendingOrders);
          continue;
        }
        await persistOrderDoc(pendingOrd, {
          firebaseUser,
          isFirebaseAdmin: true,
          orderMetaMap: orderMetaRef.current,
          forceCreate: true,
        });
      }
      refreshPendingCounter();

      const idToken = await firebaseUser.getIdToken();
      const resp = await fetch(apiUrl('/api/admin/razorpay/sync-recent-orders'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          count,
          excludedOrderIds: Array.from(excludedOrderIds),
          excludedPaymentIds: Array.from(excludedPaymentIds),
        }),
      });

      const data = (await resp.json().catch(() => ({}))) as {
        success?: boolean;
        matchedOrders?: number;
        firestoreSyncedCount?: number;
        orders?: Order[];
        error?: string;
      };

      if (!resp.ok || !data?.success) {
        return {
          success: false,
          syncedCount: 0,
          matchedOrders: 0,
          error: data?.error || `Razorpay sync failed (HTTP ${resp.status}).`,
        };
      }

      const recoveredList = Array.isArray(data.orders) ? data.orders : [];
      let newlyAddedCount = 0;

      if (recoveredList.length > 0) {
        const currentOrders = [...ordersRef.current];
        const nextMap = new Map<string, Order>(currentOrders.map((o) => [o.id, o]));

        for (const rawSrvOrder of recoveredList) {
          if (!rawSrvOrder?.id) continue;
          const baseSrvId = rawSrvOrder.id.replace(/-RZP$/, '');
          const srvPid = (rawSrvOrder.razorpayPaymentId || rawSrvOrder.razorpay_payment_id || '').trim();

          // Never resurrect permanently deleted or soft-deleted orders
          if (
            excludedOrderIds.has(rawSrvOrder.id) ||
            excludedOrderIds.has(baseSrvId) ||
            (srvPid && excludedPaymentIds.has(srvPid))
          ) {
            continue;
          }

          const matchingExisting = currentOrders.find(
            (o) =>
              o.id === rawSrvOrder.id ||
              o.id.replace(/-RZP$/, '') === baseSrvId ||
              (srvPid && ((o.razorpayPaymentId || '').trim() === srvPid || (o.razorpay_payment_id || '').trim() === srvPid))
          );

          if (matchingExisting?.isDeleted === true) {
            continue;
          }

          const isSummaryOnly =
            Array.isArray(rawSrvOrder.items) &&
            (rawSrvOrder.items[0]?.id === 'rzp-recovered' || rawSrvOrder.items[0]?.id === 'rzp-callback-item');

          if (!matchingExisting) {
            nextMap.set(rawSrvOrder.id, rawSrvOrder);
            newlyAddedCount += 1;
            if (!orderMetaRef.current.has(rawSrvOrder.id)) {
              await persistOrderDoc(rawSrvOrder, {
                firebaseUser,
                isFirebaseAdmin: true,
                orderMetaMap: orderMetaRef.current,
                forceCreate: true,
              });
            }
          } else if (
            matchingExisting.orderStatus === 'pending' &&
            matchingExisting.paymentStatus === 'pending'
          ) {
            const promoted: Order = {
              ...matchingExisting,
              status: 'Confirmed',
              orderStatus: 'confirmed',
              paymentStatus: rawSrvOrder.paymentStatus,
              razorpayPaymentId: srvPid || matchingExisting.razorpayPaymentId,
              razorpay_payment_id: srvPid || matchingExisting.razorpay_payment_id,
              transactionRef: rawSrvOrder.transactionRef || matchingExisting.transactionRef,
              paidAt: rawSrvOrder.paidAt || new Date().toISOString(),
              items:
                isSummaryOnly && matchingExisting.items.length > 0
                  ? matchingExisting.items
                  : rawSrvOrder.items,
            };
            nextMap.set(matchingExisting.id, promoted);
            newlyAddedCount += 1;
            await persistOrderDoc(promoted, {
              firebaseUser,
              isFirebaseAdmin: true,
              orderMetaMap: orderMetaRef.current,
            });
          }
        }

        if (newlyAddedCount > 0) {
          const merged = Array.from(nextMap.values()).sort(
            (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
          );
          setOrders(merged);
          try {
            safeLocalSet('sahaj_moto_orders', JSON.stringify(stripLargeBase64ForStorage(merged)));
          } catch {
            // ignore
          }
          markSyncedNow();
        }
      }

      return {
        success: true,
        syncedCount: newlyAddedCount || data.firestoreSyncedCount || 0,
        matchedOrders: Number(data.matchedOrders) || recoveredList.length,
      };
    } catch (err) {
      return {
        success: false,
        syncedCount: 0,
        matchedOrders: 0,
        error: err instanceof Error ? err.message : 'Unable to sync Razorpay orders right now.',
      };
    }
  };

  // ============================================================================
  // Customer Account Operations
  // ============================================================================
  const signupWithEmailPassword = (
    email: string,
    password: string,
    name?: string
  ): { success: boolean; message: string; user?: CustomerUser } => {
    const cleanEmail = email.trim().toLowerCase();
    const cleanPass = password.trim();

    if (!cleanEmail || !cleanEmail.includes('@')) {
      return { success: false, message: 'Valid email address required (कृपया सही ईमेल आईडी दर्ज करें)' };
    }
    if (!cleanPass || cleanPass.length < 4) {
      return { success: false, message: 'Password must be at least 4 characters (पासवर्ड कम से कम 4 अक्षरों का होना चाहिए)' };
    }
    if (customerAccounts.some((a) => !a.deleted && a.email.toLowerCase() === cleanEmail)) {
      return { success: false, message: 'Account with this email already exists! Please click Login or Forgot Password.' };
    }

    const defaultName =
      name?.trim() ||
      cleanEmail
        .split('@')[0]
        .replace(/[._]/g, ' ')
        .replace(/\b\w/g, (l) => l.toUpperCase());
    const newAccount: CustomerAccount = {
      id: `acc-${Date.now()}`,
      email: cleanEmail,
      password: cleanPass,
      name: defaultName,
      phone: '',
      address: '',
      city: '',
      state: '',
      pincode: deliveryPincode || '',
      bikeModel: selectedBike ? `${selectedBike.brand} ${selectedBike.model}` : '',
      createdAt: new Date().toISOString(),
    };

    setCustomerAccounts((prev) => [newAccount, ...prev]);
    const user: CustomerUser = {
      id: newAccount.id,
      name: newAccount.name || defaultName,
      phone: newAccount.phone || '',
      email: newAccount.email,
      password: newAccount.password,
      street: newAccount.address,
      address: newAccount.address,
      city: newAccount.city,
      state: newAccount.state,
      pincode: newAccount.pincode,
      bikeModel: newAccount.bikeModel,
      joinedAt: newAccount.createdAt,
    };
    setCurrentUser(user);
    return { success: true, message: 'Account successfully created! You are now logged in.', user };
  };

  const loginWithEmailPassword = (
    email: string,
    password: string
  ): { success: boolean; message: string; user?: CustomerUser } => {
    const cleanEmail = email.trim().toLowerCase();
    const cleanPass = password.trim();

    if (!cleanEmail) return { success: false, message: 'Please enter your email address (ईमेल आईडी दर्ज करें)' };
    if (!cleanPass) return { success: false, message: 'Please enter your password (पासवर्ड दर्ज करें)' };

    const found = customerAccounts.find((a) => !a.deleted && a.email.toLowerCase() === cleanEmail);
    if (!found) {
      return {
        success: false,
        message: 'No account found with this email. Please check your email or click "Create Account".',
      };
    }
    if (found.password !== cleanPass) {
      return {
        success: false,
        message: 'Incorrect password. Please try again or click "Forgot Password" below.',
      };
    }

    const user: CustomerUser = {
      id: found.id,
      name: found.name || found.email.split('@')[0],
      phone: found.phone || '',
      email: found.email,
      password: found.password,
      street: found.address,
      address: found.address,
      city: found.city || '',
      state: found.state || '',
      pincode: found.pincode || '',
      bikeModel: found.bikeModel || (selectedBike ? `${selectedBike.brand} ${selectedBike.model}` : ''),
      joinedAt: found.createdAt,
    };
    setCurrentUser(user);
    return { success: true, message: 'Login successful! Welcome back.', user };
  };

  const resetCustomerPassword = (email: string, newPassword: string): { success: boolean; message: string } => {
    const cleanEmail = email.trim().toLowerCase();
    const cleanPass = newPassword.trim();

    if (!cleanEmail || !cleanEmail.includes('@')) {
      return { success: false, message: 'Valid email address required (सही ईमेल आईडी डालें)' };
    }
    if (!cleanPass || cleanPass.length < 4) {
      return { success: false, message: 'New password must be at least 4 characters' };
    }

    const exists = customerAccounts.find((a) => a.email.toLowerCase() === cleanEmail);
    if (exists) {
      setCustomerAccounts((prev) =>
        prev.map((a) => (a.email.toLowerCase() === cleanEmail ? { ...a, password: cleanPass } : a))
      );
      if (currentUser && currentUser.email.toLowerCase() === cleanEmail) {
        setCurrentUser((prev) => (prev ? { ...prev, password: cleanPass } : null));
      }
      return { success: true, message: 'Password reset successfully! You can now log in with your new password.' };
    }

    const newAcc: CustomerAccount = {
      id: `acc-${Date.now()}`,
      email: cleanEmail,
      password: cleanPass,
      name: cleanEmail.split('@')[0],
      phone: '',
      address: '',
      city: '',
      state: '',
      pincode: '',
      bikeModel: selectedBike ? `${selectedBike.brand} ${selectedBike.model}` : '',
      createdAt: new Date().toISOString(),
    };
    setCustomerAccounts((prev) => [newAcc, ...prev]);
    return { success: true, message: 'Password set successfully! Your account is ready to log in.' };
  };

  const loginCustomer = (data: {
    name: string;
    phone: string;
    email?: string;
    street?: string;
    city?: string;
    state?: string;
    pincode?: string;
    bikeModel?: string;
  }): CustomerUser => {
    const cleanPhone = data.phone.replace(/\D/g, '').slice(-10) || data.phone.trim();
    const user: CustomerUser = {
      id: `guest-${cleanPhone || Date.now()}`,
      name: data.name.trim(),
      phone: data.phone.trim(),
      email: data.email?.trim() || '',
      street: data.street,
      address: data.street,
      city: data.city || '',
      state: data.state || '',
      pincode: data.pincode || deliveryPincode || '',
      bikeModel: data.bikeModel || (selectedBike ? `${selectedBike.brand} ${selectedBike.model}` : ''),
      joinedAt: new Date().toISOString(),
    };
    setCurrentUser(user);
    return user;
  };

  const logoutCustomer = () => {
    setCurrentUser(null);
    if (!adminMode && !isAuthorizedAdminEmail(firebaseUser?.email)) {
      orderMetaRef.current.clear();
      setOrders([]);
      safeLocalRemove('sahaj_moto_orders');
    }
    if (firebaseUser && !adminMode) {
      void signOut(auth).catch(() => {
        // ignore sign-out error
      });
    }
  };
  const updateCustomerProfile = (data: Partial<CustomerUser>) => {
    setCurrentUser((prev) => (prev ? { ...prev, ...data } : null));
  };

  const syncExecutiveEntryToServer = async (
    entryType: 'product' | 'walkin_sale' | 'customer' | 'return',
    payload: Record<string, unknown>,
    tempId: string
  ) => {
    if (!staffSession?.token) return;
    try {
      const resp = await fetch(apiUrl('/api/staff/entries'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${staffSession.token}`,
        },
        body: JSON.stringify({ entryType, payload }),
      });
      if (resp.status === 401) {
        setStaffSession(null);
        setExecutiveWorkspace(null);
        setAdminMode(false);
        return;
      }
      const data = (await resp.json().catch(() => null)) as {
        success?: boolean;
        entry?: Record<string, unknown>;
      } | null;
      if (!resp.ok || !data?.success || !data.entry) {
        return;
      }
      const serverEntry = data.entry;
      setExecutiveWorkspace((prev) => {
        if (!prev) return prev;
        if (entryType === 'product') {
          const mapped = mapFirestoreProductDoc(String(serverEntry.id || tempId), serverEntry);
          return {
            ...prev,
            products: sortStoreProducts([
              mapped,
              ...prev.products.filter((p) => p.id !== tempId && p.id !== mapped.id),
            ]),
          };
        }
        if (entryType === 'walkin_sale') {
          const mapped = mapFirestoreWalkInDoc(String(serverEntry.id || tempId), serverEntry);
          return {
            ...prev,
            walkInSales: sortWalkInSales([
              mapped,
              ...prev.walkInSales.filter((s) => s.id !== tempId && s.id !== mapped.id),
            ]),
          };
        }
        if (entryType === 'customer') {
          const mapped = mapFirestoreCustomerDoc(String(serverEntry.id || tempId), serverEntry);
          return {
            ...prev,
            customerAccounts: [
              mapped,
              ...prev.customerAccounts.filter((c) => c.id !== tempId && c.id !== mapped.id),
            ],
          };
        }
        const mapped = mapFirestoreReturnRequestDoc(String(serverEntry.id || tempId), serverEntry);
        return {
          ...prev,
          returnRequests: sortReturnRequests([
            mapped,
            ...prev.returnRequests.filter((r) => r.id !== tempId && r.id !== mapped.id),
          ]),
        };
      });
    } catch {
      // Non-blocking fallback
    }
  };

  // ============================================================================
  // Catalog, Category, Cart & Order Operations
  // ============================================================================
  const addProduct = (partData: Omit<SparePart, 'id' | 'createdAt' | 'rating' | 'reviewCount'>) => {
    const cleanImages = getValidProductImages(partData.imageUrl, partData.images);
    const cleanCategory = (partData.category || 'Brakes').trim() || 'Brakes';
    const createdByLabel =
      isExecutive && staffSession
        ? `${staffSession.staff.name} (${staffSession.staff.email})`
        : isSuperAdmin
          ? `Super Admin (${SUPER_ADMIN_EMAIL})`
          : undefined;
    const createdByEmailValue =
      isExecutive && staffSession
        ? staffSession.staff.email
        : isSuperAdmin
          ? SUPER_ADMIN_EMAIL
          : undefined;

    const newPart: SparePart = {
      ...partData,
      category: cleanCategory,
      id: `part-${Date.now()}`,
      imageUrl: cleanImages[0],
      images: cleanImages,
      createdAt: new Date().toISOString(),
      rating: 5.0,
      reviewCount: 1,
      ...(createdByLabel ? { createdBy: createdByLabel } : {}),
      ...(createdByEmailValue ? { createdByEmail: createdByEmailValue } : {}),
    };

    if (isExecutive && staffSession) {
      setExecutiveWorkspace((prev) =>
        prev
          ? {
              ...prev,
              products: sortStoreProducts([newPart, ...prev.products]),
              categories: mergeCategoriesWithProducts(prev.categories, [newPart]),
            }
          : prev
      );
      void syncExecutiveEntryToServer('product', newPart as unknown as Record<string, unknown>, newPart.id);
      return newPart;
    }

    setProducts((prev) => sortStoreProducts([newPart, ...prev]));
    setCategories((prev) => mergeCategoriesWithProducts(prev, [newPart]));
    if (isSuperAdmin) {
      void persistProductToFirestore(newPart);
      if (!effectiveCategories.some((c) => c.toLowerCase() === cleanCategory.toLowerCase())) {
        void persistSettingsToFirestore(settings, [...effectiveCategories, cleanCategory]);
      }
    } else {
      const pending = readPendingLocalProducts();
      pending.upserts[newPart.id] = newPart;
      pending.deletes = pending.deletes.filter((id) => id !== newPart.id);
      writePendingLocalProducts(pending);
      refreshPendingCounter();
    }
    return newPart;
  };

  const updateProduct = (id: string, updatedFields: Partial<SparePart>) => {
    if (isExecutive) return;
    const existing = productsRef.current.find((p) => p.id === id);
    if (!existing) return;

    const nextImages =
      updatedFields.images !== undefined || updatedFields.imageUrl !== undefined
        ? getValidProductImages(
            updatedFields.imageUrl !== undefined ? updatedFields.imageUrl : existing.imageUrl,
            updatedFields.images !== undefined ? updatedFields.images : existing.images
          )
        : existing.images || [existing.imageUrl];
    const nextCategory =
      updatedFields.category !== undefined ? updatedFields.category.trim() || existing.category : existing.category;
    const photosWereUpdated =
      updatedFields.images !== undefined || updatedFields.imageUrl !== undefined;
    const stillHasHeavyBase64 = photosWereUpdated
      ? nextImages.some((img) => isHeavyBase64Image(img))
      : Boolean(existing.hasHeavyBase64Image);
    const nextBase64Kb = photosWereUpdated
      ? Math.max(0, ...nextImages.map((img) => getBase64ImageSizeKb(img)))
      : existing.heavyBase64SizeKb;
    const finalPart: SparePart = {
      ...existing,
      ...updatedFields,
      category: nextCategory,
      images: nextImages,
      imageUrl: nextImages[0],
      hasHeavyBase64Image: stillHasHeavyBase64,
      heavyBase64SizeKb: nextBase64Kb,
    };

    productsRef.current = productsRef.current.map((p) => (p.id === id ? finalPart : p));
    setProducts((prev) => prev.map((p) => (p.id === id ? finalPart : p)));
    setCart((prev) => prev.map((item) => (item.part.id === id ? { ...item, part: finalPart } : item)));
    setCategories((prev) => mergeCategoriesWithProducts(prev, [finalPart]));

    if (isSuperAdmin) {
      void persistProductToFirestore(finalPart);
    } else {
      const pending = readPendingLocalProducts();
      pending.upserts[finalPart.id] = finalPart;
      pending.deletes = pending.deletes.filter((delId) => delId !== finalPart.id);
      writePendingLocalProducts(pending);
      refreshPendingCounter();
    }
  };

  const updateProductAndSync = async (
    id: string,
    updatedFields: Partial<SparePart>
  ): Promise<boolean> => {
    if (isExecutive) return false;
    const existing = productsRef.current.find((p) => p.id === id);
    if (!existing) return false;

    const nextImages =
      updatedFields.images !== undefined || updatedFields.imageUrl !== undefined
        ? getValidProductImages(
            updatedFields.imageUrl !== undefined ? updatedFields.imageUrl : existing.imageUrl,
            updatedFields.images !== undefined ? updatedFields.images : existing.images
          )
        : existing.images || [existing.imageUrl];
    const nextCategory =
      updatedFields.category !== undefined ? updatedFields.category.trim() || existing.category : existing.category;
    const photosWereUpdated =
      updatedFields.images !== undefined || updatedFields.imageUrl !== undefined;
    const stillHasHeavyBase64 = photosWereUpdated
      ? nextImages.some((img) => isHeavyBase64Image(img))
      : Boolean(existing.hasHeavyBase64Image);
    const nextBase64Kb = photosWereUpdated
      ? Math.max(0, ...nextImages.map((img) => getBase64ImageSizeKb(img)))
      : existing.heavyBase64SizeKb;
    const finalPart: SparePart = {
      ...existing,
      ...updatedFields,
      category: nextCategory,
      images: nextImages,
      imageUrl: nextImages[0],
      hasHeavyBase64Image: stillHasHeavyBase64,
      heavyBase64SizeKb: nextBase64Kb,
    };

    if (isSuperAdmin) {
      const ok = await persistProductDoc(finalPart, true, productCreatedAtRef.current);
      if (!ok) return false;

      productsRef.current = productsRef.current.map((p) => (p.id === id ? finalPart : p));
      setProducts((prev) => prev.map((p) => (p.id === id ? finalPart : p)));
      setCart((prev) => prev.map((item) => (item.part.id === id ? { ...item, part: finalPart } : item)));
      setCategories((prev) => mergeCategoriesWithProducts(prev, [finalPart]));
      markSyncedNow();
      return true;
    }

    productsRef.current = productsRef.current.map((p) => (p.id === id ? finalPart : p));
    setProducts((prev) => prev.map((p) => (p.id === id ? finalPart : p)));
    setCart((prev) => prev.map((item) => (item.part.id === id ? { ...item, part: finalPart } : item)));
    setCategories((prev) => mergeCategoriesWithProducts(prev, [finalPart]));

    const pending = readPendingLocalProducts();
    pending.upserts[finalPart.id] = finalPart;
    pending.deletes = pending.deletes.filter((delId) => delId !== finalPart.id);
    writePendingLocalProducts(pending);
    refreshPendingCounter();
    return false;
  };

  const restoreProductsFromBackup: StoreContextType['restoreProductsFromBackup'] = async (
    items,
    onProgress
  ) => {
    if (isExecutive || !isSuperAdmin) {
      return {
        success: false,
        restoredCount: 0,
        updatedCount: 0,
        createdCount: 0,
        skippedCount: items.length,
        failedCount: 0,
        error: 'Only Super Admin can restore product backups.',
      };
    }
    const res = await restoreProductsBackupToFirestore(items, {
      isFirebaseAdmin,
      existingProducts: productsRef.current,
      productCreatedAtMap: productCreatedAtRef.current,
      onProgress,
    });

    if (res.restoredCount > 0) {
      productsRef.current = res.mergedProducts;
      setProducts(res.mergedProducts);
      const nextCats = mergeCategoriesWithProducts(
        effectiveCategories,
        res.mergedProducts,
        readPendingLocalCategories()
      );
      setCategories(nextCats);
      if (isSuperAdmin && nextCats.length !== effectiveCategories.length) {
        void persistSettingsToFirestore(settings, nextCats, res.mergedProducts);
      }
      markSyncedNow();
    }

    return {
      success: res.success,
      restoredCount: res.restoredCount,
      updatedCount: res.updatedCount,
      createdCount: res.createdCount,
      skippedCount: res.skippedCount,
      failedCount: res.failedCount,
      error: res.error,
    };
  };

  const deleteProduct = (id: string) => {
    if (isExecutive) return;
    setProducts((prev) => prev.filter((p) => p.id !== id));
    removeFromCart(id);
    if (isSuperAdmin) {
      const pending = readPendingLocalProducts();
      if (pending.upserts[id]) {
        delete pending.upserts[id];
        writePendingLocalProducts(pending);
        refreshPendingCounter();
      }
      void deleteProductFromFirestore(id);
    } else {
      const pending = readPendingLocalProducts();
      delete pending.upserts[id];
      if (!pending.deletes.includes(id)) pending.deletes.push(id);
      writePendingLocalProducts(pending);
      refreshPendingCounter();
    }
  };

  const addCategory = (name: string): { success: boolean; message: string } => {
    const trimmed = name.trim();
    if (!trimmed) {
      return { success: false, message: 'Category name cannot be empty' };
    }
    const currentCats =
      isExecutive && executiveWorkspace?.categories?.length
        ? executiveWorkspace.categories
        : effectiveCategories;
    if (currentCats.some((c) => c.toLowerCase() === trimmed.toLowerCase())) {
      return { success: false, message: `Category "${trimmed}" already exists` };
    }
    const nextCats = [...currentCats, trimmed];
    if (isExecutive) {
      setExecutiveWorkspace((prev) => (prev ? { ...prev, categories: nextCats } : prev));
      return { success: true, message: `Category "${trimmed}" added for new part entry.` };
    }
    setCategories(nextCats);
    if (isSuperAdmin) {
      void persistSettingsToFirestore(settings, nextCats);
    } else {
      const pendingCats = readPendingLocalCategories();
      if (!pendingCats.some((c) => c.toLowerCase() === trimmed.toLowerCase())) {
        writePendingLocalCategories([...pendingCats, trimmed]);
        refreshPendingCounter();
      }
    }
    return { success: true, message: `Category "${trimmed}" successfully added!` };
  };

  const editCategory = (oldName: string, newName: string): { success: boolean; message: string } => {
    if (isExecutive) {
      return { success: false, message: 'Executives cannot edit categories. Request a change instead.' };
    }
    const trimmed = newName.trim();
    if (!trimmed) {
      return { success: false, message: 'New category name cannot be empty' };
    }
    if (
      trimmed.toLowerCase() !== oldName.toLowerCase() &&
      effectiveCategories.some((c) => c.toLowerCase() === trimmed.toLowerCase())
    ) {
      return { success: false, message: `Category name "${trimmed}" already in use` };
    }
    const nextCats = effectiveCategories.map((c) => (c === oldName ? trimmed : c));
    setCategories(nextCats);
    const affectedProducts = productsRef.current
      .filter((p) => p.category.trim().toLowerCase() === oldName.trim().toLowerCase())
      .map((p) => ({ ...p, category: trimmed }));
    const affectedMap = new Map(affectedProducts.map((p) => [p.id, p]));

    setProducts((prev) => prev.map((p) => affectedMap.get(p.id) || p));
    if (selectedCategory === oldName) setSelectedCategory(trimmed);
    if (isSuperAdmin) {
      void persistSettingsToFirestore(settings, nextCats);
      affectedProducts.forEach((p) => void persistProductToFirestore(p));
    } else {
      const pendingCats = readPendingLocalCategories()
        .filter((c) => c.toLowerCase() !== oldName.toLowerCase())
        .concat(trimmed);
      writePendingLocalCategories(pendingCats);
      const pending = readPendingLocalProducts();
      affectedProducts.forEach((p) => {
        pending.upserts[p.id] = p;
      });
      writePendingLocalProducts(pending);
      refreshPendingCounter();
    }
    return { success: true, message: `Category "${oldName}" renamed to "${trimmed}" successfully!` };
  };

  const deleteCategory = (
    categoryName: string,
    moveProductsToCategory?: string
  ): { success: boolean; message: string } => {
    if (isExecutive) {
      return { success: false, message: 'Executives cannot delete categories. Request a deletion instead.' };
    }
    const targetLower = categoryName.trim().toLowerCase();
    if (effectiveCategories.length <= 1) {
      return {
        success: false,
        message: 'At least one category must exist.',
      };
    }

    const nextCats = effectiveCategories.filter((c) => c.trim().toLowerCase() !== targetLower);
    if (nextCats.length === 0) {
      return {
        success: false,
        message: 'At least one category must exist.',
      };
    }

    const matchingProducts = productsRef.current.filter(
      (p) => p.category.trim().toLowerCase() === targetLower
    );

    const requestedTarget = (moveProductsToCategory || '').trim();
    const resolvedTargetCategory =
      (requestedTarget &&
        nextCats.find((c) => c.trim().toLowerCase() === requestedTarget.toLowerCase())) ||
      nextCats[0];

    let nextProductsList = productsRef.current;
    const reassignedProducts: SparePart[] = [];

    if (matchingProducts.length > 0) {
      const reassignedMap = new Map<string, SparePart>();
      matchingProducts.forEach((p) => {
        const updated = { ...p, category: resolvedTargetCategory };
        reassignedProducts.push(updated);
        reassignedMap.set(p.id, updated);
      });
      nextProductsList = productsRef.current.map((p) => reassignedMap.get(p.id) || p);
      productsRef.current = nextProductsList;
      setProducts(nextProductsList);
    }

    setCategories(nextCats);
    setRemoteSettingsCategories((prev) =>
      prev.filter((c) => c.trim().toLowerCase() !== targetLower)
    );
    if (selectedCategory.trim().toLowerCase() === targetLower) {
      setSelectedCategory('All');
    }

    if (isSuperAdmin) {
      reassignedProducts.forEach((p) => void persistProductToFirestore(p));
      void persistSettingsToFirestore(settings, nextCats, nextProductsList);
    } else {
      writePendingLocalCategories(
        readPendingLocalCategories().filter((c) => c.trim().toLowerCase() !== targetLower)
      );
      if (reassignedProducts.length > 0) {
        const pending = readPendingLocalProducts();
        reassignedProducts.forEach((p) => {
          pending.upserts[p.id] = p;
        });
        writePendingLocalProducts(pending);
      }
      refreshPendingCounter();
    }

    if (reassignedProducts.length > 0) {
      return {
        success: true,
        message: `Category "${categoryName}" deleted! ${reassignedProducts.length} part(s) safely moved to "${resolvedTargetCategory}".`,
      };
    }
    return { success: true, message: `Category "${categoryName}" deleted successfully!` };
  };

  const updateStock = (id: string, delta: number, queueIfNonAdmin = true) => {
    if (isExecutive) return;
    const existing = productsRef.current.find((p) => p.id === id);
    if (!existing) return;
    const finalPart: SparePart = { ...existing, stock: Math.max(0, existing.stock + delta) };
    setProducts((prev) => prev.map((p) => (p.id === id ? finalPart : p)));
    if (isSuperAdmin) {
      void persistProductToFirestore(finalPart);
    } else if (queueIfNonAdmin) {
      const pending = readPendingLocalProducts();
      pending.upserts[finalPart.id] = finalPart;
      writePendingLocalProducts(pending);
      refreshPendingCounter();
    }
  };

  const addToCart = (part: SparePart, quantity = 1) => {
    setCart((prev) => {
      const existing = prev.find((item) => item.part.id === part.id);
      if (existing) {
        return prev.map((item) =>
          item.part.id === part.id ? { ...item, quantity: item.quantity + quantity } : item
        );
      }
      return [...prev, { part, quantity }];
    });
  };

  const removeFromCart = (partId: string) => {
    setCart((prev) => prev.filter((item) => item.part.id !== partId));
  };

  const updateCartQuantity = (partId: string, quantity: number) => {
    if (quantity <= 0) {
      removeFromCart(partId);
      return;
    }
    setCart((prev) => prev.map((item) => (item.part.id === partId ? { ...item, quantity } : item)));
  };

  const clearCart = () => setCart([]);

  const toggleWishlist = (partId: string) => {
    setWishlist((prev) => (prev.includes(partId) ? prev.filter((id) => id !== partId) : [...prev, partId]));
  };

  const scheduleOrderNotifications = (order: Order) => {
    window.setTimeout(() => {
      void (async () => {
        // Render backend (/api/notify-order & verify-payment) is the single source of truth
        // for EmailJS & SMS. Wait for backend response BEFORE deciding on browser EmailJS fallback
        // so customer and store owner never receive duplicate emails.
        let notifyResult = null;
        try {
          notifyResult = await triggerOrderSmsWebhook(order);
        } catch (err) {
          console.error('[OrderWebhook] Background notify dispatch failed:', err);
        }

        const alreadyMarkedInOrder = Boolean(
          order.notifications?.customerEmailSent && order.notifications?.ownerEmailSent
        );
        const handledByServerOrPreviousSend = Boolean(
          alreadyMarkedInOrder ||
            hasOrderEmailBeenSent(order.id) ||
            notifyResult?.emailSent === true ||
            notifyResult?.emailSkippedDuplicate === true
        );

        if (handledByServerOrPreviousSend) {
          if (order.id) {
            console.log(`[EmailJS] Skipped duplicate for ${order.id}`);
          }
          return;
        }

        // Only fall back to browser-side EmailJS if the server explicitly failed/timed out
        // and reported that confirmation email was NOT sent.
        try {
          await sendOrderConfirmationEmail(order, {
            skipCustomer: Boolean(
              order.notifications?.customerEmailSent || notifyResult?.customerEmailSent
            ),
            skipOwner: Boolean(
              order.notifications?.ownerEmailSent || notifyResult?.ownerEmailSent
            ),
          });
        } catch (err) {
          console.error('[OrderEmail] Background EmailJS fallback failed:', err);
        }
      })();
    }, 0);
  };

  const deductStockForCart = (effectiveCart: CartItem[]) => {
    if (effectiveCart.length === 0) return;
    const qtyByPartId = new Map<string, number>();
    effectiveCart.forEach((item) => {
      qtyByPartId.set(item.part.id, (qtyByPartId.get(item.part.id) || 0) + item.quantity);
    });
    setProducts((prev) =>
      prev.map((part) => {
        const deduct = qtyByPartId.get(part.id);
        if (!deduct) return part;
        const updatedPart = { ...part, stock: Math.max(0, part.stock - deduct) };
        if (isFirebaseAdmin) {
          void persistProductToFirestore(updatedPart);
        }
        return updatedPart;
      })
    );
  };

  /**
   * Step A (Pre-Save Draft Order): Saves a sanitized `Pending Payment` document
   * to Firestore `orders/{orderId}` and stores `sca_active_order_id` in safe storage
   * BEFORE opening Razorpay Checkout.
   */
  const createDraftOrder: StoreContextType['createDraftOrder'] = async ({
    orderId,
    customer,
    paymentMethod,
    shippingFeeOverride,
    discountOverride,
    cartOverride,
  }) => {
    const effectiveCart = Array.isArray(cartOverride) && cartOverride.length > 0 ? cartOverride : cart;
    const draftOrder = buildNewOrderRecord({
      cart: effectiveCart,
      customer,
      currentUser,
      settings,
      paymentMethod,
      shippingFeeOverride,
      discountOverride,
      orderIdOverride: orderId,
      isDraft: true,
    });

    // Store active order ID + snapshot in safeStorage for Step C mobile tab reload recovery
    saveActiveOrderId(draftOrder.id, draftOrder);

    const res = await createDraftOrderDoc(draftOrder, {
      firebaseUser,
      orderMetaMap: orderMetaRef.current,
    });
    if (res.synced) markSyncedNow();
    return { order: draftOrder, synced: res.synced };
  };

  /**
   * Step B (Confirm Draft Order on Payment): Updates the pre-saved Firestore draft
   * document via `updateDoc` (with automatic `setDoc` fallback), clears `sca_active_order_id`
   * and cart immediately, and fires EmailJS + Make.com SMS asynchronously in background.
   */
  const confirmDraftOrderPayment: StoreContextType['confirmDraftOrderPayment'] = async ({
    orderId,
    razorpayPaymentId,
    customer,
    paymentMethod,
    shippingFeeOverride,
    discountOverride,
    cartOverride,
    transactionRef,
  }) => {
    const cleanPaymentId = razorpayPaymentId.trim();
    const cleanOrderId = orderId.trim();

    if (cleanPaymentId) {
      const mappedOrderId = getCompletedOrderIdForPayment(cleanPaymentId);
      const existingOrder =
        ordersRef.current.find(
          (o) =>
            (o.razorpayPaymentId || '').trim() === cleanPaymentId ||
            (o.razorpay_payment_id || '').trim() === cleanPaymentId
        ) ||
        (mappedOrderId ? ordersRef.current.find((o) => o.id === mappedOrderId) : undefined);

      if (
        existingOrder &&
        (existingOrder.status === 'Confirmed' ||
          existingOrder.paymentStatus === 'paid' ||
          existingOrder.paymentStatus === 'Paid' ||
          existingOrder.paymentStatus === 'Partial Paid')
      ) {
        clearActiveOrderId();
        clearPendingRazorpayCheckout();
        clearCart();
        // Safe to call: Render backend deduplicates via in-flight lock, memory map, and Firestore notifications
        scheduleOrderNotifications(existingOrder);
        return { order: existingOrder, synced: true };
      }
    }

    const effectiveCart = Array.isArray(cartOverride) && cartOverride.length > 0 ? cartOverride : cart;
    const confirmedOrder = buildNewOrderRecord({
      cart: effectiveCart,
      customer,
      currentUser,
      settings,
      paymentMethod,
      transactionRef,
      shippingFeeOverride,
      discountOverride,
      razorpayPaymentId: cleanPaymentId,
      orderIdOverride: cleanOrderId || undefined,
      isDraft: false,
    });

    // Immediately clear active order lock, pending checkout, and cart, and commit local state
    if (cleanPaymentId) {
      recordCompletedRazorpayPayment(cleanPaymentId, confirmedOrder.id);
    }
    clearActiveOrderId();
    clearPendingRazorpayCheckout();
    clearCart();
    deductStockForCart(effectiveCart);

    // Upsert checkout buyer into customerAccounts directory
    const custEmail = (customer.email || '').trim().toLowerCase();
    const custPhone = (customer.phone || '').trim();
    const custName = (customer.fullName || '').trim() || (custEmail ? custEmail.split('@')[0] : 'Checkout Buyer');
    const customerAccountId = currentUser?.id || `CUST-${custEmail || custPhone || Date.now()}`;
    setCustomerAccounts((prev) => {
      const idx = prev.findIndex(
        (a) =>
          a.id === customerAccountId ||
          (custEmail && a.email.toLowerCase() === custEmail) ||
          (custPhone && a.phone === custPhone)
      );
      if (idx !== -1) {
        const existing = prev[idx];
        const updated: CustomerAccount = {
          ...existing,
          name: existing.name && existing.name !== 'Customer' ? existing.name : custName,
          phone: custPhone || existing.phone,
          email: custEmail || existing.email,
          address: customer.street || existing.address,
          city: customer.city || existing.city,
          state: customer.state || existing.state,
          pincode: customer.pincode || existing.pincode,
        };
        const next = [...prev];
        next[idx] = updated;
        try {
          safeLocalSet('sahaj_customer_accounts', JSON.stringify(stripLargeBase64ForStorage(next)));
        } catch { /* ignore */ }
        return next;
      }
      const next: CustomerAccount[] = [
        {
          id: customerAccountId,
          password: '',
          name: custName,
          email: custEmail,
          phone: custPhone,
          address: customer.street,
          city: customer.city,
          state: customer.state,
          pincode: customer.pincode,
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ];
      try {
        safeLocalSet('sahaj_customer_accounts', JSON.stringify(stripLargeBase64ForStorage(next)));
      } catch { /* ignore */ }
      return next;
    });

    setOrders((prev) => {
      const next = [confirmedOrder, ...prev.filter((o) => o.id !== confirmedOrder.id)];
      try {
        safeLocalSet('sahaj_moto_orders', JSON.stringify(stripLargeBase64ForStorage(next)));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });

    // Update existing Firestore draft via updateDoc (or setDoc fallback if Step A failed)
    const syncRes = await confirmDraftOrderDoc(confirmedOrder, {
      razorpayPaymentId: cleanPaymentId,
      firebaseUser,
      orderMetaMap: orderMetaRef.current,
    });
    refreshPendingCounter();
    if (syncRes.synced) markSyncedNow();

    // Trigger EmailJS and Make.com SMS webhook asynchronously AFTER confirmation UI renders
    scheduleOrderNotifications(confirmedOrder);

    return { order: confirmedOrder, synced: syncRes.synced };
  };

  /**
   * Step C (Mobile Tab Reload Recovery): Fetches an order by ID from Firestore,
   * gracefully falling back to local order cache or saved active order snapshot.
   */
  const fetchOrderById: StoreContextType['fetchOrderById'] = async (orderId: string) => {
    const cleanId = orderId.trim();
    if (!cleanId) return null;

    const remote = await fetchOrderByIdDoc(cleanId);
    if (remote) return remote;

    const fromOrders = ordersRef.current.find((o) => o.id === cleanId);
    if (fromOrders) return fromOrders;

    const snapshot = getActiveOrderSnapshot();
    if (snapshot && snapshot.id === cleanId) return snapshot;

    return null;
  };

  const placeOrder = (
    customer: ShippingAddress,
    paymentMethod: Order['paymentMethod'],
    transactionRef?: string,
    shippingFeeOverride?: number,
    discountOverride?: number,
    razorpayPaymentId?: string,
    cartOverride?: CartItem[],
    orderIdOverride?: string
  ): Order => {
    const cleanPaymentId = razorpayPaymentId?.trim() || '';
    const cleanOrderIdOverride = orderIdOverride?.trim() || undefined;

    // Idempotency guard: if this Razorpay payment ID already produced an order, return it immediately
    if (cleanPaymentId) {
      const mappedOrderId = getCompletedOrderIdForPayment(cleanPaymentId);
      const existingOrder =
        ordersRef.current.find(
          (o) =>
            (o.razorpayPaymentId || '').trim() === cleanPaymentId ||
            (o.razorpay_payment_id || '').trim() === cleanPaymentId
        ) ||
        (mappedOrderId ? ordersRef.current.find((o) => o.id === mappedOrderId) : undefined);
      if (existingOrder) {
        clearActiveOrderId();
        clearPendingRazorpayCheckout();
        clearCart();
        return existingOrder;
      }
    }

    const effectiveCart = Array.isArray(cartOverride) && cartOverride.length > 0 ? cartOverride : cart;

    const newOrder = buildNewOrderRecord({
      cart: effectiveCart,
      customer,
      currentUser,
      settings,
      paymentMethod,
      transactionRef,
      shippingFeeOverride,
      discountOverride,
      razorpayPaymentId: cleanPaymentId || undefined,
      orderIdOverride: cleanOrderIdOverride,
      isDraft: false,
    });

    deductStockForCart(effectiveCart);

    // Upsert customer into customerAccounts directory
    const custEmail = (customer.email || '').trim().toLowerCase();
    const custPhone = (customer.phone || '').trim();
    const custName = (customer.fullName || '').trim() || (custEmail ? custEmail.split('@')[0] : 'Checkout Buyer');
    const customerAccountId = currentUser?.id || `CUST-${custEmail || custPhone || Date.now()}`;
    setCustomerAccounts((prev) => {
      const idx = prev.findIndex((a) => a.id === customerAccountId || (custEmail && a.email.toLowerCase() === custEmail) || (custPhone && a.phone === custPhone));
      if (idx !== -1) {
        const existing = prev[idx];
        const updated: CustomerAccount = {
          ...existing,
          name: existing.name && existing.name !== 'Customer' ? existing.name : custName,
          phone: custPhone || existing.phone,
          email: custEmail || existing.email,
          address: customer.street || existing.address,
          city: customer.city || existing.city,
          state: customer.state || existing.state,
          pincode: customer.pincode || existing.pincode,
        };
        const next = [...prev];
        next[idx] = updated;
        try {
          safeLocalSet('sahaj_customer_accounts', JSON.stringify(stripLargeBase64ForStorage(next)));
        } catch { /* ignore */ }
        return next;
      }
      const next: CustomerAccount[] = [
        {
          id: customerAccountId,
          password: '',
          name: custName,
          email: custEmail,
          phone: custPhone,
          address: customer.street,
          city: customer.city,
          state: customer.state,
          pincode: customer.pincode,
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ];
      try {
        safeLocalSet('sahaj_customer_accounts', JSON.stringify(stripLargeBase64ForStorage(next)));
      } catch { /* ignore */ }
      return next;
    });

    // Immediately update orders state and persist synchronously to safeStorage
    setOrders((prev) => {
      const next = [newOrder, ...prev.filter((o) => o.id !== newOrder.id)];
      try {
        safeLocalSet('sahaj_moto_orders', JSON.stringify(stripLargeBase64ForStorage(next)));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });

    if (cleanPaymentId) {
      recordCompletedRazorpayPayment(cleanPaymentId, newOrder.id);
    }
    clearActiveOrderId();
    clearPendingRazorpayCheckout();
    clearCart();

    // Immediately write the order to Firestore 'orders' collection (non-throwing with offline retry queue)
    void persistOrderToFirestore(newOrder, true);

    // Defer EmailJS & Make.com SMS webhook until AFTER the Order Successful screen has painted
    scheduleOrderNotifications(newOrder);

    return newOrder;
  };

  const updateOrderStatus = (
    orderId: string,
    status: Order['orderStatus'],
    courierName?: string,
    trackingNumber?: string
  ) => {
    if (isExecutive) return;
    const existing = ordersRef.current.find((o) => o.id === orderId);
    if (!existing) return;
    const updatedOrder = buildUpdatedOrderStatusRecord(existing, status, courierName, trackingNumber);
    setOrders((prev) => prev.map((o) => (o.id === orderId ? updatedOrder : o)));
    void persistOrderToFirestore(updatedOrder);
  };

  const updatePaymentStatus = (orderId: string, status: Order['paymentStatus']) => {
    if (isExecutive) return;
    const existing = ordersRef.current.find((o) => o.id === orderId);
    if (!existing) return;
    const updatedOrder: Order = { ...existing, paymentStatus: status };
    setOrders((prev) => prev.map((o) => (o.id === orderId ? updatedOrder : o)));
    void persistOrderToFirestore(updatedOrder);
  };

  const editOrder = (orderId: string, updatedFields: Partial<Order>) => {
    if (isExecutive) return;
    const existing = ordersRef.current.find((o) => o.id === orderId);
    if (!existing) return;
    const merged: Order = {
      ...existing,
      ...updatedFields,
      customer: updatedFields.customer ? { ...existing.customer, ...updatedFields.customer } : existing.customer,
    };
    setOrders((prev) => prev.map((o) => (o.id === orderId ? merged : o)));
    void persistOrderToFirestore(merged);
  };

  const findMatchingOrderSiblings = (allOrders: Order[], targetOrderId: string): Order[] => {
    const cleanTarget = targetOrderId.trim();
    const baseTarget = cleanTarget.replace(/-RZP$/, '');
    const direct = allOrders.find((o) => o.id === cleanTarget);
    const directPid = (direct?.razorpayPaymentId || direct?.razorpay_payment_id || '').trim();
    return allOrders.filter((o) => {
      if (o.id === cleanTarget) return true;
      if (o.id.trim().replace(/-RZP$/, '') === baseTarget) return true;
      if (directPid.length >= 4) {
        const oPid = (o.razorpayPaymentId || o.razorpay_payment_id || '').trim();
        if (oPid === directPid) return true;
      }
      return false;
    });
  };

  // Persistent Soft Delete -> Moves order (& any -RZP duplicate) to Recycle Bin with rollback if Firestore rejects
  const deleteOrder = async (orderId: string): Promise<{ ok: boolean; error?: string }> => {
    if (isExecutive) {
      return { ok: false, error: 'Executive accounts cannot delete orders.' };
    }
    const previousOrders = ordersRef.current;
    const previousPending = readPendingLocalOrders();
    const siblings = findMatchingOrderSiblings(previousOrders, orderId);
    const siblingIds = Array.from(new Set([orderId, ...siblings.map((o) => o.id)]));
    const siblingIdSet = new Set(siblingIds);
    const deletedAtIso = new Date().toISOString();

    setOrders((prev) => {
      const next = prev.map((o) =>
        siblingIdSet.has(o.id) ? { ...o, isDeleted: true, deletedAt: deletedAtIso } : o
      );
      try {
        safeLocalSet('sahaj_moto_orders', JSON.stringify(stripLargeBase64ForStorage(next)));
      } catch {
        // ignore
      }
      return next;
    });
    const pendingOrders = { ...previousPending };
    let pendingChanged = false;
    siblingIds.forEach((id) => {
      if (pendingOrders[id]) {
        pendingOrders[id] = {
          ...pendingOrders[id],
          isDeleted: true,
          deletedAt: deletedAtIso,
        };
        pendingChanged = true;
      }
    });
    if (pendingChanged) {
      writePendingLocalOrders(pendingOrders);
      refreshPendingCounter();
    }

    const results = await Promise.all(
      siblingIds.map((id) => softDeleteOrderDoc(id, isFirebaseAdmin, orderMetaRef.current))
    );
    const firstFailure = results.find((r) => !r.ok);
    if (firstFailure) {
      setOrders(previousOrders);
      try {
        safeLocalSet('sahaj_moto_orders', JSON.stringify(stripLargeBase64ForStorage(previousOrders)));
      } catch {
        // ignore
      }
      if (pendingChanged) {
        writePendingLocalOrders(previousPending);
        refreshPendingCounter();
      }
      return {
        ok: false,
        error: firstFailure.error || 'Could not move order to Recycle Bin in Firestore.',
      };
    }

    markSyncedNow();
    void syncSnapshotWithRbacServer();
    return { ok: true };
  };

  // Restore order (& any -RZP duplicate) from Recycle Bin -> Back to Active Orders with rollback if Firestore rejects
  const restoreOrder = async (orderId: string): Promise<{ ok: boolean; error?: string }> => {
    if (isExecutive) {
      return { ok: false, error: 'Executive accounts cannot restore orders.' };
    }
    const previousOrders = ordersRef.current;
    const previousPending = readPendingLocalOrders();
    const siblings = findMatchingOrderSiblings(previousOrders, orderId);
    const siblingIds = Array.from(new Set([orderId, ...siblings.map((o) => o.id)]));
    const siblingIdSet = new Set(siblingIds);

    setOrders((prev) => {
      const next = prev.map((o) =>
        siblingIdSet.has(o.id) ? { ...o, isDeleted: false, deletedAt: undefined } : o
      );
      try {
        safeLocalSet('sahaj_moto_orders', JSON.stringify(stripLargeBase64ForStorage(next)));
      } catch {
        // ignore
      }
      return next;
    });
    const pendingOrders = { ...previousPending };
    let pendingChanged = false;
    siblingIds.forEach((id) => {
      if (pendingOrders[id]) {
        pendingOrders[id] = {
          ...pendingOrders[id],
          isDeleted: false,
          deletedAt: undefined,
        };
        pendingChanged = true;
      }
    });
    if (pendingChanged) {
      writePendingLocalOrders(pendingOrders);
      refreshPendingCounter();
    }

    const results = await Promise.all(
      siblingIds.map((id) => restoreOrderDoc(id, isFirebaseAdmin))
    );
    const firstFailure = results.find((r) => !r.ok);
    if (firstFailure) {
      setOrders(previousOrders);
      try {
        safeLocalSet('sahaj_moto_orders', JSON.stringify(stripLargeBase64ForStorage(previousOrders)));
      } catch {
        // ignore
      }
      if (pendingChanged) {
        writePendingLocalOrders(previousPending);
        refreshPendingCounter();
      }
      return {
        ok: false,
        error: firstFailure.error || 'Could not restore order in Firestore.',
      };
    }

    markSyncedNow();
    void syncSnapshotWithRbacServer();
    return { ok: true };
  };

  // Permanently delete order (& any -RZP duplicate) from Recycle Bin (removes Firestore docs + saves tombstones)
  const permanentlyDeleteOrder = async (
    orderId: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (isExecutive) {
      return { ok: false, error: 'Executive accounts cannot permanently delete orders.' };
    }
    const previousOrders = ordersRef.current;
    const siblings = findMatchingOrderSiblings(previousOrders, orderId);
    const primaryOrder = previousOrders.find((o) => o.id === orderId);
    const targetMap = new Map<string, string | undefined>();
    targetMap.set(orderId, primaryOrder?.razorpayPaymentId || primaryOrder?.razorpay_payment_id);
    siblings.forEach((o) => {
      targetMap.set(o.id, o.razorpayPaymentId || o.razorpay_payment_id);
    });
    const entries = Array.from(targetMap.entries()).map(([id, pid]) => ({ id, pid }));

    const results = await Promise.all(
      entries.map(({ id, pid }) =>
        permanentlyDeleteOrderDoc(id, pid, isFirebaseAdmin, orderMetaRef.current)
      )
    );
    const firstFailure = results.find((r) => !r.ok);
    if (firstFailure) {
      return {
        ok: false,
        error: firstFailure.error || 'Could not permanently delete order from Firestore.',
      };
    }

    recordDeletedOrderTombstones(
      entries.map(({ id, pid }) => ({ id, razorpayPaymentId: pid }))
    );
    const removedSet = new Set(entries.map((e) => e.id));
    const removedBaseSet = new Set(entries.map((e) => e.id.trim().replace(/-RZP$/, '')));
    const removedPidSet = new Set(
      entries.map((e) => (e.pid || '').trim()).filter((pid) => pid.length >= 4)
    );
    setOrders((prev) => {
      const next = prev.filter((o) => {
        const pid = (o.razorpayPaymentId || o.razorpay_payment_id || '').trim();
        return (
          !removedSet.has(o.id) &&
          !removedBaseSet.has(o.id.trim().replace(/-RZP$/, '')) &&
          !(pid.length >= 4 && removedPidSet.has(pid))
        );
      });
      try {
        safeLocalSet('sahaj_moto_orders', JSON.stringify(stripLargeBase64ForStorage(next)));
      } catch {
        // ignore
      }
      return next;
    });
    const pendingOrders = readPendingLocalOrders();
    let changedPending = false;
    Object.entries(pendingOrders).forEach(([key, ord]) => {
      const pid = (ord.razorpayPaymentId || ord.razorpay_payment_id || '').trim();
      const baseId = ord.id.trim().replace(/-RZP$/, '');
      if (
        removedSet.has(key) ||
        removedSet.has(ord.id) ||
        removedBaseSet.has(baseId) ||
        (pid.length >= 4 && removedPidSet.has(pid))
      ) {
        delete pendingOrders[key];
        changedPending = true;
      }
    });
    if (changedPending) {
      writePendingLocalOrders(pendingOrders);
      refreshPendingCounter();
    }

    markSyncedNow();
    void syncSnapshotWithRbacServer();
    return { ok: true };
  };

  // Permanently delete ALL orders currently in Recycle Bin (& any -RZP duplicates)
  const emptyRecycleBin = async (): Promise<{
    deletedCount: number;
    failedCount?: number;
    error?: string;
  }> => {
    if (isExecutive) {
      return { deletedCount: 0, error: 'Executive accounts cannot empty Recycle Bin.' };
    }
    const previousOrders = ordersRef.current;
    const trash = previousOrders.filter((o) => o.isDeleted === true);
    if (trash.length === 0) return { deletedCount: 0 };

    const targetMap = new Map<string, string | undefined>();
    trash.forEach((o) => {
      const sibs = findMatchingOrderSiblings(previousOrders, o.id);
      targetMap.set(o.id, o.razorpayPaymentId || o.razorpay_payment_id);
      sibs.forEach((s) => {
        targetMap.set(s.id, s.razorpayPaymentId || s.razorpay_payment_id);
      });
    });

    const entries = Array.from(targetMap.entries()).map(([id, pid]) => ({ id, pid }));
    const results = await Promise.all(
      entries.map(({ id, pid }) =>
        permanentlyDeleteOrderDoc(id, pid, isFirebaseAdmin, orderMetaRef.current)
      )
    );

    const succeededEntries = entries.filter((_, idx) => results[idx].ok);
    const failedResults = results.filter((r) => !r.ok);
    if (succeededEntries.length > 0) {
      recordDeletedOrderTombstones(
        succeededEntries.map(({ id, pid }) => ({ id, razorpayPaymentId: pid }))
      );
      const removedSet = new Set(succeededEntries.map((e) => e.id));
      setOrders((prev) => {
        const next = prev.filter((o) => !removedSet.has(o.id));
        try {
          safeLocalSet('sahaj_moto_orders', JSON.stringify(stripLargeBase64ForStorage(next)));
        } catch {
          // ignore
        }
        return next;
      });
      const pendingOrders = readPendingLocalOrders();
      let changedPending = false;
      removedSet.forEach((id) => {
        if (pendingOrders[id]) {
          delete pendingOrders[id];
          changedPending = true;
        }
      });
      if (changedPending) {
        writePendingLocalOrders(pendingOrders);
        refreshPendingCounter();
      }
      markSyncedNow();
      void syncSnapshotWithRbacServer();
    }

    const succeededSet = new Set(succeededEntries.map((e) => e.id));
    const trashDeletedCount = trash.filter((o) => succeededSet.has(o.id)).length;
    return {
      deletedCount: trashDeletedCount,
      failedCount: failedResults.length,
      error: failedResults[0]?.error,
    };
  };

  const bulkDeleteProducts = (productIds: string[]) => {
    if (isExecutive || !productIds || productIds.length === 0) return;
    const idSet = new Set(productIds);
    setProducts((prev) => prev.filter((p) => !idSet.has(p.id)));
    if (isSuperAdmin) {
      productIds.forEach((id) => {
        removeFromCart(id);
        void deleteProductFromFirestore(id);
      });
    } else {
      const pending = readPendingLocalProducts();
      productIds.forEach((id) => {
        removeFromCart(id);
        delete pending.upserts[id];
        if (!pending.deletes.includes(id)) pending.deletes.push(id);
      });
      writePendingLocalProducts(pending);
      refreshPendingCounter();
    }
  };

  const updateSettings = (newSettings: Partial<StoreSettings>) => {
    if (isExecutive) return;
    const merged = { ...settings, ...newSettings };
    setSettings(merged);
    void persistSettingsToFirestore(merged, effectiveCategories);
  };

  const saveCategoryDisplayOrder = async (
    priorityOrder: string[],
    homePriorityCategories: string[]
  ): Promise<boolean> => {
    if (isExecutive) return false;
    const cleanOrder = Array.from(
      new Set(priorityOrder.map((c) => c.trim()).filter(Boolean))
    ).slice(0, 50);
    const cleanHome = Array.from(
      new Set(homePriorityCategories.map((c) => c.trim()).filter(Boolean))
    ).slice(0, 50);

    const mergedSettings: StoreSettings = {
      ...settings,
      categoryPriorityOrder: cleanOrder,
      homePriorityCategories: cleanHome,
    };
    const nextCats = mergeCategoriesWithProducts(
      cleanOrder.length > 0 ? cleanOrder : effectiveCategories,
      products,
      readPendingLocalCategories()
    );
    setSettings(mergedSettings);
    setCategories(nextCats);
    return persistSettingsToFirestore(mergedSettings, nextCats);
  };

  const updateFshipApiSignature = (signature: string) => {
    if (isExecutive) return;
    const clean = signature.trim();
    setFshipApiSignature(clean);
    saveLocalFshipSignature(clean);
    if (isSuperAdmin) {
      void persistFshipSecretsDoc(clean, isSuperAdmin).then((ok) => {
        if (ok) markSyncedNow();
      });
    }
  };

  const addTeamMember = (memberInput: Omit<TeamMember, 'id' | 'createdAt' | 'order'>): TeamMember => {
    if (isExecutive) {
      return {
        ...memberInput,
        id: '',
        order: 0,
        createdAt: new Date().toISOString(),
      };
    }
    const maxOrder = teamMembers.reduce((max, m) => Math.max(max, m.order ?? 0), -1);
    const newMember: TeamMember = {
      ...memberInput,
      id: `team-${Date.now()}`,
      order: maxOrder + 1,
      createdAt: new Date().toISOString(),
    };
    const next = sortTeamMembers([...teamMembers, newMember]);
    setTeamMembers(next);
    saveLocalTeamMembers(next);
    if (isSuperAdmin) {
      next.forEach((m) => {
        if (m.id === newMember.id || !teamCreatedAtRef.current.has(m.id)) {
          void persistTeamMemberDoc(m, isSuperAdmin, teamCreatedAtRef.current);
        }
      });
    }
    return newMember;
  };

  const updateTeamMember = (id: string, updates: Partial<TeamMember>) => {
    if (isExecutive) return;
    const existing = teamMembers.find((m) => m.id === id);
    if (!existing) return;
    const updated: TeamMember = { ...existing, ...updates, id };
    const next = sortTeamMembers(teamMembers.map((m) => (m.id === id ? updated : m)));
    setTeamMembers(next);
    saveLocalTeamMembers(next);
    if (isSuperAdmin) {
      void persistTeamMemberDoc(updated, isSuperAdmin, teamCreatedAtRef.current);
    }
  };

  const deleteTeamMember = (id: string) => {
    if (isExecutive) return;
    const next = teamMembers.filter((m) => m.id !== id);
    setTeamMembers(next);
    saveLocalTeamMembers(next);
    if (isSuperAdmin) {
      void deleteTeamMemberDoc(id, isSuperAdmin, teamCreatedAtRef.current);
    }
  };

  const reorderTeamMember = (id: string, direction: 'up' | 'down') => {
    if (isExecutive) return;
    const ordered = sortTeamMembers(teamMembers);
    const idx = ordered.findIndex((m) => m.id === id);
    if (idx === -1) return;
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= ordered.length) return;
    const copy = [...ordered];
    const tmp = copy[idx];
    copy[idx] = copy[swapIdx];
    copy[swapIdx] = tmp;
    const normalized = copy.map((m, i) => ({ ...m, order: i }));
    setTeamMembers(normalized);
    saveLocalTeamMembers(normalized);
    if (isSuperAdmin) {
      normalized.forEach((m) => {
        void persistTeamMemberDoc(m, isSuperAdmin, teamCreatedAtRef.current);
      });
    }
  };

  const addBlogPost = (
    postInput: Omit<BlogPost, 'id' | 'createdAt' | 'slug'> & { slug?: string }
  ): BlogPost => {
    if (isExecutive) {
      return {
        ...postInput,
        id: '',
        slug: '',
        createdAt: new Date().toISOString(),
      };
    }
    const slug =
      (postInput.slug || postInput.title || 'auto-care-guide')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 140) || `blog-${Date.now()}`;
    const newPost: BlogPost = {
      ...postInput,
      id: `blog-${Date.now()}`,
      slug,
      publishedDate: postInput.publishedDate || new Date().toISOString().slice(0, 10),
      createdAt: new Date().toISOString(),
    };
    const next = sortBlogPosts([newPost, ...blogs]);
    setBlogs(next);
    saveLocalBlogPosts(next);
    if (isSuperAdmin) {
      next.forEach((p) => {
        if (p.id === newPost.id || !blogCreatedAtRef.current.has(p.id)) {
          void persistBlogPostDoc(p, isSuperAdmin, blogCreatedAtRef.current);
        }
      });
    }
    return newPost;
  };

  const updateBlogPost = (id: string, updates: Partial<BlogPost>) => {
    if (isExecutive) return;
    const existing = blogs.find((p) => p.id === id);
    if (!existing) return;
    const updated: BlogPost = { ...existing, ...updates, id };
    const next = sortBlogPosts(blogs.map((p) => (p.id === id ? updated : p)));
    setBlogs(next);
    saveLocalBlogPosts(next);
    if (isSuperAdmin) {
      void persistBlogPostDoc(updated, isSuperAdmin, blogCreatedAtRef.current);
    }
  };

  const deleteBlogPost = (id: string) => {
    if (isExecutive) return;
    const next = blogs.filter((p) => p.id !== id);
    setBlogs(next);
    saveLocalBlogPosts(next);
    if (isSuperAdmin) {
      void deleteBlogPostDoc(id, isSuperAdmin, blogCreatedAtRef.current);
    }
  };

  // ============================================================================
  // Walk-In / Physical Shop Counter Sales Operations
  // ============================================================================
  const addWalkInSale = (
    saleInput: Omit<WalkInSale, 'id' | 'createdAt'>,
    deductStock = true
  ): WalkInSale => {
    const randomSix = Math.floor(100000 + Math.random() * 900000);
    const createdByLabel =
      isExecutive && staffSession
        ? `${staffSession.staff.name} (${staffSession.staff.email})`
        : isSuperAdmin
          ? `Super Admin (${SUPER_ADMIN_EMAIL})`
          : undefined;
    const createdByEmailValue =
      isExecutive && staffSession
        ? staffSession.staff.email
        : isSuperAdmin
          ? SUPER_ADMIN_EMAIL
          : undefined;

    const newSale: WalkInSale = {
      ...saleInput,
      id: `SCA-SHOP-${randomSix}`,
      deductedStock: deductStock,
      createdAt: new Date().toISOString(),
      ...(createdByLabel ? { createdBy: createdByLabel } : {}),
      ...(createdByEmailValue ? { createdByEmail: createdByEmailValue } : {}),
    };

    if (isExecutive && staffSession) {
      setExecutiveWorkspace((prev) =>
        prev ? { ...prev, walkInSales: sortWalkInSales([newSale, ...prev.walkInSales]) } : prev
      );
      void syncExecutiveEntryToServer(
        'walkin_sale',
        newSale as unknown as Record<string, unknown>,
        newSale.id
      );
      return newSale;
    }

    const next = sortWalkInSales([newSale, ...walkInSalesRef.current]);
    setWalkInSales(next);
    saveLocalWalkInSales(next);

    if (deductStock) {
      newSale.items.forEach((item) => {
        if (item.productId) {
          updateStock(item.productId, -item.quantity);
        }
      });
    }

    if (isSuperAdmin) {
      void persistWalkInSaleDoc(newSale, isSuperAdmin, walkInCreatedAtRef.current).then(
        (ok) => {
          if (ok) markSyncedNow();
        }
      );
    }
    return newSale;
  };

  const updateWalkInSale = (id: string, updates: Partial<WalkInSale>) => {
    if (isExecutive) return;
    const existing = walkInSalesRef.current.find((s) => s.id === id);
    if (!existing) return;
    const updated: WalkInSale = { ...existing, ...updates, id };
    const next = sortWalkInSales(walkInSalesRef.current.map((s) => (s.id === id ? updated : s)));
    setWalkInSales(next);
    saveLocalWalkInSales(next);
    if (isSuperAdmin) {
      void persistWalkInSaleDoc(updated, isSuperAdmin, walkInCreatedAtRef.current).then(
        (ok) => {
          if (ok) markSyncedNow();
        }
      );
    }
  };

  const deleteWalkInSale = (id: string) => {
    if (isExecutive) return;
    const next = walkInSalesRef.current.filter((s) => s.id !== id);
    setWalkInSales(next);
    saveLocalWalkInSales(next);
    if (isSuperAdmin) {
      void deleteWalkInSaleDoc(id, isSuperAdmin, walkInCreatedAtRef.current).then((ok) => {
        if (ok) markSyncedNow();
      });
    }
  };

  // ============================================================================
  // Admin Customers Directory Management (Add / Edit / Delete + Firestore Sync)
  // ============================================================================
  const addCustomerDirectoryEntry = (
    input: Omit<CustomerAccount, 'id' | 'password' | 'createdAt'>
  ): CustomerAccount => {
    const cleanEmail = (input.email || '').trim().toLowerCase();
    const cleanPhone = (input.phone || '').trim();
    const phoneDigits = cleanPhone.replace(/\D/g, '').slice(-10);
    const createdByLabel =
      isExecutive && staffSession
        ? `${staffSession.staff.name} (${staffSession.staff.email})`
        : isSuperAdmin
          ? `Super Admin (${SUPER_ADMIN_EMAIL})`
          : undefined;
    const createdByEmailValue =
      isExecutive && staffSession
        ? staffSession.staff.email
        : isSuperAdmin
          ? SUPER_ADMIN_EMAIL
          : undefined;

    if (isExecutive && staffSession) {
      const execAccount: CustomerAccount = {
        id: `cust-${Date.now()}`,
        name: (input.name || 'Customer').trim() || 'Customer',
        email: cleanEmail,
        phone: cleanPhone,
        address: (input.address || '').trim(),
        city: (input.city || '').trim(),
        state: (input.state || '').trim(),
        pincode: (input.pincode || '').replace(/\D/g, '').slice(0, 6),
        bikeModel: (input.bikeModel || '').trim(),
        notes: input.notes?.trim() || undefined,
        password: '',
        deleted: false,
        createdAt: new Date().toISOString(),
        ...(createdByLabel ? { createdBy: createdByLabel } : {}),
        ...(createdByEmailValue ? { createdByEmail: createdByEmailValue } : {}),
      };
      setExecutiveWorkspace((prev) =>
        prev ? { ...prev, customerAccounts: [execAccount, ...prev.customerAccounts] } : prev
      );
      void syncExecutiveEntryToServer(
        'customer',
        execAccount as unknown as Record<string, unknown>,
        execAccount.id
      );
      return execAccount;
    }

    // If an old deleted tombstone matches this email/phone, reuse & reactivate it
    const existingTombstone = customerAccountsRef.current.find((a) => {
      if (!a.deleted) return false;
      const eMatch = cleanEmail && a.email.trim().toLowerCase() === cleanEmail;
      const pMatch = phoneDigits && (a.phone || '').replace(/\D/g, '').slice(-10) === phoneDigits;
      return Boolean(eMatch || pMatch);
    });

    const newAccount: CustomerAccount = {
      id: existingTombstone?.id || `cust-${Date.now()}`,
      name: (input.name || 'Customer').trim() || 'Customer',
      email: cleanEmail,
      phone: cleanPhone,
      address: (input.address || '').trim(),
      city: (input.city || '').trim(),
      state: (input.state || '').trim(),
      pincode: (input.pincode || '').replace(/\D/g, '').slice(0, 6),
      bikeModel: (input.bikeModel || '').trim(),
      notes: input.notes?.trim() || undefined,
      password: existingTombstone?.password || '',
      deleted: false,
      createdAt: existingTombstone?.createdAt || new Date().toISOString(),
      ...(createdByLabel ? { createdBy: createdByLabel } : {}),
      ...(createdByEmailValue ? { createdByEmail: createdByEmailValue } : {}),
    };

    setCustomerAccounts((prev) => {
      if (existingTombstone) {
        return prev.map((a) => (a.id === existingTombstone.id ? newAccount : a));
      }
      return [newAccount, ...prev];
    });

    if (isSuperAdmin) {
      void persistCustomerProfileDoc(newAccount, isSuperAdmin, customerCreatedAtRef.current).then(
        (ok) => {
          if (ok) markSyncedNow();
        }
      );
    }

    return newAccount;
  };

  const updateCustomerDirectoryEntry = (
    accountId: string | null,
    updates: Partial<CustomerAccount>,
    options?: {
      syncOrders?: boolean;
      matchEmail?: string;
      matchPhone?: string;
      orderIds?: string[];
    }
  ): CustomerAccount => {
    if (isExecutive) {
      return {
        id: accountId || '',
        name: updates.name || '',
        email: '',
        phone: '',
        password: '',
        createdAt: new Date().toISOString(),
      };
    }
    const matchEmail = (options?.matchEmail || '').trim().toLowerCase();
    const matchPhoneDigits = (options?.matchPhone || '').replace(/\D/g, '').slice(-10);

    const existing =
      (accountId && customerAccountsRef.current.find((a) => a.id === accountId)) ||
      customerAccountsRef.current.find((a) => {
        const eMatch = matchEmail && a.email.trim().toLowerCase() === matchEmail;
        const pMatch =
          matchPhoneDigits && (a.phone || '').replace(/\D/g, '').slice(-10) === matchPhoneDigits;
        return Boolean(eMatch || pMatch);
      });

    const merged: CustomerAccount = {
      id: existing?.id || accountId || `cust-${Date.now()}`,
      name: (updates.name ?? existing?.name ?? 'Customer').trim() || 'Customer',
      email: (updates.email ?? existing?.email ?? '').trim().toLowerCase(),
      phone: (updates.phone ?? existing?.phone ?? '').trim(),
      address: (updates.address ?? existing?.address ?? '').trim(),
      city: (updates.city ?? existing?.city ?? '').trim(),
      state: (updates.state ?? existing?.state ?? '').trim(),
      pincode: (updates.pincode ?? existing?.pincode ?? '').replace(/\D/g, '').slice(0, 6),
      bikeModel: (updates.bikeModel ?? existing?.bikeModel ?? '').trim(),
      notes:
        updates.notes !== undefined
          ? updates.notes.trim() || undefined
          : existing?.notes,
      password: existing?.password || '',
      deleted: false,
      createdAt: existing?.createdAt || new Date().toISOString(),
    };

    setCustomerAccounts((prev) => {
      if (prev.some((a) => a.id === merged.id)) {
        return prev.map((a) => (a.id === merged.id ? merged : a));
      }
      return [merged, ...prev];
    });

    if (isSuperAdmin) {
      void persistCustomerProfileDoc(merged, isSuperAdmin, customerCreatedAtRef.current).then(
        (ok) => {
          if (ok) markSyncedNow();
        }
      );
    }

    if (options?.syncOrders) {
      const targetOrderIds = new Set(options.orderIds || []);
      const matchingOrders = ordersRef.current.filter((ord) => {
        if (targetOrderIds.size > 0 && targetOrderIds.has(ord.id)) return true;
        const ordEmail = (ord.customer.email || '').trim().toLowerCase();
        const ordPhone = (ord.customer.phone || '').replace(/\D/g, '').slice(-10);
        return Boolean(
          (matchEmail && ordEmail === matchEmail) ||
            (matchPhoneDigits && ordPhone === matchPhoneDigits)
        );
      });

      matchingOrders.forEach((ord) => {
        editOrder(ord.id, {
          customer: {
            ...ord.customer,
            fullName: merged.name || ord.customer.fullName,
            phone: merged.phone || ord.customer.phone,
            email: merged.email || ord.customer.email,
            street: merged.address || ord.customer.street,
            city: merged.city || ord.customer.city,
            state: merged.state || ord.customer.state,
            pincode: merged.pincode || ord.customer.pincode,
            bikeModel: merged.bikeModel || ord.customer.bikeModel,
          },
        });
      });
    }

    return merged;
  };

  const deleteCustomerDirectoryEntry = (target: {
    accountId?: string;
    email?: string;
    phone?: string;
    name?: string;
    orderIds?: string[];
    deleteOrders?: boolean;
  }) => {
    if (isExecutive) return;
    const emailKey = (target.email || '').trim().toLowerCase();
    const phoneDigits = (target.phone || '').replace(/\D/g, '').slice(-10);

    const existingAccounts = customerAccountsRef.current.filter((a) => {
      if (target.accountId && a.id === target.accountId) return true;
      const eMatch = emailKey && a.email.trim().toLowerCase() === emailKey;
      const pMatch = phoneDigits && (a.phone || '').replace(/\D/g, '').slice(-10) === phoneDigits;
      return Boolean(eMatch || pMatch);
    });

    const resolvedEmailKey =
      emailKey || (existingAccounts[0]?.email || '').trim().toLowerCase();
    const resolvedPhoneDigits =
      phoneDigits || (existingAccounts[0]?.phone || '').replace(/\D/g, '').slice(-10);

    const matchingOrderIds =
      target.orderIds ||
      ordersRef.current
        .filter((o) => {
          const oe = (o.customer.email || '').trim().toLowerCase();
          const op = (o.customer.phone || '').replace(/\D/g, '').slice(-10);
          return Boolean(
            (resolvedEmailKey && oe === resolvedEmailKey) ||
              (resolvedPhoneDigits && op === resolvedPhoneDigits)
          );
        })
        .map((o) => o.id);

    // Optionally soft-delete associated orders sequentially to avoid parallel rollback races
    if (target.deleteOrders && matchingOrderIds.length > 0) {
      void (async () => {
        for (const oid of matchingOrderIds) {
          await deleteOrder(oid);
        }
      })();
    }

    const hasRemainingOrders = !target.deleteOrders && matchingOrderIds.length > 0;

    if (hasRemainingOrders) {
      const primary = existingAccounts[0];
      const tombstone: CustomerAccount = {
        id: primary?.id || target.accountId || `cust-del-${Date.now()}`,
        name: (target.name || primary?.name || 'Deleted Customer').trim() || 'Deleted Customer',
        email: emailKey || primary?.email || '',
        phone: (target.phone || primary?.phone || '').trim(),
        address: primary?.address || '',
        city: primary?.city || '',
        state: primary?.state || '',
        pincode: primary?.pincode || '',
        bikeModel: primary?.bikeModel || '',
        notes: primary?.notes,
        password: '',
        deleted: true,
        createdAt: primary?.createdAt || new Date().toISOString(),
      };

      const duplicateIds = new Set(existingAccounts.slice(1).map((a) => a.id));
      setCustomerAccounts((prev) => {
        const cleaned = prev.filter((a) => !duplicateIds.has(a.id));
        if (cleaned.some((a) => a.id === tombstone.id)) {
          return cleaned.map((a) => (a.id === tombstone.id ? tombstone : a));
        }
        return [tombstone, ...cleaned];
      });

      if (isSuperAdmin) {
        void persistCustomerProfileDoc(
          tombstone,
          isSuperAdmin,
          customerCreatedAtRef.current
        ).then((ok) => {
          if (ok) markSyncedNow();
        });
        duplicateIds.forEach((dupId) => {
          void deleteCustomerProfileDoc(dupId, isSuperAdmin, customerCreatedAtRef.current);
        });
      }
      return;
    }

    const removeIds = new Set(existingAccounts.map((a) => a.id));
    if (target.accountId) removeIds.add(target.accountId);

    setCustomerAccounts((prev) => prev.filter((a) => !removeIds.has(a.id)));

    if (isSuperAdmin) {
      removeIds.forEach((cid) => {
        void deleteCustomerProfileDoc(cid, isSuperAdmin, customerCreatedAtRef.current).then(
          (ok) => {
            if (ok) markSyncedNow();
          }
        );
      });
    }
  };

  const submitReturnRequest: StoreContextType['submitReturnRequest'] = (input) => {
    const nowIso = new Date().toISOString();
    const randSuffix = Math.floor(100000 + Math.random() * 900000);
    const isVerifiedUid =
      firebaseUser && firebaseUser.emailVerified ? firebaseUser.uid : undefined;
    const createdByLabel =
      isExecutive && staffSession
        ? `${staffSession.staff.name} (${staffSession.staff.email})`
        : isSuperAdmin
          ? `Super Admin (${SUPER_ADMIN_EMAIL})`
          : undefined;
    const createdByEmailValue =
      isExecutive && staffSession
        ? staffSession.staff.email
        : isSuperAdmin
          ? SUPER_ADMIN_EMAIL
          : undefined;

    const newReq: ReturnRequest = {
      id: `RET-${randSuffix}`,
      orderNumber: input.orderNumber.trim().replace(/^#/, ''),
      customerUid: input.customerUid || isVerifiedUid,
      customerName: input.customerName.trim() || 'Customer',
      contact: input.contact.trim(),
      phone: input.phone?.trim() || undefined,
      email: input.email?.trim().toLowerCase() || undefined,
      requestType: input.requestType === 'exchange' ? 'exchange' : 'return',
      reason: input.reason,
      itemDetails: input.itemDetails.trim(),
      refundUpiOrBank: input.refundUpiOrBank?.trim() || undefined,
      customerNotes: input.customerNotes?.trim() || undefined,
      status: isSuperAdmin && input.status ? input.status : 'review',
      returnTrackingNumber: input.returnTrackingNumber?.trim() || undefined,
      refundAmount: isSuperAdmin && typeof input.refundAmount === 'number' ? input.refundAmount : 0,
      refundRef: isSuperAdmin ? input.refundRef?.trim() || undefined : undefined,
      adminNotes: isSuperAdmin ? input.adminNotes?.trim() || undefined : undefined,
      createdAt: nowIso,
      updatedAt: nowIso,
      ...(createdByLabel ? { createdBy: createdByLabel } : {}),
      ...(createdByEmailValue ? { createdByEmail: createdByEmailValue } : {}),
    };

    if (isExecutive && adminMode && staffSession) {
      setExecutiveWorkspace((prev) =>
        prev ? { ...prev, returnRequests: sortReturnRequests([newReq, ...prev.returnRequests]) } : prev
      );
      void syncExecutiveEntryToServer('return', newReq as unknown as Record<string, unknown>, newReq.id);
      return newReq;
    }

    setReturnRequests((prev) => {
      const next = sortReturnRequests([newReq, ...prev]);
      saveLocalReturnRequests(next);
      return next;
    });

    void createReturnRequestDoc(newReq).then((ok) => {
      if (ok) markSyncedNow();
    });

    return newReq;
  };

  const updateReturnRequest = (id: string, updates: Partial<ReturnRequest>) => {
    if (isExecutive) return;
    const existing = returnRequestsRef.current.find((r) => r.id === id);
    if (!existing) return;

    const updated: ReturnRequest = {
      ...existing,
      ...updates,
      id: existing.id,
      createdAt: existing.createdAt,
      updatedAt: new Date().toISOString(),
    };

    setReturnRequests((prev) => {
      const next = sortReturnRequests(prev.map((r) => (r.id === id ? updated : r)));
      saveLocalReturnRequests(next);
      return next;
    });

    if (isSuperAdmin) {
      void updateReturnRequestDoc(updated, isSuperAdmin, returnCreatedAtRef.current).then(
        (ok) => {
          if (ok) markSyncedNow();
        }
      );
    }
  };

  const deleteReturnRequest = (id: string) => {
    if (isExecutive) return;
    setReturnRequests((prev) => {
      const next = prev.filter((r) => r.id !== id);
      saveLocalReturnRequests(next);
      return next;
    });

    if (isSuperAdmin) {
      void deleteReturnRequestDoc(id, isSuperAdmin, returnCreatedAtRef.current).then((ok) => {
        if (ok) markSyncedNow();
      });
    }
  };

  const resetToDefaults = () => {
    if (isExecutive || !isSuperAdmin) return;
    void clearCachedProductsFromIDB();
    setProducts(INITIAL_PRODUCTS);
    setOrders(INITIAL_ORDERS);
    setSettings(INITIAL_SETTINGS);
    setCurrentUser(INITIAL_CUSTOMER);
    setCustomerAccounts(INITIAL_ACCOUNTS);
    setCart([]);
    setCategories(INITIAL_CATEGORIES);
  };

  const firebaseState: FirebaseCloudState = {
    projectId: FIREBASE_PROJECT_ID,
    databaseId: FIREBASE_DATABASE_ID,
    connected: firebaseConnected,
    authReady: firebaseAuthReady,
    user: firebaseUser,
    isAdmin: isSuperAdmin,
    syncing: firebaseSyncing,
    cloudProductsCount,
    cloudOrdersCount,
    settingsSynced,
    lastSyncedAt,
    authError,
    pendingLocalChangesCount,
    recoveredCategoriesCount,
  };

  // Enforce Data Loss Prevention (DLP) projections for Executive logins
  const exposedProducts =
    isExecutive && adminMode && executiveWorkspace && executiveWorkspace.products.length > 0
      ? executiveWorkspace.products
      : products;
  const activeOrders = orders.filter((o) => {
    if (o.isDeleted === true) return false;
    const cleanId = o.id.trim();
    const baseId = cleanId.replace(/-RZP$/, '');
    const pid = (o.razorpayPaymentId || o.razorpay_payment_id || '').trim();
    const tombIds = deletedOrderTombstonesRef.current.ids;
    const tombPids = deletedOrderTombstonesRef.current.paymentIds;
    if (tombIds.has(cleanId) || tombIds.has(baseId)) return false;
    if (pid.length >= 4 && tombPids.has(pid)) return false;
    return true;
  });
  const deletedOrdersList = orders
    .filter((o) => o.isDeleted === true)
    .sort((a, b) => (Date.parse(b.deletedAt || b.date) || 0) - (Date.parse(a.deletedAt || a.date) || 0));

  const exposedOrders = isExecutive
    ? (executiveWorkspace?.orders || []).filter((o) => o.isDeleted !== true)
    : activeOrders;
  const exposedDeletedOrders = isExecutive ? [] : deletedOrdersList;
  const exposedWalkInSales = isExecutive ? executiveWorkspace?.walkInSales || [] : walkInSales;
  const exposedCustomerAccounts = isExecutive
    ? executiveWorkspace?.customerAccounts || []
    : customerAccounts;
  const exposedReturnRequests = isExecutive
    ? executiveWorkspace?.returnRequests || []
    : returnRequests;
  const exposedSettings =
    isExecutive && adminMode && executiveWorkspace ? executiveWorkspace.settings : settings;
  const exposedCategories =
    isExecutive && adminMode && executiveWorkspace && executiveWorkspace.categories.length > 0
      ? executiveWorkspace.categories
      : effectiveCategories;
  const exposedFshipApiSignature = isExecutive ? '' : fshipApiSignature;

  return (
    <StoreContext.Provider
      value={{
        products: exposedProducts,
        orders: exposedOrders,
        deletedOrders: exposedDeletedOrders,
        ordersCloudReady,
        cart,
        wishlist,
        settings: exposedSettings,
        adminMode,
        currentUser,
        customerAccounts: exposedCustomerAccounts,
        selectedBike,
        includeUniversalParts,
        setIncludeUniversalParts,
        searchQuery,
        selectedCategory,
        categories: exposedCategories,
        deliveryPincode,
        setDeliveryPincode,
        preferredPaymentType,
        setPreferredPaymentType,
        firebaseState,
        signInFirebaseWithGoogle,
        signInFirebaseWithEmailPassword,
        signUpFirebaseWithEmailPassword,
        sendFirebasePasswordReset,
        resendFirebaseVerificationEmail,
        refreshFirebaseAuthUser,
        signOutFirebase,
        syncLocalDataToFirebase,
        setAdminMode,
        setSelectedBike,
        setSearchQuery,
        setSelectedCategory,
        addCategory,
        editCategory,
        deleteCategory,
        loginCustomer,
        signupWithEmailPassword,
        loginWithEmailPassword,
        resetCustomerPassword,
        logoutCustomer,
        updateCustomerProfile,
        addProduct,
        updateProduct,
        updateProductAndSync,
        restoreProductsFromBackup,
        deleteProduct,
        updateStock,
        addToCart,
        removeFromCart,
        updateCartQuantity,
        clearCart,
        toggleWishlist,
        placeOrder,
        createDraftOrder,
        confirmDraftOrderPayment,
        fetchOrderById,
        updateOrderStatus,
        updatePaymentStatus,
        editOrder,
        deleteOrder,
        restoreOrder,
        permanentlyDeleteOrder,
        emptyRecycleBin,
        bulkDeleteProducts,
        updateSettings,
        saveCategoryDisplayOrder,
        fshipApiSignature: exposedFshipApiSignature,
        updateFshipApiSignature,
        teamMembers,
        addTeamMember,
        updateTeamMember,
        deleteTeamMember,
        reorderTeamMember,
        blogs,
        addBlogPost,
        updateBlogPost,
        deleteBlogPost,
        walkInSales: exposedWalkInSales,
        addWalkInSale,
        updateWalkInSale,
        deleteWalkInSale,
        addCustomerDirectoryEntry,
        updateCustomerDirectoryEntry,
        deleteCustomerDirectoryEntry,
        returnRequests: exposedReturnRequests,
        submitReturnRequest,
        updateReturnRequest,
        deleteReturnRequest,
        resetToDefaults,
        adminRole,
        isSuperAdmin,
        isExecutive,
        staffSession,
        myApprovalRequests: executiveWorkspace?.myApprovalRequests || [],
        pendingApprovalsCount,
        loginStaffExecutive,
        logoutStaffExecutive,
        refreshExecutiveWorkspace,
        submitApprovalRequest,
        syncSnapshotWithRbacServer,
        syncRazorpayOrders,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
};

export const useStore = () => {
  const context = useContext(StoreContext);
  if (!context) {
    throw new Error('useStore must be used within a StoreProvider');
  }
  return context;
};
