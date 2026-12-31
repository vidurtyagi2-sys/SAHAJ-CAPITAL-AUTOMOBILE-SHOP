import { SparePart, StoreSettings, Order, CustomerUser, CustomerAccount } from '../types';
import { MASTER_BIKE_BRANDS } from '../utils/bikeCompatibility';

export const INITIAL_SETTINGS: StoreSettings = {
  storeName: "SAHAJ CAPITAL AUTOMOBILE",
  tagline: "100% Genuine Motorcycle Spare Parts & OEM Accessories",
  phone: "+91 95489 84717",
  secondaryPhone: "",
  whatsapp: "919548984717",
  gstin: "09BJDPT6746B1Z0",
  email: "sahajcapitalautomobile@zohomail.in",
  address:
    "82, Gali No. 3, Khasra No. 529, Ram Shyam Enclave, Chipiyana Buzurg, Ghaziabad, Uttar Pradesh 201009",
  warehouseAddress:
    "Flat No. C-605, Tower C, Gardenia Square, Crossings Republik, Ghaziabad, Uttar Pradesh 201016",
  rtoAddress:
    "Flat No. C-605, Tower C, Gardenia Square, Crossings Republik, Ghaziabad, Uttar Pradesh 201016",
  upiId: "9548984717@okbizaxis",
  merchantName: "SAHAJ CAPITAL AUTOMOBILE",
  freeShippingAbove: 999,
  standardShippingFee: 79,
  prepaidDiscountEnabled: true,
  prepaidDiscountPercent: 10,
  announcement: "⚡ Sahaj Capital Automobile | Instant 10% OFF on Prepaid Orders | Fast All-India Delivery & UPI/COD",
  enableCod: true,
  enableUpiQr: true,
  enableRazorpay: true,
  razorpayKeyId: String(import.meta.env?.VITE_RAZORPAY_KEY_ID || "").trim(),
  fshipEnabled: false,
  fshipEnv: "staging",
  fshipPickupAddressId: "",
  fshipSourcePincode: "201016",
  fshipPaymentModeAllowance: "cod_only",
};

export const INITIAL_CATEGORIES: string[] = [
  'Brakes',
  'Engine & Piston',
  'Chains & Sprockets',
  'Electricals & Lights',
  'Suspension & Forks',
  'Lubricants & Oils',
  'Body & Controls',
  'Exhaust',
];

export const INITIAL_CUSTOMER: CustomerUser | null = null;

export const INITIAL_ACCOUNTS: CustomerAccount[] = [];

export const BIKE_BRANDS = MASTER_BIKE_BRANDS;

export const INITIAL_PRODUCTS: SparePart[] = [];

export const INITIAL_ORDERS: Order[] = [];
