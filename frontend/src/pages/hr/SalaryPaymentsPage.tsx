import React, { useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Search, X } from 'lucide-react';
import { hrApi } from '../../api/hrApi';
import { HrPaymentMethod } from '../../types/hr';
import { useAuth } from '../../context/AuthContext';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { formatCurrency } from '../commercial/commercialUtils';

export const SalaryPaymentsPage: React.FC = () => {
  const { isViewer } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const employeeFilter = searchParams.get('employee') || '';
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const currentMonthLabel = new Date().toLocaleString('en-IN', { month: 'long', year: 'numeric' });
  const [employee, setEmployee] = useState(employeeFilter);
  const [periodLabel, setPeriodLabel] = useState(currentMonthLabel);
  const [grossSalary, setGrossSalary] = useState('0');
  const [bonus, setBonus] = useState('0');
  const [advanceDeducted, setAdvanceDeducted] = useState('0');
  const [otherDeductions, setOtherDeductions] = useState('0');
  const [method, setMethod] = useState<HrPaymentMethod>('BANK_TRANSFER');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');

  const queryParams = {
    employee: employeeFilter || undefined,
    date_from: dateFrom || undefined,
    date_to: dateTo || undefined,
    search: search || undefined,
  };

  const { data: payments = [], isLoading } = useQuery({
    queryKey: ['hr-payments', queryParams],
    queryFn: () => hrApi.getPayments(queryParams),
  });

  const { data: summary } = useQuery({
    queryKey: ['hr-payments-summary', queryParams],
    queryFn: () => hrApi.getPaymentSummary(queryParams),
  });

  const { data: employees = [] } = useQuery({
    queryKey: ['hr-employees-select'],
    queryFn: () => hrApi.getEmployees({ is_active: 'true' }),
    enabled: modalOpen,
  });

  const handleSelectEmployee = (empId: string) => {
    setEmployee(empId);
    const found = employees.find((e) => e.id === empId);
    if (found) {
      const base = Number(found.base_salary || 0);
      setGrossSalary(found.wage_type === 'DAILY' ? String(base * 26) : String(base));
      setAdvanceDeducted(String(Number(found.pending_upad || 0)));
    }
  };

  const createMutation = useMutation({
    mutationFn: () =>
      hrApi.createPayment({
        employee,
        period_label: periodLabel,
        gross_salary: grossSalary,
        bonus: bonus || '0',
        advance_deducted: advanceDeducted || '0',
        other_deductions: otherDeductions || '0',
        method,
        reference,
        notes,
        settle_pending_advances: true,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr-payments'] });
      queryClient.invalidateQueries({ queryKey: ['hr-payments-summary'] });
      queryClient.invalidateQueries({ queryKey: ['hr-advances'] });
      queryClient.invalidateQueries({ queryKey: ['hr-employees'] });
      queryClient.invalidateQueries({ queryKey: ['hr-employee'] });
      setModalOpen(false);
      setError(null);
    },
    onError: (err: Error) => setError(err.message),
  });

  const selectedEmp = employees.find((e) => e.id === employee);
  const netPayable =
    Number(grossSalary || 0) +
    Number(bonus || 0) -
    Number(advanceDeducted || 0) -
    Number(otherDeductions || 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Salary Payments</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Pay monthly or daily salaries and automatically settle pending Upad advances.
          </p>
        </div>
        {!isViewer && (
          <button
            onClick={() => {
              setEmployee(employeeFilter);
              setPeriodLabel(currentMonthLabel);
              setGrossSalary('0');
              setBonus('0');
              setAdvanceDeducted('0');
              setOtherDeductions('0');
              setReference('');
              setNotes('');
              setError(null);
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700 shadow-sm"
          >
            <Plus className="w-4 h-4" /> Pay Salary
          </button>
        )}
      </div>

      {error && <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm">{error}</div>}

      {/* Dynamic Summary KPIs */}
      {summary && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-xs font-medium text-slate-500">Total Gross Salary</div>
            <div className="text-xl font-bold text-slate-900 mt-1">{formatCurrency(summary.total_gross)}</div>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-xs font-medium text-slate-500">Upad Deducted</div>
            <div className="text-xl font-bold text-amber-700 mt-1">{formatCurrency(summary.total_upad_deducted)}</div>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-xs font-medium text-slate-500">Net Salary Paid</div>
            <div className="text-xl font-bold text-emerald-700 mt-1">{formatCurrency(summary.total_net_paid)}</div>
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
            placeholder="Search by employee or period..."
            className="flex-1 text-sm bg-transparent focus:outline-none text-slate-800 placeholder-slate-400"
          />
        </div>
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
                <th className="px-4 py-3">Period</th>
                <th className="px-4 py-3 text-right">Gross</th>
                <th className="px-4 py-3 text-right">Upad Ded.</th>
                <th className="px-4 py-3 text-right">Net Paid</th>
                <th className="px-4 py-3">Method</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-400">Loading salary payments...</td>
                </tr>
              ) : payments.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-400">No salary payments found.</td>
                </tr>
              ) : (
                payments.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 text-xs text-slate-600">{p.payment_date}</td>
                    <td className="px-4 py-3">
                      <Link
                        to={`/hr/employees/${p.employee}`}
                        className="font-semibold text-slate-900 hover:text-brand-600"
                      >
                        {p.employee_name}
                      </Link>
                      <div className="text-[11px] font-mono text-slate-400">{p.employee_code}</div>
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-slate-700">{p.period_label}</td>
                    <td className="px-4 py-3 text-right text-slate-700">{formatCurrency(p.gross_salary)}</td>
                    <td className="px-4 py-3 text-right text-amber-700 font-medium">
                      -{formatCurrency(p.advance_deducted)}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-emerald-700">
                      {formatCurrency(p.net_paid)}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{p.method.replace('_', ' ')}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pay Salary Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-lg border border-slate-200 my-8">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <h2 className="text-base font-bold text-slate-900">Record Salary Payment</h2>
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
                  onChange={handleSelectEmployee}
                  placeholder="Search employee..."
                  options={employees.map((e) => ({
                    value: e.id,
                    label: e.full_name,
                    sublabel: `${e.code} • Pending Upad: ${formatCurrency(e.pending_upad)}`,
                  }))}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Period *</label>
                <input
                  required
                  value={periodLabel}
                  onChange={(e) => setPeriodLabel(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Gross Salary (₹) *</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={grossSalary}
                    onChange={(e) => setGrossSalary(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Bonus / OT (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={bonus}
                    onChange={(e) => setBonus(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-amber-700 mb-1">
                    Upad Deducted {selectedEmp ? `(Pending: ${formatCurrency(selectedEmp.pending_upad)})` : ''}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={advanceDeducted}
                    onChange={(e) => setAdvanceDeducted(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-amber-300 bg-amber-50/40 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Other Deductions (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={otherDeductions}
                    onChange={(e) => setOtherDeductions(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-between">
                <span className="text-xs font-semibold text-emerald-800 uppercase">Net Payable</span>
                <span className="text-lg font-bold text-emerald-800">{formatCurrency(netPayable)}</span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Method</label>
                  <select
                    value={method}
                    onChange={(e) => setMethod(e.target.value as HrPaymentMethod)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  >
                    <option value="BANK_TRANSFER">Bank Transfer</option>
                    <option value="CASH">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="CHEQUE">Cheque</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Reference</label>
                  <input
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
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
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
                >
                  {createMutation.isPending ? 'Saving...' : 'Confirm & Pay'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
