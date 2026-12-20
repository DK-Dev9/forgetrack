import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Save,
  RotateCcw,
  Plus,
  ShoppingCart,
  ShoppingBag,
  Receipt,
  FileText,
  Building2,
  Trash2,
} from 'lucide-react';
import { commercialApi } from '../../api/commercialApi';
import { organizationsApi } from '../../api/organizationsApi';
import { Partner, PartnerType } from '../../types/commercial';
import { useAuth } from '../../context/AuthContext';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { formatCurrency, RecordMetadata } from './commercialUtils';

interface PartnerDetailPageProps {
  mode: 'CUSTOMER' | 'VENDOR';
}

interface SmartButtonProps {
  icon: React.ElementType;
  label: string;
  count: number;
  subtext?: string;
  to: string;
}

const SmartButton: React.FC<SmartButtonProps> = ({ icon: Icon, label, count, subtext, to }) => (
  <Link
    to={to}
    className="flex items-center gap-2.5 px-3.5 py-2 border border-slate-200 bg-white hover:bg-slate-50 transition-colors min-w-[128px] group first:rounded-l-lg last:rounded-r-lg -ml-px first:ml-0"
  >
    <Icon className="w-5 h-5 text-brand-600 flex-shrink-0 group-hover:scale-105 transition-transform" />
    <div className="leading-tight min-w-0">
      <div className="text-sm font-bold text-slate-900">{count}</div>
      <div className="text-[11px] font-medium text-slate-500 truncate">{label}</div>
      {subtext && <div className="text-[10px] text-slate-400 truncate">{subtext}</div>}
    </div>
  </Link>
);

