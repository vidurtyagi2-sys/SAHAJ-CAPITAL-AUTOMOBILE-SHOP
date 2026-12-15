import { estimateDeliveryByPincode } from './shippingEstimator';
import { API_BASE, apiUrl } from './apiBase';

export interface DelhiveryStatus {
  configured: boolean;
  provider?: 'fship' | 'delhivery';
  env: 'production' | 'staging';
  pickupLocation: string;
  sourcePincode?: string;
  hasPickupAddressId?: boolean;
}

export interface DelhiveryServiceabilityResult {
  serviceable: boolean;
  pincode: string;
  provider?: 'fship' | 'delhivery';
  env?: 'production' | 'staging';
  city?: string;
  stateCode?: string;
  prepaid?: boolean;
  cod?: boolean;
  pickup?: boolean;
  isOda?: boolean;
  remarks?: string;
  message?: string;
  error?: string;
  configured?: boolean;
}

export interface DelhiveryTrackScan {
  status: string;
  location: string;
  timestamp: string;
  instructions: string;
}

export interface DelhiveryTrackResult {
  found: boolean;
  waybill: string;
  provider?: 'fship' | 'delhivery';
  orderRef?: string;
  status?: string;
  location?: string;
  statusTime?: string;
  instructions?: string;
  origin?: string;
  destination?: string;
  expectedDelivery?: string;
  scans?: DelhiveryTrackScan[];
  error?: string;
  configured?: boolean;
}

export interface CreateDelhiveryShipmentPayload {
  orderId: string;
  customerName: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  paymentMode: 'cod' | 'prepaid';
  totalAmount: number;
  quantity: number;
  productsDesc: string;
  shippingMode?: 'Surface' | 'Express';
  weightGrams?: number;
}

export interface CreateDelhiveryShipmentResult {
  success: boolean;
  waybill?: string;
  status?: string;
  courierName?: string;
  error?: string;
}

let cachedBackendUnavailable = false;

/**
 * Detects static hosting (e.g. GitHub Pages) or a previous 404/non-JSON API response
 * so client-side fallbacks activate immediately without console 404 noise or crashes.
 */
export function isStaticHostingEnvironment(): boolean {
  if (cachedBackendUnavailable) return true;
  if (API_BASE) return false;
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();
  return (
    host === 'sahajcapitalautomobile.com' ||
    host === 'www.sahajcapitalautomobile.com' ||
    host.endsWith('.sahajcapitalautomobile.com') ||
    host.endsWith('.github.io') ||
    host === 'github.io'
  );
}

async function safeApiFetch<T = Record<string, unknown>>(
  url: string,
  init?: RequestInit
): Promise<{ ok: boolean; status: number; data: T | null; staticFallback: boolean }> {
  if (isStaticHostingEnvironment()) {
    return { ok: false, status: 0, data: null, staticFallback: true };
  }

  try {
    const res = await fetch(apiUrl(url), init);
    const contentType = res.headers.get('content-type') || '';
    const isJson = contentType.toLowerCase().includes('application/json');

    if (res.status === 404 && !isJson) {
      cachedBackendUnavailable = true;
      return { ok: false, status: 404, data: null, staticFallback: true };
    }

    if (!isJson) {
      if (!res.ok) cachedBackendUnavailable = true;
      return { ok: false, status: res.status, data: null, staticFallback: !res.ok };
    }

    const parsed = (await res.json().catch(() => null)) as T | null;
    return { ok: res.ok, status: res.status, data: parsed, staticFallback: false };
  } catch {
    return { ok: false, status: 0, data: null, staticFallback: true };
  }
}

function buildClientSideServiceabilityFallback(pincode: string): DelhiveryServiceabilityResult {
  const estimate = estimateDeliveryByPincode(pincode, []);
  if (!estimate.valid) {
    return {
      serviceable: false,
      pincode: estimate.pincode,
      configured: false,
      error: estimate.error || 'Please enter a valid 6-digit Indian PIN code.',
    };
  }

  return {
    serviceable: true,
    pincode: estimate.pincode,
    city: estimate.zoneLabel,
    stateCode: estimate.state,
    prepaid: true,
    cod: !estimate.isRemoteOda,
    pickup: true,
    isOda: estimate.isRemoteOda,
    configured: false,
    message: `Delivery available to ${estimate.state} (${estimate.estimatedDays} estimated)`,
  };
}

export async function getDelhiveryStatus(): Promise<DelhiveryStatus> {
  const { ok, data } = await safeApiFetch<DelhiveryStatus>('/api/delhivery/status');
  if (!ok || !data) {
    return { configured: false, env: 'production', pickupLocation: 'Sahaj Capital Automobile' };
  }
  return data;
}

