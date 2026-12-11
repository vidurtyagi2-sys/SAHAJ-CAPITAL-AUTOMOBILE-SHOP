export type PolicyTab = 'shipping' | 'returns' | 'privacy' | 'terms' | 'contact';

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
    '82, G No-3, KH No 529, Ram Shyam Enclave, Chipiyana Buzurg, Ghaziabad, Uttar Pradesh - 201009',
  supportPhone: '+91 9548984717',
  phoneDigits: '9548984717',
  whatsappDigits: '919548984717',
  primaryEmail: 'sahajcapitalautomobile@zohomail.in',
  supportEmail: 'sahajcapitalautomobileindia@gmail.com',
  website: 'https://vidurtyagi2-sys.github.io/SAHAJ-CAPITAL-AUTOMOBILE-SHOP/',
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
        `Warehouse & Registered Address: ${BUSINESS_DETAILS.registeredAddress}`,
        `Phone / WhatsApp: ${BUSINESS_DETAILS.supportPhone}`,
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
        `Return Warehouse Address: ${BUSINESS_DETAILS.registeredAddress}`,
        `Phone / WhatsApp: ${BUSINESS_DETAILS.supportPhone}`,
        `Primary Email: ${BUSINESS_DETAILS.primaryEmail}`,
        `Secondary / Support Email: ${BUSINESS_DETAILS.supportEmail}`,
      ],
    },
  ],
};

export const PRIVACY_POLICY: PolicyDocument = {
  id: 'privacy',
  shortLabel: 'Privacy Policy',
  hindiLabel: 'गोपनीयता नीति',
  title: 'SAHAJ CAPITAL AUTOMOBILE – PRIVACY POLICY',
  effectiveDate: BUSINESS_DETAILS.effectiveDate,
  companyName: BUSINESS_DETAILS.businessName,
  gstin: BUSINESS_DETAILS.gstin,
  address: BUSINESS_DETAILS.registeredAddress,
  email: BUSINESS_DETAILS.primaryEmail,
  phone: BUSINESS_DETAILS.supportPhone,
  whatsappDigits: BUSINESS_DETAILS.whatsappDigits,
  website: BUSINESS_DETAILS.website,
  introduction:
    'SAHAJ CAPITAL AUTOMOBILE respects your privacy and is committed to protecting the personal data of customers visiting and purchasing from our online store in accordance with the Information Technology Act, 2000 and applicable Indian data protection laws.',
  sections: [
    {
      title: '1. Information We Collect',
      content: [
        'When you browse, sign in, or place an order on SAHAJ CAPITAL AUTOMOBILE, we collect only the details required to fulfill your order and provide fitment support:',
        '• Identity & Contact Details: Full name, mobile/WhatsApp number, and email address.',
        '• Delivery Information: Street address, city, state, 6-digit PIN code, and selected motorcycle model for part compatibility.',
        '• Order & Transaction Records: Ordered spare parts, GST invoice details, payment status, and payment reference IDs (UTR / Razorpay Payment ID).',
        '• Account Preferences: Saved cart, wishlist, and selected motorcycle stored locally or in your authenticated customer profile.',
      ],
    },
    {
      title: '2. Payment Security (Zero Card / UPI PIN Storage)',
      content: [
        'Online payments are processed securely through PCI-DSS compliant payment gateways (such as Razorpay) or directly through your UPI application (Google Pay, PhonePe, Paytm, BHIM).',
        'SAHAJ CAPITAL AUTOMOBILE never collects, views, or stores your debit/credit card numbers, CVV, net-banking passwords, or UPI PINs on our servers.',
      ],
    },
    {
      title: '3. How We Use Your Information',
      content: [
        '• To verify motorcycle part fitment, generate GST tax invoices, and fulfill your orders.',
        '• To share shipping details (name, delivery address, phone number) with our courier & logistics partners (such as Fship, Delhivery, Blue Dart, DTDC) strictly for parcel pickup, transit tracking, and doorstep delivery.',
        '• To send order confirmation, dispatch AWB tracking numbers, and customer support updates via WhatsApp, SMS, or email.',
        '• To process 7-day returns, replacements, refunds, and prevent fraudulent orders.',
      ],
    },
    {
      title: '4. Data Sharing & Third-Party Service Providers',
      content: [
        'We NEVER sell, rent, or trade your personal information to third-party marketers.',
        'Your data is shared strictly on a need-to-know basis with essential operational partners: cloud database & authentication (Google Firebase), payment processing (Razorpay / UPI), logistics & courier delivery (Fship and partner couriers), and legal/tax compliance authorities when required by Indian law.',
      ],
    },
    {
      title: '5. Data Security & Retention',
      content: [
        'All traffic between your browser and our platform is encrypted over HTTPS/TLS, and order records in Google Firebase Firestore are protected by strict role-based security rules.',
        'GST invoice and transaction records are retained as mandated under Indian GST and accounting regulations.',
      ],
    },
    {
      title: '6. Your Rights & Grievance Officer',
      content: [
        'You may request access to, correction of, or deletion of your customer account data (subject to statutory GST billing retention laws) at any time by contacting our Grievance Officer:',
        `Grievance Desk: ${BUSINESS_DETAILS.businessName}`,
        `Address: ${BUSINESS_DETAILS.registeredAddress}`,
        `Primary Email: ${BUSINESS_DETAILS.primaryEmail}`,
        `Secondary / Support Email: ${BUSINESS_DETAILS.supportEmail}`,
        `Phone / WhatsApp: ${BUSINESS_DETAILS.supportPhone}`,
      ],
    },
  ],
};

