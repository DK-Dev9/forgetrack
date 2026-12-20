import { apiClient } from './client';
import {
  Partner,
  PartnerType,
  PurchaseOrder,
  SalesOrder,
  Invoice,
  InvoiceType,
  CommercialSummary,
  PaymentMethod,
} from '../types/commercial';

export const commercialApi = {
  // Partners (Customers & Vendors)
  getPartners: async (params?: { partner_type?: PartnerType; search?: string }): Promise<Partner[]> => {
    const res = await apiClient.get('/commercial/partners/', { params });
    return res.data.results || res.data;
  },
  getPartner: async (id: string): Promise<Partner> => {
    const res = await apiClient.get<Partner>(`/commercial/partners/${id}/`);
    return res.data;
  },
  createPartner: async (data: Partial<Partner>): Promise<Partner> => {
    const res = await apiClient.post<Partner>('/commercial/partners/', data);
    return res.data;
  },
  updatePartner: async (id: string, data: Partial<Partner>): Promise<Partner> => {
    const res = await apiClient.patch<Partner>(`/commercial/partners/${id}/`, data);
    return res.data;
  },
  deletePartner: async (id: string): Promise<void> => {
    await apiClient.delete(`/commercial/partners/${id}/`);
  },

  // Purchase Orders
  getPurchaseOrders: async (params?: {
    status?: string;
    vendor?: string;
    date_from?: string;
    date_to?: string;
    search?: string;
  }): Promise<PurchaseOrder[]> => {
    const res = await apiClient.get('/commercial/purchase-orders/', { params });
    return res.data.results || res.data;
  },
  getPurchaseOrder: async (id: string): Promise<PurchaseOrder> => {
    const res = await apiClient.get<PurchaseOrder>(`/commercial/purchase-orders/${id}/`);
    return res.data;
  },
  createPurchaseOrder: async (data: {
    po_number?: string;
    vendor: string;
    warehouse: string;
    order_date?: string;
    expected_date?: string | null;
    notes?: string;
    lines: Array<{
      item: string;
      description?: string;
      quantity_ordered: string;
      unit_price: string;
      tax_percent: string;
    }>;
  }): Promise<PurchaseOrder> => {
    const res = await apiClient.post<PurchaseOrder>('/commercial/purchase-orders/', data);
    return res.data;
  },
  sendPurchaseOrder: async (id: string): Promise<PurchaseOrder> => {
    const res = await apiClient.post<PurchaseOrder>(`/commercial/purchase-orders/${id}/send/`);
    return res.data;
  },
  receivePurchaseOrder: async (
    id: string,
    lines?: Array<{ line_id: string; quantity: string }>
  ): Promise<PurchaseOrder> => {
    const res = await apiClient.post<PurchaseOrder>(`/commercial/purchase-orders/${id}/receive/`, {
      lines: lines || [],
    });
    return res.data;
  },
  createBillFromPO: async (id: string, issue = false): Promise<Invoice> => {
    const res = await apiClient.post<Invoice>(`/commercial/purchase-orders/${id}/create-bill/`, {
      issue,
    });
    return res.data;
  },
  cancelPurchaseOrder: async (id: string): Promise<PurchaseOrder> => {
    const res = await apiClient.post<PurchaseOrder>(`/commercial/purchase-orders/${id}/cancel/`);
    return res.data;
  },
  deletePurchaseOrder: async (id: string): Promise<void> => {
    await apiClient.delete(`/commercial/purchase-orders/${id}/`);
  },

  // Sales Orders
  getSalesOrders: async (params?: {
    status?: string;
    customer?: string;
    date_from?: string;
    date_to?: string;
    search?: string;
  }): Promise<SalesOrder[]> => {
    const res = await apiClient.get('/commercial/sales-orders/', { params });
    return res.data.results || res.data;
  },
  getSalesOrder: async (id: string): Promise<SalesOrder> => {
    const res = await apiClient.get<SalesOrder>(`/commercial/sales-orders/${id}/`);
    return res.data;
  },
  createSalesOrder: async (data: {
    so_number?: string;
    customer: string;
    warehouse: string;
    order_date?: string;
    expected_date?: string | null;
    notes?: string;
    lines: Array<{
      item: string;
      description?: string;
      quantity_ordered: string;
      unit_price: string;
      tax_percent: string;
    }>;
  }): Promise<SalesOrder> => {
    const res = await apiClient.post<SalesOrder>('/commercial/sales-orders/', data);
    return res.data;
  },
  updateSalesOrder: async (
    id: string,
    data: {
      customer?: string;
      warehouse?: string;
      expected_date?: string | null;
      notes?: string;
      lines?: Array<{
        item: string;
        description?: string;
        quantity_ordered: string;
        unit_price: string;
        tax_percent: string;
      }>;
    }
  ): Promise<SalesOrder> => {
    const res = await apiClient.patch<SalesOrder>(`/commercial/sales-orders/${id}/`, data);
    return res.data;
  },
  confirmSalesOrder: async (id: string): Promise<SalesOrder> => {
    const res = await apiClient.post<SalesOrder>(`/commercial/sales-orders/${id}/confirm/`);
    return res.data;
  },
  dispatchSalesOrder: async (
    id: string,
    lines?: Array<{ line_id: string; quantity: string }>
  ): Promise<SalesOrder> => {
    const res = await apiClient.post<SalesOrder>(`/commercial/sales-orders/${id}/dispatch/`, {
      lines: lines || [],
    });
    return res.data;
  },
  createInvoiceFromSO: async (id: string, issue = false): Promise<Invoice> => {
    const res = await apiClient.post<Invoice>(`/commercial/sales-orders/${id}/create-invoice/`, {
      issue,
    });
    return res.data;
  },
  cancelSalesOrder: async (id: string): Promise<SalesOrder> => {
    const res = await apiClient.post<SalesOrder>(`/commercial/sales-orders/${id}/cancel/`);
    return res.data;
  },
  deleteSalesOrder: async (id: string): Promise<void> => {
    await apiClient.delete(`/commercial/sales-orders/${id}/`);
  },

  // Invoices & Vendor Bills
  getInvoices: async (params?: {
    invoice_type?: InvoiceType;
    status?: string;
    partner?: string;
    sales_order?: string;
    purchase_order?: string;
    date_from?: string;
    date_to?: string;
    search?: string;
  }): Promise<Invoice[]> => {
    const res = await apiClient.get('/commercial/invoices/', { params });
    return res.data.results || res.data;
  },
  getInvoice: async (id: string): Promise<Invoice> => {
    const res = await apiClient.get<Invoice>(`/commercial/invoices/${id}/`);
    return res.data;
  },
  createInvoice: async (data: {
    invoice_number?: string;
    invoice_type: InvoiceType;
    partner: string;
    issue_date?: string;
    due_date?: string | null;
    notes?: string;
    lines: Array<{
      item?: string | null;
      description: string;
      quantity: string;
      unit_price: string;
      tax_percent: string;
    }>;
  }): Promise<Invoice> => {
    const res = await apiClient.post<Invoice>('/commercial/invoices/', data);
    return res.data;
  },
  issueInvoice: async (id: string): Promise<Invoice> => {
    const res = await apiClient.post<Invoice>(`/commercial/invoices/${id}/issue/`);
    return res.data;
  },
  recordPayment: async (
    id: string,
    data: {
      amount: string;
      payment_date?: string;
      method: PaymentMethod;
      reference?: string;
      notes?: string;
    }
  ): Promise<Invoice> => {
    const res = await apiClient.post<Invoice>(`/commercial/invoices/${id}/payments/`, data);
    return res.data;
  },
  cancelInvoice: async (id: string): Promise<Invoice> => {
    const res = await apiClient.post<Invoice>(`/commercial/invoices/${id}/cancel/`);
    return res.data;
  },
  deleteInvoice: async (id: string): Promise<void> => {
    await apiClient.delete(`/commercial/invoices/${id}/`);
  },
  getSummary: async (params?: {
    status?: string;
    partner?: string;
    sales_order?: string;
    purchase_order?: string;
    date_from?: string;
    date_to?: string;
    search?: string;
  }): Promise<CommercialSummary> => {
    const res = await apiClient.get<CommercialSummary>('/commercial/invoices/summary/', { params });
    return res.data;
  },
};
