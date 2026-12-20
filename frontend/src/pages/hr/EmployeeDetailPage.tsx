import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Save,
  RotateCcw,
  Plus,
  Trash2,
  Wallet,
  Banknote,
  User,
  X,
} from 'lucide-react';
import { hrApi } from '../../api/hrApi';
import { WageType, HrPaymentMethod } from '../../types/hr';
import { useAuth } from '../../context/AuthContext';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { formatCurrency, RecordMetadata } from '../commercial/commercialUtils';

export const EmployeeDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const isNew = !id || id === 'new';
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { isViewer } = useAuth();

  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  // Quick Upad modal
  const [upadModal, setUpadModal] = useState(false);
  const [upadAmount, setUpadAmount] = useState('');
  const [upadMethod, setUpadMethod] = useState<HrPaymentMethod>('CASH');
  const [upadRef, setUpadRef] = useState('');
  const [upadNotes, setUpadNotes] = useState('');

  // Quick Salary modal
  const [salaryModal, setSalaryModal] = useState(false);
  const currentMonthLabel = new Date().toLocaleString('en-IN', { month: 'long', year: 'numeric' });
  const [periodLabel, setPeriodLabel] = useState(currentMonthLabel);
  const [daysWorked, setDaysWorked] = useState('26');
  const [grossSalary, setGrossSalary] = useState('');
  const [bonus, setBonus] = useState('0');
  const [advanceDeducted, setAdvanceDeducted] = useState('0');
  const [otherDeductions, setOtherDeductions] = useState('0');
  const [salMethod, setSalMethod] = useState<HrPaymentMethod>('BANK_TRANSFER');
  const [salRef, setSalRef] = useState('');
  const [salNotes, setSalNotes] = useState('');

  const emptyForm = {
    code: '',
    full_name: '',
    phone: '',
    email: '',
    department: 'Production',
    designation: '',
    wage_type: 'MONTHLY' as WageType,
    base_salary: '0',
    joining_date: new Date().toISOString().slice(0, 10),
    address: '',
    is_active: true,
    notes: '',
  };
  const [form, setForm] = useState(emptyForm);

  const { data: employee, isLoading } = useQuery({
    queryKey: ['hr-employee', id],
    queryFn: () => hrApi.getEmployee(id!),
    enabled: !isNew,
  });

  useEffect(() => {
    if (isNew) {
      setForm(emptyForm);
      setDirty(false);
    } else if (employee) {
      setForm({
        code: employee.code,
        full_name: employee.full_name,
        phone: employee.phone || '',
        email: employee.email || '',
        department: employee.department || '',
        designation: employee.designation || '',
        wage_type: employee.wage_type,
        base_salary: String(Number(employee.base_salary || 0)),
        joining_date: employee.joining_date,
        address: employee.address || '',
        is_active: employee.is_active,
        notes: employee.notes || '',
      });
      setDirty(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [employee, id, isNew]);

  const updateField = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setDirty(true);
    setMessage(null);
  };

  const saveMutation = useMutation({
    mutationFn: () =>
      isNew ? hrApi.createEmployee(form) : hrApi.updateEmployee(id!, form),
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ['hr-employees'] });
      queryClient.invalidateQueries({ queryKey: ['hr-employee', saved.id] });
      setDirty(false);
      setError(null);
      setMessage('Employee saved.');
      if (isNew) navigate(`/hr/employees/${saved.id}`, { replace: true });
    },
    onError: (err: Error) => setError(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: () => hrApi.deleteEmployee(id!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr-employees'] });
      setConfirmDeleteOpen(false);
      navigate('/hr/employees', { replace: true });
    },
    onError: (err: Error) => {
      setConfirmDeleteOpen(false);
      setError(err.message);
    },
  });

  const upadMutation = useMutation({
    mutationFn: () =>
      hrApi.createAdvance({
        employee: id!,
        amount: upadAmount,
        method: upadMethod,
        reference: upadRef,
        notes: upadNotes,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr-employee', id] });
      queryClient.invalidateQueries({ queryKey: ['hr-employees'] });
      queryClient.invalidateQueries({ queryKey: ['hr-advances'] });
      setUpadModal(false);
      setMessage('Upad (advance) recorded.');
      setError(null);
    },
    onError: (err: Error) => setError(err.message),
  });

  const salaryMutation = useMutation({
    mutationFn: () =>
      hrApi.createPayment({
        employee: id!,
        period_label: periodLabel,
        days_worked: employee?.wage_type === 'DAILY' ? daysWorked : null,
        gross_salary: grossSalary,
        bonus: bonus || '0',
        advance_deducted: advanceDeducted || '0',
        other_deductions: otherDeductions || '0',
        method: salMethod,
        reference: salRef,
        notes: salNotes,
        settle_pending_advances: true,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr-employee', id] });
      queryClient.invalidateQueries({ queryKey: ['hr-employees'] });
      queryClient.invalidateQueries({ queryKey: ['hr-advances'] });
      queryClient.invalidateQueries({ queryKey: ['hr-payments'] });
      setSalaryModal(false);
      setMessage('Salary payment recorded and pending Upad settled.');
      setError(null);
    },
    onError: (err: Error) => setError(err.message),
  });

  const openSalaryModal = () => {
    if (!employee) return;
    setPeriodLabel(currentMonthLabel);
    setDaysWorked('26');
    const base = Number(employee.base_salary || 0);
    setGrossSalary(employee.wage_type === 'DAILY' ? String(base * 26) : String(base));
    setBonus('0');
    setAdvanceDeducted(String(Number(employee.pending_upad || 0)));
    setOtherDeductions('0');
    setSalRef('');
    setSalNotes('');
    setError(null);
    setSalaryModal(true);
  };

  const netPayable =
    Number(grossSalary || 0) +
    Number(bonus || 0) -
    Number(advanceDeducted || 0) -
    Number(otherDeductions || 0);

  if (!isNew && isLoading) {
    return <div className="p-10 text-center text-slate-400">Loading employee...</div>;
  }

  return (
    <div className="space-y-4">
      {/* Control Panel */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Link
            to="/hr/employees"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="w-4 h-4" /> Employees
          </Link>
          <span className="text-slate-300">/</span>
          <span className="text-sm font-semibold text-slate-900 truncate max-w-xs">
            {isNew ? 'New' : form.full_name}
          </span>
        </div>

        {!isViewer && (
          <div className="flex flex-wrap items-center gap-2">
            {!isNew && employee && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setUpadAmount('');
                    setUpadRef('');
                    setUpadNotes('');
                    setError(null);
                    setUpadModal(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700"
                >
                  <Wallet className="w-3.5 h-3.5" /> Give Upad
                </button>
                <button
                  type="button"
                  onClick={openSalaryModal}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                >
                  <Banknote className="w-3.5 h-3.5" /> Pay Salary
                </button>
              </>
            )}
            {(dirty || isNew) && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    if (!form.full_name.trim()) return setError('Full Name is required.');
                    saveMutation.mutate();
                  }}
                  disabled={saveMutation.isPending}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-brand-600 text-white text-xs font-semibold hover:bg-brand-700"
                >
                  <Save className="w-3.5 h-3.5" /> {saveMutation.isPending ? 'Saving...' : 'Save'}
                </button>
                <button
                  type="button"
                  onClick={() => (isNew ? navigate('/hr/employees') : setDirty(false))}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Discard
                </button>
              </>
            )}
            {!isNew && (
              <>
                <Link
                  to="/hr/employees/new"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50"
                >
                  <Plus className="w-3.5 h-3.5" /> New
                </Link>
                <button
                  type="button"
                  title="Delete employee"
                  onClick={() => setConfirmDeleteOpen(true)}
                  className="inline-flex items-center justify-center p-1.5 rounded-md border border-slate-300 bg-white text-slate-500 hover:text-rose-600 hover:border-rose-300 hover:bg-rose-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {error && <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm">{error}</div>}
      {message && <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm">{message}</div>}

      {/* Form Sheet */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {/* Smart Buttons */}
        {!isNew && employee && (
          <div className="flex flex-wrap justify-end px-4 py-2.5 bg-slate-50/70 border-b border-slate-200">
            <div className="inline-flex rounded-lg overflow-hidden border border-slate-200 bg-white">
              <Link
                to={`/hr/advances?employee=${employee.id}`}
                className="flex items-center gap-2.5 px-3.5 py-2 hover:bg-slate-50 border-r border-slate-200"
              >
                <Wallet className="w-4 h-4 text-amber-600" />
                <div className="leading-tight">
                  <div className="text-sm font-bold text-slate-900">
                    {formatCurrency(employee.pending_upad)}
                  </div>
                  <div className="text-[10px] font-medium text-slate-500">
                    Pending Upad ({employee.pending_upad_count})
                  </div>
                </div>
              </Link>
              <Link
                to={`/hr/payroll?employee=${employee.id}`}
                className="flex items-center gap-2.5 px-3.5 py-2 hover:bg-slate-50"
              >
                <Banknote className="w-4 h-4 text-emerald-600" />
                <div className="leading-tight">
                  <div className="text-sm font-bold text-slate-900">
                    {employee.salary_payment_count}
                  </div>
                  <div className="text-[10px] font-medium text-slate-500">
                    Salaries ({formatCurrency(employee.total_salary_paid)})
                  </div>
                </div>
              </Link>
            </div>
          </div>
        )}

        <div className="p-6 md:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-start gap-5">
            <div className="w-16 h-16 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 flex-shrink-0">
              <User className="w-8 h-8" />
            </div>
            <div className="flex-1 space-y-2 min-w-0">
              <div className="flex flex-wrap gap-2">
                {(['MONTHLY', 'DAILY'] as WageType[]).map((wt) => (
                  <button
                    key={wt}
                    type="button"
                    disabled={isViewer}
                    onClick={() => updateField('wage_type', wt)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                      form.wage_type === wt
                        ? 'bg-brand-50 text-brand-700 border-brand-300'
                        : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {wt === 'MONTHLY' ? 'Monthly Salary' : 'Daily Wage'}
                  </button>
                ))}
              </div>
              <input
                type="text"
                disabled={isViewer}
                value={form.full_name}
                onChange={(e) => updateField('full_name', e.target.value)}
                placeholder="Employee Full Name..."
                className="w-full text-2xl font-bold text-slate-900 bg-transparent border-b border-transparent hover:border-slate-200 focus:border-brand-500 focus:outline-none pb-1 placeholder-slate-300"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-5 pt-2">
            <div className="space-y-4">
              <div className="grid grid-cols-3 items-center gap-2">
                <label className="text-xs font-semibold text-slate-600">Employee Code</label>
                <input
                  disabled={isViewer}
                  value={form.code}
                  onChange={(e) => updateField('code', e.target.value)}
                  placeholder="Auto-generated if blank"
                  className="col-span-2 text-sm font-mono text-slate-900 border-b border-slate-200 focus:border-brand-500 focus:outline-none py-1.5 bg-transparent placeholder-slate-300"
                />
              </div>
              <div className="grid grid-cols-3 items-center gap-2">
                <label className="text-xs font-semibold text-slate-600">Department</label>
                <input
                  disabled={isViewer}
                  value={form.department}
                  onChange={(e) => updateField('department', e.target.value)}
                  placeholder="Production / Assembly"
                  className="col-span-2 text-sm text-slate-900 border-b border-slate-200 focus:border-brand-500 focus:outline-none py-1.5 bg-transparent"
                />
              </div>
              <div className="grid grid-cols-3 items-center gap-2">
                <label className="text-xs font-semibold text-slate-600">Designation</label>
                <input
                  disabled={isViewer}
                  value={form.designation}
                  onChange={(e) => updateField('designation', e.target.value)}
                  placeholder="Welder / Operator"
                  className="col-span-2 text-sm text-slate-900 border-b border-slate-200 focus:border-brand-500 focus:outline-none py-1.5 bg-transparent"
                />
              </div>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-3 items-center gap-2">
                <label className="text-xs font-semibold text-slate-600">
                  {form.wage_type === 'DAILY' ? 'Daily Rate (₹)' : 'Monthly Salary (₹)'}
                </label>
                <input
                  type="number"
                  step="0.01"
                  disabled={isViewer}
                  value={form.base_salary}
                  onChange={(e) => updateField('base_salary', e.target.value)}
                  className="col-span-2 text-sm font-semibold text-slate-900 border-b border-slate-200 focus:border-brand-500 focus:outline-none py-1.5 bg-transparent"
                />
              </div>
              <div className="grid grid-cols-3 items-center gap-2">
                <label className="text-xs font-semibold text-slate-600">Phone</label>
                <input
                  disabled={isViewer}
                  value={form.phone}
                  onChange={(e) => updateField('phone', e.target.value)}
                  placeholder="+91 ..."
                  className="col-span-2 text-sm text-slate-900 border-b border-slate-200 focus:border-brand-500 focus:outline-none py-1.5 bg-transparent"
                />
              </div>
              <div className="grid grid-cols-3 items-center gap-2">
                <label className="text-xs font-semibold text-slate-600">Joining Date</label>
                <input
                  type="date"
                  disabled={isViewer}
                  value={form.joining_date}
                  onChange={(e) => updateField('joining_date', e.target.value)}
                  className="col-span-2 text-sm text-slate-900 border-b border-slate-200 focus:border-brand-500 focus:outline-none py-1.5 bg-transparent"
                />
              </div>
            </div>
          </div>

          <div className="pt-5 border-t border-slate-200 grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Address</label>
              <textarea
                rows={2}
                disabled={isViewer}
                value={form.address}
                onChange={(e) => updateField('address', e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Notes</label>
              <textarea
                rows={2}
                disabled={isViewer}
                value={form.notes}
                onChange={(e) => updateField('notes', e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
              <label className="mt-3 inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={isViewer}
                  checked={form.is_active}
                  onChange={(e) => updateField('is_active', e.target.checked)}
                  className="rounded border-slate-300 text-brand-600"
                />
                Active Employee
              </label>
            </div>
          </div>
        </div>

        {!isNew && employee && (
          <RecordMetadata
            createdBy={employee.created_by_name}
            createdAt={employee.created_at}
            updatedAt={employee.updated_at}
          />
        )}
      </div>

      {/* Give Upad Modal */}
      {upadModal && employee && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md border border-slate-200">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <h2 className="text-base font-bold text-slate-900">Give Upad (Advance) — {employee.full_name}</h2>
              <button onClick={() => setUpadModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                upadMutation.mutate();
              }}
              className="p-5 space-y-4"
            >
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Upad Amount (₹) *</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={upadAmount}
                  onChange={(e) => setUpadAmount(e.target.value)}
                  placeholder="e.g. 2000"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Payment Method</label>
                <select
                  value={upadMethod}
                  onChange={(e) => setUpadMethod(e.target.value as HrPaymentMethod)}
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
                  value={upadRef}
                  onChange={(e) => setUpadRef(e.target.value)}
                  placeholder="Optional UTR / receipt #"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Notes / Reason</label>
                <textarea
                  rows={2}
                  value={upadNotes}
                  onChange={(e) => setUpadNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setUpadModal(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={upadMutation.isPending}
                  className="px-4 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg"
                >
                  {upadMutation.isPending ? 'Saving...' : 'Save Upad'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Pay Salary Modal */}
      {salaryModal && employee && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-lg border border-slate-200 my-8">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <h2 className="text-base font-bold text-slate-900">Pay Salary — {employee.full_name}</h2>
              <button onClick={() => setSalaryModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                salaryMutation.mutate();
              }}
              className="p-5 space-y-4"
            >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Period *</label>
                  <input
                    required
                    value={periodLabel}
                    onChange={(e) => setPeriodLabel(e.target.value)}
                    placeholder="December 2026"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                {employee.wage_type === 'DAILY' && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Days Worked</label>
                    <input
                      type="number"
                      step="0.5"
                      value={daysWorked}
                      onChange={(e) => {
                        setDaysWorked(e.target.value);
                        setGrossSalary(String(Number(e.target.value || 0) * Number(employee.base_salary || 0)));
                      }}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                    />
                  </div>
                )}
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
                  <label className="block text-xs font-medium text-slate-700 mb-1">Bonus / Overtime (₹)</label>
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
                    Upad Deducted (Pending: {formatCurrency(employee.pending_upad)})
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
                <span className="text-xs font-semibold text-emerald-800 uppercase">Net Payable Salary</span>
                <span className="text-lg font-bold text-emerald-800">{formatCurrency(netPayable)}</span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Method</label>
                  <select
                    value={salMethod}
                    onChange={(e) => setSalMethod(e.target.value as HrPaymentMethod)}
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
                    value={salRef}
                    onChange={(e) => setSalRef(e.target.value)}
                    placeholder="Optional UTR / slip #"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSalaryModal(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={salaryMutation.isPending}
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
                >
                  {salaryMutation.isPending ? 'Saving...' : 'Confirm & Pay Salary'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Delete Employee?"
        message={`Are you sure you want to permanently delete "${employee?.full_name || ''}"? This cannot be undone.`}
        confirmLabel="Delete"
        variant="danger"
        loading={deleteMutation.isPending}
        onConfirm={() => deleteMutation.mutate()}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </div>
  );
};
