import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Plus, Search, Mail, Phone, MapPin } from 'lucide-react';
import { commercialApi } from '../../api/commercialApi';
import { useAuth } from '../../context/AuthContext';

interface PartnersPageProps {
  mode: 'CUSTOMER' | 'VENDOR';
}

export const PartnersPage: React.FC<PartnersPageProps> = ({ mode }) => {
  const { isViewer } = useAuth();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');

  const isCustomer = mode === 'CUSTOMER';
  const basePath = isCustomer ? '/sales/customers' : '/purchasing/vendors';
  const title = isCustomer ? 'Customers' : 'Vendors';
  const subtitle = isCustomer
    ? 'Click any customer to open the full form view with orders and invoices.'
    : 'Click any vendor to open the full form view with purchase orders and bills.';

  const { data: partners = [], isLoading } = useQuery({
    queryKey: ['commercial-partners', mode, search],
    queryFn: () => commercialApi.getPartners({ partner_type: mode, search: search || undefined }),
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">{title}</h1>
          <p className="text-sm text-slate-500 mt-0.5">{subtitle}</p>
        </div>
        {!isViewer && (
          <Link
            to={`${basePath}/new`}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-medium hover:bg-brand-700 transition-colors shadow-sm"
          >
            <Plus className="w-4 h-4" />
            New {isCustomer ? 'Customer' : 'Vendor'}
          </Link>
        )}
      </div>

      {/* Search */}
      <div className="bg-white rounded-xl border border-slate-200 p-3 flex items-center gap-3">
        <Search className="w-4 h-4 text-slate-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={`Search ${title.toLowerCase()} by name, code, or email...`}
          className="flex-1 text-sm bg-transparent focus:outline-none text-slate-800 placeholder-slate-400"
        />
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider">
              <tr>
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3">Tax ID</th>
                <th className="px-4 py-3 text-center">{isCustomer ? 'SO / Inv' : 'PO / Bills'}</th>
                <th className="px-4 py-3">Type</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                    Loading {title.toLowerCase()}...
                  </td>
                </tr>
              ) : partners.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                    No {title.toLowerCase()} found. Click "New {isCustomer ? 'Customer' : 'Vendor'}" to create one.
                  </td>
                </tr>
              ) : (
                partners.map((p) => (
                  <tr
                    key={p.id}
                    onClick={() => navigate(`${basePath}/${p.id}`)}
                    className="hover:bg-slate-50/90 transition-colors cursor-pointer"
                  >
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-brand-600">{p.code}</td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{p.name}</div>
                      {p.address && (
                        <div className="text-xs text-slate-500 flex items-center gap-1 mt-0.5 truncate max-w-xs">
                          <MapPin className="w-3 h-3 flex-shrink-0" />
                          {p.address}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 space-y-0.5">
                      {p.contact_person && <div className="font-medium text-slate-800">{p.contact_person}</div>}
                      {p.email && (
                        <div className="flex items-center gap-1">
                          <Mail className="w-3 h-3 text-slate-400" /> {p.email}
                        </div>
                      )}
                      {p.phone && (
                        <div className="flex items-center gap-1">
                          <Phone className="w-3 h-3 text-slate-400" /> {p.phone}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">{p.tax_id || '—'}</td>
                    <td className="px-4 py-3 text-center text-xs text-slate-600 font-medium">
                      {isCustomer
                        ? `${p.sales_order_count || 0} / ${p.sales_invoice_count || 0}`
                        : `${p.purchase_order_count || 0} / ${p.vendor_bill_count || 0}`}
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-700 border border-slate-200">
                        {p.partner_type === 'BOTH' ? 'Both' : p.partner_type}
                      </span>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        {p.organization_name || 'Shared'}
                      </div>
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
