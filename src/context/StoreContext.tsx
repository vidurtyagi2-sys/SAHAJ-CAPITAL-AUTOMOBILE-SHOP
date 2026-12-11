import React, { createContext, useContext, useState, useEffect, useRef, useMemo } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  setDoc,
  updateDoc,
  deleteDoc,
  getDoc,
  query,
  where,
  limit,
  Timestamp,
} from 'firebase/firestore';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { SparePart, SelectedBike, CartItem, Order, StoreSettings, ShippingAddress, CustomerUser, CustomerAccount } from '../types';
import { INITIAL_PRODUCTS, INITIAL_ORDERS, INITIAL_SETTINGS, INITIAL_CUSTOMER, INITIAL_ACCOUNTS, INITIAL_CATEGORIES } from '../data/initialProducts';
import { getValidProductImages } from '../utils/imageUrl';
import { estimateDeliveryByPincode } from '../utils/shippingEstimator';
import {
  db,
  auth,
  googleProvider,
  FIREBASE_PROJECT_ID,
  FIREBASE_DATABASE_ID,
  BOOTSTRAPPED_ADMIN_EMAIL,
  OperationType,
  handleFirestoreError,
  testConnection,
  sanitizeProductForFirestore,
  sanitizeOrderForFirestore,
  sanitizeSettingsForFirestore,
} from '../firebase';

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
  deleteCategory: (categoryName: string) => { success: boolean; message: string };
  loginCustomer: (data: { name: string; phone: string; email?: string; street?: string; city?: string; state?: string; pincode?: string; bikeModel?: string }) => CustomerUser;
  signupWithEmailPassword: (email: string, password: string, name?: string) => { success: boolean; message: string; user?: CustomerUser };
  loginWithEmailPassword: (email: string, password: string) => { success: boolean; message: string; user?: CustomerUser };
  resetCustomerPassword: (email: string, newPassword: string) => { success: boolean; message: string };
  logoutCustomer: () => void;
  updateCustomerProfile: (data: Partial<CustomerUser>) => void;
  addProduct: (part: Omit<SparePart, 'id' | 'createdAt' | 'rating' | 'reviewCount'>) => SparePart;
  updateProduct: (id: string, part: Partial<SparePart>) => void;
  deleteProduct: (id: string) => void;
  updateStock: (id: string, delta: number) => void;
  addToCart: (part: SparePart, quantity?: number) => void;
  removeFromCart: (partId: string) => void;
  updateCartQuantity: (partId: string, quantity: number) => void;
  clearCart: () => void;
  toggleWishlist: (partId: string) => void;
  placeOrder: (
    customer: ShippingAddress,
    paymentMethod: 'upi' | 'card' | 'netbanking' | 'cod',
    transactionRef?: string,
    shippingFeeOverride?: number,
    discountOverride?: number
  ) => Order;
  updateOrderStatus: (
    orderId: string,
    status: Order['orderStatus'],
    courierName?: string,
    trackingNumber?: string
  ) => void;
  updatePaymentStatus: (orderId: string, status: Order['paymentStatus']) => void;
  editOrder: (orderId: string, updatedOrder: Partial<Order>) => void;
  deleteOrder: (orderId: string) => void;
  bulkDeleteProducts: (productIds: string[]) => void;
  updateSettings: (newSettings: Partial<StoreSettings>) => void;
  resetToDefaults: () => void;
}

const StoreContext = createContext<StoreContextType | undefined>(undefined);

const DEMO_SEED_PRODUCT_IDS = new Set(['part-01', 'part-02', 'part-03', 'part-04', 'part-05', 'part-06']);
const PENDING_PRODUCTS_STORAGE_KEY = 'sahaj_pending_local_products_v1';
const PENDING_CATEGORIES_STORAGE_KEY = 'sahaj_pending_local_categories_v1';
const PENDING_ORDERS_STORAGE_KEY = 'sahaj_pending_local_orders_v1';

interface PendingLocalProducts {
  upserts: Record<string, SparePart>;
  deletes: string[];
}

function readPendingLocalProducts(): PendingLocalProducts {
  try {
    const raw = localStorage.getItem(PENDING_PRODUCTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        upserts: parsed && typeof parsed.upserts === 'object' && parsed.upserts ? parsed.upserts : {},
        deletes: Array.isArray(parsed?.deletes) ? parsed.deletes.map(String) : [],
      };
    }
  } catch {
    // ignore
  }
  return { upserts: {}, deletes: [] };
}

function writePendingLocalProducts(pending: PendingLocalProducts): void {
  try {
    localStorage.setItem(PENDING_PRODUCTS_STORAGE_KEY, JSON.stringify(pending));
  } catch {
    // ignore
  }
}

function readPendingLocalCategories(): string[] {
  try {
    const raw = localStorage.getItem(PENDING_CATEGORIES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.map((c) => String(c).trim()).filter(Boolean);
    }
  } catch {
    // ignore
  }
  return [];
}

function writePendingLocalCategories(cats: string[]): void {
  try {
    localStorage.setItem(PENDING_CATEGORIES_STORAGE_KEY, JSON.stringify(cats));
  } catch {
    // ignore
  }
}

function readPendingLocalOrders(): Record<string, Order> {
  try {
    const raw = localStorage.getItem(PENDING_ORDERS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed as Record<string, Order>;
    }
  } catch {
    // ignore
  }
  return {};
}

function writePendingLocalOrders(pending: Record<string, Order>): void {
  try {
    localStorage.setItem(PENDING_ORDERS_STORAGE_KEY, JSON.stringify(pending));
  } catch {
    // ignore
  }
}

/**
 * Merges base category list with every category found on products and extra custom names,
 * deduplicating case-insensitively while preserving exact original casing and order.
 */
