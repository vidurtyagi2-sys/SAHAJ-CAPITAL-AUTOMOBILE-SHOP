import { SparePart, Order, WalkInSale } from '../types';

async function loadXlsx() {
  return import('xlsx');
}

let executiveExportBlocked = false;

export function setExecutiveExportBlocked(blocked: boolean) {
  executiveExportBlocked = Boolean(blocked);
}

export function isExecutiveExportBlocked(): boolean {
  return executiveExportBlocked;
}

export interface ExcelExportOptions {
  fileName?: string;
  sheetName?: string;
}

/**
 * Exports spare parts list to a formatted Excel (.xlsx) file
 */
export async function exportPartsToExcel(parts: SparePart[], options?: ExcelExportOptions) {
  if (executiveExportBlocked) {
    return;
  }
  if (!parts || parts.length === 0) {
    return;
  }
  const XLSX = await loadXlsx();

  const rows = parts.map((part, index) => {
    const discount = part.mrp > part.price
      ? `${Math.round(((part.mrp - part.price) / part.mrp) * 100)}%`
      : '0%';

    const stockStatus = part.stock > 5 
      ? 'उपलब्ध (In Stock)' 
      : part.stock > 0 
        ? 'कम स्टॉक (Low Stock)' 
        : 'आउट ऑफ़ स्टॉक (Out of Stock)';

    return {
      'क्र.सं (S.No)': index + 1,
      'पार्ट आईडी (Part ID)': part.id,
      'पार्ट का नाम (Part Name)': part.name,
      'पार्ट नंबर / SKU (Part No)': part.partNumber,
      'कैटेगरी (Category)': part.category,
      'ब्रांड (Brand)': part.brand,
      'सेलिंग प्राइस ₹ (Price)': part.price,
      'एमआरपी ₹ (MRP)': part.mrp,
      'छूट (Discount)': discount,
      'उपलब्ध स्टॉक (Stock Qty)': part.stock,
      'स्टॉक स्थिति (Status)': stockStatus,
      'गाड़ियों के मॉडल (Compatible Bikes)': Array.isArray(part.compatibleBikes) 
        ? part.compatibleBikes.join(', ') 
        : String(part.compatibleBikes || ''),
      'असली OEM (Genuine OEM)': part.isGenuineOem ? 'Yes (हाँ)' : 'No (नहीं)',
      'सामग्री (Material)': part.specs?.material || 'OEM Spec High-Tensile',
      'वारंटी (Warranty)': part.specs?.warranty || '12 Months Warranty',
      'निर्माता देश (Origin)': part.specs?.origin || 'India',
      'बॉक्स सामग्री (Box Contents)': part.specs?.boxContents || '1 Complete Unit',
      'विवरण (Description)': part.description || '',
      'फोटो लिंक (Image URL)': part.imageUrl || '',
      'डाउनलोड दिनांक (Export Date)': new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
    };
  });

  const worksheet = XLSX.utils.json_to_sheet(rows);

  // Set nice column widths for readability
  const colWidths = [
    { wch: 12 }, // S.No
    { wch: 18 }, // Part ID
    { wch: 36 }, // Part Name
    { wch: 22 }, // Part No
    { wch: 22 }, // Category
    { wch: 20 }, // Brand
    { wch: 16 }, // Price
    { wch: 14 }, // MRP
    { wch: 14 }, // Discount
    { wch: 16 }, // Stock
    { wch: 20 }, // Status
    { wch: 40 }, // Compatible Bikes
    { wch: 16 }, // Genuine OEM
    { wch: 22 }, // Material
    { wch: 20 }, // Warranty
    { wch: 16 }, // Origin
    { wch: 20 }, // Box Contents
    { wch: 45 }, // Description
    { wch: 45 }, // Image URL
    { wch: 24 }, // Export Date
  ];
  worksheet['!cols'] = colWidths;

  const workbook = XLSX.utils.book_new();
  const sheetTitle = options?.sheetName || 'Spare Parts List';
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetTitle);

  const timestamp = new Date().toISOString().slice(0, 10);
  const fileName = options?.fileName || `Sahaj_Capital_Automobile_Parts_${timestamp}.xlsx`;

  XLSX.writeFile(workbook, fileName);
}

