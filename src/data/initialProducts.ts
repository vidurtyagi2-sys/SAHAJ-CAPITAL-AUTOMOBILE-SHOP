import { SparePart, StoreSettings, Order, CustomerUser, CustomerAccount } from '../types';
import { MASTER_BIKE_BRANDS } from '../utils/bikeCompatibility';
import { resolvePublicAssetUrl } from '../utils/imageUrl';

const FALLBACK_DISC_ROTOR = resolvePublicAssetUrl('assets/aistudio/fallback_disc_brake_rotor.webp');
const FALLBACK_ENGINE_PISTON = resolvePublicAssetUrl('assets/aistudio/fallback_engine_piston.webp');
const FALLBACK_DRIVE_CHAIN = resolvePublicAssetUrl('assets/aistudio/fallback_drive_chain.webp');
const FALLBACK_WORKSHOP_HERO = resolvePublicAssetUrl('assets/aistudio/hero_motorcycle_workshop.webp');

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
  razorpayKeyId: "rzp_test_UB62kZEaySbopx",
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

export const INITIAL_CUSTOMER: CustomerUser = {
  id: "cust-01",
  name: "Vidur Tyagi",
  phone: "+91 95489 84717",
  email: "vidurtyagi2@gmail.com",
  password: "password123",
  street: "82, Gali No. 3, Khasra No. 529, Ram Shyam Enclave, Chipiyana Buzurg",
  city: "Ghaziabad",
  state: "Uttar Pradesh",
  pincode: "201009",
  bikeModel: "Royal Enfield Classic 350",
  joinedAt: "2026-02-15T10:00:00Z"
};

export const INITIAL_ACCOUNTS: CustomerAccount[] = [
  {
    id: "acc-01",
    email: "vidurtyagi2@gmail.com",
    password: "password123",
    name: "Vidur Tyagi",
    phone: "+91 95489 84717",
    address: "82, Gali No. 3, Khasra No. 529, Ram Shyam Enclave, Chipiyana Buzurg",
    city: "Ghaziabad",
    state: "Uttar Pradesh",
    pincode: "201009",
    bikeModel: "Royal Enfield Classic 350",
    createdAt: "2026-02-15T10:00:00Z"
  },
  {
    id: "acc-02",
    email: "rahul@customer.in",
    password: "password123",
    name: "Rahul Sharma",
    phone: "098765 43210",
    address: "14, Shanti Nagar, Near Clock Tower",
    city: "Meerut",
    state: "Uttar Pradesh",
    pincode: "250001",
    bikeModel: "Hero Splendor Plus",
    createdAt: "2026-03-01T10:00:00Z"
  }
];

export const BIKE_BRANDS = MASTER_BIKE_BRANDS;