function mergeCategoriesWithProducts(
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
function sortStoreProducts(list: SparePart[]): SparePart[] {
  return [...list].sort((a, b) => {
    const aIsDemo = DEMO_SEED_PRODUCT_IDS.has(a.id) ? 1 : 0;
    const bIsDemo = DEMO_SEED_PRODUCT_IDS.has(b.id) ? 1 : 0;
    if (aIsDemo !== bIsDemo) return aIsDemo - bIsDemo;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}

function timestampToIso(val: unknown): string {
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as Timestamp).toDate === 'function') {
    return (val as Timestamp).toDate().toISOString();
  }
  if (typeof val === 'string' && val.trim()) return val;
  return new Date().toISOString();
}

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [products, setProducts] = useState<SparePart[]>(() => {
    try {
      const saved = localStorage.getItem('sahaj_moto_products');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.map((p: Partial<SparePart>) => ({
            ...(p as SparePart),
            compatibleBikes: Array.isArray(p.compatibleBikes) ? p.compatibleBikes : [],
            isUniversal: Boolean(p.isUniversal),
          }));
        }
      }
    } catch {
      // ignore
    }
    return INITIAL_PRODUCTS;
  });

  const [orders, setOrders] = useState<Order[]>(() => {
    try {
      const saved = localStorage.getItem('sahaj_moto_orders');
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return INITIAL_ORDERS;
  });

  const [settings, setSettings] = useState<StoreSettings>(() => {
    try {
      const saved = localStorage.getItem('sahaj_moto_settings');
      if (saved) {
        const parsed = JSON.parse(saved);
        const isOldStore = !parsed.storeName || parsed.storeName.toLowerCase().includes('tyagi');
        const isOldUpi = !parsed.upiId || parsed.upiId === '9548984717@upi' || !parsed.upiId.includes('@okbizaxis');
        const isOldEmail = !parsed.email || String(parsed.email).toLowerCase() === 'sahajcapitalautomobile@zohomail.in';
        return {
          ...INITIAL_SETTINGS,
          ...parsed,
          storeName: isOldStore ? INITIAL_SETTINGS.storeName : parsed.storeName,
          gstin: parsed.gstin || '09BJDPT6746B1Z0',
          upiId: isOldUpi ? '9548984717@okbizaxis' : parsed.upiId,
          merchantName: 'Sahaj Capital Automobile',
          address: INITIAL_SETTINGS.address,
          phone: INITIAL_SETTINGS.phone,
          secondaryPhone: parsed.secondaryPhone || INITIAL_SETTINGS.secondaryPhone,
          email: isOldEmail ? INITIAL_SETTINGS.email : parsed.email,
          prepaidDiscountEnabled:
            typeof parsed.prepaidDiscountEnabled === 'boolean' ? parsed.prepaidDiscountEnabled : true,
          prepaidDiscountPercent:
            typeof parsed.prepaidDiscountPercent === 'number'
              ? Math.max(0, Math.min(50, parsed.prepaidDiscountPercent))
              : 10,
        };
      }
    } catch {
      // ignore
    }
    return INITIAL_SETTINGS;
  });

  const [customerAccounts, setCustomerAccounts] = useState<CustomerAccount[]>(() => {
    try {
      const saved = localStorage.getItem('sahaj_customer_accounts');
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return INITIAL_ACCOUNTS;
  });

  const [currentUser, setCurrentUser] = useState<CustomerUser | null>(() => {
    try {
      const saved = localStorage.getItem('sahaj_current_customer');
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return INITIAL_CUSTOMER;
  });

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem('sahaj_moto_cart');
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return [];
  });

  const [wishlist, setWishlist] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('sahaj_moto_wishlist');
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return [];
  });

  const [adminMode, setAdminMode] = useState<boolean>(false);
  const [selectedBike, setSelectedBike] = useState<SelectedBike | null>(() => {
    try {
      const saved = localStorage.getItem('sahaj_selected_bike');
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
  });
  const [includeUniversalParts, setIncludeUniversalParts] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('sahaj_include_universal');
      if (saved !== null) return saved === 'true';
    } catch {
      // ignore
    }
    return true;
  });
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [categories, setCategories] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('sahaj_moto_categories');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return INITIAL_CATEGORIES;
  });

  // Always derive the active categories list by merging saved categories + every product's category
  const effectiveCategories = useMemo(
    () => mergeCategoriesWithProducts(categories, products, readPendingLocalCategories()),
    [categories, products]
  );

  // Firebase Auth & Firestore live state
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [firebaseAuthReady, setFirebaseAuthReady] = useState<boolean>(false);
  const [isFirebaseAdmin, setIsFirebaseAdmin] = useState<boolean>(false);
  const [firebaseConnected, setFirebaseConnected] = useState<boolean>(false);
  const [firebaseSyncing, setFirebaseSyncing] = useState<boolean>(false);
  const [cloudProductsCount, setCloudProductsCount] = useState<number>(0);
  const [cloudOrdersCount, setCloudOrdersCount] = useState<number>(0);
  const [settingsSynced, setSettingsSynced] = useState<boolean>(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [remoteSettingsCategories, setRemoteSettingsCategories] = useState<string[]>([]);
  const [pendingLocalChangesCount, setPendingLocalChangesCount] = useState<number>(() => {
    const p = readPendingLocalProducts();
    return Object.keys(p.upserts).length + p.deletes.length + readPendingLocalCategories().length;
  });

  // Track Firestore immutable metadata (createdAt Timestamps & customerUid) for existing cloud docs
  const productCreatedAtRef = useRef<Map<string, Timestamp>>(new Map());
  const orderMetaRef = useRef<Map<string, { createdAt: Timestamp; customerUid: string }>>(new Map());
  const productsRef = useRef<SparePart[]>(products);
  const ordersRef = useRef<Order[]>(orders);
  const hasLoadedCloudProductsRef = useRef<boolean>(false);
  const healedCategoriesKeyRef = useRef<string>('');

  useEffect(() => {
    productsRef.current = products;
  }, [products]);

  useEffect(() => {
    ordersRef.current = orders;
  }, [orders]);

  const refreshPendingCounter = () => {
    const p = readPendingLocalProducts();
    const c = readPendingLocalCategories();
    const o = readPendingLocalOrders();
    setPendingLocalChangesCount(
      Object.keys(p.upserts).length + p.deletes.length + c.length + Object.keys(o).length
    );
  };

  const recoveredCategoriesCount = useMemo(() => {
    if (!settingsSynced || remoteSettingsCategories.length === 0) return 0;
    const remoteLower = new Set(remoteSettingsCategories.map((c) => c.trim().toLowerCase()));
    return effectiveCategories.filter((c) => !remoteLower.has(c.trim().toLowerCase())).length;
  }, [settingsSynced, remoteSettingsCategories, effectiveCategories]);

  const [deliveryPincode, setDeliveryPincodeState] = useState<string>(() => {
    try {
      return localStorage.getItem('sahaj_moto_pincode') || '';
    } catch {
      return '';
    }
  });

  const setDeliveryPincode = (pin: string) => {
    const clean = pin.replace(/\D/g, '').slice(0, 6);
    setDeliveryPincodeState(clean);
    try {
      localStorage.setItem('sahaj_moto_pincode', clean);
    } catch {
      // ignore
    }
  };

  const [preferredPaymentType, setPreferredPaymentType] = useState<'prepaid' | 'cod'>('prepaid');

  // LocalStorage mirror persistence
  useEffect(() => {
    try { localStorage.setItem('sahaj_moto_categories', JSON.stringify(effectiveCategories)); } catch { /* ignore */ }
  }, [effectiveCategories]);

  useEffect(() => {
    try { localStorage.setItem('sahaj_moto_products', JSON.stringify(products)); } catch { /* ignore */ }
  }, [products]);

  useEffect(() => {
    try { localStorage.setItem('sahaj_moto_orders', JSON.stringify(orders)); } catch { /* ignore */ }
  }, [orders]);

  useEffect(() => {
    try { localStorage.setItem('sahaj_moto_settings', JSON.stringify(settings)); } catch { /* ignore */ }
  }, [settings]);

  useEffect(() => {
    try { localStorage.setItem('sahaj_current_customer', JSON.stringify(currentUser)); } catch { /* ignore */ }
  }, [currentUser]);

  useEffect(() => {
    try { localStorage.setItem('sahaj_customer_accounts', JSON.stringify(customerAccounts)); } catch { /* ignore */ }
  }, [customerAccounts]);

  useEffect(() => {
    try { localStorage.setItem('sahaj_moto_cart', JSON.stringify(cart)); } catch { /* ignore */ }
  }, [cart]);

  useEffect(() => {
    try { localStorage.setItem('sahaj_moto_wishlist', JSON.stringify(wishlist)); } catch { /* ignore */ }
  }, [wishlist]);

  useEffect(() => {
    try {
      if (selectedBike) {
        localStorage.setItem('sahaj_selected_bike', JSON.stringify(selectedBike));
      } else {
        localStorage.removeItem('sahaj_selected_bike');
      }
    } catch {
      /* ignore */
    }
  }, [selectedBike]);

  useEffect(() => {
    try {
      localStorage.setItem('sahaj_include_universal', String(includeUniversalParts));
    } catch {
      /* ignore */
    }
  }, [includeUniversalParts]);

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

      if (user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
        setIsFirebaseAdmin(true);
        setFirebaseAuthReady(true);
        return;
      }

      try {
        const adminSnap = await getDoc(doc(db, 'admins', user.uid));
        setIsFirebaseAdmin(adminSnap.exists());
      } catch {
        setIsFirebaseAdmin(false);
      } finally {
        setFirebaseAuthReady(true);
      }
    });

    return () => unsubAuth();
  }, []);

  // 2. Public Real-Time Listener: Products Catalog (/products)
  useEffect(() => {
    const path = 'products';
    const productsQuery = query(collection(db, path), limit(500));
    const unsub = onSnapshot(
      productsQuery,
      (snapshot) => {
        setFirebaseConnected(true);
        setCloudProductsCount(snapshot.size);
        hasLoadedCloudProductsRef.current = true;
        if (snapshot.size > 0) {
          const cloudMap = new Map<string, SparePart>();
          const nextCreatedAtMap = new Map<string, Timestamp>();
          snapshot.forEach((docSnap) => {
            const d = docSnap.data();
            if (d.createdAt && typeof d.createdAt.toDate === 'function') {
              nextCreatedAtMap.set(docSnap.id, d.createdAt as Timestamp);
            }
            const validImages = getValidProductImages(
              typeof d.imageUrl === 'string' ? d.imageUrl : '',
              Array.isArray(d.images) ? (d.images as string[]) : []
            );
            cloudMap.set(docSnap.id, {
              id: docSnap.id,
              name: String(d.name || ''),
              partNumber: String(d.partNumber || ''),
              category: String(d.category || 'Brakes').trim() || 'Brakes',
              brand: String(d.brand || 'Sahaj OEM Genuine'),
              compatibleBikes: Array.isArray(d.compatibleBikes) ? (d.compatibleBikes as string[]) : [],
              isUniversal: Boolean(d.isUniversal),
              price: Number(d.price) || 0,
              mrp: Number(d.mrp) || 0,
              stock: Number(d.stock) || 0,
              imageUrl: validImages[0] || '',
              images: validImages,
              description: String(d.description || ''),
              specs: (d.specs && typeof d.specs === 'object' ? d.specs : {}) as SparePart['specs'],
              isGenuineOem: Boolean(d.isGenuineOem),
              rating: Number(d.rating) || 5,
              reviewCount: Number(d.reviewCount) || 1,
              createdAt: timestampToIso(d.createdAt),
            });
          });

          // Preserve any unsynced local admin edits/additions/deletes until signed in & synced
          const pending = readPendingLocalProducts();
          const deleteSet = new Set(pending.deletes);
          deleteSet.forEach((delId) => cloudMap.delete(delId));
          Object.values(pending.upserts).forEach((localPart) => {
            if (!deleteSet.has(localPart.id)) {
              cloudMap.set(localPart.id, localPart);
            }
          });

          productCreatedAtRef.current = nextCreatedAtMap;
          const nextProducts = sortStoreProducts(Array.from(cloudMap.values()));
          setProducts(nextProducts);
          // Auto-recover all custom categories present on live Firestore products
          setCategories((prev) =>
            mergeCategoriesWithProducts(prev, nextProducts, readPendingLocalCategories())
          );
          setLastSyncedAt(new Date().toLocaleTimeString('en-IN'));
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
    return () => unsub();
  }, []);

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
          const remoteEmail = String(d.email || '').trim();
          const normalizedEmail =
            !remoteEmail || remoteEmail.toLowerCase() === 'sahajcapitalautomobile@zohomail.in'
              ? INITIAL_SETTINGS.email
              : remoteEmail;
          setSettings((prev) => ({
            ...prev,
            storeName: String(d.storeName || prev.storeName),
            tagline: String(d.tagline || prev.tagline),
            phone: String(d.phone || prev.phone),
            secondaryPhone: d.secondaryPhone ? String(d.secondaryPhone) : (prev.secondaryPhone || INITIAL_SETTINGS.secondaryPhone),
            whatsapp: String(d.whatsapp || prev.whatsapp),
            gstin: d.gstin ? String(d.gstin) : prev.gstin,
            email: normalizedEmail,
            address: String(d.address || prev.address),
            upiId: String(d.upiId || prev.upiId),
            merchantName: String(d.merchantName || prev.merchantName),
            freeShippingAbove: typeof d.freeShippingAbove === 'number' ? d.freeShippingAbove : prev.freeShippingAbove,
            standardShippingFee: typeof d.standardShippingFee === 'number' ? d.standardShippingFee : prev.standardShippingFee,
            prepaidDiscountEnabled:
              typeof d.prepaidDiscountEnabled === 'boolean' ? d.prepaidDiscountEnabled : prev.prepaidDiscountEnabled,
            prepaidDiscountPercent:
              typeof d.prepaidDiscountPercent === 'number' ? d.prepaidDiscountPercent : prev.prepaidDiscountPercent,
            announcement: String(d.announcement || prev.announcement),
          }));
          if (Array.isArray(d.categories) && d.categories.length > 0) {
            const remoteCats = d.categories.map((c: unknown) => String(c).trim()).filter(Boolean);
            setRemoteSettingsCategories(remoteCats);
            // NEVER wipe custom categories that exist on live products or pending local edits
            setCategories(() =>
              mergeCategoriesWithProducts(remoteCats, productsRef.current, readPendingLocalCategories())
            );
          }
          setLastSyncedAt(new Date().toLocaleTimeString('en-IN'));
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, path);
      }
    );
    return () => unsub();
  }, []);

  // 4. Authenticated Real-Time Listener: Orders (/orders) - Only attached when auth is ready & verified
  useEffect(() => {
    if (!firebaseAuthReady || !firebaseUser || !firebaseUser.emailVerified) {
      setCloudOrdersCount(0);
      return;
    }

    const path = 'orders';
    const isBootstrapped =
      firebaseUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

    const ordersQuery = isBootstrapped
      ? query(collection(db, path), limit(500))
      : query(collection(db, path), where('customerUid', '==', firebaseUser.uid), limit(200));

    const unsub = onSnapshot(
      ordersQuery,
      (snapshot) => {
        setCloudOrdersCount(snapshot.size);
        const orderMap = new Map<string, Order>();
        const nextMeta = new Map<string, { createdAt: Timestamp; customerUid: string }>();
        snapshot.forEach((docSnap) => {
          const d = docSnap.data();
          if (d.createdAt && typeof d.createdAt.toDate === 'function') {
            nextMeta.set(docSnap.id, {
              createdAt: d.createdAt as Timestamp,
              customerUid: String(d.customerUid || firebaseUser.uid),
            });
          }
          orderMap.set(docSnap.id, {
            id: docSnap.id,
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
            orderStatus: d.orderStatus as Order['orderStatus'],
            trackingNumber: d.trackingNumber ? String(d.trackingNumber) : undefined,
            courierName: d.courierName ? String(d.courierName) : undefined,
            transactionRef: d.transactionRef ? String(d.transactionRef) : undefined,
            notes: d.notes ? String(d.notes) : undefined,
            statusHistory: Array.isArray(d.statusHistory) ? (d.statusHistory as Order['statusHistory']) : undefined,
          });
        });

        // Merge any pending local orders not yet flushed to Firestore
        const pendingOrders = readPendingLocalOrders();
        Object.values(pendingOrders).forEach((localOrd) => {
          if (!orderMap.has(localOrd.id)) {
            orderMap.set(localOrd.id, localOrd);
          }
        });

        if (orderMap.size > 0) {
          orderMetaRef.current = nextMeta;
          const nextOrders = Array.from(orderMap.values()).sort(
            (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
          );
          setOrders(nextOrders);
          setLastSyncedAt(new Date().toLocaleTimeString('en-IN'));
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );

    return () => unsub();
  }, [firebaseAuthReady, firebaseUser, isFirebaseAdmin]);

  // ============================================================================
  // Firestore Write Helpers (safe, schema-validated, with handleFirestoreError)
  // ============================================================================
  const persistProductToFirestore = async (part: SparePart) => {
    if (!isFirebaseAdmin) return;
    const path = `products/${part.id}`;
    try {
      const existingTs = productCreatedAtRef.current.get(part.id);
      if (existingTs) {
        const updatePayload = sanitizeProductForFirestore(part, 'update', existingTs);
        delete updatePayload.id;
        delete updatePayload.createdAt;
        await updateDoc(doc(db, 'products', part.id), updatePayload);
      } else {
        const createPayload = sanitizeProductForFirestore(part, 'create');
        await setDoc(doc(db, 'products', part.id), createPayload);
      }
      setLastSyncedAt(new Date().toLocaleTimeString('en-IN'));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  };

  const deleteProductFromFirestore = async (productId: string) => {
    if (!isFirebaseAdmin) return;
    const path = `products/${productId}`;
    try {
      await deleteDoc(doc(db, 'products', productId));
      productCreatedAtRef.current.delete(productId);
      setLastSyncedAt(new Date().toLocaleTimeString('en-IN'));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const persistOrderToFirestore = async (order: Order, forceCreate = false) => {
    if (!firebaseUser || !firebaseUser.emailVerified) {
      const pendingOrders = readPendingLocalOrders();
      pendingOrders[order.id] = order;
      writePendingLocalOrders(pendingOrders);
      refreshPendingCounter();
      return;
    }
    const path = `orders/${order.id}`;
    try {
      const existingMeta = orderMetaRef.current.get(order.id);
      if (!forceCreate && existingMeta && isFirebaseAdmin) {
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
        const ownerUid = existingMeta?.customerUid || firebaseUser.uid;
        const createPayload = sanitizeOrderForFirestore(order, ownerUid, 'create');
        await setDoc(doc(db, 'orders', order.id), createPayload);
      }
      const pendingOrders = readPendingLocalOrders();
      if (pendingOrders[order.id]) {
        delete pendingOrders[order.id];
        writePendingLocalOrders(pendingOrders);
        refreshPendingCounter();
      }
      setLastSyncedAt(new Date().toLocaleTimeString('en-IN'));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  };

  const deleteOrderFromFirestore = async (orderId: string) => {
    if (!isFirebaseAdmin) return;
    const path = `orders/${orderId}`;
    try {
      await deleteDoc(doc(db, 'orders', orderId));
      orderMetaRef.current.delete(orderId);
      setLastSyncedAt(new Date().toLocaleTimeString('en-IN'));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const persistSettingsToFirestore = async (nextSettings: StoreSettings, nextCategories: string[]) => {
    if (!isFirebaseAdmin) return;
    const path = 'settings/store';
    try {
      const mergedCats = mergeCategoriesWithProducts(nextCategories, productsRef.current);
      const payload = sanitizeSettingsForFirestore(nextSettings, mergedCats);
      await setDoc(doc(db, 'settings', 'store'), payload);
      writePendingLocalCategories([]);
      refreshPendingCounter();
      setLastSyncedAt(new Date().toLocaleTimeString('en-IN'));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  };

  // Auto-heal Firestore /settings/store.categories once when an authenticated Admin connects
  // and recovered custom product categories are missing from the remote settings document
  useEffect(() => {
    if (!isFirebaseAdmin || !settingsSynced || recoveredCategoriesCount <= 0) return;
    const key = effectiveCategories.join('|');
    if (healedCategoriesKeyRef.current === key) return;
    healedCategoriesKeyRef.current = key;
    void persistSettingsToFirestore(settings, effectiveCategories);
  }, [isFirebaseAdmin, settingsSynced, recoveredCategoriesCount, effectiveCategories]);

  const signInFirebaseWithGoogle = async (): Promise<{ success: boolean; error?: string }> => {
    setAuthError(null);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      if (!result.user.emailVerified) {
        setAuthError('Please use a verified Google account.');
        return { success: false, error: 'Google account email is not verified.' };
      }
      return { success: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In failed.';
      setAuthError(msg);
      return { success: false, error: msg };
    }
  };

  const signOutFirebase = async () => {
    await signOut(auth);
  };

  const syncLocalDataToFirebase = async (): Promise<{
    success: boolean;
    syncedProducts: number;
    syncedOrders: number;
    error?: string;
  }> => {
    if (!firebaseUser || !isFirebaseAdmin) {
      return {
        success: false,
        syncedProducts: 0,
        syncedOrders: 0,
        error: `Please sign in with Admin Google account (${BOOTSTRAPPED_ADMIN_EMAIL}) first.`,
      };
    }

    if (!hasLoadedCloudProductsRef.current && cloudProductsCount === 0) {
      return {
        success: false,
        syncedProducts: 0,
        syncedOrders: 0,
        error: 'Cloud catalog is still loading. Please wait 2 seconds and try again so existing products are not overwritten.',
      };
    }

    setFirebaseSyncing(true);
    let syncedProducts = 0;
    let syncedOrders = 0;

    try {
      // 1. Sync Store Settings & FULL Merged Categories (including all recovered custom categories)
      const mergedCategories = mergeCategoriesWithProducts(effectiveCategories, products);
      await persistSettingsToFirestore(settings, mergedCategories);

      // 2. Apply any queued local product deletions first
      const pending = readPendingLocalProducts();
      for (const delId of pending.deletes) {
        try {
          await deleteDoc(doc(db, 'products', delId));
          productCreatedAtRef.current.delete(delId);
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
          if (ts) productCreatedAtRef.current.set(part.id, ts);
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
      refreshPendingCounter();

      // 4. Sync All Orders
      for (const order of orders) {
        const ref = doc(db, 'orders', order.id);
        const snap = await getDoc(ref);
        if (snap.exists()) {
          const d = snap.data();
          const ts = d.createdAt as Timestamp | undefined;
          const uid = String(d.customerUid || firebaseUser.uid);
          if (ts) orderMetaRef.current.set(order.id, { createdAt: ts, customerUid: uid });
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

      setLastSyncedAt(new Date().toLocaleTimeString('en-IN'));
      return { success: true, syncedProducts, syncedOrders };
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Firebase sync failed.';
      return { success: false, syncedProducts, syncedOrders, error: msg };
    } finally {
      setFirebaseSyncing(false);
    }
  };

  // ============================================================================
  // Storefront & Admin Operations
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

    const exists = customerAccounts.find((a) => a.email.toLowerCase() === cleanEmail);
    if (exists) {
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
      phone: '095489 84717',
      address: '82 ,G NO-3, KH NO- 529,Ram Shyam Enclave Chipiyana Buzurg',
      city: 'Ghaziabad',
      state: 'Uttar Pradesh',
      pincode: '201009',
      bikeModel: selectedBike ? `${selectedBike.brand} ${selectedBike.model}` : 'Royal Enfield Classic 350',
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

    if (!cleanEmail) {
      return { success: false, message: 'Please enter your email address (ईमेल आईडी दर्ज करें)' };
    }
    if (!cleanPass) {
      return { success: false, message: 'Please enter your password (पासवर्ड दर्ज करें)' };
    }

    const found = customerAccounts.find((a) => a.email.toLowerCase() === cleanEmail);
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
      phone: found.phone || '095489 84717',
      email: found.email,
      password: found.password,
      street: found.address,
      address: found.address,
      city: found.city || 'Ghaziabad',
      state: found.state || 'Uttar Pradesh',
      pincode: found.pincode || '201009',
      bikeModel: found.bikeModel || (selectedBike ? `${selectedBike.brand} ${selectedBike.model}` : 'Royal Enfield Classic 350'),
      joinedAt: found.createdAt,
    };

    setCurrentUser(user);
    return { success: true, message: 'Login successful! Welcome back.', user };
  };

  const resetCustomerPassword = (
    email: string,
    newPassword: string
  ): { success: boolean; message: string } => {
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
    } else {
      const newAcc: CustomerAccount = {
        id: `acc-${Date.now()}`,
        email: cleanEmail,
        password: cleanPass,
        name: cleanEmail.split('@')[0],
        phone: '095489 84717',
        address: '82 ,G NO-3, KH NO- 529,Ram Shyam Enclave Chipiyana Buzurg',
        city: 'Ghaziabad',
        state: 'Uttar Pradesh',
        pincode: '201009',
        bikeModel: selectedBike ? `${selectedBike.brand} ${selectedBike.model}` : 'Royal Enfield Classic 350',
        createdAt: new Date().toISOString(),
      };
      setCustomerAccounts((prev) => [newAcc, ...prev]);
      return { success: true, message: 'Password set successfully! Your account is ready to log in.' };
    }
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
    const user: CustomerUser = {
      id: `cust-${Date.now()}`,
      name: data.name,
      phone: data.phone,
      email: data.email || `${data.phone}@sahajcustomer.in`,
      address: data.street,
      city: data.city || 'Ghaziabad',
      state: data.state || 'Uttar Pradesh',
      pincode: data.pincode || '201009',
      bikeModel: data.bikeModel || (selectedBike ? `${selectedBike.brand} ${selectedBike.model}` : 'Royal Enfield Classic 350'),
      joinedAt: new Date().toISOString(),
    };
    setCurrentUser(user);
    return user;
  };

  const logoutCustomer = () => {
    setCurrentUser(null);
  };

  const updateCustomerProfile = (data: Partial<CustomerUser>) => {
    setCurrentUser((prev) => (prev ? { ...prev, ...data } : null));
  };

  const addProduct = (partData: Omit<SparePart, 'id' | 'createdAt' | 'rating' | 'reviewCount'>) => {
    const cleanImages = getValidProductImages(partData.imageUrl, partData.images);
    const cleanCategory = (partData.category || 'Brakes').trim() || 'Brakes';

    const newPart: SparePart = {
      ...partData,
      category: cleanCategory,
      id: `part-${Date.now()}`,
      imageUrl: cleanImages[0],
      images: cleanImages,
      createdAt: new Date().toISOString(),
      rating: 5.0,
      reviewCount: 1,
    };
    setProducts((prev) => sortStoreProducts([newPart, ...prev]));
    setCategories((prev) => mergeCategoriesWithProducts(prev, [newPart]));
    if (isFirebaseAdmin) {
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
      updatedFields.category !== undefined
        ? updatedFields.category.trim() || existing.category
        : existing.category;
    const finalPart: SparePart = {
      ...existing,
      ...updatedFields,
      category: nextCategory,
      images: nextImages,
      imageUrl: nextImages[0],
    };

    setProducts((prev) => prev.map((p) => (p.id === id ? finalPart : p)));
    setCart((prev) =>
      prev.map((item) => (item.part.id === id ? { ...item, part: finalPart } : item))
    );
    setCategories((prev) => mergeCategoriesWithProducts(prev, [finalPart]));

    if (isFirebaseAdmin) {
      void persistProductToFirestore(finalPart);
    } else {
      const pending = readPendingLocalProducts();
      pending.upserts[finalPart.id] = finalPart;
      pending.deletes = pending.deletes.filter((delId) => delId !== finalPart.id);
      writePendingLocalProducts(pending);
      refreshPendingCounter();
    }
  };

  const deleteProduct = (id: string) => {
    setProducts((prev) => prev.filter((p) => p.id !== id));
    removeFromCart(id);
    if (isFirebaseAdmin) {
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
      return { success: false, message: 'Category name cannot be empty (कैटेगरी का नाम खाली नहीं हो सकता)' };
    }
    if (effectiveCategories.some((c) => c.toLowerCase() === trimmed.toLowerCase())) {
      return { success: false, message: `Category "${trimmed}" already exists (यह कैटेगरी पहले से मौजूद है)` };
    }
    const nextCats = [...effectiveCategories, trimmed];
    setCategories(nextCats);
    if (isFirebaseAdmin) {
      void persistSettingsToFirestore(settings, nextCats);
    } else {
      const pendingCats = readPendingLocalCategories();
      if (!pendingCats.some((c) => c.toLowerCase() === trimmed.toLowerCase())) {
        writePendingLocalCategories([...pendingCats, trimmed]);
        refreshPendingCounter();
      }
    }
    return { success: true, message: `Category "${trimmed}" successfully added (कैटेगरी जोड़ दी गई)!` };
  };

  const editCategory = (oldName: string, newName: string): { success: boolean; message: string } => {
    const trimmed = newName.trim();
    if (!trimmed) {
      return { success: false, message: 'New category name cannot be empty (नया नाम खाली नहीं हो सकता)' };
    }
    if (
      trimmed.toLowerCase() !== oldName.toLowerCase() &&
      effectiveCategories.some((c) => c.toLowerCase() === trimmed.toLowerCase())
    ) {
      return { success: false, message: `Category name "${trimmed}" already in use (यह नाम पहले से मौजूद है)` };
    }
    const nextCats = effectiveCategories.map((c) => (c === oldName ? trimmed : c));
    setCategories(nextCats);
    const affectedProducts = productsRef.current
      .filter((p) => p.category.trim().toLowerCase() === oldName.trim().toLowerCase())
      .map((p) => ({ ...p, category: trimmed }));
    const affectedMap = new Map(affectedProducts.map((p) => [p.id, p]));

    setProducts((prev) => prev.map((p) => affectedMap.get(p.id) || p));
    if (selectedCategory === oldName) {
      setSelectedCategory(trimmed);
    }
    if (isFirebaseAdmin) {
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

  const deleteCategory = (categoryName: string): { success: boolean; message: string } => {
    const matchingProducts = products.filter(
      (p) => p.category.trim().toLowerCase() === categoryName.trim().toLowerCase()
    );
    if (matchingProducts.length > 0) {
      return {
        success: false,
        message: `Cannot delete: ${matchingProducts.length} spare parts are in this category. Pehle unka category change karein ya parts delete karein.`,
      };
    }
    if (effectiveCategories.length <= 1) {
      return { success: false, message: 'At least one category must exist.' };
    }
    const nextCats = effectiveCategories.filter((c) => c !== categoryName);
    setCategories(nextCats);
    if (selectedCategory === categoryName) {
      setSelectedCategory('All');
    }
    if (isFirebaseAdmin) {
      void persistSettingsToFirestore(settings, nextCats);
    } else {
      writePendingLocalCategories(
        readPendingLocalCategories().filter((c) => c.toLowerCase() !== categoryName.toLowerCase())
      );
      refreshPendingCounter();
    }
    return { success: true, message: `Category "${categoryName}" deleted successfully!` };
  };

  const updateStock = (id: string, delta: number, queueIfNonAdmin = true) => {
    const existing = productsRef.current.find((p) => p.id === id);
    if (!existing) return;
    const finalPart: SparePart = {
      ...existing,
      stock: Math.max(0, existing.stock + delta),
    };
    setProducts((prev) => prev.map((p) => (p.id === id ? finalPart : p)));
    if (isFirebaseAdmin) {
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
    setCart((prev) =>
      prev.map((item) => (item.part.id === partId ? { ...item, quantity } : item))
    );
  };

  const clearCart = () => {
    setCart([]);
  };

  const toggleWishlist = (partId: string) => {
    setWishlist((prev) =>
      prev.includes(partId) ? prev.filter((id) => id !== partId) : [...prev, partId]
    );
  };

  const placeOrder = (
    customer: ShippingAddress,
    paymentMethod: 'upi' | 'card' | 'netbanking' | 'cod',
    transactionRef?: string,
    shippingFeeOverride?: number,
    discountOverride?: number
  ): Order => {
    const subtotal = cart.reduce((acc, item) => acc + item.part.price * item.quantity, 0);
    const pinEstimate = estimateDeliveryByPincode(customer.pincode, cart);
    const shippingFee =
      typeof shippingFeeOverride === 'number' && shippingFeeOverride >= 0
        ? shippingFeeOverride
        : pinEstimate.valid
          ? pinEstimate.maxDeliveryCharge
          : settings.standardShippingFee;

    const isPrepaid = paymentMethod !== 'cod';
    const prepaidDiscountActive = settings.prepaidDiscountEnabled !== false;
    const prepaidPercent = Math.max(
      0,
      Math.min(50, typeof settings.prepaidDiscountPercent === 'number' ? settings.prepaidDiscountPercent : 10)
    );
    const autoPrepaidDiscount =
      isPrepaid && prepaidDiscountActive && prepaidPercent > 0
        ? Math.round((subtotal * prepaidPercent) / 100)
        : 0;

    // Prepaid orders receive instant prepaid discount; COD orders strictly receive ₹0 prepaid discount
    const discount =
      typeof discountOverride === 'number' && discountOverride >= 0
        ? isPrepaid
          ? Math.min(subtotal, Math.round(discountOverride))
          : 0
        : autoPrepaidDiscount;

    const total = Math.max(0, subtotal - discount + shippingFee);

    const formattedDate = new Date().toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

    const newOrder: Order = {
      id: `SCA-ORD-${Math.floor(1000 + Math.random() * 9000)}`,
      date: new Date().toISOString(),
      customerId: currentUser?.id || `cust-${Date.now()}`,
      customer,
      items: cart.map((item) => ({
        id: item.part.id,
        name: item.part.name,
        partNumber: item.part.partNumber,
        price: item.part.price,
        quantity: item.quantity,
        imageUrl: item.part.imageUrl,
      })),
      subtotal,
      discount,
      shippingFee,
      total,
      paymentMethod,
      paymentStatus: paymentMethod === 'cod' ? 'pending' : 'paid',
      orderStatus: 'pending',
      transactionRef: transactionRef || (paymentMethod === 'upi' ? `UPI/${Date.now().toString().slice(-8)}` : undefined),
      statusHistory: [
        {
          status: 'pending',
          title: 'New Order Received',
          timestamp: formattedDate,
          description: 'Your order has been received by Sahaj Capital Automobile and awaits confirmation.',
          done: true,
        },
        {
          status: 'confirmed',
          title: 'Order Confirmed',
          timestamp: 'Pending confirmation',
          description: 'Store admin will confirm and pack your genuine spare parts.',
          done: false,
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

    cart.forEach((item) => {
      updateStock(item.part.id, -item.quantity, false);
    });

    setOrders((prev) => [newOrder, ...prev]);
    void persistOrderToFirestore(newOrder, true);
    clearCart();
    return newOrder;
  };

  const updateOrderStatus = (
    orderId: string,
    status: Order['orderStatus'],
    courierName?: string,
    trackingNumber?: string
  ) => {
    const existing = ordersRef.current.find((o) => o.id === orderId);
    if (!existing) return;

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

    const updatedOrder: Order = {
      ...existing,
      orderStatus: status,
      courierName: courierName !== undefined ? courierName : existing.courierName,
      trackingNumber: trackingNumber !== undefined ? trackingNumber : existing.trackingNumber,
      statusHistory: updatedHistory,
    };

    setOrders((prev) => prev.map((o) => (o.id === orderId ? updatedOrder : o)));
    void persistOrderToFirestore(updatedOrder);
  };

  const updatePaymentStatus = (orderId: string, status: Order['paymentStatus']) => {
    const existing = ordersRef.current.find((o) => o.id === orderId);
    if (!existing) return;
    const updatedOrder: Order = { ...existing, paymentStatus: status };
    setOrders((prev) => prev.map((o) => (o.id === orderId ? updatedOrder : o)));
    void persistOrderToFirestore(updatedOrder);
  };

  const editOrder = (orderId: string, updatedFields: Partial<Order>) => {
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

  const deleteOrder = (orderId: string) => {
    setOrders((prev) => prev.filter((o) => o.id !== orderId));
    const pendingOrders = readPendingLocalOrders();
    if (pendingOrders[orderId]) {
      delete pendingOrders[orderId];
      writePendingLocalOrders(pendingOrders);
      refreshPendingCounter();
    }
    void deleteOrderFromFirestore(orderId);
  };

  const bulkDeleteProducts = (productIds: string[]) => {
    if (!productIds || productIds.length === 0) return;
    const idSet = new Set(productIds);
    setProducts((prev) => prev.filter((p) => !idSet.has(p.id)));
    if (isFirebaseAdmin) {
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
    const merged = { ...settings, ...newSettings };
    setSettings(merged);
    void persistSettingsToFirestore(merged, effectiveCategories);
  };

  const resetToDefaults = () => {
    setProducts(INITIAL_PRODUCTS);
    setOrders(INITIAL_ORDERS);
    setSettings(INITIAL_SETTINGS);
    setCurrentUser(INITIAL_CUSTOMER);
    setCart([]);
    setCategories(INITIAL_CATEGORIES);
  };

  const firebaseState: FirebaseCloudState = {
    projectId: FIREBASE_PROJECT_ID,
    databaseId: FIREBASE_DATABASE_ID,
    connected: firebaseConnected,
    authReady: firebaseAuthReady,
    user: firebaseUser,
    isAdmin: isFirebaseAdmin,
    syncing: firebaseSyncing,
    cloudProductsCount,
    cloudOrdersCount,
    settingsSynced,
    lastSyncedAt,
    authError,
    pendingLocalChangesCount,
    recoveredCategoriesCount,
  };

  return (
    <StoreContext.Provider
      value={{
        products,
        orders,
        cart,
        wishlist,
        settings,
        adminMode,
        currentUser,
        customerAccounts,
        selectedBike,
        includeUniversalParts,
        setIncludeUniversalParts,
        searchQuery,
        selectedCategory,
        categories: effectiveCategories,
        deliveryPincode,
        setDeliveryPincode,
        preferredPaymentType,
        setPreferredPaymentType,
        firebaseState,
        signInFirebaseWithGoogle,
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
        deleteProduct,
        updateStock,
        addToCart,
        removeFromCart,
        updateCartQuantity,
        clearCart,
        toggleWishlist,
        placeOrder,
        updateOrderStatus,
        updatePaymentStatus,
        editOrder,
        deleteOrder,
        bulkDeleteProducts,
        updateSettings,
        resetToDefaults,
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
