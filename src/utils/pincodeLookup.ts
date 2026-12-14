import { estimateDeliveryByPincode } from './shippingEstimator';

import { safeLocalGet, safeLocalSet } from './safeStorage';

export interface PincodeLocationResult {
  valid: boolean;
  pincode: string;
  city: string;
  state: string;
  district?: string;
  areaName?: string;
  source: 'indiapost' | 'local';
  error?: string;
}

interface IndiaPostOffice {
  Name?: string;
  Block?: string;
  District?: string;
  Division?: string;
  State?: string;
}

interface IndiaPostApiItem {
  Status?: string;
  Message?: string;
  PostOffice?: IndiaPostOffice[] | null;
}

const CACHE_STORAGE_KEY = 'sahaj_pincode_city_cache_v1';
const memoryCache = new Map<string, PincodeLocationResult>();

// Built-in fallback for major Indian cities (4-digit exact hubs first, then 3-digit prefixes)
const LOCAL_4DIGIT_CITY_MAP: Record<string, { city: string; state: string }> = {
  '2010': { city: 'Ghaziabad', state: 'Uttar Pradesh' },
  '2011': { city: 'Ghaziabad', state: 'Uttar Pradesh' },
  '2012': { city: 'Ghaziabad', state: 'Uttar Pradesh' },
  '2013': { city: 'Noida', state: 'Uttar Pradesh' },
  '4007': { city: 'Navi Mumbai', state: 'Maharashtra' },
  '1220': { city: 'Gurugram', state: 'Haryana' },
  '1210': { city: 'Faridabad', state: 'Haryana' },
};

