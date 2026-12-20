import { apiClient } from './client';
import {
  Employee,
  SalaryAdvance,
  SalaryPayment,
  AdvanceSummary,
  SalarySummary,
  HrPaymentMethod,
} from '../types/hr';

export const hrApi = {
  // Employees
  getEmployees: async (params?: { search?: string; is_active?: string }): Promise<Employee[]> => {
    const res = await apiClient.get('/hr/employees/', { params });
    return res.data.results || res.data;
  },
  getEmployee: async (id: string): Promise<Employee> => {
    const res = await apiClient.get<Employee>(`/hr/employees/${id}/`);
    return res.data;
  },
  createEmployee: async (data: Partial<Employee>): Promise<Employee> => {
    const res = await apiClient.post<Employee>('/hr/employees/', data);
    return res.data;
  },
  updateEmployee: async (id: string, data: Partial<Employee>): Promise<Employee> => {
    const res = await apiClient.patch<Employee>(`/hr/employees/${id}/`, data);
    return res.data;
  },
  deleteEmployee: async (id: string): Promise<void> => {
    await apiClient.delete(`/hr/employees/${id}/`);
  },

  // Upad / Salary Advances
  getAdvances: async (params?: {
    employee?: string;
    status?: string;
    date_from?: string;
    date_to?: string;
    search?: string;
  }): Promise<SalaryAdvance[]> => {
    const res = await apiClient.get('/hr/advances/', { params });
    return res.data.results || res.data;
  },
  getAdvanceSummary: async (params?: {
    employee?: string;
    status?: string;
    date_from?: string;
    date_to?: string;
    search?: string;
  }): Promise<AdvanceSummary> => {
    const res = await apiClient.get<AdvanceSummary>('/hr/advances/summary/', { params });
    return res.data;
  },
  createAdvance: async (data: {
    employee: string;
    amount: string;
    advance_date?: string;
    method: HrPaymentMethod;
    reference?: string;
    notes?: string;
  }): Promise<SalaryAdvance> => {
    const res = await apiClient.post<SalaryAdvance>('/hr/advances/', data);
    return res.data;
  },
  deleteAdvance: async (id: string): Promise<void> => {
    await apiClient.delete(`/hr/advances/${id}/`);
  },

  // Salary Payments
  getPayments: async (params?: {
    employee?: string;
    date_from?: string;
    date_to?: string;
    search?: string;
  }): Promise<SalaryPayment[]> => {
    const res = await apiClient.get('/hr/payments/', { params });
    return res.data.results || res.data;
  },
  getPaymentSummary: async (params?: {
    employee?: string;
    date_from?: string;
    date_to?: string;
    search?: string;
  }): Promise<SalarySummary> => {
    const res = await apiClient.get<SalarySummary>('/hr/payments/summary/', { params });
    return res.data;
  },
  createPayment: async (data: {
    employee: string;
    period_label: string;
    payment_date?: string;
    days_worked?: string | null;
    gross_salary: string;
    bonus?: string;
    advance_deducted?: string;
    other_deductions?: string;
    method: HrPaymentMethod;
    reference?: string;
    notes?: string;
    settle_pending_advances?: boolean;
  }): Promise<SalaryPayment> => {
    const res = await apiClient.post<SalaryPayment>('/hr/payments/', data);
    return res.data;
  },
};
