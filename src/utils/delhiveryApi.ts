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

export async function getDelhiveryStatus(): Promise<DelhiveryStatus> {
  const res = await fetch('/api/delhivery/status');
  if (!res.ok) {
    return { configured: false, env: 'production', pickupLocation: 'Sahaj Capital Automobile' };
  }
  return res.json();
}

export async function checkDelhiveryServiceability(pincode: string): Promise<DelhiveryServiceabilityResult> {
  const clean = pincode.trim();
  const res = await fetch(`/api/delhivery/serviceability?pincode=${encodeURIComponent(clean)}`);
  const data = await res.json();
  if (!res.ok) {
    return {
      serviceable: false,
      pincode: clean,
      error: data?.error || 'Could not verify pincode serviceability.',
      configured: data?.configured,
    };
  }
  return data;
}

export async function trackDelhiveryWaybill(waybill: string): Promise<DelhiveryTrackResult> {
  const clean = waybill.trim();
  const res = await fetch(`/api/delhivery/track?waybill=${encodeURIComponent(clean)}`);
  const data = await res.json();
  if (!res.ok) {
    return {
      found: false,
      waybill: clean,
      error: data?.error || 'Could not fetch live tracking from Delhivery.',
      configured: data?.configured,
    };
  }
  return data;
}

export async function createDelhiveryShipment(
  payload: CreateDelhiveryShipmentPayload,
  adminToken: string
): Promise<CreateDelhiveryShipmentResult> {
  const res = await fetch('/api/delhivery/shipment', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) {
    return {
      success: false,
      error: data?.error || 'Failed to create Delhivery shipment.',
    };
  }
  return data;
}

export async function getServerAdminAuthStatus(): Promise<{
  configured: boolean;
  mode: 'env' | 'claimed' | 'needs_setup';
}> {
  const res = await fetch('/api/admin/auth-status');
  if (!res.ok) {
    return { configured: false, mode: 'needs_setup' };
  }
  return res.json();
}

export async function setupServerAdminPasscode(passcode: string): Promise<{
  success: boolean;
  token?: string;
  error?: string;
}> {
  const res = await fetch('/api/admin/setup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ passcode }),
  });
  const data = await res.json();
  if (!res.ok) {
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
  const res = await fetch('/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ passcode }),
  });
  const data = await res.json();
  if (!res.ok) {
    return { success: false, error: data?.error || 'Login failed', needsSetup: data?.needsSetup };
  }
  return data;
}

export async function fetchCourierShippingLabel(
  waybill: string,
  adminToken: string
): Promise<{ success: boolean; labelUrl?: string; error?: string }> {
  const res = await fetch('/api/delhivery/label', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({ waybill: waybill.trim() }),
  });
  const data = await res.json();
  if (!res.ok) {
    return { success: false, error: data?.error || 'Could not fetch official shipping label.' };
  }
  return data;
}

