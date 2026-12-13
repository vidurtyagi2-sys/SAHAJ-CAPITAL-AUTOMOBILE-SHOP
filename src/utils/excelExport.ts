import * as XLSX from 'xlsx';
import { SparePart, Order } from '../types';

export interface ExcelExportOptions {
  fileName?: string;
  sheetName?: string;
}

/**
 * Exports spare parts list to a formatted Excel (.xlsx) file
 */
export function exportPartsToExcel(parts: SparePart[], options?: ExcelExportOptions) {
  if (!parts || parts.length === 0) {
    alert('डाउनलोड करने के लिए कोई पार्ट उपलब्ध नहीं है (No parts to export)');
    return;
  }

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
export function exportOrdersToExcel(orders: Order[], options?: ExcelExportOptions) {
  if (!orders || orders.length === 0) {
    alert('डाउनलोड करने के लिए कोई आर्डर नहीं है (No orders to export)');
    return;
  }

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
export function exportCodReportToExcel(orders: Order[], options?: ExcelExportOptions) {
  const codOrders = orders.filter(
    (o) =>
      o.paymentMethod === 'Partial COD' ||
      o.paymentMode === 'Partial COD' ||
      o.paymentMethod === 'cod'
  );
  if (codOrders.length === 0) return;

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

