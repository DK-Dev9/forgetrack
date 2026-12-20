export type WageType = 'MONTHLY' | 'DAILY';
export type HrPaymentMethod = 'CASH' | 'UPI' | 'BANK_TRANSFER' | 'CHEQUE';
export type AdvanceStatus = 'PENDING' | 'SETTLED';

export interface Employee {
  id: string;
  code: string;
  full_name: string;
  phone: string;
  email: string;
  department: string;
  designation: string;
  wage_type: WageType;
  base_salary: string;
  joining_date: string;
  address: string;
  is_active: boolean;
  notes: string;
  pending_upad: string;
  pending_upad_count: number;
  salary_payment_count: number;
  total_salary_paid: string;
  created_by_name?: string | null;
  created_at: string;
  updated_at: string;
}

export interface SalaryAdvance {
  id: string;
  employee: string;
  employee_name: string;
  employee_code: string;
  amount: string;
  advance_date: string;
  method: HrPaymentMethod;
  reference: string;
  status: AdvanceStatus;
  settled_in_payment: string | null;
  notes: string;
  created_by_name?: string | null;
  created_at: string;
  updated_at: string;
}

export interface SalaryPayment {
  id: string;
  employee: string;
  employee_name: string;
  employee_code: string;
  period_label: string;
  payment_date: string;
  days_worked: string | null;
  gross_salary: string;
  bonus: string;
  advance_deducted: string;
  other_deductions: string;
  net_paid: string;
  method: HrPaymentMethod;
  reference: string;
  notes: string;
  created_by_name?: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdvanceSummary {
  total_upad: string;
  pending_upad: string;
  settled_upad: string;
  count: number;
}

export interface SalarySummary {
  total_gross: string;
  total_upad_deducted: string;
  total_net_paid: string;
  count: number;
}
