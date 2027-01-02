import 'dotenv/config';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import type { CorsOptions, CorsOptionsDelegate } from 'cors';
import crypto from 'crypto';
import dns from 'dns/promises';
import fs from 'fs';
import net from 'net';
import path from 'path';
import { fileURLToPath } from 'url';
import { v2 as cloudinary } from 'cloudinary';
import {
  SUPER_ADMIN_EMAIL,
  getActiveStaffSessionFromHeader,
  registerRbacRoutes,
  upsertOrderIntoRbacSnapshot,
} from './serverRbac.ts';
import { registerSeoSitemapRoutes } from './serverSitemap.ts';
import {
  getFirestoreServiceAccessToken,
  logFirebaseServiceAccountStartup,
} from './serverFirebaseAuth.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// --------------------------------------------------------------------------
// Cloudinary SDK Configuration for Permanent HTTPS WebP Product Image Storage
// --------------------------------------------------------------------------
const CLOUDINARY_CLOUD_NAME = (process.env.CLOUDINARY_CLOUD_NAME || '').trim();
const CLOUDINARY_API_KEY = (process.env.CLOUDINARY_API_KEY || '').trim();
const CLOUDINARY_API_SECRET = (process.env.CLOUDINARY_API_SECRET || '').trim();

const isCloudinaryConfigured = Boolean(
  CLOUDINARY_CLOUD_NAME && CLOUDINARY_API_KEY && CLOUDINARY_API_SECRET
);

if (isCloudinaryConfigured) {
  cloudinary.config({
    cloud_name: CLOUDINARY_CLOUD_NAME,
    api_key: CLOUDINARY_API_KEY,
    api_secret: CLOUDINARY_API_SECRET,
    secure: true,
  });
  console.log(`[Cloudinary] Configured successfully for cloud: ${CLOUDINARY_CLOUD_NAME}`);
} else {
  console.log(
    '[Cloudinary] Environment variables not detected. Local storage fallback will be used until Render redeploy.'
  );
}

interface CloudinaryWebpUploadResult {
  secure_url: string;
  bytes: number;
  public_id: string;
}

function uploadWebpBufferToCloudinary(
  buffer: Buffer,
  options: {
    fileName?: string;
    folder?: string;
  } = {}
): Promise<CloudinaryWebpUploadResult> {
  const folder = options.folder || 'sahaj-capital-products';
  const rawFileName = options.fileName || 'part';
  const safeSlug =
    path
      .basename(rawFileName, path.extname(rawFileName))
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 36) || 'part';
  const publicId = `${safeSlug}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;

  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder,
        public_id: publicId,
        format: 'webp',
        resource_type: 'image',
        overwrite: true,
      },
      (error, result) => {
        if (error || !result) {
          reject(error || new Error('Cloudinary upload returned empty response.'));
        } else {
          resolve({
            secure_url: result.secure_url,
            bytes: result.bytes || buffer.length,
            public_id: result.public_id,
          });
        }
      }
    );
    uploadStream.end(buffer);
  });
}

function isTrustedStorefrontOrigin(origin: string): boolean {
  try {
    const parsed = new URL(origin);
    const host = parsed.hostname.toLowerCase();
    if (parsed.protocol === 'https:') {
      return (
        host === 'sahajcapitalautomobile.com' ||
        host === 'www.sahajcapitalautomobile.com' ||
        host.endsWith('.sahajcapitalautomobile.com') ||
        host.endsWith('.github.io') ||
        host === 'github.io' ||
        host.endsWith('.run.app') ||
        host.endsWith('.onrender.com')
      );
    }
    if (parsed.protocol === 'http:') {
      return host === 'localhost' || host === '127.0.0.1';
    }
    return false;
  } catch {
    return false;
  }
}

const ADMIN_ROUTE_PREFIXES = [
  '/api/admin/',
  '/api/rbac/',
  '/api/staff/',
  '/api/delhivery/shipment',
  '/api/delhivery/label',
  '/api/fship/create-order',
  '/api/fship/register-pickup',
  '/api/fship/cancel',
];

const RAZORPAY_API_BASE = 'https://api.razorpay.com/v1';
const RAZORPAY_ORDERS_API_URL = `${RAZORPAY_API_BASE}/orders`;

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId: string;
  apiKey?: string;
}

function loadFirebaseAppletConfig(): FirebaseAppletConfig | null {
  try {
    const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) return null;
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as Partial<FirebaseAppletConfig>;
    if (!raw.projectId) return null;
    return {
      projectId: raw.projectId,
      firestoreDatabaseId: raw.firestoreDatabaseId || '(default)',
      apiKey: raw.apiKey,
    };
  } catch {
    return null;
  }
}

const FIREBASE_SERVER_CONFIG = loadFirebaseAppletConfig();

type FirestoreRestValue =
  | { stringValue: string }
  | { integerValue: string }
  | { doubleValue: number }
  | { booleanValue: boolean }
  | { nullValue: null }
  | { arrayValue: { values: FirestoreRestValue[] } }
  | { mapValue: { fields: Record<string, FirestoreRestValue> } };

function toFirestoreRestValue(val: unknown): FirestoreRestValue {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return { integerValue: '0' };
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  if (typeof val === 'string') return { stringValue: val };
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map((item) => toFirestoreRestValue(item)) } };
  }
  if (typeof val === 'object') {
    const fields: Record<string, FirestoreRestValue> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) {
        fields[k] = toFirestoreRestValue(v);
      }
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

function toFirestoreFieldsMap(obj: Record<string, unknown>): Record<string, FirestoreRestValue> {
  const fields: Record<string, FirestoreRestValue> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      fields[k] = toFirestoreRestValue(v);
    }
  }
  return fields;
}

interface ServerOrderItem {
  id: string;
  name: string;
  partNumber: string;
  price: number;
  quantity: number;
  imageUrl: string;
}

interface ServerOrderRecord {
  id: string;
  invoiceNumber: string;
  date: string;
  customer: {
    fullName: string;
    phone: string;
    email: string;
    street: string;
    city: string;
    state: string;
    pincode: string;
    bikeModel?: string;
  };
  items: ServerOrderItem[];
  subtotal: number;
  discount: number;
  shippingFee: number;
  total: number;
  gstMode: 'inclusive';
  gstPercent: number;
  gstAmount: number;
  paymentMethod: 'Online (Razorpay)' | 'Partial COD' | 'cod';
  paymentMode: 'Full Prepaid' | 'Partial COD' | 'COD';
  paymentStatus: 'Paid' | 'Partial Paid' | 'Pending';
  advancePaid: number;
  codBalanceDue: number;
  refundDueIfAny: number;
  orderStatus: 'confirmed';
  status: 'Confirmed';
  transactionRef: string;
  razorpayPaymentId: string;
  razorpay_payment_id: string;
  paidAt: string;
  gstBillingAddress: string;
  pickupAddress: string;
  rtoAddress: string;
  notes?: string;
  statusHistory: Array<{
    status: string;
    title: string;
    timestamp: string;
    description: string;
    done: boolean;
  }>;
}

function roundServerCurrency2(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

function computeServerInclusiveGst(subtotal: number, discount: number, gstPercent = 18) {
  const netMerchandise = roundServerCurrency2(Math.max(0, subtotal - discount));
  const taxableValue = roundServerCurrency2((netMerchandise * 100) / (100 + gstPercent));
  const gstAmount = roundServerCurrency2(Math.max(0, netMerchandise - taxableValue));
  return { netMerchandise, taxableValue, gstPercent, gstAmount };
}

interface ServerRecoveredOrderInput {
  orderId: string;
  paymentId: string;
  razorpayOrderId: string;
  amountRupees: number;
  isPartialCod: boolean;
  customer: {
    fullName: string;
    phone: string;
    email: string;
    street: string;
    city: string;
    state: string;
    pincode: string;
    bikeModel?: string;
  };
  items: ServerOrderItem[];
  subtotal: number;
  discount: number;
  shippingFee: number;
  total: number;
  orderDateIso?: string;
  sourceNote: string;
}

async function persistConfirmedOrderToFirestoreRest(
  input: ServerRecoveredOrderInput
): Promise<{ synced: boolean; docId: string; mode: 'updated' | 'created' | 'fallback_created' | 'skipped' }> {
  if (!FIREBASE_SERVER_CONFIG) {
    return { synced: false, docId: input.orderId, mode: 'skipped' };
  }

  const { projectId, firestoreDatabaseId } = FIREBASE_SERVER_CONFIG;
  const commitUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(firestoreDatabaseId)}/documents:commit`;
  const docBasePath = `projects/${projectId}/databases/${firestoreDatabaseId}/documents/orders`;

  const safeOrderId = input.orderId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120) || `SCA-RZP-${Date.now()}`;
  const paymentMethod = input.isPartialCod ? 'Partial COD' : 'Online (Razorpay)';
  const paymentMode = input.isPartialCod ? 'Partial COD' : 'Full Prepaid';
  const paymentStatus = input.isPartialCod ? 'Partial Paid' : 'Paid';
  const transactionRef = (input.isPartialCod ? `RZP-ADV: ${input.paymentId}` : `RZP: ${input.paymentId}`).slice(0, 120);
  const orderDateIso = input.orderDateIso || new Date().toISOString();
  const statusHistory = [
    {
      status: 'confirmed',
      title: input.isPartialCod
        ? `Partial COD Confirmed (Rs.150 Token Paid)`
        : 'Payment Confirmed',
      timestamp: orderDateIso,
      description: `${input.sourceNote} · Payment ID: ${input.paymentId}`,
      done: true,
    },
  ];

  const dbBaseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(firestoreDatabaseId)}/documents`;

  const isOrderTombstonedRest = async (docId: string): Promise<boolean> => {
    const token = await getFirestoreServiceAccessToken();
    if (!token) return false;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const resp = await fetch(`${dbBaseUrl}/deletedOrders/${encodeURIComponent(docId)}`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
        signal: controller.signal,
      });
      return resp.ok;
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
    }
  };

  const runCommit = async (
    writes: unknown[],
    stepLabel: string
  ): Promise<{ ok: boolean; status: number }> => {
    const attemptCommit = async (forceRefreshToken: boolean): Promise<{ ok: boolean; status: number }> => {
      const accessToken = await getFirestoreServiceAccessToken(forceRefreshToken);
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      };
      if (accessToken) {
        headers.Authorization = `Bearer ${accessToken}`;
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 9000);
      try {
        const resp = await fetch(commitUrl, {
          method: 'POST',
          headers,
          body: JSON.stringify({ writes }),
          redirect: 'error',
          signal: controller.signal,
        });
        if (!resp.ok && resp.status !== 404 && resp.status !== 409) {
          const errBody = await resp.text().catch(() => '');
          console.error(`[FirestoreREST] ${stepLabel} failed (${resp.status}) for ${safeOrderId}:`, errBody.slice(0, 500));
        }
        return { ok: resp.ok, status: resp.status };
      } catch (err) {
        console.error(`[FirestoreREST] ${stepLabel} network error for ${safeOrderId}:`, err);
        return { ok: false, status: 0 };
      } finally {
        clearTimeout(timer);
      }
    };

    let result = await attemptCommit(false);
    if (result.status === 401) {
      result = await attemptCommit(true);
    }
    return result;
  };

  const { gstAmount } = computeServerInclusiveGst(input.subtotal, input.discount, 18);
  const invoiceNumber = `INV-${safeOrderId}`.slice(0, 64);

  // Step 1: Attempt Tier-3 state-locked update on existing Pending Payment guest draft
  const updateFields = toFirestoreFieldsMap({
    status: 'Confirmed',
    orderStatus: 'confirmed',
    paymentStatus,
    razorpay_payment_id: input.paymentId,
    razorpayPaymentId: input.paymentId,
    transactionRef,
    invoiceNumber,
    gstMode: 'inclusive',
    gstPercent: 18,
    gstAmount,
    statusHistory,
  });

  const updateRes = await runCommit(
    [
      {
        update: {
          name: `${docBasePath}/${safeOrderId}`,
          fields: updateFields,
        },
        updateMask: {
          fieldPaths: [
            'status',
            'orderStatus',
            'paymentStatus',
            'razorpay_payment_id',
            'razorpayPaymentId',
            'transactionRef',
            'invoiceNumber',
            'gstMode',
            'gstPercent',
            'gstAmount',
            'statusHistory',
          ],
        },
        updateTransforms: [
          { fieldPath: 'paidAt', setToServerValue: 'REQUEST_TIME' },
          { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
        ],
        currentDocument: { exists: true },
      },
    ],
    'Step1-UpdateDraft'
  );

  if (updateRes.ok) {
    return { synced: true, docId: safeOrderId, mode: 'updated' };
  }

  // Helper to build a complete, rules-compliant confirmed order document for create
  const buildCreateWrite = (docId: string, notesText: string) => {
    const safeTotal = Math.max(0, Math.min(10000000, Math.round(input.total)));
    const safeSubtotal = Math.max(0, Math.min(10000000, Math.round(input.subtotal)));
    const safeDiscount = Math.max(0, Math.min(10000000, Math.round(input.discount)));
    const safeShipping = Math.max(0, Math.min(100000, Math.round(input.shippingFee)));
    const advancePaid = input.isPartialCod ? 150 : safeTotal;
    const codBalanceDue = input.isPartialCod ? Math.max(0, safeTotal - 150) : 0;
    const refundDueIfAny = input.isPartialCod ? Math.max(0, 150 - safeTotal) : 0;

    const rawPhone = (input.customer.phone || '').trim().slice(0, 30);
    const rawPin = (input.customer.pincode || '').trim().slice(0, 12);
    const customerMap: Record<string, unknown> = {
      fullName: (input.customer.fullName || 'Razorpay Customer').trim().slice(0, 120) || 'Razorpay Customer',
      phone: rawPhone.length >= 6 ? rawPhone : '+91 9548984717',
      email: (input.customer.email || '').trim().slice(0, 120),
      street: (input.customer.street || 'Confirmed via Razorpay (Contact Customer)').trim().slice(0, 300) || 'Confirmed via Razorpay (Contact Customer)',
      city: (input.customer.city || 'India').trim().slice(0, 100) || 'India',
      state: (input.customer.state || 'India').trim().slice(0, 100) || 'India',
      pincode: rawPin.length >= 4 ? rawPin : '201016',
    };
    if (input.customer.bikeModel && input.customer.bikeModel.trim()) {
      customerMap.bikeModel = input.customer.bikeModel.trim().slice(0, 120);
    }

    const safeItems =
      input.items.length > 0
        ? input.items.slice(0, 50)
        : [
            {
              id: 'rzp-recovered',
              name: 'Spare Parts Order (Razorpay Auto-Recovered)',
              partNumber: input.razorpayOrderId.slice(0, 40),
              price: safeTotal,
              quantity: 1,
              imageUrl: '',
            },
          ];

    const createGst = computeServerInclusiveGst(safeSubtotal, safeDiscount, 18);
    const fullFields = toFirestoreFieldsMap({
      id: docId,
      invoiceNumber: `INV-${docId}`.slice(0, 64),
      customerUid: 'guest-webhook',
      date: orderDateIso.slice(0, 64),
      customer: customerMap,
      items: safeItems,
      subtotal: safeSubtotal,
      discount: safeDiscount,
      shippingFee: safeShipping,
      total: safeTotal,
      gstMode: 'inclusive',
      gstPercent: 18,
      gstAmount: createGst.gstAmount,
      paymentMethod,
      paymentMode,
      paymentStatus,
      advancePaid,
      codBalanceDue,
      refundDueIfAny,
      orderStatus: 'confirmed',
      status: 'Confirmed',
      transactionRef,
      razorpayPaymentId: input.paymentId.slice(0, 100),
      razorpay_payment_id: input.paymentId.slice(0, 100),
      gstBillingAddress:
        '82, Gali No. 3, Khasra No. 529, Ram Shyam Enclave, Chipiyana Buzurg, Ghaziabad, Uttar Pradesh 201009',
      pickupAddress:
        'Flat No. C-605, Tower C, Gardenia Square, Crossings Republik, Ghaziabad, Uttar Pradesh 201016, Pincode: 201016',
      rtoAddress:
        'Flat No. C-605, Tower C, Gardenia Square, Crossings Republik, Ghaziabad, Uttar Pradesh 201016, Pincode: 201016',
      notes: notesText.slice(0, 500),
      statusHistory,
    });

    return {
      update: {
        name: `${docBasePath}/${docId}`,
        fields: fullFields,
      },
      updateTransforms: [
        { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
        { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
        { fieldPath: 'paidAt', setToServerValue: 'REQUEST_TIME' },
      ],
      currentDocument: { exists: false },
    };
  };

  // Step 2: If draft doc did not exist (404), create the confirmed order directly
  // (never recreate if permanently deleted in /deletedOrders)
  if (updateRes.status === 404) {
    if (await isOrderTombstonedRest(safeOrderId)) {
      console.log(`[FirestoreREST] Skipped Step2-CreateOrder for tombstoned order ${safeOrderId}.`);
      return { synced: false, docId: safeOrderId, mode: 'skipped' };
    }
    const createRes = await runCommit(
      [buildCreateWrite(safeOrderId, `${input.sourceNote} | Razorpay Order: ${input.razorpayOrderId}`)],
      'Step2-CreateOrder'
    );
    if (createRes.ok || createRes.status === 409) {
      return { synced: true, docId: safeOrderId, mode: 'created' };
    }
  }

  // Step 3: If original doc could not be patched without user auth (e.g. Google-signed-in draft),
  // create an idempotent confirmed webhook backup doc so admin never loses a paid order
  const fallbackDocId = `${safeOrderId.slice(0, 110)}-RZP`;
  if ((await isOrderTombstonedRest(safeOrderId)) || (await isOrderTombstonedRest(fallbackDocId))) {
    console.log(`[FirestoreREST] Skipped Step3-FallbackCreate for tombstoned order ${safeOrderId}.`);
    return { synced: false, docId: safeOrderId, mode: 'skipped' };
  }
  const fallbackRes = await runCommit(
    [
      buildCreateWrite(
        fallbackDocId,
        `Auto-confirmed via ${input.sourceNote} for ${safeOrderId} | Razorpay Order: ${input.razorpayOrderId}`
      ),
    ],
    'Step3-FallbackCreate'
  );
  if (fallbackRes.ok || fallbackRes.status === 409) {
    return { synced: true, docId: fallbackDocId, mode: 'fallback_created' };
  }

  return { synced: false, docId: safeOrderId, mode: 'skipped' };
}

interface RazorpayPaymentEntity {
  id?: string;
  order_id?: string;
  amount?: number;
  currency?: string;
  status?: string;
  method?: string;
  email?: string;
  contact?: string;
  created_at?: number;
  notes?: Record<string, unknown>;
}

async function fetchRazorpayOrderPaymentsAndAutoCapture(razorpayOrderId: string): Promise<{
  ok: boolean;
  error?: string;
  capturedPayment?: RazorpayPaymentEntity;
  hasPendingPayment?: boolean;
  hasFailedPayment?: boolean;
  paymentCount?: number;
  orderNotes?: Record<string, string>;
  orderReceipt?: string;
  orderAmountPaise?: number;
}> {
  const keyId = cleanSecret(process.env.RAZORPAY_KEY_ID);
  const keySecret = cleanSecret(process.env.RAZORPAY_KEY_SECRET);
  if (!keyId || !keySecret) {
    return {
      ok: false,
      error: 'Razorpay server credentials (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET) are not configured.',
    };
  }

  const authHeader = `Basic ${Buffer.from(`${keyId}:${keySecret}`, 'utf8').toString('base64')}`;

  const fetchRzpJson = async <T,>(url: string, init?: RequestInit): Promise<{ ok: boolean; status: number; data: T | null }> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const resp = await fetch(url, {
        ...init,
        headers: {
          Accept: 'application/json',
          Authorization: authHeader,
          ...(init?.headers || {}),
        },
        redirect: 'error',
        signal: controller.signal,
      });
      const parsed = (await resp.json().catch(() => null)) as T | null;
      return { ok: resp.ok, status: resp.status, data: parsed };
    } finally {
      clearTimeout(timer);
    }
  };

  const [paymentsRes, orderRes] = await Promise.all([
    fetchRzpJson<{ items?: RazorpayPaymentEntity[]; error?: { description?: string } }>(
      `${RAZORPAY_ORDERS_API_URL}/${encodeURIComponent(razorpayOrderId)}/payments`,
      { method: 'GET' }
    ),
    fetchRzpJson<{
      id?: string;
      amount?: number;
      receipt?: string;
      notes?: Record<string, unknown>;
    }>(`${RAZORPAY_ORDERS_API_URL}/${encodeURIComponent(razorpayOrderId)}`, { method: 'GET' }),
  ]);

  if (!paymentsRes.ok || !paymentsRes.data) {
    return {
      ok: false,
      error:
        paymentsRes.data?.error?.description ||
        `Razorpay order payments lookup failed (HTTP ${paymentsRes.status}).`,
    };
  }

  const orderNotes: Record<string, string> = {};
  if (orderRes.ok && orderRes.data?.notes && typeof orderRes.data.notes === 'object') {
    for (const [k, v] of Object.entries(orderRes.data.notes)) {
      if (v !== undefined && v !== null) {
        orderNotes[k] = String(v).trim();
      }
    }
  }

  const items = Array.isArray(paymentsRes.data.items) ? paymentsRes.data.items : [];
  let captured = items.find((p) => p?.status === 'captured' && typeof p.id === 'string');

  // If a payment is authorized (not yet auto-captured), capture it immediately via Razorpay Capture API
  if (!captured) {
    const authorized = items.find(
      (p) => p?.status === 'authorized' && typeof p.id === 'string' && typeof p.amount === 'number' && p.amount > 0
    );
    if (authorized?.id && authorized.amount) {
      const captureRes = await fetchRzpJson<RazorpayPaymentEntity>(
        `${RAZORPAY_API_BASE}/payments/${encodeURIComponent(authorized.id)}/capture`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            amount: authorized.amount,
            currency: authorized.currency || 'INR',
          }),
        }
      );
      if (captureRes.ok && captureRes.data?.status === 'captured') {
        captured = captureRes.data;
      }
    }
  }

  const hasPendingPayment = !captured && items.some((p) => {
    const st = typeof p?.status === 'string' ? p.status.toLowerCase() : '';
    return st === 'authorized' || st === 'created' || st === 'pending' || st === 'processing';
  });
  const hasFailedPayment = items.some((p) => {
    const st = typeof p?.status === 'string' ? p.status.toLowerCase() : '';
    return st === 'failed';
  });

  return {
    ok: true,
    capturedPayment: captured,
    hasPendingPayment,
    hasFailedPayment,
    paymentCount: items.length,
    orderNotes,
    orderReceipt: orderRes.data?.receipt,
    orderAmountPaise: orderRes.data?.amount,
  };
}

// Allowlisted Courier API hosts only (prevents SSRF)
const FSHIP_HOSTS = {
  production: 'https://capi.fship.in',
  staging: 'https://capi-qc.fship.in',
} as const;

const DELHIVERY_HOSTS = {
  production: 'https://track.delhivery.com',
  staging: 'https://staging-express.delhivery.com',
} as const;

type CourierProvider = 'fship' | 'delhivery';

function cleanSecret(raw: string | undefined): string {
  return (raw || '')
    .trim()
    .replace(/^['"]+|['"]+$/g, '')
    .replace(/^(Token|Bearer)\s+/i, '')
    .trim();
}

function getCourierConfig() {
  const fshipKey = cleanSecret(process.env.FSHIP_API_KEY);
  const delhiveryKey = cleanSecret(process.env.DELHIVERY_API_TOKEN);
  const token = fshipKey || delhiveryKey;

  const providerPref = (process.env.COURIER_PROVIDER || 'auto').trim().toLowerCase();
  const explicitEnv = (process.env.FSHIP_ENV || process.env.DELHIVERY_ENV || '').trim().toLowerCase();
  const env: 'production' | 'staging' = explicitEnv === 'staging' ? 'staging' : 'production';

  const sourcePincode = /^\d{6}$/.test((process.env.SOURCE_PINCODE || '').trim())
    ? (process.env.SOURCE_PINCODE || '').trim()
    : '201016';
  const pickupAddressId = (process.env.FSHIP_PICKUP_ADDRESS_ID || '').trim();
  const pickupLocation = (process.env.DELHIVERY_PICKUP_LOCATION || 'Sahaj Capital Automobile').trim();

  return {
    token,
    providerPref: (providerPref === 'fship' || providerPref === 'delhivery' ? providerPref : 'auto') as
      | 'auto'
      | 'fship'
      | 'delhivery',
    env,
    explicitEnv: Boolean(explicitEnv),
    sourcePincode,
    pickupAddressId,
    pickupLocation,
  };
}

// Helper: call FShip API across allowlisted production/staging hosts & signature header variants
async function callFShipApi(
  apiPath: string,
  payload: Record<string, unknown>
): Promise<{ ok: boolean; status: number; data: Record<string, unknown>; usedEnv: 'production' | 'staging' }> {
  const { token, env, explicitEnv } = getCourierConfig();
  const hostsToTry: Array<{ host: string; envName: 'production' | 'staging' }> =
    explicitEnv
      ? [{ host: FSHIP_HOSTS[env], envName: env }]
      : [
          { host: FSHIP_HOSTS.production, envName: 'production' },
          { host: FSHIP_HOSTS.staging, envName: 'staging' },
        ];

  const signatureVariants = [token, `bearer ${token}`];

  let lastStatus = 502;
  let lastData: Record<string, unknown> = {};
  let lastEnv: 'production' | 'staging' = env;

  for (const { host, envName } of hostsToTry) {
    for (const sig of signatureVariants) {
      const resp = await fetch(`${host}${apiPath}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          signature: sig,
        },
        body: JSON.stringify(payload),
      });

      const text = await resp.text();
      let parsed: Record<string, unknown> = {};
      try {
        parsed = JSON.parse(text) as Record<string, unknown>;
      } catch {
        parsed = { raw: text.slice(0, 200) };
      }

      lastStatus = resp.status;
      lastData = parsed;
      lastEnv = envName;

      // Return immediately if accepted (not 401/403 auth failure)
      if (resp.status !== 401 && resp.status !== 403) {
        const msg = String(parsed.response || parsed.message || '').toLowerCase();
        const isAuthBodyError =
          parsed.status === false &&
          (msg.includes('invalid signature') || msg.includes('unauthorized') || msg.includes('invalid token'));
        if (!isAuthBodyError) {
          return { ok: resp.ok, status: resp.status, data: parsed, usedEnv: envName };
        }
      }
    }
  }

  return { ok: false, status: lastStatus, data: lastData, usedEnv: lastEnv };
}

