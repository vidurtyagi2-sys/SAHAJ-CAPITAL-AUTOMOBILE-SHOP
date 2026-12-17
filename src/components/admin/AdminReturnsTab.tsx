import React, { useState } from 'react';
import {
  RotateCcw,
  Search,
  Plus,
  Trash2,
  MessageCircle,
  Clock,
  CheckCircle2,
  IndianRupee,
  XCircle,
  X,
  Edit3,
} from 'lucide-react';
import { ReturnReason, ReturnRequest, ReturnRequestType, ReturnStatus } from '../../types';
import { AdminSaveButton, useSaveFeedback } from './AdminSaveButton';
import { maskContact, maskPhone, maskEmail, getExecutiveTableDlpProps } from '../../utils/rbac';
import type { ChangeRequestTarget } from './AdminChangeRequestModal';

interface AdminReturnsTabProps {
  returnRequests: ReturnRequest[];
  onAddReturnRequest: (
    input: Omit<ReturnRequest, 'id' | 'status' | 'refundAmount' | 'createdAt' | 'updatedAt'> & {
      status?: ReturnStatus;
      refundAmount?: number;
    }
  ) => ReturnRequest;
  onUpdateReturnRequest: (id: string, updates: Partial<ReturnRequest>) => void;
  onDeleteReturnRequest: (id: string) => void;
  onNotify: (message: string, subText?: string) => void;
  isExecutive?: boolean;
  isSuperAdmin?: boolean;
  onRequestChangeOrDelete?: (target: ChangeRequestTarget) => void;
}

const REASON_LABELS: Record<ReturnReason, string> = {
  wrong_fit: "Doesn't fit bike",
  damaged: 'Damaged / Defective',
  wrong_item: 'Wrong product delivered',
  missing_item: 'Missing item in box',
  ordered_wrong_part: 'Ordered wrong part by mistake',
};

const STATUS_META: Record<
  ReturnStatus,
  { label: string; badgeClass: string }
> = {
  review: {
    label: '1. Review',
    badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  },
  approved: {
    label: '2. Approved',
    badgeClass: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
  },
  refunded: {
    label: '3. Refunded',
    badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  },
  rejected: {
    label: 'Rejected / Closed',
    badgeClass: 'bg-red-500/20 text-red-300 border-red-500/40',
  },
};

interface ReturnRowCardProps {
  req: ReturnRequest;
  onSave: (id: string, updates: Partial<ReturnRequest>) => void;
  onDelete: (id: string) => void;
  onNotify: (message: string, subText?: string) => void;
  isExecutive?: boolean;
  isSuperAdmin?: boolean;
  onRequestChangeOrDelete?: (target: ChangeRequestTarget) => void;
}

