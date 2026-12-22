import React, { useState, useEffect, useCallback } from 'react';
import {
  ClipboardCheck,
  History,
  CheckCircle2,
  XCircle,
  Clock,
  RefreshCw,
  Loader2,
  AlertCircle,
  ShieldCheck,
  FileText,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { ApprovalRequest, AuditLogEntry } from '../../types';
import { auth } from '../../firebase';
import { apiUrl } from '../../utils/apiBase';

interface AdminApprovalsTabProps {
  onApproveEditAction?: (req: ApprovalRequest) => void;
}

export const AdminApprovalsTab: React.FC<AdminApprovalsTabProps> = ({ onApproveEditAction }) => {
  const {
    isSuperAdmin,
    deleteProduct,
    deleteOrder,
    deleteWalkInSale,
    deleteCustomerDirectoryEntry,
    deleteReturnRequest,
    deleteCategory,
    deleteTeamMember,
    deleteBlogPost,
    syncSnapshotWithRbacServer,
  } = useStore();

  const [subView, setSubView] = useState<'requests' | 'audit'>('requests');
  const [statusFilter, setStatusFilter] = useState<'pending' | 'approved' | 'rejected' | 'all'>(
    'pending'
  );
  const [auditFilter, setAuditFilter] = useState<string>('all');
  const [requests, setRequests] = useState<ApprovalRequest[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [decidingId, setDecidingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const getToken = async () => (await auth.currentUser?.getIdToken().catch(() => '')) || '';

  const loadApprovalsAndAudit = useCallback(async () => {
    if (!isSuperAdmin) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const token = await getToken();
      const [reqResp, logResp] = await Promise.all([
        fetch(apiUrl('/api/rbac/approvals'), {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch(apiUrl('/api/rbac/audit-logs'), {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);
      const reqData = (await reqResp.json().catch(() => ({}))) as {
        requests?: ApprovalRequest[];
        error?: string;
      };
      const logData = (await logResp.json().catch(() => ({}))) as {
        logs?: AuditLogEntry[];
        error?: string;
      };

      if (!reqResp.ok) {
        setErrorMsg(reqData.error || 'Failed to load approval requests.');
      } else {
        setRequests(Array.isArray(reqData.requests) ? reqData.requests : []);
      }

      if (logResp.ok && Array.isArray(logData.logs)) {
        setAuditLogs(logData.logs);
      }
    } catch {
      setErrorMsg('Unable to fetch approval requests and audit logs.');
    } finally {
      setLoading(false);
    }
  }, [isSuperAdmin]);

  useEffect(() => {
    void loadApprovalsAndAudit();
  }, [loadApprovalsAndAudit]);

  if (!isSuperAdmin) {
    return (
      <div className="bg-[#141822] border border-rose-500/40 rounded-2xl p-8 text-center text-rose-300 text-xs">
        Restricted: Only Super Admin can review Approval Requests and Audit Logs.
      </div>
    );
  }

  const executeApprovedDelete = async (
    req: ApprovalRequest
  ): Promise<{ ok: boolean; error?: string }> => {
    switch (req.itemType) {
      case 'product':
        deleteProduct(req.itemId);
        return { ok: true };
      case 'order':
        return await deleteOrder(req.itemId);
      case 'walkin_sale':
        deleteWalkInSale(req.itemId);
        return { ok: true };
      case 'customer': {
        const rawKey = (req.itemId || '').trim();
        const isEmail = rawKey.includes('@');
        const digits = rawKey.replace(/\D/g, '');
        const isPhone = !isEmail && /^\d{8,15}$/.test(digits);
        deleteCustomerDirectoryEntry({
          accountId: !isEmail && !isPhone ? rawKey : undefined,
          email: isEmail ? rawKey : undefined,
          phone: isPhone ? rawKey : undefined,
          deleteOrders: false,
        });
        return { ok: true };
      }
      case 'return':
        deleteReturnRequest(req.itemId);
        return { ok: true };
      case 'category':
        deleteCategory(req.itemId);
        return { ok: true };
      case 'team':
        deleteTeamMember(req.itemId);
        return { ok: true };
      case 'blog':
        deleteBlogPost(req.itemId);
        return { ok: true };
      default:
        return { ok: true };
    }
  };

  const handleDecision = async (req: ApprovalRequest, decision: 'approve' | 'reject') => {
    setErrorMsg(null);
    setFeedbackMsg(null);
    setDecidingId(req.id);
    try {
      const token = await getToken();
      const resp = await fetch(apiUrl(`/api/rbac/approvals/${req.id}/decide`), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ decision }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        request?: ApprovalRequest;
        error?: string;
      };
      if (!resp.ok || !data.request) {
        setErrorMsg(data.error || 'Failed to record decision.');
        return;
      }

      if (decision === 'approve' && req.actionType === 'delete') {
        const delRes = await executeApprovedDelete(req);
        if (delRes.ok) {
          setFeedbackMsg(`Approved & deleted ${req.itemType} "${req.itemName}".`);
        } else {
          setErrorMsg(
            delRes.error || `Approval recorded, but deleting "${req.itemName}" failed in Firestore.`
          );
        }
      } else if (decision === 'approve' && req.actionType === 'edit') {
        setFeedbackMsg(
          `Approved change request for "${req.itemName}". You can apply the requested modification now.`
        );
        onApproveEditAction?.(req);
      } else {
        setFeedbackMsg(`Rejected request for "${req.itemName}".`);
      }

      setRequests((prev) => prev.map((r) => (r.id === req.id ? data.request! : r)));
      await syncSnapshotWithRbacServer();
      await loadApprovalsAndAudit();
    } catch {
      setErrorMsg('Unable to process decision.');
    } finally {
      setDecidingId(null);
    }
  };

  const filteredRequests = requests.filter((r) =>
    statusFilter === 'all' ? true : r.status === statusFilter
  );
  const pendingCount = requests.filter((r) => r.status === 'pending').length;

  const filteredLogs = auditLogs.filter((l) => {
    if (auditFilter === 'all') return true;
    if (auditFilter === 'requests') {
      return (
        l.eventType === 'request_submitted' ||
        l.eventType === 'request_approved' ||
        l.eventType === 'request_rejected'
      );
    }
    if (auditFilter === 'staff') {
      return l.eventType.startsWith('staff_');
    }
    return l.eventType === auditFilter;
  });

  return (
    <div className="space-y-5">
      {/* Header & Sub-Tabs */}
      <div className="bg-[#141822] border border-slate-800 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-red-600/15 border border-red-500/30 flex items-center justify-center text-red-400 shrink-0">
            <ClipboardCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-white">
              Approval Requests &amp; Audit Logs
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Review executive change/delete requests and track logins, entries created, and admin decisions.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSubView('requests')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
              subView === 'requests'
                ? 'bg-red-600 text-white'
                : 'bg-slate-900 text-slate-300 border border-slate-700 hover:bg-slate-800'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Requests ({pendingCount})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubView('audit')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
              subView === 'audit'
                ? 'bg-red-600 text-white'
                : 'bg-slate-900 text-slate-300 border border-slate-700 hover:bg-slate-800'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Audit Log ({auditLogs.length})</span>
          </button>
          <button
            type="button"
            onClick={() => void loadApprovalsAndAudit()}
            disabled={loading}
            className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl border border-slate-700 cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 bg-rose-950/50 border border-rose-500/50 rounded-xl text-rose-200 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {feedbackMsg && (
        <div className="p-3 bg-emerald-950/50 border border-emerald-500/50 rounded-xl text-emerald-200 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{feedbackMsg}</span>
        </div>
      )}

      {subView === 'requests' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {(['pending', 'approved', 'rejected', 'all'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize cursor-pointer ${
                  statusFilter === st
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-[#141822] text-slate-300 border border-slate-800 hover:bg-slate-800'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <div className="bg-[#141822] border border-slate-800 rounded-2xl overflow-hidden">
            {loading ? (
              <div className="p-10 text-center text-slate-400 text-xs flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Loading approval requests...</span>
              </div>
            ) : filteredRequests.length === 0 ? (
              <div className="p-10 text-center text-slate-400 text-xs">
                No {statusFilter === 'all' ? '' : statusFilter} requests yet
              </div>
            ) : (
              <div className="divide-y divide-slate-800">
                {filteredRequests.map((req) => (
                  <div
                    key={req.id}
                    className="p-4 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-900/40"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                            req.actionType === 'delete'
                              ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                              : 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                          }`}
                        >
                          {req.actionType}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px] font-bold uppercase">
                          {req.itemType.replace('_', ' ')}
                        </span>
                        <span className="text-sm font-bold text-white truncate">
                          {req.itemName}
                        </span>
                        <span className="text-[11px] font-mono text-slate-400">#{req.itemId}</span>
                      </div>

                      <p className="text-xs text-slate-200">
                        <span className="text-slate-400 font-semibold">Reason: </span>
                        {req.reason}
                      </p>

                      {req.proposedChanges && (
                        <p className="text-xs text-amber-300">
                          <span className="text-slate-400 font-semibold">Proposed Change: </span>
                          {req.proposedChanges}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400">
                        <span>
                          Requested by:{' '}
                          <strong className="text-slate-200">{req.requestedByName}</strong> (
                          {req.requestedByEmail})
                        </span>
                        <span>
                          {new Date(req.createdAt).toLocaleString('en-IN', {
                            timeZone: 'Asia/Kolkata',
                          })}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {req.status === 'pending' ? (
                        <>
                          <button
                            type="button"
                            disabled={decidingId === req.id}
                            onClick={() => void handleDecision(req, 'approve')}
                            className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-extrabold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>
                              {req.actionType === 'delete' ? 'Approve & Delete' : 'Approve'}
                            </span>
                          </button>
                          <button
                            type="button"
                            disabled={decidingId === req.id}
                            onClick={() => void handleDecision(req, 'reject')}
                            className="px-3.5 py-2 bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/40 disabled:opacity-50 text-rose-300 text-xs font-extrabold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Reject</span>
                          </button>
                        </>
                      ) : (
                        <span
                          className={`px-3 py-1 rounded-lg text-xs font-extrabold uppercase inline-flex items-center gap-1.5 ${
                            req.status === 'approved'
                              ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                              : 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                          }`}
                        >
                          {req.status === 'approved' ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : (
                            <XCircle className="w-3.5 h-3.5" />
                          )}
                          <span>{req.status}</span>
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'all', label: 'All Events' },
              { id: 'executive_login', label: 'Executive Logins' },
              { id: 'entry_created', label: 'Entries Created' },
              { id: 'requests', label: 'Requests & Decisions' },
              { id: 'staff', label: 'Staff Changes' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setAuditFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  auditFilter === tab.id
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-[#141822] text-slate-300 border border-slate-800 hover:bg-slate-800'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="bg-[#141822] border border-slate-800 rounded-2xl overflow-hidden">
            {loading ? (
              <div className="p-10 text-center text-slate-400 text-xs flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Loading audit logs...</span>
              </div>
            ) : filteredLogs.length === 0 ? (
              <div className="p-10 text-center text-slate-400 text-xs">No audit events recorded yet</div>
            ) : (
              <div className="divide-y divide-slate-800">
                {filteredLogs.map((log) => (
                  <div
                    key={log.id}
                    className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-slate-800 text-amber-300 font-bold uppercase text-[10px]">
                          {log.eventType.replace(/_/g, ' ')}
                        </span>
                        <span className="font-bold text-white">{log.summary}</span>
                      </div>
                      {log.details && <p className="text-slate-400">{log.details}</p>}
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                        <span className="inline-flex items-center gap-1">
                          <ShieldCheck className="w-3 h-3 text-slate-500" />
                          <span>
                            {log.actorName} ({log.actorEmail})
                          </span>
                        </span>
                        {log.targetName && <span>Target: {log.targetName}</span>}
                      </div>
                    </div>
                    <div className="text-[11px] text-slate-400 inline-flex items-center gap-1 shrink-0 tabular-nums">
                      <Clock className="w-3 h-3" />
                      <span>
                        {new Date(log.timestamp).toLocaleString('en-IN', {
                          timeZone: 'Asia/Kolkata',
                        })}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
