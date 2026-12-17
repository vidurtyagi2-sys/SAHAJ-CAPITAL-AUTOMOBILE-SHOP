import { FshipEnvironment, Order, StoreSettings } from '../types';
import { estimateDeliveryByPincode } from './shippingEstimator';
import {
  DelhiveryServiceabilityResult,
  DelhiveryTrackResult,
  DelhiveryTrackScan,
} from './delhiveryApi';
import { API_BASE, apiUrl } from './apiBase';

export interface FshipClientOptions {
  env?: FshipEnvironment;
  clientKey?: string;
  sourcePincode?: string;
}

export interface FshipRateOption {
  courierName: string;
  rate: number;
  estimatedDays?: string;
  codCharges?: number;
}

export interface FshipRateResult {
  success: boolean;
  fallbackUsed?: boolean;
  paymentMode: 'COD' | 'P';
  rates: FshipRateOption[];
  error?: string;
}

export interface FshipCreateOrderPayload {
  orderId: string;
  customerName: string;
  customerEmail?: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  paymentMode: 'cod' | 'prepaid';
  orderAmount: number;
  weightGrams?: number;
  length?: number;
  width?: number;
  height?: number;
  expressType?: 'surface' | 'air';
  pickAddressId?: string;
  products: Array<{
    productName: string;
    sku: string;
    quantity: number;
    unitPrice: number;
    hsnCode?: string;
  }>;
}

export interface FshipCreateOrderResult {
  success: boolean;
  waybill?: string;
  apiorderid?: string;
  courierName?: string;
  status?: string;
  env?: FshipEnvironment;
  staticHostFallback?: boolean;
  error?: string;
}

export interface FshipActionResult {
  success: boolean;
  message?: string;
  staticHostFallback?: boolean;
  error?: string;
}

const isKnownStaticHost = (): boolean => {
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
};

async function safeParseJson<T>(res: Response): Promise<T | null> {
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.toLowerCase().includes('application/json')) {
    return null;
  }
  try {
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

function buildFshipHeaders(adminToken?: string, clientKey?: string): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (adminToken) {
    headers.Authorization = `Bearer ${adminToken}`;
  }
  if (clientKey && clientKey.trim()) {
    headers['x-fship-signature'] = clientKey.trim();
  }
  return headers;
}

export function isOrderAllowedForFship(
  order: Pick<Order, 'paymentMethod'>,
  settings: StoreSettings
): { allowed: boolean; reason?: string } {
  if (settings.fshipEnabled !== true) {
    return { allowed: false, reason: 'Fship API is disabled in Admin Settings.' };
  }
  const allowance =
    settings.fshipPaymentModeAllowance === 'cod_and_prepaid' ? 'cod_and_prepaid' : 'cod_only';
  if (allowance === 'cod_only' && order.paymentMethod !== 'cod') {
    return {
      allowed: false,
      reason:
        'Fship is configured for "COD Only" in Admin Settings. Switch to "COD + Prepaid" to book prepaid orders on Fship.',
    };
  }
  return { allowed: true };
}

/**
 * 1. Pincode Serviceability via POST /api/fship/pincode
 * Automatically falls back to client-side shippingEstimator.ts on GitHub Pages or offline proxy.
 */
export async function checkFshipPincodeServiceability(
  destPincode: string,
  options: FshipClientOptions = {}
): Promise<DelhiveryServiceabilityResult> {
  const clean = destPincode.replace(/\D/g, '').slice(0, 6);
  const fallback = (): DelhiveryServiceabilityResult => {
    const est = estimateDeliveryByPincode(clean, []);
    if (!est.valid) {
      return {
        serviceable: false,
        pincode: clean,
        error: 'Please enter a valid 6-digit Indian pincode.',
      };
    }
    return {
      serviceable: true,
      pincode: clean,
      provider: 'fship',
      city: est.state,
      stateCode: est.state,
      prepaid: true,
      cod: true,
      pickup: true,
      isOda: est.isRemoteOda,
      message: `Estimated delivery (${est.estimatedDays}) · ${est.zoneLabel}`,
    };
  };

  if (!/^\d{6}$/.test(clean) || isKnownStaticHost()) {
    return fallback();
  }

  try {
    const res = await fetch(apiUrl('/api/fship/pincode'), {
      method: 'POST',
      headers: buildFshipHeaders(undefined, options.clientKey),
      body: JSON.stringify({
        source_Pincode: options.sourcePincode || '201016',
        destination_Pincode: clean,
        env: options.env || 'staging',
      }),
    });
    const data = await safeParseJson<DelhiveryServiceabilityResult & { configured?: boolean }>(res);
    if (!data || res.status === 404 || res.status === 405 || res.status === 503 || data.configured === false) {
      return fallback();
    }
    if (!res.ok) {
      return {
        serviceable: false,
        pincode: clean,
        error: data.error || 'Could not verify pincode with Fship.',
      };
    }
    return data;
  } catch {
    return fallback();
  }
}

