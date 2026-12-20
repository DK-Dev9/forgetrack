from decimal import Decimal
from django.db import transaction
from django.core.exceptions import ValidationError
from django.utils import timezone
from apps.inventory.services import InventoryService
from apps.audit.services import log_audit_event
from .models import (
    PurchaseOrder,
    PurchaseOrderLine,
    PurchaseOrderStatus,
    SalesOrder,
    SalesOrderLine,
    SalesOrderStatus,
    Invoice,
    InvoiceLine,
    InvoiceType,
    InvoiceStatus,
    Payment,
)


def _generate_doc_number(model, field_name: str, organization, prefix: str) -> str:
    year = timezone.localdate().year
    base = f"{prefix}-{year}-"
    existing = model.objects.filter(
        organization=organization,
        **{f"{field_name}__startswith": base}
    ).values_list(field_name, flat=True)
    max_seq = 0
    for num in existing:
        try:
            seq = int(num.split('-')[-1])
            if seq > max_seq:
                max_seq = seq
        except (ValueError, IndexError):
            pass
    return f"{base}{max_seq + 1:04d}"


class CommercialService:

    @staticmethod
    def generate_po_number(organization) -> str:
        return _generate_doc_number(PurchaseOrder, 'po_number', organization, 'PO')

    @staticmethod
    def generate_so_number(organization) -> str:
        return _generate_doc_number(SalesOrder, 'so_number', organization, 'SO')

    @staticmethod
    def generate_invoice_number(organization, invoice_type: str) -> str:
        prefix = 'INV' if invoice_type == InvoiceType.SALES_INVOICE else 'BILL'
        return _generate_doc_number(Invoice, 'invoice_number', organization, prefix)

    @classmethod
    @transaction.atomic
    def receive_purchase_order(cls, po: PurchaseOrder, lines_payload: list, user) -> PurchaseOrder:
        """
        lines_payload: list of {'line_id': uuid, 'quantity': Decimal}
        If empty, receives all remaining quantities across all lines.
        """
        if po.status in (PurchaseOrderStatus.CANCELLED, PurchaseOrderStatus.RECEIVED):
            raise ValidationError(f"Cannot receive a Purchase Order in status {po.status}.")

        line_map = {str(l.id): l for l in po.lines.select_for_update().select_related('item', 'item__base_uom')}
        if not line_map:
            raise ValidationError("Purchase Order has no line items.")

        if not lines_payload:
            lines_payload = [
                {'line_id': str(l.id), 'quantity': l.quantity_remaining}
                for l in line_map.values()
                if l.quantity_remaining > 0
            ]

        received_any = False
        for entry in lines_payload:
            lid = str(entry.get('line_id'))
            qty = Decimal(str(entry.get('quantity', '0')))
            if qty <= 0:
                continue
            line = line_map.get(lid)
            if not line:
                raise ValidationError(f"Line {lid} not found on Purchase Order {po.po_number}.")
            if qty > line.quantity_remaining:
                raise ValidationError(
                    f"Cannot receive {qty} of {line.item.name}; only {line.quantity_remaining} remaining."
                )

            InventoryService.post_receipt(
                organization=po.organization,
                item=line.item,
                warehouse=po.warehouse,
                quantity=qty,
                unit_cost=line.unit_price,
                reference_number=po.po_number,
                performed_by=user,
                notes=f"Received against Purchase Order {po.po_number} from {po.vendor.name}",
            )
            line.quantity_received = line.quantity_received + qty
            line.save(update_fields=['quantity_received', 'updated_at'])
            received_any = True

        if not received_any:
            raise ValidationError("No positive quantities provided to receive.")

        all_received = all(l.quantity_received >= l.quantity_ordered for l in po.lines.all())
        po.status = PurchaseOrderStatus.RECEIVED if all_received else PurchaseOrderStatus.PARTIAL
        po.save(update_fields=['status', 'updated_at'])

        log_audit_event(
            action="PO_RECEIVED",
            entity_type="PurchaseOrder",
            entity_id=str(po.id),
            actor=user,
            organization=po.organization,
            description=f"Received goods on {po.po_number}. New status: {po.status}",
        )
        return po

    @classmethod
    @transaction.atomic
    def dispatch_sales_order(cls, so: SalesOrder, lines_payload: list, user) -> SalesOrder:
        if so.status in (SalesOrderStatus.CANCELLED, SalesOrderStatus.DISPATCHED):
            raise ValidationError(f"Cannot dispatch a Sales Order in status {so.status}.")

        line_map = {str(l.id): l for l in so.lines.select_for_update().select_related('item', 'item__base_uom')}
        if not line_map:
            raise ValidationError("Sales Order has no line items.")

        if not lines_payload:
            lines_payload = [
                {'line_id': str(l.id), 'quantity': l.quantity_remaining}
                for l in line_map.values()
                if l.quantity_remaining > 0
            ]

        dispatched_any = False
        for entry in lines_payload:
            lid = str(entry.get('line_id'))
            qty = Decimal(str(entry.get('quantity', '0')))
            if qty <= 0:
                continue
            line = line_map.get(lid)
            if not line:
                raise ValidationError(f"Line {lid} not found on Sales Order {so.so_number}.")
            if qty > line.quantity_remaining:
                raise ValidationError(
                    f"Cannot dispatch {qty} of {line.item.name}; only {line.quantity_remaining} remaining."
                )

            InventoryService.post_sales_dispatch(
                organization=so.organization,
                item=line.item,
                warehouse=so.warehouse,
                quantity=qty,
                reference_number=so.so_number,
                source_document_type="SALES_ORDER",
                source_document_id=str(so.id),
                performed_by=user,
                notes=f"Dispatched for Sales Order {so.so_number} to {so.customer.name}",
            )
            line.quantity_dispatched = line.quantity_dispatched + qty
            line.save(update_fields=['quantity_dispatched', 'updated_at'])
            dispatched_any = True

        if not dispatched_any:
            raise ValidationError("No positive quantities provided to dispatch.")

        all_dispatched = all(l.quantity_dispatched >= l.quantity_ordered for l in so.lines.all())
        so.status = SalesOrderStatus.DISPATCHED if all_dispatched else SalesOrderStatus.PARTIAL
        so.save(update_fields=['status', 'updated_at'])

        log_audit_event(
            action="SO_DISPATCHED",
            entity_type="SalesOrder",
            entity_id=str(so.id),
            actor=user,
            organization=so.organization,
            description=f"Dispatched goods on {so.so_number}. New status: {so.status}",
        )
        return so

    @classmethod
    @transaction.atomic
    def create_invoice_from_sales_order(cls, so: SalesOrder, user, issue_immediately: bool = False) -> Invoice:
        if so.status == SalesOrderStatus.CANCELLED:
            raise ValidationError("Cannot invoice a cancelled Sales Order.")
        if not so.lines.exists():
            raise ValidationError("Sales Order has no line items.")

        invoice = Invoice.objects.create(
            organization=so.organization,
            invoice_number=cls.generate_invoice_number(so.organization, InvoiceType.SALES_INVOICE),
            invoice_type=InvoiceType.SALES_INVOICE,
            partner=so.customer,
            sales_order=so,
            status=InvoiceStatus.ISSUED if issue_immediately else InvoiceStatus.DRAFT,
            issue_date=timezone.localdate(),
            due_date=timezone.localdate() + timezone.timedelta(days=30),
            currency=so.currency,
            notes=f"Generated from Sales Order {so.so_number}. {so.notes}".strip(),
            created_by=user,
        )
        for line in so.lines.select_related('item'):
            InvoiceLine.objects.create(
                organization=so.organization,
                invoice=invoice,
                item=line.item,
                description=line.description or line.item.name,
                quantity=line.quantity_ordered,
                unit_price=line.unit_price,
                tax_percent=line.tax_percent,
            )
        invoice.recalculate_totals()
        log_audit_event(
            action="INVOICE_CREATED",
            entity_type="Invoice",
            entity_id=str(invoice.id),
            actor=user,
            organization=so.organization,
            description=f"Created sales invoice {invoice.invoice_number} from {so.so_number}",
        )
        return invoice

    @classmethod
    @transaction.atomic
    def create_bill_from_purchase_order(cls, po: PurchaseOrder, user, issue_immediately: bool = False) -> Invoice:
        if po.status == PurchaseOrderStatus.CANCELLED:
            raise ValidationError("Cannot bill a cancelled Purchase Order.")
        if not po.lines.exists():
            raise ValidationError("Purchase Order has no line items.")

        bill = Invoice.objects.create(
            organization=po.organization,
            invoice_number=cls.generate_invoice_number(po.organization, InvoiceType.VENDOR_BILL),
            invoice_type=InvoiceType.VENDOR_BILL,
            partner=po.vendor,
            purchase_order=po,
            status=InvoiceStatus.ISSUED if issue_immediately else InvoiceStatus.DRAFT,
            issue_date=timezone.localdate(),
            due_date=timezone.localdate() + timezone.timedelta(days=30),
            currency=po.currency,
            notes=f"Generated from Purchase Order {po.po_number}. {po.notes}".strip(),
            created_by=user,
        )
        for line in po.lines.select_related('item'):
            InvoiceLine.objects.create(
                organization=po.organization,
                invoice=bill,
                item=line.item,
                description=line.description or line.item.name,
                quantity=line.quantity_ordered,
                unit_price=line.unit_price,
                tax_percent=line.tax_percent,
            )
        bill.recalculate_totals()
        log_audit_event(
            action="VENDOR_BILL_CREATED",
            entity_type="Invoice",
            entity_id=str(bill.id),
            actor=user,
            organization=po.organization,
            description=f"Created vendor bill {bill.invoice_number} from {po.po_number}",
        )
        return bill

    @classmethod
    @transaction.atomic
    def record_payment(
        cls,
        invoice: Invoice,
        amount: Decimal,
        payment_date,
        method: str,
        reference: str,
        notes: str,
        user,
    ) -> Payment:
        if invoice.status == InvoiceStatus.CANCELLED:
            raise ValidationError("Cannot record payment on a cancelled invoice/bill.")
        if amount <= 0:
            raise ValidationError("Payment amount must be greater than zero.")
        if amount > invoice.balance_due:
            raise ValidationError(
                f"Payment amount ({amount}) exceeds balance due ({invoice.balance_due})."
            )

        payment = Payment.objects.create(
            organization=invoice.organization,
            invoice=invoice,
            amount=amount,
            payment_date=payment_date or timezone.localdate(),
            method=method,
            reference=reference,
            notes=notes,
            recorded_by=user,
        )

        invoice.amount_paid = (invoice.amount_paid + amount).quantize(Decimal('0.01'))
        if invoice.amount_paid >= invoice.total_amount and invoice.total_amount > 0:
            invoice.status = InvoiceStatus.PAID
        else:
            invoice.status = InvoiceStatus.PARTIALLY_PAID
        invoice.save(update_fields=['amount_paid', 'status', 'updated_at'])

        log_audit_event(
            action="PAYMENT_RECORDED",
            entity_type="Invoice",
            entity_id=str(invoice.id),
            actor=user,
            organization=invoice.organization,
            description=f"Recorded payment of {amount} ({method}) on {invoice.invoice_number}. Status: {invoice.status}",
        )
        return payment
