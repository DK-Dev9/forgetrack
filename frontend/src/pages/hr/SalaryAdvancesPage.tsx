import React, { useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Search, Trash2, X } from 'lucide-react';
import { hrApi } from '../../api/hrApi';
import { HrPaymentMethod, SalaryAdvance } from '../../types/hr';
import { useAuth } from '../../context/AuthContext';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { formatCurrency } from '../commercial/commercialUtils';

export const SalaryAdvancesPage: React.FC = () => {
  const { isViewer } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const employeeFilter = searchParams.get('employee') || '';
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<SalaryAdvance | null>(null);

  // Give Upad modal
  const [modalOpen, setModalOpen] = useState(false);
  const [employee, setEmployee] = useState(employeeFilter);
  const [amount, setAmount] = useState('');
  const [advanceDate, setAdvanceDate] = useState(new Date().toISOString().slice(0, 10));
  const [method, setMethod] = useState<HrPaymentMethod>('CASH');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');

  const queryParams = {
    employee: employeeFilter || undefined,
    status: statusFilter || undefined,
    date_from: dateFrom || undefined,
    date_to: dateTo || undefined,
    search: search || undefined,
  };

  const { data: advances = [], isLoading } = useQuery({
    queryKey: ['hr-advances', queryParams],
    queryFn: () => hrApi.getAdvances(queryParams),
  });

  const { data: summary } = useQuery({
    queryKey: ['hr-advances-summary', queryParams],
    queryFn: () => hrApi.getAdvanceSummary(queryParams),
  });

  const { data: employees = [] } = useQuery({
    queryKey: ['hr-employees-select'],
    queryFn: () => hrApi.getEmployees({ is_active: 'true' }),
    enabled: modalOpen,
  });

  const createMutation = useMutation({
    mutationFn: () =>
      hrApi.createAdvance({
        employee,
        amount,
        advance_date: advanceDate,
        method,
        reference,
        notes,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr-advances'] });
      queryClient.invalidateQueries({ queryKey: ['hr-advances-summary'] });
      queryClient.invalidateQueries({ queryKey: ['hr-employees'] });
      queryClient.invalidateQueries({ queryKey: ['hr-employee'] });
      setModalOpen(false);
      setError(null);
    },
    onError: (err: Error) => setError(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => hrApi.deleteAdvance(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr-advances'] });
      queryClient.invalidateQueries({ queryKey: ['hr-advances-summary'] });
      queryClient.invalidateQueries({ queryKey: ['hr-employees'] });
      setToDelete(null);
      setError(null);
    },
    onError: (err: Error) => {
      setToDelete(null);
      setError(err.message);
    },
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Upad / Salary Advances</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Track money given to workers before salary day — auto-deducted when paying salary.
          </p>
        </div>
        {!isViewer && (
          <button
            onClick={() => {
              setEmployee(employeeFilter);
              setAmount('');
              setAdvanceDate(new Date().toISOString().slice(0, 10));
              setReference('');
              setNotes('');
              setError(null);
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-600 text-white text-sm font-medium hover:bg-amber-700 shadow-sm"
          >
            <Plus className="w-4 h-4" /> Give Upad
          </button>
        )}
      </div>

      {error && <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm">{error}</div>}

      {/* Dynamic Summary KPIs */}
      {summary && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-xs font-medium text-slate-500">Total Upad Given</div>
            <div className="text-xl font-bold text-slate-900 mt-1">{formatCurrency(summary.total_upad)}</div>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-xs font-medium text-slate-500">Pending Deduction</div>
            <div className="text-xl font-bold text-amber-700 mt-1">{formatCurrency(summary.pending_upad)}</div>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-xs font-medium text-slate-500">Settled in Salary</div>
            <div className="text-xl font-bold text-emerald-700 mt-1">{formatCurrency(summary.settled_upad)}</div>
          </div>
        </div>
      )}

      {/* Filter Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-3 flex flex-col lg:flex-row gap-3">
        <div className="flex-1 flex items-center gap-2 px-2">
          <Search className="w-4 h-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by employee name, code, or reference..."
            className="flex-1 text-sm bg-transparent focus:outline-none text-slate-800 placeholder-slate-400"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="text-sm border border-slate-200 rounded-lg px-3 py-1.5 bg-slate-50 text-slate-700"
        >
          <option value="">All Statuses</option>
          <option value="PENDING">Pending Deduction</option>
          <option value="SETTLED">Settled in Salary</option>
        </select>
        <div className="flex items-center gap-1.5">
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 text-slate-700"
          />
          <span className="text-xs text-slate-400">to</span>
          <input
            type="date"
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
              className="text-xs text-slate-500 hover:text-rose-600 px-1.5"
            >
              ×
            </button>
          )}
        </div>
        {employeeFilter && (
          <button
            type="button"
            onClick={() => setSearchParams({})}
            className="text-xs font-medium px-2.5 py-1.5 rounded-lg bg-brand-50 text-brand-700 border border-brand-200"
          >
            Employee filter ×
          </button>
        )}
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Employee</th>
                <th className="px-4 py-3">Method</th>
                <th className="px-4 py-3">Notes / Ref</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3">Status</th>
                {!isViewer && <th className="px-4 py-3 text-right w-12"></th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-400">Loading Upad records...</td>
                </tr>
              ) : advances.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-400">No Upad records found.</td>
                </tr>
              ) : (
                advances.map((adv) => (
                  <tr key={adv.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 text-xs text-slate-600">{adv.advance_date}</td>
                    <td className="px-4 py-3">
                      <Link
                        to={`/hr/employees/${adv.employee}`}
                        className="font-semibold text-slate-900 hover:text-brand-600"
                      >
                        {adv.employee_name}
                      </Link>
                      <div className="text-[11px] font-mono text-slate-400">{adv.employee_code}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{adv.method.replace('_', ' ')}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {adv.notes || adv.reference || '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-slate-900">
                      {formatCurrency(adv.amount)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                          adv.status === 'PENDING'
                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        }`}
                      >
                        {adv.status === 'PENDING' ? 'Pending' : 'Settled'}
                      </span>
                    </td>
                    {!isViewer && (
                      <td className="px-4 py-3 text-right">
                        {adv.status === 'PENDING' && (
                          <button
                            type="button"
                            onClick={() => setToDelete(adv)}
                            className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                            title="Delete pending Upad"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Give Upad Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md border border-slate-200">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <h2 className="text-base font-bold text-slate-900">Give Upad (Salary Advance)</h2>
              <button onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!employee) return setError('Please select an employee.');
                createMutation.mutate();
              }}
              className="p-5 space-y-4"
            >
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Employee *</label>
                <SearchableSelect
                  value={employee}
                  onChange={setEmployee}
                  placeholder="Search employee..."
                  options={employees.map((e) => ({
                    value: e.id,
                    label: e.full_name,
                    sublabel: e.code,
                  }))}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Amount (₹) *</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="2000"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Date</label>
                  <input
                    type="date"
                    value={advanceDate}
                    onChange={(e) => setAdvanceDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Method</label>
                  <select
                    value={method}
                    onChange={(e) => setMethod(e.target.value as HrPaymentMethod)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  >
                    <option value="CASH">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="BANK_TRANSFER">Bank Transfer</option>
                    <option value="CHEQUE">Cheque</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Reference</label>
                  <input
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    placeholder="Optional UTR"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Notes / Reason</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createMutation.isPending}
                  className="px-4 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg"
                >
                  {createMutation.isPending ? 'Saving...' : 'Save Upad'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(toDelete)}
        title="Delete Upad Record?"
        message={`Delete pending Upad of ${formatCurrency(toDelete?.amount)} for ${toDelete?.employee_name || ''}?`}
        confirmLabel="Delete"
        variant="danger"
        loading={deleteMutation.isPending}
        onConfirm={() => {
          if (toDelete) deleteMutation.mutate(toDelete.id);
        }}
        onCancel={() => setToDelete(null)}
      />
    </div>
  );
};
