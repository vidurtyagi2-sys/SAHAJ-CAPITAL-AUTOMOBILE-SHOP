export type PolicyTab = 'shipping' | 'returns' | 'privacy' | 'contact';

export interface PolicySection {
  title: string;
  content: string[];
}

export interface PolicyDocument {
  id: PolicyTab;
  shortLabel: string;
  hindiLabel: string;
  title: string;
  effectiveDate: string;
  companyName: string;
  gstin: string;
  address: string;
  email: string;
  phone: string;
  whatsappDigits: string;
  website: string;
  introduction: string;
  sections: PolicySection[];
}

export const BUSINESS_DETAILS = {
  businessName: 'SAHAJ CAPITAL AUTOMOBILE',
  gstin: '09BJDPT6746B1Z0',
  registeredAddress:
    '82, Gali No. 3, Khasra No. 529, Ram Shyam Enclave, Chipiyana Buzurg, Ghaziabad, Uttar Pradesh 201009',
  warehouseAddress:
    'Flat No. C-605, Tower C, Gardenia Square, Crossings Republik, Ghaziabad, Uttar Pradesh 201016',
  rtoAddress:
    'Flat No. C-605, Tower C, Gardenia Square, Crossings Republik, Ghaziabad, Uttar Pradesh 201016',
  pickupPincode: '201016',
  supportPhone: '+91 95489 84717',
  localPhone: '095489 84717',
  phoneDigits: '9548984717',
  whatsappDigits: '919548984717',
  primaryEmail: 'sahajcapitalautomobile@zohomail.in',
  supportEmail: 'sahajcapitalautomobileindia@gmail.com',
  website: 'https://sahajcapitalautomobile.com/',
  businessHours: 'Monday to Saturday, 9:30 AM – 7:30 PM IST (Closed on Sundays & Public Holidays)',
  effectiveDate: '18 October 2026',
} as const;

export const SHIPPING_POLICY: PolicyDocument = {
  id: 'shipping',
  shortLabel: 'Shipping & Delivery',
  hindiLabel: 'शिपिंग नीति',
  title: 'SAHAJ CAPITAL AUTOMOBILE – SHIPPING & DELIVERY POLICY',
  effectiveDate: BUSINESS_DETAILS.effectiveDate,
  companyName: BUSINESS_DETAILS.businessName,
  gstin: BUSINESS_DETAILS.gstin,
  address: BUSINESS_DETAILS.registeredAddress,
  email: BUSINESS_DETAILS.primaryEmail,
  phone: BUSINESS_DETAILS.supportPhone,
  whatsappDigits: BUSINESS_DETAILS.whatsappDigits,
  website: BUSINESS_DETAILS.website,
  introduction:
    'SAHAJ CAPITAL AUTOMOBILE (GSTIN: 09BJDPT6746B1Z0) dispatches genuine two-wheeler and automobile spare parts from our Ghaziabad, Uttar Pradesh warehouse to riders, mechanics, and workshops across India via verified courier partners.',
  sections: [
    {
      title: '1. Order Processing & Dispatch Timeline (0–2 Business Days)',
      content: [
        'All confirmed Prepaid and Cash on Delivery (COD) orders are inspected, securely packed in impact-resistant packaging, and dispatched within 0–2 business days (excluding Sundays and gazetted public holidays).',
        'Orders placed before 2:00 PM IST on working days are typically handed over to our courier partner on the same day or next business day.',
        'For special-order, heavy engine kits, or workshop bulk orders requiring extra verification, customers are notified via WhatsApp or email before dispatch.',
      ],
    },
    {
      title: '2. Pan-India Delivery Timeline (2–7 Business Days)',
      content: [
        'Standard pan-India delivery takes 2–7 business days from the date of dispatch via trusted courier partners (including Fship, Delhivery, Blue Dart, DTDC, and Xpressbees):',
        '• Delhi-NCR & Ghaziabad Local: 1–3 business days.',
        '• Metro Cities & North India: 2–5 business days.',
        '• Rest of India (West, Central, East & South India): 3–6 business days.',
        '• North-East, Jammu & Kashmir, Himachal, and Remote/ODA PIN codes: 5–7 business days (or slightly longer depending on courier connectivity).',
        'Once dispatched, a live Air Waybill (AWB) tracking number is shared via WhatsApp, Email, and the "Track Order" portal on our website.',
      ],
    },
    {
      title: '3. Shipping Charges & Free Delivery',
      content: [
        'Applicable shipping charges are calculated transparently by delivery pincode and displayed clearly at checkout prior to payment or COD confirmation.',
        'Orders above our free-shipping threshold qualify for free standard delivery across eligible Indian pincodes.',
        'No hidden packaging or handling fees are charged after order confirmation.',
      ],
    },
    {
      title: '4. Order Cancellation Before Dispatch',
      content: [
        `Customers may cancel their order free of charge at any time before it is dispatched from our Ghaziabad warehouse by contacting Support on ${BUSINESS_DETAILS.supportPhone} or emailing ${BUSINESS_DETAILS.primaryEmail} / ${BUSINESS_DETAILS.supportEmail} with their Order ID.`,
        'For cancelled Prepaid orders, 100% of the paid amount is refunded to the original payment method within 5–7 business days.',
        'Once an order has been dispatched and handed over to the courier partner, cancellation cannot be guaranteed; however, customers remain covered under our 7-Day Fitment / Return & Refund Policy upon delivery.',
      ],
    },
    {
      title: '5. Damaged, Tampered, or Incorrect Deliveries',
      content: [
        'Please inspect the outer parcel seal at the time of delivery. If the package appears damaged, tampered, wrong, or missing an item, contact us within 48 hours of delivery with clear photographs or a short unboxing video.',
        'Verified transit damage or wrong-item deliveries are replaced or refunded at zero extra shipping cost to the customer.',
      ],
    },
    {
      title: '6. Address Accuracy & Failed Delivery Attempts',
      content: [
        'Customers are responsible for providing a complete shipping address, landmark, valid 6-digit PIN code, and reachable mobile number.',
        'Courier partners typically make up to 3 delivery attempts. If a shipment is returned to origin (RTO) due to an incorrect address, unreachable phone number, or refusal of a confirmed parcel, reshipment charges may apply.',
      ],
    },
    {
      title: '7. Warehouse & Shipping Support Desk',
      content: [
        `Business Name: ${BUSINESS_DETAILS.businessName}`,
        `GSTIN: ${BUSINESS_DETAILS.gstin}`,
        `Registered GST Billing Address: ${BUSINESS_DETAILS.registeredAddress}`,
        `Warehouse / Pickup & RTO Address: ${BUSINESS_DETAILS.warehouseAddress} (PIN: ${BUSINESS_DETAILS.pickupPincode})`,
        `Phone / WhatsApp: ${BUSINESS_DETAILS.supportPhone} (${BUSINESS_DETAILS.localPhone})`,
        `Primary Email: ${BUSINESS_DETAILS.primaryEmail}`,
        `Secondary / Support Email: ${BUSINESS_DETAILS.supportEmail}`,
      ],
    },
  ],
};

