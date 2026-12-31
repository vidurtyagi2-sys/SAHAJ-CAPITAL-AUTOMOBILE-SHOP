import emailjs, { EmailJSResponseStatus } from '@emailjs/browser';
import { Order } from '../types';
import { BUSINESS_DETAILS } from '../data/policiesData';
import { formatCurrency2, resolveOrderGstDetails } from './gstCalculator';

export const EMAILJS_SERVICE_ID =
  (import.meta.env.VITE_EMAILJS_SERVICE_ID as string | undefined)?.trim() || 'service_7e4m0on';

const EMAILJS_TEMPLATE_ID =
  (import.meta.env.VITE_EMAILJS_TEMPLATE_ID as string | undefined)?.trim() || 'template_tlmj7qq';

const EMAILJS_PUBLIC_KEY =
  (import.meta.env.VITE_EMAILJS_PUBLIC_KEY as string | undefined)?.trim() || 'VQJkhVaerIXMbcsiD';

const sentEmailOrderIds = new Set<string>();
const sentCustomerEmailOrderIds = new Set<string>();
const sentOwnerEmailOrderIds = new Set<string>();
const inFlightEmailOrderIds = new Set<string>();

export interface EmailSentDetail {
  customerSent?: boolean;
  ownerSent?: boolean;
}

export function hasOrderEmailBeenSent(orderId: string): boolean {
  const clean = String(orderId || '').trim();
  return Boolean(clean && sentEmailOrderIds.has(clean));
}

export function markOrderEmailSent(orderId: string, detail?: EmailSentDetail): void {
  const clean = String(orderId || '').trim();
  if (!clean) return;
  if (!detail || detail.customerSent !== false) {
    sentCustomerEmailOrderIds.add(clean);
  }
  if (!detail || detail.ownerSent !== false) {
    sentOwnerEmailOrderIds.add(clean);
  }
  if (!detail || (detail.customerSent && detail.ownerSent) || (detail.customerSent === undefined && detail.ownerSent === undefined)) {
    sentEmailOrderIds.add(clean);
  } else if (detail.customerSent || detail.ownerSent) {
    // At least one email succeeded on the server; track overall sent state when both are done
    if (sentCustomerEmailOrderIds.has(clean) && sentOwnerEmailOrderIds.has(clean)) {
      sentEmailOrderIds.add(clean);
    }
  }
  inFlightEmailOrderIds.delete(clean);
}

/**
 * Fallback browser-side order confirmation email sender via EmailJS (`service_7e4m0on`).
 * Render backend (`server.ts`) is the primary single source of truth; this helper only runs
 * if the backend explicitly failed/timed out without sending email.
 * Deduplicated per order ID and per recipient role so emails are never sent twice.
 */