// Helper: call Direct Delhivery API across allowlisted production/staging hosts
async function callDelhiveryApi(
  apiPath: string,
  options: { method: 'GET' | 'POST'; body?: string; contentType?: string }
): Promise<{ response: globalThis.Response; usedEnv: 'production' | 'staging' }> {
  const { token, env, explicitEnv } = getCourierConfig();
  const headers: Record<string, string> = {
    Authorization: `Token ${token}`,
    Accept: 'application/json',
  };
  if (options.contentType) {
    headers['Content-Type'] = options.contentType;
  }

  const primaryHost = DELHIVERY_HOSTS[env];
  const response = await fetch(`${primaryHost}${apiPath}`, {
    method: options.method,
    headers,
    body: options.body,
  });

  if (response.status === 401 && !explicitEnv && env === 'production') {
    const stagingResp = await fetch(`${DELHIVERY_HOSTS.staging}${apiPath}`, {
      method: options.method,
      headers,
      body: options.body,
    });
    if (stagingResp.status !== 401) {
      return { response: stagingResp, usedEnv: 'staging' };
    }
  }

  return { response, usedEnv: env };
}

function isAffirmative(val: unknown): boolean {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'number') return val === 1;
  const s = String(val || '').trim().toLowerCase();
  return s === 'y' || s === 'yes' || s === 'true' || s === '1' || s === 'available' || s === 'serviceable';
}

// ============================================================================
// Server-side Admin Session & Passcode Verification (scrypt + in-memory token)
// ============================================================================
interface AdminSession {
  createdAt: number;
  expiresAt: number;
}

const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const adminSessions = new Map<string, AdminSession>();

// First-run claimed fallback hash (used only when ADMIN_PASSCODE env var is unset)
let claimedAdminCred: { salt: string; hash: string } | null = null;

function hashPasscode(passcode: string, salt?: string): { salt: string; hash: string } {
  const actualSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, actualSalt, 64).toString('hex');
  return { salt: actualSalt, hash: derived };
}

function safeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function createAdminToken(): string {
  const token = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  adminSessions.set(token, { createdAt: now, expiresAt: now + SESSION_TTL_MS });
  return token;
}

function requireAdminAuth(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Admin authorization required' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const session = adminSessions.get(token);
  if (!session || session.expiresAt < Date.now()) {
    if (session) adminSessions.delete(token);
    res.status(401).json({ error: 'Admin session expired. Please sign in again.' });
    return;
  }
  next();
}

const AUTHORIZED_ADMIN_EMAILS_SERVER = new Set([
  SUPER_ADMIN_EMAIL,
]);

async function isSuperAdminFirebaseToken(authHeader: string | undefined): Promise<boolean> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  const token = authHeader.slice(7).trim();
  if (!token) return false;

  const firebaseApiKey = (FIREBASE_SERVER_CONFIG?.apiKey || '').trim();
  if (!firebaseApiKey) return false;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    try {
      const resp = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseApiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken: token }),
          signal: controller.signal,
        }
      );
      if (!resp.ok) return false;
      const data = (await resp.json()) as {
        users?: Array<{ email?: string; emailVerified?: boolean }>;
      };
      const user = data?.users?.[0];
      const email = typeof user?.email === 'string' ? user.email.trim().toLowerCase() : '';
      return Boolean(user?.emailVerified && email === SUPER_ADMIN_EMAIL);
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return false;
  }
}

async function isAuthorizedAdminToken(authHeader: string | undefined): Promise<boolean> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  const token = authHeader.slice(7).trim();
  if (!token) return false;

  const session = adminSessions.get(token);
  if (session && session.expiresAt >= Date.now()) {
    return true;
  }

  return isSuperAdminFirebaseToken(authHeader);
}

const DEFAULT_MAKE_WEBHOOK_URL =
  'https://hook.eu1.make.com/igoo943i0yc629xfi7r67rasefgb24o3';
const DEFAULT_SHOP_OWNER_EMAIL = 'sahajcapitalautomobile@zohomail.in';
const DEFAULT_GST_BILLING_ADDRESS =
  '82, Gali No. 3, Khasra No. 529, Ram Shyam Enclave, Chipiyana Buzurg, Ghaziabad, Uttar Pradesh 201009';
const DEFAULT_WAREHOUSE_ADDRESS =
  'Flat No. C-605, Tower C, Gardenia Square, Crossings Republik, Ghaziabad, Uttar Pradesh 201016';

const ALLOWED_WEBHOOK_HOSTS = new Set([
  'hook.eu1.make.com',
  'hook.eu2.make.com',
  'hook.us1.make.com',
  'hook.us2.make.com',
  'hook.make.com',
  'hook.integromat.com',
]);
const dispatchedWebhookOrders = new Map<string, number>();
const dispatchedEmailOrders = new Map<string, number>();
interface OrderEmailDispatchState {
  customerEmailSent: boolean;
  ownerEmailSent: boolean;
  emailSentAt?: string;
  updatedAt: number;
}
interface OrderEmailDispatchResult {
  sent: boolean;
  customerSent: boolean;
  ownerSent: boolean;
  emailSentAt?: string;
  skippedDuplicate?: boolean;
}
const dispatchedEmailState = new Map<string, OrderEmailDispatchState>();
const inFlightEmailOrders = new Map<string, Promise<OrderEmailDispatchResult>>();

interface PendingServerOrderRecord {
  razorpayOrderId: string;
  storeOrderId: string;
  createdAt: number;
  customer: {
    fullName: string;
    phone: string;
    email: string;
    street: string;
    city: string;
    state: string;
    pincode: string;
    bikeModel?: string;
  };
  items: ServerOrderItem[];
  subtotal: number;
  discount: number;
  shippingFee: number;
  totalAmount: number;
  paymentMode: 'Online (Razorpay)' | 'Partial COD';
}

interface ConfirmedServerOrderRecord {
  order: ServerOrderRecord;
  razorpayOrderId: string;
  confirmedAt: number;
  firestoreSynced: boolean;
  firestoreDocId: string;
  smsSent: boolean;
  emailSent: boolean;
  customerEmailSent?: boolean;
  ownerEmailSent?: boolean;
  emailSentAt?: string;
}

const pendingRazorpayOrders = new Map<string, PendingServerOrderRecord>();
const confirmedServerOrders = new Map<string, ConfirmedServerOrderRecord>();
const PENDING_ORDER_TTL_MS = 4 * 60 * 60 * 1000; // 4 hours
const CONFIRMED_ORDER_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

function savePendingServerOrder(record: PendingServerOrderRecord): void {
  const now = Date.now();
  if (pendingRazorpayOrders.size > 1500) {
    for (const [k, v] of pendingRazorpayOrders.entries()) {
      if (now - v.createdAt > PENDING_ORDER_TTL_MS) pendingRazorpayOrders.delete(k);
    }
  }
  pendingRazorpayOrders.set(record.razorpayOrderId, record);
}

function getPendingServerOrder(razorpayOrderId: string): PendingServerOrderRecord | null {
  const rec = pendingRazorpayOrders.get(razorpayOrderId);
  if (!rec) return null;
  if (Date.now() - rec.createdAt > PENDING_ORDER_TTL_MS) {
    pendingRazorpayOrders.delete(razorpayOrderId);
    return null;
  }
  return rec;
}

function cacheConfirmedServerOrder(record: ConfirmedServerOrderRecord): void {
  const now = Date.now();
  if (confirmedServerOrders.size > 1500) {
    for (const [k, v] of confirmedServerOrders.entries()) {
      if (now - v.confirmedAt > CONFIRMED_ORDER_TTL_MS) confirmedServerOrders.delete(k);
    }
  }
  confirmedServerOrders.set(record.order.id, record);
  if (record.firestoreDocId && record.firestoreDocId !== record.order.id) {
    confirmedServerOrders.set(record.firestoreDocId, record);
  }
}

