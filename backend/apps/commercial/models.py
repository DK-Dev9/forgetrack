from decimal import Decimal
from django.db import models
from django.conf import settings
from django.utils import timezone
from apps.organizations.models import OrganizationBaseModel
from apps.inventory.models import Item, Warehouse


class PartnerType(models.TextChoices):
    CUSTOMER = 'CUSTOMER', 'Customer'
    VENDOR = 'VENDOR', 'Vendor'
    BOTH = 'BOTH', 'Customer & Vendor'


class PurchaseOrderStatus(models.TextChoices):
    DRAFT = 'DRAFT', 'Draft'
    SENT = 'SENT', 'Sent'
    PARTIAL = 'PARTIAL', 'Partially Received'
    RECEIVED = 'RECEIVED', 'Received'
    CANCELLED = 'CANCELLED', 'Cancelled'


class SalesOrderStatus(models.TextChoices):
    DRAFT = 'DRAFT', 'Draft'
    CONFIRMED = 'CONFIRMED', 'Confirmed'
    PARTIAL = 'PARTIAL', 'Partially Dispatched'
    DISPATCHED = 'DISPATCHED', 'Dispatched'
    CANCELLED = 'CANCELLED', 'Cancelled'


class InvoiceType(models.TextChoices):
    SALES_INVOICE = 'SALES_INVOICE', 'Sales Invoice'
    VENDOR_BILL = 'VENDOR_BILL', 'Vendor Bill'


class InvoiceStatus(models.TextChoices):
    DRAFT = 'DRAFT', 'Draft'
    ISSUED = 'ISSUED', 'Issued'
    PARTIALLY_PAID = 'PARTIALLY_PAID', 'Partially Paid'
    PAID = 'PAID', 'Paid'
    CANCELLED = 'CANCELLED', 'Cancelled'


class PaymentMethod(models.TextChoices):
    BANK_TRANSFER = 'BANK_TRANSFER', 'Bank Transfer'
    CASH = 'CASH', 'Cash'
    CARD = 'CARD', 'Card'
    UPI = 'UPI', 'UPI'
    CHEQUE = 'CHEQUE', 'Cheque'


class PartnerQuerySet(models.QuerySet):
    def for_user(self, user):
        if not user or not user.is_authenticated:
            return self.none()
        if user.is_superuser:
            return self
        if not user.organization_id:
            return self.none()
        return self.filter(
            models.Q(organization_id=user.organization_id) |
            models.Q(organization__isnull=True, tenant_id=user.organization.tenant_id)
        )


class Partner(OrganizationBaseModel):
    tenant_id = models.UUIDField(
        null=True,
        blank=True,
        db_index=True,
        help_text="Tenant owning this contact (keeps shared contacts isolated from other signed-up accounts).",
    )
    organization = models.ForeignKey(
        'organizations.Organization',
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name='commercial_partner_set',
        help_text="Leave blank to share this customer/vendor across all companies.",
    )
    code = models.CharField(max_length=50, db_index=True)
    name = models.CharField(max_length=255)
    partner_type = models.CharField(
        max_length=20,
        choices=PartnerType.choices,
        default=PartnerType.CUSTOMER,
        db_index=True
    )
    contact_person = models.CharField(max_length=150, blank=True)
    email = models.EmailField(blank=True)
    phone = models.CharField(max_length=40, blank=True)
    address = models.TextField(blank=True)
    tax_id = models.CharField(max_length=80, blank=True, help_text="GST / VAT / Tax ID")
    payment_terms = models.CharField(max_length=80, blank=True, default='Net 30')
    is_active = models.BooleanField(default=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='created_partners'
    )

    objects = PartnerQuerySet.as_manager()

    class Meta:
        db_table = 'commercial_partners'
        unique_together = ('organization', 'code')
        ordering = ['name']

    def __str__(self):
        return f"[{self.code}] {self.name} ({self.get_partner_type_display()})"


