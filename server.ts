import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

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
    : '201009';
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

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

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
            return_pin: '201009',
            return_city: 'Ghaziabad',
            return_phone: '9548984717',
            return_add: '82, G NO-3, KH NO-529, Ram Shyam Enclave, Chipiyana Buzurg, Ghaziabad',
            return_state: 'Uttar Pradesh',
            return_country: 'India',
            products_desc: productsDesc,
            hsn_code: '87141090',
            cod_amount: paymentMode === 'COD' ? String(totalAmount) : '0',
            order_date: new Date().toISOString().slice(0, 10),
            total_amount: String(totalAmount),
            seller_add: '82, G NO-3, KH NO-529, Ram Shyam Enclave, Chipiyana Buzurg, Ghaziabad, UP 201009',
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
  // 6. Order Confirmation Webhook Proxy (Server-side Make.com dispatch)
  // --------------------------------------------------------------------------
  const ALLOWED_WEBHOOK_HOSTS = new Set([
    'hook.eu1.make.com',
    'hook.eu2.make.com',
    'hook.us1.make.com',
    'hook.us2.make.com',
    'hook.make.com',
    'hook.integromat.com',
  ]);
  const webhookRateLimit = new Map<string, { count: number; resetAt: number }>();
  const dispatchedWebhookOrders = new Map<string, number>();

  function getValidatedWebhookUrl(): string | null {
    const raw = (process.env.MAKE_WEBHOOK_URL || process.env.ORDER_WEBHOOK_URL || '')
      .trim()
      .replace(/^['"]+|['"]+$/g, '');
    if (!raw) return null;
    try {
      const parsed = new URL(raw);
      if (parsed.protocol !== 'https:') return null;
      if (!ALLOWED_WEBHOOK_HOSTS.has(parsed.hostname.toLowerCase())) return null;
      if (!/^\/[a-zA-Z0-9_-]{8,128}$/.test(parsed.pathname)) return null;
      return parsed.toString();
    } catch {
      return null;
    }
  }

  function normalizeServerPhoneToE164(rawPhone: string): string | null {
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

    const webhookUrl = getValidatedWebhookUrl();
    if (!webhookUrl) {
      res.status(503).json({
        ok: false,
        configured: false,
        error: 'MAKE_WEBHOOK_URL is not configured in server secrets.',
      });
      return;
    }

    const phone = normalizeServerPhoneToE164(typeof req.body?.phone === 'string' ? req.body.phone : '');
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

    // Prevent duplicate webhook dispatches for the same orderNumber (24-hour window)
    const existingDispatch = dispatchedWebhookOrders.get(orderNumber);
    if (existingDispatch && now - existingDispatch < 24 * 60 * 60 * 1000) {
      res.json({ ok: true, duplicate: true });
      return;
    }
    if (dispatchedWebhookOrders.size > 1000) {
      for (const [key, ts] of dispatchedWebhookOrders.entries()) {
        if (now - ts >= 24 * 60 * 60 * 1000) dispatchedWebhookOrders.delete(key);
      }
    }
    dispatchedWebhookOrders.set(orderNumber, now);

    // Exact 5-field JSON payload for Make.com / Traccar SMS webhook
    const payload = {
      phone,
      customerName,
      orderNumber,
      orderAmount,
      itemName,
    };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);

    try {
      const upstream = await fetch(webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(payload),
        redirect: 'error',
        signal: controller.signal,
      });

      if (!upstream.ok) {
        dispatchedWebhookOrders.delete(orderNumber);
        res.status(502).json({ ok: false, error: 'Webhook endpoint rejected the notification.' });
        return;
      }

      res.json({ ok: true });
    } catch {
      dispatchedWebhookOrders.delete(orderNumber);
      res.status(502).json({ ok: false, error: 'Unable to reach order notification webhook.' });
    } finally {
      clearTimeout(timer);
    }
  };

  app.post('/api/notify-order', handleOrderNotifyWebhook);
  app.post('/api/order-webhook', handleOrderNotifyWebhook);

  // --------------------------------------------------------------------------
  // Frontend Mounting (Vite middleware in dev, dist static in production)
  // --------------------------------------------------------------------------
  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true, allowedHosts: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use('/SAHAJ-CAPITAL-AUTOMOBILE-SHOP', express.static(distPath));
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Sahaj Capital Automobile server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
