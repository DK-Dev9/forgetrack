export type PartnerType = 'CUSTOMER' | 'VENDOR' | 'BOTH';
export type PurchaseOrderStatus = 'DRAFT' | 'SENT' | 'PARTIAL' | 'RECEIVED' | 'CANCELLED';
export type SalesOrderStatus = 'DRAFT' | 'CONFIRMED' | 'PARTIAL' | 'DISPATCHED' | 'CANCELLED';
export type InvoiceType = 'SALES_INVOICE' | 'VENDOR_BILL';
export type InvoiceStatus = 'DRAFT' | 'ISSUED' | 'PARTIALLY_PAID' | 'PAID' | 'CANCELLED';
export type PaymentMethod = 'BANK_TRANSFER' | 'CASH' | 'CARD' | 'UPI' | 'CHEQUE';

export interface Partner {
  id: string;
  organization?: string | null;
  organization_name?: string | null;
  code: string;
  name: string;
  partner_type: PartnerType;
  contact_person: string;
  email: string;
  phone: string;
  address: string;
  tax_id: string;
  payment_terms: string;
  is_active: boolean;
  sales_order_count?: number;
  purchase_order_count?: number;
  sales_invoice_count?: number;
  vendor_bill_count?: number;
  total_invoiced?: string;
  total_billed?: string;
  created_by_name?: string | null;
  created_at: string;
  updated_at: string;
}

export interface PurchaseOrderLine {
  id?: string;
  item: string;
  item_code?: string;
  item_name?: string;
  uom_code?: string;
  description: string;
  quantity_ordered: string;
  quantity_received?: string;
  quantity_remaining?: string;
  unit_price: string;
  tax_percent: string;
  line_subtotal?: string;
  line_tax?: string;
  line_total?: string;
}

export interface PurchaseOrder {
  id: string;
  po_number: string;
  vendor: string;
  vendor_name: string;
  vendor_code: string;
  warehouse: string;
  warehouse_name: string;
  status: PurchaseOrderStatus;
  order_date: string;
  expected_date: string | null;
  currency: string;
  subtotal: string;
  tax_amount: string;
  total_amount: string;
  notes: string;
  lines: PurchaseOrderLine[];
  bill_count: number;
  created_by_name?: string | null;
  created_at: string;
  updated_at: string;
}

export interface SalesOrderLine {
  id?: string;
  item: string;
  item_code?: string;
  item_name?: string;
  uom_code?: string;
  description: string;
  quantity_ordered: string;
  quantity_dispatched?: string;
  quantity_remaining?: string;
  unit_price: string;
  tax_percent: string;
  line_subtotal?: string;
  line_tax?: string;
  line_total?: string;
}

export interface SalesOrder {
  id: string;
  so_number: string;
  customer: string;
  customer_name: string;
  customer_code: string;
  warehouse: string;
  warehouse_name: string;
  status: SalesOrderStatus;
  order_date: string;
  expected_date: string | null;
  currency: string;
  subtotal: string;
  tax_amount: string;
  total_amount: string;
  notes: string;
  lines: SalesOrderLine[];
  invoice_count: number;
  first_invoice_id?: string | null;
  created_by_name?: string | null;
  created_at: string;
  updated_at: string;
}

export interface InvoiceLine {
  id?: string;
  item: string | null;
  item_code?: string | null;
  item_name?: string | null;
  description: string;
  quantity: string;
  unit_price: string;
  tax_percent: string;
  line_subtotal?: string;
  line_tax?: string;
  line_total?: string;
}

export interface Payment {
  id: string;
  amount: string;
  payment_date: string;
  method: PaymentMethod;
  reference: string;
  notes: string;
  recorded_by_name: string | null;
  created_at: string;
}

export interface Invoice {
  id: string;
  invoice_number: string;
  invoice_type: InvoiceType;
  partner: string;
  partner_name: string;
  partner_code: string;
  partner_address: string;
  partner_tax_id: string;
  partner_email: string;
  partner_phone: string;
  organization_name: string;
  sales_order: string | null;
  sales_order_number: string | null;
  purchase_order: string | null;
  purchase_order_number: string | null;
  status: InvoiceStatus;
  issue_date: string;
  due_date: string | null;
  currency: string;
  subtotal: string;
  tax_amount: string;
  total_amount: string;
  amount_paid: string;
  balance_due: string;
  notes: string;
  lines: InvoiceLine[];
  payments: Payment[];
  created_by_name?: string | null;
  created_at: string;
  updated_at: string;
}

export interface CommercialSummary {
  sales_invoiced: string;
  sales_collected: string;
  accounts_receivable: string;
  vendor_billed: string;
  vendor_paid: string;
  accounts_payable: string;
  open_sales_orders: number;
  open_purchase_orders: number;
}