/**
 * Exports orders list to a formatted Excel (.xlsx) file
 */
export async function exportOrdersToExcel(orders: Order[], options?: ExcelExportOptions) {
  if (executiveExportBlocked) {
    return;
  }
  if (!orders || orders.length === 0) {
    return;
  }
  const XLSX = await loadXlsx();

  const rows = orders.map((order, index) => {
    const isPartialCod =
      order.paymentMethod === 'Partial COD' || order.paymentMode === 'Partial COD';
    const isLegacyCod = order.paymentMethod === 'cod';
    const advancePaid = isPartialCod
      ? order.advancePaid ?? 150
      : order.paymentStatus?.toLowerCase() === 'paid'
        ? order.total
        : 0;
    const codBalanceDue = isPartialCod
      ? order.codBalanceDue ?? Math.max(0, order.total - advancePaid)
      : isLegacyCod
        ? order.total
        : 0;
    const refundDue = isPartialCod
      ? order.refundDueIfAny ?? Math.max(0, advancePaid - order.total)
      : 0;

    const paymentStatusLabel =
      order.paymentStatus?.toLowerCase() === 'paid'
        ? 'Paid (भुगतान पूर्ण)'
        : order.paymentStatus === 'Partial Paid'
          ? 'Partial Paid (₹150 Token Advance)'
          : 'Pending (बाकी)';

    return {
      'क्र.सं (S.No)': index + 1,
      'आर्डर आईडी (Order ID)': order.id,
      'ग्राहक का नाम (Customer)': order.customer?.fullName || 'Customer',
      'मोबाइल नंबर (Phone)': order.customer?.phone || '',
      'पता (Address)': `${order.customer?.street || ''}, ${order.customer?.city || ''}`,
      'शहर (City)': order.customer?.city || '',
      'पिनकोड (Pincode)': order.customer?.pincode || '',
      'कुल राशि ₹ (Total Amount)': order.total,
      'टोकन एडवांस ₹ (Advance Paid)': advancePaid,
      'डिलीवरी पर बाकी ₹ (COD Balance Due)': codBalanceDue,
      'रिफंड देय ₹ (Refund Due)': refundDue,
      'पेमेंट मोड (Payment)': order.paymentMode || order.paymentMethod?.toUpperCase(),
      'पेमेंट स्थिति (Payment Status)': paymentStatusLabel,
      'आर्डर स्थिति (Order Status)': order.orderStatus,
      'आइटम संख्या (Items Count)': order.items?.length || 0,
      'सामान विवरण (Items Summary)': order.items?.map(i => `${i.name} (x${i.quantity})`).join('; ') || '',
      'ट्रैकिंग नंबर (Tracking)': order.trackingNumber || 'N/A',
      'कूरियर (Courier)': order.courierName || 'Manual Fship Dispatch',
      'दिनांक (Date)': new Date(order.date).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
    };
  });

  const worksheet = XLSX.utils.json_to_sheet(rows);
  worksheet['!cols'] = [
    { wch: 10 },
    { wch: 20 },
    { wch: 26 },
    { wch: 18 },
    { wch: 35 },
    { wch: 16 },
    { wch: 12 },
    { wch: 18 },
    { wch: 18 },
    { wch: 20 },
    { wch: 16 },
    { wch: 20 },
    { wch: 26 },
    { wch: 16 },
    { wch: 14 },
    { wch: 50 },
    { wch: 22 },
    { wch: 22 },
    { wch: 24 },
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, options?.sheetName || 'Orders');

  const timestamp = new Date().toISOString().slice(0, 10);
  const fileName = options?.fileName || `Sahaj_Capital_Automobile_Orders_${timestamp}.xlsx`;

  XLSX.writeFile(workbook, fileName);
}

