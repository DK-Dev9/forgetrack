import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Save,
  RotateCcw,
  Plus,
  Trash2,
  Building2,
  CheckCircle2,
  ArrowRightLeft,
} from 'lucide-react';
import { organizationsApi } from '../../api/organizationsApi';
import { useAuth } from '../../context/AuthContext';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { RecordMetadata } from '../commercial/commercialUtils';

export const CompanyDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const isNew = !id || id === 'new';
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const emptyForm = {
    name: '',
    email: '',
    phone: '',
    website: '',
    tax_id: '',
    currency: 'INR',
    address: '',
    invoice_footer: '',
    is_active: true,
  };
  const [form, setForm] = useState(emptyForm);

  const { data: org, isLoading } = useQuery({
    queryKey: ['organization', id],
    queryFn: () => organizationsApi.getById(id!),
    enabled: !isNew,
  });

  useEffect(() => {
    if (isNew) {
      setForm(emptyForm);
      setDirty(false);
    } else if (org) {
      setForm({
        name: org.name || '',
        email: org.email || '',
        phone: org.phone || '',
        website: org.website || '',
        tax_id: org.tax_id || '',
        currency: org.currency || 'INR',
        address: org.address || '',
        invoice_footer: org.invoice_footer || '',
        is_active: org.is_active,
      });
      setDirty(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [org, id, isNew]);

  const updateField = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setDirty(true);
    setMessage(null);
  };

  const saveMutation = useMutation({
    mutationFn: () => (isNew ? organizationsApi.create(form) : organizationsApi.update(id!, form)),
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ['organizations'] });
      queryClient.invalidateQueries({ queryKey: ['organization', saved.id] });
      setDirty(false);
      setError(null);
      setMessage('Company saved successfully.');
      if (isNew) navigate(`/settings/companies/${saved.id}`, { replace: true });
    },
    onError: (err: Error) => setError(err.message),
  });

  const switchMutation = useMutation({
    mutationFn: () => organizationsApi.switchActive(id!),
    onSuccess: () => {
      // Reload workspace cleanly so all cached org-scoped queries refresh
      window.location.href = '/';
    },
    onError: (err: Error) => setError(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: () => organizationsApi.delete(id!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['organizations'] });
      setConfirmDeleteOpen(false);
      navigate('/settings/companies', { replace: true });
    },
    onError: (err: Error) => {
      setConfirmDeleteOpen(false);
      setError(err.message);
    },
  });

  if (!isNew && isLoading) {
    return <div className="p-10 text-center text-slate-400">Loading company...</div>;
  }

  const isCurrent = !isNew && user?.organization?.id === id;

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Link
            to="/settings/companies"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="w-4 h-4" /> Companies
          </Link>
          <span className="text-slate-300">/</span>
          <span className="text-sm font-semibold text-slate-900 truncate max-w-xs">
            {isNew ? 'New Company' : form.name}
          </span>
          {isCurrent && (
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-brand-50 text-brand-700 border border-brand-200">
              <CheckCircle2 className="w-3 h-3" /> Active Workspace
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isNew && !isCurrent && org?.is_active && (
            <button
              type="button"
              onClick={() => switchMutation.mutate()}
              disabled={switchMutation.isPending}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
            >
              <ArrowRightLeft className="w-3.5 h-3.5" /> Switch to This Company
            </button>
          )}
          {(dirty || isNew) && (
            <>
              <button
                type="button"
                onClick={() => {
                  if (!form.name.trim()) return setError('Company name is required.');
                  saveMutation.mutate();
                }}
                disabled={saveMutation.isPending}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-brand-600 text-white text-xs font-semibold hover:bg-brand-700"
              >
                <Save className="w-3.5 h-3.5" /> {saveMutation.isPending ? 'Saving...' : 'Save'}
              </button>
              <button
                type="button"
                onClick={() => (isNew ? navigate('/settings/companies') : setDirty(false))}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Discard
              </button>
            </>
          )}
          {!isNew && (
            <>
              <Link
                to="/settings/companies/new"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50"
              >
                <Plus className="w-3.5 h-3.5" /> New
              </Link>
              {!isCurrent && (
                <button
                  type="button"
                  title="Delete company"
                  onClick={() => setConfirmDeleteOpen(true)}
                  className="inline-flex items-center justify-center p-1.5 rounded-md border border-slate-300 bg-white text-slate-500 hover:text-rose-600 hover:border-rose-300 hover:bg-rose-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {error && <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm">{error}</div>}
      {message && <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm">{message}</div>}

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-6 md:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-5">
            <div className="w-16 h-16 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-brand-600 flex-shrink-0">
              <Building2 className="w-8 h-8" />
            </div>
            <div className="flex-1 min-w-0">
              <input
                type="text"
                value={form.name}
                onChange={(e) => updateField('name', e.target.value)}
                placeholder="Company / Organization Name..."
                className="w-full text-2xl font-bold text-slate-900 bg-transparent border-b border-transparent hover:border-slate-200 focus:border-brand-500 focus:outline-none pb-1 placeholder-slate-300"
              />
              {!isNew && org && (
                <div className="text-xs font-mono text-slate-400 mt-1">Slug: {org.slug}</div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-5 pt-2">
            <div className="space-y-4">
              <div className="grid grid-cols-3 items-center gap-2">
                <label className="text-xs font-semibold text-slate-600">Email</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => updateField('email', e.target.value)}
                  placeholder="info@company.com"
                  className="col-span-2 text-sm text-slate-900 border-b border-slate-200 focus:border-brand-500 focus:outline-none py-1.5 bg-transparent"
                />
              </div>
              <div className="grid grid-cols-3 items-center gap-2">
                <label className="text-xs font-semibold text-slate-600">Phone</label>
                <input
                  value={form.phone}
                  onChange={(e) => updateField('phone', e.target.value)}
                  placeholder="+91 ..."
                  className="col-span-2 text-sm text-slate-900 border-b border-slate-200 focus:border-brand-500 focus:outline-none py-1.5 bg-transparent"
                />
              </div>
              <div className="grid grid-cols-3 items-center gap-2">
                <label className="text-xs font-semibold text-slate-600">Website</label>
                <input
                  value={form.website}
                  onChange={(e) => updateField('website', e.target.value)}
                  placeholder="https://company.com"
                  className="col-span-2 text-sm text-slate-900 border-b border-slate-200 focus:border-brand-500 focus:outline-none py-1.5 bg-transparent"
                />
              </div>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-3 items-center gap-2">
                <label className="text-xs font-semibold text-slate-600">Tax ID (GST/VAT)</label>
                <input
                  value={form.tax_id}
                  onChange={(e) => updateField('tax_id', e.target.value)}
                  placeholder="e.g. 24AABCA1234F1Z5"
                  className="col-span-2 text-sm font-mono text-slate-900 border-b border-slate-200 focus:border-brand-500 focus:outline-none py-1.5 bg-transparent"
                />
              </div>
              <div className="grid grid-cols-3 items-center gap-2">
                <label className="text-xs font-semibold text-slate-600">Default Currency</label>
                <select
                  value={form.currency}
                  onChange={(e) => updateField('currency', e.target.value)}
                  className="col-span-2 text-sm text-slate-900 border-b border-slate-200 focus:border-brand-500 focus:outline-none py-1.5 bg-transparent"
                >
                  <option value="INR">INR (₹)</option>
                  <option value="USD">USD ($)</option>
                  <option value="EUR">EUR (€)</option>
                  <option value="GBP">GBP (£)</option>
                </select>
              </div>
              <div className="grid grid-cols-3 items-center gap-2">
                <label className="text-xs font-semibold text-slate-600">Status</label>
                <label className="col-span-2 inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.is_active}
                    onChange={(e) => updateField('is_active', e.target.checked)}
                    className="rounded border-slate-300 text-brand-600"
                  />
                  Active Company
                </label>
              </div>
            </div>
          </div>

          <div className="pt-5 border-t border-slate-200 grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Registered Address</label>
              <textarea
                rows={3}
                value={form.address}
                onChange={(e) => updateField('address', e.target.value)}
                placeholder="Street, city, state, postal code..."
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Default Invoice Footer</label>
              <textarea
                rows={3}
                value={form.invoice_footer}
                onChange={(e) => updateField('invoice_footer', e.target.value)}
                placeholder="Bank details, payment instructions, or thank-you note..."
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          </div>
        </div>

        {!isNew && org && (
          <RecordMetadata createdAt={org.created_at} updatedAt={org.updated_at} />
        )}
      </div>

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Delete Company?"
        message={`Are you sure you want to permanently delete "${org?.name || ''}"? This cannot be undone.`}
        confirmLabel="Delete"
        variant="danger"
        loading={deleteMutation.isPending}
        onConfirm={() => deleteMutation.mutate()}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </div>
  );
};
