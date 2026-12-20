from decimal import Decimal
from django.core.management.base import BaseCommand
from django.utils import timezone
from apps.organizations.models import Organization
from apps.users.models import User, UserRole
from apps.inventory.models import Item, Warehouse, ItemType
from apps.commercial.models import (
    Partner,
    PartnerType,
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
)
from apps.commercial.services import CommercialService


class Command(BaseCommand):
    help = 'Seed realistic demo data for Customers, Vendors, Purchase Orders, Sales Orders, and Billing'

    def handle(self, *args, **options):
        org = Organization.objects.first()
        if not org:
            self.stdout.write(self.style.WARNING('No organization found. Run seed_demo_data first.'))
            return

        admin = User.objects.filter(organization=org, role=UserRole.ADMIN).first() or User.objects.first()
        warehouse = Warehouse.objects.filter(organization=org).first()
        items = list(Item.objects.filter(organization=org))
        if not warehouse or not items:
            self.stdout.write(self.style.WARNING('No warehouse or items found. Run seed_demo_data first.'))
            return

        raw_item = next((i for i in items if i.item_type == ItemType.RAW_MATERIAL), items[0])
        fg_item = next((i for i in items if i.item_type == ItemType.FINISHED_GOOD), items[-1])

        cust1, _ = Partner.objects.get_or_create(
            organization=org, code='CUST-001',
            defaults={
                'name': 'Apex Retail Solutions',
                'partner_type': PartnerType.CUSTOMER,
                'contact_person': 'Priya Sharma',
                'email': 'procurement@apexretail.in',
                'phone': '+91 98201 11223',
                'address': 'Plot 14, MIDC Andheri East, Mumbai 400093',
                'tax_id': '27AABCA1234F1Z5',
                'payment_terms': 'Net 30',
            }
        )
        cust2, _ = Partner.objects.get_or_create(
            organization=org, code='CUST-002',
            defaults={
                'name': 'Horizon Interiors Pvt Ltd',
                'partner_type': PartnerType.CUSTOMER,
                'contact_person': 'Rohan Mehta',
                'email': 'orders@horizoninteriors.in',
                'phone': '+91 98450 44556',
                'address': '88 Indiranagar 100 Feet Road, Bengaluru 560038',
                'tax_id': '29AABCH5678G1Z2',
                'payment_terms': 'Net 15',
            }
        )
        vend1, _ = Partner.objects.get_or_create(
            organization=org, code='VEND-001',
            defaults={
                'name': 'Bharat Steel & Alloys',
                'partner_type': PartnerType.VENDOR,
                'contact_person': 'Vikram Patel',
                'email': 'sales@bharatsteel.in',
                'phone': '+91 98980 77889',
                'address': 'GIDC Phase III, Vatva, Ahmedabad 382445',
                'tax_id': '24AABCB9988K1Z1',
                'payment_terms': 'Net 30',
            }
        )
        vend2, _ = Partner.objects.get_or_create(
            organization=org, code='VEND-002',
            defaults={
                'name': 'Prime Hardware Supply',
                'partner_type': PartnerType.BOTH,
                'contact_person': 'Anita Desai',
                'email': 'accounts@primehardware.in',
                'phone': '+91 98111 22334',
                'address': 'Okhla Industrial Area Phase II, New Delhi 110020',
                'tax_id': '07AABCP3344M1Z9',
                'payment_terms': 'Net 45',
            }
        )

        today = timezone.localdate()

        # Sample Purchase Order
        if not PurchaseOrder.objects.filter(organization=org, po_number='PO-2026-0001').exists():
            po = PurchaseOrder.objects.create(
                organization=org,
                po_number='PO-2026-0001',
                vendor=vend1,
                warehouse=warehouse,
                status=PurchaseOrderStatus.SENT,
                order_date=today - timezone.timedelta(days=5),
                expected_date=today + timezone.timedelta(days=7),
                notes='Standard monthly raw material replenishment.',
                created_by=admin,
            )
            PurchaseOrderLine.objects.create(
                organization=org,
                purchase_order=po,
                item=raw_item,
                description=raw_item.name,
                quantity_ordered=Decimal('100.0000'),
                unit_price=raw_item.unit_cost if raw_item.unit_cost > 0 else Decimal('40.0000'),
                tax_percent=Decimal('18.00'),
            )
            po.recalculate_totals()

            # Vendor Bill linked to PO
            bill = CommercialService.create_bill_from_purchase_order(po, admin, issue_immediately=True)
            CommercialService.record_payment(
                invoice=bill,
                amount=(bill.total_amount / Decimal('2')).quantize(Decimal('0.01')),
                payment_date=today - timezone.timedelta(days=1),
                method='BANK_TRANSFER',
                reference='NEFT-884120',
                notes='50% advance payment',
                user=admin,
            )

        # Sample Sales Order
        if not SalesOrder.objects.filter(organization=org, so_number='SO-2026-0001').exists():
            so = SalesOrder.objects.create(
                organization=org,
                so_number='SO-2026-0001',
                customer=cust1,
                warehouse=warehouse,
                status=SalesOrderStatus.CONFIRMED,
                order_date=today - timezone.timedelta(days=3),
                expected_date=today + timezone.timedelta(days=5),
                notes='Urgent retail fulfillment order.',
                created_by=admin,
            )
            sale_price = max(Decimal('250.0000'), (fg_item.unit_cost * Decimal('1.6')).quantize(Decimal('0.01')))
            SalesOrderLine.objects.create(
                organization=org,
                sales_order=so,
                item=fg_item,
                description=fg_item.name,
                quantity_ordered=Decimal('20.0000'),
                unit_price=sale_price,
                tax_percent=Decimal('18.00'),
            )
            so.recalculate_totals()

            # Customer Invoice linked to SO
            CommercialService.create_invoice_from_sales_order(so, admin, issue_immediately=True)

        # Standalone Draft Sales Order
        if not SalesOrder.objects.filter(organization=org, so_number='SO-2026-0002').exists():
            so2 = SalesOrder.objects.create(
                organization=org,
                so_number='SO-2026-0002',
                customer=cust2,
                warehouse=warehouse,
                status=SalesOrderStatus.DRAFT,
                order_date=today,
                expected_date=today + timezone.timedelta(days=14),
                notes='Pending confirmation from client.',
                created_by=admin,
            )
            sale_price2 = max(Decimal('180.0000'), (fg_item.unit_cost * Decimal('1.5')).quantize(Decimal('0.01')))
            SalesOrderLine.objects.create(
                organization=org,
                sales_order=so2,
                item=fg_item,
                description=fg_item.name,
                quantity_ordered=Decimal('10.0000'),
                unit_price=sale_price2,
                tax_percent=Decimal('18.00'),
            )
            so2.recalculate_totals()

        self.stdout.write(self.style.SUCCESS(
            f'Seeded commercial ERP demo data for {org.name}: '
            f'{Partner.objects.filter(organization=org).count()} partners, '
            f'{PurchaseOrder.objects.filter(organization=org).count()} POs, '
            f'{SalesOrder.objects.filter(organization=org).count()} SOs, '
            f'{Invoice.objects.filter(organization=org).count()} invoices/bills.'
        ))
