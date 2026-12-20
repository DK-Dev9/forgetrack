from decimal import Decimal
from django.db.models import Sum
from rest_framework import serializers
from apps.inventory.models import Item, Warehouse
from .models import (
    Partner,
    PurchaseOrder,
    PurchaseOrderLine,
    SalesOrder,
    SalesOrderLine,
    Invoice,
    InvoiceLine,
    InvoiceType,
    InvoiceStatus,
    Payment,
)
from .services import CommercialService


class PartnerSerializer(serializers.ModelSerializer):
    organization_name = serializers.SerializerMethodField()
    sales_order_count = serializers.SerializerMethodField()
    purchase_order_count = serializers.SerializerMethodField()
    sales_invoice_count = serializers.SerializerMethodField()
    vendor_bill_count = serializers.SerializerMethodField()
    total_invoiced = serializers.SerializerMethodField()
    total_billed = serializers.SerializerMethodField()
    created_by_name = serializers.CharField(source='created_by.full_name', read_only=True, allow_null=True)

    class Meta:
        model = Partner
        fields = [
            'id', 'organization', 'organization_name',
            'code', 'name', 'partner_type', 'contact_person',
            'email', 'phone', 'address', 'tax_id', 'payment_terms',
            'is_active',
            'sales_order_count', 'purchase_order_count',
            'sales_invoice_count', 'vendor_bill_count',
            'total_invoiced', 'total_billed',
            'created_by_name', 'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'organization_name', 'created_by_name', 'created_at', 'updated_at']
        extra_kwargs = {
            'code': {'required': False, 'allow_blank': True},
            'organization': {'required': False, 'allow_null': True},
        }

    def get_organization_name(self, obj):
        return obj.organization.name if obj.organization else None

    def _active_org_id(self):
        request = self.context.get('request')
        if request and request.user and request.user.is_authenticated:
            return request.user.organization_id
        return None

    def _active_tenant_id(self):
        request = self.context.get('request')
        if request and request.user and request.user.is_authenticated and request.user.organization_id:
            return request.user.organization.tenant_id
        return None

    def validate_code(self, value):
        code = (value or '').strip()
        if not code:
            return code
        qs = Partner.objects.filter(code__iexact=code)
        tenant_id = self._active_tenant_id()
        if tenant_id:
            qs = qs.filter(tenant_id=tenant_id)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError(
                f"A customer/vendor with code '{code}' already exists."
            )
        return code

    def _generate_partner_code(self, partner_type):
        prefix = 'VEND' if partner_type == 'VENDOR' else 'CUST'
        qs = Partner.objects.filter(code__startswith=f'{prefix}-')
        tenant_id = self._active_tenant_id()
        if tenant_id:
            qs = qs.filter(tenant_id=tenant_id)
        existing = qs.values_list('code', flat=True)
        max_seq = 0
        for code in existing:
            try:
                seq = int(code.split('-')[-1])
                if seq > max_seq:
                    max_seq = seq
            except (ValueError, IndexError):
                pass
        return f"{prefix}-{max_seq + 1:03d}"

    def create(self, validated_data):
        if not validated_data.get('code'):
            validated_data['code'] = self._generate_partner_code(
                validated_data.get('partner_type', 'CUSTOMER'),
            )
        return super().create(validated_data)

    def get_sales_order_count(self, obj):
        org_id = self._active_org_id()
        qs = obj.sales_orders.all()
        return qs.filter(organization_id=org_id).count() if org_id else qs.count()

    def get_purchase_order_count(self, obj):
        org_id = self._active_org_id()
        qs = obj.purchase_orders.all()
        return qs.filter(organization_id=org_id).count() if org_id else qs.count()

    def get_sales_invoice_count(self, obj):
        org_id = self._active_org_id()
        qs = obj.invoices.filter(invoice_type=InvoiceType.SALES_INVOICE)
        return qs.filter(organization_id=org_id).count() if org_id else qs.count()

    def get_vendor_bill_count(self, obj):
        org_id = self._active_org_id()
        qs = obj.invoices.filter(invoice_type=InvoiceType.VENDOR_BILL)
        return qs.filter(organization_id=org_id).count() if org_id else qs.count()

    def get_total_invoiced(self, obj):
        org_id = self._active_org_id()
        qs = obj.invoices.filter(
            invoice_type=InvoiceType.SALES_INVOICE
        ).exclude(status=InvoiceStatus.CANCELLED)
        if org_id:
            qs = qs.filter(organization_id=org_id)
        val = qs.aggregate(s=Sum('total_amount'))['s']
        return str(val or Decimal('0.00'))

    def get_total_billed(self, obj):
        org_id = self._active_org_id()
        qs = obj.invoices.filter(
            invoice_type=InvoiceType.VENDOR_BILL
        ).exclude(status=InvoiceStatus.CANCELLED)
        if org_id:
            qs = qs.filter(organization_id=org_id)
        val = qs.aggregate(s=Sum('total_amount'))['s']
        return str(val or Decimal('0.00'))


class OptionalZeroTaxMixin:
    def to_internal_value(self, data):
        if isinstance(data, dict):
            val = data.get('tax_percent', None)
            if val is None or (isinstance(val, str) and val.strip() == ''):
                data = dict(data)
                data['tax_percent'] = '0'
        return super().to_internal_value(data)


class PurchaseOrderLineSerializer(OptionalZeroTaxMixin, serializers.ModelSerializer):
    item_code = serializers.CharField(source='item.code', read_only=True)
    item_name = serializers.CharField(source='item.name', read_only=True)
    uom_code = serializers.CharField(source='item.base_uom.code', read_only=True)
    line_subtotal = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    line_tax = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    line_total = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    quantity_remaining = serializers.DecimalField(max_digits=14, decimal_places=4, read_only=True)

    class Meta:
        model = PurchaseOrderLine
        fields = [
            'id', 'item', 'item_code', 'item_name', 'uom_code',
            'description', 'quantity_ordered', 'quantity_received',
            'quantity_remaining', 'unit_price', 'tax_percent',
            'line_subtotal', 'line_tax', 'line_total',
        ]
        read_only_fields = ['id', 'quantity_received']


class PurchaseOrderSerializer(serializers.ModelSerializer):
    vendor_name = serializers.CharField(source='vendor.name', read_only=True)
    vendor_code = serializers.CharField(source='vendor.code', read_only=True)
    warehouse_name = serializers.CharField(source='warehouse.name', read_only=True)
    lines = PurchaseOrderLineSerializer(many=True)
    bill_count = serializers.SerializerMethodField()
    created_by_name = serializers.CharField(source='created_by.full_name', read_only=True, allow_null=True)

    class Meta:
        model = PurchaseOrder
        fields = [
            'id', 'po_number', 'vendor', 'vendor_name', 'vendor_code',
            'warehouse', 'warehouse_name', 'status', 'order_date',
            'expected_date', 'currency', 'subtotal', 'tax_amount',
            'total_amount', 'notes', 'lines', 'bill_count',
            'created_by_name', 'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'subtotal', 'tax_amount', 'total_amount', 'created_by_name', 'created_at', 'updated_at']
        extra_kwargs = {'po_number': {'required': False, 'allow_blank': True}}

    def get_bill_count(self, obj):
        return obj.bills.count()

    def create(self, validated_data):
        lines_data = validated_data.pop('lines', [])
        request = self.context['request']
        org = request.user.organization
        if not validated_data.get('po_number'):
            validated_data['po_number'] = CommercialService.generate_po_number(org)
        po = PurchaseOrder.objects.create(
            organization=org,
            created_by=request.user,
            **validated_data
        )
        for line in lines_data:
            PurchaseOrderLine.objects.create(
                organization=org,
                purchase_order=po,
                **line
            )
        po.recalculate_totals()
        return po


class SalesOrderLineSerializer(OptionalZeroTaxMixin, serializers.ModelSerializer):
    item_code = serializers.CharField(source='item.code', read_only=True)
    item_name = serializers.CharField(source='item.name', read_only=True)
    uom_code = serializers.CharField(source='item.base_uom.code', read_only=True)
    line_subtotal = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    line_tax = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    line_total = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    quantity_remaining = serializers.DecimalField(max_digits=14, decimal_places=4, read_only=True)

    class Meta:
        model = SalesOrderLine
        fields = [
            'id', 'item', 'item_code', 'item_name', 'uom_code',
            'description', 'quantity_ordered', 'quantity_dispatched',
            'quantity_remaining', 'unit_price', 'tax_percent',
            'line_subtotal', 'line_tax', 'line_total',
        ]
        read_only_fields = ['id', 'quantity_dispatched']


class SalesOrderSerializer(serializers.ModelSerializer):
    customer_name = serializers.CharField(source='customer.name', read_only=True)
    customer_code = serializers.CharField(source='customer.code', read_only=True)
    warehouse_name = serializers.CharField(source='warehouse.name', read_only=True)
    lines = SalesOrderLineSerializer(many=True)
    invoice_count = serializers.SerializerMethodField()
    first_invoice_id = serializers.SerializerMethodField()
    created_by_name = serializers.CharField(source='created_by.full_name', read_only=True, allow_null=True)

    class Meta:
        model = SalesOrder
        fields = [
            'id', 'so_number', 'customer', 'customer_name', 'customer_code',
            'warehouse', 'warehouse_name', 'status', 'order_date',
            'expected_date', 'currency', 'subtotal', 'tax_amount',
            'total_amount', 'notes', 'lines', 'invoice_count', 'first_invoice_id',
            'created_by_name', 'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'subtotal', 'tax_amount', 'total_amount', 'created_by_name', 'created_at', 'updated_at']
        extra_kwargs = {'so_number': {'required': False, 'allow_blank': True}}

    def get_invoice_count(self, obj):
        return obj.invoices.count()

    def get_first_invoice_id(self, obj):
        inv = obj.invoices.order_by('-created_at').first()
        return str(inv.id) if inv else None

    def create(self, validated_data):
        lines_data = validated_data.pop('lines', [])
        request = self.context['request']
        org = request.user.organization
        if not validated_data.get('so_number'):
            validated_data['so_number'] = CommercialService.generate_so_number(org)
        so = SalesOrder.objects.create(
            organization=org,
            created_by=request.user,
            **validated_data
        )
        for line in lines_data:
            SalesOrderLine.objects.create(
                organization=org,
                sales_order=so,
                **line
            )
        so.recalculate_totals()
        return so

    def update(self, instance, validated_data):
        if instance.status != 'DRAFT':
            raise serializers.ValidationError(
                f"Only DRAFT sales orders can be edited. This order is currently {instance.status}."
            )
        lines_data = validated_data.pop('lines', None)
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        instance.save()

        if lines_data is not None:
            # Replace lines cleanly while keeping totals accurate
            instance.lines.all().delete()
            for line in lines_data:
                SalesOrderLine.objects.create(
                    organization=instance.organization,
                    sales_order=instance,
                    **line
                )
        instance.recalculate_totals()
        return instance


class InvoiceLineSerializer(OptionalZeroTaxMixin, serializers.ModelSerializer):
    item_code = serializers.CharField(source='item.code', read_only=True, allow_null=True)
    item_name = serializers.CharField(source='item.name', read_only=True, allow_null=True)
    line_subtotal = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    line_tax = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    line_total = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)

    class Meta:
        model = InvoiceLine
        fields = [
            'id', 'item', 'item_code', 'item_name', 'description',
            'quantity', 'unit_price', 'tax_percent',
            'line_subtotal', 'line_tax', 'line_total',
        ]
        read_only_fields = ['id']


class PaymentSerializer(serializers.ModelSerializer):
    recorded_by_name = serializers.CharField(source='recorded_by.full_name', read_only=True, allow_null=True)

    class Meta:
        model = Payment
        fields = [
            'id', 'amount', 'payment_date', 'method',
            'reference', 'notes', 'recorded_by_name', 'created_at',
        ]
        read_only_fields = ['id', 'recorded_by_name', 'created_at']


class InvoiceSerializer(serializers.ModelSerializer):
    partner_name = serializers.CharField(source='partner.name', read_only=True)
    partner_code = serializers.CharField(source='partner.code', read_only=True)
    partner_address = serializers.CharField(source='partner.address', read_only=True)
    partner_tax_id = serializers.CharField(source='partner.tax_id', read_only=True)
    partner_email = serializers.CharField(source='partner.email', read_only=True)
    partner_phone = serializers.CharField(source='partner.phone', read_only=True)
    sales_order_number = serializers.CharField(source='sales_order.so_number', read_only=True, allow_null=True)
    purchase_order_number = serializers.CharField(source='purchase_order.po_number', read_only=True, allow_null=True)
    organization_name = serializers.CharField(source='organization.name', read_only=True)
    balance_due = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    lines = InvoiceLineSerializer(many=True)
    payments = PaymentSerializer(many=True, read_only=True)
    created_by_name = serializers.CharField(source='created_by.full_name', read_only=True, allow_null=True)

    class Meta:
        model = Invoice
        fields = [
            'id', 'invoice_number', 'invoice_type', 'partner',
            'partner_name', 'partner_code', 'partner_address', 'partner_tax_id',
            'partner_email', 'partner_phone', 'organization_name',
            'sales_order', 'sales_order_number',
            'purchase_order', 'purchase_order_number',
            'status', 'issue_date', 'due_date', 'currency',
            'subtotal', 'tax_amount', 'total_amount', 'amount_paid',
            'balance_due', 'notes', 'lines', 'payments',
            'created_by_name', 'created_at', 'updated_at',
        ]
        read_only_fields = [
            'id', 'subtotal', 'tax_amount', 'total_amount',
            'amount_paid', 'balance_due', 'created_by_name', 'created_at', 'updated_at',
        ]
        extra_kwargs = {'invoice_number': {'required': False, 'allow_blank': True}}

    def create(self, validated_data):
        lines_data = validated_data.pop('lines', [])
        request = self.context['request']
        org = request.user.organization
        inv_type = validated_data.get('invoice_type', 'SALES_INVOICE')
        if not validated_data.get('invoice_number'):
            validated_data['invoice_number'] = CommercialService.generate_invoice_number(org, inv_type)
        invoice = Invoice.objects.create(
            organization=org,
            created_by=request.user,
            **validated_data
        )
        for line in lines_data:
            InvoiceLine.objects.create(
                organization=org,
                invoice=invoice,
                **line
            )
        invoice.recalculate_totals()
        return invoice