export const RETURN_REFUND_POLICY: PolicyDocument = {
  id: 'returns',
  shortLabel: '7-Day Return & Refund',
  hindiLabel: 'वापसी व रिफंड नीति',
  title: 'SAHAJ CAPITAL AUTOMOBILE – 7-DAY FITMENT, RETURN & REFUND POLICY',
  effectiveDate: BUSINESS_DETAILS.effectiveDate,
  companyName: BUSINESS_DETAILS.businessName,
  gstin: BUSINESS_DETAILS.gstin,
  address: BUSINESS_DETAILS.registeredAddress,
  email: BUSINESS_DETAILS.primaryEmail,
  phone: BUSINESS_DETAILS.supportPhone,
  whatsappDigits: BUSINESS_DETAILS.whatsappDigits,
  website: BUSINESS_DETAILS.website,
  introduction:
    'At SAHAJ CAPITAL AUTOMOBILE, every order is backed by our 7-Day Fitment Guarantee and transparent Return, Replacement & Refund Policy so you can shop genuine motorcycle spare parts with complete confidence.',
  sections: [
    {
      title: '1. 7-Day Fitment, Return & Replacement Guarantee',
      content: [
        'Customers may raise a return, replacement, or refund request within 7 calendar days from the date of delivery for any of the following reasons:',
        '• Fitment mismatch with the motorcycle model listed on the product page.',
        '• Wrong spare part or incorrect variant delivered.',
        '• Physical damage incurred during courier transit (recommended to report within 48 hours of delivery with photos/unboxing video).',
        '• Manufacturing defect discovered upon inspection.',
        '• Incomplete order or missing component inside the box.',
      ],
    },
    {
      title: '2. Return & Replacement Eligibility Conditions',
      content: [
        'To qualify for a smooth 7-day return or replacement:',
        '• The spare part must be unused, unmounted, and uninstalled.',
        '• Original OEM / brand packaging, MRP tags, barcodes, invoice copy, and all included accessories/hardware must remain intact.',
        '• The item must not show grease stains, bolt marks, scratches, or physical damage caused during attempted installation.',
        '• Please share your Order ID along with clear photos/video of the item and packaging.',
      ],
    },
    {
      title: '3. Non-Returnable Items (Unless Defective or Wrongly Delivered)',
      content: [
        'Subject to applicable Indian consumer protection laws, the following items are not eligible for change-of-mind returns once opened or installed:',
        '• Electrical & electronic components (CDI units, RR rectifiers, wiring harnesses, relays, sensors, batteries) once connected or installed.',
        '• Opened engine oils, brake fluids, chain lubes, and chemical consumables with broken factory seals.',
        '• Parts that have been installed, modified, painted, or damaged due to improper mechanic fitment.',
        '• Custom-ordered or specially sourced parts confirmed specifically for a customer.',
        'Note: If any of the above arrives defective, damaged in transit, or does not match what you ordered, we will arrange a free replacement or full refund.',
      ],
    },
    {
      title: '4. How to Initiate a 7-Day Return or Replacement',
      content: [
        `1. Contact our Support Desk within 7 days of delivery via WhatsApp/Phone at ${BUSINESS_DETAILS.supportPhone} or email ${BUSINESS_DETAILS.primaryEmail} / ${BUSINESS_DETAILS.supportEmail} with your Order ID.`,
        '2. Share clear photographs (or short unboxing video) showing the product, part number label, and packaging.',
        '3. Our team verifies the claim within 24 business hours and schedules a reverse courier pickup via our courier partner (or shares authorized return instructions if reverse pickup is unavailable for your PIN code).',
        '4. Once the returned part reaches our Ghaziabad warehouse and passes quality inspection (1–2 business days), your replacement is dispatched or refund is triggered immediately.',
      ],
    },
    {
      title: '5. Return Shipping Cost Policy',
      content: [
        '• Wrong item, transit damage, manufacturing defect, or listing fitment error: 100% FREE reverse pickup and zero return shipping cost to the customer.',
        '• Customer-ordered wrong bike model / change of mind (unused & sealed): Reverse courier pickup or return shipping charges may be deducted/borne by the customer.',
      ],
    },
    {
      title: '6. Refund Processing Timeline (5–7 Business Days)',
      content: [
        'Once your return passes quality inspection at our warehouse (or upon pre-dispatch cancellation), refunds are initiated within 2 business days and credited within 5–7 business days:',
        '• Prepaid Orders (Razorpay / UPI / Cards / NetBanking): Refunded directly to the original payment source.',
        '• Cash on Delivery (COD) Orders: Refunded via IMPS/NEFT bank transfer or verified UPI ID provided by the customer.',
        '• Replacement Orders: Dispatched within 0–2 business days of return approval/receipt, subject to stock availability; if out of stock, a 100% refund is issued.',
      ],
    },
    {
      title: '7. Return & Grievance Support Desk',
      content: [
        `Business Name: ${BUSINESS_DETAILS.businessName}`,
        `GSTIN: ${BUSINESS_DETAILS.gstin}`,
        `Return / RTO Warehouse Address: ${BUSINESS_DETAILS.rtoAddress} (PIN: ${BUSINESS_DETAILS.pickupPincode})`,
        `Registered GST Billing Address: ${BUSINESS_DETAILS.registeredAddress}`,
        `Phone / WhatsApp: ${BUSINESS_DETAILS.supportPhone} (${BUSINESS_DETAILS.localPhone})`,
        `Primary Email: ${BUSINESS_DETAILS.primaryEmail}`,
        `Secondary / Support Email: ${BUSINESS_DETAILS.supportEmail}`,
      ],
    },
  ],
};

