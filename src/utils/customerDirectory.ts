import { CustomerAccount, Order } from '../types';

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