const LOCAL_3DIGIT_CITY_MAP: Record<string, { city: string; state: string }> = {
  '110': { city: 'New Delhi', state: 'Delhi' },
  '121': { city: 'Faridabad', state: 'Haryana' },
  '122': { city: 'Gurugram', state: 'Haryana' },
  '124': { city: 'Rohtak', state: 'Haryana' },
  '125': { city: 'Hisar', state: 'Haryana' },
  '131': { city: 'Sonipat', state: 'Haryana' },
  '132': { city: 'Karnal', state: 'Haryana' },
  '133': { city: 'Ambala', state: 'Haryana' },
  '134': { city: 'Panchkula', state: 'Haryana' },
  '140': { city: 'Mohali', state: 'Punjab' },
  '141': { city: 'Ludhiana', state: 'Punjab' },
  '143': { city: 'Amritsar', state: 'Punjab' },
  '144': { city: 'Jalandhar', state: 'Punjab' },
  '147': { city: 'Patiala', state: 'Punjab' },
  '151': { city: 'Bathinda', state: 'Punjab' },
  '160': { city: 'Chandigarh', state: 'Chandigarh' },
  '171': { city: 'Shimla', state: 'Himachal Pradesh' },
  '176': { city: 'Dharamshala', state: 'Himachal Pradesh' },
  '180': { city: 'Jammu', state: 'Jammu and Kashmir' },
  '190': { city: 'Srinagar', state: 'Jammu and Kashmir' },
  '194': { city: 'Leh', state: 'Ladakh' },
  '201': { city: 'Ghaziabad', state: 'Uttar Pradesh' },
  '202': { city: 'Aligarh', state: 'Uttar Pradesh' },
  '203': { city: 'Bulandshahr', state: 'Uttar Pradesh' },
  '208': { city: 'Kanpur', state: 'Uttar Pradesh' },
  '211': { city: 'Prayagraj', state: 'Uttar Pradesh' },
  '221': { city: 'Varanasi', state: 'Uttar Pradesh' },
  '226': { city: 'Lucknow', state: 'Uttar Pradesh' },
  '243': { city: 'Bareilly', state: 'Uttar Pradesh' },
  '244': { city: 'Moradabad', state: 'Uttar Pradesh' },
  '245': { city: 'Hapur', state: 'Uttar Pradesh' },
  '247': { city: 'Saharanpur', state: 'Uttar Pradesh' },
  '248': { city: 'Dehradun', state: 'Uttarakhand' },
  '249': { city: 'Haridwar', state: 'Uttarakhand' },
  '250': { city: 'Meerut', state: 'Uttar Pradesh' },
  '251': { city: 'Muzaffarnagar', state: 'Uttar Pradesh' },
  '263': { city: 'Haldwani', state: 'Uttarakhand' },
  '273': { city: 'Gorakhpur', state: 'Uttar Pradesh' },
  '281': { city: 'Mathura', state: 'Uttar Pradesh' },
  '282': { city: 'Agra', state: 'Uttar Pradesh' },
  '284': { city: 'Jhansi', state: 'Uttar Pradesh' },
  '302': { city: 'Jaipur', state: 'Rajasthan' },
  '305': { city: 'Ajmer', state: 'Rajasthan' },
  '313': { city: 'Udaipur', state: 'Rajasthan' },
  '324': { city: 'Kota', state: 'Rajasthan' },
  '334': { city: 'Bikaner', state: 'Rajasthan' },
  '342': { city: 'Jodhpur', state: 'Rajasthan' },
  '360': { city: 'Rajkot', state: 'Gujarat' },
  '364': { city: 'Bhavnagar', state: 'Gujarat' },
  '380': { city: 'Ahmedabad', state: 'Gujarat' },
  '382': { city: 'Gandhinagar', state: 'Gujarat' },
  '390': { city: 'Vadodara', state: 'Gujarat' },
  '395': { city: 'Surat', state: 'Gujarat' },
  '400': { city: 'Mumbai', state: 'Maharashtra' },
  '401': { city: 'Thane', state: 'Maharashtra' },
  '403': { city: 'Panaji', state: 'Goa' },
  '411': { city: 'Pune', state: 'Maharashtra' },
  '416': { city: 'Kolhapur', state: 'Maharashtra' },
  '422': { city: 'Nashik', state: 'Maharashtra' },
  '431': { city: 'Chhatrapati Sambhajinagar', state: 'Maharashtra' },
  '440': { city: 'Nagpur', state: 'Maharashtra' },
  '452': { city: 'Indore', state: 'Madhya Pradesh' },
  '456': { city: 'Ujjain', state: 'Madhya Pradesh' },
  '462': { city: 'Bhopal', state: 'Madhya Pradesh' },
  '474': { city: 'Gwalior', state: 'Madhya Pradesh' },
  '482': { city: 'Jabalpur', state: 'Madhya Pradesh' },
  '492': { city: 'Raipur', state: 'Chhattisgarh' },
  '495': { city: 'Bilaspur', state: 'Chhattisgarh' },
  '500': { city: 'Hyderabad', state: 'Telangana' },
  '506': { city: 'Warangal', state: 'Telangana' },
  '517': { city: 'Tirupati', state: 'Andhra Pradesh' },
  '520': { city: 'Vijayawada', state: 'Andhra Pradesh' },
  '522': { city: 'Guntur', state: 'Andhra Pradesh' },
  '530': { city: 'Visakhapatnam', state: 'Andhra Pradesh' },
  '560': { city: 'Bengaluru', state: 'Karnataka' },
  '570': { city: 'Mysuru', state: 'Karnataka' },
  '575': { city: 'Mangaluru', state: 'Karnataka' },
  '580': { city: 'Hubballi', state: 'Karnataka' },
  '590': { city: 'Belagavi', state: 'Karnataka' },
  '600': { city: 'Chennai', state: 'Tamil Nadu' },
  '620': { city: 'Tiruchirappalli', state: 'Tamil Nadu' },
  '625': { city: 'Madurai', state: 'Tamil Nadu' },
  '632': { city: 'Vellore', state: 'Tamil Nadu' },
  '636': { city: 'Salem', state: 'Tamil Nadu' },
  '641': { city: 'Coimbatore', state: 'Tamil Nadu' },
  '673': { city: 'Kozhikode', state: 'Kerala' },
  '680': { city: 'Thrissur', state: 'Kerala' },
  '682': { city: 'Kochi', state: 'Kerala' },
  '695': { city: 'Thiruvananthapuram', state: 'Kerala' },
  '700': { city: 'Kolkata', state: 'West Bengal' },
  '711': { city: 'Howrah', state: 'West Bengal' },
  '713': { city: 'Durgapur', state: 'West Bengal' },
  '734': { city: 'Siliguri', state: 'West Bengal' },
  '737': { city: 'Gangtok', state: 'Sikkim' },
  '744': { city: 'Port Blair', state: 'Andaman and Nicobar Islands' },
  '751': { city: 'Bhubaneswar', state: 'Odisha' },
  '753': { city: 'Cuttack', state: 'Odisha' },
  '769': { city: 'Rourkela', state: 'Odisha' },
  '781': { city: 'Guwahati', state: 'Assam' },
  '786': { city: 'Dibrugarh', state: 'Assam' },
  '793': { city: 'Shillong', state: 'Meghalaya' },
  '795': { city: 'Imphal', state: 'Manipur' },
  '799': { city: 'Agartala', state: 'Tripura' },
  '800': { city: 'Patna', state: 'Bihar' },
  '812': { city: 'Bhagalpur', state: 'Bihar' },
  '823': { city: 'Gaya', state: 'Bihar' },
  '826': { city: 'Dhanbad', state: 'Jharkhand' },
  '831': { city: 'Jamshedpur', state: 'Jharkhand' },
  '834': { city: 'Ranchi', state: 'Jharkhand' },
  '842': { city: 'Muzaffarpur', state: 'Bihar' },
};

