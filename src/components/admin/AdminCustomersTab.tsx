import React, { useEffect, useMemo, useState } from 'react';
import { CustomerAccount, Order } from '../../types';
import { lookupIndianPincode } from '../../utils/pincodeLookup';
import { maskPhone, maskEmail, getExecutiveTableDlpProps } from '../../utils/rbac';
import type { ChangeRequestTarget } from './AdminChangeRequestModal';
import {
  Users,
  Search,
  Phone,
  Mail,
  MapPin,
  Bike,
  ShoppingBag,
  Plus,
  Pencil,
  Trash2,
  X,
  AlertTriangle,
  Loader2,
  StickyNote,
  CheckCircle2,
} from 'lucide-react';
import { AdminSaveButton, useSaveFeedback } from './AdminSaveButton';

export interface CustomerDirectoryRow {
  key: string;
  accountId?: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  bikeModel: string;
  notes?: string;
  createdBy?: string;
  createdAt?: string;
  ordersCount: number;
  orderIds: string[];
  totalSpent: number;
  lastOrderDate?: string;
}

export function buildActiveCustomerDirectory(
  customerAccounts: CustomerAccount[],
  orders: Order[]
): CustomerDirectoryRow[] {
  const deletedEmails = new Set<string>();
  const deletedPhones = new Set<string>();

  for (const acc of customerAccounts) {
    if (acc.deleted) {
      const e = (acc.email || '').trim().toLowerCase();
      const p = (acc.phone || '').replace(/\D/g, '').slice(-10);
      if (e) deletedEmails.add(e);
      if (p) deletedPhones.add(p);
    }
  }

  const map = new Map<string, CustomerDirectoryRow>();

  for (const acc of customerAccounts) {
    if (acc.deleted) continue;
    const emailKey = (acc.email || '').trim().toLowerCase();
    const phoneKey = (acc.phone || '').replace(/\D/g, '').slice(-10);
    const key = emailKey || phoneKey || acc.id;
    map.set(key, {
      key,
      accountId: acc.id,
      name: acc.name || 'Registered Customer',
      email: acc.email || '',
      phone: acc.phone || '',
      address: acc.address || '',
      city: acc.city || '',
      state: acc.state || '',
      pincode: acc.pincode || '',
      bikeModel: acc.bikeModel || '',
      notes: acc.notes,
      createdBy: acc.createdBy,
      createdAt: acc.createdAt,
      ordersCount: 0,
      orderIds: [],
      totalSpent: 0,
    });
  }

  for (const order of orders) {
    const emailKey = (order.customer.email || '').trim().toLowerCase();
    const phoneKey = (order.customer.phone || '').replace(/\D/g, '').slice(-10);

    const existing =
      (emailKey && map.get(emailKey)) ||
      (phoneKey && map.get(phoneKey)) ||
      Array.from(map.values()).find(
        (row) =>
          (emailKey && row.email.trim().toLowerCase() === emailKey) ||
          (phoneKey && row.phone.replace(/\D/g, '').slice(-10) === phoneKey)
      );

    if (existing) {
      existing.ordersCount += 1;
      existing.orderIds.push(order.id);
      if (order.orderStatus !== 'cancelled') {
        existing.totalSpent += order.total;
      }
      if (!existing.phone && order.customer.phone) existing.phone = order.customer.phone;
      if (!existing.email && order.customer.email) existing.email = order.customer.email;
      if (!existing.address && order.customer.street) existing.address = order.customer.street;
      if (!existing.city && order.customer.city) existing.city = order.customer.city;
      if (!existing.state && order.customer.state) existing.state = order.customer.state;
      if (!existing.pincode && order.customer.pincode) existing.pincode = order.customer.pincode;
      if (!existing.bikeModel && order.customer.bikeModel) existing.bikeModel = order.customer.bikeModel;
      if (!existing.lastOrderDate || order.date > existing.lastOrderDate) {
        existing.lastOrderDate = order.date;
      }
    } else {
      // Respect tombstones so deleted order-derived buyers never reappear in Customers Directory
      if (
        (emailKey && deletedEmails.has(emailKey)) ||
        (phoneKey && deletedPhones.has(phoneKey))
      ) {
        continue;
      }
      const key = emailKey || phoneKey || order.id;
      map.set(key, {
        key,
        name: order.customer.fullName || 'Customer',
        email: order.customer.email || '',
        phone: order.customer.phone || '',
        address: order.customer.street || '',
        city: order.customer.city || '',
        state: order.customer.state || '',
        pincode: order.customer.pincode || '',
        bikeModel: order.customer.bikeModel || '',
        ordersCount: 1,
        orderIds: [order.id],
        totalSpent: order.orderStatus !== 'cancelled' ? order.total : 0,
        lastOrderDate: order.date,
      });
    }
  }

  return Array.from(map.values()).sort((a, b) => {
    if (b.totalSpent !== a.totalSpent) return b.totalSpent - a.totalSpent;
    return a.name.localeCompare(b.name);
  });
}

