import React, { useState, useEffect } from 'react';
import { useStore } from '../context/StoreContext';
import { Order } from '../types';
import { API_BASE } from '../utils/apiBase';
import {
  normalizeImageUrl,
  getWatermarkedImageUrl,
  handleImageErrorFallback,
  DEFAULT_PART_IMAGE,
} from '../utils/imageUrl';
import { BrandLogo } from './BrandLogo';
import {
  X,
  Package,
  CheckCircle2,
  Truck,
  Printer,
  Copy,
  Check,
  Phone,
  User,
  Bike,
  LogOut,
  ShoppingBag,
  ExternalLink,
  Loader2
} from 'lucide-react';

interface CustomerPortalModalProps {
  isOpen: boolean;
  onClose: () => void;
  onViewInvoice: (order: Order) => void;
}

export const CustomerPortalModal: React.FC<CustomerPortalModalProps> = ({
  isOpen,
  onClose,
  onViewInvoice,
}) => {
  const { currentUser, logoutCustomer, orders, settings, ordersCloudReady, firebaseState } = useStore();
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [serverOrders, setServerOrders] = useState<Order[]>([]);
  const [serverLoading, setServerLoading] = useState(false);
  const [emailVerifiedOnServer, setEmailVerifiedOnServer] = useState<boolean | null>(null);

  useEffect(() => {
    if (!isOpen || !firebaseState.user) {
      setServerOrders([]);
      setServerLoading(false);
      setEmailVerifiedOnServer(null);
      return;
    }

    let cancelled = false;
    const loadVerifiedCustomerOrders = async () => {
      setServerLoading(true);
      try {
        const idToken = await firebaseState.user!.getIdToken();
        const resp = await fetch(`${API_BASE}/api/customer/my-orders`, {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${idToken}`,
            Accept: 'application/json',
          },
        });
        if (!resp.ok || cancelled) return;
        const data = (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          orders?: Order[];
          emailVerified?: boolean;
        };
        if (cancelled || !data.ok) return;
        setServerOrders(Array.isArray(data.orders) ? data.orders : []);
        if (typeof data.emailVerified === 'boolean') {
          setEmailVerifiedOnServer(data.emailVerified);
        }
      } catch {
        // Keep displaying live Firestore orders cleanly if backend is waking up
      } finally {
        if (!cancelled) setServerLoading(false);
      }
    };

    void loadVerifiedCustomerOrders();
    return () => {
      cancelled = true;
    };
  }, [isOpen, firebaseState.user]);

  if (!isOpen || !currentUser) return null;
  const isSyncingOrders = Boolean(firebaseState.user) && (!ordersCloudReady || serverLoading) && serverOrders.length === 0 && orders.length === 0;

  // Merge live client/Firestore orders with verified server orders (includes older, guest & webhook orders)
  const mergedById = new Map<string, Order>();
  const localMatching = orders.filter(
    (o) =>
      o.isDeleted !== true &&
      (o.customerId === currentUser.id ||
        (currentUser.phone && o.customer.phone === currentUser.phone) ||
        (currentUser.email && o.customer.email.toLowerCase() === currentUser.email.toLowerCase()))
  );
  for (const o of localMatching) {
    mergedById.set(o.id, o);
  }
  for (const so of serverOrders) {
    if (so.isDeleted === true) continue;
    const existing = mergedById.get(so.id);
    // Prefer live Firestore record if present; otherwise add server-verified older/guest order
    if (!existing) {
      mergedById.set(so.id, so);
    }
  }
  const matchingOrders = Array.from(mergedById.values());
  const nonRzpIds = new Set(
    matchingOrders.filter((o) => !o.id.endsWith('-RZP')).map((o) => o.id)
  );
  const myOrders = matchingOrders
    .filter((o) => {
      if (o.id.endsWith('-RZP') && nonRzpIds.has(o.id.replace(/-RZP$/, ''))) return false;
      return true;
    })
    .sort((a, b) => (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0));

  const handleCopyTracking = (tracking: string) => {
    navigator.clipboard.writeText(tracking);
    setCopiedId(tracking);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-5">
      <div className="relative w-full max-w-3xl bg-white border border-slate-200 rounded-xl sm:rounded-2xl shadow-2xl overflow-hidden my-auto flex flex-col max-h-[92dvh] sm:max-h-[90vh]">
        {/* Top Header */}
        <div className="p-3.5 sm:p-5 border-b border-slate-200 bg-slate-50 flex items-start sm:items-center justify-between gap-2 sm:gap-3 shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
            <div className="hidden sm:block shrink-0">
              <BrandLogo size="sm" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900 flex flex-wrap items-center gap-1.5 sm:gap-2 leading-tight">
                <span className="truncate">My Account &amp; Tracking</span>
                <span className="text-[9px] sm:text-[10px] bg-red-100 text-red-700 font-bold px-1.5 sm:px-2 py-0.5 rounded border border-red-200 shrink-0">
                  MY ACCOUNT
                </span>
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5 truncate">
                Logged in as:{' '}
                <strong className="text-slate-800 font-mono">
                  {currentUser.email || currentUser.phone || currentUser.name}
                </strong>
                {currentUser.name && currentUser.email ? ` (${currentUser.name})` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                logoutCustomer();
                onClose();
              }}
              className="px-2 sm:px-2.5 py-1.5 sm:py-1 text-[11px] sm:text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50 rounded-lg border border-rose-200 flex items-center gap-1 transition-colors font-semibold whitespace-nowrap shrink-0"
              title="Logout from this account"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span>Logout</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close My Account"
              className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 rounded-lg transition-colors shrink-0 flex items-center justify-center"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Customer Profile Quick Bar */}
        <div className="px-3.5 sm:px-5 py-2.5 sm:py-3 bg-slate-50/70 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-1.5 sm:gap-2 text-xs text-slate-600 shrink-0 font-medium">
          <div className="flex items-center gap-2 min-w-0">
            <User className="w-4 h-4 text-red-600 shrink-0" />
            <span className="truncate">
              {currentUser.email ? (
                <>Email: <strong className="text-slate-900 font-mono">{currentUser.email}</strong></>
              ) : (
                <>Guest: <strong className="text-slate-900">{currentUser.name}</strong></>
              )}
            </span>
          </div>
          <div className="flex items-center gap-2 min-w-0">
            <Phone className="w-4 h-4 text-red-600 shrink-0" />
            <span className="truncate">Mobile: <strong className="text-slate-900 font-mono">{currentUser.phone || 'Not added'}</strong></span>
          </div>
          <div className="flex items-center gap-2 min-w-0">
            <Bike className="w-4 h-4 text-red-600 shrink-0" />
            <span className="truncate">Bike: <strong className="text-slate-900">{currentUser.bikeModel || 'Motorcycle'}</strong></span>
          </div>
        </div>

        {/* Orders & Status Tracking Body */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-6 space-y-4 sm:space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
              <Package className="w-4 h-4 text-red-600 shrink-0" />
              <span>
                Your Bookings &amp; Shipment Status ({isSyncingOrders ? '...' : myOrders.length})
              </span>
            </h3>
            <span className="text-[11px] sm:text-xs text-slate-500 font-medium">All milestones update in real-time</span>
          </div>

          {emailVerifiedOnServer === false && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-[11px] sm:text-xs text-amber-900">
              Please verify your email address to automatically link older guest or server-created orders placed with that email. You can also track any order anytime using Order ID + mobile number in Track Order.
            </div>
          )}

          {isSyncingOrders ? (
            <div className="py-12 text-center bg-slate-50 rounded-xl border border-slate-200 p-6 space-y-2">
              <Loader2 className="w-7 h-7 text-red-600 mx-auto animate-spin" />
              <p className="text-xs font-semibold text-slate-600">
                Syncing your latest bookings from cloud...
              </p>
            </div>
          ) : myOrders.length === 0 ? (
            <div className="py-12 text-center bg-slate-50 rounded-xl border border-slate-200 p-6 space-y-3">
              <ShoppingBag className="w-10 h-10 text-slate-400 mx-auto" />
              <h4 className="text-sm font-bold text-slate-900">No Orders Placed Yet</h4>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                You haven't booked any bike spare parts yet. Explore our genuine parts catalog and place your order.
              </p>
              <button
                onClick={onClose}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-xl transition-colors shadow-sm"
              >
                Browse Motorcycle Spare Parts
              </button>
            </div>
          ) : (
            myOrders.map(order => {
              const statusStep =
                order.orderStatus === 'delivered' ? 4 :
                order.orderStatus === 'shipped' ? 3 :
                order.orderStatus === 'packed' ? 2 : 1;

              return (
                <div
                  key={order.id}
                  className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs space-y-3.5 sm:space-y-4 p-3.5 sm:p-5 hover:border-red-200 transition-colors"
                >
                  {/* Order Top Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 border-b border-slate-200 pb-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="text-red-700 font-mono font-black text-sm">{order.id}</span>
                        <span className="text-xs text-slate-400">·</span>
                        <span className="text-xs text-slate-500">
                          {new Date(order.date).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit'
                          })}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-0.5 break-words">
                        Delivering to: {order.customer.street}, {order.customer.city} ({order.customer.pincode})
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full uppercase ${
                        order.paymentStatus?.toLowerCase() === 'paid'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}>
                        {order.paymentStatus} ({order.paymentMethod})
                      </span>

                      <button
                        onClick={() => onViewInvoice(order)}
                        className="px-2.5 py-1 text-xs bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg border border-slate-300 flex items-center gap-1 transition-colors font-medium"
                        title="Download / Print Invoice"
                      >
                        <Printer className="w-3.5 h-3.5 text-slate-500" />
                        <span className="hidden sm:inline">Tax Invoice</span>
                      </button>
                    </div>
                  </div>

                  {/* Real-time Order Tracking Status Stepper */}
                  <div className="bg-slate-50 p-3 sm:p-4 rounded-xl border border-slate-200 space-y-3">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block">
                      Live Delivery Milestone Progress:
                    </span>

                    {/* Progress Bar */}
                    <div className="relative flex items-center justify-between">
                      <div className="absolute left-0 top-1/2 -translate-y-1/2 h-1 bg-slate-200 w-full z-0" />
                      <div
                        className="absolute left-0 top-1/2 -translate-y-1/2 h-1 bg-red-600 transition-all duration-500 z-0"
                        style={{
                          width: `${((statusStep - 1) / 3) * 100}%`
                        }}
                      />

                      {/* Milestone 1: Confirmed */}
                      <div className="relative z-10 flex flex-col items-center">
                        <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
                          statusStep >= 1 ? 'bg-red-600 text-white shadow-xs' : 'bg-slate-200 text-slate-500'
                        }`}>
                          <Check className="w-3.5 h-3.5 stroke-[3]" />
                        </div>
                        <span className="text-[10px] font-bold text-slate-800 mt-1">Booked</span>
                      </div>

                      {/* Milestone 2: Packed */}
                      <div className="relative z-10 flex flex-col items-center">
                        <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
                          statusStep >= 2 ? 'bg-red-600 text-white shadow-xs' : 'bg-slate-200 text-slate-500'
                        }`}>
                          {statusStep >= 2 ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : '2'}
                        </div>
                        <span className="text-[10px] font-bold text-slate-800 mt-1">Packed</span>
                      </div>

                      {/* Milestone 3: Shipped */}
                      <div className="relative z-10 flex flex-col items-center">
                        <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
                          statusStep >= 3 ? 'bg-red-600 text-white shadow-xs' : 'bg-slate-200 text-slate-500'
                        }`}>
                          {statusStep >= 3 ? <Truck className="w-3.5 h-3.5" /> : '3'}
                        </div>
                        <span className="text-[10px] font-bold text-slate-800 mt-1">Dispatched</span>
                      </div>

                      {/* Milestone 4: Delivered */}
                      <div className="relative z-10 flex flex-col items-center">
                        <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
                          statusStep >= 4 ? 'bg-emerald-600 text-white shadow-xs' : 'bg-slate-200 text-slate-500'
                        }`}>
                          {statusStep >= 4 ? <CheckCircle2 className="w-4 h-4" /> : '4'}
                        </div>
                        <span className="text-[10px] font-bold text-slate-800 mt-1">Delivered</span>
                      </div>
                    </div>

                    {/* Milestone details breakdown */}
                    <div className="pt-2 text-xs divide-y divide-slate-200">
                      {order.statusHistory && order.statusHistory.length > 0 ? (
                        order.statusHistory.map((step, idx) => (
                          <div key={idx} className="py-2 flex items-start justify-between gap-2 sm:gap-3">
                            <div className="flex items-start gap-2 min-w-0">
                              <span className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${step.done ? 'bg-emerald-600' : 'bg-slate-400'}`} />
                              <div className="min-w-0">
                                <p className={`font-bold ${step.done ? 'text-slate-900' : 'text-slate-500'}`}>
                                  {step.title}
                                </p>
                                <p className="text-[11px] text-slate-600 break-words">{step.description}</p>
                              </div>
                            </div>
                            <span className="text-[10px] sm:text-[11px] text-slate-500 whitespace-nowrap font-mono font-medium shrink-0">
                              {step.timestamp}
                            </span>
                          </div>
                        ))
                      ) : (
                        <div className="py-1 text-slate-600 text-xs">
                          Current status: <strong className="text-slate-900 capitalize">{order.orderStatus}</strong>
                        </div>
                      )}
                    </div>

                    {/* Courier Waybill info if shipped */}
                    {order.trackingNumber && (
                      <div className="p-3 bg-red-50 border border-red-200 rounded-lg flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div>
                          <span className="text-slate-600">Courier Partner: <strong className="text-slate-900 font-bold">{order.courierName || 'Delhivery Surface'}</strong></span>
                          <p className="text-red-700 font-mono font-bold mt-0.5">
                            Waybill / Docket: {order.trackingNumber}
                          </p>
                        </div>
                        <button
                          onClick={() => handleCopyTracking(order.trackingNumber!)}
                          className="px-2.5 py-1 bg-white hover:bg-slate-50 text-slate-700 text-xs rounded border border-slate-300 flex items-center gap-1 transition-colors font-medium shadow-2xs"
                        >
                          {copiedId === order.trackingNumber ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-slate-500" />}
                          <span>{copiedId === order.trackingNumber ? 'Copied' : 'Copy Tracking'}</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Ordered Parts List */}
                  <div className="space-y-2">
                    <span className="text-xs font-bold text-slate-800 block">Parts In This Shipment:</span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {order.items.map((item, idx) => (
                        <div
                          key={idx}
                          className="flex items-center gap-3 p-2.5 bg-slate-50 rounded-lg border border-slate-200"
                        >
                          <img
                            src={getWatermarkedImageUrl(
                              normalizeImageUrl(item.imageUrl) || DEFAULT_PART_IMAGE
                            )}
                            alt={item.name}
                            loading="lazy"
                            decoding="async"
                            draggable={false}
                            onError={(e) => handleImageErrorFallback(e, item.imageUrl)}
                            className="w-10 h-10 object-contain rounded bg-white p-1 shrink-0 border border-slate-200 select-none"
                            referrerPolicy="no-referrer"
                          />
                          <div className="min-w-0 flex-1 text-xs">
                            <p className="font-bold text-slate-900 truncate">{item.name}</p>
                            <span className="text-[11px] font-mono text-slate-500">{item.partNumber}</span>
                          </div>
                          <div className="text-right text-xs shrink-0">
                            <span className="text-slate-500">{item.quantity}x</span>
                            <p className="font-black text-red-600 tabular-nums">₹{(item.price * item.quantity).toLocaleString('en-IN')}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Order Total, Partial COD Breakdown & WhatsApp updates link */}
                  {(() => {
                    const isPartialCod =
                      order.paymentMode === 'Partial COD' || order.paymentMethod === 'Partial COD';
                    const advancePaid = isPartialCod ? order.advancePaid ?? 150 : 0;
                    const codBalanceDue = isPartialCod
                      ? order.codBalanceDue ?? Math.max(0, order.total - 150)
                      : 0;
                    const refundDue = isPartialCod
                      ? order.refundDueIfAny ?? Math.max(0, 150 - order.total)
                      : 0;

                    return (
                      <div className="pt-2 border-t border-slate-200 space-y-2 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="space-y-0.5">
                            <div>
                              <span className="text-slate-500 font-medium">Order Total:</span>
                              <span className="ml-2 font-black text-sm text-slate-900 tabular-nums">
                                ₹{order.total.toLocaleString('en-IN')}
                              </span>
                            </div>
                            {isPartialCod && (
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px]">
                                <span className="font-bold text-emerald-700">
                                  Token Advance Paid: ₹{advancePaid.toLocaleString('en-IN')}
                                </span>
                                {refundDue > 0 ? (
                                  <span className="font-bold text-emerald-800">
                                    Balance Payable on Delivery: ₹0 | Excess Refundable After Delivery: ₹
                                    {refundDue.toLocaleString('en-IN')}
                                  </span>
                                ) : (
                                  <span className="font-black text-red-600">
                                    Balance Due on Delivery: ₹{codBalanceDue.toLocaleString('en-IN')}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>

                          <a
                            href={`https://wa.me/${settings.whatsapp}?text=${encodeURIComponent(
                              `Namaste Sahaj Capital Automobile, I want live tracking update for my Order ${order.id}.`
                            )}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 text-emerald-700 hover:text-emerald-800 font-bold"
                          >
                            <span>WhatsApp Order Support</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