function loadCachedResult(pin: string): PincodeLocationResult | null {
  const inMem = memoryCache.get(pin);
  if (inMem) return inMem;
  try {
    const raw = safeLocalGet(CACHE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, PincodeLocationResult>;
    if (parsed && parsed[pin] && parsed[pin].valid && parsed[pin].city) {
      memoryCache.set(pin, parsed[pin]);
      return parsed[pin];
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function saveCachedResult(result: PincodeLocationResult): void {
  if (!result.valid || !result.city) return;
  memoryCache.set(result.pincode, result);
  try {
    const raw = safeLocalGet(CACHE_STORAGE_KEY);
    const parsed: Record<string, PincodeLocationResult> = raw ? JSON.parse(raw) : {};
    const keys = Object.keys(parsed);
    if (keys.length >= 60) {
      delete parsed[keys[0]];
    }
    parsed[result.pincode] = result;
    safeLocalSet(CACHE_STORAGE_KEY, JSON.stringify(parsed));
  } catch {
    // ignore storage quota errors
  }
}

function isUsableLabel(val?: string): val is string {
  if (!val) return false;
  const trimmed = val.trim();
  return trimmed.length > 0 && trimmed.toUpperCase() !== 'NA' && trimmed.toUpperCase() !== 'N/A';
}

function pickCleanCityFromPostOffices(
  pin: string,
  offices: IndiaPostOffice[]
): { city: string; state: string; district: string; areaName: string } {
  const first = offices[0] || {};
  const district = isUsableLabel(first.District) ? first.District.trim() : '';
  const state = isUsableLabel(first.State) ? first.State.trim() : '';
  const block = isUsableLabel(first.Block) ? first.Block.trim() : '';
  const division = isUsableLabel(first.Division) ? first.Division.trim() : '';
  const areaName = isUsableLabel(first.Name) ? first.Name.trim() : '';

  // Special clean city names for Gautam Buddha Nagar (Noida / Greater Noida)
  if (district.toLowerCase().includes('gautam buddha')) {
    const combined = offices
      .map((o) => `${o.Name || ''} ${o.Block || ''}`)
      .join(' ')
      .toLowerCase();
    if (combined.includes('greater noida') || ['201306', '201308', '201310', '201312'].includes(pin)) {
      return { city: 'Greater Noida', state: state || 'Uttar Pradesh', district, areaName };
    }
    if (combined.includes('noida') || pin.startsWith('2013')) {
      return { city: 'Noida', state: state || 'Uttar Pradesh', district, areaName };
    }
  }

  // Prefer official District as City (matches standard Indian courier/address conventions)
  let city = district || block || division || areaName;

  // Normalize Delhi district names cleanly (e.g., "Central Delhi" -> "New Delhi" if New Delhi, otherwise keep clear city)
  if (state.toLowerCase() === 'delhi' && !city.toLowerCase().includes('delhi')) {
    city = 'New Delhi';
  }

  return {
    city: city || 'India',
    state: state || estimateDeliveryByPincode(pin, []).state || 'India',
    district,
    areaName,
  };
}

export function resolveLocalIndianPincodeCity(rawPin: string): PincodeLocationResult {
  const pin = (rawPin || '').replace(/\D/g, '').slice(0, 6);
  if (!/^[1-8]\d{5}$/.test(pin)) {
    return {
      valid: false,
      pincode: pin,
      city: '',
      state: '',
      source: 'local',
      error: 'Enter a valid 6-digit Indian PIN code (e.g. 201016, 110001, 400001).',
    };
  }

  const exact4 = LOCAL_4DIGIT_CITY_MAP[pin.slice(0, 4)];
  if (exact4) {
    return {
      valid: true,
      pincode: pin,
      city: exact4.city,
      state: exact4.state,
      district: exact4.city,
      source: 'local',
    };
  }

  const exact3 = LOCAL_3DIGIT_CITY_MAP[pin.slice(0, 3)];
  if (exact3) {
    return {
      valid: true,
      pincode: pin,
      city: exact3.city,
      state: exact3.state,
      district: exact3.city,
      source: 'local',
    };
  }

  const est = estimateDeliveryByPincode(pin, []);
  return {
    valid: est.valid,
    pincode: pin,
    city: '',
    state: est.state || '',
    source: 'local',
    error: est.valid ? undefined : 'Enter a valid 6-digit Indian PIN code.',
  };
}

export async function lookupIndianPincode(
  rawPin: string,
  externalSignal?: AbortSignal
): Promise<PincodeLocationResult> {
  const pin = (rawPin || '').replace(/\D/g, '').slice(0, 6);
  if (!/^[1-8]\d{5}$/.test(pin)) {
    return {
      valid: false,
      pincode: pin,
      city: '',
      state: '',
      source: 'local',
      error: 'Enter a valid 6-digit Indian PIN code (e.g. 201016, 110001, 400001).',
    };
  }

  const cached = loadCachedResult(pin);
  if (cached) {
    return cached;
  }

  // Try official India Post Postal Pincode API with 5-second timeout
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000);
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timeoutId);
      return resolveLocalIndianPincodeCity(pin);
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  try {
    const response = await fetch(`https://api.postalpincode.in/pincode/${pin}`, {
      method: 'GET',
      signal: controller.signal,
    });

    if (response.ok) {
      const json = (await response.json()) as IndiaPostApiItem[];
      const entry = Array.isArray(json) ? json[0] : null;
      if (
        entry &&
        entry.Status === 'Success' &&
        Array.isArray(entry.PostOffice) &&
        entry.PostOffice.length > 0
      ) {
        const picked = pickCleanCityFromPostOffices(pin, entry.PostOffice);
        const result: PincodeLocationResult = {
          valid: true,
          pincode: pin,
          city: picked.city,
          state: picked.state,
          district: picked.district,
          areaName: picked.areaName,
          source: 'indiapost',
        };
        saveCachedResult(result);
        return result;
      }

      if (entry && entry.Status === 'Error') {
        const localFallback = resolveLocalIndianPincodeCity(pin);
        if (localFallback.valid && localFallback.city) {
          return localFallback;
        }
        return {
          valid: false,
          pincode: pin,
          city: '',
          state: '',
          source: 'indiapost',
          error: `PIN code ${pin} not found in India Post directory. Please double-check your PIN code.`,
        };
      }
    }
  } catch {
    // Network error / timeout / abort -> fall back cleanly to built-in Indian prefix table
  } finally {
    clearTimeout(timeoutId);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }

  return resolveLocalIndianPincodeCity(pin);
}
