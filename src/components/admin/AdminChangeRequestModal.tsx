import React, { useState, useEffect } from 'react';
import { X, AlertTriangle, Edit3, Loader2, CheckCircle2, Send } from 'lucide-react';
import { ApprovalActionType, ApprovalItemType } from '../../types';
import { useStore } from '../../context/StoreContext';

export interface ChangeRequestTarget {
  itemType: ApprovalItemType;
  actionType: ApprovalActionType;
  itemId: string;
  itemName: string;
}

interface AdminChangeRequestModalProps {
  target: ChangeRequestTarget | null;
  onClose: () => void;
}

export const AdminChangeRequestModal: React.FC<AdminChangeRequestModalProps> = ({
  target,
  onClose,
}) => {
  const { submitApprovalRequest } = useStore();
  const [reason, setReason] = useState('');
  const [proposedChanges, setProposedChanges] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedOk, setSubmittedOk] = useState(false);

  useEffect(() => {
    if (target) {
      setReason('');
      setProposedChanges('');
      setErrorMsg(null);
      setSubmittedOk(false);
    }
  }, [target]);

  if (!target) return null;

  const isDelete = target.actionType === 'delete';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (reason.trim().length < 3) {
      setErrorMsg('Please provide a brief reason before submitting.');
      return;
    }

    setSubmitting(true);
    const res = await submitApprovalRequest({
      itemType: target.itemType,
      actionType: target.actionType,
      itemId: target.itemId,
      itemName: target.itemName,
      reason: reason.trim(),
      proposedChanges: proposedChanges.trim() || undefined,
    });
    setSubmitting(false);

    if (!res.success) {
      setErrorMsg(res.error || 'Unable to submit request.');
      return;
    }

    setSubmittedOk(true);
    setTimeout(() => {
      onClose();
    }, 900);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#141822] border border-slate-700 rounded-2xl shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-900/70">
          <div className="flex items-center gap-2">
            {isDelete ? (
              <AlertTriangle className="w-4 h-4 text-rose-400" />
            ) : (
              <Edit3 className="w-4 h-4 text-sky-400" />
            )}
            <h3 className="text-sm font-extrabold text-white">
              {isDelete ? 'Request Record Deletion' : 'Request Record Change'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 space-y-1">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px] font-bold uppercase">
                {target.itemType.replace('_', ' ')}
              </span>
              <span className="font-mono text-[11px] text-slate-400">#{target.itemId}</span>
            </div>
            <p className="text-sm font-bold text-white break-words">{target.itemName}</p>
          </div>

          <div>
            <label className="block text-slate-300 font-bold mb-1">Reason *</label>
            <textarea
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Reason"
              required
              className="w-full bg-slate-900 border border-slate-700 text-white rounded-xl px-3 py-2 focus:outline-none focus:border-amber-500"
            />
          </div>

          {!isDelete && (
            <div>
              <label className="block text-slate-300 font-bold mb-1">
                Requested Change Details (Optional)
              </label>
              <textarea
                rows={2}
                value={proposedChanges}
                onChange={(e) => setProposedChanges(e.target.value)}
                placeholder="Requested Changes"
                className="w-full bg-slate-900 border border-slate-700 text-white rounded-xl px-3 py-2 focus:outline-none focus:border-amber-500"
              />
            </div>
          )}

          {errorMsg && (
            <p className="text-rose-300 bg-rose-950/50 border border-rose-500/40 rounded-lg p-2.5 font-medium">
              {errorMsg}
            </p>
          )}

          {submittedOk && (
            <p className="text-emerald-300 bg-emerald-950/50 border border-emerald-500/40 rounded-lg p-2.5 font-bold flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Submitted to Super Admin for approval!</span>
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold rounded-xl cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || submittedOk}
              className={`px-4 py-2 font-extrabold rounded-xl inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 ${
                isDelete
                  ? 'bg-rose-600 hover:bg-rose-500 text-white'
                  : 'bg-sky-600 hover:bg-sky-500 text-white'
              }`}
            >
              {submitting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              <span>Submit Request</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
