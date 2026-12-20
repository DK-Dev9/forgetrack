import React, { useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Printer, CheckCircle, CreditCard, XCircle, X, Trash2, ShoppingCart, ShoppingBag } from 'lucide-react';
import { commercialApi } from '../../api/commercialApi';
import { PaymentMethod } from '../../types/commercial';
import { useAuth } from '../../context/AuthContext';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { CommercialStatusBadge, formatCurrency, RecordMetadata } from './commercialUtils';

export const InvoiceDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { isViewer } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [payModal, setPayModal] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('BANK_TRANSFER');
  const [reference, setReference] = useState('');
  const [payNotes, setPayNotes] = useState('');

  const { data: inv, isLoading } = useQuery({
    queryKey: ['invoice', id],
    queryFn: () => commercialApi.getInvoice(id!),
    enabled: !!id,
  });

  const issueMutation = useMutation({
    mutationFn: () => commercialApi.issueInvoice(id!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['invoice', id] });
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      setMessage('Document issued.');
      setError(null);
    },
    onError: (err: Error) => setError(err.message),
  });

  const paymentMutation = useMutation({
    mutationFn: () =>
      commercialApi.recordPayment(id!, {
        amount,
        method,
        reference,
        notes: payNotes,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['invoice', id] });
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      queryClient.invalidateQueries({ queryKey: ['commercial-summary'] });
      setPayModal(false);
      setMessage('Payment recorded successfully.');
      setError(null);
    },
    onError: (err: Error) => setError(err.message),
  });

  const cancelMutation = useMutation({
    mutationFn: () => commercialApi.cancelInvoice(id!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['invoice', id] });
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      setMessage('Cancelled.');
      setError(null);
    },
    onError: (err: Error) => setError(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: () => commercialApi.deleteInvoice(id!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      queryClient.invalidateQueries({ queryKey: ['commercial-summary'] });
      setConfirmDeleteOpen(false);
      const back = inv?.invoice_type === 'VENDOR_BILL' ? '/billing/bills' : '/billing/invoices';
      navigate(back, { replace: true });
    },
    onError: (err: Error) => {
      setConfirmDeleteOpen(false);
      setError(err.message);
    },
  });

  if (isLoading || !inv) {
    return <div className="p-10 text-center text-slate-400">Loading document...</div>;
  }

  const isSales = inv.invoice_type === 'SALES_INVOICE';
  const backPath = isSales ? '/billing/invoices' : '/billing/bills';

  return (
    <div className="space-y-5">
      {/* Toolbar (hidden when printing) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden">
        <div className="flex items-center gap-3">
          <Link to={backPath} className="p-2 rounded-lg hover:bg-slate-200/70 text-slate-600">
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl font-bold text-slate-900 font-mono">{inv.invoice_number}</h1>
              <CommercialStatusBadge status={inv.status} />
            </div>
            <p className="text-sm text-slate-500">
              {isSales ? 'Sales Invoice' : 'Vendor Bill'} • {inv.partner_name}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50"
          >
            <Printer className="w-3.5 h-3.5" /> Print / PDF
          </button>
          {!isViewer && inv.status === 'DRAFT' && (
            <button
              onClick={() => issueMutation.mutate()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700"
            >
              <CheckCircle className="w-3.5 h-3.5" /> Issue {isSales ? 'Invoice' : 'Bill'}
            </button>
          )}
          {!isViewer && inv.status !== 'PAID' && inv.status !== 'CANCELLED' && (
            <button
              onClick={() => {
                setAmount(String(inv.balance_due));
                setReference('');
                setPayNotes('');
                setError(null);
                setPayModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700"
            >
              <CreditCard className="w-3.5 h-3.5" /> Record Payment
            </button>
          )}
          {!isViewer && Number(inv.amount_paid) === 0 && inv.status !== 'CANCELLED' && (
            <button
              onClick={() => cancelMutation.mutate()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-rose-200 text-rose-600 text-xs font-medium hover:bg-rose-50"
            >
              <XCircle className="w-3.5 h-3.5" /> Cancel
            </button>
          )}
          {!isViewer && (
            <button
              type="button"
              title="Delete document"
              onClick={() => setConfirmDeleteOpen(true)}
              disabled={deleteMutation.isPending}
              className="inline-flex items-center justify-center p-2 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-rose-600 hover:border-rose-300 hover:bg-rose-50 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {error && <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm print:hidden">{error}</div>}
      {message && <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm print:hidden">{message}</div>}

      {/* Smart Button back to Sales Order / Purchase Order */}
      {(inv.sales_order || inv.purchase_order) && (
        <div className="flex flex-wrap justify-end print:hidden">
          <div className="inline-flex rounded-lg overflow-hidden border border-slate-200 bg-white shadow-sm">
            {inv.sales_order && (
              <Link
                to={`/sales/orders/${inv.sales_order}`}
                className="flex items-center gap-2.5 px-3.5 py-2 hover:bg-slate-50 transition-colors"
              >
                <ShoppingCart className="w-4 h-4 text-brand-600" />
                <div className="leading-tight">
                  <div className="text-xs font-bold text-slate-900 font-mono">
                    {inv.sales_order_number || 'Sales Order'}
                  </div>
                  <div className="text-[10px] font-medium text-slate-500">Back to Sales Order</div>
                </div>
              </Link>
            )}
            {inv.purchase_order && (
              <Link
                to={`/purchasing/orders/${inv.purchase_order}`}
                className="flex items-center gap-2.5 px-3.5 py-2 hover:bg-slate-50 transition-colors"
              >
                <ShoppingBag className="w-4 h-4 text-brand-600" />
                <div className="leading-tight">
                  <div className="text-xs font-bold text-slate-900 font-mono">
                    {inv.purchase_order_number || 'Purchase Order'}
                  </div>
                  <div className="text-[10px] font-medium text-slate-500">Back to Purchase Order</div>
                </div>
              </Link>
            )}
          </div>
        </div>
      )}

      {/* Printable Invoice / Bill Sheet */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 md:p-8 print:shadow-none print:border-0 print:p-0">
        <div className="flex flex-col sm:flex-row justify-between gap-4 border-b border-slate-200 pb-6">
          <div>
            <div className="text-lg font-bold text-slate-900">{inv.organization_name}</div>
            <div className="text-xs font-semibold uppercase tracking-wider text-brand-600 mt-1">
              {isSales ? 'Tax Invoice' : 'Vendor Bill'}
            </div>
          </div>
          <div className="sm:text-right">
            <div className="text-xl font-bold font-mono text-slate-900">{inv.invoice_number}</div>
            <div className="text-xs text-slate-500 mt-1">Issue Date: {inv.issue_date}</div>
            {inv.due_date && <div className="text-xs text-slate-500">Due Date: {inv.due_date}</div>}
            {inv.sales_order && inv.sales_order_number && (
              <div className="text-xs text-slate-500">
                Ref SO:{' '}
                <Link
                  to={`/sales/orders/${inv.sales_order}`}
                  className="font-mono font-semibold text-brand-600 hover:underline"
                >
                  {inv.sales_order_number}
                </Link>
              </div>
            )}
            {inv.purchase_order && inv.purchase_order_number && (
              <div className="text-xs text-slate-500">
                Ref PO:{' '}
                <Link
                  to={`/purchasing/orders/${inv.purchase_order}`}
                  className="font-mono font-semibold text-brand-600 hover:underline"
                >
                  {inv.purchase_order_number}
                </Link>
              </div>
            )}
          </div>
        </div>

        <div className="py-5 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {isSales ? 'Bill To' : 'Vendor'}
            </div>
            <div className="text-sm font-bold text-slate-900 mt-1">{inv.partner_name}</div>
            {inv.partner_address && <div className="text-xs text-slate-600 mt-0.5">{inv.partner_address}</div>}
            {inv.partner_email && <div className="text-xs text-slate-600">{inv.partner_email}</div>}
            {inv.partner_phone && <div className="text-xs text-slate-600">{inv.partner_phone}</div>}
            {inv.partner_tax_id && (
              <div className="text-xs text-slate-600 font-mono mt-0.5">Tax ID: {inv.partner_tax_id}</div>
            )}
          </div>
          <div className="sm:text-right">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Balance Due</div>
            <div className="text-2xl font-bold text-slate-900 mt-1">
              {formatCurrency(inv.balance_due, inv.currency)}
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              Paid: {formatCurrency(inv.amount_paid, inv.currency)} of {formatCurrency(inv.total_amount, inv.currency)}
            </div>
          </div>
        </div>

        {/* Line Items Table */}
        <div className="overflow-x-auto py-5">
          <table className="w-full text-sm text-left">
            <thead className="border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase">
              <tr>
                <th className="py-2 pr-4">Description</th>
                <th className="py-2 px-3 text-right">Qty</th>
                <th className="py-2 px-3 text-right">Unit Price</th>
                <th className="py-2 px-3 text-right">Tax %</th>
                <th className="py-2 pl-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {inv.lines.map((line) => (
                <tr key={line.id}>
                  <td className="py-3 pr-4">
                    <div className="font-medium text-slate-900">{line.description}</div>
                    {line.item_code && <div className="text-xs font-mono text-slate-400">{line.item_code}</div>}
                  </td>
                  <td className="py-3 px-3 text-right">{Number(line.quantity)}</td>
                  <td className="py-3 px-3 text-right">{formatCurrency(line.unit_price, inv.currency)}</td>
                  <td className="py-3 px-3 text-right">{Number(line.tax_percent)}%</td>
                  <td className="py-3 pl-3 text-right font-semibold text-slate-900">
                    {formatCurrency(line.line_total, inv.currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Totals */}
        <div className="flex justify-end border-t border-slate-200 pt-4">
          <div className="w-full max-w-xs space-y-1.5 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span>{formatCurrency(inv.subtotal, inv.currency)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Tax</span>
              <span>{formatCurrency(inv.tax_amount, inv.currency)}</span>
            </div>
            <div className="flex justify-between font-bold text-base text-slate-900 border-t border-slate-200 pt-2">
              <span>Total</span>
              <span>{formatCurrency(inv.total_amount, inv.currency)}</span>
            </div>
            <div className="flex justify-between text-emerald-700 font-medium">
              <span>Amount Paid</span>
              <span>-{formatCurrency(inv.amount_paid, inv.currency)}</span>
            </div>
            <div className="flex justify-between font-bold text-amber-700 border-t border-slate-200 pt-2">
              <span>Balance Due</span>
              <span>{formatCurrency(inv.balance_due, inv.currency)}</span>
            </div>
          </div>
        </div>

        {inv.notes && (
          <div className="mt-6 pt-4 border-t border-slate-100 text-xs text-slate-600">
            <span className="font-semibold text-slate-700">Notes: </span>
            {inv.notes}
          </div>
        )}
      </div>

      {/* Payment History (hidden when printing) */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm print:hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 font-semibold text-sm text-slate-900">
          Payment History
        </div>
        {inv.payments.length === 0 ? (
          <div className="px-5 py-6 text-sm text-slate-400 text-center">No payments recorded yet.</div>
        ) : (
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs font-semibold text-slate-600 uppercase">
              <tr>
                <th className="px-4 py-2.5">Date</th>
                <th className="px-4 py-2.5">Method</th>
                <th className="px-4 py-2.5">Reference</th>
                <th className="px-4 py-2.5">Recorded By</th>
                <th className="px-4 py-2.5 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {inv.payments.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-2.5 text-xs text-slate-700">{p.payment_date}</td>
                  <td className="px-4 py-2.5 text-xs font-medium text-slate-700">{p.method.replace('_', ' ')}</td>
                  <td className="px-4 py-2.5 text-xs font-mono text-slate-500">{p.reference || '—'}</td>
                  <td className="px-4 py-2.5 text-xs text-slate-500">{p.recorded_by_name || '—'}</td>
                  <td className="px-4 py-2.5 text-right font-semibold text-emerald-700">
                    {formatCurrency(p.amount, inv.currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <RecordMetadata
          createdBy={inv.created_by_name}
          createdAt={inv.created_at}
          updatedAt={inv.updated_at}
        />
      </div>

      {/* Payment Modal */}
      {payModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 print:hidden">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md border border-slate-200">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <h2 className="text-base font-bold text-slate-900">Record Payment</h2>
              <button onClick={() => setPayModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                paymentMutation.mutate();
              }}
              className="p-5 space-y-4"
            >
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Amount *</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  max={inv.balance_due}
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Balance due: {formatCurrency(inv.balance_due, inv.currency)}
                </p>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Payment Method</label>
                <select
                  value={method}
                  onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                >
                  <option value="BANK_TRANSFER">Bank Transfer</option>
                  <option value="UPI">UPI</option>
                  <option value="CASH">Cash</option>
                  <option value="CARD">Card</option>
                  <option value="CHEQUE">Cheque</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Reference / Transaction ID</label>
                <input
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  placeholder="NEFT / UTR / Cheque #"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPayModal(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={paymentMutation.isPending}
                  className="px-4 py-2 text-sm font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg disabled:opacity-50"
                >
                  {paymentMutation.isPending ? 'Saving...' : 'Save Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmDeleteOpen}
        title={`Delete ${isSales ? 'Invoice' : 'Vendor Bill'}?`}
        message={`Are you sure you want to permanently delete "${inv.invoice_number}"? This action cannot be undone.`}
        confirmLabel="Delete"
        variant="danger"
        loading={deleteMutation.isPending}
        onConfirm={() => deleteMutation.mutate()}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </div>
  );
};
