import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Search, Trash2, X } from 'lucide-react';
import { commercialApi } from '../../api/commercialApi';
import { inventoryApi } from '../../api/inventoryApi';
import { useAuth } from '../../context/AuthContext';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { CommercialStatusBadge, formatCurrency } from './commercialUtils';

interface LineDraft {
  item: string;
  description: string;
  quantity_ordered: string;
  unit_price: string;
  tax_percent: string;
}

export const SalesOrdersPage: React.FC = () => {
  const { isViewer } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const customerFilter = searchParams.get('customer') || '';
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [customer, setCustomer] = useState('');
  const [warehouse, setWarehouse] = useState('');
  const [expectedDate, setExpectedDate] = useState('');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<LineDraft[]>([
    { item: '', description: '', quantity_ordered: '1', unit_price: '0', tax_percent: '18' },
  ]);

  const { data: orders = [], isLoading } = useQuery({
    queryKey: ['sales-orders', statusFilter, customerFilter, dateFrom, dateTo, search],
    queryFn: () =>
      commercialApi.getSalesOrders({
        status: statusFilter || undefined,
        customer: customerFilter || undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        search: search || undefined,
      }),
  });

  const { data: customers = [] } = useQuery({
    queryKey: ['commercial-partners', 'CUSTOMER'],
    queryFn: () => commercialApi.getPartners({ partner_type: 'CUSTOMER' }),
    enabled: modalOpen,
  });

  const { data: warehouses = [] } = useQuery({
    queryKey: ['warehouses'],
    queryFn: () => inventoryApi.getWarehouses(),
    enabled: modalOpen,
  });

  const { data: items = [] } = useQuery({
    queryKey: ['items'],
    queryFn: () => inventoryApi.getItems(),
    enabled: modalOpen,
  });

  const createMutation = useMutation({
    mutationFn: () =>
      commercialApi.createSalesOrder({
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
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['sales-orders'] });
      setModalOpen(false);
      navigate(`/sales/orders/${created.id}`);
    },
    onError: (err: Error) => setError(err.message),
  });

  const openModal = () => {
    setError(null);
    setCustomer('');
    setWarehouse('');
    setExpectedDate('');
    setNotes('');
    setLines([{ item: '', description: '', quantity_ordered: '1', unit_price: '0', tax_percent: '18' }]);
    setModalOpen(true);
  };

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
    const sub = Number(l.quantity_ordered || 0) * Number(l.unit_price || 0);
    const tax = (sub * Number(l.tax_percent || 0)) / 100;
    return sum + sub + tax;
  }, 0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer || !warehouse) {
      setError('Customer and Warehouse are required.');
      return;
    }
    if (!lines.some((l) => l.item && Number(l.quantity_ordered) > 0)) {
      setError('Add at least one item line.');
      return;
    }
    createMutation.mutate();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Sales Orders</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Create customer orders, dispatch stock from warehouse, and generate invoices.
          </p>
        </div>
        {!isViewer && (
          <button
            onClick={openModal}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-medium hover:bg-brand-700 transition-colors shadow-sm"
          >
            <Plus className="w-4 h-4" />
            New Sales Order
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-3 flex flex-col sm:flex-row gap-3">
        <div className="flex-1 flex items-center gap-2 px-2">
          <Search className="w-4 h-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by SO number or customer..."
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
          <option value="CONFIRMED">Confirmed</option>
          <option value="PARTIAL">Partially Dispatched</option>
          <option value="DISPATCHED">Dispatched</option>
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
        {customerFilter && (
          <button
            type="button"
            onClick={() => setSearchParams({})}
            className="text-xs font-medium px-2.5 py-1.5 rounded-lg bg-brand-50 text-brand-700 border border-brand-200 hover:bg-brand-100 whitespace-nowrap"
          >
            Customer filter ×
          </button>
        )}
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider">
              <tr>
                <th className="px-4 py-3">SO Number</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Order Date</th>
                <th className="px-4 py-3">Warehouse</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                    Loading sales orders...
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                    No sales orders yet. Click "New Sales Order" to create one.
                  </td>
                </tr>
              ) : (
                orders.map((so) => (
                  <tr
                    key={so.id}
                    onClick={() => navigate(`/sales/orders/${so.id}`)}
                    className="hover:bg-slate-50/90 transition-colors cursor-pointer"
                  >
                    <td className="px-4 py-3">
                      <span className="font-mono text-xs font-bold text-brand-600">
                        {so.so_number}
                      </span>
                      {so.invoice_count > 0 && (
                        <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 font-medium">
                          {so.invoice_count} inv
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">{so.customer_name}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{so.order_date}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{so.warehouse_name}</td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-900">
                      {formatCurrency(so.total_amount, so.currency)}
                    </td>
                    <td className="px-4 py-3">
                      <CommercialStatusBadge status={so.status} />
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
              <h2 className="text-base font-bold text-slate-900">Create Sales Order</h2>
              <button onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              {error && (
                <div className="p-3 rounded-lg bg-rose-50 text-rose-700 text-xs border border-rose-200">
                  {error}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Customer *</label>
                  <SearchableSelect
                    value={customer}
                    onChange={setCustomer}
                    placeholder="Search customer..."
                    options={customers.map((c) => ({
                      value: c.id,
                      label: c.name,
                      sublabel: c.code,
                    }))}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Dispatch Warehouse *</label>
                  <SearchableSelect
                    value={warehouse}
                    onChange={setWarehouse}
                    placeholder="Search warehouse..."
                    options={warehouses.map((w) => ({
                      value: w.id,
                      label: w.name,
                      sublabel: w.code,
                    }))}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Expected Delivery</label>
                  <input
                    type="date"
                    value={expectedDate}
                    onChange={(e) => setExpectedDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              {/* Line Items */}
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
                  {createMutation.isPending ? 'Creating...' : 'Create Sales Order'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