export const INITIAL_PRODUCTS: SparePart[] = [
  {
    id: "part-01",
    name: "Front Floating Disc Rotor 300mm + Caliper Kit",
    partNumber: "SCA-BRK-300G",
    category: "Brakes",
    brand: "Brembo / Endurance OEM",
    compatibleBikes: ["Royal Enfield Classic 350 (Old/UCE)", "Royal Enfield Classic 350 (Reborn/J-Series)", "Royal Enfield Hunter 350", "Bajaj Pulsar NS200", "Yamaha R15 V3/V4", "KTM Duke 200"],
    isUniversal: false,
    price: 3450,
    mrp: 4200,
    stock: 18,
    imageUrl: FALLBACK_DISC_ROTOR,
    images: [
      FALLBACK_DISC_ROTOR,
      FALLBACK_ENGINE_PISTON,
      FALLBACK_DRIVE_CHAIN,
      FALLBACK_WORKSHOP_HERO
    ],
    description: "High-grade carbon-stainless steel slotted disc rotor designed for extreme heat dissipation and zero brake fade. Includes gold-anodized dual-piston caliper mount and sintered ceramic brake pads.",
    specs: {
      material: "High Carbon 420 Stainless Steel + CNC Alloy Caliper",
      warranty: "12 Months Replacement Warranty",
      origin: "Pune, India (OEM Spec)",
      placement: "Front Wheel Hub",
      boxContents: "1x 300mm Rotor, 1x Caliper Assembly, 2x Ceramic Brake Pads, 5x Mounting Bolts"
    },
    isGenuineOem: true,
    rating: 4.9,
    reviewCount: 42,
    createdAt: "2026-01-10T10:00:00Z"
  },
  {
    id: "part-02",
    name: "Complete Cylinder Block & Forged Alloy Piston Kit",
    partNumber: "SCA-ENG-150CP",
    category: "Engine & Piston",
    brand: "Goetze / Mahle OEM",
    compatibleBikes: ["Hero Splendor Plus BS4", "Hero Splendor Plus BS6", "Hero HF Deluxe BS6", "Hero Passion Pro", "Bajaj Pulsar 150 (UG3/UG4/BS6)", "Honda Shine 125 BS6"],
    isUniversal: false,
    price: 2899,
    mrp: 3600,
    stock: 14,
    imageUrl: FALLBACK_ENGINE_PISTON,
    images: [
      FALLBACK_ENGINE_PISTON,
      FALLBACK_DISC_ROTOR,
      FALLBACK_DRIVE_CHAIN,
      FALLBACK_WORKSHOP_HERO
    ],
    description: "Precision-honed cast iron sleeve inside lightweight aluminum cooling fin cylinder block. Comes with matching forged hypereutectic piston, nitrided piston rings, gudgeon pin, and circlips for factory compression.",
    specs: {
      material: "High-Tensile Aluminum Alloy with Cast Sleeve",
      warranty: "6 Months / 10,000 KM Engine Warranty",
      origin: "OEM Standard Manufacturer",
      placement: "Engine Top End Assembly",
      boxContents: "1x Cylinder Block, 1x Piston, 1 Set Piston Rings, 1x Gudgeon Pin, 2x Circlips, 1x Base Gasket"
    },
    isGenuineOem: true,
    rating: 4.8,
    reviewCount: 29,
    createdAt: "2026-01-12T11:30:00Z"
  },
  {
    id: "part-03",
    name: "Heavy-Duty Gold O-Ring Drive Chain & Sprocket Set",
    partNumber: "SCA-CHN-520G",
    category: "Chains & Sprockets",
    brand: "Rolon / DID Japan OEM",
    compatibleBikes: ["Royal Enfield Classic 350 (Old/UCE)", "Royal Enfield Classic 350 (Reborn/J-Series)", "Royal Enfield Meteor 350", "Bajaj Pulsar NS200", "KTM Duke 200", "Yamaha MT-15"],
    isUniversal: false,
    price: 2450,
    mrp: 2999,
    stock: 25,
    imageUrl: FALLBACK_DRIVE_CHAIN,
    images: [
      FALLBACK_DRIVE_CHAIN,
      FALLBACK_DISC_ROTOR,
      FALLBACK_ENGINE_PISTON,
      FALLBACK_WORKSHOP_HERO
    ],
    description: "Premium gold-plated 520 pitch heavy duty roller chain with synthetic rubber O-rings for maximum lubricant retention and extended mileage up to 30,000 KM. Heat-treated 45T rear sprocket and 14T engine sprocket.",
    specs: {
      material: "Chromoly Alloy Steel with Hardened Bushings",
      warranty: "18 Months / 20,000 KM Warranty",
      origin: "India",
      placement: "Drive Line / Final Drive",
      boxContents: "1x 520 Gold Chain (120 Links), 1x 45T Rear Sprocket, 1x 14T Front Sprocket, 1x Master Link Clip"
    },
    isGenuineOem: true,
    rating: 4.9,
    reviewCount: 68,
    createdAt: "2026-01-15T09:15:00Z"
  },
  {
    id: "part-04",
    name: "Full LED Projector Headlight Assembly with DRL Ring",
    partNumber: "SCA-LGT-7INCH",
    category: "Electricals & Lights",
    brand: "Minda / Lumax",
    compatibleBikes: ["Royal Enfield Classic 350 (Old/UCE)", "Royal Enfield Classic 350 (Reborn/J-Series)", "Royal Enfield Bullet 350", "Royal Enfield Hunter 350"],
    isUniversal: false,
    price: 1850,
    mrp: 2400,
    stock: 20,
    imageUrl: FALLBACK_WORKSHOP_HERO,
    images: [
      FALLBACK_WORKSHOP_HERO,
      FALLBACK_DISC_ROTOR,
      FALLBACK_ENGINE_PISTON,
      FALLBACK_DRIVE_CHAIN
    ],
    description: "7-inch round motorcycle full LED high/low beam projector with sharp horizontal cutoff line and daytime running light angel ring. Die-cast aluminum heatsink housing, IP67 waterproof and vibration resistant.",
    specs: {
      material: "Die-cast Aluminum Housing + Polycarbonate Lens",
      warranty: "1 Year Replacement Warranty",
      origin: "India",
      placement: "Front Headlamp Shell",
      boxContents: "1x 7-inch LED Headlamp Unit, H4 Plug-and-Play Wiring Adapter"
    },
    isGenuineOem: true,
    rating: 4.7,
    reviewCount: 38,
    createdAt: "2026-01-20T14:45:00Z"
  },
  {
    id: "part-05",
    name: "Front Telescopic Fork Shock Absorbers & Oil Seal Set",
    partNumber: "SCA-SUS-FORK37",
    category: "Suspension & Forks",
    brand: "Endurance OEM",
    compatibleBikes: ["Bajaj Pulsar 150 (UG3/UG4/BS6)", "Bajaj Pulsar 180", "TVS Apache RTR 160/180 (Carb/FI)", "Hero Splendor Plus BS6", "Honda Shine 125 BS6"],
    isUniversal: false,
    price: 3890,
    mrp: 4600,
    stock: 10,
    imageUrl: FALLBACK_DISC_ROTOR,
    images: [
      FALLBACK_DISC_ROTOR,
      FALLBACK_ENGINE_PISTON,
      FALLBACK_DRIVE_CHAIN,
      FALLBACK_WORKSHOP_HERO
    ],
    description: "Complete pair of front hydraulic telescopic shock absorber legs with hard chrome inner tubes and anti-leak double lip fork oil seals. Factory filled with synthetic damping fluid for superior pothole absorption.",
    specs: {
      material: "Forged Alloy Stanchion with Hard Chrome Plating",
      warranty: "1 Year Manufacturer Warranty",
      origin: "Endurance Technologies Ltd.",
      placement: "Front Fork Assembly",
      boxContents: "Left Fork Leg, Right Fork Leg, 2x Dust Boots, 2x Fork Seals"
    },
    isGenuineOem: true,
    rating: 4.8,
    reviewCount: 19,
    createdAt: "2026-02-01T12:00:00Z"
  },
  {
    id: "part-06",
    name: "Motul 7100 4T 15W50 Fully Synthetic Engine Oil (2.5L)",
    partNumber: "SCA-OIL-7100",
    category: "Lubricants & Oils",
    brand: "Motul 100% Synthetic",
    compatibleBikes: ["Royal Enfield Classic 350 (Old/UCE)", "Royal Enfield Classic 350 (Reborn/J-Series)", "Royal Enfield Hunter 350", "Royal Enfield Meteor 350", "KTM Duke 390"],
    isUniversal: true,
    price: 1999,
    mrp: 2350,
    stock: 32,
    imageUrl: FALLBACK_ENGINE_PISTON,
    images: [
      FALLBACK_ENGINE_PISTON,
      FALLBACK_DISC_ROTOR,
      FALLBACK_DRIVE_CHAIN,
      FALLBACK_WORKSHOP_HERO
    ],
    description: "100% synthetic Ester technology 4-stroke engine lubricant. Outstanding shear resistance protecting engine and gearbox. Smooth gear shifts, API SN and JASO MA2 approved for wet clutch protection.",
    specs: {
      material: "100% Synthetic Ester Based Fluid",
      warranty: "Genuine Hologram Batch Verified",
      origin: "France / Packed in India",
      placement: "Engine Crankcase",
      boxContents: "1x 2.5 Litre Sealed Bottle with Verification Barcode"
    },
    isGenuineOem: true,
    rating: 5.0,
    reviewCount: 112,
    createdAt: "2026-02-05T08:20:00Z"
  }
];

