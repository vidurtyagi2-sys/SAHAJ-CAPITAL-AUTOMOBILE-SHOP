import { Order } from '../types';
import { isStaticHostingEnvironment } from './delhiveryApi';

export interface OrderWebhookPayload {
  phone: string;
  customerName: string;
  orderNumber: string;
  orderAmount: string;
  itemName: string;
}

const dispatchedOrderNumbers = new Set<string>();

/**
 * Normalizes a customer phone number into E.164 format with country code (e.g. "+919876543210").
 * Returns null if the input does not represent a valid phone number.
 */
export function normalizePhoneToE164(rawPhone: string): string | null {
  const trimmed = String(rawPhone || '').trim();
  if (!trimmed) return null;

  const cleaned = trimmed.replace(/[^\d+]/g, '');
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

/**
 * Formats a stored phone number with "+91 " prefix for clean display/editing in checkout.
 */
export function formatPhoneForCheckoutInput(rawPhone: string): string {
  const e164 = normalizePhoneToE164(rawPhone);
  if (!e164) return rawPhone;
  if (e164.startsWith('+91') && e164.length === 13) {
    return `+91 ${e164.slice(3)}`;
  }
  return e164;
}

/**
 * Builds the exact 5-field JSON payload required by the Make.com order confirmation webhook.
 * Returns null if any required field would be empty.
 */
export function buildOrderWebhookPayload(order: Order): OrderWebhookPayload | null {
  const phone = normalizePhoneToE164(order.customer?.phone || '');
  const customerName = String(order.customer?.fullName || '').replace(/[\r\n\t]+/g, ' ').trim();
  const orderNumber = String(order.id || '').trim();

  const finalAmountNum = Number(order.total);
  const orderAmount =
    Number.isFinite(finalAmountNum) && finalAmountNum >= 0
      ? String(Math.round(finalAmountNum))
      : '';

  const itemName = (Array.isArray(order.items) ? order.items : [])
    .map((entry) => String(entry?.name || '').replace(/[\r\n\t]+/g, ' ').trim())
    .filter(Boolean)
    .join(', ');

  if (!phone || !customerName || !orderNumber || !orderAmount || !itemName) {
    return null;
  }

  return {
    phone,
    customerName,
    orderNumber,
    orderAmount,
    itemName,
  };
}

/**
 * Fires an automatic, non-blocking background POST request to our secure backend
 * Make.com / Traccar SMS proxy (`/api/notify-order`) strictly once per confirmed order.
 * Gracefully no-ops on static hosting (e.g. GitHub Pages) where server.ts is absent.
 */
export function sendOrderConfirmationWebhook(order: Order): void {
  try {
    if (isStaticHostingEnvironment()) {
      return;
    }

    const payload = buildOrderWebhookPayload(order);
    if (!payload) {
      console.warn('[OrderWebhook] Skipped webhook: one or more required order fields are empty.', {
        orderNumber: order?.id,
      });
      return;
    }

    if (dispatchedOrderNumbers.has(payload.orderNumber)) {
      return;
    }
    dispatchedOrderNumbers.add(payload.orderNumber);

    void fetch('/api/notify-order', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      keepalive: true,
    })
      .then(async (res) => {
        if (!res.ok) {
          // Silently ignore 404 on static hosts without backend server.ts
          if (res.status === 404) return;
          const data = await res.json().catch(() => null);
          console.warn('[OrderWebhook] Webhook delivery returned non-OK status:', {
            status: res.status,
            orderNumber: payload.orderNumber,
            detail: data?.error || res.statusText,
          });
          return;
        }
        console.log('[OrderWebhook] Order confirmation webhook dispatched:', payload);
      })
      .catch(() => {
        // Non-blocking fallback when backend webhook server is unreachable
      });
  } catch {
    // Non-blocking safeguard
  }
}