/**
 * Exports Partial COD & Cash on Delivery (COD) orders report with token advance & collectible balance to Excel (.xlsx)
 */
export async function exportCodReportToExcel(orders: Order[], options?: ExcelExportOptions) {
  if (executiveExportBlocked) {
    return;
  }
  const codOrders = orders.filter(
    (o) =>
      o.paymentMethod === 'Partial COD' ||
      o.paymentMode === 'Partial COD' ||
      o.paymentMethod === 'cod'
  );
  if (codOrders.length === 0) return;
  const XLSX = await loadXlsx();

  const rows = codOrders.map((order, index) => {
    const isPartialCod =
      order.paymentMethod === 'Partial COD' || order.paymentMode === 'Partial COD';
    const advancePaid = isPartialCod ? order.advancePaid ?? 150 : 0;
    const codBalanceDue = isPartialCod
      ? order.codBalanceDue ?? Math.max(0, order.total - advancePaid)
      : order.total;
    const refundDue = isPartialCod
      ? order.refundDueIfAny ?? Math.max(0, advancePaid - order.total)
      : 0;

    return {
      'क्र.सं (S.No)': index + 1,
      'आर्डर आईडी (Order ID)': order.id,
      'दिनांक (Order Date)': new Date(order.date).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
      'ग्राहक का नाम (Customer)': order.customer?.fullName || 'Customer',
      'मोबाइल (Phone)': order.customer?.phone || '',
      'शहर (City)': order.customer?.city || '',
      'पिनकोड (Pincode)': order.customer?.pincode || '',
      'AWB / ट्रैकिंग नंबर': order.trackingNumber || 'Not Generated',
      'कूरियर पार्टनर (Courier)': order.courierName || 'Fship Portal',
      'ऑर्डर स्थिति (Order Status)': order.orderStatus.toUpperCase(),
      'कुल ऑर्डर राशि ₹ (Order Total)': order.total,
      'टोकन एडवांस प्राप्त ₹ (Advance Paid)': advancePaid,
      'डिलीवरी पर लेने योग्य ₹ (COD Collectible)': codBalanceDue,
      'अतिरिक्त रिफंड देय ₹ (Refund Due)': refundDue,
      'COD कलेक्शन स्थिति':
        order.paymentStatus?.toLowerCase() === 'paid'
          ? 'Collected / Settled (पूर्ण)'
          : order.paymentStatus === 'Partial Paid'
            ? '₹150 Token Paid, Balance Pending'
            : 'Pending Collection (बाकी)',
      'सामान (Items)': order.items?.map((i) => `${i.name} x${i.quantity}`).join('; ') || '',
    };
  });

  const worksheet = XLSX.utils.json_to_sheet(rows);
  worksheet['!cols'] = [
    { wch: 10 },
    { wch: 20 },
    { wch: 22 },
    { wch: 24 },
    { wch: 16 },
    { wch: 16 },
    { wch: 12 },
    { wch: 22 },
    { wch: 20 },
    { wch: 16 },
    { wch: 18 },
    { wch: 20 },
    { wch: 22 },
    { wch: 18 },
    { wch: 28 },
    { wch: 42 },
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, options?.sheetName || 'COD Report');

  const timestamp = new Date().toISOString().slice(0, 10);
  const fileName = options?.fileName || `Sahaj_Capital_COD_Report_${timestamp}.xlsx`;
  XLSX.writeFile(workbook, fileName);
}

/**
 * Helper to compute paid revenue collected from a Website Order
 */
function getWebsiteOrderCollectedAmount(order: Order): number {
  if (order.paymentStatus?.toLowerCase() === 'paid') return order.total;
  if (order.paymentStatus === 'Partial Paid') return order.advancePaid ?? 150;
  return 0;
}