export const CONTACT_US_POLICY: PolicyDocument = {
  id: 'contact',
  shortLabel: 'Contact Us',
  hindiLabel: 'संपर्क करें',
  title: 'SAHAJ CAPITAL AUTOMOBILE – CONTACT US & BUSINESS VERIFICATION',
  effectiveDate: BUSINESS_DETAILS.effectiveDate,
  companyName: BUSINESS_DETAILS.businessName,
  gstin: BUSINESS_DETAILS.gstin,
  address: BUSINESS_DETAILS.registeredAddress,
  email: BUSINESS_DETAILS.primaryEmail,
  phone: BUSINESS_DETAILS.supportPhone,
  whatsappDigits: BUSINESS_DETAILS.whatsappDigits,
  website: BUSINESS_DETAILS.website,
  introduction:
    'Need help verifying bike spare part fitment, tracking a shipment, requesting a 7-day replacement, or placing a bulk mechanic/workshop order? Reach our verified Ghaziabad support desk directly.',
  sections: [
    {
      title: '1. Official Business & GST Registration Details',
      content: [
        `Legal Business Name: ${BUSINESS_DETAILS.businessName}`,
        `GSTIN: ${BUSINESS_DETAILS.gstin}`,
        `Registered GST Billing Address: ${BUSINESS_DETAILS.registeredAddress}`,
        `Warehouse / Pickup & RTO Address: ${BUSINESS_DETAILS.warehouseAddress} (PIN: ${BUSINESS_DETAILS.pickupPincode})`,
      ],
    },
    {
      title: '2. Customer Care, WhatsApp Fitment & Order Support',
      content: [
        `Phone / WhatsApp: ${BUSINESS_DETAILS.supportPhone}`,
        `Primary Business Email: ${BUSINESS_DETAILS.primaryEmail}`,
        `Secondary / Support Email: ${BUSINESS_DETAILS.supportEmail}`,
        `Working Hours: ${BUSINESS_DETAILS.businessHours}`,
        `Share a photo of your old spare part or bike RC model on WhatsApp (${BUSINESS_DETAILS.supportPhone}) for instant compatibility confirmation before ordering.`,
      ],
    },
    {
      title: '3. Grievance Redressal & Response SLA',
      content: [
        `All customer inquiries, cancellation requests, and 7-day return/refund tickets sent to ${BUSINESS_DETAILS.primaryEmail}, ${BUSINESS_DETAILS.supportEmail}, or ${BUSINESS_DETAILS.supportPhone} are acknowledged within 24 business hours and resolved within 3–7 business days.`,
        'Please mention your Order ID (e.g., SCA-ORD-XXXX) and registered mobile number for priority resolution.',
      ],
    },
  ],
};

