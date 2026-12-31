import { Order } from '../types';
import { BUSINESS_DETAILS } from '../data/policiesData';
import { API_BASE, apiUrl } from './apiBase';
import { hasOrderEmailBeenSent, markOrderEmailSent } from './orderEmail';

export const DEFAULT_MAKE_WEBHOOK_URL =
  'https://hook.eu1.make.com/igoo943i0yc629xfi7r67rasefgb24o3';

export const MAKE_WEBHOOK_URL =
  (import.meta.env.VITE_MAKE_WEBHOOK_URL as string | undefined)?.trim() ||
  DEFAULT_MAKE_WEBHOOK_URL;

export interface OrderWebhookPayload {
  customerName: string;
  customerPhone: string;
  phone: string;
  orderNumber: string;
  itemName: string;
  orderAmount: string;
  gstBillingAddress: string;
  pickupAddress: string;
  rtoAddress: string;
  pickupPincode: string;
  storePhone: string;
  paymentMode: string;
  advancePaid: string;
  codBalanceDue: string;
  refundDueIfAny: string;
}

export interface OrderNotifyResult {
  backendAttempted: boolean;
  backendOk: boolean;
  smsSent: boolean;
  emailSent: boolean;
  customerEmailSent?: boolean;
  ownerEmailSent?: boolean;
  emailSkippedDuplicate?: boolean;
  error?: string;
}

const DEFAULT_ADMIN_SMS_PHONE = '+919548984717';
const dispatchedOrderNumbers = new Set<string>();
const inFlightNotifyPromises = new Map<string, Promise<OrderNotifyResult>>();

function getSafeWebhookHost(urlStr: string): string {
  try {
    return new URL(urlStr).hostname;
  } catch {
    return 'invalid-url';
  }
}

/**
 * Extracts up to 10 Indian mobile digits from any raw input or pasted string
 * (handles "+91 9876543210", "+919876543210", "919876543210", "09876543210", "+91 ", etc.)
 * while allowing users to type numbers starting with "91" without stripping them.
 */