export async function sendOrderConfirmationEmail(
  order: Order,
  options?: { skipCustomer?: boolean; skipOwner?: boolean }
): Promise<void> {
  if (!order?.id) return;
  const orderId = String(order.id).trim();
  if (sentEmailOrderIds.has(orderId) || inFlightEmailOrderIds.has(orderId)) {
    console.log(`[EmailJS] Skipped duplicate for ${orderId}`);
    return;
  }

  const customerAlreadySent = Boolean(
    options?.skipCustomer ||
      sentCustomerEmailOrderIds.has(orderId) ||
      order.notifications?.customerEmailSent
  );
  const ownerAlreadySent = Boolean(
    options?.skipOwner ||
      sentOwnerEmailOrderIds.has(orderId) ||
      order.notifications?.ownerEmailSent
  );

  const customerEmail = String(order.customer?.email || '').trim();
  const ownerEmail = String(BUSINESS_DETAILS.primaryEmail || '').trim();
  const recipients: string[] = [];
  if (customerEmail && customerEmail.includes('@') && !customerAlreadySent) {
    recipients.push(customerEmail);
  }
  if (
    ownerEmail &&
    ownerEmail.includes('@') &&
    ownerEmail.toLowerCase() !== customerEmail.toLowerCase() &&
    !ownerAlreadySent
  ) {
    recipients.push(ownerEmail);
  }

  if (recipients.length === 0) {
    if (customerAlreadySent || ownerAlreadySent) {
      console.log(`[EmailJS] Skipped duplicate for ${orderId}`);
      sentEmailOrderIds.add(orderId);
      return;
    }
    console.warn('[EmailJS] Skipped order confirmation email: no valid recipient email.', {
      orderId,
    });
    return;
  }

  if (!EMAILJS_TEMPLATE_ID || !EMAILJS_PUBLIC_KEY) {
    console.warn(
      '[EmailJS] Service ID is set to',
      EMAILJS_SERVICE_ID,
      'but VITE_EMAILJS_TEMPLATE_ID or VITE_EMAILJS_PUBLIC_KEY is not configured yet.'
    );
    return;
  }

  inFlightEmailOrderIds.add(orderId);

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
  const formattedSubtotal = `Rs.${order.subtotal.toLocaleString('en-IN')}`;
  const formattedDiscount = `Rs.${order.discount.toLocaleString('en-IN')}`;
  const formattedShipping = `Rs.${order.shippingFee.toLocaleString('en-IN')}`;
  const formattedTotal = `Rs.${order.total.toLocaleString('en-IN')}`;

  const gstBillingAddress =
    order.gstBillingAddress || BUSINESS_DETAILS.registeredAddress;
  const pickupAddress =
    order.pickupAddress ||
    `${BUSINESS_DETAILS.warehouseAddress} (Pincode: ${BUSINESS_DETAILS.pickupPincode})`;
  const rtoAddress =
    order.rtoAddress ||
    `${BUSINESS_DETAILS.rtoAddress} (Pincode: ${BUSINESS_DETAILS.pickupPincode})`;

  const isPartialCod = order.paymentMode === 'Partial COD' || order.paymentMethod === 'Partial COD';
  const advancePaid = isPartialCod
    ? order.advancePaid ?? 150
    : order.paymentMethod === 'cod'
      ? 0
      : order.total;
  const codBalanceDue = isPartialCod
    ? order.codBalanceDue ?? Math.max(0, order.total - 150)
    : order.paymentMethod === 'cod'
      ? order.total
      : 0;
  const refundDueIfAny = isPartialCod
    ? order.refundDueIfAny ?? Math.max(0, 150 - order.total)
    : 0;

  const gstDetails = resolveOrderGstDetails(order);
  const gstSummaryText = gstDetails.isNonGstInvoice
    ? 'Non-GST Retail Bill'
    : gstDetails.isIntraState
      ? `CGST (${gstDetails.gstPercent / 2}%): Rs.${formatCurrency2(gstDetails.cgstAmount)} + SGST (${gstDetails.gstPercent / 2}%): Rs.${formatCurrency2(gstDetails.sgstAmount)} (Incl.)`
      : `IGST (${gstDetails.gstPercent}%): Rs.${formatCurrency2(gstDetails.igstAmount)} (Incl.)`;

  const baseTemplateParams = {
    to_name: customerName,
    customer_name: customerName,
    name: customerName,
    customer_phone: order.customer.phone || '',
    phone: order.customer.phone || '',
    customer_email: customerEmail,
    owner_email: ownerEmail,
    reply_to: ownerEmail,
    from_email: BUSINESS_DETAILS.supportEmail,
    order_id: order.id,
    invoice_number: gstDetails.invoiceNumber,
    taxable_value: `Rs.${formatCurrency2(gstDetails.taxableValue)}`,
    gst_percent: `${gstDetails.gstPercent}%`,
    gst_amount: `Rs.${formatCurrency2(gstDetails.gstAmount)}`,
    gst_summary: gstSummaryText,
    items: orderedItemsText,
    order_items: orderedItemsText,
    subtotal: formattedSubtotal,
    discount: formattedDiscount,
    shipping_charge: formattedShipping,
    shipping_fee: formattedShipping,
    shipping: formattedShipping,
    total_amount: formattedTotal,
    total: formattedTotal,
    payment_method: order.paymentMethod.toUpperCase(),
    payment_mode: order.paymentMode || (isPartialCod ? 'Partial COD' : order.paymentMethod === 'cod' ? 'COD' : 'Full Prepaid'),
    advance_paid: `Rs.${advancePaid.toLocaleString('en-IN')}`,
    cod_balance_due: `Rs.${codBalanceDue.toLocaleString('en-IN')}`,
    refund_due_if_any: `Rs.${refundDueIfAny.toLocaleString('en-IN')}`,
    delivery_address: deliveryAddress,
    address: deliveryAddress,
    store_name: 'Sahaj Capital Automobile',
    store_phone: `${BUSINESS_DETAILS.supportPhone} (${BUSINESS_DETAILS.localPhone})`,
    gstin: BUSINESS_DETAILS.gstin,
    gst_billing_address: gstBillingAddress,
    gstBillingAddress,
    pickup_address: pickupAddress,
    pickupAddress,
    rto_address: rtoAddress,
    rtoAddress,
    pickup_pincode: BUSINESS_DETAILS.pickupPincode,
  };

  const EMAILJS_TIMEOUT_MS = 12000;

  const sendToRecipient = async (toEmail: string, isOwnerCopy: boolean): Promise<boolean> => {
    const role = isOwnerCopy ? 'admin' : 'customer';
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    try {
      const sendPromise = emailjs.send(
        EMAILJS_SERVICE_ID,
        EMAILJS_TEMPLATE_ID,
        {
          ...baseTemplateParams,
          to_email: toEmail,
          email: toEmail,
          user_email: toEmail,
          ...(isOwnerCopy ? { to_name: `Sahaj Capital Automobile (New Order · ${customerName})` } : {}),
        },
        { publicKey: EMAILJS_PUBLIC_KEY }
      );
      const timeoutPromise = new Promise<never>((_, reject) => {
        timeoutId = setTimeout(() => {
          reject(new Error(`EmailJS request timed out after ${EMAILJS_TIMEOUT_MS}ms`));
        }, EMAILJS_TIMEOUT_MS);
      });

      const res = await Promise.race([sendPromise, timeoutPromise]);
      console.log('[EmailJS] Order confirmation email sent:', {
        orderId: order.id,
        role,
        toEmail,
        status: res.status,
        text: res.text,
      });
      return true;
    } catch (error) {
      if (error instanceof EmailJSResponseStatus) {
        const lowerText = String(error.text || '').toLowerCase();
        const isMissingTemplate = lowerText.includes('template id not found');
        const isNonBrowserBlocked = error.status === 403 && lowerText.includes('non-browser');
        console.error('[EmailJS] Order confirmation email failed:', {
          serviceId: EMAILJS_SERVICE_ID,
          templateId: EMAILJS_TEMPLATE_ID,
          orderId: order.id,
          role,
          toEmail,
          status: error.status,
          text: error.text,
          ...(isMissingTemplate
            ? {
                hint: 'Verify the exact Template ID is saved in https://dashboard.emailjs.com/admin/templates under the same EmailJS account as service_7e4m0on (check 0 vs o).',
              }
            : {}),
          ...(isNonBrowserBlocked
            ? {
                hint: 'Enable "Allow EmailJS API for non-browser applications" in EmailJS Dashboard -> Account -> Security.',
              }
            : {}),
        });
        return false;
      }
      console.error('[EmailJS] Order confirmation email failed unexpectedly:', {
        serviceId: EMAILJS_SERVICE_ID,
        templateId: EMAILJS_TEMPLATE_ID,
        orderId: order.id,
        role,
        toEmail,
        error: error instanceof Error ? error.message : String(error),
      });
      return false;
    } finally {
      if (timeoutId !== null) {
        clearTimeout(timeoutId);
      }
    }
  };

  try {
    const results = await Promise.allSettled(
      recipients.map(async (recipient) => {
        const isOwner = recipient.toLowerCase() === ownerEmail.toLowerCase();
        const ok = await sendToRecipient(recipient, isOwner);
        if (ok) {
          if (isOwner) sentOwnerEmailOrderIds.add(orderId);
          else sentCustomerEmailOrderIds.add(orderId);
        }
        return ok;
      })
    );
    const anySucceeded = results.some(
      (result) => result.status === 'fulfilled' && result.value === true
    );
    if (anySucceeded) {
      const custDone = !customerEmail || !customerEmail.includes('@') || sentCustomerEmailOrderIds.has(orderId) || customerAlreadySent;
      const ownerDone =
        !ownerEmail ||
        !ownerEmail.includes('@') ||
        ownerEmail.toLowerCase() === customerEmail.toLowerCase() ||
        sentOwnerEmailOrderIds.has(orderId) ||
        ownerAlreadySent;
      if (custDone && ownerDone) {
        sentEmailOrderIds.add(orderId);
      }
    } else {
      console.warn('[EmailJS] All confirmation email attempts failed; leaving order eligible for retry:', {
        orderId,
      });
    }
  } finally {
    inFlightEmailOrderIds.delete(orderId);
  }
}