export async function checkDelhiveryServiceability(pincode: string): Promise<DelhiveryServiceabilityResult> {
  const clean = pincode.trim();
  const { ok, data, staticFallback } = await safeApiFetch<DelhiveryServiceabilityResult>(
    `/api/delhivery/serviceability?pincode=${encodeURIComponent(clean)}`
  );

  // Gracefully fall back to client-side Indian PIN estimator on static hosts or when courier API is unconfigured
  if (staticFallback || (!ok && data?.configured === false)) {
    return buildClientSideServiceabilityFallback(clean);
  }

  if (!ok || !data) {
    return buildClientSideServiceabilityFallback(clean);
  }

  return data;
}

export async function trackDelhiveryWaybill(waybill: string): Promise<DelhiveryTrackResult> {
  const clean = waybill.trim();
  const { ok, data, staticFallback } = await safeApiFetch<DelhiveryTrackResult>(
    `/api/delhivery/track?waybill=${encodeURIComponent(clean)}`
  );

  if (staticFallback) {
    return {
      found: false,
      waybill: clean,
      configured: false,
      error: 'Showing store order tracking from Firestore (live courier scan lookup requires backend server).',
    };
  }

  if (!ok || !data) {
    return {
      found: false,
      waybill: clean,
      error: data?.error || 'Could not fetch live tracking from courier right now.',
      configured: data?.configured ?? false,
    };
  }
  return data;
}

export async function createDelhiveryShipment(
  payload: CreateDelhiveryShipmentPayload,
  adminToken: string
): Promise<CreateDelhiveryShipmentResult> {
  const { ok, data, staticFallback } = await safeApiFetch<CreateDelhiveryShipmentResult>(
    '/api/delhivery/shipment',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify(payload),
    }
  );

  if (staticFallback) {
    return {
      success: false,
      error:
        'Auto courier AWB booking requires a Node.js backend server. You can enter courier & AWB tracking manually and save to Firestore.',
    };
  }

  if (!ok || !data) {
    return {
      success: false,
      error: data?.error || 'Failed to create courier shipment.',
    };
  }
  return data;
}

export async function getServerAdminAuthStatus(): Promise<{
  configured: boolean;
  mode: 'env' | 'claimed' | 'needs_setup';
}> {
  const { ok, data } = await safeApiFetch<{
    configured: boolean;
    mode: 'env' | 'claimed' | 'needs_setup';
  }>('/api/admin/auth-status');

  if (!ok || !data) {
    return { configured: false, mode: 'needs_setup' };
  }
  return data;
}

export async function setupServerAdminPasscode(passcode: string): Promise<{
  success: boolean;
  token?: string;
  error?: string;
}> {
  const { ok, data, staticFallback } = await safeApiFetch<{
    success: boolean;
    token?: string;
    error?: string;
  }>('/api/admin/setup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ passcode }),
  });

  if (staticFallback) {
    return {
      success: false,
      error: 'Server passcode setup is only available on Node.js hosting. Use Firebase Google Admin login instead.',
    };
  }

  if (!ok || !data) {
    return { success: false, error: data?.error || 'Setup failed' };
  }
  return data;
}

export async function loginServerAdminPasscode(passcode: string): Promise<{
  success: boolean;
  token?: string;
  error?: string;
  needsSetup?: boolean;
}> {
  const { ok, data, staticFallback } = await safeApiFetch<{
    success: boolean;
    token?: string;
    error?: string;
    needsSetup?: boolean;
  }>('/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ passcode }),
  });

  if (staticFallback) {
    return {
      success: false,
      error: 'Server courier login is unavailable on static hosting. Store Admin & Firestore work directly via Google Sign-In.',
    };
  }

  if (!ok || !data) {
    return { success: false, error: data?.error || 'Login failed', needsSetup: data?.needsSetup };
  }
  return data;
}

export async function fetchCourierShippingLabel(
  waybill: string,
  adminToken: string
): Promise<{ success: boolean; labelUrl?: string; error?: string }> {
  const { ok, data, staticFallback } = await safeApiFetch<{
    success: boolean;
    labelUrl?: string;
    error?: string;
  }>('/api/delhivery/label', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({ waybill: waybill.trim() }),
  });

  if (staticFallback) {
    return {
      success: false,
      error: 'Official courier label PDF requires a Node.js backend. Use the Printable Store Shipping Label instead.',
    };
  }

  if (!ok || !data) {
    return { success: false, error: data?.error || 'Could not fetch official shipping label.' };
  }
  return data;
}