export const PRIVACY_POLICY: PolicyDocument = {
  id: 'privacy',
  shortLabel: 'Privacy Policy',
  hindiLabel: 'गोपनीयता नीति',
  title: 'SAHAJ CAPITAL AUTOMOBILE – PRIVACY & DATA PROTECTION POLICY',
  effectiveDate: BUSINESS_DETAILS.effectiveDate,
  companyName: BUSINESS_DETAILS.businessName,
  gstin: BUSINESS_DETAILS.gstin,
  address: BUSINESS_DETAILS.registeredAddress,
  email: BUSINESS_DETAILS.primaryEmail,
  phone: BUSINESS_DETAILS.supportPhone,
  whatsappDigits: BUSINESS_DETAILS.whatsappDigits,
  website: BUSINESS_DETAILS.website,
  introduction:
    'SAHAJ CAPITAL AUTOMOBILE respects your privacy and safeguards the personal and order information you share when shopping for genuine motorcycle and scooter spare parts on sahajcapitalautomobile.com.',
  sections: [
    {
      title: '1. Information We Collect',
      content: [
        'When you place an order, create a customer account, or request fitment assistance, we collect only the details required to fulfill your order: your full name, mobile/WhatsApp number, email address, delivery address with 6-digit PIN code, and optional motorcycle model or GSTIN.',
        'We do not store your credit/debit card numbers, CVV, UPI PIN, or net-banking passwords on our servers.',
      ],
    },
    {
      title: '2. Payment Security (Razorpay PCI-DSS Compliance)',
      content: [
        'All online UPI, Debit/Credit Card, NetBanking, and Wallet transactions are processed securely through Razorpay’s encrypted, PCI-DSS compliant checkout gateway.',
        'Only your order reference and Razorpay Payment ID are recorded alongside your order for billing, GST invoicing, tracking, and refund verification.',
      ],
    },
    {
      title: '3. How We Use Your Information',
      content: [
        '• To verify spare part compatibility, pack your order accurately, and generate official GST tax invoices.',
        '• To share dispatch, courier AWB tracking, and delivery updates via Email, SMS, and WhatsApp.',
        '• To process 7-day fitment returns, replacements, or refunds promptly.',
        'We never sell, rent, or trade customer contact lists to third-party telemarketers.',
      ],
    },
    {
      title: '4. Data Access, Corrections & Privacy Contact',
      content: [
        `You may request correction or deletion of your customer account details anytime by emailing ${BUSINESS_DETAILS.primaryEmail} or contacting ${BUSINESS_DETAILS.supportPhone} from your registered mobile number.`,
        `Data Controller: ${BUSINESS_DETAILS.businessName} (GSTIN: ${BUSINESS_DETAILS.gstin}), ${BUSINESS_DETAILS.registeredAddress}.`,
      ],
    },
  ],
};

export const ALL_POLICIES: Record<PolicyTab, PolicyDocument> = {
  shipping: SHIPPING_POLICY,
  returns: RETURN_REFUND_POLICY,
  privacy: PRIVACY_POLICY,
  contact: CONTACT_US_POLICY,
};