const ReturnRowCard: React.FC<ReturnRowCardProps> = ({
  req,
  onSave,
  onDelete,
  onNotify,
  isExecutive = false,
  isSuperAdmin = false,
  onRequestChangeOrDelete,
}) => {
  const [status, setStatus] = useState<ReturnStatus>(req.status);
  const [refundAmount, setRefundAmount] = useState<string>(String(req.refundAmount || 0));
  const [returnTrackingNumber, setReturnTrackingNumber] = useState<string>(
    req.returnTrackingNumber || ''
  );
  const [refundRef, setRefundRef] = useState<string>(req.refundRef || '');
  const [adminNotes, setAdminNotes] = useState<string>(req.adminNotes || '');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const { state: saveState, runSave } = useSaveFeedback();

  const isDirty =
    status !== req.status ||
    (Number(refundAmount) || 0) !== (req.refundAmount || 0) ||
    returnTrackingNumber.trim() !== (req.returnTrackingNumber || '') ||
    refundRef.trim() !== (req.refundRef || '') ||
    adminNotes.trim() !== (req.adminNotes || '');

  const handleSaveRow = () => {
    const safeAmount = Math.max(0, Number(refundAmount) || 0);
    runSave(() => {
      onSave(req.id, {
        status,
        refundAmount: safeAmount,
        returnTrackingNumber: returnTrackingNumber.trim() || undefined,
        refundRef: refundRef.trim() || undefined,
        adminNotes: adminNotes.trim() || undefined,
      });
      onNotify(
        `Saved successfully! Return ${req.id} updated`,
        `Order #${req.orderNumber} → Stage: ${STATUS_META[status].label}${
          safeAmount > 0 ? ` · Refund ₹${safeAmount.toLocaleString('en-IN')}` : ''
        }`
      );
    });
  };

  const phoneDigits = (req.phone || req.contact || '').replace(/\D/g, '').slice(-10);
  const waHref =
    phoneDigits.length === 10
      ? `https://wa.me/91${phoneDigits}?text=${encodeURIComponent(
          `Namaste ${req.customerName}, update on your SAHAJ CAPITAL AUTOMOBILE return request ${req.id} (Order #${req.orderNumber}): Status is now "${STATUS_META[status].label}".${
            adminNotes.trim() ? ` Note: ${adminNotes.trim()}` : ''
          }`
        )}`
      : null;

  return (
    <div className="bg-[#141822] border border-slate-800 rounded-xl p-4 sm:p-5 space-y-4">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-extrabold text-white bg-slate-800 px-2 py-0.5 rounded">
              {req.id}
            </span>
            <span className="font-mono text-xs font-bold text-red-400">
              Order #{req.orderNumber}
            </span>
            <span
              className={`px-2 py-0.5 rounded border text-[10.5px] font-bold ${STATUS_META[status].badgeClass}`}
            >
              {STATUS_META[status].label}
            </span>
            <span className="px-2 py-0.5 rounded bg-slate-800/90 text-slate-300 text-[10.5px] font-semibold capitalize">
              {req.requestType === 'exchange' ? 'Exchange / Replacement' : 'Return & Refund'}
            </span>
          </div>

          <p className="text-sm font-bold text-white">
            {req.customerName}{' '}
            <span className="text-xs font-normal text-slate-400">
              · {isExecutive ? maskContact(req.contact) : req.contact}
              {req.phone && req.phone !== req.contact
                ? ` · ${isExecutive ? maskPhone(req.phone) : req.phone}`
                : ''}
              {req.email && req.email !== req.contact
                ? ` · ${isExecutive ? maskEmail(req.email) : req.email}`
                : ''}
            </span>
          </p>
          {isSuperAdmin && req.createdBy && (
            <p className="text-[10px] text-slate-400">
              Created by: <span className="text-slate-200 font-semibold">{req.createdBy}</span>
            </p>
          )}
          <p className="text-xs text-slate-300">
            <strong className="text-slate-400">Part:</strong> {req.itemDetails} ·{' '}
            <strong className="text-slate-400">Reason:</strong> {REASON_LABELS[req.reason]}
          </p>
          {!isExecutive && req.refundUpiOrBank && (
            <p className="text-xs text-emerald-300 font-mono">
              Refund UPI / Bank: {req.refundUpiOrBank}
            </p>
          )}
          {req.customerNotes && (
            <p className="text-xs text-slate-400 bg-slate-900/70 border border-slate-800 rounded-lg px-2.5 py-1.5 mt-1">
              <strong className="text-slate-300">Customer Note:</strong> {req.customerNotes}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span className="text-[11px] text-slate-500">
            {new Date(req.createdAt).toLocaleString('en-IN', {
              day: '2-digit',
              month: 'short',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            })}
          </span>
          {!isExecutive && waHref && (
            <a
              href={waHref}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#25D366]/15 hover:bg-[#25D366] text-[#25D366] hover:text-white border border-[#25D366]/30 text-[11px] font-bold transition-colors"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>WhatsApp</span>
            </a>
          )}
          {isExecutive ? (
            <>
              <button
                type="button"
                onClick={() =>
                  onRequestChangeOrDelete?.({
                    itemType: 'return',
                    actionType: 'edit',
                    itemId: req.id,
                    itemName: `Return ${req.id} (Order #${req.orderNumber})`,
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-950/80 hover:bg-sky-900 text-sky-300 border border-sky-800 text-[11px] font-semibold cursor-pointer"
              >
                <Edit3 className="w-3 h-3" />
                <span>Request Change</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onRequestChangeOrDelete?.({
                    itemType: 'return',
                    actionType: 'delete',
                    itemId: req.id,
                    itemName: `Return ${req.id} (Order #${req.orderNumber})`,
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-950/80 hover:bg-rose-900 text-rose-300 border border-rose-800 text-[11px] font-semibold cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                <span>Request Delete</span>
              </button>
            </>
          ) : confirmDelete ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  onDelete(req.id);
                  onNotify(`Deleted return request ${req.id}`);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold cursor-pointer"
              >
                Confirm Delete
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-2 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-[11px] font-semibold cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              aria-label="Delete return request"
              className="p-1.5 rounded-lg bg-slate-900 hover:bg-red-600/20 text-slate-400 hover:text-red-400 border border-slate-800 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Inline Admin Workflow Controls (Super Admin only) */}
      {!isExecutive && (
      <div className="pt-3 border-t border-slate-800/80 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
        <div className="lg:col-span-2 space-y-1">
          <label className="block text-[10.5px] font-bold uppercase text-slate-400">
            Stage
          </label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as ReturnStatus)}
            className="w-full px-2.5 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white focus:border-red-500 outline-none"
          >
            <option value="review">1. Review</option>
            <option value="approved">2. Approved</option>
            <option value="refunded">3. Refunded</option>
            <option value="rejected">Rejected / Closed</option>
          </select>
        </div>

        <div className="lg:col-span-2 space-y-1">
          <label className="block text-[10.5px] font-bold uppercase text-slate-400">
            Refund Amt (₹)
          </label>
          <input
            type="number"
            min={0}
            value={refundAmount}
            onChange={(e) => setRefundAmount(e.target.value)}
            className="w-full px-2.5 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white focus:border-red-500 outline-none"
          />
        </div>

        <div className="lg:col-span-2 space-y-1">
          <label className="block text-[10.5px] font-bold uppercase text-slate-400">
            India Post / AWB #
          </label>
          <input
            type="text"
            value={returnTrackingNumber}
            onChange={(e) => setReturnTrackingNumber(e.target.value)}
            placeholder="Return Tracking / AWB"
            className="w-full px-2.5 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white placeholder-slate-500 focus:border-red-500 outline-none"
          />
        </div>

        <div className="lg:col-span-2 space-y-1">
          <label className="block text-[10.5px] font-bold uppercase text-slate-400">
            Refund UTR / Ref
          </label>
          <input
            type="text"
            value={refundRef}
            onChange={(e) => setRefundRef(e.target.value)}
            placeholder="Refund Reference"
            className="w-full px-2.5 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white placeholder-slate-500 focus:border-red-500 outline-none"
          />
        </div>

        <div className="lg:col-span-2 space-y-1">
          <label className="block text-[10.5px] font-bold uppercase text-slate-400">
            Admin Note
          </label>
          <input
            type="text"
            value={adminNotes}
            onChange={(e) => setAdminNotes(e.target.value)}
            placeholder="Admin Note"
            className="w-full px-2.5 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white placeholder-slate-500 focus:border-red-500 outline-none"
          />
        </div>

        <div className="lg:col-span-2 flex justify-end">
          <AdminSaveButton
            state={saveState}
            dirty={isDirty}
            onClick={handleSaveRow}
            label="Save Changes"
            savedLabel="Saved!"
            compact
            className="w-full justify-center"
          />
        </div>
      </div>
      )}
    </div>
  );
};

export const AdminReturnsTab: React.FC<AdminReturnsTabProps> = ({
  returnRequests,
  onAddReturnRequest,
  onUpdateReturnRequest,
  onDeleteReturnRequest,
  onNotify,
  isExecutive = false,
  isSuperAdmin = false,
  onRequestChangeOrDelete,
}) => {
  const [filterStatus, setFilterStatus] = useState<'all' | ReturnStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const dlpProps = getExecutiveTableDlpProps(isExecutive);

  // Manual entry form state
  const [orderNumber, setOrderNumber] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [contact, setContact] = useState('');
  const [requestType, setRequestType] = useState<ReturnRequestType>('return');
  const [reason, setReason] = useState<ReturnReason>('wrong_fit');
  const [itemDetails, setItemDetails] = useState('');
  const [refundUpiOrBank, setRefundUpiOrBank] = useState('');
  const [status, setStatus] = useState<ReturnStatus>('review');
  const [refundAmount, setRefundAmount] = useState('0');
  const [adminNotes, setAdminNotes] = useState('');
  const [createdId, setCreatedId] = useState<string | null>(null);

  const { state: manualSaveState, runSave: runManualSave } = useSaveFeedback();

  const reviewCount = returnRequests.filter((r) => r.status === 'review').length;
  const approvedCount = returnRequests.filter((r) => r.status === 'approved').length;
  const refundedCount = returnRequests.filter((r) => r.status === 'refunded').length;
  const totalRefundedAmount = returnRequests
    .filter((r) => r.status === 'refunded')
    .reduce((sum, r) => sum + (r.refundAmount || 0), 0);

  const filtered = returnRequests.filter((req) => {
    if (filterStatus !== 'all' && req.status !== filterStatus) return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      req.id.toLowerCase().includes(q) ||
      req.orderNumber.toLowerCase().includes(q) ||
      req.customerName.toLowerCase().includes(q) ||
      req.contact.toLowerCase().includes(q) ||
      req.itemDetails.toLowerCase().includes(q)
    );
  });

  const handleSaveManual = (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderNumber.trim() || !customerName.trim() || !contact.trim() || !itemDetails.trim()) {
      onNotify('Required fields missing', 'Please fill Order #, Customer Name, Phone/Email, and Part details.');
      return;
    }

    const safeAmount = isExecutive ? 0 : Math.max(0, Number(refundAmount) || 0);
    runManualSave(() => {
      if (createdId) {
        if (isExecutive) return;
        onUpdateReturnRequest(createdId, {
          orderNumber: orderNumber.trim().replace(/^#/, ''),
          customerName: customerName.trim(),
          contact: contact.trim(),
          requestType,
          reason,
          itemDetails: itemDetails.trim(),
          refundUpiOrBank: refundUpiOrBank.trim() || undefined,
          status,
          refundAmount: safeAmount,
          adminNotes: adminNotes.trim() || undefined,
        });
        onNotify(`Saved successfully! Return ${createdId} updated`);
      } else {
        const added = onAddReturnRequest({
          orderNumber: orderNumber.trim().replace(/^#/, ''),
          customerName: customerName.trim(),
          contact: contact.trim(),
          phone: contact.includes('@') ? undefined : contact.trim(),
          email: contact.includes('@') ? contact.trim().toLowerCase() : undefined,
          requestType,
          reason,
          itemDetails: itemDetails.trim(),
          refundUpiOrBank: refundUpiOrBank.trim() || undefined,
          status: isExecutive ? 'review' : status,
          refundAmount: safeAmount,
          adminNotes: isExecutive ? undefined : adminNotes.trim() || undefined,
        });
        if (isExecutive) {
          resetManualForm();
          setShowAddForm(false);
        } else {
          setCreatedId(added.id);
        }
        onNotify(`Saved successfully! Return ${added.id} created`, `Order #${added.orderNumber} synced.`);
      }
    });
  };

  const resetManualForm = () => {
    setOrderNumber('');
    setCustomerName('');
    setContact('');
    setRequestType('return');
    setReason('wrong_fit');
    setItemDetails('');
    setRefundUpiOrBank('');
    setStatus('review');
    setRefundAmount('0');
    setAdminNotes('');
    setCreatedId(null);
  };

  return (
    <div className="space-y-6">
      {/* Header + Manual Add Trigger */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg sm:text-xl font-black text-white flex items-center gap-2">
            <RotateCcw className="w-5 h-5 text-red-500" />
            <span>10-Day Returns &amp; Exchanges</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            All customer &quot;Start a return&quot; requests sync here live — review, approve, and process refunds.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (!showAddForm) resetManualForm();
            setShowAddForm((prev) => !prev);
          }}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow-sm cursor-pointer self-start sm:self-auto"
        >
          {showAddForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          <span>{showAddForm ? 'Close Form' : 'Add Manual Return'}</span>
        </button>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-[#141822] border border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-slate-400 text-xs font-semibold">
            <span>Under Review</span>
            <Clock className="w-4 h-4 text-amber-400" />
          </div>
          <p className="text-2xl font-black text-amber-300 mt-1 tabular-nums">{reviewCount}</p>
        </div>

        <div className="bg-[#141822] border border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-slate-400 text-xs font-semibold">
            <span>Approved</span>
            <CheckCircle2 className="w-4 h-4 text-sky-400" />
          </div>
          <p className="text-2xl font-black text-sky-300 mt-1 tabular-nums">{approvedCount}</p>
        </div>

        <div className="bg-[#141822] border border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-slate-400 text-xs font-semibold">
            <span>Refunded</span>
            <IndianRupee className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-black text-emerald-300 mt-1 tabular-nums">{refundedCount}</p>
        </div>

        {!isExecutive && (
          <div className="bg-[#141822] border border-slate-800 rounded-xl p-4">
            <div className="flex items-center justify-between text-slate-400 text-xs font-semibold">
              <span>Total Refunded</span>
              <XCircle className="w-4 h-4 text-slate-400" />
            </div>
            <p className="text-2xl font-black text-white mt-1 tabular-nums">
              ₹{totalRefundedAmount.toLocaleString('en-IN')}
            </p>
          </div>
        )}
      </div>

      {/* Manual Return Entry Form (Stay-open Direct Save) */}
      {showAddForm && (
        <form
          onSubmit={handleSaveManual}
          className="bg-[#141822] border border-red-500/40 rounded-xl p-4 sm:p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold text-white">
              {createdId ? `Editing Manual Return (${createdId})` : 'Log Return / Exchange Request Manually'}
            </h3>
            {createdId && (
              <button
                type="button"
                onClick={resetManualForm}
                className="text-xs text-red-400 hover:text-red-300 font-bold cursor-pointer"
              >
                + Start Another
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value)}
              placeholder="Order Number *"
              className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white placeholder-slate-500 outline-none focus:border-red-500"
            />
            <input
              type="text"
              required
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Customer Name *"
              className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white placeholder-slate-500 outline-none focus:border-red-500"
            />
            <input
              type="text"
              required
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              placeholder="Phone or Email *"
              className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white placeholder-slate-500 outline-none focus:border-red-500"
            />
            <input
              type="text"
              required
              value={itemDetails}
              onChange={(e) => setItemDetails(e.target.value)}
              placeholder="Part Name / SKU / Bike Model *"
              className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white placeholder-slate-500 outline-none focus:border-red-500"
            />
            <select
              value={requestType}
              onChange={(e) => setRequestType(e.target.value as ReturnRequestType)}
              className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white outline-none focus:border-red-500"
            >
              <option value="return">Return &amp; Refund</option>
              <option value="exchange">Exchange / Replacement</option>
            </select>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value as ReturnReason)}
              className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white outline-none focus:border-red-500"
            >
              {Object.entries(REASON_LABELS).map(([k, lbl]) => (
                <option key={k} value={k}>
                  {lbl}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={refundUpiOrBank}
              onChange={(e) => setRefundUpiOrBank(e.target.value)}
              placeholder="Refund UPI ID / Bank"
              className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white placeholder-slate-500 outline-none focus:border-red-500"
            />
            {!isExecutive && (
              <>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as ReturnStatus)}
                  className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white outline-none focus:border-red-500"
                >
                  <option value="review">1. Review</option>
                  <option value="approved">2. Approved</option>
                  <option value="refunded">3. Refunded</option>
                  <option value="rejected">Rejected / Closed</option>
                </select>
                <input
                  type="number"
                  min={0}
                  value={refundAmount}
                  onChange={(e) => setRefundAmount(e.target.value)}
                  placeholder="Refund Amount (₹)"
                  className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white placeholder-slate-500 outline-none focus:border-red-500"
                />
              </>
            )}
          </div>

          {!isExecutive && (
            <input
              type="text"
              value={adminNotes}
              onChange={(e) => setAdminNotes(e.target.value)}
              placeholder="Admin Notes"
              className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white placeholder-slate-500 outline-none focus:border-red-500"
            />
          )}

          <div className="flex justify-end gap-2">
            <AdminSaveButton
              type="submit"
              state={manualSaveState}
              label={createdId ? 'Save Changes' : 'Save Return Request'}
              savedLabel="Saved successfully!"
              compact
            />
          </div>
        </form>
      )}

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-[#141822] border border-slate-800 rounded-xl p-3">
        <div className="flex items-center gap-1.5 overflow-x-auto max-w-full pb-1 sm:pb-0">
          {(
            [
              { id: 'all', label: `All (${returnRequests.length})` },
              { id: 'review', label: `Review (${reviewCount})` },
              { id: 'approved', label: `Approved (${approvedCount})` },
              { id: 'refunded', label: `Refunded (${refundedCount})` },
              {
                id: 'rejected',
                label: `Rejected (${returnRequests.filter((r) => r.status === 'rejected').length})`,
              },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilterStatus(f.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                filterStatus === f.id
                  ? 'bg-red-600 text-white'
                  : 'bg-slate-900 text-slate-300 hover:text-white border border-slate-800'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-500 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search returns"
            className="w-full pl-8 pr-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white placeholder-slate-500 outline-none focus:border-red-500"
          />
        </div>
      </div>

      {/* Return Requests List */}
      {filtered.length === 0 ? (
        <div className="bg-[#141822] border border-slate-800 rounded-xl p-8 text-center space-y-2">
          <RotateCcw className="w-8 h-8 text-slate-600 mx-auto" />
          <p className="text-sm font-bold text-slate-300">
            {returnRequests.length === 0 ? 'No return requests yet' : 'No matching return requests'}
          </p>
        </div>
      ) : (
        <div
          className={`space-y-3 ${dlpProps.className}`}
          onCopy={dlpProps.onCopy}
          onCut={dlpProps.onCut}
          onContextMenu={dlpProps.onContextMenu}
        >
          {filtered.map((req) => (
            <ReturnRowCard
              key={req.id}
              req={req}
              onSave={onUpdateReturnRequest}
              onDelete={onDeleteReturnRequest}
              onNotify={onNotify}
              isExecutive={isExecutive}
              isSuperAdmin={isSuperAdmin}
              onRequestChangeOrDelete={onRequestChangeOrDelete}
            />
          ))}
        </div>
      )}
    </div>
  );
};
