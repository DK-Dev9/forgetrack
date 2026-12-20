import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  CheckCircle,
  Truck,
  Receipt,
  XCircle,
  UserCheck,
  Trash2,
  Edit2,
  Save,
  RotateCcw,
  Plus,
} from 'lucide-react';
import { commercialApi } from '../../api/commercialApi';
import { inventoryApi } from '../../api/inventoryApi';
import { useAuth } from '../../context/AuthContext';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { CommercialStatusBadge, formatCurrency, RecordMetadata } from './commercialUtils';

interface LineDraft {
  item: string;
  description: string;
  quantity_ordered: string;
  unit_price: string;
  tax_percent: string;
}

export const SalesOrderDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { isViewer } = useAuth();

  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const [editing, setEditing] = useState(false);
  const [customer, setCustomer] = useState('');
  const [warehouse, setWarehouse] = useState('');
  const [expectedDate, setExpectedDate] = useState('');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<LineDraft[]>([]);

  const { data: so, isLoading } = useQuery({
    queryKey: ['sales-order', id],
    queryFn: () => commercialApi.getSalesOrder(id!),
    enabled: !!id,
  });

  const { data: customers = [] } = useQuery({
    queryKey: ['commercial-partners', 'CUSTOMER'],
    queryFn: () => commercialApi.getPartners({ partner_type: 'CUSTOMER' }),
    enabled: editing,
  });

  const { data: warehouses = [] } = useQuery({
    queryKey: ['warehouses'],
    queryFn: () => inventoryApi.getWarehouses(),
    enabled: editing,
  });

  const { data: items = [] } = useQuery({
    queryKey: ['items'],
    queryFn: () => inventoryApi.getItems(),
    enabled: editing,
  });

  useEffect(() => {
    if (so && !editing) {
      setCustomer(so.customer);
      setWarehouse(so.warehouse);
      setExpectedDate(so.expected_date || '');
      setNotes(so.notes || '');
      setLines(
        so.lines.map((l) => ({
          item: l.item,
          description: l.description || l.item_name || '',
          quantity_ordered: String(Number(l.quantity_ordered)),
          unit_price: String(Number(l.unit_price)),
          tax_percent: String(Number(l.tax_percent)),
        }))
      );
    }
  }, [so, editing]);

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

  const saveMutation = useMutation({
    mutationFn: () =>
      commercialApi.updateSalesOrder(id!, {
        customer,
        warehouse,
        expected_date: expectedDate || null,
        notes,
        lines: lines
          .filter((l) => l.item && Number(l.quantity_ordered) > 0)
          .map((l) => ({
            ...l,
            tax_percent: l.tax_percent.trim() === '' ? '0' : l.tax_percent,
          })),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sales-order', id] });
      queryClient.invalidateQueries({ queryKey: ['sales-orders'] });
      setEditing(false);
      setMessage('Sales order updated.');
      setError(null);
    },
    onError: (err: Error) => setError(err.message),
  });

  const confirmMutation = useMutation({
    mutationFn: () => commercialApi.confirmSalesOrder(id!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sales-order', id] });
      queryClient.invalidateQueries({ queryKey: ['sales-orders'] });
      setMessage('Sales order confirmed.');
      setError(null);
    },
    onError: (err: Error) => setError(err.message),
  });

  const dispatchMutation = useMutation({
    mutationFn: () => commercialApi.dispatchSalesOrder(id!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sales-order', id] });
      queryClient.invalidateQueries({ queryKey: ['sales-orders'] });
      setMessage('Stock dispatched and deducted from warehouse inventory.');
      setError(null);
    },
    onError: (err: Error) => setError(err.message),
  });

  const invoiceMutation = useMutation({
    mutationFn: () => commercialApi.createInvoiceFromSO(id!, true),
    onSuccess: (inv) => {
      queryClient.invalidateQueries({ queryKey: ['sales-order', id] });
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      navigate(`/billing/invoices/${inv.id}`);
    },
    onError: (err: Error) => setError(err.message),
  });

  const cancelMutation = useMutation({
    mutationFn: () => commercialApi.cancelSalesOrder(id!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sales-order', id] });
      queryClient.invalidateQueries({ queryKey: ['sales-orders'] });
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      queryClient.invalidateQueries({ queryKey: ['invoice'] });
      queryClient.invalidateQueries({ queryKey: ['commercial-summary'] });
      setMessage('Sales order and related unpaid invoice(s) cancelled.');
      setError(null);
    },
    onError: (err: Error) => setError(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: () => commercialApi.deleteSalesOrder(id!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sales-orders'] });
      setConfirmDeleteOpen(false);
      navigate('/sales/orders', { replace: true });
    },
    onError: (err: Error) => {
      setConfirmDeleteOpen(false);
      setError(err.message);
    },
  });

  if (isLoading || !so) {
    return <div className="p-10 text-center text-slate-400">Loading sales order...</div>;
  }

  const canEdit = !isViewer && so.status === 'DRAFT';

  // Smart button target: open the single invoice directly when count === 1
  const invoicesTarget =
    so.invoice_count === 1 && so.first_invoice_id
      ? `/billing/invoices/${so.first_invoice_id}`
      : `/billing/invoices?sales_order=${so.id}`;

  const draftEstimate = lines.reduce((sum, l) => {
    const sub = Number(l.quantity_ordered || 0) * Number(l.unit_price || 0);
    const tax = (sub * Number(l.tax_percent || 0)) / 100;
    return sum + sub + tax;
  }, 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link to="/sales/orders" className="p-2 rounded-lg hover:bg-slate-200/70 text-slate-600">
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl font-bold text-slate-900 font-mono">{so.so_number}</h1>
              <CommercialStatusBadge status={so.status} />
            </div>
            <p className="text-sm text-slate-500">
              {so.customer_name} • {so.warehouse_name}
            </p>
          </div>
        </div>

        {!isViewer && (
          <div className="flex flex-wrap items-center gap-2">
            {editing ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    if (!customer || !warehouse) {
                      setError('Customer and Warehouse are required.');
                      return;
                    }
                    if (!lines.some((l) => l.item && Number(l.quantity_ordered) > 0)) {
                      setError('Add at least one valid line item.');
                      return;
                    }
                    saveMutation.mutate();
                  }}
                  disabled={saveMutation.isPending}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-brand-600 text-white text-xs font-semibold hover:bg-brand-700 disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" /> {saveMutation.isPending ? 'Saving...' : 'Save Changes'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditing(false);
                    setError(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Discard
                </button>
              </>
            ) : (
              <>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setMessage(null);
                      setEditing(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50"
                  >
                    <Edit2 className="w-3.5 h-3.5" /> Edit
                  </button>
                )}
                {so.status === 'DRAFT' && (
                  <button
                    onClick={() => confirmMutation.mutate()}
                    disabled={confirmMutation.isPending}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700"
                  >
                    <CheckCircle className="w-3.5 h-3.5" /> Confirm Order
                  </button>
                )}
                {(so.status === 'CONFIRMED' || so.status === 'PARTIAL') && (
                  <button
                    onClick={() => dispatchMutation.mutate()}
                    disabled={dispatchMutation.isPending}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700"
                  >
                    <Truck className="w-3.5 h-3.5" /> Dispatch All Stock
                  </button>
                )}
                {so.status !== 'CANCELLED' && (
                  <button
                    onClick={() => invoiceMutation.mutate()}
                    disabled={invoiceMutation.isPending}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-brand-600 text-white text-xs font-medium hover:bg-brand-700"
                  >
                    <Receipt className="w-3.5 h-3.5" /> Generate Invoice / Bill
                  </button>
                )}
                {so.status !== 'DISPATCHED' && so.status !== 'CANCELLED' && (
                  <button
                    onClick={() => cancelMutation.mutate()}
                    disabled={cancelMutation.isPending}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-rose-200 text-rose-600 text-xs font-medium hover:bg-rose-50"
                  >
                    <XCircle className="w-3.5 h-3.5" /> Cancel
                  </button>
                )}
                <button
                  type="button"
                  title="Delete sales order"
                  onClick={() => setConfirmDeleteOpen(true)}
                  disabled={deleteMutation.isPending}
                  className="inline-flex items-center justify-center p-2 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-rose-600 hover:border-rose-300 hover:bg-rose-50 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm">{error}</div>
      )}
      {message && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm">
          {message}
        </div>
      )}

      {/* Odoo-style Smart Button Box */}
      <div className="flex flex-wrap justify-end">
        <div className="inline-flex rounded-lg overflow-hidden border border-slate-200 bg-white shadow-sm">
          <Link
            to={`/sales/customers/${so.customer}`}
            className="flex items-center gap-2.5 px-3.5 py-2 hover:bg-slate-50 transition-colors border-r border-slate-200"
          >
            <UserCheck className="w-4 h-4 text-brand-600" />
            <div className="leading-tight">
              <div className="text-xs font-bold text-slate-900 truncate max-w-[140px]">
                {so.customer_name}
              </div>
              <div className="text-[10px] font-medium text-slate-500">Customer</div>
            </div>
          </Link>
          <Link
            to={invoicesTarget}
            className="flex items-center gap-2.5 px-3.5 py-2 hover:bg-slate-50 transition-colors"
          >
            <Receipt className="w-4 h-4 text-brand-600" />
            <div className="leading-tight">
              <div className="text-sm font-bold text-slate-900">{so.invoice_count}</div>
              <div className="text-[10px] font-medium text-slate-500">
                {so.invoice_count === 1 ? 'Invoice' : 'Invoices'}
              </div>
            </div>
          </Link>
        </div>
      </div>

      {editing ? (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Customer *</label>
              <SearchableSelect
                value={customer}
                onChange={setCustomer}
                placeholder="Type to search customer..."
                options={customers.map((c) => ({
                  value: c.id,
                  label: c.name,
                  sublabel: c.code,
                }))}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Warehouse *</label>
              <SearchableSelect
                value={warehouse}
                onChange={setWarehouse}
                placeholder="Type to search warehouse..."
                options={warehouses.map((w) => ({
                  value: w.id,
                  label: w.name,
                  sublabel: w.code,
                }))}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Expected Delivery</label>
              <input
                type="date"
                value={expectedDate}
                onChange={(e) => setExpectedDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
                Order Line Items
              </label>
              <button
                type="button"
                onClick={() =>
                  setLines((prev) => [
                    ...prev,
                    { item: '', description: '', quantity_ordered: '1', unit_price: '0', tax_percent: '18' },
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
                    <th className="p-2 text-left">Item</th>
                    <th className="p-2 text-right w-24">Qty</th>
                    <th className="p-2 text-right w-28">Unit Price</th>
                    <th className="p-2 text-right w-20">Tax %</th>
                    <th className="p-2 w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {lines.map((line, idx) => (
                    <tr key={idx}>
                      <td className="p-2">
                        <SearchableSelect
                          value={line.item}
                          onChange={(val) => updateLine(idx, { item: val })}
                          placeholder="Search item..."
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
                          type="number"
                          step="0.01"
                          min="0.01"
                          value={line.quantity_ordered}
                          onChange={(e) => updateLine(idx, { quantity_ordered: e.target.value })}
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
              Estimated Total: {formatCurrency(draftEstimate, so.currency)}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
        </div>
      ) : (
        <>
          {/* Summary Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500">Order Date</div>
              <div className="text-sm font-semibold text-slate-900 mt-1">{so.order_date}</div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500">Expected Delivery</div>
              <div className="text-sm font-semibold text-slate-900 mt-1">{so.expected_date || '—'}</div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500">Subtotal + Tax</div>
              <div className="text-sm font-semibold text-slate-900 mt-1">
                {formatCurrency(so.subtotal, so.currency)} + {formatCurrency(so.tax_amount, so.currency)}
              </div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500">Total Amount</div>
              <div className="text-lg font-bold text-slate-900 mt-0.5">
                {formatCurrency(so.total_amount, so.currency)}
              </div>
            </div>
          </div>

          {/* Line Items */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
            <div className="px-5 py-3.5 border-b border-slate-100 font-semibold text-sm text-slate-900">
              Order Line Items
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-xs font-semibold text-slate-600 uppercase">
                  <tr>
                    <th className="px-4 py-3">Item</th>
                    <th className="px-4 py-3 text-right">Ordered</th>
                    <th className="px-4 py-3 text-right">Dispatched</th>
                    <th className="px-4 py-3 text-right">Unit Price</th>
                    <th className="px-4 py-3 text-right">Tax %</th>
                    <th className="px-4 py-3 text-right">Line Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {so.lines.map((line) => (
                    <tr key={line.id}>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{line.item_name}</div>
                        <div className="text-xs text-slate-500 font-mono">{line.item_code}</div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {Number(line.quantity_ordered)} {line.uom_code}
                      </td>
                      <td className="px-4 py-3 text-right font-medium text-emerald-700">
                        {Number(line.quantity_dispatched || 0)} {line.uom_code}
                      </td>
                      <td className="px-4 py-3 text-right">{formatCurrency(line.unit_price, so.currency)}</td>
                      <td className="px-4 py-3 text-right">{Number(line.tax_percent)}%</td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-900">
                        {formatCurrency(line.line_total, so.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {so.notes && (
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="text-xs font-semibold text-slate-500 uppercase mb-1">Notes</div>
              <p className="text-sm text-slate-700">{so.notes}</p>
            </div>
          )}
        </>
      )}

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <RecordMetadata
          createdBy={so.created_by_name}
          createdAt={so.created_at}
          updatedAt={so.updated_at}
        />
      </div>

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Delete Sales Order?"
        message={`Are you sure you want to permanently delete "${so.so_number}"? This action cannot be undone.`}
        confirmLabel="Delete"
        variant="danger"
        loading={deleteMutation.isPending}
        onConfirm={() => deleteMutation.mutate()}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </div>
  );
};
