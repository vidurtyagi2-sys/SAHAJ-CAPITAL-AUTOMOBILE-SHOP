import { GstMode, Order } from '../types';

export interface GstCalculationInput {
  subtotal: number;
  discount?: number;
  shippingFee?: number;
  total?: number;
  state?: string;
  gstMode?: GstMode;
  gstPercent?: number;
  isWalkInBill?: boolean;
}

export interface GstBreakdown {
  gstMode: GstMode;
  gstPercent: number;
  isNonGstInvoice: boolean;
  isIntraState: boolean;
  netMerchandise: number;
  taxableValue: number;
  gstAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  shippingFee: number;
  grandTotal: number;
}

export function roundCurrency2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatCurrency2(value: number): string {
  const rounded = roundCurrency2(value);
  return rounded.toLocaleString('en-IN', {
    minimumFractionDigits: Number.isInteger(rounded) ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

export function isUttarPradeshState(state?: string): boolean {
  const normalized = (state || '').trim().toLowerCase();
  if (!normalized) return true;
  return normalized.includes('uttar pradesh') || normalized === 'up';
}

export function calculateGstBreakdown(input: GstCalculationInput): GstBreakdown {
  const subtotal = Math.max(0, Number(input.subtotal) || 0);
  const discount = Math.max(0, Number(input.discount) || 0);
  const shippingFee = Math.max(0, Number(input.shippingFee) || 0);
  const netMerchandise = roundCurrency2(Math.max(0, subtotal - discount));
  const isIntraState = isUttarPradeshState(input.state);

  // Walk-in cash memos explicitly marked non-GST stay non-GST
  const isNonGstWalkIn = Boolean(
    input.isWalkInBill &&
      (input.gstMode === 'none' || !input.gstMode || (Number(input.gstPercent) || 0) <= 0),
  );

  if (isNonGstWalkIn || input.gstMode === 'none') {
    const grandTotal =
      typeof input.total === 'number' && Number.isFinite(input.total) && input.total >= 0
        ? roundCurrency2(input.total)
        : roundCurrency2(netMerchandise + shippingFee);
    return {
      gstMode: 'none',
      gstPercent: 0,
      isNonGstInvoice: true,
      isIntraState,
      netMerchandise,
      taxableValue: netMerchandise,
      gstAmount: 0,
      cgstAmount: 0,
      sgstAmount: 0,
      igstAmount: 0,
      shippingFee: roundCurrency2(shippingFee),
      grandTotal,
    };
  }

  const gstMode: GstMode = input.gstMode === 'exclusive' ? 'exclusive' : 'inclusive';
  const rawRate = Number(input.gstPercent);
  const gstPercent = Number.isFinite(rawRate) && rawRate > 0 ? Math.min(50, rawRate) : 18;

  let taxableValue = netMerchandise;
  let gstAmount = 0;

  if (gstMode === 'exclusive') {
    taxableValue = netMerchandise;
    gstAmount = roundCurrency2((taxableValue * gstPercent) / 100);
  } else {
    // Selling price is GST-inclusive: reverse-calculate base taxable value + GST
    taxableValue = roundCurrency2((netMerchandise * 100) / (100 + gstPercent));
    gstAmount = roundCurrency2(Math.max(0, netMerchandise - taxableValue));
  }

  const cgstAmount = isIntraState ? roundCurrency2(gstAmount / 2) : 0;
  const sgstAmount = isIntraState ? roundCurrency2(Math.max(0, gstAmount - cgstAmount)) : 0;
  const igstAmount = isIntraState ? 0 : gstAmount;

  const computedTotal =
    gstMode === 'exclusive'
      ? roundCurrency2(taxableValue + gstAmount + shippingFee)
      : roundCurrency2(netMerchandise + shippingFee);

  const grandTotal =
    typeof input.total === 'number' && Number.isFinite(input.total) && input.total >= 0
      ? roundCurrency2(input.total)
      : computedTotal;

  return {
    gstMode,
    gstPercent,
    isNonGstInvoice: false,
    isIntraState,
    netMerchandise,
    taxableValue,
    gstAmount,
    cgstAmount,
    sgstAmount,
    igstAmount,
    shippingFee: roundCurrency2(shippingFee),
    grandTotal,
  };
}

export function resolveOrderGstDetails(order: Order): GstBreakdown & { invoiceNumber: string } {
  const breakdown = calculateGstBreakdown({
    subtotal: order.subtotal,
    discount: order.discount,
    shippingFee: order.shippingFee,
    total: order.total,
    state: order.customer?.state,
    gstMode: order.gstMode,
    gstPercent: order.gstPercent,
    isWalkInBill: order.isWalkInBill,
  });

  const cleanOrderId = (order.id || '').trim();
  const invoiceNumber =
    (order.invoiceNumber || '').trim() ||
    (cleanOrderId ? `INV-${cleanOrderId.replace(/^#/, '')}` : 'INV-ORDER');

  return {
    ...breakdown,
    invoiceNumber,
  };
}