export const PartnerDetailPage: React.FC<PartnerDetailPageProps> = ({ mode }) => {
  const { id } = useParams<{ id: string }>();
  const isNew = !id || id === 'new';
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { isViewer } = useAuth();

  const isCustomer = mode === 'CUSTOMER';
  const listPath = isCustomer ? '/sales/customers' : '/purchasing/vendors';
  const listLabel = isCustomer ? 'Customers' : 'Vendors';

  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const emptyForm = {
    organization: '' as string,
    code: '',
    name: '',
    partner_type: mode as PartnerType,
    contact_person: '',
    email: '',
    phone: '',
    address: '',
    tax_id: '',
    payment_terms: 'Net 30',
    is_active: true,
  };

  const [form, setForm] = useState(emptyForm);

  const { data: companies = [] } = useQuery({
    queryKey: ['organizations'],
    queryFn: () => organizationsApi.getAll(),
  });

  const { data: partner, isLoading } = useQuery({
    queryKey: ['commercial-partner', id],
    queryFn: () => commercialApi.getPartner(id!),
    enabled: !isNew,
  });

  useEffect(() => {
    if (isNew) {
      setForm(emptyForm);
      setDirty(false);
      setError(null);
      setMessage(null);
    } else if (partner) {
      setForm({
        organization: partner.organization || '',
        code: partner.code,
        name: partner.name,
        partner_type: partner.partner_type,
        contact_person: partner.contact_person || '',
        email: partner.email || '',
        phone: partner.phone || '',
        address: partner.address || '',
        tax_id: partner.tax_id || '',
        payment_terms: partner.payment_terms || 'Net 30',
        is_active: partner.is_active,
      });
      setDirty(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partner, id, isNew, mode]);

  const updateField = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setDirty(true);
    setMessage(null);
  };

  const saveMutation = useMutation({
    mutationFn: (payload: Partial<Partner>) =>
      isNew ? commercialApi.createPartner(payload) : commercialApi.updatePartner(id!, payload),
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ['commercial-partners'] });
      queryClient.invalidateQueries({ queryKey: ['commercial-partner', saved.id] });
      setDirty(false);
      setError(null);
      setMessage('Saved successfully.');
      if (isNew) {
        navigate(`${listPath}/${saved.id}`, { replace: true });
      }
    },
    onError: (err: Error) => setError(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: () => commercialApi.deletePartner(id!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['commercial-partners'] });
      setConfirmDeleteOpen(false);
      navigate(listPath, { replace: true });
    },
    onError: (err: Error) => {
      setConfirmDeleteOpen(false);
      setError(err.message);
    },
  });

  const handleDelete = () => {
    if (!partner) return;
    setConfirmDeleteOpen(true);
  };

  const handleSave = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!form.name.trim()) {
      setError('Company / Contact Name is required.');
      return;
    }
    saveMutation.mutate({
      ...form,
      organization: form.organization || null,
    });
  };

  const handleDiscard = () => {
    if (isNew) {
      navigate(listPath);
    } else if (partner) {
      setForm({
        organization: partner.organization || '',
        code: partner.code,
        name: partner.name,
        partner_type: partner.partner_type,
        contact_person: partner.contact_person || '',
        email: partner.email || '',
        phone: partner.phone || '',
        address: partner.address || '',
        tax_id: partner.tax_id || '',
        payment_terms: partner.payment_terms || 'Net 30',
        is_active: partner.is_active,
      });
      setDirty(false);
      setError(null);
    }
  };

  if (!isNew && isLoading) {
    return <div className="p-10 text-center text-slate-400">Loading {listLabel.toLowerCase()} record...</div>;
  }

  const showSalesButtons =
    !isNew &&
    partner &&
    (partner.partner_type === 'CUSTOMER' ||
      partner.partner_type === 'BOTH' ||
      (partner.sales_order_count || 0) > 0 ||
      (partner.sales_invoice_count || 0) > 0);

  const showPurchaseButtons =
    !isNew &&
    partner &&
    (partner.partner_type === 'VENDOR' ||
      partner.partner_type === 'BOTH' ||
      (partner.purchase_order_count || 0) > 0 ||
      (partner.vendor_bill_count || 0) > 0);

  return (
    <div className="space-y-4">
      {/* Odoo-style Control Panel / Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Link
            to={listPath}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="w-4 h-4" />
            {listLabel}
          </Link>
          <span className="text-slate-300">/</span>
          <span className="text-sm font-semibold text-slate-900 truncate max-w-xs">
            {isNew ? 'New' : form.name || form.code}
          </span>
          {!isNew && (
            <span
              className={`ml-1 inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wide border ${
                form.is_active
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-slate-100 text-slate-500 border-slate-200'
              }`}
            >
              {form.is_active ? 'Active' : 'Archived'}
            </span>
          )}
        </div>

        {!isViewer && (
          <div className="flex items-center gap-2">
            {(dirty || isNew) && (
              <>
                <button
                  type="button"
                  onClick={() => handleSave()}
                  disabled={saveMutation.isPending}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-brand-600 text-white text-xs font-semibold hover:bg-brand-700 shadow-sm disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  {saveMutation.isPending ? 'Saving...' : 'Save'}
                </button>
                <button
                  type="button"
                  onClick={handleDiscard}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Discard
                </button>
              </>
            )}
            {!isNew && (
              <>
                <Link
                  to={`${listPath}/new`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  New
                </Link>
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={deleteMutation.isPending}
                  title={`Delete ${isCustomer ? 'customer' : 'vendor'}`}
                  className="inline-flex items-center justify-center p-1.5 rounded-md border border-slate-300 bg-white text-slate-500 hover:text-rose-600 hover:border-rose-300 hover:bg-rose-50 transition-colors disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm">
          {error}
        </div>
      )}
      {message && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm">
          {message}
        </div>
      )}

      {/* Odoo-style Elevated Sheet */}
      <form
        onSubmit={handleSave}
        className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden"
      >
        {/* Smart Button Box Bar (Top Right of Sheet) */}
        {!isNew && partner && (showSalesButtons || showPurchaseButtons) && (
          <div className="flex flex-wrap items-center justify-end px-4 py-2.5 bg-slate-50/70 border-b border-slate-200">
            <div className="flex flex-wrap">
              {showSalesButtons && (
                <>
                  <SmartButton
                    icon={ShoppingCart}
                    label="Sales Orders"
                    count={partner.sales_order_count || 0}
                    to={`/sales/orders?customer=${partner.id}`}
                  />
                  <SmartButton
                    icon={Receipt}
                    label="Invoices"
                    count={partner.sales_invoice_count || 0}
                    subtext={formatCurrency(partner.total_invoiced)}
                    to={`/billing/invoices?partner=${partner.id}`}
                  />
                </>
              )}
              {showPurchaseButtons && (
                <>
                  <SmartButton
                    icon={ShoppingBag}
                    label="Purchase Orders"
                    count={partner.purchase_order_count || 0}
                    to={`/purchasing/orders?vendor=${partner.id}`}
                  />
                  <SmartButton
                    icon={FileText}
                    label="Vendor Bills"
                    count={partner.vendor_bill_count || 0}
                    subtext={formatCurrency(partner.total_billed)}
                    to={`/billing/bills?partner=${partner.id}`}
                  />
                </>
              )}
            </div>
          </div>
        )}

        {/* Sheet Header: Avatar + Title + Partner Type Pills */}
        <div className="p-6 md:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-start gap-5">
            <div className="w-16 h-16 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 flex-shrink-0">
              <Building2 className="w-8 h-8" />
            </div>

            <div className="flex-1 space-y-3 min-w-0">
              {/* Partner Type radio pills */}
              <div className="flex flex-wrap items-center gap-2">
                {(['CUSTOMER', 'VENDOR', 'BOTH'] as PartnerType[]).map((pt) => (
                  <button
                    key={pt}
                    type="button"
                    disabled={isViewer}
                    onClick={() => updateField('partner_type', pt)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                      form.partner_type === pt
                        ? 'bg-brand-50 text-brand-700 border-brand-300'
                        : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {pt === 'BOTH' ? 'Customer & Vendor' : pt === 'CUSTOMER' ? 'Customer' : 'Vendor'}
                  </button>
                ))}
              </div>

              {/* Bold editable Name */}
              <input
                type="text"
                required
                disabled={isViewer}
                value={form.name}
                onChange={(e) => updateField('name', e.target.value)}
                placeholder="Company or Contact Name..."
                className="w-full text-2xl font-bold text-slate-900 bg-transparent border-b border-transparent hover:border-slate-200 focus:border-brand-500 focus:outline-none pb-1 transition-colors placeholder-slate-300"
              />
            </div>
          </div>

          {/* 2-Column Odoo-style Field Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-5 pt-2">
            {/* Left Column: Contact Info */}
            <div className="space-y-4">
              <div className="grid grid-cols-3 items-center gap-2">
                <label className="text-xs font-semibold text-slate-600">Contact Person</label>
                <input
                  disabled={isViewer}
                  value={form.contact_person}
                  onChange={(e) => updateField('contact_person', e.target.value)}
                  placeholder="Primary contact..."
                  className="col-span-2 text-sm text-slate-900 border-b border-slate-200 focus:border-brand-500 focus:outline-none py-1.5 bg-transparent disabled:text-slate-600"
                />
              </div>

              <div className="grid grid-cols-3 items-center gap-2">
                <label className="text-xs font-semibold text-slate-600">Email</label>
                <input
                  type="email"
                  disabled={isViewer}
                  value={form.email}
                  onChange={(e) => updateField('email', e.target.value)}
                  placeholder="billing@company.com"
                  className="col-span-2 text-sm text-slate-900 border-b border-slate-200 focus:border-brand-500 focus:outline-none py-1.5 bg-transparent disabled:text-slate-600"
                />
              </div>

              <div className="grid grid-cols-3 items-center gap-2">
                <label className="text-xs font-semibold text-slate-600">Phone</label>
                <input
                  disabled={isViewer}
                  value={form.phone}
                  onChange={(e) => updateField('phone', e.target.value)}
                  placeholder="+91 ..."
                  className="col-span-2 text-sm text-slate-900 border-b border-slate-200 focus:border-brand-500 focus:outline-none py-1.5 bg-transparent disabled:text-slate-600"
                />
              </div>
            </div>

            {/* Right Column: Business & Accounting */}
            <div className="space-y-4">
              <div className="grid grid-cols-3 items-center gap-2">
                <label className="text-xs font-semibold text-slate-600">Code</label>
                <input
                  disabled={isViewer}
                  value={form.code}
                  onChange={(e) => updateField('code', e.target.value)}
                  placeholder={isNew ? 'Auto-generated if blank' : (isCustomer ? 'CUST-003' : 'VEND-003')}
                  className="col-span-2 text-sm font-mono text-slate-900 border-b border-slate-200 focus:border-brand-500 focus:outline-none py-1.5 bg-transparent disabled:text-slate-600 placeholder-slate-300"
                />
              </div>

              <div className="grid grid-cols-3 items-center gap-2">
                <label className="text-xs font-semibold text-slate-600">Tax ID (GST/VAT)</label>
                <input
                  disabled={isViewer}
                  value={form.tax_id}
                  onChange={(e) => updateField('tax_id', e.target.value)}
                  placeholder="e.g. 27AABCA1234F1Z5"
                  className="col-span-2 text-sm font-mono text-slate-900 border-b border-slate-200 focus:border-brand-500 focus:outline-none py-1.5 bg-transparent disabled:text-slate-600"
                />
              </div>

              <div className="grid grid-cols-3 items-center gap-2">
                <label className="text-xs font-semibold text-slate-600">Payment Terms</label>
                <input
                  disabled={isViewer}
                  value={form.payment_terms}
                  onChange={(e) => updateField('payment_terms', e.target.value)}
                  placeholder="Net 30"
                  className="col-span-2 text-sm text-slate-900 border-b border-slate-200 focus:border-brand-500 focus:outline-none py-1.5 bg-transparent disabled:text-slate-600"
                />
              </div>

              <div className="grid grid-cols-3 items-center gap-2">
                <label className="text-xs font-semibold text-slate-600">Company</label>
                <select
                  disabled={isViewer}
                  value={form.organization}
                  onChange={(e) => updateField('organization', e.target.value)}
                  className="col-span-2 text-sm text-slate-900 border-b border-slate-200 focus:border-brand-500 focus:outline-none py-1.5 bg-transparent disabled:text-slate-600"
                >
                  <option value="">All Companies (Shared)</option>
                  {companies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Address & Status Section */}
          <div className="pt-5 border-t border-slate-200 grid grid-cols-1 md:grid-cols-2 gap-8">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Billing / Shipping Address
              </label>
              <textarea
                rows={3}
                disabled={isViewer}
                value={form.address}
                onChange={(e) => updateField('address', e.target.value)}
                placeholder="Street address, city, state, postal code..."
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500/30 disabled:bg-slate-50"
              />
            </div>
            <div className="space-y-3">
              <label className="block text-xs font-semibold text-slate-600">Record Status</label>
              <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={isViewer}
                  checked={form.is_active}
                  onChange={(e) => updateField('is_active', e.target.checked)}
                  className="rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                />
                Active (available in orders & billing dropdowns)
              </label>
            </div>
          </div>
        </div>
        {!isNew && partner && (
          <RecordMetadata
            createdBy={partner.created_by_name}
            createdAt={partner.created_at}
            updatedAt={partner.updated_at}
          />
        )}
      </form>

      <ConfirmDialog
        open={confirmDeleteOpen}
        title={`Delete ${isCustomer ? 'Customer' : 'Vendor'}?`}
        message={`Are you sure you want to permanently delete "${partner?.name || ''}"? This action cannot be undone.`}
        confirmLabel="Delete"
        variant="danger"
        loading={deleteMutation.isPending}
        onConfirm={() => deleteMutation.mutate()}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </div>
  );
};