/**
 * 2. Rate Calculator via POST /api/fship/rates (payment_Mode: "COD" or "P")
 * Automatically falls back to shippingEstimator.ts when backend proxy is unreachable.
 */
export async function calculateFshipRates(
  params: {
    destinationPincode: string;
    paymentMode: 'COD' | 'P';
    orderAmount: number;
    weightKg?: number;
    expressType?: 'surface' | 'air';
  },
  options: FshipClientOptions = {}
): Promise<FshipRateResult> {
  const cleanPin = params.destinationPincode.replace(/\D/g, '').slice(0, 6);
  const fallback = (): FshipRateResult => {
    const est = estimateDeliveryByPincode(cleanPin, []);
    if (!est.valid) {
      return {
        success: false,
        fallbackUsed: true,
        paymentMode: params.paymentMode,
        rates: [],
        error: 'Enter a valid 6-digit Indian pincode.',
      };
    }
    return {
      success: true,
      fallbackUsed: true,
      paymentMode: params.paymentMode,
      rates: [
        {
          courierName: 'Fship Surface (Estimated)',
          rate: est.maxDeliveryCharge,
          estimatedDays: est.estimatedDays,
        },
      ],
    };
  };

  if (!/^\d{6}$/.test(cleanPin) || isKnownStaticHost()) {
    return fallback();
  }

  try {
    const res = await fetch(apiUrl('/api/fship/rates'), {
      method: 'POST',
      headers: buildFshipHeaders(undefined, options.clientKey),
      body: JSON.stringify({
        source_Pincode: options.sourcePincode || '201016',
        destination_Pincode: cleanPin,
        payment_Mode: params.paymentMode,
        amount: params.orderAmount,
        shipment_Weight: params.weightKg || 0.5,
        express_Type: params.expressType || 'surface',
        env: options.env || 'staging',
      }),
    });

    const data = await safeParseJson<{
      success?: boolean;
      configured?: boolean;
      rates?: Array<Record<string, unknown>>;
      error?: string;
    }>(res);

    if (!data || res.status === 404 || res.status === 405 || res.status === 503 || data.configured === false) {
      return fallback();
    }

    if (!res.ok || !data.success) {
      return fallback();
    }

    const mappedRates: FshipRateOption[] = (Array.isArray(data.rates) ? data.rates : [])
      .map((r) => ({
        courierName: String(r.courier_name || r.courierName || r.name || 'Fship Courier'),
        rate: Number(r.total_charge ?? r.shipping_charge ?? r.rate ?? 0) || 0,
        estimatedDays: r.estimated_delivery_days ? `${r.estimated_delivery_days} Days` : undefined,
        codCharges: Number(r.cod_charge ?? r.codCharges ?? 0) || 0,
      }))
      .filter((r) => r.rate > 0);

    if (mappedRates.length === 0) return fallback();

    return {
      success: true,
      paymentMode: params.paymentMode,
      rates: mappedRates,
    };
  } catch {
    return fallback();
  }
}

/**
 * 3. Create Forward Order via POST /api/fship/create-order (Admin Authorized Only)
 */
export async function createFshipForwardOrder(
  payload: FshipCreateOrderPayload,
  adminToken: string,
  options: FshipClientOptions = {}
): Promise<FshipCreateOrderResult> {
  if (isKnownStaticHost()) {
    return {
      success: false,
      staticHostFallback: true,
      error:
        'Live Fship AWB creation requires the Node.js backend proxy (server.ts). On static GitHub Pages, please use Manual Waybill Entry below.',
    };
  }

  try {
    const res = await fetch(apiUrl('/api/fship/create-order'), {
      method: 'POST',
      headers: buildFshipHeaders(adminToken, options.clientKey),
      body: JSON.stringify({
        ...payload,
        env: options.env || 'staging',
      }),
    });

    const data = await safeParseJson<FshipCreateOrderResult>(res);
    if (!data) {
      return {
        success: false,
        staticHostFallback: true,
        error:
          'Courier service could not be reached right now. Please use Manual Waybill Entry or retry shortly.',
      };
    }

    if (!res.ok || !data.success) {
      return {
        success: false,
        error: data.error || 'Fship shipment creation failed.',
      };
    }

    return data;
  } catch {
    return {
      success: false,
      staticHostFallback: true,
      error: 'Unable to connect to courier dispatch service. Please retry or use Manual Waybill Entry.',
    };
  }
}