interface AdminCustomersTabProps {
  customerAccounts: CustomerAccount[];
  orders: Order[];
  onAddCustomer: (
    input: Omit<CustomerAccount, 'id' | 'password' | 'createdAt'>
  ) => CustomerAccount;
  onUpdateCustomer: (
    accountId: string | null,
    updates: Partial<CustomerAccount>,
    options?: {
      syncOrders?: boolean;
      matchEmail?: string;
      matchPhone?: string;
      orderIds?: string[];
    }
  ) => CustomerAccount;
  onDeleteCustomer: (target: {
    accountId?: string;
    email?: string;
    phone?: string;
    name?: string;
    orderIds?: string[];
    deleteOrders?: boolean;
  }) => void;
  onNotify?: (message: string, subText?: string) => void;
  isExecutive?: boolean;
  isSuperAdmin?: boolean;
  onRequestChangeOrDelete?: (target: ChangeRequestTarget) => void;
}

interface CustomerFormState {
  name: string;
  phone: string;
  email: string;
  address: string;
  pincode: string;
  city: string;
  state: string;
  bikeModel: string;
  notes: string;
  syncOrders: boolean;
}

const EMPTY_FORM: CustomerFormState = {
  name: '',
  phone: '',
  email: '',
  address: '',
  pincode: '',
  city: '',
  state: '',
  bikeModel: '',
  notes: '',
  syncOrders: true,
};