export function extractIndianMobileDigits(rawPhone: string): string {
  const trimmed = String(rawPhone || '').trim();
  if (!trimmed) return '';

  if (trimmed.startsWith('+91')) {
    return trimmed.slice(3).replace(/\D/g, '').slice(0, 10);
  }

  let digits = trimmed.replace(/\D/g, '');
  if (digits.length > 10 && digits.startsWith('91')) {
    digits = digits.slice(2);
  } else if (digits.length > 10 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  return digits.slice(0, 10);
}

/**
 * Normalizes a customer phone number into E.164 format with country code (e.g. "+919876543210").
 * Automatically prepends "+91" for standard 10-digit Indian mobile numbers.
 * Strictly requires 10 digits after +91 so incomplete numbers never break SMS delivery.
 * Returns null if the input does not represent a valid phone number.
 */
export function normalizePhoneToE164(rawPhone: string): string | null {
  const trimmed = String(rawPhone || '').trim();
  if (!trimmed) return null;

  const cleaned = trimmed.replace(/[^\d+]/g, '');
  let normalized = '';

  if (cleaned.startsWith('+')) {
    const digitsAfterPlus = cleaned.slice(1).replace(/\D/g, '');
    if (digitsAfterPlus.startsWith('91')) {
      if (digitsAfterPlus.length === 12) {
        normalized = `+${digitsAfterPlus}`;
      }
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

/**
 * Formats a stored phone number with "+91 " prefix for clean display/editing in checkout.
 */
export function formatPhoneForCheckoutInput(rawPhone: string): string {
  const digits = extractIndianMobileDigits(rawPhone);
  return digits ? `+91 ${digits}` : '+91 ';
}

/**
 * Cleans text for GSM-7 safe SMS payloads (strips newlines/tabs and replaces rupee Unicode symbol).
 */
function sanitizeSmsText(raw: string): string {
  return String(raw || '')
    .replace(/₹/g, 'Rs.')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Builds the clean JSON payload required by the Make.com SMS order confirmation webhook.
 * Returns null if any required field would be empty.
 */
export function buildOrderWebhookPayload(order: Order): OrderWebhookPayload | null {
  const customerPhone = normalizePhoneToE164(order.customer?.phone || '');
  const customerName = sanitizeSmsText(order.customer?.fullName || '');
  const orderNumber = sanitizeSmsText(order.id || '');

  const finalAmountNum = Number(order.total);
  const orderAmount =
    Number.isFinite(finalAmountNum) && finalAmountNum >= 0
      ? String(Math.round(finalAmountNum))
      : '';

  const itemName = (Array.isArray(order.items) ? order.items : [])
    .map((entry) => sanitizeSmsText(entry?.name || ''))
    .filter(Boolean)
    .join(', ');

  if (!customerPhone || !customerName || !orderNumber || !orderAmount || !itemName) {
    return null;
  }

  const gstBillingAddress = sanitizeSmsText(
    order.gstBillingAddress || BUSINESS_DETAILS.registeredAddress
  );
  const pickupAddress = sanitizeSmsText(
    order.pickupAddress ||
      `${BUSINESS_DETAILS.warehouseAddress}, Pincode: ${BUSINESS_DETAILS.pickupPincode}`
  );
  const rtoAddress = sanitizeSmsText(
    order.rtoAddress ||
      `${BUSINESS_DETAILS.rtoAddress}, Pincode: ${BUSINESS_DETAILS.pickupPincode}`
  );

  const isPartialCod = order.paymentMode === 'Partial COD' || order.paymentMethod === 'Partial COD';
  const paymentMode =
    order.paymentMode || (isPartialCod ? 'Partial COD' : order.paymentMethod === 'cod' ? 'COD' : 'Full Prepaid');
  const advancePaidVal = isPartialCod
    ? order.advancePaid ?? 150
    : order.paymentMethod === 'cod'
      ? 0
      : finalAmountNum;
  const codBalanceVal = isPartialCod
    ? order.codBalanceDue ?? Math.max(0, finalAmountNum - 150)
    : order.paymentMethod === 'cod'
      ? finalAmountNum
      : 0;
  const refundDueVal = isPartialCod ? order.refundDueIfAny ?? Math.max(0, 150 - finalAmountNum) : 0;

  return {
    customerName,
    customerPhone,
    phone: customerPhone,
    orderNumber,
    itemName,
    orderAmount,
    gstBillingAddress,
    pickupAddress,
    rtoAddress,
    pickupPincode: BUSINESS_DETAILS.pickupPincode,
    storePhone: BUSINESS_DETAILS.supportPhone,
    paymentMode,
    advancePaid: String(Math.round(advancePaidVal)),
    codBalanceDue: String(Math.round(codBalanceVal)),
    refundDueIfAny: String(Math.round(refundDueVal)),
  };
}

function shouldTryBackendNotify(): boolean {
  if (API_BASE) return true;
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();
  const isStatic =
    host === 'sahajcapitalautomobile.com' ||
    host === 'www.sahajcapitalautomobile.com' ||
    host.endsWith('.sahajcapitalautomobile.com') ||
    host.endsWith('.github.io') ||
    host === 'github.io';
  return !isStatic;
}

/**
 * Fires an automatic, non-blocking JSON POST request to `${API_BASE}/api/notify-order`
 * (with fallback to direct Make.com webhook if backend notify is unconfigured/unreachable),
 * strictly once per confirmed order so slow networks never block checkout.
 */
export async function triggerOrderSmsWebhook(order: Order): Promise<OrderNotifyResult> {
  const orderId = String(order?.id || '').trim();
  const payload = buildOrderWebhookPayload(order);
  if (!payload) {
    console.warn('[OrderWebhook] Skipped SMS webhook: one or more required order fields are empty.', {
      orderNumber: orderId,
      hasPhone: Boolean(normalizePhoneToE164(order?.customer?.phone || '')),
      hasName: Boolean(order?.customer?.fullName?.trim()),
      hasItems: Array.isArray(order?.items) && order.items.length > 0,
    });
    return {
      backendAttempted: false,
      backendOk: false,
      smsSent: false,
      emailSent: hasOrderEmailBeenSent(orderId),
      error: 'One or more required order fields are empty.',
    };
  }

  const activePromise = inFlightNotifyPromises.get(payload.orderNumber);
  if (activePromise) {
    return activePromise;
  }

  if (dispatchedOrderNumbers.has(payload.orderNumber)) {
    return {
      backendAttempted: true,
      backendOk: true,
      smsSent: true,
      emailSent: hasOrderEmailBeenSent(payload.orderNumber),
      emailSkippedDuplicate: true,
    };
  }

  const runNotify = async (): Promise<OrderNotifyResult> => {
    let backendAttempted = false;
    let backendOk = false;
    let smsSent = false;
    let emailSent = hasOrderEmailBeenSent(payload.orderNumber);
    let customerEmailSent: boolean | undefined;
    let ownerEmailSent: boolean | undefined;
    let emailSkippedDuplicate: boolean | undefined;
    let lastError: string | undefined;

    try {
      const ownerEmail = String(BUSINESS_DETAILS.primaryEmail || '').trim();
      const customerEmail = String(order.customer?.email || '').trim();
      const backendPayload = {
        ...payload,
        customerEmail,
        ownerEmail,
        adminPhone: DEFAULT_ADMIN_SMS_PHONE,
        customerStreet: String(order.customer?.street || '').trim(),
        customerCity: String(order.customer?.city || '').trim(),
        customerState: String(order.customer?.state || '').trim(),
        customerPincode: String(order.customer?.pincode || '').trim(),
        subtotal: Number(order.subtotal) || 0,
        discount: Number(order.discount) || 0,
        shippingFee: Number(order.shippingFee) || 0,
        invoiceNumber: order.invoiceNumber || `INV-${payload.orderNumber}`,
        transactionRef: order.transactionRef || '',
        razorpayPaymentId: order.razorpayPaymentId || order.razorpay_payment_id || '',
        items: (Array.isArray(order.items) ? order.items : []).map((it) => ({
          id: it.id,
          name: it.name,
          partNumber: it.partNumber || '',
          price: Number(it.price) || 0,
          quantity: Math.max(1, Number(it.quantity) || 1),
        })),
      };
      const makeFallbackPayload = {
        ...payload,
        ownerEmail,
        adminPhone: DEFAULT_ADMIN_SMS_PHONE,
      };

      const postWithTimeout = async (
        url: string,
        bodyObj: Record<string, unknown>,
        timeoutMs: number
      ): Promise<Response> => {
        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timeoutId = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
        try {
          return await fetch(url, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Accept: 'application/json, text/plain, */*',
            },
            body: JSON.stringify(bodyObj),
            keepalive: true,
            ...(controller ? { signal: controller.signal } : {}),
          });
        } finally {
          if (timeoutId !== null) clearTimeout(timeoutId);
        }
      };

      if (shouldTryBackendNotify()) {
        backendAttempted = true;
        try {
          const backendRes = await postWithTimeout(apiUrl('/api/notify-order'), backendPayload, 15000);
          const backendText = await backendRes.text().catch(() => '');
          let backendData: {
            ok?: boolean;
            smsSent?: boolean;
            emailSent?: boolean;
            customerEmailSent?: boolean;
            ownerEmailSent?: boolean;
            emailSkippedDuplicate?: boolean;
            smsError?: string;
            error?: string;
          } = {};
          try {
            backendData = backendText ? JSON.parse(backendText) : {};
          } catch {
            backendData = {};
          }

          if (typeof backendData.customerEmailSent === 'boolean') {
            customerEmailSent = backendData.customerEmailSent;
          }
          if (typeof backendData.ownerEmailSent === 'boolean') {
            ownerEmailSent = backendData.ownerEmailSent;
          }
          if (backendData.emailSkippedDuplicate) {
            emailSkippedDuplicate = true;
          }

          if (backendData.emailSent === true || backendData.emailSkippedDuplicate === true) {
            emailSent = true;
            markOrderEmailSent(payload.orderNumber, {
              ...(typeof backendData.customerEmailSent === 'boolean'
                ? { customerSent: backendData.customerEmailSent }
                : {}),
              ...(typeof backendData.ownerEmailSent === 'boolean'
                ? { ownerSent: backendData.ownerEmailSent }
                : {}),
            });
          } else if (backendData.customerEmailSent === true || backendData.ownerEmailSent === true) {
            markOrderEmailSent(payload.orderNumber, {
              customerSent: Boolean(backendData.customerEmailSent),
              ownerSent: Boolean(backendData.ownerEmailSent),
            });
          }

          if (backendRes.ok) {
            backendOk = true;
            smsSent = backendData.smsSent !== false;
            console.log('[OrderWebhook] Backend /api/notify-order response:', {
              status: backendRes.status,
              orderNumber: payload.orderNumber,
              smsSent: backendData.smsSent,
              emailSent: backendData.emailSent,
              emailSkippedDuplicate: backendData.emailSkippedDuplicate,
              ...(backendData.smsError ? { smsError: backendData.smsError } : {}),
            });
            if (smsSent) {
              dispatchedOrderNumbers.add(payload.orderNumber);
              return {
                backendAttempted,
                backendOk,
                smsSent,
                emailSent,
                customerEmailSent,
                ownerEmailSent,
                emailSkippedDuplicate,
              };
            }
            lastError = backendData.smsError || backendData.error || backendText.slice(0, 200);
            console.warn('[OrderWebhook] Backend reported SMS not sent; attempting direct Make.com fallback:', {
              orderNumber: payload.orderNumber,
              smsError: lastError,
            });
          } else {
            lastError = backendData.error || backendText.slice(0, 300);
            console.warn('[OrderWebhook] Backend /api/notify-order returned non-OK, attempting fallback:', {
              status: backendRes.status,
              orderNumber: payload.orderNumber,
              detail: backendText.slice(0, 300),
            });
          }
        } catch (backendErr) {
          lastError = backendErr instanceof Error ? backendErr.message : String(backendErr);
          console.warn('[OrderWebhook] Backend /api/notify-order unreachable, attempting fallback:', {
            orderNumber: payload.orderNumber,
            error: lastError,
          });
        }
      }

      const webhookUrl = MAKE_WEBHOOK_URL;
      if (!webhookUrl) {
        console.error('[OrderWebhook] Skipped SMS webhook: Make.com webhook URL is not configured.');
        return {
          backendAttempted,
          backendOk,
          smsSent,
          emailSent,
          customerEmailSent,
          ownerEmailSent,
          emailSkippedDuplicate,
          error: lastError || 'Make.com webhook URL is not configured.',
        };
      }

      const res = await postWithTimeout(webhookUrl, makeFallbackPayload, 10000);
      const detail = await res.text().catch(() => res.statusText);
      if (!res.ok) {
        console.error('[OrderWebhook] Make.com SMS webhook returned non-OK status:', {
          status: res.status,
          host: getSafeWebhookHost(webhookUrl),
          orderNumber: payload.orderNumber,
          detail: detail.slice(0, 300),
        });
        return {
          backendAttempted,
          backendOk,
          smsSent: false,
          emailSent,
          customerEmailSent,
          ownerEmailSent,
          emailSkippedDuplicate,
          error: lastError || detail.slice(0, 200),
        };
      }
      dispatchedOrderNumbers.add(payload.orderNumber);
      smsSent = true;
      console.log('[OrderWebhook] Make.com SMS webhook delivered:', {
        status: res.status,
        host: getSafeWebhookHost(webhookUrl),
        orderNumber: payload.orderNumber,
        response: detail.slice(0, 200),
      });
      return {
        backendAttempted,
        backendOk,
        smsSent,
        emailSent,
        customerEmailSent,
        ownerEmailSent,
        emailSkippedDuplicate,
      };
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      console.error('[OrderWebhook] Order notification webhook failed (non-blocking):', {
        orderNumber: orderId,
        error: errMsg,
      });
      return {
        backendAttempted,
        backendOk,
        smsSent,
        emailSent,
        customerEmailSent,
        ownerEmailSent,
        emailSkippedDuplicate,
        error: errMsg,
      };
    }
  };

  const promise = runNotify().finally(() => {
    inFlightNotifyPromises.delete(payload.orderNumber);
  });
  inFlightNotifyPromises.set(payload.orderNumber, promise);
  return promise;
}

/**
 * Backwards-compatible alias for triggerOrderSmsWebhook.
 */
export function sendOrderConfirmationWebhook(order: Order): void {
  void triggerOrderSmsWebhook(order);
}
