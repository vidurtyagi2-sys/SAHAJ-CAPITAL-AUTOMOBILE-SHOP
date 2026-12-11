import React, { useMemo, useState } from 'react';
import { CustomerAccount, Order } from '../../types';
import { Users, Search, Phone, Mail, MapPin, Bike, ShoppingBag } from 'lucide-react';

interface AdminCustomersTabProps {
  customerAccounts: CustomerAccount[];
  orders: Order[];
}

interface CustomerRow {
  key: string;
  name: string;
  email: string;
  phone: string;
  city: string;
  state: string;
  pincode: string;
  bikeModel: string;
  ordersCount: number;
  totalSpent: number;
  lastOrderDate?: string;
}

export const AdminCustomersTab: React.FC<AdminCustomersTabProps> = ({
  customerAccounts,
  orders,
}) => {
  const [search, setSearch] = useState('');

  const customers = useMemo<CustomerRow[]>(() => {
    const map = new Map<string, CustomerRow>();

    for (const acc of customerAccounts) {
      const key = (acc.email || acc.phone || acc.id).trim().toLowerCase();
      map.set(key, {
        key,
        name: acc.name || 'Registered Customer',
        email: acc.email || '',
        phone: acc.phone || '',
        city: acc.city || '',
        state: acc.state || '',
        pincode: acc.pincode || '',
        bikeModel: acc.bikeModel || '',
        ordersCount: 0,
        totalSpent: 0,
      });
    }

    for (const order of orders) {
      const emailKey = (order.customer.email || '').trim().toLowerCase();
      const phoneKey = (order.customer.phone || '').replace(/\D/g, '').slice(-10);
      const existing =
        (emailKey && map.get(emailKey)) ||
        Array.from(map.values()).find(
          (row) => phoneKey && row.phone.replace(/\D/g, '').slice(-10) === phoneKey
        );

      if (existing) {
        existing.ordersCount += 1;
        if (order.orderStatus !== 'cancelled') {
          existing.totalSpent += order.total;
        }
        if (!existing.phone && order.customer.phone) existing.phone = order.customer.phone;
        if (!existing.city && order.customer.city) existing.city = order.customer.city;
        if (!existing.pincode && order.customer.pincode) existing.pincode = order.customer.pincode;
        if (!existing.bikeModel && order.customer.bikeModel) existing.bikeModel = order.customer.bikeModel;
        if (!existing.lastOrderDate || order.date > existing.lastOrderDate) {
          existing.lastOrderDate = order.date;
        }
      } else {
        const key = emailKey || phoneKey || order.id;
        map.set(key, {
          key,
          name: order.customer.fullName || 'Customer',
          email: order.customer.email || '',
          phone: order.customer.phone || '',
          city: order.customer.city || '',
          state: order.customer.state || '',
          pincode: order.customer.pincode || '',
          bikeModel: order.customer.bikeModel || '',
          ordersCount: 1,
          totalSpent: order.orderStatus !== 'cancelled' ? order.total : 0,
          lastOrderDate: order.date,
        });
      }
    }

    return Array.from(map.values()).sort((a, b) => b.totalSpent - a.totalSpent);
  }, [customerAccounts, orders]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q) ||
        c.pincode.includes(q) ||
        c.bikeModel.toLowerCase().includes(q)
    );
  }, [customers, search]);

  return (
    <div className="space-y-4">
      <div className="bg-[#141822] p-4 rounded-xl border border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Users className="w-4 h-4 text-red-500" />
            <span>Customers Directory ({customers.length})</span>
          </h3>
          <p className="text-xs text-slate-400">
            All registered accounts and checkout buyers across SAHAJ CAPITAL AUTOMOBILE.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, phone, email, pincode..."
            className="w-full pl-9 pr-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:border-red-500"
          />
        </div>
      </div>

      <div className="bg-[#141822] border border-slate-800 rounded-xl overflow-hidden shadow-lg">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900/90 text-slate-400 border-b border-slate-800 uppercase tracking-wider font-semibold">
              <tr>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Contact</th>
                <th className="py-3 px-4">Location</th>
                <th className="py-3 px-4">Bike Model</th>
                <th className="py-3 px-4 text-right">Orders &amp; Spend</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-400">
                    No matching customers found.
                  </td>
                </tr>
              ) : (
                filtered.map((c) => (
                  <tr key={c.key} className="hover:bg-slate-900/40 transition-colors">
                    <td className="py-3 px-4">
                      <span className="font-bold text-white block">{c.name}</span>
                      {c.lastOrderDate && (
                        <span className="text-[10px] text-slate-500">
                          Last order: {new Date(c.lastOrderDate).toLocaleDateString('en-IN')}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 space-y-0.5">
                      {c.phone && (
                        <span className="flex items-center gap-1.5 text-slate-200 font-mono">
                          <Phone className="w-3 h-3 text-red-400" />
                          {c.phone}
                        </span>
                      )}
                      {c.email && (
                        <span className="flex items-center gap-1.5 text-slate-400">
                          <Mail className="w-3 h-3 text-slate-500" />
                          {c.email}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-300">
                      {c.city || c.pincode ? (
                        <span className="flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                          <span>
                            {[c.city, c.state].filter(Boolean).join(', ')}
                            {c.pincode ? ` - ${c.pincode}` : ''}
                          </span>
                        </span>
                      ) : (
                        <span className="text-slate-500">—</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-amber-300">
                      {c.bikeModel ? (
                        <span className="inline-flex items-center gap-1.5">
                          <Bike className="w-3.5 h-3.5 text-amber-400" />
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
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