export const AdminCustomersTab: React.FC<AdminCustomersTabProps> = ({
  customerAccounts,
  orders,
  onAddCustomer,
  onUpdateCustomer,
  onDeleteCustomer,
  onNotify,
  isExecutive = false,
  isSuperAdmin = false,
  onRequestChangeOrDelete,
}) => {
  const [search, setSearch] = useState('');
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingRow, setEditingRow] = useState<CustomerDirectoryRow | null>(null);
  const [form, setForm] = useState<CustomerFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [pinLoading, setPinLoading] = useState(false);
  const [pinHint, setPinHint] = useState<string | null>(null);

  const [deletingRow, setDeletingRow] = useState<CustomerDirectoryRow | null>(null);
  const [deleteWithOrders, setDeleteWithOrders] = useState(false);
  const saveFeedback = useSaveFeedback();
  const dlpProps = getExecutiveTableDlpProps(isExecutive);

  const customers = useMemo(
    () => buildActiveCustomerDirectory(customerAccounts, orders),
    [customerAccounts, orders]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.address.toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q) ||
        c.state.toLowerCase().includes(q) ||
        c.pincode.includes(q) ||
        c.bikeModel.toLowerCase().includes(q) ||
        (c.notes || '').toLowerCase().includes(q)
    );
  }, [customers, search]);

  // Auto-fill City & State when a valid 6-digit Indian PIN code is typed in the modal
  useEffect(() => {
    if (!isFormOpen) return;
    const cleanPin = form.pincode.replace(/\D/g, '').slice(0, 6);
    if (cleanPin.length !== 6) {
      setPinLoading(false);
      setPinHint(null);
      return;
    }

    const controller = new AbortController();
    setPinLoading(true);
    setPinHint(null);

    void lookupIndianPincode(cleanPin, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        if (res.valid && (res.city || res.state)) {
          setForm((prev) => ({
            ...prev,
            city: res.city || prev.city,
            state: res.state || prev.state,
          }));
          setPinHint(`Auto-filled: ${[res.city, res.state].filter(Boolean).join(', ')}`);
        } else if (res.error) {
          setPinHint(res.error);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setPinLoading(false);
      });

    return () => controller.abort();
  }, [form.pincode, isFormOpen]);

  const openAddModal = () => {
    setEditingRow(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setPinHint(null);
    setIsFormOpen(true);
  };

  const openEditModal = (row: CustomerDirectoryRow) => {
    if (isExecutive) return;
    setEditingRow(row);
    setForm({
      name: row.name,
      phone: row.phone,
      email: row.email,
      address: row.address,
      pincode: row.pincode,
      city: row.city,
      state: row.state,
      bikeModel: row.bikeModel,
      notes: row.notes || '',
      syncOrders: row.ordersCount > 0,
    });
    setFormError(null);
    setPinHint(null);
    setIsFormOpen(true);
  };

  const closeFormModal = () => {
    setIsFormOpen(false);
    setEditingRow(null);
    setFormError(null);
    setPinHint(null);
  };

  const handleSaveCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = form.name.trim();
    const cleanPhone = form.phone.trim();
    const cleanEmail = form.email.trim().toLowerCase();

    if (!cleanName) {
      setFormError('Customer name is required (ग्राहक का नाम दर्ज करें).');
      return;
    }
    if (!cleanPhone && !cleanEmail) {
      setFormError('Please enter at least a Mobile Number or Email address.');
      return;
    }

    setFormError(null);

    saveFeedback.runSave(() => {
      if (editingRow) {
        if (isExecutive) return;
        const updatedAcc = onUpdateCustomer(
          editingRow.accountId || null,
          {
            name: cleanName,
            phone: cleanPhone,
            email: cleanEmail,
            address: form.address.trim(),
            pincode: form.pincode.replace(/\D/g, '').slice(0, 6),
            city: form.city.trim(),
            state: form.state.trim(),
            bikeModel: form.bikeModel.trim(),
            notes: form.notes.trim(),
          },
          {
            syncOrders: form.syncOrders && editingRow.ordersCount > 0,
            matchEmail: editingRow.email,
            matchPhone: editingRow.phone,
            orderIds: editingRow.orderIds,
          }
        );
        setEditingRow((prev) =>
          prev
            ? {
                ...prev,
                accountId: updatedAcc.id,
                name: cleanName,
                phone: cleanPhone,
                email: cleanEmail,
                address: form.address.trim(),
                pincode: form.pincode.replace(/\D/g, '').slice(0, 6),
                city: form.city.trim(),
                state: form.state.trim(),
                bikeModel: form.bikeModel.trim(),
                notes: form.notes.trim(),
              }
            : prev
        );
        onNotify?.(
          `Saved successfully! Customer "${cleanName}" updated`,
          form.syncOrders && editingRow.ordersCount > 0
            ? `Directory & ${editingRow.ordersCount} linked order(s) updated & synced.`
            : 'Customer details saved to directory & cloud.'
        );
      } else {
        const created = onAddCustomer({
          name: cleanName,
          phone: cleanPhone,
          email: cleanEmail,
          address: form.address.trim(),
          pincode: form.pincode.replace(/\D/g, '').slice(0, 6),
          city: form.city.trim(),
          state: form.state.trim(),
          bikeModel: form.bikeModel.trim(),
          notes: form.notes.trim() || undefined,
        });
        if (isExecutive) {
          setForm(EMPTY_FORM);
          window.setTimeout(() => {
            closeFormModal();
          }, 450);
        } else {
          setEditingRow({
            key: cleanEmail || cleanPhone || created.id,
            accountId: created.id,
            name: cleanName,
            email: cleanEmail,
            phone: cleanPhone,
            address: form.address.trim(),
            city: form.city.trim(),
            state: form.state.trim(),
            pincode: form.pincode.replace(/\D/g, '').slice(0, 6),
            bikeModel: form.bikeModel.trim(),
            notes: form.notes.trim() || undefined,
            ordersCount: 0,
            orderIds: [],
            totalSpent: 0,
          });
        }
        onNotify?.(
          `Saved successfully! Customer "${cleanName}" added`,
          'New customer saved to Customers Directory.'
        );
      }
    });
  };

  const openDeleteModal = (row: CustomerDirectoryRow) => {
    if (isExecutive) return;
    setDeletingRow(row);
    setDeleteWithOrders(false);
  };

  const handleConfirmDelete = () => {
    if (isExecutive || !deletingRow) return;
    const name = deletingRow.name;
    const count = deletingRow.ordersCount;
    onDeleteCustomer({
      accountId: deletingRow.accountId,
      email: deletingRow.email,
      phone: deletingRow.phone,
      name: deletingRow.name,
      orderIds: deletingRow.orderIds,
      deleteOrders: deleteWithOrders,
    });
    setDeletingRow(null);
    setDeleteWithOrders(false);
    onNotify?.(
      `✓ Customer "${name}" deleted!`,
      deleteWithOrders && count > 0
        ? `Removed from Customers Directory along with ${count} associated order(s).`
        : count > 0
          ? 'Removed from Customers Directory (order history safely preserved).'
          : 'Permanently removed from Customers Directory.'
    );
  };

  return (
    <div className="space-y-4">
      <div className="bg-[#141822] p-4 rounded-xl border border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Users className="w-4 h-4 text-red-500" />
            <span>Customers Directory ({customers.length})</span>
          </h3>
          <p className="text-xs text-slate-400">
            {isExecutive
              ? 'View customer directory and add new customer records.'
              : 'Add, edit, or delete customers across registered accounts and checkout buyers.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-72">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search customers"
              className="w-full pl-9 pr-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:border-red-500"
            />
          </div>

          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-lg transition-colors shadow-sm cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Customer</span>
          </button>
        </div>
      </div>

      <div className="bg-[#141822] border border-slate-800 rounded-xl overflow-hidden shadow-lg">
        <div
          className={`overflow-x-auto ${dlpProps.className}`}
          onCopy={dlpProps.onCopy}
          onCut={dlpProps.onCut}
          onContextMenu={dlpProps.onContextMenu}
        >
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900/90 text-slate-400 border-b border-slate-800 uppercase tracking-wider font-semibold">
              <tr>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Contact</th>
                <th className="py-3 px-4">Address &amp; Location</th>
                <th className="py-3 px-4">Bike Model</th>
                <th className="py-3 px-4 text-right">Orders &amp; Spend</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    {customers.length === 0 ? 'No customers yet' : 'No matching customers found.'}
                  </td>
                </tr>
              ) : (
                filtered.map((c) => (
                  <tr key={c.key} className="hover:bg-slate-900/40 transition-colors">
                    <td className="py-3 px-4">
                      <span className="font-bold text-white block">{c.name}</span>
                      {c.lastOrderDate && (
                        <span className="text-[10px] text-slate-500 block">
                          Last order: {new Date(c.lastOrderDate).toLocaleDateString('en-IN')}
                        </span>
                      )}
                      {isSuperAdmin && c.createdBy && (
                        <span className="text-[10px] text-slate-500 block">
                          Created by: {c.createdBy}
                        </span>
                      )}
                      {c.notes && (
                        <span className="inline-flex items-center gap-1 text-[10px] text-amber-300/90 mt-0.5 max-w-[200px] truncate">
                          <StickyNote className="w-2.5 h-2.5 shrink-0" />
                          <span className="truncate">{c.notes}</span>
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 space-y-0.5">
                      {c.phone && (
                        <span className="flex items-center gap-1.5 text-slate-200 font-mono">
                          <Phone className="w-3 h-3 text-red-400 shrink-0" />
                          {isExecutive ? maskPhone(c.phone) : c.phone}
                        </span>
                      )}
                      {c.email && (
                        <span className="flex items-center gap-1.5 text-slate-400">
                          <Mail className="w-3 h-3 text-slate-500 shrink-0" />
                          {isExecutive ? maskEmail(c.email) : c.email}
                        </span>
                      )}
                      {!c.phone && !c.email && <span className="text-slate-500">—</span>}
                    </td>
                    <td className="py-3 px-4 text-slate-300 max-w-[240px]">
                      {c.address && (
                        <span className="block text-[11px] text-slate-300 truncate" title={c.address}>
                          {c.address}
                        </span>
                      )}
                      {c.city || c.state || c.pincode ? (
                        <span className="flex items-center gap-1.5 text-slate-400">
                          <MapPin className="w-3 h-3 text-slate-500 shrink-0" />
                          <span>
                            {[c.city, c.state].filter(Boolean).join(', ')}
                            {c.pincode ? ` - ${c.pincode}` : ''}
                          </span>
                        </span>
                      ) : !c.address ? (
                        <span className="text-slate-500">—</span>
                      ) : null}
                    </td>
                    <td className="py-3 px-4 text-amber-300">
                      {c.bikeModel ? (
                        <span className="inline-flex items-center gap-1.5">
                          <Bike className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          <span>{c.bikeModel}</span>
                        </span>
                      ) : (
                        <span className="text-slate-500">—</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 text-emerald-400 font-bold text-sm">
                        ₹{c.totalSpent.toLocaleString('en-IN')}
                      </span>
                      <span className="flex items-center justify-end gap-1 text-[11px] text-slate-400">
                        <ShoppingBag className="w-3 h-3" />
                        {c.ordersCount} order{c.ordersCount === 1 ? '' : 's'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {isExecutive ? (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                onRequestChangeOrDelete?.({
                                  itemType: 'customer',
                                  actionType: 'edit',
                                  itemId: c.accountId || c.key,
                                  itemName: `${c.name}${c.phone ? ` (${maskPhone(c.phone)})` : ''}`,
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-950/80 hover:bg-sky-900 text-sky-300 border border-sky-800 text-[11px] font-semibold transition-colors cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" />
                              <span>Request Change</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onRequestChangeOrDelete?.({
                                  itemType: 'customer',
                                  actionType: 'delete',
                                  itemId: c.accountId || c.key,
                                  itemName: `${c.name}${c.phone ? ` (${maskPhone(c.phone)})` : ''}`,
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-950/80 hover:bg-rose-900 text-rose-300 border border-rose-800 text-[11px] font-semibold transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Request Delete</span>
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditModal(c)}
                              title="Edit Customer"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-amber-500/20 text-amber-300 border border-slate-700 hover:border-amber-500/50 text-[11px] font-semibold transition-colors cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openDeleteModal(c)}
                              title="Delete Customer"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-red-500/20 text-red-400 border border-slate-700 hover:border-red-500/50 text-[11px] font-semibold transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Delete</span>
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Customer Modal */}
      {isFormOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="bg-[#141822] border border-slate-700 rounded-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 sticky top-0 bg-[#141822] z-10">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Users className="w-4 h-4 text-red-500" />
                  <span>{editingRow ? 'Edit Customer Details' : 'Add New Customer'}</span>
                </h3>
                <p className="text-[11px] text-slate-400">
                  {editingRow
                    ? 'Update contact, delivery address, bike model, or admin notes.'
                    : 'Add a regular workshop, wholesale, or direct customer to your directory.'}
                </p>
              </div>
              <button
                type="button"
                onClick={closeFormModal}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCustomer} className="p-5 space-y-4">
              {formError && (
                <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/40 text-xs text-red-300">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Full Name <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="Full Name"
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:border-red-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Mobile Number
                  </label>
                  <input
                    type="tel"
                    value={form.phone}
                    onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                    placeholder="Mobile Number"
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:border-red-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                    placeholder="Email"
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:border-red-500"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Street Address
                  </label>
                  <input
                    type="text"
                    value={form.address}
                    onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                    placeholder="Street Address"
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:border-red-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    PIN Code
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={form.pincode}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          pincode: e.target.value.replace(/\D/g, '').slice(0, 6),
                        }))
                      }
                      placeholder="PIN Code"
                      className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white font-mono focus:outline-none focus:border-red-500"
                    />
                    {pinLoading && (
                      <Loader2 className="w-3.5 h-3.5 text-amber-400 animate-spin absolute right-3 top-1/2 -translate-y-1/2" />
                    )}
                  </div>
                  {pinHint && (
                    <p className="text-[10px] text-emerald-400 mt-1">{pinHint}</p>
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    City
                  </label>
                  <input
                    type="text"
                    value={form.city}
                    onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
                    placeholder="City"
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:border-red-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    State
                  </label>
                  <input
                    type="text"
                    value={form.state}
                    onChange={(e) => setForm((f) => ({ ...f, state: e.target.value }))}
                    placeholder="State"
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:border-red-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Bike / Vehicle Model
                  </label>
                  <input
                    type="text"
                    value={form.bikeModel}
                    onChange={(e) => setForm((f) => ({ ...f, bikeModel: e.target.value }))}
                    placeholder="Bike Model"
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:border-red-500"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Admin Notes
                  </label>
                  <textarea
                    rows={2}
                    value={form.notes}
                    onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                    placeholder="Admin Notes"
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:border-red-500 resize-none"
                  />
                </div>
              </div>

              {editingRow && editingRow.ordersCount > 0 && (
                <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-900/90 border border-slate-700/80 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.syncOrders}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, syncOrders: e.target.checked }))
                    }
                    className="mt-0.5 rounded border-slate-600 bg-slate-800 text-red-500 focus:ring-red-500"
                  />
                  <span className="text-[11px] text-slate-300 leading-relaxed">
                    <strong className="text-white block">
                      Also update contact &amp; address on {editingRow.ordersCount} linked order
                      {editingRow.ordersCount === 1 ? '' : 's'}
                    </strong>
                    Keeps your Customers Directory and Order shipping contact in sync.
                  </span>
                </label>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-slate-800">
                <div className="text-[11px]">
                  {saveFeedback.isSaved ? (
                    <span className="inline-flex items-center gap-1.5 text-emerald-400 font-bold">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>Saved successfully!</span>
                    </span>
                  ) : (
                    <span className="text-slate-400">Saves directly without closing.</span>
                  )}
                </div>
                <div className="flex items-center gap-2.5 ml-auto">
                  <button
                    type="button"
                    onClick={closeFormModal}
                    className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Close
                  </button>
                  <AdminSaveButton
                    type="submit"
                    state={saveFeedback.state}
                    label={editingRow ? 'Save Changes' : 'Save Customer'}
                  />
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Customer Confirmation Modal (Super Admin only) */}
      {!isExecutive && deletingRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="bg-[#141822] border border-red-500/40 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden">
            <div className="p-5 space-y-4">
              <div className="flex items-start gap-3">
                <div className="p-2.5 rounded-xl bg-red-500/15 border border-red-500/30 shrink-0">
                  <AlertTriangle className="w-5 h-5 text-red-400" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">Delete Customer?</h3>
                  <p className="text-xs text-slate-300 mt-1">
                    Are you sure you want to remove{' '}
                    <span className="font-bold text-white">{deletingRow.name}</span> from the
                    Customers Directory?
                  </p>
                  <div className="mt-2 text-[11px] text-slate-400 space-y-0.5">
                    {deletingRow.phone && <div>Phone: {deletingRow.phone}</div>}
                    {deletingRow.email && <div>Email: {deletingRow.email}</div>}
                    {deletingRow.ordersCount > 0 && (
                      <div className="text-amber-300 font-medium">
                        Linked Orders: {deletingRow.ordersCount} (₹
                        {deletingRow.totalSpent.toLocaleString('en-IN')})
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {deletingRow.ordersCount > 0 && (
                <div className="space-y-2.5">
                  <p className="text-[11px] text-slate-400 bg-slate-900/90 border border-slate-800 rounded-lg p-2.5">
                    By default, only the customer entry is removed from this directory while their{' '}
                    <strong className="text-slate-200">{deletingRow.ordersCount}</strong> order
                    {deletingRow.ordersCount === 1 ? '' : 's'} remain safely in your sales history.
                  </p>

                  <label className="flex items-start gap-2.5 p-2.5 rounded-lg bg-red-950/30 border border-red-500/30 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={deleteWithOrders}
                      onChange={(e) => setDeleteWithOrders(e.target.checked)}
                      className="mt-0.5 rounded border-red-500/60 bg-slate-900 text-red-600 focus:ring-red-500"
                    />
                    <span className="text-[11px] text-red-200 leading-relaxed">
                      Also permanently delete all{' '}
                      <strong>{deletingRow.ordersCount}</strong> associated order
                      {deletingRow.ordersCount === 1 ? '' : 's'} from Order History
                    </span>
                  </label>
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setDeletingRow(null);
                    setDeleteWithOrders(false);
                  }}
                  className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Customer</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
