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
  Store,
  RotateCcw,
  UserCog,
  ClipboardCheck,
  LogOut,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { StaffSession } from '../../types';
import { SUPER_ADMIN_EMAIL } from '../../utils/rbac';

export type AdminTabKey =
  | 'dashboard'
  | 'products'
  | 'orders'
  | 'returns'
  | 'walkin_sales'
  | 'cod_report'
  | 'customers'
  | 'team'
  | 'blog'
  | 'settings'
  | 'team_staff'
  | 'approvals'
  | 'recycle_bin';

interface AdminHeaderNavProps {
  storeName: string;
  activeTab: AdminTabKey;
  onSelectTab: (tab: AdminTabKey) => void;
  productsCount: number;
  ordersCount: number;
  deletedOrdersCount: number;
  returnsCount: number;
  pendingReturnsCount: number;
  walkInSalesCount: number;
  pendingOrdersCount: number;
  codOrdersCount: number;
  customersCount: number;
  teamCount: number;
  blogsCount: number;
  pendingApprovalsCount: number;
  isSuperAdmin: boolean;
  isExecutive: boolean;
  staffSession: StaffSession | null;
  onClose: () => void;
  onLogoutStaff?: () => void;
}

export const AdminTopBar: React.FC<{
  storeName: string;
  isSuperAdmin: boolean;
  isExecutive: boolean;
  staffSession: StaffSession | null;
  onClose: () => void;
  onLogoutStaff?: () => void;
}> = ({ storeName, isSuperAdmin, isExecutive, staffSession, onClose, onLogoutStaff }) => (
  <div className="bg-[#141822] border-b border-slate-800 px-4 sm:px-6 lg:px-8 py-3.5 flex items-center justify-between gap-3">
    <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
      <div className="bg-white rounded-xl px-2 py-1 shadow-sm border border-slate-200/80 shrink-0 flex items-center justify-center">
        <BrandLogo size="sm" />
      </div>
      <div className="min-w-0">
        <h1 className="text-xs sm:text-base font-extrabold text-white flex flex-wrap items-center gap-1.5 sm:gap-2">
          <span className="truncate">{storeName} Admin</span>
          {isSuperAdmin ? (
            <span className="text-[9.5px] sm:text-[10px] bg-amber-500/20 text-amber-300 font-mono px-1.5 sm:px-2 py-0.5 rounded shrink-0 inline-flex items-center gap-1">
              <ShieldCheck className="w-3 h-3" />
              <span>SUPER ADMIN · {SUPER_ADMIN_EMAIL}</span>
            </span>
          ) : (
            <span className="text-[9.5px] sm:text-[10px] bg-sky-500/20 text-sky-300 font-mono px-1.5 sm:px-2 py-0.5 rounded shrink-0">
              EXECUTIVE (VIEW + ADD ONLY)
            </span>
          )}
        </h1>
        <p className="text-[11px] sm:text-xs text-slate-400 truncate">
          {isExecutive && staffSession
            ? `Signed in as ${staffSession.staff.name} (${staffSession.staff.email}) · Sensitive fields masked & exports disabled`
            : 'Inventory, Orders, Walk-In Sales, Team, Approvals & Store Controls'}
        </p>
      </div>
    </div>

    <div className="flex items-center gap-2 shrink-0">
      {isExecutive && onLogoutStaff && (
        <button
          type="button"
          onClick={onLogoutStaff}
          className="px-2.5 sm:px-3 py-1.5 bg-rose-600/20 hover:bg-rose-600/30 text-xs font-bold text-rose-300 rounded-lg border border-rose-500/40 flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Sign Out</span>
        </button>
      )}
      <button
        type="button"
        onClick={onClose}
        className="px-2.5 sm:px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white rounded-lg border border-slate-700 flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
      >
        <span className="hidden sm:inline">Exit to Storefront</span>
        <span className="sm:hidden">Exit</span>
        <X className="w-4 h-4" />
      </button>
    </div>
  </div>
);

export const AdminTabBar: React.FC<
  Omit<AdminHeaderNavProps, 'storeName' | 'onClose' | 'staffSession' | 'onLogoutStaff'>
