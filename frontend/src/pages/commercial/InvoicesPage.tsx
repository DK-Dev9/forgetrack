import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Search, Trash2, X } from 'lucide-react';
import { commercialApi } from '../../api/commercialApi';
import { inventoryApi } from '../../api/inventoryApi';
import { InvoiceType } from '../../types/commercial';
import { useAuth } from '../../context/AuthContext';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { CommercialStatusBadge, formatCurrency } from './commercialUtils';

interface InvoicesPageProps {
  invoiceType: InvoiceType;
}

interface LineDraft {
  item: string;
  description: string;
  quantity: string;
  unit_price: string;
  tax_percent: string;
}

export const InvoicesPage: React.FC<InvoicesPageProps> = ({ invoiceType }) => {
  const { isViewer } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const partnerFilter = searchParams.get('partner') || '';
  const salesOrderFilter = searchParams.get('sales_order') || '';
  const queryClient = useQueryClient();
  const isSales = invoiceType === 'SALES_INVOICE';
  const basePath = isSales ? '/billing/invoices' : '/billing/bills';
  const title = isSales ? 'Customer Invoices' : 'Vendor Bills';
  const subtitle = isSales
    ? 'Issue customer bills, track collections, and print tax invoices.'
    : 'Manage supplier bills, record outgoing payments, and track payables.';

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [partner, setPartner] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<LineDraft[]>([
    { item: '', description: '', quantity: '1', unit_price: '0', tax_percent: '18' },
  ]);

  const { data: invoices = [], isLoading } = useQuery({
    queryKey: ['invoices', invoiceType, statusFilter, partnerFilter, salesOrderFilter, dateFrom, dateTo, search],
    queryFn: () =>
      commercialApi.getInvoices({
        invoice_type: invoiceType,
        status: statusFilter || undefined,
        partner: partnerFilter || undefined,
        sales_order: salesOrderFilter || undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        search: search || undefined,
      }),
  });

  const { data: summary } = useQuery({
    queryKey: ['commercial-summary', statusFilter, partnerFilter, salesOrderFilter, dateFrom, dateTo, search],
    queryFn: () =>
      commercialApi.getSummary({
        status: statusFilter || undefined,
        partner: partnerFilter || undefined,
        sales_order: salesOrderFilter || undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        search: search || undefined,
      }),
  });

  const { data: partners = [] } = useQuery({
    queryKey: ['commercial-partners', isSales ? 'CUSTOMER' : 'VENDOR'],
    queryFn: () =>
      commercialApi.getPartners({ partner_type: isSales ? 'CUSTOMER' : 'VENDOR' }),
    enabled: modalOpen,
  });

  const { data: items = [] } = useQuery({
    queryKey: ['items'],
    queryFn: () => inventoryApi.getItems(),
    enabled: modalOpen,
  });

  const createMutation = useMutation({
    mutationFn: () =>
      commercialApi.createInvoice({
        invoice_type: invoiceType,
        partner,
        due_date: dueDate || null,
        notes,
        lines: lines
          .filter((l) => l.description.trim() && Number(l.quantity) > 0)
          .map((l) => ({
            item: l.item || null,
            description: l.description,
            quantity: l.quantity,
            unit_price: l.unit_price,
            tax_percent: l.tax_percent.trim() === '' ? '0' : l.tax_percent,
          })),
      }),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      queryClient.invalidateQueries({ queryKey: ['commercial-summary'] });
      setModalOpen(false);
      navigate(`${basePath}/${created.id}`);
    },
    onError: (err: Error) => setError(err.message),
  });

  const updateLine = (idx: number, patch: Partial<LineDraft>) => {
    setLines((prev) =>
      prev.map((l, i) => {
        if (i !== idx) return l;
        const next = { ...l, ...patch };
        if (patch.item) {
          const found = items.find((it) => it.id === patch.item);
          if (found) {
            next.description = found.name;
            if (!next.unit_price || Number(next.unit_price) === 0) {
              next.unit_price = String(Number(found.unit_cost || 0) || 100);
            }
          }
        }
        return next;
      })
    );
  };

  const estimateTotal = lines.reduce((sum, l) => {
    const sub = Number(l.quantity || 0) * Number(l.unit_price || 0);
    const tax = (sub * Number(l.tax_percent || 0)) / 100;
    return sum + sub + tax;
  }, 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">{title}</h1>
          <p className="text-sm text-slate-500 mt-0.5">{subtitle}</p>
        </div>
        {!isViewer && (
          <button
            onClick={() => {
              setError(null);
              setPartner('');
              setDueDate('');
              setNotes('');
              setLines([{ item: '', description: '', quantity: '1', unit_price: '0', tax_percent: '18' }]);
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-medium hover:bg-brand-700 transition-colors shadow-sm"
          >
            <Plus className="w-4 h-4" />
            New {isSales ? 'Invoice' : 'Bill'}
          </button>
        )}
      </div>

      {/* KPI Strip */}
      {summary && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-xs font-medium text-slate-500">
              {isSales ? 'Total Invoiced' : 'Total Billed'}
            </div>
            <div className="text-xl font-bold text-slate-900 mt-1">
              {formatCurrency(isSales ? summary.sales_invoiced : summary.vendor_billed)}
            </div>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-xs font-medium text-slate-500">
              {isSales ? 'Collected' : 'Paid'}
            </div>
            <div className="text-xl font-bold text-emerald-700 mt-1">
              {formatCurrency(isSales ? summary.sales_collected : summary.vendor_paid)}
            </div>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-xs font-medium text-slate-500">
              {isSales ? 'Receivable Due' : 'Payable Due'}
            </div>
            <div className="text-xl font-bold text-amber-700 mt-1">
              {formatCurrency(isSales ? summary.accounts_receivable : summary.accounts_payable)}
            </div>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-3 flex flex-col sm:flex-row gap-3">
        <div className="flex-1 flex items-center gap-2 px-2">
          <Search className="w-4 h-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Search by ${isSales ? 'invoice' : 'bill'} number or partner...`}
            className="flex-1 text-sm bg-transparent focus:outline-none text-slate-800 placeholder-slate-400"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="text-sm border border-slate-200 rounded-lg px-3 py-1.5 bg-slate-50 text-slate-700"
        >
          <option value="">All Statuses</option>
          <option value="DRAFT">Draft</option>
          <option value="ISSUED">Issued</option>
          <option value="PARTIALLY_PAID">Partially Paid</option>
          <option value="PAID">Paid</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
        <div className="flex items-center gap-1.5">
          <input
            type="date"
            title="From date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 text-slate-700"
          />
          <span className="text-xs text-slate-400">to</span>
          <input
            type="date"
            title="To date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 text-slate-700"
          />
          {(dateFrom || dateTo) && (
            <button
              type="button"
              onClick={() => {
                setDateFrom('');
                setDateTo('');
              }}
              className="text-xs text-slate-500 hover:text-rose-600 px-1.5 py-1"
              title="Clear date filter"
            >
              ×
            </button>
          )}
        </div>
        {(partnerFilter || salesOrderFilter) && (
          <button
            type="button"
            onClick={() => setSearchParams({})}
            className="text-xs font-medium px-2.5 py-1.5 rounded-lg bg-brand-50 text-brand-700 border border-brand-200 hover:bg-brand-100 whitespace-nowrap"
          >
            Filtered ×
          </button>
        )}
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider">
              <tr>
                <th className="px-4 py-3">Number</th>
                <th className="px-4 py-3">{isSales ? 'Customer' : 'Vendor'}</th>
                <th className="px-4 py-3">Issue Date</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3 text-right">Balance Due</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                    Loading {title.toLowerCase()}...
                  </td>
                </tr>
              ) : invoices.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                    No {title.toLowerCase()} found.
                  </td>
                </tr>
              ) : (
                invoices.map((inv) => (
                  <tr
                    key={inv.id}
                    onClick={() => navigate(`${basePath}/${inv.id}`)}
                    className="hover:bg-slate-50/90 transition-colors cursor-pointer"
                  >
                    <td className="px-4 py-3">
                      <span className="font-mono text-xs font-bold text-brand-600">
                        {inv.invoice_number}
                      </span>
                      {(inv.sales_order_number || inv.purchase_order_number) && (
                        <span className="ml-2 text-[10px] font-mono text-slate-500">
                          ({inv.sales_order_number || inv.purchase_order_number})
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">{inv.partner_name}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{inv.issue_date}</td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-900">
                      {formatCurrency(inv.total_amount, inv.currency)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-amber-700">
                      {formatCurrency(inv.balance_due, inv.currency)}
                    </td>
                    <td className="px-4 py-3">
                      <CommercialStatusBadge status={inv.status} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-3xl border border-slate-200 my-8">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <h2 className="text-base font-bold text-slate-900">
                Create {isSales ? 'Customer Invoice' : 'Vendor Bill'}
              </h2>
              <button onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!partner) return setError('Partner is required.');
                createMutation.mutate();
              }}
              className="p-5 space-y-4"
            >
              {error && (
                <div className="p-3 rounded-lg bg-rose-50 text-rose-700 text-xs border border-rose-200">
                  {error}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {isSales ? 'Customer' : 'Vendor'} *
                  </label>
                  <SearchableSelect
                    value={partner}
                    onChange={setPartner}
                    placeholder={`Search ${isSales ? 'customer' : 'vendor'}...`}
                    options={partners.map((p) => ({
                      value: p.id,
                      label: p.name,
                      sublabel: p.code,
                    }))}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Due Date</label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
                    Bill Line Items
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setLines((prev) => [
                        ...prev,
                        { item: '', description: '', quantity: '1', unit_price: '0', tax_percent: '18' },
                      ])
                    }
                    className="text-xs font-medium text-brand-600 hover:underline flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Line
                  </button>
                </div>
                <div className="border border-slate-200 rounded-lg overflow-visible">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 text-slate-600">
                      <tr>
                        <th className="p-2 text-left w-48">Item (optional)</th>
                        <th className="p-2 text-left">Description</th>
                        <th className="p-2 text-right w-20">Qty</th>
                        <th className="p-2 text-right w-24">Price</th>
                        <th className="p-2 text-right w-16">Tax %</th>
                        <th className="p-2 w-8"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {lines.map((line, idx) => (
                        <tr key={idx}>
                          <td className="p-2">
                            <SearchableSelect
                              value={line.item}
                              onChange={(val) => updateLine(idx, { item: val })}
                              placeholder="Custom / search..."
                              inputClassName="py-1.5 text-xs"
                              options={items.map((it) => ({
                                value: it.id,
                                label: it.name,
                                sublabel: it.code,
                              }))}
                            />
                          </td>
                          <td className="p-2">
                            <input
                              required
                              value={line.description}
                              onChange={(e) => updateLine(idx, { description: e.target.value })}
                              placeholder="Item or service"
                              className="w-full px-2 py-1.5 border border-slate-200 rounded"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="number"
                              step="0.01"
                              min="0.01"
                              value={line.quantity}
                              onChange={(e) => updateLine(idx, { quantity: e.target.value })}
                              className="w-full px-2 py-1.5 border border-slate-200 rounded text-right"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={line.unit_price}
                              onChange={(e) => updateLine(idx, { unit_price: e.target.value })}
                              className="w-full px-2 py-1.5 border border-slate-200 rounded text-right"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={line.tax_percent}
                              onChange={(e) => updateLine(idx, { tax_percent: e.target.value })}
                              className="w-full px-2 py-1.5 border border-slate-200 rounded text-right"
                            />
                          </td>
                          <td className="p-2 text-center">
                            {lines.length > 1 && (
                              <button
                                type="button"
                                onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                                className="text-slate-400 hover:text-rose-500"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="text-right text-sm font-bold text-slate-900">
                  Estimated Total: {formatCurrency(estimateTotal)}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createMutation.isPending}
                  className="px-4 py-2 text-sm font-medium text-white bg-brand-600 hover:bg-brand-700 rounded-lg disabled:opacity-50"
                >
                  {createMutation.isPending ? 'Creating...' : `Create ${isSales ? 'Invoice' : 'Bill'}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