/**
 * Helper to compute paid/collected amount from a Walk-In Shop Sale
 */
function getWalkInSaleCollectedAmount(sale: WalkInSale): number {
  if (sale.paymentStatus === 'Paid') return sale.total;
  if (sale.paymentStatus === 'Partial Paid') {
    return Math.min(sale.total, Math.max(0, sale.advancePaid ?? 0));
  }
  return 0;
}

function getWalkInSalePendingAmount(sale: WalkInSale): number {
  if (sale.paymentStatus === 'Paid') return 0;
  if (typeof sale.balanceDue === 'number') return Math.max(0, sale.balanceDue);
  return Math.max(0, sale.total - getWalkInSaleCollectedAmount(sale));
}

function formatWalkInGstLabel(sale: WalkInSale): string {
  if (!sale.gstMode || sale.gstMode === 'none' || !(sale.gstPercent && sale.gstPercent > 0)) {
    return 'No GST (0%)';
  }
  return `${sale.gstPercent}% (${sale.gstMode === 'inclusive' ? 'Included' : 'Extra'})`;
}

/**
 * Exports Walk-In / Shop Counter Sales to a formatted Excel (.xlsx) sheet with a Grand Total row
 */
export async function exportWalkInSalesToExcel(
  sales: WalkInSale[],
  options?: ExcelExportOptions
): Promise<boolean> {
  if (executiveExportBlocked) return false;
  if (!sales || sales.length === 0) return false;
  const XLSX = await loadXlsx();

  const rows: Record<string, string | number>[] = sales.map((sale, index) => {
    const fullAddress = [sale.address, sale.city, sale.state, sale.pincode]
      .filter(Boolean)
      .join(', ');
    const billingType =
      sale.billingType ||
      (sale.paymentMethod === 'COD'
        ? 'COD'
        : sale.paymentStatus === 'Partial Paid'
          ? 'Partial COD'
          : 'Prepaid');
    const collected = getWalkInSaleCollectedAmount(sale);
    const pendingDue = getWalkInSalePendingAmount(sale);

    return {
      'क्र.सं (S.No)': index + 1,
      'इनवॉइस नंबर (Invoice #)': sale.invoiceNumber || sale.id,
      'दिनांक (Date & Time)': new Date(sale.date).toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
      }),
      'ग्राहक का नाम (Customer Name)': sale.customerName,
      'मोबाइल नंबर (Phone)': sale.phone || 'N/A',
      'पता (Address)': fullAddress || 'Shop Counter',
      'ग्राहक GSTIN (Customer GSTIN)': sale.customerGstin || '',
      'बाइक मॉडल (Bike Model)': sale.bikeModel || 'N/A',
      'पार्ट्स विवरण (Parts Sold)': sale.items
        .map(
          (i) =>
            `${i.name} (${i.partNumber}${i.hsnCode ? ` / HSN:${i.hsnCode}` : ''}) x${i.quantity} @₹${i.price}`
        )
        .join('; '),
      'कुल मात्रा (Qty Total)': sale.items.reduce((sum, i) => sum + i.quantity, 0),
      'सबटोटल ₹ (Subtotal)': sale.subtotal,
      'छूट ₹ (Discount)': sale.discount,
      'GST प्रकार व % (GST Rate)': formatWalkInGstLabel(sale),
      'GST राशि ₹ (GST Amount)': sale.gstAmount ?? 0,
      'शिपिंग / फिटिंग ₹ (Shipping)': sale.shippingFee ?? 0,
      'कुल बिल राशि ₹ (Grand Total)': sale.total,
      'बिलिंग प्रकार (Prepaid / COD)': billingType,
      'पेमेंट माध्यम (Payment Mode)': sale.paymentMethod,
      'पेमेंट स्थिति (Status)': sale.paymentStatus,
      'प्राप्त राशि ₹ (Collected / Advance)': collected,
      'बाकी राशि ₹ (Balance Due)': pendingDue,
      'कूरियर / डिलीवरी (Courier)': sale.courierName || 'Shop Counter Pickup',
      'नोट्स (Notes)': sale.notes || '',
    };
  });

  const totalSubtotal = sales.reduce((sum, s) => sum + s.subtotal, 0);
  const totalDiscount = sales.reduce((sum, s) => sum + s.discount, 0);
  const totalGst = sales.reduce((sum, s) => sum + (s.gstAmount ?? 0), 0);
  const totalShipping = sales.reduce((sum, s) => sum + (s.shippingFee ?? 0), 0);
  const totalNet = sales.reduce((sum, s) => sum + s.total, 0);
  const totalPaid = sales.reduce((sum, s) => sum + getWalkInSaleCollectedAmount(s), 0);
  const totalPending = sales.reduce((sum, s) => sum + getWalkInSalePendingAmount(s), 0);

  rows.push({
    'क्र.सं (S.No)': '',
    'इनवॉइस नंबर (Invoice #)': 'GRAND TOTAL',
    'दिनांक (Date & Time)': `${sales.length} Walk-In Invoices`,
    'ग्राहक का नाम (Customer Name)': `Collected: ₹${totalPaid.toLocaleString('en-IN')}`,
    'मोबाइल नंबर (Phone)': `Due: ₹${totalPending.toLocaleString('en-IN')}`,
    'पता (Address)': '',
    'ग्राहक GSTIN (Customer GSTIN)': '',
    'बाइक मॉडल (Bike Model)': '',
    'पार्ट्स विवरण (Parts Sold)': '',
    'कुल मात्रा (Qty Total)': sales.reduce(
      (sum, s) => sum + s.items.reduce((iSum, item) => iSum + item.quantity, 0),
      0
    ),
    'सबटोटल ₹ (Subtotal)': totalSubtotal,
    'छूट ₹ (Discount)': totalDiscount,
    'GST प्रकार व % (GST Rate)': '',
    'GST राशि ₹ (GST Amount)': totalGst,
    'शिपिंग / फिटिंग ₹ (Shipping)': totalShipping,
    'कुल बिल राशि ₹ (Grand Total)': totalNet,
    'बिलिंग प्रकार (Prepaid / COD)': '',
    'पेमेंट माध्यम (Payment Mode)': '',
    'पेमेंट स्थिति (Status)': '',
    'प्राप्त राशि ₹ (Collected / Advance)': totalPaid,
    'बाकी राशि ₹ (Balance Due)': totalPending,
    'कूरियर / डिलीवरी (Courier)': '',
    'नोट्स (Notes)': '',
  });

  const worksheet = XLSX.utils.json_to_sheet(rows);
  worksheet['!cols'] = [
    { wch: 10 },
    { wch: 22 },
    { wch: 22 },
    { wch: 24 },
    { wch: 16 },
    { wch: 36 },
    { wch: 18 },
    { wch: 18 },
    { wch: 52 },
    { wch: 14 },
    { wch: 16 },
    { wch: 14 },
    { wch: 20 },
    { wch: 16 },
    { wch: 16 },
    { wch: 18 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
    { wch: 18 },
    { wch: 16 },
    { wch: 22 },
    { wch: 28 },
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, options?.sheetName || 'Walk-In Shop Sales');

  const timestamp = new Date().toISOString().slice(0, 10);
  const fileName =
    options?.fileName || `Sahaj_Capital_WalkIn_Shop_Sales_${timestamp}.xlsx`;
  XLSX.writeFile(workbook, fileName);
  return true;
}