export const TERMS_AND_CONDITIONS: PolicyDocument = {
  id: 'terms',
  shortLabel: 'Terms & Conditions',
  hindiLabel: 'नियम एवं शर्तें',
  title: 'SAHAJ CAPITAL AUTOMOBILE – TERMS & CONDITIONS',
  effectiveDate: BUSINESS_DETAILS.effectiveDate,
  companyName: BUSINESS_DETAILS.businessName,
  gstin: BUSINESS_DETAILS.gstin,
  address: BUSINESS_DETAILS.registeredAddress,
  email: BUSINESS_DETAILS.primaryEmail,
  phone: BUSINESS_DETAILS.supportPhone,
  whatsappDigits: BUSINESS_DETAILS.whatsappDigits,
  website: BUSINESS_DETAILS.website,
  introduction:
    'These Terms & Conditions govern your access to and purchase of motorcycle spare parts and accessories from SAHAJ CAPITAL AUTOMOBILE (GSTIN: 09BJDPT6746B1Z0). By using our website or placing an order, you agree to these terms.',
  sections: [
    {
      title: '1. Business Identity & Eligibility',
      content: [
        `This online storefront is owned and operated by ${BUSINESS_DETAILS.businessName}, a GST-registered automobile spare parts business located at ${BUSINESS_DETAILS.registeredAddress} (GSTIN: ${BUSINESS_DETAILS.gstin}).`,
        'Orders may be placed by individuals aged 18 years or older, authorized workshops, or business entities capable of entering a legally binding contract under the Indian Contract Act, 1872.',
      ],
    },
    {
      title: '2. Products, Pricing & GST Invoicing',
      content: [
        'All prices listed on our website are in Indian Rupees (INR / ₹) and inclusive of applicable GST unless stated otherwise.',
        'A compliant GST Tax Invoice carrying GSTIN 09BJDPT6746B1Z0 is generated for every confirmed order.',
        'Product images are for illustrative reference; OEM packaging design or minor batch markings may vary slightly from the manufacturer while maintaining identical technical specifications.',
      ],
    },
    {
      title: '3. Vehicle Fitment & Professional Installation',
      content: [
        'Customers are advised to select their exact motorcycle brand and model using our Bike Fitment selector and double-check part numbers before ordering.',
        'Critical safety components (brake pads, disc rotors, clutch plates, chain-sprocket kits, suspension forks, and electrical parts) should be installed by a qualified motorcycle mechanic.',
        'SAHAJ CAPITAL AUTOMOBILE is not liable for damage or injury resulting from improper installation, unauthorized modification, or use on an incompatible vehicle.',
      ],
    },
    {
      title: '4. Order Acceptance, Payments & COD Verification',
      content: [
        'We accept Cash on Delivery (COD), Google Pay / UPI QR, and (when enabled) Razorpay Online Payments (UPI, Cards, NetBanking).',
        'An order is considered accepted once confirmed by our fulfillment desk. We reserve the right to verify high-value COD orders via phone/WhatsApp call before dispatch or cancel orders in case of stock unavailability or pricing errors (with 100% refund for prepaid orders).',
      ],
    },
    {
      title: '5. Shipping, Returns & Refunds',
      content: [
        'All shipments are governed by our Shipping & Delivery Policy (0–2 business days dispatch, 2–7 business days pan-India delivery) and our 7-Day Fitment / Return & Refund Policy.',
      ],
    },
    {
      title: '6. Intellectual Property & Limitation of Liability',
      content: [
        'All motorcycle brand names (Hero, Honda, Bajaj, Royal Enfield, TVS, Yamaha, KTM, Suzuki, etc.) are trademarks of their respective owners and are used strictly to indicate spare part compatibility.',
        'To the maximum extent permitted by Indian law, our total liability for any order claim shall not exceed the actual invoice amount paid by the customer for the specific product.',
      ],
    },
    {
      title: '7. Governing Law & Jurisdiction',
      content: [
        'These Terms & Conditions are governed by the laws of India. Any disputes arising out of orders or use of this storefront shall be subject to the exclusive jurisdiction of the competent courts in Ghaziabad, Uttar Pradesh, India.',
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
        `Registered Office & Dispatch Warehouse: ${BUSINESS_DETAILS.registeredAddress}`,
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

export const ALL_POLICIES: Record<PolicyTab, PolicyDocument> = {
  shipping: SHIPPING_POLICY,
  returns: RETURN_REFUND_POLICY,
  privacy: PRIVACY_POLICY,
  terms: TERMS_AND_CONDITIONS,
  contact: CONTACT_US_POLICY,
};