/**
 * 4. Register Pickup via POST /api/fship/register-pickup (Admin Authorized Only)
 */
export async function registerFshipPickup(
  waybill: string,
  adminToken: string,
  options: FshipClientOptions = {}
): Promise<FshipActionResult> {
  const cleanAwb = waybill.trim();
  if (!cleanAwb) {
    return { success: false, error: 'Valid Waybill / AWB is required.' };
  }
  if (isKnownStaticHost()) {
    return {
      success: false,
      staticHostFallback: true,
      error: 'Pickup registration requires the Node.js backend proxy (server.ts).',
    };
  }

  try {
    const res = await fetch(apiUrl('/api/fship/register-pickup'), {
      method: 'POST',
      headers: buildFshipHeaders(adminToken, options.clientKey),
      body: JSON.stringify({
        waybill: cleanAwb,
        waybills: [cleanAwb],
        env: options.env || 'staging',
      }),
    });

    const data = await safeParseJson<FshipActionResult>(res);
    if (!data) {
      return {
        success: false,
        staticHostFallback: true,
        error: 'Fship pickup proxy is unreachable on this host.',
      };
    }

    if (!res.ok || !data.success) {
      return { success: false, error: data.error || 'Could not register pickup on Fship.' };
    }

    return {
      success: true,
      message: data.message || 'Pickup registered successfully on Fship.',
    };
  } catch {
    return { success: false, staticHostFallback: true, error: 'Network error while registering pickup.' };
  }
}

/**
 * 5. Live Tracking via POST /api/fship/track
 * Falls back cleanly with configured: false so TrackOrderModal shows stored Firestore timeline without errors.
 */
export async function trackFshipShipment(
  waybill: string,
  options: FshipClientOptions = {}
): Promise<DelhiveryTrackResult> {
  const cleanAwb = waybill.trim();
  const staticFallback: DelhiveryTrackResult = {
    found: false,
    configured: false,
    waybill: cleanAwb,
    error: 'Live courier tracking API is unavailable on static hosting. Showing order timeline below.',
  };

  if (!cleanAwb || isKnownStaticHost()) {
    return staticFallback;
  }

  try {
    const res = await fetch(apiUrl('/api/fship/track'), {
      method: 'POST',
      headers: buildFshipHeaders(undefined, options.clientKey),
      body: JSON.stringify({
        waybill: cleanAwb,
        env: options.env || 'staging',
      }),
    });

    const data = await safeParseJson<DelhiveryTrackResult & { scans?: DelhiveryTrackScan[] }>(res);
    if (!data || res.status === 404 || res.status === 405 || res.status === 503 || data.configured === false) {
      return staticFallback;
    }

    if (!res.ok || !data.found) {
      return {
        found: false,
        waybill: cleanAwb,
        provider: 'fship',
        error: data.error || `No live Fship scans found yet for AWB ${cleanAwb}.`,
      };
    }

    return data;
  } catch {
    return staticFallback;
  }
}

/**
 * 6. Cancel Shipment via POST /api/fship/cancel (Admin Authorized Only)
 */
export async function cancelFshipOrder(
  waybill: string,
  reason: string,
  adminToken: string,
  options: FshipClientOptions = {}
): Promise<FshipActionResult> {
  const cleanAwb = waybill.trim();
  if (!cleanAwb) {
    return { success: false, error: 'Valid Waybill / AWB is required.' };
  }
  if (isKnownStaticHost()) {
    return {
      success: false,
      staticHostFallback: true,
      error: 'Order cancellation via Fship requires the Node.js backend proxy (server.ts).',
    };
  }

  try {
    const res = await fetch(apiUrl('/api/fship/cancel'), {
      method: 'POST',
      headers: buildFshipHeaders(adminToken, options.clientKey),
      body: JSON.stringify({
        waybill: cleanAwb,
        reason: reason.trim() || 'Cancelled by seller',
        env: options.env || 'staging',
      }),
    });

    const data = await safeParseJson<FshipActionResult>(res);
    if (!data) {
      return { success: false, staticHostFallback: true, error: 'Fship cancel endpoint is unreachable.' };
    }

    if (!res.ok || !data.success) {
      return { success: false, error: data.error || 'Could not cancel order on Fship.' };
    }

    return { success: true, message: data.message || 'Shipment cancelled on Fship.' };
  } catch {
    return { success: false, staticHostFallback: true, error: 'Network error while cancelling shipment.' };
  }
}