class PurchaseOrder(OrganizationBaseModel):
    po_number = models.CharField(max_length=60, db_index=True)
    vendor = models.ForeignKey(
        Partner,
        on_delete=models.PROTECT,
        related_name='purchase_orders'
    )
    warehouse = models.ForeignKey(
        Warehouse,
        on_delete=models.PROTECT,
        related_name='purchase_orders'
    )
    status = models.CharField(
        max_length=20,
        choices=PurchaseOrderStatus.choices,
        default=PurchaseOrderStatus.DRAFT,
        db_index=True
    )
    order_date = models.DateField(default=timezone.localdate)
    expected_date = models.DateField(null=True, blank=True)
    currency = models.CharField(max_length=10, default='INR')
    subtotal = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal('0.00'))
    tax_amount = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal('0.00'))
    total_amount = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal('0.00'))
    notes = models.TextField(blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='created_purchase_orders'
    )

    class Meta:
        db_table = 'commercial_purchase_orders'
        unique_together = ('organization', 'po_number')
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.po_number} — {self.vendor.name}"

    def recalculate_totals(self):
        subtotal = Decimal('0.00')
        tax_amount = Decimal('0.00')
        for line in self.lines.all():
            line_sub = (line.quantity_ordered * line.unit_price).quantize(Decimal('0.01'))
            line_tax = (line_sub * line.tax_percent / Decimal('100')).quantize(Decimal('0.01'))
            subtotal += line_sub
            tax_amount += line_tax
        self.subtotal = subtotal
        self.tax_amount = tax_amount
        self.total_amount = subtotal + tax_amount
        self.save(update_fields=['subtotal', 'tax_amount', 'total_amount', 'updated_at'])


class PurchaseOrderLine(OrganizationBaseModel):
    purchase_order = models.ForeignKey(
        PurchaseOrder,
        on_delete=models.CASCADE,
        related_name='lines'
    )
    item = models.ForeignKey(
        Item,
        on_delete=models.PROTECT,
        related_name='purchase_order_lines'
    )
    description = models.CharField(max_length=255, blank=True)
    quantity_ordered = models.DecimalField(max_digits=14, decimal_places=4)
    quantity_received = models.DecimalField(max_digits=14, decimal_places=4, default=Decimal('0.0000'))
    unit_price = models.DecimalField(max_digits=14, decimal_places=4, default=Decimal('0.0000'))
    tax_percent = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal('0.00'))

    class Meta:
        db_table = 'commercial_purchase_order_lines'
        ordering = ['created_at']

    @property
    def line_subtotal(self) -> Decimal:
        return (self.quantity_ordered * self.unit_price).quantize(Decimal('0.01'))

    @property
    def line_tax(self) -> Decimal:
        return (self.line_subtotal * self.tax_percent / Decimal('100')).quantize(Decimal('0.01'))

    @property
    def line_total(self) -> Decimal:
        return self.line_subtotal + self.line_tax

    @property
    def quantity_remaining(self) -> Decimal:
        return max(Decimal('0.0000'), self.quantity_ordered - self.quantity_received)


class SalesOrder(OrganizationBaseModel):
    so_number = models.CharField(max_length=60, db_index=True)
    customer = models.ForeignKey(
        Partner,
        on_delete=models.PROTECT,
        related_name='sales_orders'
    )
    warehouse = models.ForeignKey(
        Warehouse,
        on_delete=models.PROTECT,
        related_name='sales_orders'
    )
    status = models.CharField(
        max_length=20,
        choices=SalesOrderStatus.choices,
        default=SalesOrderStatus.DRAFT,
        db_index=True
    )
    order_date = models.DateField(default=timezone.localdate)
    expected_date = models.DateField(null=True, blank=True)
    currency = models.CharField(max_length=10, default='INR')
    subtotal = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal('0.00'))
    tax_amount = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal('0.00'))
    total_amount = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal('0.00'))
    notes = models.TextField(blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='created_sales_orders'
    )

    class Meta:
        db_table = 'commercial_sales_orders'
        unique_together = ('organization', 'so_number')
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.so_number} — {self.customer.name}"

    def recalculate_totals(self):
        subtotal = Decimal('0.00')
        tax_amount = Decimal('0.00')
        for line in self.lines.all():
            line_sub = (line.quantity_ordered * line.unit_price).quantize(Decimal('0.01'))
            line_tax = (line_sub * line.tax_percent / Decimal('100')).quantize(Decimal('0.01'))
            subtotal += line_sub
            tax_amount += line_tax
        self.subtotal = subtotal
        self.tax_amount = tax_amount
        self.total_amount = subtotal + tax_amount
        self.save(update_fields=['subtotal', 'tax_amount', 'total_amount', 'updated_at'])


