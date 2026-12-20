import React, { useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Send, PackageCheck, FileText, XCircle, Trash2 } from 'lucide-react';
import { commercialApi } from '../../api/commercialApi';
import { useAuth } from '../../context/AuthContext';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { CommercialStatusBadge, formatCurrency, RecordMetadata } from './commercialUtils';

export const PurchaseOrderDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { isViewer } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const { data: po, isLoading } = useQuery({
    queryKey: ['purchase-order', id],
    queryFn: () => commercialApi.getPurchaseOrder(id!),
    enabled: !!id,
  });

  const sendMutation = useMutation({
    mutationFn: () => commercialApi.sendPurchaseOrder(id!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['purchase-order', id] });
      queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
      setMessage('Purchase order marked as sent to vendor.');
      setError(null);
    },
    onError: (err: Error) => setError(err.message),
  });

  const receiveMutation = useMutation({
    mutationFn: () => commercialApi.receivePurchaseOrder(id!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['purchase-order', id] });
      queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
      setMessage('Goods received into warehouse inventory and Weighted Average Cost updated.');
      setError(null);
    },
    onError: (err: Error) => setError(err.message),
  });

  const billMutation = useMutation({
    mutationFn: () => commercialApi.createBillFromPO(id!, true),
    onSuccess: (bill) => {
      queryClient.invalidateQueries({ queryKey: ['purchase-order', id] });
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      navigate(`/billing/bills/${bill.id}`);
    },
    onError: (err: Error) => setError(err.message),
  });

  const cancelMutation = useMutation({
    mutationFn: () => commercialApi.cancelPurchaseOrder(id!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['purchase-order', id] });
      queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      queryClient.invalidateQueries({ queryKey: ['invoice'] });
      queryClient.invalidateQueries({ queryKey: ['commercial-summary'] });
      setMessage('Purchase order and related unpaid vendor bill(s) cancelled.');
      setError(null);
    },
    onError: (err: Error) => setError(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: () => commercialApi.deletePurchaseOrder(id!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
      setConfirmDeleteOpen(false);
      navigate('/purchasing/orders', { replace: true });
    },
    onError: (err: Error) => {
      setConfirmDeleteOpen(false);
      setError(err.message);
    },
  });

  if (isLoading || !po) {
    return <div className="p-10 text-center text-slate-400">Loading purchase order...</div>;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link to="/purchasing/orders" className="p-2 rounded-lg hover:bg-slate-200/70 text-slate-600">
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl font-bold text-slate-900 font-mono">{po.po_number}</h1>
              <CommercialStatusBadge status={po.status} />
            </div>
            <p className="text-sm text-slate-500">{po.vendor_name} • {po.warehouse_name}</p>
          </div>
        </div>

        {!isViewer && (
          <div className="flex flex-wrap items-center gap-2">
            {po.status === 'DRAFT' && (
              <button
                onClick={() => sendMutation.mutate()}
                disabled={sendMutation.isPending}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700"
              >
                <Send className="w-3.5 h-3.5" /> Mark as Sent
              </button>
            )}
            {(po.status === 'SENT' || po.status === 'PARTIAL' || po.status === 'DRAFT') && (
              <button
                onClick={() => receiveMutation.mutate()}
                disabled={receiveMutation.isPending}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700"
              >
                <PackageCheck className="w-3.5 h-3.5" /> Receive All Goods
              </button>
            )}
            {po.status !== 'CANCELLED' && (
              <button
                onClick={() => billMutation.mutate()}
                disabled={billMutation.isPending}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-brand-600 text-white text-xs font-medium hover:bg-brand-700"
              >
                <FileText className="w-3.5 h-3.5" /> Create Vendor Bill
              </button>
            )}
            {po.status !== 'RECEIVED' && po.status !== 'CANCELLED' && (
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
              title="Delete purchase order"
              onClick={() => setConfirmDeleteOpen(true)}
              disabled={deleteMutation.isPending}
              className="inline-flex items-center justify-center p-2 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-rose-600 hover:border-rose-300 hover:bg-rose-50 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {error && <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm">{error}</div>}
      {message && <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm">{message}</div>}

      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500">Order Date</div>
          <div className="text-sm font-semibold text-slate-900 mt-1">{po.order_date}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500">Expected Receipt</div>
          <div className="text-sm font-semibold text-slate-900 mt-1">{po.expected_date || '—'}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500">Subtotal + Tax</div>
          <div className="text-sm font-semibold text-slate-900 mt-1">
            {formatCurrency(po.subtotal, po.currency)} + {formatCurrency(po.tax_amount, po.currency)}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500">Total Amount</div>
          <div className="text-lg font-bold text-slate-900 mt-0.5">{formatCurrency(po.total_amount, po.currency)}</div>
        </div>
      </div>

      {/* Line Items */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
        <div className="px-5 py-3.5 border-b border-slate-100 font-semibold text-sm text-slate-900">
          Purchase Order Line Items
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs font-semibold text-slate-600 uppercase">
              <tr>
                <th className="px-4 py-3">Item</th>
                <th className="px-4 py-3 text-right">Ordered</th>
                <th className="px-4 py-3 text-right">Received</th>
                <th className="px-4 py-3 text-right">Unit Cost</th>
                <th className="px-4 py-3 text-right">Tax %</th>
                <th className="px-4 py-3 text-right">Line Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {po.lines.map((line) => (
                <tr key={line.id}>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900">{line.item_name}</div>
                    <div className="text-xs text-slate-500 font-mono">{line.item_code}</div>
                  </td>
                  <td className="px-4 py-3 text-right">{Number(line.quantity_ordered)} {line.uom_code}</td>
                  <td className="px-4 py-3 text-right font-medium text-emerald-700">
                    {Number(line.quantity_received || 0)} {line.uom_code}
                  </td>
                  <td className="px-4 py-3 text-right">{formatCurrency(line.unit_price, po.currency)}</td>
                  <td className="px-4 py-3 text-right">{Number(line.tax_percent)}%</td>
                  <td className="px-4 py-3 text-right font-semibold text-slate-900">
                    {formatCurrency(line.line_total, po.currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {po.notes && (
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs font-semibold text-slate-500 uppercase mb-1">Notes</div>
          <p className="text-sm text-slate-700">{po.notes}</p>
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <RecordMetadata
          createdBy={po.created_by_name}
          createdAt={po.created_at}
          updatedAt={po.updated_at}
        />
      </div>

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Delete Purchase Order?"
        message={`Are you sure you want to permanently delete "${po.po_number}"? This action cannot be undone.`}
        confirmLabel="Delete"
        variant="danger"
        loading={deleteMutation.isPending}
        onConfirm={() => deleteMutation.mutate()}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </div>
  );
};