/**
 * Exports a 3-sheet Combined Sales Excel workbook:
 * 1. Total Sales Summary (Website Online vs Walk-In Shop vs Grand Total)
 * 2. Walk-In Shop Sales
 * 3. Website Online Orders
 */
export async function exportCombinedSalesToExcel(
  orders: Order[],
  walkInSales: WalkInSale[],
  options?: ExcelExportOptions
): Promise<boolean> {
  if (executiveExportBlocked) {
    return false;
  }
  if ((!orders || orders.length === 0) && (!walkInSales || walkInSales.length === 0)) {
    return false;
  }
  const XLSX = await loadXlsx();

  const websiteBilledTotal = orders
    .filter((o) => o.orderStatus !== 'cancelled')
    .reduce((sum, o) => sum + o.total, 0);
  const websitePaidCollected = orders.reduce(
    (sum, o) => sum + getWebsiteOrderCollectedAmount(o),
    0
  );
  const websitePendingAmount = Math.max(0, websiteBilledTotal - websitePaidCollected);

  const walkInBilledTotal = walkInSales.reduce((sum, s) => sum + s.total, 0);
  const walkInPaidCollected = walkInSales.reduce(
    (sum, s) => sum + getWalkInSaleCollectedAmount(s),
    0
  );
  const walkInPendingAmount = walkInSales.reduce(
    (sum, s) => sum + getWalkInSalePendingAmount(s),
    0
  );

  const grandTotalCollected = websitePaidCollected + walkInPaidCollected;
  const grandTotalBilled = websiteBilledTotal + walkInBilledTotal;
  const grandTotalPending = websitePendingAmount + walkInPendingAmount;

  const summaryRows = [
    {
      'बिक्री चैनल (Sales Channel)': 'Website Online Orders (वेबसाइट आर्डर)',
      'कुल बिल / आर्डर (Total Count)': orders.length,
      'प्राप्त भुगतान ₹ (Paid / Collected)': websitePaidCollected,
      'बाकी / Pending ₹ (Due / Udhaar)': websitePendingAmount,
      'कुल बिल राशि ₹ (Total Billed Value)': websiteBilledTotal,
      'हिस्सा % (Share of Collected)':
        grandTotalCollected > 0
          ? `${Math.round((websitePaidCollected / grandTotalCollected) * 100)}%`
          : '0%',
    },
    {
      'बिक्री चैनल (Sales Channel)': 'Walk-In Shop Counter (दुकान पर सीधी बिक्री)',
      'कुल बिल / आर्डर (Total Count)': walkInSales.length,
      'प्राप्त भुगतान ₹ (Paid / Collected)': walkInPaidCollected,
      'बाकी / Pending ₹ (Due / Udhaar)': walkInPendingAmount,
      'कुल बिल राशि ₹ (Total Billed Value)': walkInBilledTotal,
      'हिस्सा % (Share of Collected)':
        grandTotalCollected > 0
          ? `${Math.round((walkInPaidCollected / grandTotalCollected) * 100)}%`
          : '0%',
    },
    {
      'बिक्री चैनल (Sales Channel)': 'GRAND TOTAL (Website + Walk-In Combined)',
      'कुल बिल / आर्डर (Total Count)': orders.length + walkInSales.length,
      'प्राप्त भुगतान ₹ (Paid / Collected)': grandTotalCollected,
      'बाकी / Pending ₹ (Due / Udhaar)': grandTotalPending,
      'कुल बिल राशि ₹ (Total Billed Value)': grandTotalBilled,
      'हिस्सा % (Share of Collected)': '100%',
    },
  ];

  const walkInRows =
    walkInSales.length > 0
      ? walkInSales.map((sale, index) => ({
          'क्र.सं (S.No)': index + 1,
          'इनवॉइस नंबर (Invoice #)': sale.invoiceNumber || sale.id,
          'दिनांक (Date)': new Date(sale.date).toLocaleString('en-IN', {
            timeZone: 'Asia/Kolkata',
          }),
          'ग्राहक का नाम (Customer)': sale.customerName,
          'मोबाइल (Phone)': sale.phone || 'N/A',
          'पता (Address)':
            [sale.address, sale.city, sale.state, sale.pincode].filter(Boolean).join(', ') ||
            'Shop Counter',
          'पार्ट्स (Items)': sale.items
            .map((i) => `${i.name} (x${i.quantity} @₹${i.price})`)
            .join('; '),
          'सबटोटल ₹': sale.subtotal,
          'छूट ₹': sale.discount,
          'GST %': formatWalkInGstLabel(sale),
          'GST ₹': sale.gstAmount ?? 0,
          'शिपिंग ₹': sale.shippingFee ?? 0,
          'कुल राशि ₹ (Total)': sale.total,
          'बिलिंग प्रकार': sale.billingType || 'Prepaid',
          'पेमेंट माध्यम': sale.paymentMethod,
          'स्थिति (Status)': sale.paymentStatus,
          'प्राप्त ₹': getWalkInSaleCollectedAmount(sale),
          'बाकी ₹': getWalkInSalePendingAmount(sale),
          'नोट्स (Notes)': sale.notes || '',
        }))
      : [{ Info: 'No Walk-In Shop Sales recorded yet.' }];

  const websiteRows =
    orders.length > 0
      ? orders.map((order, index) => ({
          'क्र.सं (S.No)': index + 1,
          'आर्डर आईडी (Order ID)': order.id,
          'दिनांक (Date)': new Date(order.date).toLocaleString('en-IN', {
            timeZone: 'Asia/Kolkata',
          }),
          'ग्राहक का नाम (Customer)': order.customer?.fullName || 'Customer',
          'मोबाइल (Phone)': order.customer?.phone || '',
          'शहर (City)': order.customer?.city || '',
          'पार्ट्स (Items)':
            order.items?.map((i) => `${i.name} (x${i.quantity})`).join('; ') || '',
          'कुल राशि ₹ (Total)': order.total,
          'प्राप्त राशि ₹ (Collected)': getWebsiteOrderCollectedAmount(order),
          'पेमेंट मोड': order.paymentMode || order.paymentMethod,
          'पेमेंट स्थिति': order.paymentStatus,
          'आर्डर स्थिति': order.orderStatus,
        }))
      : [{ Info: 'No Website Online Orders recorded yet.' }];

  const summarySheet = XLSX.utils.json_to_sheet(summaryRows);
  summarySheet['!cols'] = [
    { wch: 42 },
    { wch: 24 },
    { wch: 28 },
    { wch: 26 },
    { wch: 28 },
    { wch: 24 },
  ];

  const walkInSheet = XLSX.utils.json_to_sheet(walkInRows);
  walkInSheet['!cols'] = [
    { wch: 10 },
    { wch: 22 },
    { wch: 22 },
    { wch: 24 },
    { wch: 16 },
    { wch: 32 },
    { wch: 46 },
    { wch: 14 },
    { wch: 12 },
    { wch: 18 },
    { wch: 12 },
    { wch: 12 },
    { wch: 16 },
    { wch: 14 },
    { wch: 16 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 26 },
  ];

  const websiteSheet = XLSX.utils.json_to_sheet(websiteRows);
  websiteSheet['!cols'] = [
    { wch: 10 },
    { wch: 20 },
    { wch: 22 },
    { wch: 24 },
    { wch: 16 },
    { wch: 18 },
    { wch: 48 },
    { wch: 16 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
    { wch: 16 },
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, summarySheet, 'Total Sales Summary');
  XLSX.utils.book_append_sheet(workbook, walkInSheet, 'Walk-In Shop Sales');
  XLSX.utils.book_append_sheet(workbook, websiteSheet, 'Website Online Orders');

  const timestamp = new Date().toISOString().slice(0, 10);
  const fileName =
    options?.fileName || `Sahaj_Capital_Combined_Sales_Report_${timestamp}.xlsx`;
  XLSX.writeFile(workbook, fileName);
  return true;
}