function getValidatedWebhookUrlGlobal(): string | null {
  const fromEnv = (process.env.MAKE_WEBHOOK_URL || process.env.ORDER_WEBHOOK_URL || '')
    .trim()
    .replace(/^['"]+|['"]+$/g, '');
  const raw = (fromEnv || DEFAULT_MAKE_WEBHOOK_URL).trim().replace(/^['"]+|['"]+$/g, '');
  if (!raw) {
    console.error('[SMS] Webhook URL is empty (neither MAKE_WEBHOOK_URL nor ORDER_WEBHOOK_URL is set).');
    return null;
  }
  try {
    const parsed = new URL(raw);
    const host = parsed.hostname.toLowerCase();
    if (parsed.protocol !== 'https:') {
      console.error(`[SMS] Rejected webhook URL: protocol must be https (got ${parsed.protocol}).`);
      return null;
    }
    if (!ALLOWED_WEBHOOK_HOSTS.has(host)) {
      console.error(
        `[SMS] Rejected webhook URL host "${host}". Allowed Make.com hosts: ${Array.from(ALLOWED_WEBHOOK_HOSTS).join(', ')}.`
      );
      return null;
    }
    if (!/^\/[a-zA-Z0-9_-]{8,128}$/.test(parsed.pathname)) {
      console.error(`[SMS] Rejected webhook URL path format on host "${host}".`);
      return null;
    }
    return parsed.toString();
  } catch {
    console.error('[SMS] Rejected webhook URL: invalid URL format.');
    return null;
  }
}

function getWebhookHostForLog(webhookUrl: string): string {
  try {
    return new URL(webhookUrl).hostname;
  } catch {
    return 'invalid-host';
  }
}

function normalizeServerPhoneToE164Global(rawPhone: string): string | null {
  const cleaned = String(rawPhone || '').trim().replace(/[^\d+]/g, '');
  if (!cleaned) return null;

  let normalized = '';
  if (cleaned.startsWith('+')) {
    const digitsAfterPlus = cleaned.slice(1).replace(/\D/g, '');
    if (digitsAfterPlus.startsWith('91') && digitsAfterPlus.length === 12) {
      normalized = `+${digitsAfterPlus}`;
    } else if (/^[1-9]\d{7,14}$/.test(digitsAfterPlus)) {
      normalized = `+${digitsAfterPlus}`;
    }
  } else {
    const digitsOnly = cleaned.replace(/\D/g, '');
    if (digitsOnly.length === 10) {
      normalized = `+91${digitsOnly}`;
    } else if (digitsOnly.length === 11 && digitsOnly.startsWith('0')) {
      normalized = `+91${digitsOnly.slice(1)}`;
    } else if (digitsOnly.length === 12 && digitsOnly.startsWith('91')) {
      normalized = `+${digitsOnly}`;
    } else if (/^[1-9]\d{10,14}$/.test(digitsOnly)) {
      normalized = `+${digitsOnly}`;
    }
  }

  return /^\+[1-9]\d{7,14}$/.test(normalized) ? normalized : null;
}

const inFlightWebhookOrders = new Set<string>();

async function dispatchServerOrderSms(params: {
  webhookUrl: string;
  orderNumber: string;
  phone: string;
  customerName: string;
  customerEmail?: string;
  orderAmount: string;
  itemName: string;
  gstBillingAddress?: string;
  pickupAddress?: string;
  rtoAddress?: string;
  paymentMode?: string;
  advancePaid?: string;
  codBalanceDue?: string;
  refundDueIfAny?: string;
}): Promise<{ ok: boolean; duplicate?: boolean; status?: number; error?: string }> {
  const now = Date.now();
  const existingDispatch = dispatchedWebhookOrders.get(params.orderNumber);
  if (existingDispatch && now - existingDispatch < 24 * 60 * 60 * 1000) {
    console.log(`[SMS] Skipped duplicate dispatch for order=${params.orderNumber}`);
    return { ok: true, duplicate: true };
  }
  if (inFlightWebhookOrders.has(params.orderNumber)) {
    console.log(`[SMS] Dispatch already in-flight for order=${params.orderNumber}`);
    return { ok: true, duplicate: true };
  }
  if (dispatchedWebhookOrders.size > 1000) {
    for (const [key, ts] of dispatchedWebhookOrders.entries()) {
      if (now - ts >= 24 * 60 * 60 * 1000) dispatchedWebhookOrders.delete(key);
    }
  }
  inFlightWebhookOrders.add(params.orderNumber);

  const ownerEmail = (process.env.SHOP_OWNER_EMAIL || DEFAULT_SHOP_OWNER_EMAIL).trim();
  const adminPhone = normalizeServerPhoneToE164Global(process.env.ADMIN_SMS_PHONE || '+919548984717') || '+919548984717';
  const payload = {
    phone: params.phone,
    customerPhone: params.phone,
    adminPhone,
    customerName: params.customerName.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 120),
    ...(params.customerEmail ? { customerEmail: params.customerEmail.trim().slice(0, 120) } : {}),
    ownerEmail,
    orderNumber: params.orderNumber,
    orderAmount: params.orderAmount,
    itemName: params.itemName.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 300),
    gstBillingAddress: params.gstBillingAddress || DEFAULT_GST_BILLING_ADDRESS,
    pickupAddress: params.pickupAddress || `${DEFAULT_WAREHOUSE_ADDRESS}, Pincode: 201016`,
    rtoAddress: params.rtoAddress || `${DEFAULT_WAREHOUSE_ADDRESS}, Pincode: 201016`,
    pickupPincode: '201016',
    storePhone: '+91 95489 84717',
    ...(params.paymentMode ? { paymentMode: params.paymentMode } : {}),
    ...(params.advancePaid ? { advancePaid: params.advancePaid } : {}),
    ...(params.codBalanceDue ? { codBalanceDue: params.codBalanceDue } : {}),
    ...(params.refundDueIfAny ? { refundDueIfAny: params.refundDueIfAny } : {}),
  };

  const webhookHost = getWebhookHostForLog(params.webhookUrl);
  console.log(
    `[SMS] Dispatching order=${params.orderNumber} to=${params.phone} admin=${adminPhone} amount=${params.orderAmount} host=${webhookHost}`
  );

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const upstream = await fetch(params.webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/plain, */*',
      },
      body: JSON.stringify(payload),
      redirect: 'error',
      signal: controller.signal,
    });
    const responseBody = await upstream.text().catch(() => '');
    console.log(
      `[SMS] Response order=${params.orderNumber} host=${webhookHost} status=${upstream.status} ok=${upstream.ok} body=${responseBody.slice(0, 300) || '(empty)'}`
    );
    if (!upstream.ok) {
      return {
        ok: false,
        status: upstream.status,
        error: `Webhook HTTP ${upstream.status}: ${responseBody.slice(0, 160) || upstream.statusText}`,
      };
    }
    dispatchedWebhookOrders.set(params.orderNumber, Date.now());
    return { ok: true, status: upstream.status };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    console.error(`[SMS] ERROR order=${params.orderNumber} host=${webhookHost}: ${errMsg}`);
    return { ok: false, error: errMsg || 'Unable to reach order notification webhook.' };
  } finally {
    inFlightWebhookOrders.delete(params.orderNumber);
    clearTimeout(timer);
  }
}

function getSafeFirestoreOrderDocId(orderId: string): string {
  return String(orderId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
}

async function readOrderEmailNotificationStateFromFirestore(
  orderId: string
): Promise<Partial<OrderEmailDispatchState> | null> {
  if (!FIREBASE_SERVER_CONFIG) return null;
  const safeDocId = getSafeFirestoreOrderDocId(orderId);
  if (!safeDocId) return null;

  const { projectId, firestoreDatabaseId } = FIREBASE_SERVER_CONFIG;
  const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(firestoreDatabaseId)}/documents/orders/${encodeURIComponent(
    safeDocId
  )}`;

  const fetchDoc = async (forceRefresh: boolean): Promise<globalThis.Response | null> => {
    const token = await getFirestoreServiceAccessToken(forceRefresh);
    if (!token) return null;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    try {
      return await fetch(docUrl, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
        signal: controller.signal,
      });
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  };

  let resp = await fetchDoc(false);
  if (resp && resp.status === 401) {
    resp = await fetchDoc(true);
  }
  if (!resp || !resp.ok) return null;

  const data = (await resp.json().catch(() => null)) as {
    fields?: {
      notifications?: {
        mapValue?: {
          fields?: {
            customerEmailSent?: { booleanValue?: boolean };
            ownerEmailSent?: { booleanValue?: boolean };
            emailSentAt?: { stringValue?: string };
          };
        };
      };
    };
  } | null;

  const notifFields = data?.fields?.notifications?.mapValue?.fields;
  if (!notifFields) return null;
  return {
    customerEmailSent: Boolean(notifFields.customerEmailSent?.booleanValue),
    ownerEmailSent: Boolean(notifFields.ownerEmailSent?.booleanValue),
    ...(typeof notifFields.emailSentAt?.stringValue === 'string' && notifFields.emailSentAt.stringValue
      ? { emailSentAt: notifFields.emailSentAt.stringValue }
      : {}),
  };
}

async function saveOrderEmailNotificationStateToFirestore(
  orderId: string,
  state: OrderEmailDispatchState
): Promise<boolean> {
  if (!FIREBASE_SERVER_CONFIG) return false;
  const safeDocId = getSafeFirestoreOrderDocId(orderId);
  if (!safeDocId) return false;

  const { projectId, firestoreDatabaseId } = FIREBASE_SERVER_CONFIG;
  const patchUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(firestoreDatabaseId)}/documents/orders/${encodeURIComponent(
    safeDocId
  )}?updateMask.fieldPaths=notifications&currentDocument.exists=true`;

  const body = JSON.stringify({
    fields: {
      notifications: {
        mapValue: {
          fields: {
            customerEmailSent: { booleanValue: Boolean(state.customerEmailSent) },
            ownerEmailSent: { booleanValue: Boolean(state.ownerEmailSent) },
            ...(state.emailSentAt ? { emailSentAt: { stringValue: state.emailSentAt.slice(0, 64) } } : {}),
          },
        },
      },
    },
  });

  const patchDoc = async (forceRefresh: boolean): Promise<globalThis.Response | null> => {
    const token = await getFirestoreServiceAccessToken(forceRefresh);
    if (!token) return null;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    try {
      return await fetch(patchUrl, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body,
        signal: controller.signal,
      });
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  };

  let resp = await patchDoc(false);
  if (resp && resp.status === 401) {
    resp = await patchDoc(true);
  }
  return Boolean(resp && resp.ok);
}

async function dispatchServerOrderEmails(
  order: ServerOrderRecord
): Promise<OrderEmailDispatchResult> {
  const orderId = String(order?.id || '').trim();
  if (!orderId) {
    return { sent: false, customerSent: false, ownerSent: false };
  }

  // Synchronous in-flight guard prevents concurrent verify-payment + /api/notify-order calls
  // from dispatching duplicate EmailJS requests for the same order ID.
  const activePromise = inFlightEmailOrders.get(orderId);
  if (activePromise) {
    console.log(`[EmailJS] Skipped duplicate for ${orderId}`);
    const settled = await activePromise;
    return { ...settled, skippedDuplicate: true };
  }

  const runDispatch = async (): Promise<OrderEmailDispatchResult> => {
    const now = Date.now();
    const cachedState = dispatchedEmailState.get(orderId);
    const firestoreState = await readOrderEmailNotificationStateFromFirestore(orderId);

    const prevState: OrderEmailDispatchState = {
      customerEmailSent: Boolean(
        (cachedState && now - cachedState.updatedAt < 24 * 60 * 60 * 1000 && cachedState.customerEmailSent) ||
          firestoreState?.customerEmailSent
      ),
      ownerEmailSent: Boolean(
        (cachedState && now - cachedState.updatedAt < 24 * 60 * 60 * 1000 && cachedState.ownerEmailSent) ||
          firestoreState?.ownerEmailSent
      ),
      emailSentAt: cachedState?.emailSentAt || firestoreState?.emailSentAt,
      updatedAt: now,
    };

    const serviceId = (process.env.EMAILJS_SERVICE_ID || process.env.VITE_EMAILJS_SERVICE_ID || 'service_7e4m0on').trim();
    const templateId = (process.env.EMAILJS_TEMPLATE_ID || process.env.VITE_EMAILJS_TEMPLATE_ID || 'template_tlmj7qq').trim();
    const publicKey = (process.env.EMAILJS_PUBLIC_KEY || process.env.VITE_EMAILJS_PUBLIC_KEY || 'VQJkhVaerIXMbcsiD').trim();
    const privateKey = cleanSecret(process.env.EMAILJS_PRIVATE_KEY);
    const ownerEmail = (process.env.SHOP_OWNER_EMAIL || DEFAULT_SHOP_OWNER_EMAIL).trim();
    const customerEmail = (order.customer.email || '').trim();

    const hasValidCustomerEmail = Boolean(customerEmail && customerEmail.includes('@'));
    const hasDistinctOwnerEmail = Boolean(
      ownerEmail &&
        ownerEmail.includes('@') &&
        ownerEmail.toLowerCase() !== customerEmail.toLowerCase()
    );

    const recipients: Array<{ email: string; isOwner: boolean }> = [];
    if (hasValidCustomerEmail && !prevState.customerEmailSent) {
      recipients.push({ email: customerEmail, isOwner: false });
    }
    if (hasDistinctOwnerEmail && !prevState.ownerEmailSent) {
      recipients.push({ email: ownerEmail, isOwner: true });
    }

    if (recipients.length === 0) {
      if (prevState.customerEmailSent || prevState.ownerEmailSent) {
        console.log(`[EmailJS] Skipped duplicate for ${orderId}`);
        dispatchedEmailState.set(orderId, prevState);
        dispatchedEmailOrders.set(orderId, now);
        return {
          sent: true,
          customerSent: prevState.customerEmailSent,
          ownerSent: prevState.ownerEmailSent,
          emailSentAt: prevState.emailSentAt,
          skippedDuplicate: true,
        };
      }
      console.warn(
        `[EmailJS] Skipped order=${orderId}: no valid unsent recipients.`
      );
      return { sent: false, customerSent: false, ownerSent: false };
    }

    if (!serviceId || !templateId || !publicKey) {
      console.warn(
        `[EmailJS] Skipped order=${orderId}: serviceId=${serviceId ? 'SET' : 'MISSING'} templateId=${templateId ? 'SET' : 'MISSING'} publicKey=${publicKey ? 'SET' : 'MISSING'}`
      );
      return {
        sent: prevState.customerEmailSent || prevState.ownerEmailSent,
        customerSent: prevState.customerEmailSent,
        ownerSent: prevState.ownerEmailSent,
        emailSentAt: prevState.emailSentAt,
      };
    }

    console.log(
      `[EmailJS] Dispatching order=${orderId} service=${serviceId} template=${templateId} privateKey=${privateKey ? 'SET' : 'MISSING'} recipients=${recipients.map((r) => `${r.isOwner ? 'admin' : 'customer'}:${r.email}`).join(', ')}`
    );

    const orderedItemsText = order.items
      .map(
        (item) =>
          `${item.name}${item.partNumber ? ` (${item.partNumber})` : ''} x ${item.quantity} - Rs.${(
            item.price * item.quantity
          ).toLocaleString('en-IN')}`
      )
      .join('\n');

    const deliveryAddress = [
      order.customer.street,
      order.customer.city,
      order.customer.state,
      order.customer.pincode ? `PIN - ${order.customer.pincode}` : '',
    ]
      .filter(Boolean)
      .join(', ');

    const customerName = order.customer.fullName || 'Customer';
    const emailGst = computeServerInclusiveGst(order.subtotal, order.discount, order.gstPercent || 18);
    const isIntraState =
      !order.customer.state?.trim() ||
      order.customer.state.trim().toLowerCase().includes('uttar pradesh');
    const halfGst = roundServerCurrency2(emailGst.gstAmount / 2);
    const gstSummaryText = isIntraState
      ? `CGST (9%): Rs.${halfGst.toFixed(2)} + SGST (9%): Rs.${roundServerCurrency2(emailGst.gstAmount - halfGst).toFixed(2)} (Incl.)`
      : `IGST (18%): Rs.${emailGst.gstAmount.toFixed(2)} (Incl.)`;

    const baseTemplateParams = {
      to_name: customerName,
      customer_name: customerName,
      name: customerName,
      customer_phone: order.customer.phone || '',
      phone: order.customer.phone || '',
      customer_email: customerEmail,
      owner_email: ownerEmail,
      reply_to: ownerEmail,
      from_email: 'sahajcapitalautomobileindia@gmail.com',
      order_id: orderId,
      invoice_number: order.invoiceNumber || `INV-${orderId}`,
      taxable_value: `Rs.${emailGst.taxableValue.toLocaleString('en-IN')}`,
      gst_percent: `${emailGst.gstPercent}%`,
      gst_amount: `Rs.${emailGst.gstAmount.toLocaleString('en-IN')}`,
      gst_summary: gstSummaryText,
      items: orderedItemsText,
      order_items: orderedItemsText,
      subtotal: `Rs.${order.subtotal.toLocaleString('en-IN')}`,
      discount: `Rs.${order.discount.toLocaleString('en-IN')}`,
      shipping_charge: `Rs.${order.shippingFee.toLocaleString('en-IN')}`,
      shipping_fee: `Rs.${order.shippingFee.toLocaleString('en-IN')}`,
      shipping: `Rs.${order.shippingFee.toLocaleString('en-IN')}`,
      total_amount: `Rs.${order.total.toLocaleString('en-IN')}`,
      total: `Rs.${order.total.toLocaleString('en-IN')}`,
      payment_method: order.paymentMethod.toUpperCase(),
      payment_mode: order.paymentMode,
      advance_paid: `Rs.${order.advancePaid.toLocaleString('en-IN')}`,
      cod_balance_due: `Rs.${order.codBalanceDue.toLocaleString('en-IN')}`,
      refund_due_if_any: `Rs.${order.refundDueIfAny.toLocaleString('en-IN')}`,
      delivery_address: deliveryAddress,
      address: deliveryAddress,
      store_name: 'Sahaj Capital Automobile',
      store_phone: '+91 95489 84717 (0120 4214877)',
      gstin: '09BJDPT6746B1Z0',
      gst_billing_address: order.gstBillingAddress,
      gstBillingAddress: order.gstBillingAddress,
      pickup_address: order.pickupAddress,
      pickupAddress: order.pickupAddress,
      rto_address: order.rtoAddress,
      rtoAddress: order.rtoAddress,
      pickup_pincode: '201016',
    };

    let customerSent = prevState.customerEmailSent;
    let ownerSent = prevState.ownerEmailSent;
    let newlySentAny = false;

    await Promise.all(
      recipients.map(async ({ email, isOwner }) => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 10000);
        try {
          const res = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Origin: 'https://sahajcapitalautomobile.com',
            },
            body: JSON.stringify({
              service_id: serviceId,
              template_id: templateId,
              user_id: publicKey,
              ...(privateKey ? { accessToken: privateKey } : {}),
              template_params: {
                ...baseTemplateParams,
                to_email: email,
                email,
                user_email: email,
                ...(isOwner ? { to_name: `Sahaj Capital Automobile (New Order · ${customerName})` } : {}),
              },
            }),
            redirect: 'error',
            signal: controller.signal,
          });
          const responseBody = await res.text().catch(() => '');
          console.log(
            `[EmailJS] Response order=${orderId} role=${isOwner ? 'admin' : 'customer'} to=${email} status=${res.status} ok=${res.ok} body=${responseBody.slice(0, 300) || '(empty)'}`
          );
          if (res.ok) {
            newlySentAny = true;
            if (isOwner) ownerSent = true;
            else customerSent = true;
          } else if (res.status === 403 && /non-browser|private/i.test(responseBody)) {
            console.error(
              '[EmailJS] ACTION REQUIRED: Enable "Allow EmailJS API for non-browser applications" in EmailJS Dashboard -> Account -> Security, and verify EMAILJS_PRIVATE_KEY is set on Render.'
            );
          }
        } catch (err) {
          console.error(
            `[EmailJS] ERROR order=${orderId} role=${isOwner ? 'admin' : 'customer'} to=${email}: ${err instanceof Error ? err.message : String(err)}`
          );
        } finally {
          clearTimeout(timer);
        }
      })
    );

    const anySent = customerSent || ownerSent;
    const emailSentAt = prevState.emailSentAt || (anySent ? new Date().toISOString() : undefined);
    if (anySent) {
      const nextState: OrderEmailDispatchState = {
        customerEmailSent: customerSent,
        ownerEmailSent: ownerSent,
        emailSentAt,
        updatedAt: Date.now(),
      };
      if (dispatchedEmailState.size > 1000) {
        for (const [k, st] of dispatchedEmailState.entries()) {
          if (now - st.updatedAt >= 24 * 60 * 60 * 1000) dispatchedEmailState.delete(k);
        }
      }
      dispatchedEmailState.set(orderId, nextState);
      if (dispatchedEmailOrders.size > 1000) {
        for (const [k, ts] of dispatchedEmailOrders.entries()) {
          if (now - ts >= 24 * 60 * 60 * 1000) dispatchedEmailOrders.delete(k);
        }
      }
      dispatchedEmailOrders.set(orderId, now);
      if (newlySentAny) {
        await saveOrderEmailNotificationStateToFirestore(orderId, nextState).catch(() => false);
      }
    }

    return {
      sent: anySent,
      customerSent,
      ownerSent,
      emailSentAt,
      skippedDuplicate: false,
    };
  };

  const dispatchPromise = runDispatch().finally(() => {
    inFlightEmailOrders.delete(orderId);
  });
  inFlightEmailOrders.set(orderId, dispatchPromise);
  return dispatchPromise;
}

async function fetchRazorpayPaymentById(paymentId: string): Promise<RazorpayPaymentEntity | null> {
  const keyId = cleanSecret(process.env.RAZORPAY_KEY_ID);
  const keySecret = cleanSecret(process.env.RAZORPAY_KEY_SECRET);
  if (!keyId || !keySecret || !/^[a-zA-Z0-9_]{6,64}$/.test(paymentId)) return null;

  const authHeader = `Basic ${Buffer.from(`${keyId}:${keySecret}`, 'utf8').toString('base64')}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(`${RAZORPAY_API_BASE}/payments/${encodeURIComponent(paymentId)}`, {
      method: 'GET',
      headers: { Accept: 'application/json', Authorization: authHeader },
      redirect: 'error',
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return (await res.json().catch(() => null)) as RazorpayPaymentEntity | null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function finalizeServerConfirmedOrder(params: {
  razorpayOrderId: string;
  paymentId: string;
  capturedPayment?: RazorpayPaymentEntity;
  orderNotes?: Record<string, string>;
  orderReceipt?: string;
  pendingFallback?: Partial<PendingServerOrderRecord>;
  sourceNote: string;
  skipNotifications?: boolean;
  orderDateIso?: string;
}): Promise<ConfirmedServerOrderRecord> {
  const {
    razorpayOrderId,
    paymentId,
    capturedPayment,
    orderNotes = {},
    orderReceipt = '',
    pendingFallback,
    sourceNote,
    skipNotifications = false,
    orderDateIso,
  } = params;

  const storedPending = getPendingServerOrder(razorpayOrderId);
  const storeOrderId = (
    storedPending?.storeOrderId ||
    pendingFallback?.storeOrderId ||
    orderNotes.order_doc_id ||
    orderNotes.order_id ||
    orderReceipt ||
    `SCA-ORD-${razorpayOrderId.slice(-6).toUpperCase()}`
  )
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 64) || `SCA-ORD-${razorpayOrderId.slice(-6).toUpperCase()}`;

  // Return cached record if already finalized & synced to Firestore;
  // HOWEVER if notifications were previously skipped or failed, retry the missing channel(s)!
  const alreadyCached = confirmedServerOrders.get(storeOrderId);
  if (alreadyCached && alreadyCached.order.razorpayPaymentId === paymentId && alreadyCached.firestoreSynced) {
    upsertOrderIntoRbacSnapshot(alreadyCached.order as unknown as Record<string, unknown>);
    if (!skipNotifications && (!alreadyCached.smsSent || !alreadyCached.emailSent)) {
      const retryWebhookUrl = getValidatedWebhookUrlGlobal();
      const retryPhone = normalizeServerPhoneToE164Global(alreadyCached.order.customer.phone);
      const retryItems =
        alreadyCached.order.items
          .map((i) => `${i.quantity > 1 ? `${i.quantity}x ` : ''}${i.name}`)
          .join(', ') || 'Motorcycle Spare Parts';
      const [retrySms, retryEmail] = await Promise.all([
        !alreadyCached.smsSent && retryWebhookUrl && retryPhone
          ? dispatchServerOrderSms({
              webhookUrl: retryWebhookUrl,
              orderNumber: alreadyCached.order.id,
              phone: retryPhone,
              customerName: alreadyCached.order.customer.fullName,
              customerEmail: alreadyCached.order.customer.email,
              orderAmount: String(Math.round(alreadyCached.order.total)),
              itemName: retryItems,
              paymentMode: alreadyCached.order.paymentMode,
              advancePaid: String(Math.round(alreadyCached.order.advancePaid)),
              codBalanceDue: String(Math.round(alreadyCached.order.codBalanceDue)),
              refundDueIfAny: String(Math.round(alreadyCached.order.refundDueIfAny)),
            })
          : Promise.resolve({ ok: alreadyCached.smsSent }),
        !alreadyCached.emailSent
          ? dispatchServerOrderEmails(alreadyCached.order)
          : Promise.resolve({
              sent: true,
              customerSent: Boolean(alreadyCached.customerEmailSent),
              ownerSent: Boolean(alreadyCached.ownerEmailSent),
              emailSentAt: alreadyCached.emailSentAt,
              skippedDuplicate: true,
            }),
      ]);
      alreadyCached.smsSent = alreadyCached.smsSent || Boolean(retrySms.ok);
      alreadyCached.emailSent = alreadyCached.emailSent || Boolean(retryEmail.sent);
      alreadyCached.customerEmailSent = Boolean(alreadyCached.customerEmailSent || retryEmail.customerSent);
      alreadyCached.ownerEmailSent = Boolean(alreadyCached.ownerEmailSent || retryEmail.ownerSent);
      if (!alreadyCached.emailSentAt && retryEmail.emailSentAt) {
        alreadyCached.emailSentAt = retryEmail.emailSentAt;
      }
      cacheConfirmedServerOrder(alreadyCached);
    }
    return alreadyCached;
  }

  const isPartialCod =
    storedPending?.paymentMode === 'Partial COD' ||
    pendingFallback?.paymentMode === 'Partial COD' ||
    orderNotes.payment_method === 'Partial COD' ||
    orderNotes.payment_mode === 'Partial COD';

  const paidAmountRupees = capturedPayment?.amount
    ? Math.round(Number(capturedPayment.amount) / 100)
    : Number(storedPending?.totalAmount ?? pendingFallback?.totalAmount ?? orderNotes.total) || (isPartialCod ? 150 : 0);

  const total = Math.max(
    0,
    Math.round(Number(storedPending?.totalAmount ?? pendingFallback?.totalAmount ?? orderNotes.total) || paidAmountRupees)
  );
  const subtotal = Math.max(
    0,
    Math.round(Number(storedPending?.subtotal ?? pendingFallback?.subtotal ?? orderNotes.subtotal) || total)
  );
  const discount = Math.max(
    0,
    Math.round(Number(storedPending?.discount ?? pendingFallback?.discount ?? orderNotes.discount) || 0)
  );
  const shippingFee = Math.max(
    0,
    Math.round(Number(storedPending?.shippingFee ?? pendingFallback?.shippingFee ?? orderNotes.shipping_fee) || 0)
  );

  const customer = {
    fullName: (
      storedPending?.customer.fullName ||
      pendingFallback?.customer?.fullName ||
      orderNotes.customer_name ||
      'Razorpay Customer'
    )
      .trim()
      .slice(0, 120),
    phone: (
      storedPending?.customer.phone ||
      pendingFallback?.customer?.phone ||
      orderNotes.customer_phone ||
      capturedPayment?.contact ||
      '+91 9548984717'
    )
      .trim()
      .slice(0, 30),
    email: (
      storedPending?.customer.email ||
      pendingFallback?.customer?.email ||
      orderNotes.customer_email ||
      capturedPayment?.email ||
      ''
    )
      .trim()
      .slice(0, 120),
    street: (
      storedPending?.customer.street ||
      pendingFallback?.customer?.street ||
      orderNotes.customer_address ||
      'Confirmed via Razorpay Checkout'
    )
      .trim()
      .slice(0, 300),
    city: (
      storedPending?.customer.city ||
      pendingFallback?.customer?.city ||
      orderNotes.customer_city ||
      'India'
    )
      .trim()
      .slice(0, 100),
    state: (
      storedPending?.customer.state ||
      pendingFallback?.customer?.state ||
      orderNotes.customer_state ||
      'India'
    )
      .trim()
      .slice(0, 100),
    pincode: (
      storedPending?.customer.pincode ||
      pendingFallback?.customer?.pincode ||
      orderNotes.customer_pincode ||
      '201016'
    )
      .trim()
      .slice(0, 12),
    ...((storedPending?.customer.bikeModel || pendingFallback?.customer?.bikeModel)
      ? {
          bikeModel: String(storedPending?.customer.bikeModel || pendingFallback?.customer?.bikeModel || '')
            .trim()
            .slice(0, 120),
        }
      : {}),
  };

  const resolvedItems: ServerOrderItem[] =
    storedPending?.items && storedPending.items.length > 0
      ? storedPending.items
      : pendingFallback?.items && pendingFallback.items.length > 0
        ? pendingFallback.items
        : [
            {
              id: 'rzp-callback-item',
              name: (orderNotes.items_summary || 'Motorcycle Spare Parts').slice(0, 180),
              partNumber: razorpayOrderId.slice(0, 40),
              price: total,
              quantity: 1,
              imageUrl: '',
            },
          ];

  const resolvedDateIso =
    orderDateIso ||
    (capturedPayment?.created_at && Number.isFinite(capturedPayment.created_at)
      ? new Date(capturedPayment.created_at * 1000).toISOString()
      : new Date().toISOString());
  const advancePaid = isPartialCod ? 150 : total;
  const codBalanceDue = isPartialCod ? Math.max(0, total - 150) : 0;
  const refundDueIfAny = isPartialCod ? Math.max(0, 150 - total) : 0;
  const transactionRef = isPartialCod ? `RZP-ADV: ${paymentId}` : `RZP: ${paymentId}`;

  const serverGst = computeServerInclusiveGst(subtotal, discount, 18);
  const order: ServerOrderRecord = {
    id: storeOrderId,
    invoiceNumber: `INV-${storeOrderId}`.slice(0, 64),
    date: resolvedDateIso,
    customer,
    items: resolvedItems,
    subtotal,
    discount,
    shippingFee,
    total,
    gstMode: 'inclusive',
    gstPercent: 18,
    gstAmount: serverGst.gstAmount,
    paymentMethod: isPartialCod ? 'Partial COD' : 'Online (Razorpay)',
    paymentMode: isPartialCod ? 'Partial COD' : 'Full Prepaid',
    paymentStatus: isPartialCod ? 'Partial Paid' : 'Paid',
    advancePaid,
    codBalanceDue,
    refundDueIfAny,
    orderStatus: 'confirmed',
    status: 'Confirmed',
    transactionRef,
    razorpayPaymentId: paymentId,
    razorpay_payment_id: paymentId,
    paidAt: resolvedDateIso,
    gstBillingAddress: DEFAULT_GST_BILLING_ADDRESS,
    pickupAddress: `${DEFAULT_WAREHOUSE_ADDRESS}, Pincode: 201016`,
    rtoAddress: `${DEFAULT_WAREHOUSE_ADDRESS}, Pincode: 201016`,
    notes: `${sourceNote} | Razorpay Order: ${razorpayOrderId}`,
    statusHistory: [
      {
        status: 'confirmed',
        title: isPartialCod ? 'Partial COD Confirmed (Rs.150 Token Paid)' : 'Payment Confirmed',
        timestamp: resolvedDateIso,
        description: `${sourceNote} · Payment ID: ${paymentId}`,
        done: true,
      },
    ],
  };

  // Ensure Executive RBAC snapshot reflects this confirmed order immediately
  upsertOrderIntoRbacSnapshot(order as unknown as Record<string, unknown>);

  // Persist confirmed order to Firestore + dispatch SMS & Email notifications in parallel
  const webhookUrl = getValidatedWebhookUrlGlobal();
  const customerPhoneE164 = normalizeServerPhoneToE164Global(customer.phone);
  const itemSummary =
    resolvedItems.map((i) => `${i.quantity > 1 ? `${i.quantity}x ` : ''}${i.name}`).join(', ') ||
    orderNotes.items_summary ||
    'Motorcycle Spare Parts';

  if (!skipNotifications && (!webhookUrl || !customerPhoneE164)) {
    console.warn(
      `[FinalizeOrder] Skipped SMS for order=${storeOrderId}: webhookUrl=${webhookUrl ? 'OK' : 'MISSING/INVALID'} rawPhone="${customer.phone}" normalizedPhone=${customerPhoneE164 || 'INVALID'}`
    );
  }

  const [syncRes, smsRes, emailRes] = await Promise.all([
    persistConfirmedOrderToFirestoreRest({
      orderId: storeOrderId,
      paymentId,
      razorpayOrderId,
      amountRupees: paidAmountRupees,
      isPartialCod,
      customer,
      items: resolvedItems,
      subtotal,
      discount,
      shippingFee,
      total,
      orderDateIso: resolvedDateIso,
      sourceNote,
    }).catch((err) => {
      console.error('[FinalizeOrder] Firestore persist error:', err);
      return { synced: false, docId: storeOrderId, mode: 'skipped' as const };
    }),
    !skipNotifications && webhookUrl && customerPhoneE164
      ? dispatchServerOrderSms({
          webhookUrl,
          orderNumber: storeOrderId,
          phone: customerPhoneE164,
          customerName: customer.fullName,
          customerEmail: customer.email,
          orderAmount: String(Math.round(total)),
          itemName: itemSummary,
          paymentMode: order.paymentMode,
          advancePaid: String(Math.round(advancePaid)),
          codBalanceDue: String(Math.round(codBalanceDue)),
          refundDueIfAny: String(Math.round(refundDueIfAny)),
        })
      : Promise.resolve({ ok: false }),
    !skipNotifications
      ? dispatchServerOrderEmails(order)
      : Promise.resolve<OrderEmailDispatchResult>({ sent: false, customerSent: false, ownerSent: false }),
  ]);

  pendingRazorpayOrders.delete(razorpayOrderId);

  // Guarantee notifications state is persisted onto the newly created Firestore order doc
  // if the parallel PATCH ran before Step2-CreateOrder/Step3-FallbackCreate completed.
  if (syncRes.synced && (emailRes.customerSent || emailRes.ownerSent)) {
    void saveOrderEmailNotificationStateToFirestore(syncRes.docId, {
      customerEmailSent: Boolean(emailRes.customerSent),
      ownerEmailSent: Boolean(emailRes.ownerSent),
      emailSentAt: emailRes.emailSentAt || new Date().toISOString(),
      updatedAt: Date.now(),
    }).catch(() => false);
  }

  const confirmedRecord: ConfirmedServerOrderRecord = {
    order,
    razorpayOrderId,
    confirmedAt: Date.now(),
    firestoreSynced: syncRes.synced,
    firestoreDocId: syncRes.docId,
    smsSent: Boolean(smsRes.ok),
    emailSent: Boolean(emailRes.sent),
    customerEmailSent: Boolean(emailRes.customerSent),
    ownerEmailSent: Boolean(emailRes.ownerSent),
    emailSentAt: emailRes.emailSentAt,
  };
  cacheConfirmedServerOrder(confirmedRecord);
  return confirmedRecord;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // CORS middleware: full credentialed access for storefront/GitHub Pages/preview origins,
  // and open non-credentialed access for public checkout/health endpoints so payments never fail CORS
  const corsOptionsDelegate: CorsOptionsDelegate<Request> = (req, callback) => {
    const origin = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
    const reqPath = req.path || '';
    const isAdminRoute = ADMIN_ROUTE_PREFIXES.some((prefix) => reqPath.startsWith(prefix));

    const baseOpts: CorsOptions = {
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'x-fship-signature'],
      maxAge: 86400,
      optionsSuccessStatus: 204,
    };

    if (!origin || isTrustedStorefrontOrigin(origin)) {
      callback(null, { ...baseOpts, origin: true, credentials: true });
      return;
    }

    if (!isAdminRoute) {
      callback(null, { ...baseOpts, origin: '*', credentials: false });
      return;
    }

    callback(null, { ...baseOpts, origin: false, credentials: false });
  };

  app.use(cors(corsOptionsDelegate));
  app.options('*', cors(corsOptionsDelegate));

  // Track already-processed Razorpay webhook payment IDs to guarantee idempotency
  const processedWebhookPayments = new Set<string>();

  // --------------------------------------------------------------------------
  // Razorpay Webhook Route (MUST be mounted BEFORE express.json() for raw body HMAC verification)
  // --------------------------------------------------------------------------
  app.post(
    '/api/razorpay/webhook',
    express.raw({ type: 'application/json', limit: '1mb' }),
    async (req: Request, res: Response) => {
      const webhookSecret = cleanSecret(process.env.RAZORPAY_WEBHOOK_SECRET);
      if (!webhookSecret) {
        res.status(503).json({
          ok: false,
          configured: false,
          error: 'RAZORPAY_WEBHOOK_SECRET is not configured on the server.',
        });
        return;
      }

      const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(String(req.body || ''), 'utf8');
      const signature =
        typeof req.headers['x-razorpay-signature'] === 'string'
          ? req.headers['x-razorpay-signature'].trim()
          : '';

      if (!signature || !/^[a-fA-F0-9]{64}$/.test(signature)) {
        res.status(400).json({ ok: false, error: 'Missing or invalid x-razorpay-signature header.' });
        return;
      }

      const expectedSig = crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex');
      if (!safeEqualHex(expectedSig.toLowerCase(), signature.toLowerCase())) {
        res.status(400).json({ ok: false, error: 'Invalid webhook signature.' });
        return;
      }

      let eventPayload: {
        event?: string;
        payload?: {
          payment?: { entity?: RazorpayPaymentEntity };
          order?: { entity?: { id?: string; amount?: number; receipt?: string; notes?: Record<string, unknown> } };
        };
      } = {};

      try {
        eventPayload = JSON.parse(rawBody.toString('utf8')) as typeof eventPayload;
      } catch {
        res.status(400).json({ ok: false, error: 'Malformed webhook JSON payload.' });
        return;
      }

      const eventType = String(eventPayload.event || '').trim();
      const supportedEvents = new Set(['payment.captured', 'order.paid', 'payment.authorized']);
      if (!supportedEvents.has(eventType)) {
        res.json({ ok: true, ignored: true, event: eventType });
        return;
      }

      const paymentEntity = eventPayload.payload?.payment?.entity;
      const orderEntity = eventPayload.payload?.order?.entity;
      let paymentId = typeof paymentEntity?.id === 'string' ? paymentEntity.id.trim() : '';
      const razorpayOrderId = (
        (typeof paymentEntity?.order_id === 'string' ? paymentEntity.order_id : '') ||
        (typeof orderEntity?.id === 'string' ? orderEntity.id : '')
      ).trim();

      if (!razorpayOrderId || !/^order_[a-zA-Z0-9]{6,40}$/.test(razorpayOrderId)) {
        res.json({ ok: true, ignored: true, reason: 'No valid Razorpay order_id on webhook event.' });
        return;
      }

      // If payment.authorized arrived before capture, capture & fetch order notes authoritatively
      let capturedPayment: RazorpayPaymentEntity | undefined =
        paymentEntity?.status === 'captured' ? paymentEntity : undefined;
      let authoritativeOrderNotes: Record<string, string> = {};
      let orderReceipt = typeof orderEntity?.receipt === 'string' ? orderEntity.receipt : '';

      if (eventType === 'payment.authorized' || !capturedPayment || !orderEntity?.notes) {
        const lookup = await fetchRazorpayOrderPaymentsAndAutoCapture(razorpayOrderId);
        if (lookup.ok) {
          if (lookup.capturedPayment) capturedPayment = lookup.capturedPayment;
          if (lookup.orderNotes) authoritativeOrderNotes = lookup.orderNotes;
          if (lookup.orderReceipt) orderReceipt = lookup.orderReceipt;
        }
      }

      if (!capturedPayment?.id) {
        res.json({ ok: true, captured: false, event: eventType });
        return;
      }
      paymentId = capturedPayment.id;

      if (processedWebhookPayments.has(paymentId)) {
        res.json({ ok: true, duplicate: true, paymentId });
        return;
      }
      if (processedWebhookPayments.size > 2000) {
        processedWebhookPayments.clear();
      }
      processedWebhookPayments.add(paymentId);

      const mergedNotes: Record<string, string> = { ...authoritativeOrderNotes };
      for (const src of [orderEntity?.notes, capturedPayment.notes, paymentEntity?.notes]) {
        if (src && typeof src === 'object') {
          for (const [k, v] of Object.entries(src)) {
            if (v !== undefined && v !== null && String(v).trim()) {
              mergedNotes[k] = String(v).trim();
            }
          }
        }
      }

      const finalized = await finalizeServerConfirmedOrder({
        razorpayOrderId,
        paymentId,
        capturedPayment,
        orderNotes: mergedNotes,
        orderReceipt,
        sourceNote: `Razorpay Webhook (${eventType})`,
      });

      res.json({
        ok: true,
        processed: true,
        orderId: finalized.order.id,
        paymentId,
        firestoreSynced: finalized.firestoreSynced,
        smsSent: finalized.smsSent,
        emailSent: finalized.emailSent,
      });
    }
  );

  const jsonParser1mb = express.json({ limit: '1mb' });
  const jsonParser12mb = express.json({ limit: '12mb' });
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.path === '/api/admin/convert-image-to-webp') {
      jsonParser12mb(req, res, next);
      return;
    }
    jsonParser1mb(req, res, next);
  });
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', service: 'Sahaj Capital Automobile API' });
  });

  // --------------------------------------------------------------------------
  // Razorpay Mobile Hosted Redirect Callback (POST application/x-www-form-urlencoded)
  // --------------------------------------------------------------------------
  const PRODUCTION_FRONTEND_ORIGIN = 'https://sahajcapitalautomobile.com';

  function resolveSafeFrontendRedirectOrigin(rawOrigin: unknown): string {
    if (typeof rawOrigin === 'string' && rawOrigin.trim()) {
      const candidate = rawOrigin.trim().replace(/\/+$/, '');
      if (isTrustedStorefrontOrigin(candidate)) {
        return candidate;
      }
    }
    return PRODUCTION_FRONTEND_ORIGIN;
  }

  function escapeHtml(value: unknown): string {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  const handleRazorpayRedirectCallback = async (req: Request, res: Response) => {
    const redirectOrigin = resolveSafeFrontendRedirectOrigin(req.query?.return_origin);
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const query = (req.query && typeof req.query === 'object' ? req.query : {}) as Record<string, unknown>;

    const razorpayPaymentId = String(body.razorpay_payment_id || query.razorpay_payment_id || '').trim();
    const razorpayOrderId = String(body.razorpay_order_id || query.razorpay_order_id || '').trim();
    const razorpaySignature = String(body.razorpay_signature || query.razorpay_signature || '').trim();
    const hasErrorPayload = Boolean(body.error || body['error[code]'] || query['error[code]']);

    // Handle Razorpay failure/cancellation callback payloads cleanly without leaking internal errors
    if (hasErrorPayload || !razorpayPaymentId || !razorpayOrderId || !razorpaySignature) {
      res.redirect(303, `${redirectOrigin}/?payment_failed=cancelled`);
      return;
    }

    if (
      !/^[a-zA-Z0-9_]{6,64}$/.test(razorpayOrderId) ||
      !/^[a-zA-Z0-9_]{6,64}$/.test(razorpayPaymentId) ||
      !/^[a-fA-F0-9]{64}$/.test(razorpaySignature)
    ) {
      res.redirect(303, `${redirectOrigin}/?payment_failed=invalid_params`);
      return;
    }

    const keySecret = cleanSecret(process.env.RAZORPAY_KEY_SECRET);
    if (!keySecret) {
      res.redirect(303, `${redirectOrigin}/?payment_failed=server_config`);
      return;
    }

    // Verify Razorpay HMAC-SHA256 signature before confirming any order
    const expectedSignature = crypto
      .createHmac('sha256', keySecret)
      .update(`${razorpayOrderId}|${razorpayPaymentId}`)
      .digest('hex');

    if (!safeEqualHex(expectedSignature.toLowerCase(), razorpaySignature.toLowerCase())) {
      res.redirect(303, `${redirectOrigin}/?payment_failed=verification_failed`);
      return;
    }

    // Snapshot pending order details BEFORE finalization (finalizeServerConfirmedOrder clears the pending map entry)
    const pendingOrderSnapshot = getPendingServerOrder(razorpayOrderId);

    // Run Razorpay lookup + Firestore + SMS + Email finalization in the background
    const backgroundFinalizePromise: Promise<ConfirmedServerOrderRecord | null> = (async () => {
      const lookup = await fetchRazorpayOrderPaymentsAndAutoCapture(razorpayOrderId);
      return await finalizeServerConfirmedOrder({
        razorpayOrderId,
        paymentId: razorpayPaymentId,
        capturedPayment: lookup.capturedPayment,
        orderNotes: lookup.orderNotes || {},
        orderReceipt: lookup.orderReceipt || '',
        sourceNote: 'Razorpay Mobile Redirect Callback',
      });
    })().catch((err) => {
      console.error('[RazorpayCallback] Background finalizeServerConfirmedOrder failed:', err);
      return null;
    });

    // Wait at most 5 seconds for finalization so the mobile browser gets a fast HTTP 200 confirmation page
    let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
    const timeoutPromise = new Promise<null>((resolve) => {
      timeoutHandle = setTimeout(() => resolve(null), 5000);
    });

    const finalized = await Promise.race([backgroundFinalizePromise, timeoutPromise]);
    if (timeoutHandle) clearTimeout(timeoutHandle);

    const confirmedOrder = finalized?.order || null;
    const displayOrderId =
      confirmedOrder?.id ||
      pendingOrderSnapshot?.storeOrderId ||
      `SCA-ORD-${razorpayOrderId.slice(-6).toUpperCase()}`;
    const displayItems =
      confirmedOrder && confirmedOrder.items.length > 0
        ? confirmedOrder.items
        : pendingOrderSnapshot?.items || [];
    const displayTotal =
      typeof confirmedOrder?.total === 'number' && confirmedOrder.total > 0
        ? confirmedOrder.total
        : typeof pendingOrderSnapshot?.totalAmount === 'number' && pendingOrderSnapshot.totalAmount > 0
          ? pendingOrderSnapshot.totalAmount
          : 0;
    const displayPaymentMethod =
      confirmedOrder?.paymentMethod || pendingOrderSnapshot?.paymentMode || 'Online (Razorpay)';

    const receiptUrl = `${redirectOrigin}/?order_confirmed=${encodeURIComponent(displayOrderId)}&payment_id=${encodeURIComponent(razorpayPaymentId)}`;

    const itemsListHtml =
      displayItems.length > 0
        ? displayItems
            .map((item) => {
              const lineTotal = Math.max(0, Math.round((Number(item.price) || 0) * (Number(item.quantity) || 1)));
              const priceLabel = lineTotal > 0 ? `&#8377;${escapeHtml(lineTotal.toLocaleString('en-IN'))}` : '';
              return `<li class="item-row"><span class="item-name">${escapeHtml(item.quantity)} &times; ${escapeHtml(item.name)}</span><span class="item-price">${priceLabel}</span></li>`;
            })
            .join('')
        : `<li class="item-row"><span class="item-name">Spare Parts Order (Confirmed)</span><span class="item-price"></span></li>`;

    const totalDisplayHtml =
      displayTotal > 0
        ? `&#8377;${escapeHtml(Math.round(displayTotal).toLocaleString('en-IN'))}`
        : 'Paid';

    const displayCustomer = confirmedOrder?.customer || pendingOrderSnapshot?.customer || null;
    const customerNameLine = displayCustomer
      ? [displayCustomer.fullName, displayCustomer.phone].filter(Boolean).join(' · ')
      : '';
    const customerAddressLine = displayCustomer
      ? [
          displayCustomer.street,
          [displayCustomer.city, displayCustomer.state].filter(Boolean).join(', '),
          displayCustomer.pincode ? `PIN ${displayCustomer.pincode}` : '',
        ]
          .filter(Boolean)
          .join(', ')
      : '';
    const deliveryMetaHtml =
      customerNameLine || customerAddressLine
        ? `${customerNameLine ? `<div class="meta-row"><span class="label">Customer</span><span class="val">${escapeHtml(customerNameLine)}</span></div>` : ''}${customerAddressLine ? `<div class="meta-row"><span class="label">Delivery</span><span class="val">${escapeHtml(customerAddressLine)}</span></div>` : ''}`
        : '';

    const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Payment Successful · Order Confirmed - Sahaj Capital Automobile</title>
<style>
*{box-sizing:border-box}
body{margin:0;padding:16px;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;background:#f4f6f8;color:#111827;min-height:100vh;display:flex;align-items:center;justify-content:center}
.card{width:100%;max-width:460px;background:#ffffff;border-radius:16px;border:1px solid #e5e7eb;padding:24px 20px}
.icon{width:56px;height:56px;border-radius:9999px;background:#dcfce7;color:#15803d;display:flex;align-items:center;justify-content:center;margin:0 auto 14px;font-size:28px;font-weight:700}
h1{margin:0 0 6px;text-align:center;font-size:21px;color:#111827}
.sub{margin:0 0 18px;text-align:center;font-size:14px;color:#4b5563}
.meta{background:#f9fafb;border:1px solid #e5e7eb;border-radius:10px;padding:12px 14px;margin-bottom:16px;font-size:13px}
.meta-row{display:flex;justify-content:space-between;gap:12px;padding:5px 0}
.meta-row+.meta-row{border-top:1px solid #e5e7eb}
.label{color:#6b7280;flex-shrink:0}
.val{color:#111827;font-weight:600;text-align:right;word-break:break-word}
.section-title{margin:0 0 8px;font-size:13px;font-weight:700;color:#374151;text-transform:uppercase;letter-spacing:.03em}
.items{list-style:none;margin:0 0 14px;padding:0;border:1px solid #e5e7eb;border-radius:10px;overflow:hidden}
.item-row{display:flex;justify-content:space-between;gap:10px;padding:10px 12px;font-size:13px;background:#fff}
.item-row+.item-row{border-top:1px solid #f3f4f6}
.item-name{color:#1f2937}
.item-price{color:#111827;font-weight:600;white-space:nowrap}
.total-row{display:flex;justify-content:space-between;align-items:center;padding:12px 14px;background:#ecfdf5;border:1px solid #a7f3d0;border-radius:10px;margin-bottom:18px;font-size:15px;font-weight:700;color:#065f46}
.btn{display:block;width:100%;text-align:center;text-decoration:none;background:#ea580c;color:#ffffff;font-weight:700;font-size:15px;padding:14px 16px;border-radius:10px}
.note{margin:12px 0 0;text-align:center;font-size:12px;color:#6b7280}
</style>
</head>
<body>
<main class="card">
<div class="icon" aria-hidden="true">&#10003;</div>
<h1>Payment Successful &middot; Order Confirmed</h1>
<p class="sub">Thank you for shopping with Sahaj Capital Automobile. Your order has been confirmed.</p>
<div class="meta">
<div class="meta-row"><span class="label">Order ID</span><span class="val">${escapeHtml(displayOrderId)}</span></div>
<div class="meta-row"><span class="label">Payment ID</span><span class="val">${escapeHtml(razorpayPaymentId)}</span></div>
<div class="meta-row"><span class="label">Payment Mode</span><span class="val">${escapeHtml(displayPaymentMethod)}</span></div>
${deliveryMetaHtml}
</div>
<p class="section-title">Order Summary</p>
<ul class="items">${itemsListHtml}</ul>
<div class="total-row"><span>Total Paid / Order Total</span><span>${totalDisplayHtml}</span></div>
<a class="btn" href="${escapeHtml(receiptUrl)}">View Full Receipt &amp; Back to Store</a>
<p class="note">SMS &amp; email confirmation will arrive shortly.</p>
</main>
</body>
</html>`;

    res.setHeader('Cache-Control', 'no-store');
    res.status(200).type('text/html; charset=utf-8').send(html);
  };

  app.post('/api/razorpay/callback', handleRazorpayRedirectCallback);
  app.get('/api/razorpay/callback', handleRazorpayRedirectCallback);

  // --------------------------------------------------------------------------
  // Confirmed Order Receipt Lookup (for mobile redirect ?order_confirmed=...)
  // Requires matching payment_id proof (or Admin Bearer token) to prevent PII enumeration
  // --------------------------------------------------------------------------
  app.get('/api/orders/:orderId', async (req: Request, res: Response) => {
    const orderId = String(req.params.orderId || '').trim();
    if (!/^[a-zA-Z0-9_-]{3,64}$/.test(orderId)) {
      res.status(400).json({ found: false, error: 'Invalid order ID.' });
      return;
    }

    const paymentId = typeof req.query?.payment_id === 'string' ? req.query.payment_id.trim() : '';
    const authHeader = req.headers.authorization || '';
    const isAdminRequest = await isAuthorizedAdminToken(authHeader);

    if (!isAdminRequest && !/^[a-zA-Z0-9_]{6,64}$/.test(paymentId)) {
      res.status(401).json({ found: false, error: 'Valid payment_id proof is required to view order receipt.' });
      return;
    }

    const cached = confirmedServerOrders.get(orderId);
    if (cached && Date.now() - cached.confirmedAt <= CONFIRMED_ORDER_TTL_MS) {
      if (isAdminRequest || cached.order.razorpayPaymentId === paymentId) {
        res.json({
          found: true,
          order: cached.order,
          notifications: {
            smsSent: cached.smsSent,
            emailSent: cached.emailSent,
            customerEmailSent: Boolean(cached.customerEmailSent),
            ownerEmailSent: Boolean(cached.ownerEmailSent),
            ...(cached.emailSentAt ? { emailSentAt: cached.emailSentAt } : {}),
          },
        });
        return;
      }
      res.status(403).json({ found: false, error: 'Payment proof does not match this order.' });
      return;
    }

    // Fallback after server cold restart: verify payment_id directly with Razorpay API & reconstruct receipt
    if (paymentId && /^[a-zA-Z0-9_]{6,64}$/.test(paymentId)) {
      const paymentEntity = await fetchRazorpayPaymentById(paymentId);
      const rzpOrderId = typeof paymentEntity?.order_id === 'string' ? paymentEntity.order_id.trim() : '';
      if (
        paymentEntity &&
        (paymentEntity.status === 'captured' || paymentEntity.status === 'authorized') &&
        /^order_[a-zA-Z0-9]{6,40}$/.test(rzpOrderId)
      ) {
        const lookup = await fetchRazorpayOrderPaymentsAndAutoCapture(rzpOrderId);
        const notes = lookup.orderNotes || {};
        const derivedId = (
          notes.order_doc_id ||
          notes.order_id ||
          lookup.orderReceipt ||
          `SCA-ORD-${rzpOrderId.slice(-6).toUpperCase()}`
        )
          .replace(/[^a-zA-Z0-9_-]/g, '')
          .slice(0, 64);

        if (derivedId === orderId || `${derivedId}-RZP` === orderId) {
          const finalized = await finalizeServerConfirmedOrder({
            razorpayOrderId: rzpOrderId,
            paymentId,
            capturedPayment: lookup.capturedPayment || paymentEntity,
            orderNotes: notes,
            orderReceipt: lookup.orderReceipt || '',
            sourceNote: 'Razorpay Receipt Verification Lookup',
          });
          res.json({
            found: true,
            order: finalized.order,
            notifications: {
              smsSent: finalized.smsSent,
              emailSent: finalized.emailSent,
              customerEmailSent: Boolean(finalized.customerEmailSent),
              ownerEmailSent: Boolean(finalized.ownerEmailSent),
              ...(finalized.emailSentAt ? { emailSentAt: finalized.emailSentAt } : {}),
            },
          });
          return;
        }
      }
    }

    res.status(404).json({ found: false, error: 'Confirmed order receipt not found.' });
  });

  // --------------------------------------------------------------------------
  // Customer Order Lookup Helpers (Service Account Firestore REST, Read-Only)
  // Does NOT change how orders are saved or relax firestore.rules.
  // --------------------------------------------------------------------------
  const trackOrderRateLimit = new Map<string, { count: number; resetAt: number }>();

  function normalizeLast10Phone(raw: unknown): string {
    if (typeof raw !== 'string' && typeof raw !== 'number') return '';
    const digits = String(raw).replace(/\D/g, '');
    if (digits.length < 10) return '';
    return digits.slice(-10);
  }

  function safeEqualDigits(a: string, b: string): boolean {
    if (!a || !b || a.length !== b.length) return false;
    const bufA = Buffer.from(a, 'utf8');
    const bufB = Buffer.from(b, 'utf8');
    return crypto.timingSafeEqual(bufA, bufB);
  }

  function decodeFirestoreRestValue(val: unknown): unknown {
    if (!val || typeof val !== 'object') return null;
    const v = val as Record<string, unknown>;
    if ('stringValue' in v) return String(v.stringValue ?? '');
    if ('integerValue' in v) return Number(v.integerValue);
    if ('doubleValue' in v) return Number(v.doubleValue);
    if ('booleanValue' in v) return Boolean(v.booleanValue);
    if ('timestampValue' in v) return String(v.timestampValue ?? '');
    if ('nullValue' in v) return null;
    if ('arrayValue' in v) {
      const arr = (v.arrayValue as { values?: unknown[] } | undefined)?.values;
      return Array.isArray(arr) ? arr.map(decodeFirestoreRestValue) : [];
    }
    if ('mapValue' in v) {
      const fields = (v.mapValue as { fields?: Record<string, unknown> } | undefined)?.fields;
      const out: Record<string, unknown> = {};
      if (fields && typeof fields === 'object') {
        for (const [k, fv] of Object.entries(fields)) {
          out[k] = decodeFirestoreRestValue(fv);
        }
      }
      return out;
    }
    return null;
  }

  function decodeFirestoreRestDoc(doc: { name?: string; fields?: Record<string, unknown> }): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    if (doc.fields && typeof doc.fields === 'object') {
      for (const [k, v] of Object.entries(doc.fields)) {
        out[k] = decodeFirestoreRestValue(v);
      }
    }
    if (!out.id && typeof doc.name === 'string') {
      const parts = doc.name.split('/');
      out.id = parts[parts.length - 1] || '';
    }
    return out;
  }

  function sanitizeOrderForCustomerResponse(raw: Record<string, unknown>): Record<string, unknown> {
    const customerRaw = (raw.customer && typeof raw.customer === 'object' ? raw.customer : {}) as Record<string, unknown>;
    const itemsRaw = Array.isArray(raw.items) ? raw.items : [];
    const historyRaw = Array.isArray(raw.statusHistory) ? raw.statusHistory : [];
    const cleanId = String(raw.id || '').trim();
    const orderStatus = String(raw.orderStatus || 'pending').trim();
    const paymentStatus = String(raw.paymentStatus || 'pending').trim();
    const paymentMethod = String(raw.paymentMethod || 'Online (Razorpay)').trim();

    return {
      id: cleanId,
      invoiceNumber: typeof raw.invoiceNumber === 'string' && raw.invoiceNumber ? raw.invoiceNumber : `INV-${cleanId}`,
      date: typeof raw.date === 'string' && raw.date ? raw.date : new Date().toISOString(),
      customer: {
        fullName: String(customerRaw.fullName || 'Customer'),
        phone: String(customerRaw.phone || ''),
        email: String(customerRaw.email || ''),
        street: String(customerRaw.street || ''),
        city: String(customerRaw.city || ''),
        state: String(customerRaw.state || ''),
        pincode: String(customerRaw.pincode || ''),
        ...(typeof customerRaw.bikeModel === 'string' && customerRaw.bikeModel.trim()
          ? { bikeModel: customerRaw.bikeModel.trim() }
          : {}),
      },
      items: itemsRaw
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .slice(0, 50)
        .map((item, idx) => ({
          id: String(item.id || `item-${idx}`),
          name: String(item.name || 'Spare Part'),
          partNumber: String(item.partNumber || ''),
          price: Number(item.price) || 0,
          quantity: Math.max(1, Math.floor(Number(item.quantity) || 1)),
          imageUrl: typeof item.imageUrl === 'string' ? item.imageUrl : '',
        })),
      subtotal: Number(raw.subtotal) || 0,
      discount: Number(raw.discount) || 0,
      shippingFee: Number(raw.shippingFee) || 0,
      total: Number(raw.total) || 0,
      ...(raw.gstMode ? { gstMode: String(raw.gstMode) } : {}),
      ...(typeof raw.gstPercent === 'number' ? { gstPercent: raw.gstPercent } : {}),
      ...(typeof raw.gstAmount === 'number' ? { gstAmount: raw.gstAmount } : {}),
      ...(typeof raw.gstBillingAddress === 'string' ? { gstBillingAddress: raw.gstBillingAddress } : {}),
      ...(typeof raw.pickupAddress === 'string' ? { pickupAddress: raw.pickupAddress } : {}),
      ...(typeof raw.rtoAddress === 'string' ? { rtoAddress: raw.rtoAddress } : {}),
      ...(typeof raw.customerGstin === 'string' ? { customerGstin: raw.customerGstin } : {}),
      paymentMethod,
      ...(typeof raw.paymentMode === 'string' ? { paymentMode: raw.paymentMode } : {}),
      paymentStatus,
      ...(typeof raw.advancePaid === 'number' ? { advancePaid: raw.advancePaid } : {}),
      ...(typeof raw.codBalanceDue === 'number' ? { codBalanceDue: raw.codBalanceDue } : {}),
      ...(typeof raw.refundDueIfAny === 'number' ? { refundDueIfAny: raw.refundDueIfAny } : {}),
      orderStatus,
      ...(typeof raw.status === 'string' ? { status: raw.status } : {}),
      ...(typeof raw.trackingNumber === 'string' ? { trackingNumber: raw.trackingNumber } : {}),
      ...(typeof raw.courierName === 'string' ? { courierName: raw.courierName } : {}),
      ...(typeof raw.razorpayPaymentId === 'string' && raw.razorpayPaymentId
        ? { razorpayPaymentId: raw.razorpayPaymentId }
        : typeof raw.razorpay_payment_id === 'string' && raw.razorpay_payment_id
          ? { razorpayPaymentId: raw.razorpay_payment_id }
          : {}),
      ...(typeof raw.transactionRef === 'string' ? { transactionRef: raw.transactionRef } : {}),
      statusHistory: historyRaw
        .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
        .slice(0, 20)
        .map((s) => ({
          status: String(s.status || 'pending'),
          title: String(s.title || 'Order Update'),
          timestamp: String(s.timestamp || ''),
          description: String(s.description || ''),
          done: Boolean(s.done),
        })),
    };
  }

  async function verifyFirebaseCustomerIdToken(authHeader: string | undefined): Promise<{
    uid: string;
    email: string;
    emailVerified: boolean;
    phoneLast10: string;
  } | null> {
    if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
    const token = authHeader.slice(7).trim();
    if (!token) return null;
    const firebaseApiKey = (FIREBASE_SERVER_CONFIG?.apiKey || '').trim();
    if (!firebaseApiKey) return null;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const resp = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseApiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken: token }),
          signal: controller.signal,
        }
      );
      if (!resp.ok) return null;
      const data = (await resp.json()) as {
        users?: Array<{
          localId?: string;
          email?: string;
          emailVerified?: boolean;
          phoneNumber?: string;
        }>;
      };
      const user = data?.users?.[0];
      if (!user || typeof user.localId !== 'string' || !user.localId.trim()) return null;
      return {
        uid: user.localId.trim(),
        email: typeof user.email === 'string' ? user.email.trim().toLowerCase() : '',
        emailVerified: user.emailVerified === true,
        phoneLast10: normalizeLast10Phone(user.phoneNumber),
      };
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  async function fetchFirestoreDocRest(
    collectionPath: string,
    docId: string
  ): Promise<Record<string, unknown> | null> {
    if (!FIREBASE_SERVER_CONFIG) return null;
    const { projectId, firestoreDatabaseId } = FIREBASE_SERVER_CONFIG;
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId
    )}/databases/${encodeURIComponent(firestoreDatabaseId)}/documents/${collectionPath}/${encodeURIComponent(docId)}`;

    const attempt = async (forceRefresh: boolean): Promise<{ status: number; data: Record<string, unknown> | null }> => {
      const token = await getFirestoreServiceAccessToken(forceRefresh);
      if (!token) return { status: 0, data: null };
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6000);
      try {
        const resp = await fetch(url, {
          method: 'GET',
          headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
          signal: controller.signal,
        });
        if (!resp.ok) return { status: resp.status, data: null };
        const json = (await resp.json()) as { name?: string; fields?: Record<string, unknown> };
        return { status: resp.status, data: decodeFirestoreRestDoc(json) };
      } catch {
        return { status: 0, data: null };
      } finally {
        clearTimeout(timer);
      }
    };

    let res = await attempt(false);
    if (res.status === 401) {
      res = await attempt(true);
    }
    return res.data;
  }

  async function listFirestoreCollectionRest(
    collectionPath: string,
    pageSize = 500
  ): Promise<Array<Record<string, unknown>> | null> {
    if (!FIREBASE_SERVER_CONFIG) return null;
    const { projectId, firestoreDatabaseId } = FIREBASE_SERVER_CONFIG;
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId
    )}/databases/${encodeURIComponent(firestoreDatabaseId)}/documents/${collectionPath}?pageSize=${Math.max(1, Math.min(500, pageSize))}`;

    const attempt = async (forceRefresh: boolean): Promise<{ status: number; docs: Array<Record<string, unknown>> | null }> => {
      const token = await getFirestoreServiceAccessToken(forceRefresh);
      if (!token) return { status: 0, docs: null };
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 9000);
      try {
        const resp = await fetch(url, {
          method: 'GET',
          headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
          signal: controller.signal,
        });
        if (!resp.ok) return { status: resp.status, docs: null };
        const json = (await resp.json()) as {
          documents?: Array<{ name?: string; fields?: Record<string, unknown> }>;
        };
        const docs = Array.isArray(json.documents) ? json.documents.map(decodeFirestoreRestDoc) : [];
        return { status: resp.status, docs };
      } catch {
        return { status: 0, docs: null };
      } finally {
        clearTimeout(timer);
      }
    };

    let res = await attempt(false);
    if (res.status === 401) {
      res = await attempt(true);
    }
    return res.docs;
  }

  function deduplicateOrdersList(ordersList: Array<Record<string, unknown>>): Array<Record<string, unknown>> {
    const nonRzpIds = new Set(
      ordersList
        .map((o) => String(o.id || ''))
        .filter((id) => id && !id.endsWith('-RZP'))
    );
    const deduped = ordersList.filter((o) => {
      const id = String(o.id || '');
      if (id.endsWith('-RZP') && nonRzpIds.has(id.replace(/-RZP$/, ''))) return false;
      return true;
    });
    deduped.sort((a, b) => {
      const tsA = Date.parse(String(a.date || '')) || 0;
      const tsB = Date.parse(String(b.date || '')) || 0;
      return tsB - tsA;
    });
    return deduped;
  }

  // --------------------------------------------------------------------------
  // Verified Guest & Customer Track Order (Order ID + Mobile Number)
  // Finds older orders, guest orders, and server-created orders without relaxing rules.
  // --------------------------------------------------------------------------
  app.post('/api/orders/track', async (req: Request, res: Response) => {
    const clientIp =
      (typeof req.headers['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0].trim()
        : req.socket?.remoteAddress) || 'unknown';
    const now = Date.now();
    const bucket = trackOrderRateLimit.get(clientIp);
    if (!bucket || now >= bucket.resetAt) {
      if (trackOrderRateLimit.size > 2000) trackOrderRateLimit.clear();
      trackOrderRateLimit.set(clientIp, { count: 1, resetAt: now + 60_000 });
    } else if (bucket.count >= 25) {
      res.status(429).json({
        found: false,
        error: 'Too many tracking attempts. Please wait a minute and try again.',
      });
      return;
    } else {
      bucket.count += 1;
    }

    const rawOrderId = typeof req.body?.orderId === 'string' ? req.body.orderId.trim().replace(/^#/, '') : '';
    const phoneLast10 = normalizeLast10Phone(req.body?.phone);

    if (!/^[a-zA-Z0-9_-]{3,64}$/.test(rawOrderId) || !phoneLast10) {
      res.status(400).json({
        found: false,
        error: 'Please enter both a valid Order ID and 10-digit registered mobile number.',
      });
      return;
    }

    const baseId = rawOrderId.replace(/-RZP$/, '');
    const candidateIds = Array.from(new Set([rawOrderId, baseId, `${baseId}-RZP`]));

    const genericNotFound = () => {
      res.status(404).json({
        found: false,
        error: 'No matching order found. Please check your Order ID and registered mobile number.',
      });
    };

    try {
      // Check deleted tombstones first
      const [tombPrimary, tombBase] = await Promise.all([
        fetchFirestoreDocRest('deletedOrders', rawOrderId),
        baseId !== rawOrderId ? fetchFirestoreDocRest('deletedOrders', baseId) : Promise.resolve(null),
      ]);
      if (tombPrimary || tombBase) {
        genericNotFound();
        return;
      }

      let foundDoc: Record<string, unknown> | null = null;
      for (const cid of candidateIds) {
        const docData = await fetchFirestoreDocRest('orders', cid);
        if (docData && docData.isDeleted !== true) {
          foundDoc = docData;
          break;
        }
      }

      if (!foundDoc) {
        // Fallback to in-memory confirmed orders cache (freshly placed server/webhook orders)
        for (const cid of candidateIds) {
          const cached = confirmedServerOrders.get(cid);
          if (cached) {
            foundDoc = cached.order as unknown as Record<string, unknown>;
            break;
          }
        }
      }

      if (!foundDoc || foundDoc.isDeleted === true) {
        genericNotFound();
        return;
      }

      const customerObj = (
        foundDoc.customer && typeof foundDoc.customer === 'object' ? foundDoc.customer : {}
      ) as Record<string, unknown>;
      const storedPhoneLast10 = normalizeLast10Phone(customerObj.phone);

      if (!storedPhoneLast10 || !safeEqualDigits(storedPhoneLast10, phoneLast10)) {
        genericNotFound();
        return;
      }

      res.json({
        found: true,
        order: sanitizeOrderForCustomerResponse(foundDoc),
      });
    } catch (err) {
      console.error('[TrackOrder] Lookup error:', err);
      res.status(503).json({
        found: false,
        error: 'Could not reach order tracking service right now. Please try again shortly.',
      });
    }
  });

  // --------------------------------------------------------------------------
  // Verified Customer My Orders (Requires valid Firebase Auth ID token)
  // Returns older orders, guest orders, and server-created orders owned by this user.
  // --------------------------------------------------------------------------
  app.get('/api/customer/my-orders', async (req: Request, res: Response) => {
    const verified = await verifyFirebaseCustomerIdToken(req.headers.authorization);
    if (!verified) {
      res.status(401).json({ ok: false, error: 'Please sign in to view your orders.' });
      return;
    }

    try {
      const [allOrderDocs, tombstoneDocs] = await Promise.all([
        listFirestoreCollectionRest('orders', 500),
        listFirestoreCollectionRest('deletedOrders', 500),
      ]);

      if (!allOrderDocs) {
        res.status(503).json({ ok: false, error: 'Order sync service is temporarily unavailable.' });
        return;
      }

      const deletedIds = new Set<string>();
      const deletedPaymentIds = new Set<string>();
      for (const tomb of tombstoneDocs || []) {
        const tid = String(tomb.id || '').trim();
        if (tid) {
          deletedIds.add(tid);
          deletedIds.add(tid.replace(/-RZP$/, ''));
        }
        const tpid = typeof tomb.razorpayPaymentId === 'string' ? tomb.razorpayPaymentId.trim() : '';
        if (tpid) deletedPaymentIds.add(tpid);
      }

      const matched: Array<Record<string, unknown>> = [];
      for (const doc of allOrderDocs) {
        if (doc.isDeleted === true) continue;
        const oid = String(doc.id || '').trim();
        const baseOid = oid.replace(/-RZP$/, '');
        const pid = String(doc.razorpayPaymentId || doc.razorpay_payment_id || '').trim();
        if (deletedIds.has(oid) || deletedIds.has(baseOid) || (pid && deletedPaymentIds.has(pid))) {
          continue;
        }

        const cust = (doc.customer && typeof doc.customer === 'object' ? doc.customer : {}) as Record<string, unknown>;
        const orderUid = typeof doc.customerUid === 'string' ? doc.customerUid.trim() : '';
        const orderEmail = typeof cust.email === 'string' ? cust.email.trim().toLowerCase() : '';
        const orderPhoneLast10 = normalizeLast10Phone(cust.phone);

        const matchesUid = Boolean(verified.uid && orderUid === verified.uid);
        const matchesVerifiedEmail = Boolean(
          verified.emailVerified && verified.email && orderEmail && orderEmail === verified.email
        );
        const matchesVerifiedPhone = Boolean(
          verified.phoneLast10 && orderPhoneLast10 && orderPhoneLast10 === verified.phoneLast10
        );

        if (matchesUid || matchesVerifiedEmail || matchesVerifiedPhone) {
          matched.push(sanitizeOrderForCustomerResponse(doc));
        }
      }

      res.json({
        ok: true,
        emailVerified: verified.emailVerified,
        orders: deduplicateOrdersList(matched),
      });
    } catch (err) {
      console.error('[CustomerMyOrders] Lookup error:', err);
      res.status(503).json({ ok: false, error: 'Could not load your orders right now.' });
    }
  });

  // --------------------------------------------------------------------------
  // Razorpay Orders API, Recovery & HMAC-SHA256 Payment Verification Routes
  // --------------------------------------------------------------------------
  const razorpayOrderRateLimit = new Map<string, { count: number; resetAt: number }>();

  app.post('/api/razorpay/create-order', async (req: Request, res: Response) => {
    const ip = String(req.ip || req.socket.remoteAddress || 'unknown');
    const now = Date.now();
    const bucket = razorpayOrderRateLimit.get(ip);
    if (!bucket || bucket.resetAt < now) {
      razorpayOrderRateLimit.set(ip, { count: 1, resetAt: now + 5 * 60 * 1000 });
    } else if (bucket.count >= 30) {
      res.status(429).json({ error: 'Too many order requests. Please wait a moment and try again.' });
      return;
    } else {
      bucket.count += 1;
    }

    const keyId = cleanSecret(process.env.RAZORPAY_KEY_ID);
    const keySecret = cleanSecret(process.env.RAZORPAY_KEY_SECRET);
    if (!keyId || !keySecret) {
      res.status(503).json({
        configured: false,
        error: 'Razorpay server credentials (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET) are not configured.',
      });
      return;
    }

    const rawAmount = Number(req.body?.amount);
    if (!Number.isFinite(rawAmount) || !Number.isInteger(rawAmount) || rawAmount < 100 || rawAmount > 50000000) {
      res.status(400).json({
        error: 'Valid integer amount in paise (between 100 and 50000000) is required.',
      });
      return;
    }

    const rawReceipt = typeof req.body?.receipt === 'string' ? req.body.receipt.trim() : '';
    const sanitizedReceipt = rawReceipt.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || `rcpt_${Date.now()}`;

    const sanitizedNotes: Record<string, string> = {};
    if (req.body?.notes && typeof req.body.notes === 'object' && !Array.isArray(req.body.notes)) {
      const entries = Object.entries(req.body.notes as Record<string, unknown>).slice(0, 15);
      for (const [k, v] of entries) {
        const cleanKey = String(k).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
        const cleanVal = String(v ?? '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, 250);
        if (cleanKey && cleanVal) {
          sanitizedNotes[cleanKey] = cleanVal;
        }
      }
    }

    // Parse & sanitize full pending order payload (customer details, items, totals, payment mode)
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const bodyCustomer =
      body.customer && typeof body.customer === 'object'
        ? (body.customer as Record<string, unknown>)
        : {};
    const storeOrderId = (
      (typeof body.orderId === 'string' ? body.orderId : '') ||
      sanitizedNotes.order_doc_id ||
      sanitizedNotes.order_id ||
      sanitizedReceipt
    )
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 64) || `SCA-ORD-${Math.floor(100000 + Math.random() * 900000)}`;

    const rawItems = Array.isArray(body.items) ? (body.items as Array<Record<string, unknown>>) : [];
    const sanitizedItems: ServerOrderItem[] = rawItems
      .slice(0, 50)
      .map((entry, idx) => {
        const part =
          entry?.part && typeof entry.part === 'object'
            ? (entry.part as Record<string, unknown>)
            : entry;
        return {
          id: String(part?.id || part?.partId || `item-${idx + 1}`).trim().slice(0, 80),
          name: String(part?.name || 'Spare Part').replace(/[\r\n\t]+/g, ' ').trim().slice(0, 180),
          partNumber: String(part?.partNumber || '').trim().slice(0, 80),
          price: Math.max(0, Math.min(10000000, Number(part?.price) || 0)),
          quantity: Math.max(1, Math.min(1000, Math.floor(Number(entry?.quantity) || 1))),
          imageUrl: String(part?.imageUrl || '').trim().slice(0, 500),
        };
      })
      .filter((item) => Boolean(item.name));

    const customerName = String(body.name || bodyCustomer.fullName || sanitizedNotes.customer_name || '')
      .replace(/[\r\n\t]+/g, ' ')
      .trim()
      .slice(0, 120);
    const customerPhone = String(body.phone || bodyCustomer.phone || sanitizedNotes.customer_phone || '')
      .trim()
      .slice(0, 30);
    const customerEmail = String(body.email || bodyCustomer.email || sanitizedNotes.customer_email || '')
      .trim()
      .slice(0, 120);
    const customerAddress = String(body.address || bodyCustomer.street || sanitizedNotes.customer_address || '')
      .replace(/[\r\n\t]+/g, ' ')
      .trim()
      .slice(0, 300);
    const customerCity = String(body.city || bodyCustomer.city || sanitizedNotes.customer_city || '')
      .trim()
      .slice(0, 100);
    const customerState = String(body.state || bodyCustomer.state || sanitizedNotes.customer_state || '')
      .trim()
      .slice(0, 100);
    const customerPincode = String(body.pincode || bodyCustomer.pincode || sanitizedNotes.customer_pincode || '')
      .trim()
      .slice(0, 12);
    const customerBikeModel = String(body.bikeModel || bodyCustomer.bikeModel || '')
      .trim()
      .slice(0, 120);

    const rawPaymentMode = String(body.paymentMode || body.paymentMethod || sanitizedNotes.payment_method || '').trim();
    const resolvedPaymentMode: 'Online (Razorpay)' | 'Partial COD' =
      rawPaymentMode === 'Partial COD' ? 'Partial COD' : 'Online (Razorpay)';
    const totalAmountRupees = Math.max(
      0,
      Math.min(10000000, Math.round(Number(body.totalAmount ?? body.total ?? sanitizedNotes.total) || rawAmount / 100))
    );
    const subtotalRupees = Math.max(
      0,
      Math.min(10000000, Math.round(Number(body.subtotal ?? sanitizedNotes.subtotal) || totalAmountRupees))
    );
    const discountRupees = Math.max(
      0,
      Math.min(10000000, Math.round(Number(body.discount ?? sanitizedNotes.discount) || 0))
    );
    const shippingFeeRupees = Math.max(
      0,
      Math.min(100000, Math.round(Number(body.shippingFee ?? sanitizedNotes.shipping_fee) || 0))
    );

    const itemsSummaryForNotes =
      sanitizedItems.map((i) => `${i.quantity}x ${i.name}`).join(', ').slice(0, 240) ||
      sanitizedNotes.items_summary ||
      '';

    // Always attach core customer & items summary inside Razorpay notes as a durable fallback
    const enrichedNotes: Record<string, string> = { ...sanitizedNotes };
    if (!enrichedNotes.order_id) enrichedNotes.order_id = storeOrderId;
    if (!enrichedNotes.order_doc_id) enrichedNotes.order_doc_id = storeOrderId;
    if (customerName && !enrichedNotes.customer_name) enrichedNotes.customer_name = customerName.slice(0, 100);
    if (customerPhone && !enrichedNotes.customer_phone) enrichedNotes.customer_phone = customerPhone;
    if (customerEmail && !enrichedNotes.customer_email) enrichedNotes.customer_email = customerEmail.slice(0, 100);
    if (customerAddress && !enrichedNotes.customer_address) enrichedNotes.customer_address = customerAddress.slice(0, 200);
    if (customerCity && !enrichedNotes.customer_city) enrichedNotes.customer_city = customerCity.slice(0, 60);
    if (customerState && !enrichedNotes.customer_state) enrichedNotes.customer_state = customerState.slice(0, 60);
    if (customerPincode && !enrichedNotes.customer_pincode) enrichedNotes.customer_pincode = customerPincode;
    if (!enrichedNotes.payment_method) enrichedNotes.payment_method = resolvedPaymentMode;
    if (itemsSummaryForNotes && !enrichedNotes.items_summary) enrichedNotes.items_summary = itemsSummaryForNotes;
    if (!enrichedNotes.total) enrichedNotes.total = String(totalAmountRupees);
    if (!enrichedNotes.subtotal) enrichedNotes.subtotal = String(subtotalRupees);
    if (!enrichedNotes.discount) enrichedNotes.discount = String(discountRupees);
    if (!enrichedNotes.shipping_fee) enrichedNotes.shipping_fee = String(shippingFeeRupees);

    // Cap to Razorpay's 15-note maximum
    const finalNotes: Record<string, string> = {};
    for (const [k, v] of Object.entries(enrichedNotes).slice(0, 15)) {
      if (v) finalNotes[k] = v.slice(0, 250);
    }

    const authHeader = `Basic ${Buffer.from(`${keyId}:${keySecret}`, 'utf8').toString('base64')}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);

    try {
      const upstream = await fetch(RAZORPAY_ORDERS_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: authHeader,
        },
        body: JSON.stringify({
          amount: rawAmount,
          currency: 'INR',
          receipt: sanitizedReceipt,
          payment_capture: 1,
          ...(Object.keys(finalNotes).length > 0 ? { notes: finalNotes } : {}),
        }),
        redirect: 'error',
        signal: controller.signal,
      });

      const data = (await upstream.json().catch(() => ({}))) as {
        id?: string;
        amount?: number;
        currency?: string;
        error?: { description?: string; reason?: string };
      };

      if (!upstream.ok || !data?.id) {
        const errMsg = data?.error?.description || `Razorpay order creation failed (HTTP ${upstream.status}).`;
        res.status(upstream.status === 401 ? 502 : 400).json({ error: errMsg });
        return;
      }

      // Save full pending order payload keyed by razorpay_order_id for mobile redirect callback & webhook finalization
      if (customerName || customerPhone || sanitizedItems.length > 0) {
        savePendingServerOrder({
          razorpayOrderId: data.id,
          storeOrderId,
          createdAt: Date.now(),
          customer: {
            fullName: customerName || 'Razorpay Customer',
            phone: customerPhone || '+91 9548984717',
            email: customerEmail,
            street: customerAddress || 'Confirmed via Razorpay Checkout',
            city: customerCity || 'India',
            state: customerState || 'India',
            pincode: customerPincode || '201016',
            ...(customerBikeModel ? { bikeModel: customerBikeModel } : {}),
          },
          items: sanitizedItems,
          subtotal: subtotalRupees,
          discount: discountRupees,
          shippingFee: shippingFeeRupees,
          totalAmount: totalAmountRupees,
          paymentMode: resolvedPaymentMode,
        });
      }

      res.json({
        id: data.id,
        amount: typeof data.amount === 'number' ? data.amount : rawAmount,
        currency: data.currency || 'INR',
      });
    } catch (err) {
      console.error('Razorpay create-order error:', err);
      res.status(502).json({ error: 'Unable to reach Razorpay Orders API right now.' });
    } finally {
      clearTimeout(timer);
    }
  });

  app.post('/api/razorpay/verify-payment', async (req: Request, res: Response) => {
    const keySecret = cleanSecret(process.env.RAZORPAY_KEY_SECRET);
    if (!keySecret) {
      res.status(503).json({
        verified: false,
        configured: false,
        error: 'RAZORPAY_KEY_SECRET is not configured on the server.',
      });
      return;
    }

    const razorpayOrderId =
      typeof req.body?.razorpay_order_id === 'string' ? req.body.razorpay_order_id.trim() : '';
    const razorpayPaymentId =
      typeof req.body?.razorpay_payment_id === 'string' ? req.body.razorpay_payment_id.trim() : '';
    const razorpaySignature =
      typeof req.body?.razorpay_signature === 'string' ? req.body.razorpay_signature.trim() : '';

    if (
      !/^[a-zA-Z0-9_]{6,64}$/.test(razorpayOrderId) ||
      !/^[a-zA-Z0-9_]{6,64}$/.test(razorpayPaymentId) ||
      !/^[a-fA-F0-9]{64}$/.test(razorpaySignature)
    ) {
      res.status(400).json({
        verified: false,
        error: 'Valid razorpay_order_id, razorpay_payment_id, and razorpay_signature are required.',
      });
      return;
    }

    const expectedSignature = crypto
      .createHmac('sha256', keySecret)
      .update(`${razorpayOrderId}|${razorpayPaymentId}`)
      .digest('hex');

    if (!safeEqualHex(expectedSignature.toLowerCase(), razorpaySignature.toLowerCase())) {
      res.status(400).json({
        verified: false,
        error: 'Payment signature verification failed.',
      });
      return;
    }

    // Server-side durability guarantee: persist verified order to Firestore + Executive RBAC snapshot
    // AND immediately dispatch Email (customer + admin) & SMS so notifications survive closed/backgrounded mobile tabs.
    // Deduplication in dispatchServerOrderSms/dispatchServerOrderEmails prevents duplicates with webhooks or browser fallback.
    const finalizePromise = (async () => {
      const lookup = await fetchRazorpayOrderPaymentsAndAutoCapture(razorpayOrderId);
      return await finalizeServerConfirmedOrder({
        razorpayOrderId,
        paymentId: razorpayPaymentId,
        capturedPayment: lookup.capturedPayment,
        orderNotes: lookup.orderNotes || {},
        orderReceipt: lookup.orderReceipt || '',
        sourceNote: 'Razorpay Payment Verification API',
      });
    })().catch((err) => {
      console.error('[VerifyPayment] Server-side order persistence/notification warning:', err);
      return null;
    });

    const finalized = await Promise.race([
      finalizePromise,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 2200)),
    ]);

    res.json({
      verified: true,
      ...(finalized
        ? {
            orderId: finalized.order.id,
            firestoreSynced: finalized.firestoreSynced,
            notifications: {
              smsSent: finalized.smsSent,
              emailSent: finalized.emailSent,
              customerEmailSent: Boolean(finalized.customerEmailSent),
              ownerEmailSent: Boolean(finalized.ownerEmailSent),
              ...(finalized.emailSentAt ? { emailSentAt: finalized.emailSentAt } : {}),
            },
          }
        : {}),
    });
  });

  app.post('/api/razorpay/recover-order', async (req: Request, res: Response) => {
    const ip = String(req.ip || req.socket.remoteAddress || 'unknown');
    const now = Date.now();
    const bucket = razorpayOrderRateLimit.get(`recover:${ip}`);
    if (!bucket || bucket.resetAt < now) {
      razorpayOrderRateLimit.set(`recover:${ip}`, { count: 1, resetAt: now + 5 * 60 * 1000 });
    } else if (bucket.count >= 60) {
      res.status(429).json({
        recovered: false,
        captured: false,
        status: 'unknown',
        error: 'Too many recovery requests.',
      });
      return;
    } else {
      bucket.count += 1;
    }

    const razorpayOrderId = (
      (typeof req.body?.order_id === 'string' ? req.body.order_id : '') ||
      (typeof req.body?.razorpayOrderId === 'string' ? req.body.razorpayOrderId : '')
    ).trim();

    if (!/^order_[a-zA-Z0-9]{6,40}$/.test(razorpayOrderId)) {
      res.status(400).json({ recovered: false, error: 'Valid Razorpay order_id is required.' });
      return;
    }

    const lookup = await fetchRazorpayOrderPaymentsAndAutoCapture(razorpayOrderId);
    if (!lookup.ok) {
      res.status(502).json({
        recovered: false,
        captured: false,
        status: 'unknown',
        error: lookup.error || 'Could not query Razorpay order payment status.',
      });
      return;
    }

    if (!lookup.capturedPayment?.id) {
      if (lookup.hasPendingPayment) {
        res.json({
          recovered: false,
          captured: false,
          pending: true,
          razorpayOrderId,
          status: 'pending',
          paymentCount: lookup.paymentCount ?? 0,
        });
        return;
      }

      res.json({
        recovered: false,
        captured: false,
        pending: false,
        razorpayOrderId,
        status: lookup.hasFailedPayment ? 'failed' : 'no_payment',
        paymentCount: lookup.paymentCount ?? 0,
      });
      return;
    }

    const paymentId = lookup.capturedPayment.id;
    const pending =
      req.body?.pendingOrder && typeof req.body.pendingOrder === 'object'
        ? (req.body.pendingOrder as Record<string, unknown>)
        : {};
    const pendingCustomer =
      pending.customer && typeof pending.customer === 'object'
        ? (pending.customer as Record<string, unknown>)
        : {};
    const rawCart = Array.isArray(pending.cart) ? (pending.cart as Array<Record<string, unknown>>) : [];
    const mappedItems: ServerOrderItem[] = rawCart
      .slice(0, 50)
      .map((entry, idx) => {
        const part =
          entry?.part && typeof entry.part === 'object' ? (entry.part as Record<string, unknown>) : entry;
        return {
          id: String(part?.id || part?.partId || `part-${idx + 1}`).slice(0, 80),
          name: String(part?.name || 'Spare Part').slice(0, 180),
          partNumber: String(part?.partNumber || '').slice(0, 80),
          price: Math.max(0, Number(part?.price) || 0),
          quantity: Math.max(1, Math.floor(Number(entry?.quantity) || 1)),
          imageUrl: String(part?.imageUrl || '').slice(0, 500),
        };
      })
      .filter((item) => Boolean(item.name));

    const finalized = await finalizeServerConfirmedOrder({
      razorpayOrderId,
      paymentId,
      capturedPayment: lookup.capturedPayment,
      orderNotes: lookup.orderNotes || {},
      orderReceipt: lookup.orderReceipt || '',
      pendingFallback: {
        storeOrderId:
          (typeof pending.pendingOrderId === 'string' ? pending.pendingOrderId : '') ||
          (typeof pending.orderId === 'string' ? pending.orderId : ''),
        customer: {
          fullName: String(pendingCustomer.fullName || '').trim(),
          phone: String(pendingCustomer.phone || '').trim(),
          email: String(pendingCustomer.email || '').trim(),
          street: String(pendingCustomer.street || '').trim(),
          city: String(pendingCustomer.city || '').trim(),
          state: String(pendingCustomer.state || '').trim(),
          pincode: String(pendingCustomer.pincode || '').trim(),
          ...(typeof pendingCustomer.bikeModel === 'string' && pendingCustomer.bikeModel.trim()
            ? { bikeModel: pendingCustomer.bikeModel.trim() }
            : {}),
        },
        items: mappedItems,
        subtotal: Number(pending.subtotal) || 0,
        discount: Number(pending.discount) || 0,
        shippingFee: Number(pending.shippingFee) || 0,
        totalAmount: Number(pending.grandTotal) || 0,
        paymentMode: pending.paymentMethod === 'Partial COD' ? 'Partial COD' : 'Online (Razorpay)',
      },
      sourceNote: 'Razorpay Mobile Recovery API',
    });

    res.json({
      recovered: true,
      captured: true,
      paymentId,
      razorpayOrderId,
      orderId: finalized.order.id,
      order: finalized.order,
      amount: lookup.capturedPayment.amount,
      firestoreSynced: finalized.firestoreSynced,
      firestoreDocId: finalized.firestoreDocId,
      notifications: {
        smsSent: finalized.smsSent,
        emailSent: finalized.emailSent,
        customerEmailSent: Boolean(finalized.customerEmailSent),
        ownerEmailSent: Boolean(finalized.ownerEmailSent),
        ...(finalized.emailSentAt ? { emailSentAt: finalized.emailSentAt } : {}),
      },
    });
  });

  // --------------------------------------------------------------------------
  // Admin Razorpay Recent Paid Orders Sync / Recovery (Super Admin Only)
  // Fetches recent captured/authorized Razorpay payments and recovers any missed
  // orders directly into Firestore & RBAC Executive Snapshot (zero duplicate SMS/Email).
  // --------------------------------------------------------------------------
  app.post('/api/admin/razorpay/sync-recent-orders', async (req: Request, res: Response) => {
    if (!(await isAuthorizedAdminToken(req.headers.authorization))) {
      res.status(403).json({ success: false, error: 'Super Admin authentication required.' });
      return;
    }

    const keyId = cleanSecret(process.env.RAZORPAY_KEY_ID);
    const keySecret = cleanSecret(process.env.RAZORPAY_KEY_SECRET);
    if (!keyId || !keySecret) {
      res.status(503).json({
        success: false,
        configured: false,
        error: 'Razorpay credentials (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET) are not configured on the server.',
      });
      return;
    }

    const countParam = Math.max(5, Math.min(50, Math.floor(Number(req.body?.count) || 35)));
    const authHeader = `Basic ${Buffer.from(`${keyId}:${keySecret}`, 'utf8').toString('base64')}`;

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      const { status, paymentsData } = await (async (): Promise<{
        status: number;
        paymentsData: { items?: RazorpayPaymentEntity[]; error?: { description?: string } } | null;
      }> => {
        try {
          const rzpRes = await fetch(`${RAZORPAY_API_BASE}/payments?count=${countParam}`, {
            method: 'GET',
            headers: { Accept: 'application/json', Authorization: authHeader },
            redirect: 'error',
            signal: controller.signal,
          });
          const parsed = (await rzpRes.json().catch(() => null)) as {
            items?: RazorpayPaymentEntity[];
            error?: { description?: string };
          } | null;
          return { status: rzpRes.status, paymentsData: parsed };
        } finally {
          clearTimeout(timer);
        }
      })();

      if (!paymentsData || status >= 400) {
        res.status(502).json({
          success: false,
          error: paymentsData?.error?.description || `Razorpay payments API returned HTTP ${status}.`,
        });
        return;
      }

      const rawPayments = Array.isArray(paymentsData.items) ? paymentsData.items : [];
      const paidOrdersSeen = new Set<string>();
      const candidatePayments: RazorpayPaymentEntity[] = [];

      for (const p of rawPayments) {
        const rzpOrderId = typeof p?.order_id === 'string' ? p.order_id.trim() : '';
        const isPaid = p?.status === 'captured' || p?.status === 'authorized';
        if (isPaid && /^order_[a-zA-Z0-9]{6,40}$/.test(rzpOrderId) && !paidOrdersSeen.has(rzpOrderId)) {
          paidOrdersSeen.add(rzpOrderId);
          candidatePayments.push(p);
        }
      }

      const excludedOrderIds = new Set<string>();
      const excludedPaymentIds = new Set<string>();
      if (Array.isArray(req.body?.excludedOrderIds)) {
        for (const raw of req.body.excludedOrderIds) {
          if (typeof raw === 'string' && raw.trim()) {
            const clean = raw.trim();
            excludedOrderIds.add(clean);
            excludedOrderIds.add(clean.replace(/-RZP$/, ''));
          }
        }
      }
      if (Array.isArray(req.body?.excludedPaymentIds)) {
        for (const raw of req.body.excludedPaymentIds) {
          if (typeof raw === 'string' && raw.trim()) excludedPaymentIds.add(raw.trim());
        }
      }

      // Also check Firestore tombstones (/deletedOrders) & soft-deleted /orders via Service Account (or Super Admin token fallback)
      const adminBearer =
        typeof req.headers.authorization === 'string' && req.headers.authorization.startsWith('Bearer ')
          ? req.headers.authorization.slice(7).trim()
          : '';
      const firestoreBearer = (await getFirestoreServiceAccessToken()) || adminBearer;
      if (FIREBASE_SERVER_CONFIG?.projectId && firestoreBearer) {
        const { projectId, firestoreDatabaseId } = FIREBASE_SERVER_CONFIG;
        const dbBase = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
          projectId
        )}/databases/${encodeURIComponent(firestoreDatabaseId)}/documents`;
        const fetchExclusionCollection = async (colPath: string, onlySoftDeleted: boolean) => {
          const ctl = new AbortController();
          const tmr = setTimeout(() => ctl.abort(), 6000);
          try {
            const r = await fetch(`${dbBase}/${colPath}?pageSize=300`, {
              headers: { Authorization: `Bearer ${firestoreBearer}`, Accept: 'application/json' },
              signal: ctl.signal,
            });
            if (!r.ok) return;
            const d = (await r.json().catch(() => ({}))) as {
              documents?: Array<{ name?: string; fields?: Record<string, Record<string, unknown>> }>;
            };
            for (const docItem of Array.isArray(d.documents) ? d.documents : []) {
              const f = docItem.fields || {};
              if (onlySoftDeleted && f.isDeleted?.booleanValue !== true) continue;
              const nameDocId =
                typeof docItem.name === 'string' ? docItem.name.split('/').pop()?.trim() || '' : '';
              const fieldDocId = typeof f.id?.stringValue === 'string' ? f.id.stringValue.trim() : '';
              const pidVal =
                typeof f.razorpayPaymentId?.stringValue === 'string'
                  ? f.razorpayPaymentId.stringValue.trim()
                  : typeof f.razorpay_payment_id?.stringValue === 'string'
                    ? f.razorpay_payment_id.stringValue.trim()
                    : '';
              for (const idVal of [nameDocId, fieldDocId]) {
                if (idVal) {
                  excludedOrderIds.add(idVal);
                  excludedOrderIds.add(idVal.replace(/-RZP$/, ''));
                }
              }
              if (pidVal) excludedPaymentIds.add(pidVal);
            }
          } catch {
            // Non-blocking fallback to request-provided exclusions
          } finally {
            clearTimeout(tmr);
          }
        };
        await Promise.all([
          fetchExclusionCollection('deletedOrders', false),
          fetchExclusionCollection('orders', true),
        ]);
      }

      const syncedOrders: ServerOrderRecord[] = [];
      let firestoreSyncedCount = 0;

      for (const payment of candidatePayments) {
        const rzpOrderId = String(payment.order_id || '').trim();
        const paymentIdHint = String(payment.id || '').trim();
        if (paymentIdHint && excludedPaymentIds.has(paymentIdHint)) continue;
        try {
          const lookup = await fetchRazorpayOrderPaymentsAndAutoCapture(rzpOrderId);
          const resolvedPayment = lookup.capturedPayment || payment;
          const resolvedPid = String(resolvedPayment.id || payment.id || '').trim();
          if (!resolvedPid || excludedPaymentIds.has(resolvedPid)) continue;

          const notes = lookup.orderNotes || {};
          const candidateStoreOrderId = (
            getPendingServerOrder(rzpOrderId)?.storeOrderId ||
            notes.order_doc_id ||
            notes.order_id ||
            lookup.orderReceipt ||
            `SCA-ORD-${rzpOrderId.slice(-6).toUpperCase()}`
          )
            .replace(/[^a-zA-Z0-9_-]/g, '')
            .slice(0, 64);
          if (
            candidateStoreOrderId &&
            (excludedOrderIds.has(candidateStoreOrderId) ||
              excludedOrderIds.has(candidateStoreOrderId.replace(/-RZP$/, '')))
          ) {
            continue;
          }

          const finalized = await finalizeServerConfirmedOrder({
            razorpayOrderId: rzpOrderId,
            paymentId: resolvedPid,
            capturedPayment: resolvedPayment,
            orderNotes: notes,
            orderReceipt: lookup.orderReceipt || '',
            sourceNote: 'Razorpay Admin Sync',
            skipNotifications: true,
            orderDateIso:
              resolvedPayment.created_at && Number.isFinite(resolvedPayment.created_at)
                ? new Date(resolvedPayment.created_at * 1000).toISOString()
                : undefined,
          });
          syncedOrders.push(finalized.order);
          if (finalized.firestoreSynced) firestoreSyncedCount += 1;
        } catch (err) {
          console.error(`[AdminRazorpaySync] Failed syncing ${rzpOrderId}:`, err);
        }
      }

      res.json({
        success: true,
        totalScanned: rawPayments.length,
        matchedOrders: candidatePayments.length,
        firestoreSyncedCount,
        orders: syncedOrders,
      });
    } catch (err) {
      console.error('[AdminRazorpaySync] Error querying Razorpay payments:', err);
      res.status(502).json({
        success: false,
        error: 'Unable to reach Razorpay API right now.',
      });
    }
  });

  // --------------------------------------------------------------------------
  // Admin Auth Routes (for authorizing live courier shipment creation)
  // --------------------------------------------------------------------------
  app.get('/api/admin/auth-status', (_req: Request, res: Response) => {
    const envPasscodeSet = Boolean((process.env.ADMIN_PASSCODE || '').trim());
    res.json({
      configured: envPasscodeSet || Boolean(claimedAdminCred),
      mode: envPasscodeSet ? 'env' : claimedAdminCred ? 'claimed' : 'needs_setup',
    });
  });

  app.post('/api/admin/setup', (req: Request, res: Response) => {
    const envPasscodeSet = Boolean((process.env.ADMIN_PASSCODE || '').trim());
    if (envPasscodeSet || claimedAdminCred) {
      res.status(409).json({ error: 'Admin passcode is already configured.' });
      return;
    }
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (passcode.length < 6 || passcode.length > 64) {
      res.status(400).json({ error: 'Passcode must be between 6 and 64 characters.' });
      return;
    }
    claimedAdminCred = hashPasscode(passcode);
    const token = createAdminToken();
    res.json({ success: true, token });
  });

  app.post('/api/admin/login', (req: Request, res: Response) => {
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (!passcode) {
      res.status(400).json({ error: 'Passcode is required.' });
      return;
    }

    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    if (envPasscode) {
      if (!safeEqualHex(passcode, envPasscode)) {
        res.status(401).json({ error: 'Invalid admin passcode.' });
        return;
      }
      const token = createAdminToken();
      res.json({ success: true, token });
      return;
    }

    if (!claimedAdminCred) {
      res.status(409).json({ error: 'Admin passcode not yet set up.', needsSetup: true });
      return;
    }

    const check = hashPasscode(passcode, claimedAdminCred.salt);
    if (!safeEqualHex(check.hash, claimedAdminCred.hash)) {
      res.status(401).json({ error: 'Invalid admin passcode.' });
      return;
    }

    const token = createAdminToken();
    res.json({ success: true, token });
  });

  // --------------------------------------------------------------------------
  // Courier API Proxy Routes (FShip + Delhivery auto-support)
  // --------------------------------------------------------------------------

  // 1. Configuration status (never returns any secret token!)
  app.get('/api/delhivery/status', (_req: Request, res: Response) => {
    const { token, env, providerPref, pickupLocation, sourcePincode, pickupAddressId } = getCourierConfig();
    const provider: CourierProvider = providerPref === 'delhivery' ? 'delhivery' : 'fship';
    res.json({
      configured: Boolean(token),
      provider,
      env,
      pickupLocation,
      sourcePincode,
      hasPickupAddressId: Boolean(pickupAddressId),
    });
  });

  // 2. Check Pincode Serviceability (FShip primary, Delhivery fallback in auto mode)
  app.get('/api/delhivery/serviceability', async (req: Request, res: Response) => {
    const pincode = typeof req.query.pincode === 'string' ? req.query.pincode.trim() : '';
    if (!/^\d{6}$/.test(pincode)) {
      res.status(400).json({ error: 'Please provide a valid 6-digit Indian pincode.' });
      return;
    }

    const { token, providerPref, sourcePincode } = getCourierConfig();
    if (!token) {
      res.status(503).json({
        configured: false,
        error: 'Courier API key is not configured in server secrets (FSHIP_API_KEY or DELHIVERY_API_TOKEN).',
      });
      return;
    }

    try {
      // Try FShip first unless explicitly forced to direct Delhivery
      if (providerPref !== 'delhivery') {
        const fship = await callFShipApi('/api/pincodeserviceability', {
          source_Pincode: sourcePincode,
          destination_Pincode: pincode,
        });

        if (fship.ok && fship.status !== 401 && fship.status !== 403) {
          const d = fship.data;
          const okStatus = d.status === true || isAffirmative(d.status);
          const prepaid = isAffirmative(d.prepaid);
          const cod = isAffirmative(d.cod);
          const pickup = isAffirmative(d.pickup);
          const serviceable = okStatus && (prepaid || cod || !('prepaid' in d && 'cod' in d));

          res.json({
            serviceable,
            pincode,
            provider: 'fship',
            env: fship.usedEnv,
            city: String(d.destination || d.city || ''),
            stateCode: String(d.state || ''),
            prepaid: 'prepaid' in d ? prepaid : serviceable,
            cod: 'cod' in d ? cod : false,
            pickup,
            remarks: String(d.response || ''),
            message: serviceable
              ? `Serviceable via FShip (${fship.usedEnv})`
              : String(d.response || `Pincode ${pincode} is not serviceable.`),
          });
          return;
        }

        // If explicitly FShip, return the exact error
        if (providerPref === 'fship') {
          res.status(fship.status === 401 || fship.status === 403 ? 401 : 502).json({
            error:
              fship.status === 401 || fship.status === 403
                ? 'FShip API rejected the configured key. Please verify your FShip API signature in Secrets.'
                : String(fship.data?.response || fship.data?.message || `FShip serviceability check failed (HTTP ${fship.status}).`),
          });
          return;
        }
      }

      // Direct Delhivery fallback (or when COURIER_PROVIDER=delhivery)
      const { response: upstream, usedEnv } = await callDelhiveryApi(
        `/c/api/pin-codes/json/?filter_codes=${encodeURIComponent(pincode)}`,
        { method: 'GET' }
      );

      if (!upstream.ok) {
        res.status(upstream.status === 401 ? 401 : 502).json({
          error:
            upstream.status === 401
              ? 'API key rejected by both FShip and Delhivery. Please verify your FShip API Key in Settings → Secrets.'
              : `Courier serviceability check failed (HTTP ${upstream.status}).`,
        });
        return;
      }

      const data = (await upstream.json()) as {
        delivery_codes?: Array<{
          postal_code?: {
            city?: string;
            state_code?: string;
            pre_paid?: string;
            cod?: string;
            pickup?: string;
            is_oda?: string;
            remarks?: string;
          };
        }>;
      };

      const entry = data?.delivery_codes?.[0]?.postal_code;
      if (!entry) {
        res.json({
          serviceable: false,
          pincode,
          provider: 'delhivery',
          message: `Pincode ${pincode} is currently not serviceable.`,
        });
        return;
      }

      const isPrepaid = String(entry.pre_paid || '').toUpperCase() === 'Y';
      const isCod = String(entry.cod || '').toUpperCase() === 'Y';
      const isPickup = String(entry.pickup || '').toUpperCase() === 'Y';
      const isOda = String(entry.is_oda || '').toUpperCase() === 'Y';
      const isEmbargo = String(entry.remarks || '').toLowerCase().includes('embargo');

      res.json({
        serviceable: (isPrepaid || isCod) && !isEmbargo,
        pincode,
        provider: 'delhivery',
        env: usedEnv,
        city: entry.city || '',
        stateCode: entry.state_code || '',
        prepaid: isPrepaid,
        cod: isCod,
        pickup: isPickup,
        isOda,
        remarks: entry.remarks || '',
      });
    } catch (err) {
      console.error('Courier serviceability error:', err);
      res.status(502).json({ error: 'Unable to reach FShip / Delhivery servers right now.' });
    }
  });

  // 3. Live Shipment Tracking by Waybill / AWB
  app.get('/api/delhivery/track', async (req: Request, res: Response) => {
    const waybill = typeof req.query.waybill === 'string' ? req.query.waybill.trim() : '';
    if (!/^[A-Za-z0-9_-]{4,40}$/.test(waybill)) {
      res.status(400).json({ error: 'Please provide a valid Waybill / AWB number.' });
      return;
    }

    const { token, providerPref } = getCourierConfig();
    if (!token) {
      res.status(503).json({
        configured: false,
        error: 'Courier API key is not configured in server secrets (FSHIP_API_KEY or DELHIVERY_API_TOKEN).',
      });
      return;
    }

    try {
      // Try FShip trackinghistory first unless forced to direct Delhivery
      if (providerPref !== 'delhivery') {
        const fship = await callFShipApi('/api/trackinghistory', { waybill });
        if (fship.ok && fship.status !== 401 && fship.status !== 403) {
          const d = fship.data;
          const summary = (d.summary && typeof d.summary === 'object' ? d.summary : {}) as Record<string, unknown>;
          const rawScans = Array.isArray(d.scans) ? (d.scans as Array<Record<string, unknown>>) : [];

          if (d.status === false && rawScans.length === 0 && Object.keys(summary).length === 0) {
            res.status(404).json({
              found: false,
              waybill,
              provider: 'fship',
              error: String(d.response || `No live FShip shipment found for waybill ${waybill}.`),
            });
            return;
          }

          const scans = rawScans.map((s) => ({
            status: String(s.status || s.scan || s.Scan || s.activity || ''),
            location: String(s.location || s.scannedLocation || s.ScannedLocation || s.city || ''),
            timestamp: String(s.date || s.scanDateTime || s.ScanDateTime || s.timestamp || ''),
            instructions: String(s.remark || s.instructions || s.Instructions || s.description || ''),
          }));

          res.json({
            found: true,
            provider: 'fship',
            waybill: String(summary.waybill || summary.awb || waybill),
            orderRef: String(summary.orderid || summary.orderId || summary.order_Id || ''),
            status: String(summary.status || summary.currentStatus || scans[0]?.status || 'In Transit'),
            location: String(summary.location || summary.currentLocation || scans[0]?.location || ''),
            statusTime: String(summary.statusDateTime || summary.updatedAt || scans[0]?.timestamp || ''),
            instructions: String(summary.remark || summary.instructions || d.response || ''),
            origin: String(summary.origin || summary.pickupCity || ''),
            destination: String(summary.destination || summary.deliveryCity || ''),
            expectedDelivery: String(summary.expectedDeliveryDate || summary.edd || ''),
            scans,
          });
          return;
        }

        if (providerPref === 'fship') {
          res.status(fship.status === 401 || fship.status === 403 ? 401 : 502).json({
            error:
              fship.status === 401 || fship.status === 403
                ? 'FShip API rejected the configured key. Please verify your FShip API Key in Secrets.'
                : String(fship.data?.response || `FShip tracking lookup failed (HTTP ${fship.status}).`),
          });
          return;
        }
      }

      // Direct Delhivery fallback
      const { response: upstream } = await callDelhiveryApi(
        `/api/v1/packages/json/?waybill=${encodeURIComponent(waybill)}`,
        { method: 'GET' }
      );

      if (!upstream.ok) {
        res.status(upstream.status === 401 ? 401 : 502).json({
          error:
            upstream.status === 401
              ? 'API key rejected by both FShip and Delhivery. Please verify your API Key in Secrets.'
              : `Courier tracking lookup failed (HTTP ${upstream.status}).`,
        });
        return;
      }

      const data = (await upstream.json()) as {
        ShipmentData?: Array<{
          Shipment?: {
            AWB?: string;
            Origin?: string;
            Destination?: string;
            ExpectedDeliveryDate?: string;
            ReferenceNo?: string;
            Status?: {
              Status?: string;
              StatusLocation?: string;
              StatusDateTime?: string;
              Instructions?: string;
            };
            Scans?: Array<{
              ScanDetail?: {
                Scan?: string;
                ScanDateTime?: string;
                ScannedLocation?: string;
                Instructions?: string;
              };
            }>;
          };
        }>;
      };

      const shipment = data?.ShipmentData?.[0]?.Shipment;
      if (!shipment) {
        res.status(404).json({
          found: false,
          waybill,
          provider: 'delhivery',
          error: `No live shipment found for waybill ${waybill}.`,
        });
        return;
      }

      const scans = (shipment.Scans || [])
        .map((s) => ({
          status: s.ScanDetail?.Scan || '',
          location: s.ScanDetail?.ScannedLocation || '',
          timestamp: s.ScanDetail?.ScanDateTime || '',
          instructions: s.ScanDetail?.Instructions || '',
        }))
        .reverse();

      res.json({
        found: true,
        provider: 'delhivery',
        waybill: shipment.AWB || waybill,
        orderRef: shipment.ReferenceNo || '',
        status: shipment.Status?.Status || 'In Transit',
        location: shipment.Status?.StatusLocation || '',
        statusTime: shipment.Status?.StatusDateTime || '',
        instructions: shipment.Status?.Instructions || '',
        origin: shipment.Origin || '',
        destination: shipment.Destination || '',
        expectedDelivery: shipment.ExpectedDeliveryDate || '',
        scans,
      });
    } catch (err) {
      console.error('Courier tracking error:', err);
      res.status(502).json({ error: 'Unable to reach FShip / Delhivery tracking servers right now.' });
    }
  });

  // 4. Create Live Shipment (FShip createforwardorder / Delhivery CMU) - Admin Authorized Only
  app.post('/api/delhivery/shipment', requireAdminAuth, async (req: Request, res: Response) => {
    const { token, providerPref, pickupLocation, pickupAddressId } = getCourierConfig();
    if (!token) {
      res.status(503).json({
        configured: false,
        error: 'Courier API key is not configured in server secrets (FSHIP_API_KEY or DELHIVERY_API_TOKEN).',
      });
      return;
    }

    const body = req.body || {};
    const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';
    const customerName = typeof body.customerName === 'string' ? body.customerName.trim() : '';
    const customerEmail = typeof body.customerEmail === 'string' ? body.customerEmail.trim() : 'customer@sahajautomobile.in';
    const phone = typeof body.phone === 'string' ? body.phone.replace(/\D/g, '').slice(-10) : '';
    const address = typeof body.address === 'string' ? body.address.trim() : '';
    const city = typeof body.city === 'string' ? body.city.trim() : 'Ghaziabad';
    const state = typeof body.state === 'string' ? body.state.trim() : 'Uttar Pradesh';
    const pincode = typeof body.pincode === 'string' ? body.pincode.trim() : '';
    const paymentModeRaw = typeof body.paymentMode === 'string' ? body.paymentMode.trim().toLowerCase() : 'prepaid';
    const paymentMode = paymentModeRaw === 'cod' ? 'COD' : 'Prepaid';
    const totalAmount = Number(body.totalAmount) || 0;
    const quantity = Math.max(1, Number(body.quantity) || 1);
    const weightGrams = Math.max(100, Math.min(50000, Number(body.weightGrams) || 500));
    const productsDesc =
      typeof body.productsDesc === 'string' && body.productsDesc.trim()
        ? body.productsDesc.trim().slice(0, 200)
        : 'Motorcycle Spare Parts';
    const shippingMode = body.shippingMode === 'Express' ? 'Express' : 'Surface';
    const reqPickupId = typeof body.pickupAddressId === 'string' ? body.pickupAddressId.trim() : '';
    const effectivePickupId = reqPickupId || pickupAddressId;

    if (!orderId || !customerName || !/^\d{10}$/.test(phone) || !address || !/^\d{6}$/.test(pincode)) {
      res.status(400).json({
        error: 'Valid orderId, customerName, 10-digit phone, address, and 6-digit pincode are required.',
      });
      return;
    }

    try {
      // Try FShip createforwardorder first unless forced to direct Delhivery
      if (providerPref !== 'delhivery') {
        const fshipPayload: Record<string, unknown> = {
          customer_Name: customerName,
          customer_Mobile: phone,
          customer_Emailid: customerEmail,
          customer_Address: address,
          customer_Pincode: pincode,
          customer_City: city,
          customer_State: state,
          orderId,
          order_Id: orderId,
          payment_Mode: paymentMode === 'COD' ? 'COD' : 'PREPAID',
          express_Type: shippingMode === 'Express' ? 'air' : 'surface',
          order_Amount: totalAmount,
          total_Amount: totalAmount,
          cod_Amount: paymentMode === 'COD' ? totalAmount : 0,
          shipment_Weight: Number((weightGrams / 1000).toFixed(2)),
          weight: Number((weightGrams / 1000).toFixed(2)),
          shipment_Length: 15,
          shipment_Width: 15,
          shipment_Height: 12,
          warehouse_Name: pickupLocation,
          products: [
            {
              productName: productsDesc,
              product_Name: productsDesc,
              sku: `PART-${orderId}`,
              product_SKU: `PART-${orderId}`,
              quantity,
              product_Quantity: quantity,
              unitPrice: Number((totalAmount / quantity).toFixed(2)),
              product_Price: Number((totalAmount / quantity).toFixed(2)),
              hsnCode: '87141090',
            },
          ],
        };

        if (effectivePickupId) {
          const numId = Number(effectivePickupId);
          fshipPayload.pick_Address_ID = Number.isNaN(numId) ? effectivePickupId : numId;
          fshipPayload.return_Address_ID = fshipPayload.pick_Address_ID;
        }

        const fship = await callFShipApi('/api/createforwardorder', fshipPayload);
        if (fship.status !== 401 && fship.status !== 403) {
          const d = fship.data;
          const waybill = String(d.waybill || d.awb || d.trackingNumber || '').trim();
          if (fship.ok && (d.status === true || waybill)) {
            res.json({
              success: true,
              provider: 'fship',
              waybill: waybill || String(d.apiorderid || d.orderId || orderId),
              status: String(d.response || 'Manifested'),
              courierName: String(d.courierName || d.courier_name || `FShip ${shippingMode}`),
            });
            return;
          }

          res.status(400).json({
            success: false,
            error: String(
              d.response ||
                d.message ||
                d.error ||
                'FShip could not create the shipment. Make sure FSHIP_PICKUP_ADDRESS_ID is set from FShip Manage Warehouse.'
            ),
          });
          return;
        }

        if (providerPref === 'fship') {
          res.status(401).json({
            success: false,
            error: 'FShip API rejected the configured key. Please verify your FShip API signature in Secrets.',
          });
          return;
        }
      }

      // Direct Delhivery fallback
      const cmuPayload = {
        shipments: [
          {
            name: customerName,
            add: address,
            pin: pincode,
            city,
            state,
            country: 'India',
            phone,
            order: orderId,
            payment_mode: paymentMode,
            return_pin: '201016',
            return_city: 'Ghaziabad',
            return_phone: '9548984717',
            return_add:
              'Flat No. C-605, Tower C, Gardenia Square, Crossings Republik, Ghaziabad, Uttar Pradesh 201016',
            return_state: 'Uttar Pradesh',
            return_country: 'India',
            products_desc: productsDesc,
            hsn_code: '87141090',
            cod_amount: paymentMode === 'COD' ? String(totalAmount) : '0',
            order_date: new Date().toISOString().slice(0, 10),
            total_amount: String(totalAmount),
            seller_add:
              '82, Gali No. 3, Khasra No. 529, Ram Shyam Enclave, Chipiyana Buzurg, Ghaziabad, Uttar Pradesh 201009',
            seller_name: 'Sahaj Capital Automobile',
            seller_inv: `INV-${orderId}`,
            quantity: String(quantity),
            waybill: '',
            shipment_width: '15',
            shipment_height: '12',
            weight: String(weightGrams),
            seller_gst_tin: '09BJDPT6746B1Z0',
            shipping_mode: shippingMode,
            address_type: 'home',
          },
        ],
        pickup_location: {
          name: pickupLocation,
        },
      };

      const formBody = `format=json&data=${encodeURIComponent(JSON.stringify(cmuPayload))}`;
      const { response: upstream } = await callDelhiveryApi('/api/cmu/create.json', {
        method: 'POST',
        contentType: 'application/x-www-form-urlencoded',
        body: formBody,
      });

      const rawText = await upstream.text();
      let parsed: {
        success?: boolean;
        rmk?: string;
        packages?: Array<{
          waybill?: string;
          status?: string;
          remarks?: string[];
        }>;
      } = {};

      try {
        parsed = JSON.parse(rawText);
      } catch {
        // non-JSON error body
      }

      const pkg = parsed.packages?.[0];
      if (!upstream.ok || !parsed.success || !pkg?.waybill) {
        const reason =
          pkg?.remarks?.join(', ') ||
          parsed.rmk ||
          `Courier API rejected shipment creation (HTTP ${upstream.status}).`;
        res.status(upstream.status === 401 ? 401 : 400).json({
          success: false,
          error: reason,
        });
        return;
      }

      res.json({
        success: true,
        provider: 'delhivery',
        waybill: pkg.waybill,
        status: pkg.status || 'Manifested',
        courierName: `Delhivery ${shippingMode}`,
      });
    } catch (err) {
      console.error('Courier shipment creation error:', err);
      res.status(502).json({ error: 'Unable to connect to FShip / Delhivery API right now.' });
    }
  });

  // 5. Fetch Official FShip Shipping Label PDF URL - Admin Authorized Only
  app.post('/api/delhivery/label', requireAdminAuth, async (req: Request, res: Response) => {
    const waybill = typeof req.body?.waybill === 'string' ? req.body.waybill.trim() : '';
    if (!/^[A-Za-z0-9_-]{4,40}$/.test(waybill)) {
      res.status(400).json({ error: 'Please provide a valid Waybill / AWB number.' });
      return;
    }

    const { token } = getCourierConfig();
    if (!token) {
      res.status(503).json({ error: 'Courier API key is not configured in server secrets.' });
      return;
    }

    try {
      const fship = await callFShipApi('/api/shippinglabel', { waybill });
      if (fship.ok && fship.status !== 401 && fship.status !== 403) {
        const d = fship.data;
        const rawUrl = String(d.labelurl || d.labelUrl || d.pdfUrl || d.url || '').trim();
        if (rawUrl && /^https?:\/\//i.test(rawUrl)) {
          res.json({ success: true, labelUrl: rawUrl });
          return;
        }
        res.status(404).json({
          success: false,
          error: String(d.response || 'No official PDF label URL returned by FShip for this AWB.'),
        });
        return;
      }

      res.status(fship.status === 401 || fship.status === 403 ? 401 : 400).json({
        success: false,
        error: 'FShip official label API is unavailable for this key/AWB. Please use the instant Print Label button.',
      });
    } catch (err) {
      console.error('Courier label error:', err);
      res.status(502).json({ error: 'Unable to connect to FShip label server right now.' });
    }
  });

  // --------------------------------------------------------------------------
  // 5b. Fship API V1.2.3.2 Dedicated Proxy Routes
  //     Strictly allowlisted hosts: https://capi.fship.in & https://capi-qc.fship.in
  // --------------------------------------------------------------------------
  async function callFShipV1(
    apiPath: string,
    payload: Record<string, unknown>,
    opts: { env?: string; clientKey?: string }
  ): Promise<{
    ok: boolean;
    status: number;
    data: Record<string, unknown>;
    usedEnv: 'production' | 'staging';
    missingKey?: boolean;
  }> {
    const cfg = getCourierConfig();
    const effectiveKey = cleanSecret(opts.clientKey) || cleanSecret(process.env.FSHIP_API_KEY) || cfg.token;
    const requestedEnv = (opts.env || '').trim().toLowerCase();
    const usedEnv: 'production' | 'staging' =
      requestedEnv === 'production'
        ? 'production'
        : requestedEnv === 'staging'
          ? 'staging'
          : cfg.env;

    if (!effectiveKey) {
      return { ok: false, status: 503, data: { error: 'Fship API signature key is not configured.' }, usedEnv, missingKey: true };
    }

    const host = FSHIP_HOSTS[usedEnv];
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);

    try {
      const resp = await fetch(`${host}${apiPath}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          signature: effectiveKey,
        },
        body: JSON.stringify(payload),
        redirect: 'error',
        signal: controller.signal,
      });

      const text = await resp.text();
      let parsed: Record<string, unknown> = {};
      try {
        parsed = JSON.parse(text) as Record<string, unknown>;
      } catch {
        parsed = { raw: text.slice(0, 200) };
      }

      return { ok: resp.ok, status: resp.status, data: parsed, usedEnv };
    } finally {
      clearTimeout(timer);
    }
  }

  function extractFshipClientKey(req: Request): string {
    const fromHeader = typeof req.headers['x-fship-signature'] === 'string' ? req.headers['x-fship-signature'] : '';
    const fromBody = typeof req.body?.clientKey === 'string' ? req.body.clientKey : '';
    return cleanSecret(fromHeader || fromBody);
  }

  // Fship 1: Pincode Serviceability -> POST /api/pincodeserviceability
  app.post('/api/fship/pincode', async (req: Request, res: Response) => {
    const cfg = getCourierConfig();
    const sourcePin =
      typeof req.body?.source_Pincode === 'string' && /^\d{6}$/.test(req.body.source_Pincode.trim())
        ? req.body.source_Pincode.trim()
        : cfg.sourcePincode;
    const destPin = typeof req.body?.destination_Pincode === 'string' ? req.body.destination_Pincode.trim() : '';

    if (!/^\d{6}$/.test(destPin)) {
      res.status(400).json({ error: 'Valid 6-digit destination_Pincode is required.' });
      return;
    }

    try {
      const result = await callFShipV1(
        '/api/pincodeserviceability',
        { source_Pincode: sourcePin, destination_Pincode: destPin },
        { env: typeof req.body?.env === 'string' ? req.body.env : undefined, clientKey: extractFshipClientKey(req) }
      );

      if (result.missingKey) {
        res.status(503).json({ configured: false, error: 'Fship API signature key is not configured.' });
        return;
      }

      if (!result.ok || result.status === 401 || result.status === 403) {
        res.status(result.status === 401 || result.status === 403 ? 401 : 502).json({
          serviceable: false,
          pincode: destPin,
          error: String(result.data?.response || result.data?.message || `Fship pincode check failed (HTTP ${result.status}).`),
        });
        return;
      }

      const d = result.data;
      const okStatus = d.status === true || isAffirmative(d.status);
      const prepaid = isAffirmative(d.prepaid);
      const cod = isAffirmative(d.cod);
      const pickup = isAffirmative(d.pickup);
      const serviceable = okStatus && (prepaid || cod || !('prepaid' in d && 'cod' in d));

      res.json({
        serviceable,
        pincode: destPin,
        provider: 'fship',
        env: result.usedEnv,
        city: String(d.destination || d.city || ''),
        stateCode: String(d.state || ''),
        prepaid: 'prepaid' in d ? prepaid : serviceable,
        cod: 'cod' in d ? cod : false,
        pickup,
        remarks: String(d.response || ''),
        message: serviceable
          ? `Serviceable via Fship (${result.usedEnv})`
          : String(d.response || `Pincode ${destPin} is not serviceable.`),
      });
    } catch {
      res.status(502).json({ serviceable: false, pincode: destPin, error: 'Unable to reach Fship servers right now.' });
    }
  });

  // Fship 2: Rate Calculator -> POST /api/ratecalculator (payment_Mode: "COD" or "P")
  app.post('/api/fship/rates', async (req: Request, res: Response) => {
    const cfg = getCourierConfig();
    const sourcePin =
      typeof req.body?.source_Pincode === 'string' && /^\d{6}$/.test(req.body.source_Pincode.trim())
        ? req.body.source_Pincode.trim()
        : cfg.sourcePincode;
    const destPin = typeof req.body?.destination_Pincode === 'string' ? req.body.destination_Pincode.trim() : '';
    const paymentModeRaw = String(req.body?.payment_Mode || 'COD').trim().toUpperCase();
    const paymentMode = paymentModeRaw === 'P' || paymentModeRaw === 'PREPAID' ? 'P' : 'COD';
    const amount = Math.max(0, Math.min(10000000, Number(req.body?.amount ?? req.body?.order_Amount) || 500));
    const weightKg = Math.max(0.1, Math.min(50, Number(req.body?.shipment_Weight) || 0.5));
    const length = Math.max(1, Math.min(200, Number(req.body?.shipment_Length) || 15));
    const width = Math.max(1, Math.min(200, Number(req.body?.shipment_Width) || 15));
    const height = Math.max(1, Math.min(200, Number(req.body?.shipment_Height) || 12));
    const expressType = String(req.body?.express_Type || 'surface').toLowerCase() === 'air' ? 'air' : 'surface';

    if (!/^\d{6}$/.test(destPin)) {
      res.status(400).json({ error: 'Valid 6-digit destination_Pincode is required.' });
      return;
    }

    try {
      const result = await callFShipV1(
        '/api/ratecalculator',
        {
          source_Pincode: sourcePin,
          destination_Pincode: destPin,
          payment_Mode: paymentMode,
          amount,
          express_Type: expressType,
          shipment_Weight: weightKg,
          shipment_Length: length,
          shipment_Width: width,
          shipment_Height: height,
          volumetric_Weight: Number(((length * width * height) / 5000).toFixed(2)),
        },
        { env: typeof req.body?.env === 'string' ? req.body.env : undefined, clientKey: extractFshipClientKey(req) }
      );

      if (result.missingKey) {
        res.status(503).json({ configured: false, error: 'Fship API signature key is not configured.' });
        return;
      }

      if (!result.ok || result.status === 401 || result.status === 403) {
        res.status(result.status === 401 || result.status === 403 ? 401 : 502).json({
          success: false,
          error: String(result.data?.response || result.data?.message || `Fship rate calculation failed (HTTP ${result.status}).`),
        });
        return;
      }

      const rates = Array.isArray(result.data?.shipment_rates)
        ? result.data.shipment_rates
        : Array.isArray(result.data?.data)
          ? result.data.data
          : [];

      res.json({
        success: true,
        env: result.usedEnv,
        paymentMode,
        rates,
        raw: result.data,
      });
    } catch {
      res.status(502).json({ success: false, error: 'Unable to reach Fship rate calculator right now.' });
    }
  });

  // Fship 3: Create Forward Order -> POST /api/createforwardorder (Admin Authorized Only)
  app.post('/api/fship/create-order', requireAdminAuth, async (req: Request, res: Response) => {
    const cfg = getCourierConfig();
    const body = req.body || {};

    const orderId = typeof body.orderId === 'string' ? body.orderId.trim().slice(0, 64) : '';
    const customerName = typeof body.customerName === 'string' ? body.customerName.trim().slice(0, 120) : '';
    const customerEmail =
      typeof body.customerEmail === 'string' && body.customerEmail.trim()
        ? body.customerEmail.trim().slice(0, 120)
        : 'customer@sahajautomobile.in';
    const phone = typeof body.phone === 'string' ? body.phone.replace(/\D/g, '').slice(-10) : '';
    const address = typeof body.address === 'string' ? body.address.trim().slice(0, 300) : '';
    const city = typeof body.city === 'string' && body.city.trim() ? body.city.trim().slice(0, 100) : 'Ghaziabad';
    const state = typeof body.state === 'string' && body.state.trim() ? body.state.trim().slice(0, 100) : 'Uttar Pradesh';
    const pincode = typeof body.pincode === 'string' ? body.pincode.trim() : '';

    if (!orderId || !customerName || !/^\d{10}$/.test(phone) || !address || !/^\d{6}$/.test(pincode)) {
      res.status(400).json({
        success: false,
        error: 'Valid orderId, customerName, 10-digit phone, address, and 6-digit pincode are required.',
      });
      return;
    }

    const rawMode = body.paymentMode;
    const isCod =
      rawMode === 1 ||
      rawMode === '1' ||
      String(rawMode || '').trim().toLowerCase() === 'cod';
    const paymentModeCode = isCod ? 1 : 2; // Fship V1.2.3.2: 1 = COD, 2 = PREPAID

    const orderAmount = Math.max(0, Math.min(10000000, Number(body.orderAmount ?? body.totalAmount) || 0));
    const codAmount = isCod ? orderAmount : 0;
    const weightKg = Math.max(0.1, Math.min(50, Number(body.shipmentWeightKg) || (Number(body.weightGrams) || 500) / 1000));
    const length = Math.max(1, Math.min(200, Number(body.length) || 15));
    const width = Math.max(1, Math.min(200, Number(body.width) || 15));
    const height = Math.max(1, Math.min(200, Number(body.height) || 12));
    const expressType = String(body.expressType || 'surface').toLowerCase() === 'air' ? 'air' : 'surface';

    const rawPickId = String(body.pickAddressId ?? body.pick_Address_ID ?? cfg.pickupAddressId ?? '').trim();
    const numericPickId = rawPickId && /^\d+$/.test(rawPickId) ? Number(rawPickId) : rawPickId;

    const rawProducts = Array.isArray(body.products) ? body.products : [];
    const products =
      rawProducts.length > 0
        ? rawProducts.slice(0, 50).map((item: Record<string, unknown>, idx: number) => {
            const name = String(item.productName || item.name || `Spare Part ${idx + 1}`).trim().slice(0, 150);
            const sku = String(item.sku || item.partNumber || `PART-${orderId}-${idx + 1}`).trim().slice(0, 64);
            const qty = Math.max(1, Math.min(1000, Math.floor(Number(item.quantity) || 1)));
            const unitPrice = Math.max(0, Math.min(10000000, Number(item.unitPrice ?? item.price) || 0));
            return {
              productName: name,
              sku,
              quantity: qty,
              unitPrice,
              productCategory: String(item.category || 'Automotive Parts').slice(0, 60),
              hsnCode: String(item.hsnCode || '87141090').slice(0, 20),
              taxRate: 18,
            };
          })
        : [
            {
              productName: 'Motorcycle Spare Parts',
              sku: `PART-${orderId}`,
              quantity: 1,
              unitPrice: orderAmount,
              productCategory: 'Automotive Parts',
              hsnCode: '87141090',
              taxRate: 18,
            },
          ];

    const fshipPayload: Record<string, unknown> = {
      customer_Name: customerName,
      customer_Mobile: phone,
      customer_Emailid: customerEmail,
      customer_Address: address,
      customer_Pincode: pincode,
      customer_City: city,
      customer_State: state,
      orderId,
      invoice_Number: `INV-${orderId}`,
      payment_Mode: paymentModeCode,
      express_Type: expressType,
      is_document: 0,
      order_Amount: orderAmount,
      total_Amount: orderAmount,
      cod_Amount: codAmount,
      shipment_Weight: Number(weightKg.toFixed(2)),
      shipment_Length: length,
      shipment_Width: width,
      shipment_Height: height,
      volumetric_Weight: Number(((length * width * height) / 5000).toFixed(2)),
      products,
    };

    if (numericPickId) {
      fshipPayload.pick_Address_ID = numericPickId;
      fshipPayload.return_Address_ID = numericPickId;
    }

    try {
      const result = await callFShipV1('/api/createforwardorder', fshipPayload, {
        env: typeof body.env === 'string' ? body.env : undefined,
        clientKey: extractFshipClientKey(req),
      });

      if (result.missingKey) {
        res.status(503).json({
          success: false,
          configured: false,
          error: 'Fship API signature key is not configured. Add it in Admin Settings or FSHIP_API_KEY secret.',
        });
        return;
      }

      if (result.status === 401 || result.status === 403) {
        res.status(401).json({
          success: false,
          error: 'Fship API rejected the signature key. Verify your Staging/Production environment and Fship API signature.',
        });
        return;
      }

      const d = result.data;
      const waybill = String(d.waybill || d.awb || d.trackingNumber || '').trim();
      const apiorderid = String(d.apiorderid || d.apiOrderId || d.orderId || '').trim();

      if (result.ok && (d.status === true || waybill)) {
        res.json({
          success: true,
          provider: 'fship',
          env: result.usedEnv,
          waybill: waybill || apiorderid || orderId,
          apiorderid: apiorderid || orderId,
          courierName: String(d.courierName || d.courier_name || `Fship ${expressType === 'air' ? 'Air' : 'Surface'}`),
          status: String(d.response || 'Manifested'),
        });
        return;
      }

      res.status(400).json({
        success: false,
        error: String(
          d.response ||
            d.message ||
            d.error ||
            'Fship could not create the order. Check pick_Address_ID, customer pincode, and Fship account balance.'
        ),
      });
    } catch {
      res.status(502).json({ success: false, error: 'Unable to reach Fship order booking servers right now.' });
    }
  });

  // Fship 4: Register Pickup -> POST /api/registerpickup (Admin Authorized Only)
  app.post('/api/fship/register-pickup', requireAdminAuth, async (req: Request, res: Response) => {
    const waybill = typeof req.body?.waybill === 'string' ? req.body.waybill.trim() : '';
    const waybillsInput = Array.isArray(req.body?.waybills)
      ? req.body.waybills.map((w: unknown) => String(w || '').trim()).filter((w: string) => /^[A-Za-z0-9_-]{4,40}$/.test(w))
      : [];
    const waybills = waybillsInput.length > 0 ? waybillsInput : /^[A-Za-z0-9_-]{4,40}$/.test(waybill) ? [waybill] : [];

    if (waybills.length === 0) {
      res.status(400).json({ success: false, error: 'Valid waybill is required to register pickup.' });
      return;
    }

    try {
      const result = await callFShipV1(
        '/api/registerpickup',
        { waybills },
        { env: typeof req.body?.env === 'string' ? req.body.env : undefined, clientKey: extractFshipClientKey(req) }
      );

      if (result.missingKey) {
        res.status(503).json({ success: false, configured: false, error: 'Fship API signature key is not configured.' });
        return;
      }

      const d = result.data;
      if (result.ok && d.status !== false) {
        res.json({
          success: true,
          env: result.usedEnv,
          waybills,
          message: String(d.response || d.message || 'Pickup registered successfully on Fship.'),
          raw: d,
        });
        return;
      }

      res.status(result.status === 401 || result.status === 403 ? 401 : 400).json({
        success: false,
        error: String(d.response || d.message || 'Fship pickup registration failed.'),
      });
    } catch {
      res.status(502).json({ success: false, error: 'Unable to reach Fship pickup registration endpoint.' });
    }
  });

  // Fship 5: Live Tracking -> POST /api/trackinghistory & /api/shipmentsummary
  app.post('/api/fship/track', async (req: Request, res: Response) => {
    const waybill = typeof req.body?.waybill === 'string' ? req.body.waybill.trim() : '';
    if (!/^[A-Za-z0-9_-]{4,40}$/.test(waybill)) {
      res.status(400).json({ found: false, error: 'Please provide a valid Waybill / AWB number.' });
      return;
    }

    const opts = {
      env: typeof req.body?.env === 'string' ? req.body.env : undefined,
      clientKey: extractFshipClientKey(req),
    };

    try {
      const [historyRes, summaryRes] = await Promise.all([
        callFShipV1('/api/trackinghistory', { waybill }, opts),
        callFShipV1('/api/shipmentsummary', { waybill }, opts),
      ]);

      if (historyRes.missingKey && summaryRes.missingKey) {
        res.status(503).json({ found: false, configured: false, waybill, error: 'Fship API signature key is not configured.' });
        return;
      }

      if (
        (historyRes.status === 401 || historyRes.status === 403) &&
        (summaryRes.status === 401 || summaryRes.status === 403)
      ) {
        res.status(401).json({ found: false, waybill, error: 'Fship API rejected the configured signature key.' });
        return;
      }

      const hData = historyRes.data || {};
      const sData = summaryRes.data || {};
      const hSummary = (hData.summary && typeof hData.summary === 'object' ? hData.summary : {}) as Record<string, unknown>;
      const sSummary = (sData.summary && typeof sData.summary === 'object' ? sData.summary : sData) as Record<string, unknown>;
      const rawScans = Array.isArray(hData.scans)
        ? (hData.scans as Array<Record<string, unknown>>)
        : Array.isArray(hData.trackingdata)
          ? (hData.trackingdata as Array<Record<string, unknown>>)
          : [];

      const scans = rawScans.map((s) => ({
        status: String(s.status || s.scan || s.Scan || s.activity || ''),
        location: String(s.location || s.scannedLocation || s.ScannedLocation || s.city || ''),
        timestamp: String(s.date || s.scanDateTime || s.ScanDateTime || s.timestamp || ''),
        instructions: String(s.remark || s.instructions || s.Instructions || s.description || ''),
      }));

      const hasData =
        scans.length > 0 ||
        Boolean(hSummary.status || hSummary.currentStatus || sSummary.status || sSummary.currentStatus);

      if (!hasData) {
        res.status(404).json({
          found: false,
          waybill,
          provider: 'fship',
          error: String(hData.response || sData.response || `No live Fship shipment found for waybill ${waybill}.`),
        });
        return;
      }

      res.json({
        found: true,
        provider: 'fship',
        env: historyRes.usedEnv,
        waybill: String(hSummary.waybill || sSummary.waybill || hSummary.awb || waybill),
        orderRef: String(hSummary.orderid || sSummary.orderid || hSummary.orderId || ''),
        status: String(sSummary.status || sSummary.currentStatus || hSummary.status || hSummary.currentStatus || scans[0]?.status || 'In Transit'),
        location: String(sSummary.location || hSummary.location || scans[0]?.location || ''),
        statusTime: String(sSummary.statusDateTime || hSummary.statusDateTime || scans[0]?.timestamp || ''),
        instructions: String(sSummary.remark || hSummary.remark || hData.response || ''),
        origin: String(sSummary.origin || hSummary.origin || sSummary.pickupCity || ''),
        destination: String(sSummary.destination || hSummary.destination || sSummary.deliveryCity || ''),
        expectedDelivery: String(sSummary.expectedDeliveryDate || hSummary.expectedDeliveryDate || sSummary.edd || ''),
        scans,
      });
    } catch {
      res.status(502).json({ found: false, waybill, error: 'Unable to reach Fship tracking servers right now.' });
    }
  });

  // Fship 6: Cancel Shipment -> POST /api/cancelorder (Admin Authorized Only)
  app.post('/api/fship/cancel', requireAdminAuth, async (req: Request, res: Response) => {
    const waybill = typeof req.body?.waybill === 'string' ? req.body.waybill.trim() : '';
    const reason =
      typeof req.body?.reason === 'string' && req.body.reason.trim()
        ? req.body.reason.trim().slice(0, 200)
        : 'Cancelled by seller';

    if (!/^[A-Za-z0-9_-]{4,40}$/.test(waybill)) {
      res.status(400).json({ success: false, error: 'Valid waybill is required to cancel order.' });
      return;
    }

    try {
      const result = await callFShipV1(
        '/api/cancelorder',
        { waybill, reason },
        { env: typeof req.body?.env === 'string' ? req.body.env : undefined, clientKey: extractFshipClientKey(req) }
      );

      if (result.missingKey) {
        res.status(503).json({ success: false, configured: false, error: 'Fship API signature key is not configured.' });
        return;
      }

      const d = result.data;
      if (result.ok && d.status !== false) {
        res.json({
          success: true,
          env: result.usedEnv,
          waybill,
          message: String(d.response || d.message || 'Shipment cancelled on Fship.'),
        });
        return;
      }

      res.status(result.status === 401 || result.status === 403 ? 401 : 400).json({
        success: false,
        error: String(d.response || d.message || 'Fship order cancellation failed.'),
      });
    } catch {
      res.status(502).json({ success: false, error: 'Unable to reach Fship cancellation endpoint.' });
    }
  });

  // --------------------------------------------------------------------------
  // 6. Order Confirmation Webhook Proxy (Server-side Make.com dispatch)
  // --------------------------------------------------------------------------
  const webhookRateLimit = new Map<string, { count: number; resetAt: number }>();

  const handleOrderNotifyWebhook = async (req: Request, res: Response) => {
    // Lightweight in-memory rate limit per IP (20 requests / 5 minutes)
    const ip = String(req.ip || req.socket.remoteAddress || 'unknown');
    const now = Date.now();
    const bucket = webhookRateLimit.get(ip);
    if (!bucket || bucket.resetAt < now) {
      webhookRateLimit.set(ip, { count: 1, resetAt: now + 5 * 60 * 1000 });
    } else if (bucket.count >= 20) {
      res.status(429).json({ ok: false, error: 'Too many requests.' });
      return;
    } else {
      bucket.count += 1;
    }

    const webhookUrl = getValidatedWebhookUrlGlobal();
    if (!webhookUrl) {
      console.error('[NotifyOrder] MAKE_WEBHOOK_URL/ORDER_WEBHOOK_URL missing or invalid; SMS skipped, will still attempt EmailJS.');
    }

    const phone = normalizeServerPhoneToE164Global(typeof req.body?.phone === 'string' ? req.body.phone : '');
    if (!phone) {
      res.status(400).json({ ok: false, error: 'Valid customer phone number with country code is required.' });
      return;
    }

    const customerName =
      typeof req.body?.customerName === 'string'
        ? req.body.customerName.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 120)
        : '';
    if (!customerName) {
      res.status(400).json({ ok: false, error: 'Non-empty customerName is required.' });
      return;
    }

    const orderNumber = typeof req.body?.orderNumber === 'string' ? req.body.orderNumber.trim() : '';
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(orderNumber)) {
      res.status(400).json({ ok: false, error: 'Valid orderNumber is required.' });
      return;
    }

    const rawAmount =
      typeof req.body?.orderAmount === 'string' || typeof req.body?.orderAmount === 'number'
        ? String(req.body.orderAmount).trim()
        : '';
    const amountNum = Number(rawAmount);
    if (!rawAmount || !Number.isFinite(amountNum) || amountNum < 0 || amountNum > 10000000) {
      res.status(400).json({ ok: false, error: 'Valid orderAmount is required.' });
      return;
    }
    const orderAmount = String(Math.round(amountNum));

    const itemName =
      typeof req.body?.itemName === 'string'
        ? req.body.itemName.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 300)
        : '';
    if (!itemName) {
      res.status(400).json({ ok: false, error: 'Non-empty itemName is required.' });
      return;
    }

    const gstBillingAddress =
      typeof req.body?.gstBillingAddress === 'string' && req.body.gstBillingAddress.trim()
        ? req.body.gstBillingAddress.trim().slice(0, 400)
        : undefined;
    const pickupAddress =
      typeof req.body?.pickupAddress === 'string' && req.body.pickupAddress.trim()
        ? req.body.pickupAddress.trim().slice(0, 400)
        : undefined;
    const rtoAddress =
      typeof req.body?.rtoAddress === 'string' && req.body.rtoAddress.trim()
        ? req.body.rtoAddress.trim().slice(0, 400)
        : undefined;
    const paymentMode =
      typeof req.body?.paymentMode === 'string' && req.body.paymentMode.trim()
        ? req.body.paymentMode.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 60)
        : undefined;
    const advancePaid =
      typeof req.body?.advancePaid === 'string' || typeof req.body?.advancePaid === 'number'
        ? String(req.body.advancePaid).trim().slice(0, 20)
        : undefined;
    const codBalanceDue =
      typeof req.body?.codBalanceDue === 'string' || typeof req.body?.codBalanceDue === 'number'
        ? String(req.body.codBalanceDue).trim().slice(0, 20)
        : undefined;
    const refundDueIfAny =
      typeof req.body?.refundDueIfAny === 'string' || typeof req.body?.refundDueIfAny === 'number'
        ? String(req.body.refundDueIfAny).trim().slice(0, 20)
        : undefined;

    const customerEmail =
      typeof req.body?.customerEmail === 'string' && req.body.customerEmail.includes('@')
        ? req.body.customerEmail.trim().slice(0, 120)
        : '';

    const smsResult = webhookUrl
      ? await dispatchServerOrderSms({
          webhookUrl,
          orderNumber,
          phone,
          customerName,
          customerEmail,
          orderAmount,
          itemName,
          gstBillingAddress,
          pickupAddress,
          rtoAddress,
          paymentMode,
          advancePaid,
          codBalanceDue,
          refundDueIfAny,
        })
      : { ok: false, duplicate: false, error: 'MAKE_WEBHOOK_URL is not configured or rejected in server secrets.' };

    // Also trigger server-side confirmation Email (customer + admin) when not already sent
    const numericTotal = Number(orderAmount) || 0;
    const numericAdvance = Number(advancePaid) || 0;
    const numericBalance = Number(codBalanceDue) || 0;
    const numericRefund = Number(refundDueIfAny) || 0;
    const emailOrderRecord: ServerOrderRecord = {
      id: orderNumber,
      invoiceNumber:
        typeof req.body?.invoiceNumber === 'string' && req.body.invoiceNumber.trim()
          ? req.body.invoiceNumber.trim().slice(0, 64)
          : `INV-${orderNumber}`,
      date: new Date().toISOString(),
      customer: {
        fullName: customerName,
        phone,
        email: customerEmail,
        street: typeof req.body?.customerStreet === 'string' ? req.body.customerStreet.trim().slice(0, 300) : '',
        city: typeof req.body?.customerCity === 'string' ? req.body.customerCity.trim().slice(0, 100) : '',
        state: typeof req.body?.customerState === 'string' ? req.body.customerState.trim().slice(0, 100) : '',
        pincode: typeof req.body?.customerPincode === 'string' ? req.body.customerPincode.trim().slice(0, 12) : '',
      },
      items: Array.isArray(req.body?.items) && req.body.items.length > 0
        ? req.body.items.slice(0, 50).map((it: Record<string, unknown>) => ({
            id: String(it?.id || 'item').slice(0, 80),
            name: String(it?.name || 'Spare Part').slice(0, 180),
            partNumber: String(it?.partNumber || '').slice(0, 80),
            price: Number(it?.price) || 0,
            quantity: Math.max(1, Number(it?.quantity) || 1),
            imageUrl: '',
          }))
        : [
            {
              id: 'order-summary',
              name: itemName,
              partNumber: '',
              price: numericTotal,
              quantity: 1,
              imageUrl: '',
            },
          ],
      subtotal: Number(req.body?.subtotal) || numericTotal,
      discount: Number(req.body?.discount) || 0,
      shippingFee: Number(req.body?.shippingFee) || 0,
      total: numericTotal,
      gstMode: 'inclusive',
      gstPercent: 18,
      gstAmount: computeServerInclusiveGst(Number(req.body?.subtotal) || numericTotal, Number(req.body?.discount) || 0, 18).gstAmount,
      paymentMethod: paymentMode === 'Partial COD' ? 'Partial COD' : paymentMode === 'COD' ? 'cod' : 'Online (Razorpay)',
      paymentMode: paymentMode === 'Partial COD' ? 'Partial COD' : paymentMode === 'COD' ? 'COD' : 'Full Prepaid',
      paymentStatus: paymentMode === 'Partial COD' ? 'Partial Paid' : paymentMode === 'COD' ? 'Pending' : 'Paid',
      advancePaid: numericAdvance,
      codBalanceDue: numericBalance,
      refundDueIfAny: numericRefund,
      orderStatus: 'confirmed',
      status: 'Confirmed',
      transactionRef: typeof req.body?.transactionRef === 'string' ? req.body.transactionRef.trim().slice(0, 80) : '',
      razorpayPaymentId: typeof req.body?.razorpayPaymentId === 'string' ? req.body.razorpayPaymentId.trim().slice(0, 80) : '',
      razorpay_payment_id: typeof req.body?.razorpayPaymentId === 'string' ? req.body.razorpayPaymentId.trim().slice(0, 80) : '',
      paidAt: paymentMode === 'COD' ? '' : new Date().toISOString(),
      gstBillingAddress: gstBillingAddress || DEFAULT_GST_BILLING_ADDRESS,
      pickupAddress: pickupAddress || `${DEFAULT_WAREHOUSE_ADDRESS}, Pincode: 201016`,
      rtoAddress: rtoAddress || `${DEFAULT_WAREHOUSE_ADDRESS}, Pincode: 201016`,
      statusHistory: [],
    };
    const emailResult: OrderEmailDispatchResult = await dispatchServerOrderEmails(emailOrderRecord).catch((err) => {
      console.error(`[NotifyOrder] Email dispatch error order=${orderNumber}:`, err);
      return { sent: false, customerSent: false, ownerSent: false } as OrderEmailDispatchResult;
    });

    if (!smsResult.ok && !emailResult.sent) {
      res.status(502).json({
        ok: false,
        smsSent: false,
        emailSent: false,
        customerEmailSent: Boolean(emailResult.customerSent),
        ownerEmailSent: Boolean(emailResult.ownerSent),
        error: smsResult.error || 'Unable to deliver order notifications.',
      });
      return;
    }

    res.json({
      ok: true,
      smsSent: smsResult.ok,
      emailSent: emailResult.sent,
      customerEmailSent: Boolean(emailResult.customerSent),
      ownerEmailSent: Boolean(emailResult.ownerSent),
      ...(emailResult.emailSentAt ? { emailSentAt: emailResult.emailSentAt } : {}),
      ...(emailResult.skippedDuplicate ? { emailSkippedDuplicate: true } : {}),
      ...(smsResult.duplicate ? { duplicate: true } : {}),
      ...(smsResult.error ? { smsError: smsResult.error } : {}),
    });
  };

  app.post('/api/notify-order', handleOrderNotifyWebhook);
  app.post('/api/order-webhook', handleOrderNotifyWebhook);

  // --------------------------------------------------------------------------
  // 7. Automatic Server-Side Product Image Optimization (Resize + WebP + LRU)
  // --------------------------------------------------------------------------
  const IMAGE_OPT_CACHE_MAX_ENTRIES = 300;
  const IMAGE_OPT_CACHE_MAX_BYTES = 18 * 1024 * 1024; // 18 MB ceiling (~300 x 30-45 KB WebP buffers)
  const IMAGE_OPT_MAX_INPUT_BYTES = 12 * 1024 * 1024; // 12 MB max source download
  const IMAGE_OPT_FETCH_TIMEOUT_MS = 4000; // Strict 4000ms AbortController timeout
  const IMAGE_OPT_CACHE_CONTROL = 'public, max-age=2592000, immutable';
  const FALLBACK_WEBP_CANDIDATES = [
    path.resolve(__dirname, 'public', 'assets', 'aistudio', 'fallback_engine_piston.webp'),
    path.resolve(__dirname, 'dist', 'assets', 'aistudio', 'fallback_engine_piston.webp'),
  ];
  let cachedFallbackWebpBuffer: Buffer | null | undefined = undefined;
  const getFallbackWebpBuffer = (): Buffer | null => {
    if (cachedFallbackWebpBuffer !== undefined) return cachedFallbackWebpBuffer;
    for (const candidate of FALLBACK_WEBP_CANDIDATES) {
      try {
        if (fs.existsSync(candidate)) {
          cachedFallbackWebpBuffer = fs.readFileSync(candidate);
          return cachedFallbackWebpBuffer;
        }
      } catch {
        // try next candidate
      }
    }
    cachedFallbackWebpBuffer = null;
    return null;
  };
  const SAFE_RASTER_MIME_TYPES = new Set([
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
    'image/avif',
    'image/gif',
    'image/bmp',
    'image/tiff',
  ]);

  interface OptimizedImageCacheEntry {
    buffer: Buffer;
    contentType: string;
  }

  const optimizedImageCache = new Map<string, OptimizedImageCacheEntry>();
  let optimizedImageCacheBytes = 0;

  const setOptimizedImageCache = (key: string, entry: OptimizedImageCacheEntry) => {
    if (entry.buffer.length > 512 * 1024) return; // Don't cache unusually large buffers
    const existing = optimizedImageCache.get(key);
    if (existing) {
      optimizedImageCacheBytes -= existing.buffer.length;
      optimizedImageCache.delete(key);
    }
    optimizedImageCache.set(key, entry);
    optimizedImageCacheBytes += entry.buffer.length;

    while (
      optimizedImageCache.size > IMAGE_OPT_CACHE_MAX_ENTRIES ||
      optimizedImageCacheBytes > IMAGE_OPT_CACHE_MAX_BYTES
    ) {
      const oldestKey = optimizedImageCache.keys().next().value;
      if (!oldestKey) break;
      const oldest = optimizedImageCache.get(oldestKey);
      if (oldest) optimizedImageCacheBytes -= oldest.buffer.length;
      optimizedImageCache.delete(oldestKey);
    }
  };

  let sharpLoaderPromise: Promise<((input: Buffer) => any) | null> | null = null;
  const getSharpInstance = async (): Promise<((input: Buffer) => any) | null> => {
    if (!sharpLoaderPromise) {
      sharpLoaderPromise = import('sharp')
        .then((mod) => (mod?.default || mod) as (input: Buffer) => any)
        .catch(() => null);
    }
    return sharpLoaderPromise;
  };

  const isPrivateOrReservedIp = (ip: string): boolean => {
    const clean = ip.trim().toLowerCase();
    if (!clean) return true;

    if (net.isIPv4(clean)) {
      const parts = clean.split('.').map(Number);
      if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
      const [a, b] = parts;
      if (a === 0 || a === 10 || a === 127) return true;
      if (a === 169 && b === 254) return true; // link-local / cloud metadata
      if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918
      if (a === 192 && b === 168) return true; // RFC1918
      if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
      if (a >= 224) return true; // multicast / reserved
      return false;
    }

    if (net.isIPv6(clean)) {
      if (clean === '::' || clean === '::1') return true;
      if (clean.startsWith('fc') || clean.startsWith('fd')) return true; // unique local
      if (clean.startsWith('fe8') || clean.startsWith('fe9') || clean.startsWith('fea') || clean.startsWith('feb')) {
        return true; // link-local
      }
      if (clean.startsWith('ff')) return true; // multicast
      if (clean.startsWith('::ffff:')) {
        const mappedV4 = clean.slice('::ffff:'.length);
        if (net.isIPv4(mappedV4)) return isPrivateOrReservedIp(mappedV4);
      }
      return false;
    }

    return true;
  };

  const validateSafeExternalImageUrl = async (raw: string): Promise<URL | null> => {
    try {
      const parsed = new URL(raw);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
      if (parsed.username || parsed.password) return null;
      if (parsed.pathname.includes('/api/optimize-image')) return null;

      const host = parsed.hostname.toLowerCase();
      if (
        !host ||
        host === 'localhost' ||
        host.endsWith('.localhost') ||
        host.endsWith('.local') ||
        host.endsWith('.internal') ||
        host === 'metadata.google.internal'
      ) {
        return null;
      }

      if (net.isIP(host)) {
        return isPrivateOrReservedIp(host) ? null : parsed;
      }

      const records = await dns.lookup(host, { all: true }).catch(() => []);
      if (records.length === 0) return null;
      for (const rec of records) {
        if (isPrivateOrReservedIp(rec.address)) {
          return null;
        }
      }
      return parsed;
    } catch {
      return null;
    }
  };

  const fetchExternalImageSafely = async (
    initialUrl: URL,
    timeoutMs: number = IMAGE_OPT_FETCH_TIMEOUT_MS
  ): Promise<{ buffer: Buffer; contentType: string; timedOut?: false } | { timedOut: true } | null> => {
    let currentUrl = initialUrl;

    for (let hop = 0; hop <= 3; hop += 1) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const upstream = await fetch(currentUrl.toString(), {
          method: 'GET',
          redirect: 'manual',
          signal: controller.signal,
          headers: {
            'User-Agent': 'SahajCapitalAutomobileImageOptimizer/1.0',
            Accept: 'image/webp,image/avif,image/jpeg,image/png,image/*;q=0.8',
          },
        });

        if (upstream.status >= 300 && upstream.status < 400) {
          const loc = upstream.headers.get('location');
          if (!loc) return null;
          const nextCandidate = new URL(loc, currentUrl).toString();
          const validatedNext = await validateSafeExternalImageUrl(nextCandidate);
          if (!validatedNext) return null;
          currentUrl = validatedNext;
          continue;
        }

        if (!upstream.ok) return null;

        const rawCt = (upstream.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
        if (!SAFE_RASTER_MIME_TYPES.has(rawCt)) {
          return null;
        }

        const contentLengthHeader = Number(upstream.headers.get('content-length') || 0);
        if (contentLengthHeader > IMAGE_OPT_MAX_INPUT_BYTES) {
          return null;
        }

        if (!upstream.body) {
          const ab = await upstream.arrayBuffer();
          if (ab.byteLength === 0 || ab.byteLength > IMAGE_OPT_MAX_INPUT_BYTES) return null;
          return { buffer: Buffer.from(ab), contentType: rawCt };
        }

        const reader = upstream.body.getReader();
        const chunks: Uint8Array[] = [];
        let totalBytes = 0;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            totalBytes += value.byteLength;
            if (totalBytes > IMAGE_OPT_MAX_INPUT_BYTES) {
              await reader.cancel().catch(() => {});
              return null;
            }
            chunks.push(value);
          }
        }

        if (totalBytes === 0) return null;
        return { buffer: Buffer.concat(chunks, totalBytes), contentType: rawCt };
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return { timedOut: true };
        }
        return null;
      } finally {
        clearTimeout(timeout);
      }
    }

    return null;
  };

  app.get('/api/optimize-image', async (req: Request, res: Response) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl || rawUrl.length > 2048) {
      res.status(400).json({ error: 'Valid external image url query parameter is required.' });
      return;
    }

    const requestedWidth = Number(req.query.w);
    const targetWidth =
      Number.isFinite(requestedWidth) && requestedWidth > 0
        ? Math.max(80, Math.min(1200, Math.round(requestedWidth)))
        : 320;

    const validatedUrl = await validateSafeExternalImageUrl(rawUrl);
    if (!validatedUrl) {
      res.status(400).json({ error: 'Image URL is invalid or not permitted.' });
      return;
    }

    const normalizedSourceUrl = validatedUrl.toString();
    const cacheKey = `${targetWidth}|${normalizedSourceUrl}`;

    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    const cached = optimizedImageCache.get(cacheKey);
    if (cached) {
      // Refresh LRU position for instant <50ms repeat loads
      optimizedImageCache.delete(cacheKey);
      optimizedImageCache.set(cacheKey, cached);
      res.setHeader('Content-Type', cached.contentType);
      res.setHeader('Cache-Control', IMAGE_OPT_CACHE_CONTROL);
      res.setHeader('X-Image-Cache', 'HIT');
      res.status(200).send(cached.buffer);
      return;
    }

    const sendFallbackOrRedirect = (preferPlaceholder: boolean) => {
      if (preferPlaceholder) {
        const fallbackBuf = getFallbackWebpBuffer();
        if (fallbackBuf) {
          res.setHeader('Content-Type', 'image/webp');
          res.setHeader('Cache-Control', 'public, max-age=300');
          res.status(200).send(fallbackBuf);
          return;
        }
      }
      res.redirect(302, normalizedSourceUrl);
    };

    try {
      const fetched = await fetchExternalImageSafely(validatedUrl);
      if (!fetched) {
        sendFallbackOrRedirect(false);
        return;
      }
      if ('timedOut' in fetched && fetched.timedOut) {
        sendFallbackOrRedirect(true);
        return;
      }

      const sharpFn = await getSharpInstance();
      if (sharpFn) {
        try {
          const webpBuffer: Buffer = await sharpFn(fetched.buffer)
            .rotate()
            .resize({ width: targetWidth, withoutEnlargement: true })
            .webp({ quality: 70 })
            .toBuffer();

          setOptimizedImageCache(cacheKey, { buffer: webpBuffer, contentType: 'image/webp' });
          res.setHeader('Content-Type', 'image/webp');
          res.setHeader('Cache-Control', IMAGE_OPT_CACHE_CONTROL);
          res.setHeader('X-Image-Cache', 'MISS');
          res.status(200).send(webpBuffer);
          return;
        } catch {
          // If sharp cannot decode this particular format, stream original safely below
        }
      }

      setOptimizedImageCache(cacheKey, {
        buffer: fetched.buffer,
        contentType: fetched.contentType,
      });
      res.setHeader('Content-Type', fetched.contentType);
      res.setHeader('Cache-Control', IMAGE_OPT_CACHE_CONTROL);
      res.setHeader('X-Image-Cache', 'MISS');
      res.status(200).send(fetched.buffer);
    } catch {
      sendFallbackOrRedirect(false);
    }
  });

  // --------------------------------------------------------------------------
  // Admin Direct Upload & Bulk WebP Converter (max 800x800, <= 150 KB, no Base64 in Firestore)
  // --------------------------------------------------------------------------
  const publicPartsDir = path.resolve(__dirname, 'public', 'assets', 'parts');
  const distPartsDir = path.resolve(__dirname, 'dist', 'assets', 'parts');
  const publicUploadsDir = path.resolve(__dirname, 'public', 'assets', 'uploads');
  const distUploadsDir = path.resolve(__dirname, 'dist', 'assets', 'uploads');

  app.use(
    '/assets/parts',
    express.static(publicPartsDir, {
      maxAge: '30d',
      immutable: true,
      setHeaders: (res) => {
        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
        res.setHeader('X-Content-Type-Options', 'nosniff');
      },
    })
  );

  app.use(
    '/assets/uploads',
    express.static(publicUploadsDir, {
      maxAge: '30d',
      immutable: true,
      setHeaders: (res) => {
        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
        res.setHeader('X-Content-Type-Options', 'nosniff');
      },
    })
  );

  let recoveredPartsManifest: Record<string, string> = {};
  try {
    const manifestPath = path.resolve(__dirname, 'src', 'data', 'recoveredPartsManifest.json');
    if (fs.existsSync(manifestPath)) {
      recoveredPartsManifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as Record<
        string,
        string
      >;
    }
  } catch {
    recoveredPartsManifest = {};
  }

  const convertBufferToCompactWebp = async (
    rawBuffer: Buffer,
    maxBytes: number = 150 * 1024
  ): Promise<Buffer | null> => {
    const sharpFn = await getSharpInstance();
    if (!sharpFn) return null;

    for (const dim of [800, 640, 520, 420]) {
      for (const q of [75, 65, 55, 45]) {
        const out: Buffer = await sharpFn(rawBuffer)
          .rotate()
          .resize({ width: dim, height: dim, fit: 'inside', withoutEnlargement: true })
          .webp({ quality: q })
          .toBuffer();
        if (out.length <= maxBytes) {
          return out;
        }
      }
    }

    const finalOut: Buffer = await sharpFn(rawBuffer)
      .rotate()
      .resize({ width: 380, height: 380, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 40 })
      .toBuffer();
    return finalOut.length <= maxBytes ? finalOut : null;
  };

  // Resilient fallback if an ephemeral container restarted and /assets/uploads/:fileName has ?r=<base64url>
  app.get('/assets/uploads/:fileName', async (req: Request, res: Response, next: NextFunction) => {
    const safeName = path.basename(String(req.params.fileName || '')).replace(/[^a-zA-Z0-9._-]/g, '');
    if (!safeName.toLowerCase().endsWith('.webp')) {
      next();
      return;
    }

    for (const dir of [publicUploadsDir, distUploadsDir, publicPartsDir, distPartsDir]) {
      const candidate = path.join(dir, safeName);
      if (fs.existsSync(candidate)) {
        res.setHeader('Content-Type', 'image/webp');
        res.setHeader('Cache-Control', IMAGE_OPT_CACHE_CONTROL);
        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
        res.sendFile(candidate);
        return;
      }
    }

    const encodedSource = typeof req.query.r === 'string' ? req.query.r.trim() : '';
    if (!encodedSource || encodedSource.length > 1600) {
      next();
      return;
    }

    try {
      const decodedUrl = Buffer.from(encodedSource, 'base64url').toString('utf8').trim();
      const validated = await validateSafeExternalImageUrl(decodedUrl);
      if (!validated) {
        next();
        return;
      }
      const fetched = await fetchExternalImageSafely(validated, 7000);
      if (!fetched || 'timedOut' in fetched) {
        next();
        return;
      }
      const webpBuffer = await convertBufferToCompactWebp(fetched.buffer);
      if (!webpBuffer) {
        next();
        return;
      }
      try {
        fs.mkdirSync(publicUploadsDir, { recursive: true });
        fs.writeFileSync(path.join(publicUploadsDir, safeName), webpBuffer);
      } catch {
        // ignore disk write errors in read-only environments
      }
      res.setHeader('Content-Type', 'image/webp');
      res.setHeader('Cache-Control', IMAGE_OPT_CACHE_CONTROL);
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.status(200).send(webpBuffer);
    } catch {
      next();
    }
  });

  app.post('/api/admin/convert-image-to-webp', async (req: Request, res: Response) => {
    const authorized = await isAuthorizedAdminToken(req.headers.authorization);
    if (!authorized) {
      res.status(401).json({
        error: 'Admin Google Sign-In required to convert images to WebP. Please sign in as Admin.',
      });
      return;
    }

    const rawSourceUrl = typeof req.body?.sourceUrl === 'string' ? req.body.sourceUrl.trim() : '';
    const rawBase64 =
      typeof req.body?.base64DataUrl === 'string' ? req.body.base64DataUrl.trim() : '';
    const rawFileName = typeof req.body?.fileName === 'string' ? req.body.fileName.trim() : 'part';

    // 1. Check pre-baked static manifest first for instant, permanent /assets/parts/*.webp resolution
    if (rawSourceUrl && recoveredPartsManifest[rawSourceUrl]) {
      const staticUrl = recoveredPartsManifest[rawSourceUrl];
      const staticRel = staticUrl.replace(/^\/+/, '');
      const pubFile = path.resolve(__dirname, 'public', staticRel);
      const distFile = path.resolve(__dirname, 'dist', staticRel);
      if (fs.existsSync(pubFile) || fs.existsSync(distFile)) {
        const sizeBytes = fs.existsSync(pubFile)
          ? fs.statSync(pubFile).size
          : fs.statSync(distFile).size;
        res.json({
          success: true,
          url: staticUrl,
          sizeKb: Math.max(1, Math.round(sizeBytes / 1024)),
          prebaked: true,
        });
        return;
      }
    }

    let rawBuffer: Buffer | null = null;
    let recoverableSourceUrl = '';

    if (rawBase64) {
      if (!/^data:image\/[a-z0-9.+-]+;base64,/i.test(rawBase64)) {
        res.status(400).json({ error: 'Invalid Base64 image string.' });
        return;
      }
      const commaIdx = rawBase64.indexOf(',');
      const payload = commaIdx >= 0 ? rawBase64.slice(commaIdx + 1) : '';
      try {
        rawBuffer = Buffer.from(payload, 'base64');
      } catch {
        res.status(400).json({ error: 'Could not decode Base64 image payload.' });
        return;
      }
    } else if (rawSourceUrl) {
      let candidateUrl = rawSourceUrl;
      if (candidateUrl.startsWith('//')) candidateUrl = `https:${candidateUrl}`;
      const validated = await validateSafeExternalImageUrl(candidateUrl);
      if (!validated) {
        res.status(400).json({ error: 'Invalid or disallowed external image URL.' });
        return;
      }
      const fetched = await fetchExternalImageSafely(validated, 8000);
      if (!fetched) {
        res.status(422).json({ error: 'Source image URL returned 404 or is not a valid image.' });
        return;
      }
      if ('timedOut' in fetched && fetched.timedOut) {
        res.status(504).json({ error: 'Timed out fetching source image URL.' });
        return;
      }
      rawBuffer = fetched.buffer;
      recoverableSourceUrl = validated.toString();
    } else {
      res.status(400).json({ error: 'Either sourceUrl or base64DataUrl is required.' });
      return;
    }

    if (!rawBuffer || rawBuffer.length === 0) {
      res.status(400).json({ error: 'Empty image payload.' });
      return;
    }

    try {
      const webpBuffer = await convertBufferToCompactWebp(rawBuffer, 150 * 1024);
      if (!webpBuffer) {
        res.status(422).json({
          error: 'Could not convert image into a <= 150 KB WebP file on server.',
        });
        return;
      }

      if (isCloudinaryConfigured) {
        try {
          const cldResult = await uploadWebpBufferToCloudinary(webpBuffer, {
            fileName: rawFileName,
            folder: 'sahaj-capital-products',
          });
          const sizeKb = Math.max(1, Math.round(cldResult.bytes / 1024));
          res.json({
            success: true,
            url: cldResult.secure_url,
            sizeKb,
          });
          return;
        } catch (cldErr) {
          console.error('[convert-image-to-webp] Cloudinary upload failed, falling back to local file:', cldErr);
        }
      }

      const safeSlug =
        path
          .basename(rawFileName, path.extname(rawFileName))
          .toLowerCase()
          .replace(/[^a-z0-9-]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 32) || 'part';
      const contentHash = crypto.createHash('sha1').update(webpBuffer).digest('hex').slice(0, 10);
      const fileName = `${safeSlug}-${contentHash}.webp`;

      fs.mkdirSync(publicUploadsDir, { recursive: true });
      fs.writeFileSync(path.join(publicUploadsDir, fileName), webpBuffer);
      if (fs.existsSync(path.resolve(__dirname, 'dist'))) {
        fs.mkdirSync(distUploadsDir, { recursive: true });
        fs.writeFileSync(path.join(distUploadsDir, fileName), webpBuffer);
      }

      const sizeKb = Math.max(1, Math.round(webpBuffer.length / 1024));
      let finalUrl = `/assets/uploads/${fileName}`;
      if (recoverableSourceUrl && recoverableSourceUrl.length <= 900) {
        const encodedRef = Buffer.from(recoverableSourceUrl, 'utf8').toString('base64url');
        finalUrl = `${finalUrl}?r=${encodedRef}`;
      }

      res.json({
        success: true,
        url: finalUrl,
        sizeKb,
      });
    } catch (err) {
      console.error('[convert-image-to-webp] Conversion failed:', err);
      res.status(500).json({ error: 'Failed to convert image to WebP.' });
    }
  });

  app.post('/api/admin/upload-webp', async (req: Request, res: Response) => {
    const isSuperAdmin = await isAuthorizedAdminToken(req.headers.authorization);
    const isStaff = Boolean(getActiveStaffSessionFromHeader(req.headers.authorization));
    if (!isSuperAdmin && !isStaff) {
      res.status(401).json({
        error: 'Admin or Staff sign-in required to upload WebP images.',
      });
      return;
    }

    const imageDataUrl = typeof req.body?.imageDataUrl === 'string' ? req.body.imageDataUrl.trim() : '';
    const rawFileName = typeof req.body?.fileName === 'string' ? req.body.fileName.trim() : 'part';

    if (!/^data:image\/webp;base64,/i.test(imageDataUrl)) {
      res.status(400).json({ error: 'Only WebP image payloads are accepted.' });
      return;
    }

    const commaIdx = imageDataUrl.indexOf(',');
    const base64Payload = commaIdx >= 0 ? imageDataUrl.slice(commaIdx + 1) : '';
    let webpBuffer: Buffer;
    try {
      webpBuffer = Buffer.from(base64Payload, 'base64');
    } catch {
      res.status(400).json({ error: 'Invalid base64 WebP payload.' });
      return;
    }

    const MAX_WEBP_UPLOAD_BYTES = 150 * 1024;
    if (webpBuffer.length === 0) {
      res.status(400).json({ error: 'Uploaded image buffer is empty.' });
      return;
    }
    if (webpBuffer.length > MAX_WEBP_UPLOAD_BYTES) {
      const kb = Math.round(webpBuffer.length / 1024);
      res.status(413).json({
        error: `Compressed WebP size is ${kb} KB, exceeding the strict 150 KB limit.`,
      });
      return;
    }

    const sharpFn = await getSharpInstance();
    if (sharpFn) {
      try {
        webpBuffer = await sharpFn(webpBuffer)
          .rotate()
          .resize({ width: 800, height: 800, fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 75 })
          .toBuffer();
      } catch {
        res.status(400).json({ error: 'Invalid or corrupted WebP image data.' });
        return;
      }

      if (webpBuffer.length > MAX_WEBP_UPLOAD_BYTES) {
        const kb = Math.round(webpBuffer.length / 1024);
        res.status(413).json({
          error: `Compressed WebP size is ${kb} KB, exceeding the strict 150 KB limit.`,
        });
        return;
      }
    }

    try {
      if (isCloudinaryConfigured) {
        const cldResult = await uploadWebpBufferToCloudinary(webpBuffer, {
          fileName: rawFileName,
          folder: 'sahaj-capital-products',
        });
        const sizeKb = Math.max(1, Math.round(cldResult.bytes / 1024));
        res.json({
          success: true,
          url: cldResult.secure_url,
          sizeKb,
        });
        return;
      }

      // Local storage fallback for dev environments without Cloudinary credentials
      const safeSlug =
        path
          .basename(rawFileName, path.extname(rawFileName))
          .toLowerCase()
          .replace(/[^a-z0-9-]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 36) || 'part';
      const fileName = `${safeSlug}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}.webp`;

      fs.mkdirSync(publicUploadsDir, { recursive: true });
      fs.writeFileSync(path.join(publicUploadsDir, fileName), webpBuffer);

      if (fs.existsSync(path.resolve(__dirname, 'dist'))) {
        fs.mkdirSync(distUploadsDir, { recursive: true });
        fs.writeFileSync(path.join(distUploadsDir, fileName), webpBuffer);
      }

      const sizeKb = Math.max(1, Math.round(webpBuffer.length / 1024));
      res.json({
        success: true,
        url: `/assets/uploads/${fileName}`,
        sizeKb,
      });
    } catch (err) {
      console.error('[upload-webp] Failed to save/upload WebP file:', err);
      res.status(500).json({ error: 'Failed to upload WebP image to Cloudinary storage.' });
    }
  });

  // --------------------------------------------------------------------------
  // RBAC, Staff Auth, Approval Requests, Audit Logs & DLP Workspace API Routes
  // --------------------------------------------------------------------------
  registerRbacRoutes(app, isSuperAdminFirebaseToken, FIREBASE_SERVER_CONFIG);

  // --------------------------------------------------------------------------
  // Dynamic SEO Sitemap (/sitemap.xml) & Robots (/robots.txt) Routes
  // Mounted BEFORE Vite / static middleware so live data updates immediately
  // --------------------------------------------------------------------------
  registerSeoSitemapRoutes(app, FIREBASE_SERVER_CONFIG);

  // --------------------------------------------------------------------------
  // Frontend Mounting (Vite middleware in dev, dist static or API health in production)
  // --------------------------------------------------------------------------
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, allowedHosts: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    const indexHtmlPath = path.join(distPath, 'index.html');
    if (fs.existsSync(indexHtmlPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(indexHtmlPath);
      });
    } else {
      app.get('/', (_req: Request, res: Response) => {
        res.json({ status: 'ok', service: 'Sahaj Capital Automobile API' });
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    const webhookConfigured = Boolean((process.env.MAKE_WEBHOOK_URL || process.env.ORDER_WEBHOOK_URL || '').trim());
    const webhookValid = getValidatedWebhookUrlGlobal();
    const webhookHost = webhookValid ? getWebhookHostForLog(webhookValid) : 'INVALID';
    const emailPrivateKeySet = Boolean(cleanSecret(process.env.EMAILJS_PRIVATE_KEY));
    const ownerEmail = (process.env.SHOP_OWNER_EMAIL || DEFAULT_SHOP_OWNER_EMAIL).trim();
    console.log(`Sahaj Capital Automobile server running on http://0.0.0.0:${PORT}`);
    logFirebaseServiceAccountStartup();
    console.log(
      `[NotifyConfig] webhook=${webhookConfigured ? 'ENV' : 'DEFAULT'} host=${webhookHost} | emailService=${(process.env.EMAILJS_SERVICE_ID || process.env.VITE_EMAILJS_SERVICE_ID) ? 'ENV' : 'DEFAULT'} emailTemplate=${(process.env.EMAILJS_TEMPLATE_ID || process.env.VITE_EMAILJS_TEMPLATE_ID) ? 'ENV' : 'DEFAULT'} emailPublicKey=${(process.env.EMAILJS_PUBLIC_KEY || process.env.VITE_EMAILJS_PUBLIC_KEY) ? 'ENV' : 'DEFAULT'} emailPrivateKey=${emailPrivateKeySet ? 'SET' : 'MISSING'} ownerEmail=${ownerEmail}`
    );
  });
}

startServer();
