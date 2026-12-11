import React, { useState, useEffect } from 'react';
import QRCode from 'qrcode';
import { Copy, Check, Download, ExternalLink, ShieldCheck } from 'lucide-react';

interface GooglePayQrCardProps {
  amount?: number;
  orderId?: string;
  className?: string;
  showActions?: boolean;
}

export const GooglePayQrCard: React.FC<GooglePayQrCardProps> = ({
  amount,
  orderId,
  className = '',
  showActions = true,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedUpi, setCopiedUpi] = useState(false);

  const upiId = '9548984717@okbizaxis';
  const merchantName = 'Sahaj Capital Automobile';
  const phone = '+91 95489 84717';

  // Build standard UPI URL
  // upi://pay?pa=9548984717@okbizaxis&pn=Sahaj%20Capital%20Automobile&cu=INR&am=1299
  const upiUrl = React.useMemo(() => {
    let url = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(merchantName)}&cu=INR`;
    if (amount && amount > 0) {
      url += `&am=${amount.toFixed(2)}`;
    }
    if (orderId) {
      url += `&tn=${encodeURIComponent(`Order ${orderId}`)}`;
    } else {
      url += `&tn=${encodeURIComponent('Motorcycle Spare Parts Payment')}`;
    }
    return url;
  }, [upiId, merchantName, amount, orderId]);

  useEffect(() => {
    let isMounted = true;
    QRCode.toDataURL(upiUrl, {
      margin: 1,
      width: 420,
      color: {
        dark: '#000000',
        light: '#ffffff',
      },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (isMounted) setQrDataUrl(url);
      })
      .catch((err) => {
        console.error('Failed to generate QR code', err);
      });

    return () => {
      isMounted = false;
    };
  }, [upiUrl]);

  const handleCopyUpi = () => {
    navigator.clipboard.writeText(upiId);
    setCopiedUpi(true);
    setTimeout(() => setCopiedUpi(false), 2500);
  };

  const handleDownloadQr = () => {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.download = `Sahaj_Capital_Automobile_GooglePay_QR.png`;
    link.href = qrDataUrl;
    link.click();
  };

  return (
    <div className={`flex flex-col items-center ${className}`}>
      {/* Official Google Pay Card Container */}
      <div
        id="google-pay-official-card"
        className="relative w-full max-w-[340px] sm:max-w-[360px] bg-white rounded-3xl shadow-2xl overflow-hidden border border-slate-200 text-slate-800 transition-all select-none"
        style={{
          boxShadow: '0 20px 40px -15px rgba(0,0,0,0.25), 0 0 0 1px rgba(0,0,0,0.06)'
        }}
      >
        {/* Top 4-Color Google Stripes */}
        <div className="w-full h-2.5 flex">
          <div className="w-1/4 h-full bg-[#4285F4]" /> {/* Blue */}
          <div className="w-1/4 h-full bg-[#34A853]" /> {/* Green */}
          <div className="w-1/4 h-full bg-[#FBBC05]" /> {/* Yellow */}
          <div className="w-1/4 h-full bg-[#EA4335]" /> {/* Red */}
        </div>

        <div className="p-5 sm:p-6 flex flex-col items-center text-center">
          {/* Google Pay Header with Logo */}
          <div className="flex items-center justify-center gap-2 mb-3">
            {/* Google Pay SVG Icon */}
            <svg className="w-7 h-7" viewBox="0 0 48 48" fill="none">
              <path
                d="M44.5 20H24V28.5H35.8C34.7 34.3 29.8 37.5 24 37.5C16.8 37.5 11 31.7 11 24.5C11 17.3 16.8 11.5 24 11.5C27.1 11.5 29.9 12.6 32.1 14.5L38.4 8.2C34.6 4.7 29.6 2.5 24 2.5C11.8 2.5 2 12.3 2 24.5C2 36.7 11.8 46.5 24 46.5C36.2 46.5 45 37.5 45 24.5C45 23 44.8 21.5 44.5 20Z"
                fill="#4285F4"
              />
              <path
                d="M6.3 14.7L13.7 20.1C15.7 15.1 20.5 11.5 26 11.5C29.1 11.5 31.9 12.6 34.1 14.5L40.4 8.2C36.6 4.7 31.6 2.5 26 2.5C17.5 2.5 10.2 7.6 6.3 14.7Z"
                fill="#EA4335"
              />
              <path
                d="M24 46.5C29.5 46.5 34.5 44.5 38.2 41.1L31.3 35.3C29.3 36.7 26.8 37.5 24 37.5C18.3 37.5 13.5 34.3 11.7 29.3L4.2 35C8.1 42 15.4 46.5 24 46.5Z"
                fill="#34A853"
              />
              <path
                d="M44.5 20H24V28.5H35.8C35.2 31.2 33.6 33.6 31.3 35.3L38.2 41.1C42.2 37.4 45 31.5 45 24.5C45 23 44.8 21.5 44.5 20Z"
                fill="#4285F4"
              />
              <path
                d="M4.2 35L11.7 29.3C11.3 27.8 11 26.2 11 24.5C11 22.8 11.3 21.2 11.7 19.7L4.2 14C2.8 17.1 2 20.7 2 24.5C2 28.3 2.8 31.9 4.2 35Z"
                fill="#FBBC05"
              />
            </svg>
            <span className="text-xl sm:text-2xl font-bold tracking-tight text-[#3c4043] font-sans">
              Google Pay
            </span>
          </div>

          {/* Business Name & Phone */}
          <h3 className="text-base sm:text-lg font-bold text-[#202124] leading-snug">
            {merchantName}
          </h3>
          <p className="text-xs sm:text-sm text-[#5f6368] font-medium mt-0.5">
            {phone}
          </p>

          {/* Scan & Pay subtitle */}
          <div className="mt-2.5 mb-2.5">
            <span className="text-xs font-bold text-[#3c4043] tracking-wider uppercase">
              Scan & pay
            </span>
            {amount && amount > 0 && (
              <div className="mt-1 px-3 py-0.5 bg-emerald-50 border border-emerald-200 rounded-full inline-block">
                <span className="text-xs font-bold text-emerald-700">
                  Total Bill: ₹{amount.toLocaleString('en-IN')}
                </span>
              </div>
            )}
          </div>

          {/* The Actual Real Scannable QR Code */}
          <div className="relative p-2.5 bg-white rounded-2xl border-2 border-slate-900 shadow-md">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt="Sahaj Capital Automobile Google Pay QR Code"
                className="w-52 h-52 sm:w-56 sm:h-56 object-contain block mx-auto rounded-lg"
              />
            ) : (
              <div className="w-52 h-52 sm:w-56 sm:h-56 bg-slate-100 animate-pulse flex items-center justify-center text-xs text-slate-500 rounded-lg">
                Loading QR Code...
              </div>
            )}
          </div>

          {/* UPI ID Text */}
          <div className="mt-3.5 flex items-center justify-center gap-1.5 bg-slate-50 border border-slate-200 px-3.5 py-1.5 rounded-xl">
            <span className="text-xs text-slate-500 font-medium">UPI ID:</span>
            <span className="text-xs sm:text-sm font-mono font-bold text-[#202124] tracking-tight">
              {upiId}
            </span>
          </div>

          <div className="mt-2 flex items-center justify-center gap-1.5 text-[10.5px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-lg">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>After payment, enter 12-digit UTR / Ref No. below</span>
          </div>

          {/* BHIM UPI Official Band */}
          <div className="mt-4 pt-3.5 border-t border-slate-200/80 w-full flex flex-col items-center gap-2">
            <div className="flex items-center justify-center gap-3">
              {/* BHIM Logo */}
              <div className="flex items-center gap-1 text-[13px] font-black italic tracking-tighter text-slate-800">
                <span>BHIM</span>
                <span className="inline-block w-2.5 h-2.5 bg-gradient-to-tr from-[#138808] to-[#FF9933] transform rotate-45" />
              </div>
              <span className="text-slate-300 font-light">|</span>
              {/* UPI Logo */}
              <div className="flex items-center text-[13px] font-black tracking-tight text-slate-800">
                <span>UPI</span>
                <span className="inline-flex flex-col ml-0.5">
                  <span className="w-1.5 h-1 bg-[#138808] transform -skew-x-12" />
                  <span className="w-2.5 h-1 bg-[#FF9933] transform -skew-x-12 mt-0.5" />
                </span>
              </div>
            </div>

            {/* Supported App Badges Row matching uploaded photo */}
            <div className="flex items-center justify-center gap-3 sm:gap-4 mt-1">
              {/* GPay */}
              <span className="text-[11px] font-bold text-slate-700 flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-[#4285F4]" /> G Pay
              </span>
              {/* Paytm */}
              <span className="text-[11px] font-bold text-[#00b9f5] flex items-center gap-0.5">
                Paytm
              </span>
              {/* PhonePe */}
              <span className="text-[11px] font-bold text-[#5f259f] flex items-center gap-1">
                <span className="w-3.5 h-3.5 rounded-full bg-[#5f259f] text-white text-[9px] flex items-center justify-center font-bold">
                  पे
                </span>
                PhonePe
              </span>
              {/* Amazon Pay */}
              <span className="text-[11px] font-bold text-[#232f3e] flex items-center">
                pay
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Action Buttons for Easy Customer Experience */}
      {showActions && (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5 w-full max-w-[360px]">
          <button
            type="button"
            onClick={handleCopyUpi}
            className="flex-1 min-w-[130px] px-3.5 py-2.5 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border border-slate-700 shadow-sm transition-all hover:scale-[1.02]"
          >
            {copiedUpi ? (
              <>
                <Check className="w-4 h-4 text-emerald-400" />
                <span className="text-emerald-400">Copied UPI!</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4 text-slate-300" />
                <span>Copy UPI ID</span>
              </>
            )}
          </button>

          {/* Direct Mobile App Intent */}
          <a
            href={upiUrl}
            className="flex-1 min-w-[130px] px-3.5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-md shadow-emerald-600/20 transition-all hover:scale-[1.02]"
          >
            <ExternalLink className="w-4 h-4" />
            <span>Open in App</span>
          </a>

          <button
            type="button"
            onClick={handleDownloadQr}
            className="w-full px-3 py-1.5 bg-slate-900/80 hover:bg-slate-800 text-slate-400 hover:text-white rounded-lg text-[11px] font-medium flex items-center justify-center gap-1 border border-slate-800 transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-amber-400" />
            <span>Download Official QR Code (डाउनलोड करें)</span>
          </button>
        </div>
      )}
    </div>
  );
};
