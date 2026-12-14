import { CartItem } from '../types';

export interface DeliveryEstimate {
  valid: boolean;
  pincode: string;
  state: string;
  zoneLabel: string;
  estimatedWeightKg: number;
  approxMinCharge: number;
  maxDeliveryCharge: number;
  estimatedDays: string;
  isRemoteOda: boolean;
  error?: string;
}

interface ZoneRule {
  zoneLabel: string;
  baseApprox: number;
  baseMax: number;
  extraPerKgApprox: number;
  extraPerKgMax: number;
  estimatedDays: string;
  isRemoteOda?: boolean;
}

export const DEFAULT_ORIGIN_PINCODE = '201016';

const ZONE_RULES: Record<'NCR' | 'NORTH' | 'WEST_CENTRAL_EAST' | 'SOUTH' | 'REMOTE', ZoneRule> = {
  NCR: {
    zoneLabel: 'Local Delhi-NCR (From Crossings Republik, Ghaziabad 201016)',
    baseApprox: 49,
    baseMax: 69,
    extraPerKgApprox: 15,
    extraPerKgMax: 20,
    estimatedDays: '1–2 Days',
  },
  NORTH: {
    zoneLabel: 'North India Zone',
    baseApprox: 69,
    baseMax: 95,
    extraPerKgApprox: 20,
    extraPerKgMax: 25,
    estimatedDays: '2–4 Days',
  },
  WEST_CENTRAL_EAST: {
    zoneLabel: 'Metro / West / Central / East India',
    baseApprox: 89,
    baseMax: 129,
    extraPerKgApprox: 25,
    extraPerKgMax: 35,
    estimatedDays: '3–5 Days',
  },
  SOUTH: {
    zoneLabel: 'South India Zone',
    baseApprox: 99,
    baseMax: 145,
    extraPerKgApprox: 30,
    extraPerKgMax: 40,
    estimatedDays: '4–6 Days',
  },
  REMOTE: {
    zoneLabel: 'North-East / Hills / Remote ODA Zone',
    baseApprox: 139,
    baseMax: 189,
    extraPerKgApprox: 35,
    extraPerKgMax: 50,
    estimatedDays: '5–8 Days',
    isRemoteOda: true,
  },
};

function getPartWeightKg(category: string): number {
  const cat = (category || '').toLowerCase();
  if (cat.includes('exhaust')) return 1.6;
  if (cat.includes('suspension') || cat.includes('fork')) return 1.5;
  if (cat.includes('engine') || cat.includes('piston')) return 1.4;
  if (cat.includes('chain') || cat.includes('sprocket')) return 1.1;
  if (cat.includes('brake')) return 1.0;
  if (cat.includes('lubricant') || cat.includes('oil')) return 0.9;
  if (cat.includes('body') || cat.includes('control')) return 0.8;
  if (cat.includes('electrical') || cat.includes('light')) return 0.5;
  return 0.7;
}

export function estimateCartWeightKg(cart: CartItem[]): number {
  if (!cart || cart.length === 0) return 0.5;
  const rawKg = cart.reduce(
    (sum, item) => sum + getPartWeightKg(item.part.category) * item.quantity,
    0
  );
  // Round up to nearest 0.5 kg slab (min 0.5 kg)
  return Math.max(0.5, Math.ceil(rawKg * 2) / 2);
}