class SalesOrderLine(OrganizationBaseModel):
    sales_order = models.ForeignKey(
        SalesOrder,
        on_delete=models.CASCADE,
        related_name='lines'
    )
    item = models.ForeignKey(
        Item,
        on_delete=models.PROTECT,
        related_name='sales_order_lines'
    )
    description = models.CharField(max_length=255, blank=True)
    quantity_ordered = models.DecimalField(max_digits=14, decimal_places=4)
    quantity_dispatched = models.DecimalField(max_digits=14, decimal_places=4, default=Decimal('0.0000'))
    unit_price = models.DecimalField(max_digits=14, decimal_places=4, default=Decimal('0.0000'))
    tax_percent = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal('0.00'))

    class Meta:
        db_table = 'commercial_sales_order_lines'
        ordering = ['created_at']

    @property
    def line_subtotal(self) -> Decimal:
        return (self.quantity_ordered * self.unit_price).quantize(Decimal('0.01'))

    @property
    def line_tax(self) -> Decimal:
        return (self.line_subtotal * self.tax_percent / Decimal('100')).quantize(Decimal('0.01'))

    @property
    def line_total(self) -> Decimal:
        return self.line_subtotal + self.line_tax

    @property
    def quantity_remaining(self) -> Decimal:
        return max(Decimal('0.0000'), self.quantity_ordered - self.quantity_dispatched)


class Invoice(OrganizationBaseModel):
    invoice_number = models.CharField(max_length=60, db_index=True)
    invoice_type = models.CharField(
        max_length=20,
        choices=InvoiceType.choices,
        default=InvoiceType.SALES_INVOICE,
        db_index=True
    )
    partner = models.ForeignKey(
        Partner,
        on_delete=models.PROTECT,
        related_name='invoices'
    )
    sales_order = models.ForeignKey(
        SalesOrder,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='invoices'
    )
    purchase_order = models.ForeignKey(
        PurchaseOrder,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='bills'
    )
    status = models.CharField(
        max_length=20,
        choices=InvoiceStatus.choices,
        default=InvoiceStatus.DRAFT,
        db_index=True
    )
    issue_date = models.DateField(default=timezone.localdate)
    due_date = models.DateField(null=True, blank=True)
    currency = models.CharField(max_length=10, default='INR')
    subtotal = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal('0.00'))
    tax_amount = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal('0.00'))
    total_amount = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal('0.00'))
    amount_paid = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal('0.00'))
    notes = models.TextField(blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='created_invoices'
    )

    class Meta:
        db_table = 'commercial_invoices'
        unique_together = ('organization', 'invoice_number')
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.invoice_number} ({self.get_invoice_type_display()}) — {self.partner.name}"

    @property
    def balance_due(self) -> Decimal:
        return max(Decimal('0.00'), self.total_amount - self.amount_paid)

    def recalculate_totals(self):
        subtotal = Decimal('0.00')
        tax_amount = Decimal('0.00')
        for line in self.lines.all():
            line_sub = (line.quantity * line.unit_price).quantize(Decimal('0.01'))
            line_tax = (line_sub * line.tax_percent / Decimal('100')).quantize(Decimal('0.01'))
            subtotal += line_sub
            tax_amount += line_tax
        self.subtotal = subtotal
        self.tax_amount = tax_amount
        self.total_amount = subtotal + tax_amount
        self.save(update_fields=['subtotal', 'tax_amount', 'total_amount', 'updated_at'])


class InvoiceLine(OrganizationBaseModel):
    invoice = models.ForeignKey(
        Invoice,
        on_delete=models.CASCADE,
        related_name='lines'
    )
    item = models.ForeignKey(
        Item,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='invoice_lines'
    )
    description = models.CharField(max_length=255)
    quantity = models.DecimalField(max_digits=14, decimal_places=4)
    unit_price = models.DecimalField(max_digits=14, decimal_places=4, default=Decimal('0.0000'))
    tax_percent = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal('0.00'))

    class Meta:
        db_table = 'commercial_invoice_lines'
        ordering = ['created_at']

    @property
    def line_subtotal(self) -> Decimal:
        return (self.quantity * self.unit_price).quantize(Decimal('0.01'))

    @property
    def line_tax(self) -> Decimal:
        return (self.line_subtotal * self.tax_percent / Decimal('100')).quantize(Decimal('0.01'))

    @property
    def line_total(self) -> Decimal:
        return self.line_subtotal + self.line_tax


class Payment(OrganizationBaseModel):
    invoice = models.ForeignKey(
        Invoice,
        on_delete=models.CASCADE,
        related_name='payments'
    )
    amount = models.DecimalField(max_digits=14, decimal_places=2)
    payment_date = models.DateField(default=timezone.localdate)
    method = models.CharField(
        max_length=30,
        choices=PaymentMethod.choices,
        default=PaymentMethod.BANK_TRANSFER
    )
    reference = models.CharField(max_length=120, blank=True)
    notes = models.TextField(blank=True)
    recorded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='recorded_payments'
    )

    class Meta:
        db_table = 'commercial_payments'
        ordering = ['-payment_date', '-created_at']

    def __str__(self):
        return f"{self.invoice.invoice_number} payment {self.amount}"
