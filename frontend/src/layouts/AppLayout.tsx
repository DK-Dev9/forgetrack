import React, { useState, useEffect, useMemo } from 'react';
import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Factory,
  PackageCheck,
  Boxes,
  Layers,
  FileSpreadsheet,
  Users,
  History,
  LogOut,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ShieldCheck,
  Building2,
  Menu,
  X,
  ClipboardList,
  CheckCircle2,
  TrendingDown,
  BarChart3,
  ShoppingCart,
  ShoppingBag,
  Receipt,
  FileText,
  UserCheck,
  Truck,
  Wallet,
  Banknote,
  IdCard,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Badge } from '../components/ui/Badge';
import { UserRole } from '../types';

interface NavItem {
  label: string;
  path: string;
  icon: React.ElementType;
  show: boolean;
  /** Exact pathname match (plus optional query check) instead of startsWith */
  exact?: boolean;
  /** Additional regex or prefix match for detail pages */
  activeMatch?: (pathname: string, search: string) => boolean;
}

interface NavGroup {
  id: string;
  label: string;
  icon: React.ElementType;
  items: NavItem[];
}

const STORAGE_KEY = 'forgetrack_sidebar_collapsed_groups';

export const AppLayout: React.FC = () => {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const {
    user,
    logout,
    quickDemoLogin,
    isAdmin,
    isManager,
    isStorekeeper,
    isOperator,
    isViewer,
    canManageUsers,
    canAccessCosts,
  } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [switching, setSwitching] = useState(false);

  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore storage errors
    }
    return {};
  });

  const handleRoleSwitch = async (role: UserRole) => {
    setSwitching(true);
    try {
      await quickDemoLogin(role);
      navigate('/');
    } finally {
      setSwitching(false);
    }
  };

  const navGroups: NavGroup[] = useMemo(
    () => [
      {
        id: 'overview',
        label: 'Overview',
        icon: LayoutDashboard,
        items: [
          {
            label: 'Dashboard',
            path: '/',
            icon: LayoutDashboard,
            show: true,
            exact: true,
          },
        ],
      },
      {
        id: 'sales',
        label: 'Sales & Billing',
        icon: ShoppingCart,
        items: [
          {
            label: 'Sales Orders',
            path: '/sales/orders',
            icon: ShoppingCart,
            show: !isOperator,
            activeMatch: (p) => p === '/sales/orders' || p.startsWith('/sales/orders/'),
          },
          {
            label: 'Customer Invoices',
            path: '/billing/invoices',
            icon: Receipt,
            show: !isOperator,
            activeMatch: (p) => p === '/billing/invoices' || p.startsWith('/billing/invoices/'),
          },
          {
            label: 'Customers',
            path: '/sales/customers',
            icon: UserCheck,
            show: !isOperator,
            exact: true,
          },
        ],
      },
      {
        id: 'purchasing',
        label: 'Purchasing',
        icon: ShoppingBag,
        items: [
          {
            label: 'Purchase Orders',
            path: '/purchasing/orders',
            icon: ShoppingBag,
            show: !isOperator,
            activeMatch: (p) => p === '/purchasing/orders' || p.startsWith('/purchasing/orders/'),
          },
          {
            label: 'Vendor Bills',
            path: '/billing/bills',
            icon: FileText,
            show: !isOperator,
            activeMatch: (p) => p === '/billing/bills' || p.startsWith('/billing/bills/'),
          },
          {
            label: 'Vendors',
            path: '/purchasing/vendors',
            icon: Truck,
            show: !isOperator,
            exact: true,
          },
        ],
      },
      {
        id: 'inventory',
        label: 'Inventory',
        icon: Boxes,
        items: [
          {
            label: 'Items & Materials',
            path: '/inventory/items',
            icon: PackageCheck,
            show: !isOperator,
            exact: true,
          },
          {
            label: 'Stock Balances',
            path: '/inventory/balances',
            icon: Boxes,
            show: !isOperator,
            exact: true,
          },
          {
            label: 'Inventory Ledger',
            path: '/inventory/ledger',
            icon: History,
            show: isStorekeeper || isManager || isAdmin,
            exact: true,
          },
          {
            label: 'Reconciliation',
            path: '/inventory/reconciliation',
            icon: CheckCircle2,
            show: isStorekeeper || isAdmin,
            exact: true,
          },
        ],
      },
      {
        id: 'manufacturing',
        label: 'Manufacturing',
        icon: Factory,
        items: [
          {
            label: 'Production Orders',
            path: '/production',
            icon: Factory,
            show: true,
            activeMatch: (p, s) =>
              (p === '/production' && !s.includes('assigned_to_me=true')) ||
              (p.startsWith('/production/') && p !== '/production/'),
          },
          {
            label: 'My Assigned Work',
            path: '/production?assigned_to_me=true',
            icon: ClipboardList,
            show: isOperator || isManager || isAdmin,
            activeMatch: (p, s) => p === '/production' && s.includes('assigned_to_me=true'),
          },
          {
            label: 'Products',
            path: '/products',
            icon: Layers,
            show: !isOperator,
            exact: true,
          },
          {
            label: 'Bills of Materials',
            path: '/products/boms',
            icon: FileSpreadsheet,
            show: !isOperator,
            activeMatch: (p) => p === '/products/boms' || p.startsWith('/products/boms/'),
          },
        ],
      },
      {
        id: 'hr',
        label: 'HR & Payroll',
        icon: IdCard,
        items: [
          {
            label: 'Employees',
            path: '/hr/employees',
            icon: IdCard,
            show: isAdmin || isManager || isViewer,
            activeMatch: (p) => p === '/hr/employees' || p.startsWith('/hr/employees/'),
          },
          {
            label: 'Upad / Advances',
            path: '/hr/advances',
            icon: Wallet,
            show: isAdmin || isManager || isViewer,
            exact: true,
          },
          {
            label: 'Salary Payments',
            path: '/hr/payroll',
            icon: Banknote,
            show: isAdmin || isManager || isViewer,
            exact: true,
          },
        ],
      },
      {
        id: 'reports',
        label: 'Reports & Costs',
        icon: BarChart3,
        items: [
          {
            label: 'Material Variance',
            path: '/reports/material-variance',
            icon: TrendingDown,
            show: !isViewer,
            exact: true,
          },
          {
            label: 'Production Costing',
            path: '/reports/production-costs',
            icon: BarChart3,
            show: canAccessCosts,
            exact: true,
          },
        ],
      },
      {
        id: 'admin',
        label: 'Administration',
        icon: ShieldCheck,
        items: [
          {
            label: 'Companies',
            path: '/settings/companies',
            icon: Building2,
            show: canManageUsers,
            activeMatch: (p) => p === '/settings/companies' || p.startsWith('/settings/companies/'),
          },
          {
            label: 'Users & Access',
            path: '/users',
            icon: Users,
            show: canManageUsers,
            exact: true,
          },
          {
            label: 'Audit History',
            path: '/audit',
            icon: ShieldCheck,
            show: isAdmin || isManager,
            exact: true,
          },
        ],
      },
    ],
    [isAdmin, isManager, isStorekeeper, isOperator, isViewer, canManageUsers, canAccessCosts]
  );

  const isItemActive = (item: NavItem) => {
    if (item.activeMatch) {
      return item.activeMatch(location.pathname, location.search);
    }
    const [itemPath, itemQuery] = item.path.split('?');
    if (item.exact) {
      if (itemQuery) {
        return location.pathname === itemPath && location.search.includes(itemQuery);
      }
      return location.pathname === itemPath;
    }
    return location.pathname === itemPath || location.pathname.startsWith(`${itemPath}/`);
  };

  // Auto-expand the group containing the active route & close mobile drawer on navigation
  useEffect(() => {
    setMobileMenuOpen(false);
    const activeGroup = navGroups.find((g) => g.items.some((i) => i.show && isItemActive(i)));
    if (activeGroup && collapsedGroups[activeGroup.id]) {
      setCollapsedGroups((prev) => {
        const next = { ...prev, [activeGroup.id]: false };
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname, location.search]);

  const toggleGroup = (groupId: string) => {
    setCollapsedGroups((prev) => {
      const next = { ...prev, [groupId]: !prev[groupId] };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  // Determine current section label for clean breadcrumb
  const currentBreadcrumb = useMemo(() => {
    for (const group of navGroups) {
      for (const item of group.items) {
        if (item.show && isItemActive(item)) {
          return { group: group.label, page: item.label };
        }
      }
    }
    return { group: 'Workspace', page: 'Overview' };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname, location.search, navGroups]);

  return (
    <div className="flex h-screen bg-slate-50 overflow-hidden font-sans relative">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/50 md:hidden print:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar (Slide-out drawer on mobile, fixed rail on desktop) */}
      <aside
        className={`${
          sidebarCollapsed ? 'md:w-[72px]' : 'md:w-64'
        } w-64 fixed inset-y-0 left-0 md:static transform transition-transform duration-200 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        } bg-slate-900 text-slate-300 flex flex-col flex-shrink-0 border-r border-slate-800 z-40 print:hidden`}
      >
        {/* Brand header */}
        <div className="h-14 flex items-center justify-between px-4 border-b border-slate-800/80">
          <Link to="/" className="flex items-center gap-2.5 overflow-hidden">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-brand-600 to-indigo-500 flex items-center justify-center text-white font-bold flex-shrink-0 shadow-sm">
              <Factory className="w-4 h-4" />
            </div>
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <span className="text-sm font-bold tracking-tight text-white block leading-none">
                  ForgeTrack
                </span>
                <span className="text-[10px] text-slate-400 font-medium tracking-wider uppercase block mt-0.5">
                  ERP Suite
                </span>
              </div>
            )}
          </Link>
          <button
            onClick={() => setMobileMenuOpen(false)}
            title="Close menu"
            className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition-colors md:hidden"
          >
            <X className="w-4 h-4" />
          </button>
          <button
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition-colors hidden md:inline-flex"
          >
            {sidebarCollapsed ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <ChevronLeft className="w-4 h-4" />
            )}
          </button>
        </div>

        {/* Collapsible Grouped Navigation */}
        <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-1.5">
          {navGroups.map((group) => {
            const visibleItems = group.items.filter((item) => item.show);
            if (visibleItems.length === 0) return null;

            const isSingleOverview = group.id === 'overview';
            const isFolded = !sidebarCollapsed && !isSingleOverview && Boolean(collapsedGroups[group.id]);
            const hasActiveChild = visibleItems.some((item) => isItemActive(item));

            return (
              <div key={group.id} className={isSingleOverview ? 'pb-1' : 'pt-1'}>
                {/* Group Toggle Header */}
                {!sidebarCollapsed && !isSingleOverview && (
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.id)}
                    aria-expanded={!isFolded}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-[11px] font-semibold uppercase tracking-wider transition-colors ${
                      hasActiveChild && isFolded
                        ? 'text-brand-300 bg-slate-800/70'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
                    }`}
                  >
                    <span className="truncate">{group.label}</span>
                    {isFolded ? (
                      <ChevronRight className="w-3.5 h-3.5 flex-shrink-0 text-slate-500" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5 flex-shrink-0 text-slate-500" />
                    )}
                  </button>
                )}

                {sidebarCollapsed && !isSingleOverview && (
                  <div className="my-2 border-t border-slate-800" />
                )}

                {/* Group Items */}
                {!isFolded && (
                  <div className={`space-y-0.5 ${!sidebarCollapsed && !isSingleOverview ? 'mt-0.5 pl-1' : ''}`}>
                    {visibleItems.map((item) => {
                      const Icon = item.icon;
                      const active = isItemActive(item);

                      return (
                        <Link
                          key={item.path}
                          to={item.path}
                          title={sidebarCollapsed ? `${group.label} — ${item.label}` : undefined}
                          className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                            active
                              ? 'bg-brand-600 text-white shadow-sm'
                              : 'text-slate-300/80 hover:text-white hover:bg-slate-800/80'
                          } ${sidebarCollapsed ? 'justify-center' : ''}`}
                        >
                          <Icon className={`w-4 h-4 flex-shrink-0 ${active ? 'text-white' : 'text-slate-400'}`} />
                          {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* Organization pill */}
        {!sidebarCollapsed && user?.organization && (
          <div className="px-3 py-2 mx-2.5 mb-2 rounded-lg bg-slate-800/60 border border-slate-700/50 flex items-center gap-2 text-xs text-slate-300">
            <Building2 className="w-4 h-4 text-brand-400 flex-shrink-0" />
            <div className="overflow-hidden">
              <span className="block font-medium truncate text-[11px]">{user.organization.name}</span>
              <span className="block text-[10px] text-slate-400">Active Organization</span>
            </div>
          </div>
        )}

        {/* User profile bottom item */}
        <div className="p-3 border-t border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 overflow-hidden">
            <div className="w-8 h-8 rounded-full bg-slate-700 text-slate-200 flex items-center justify-center font-bold text-xs flex-shrink-0">
              {user?.full_name?.charAt(0) || 'U'}
            </div>
            {!sidebarCollapsed && (
              <div className="overflow-hidden">
                <p className="text-xs font-semibold text-white truncate">{user?.full_name}</p>
                <div className="mt-0.5">
                  <Badge role={user?.role} />
                </div>
              </div>
            )}
          </div>
          {!sidebarCollapsed && (
            <button
              onClick={() => logout()}
              title="Sign Out"
              className="p-1.5 rounded text-slate-400 hover:text-rose-400 hover:bg-slate-800 transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Clean ERP Top bar */}
        <header className="h-14 bg-white border-b border-slate-200/80 flex items-center justify-between px-4 md:px-6 z-20 print:hidden gap-3">
          <div className="flex items-center gap-2 text-sm min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="p-1.5 -ml-1 rounded-md text-slate-600 hover:bg-slate-100 md:hidden flex-shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-slate-400 font-medium truncate hidden sm:inline">
              {currentBreadcrumb.group}
            </span>
            <span className="text-slate-300 hidden sm:inline">/</span>
            <span className="font-semibold text-slate-800 truncate">
              {currentBreadcrumb.page}
            </span>
          </div>

          <div className="flex items-center gap-3">
            {/* Compact Demo Role Switcher (only shown for demo accounts) */}
            {user?.email?.endsWith('@forgetrack.com') && (
              <label className="flex items-center gap-2 text-xs text-slate-500">
                <span className="hidden md:inline font-medium">Role:</span>
                <select
                  value={user?.role || 'ADMIN'}
                  disabled={switching}
                  onChange={(e) => handleRoleSwitch(e.target.value as UserRole)}
                  className="text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-md px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500 cursor-pointer"
                >
                  <option value="ADMIN">Admin</option>
                  <option value="PRODUCTION_MANAGER">Manager</option>
                  <option value="STOREKEEPER">Storekeeper</option>
                  <option value="OPERATOR">Operator</option>
                  <option value="VIEWER">Viewer</option>
                </select>
              </label>
            )}

            <div className="h-5 w-px bg-slate-200" />

            <button
              onClick={() => logout()}
              className="text-xs text-slate-600 hover:text-rose-600 font-medium px-2 py-1.5 rounded-md hover:bg-slate-100 flex items-center gap-1.5 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </header>

        {/* Page Body Viewport */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-5 md:p-6 lg:p-7 print:p-0 print:overflow-visible">
          <div className="max-w-7xl mx-auto">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
};