function resolveIndianPincodeRegion(pin: string): {
  state: string;
  zone: keyof typeof ZONE_RULES;
} {
  const p2 = Number(pin.slice(0, 2));
  const p3 = Number(pin.slice(0, 3));

  // Local Delhi-NCR around Warehouse Origin (Crossings Republik, Ghaziabad - 201016)
  if (p3 === 201 || p3 === 110 || p3 === 121 || p3 === 122) {
    const state =
      p3 === 110 ? 'Delhi' : p3 === 201 ? 'Uttar Pradesh (NCR)' : 'Haryana (NCR)';
    return { state, zone: 'NCR' };
  }

  // Island & special remote 3-digit prefixes
  if (p3 === 744) return { state: 'Andaman & Nicobar', zone: 'REMOTE' };
  if (p3 === 682) return { state: 'Lakshadweep / Kochi', zone: 'SOUTH' };
  if (p3 === 737) return { state: 'Sikkim', zone: 'REMOTE' };
  if (p3 === 194) return { state: 'Ladakh', zone: 'REMOTE' };

  // 2-digit India Post prefix map
  if (p2 === 11) return { state: 'Delhi', zone: 'NCR' };
  if (p2 >= 12 && p2 <= 13) return { state: 'Haryana', zone: 'NORTH' };
  if (p2 >= 14 && p2 <= 15) return { state: 'Punjab', zone: 'NORTH' };
  if (p2 === 16) return { state: 'Chandigarh / Punjab', zone: 'NORTH' };
  if (p2 === 17) return { state: 'Himachal Pradesh', zone: 'NORTH' };
  if (p2 >= 18 && p2 <= 19) return { state: 'Jammu & Kashmir', zone: 'REMOTE' };
  if (p2 >= 20 && p2 <= 28) {
    if (p3 >= 244 && p3 <= 249 || p3 >= 262 && p3 <= 263) {
      return { state: 'Uttarakhand / UP', zone: 'NORTH' };
    }
    return { state: 'Uttar Pradesh', zone: 'NORTH' };
  }
  if (p2 >= 30 && p2 <= 34) return { state: 'Rajasthan', zone: 'NORTH' };
  if (p2 >= 36 && p2 <= 39) return { state: 'Gujarat', zone: 'WEST_CENTRAL_EAST' };
  if (p2 === 40 && p3 === 403) return { state: 'Goa', zone: 'WEST_CENTRAL_EAST' };
  if (p2 >= 40 && p2 <= 44) return { state: 'Maharashtra', zone: 'WEST_CENTRAL_EAST' };
  if (p2 >= 45 && p2 <= 48) return { state: 'Madhya Pradesh', zone: 'WEST_CENTRAL_EAST' };
  if (p2 === 49) return { state: 'Chhattisgarh', zone: 'WEST_CENTRAL_EAST' };
  if (p2 >= 50 && p2 <= 50) return { state: 'Telangana', zone: 'SOUTH' };
  if (p2 >= 51 && p2 <= 53) return { state: 'Andhra Pradesh', zone: 'SOUTH' };
  if (p2 >= 56 && p2 <= 59) return { state: 'Karnataka', zone: 'SOUTH' };
  if (p2 >= 60 && p2 <= 66) return { state: 'Tamil Nadu', zone: 'SOUTH' };
  if (p2 >= 67 && p2 <= 69) return { state: 'Kerala', zone: 'SOUTH' };
  if (p2 >= 70 && p2 <= 74) return { state: 'West Bengal', zone: 'WEST_CENTRAL_EAST' };
  if (p2 >= 75 && p2 <= 77) return { state: 'Odisha', zone: 'WEST_CENTRAL_EAST' };
  if (p2 === 78) return { state: 'Assam', zone: 'REMOTE' };
  if (p2 === 79) return { state: 'North-East India', zone: 'REMOTE' };
  if (p2 >= 80 && p2 <= 85) {
    if (p2 >= 81 && p2 <= 83) return { state: 'Jharkhand / Bihar', zone: 'WEST_CENTRAL_EAST' };
    return { state: 'Bihar', zone: 'WEST_CENTRAL_EAST' };
  }

  return { state: 'India', zone: 'WEST_CENTRAL_EAST' };
}

export function isTestOrderCart(cart: CartItem[]): boolean {
  return Array.isArray(cart) && cart.length > 0 && cart.some((item) => Boolean(item.part?.isTestProduct));
}

export function estimateDeliveryByPincode(
  rawPincode: string,
  cart: CartItem[],
  isCourierOda?: boolean
): DeliveryEstimate {
  const clean = (rawPincode || '').replace(/\D/g, '').slice(0, 6);
  const weightKg = estimateCartWeightKg(cart);
  const testModeCart = isTestOrderCart(cart);

  if (!/^[1-8]\d{5}$/.test(clean)) {
    return {
      valid: false,
      pincode: clean,
      state: '',
      zoneLabel: testModeCart ? '₹1 Test Product — Free Shipping (₹0)' : '',
      estimatedWeightKg: weightKg,
      approxMinCharge: 0,
      maxDeliveryCharge: 0,
      estimatedDays: testModeCart ? 'Instant Test' : '',
      isRemoteOda: false,
      error: clean.length === 6 ? 'Valid 6-digit Indian PIN code डालें (e.g. 201016, 110001, 400001)' : undefined,
    };
  }

  const { state, zone } = resolveIndianPincodeRegion(clean);
  const rule = ZONE_RULES[zone];

  if (testModeCart) {
    return {
      valid: true,
      pincode: clean,
      state,
      zoneLabel: '₹1 Test Product — Free Shipping (₹0)',
      estimatedWeightKg: 0.1,
      approxMinCharge: 0,
      maxDeliveryCharge: 0,
      estimatedDays: rule.estimatedDays,
      isRemoteOda: false,
    };
  }

  // Additional weight slabs above 1 kg (each extra 1 kg or part thereof)
  const extraKgSlabs = Math.max(0, Math.ceil(weightKg - 1));
  const odaSurcharge = isCourierOda && !rule.isRemoteOda ? 40 : 0;

  const approxMinCharge = rule.baseApprox + extraKgSlabs * rule.extraPerKgApprox + odaSurcharge;
  const maxDeliveryCharge = rule.baseMax + extraKgSlabs * rule.extraPerKgMax + odaSurcharge;

  return {
    valid: true,
    pincode: clean,
    state,
    zoneLabel: rule.zoneLabel,
    estimatedWeightKg: weightKg,
    approxMinCharge,
    maxDeliveryCharge,
    estimatedDays: rule.estimatedDays,
    isRemoteOda: Boolean(rule.isRemoteOda || isCourierOda),
  };
}
