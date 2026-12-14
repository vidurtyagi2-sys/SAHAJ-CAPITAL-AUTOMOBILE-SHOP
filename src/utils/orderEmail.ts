import emailjs, { EmailJSResponseStatus } from '@emailjs/browser';
import { Order } from '../types';
import { BUSINESS_DETAILS } from '../data/policiesData';

export const EMAILJS_SERVICE_ID =
  (import.meta.env.VITE_EMAILJS_SERVICE_ID as string | undefined)?.trim() || 'service_7e4m0on';

const EMAILJS_TEMPLATE_ID =
  (import.meta.env.VITE_EMAILJS_TEMPLATE_ID as string | undefined)?.trim() || 'template_tlmj7qq';

const EMAILJS_PUBLIC_KEY =
  (import.meta.env.VITE_EMAILJS_PUBLIC_KEY as string | undefined)?.trim() || 'VQJkhVaerIXMbcsiD';

/**
 * Sends an automatic, non-blocking order confirmation email via EmailJS (`service_7e4m0on`)
 * whenever a customer places an order on Sahaj Capital Automobile.
 * Logs success or error responses cleanly in the browser console for verification.
 */
export async function sendOrderConfirmationEmail(order: Order): Promise<void> {
  const toEmail = String(order.customer?.email || '').trim();
  if (!toEmail || !toEmail.includes('@')) {
    console.warn('[EmailJS] Skipped order confirmation email: customer email is missing or invalid.', {
      orderId: order.id,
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

  const templateParams = {
    to_email: toEmail,
    email: toEmail,
    user_email: toEmail,
    to_name: customerName,
    customer_name: customerName,
    name: customerName,
    customer_phone: order.customer.phone || '',
    phone: order.customer.phone || '',
    order_id: order.id,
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

  const EMAILJS_TIMEOUT_MS = 5000;
  let timeoutId: ReturnType<typeof setTimeout> | null = null;

  try {
    const sendPromise = emailjs.send(
      EMAILJS_SERVICE_ID,
      EMAILJS_TEMPLATE_ID,
      templateParams,
      { publicKey: EMAILJS_PUBLIC_KEY }
    );
    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(() => {
        reject(new Error(`EmailJS request timed out after ${EMAILJS_TIMEOUT_MS}ms`));
      }, EMAILJS_TIMEOUT_MS);
    });

    const response = await Promise.race([sendPromise, timeoutPromise]);
    console.log('[EmailJS] Order confirmation email sent successfully:', {
      serviceId: EMAILJS_SERVICE_ID,
      templateId: EMAILJS_TEMPLATE_ID,
      orderId: order.id,
      toEmail,
      status: response.status,
      text: response.text,
    });
  } catch (error) {
    if (error instanceof EmailJSResponseStatus) {
      const isMissingTemplate = error.text.toLowerCase().includes('template id not found');
      console.warn('[EmailJS] Order confirmation email could not be delivered:', {
        serviceId: EMAILJS_SERVICE_ID,
        templateId: EMAILJS_TEMPLATE_ID,
        orderId: order.id,
        toEmail,
        status: error.status,
        text: error.text,
        ...(isMissingTemplate
          ? {
              hint: 'Verify the exact Template ID is saved in https://dashboard.emailjs.com/admin/templates under the same EmailJS account as service_7e4m0on (check 0 vs o).',
            }
          : {}),
      });
      return;
    }
    console.warn('[EmailJS] Order confirmation email failed unexpectedly:', {
      serviceId: EMAILJS_SERVICE_ID,
      templateId: EMAILJS_TEMPLATE_ID,
      orderId: order.id,
      toEmail,
      error: error instanceof Error ? error.message : error,
    });
  } finally {
    if (timeoutId !== null) {
      clearTimeout(timeoutId);
    }
  }
}