> = ({
  activeTab,
  onSelectTab,
  productsCount,
  ordersCount,
  deletedOrdersCount,
  returnsCount,
  pendingReturnsCount,
  walkInSalesCount,
  pendingOrdersCount,
  codOrdersCount,
  customersCount,
  teamCount,
  blogsCount,
  pendingApprovalsCount,
  isSuperAdmin,
  isExecutive,
}) => {
  const tabClass = (key: AdminTabKey) =>
    `px-4 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0 ${
      activeTab === key
        ? 'bg-red-600 text-white shadow-md'
        : 'bg-slate-900 text-slate-300 hover:text-white border border-slate-800'
    }`;

  return (
    <div className="w-full max-w-full flex items-center gap-2 overflow-x-auto sm:flex-wrap border-b border-slate-800 pb-3">
      {isSuperAdmin && !isExecutive && (
        <button type="button" onClick={() => onSelectTab('dashboard')} className={tabClass('dashboard')}>
          <LayoutDashboard className="w-4 h-4" />
          <span>Total Sales Dashboard</span>
        </button>
      )}

      <button type="button" onClick={() => onSelectTab('walkin_sales')} className={tabClass('walkin_sales')}>
        <Store className="w-4 h-4" />
        <span>Walk-In Shop Sales ({walkInSalesCount})</span>
      </button>

      <button type="button" onClick={() => onSelectTab('orders')} className={`${tabClass('orders')} relative`}>
        <ShoppingCart className="w-4 h-4" />
        <span>Website Orders ({ordersCount})</span>
        {pendingOrdersCount > 0 && (
          <span className="bg-amber-400 text-slate-950 text-[10px] font-black px-1.5 py-0.2 rounded-full">
            {pendingOrdersCount} new
          </span>
        )}
      </button>

      <button type="button" onClick={() => onSelectTab('returns')} className={`${tabClass('returns')} relative`}>
        <RotateCcw className="w-4 h-4" />
        <span>Returns &amp; Exchanges ({returnsCount})</span>
        {pendingReturnsCount > 0 && (
          <span className="bg-amber-400 text-slate-950 text-[10px] font-black px-1.5 py-0.2 rounded-full">
            {pendingReturnsCount} review
          </span>
        )}
      </button>

      <button type="button" onClick={() => onSelectTab('products')} className={tabClass('products')}>
        <Package className="w-4 h-4" />
        <span>Spare Parts Inventory ({productsCount})</span>
      </button>

      <button type="button" onClick={() => onSelectTab('cod_report')} className={tabClass('cod_report')}>
        <Banknote className="w-4 h-4" />
        <span>COD Report ({codOrdersCount})</span>
      </button>

      <button type="button" onClick={() => onSelectTab('customers')} className={tabClass('customers')}>
        <Users className="w-4 h-4" />
        <span>Customers ({customersCount})</span>
      </button>

      {isSuperAdmin && !isExecutive && (
        <>
          <button type="button" onClick={() => onSelectTab('approvals')} className={`${tabClass('approvals')} relative`}>
            <ClipboardCheck className="w-4 h-4" />
            <span>Approval Requests</span>
            {pendingApprovalsCount > 0 && (
              <span className="bg-amber-400 text-slate-950 text-[10px] font-black px-1.5 py-0.2 rounded-full">
                {pendingApprovalsCount} pending
              </span>
            )}
          </button>

          <button type="button" onClick={() => onSelectTab('team_staff')} className={tabClass('team_staff')}>
            <UserCog className="w-4 h-4" />
            <span>Team / Staff</span>
          </button>

          <button type="button" onClick={() => onSelectTab('team')} className={tabClass('team')}>
            <UserCheck className="w-4 h-4" />
            <span>Our Team ({teamCount})</span>
          </button>

          <button type="button" onClick={() => onSelectTab('blog')} className={tabClass('blog')}>
            <BookOpen className="w-4 h-4" />
            <span>Auto Care Blog ({blogsCount})</span>
          </button>

          <button type="button" onClick={() => onSelectTab('recycle_bin')} className={`${tabClass('recycle_bin')} relative`}>
            <Trash2 className="w-4 h-4" />
            <span>Recycle Bin</span>
            {deletedOrdersCount > 0 && (
              <span className="bg-rose-500 text-white text-[10px] font-black px-1.5 py-0.2 rounded-full">
                {deletedOrdersCount}
              </span>
            )}
          </button>

          <button type="button" onClick={() => onSelectTab('settings')} className={tabClass('settings')}>
            <Settings className="w-4 h-4" />
            <span>Store &amp; UPI Settings</span>
          </button>
        </>
      )}
    </div>
  );
};

