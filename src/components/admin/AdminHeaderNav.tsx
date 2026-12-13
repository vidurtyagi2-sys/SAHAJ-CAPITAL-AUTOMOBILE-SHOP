import React from 'react';
import { BrandLogo } from '../BrandLogo';
import {
  LayoutDashboard,
  Package,
  ShoppingCart,
  Settings,
  X,
  Banknote,
  Users,
  UserCheck,
  BookOpen,
} from 'lucide-react';

export type AdminTabKey =
  | 'dashboard'
  | 'products'
  | 'orders'
  | 'cod_report'
  | 'customers'
  | 'team'
  | 'blog'
  | 'settings';

interface AdminHeaderNavProps {
  storeName: string;
  activeTab: AdminTabKey;
  onSelectTab: (tab: AdminTabKey) => void;
  productsCount: number;
  ordersCount: number;
  pendingOrdersCount: number;
  codOrdersCount: number;
  customersCount: number;
  teamCount: number;
  blogsCount: number;
  onClose: () => void;
}

export const AdminTopBar: React.FC<{ storeName: string; onClose: () => void }> = ({
  storeName,
  onClose,
}) => (
  <div className="bg-[#141822] border-b border-slate-800 px-4 sm:px-8 py-3.5 flex items-center justify-between">
    <div className="flex items-center gap-3">
      <BrandLogo size="sm" />
      <div>
        <h1 className="text-base font-bold text-white flex items-center gap-2">
          <span>{storeName} - Admin Portal</span>
          <span className="text-[10px] bg-amber-500/20 text-amber-300 font-mono px-2 py-0.5 rounded">
            OWNER MODE
          </span>
        </h1>
        <p className="text-xs text-slate-400">
          Inventory, 4-photo multi-angle upload, team &amp; blog management, pricing and customer orders
        </p>
      </div>
    </div>

    <button
      onClick={onClose}
      className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white rounded-lg border border-slate-700 flex items-center gap-1.5 transition-colors"
    >
      <span>Exit to Customer Storefront</span>
      <X className="w-4 h-4" />
    </button>
  </div>
);

export const AdminTabBar: React.FC<Omit<AdminHeaderNavProps, 'storeName' | 'onClose'>> = ({
  activeTab,
  onSelectTab,
  productsCount,
  ordersCount,
  pendingOrdersCount,
  codOrdersCount,
  customersCount,
  teamCount,
  blogsCount,
}) => {
  const tabClass = (key: AdminTabKey) =>
    `px-4 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
      activeTab === key
        ? 'bg-red-600 text-white shadow-md'
        : 'bg-slate-900 text-slate-300 hover:text-white border border-slate-800'
    }`;

  return (
    <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-3">
      <button onClick={() => onSelectTab('products')} className={tabClass('products')}>
        <Package className="w-4 h-4" />
        <span>Spare Parts Inventory ({productsCount})</span>
      </button>

      <button onClick={() => onSelectTab('orders')} className={`${tabClass('orders')} relative`}>
        <ShoppingCart className="w-4 h-4" />
        <span>Orders &amp; Shipping ({ordersCount})</span>
        {pendingOrdersCount > 0 && (
          <span className="bg-amber-400 text-slate-950 text-[10px] font-black px-1.5 py-0.2 rounded-full">
            {pendingOrdersCount} new
          </span>
        )}
      </button>

      <button onClick={() => onSelectTab('cod_report')} className={tabClass('cod_report')}>
        <Banknote className="w-4 h-4" />
        <span>COD Report ({codOrdersCount})</span>
      </button>

      <button onClick={() => onSelectTab('customers')} className={tabClass('customers')}>
        <Users className="w-4 h-4" />
        <span>Customers ({customersCount})</span>
      </button>

      <button onClick={() => onSelectTab('team')} className={tabClass('team')}>
        <UserCheck className="w-4 h-4" />
        <span>Our Team ({teamCount})</span>
      </button>

      <button onClick={() => onSelectTab('blog')} className={tabClass('blog')}>
        <BookOpen className="w-4 h-4" />
        <span>Auto Care Blog ({blogsCount})</span>
      </button>

      <button onClick={() => onSelectTab('dashboard')} className={tabClass('dashboard')}>
        <LayoutDashboard className="w-4 h-4" />
        <span>Sales Dashboard &amp; Analytics</span>
      </button>

      <button onClick={() => onSelectTab('settings')} className={tabClass('settings')}>
        <Settings className="w-4 h-4" />
        <span>Store &amp; UPI Settings</span>
      </button>
    </div>
  );
};