export const INITIAL_ORDERS: Order[] = [
  {
    id: "SCA-ORD-9481",
    date: "2026-03-01T14:32:00Z",
    customerId: "cust-01",
    customer: {
      fullName: "Rahul Tyagi",
      phone: "9876543210",
      email: "rahul.tyagi@example.com",
      street: "House 14, Shanti Nagar, Near Clock Tower",
      city: "Meerut",
      state: "Uttar Pradesh",
      pincode: "250001",
      bikeModel: "Royal Enfield Classic 350"
    },
    items: [
      {
        id: "part-01",
        name: "Front Floating Disc Rotor 300mm + Caliper Kit",
        partNumber: "SCA-BRK-300G",
        price: 3450,
        quantity: 1,
        imageUrl: FALLBACK_DISC_ROTOR
      },
      {
        id: "part-06",
        name: "Motul 7100 4T 15W50 Fully Synthetic Engine Oil (2.5L)",
        partNumber: "SCA-OIL-7100",
        price: 1999,
        quantity: 1,
        imageUrl: FALLBACK_ENGINE_PISTON
      }
    ],
    subtotal: 5449,
    discount: 200,
    shippingFee: 0,
    total: 5249,
    paymentMethod: "upi",
    paymentStatus: "paid",
    orderStatus: "shipped",
    trackingNumber: "DELHIVERY-992837110",
    courierName: "Delhivery Surface Express",
    transactionRef: "UPI/381920381023@sbi",
    statusHistory: [
      { status: 'confirmed', title: 'Order Booked & Confirmed', timestamp: '01 Mar 2026, 02:32 PM', description: 'Your booking has been received and confirmed by Sahaj Capital Automobile.', done: true },
      { status: 'packed', title: 'Quality Inspection & Packing', timestamp: '02 Mar 2026, 11:15 AM', description: 'All spare parts tested, hologram sealed and packed securely.', done: true },
      { status: 'shipped', title: 'Dispatched via Courier', timestamp: '03 Mar 2026, 04:00 PM', description: 'Handed over to Delhivery Surface Express with Waybill DELHIVERY-992837110.', done: true },
      { status: 'out_for_delivery', title: 'Out For Delivery', timestamp: 'Expected Tomorrow', description: 'Courier partner will contact on 9876543210 for doorstep delivery.', done: false },
      { status: 'delivered', title: 'Delivered', timestamp: 'Pending', description: 'Item handed over to customer.', done: false }
    ]
  },
  {
    id: "SCA-ORD-9482",
    date: "2026-03-03T18:15:00Z",
    customerId: "cust-01",
    customer: {
      fullName: "Rahul Tyagi",
      phone: "9876543210",
      email: "rahul.tyagi@example.com",
      street: "House 14, Shanti Nagar, Near Clock Tower",
      city: "Meerut",
      state: "Uttar Pradesh",
      pincode: "250001",
      bikeModel: "Royal Enfield Classic 350"
    },
    items: [
      {
        id: "part-03",
        name: "Heavy-Duty Gold O-Ring Drive Chain & Sprocket Set",
        partNumber: "SCA-CHN-520G",
        price: 2450,
        quantity: 1,
        imageUrl: FALLBACK_DRIVE_CHAIN
      }
    ],
    subtotal: 2450,
    discount: 0,
    shippingFee: 0,
    total: 2450,
    paymentMethod: "upi",
    paymentStatus: "paid",
    orderStatus: "packed",
    transactionRef: "UPI/paytm_982310123",
    statusHistory: [
      { status: 'confirmed', title: 'Order Booked & Confirmed', timestamp: '03 Mar 2026, 06:15 PM', description: 'Booking confirmed by Sahaj Capital Automobile.', done: true },
      { status: 'packed', title: 'Quality Inspection & Packing', timestamp: '04 Mar 2026, 10:00 AM', description: 'Parts packed in shockproof bubble mailer.', done: true },
      { status: 'shipped', title: 'Dispatched via Courier', timestamp: 'Pending Dispatch', description: 'Ready for courier pickup.', done: false },
      { status: 'delivered', title: 'Delivered', timestamp: 'Pending', description: 'Doorstep delivery.', done: false }
    ]
  }
];
