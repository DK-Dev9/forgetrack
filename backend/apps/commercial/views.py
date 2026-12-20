from decimal import Decimal
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.db.models import Q, Sum, ProtectedError
from rest_framework import viewsets, status, permissions
from rest_framework.decorators import action
from rest_framework.response import Response
from apps.users.permissions import BaseOrganizationPermission
from apps.users.models import UserRole
from .models import (
    Partner,
    PurchaseOrder,
    PurchaseOrderStatus,
    SalesOrder,
    SalesOrderStatus,
    Invoice,
    InvoiceType,
    InvoiceStatus,
)
from .serializers import (
    PartnerSerializer,
    PurchaseOrderSerializer,
    SalesOrderSerializer,
    InvoiceSerializer,
    PaymentSerializer,
)
from .services import CommercialService


class CommercialWritePermission(BaseOrganizationPermission):
    def has_permission(self, request, view):
        if not super().has_permission(request, view):
            return False
        if request.method in permissions.SAFE_METHODS:
            return request.user.role != UserRole.OPERATOR or request.user.is_superuser
        return request.user.role in (
            UserRole.ADMIN,
            UserRole.PRODUCTION_MANAGER,
            UserRole.STOREKEEPER,
        ) or request.user.is_superuser


class PartnerViewSet(viewsets.ModelViewSet):
    serializer_class = PartnerSerializer
    permission_classes = [CommercialWritePermission]

    def get_queryset(self):
        qs = Partner.objects.for_user(self.request.user)
        ptype = self.request.query_params.get('partner_type')
        if ptype == 'CUSTOMER':
            qs = qs.filter(partner_type__in=['CUSTOMER', 'BOTH'])
        elif ptype == 'VENDOR':
            qs = qs.filter(partner_type__in=['VENDOR', 'BOTH'])
        elif ptype:
            qs = qs.filter(partner_type=ptype)
        search = self.request.query_params.get('search')
        if search:
            qs = qs.filter(
                Q(name__icontains=search) |
                Q(code__icontains=search) |
                Q(email__icontains=search)
            )
        return qs

    def perform_create(self, serializer):
        serializer.save(
            created_by=self.request.user,
            tenant_id=self.request.user.organization.tenant_id,
        )

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        try:
            instance.delete()
        except ProtectedError:
            return Response(
                {'detail': 'Cannot delete this customer/vendor because they are linked to existing orders or invoices. You can uncheck Active to archive them instead.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response(status=status.HTTP_204_NO_CONTENT)


class PurchaseOrderViewSet(viewsets.ModelViewSet):
    serializer_class = PurchaseOrderSerializer
    permission_classes = [CommercialWritePermission]

    def get_queryset(self):
        qs = PurchaseOrder.objects.for_user(self.request.user).select_related(
            'vendor', 'warehouse'
        ).prefetch_related('lines__item__base_uom', 'bills')
        st = self.request.query_params.get('status')
        if st:
            qs = qs.filter(status=st)
        vendor_id = self.request.query_params.get('vendor')
        if vendor_id:
            qs = qs.filter(vendor_id=vendor_id)
        date_from = self.request.query_params.get('date_from')
        if date_from:
            qs = qs.filter(order_date__gte=date_from)
        date_to = self.request.query_params.get('date_to')
        if date_to:
            qs = qs.filter(order_date__lte=date_to)
        search = self.request.query_params.get('search')
        if search:
            qs = qs.filter(Q(po_number__icontains=search) | Q(vendor__name__icontains=search))
        return qs

    @action(detail=True, methods=['post'])
    def send(self, request, pk=None):
        po = self.get_object()
        if po.status != PurchaseOrderStatus.DRAFT:
            return Response({'detail': 'Only DRAFT purchase orders can be sent.'}, status=status.HTTP_400_BAD_REQUEST)
        po.status = PurchaseOrderStatus.SENT
        po.save(update_fields=['status', 'updated_at'])
        return Response(self.get_serializer(po).data)

    @action(detail=True, methods=['post'])
    def receive(self, request, pk=None):
        po = self.get_object()
        lines = request.data.get('lines', [])
        try:
            po = CommercialService.receive_purchase_order(po, lines, request.user)
        except DjangoValidationError as e:
            return Response({'detail': e.message if hasattr(e, 'message') else str(e)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(self.get_serializer(po).data)

    @action(detail=True, methods=['post'], url_path='create-bill')
    def create_bill(self, request, pk=None):
        po = self.get_object()
        issue = bool(request.data.get('issue', False))
        try:
            bill = CommercialService.create_bill_from_purchase_order(po, request.user, issue_immediately=issue)
        except DjangoValidationError as e:
            return Response({'detail': e.message if hasattr(e, 'message') else str(e)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(InvoiceSerializer(bill).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['post'])
    def cancel(self, request, pk=None):
        po = self.get_object()
        if po.status == PurchaseOrderStatus.RECEIVED:
            return Response({'detail': 'Cannot cancel a fully received PO.'}, status=status.HTTP_400_BAD_REQUEST)
        with transaction.atomic():
            active_bills = po.bills.exclude(status=InvoiceStatus.CANCELLED)
            if active_bills.filter(amount_paid__gt=0).exists():
                return Response(
                    {'detail': 'Cannot cancel this Purchase Order because a linked vendor bill already has recorded payments.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            active_bills.update(status=InvoiceStatus.CANCELLED)
            po.status = PurchaseOrderStatus.CANCELLED
            po.save(update_fields=['status', 'updated_at'])
        return Response(self.get_serializer(po).data)

    def destroy(self, request, *args, **kwargs):
        po = self.get_object()
        if po.status == PurchaseOrderStatus.RECEIVED:
            return Response(
                {'detail': 'Cannot delete a received Purchase Order.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if po.bills.exists():
            return Response(
                {'detail': 'Cannot delete this Purchase Order because it has linked vendor bills.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        po.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class SalesOrderViewSet(viewsets.ModelViewSet):
    serializer_class = SalesOrderSerializer
    permission_classes = [CommercialWritePermission]

    def get_queryset(self):
        qs = SalesOrder.objects.for_user(self.request.user).select_related(
            'customer', 'warehouse'
        ).prefetch_related('lines__item__base_uom', 'invoices')
        st = self.request.query_params.get('status')
        if st:
            qs = qs.filter(status=st)
        customer_id = self.request.query_params.get('customer')
        if customer_id:
            qs = qs.filter(customer_id=customer_id)
        date_from = self.request.query_params.get('date_from')
        if date_from:
            qs = qs.filter(order_date__gte=date_from)
        date_to = self.request.query_params.get('date_to')
        if date_to:
            qs = qs.filter(order_date__lte=date_to)
        search = self.request.query_params.get('search')
        if search:
            qs = qs.filter(Q(so_number__icontains=search) | Q(customer__name__icontains=search))
        return qs

    @action(detail=True, methods=['post'])
    def confirm(self, request, pk=None):
        so = self.get_object()
        if so.status != SalesOrderStatus.DRAFT:
            return Response({'detail': 'Only DRAFT sales orders can be confirmed.'}, status=status.HTTP_400_BAD_REQUEST)
        so.status = SalesOrderStatus.CONFIRMED
        so.save(update_fields=['status', 'updated_at'])
        return Response(self.get_serializer(so).data)

    @action(detail=True, methods=['post'], url_path='dispatch')
    def dispatch_order(self, request, pk=None):
        so = self.get_object()
        lines = request.data.get('lines', [])
        try:
            so = CommercialService.dispatch_sales_order(so, lines, request.user)
        except DjangoValidationError as e:
            return Response({'detail': e.message if hasattr(e, 'message') else str(e)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(self.get_serializer(so).data)

    @action(detail=True, methods=['post'], url_path='create-invoice')
    def create_invoice(self, request, pk=None):
        so = self.get_object()
        issue = bool(request.data.get('issue', False))
        try:
            invoice = CommercialService.create_invoice_from_sales_order(so, request.user, issue_immediately=issue)
        except DjangoValidationError as e:
            return Response({'detail': e.message if hasattr(e, 'message') else str(e)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(InvoiceSerializer(invoice).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['post'])
    def cancel(self, request, pk=None):
        so = self.get_object()
        if so.status == SalesOrderStatus.DISPATCHED:
            return Response({'detail': 'Cannot cancel a fully dispatched SO.'}, status=status.HTTP_400_BAD_REQUEST)
        with transaction.atomic():
            active_invoices = so.invoices.exclude(status=InvoiceStatus.CANCELLED)
            if active_invoices.filter(amount_paid__gt=0).exists():
                return Response(
                    {'detail': 'Cannot cancel this Sales Order because a linked invoice already has recorded payments.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            active_invoices.update(status=InvoiceStatus.CANCELLED)
            so.status = SalesOrderStatus.CANCELLED
            so.save(update_fields=['status', 'updated_at'])
        return Response(self.get_serializer(so).data)

    def destroy(self, request, *args, **kwargs):
        so = self.get_object()
        if so.status == SalesOrderStatus.DISPATCHED:
            return Response(
                {'detail': 'Cannot delete a dispatched Sales Order.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if so.invoices.exists():
            return Response(
                {'detail': 'Cannot delete this Sales Order because it has linked invoices.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        so.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class InvoiceViewSet(viewsets.ModelViewSet):
    serializer_class = InvoiceSerializer
    permission_classes = [CommercialWritePermission]

    def get_queryset(self):
        qs = Invoice.objects.for_user(self.request.user).select_related(
            'partner', 'sales_order', 'purchase_order', 'organization'
        ).prefetch_related('lines__item', 'payments__recorded_by')
        inv_type = self.request.query_params.get('invoice_type')
        if inv_type:
            qs = qs.filter(invoice_type=inv_type)
        st = self.request.query_params.get('status')
        if st:
            qs = qs.filter(status=st)
        partner_id = self.request.query_params.get('partner')
        if partner_id:
            qs = qs.filter(partner_id=partner_id)
        sales_order_id = self.request.query_params.get('sales_order')
        if sales_order_id:
            qs = qs.filter(sales_order_id=sales_order_id)
        purchase_order_id = self.request.query_params.get('purchase_order')
        if purchase_order_id:
            qs = qs.filter(purchase_order_id=purchase_order_id)
        date_from = self.request.query_params.get('date_from')
        if date_from:
            qs = qs.filter(issue_date__gte=date_from)
        date_to = self.request.query_params.get('date_to')
        if date_to:
            qs = qs.filter(issue_date__lte=date_to)
        search = self.request.query_params.get('search')
        if search:
            qs = qs.filter(Q(invoice_number__icontains=search) | Q(partner__name__icontains=search))
        return qs

    @action(detail=True, methods=['post'])
    def issue(self, request, pk=None):
        invoice = self.get_object()
        if invoice.status != InvoiceStatus.DRAFT:
            return Response({'detail': 'Only DRAFT invoices/bills can be issued.'}, status=status.HTTP_400_BAD_REQUEST)
        invoice.status = InvoiceStatus.ISSUED
        invoice.save(update_fields=['status', 'updated_at'])
        return Response(self.get_serializer(invoice).data)

    @action(detail=True, methods=['post'], url_path='payments')
    def record_payment(self, request, pk=None):
        invoice = self.get_object()
        amount_raw = request.data.get('amount')
        try:
            amount = Decimal(str(amount_raw))
        except Exception:
            return Response({'detail': 'Valid payment amount is required.'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            CommercialService.record_payment(
                invoice=invoice,
                amount=amount,
                payment_date=request.data.get('payment_date'),
                method=request.data.get('method', 'BANK_TRANSFER'),
                reference=request.data.get('reference', ''),
                notes=request.data.get('notes', ''),
                user=request.user,
            )
        except DjangoValidationError as e:
            return Response({'detail': e.message if hasattr(e, 'message') else str(e)}, status=status.HTTP_400_BAD_REQUEST)

        invoice.refresh_from_db()
        return Response(self.get_serializer(invoice).data)

    @action(detail=True, methods=['post'])
    def cancel(self, request, pk=None):
        invoice = self.get_object()
        if invoice.amount_paid > 0:
            return Response({'detail': 'Cannot cancel an invoice/bill with recorded payments.'}, status=status.HTTP_400_BAD_REQUEST)
        invoice.status = InvoiceStatus.CANCELLED
        invoice.save(update_fields=['status', 'updated_at'])
        return Response(self.get_serializer(invoice).data)

    def destroy(self, request, *args, **kwargs):
        invoice = self.get_object()
        if invoice.amount_paid > 0:
            return Response(
                {'detail': 'Cannot delete an invoice/bill with recorded payments.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        invoice.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=False, methods=['get'])
    def summary(self, request):
        qs = Invoice.objects.for_user(request.user).exclude(status=InvoiceStatus.CANCELLED)
        st = request.query_params.get('status')
        if st:
            qs = qs.filter(status=st)
        partner_id = request.query_params.get('partner')
        if partner_id:
            qs = qs.filter(partner_id=partner_id)
        sales_order_id = request.query_params.get('sales_order')
        if sales_order_id:
            qs = qs.filter(sales_order_id=sales_order_id)
        purchase_order_id = request.query_params.get('purchase_order')
        if purchase_order_id:
            qs = qs.filter(purchase_order_id=purchase_order_id)
        date_from = request.query_params.get('date_from')
        if date_from:
            qs = qs.filter(issue_date__gte=date_from)
        date_to = request.query_params.get('date_to')
        if date_to:
            qs = qs.filter(issue_date__lte=date_to)
        search = request.query_params.get('search')
        if search:
            qs = qs.filter(Q(invoice_number__icontains=search) | Q(partner__name__icontains=search))
        sales = qs.filter(invoice_type=InvoiceType.SALES_INVOICE)
        bills = qs.filter(invoice_type=InvoiceType.VENDOR_BILL)
        sales_total = sales.aggregate(s=Sum('total_amount'))['s'] or Decimal('0.00')
        sales_paid = sales.aggregate(s=Sum('amount_paid'))['s'] or Decimal('0.00')
        bills_total = bills.aggregate(s=Sum('total_amount'))['s'] or Decimal('0.00')
        bills_paid = bills.aggregate(s=Sum('amount_paid'))['s'] or Decimal('0.00')
        return Response({
            'sales_invoiced': str(sales_total),
            'sales_collected': str(sales_paid),
            'accounts_receivable': str(sales_total - sales_paid),
            'vendor_billed': str(bills_total),
            'vendor_paid': str(bills_paid),
            'accounts_payable': str(bills_total - bills_paid),
            'open_sales_orders': SalesOrder.objects.for_user(request.user).exclude(
                status__in=[SalesOrderStatus.DISPATCHED, SalesOrderStatus.CANCELLED]
            ).count(),
            'open_purchase_orders': PurchaseOrder.objects.for_user(request.user).exclude(
                status__in=[PurchaseOrderStatus.RECEIVED, PurchaseOrderStatus.CANCELLED]
            ).count(),
        })
