from decimal import Decimal
from django.core.management.base import BaseCommand
from django.utils import timezone
from apps.organizations.models import Organization
from apps.users.models import User, UserRole
from apps.hr.models import (
    Employee,
    WageType,
    SalaryAdvance,
    AdvanceStatus,
    SalaryPayment,
    HrPaymentMethod,
)


class Command(BaseCommand):
    help = 'Seed demo employees, Upad (salary advances), and salary payment records'

    def handle(self, *args, **options):
        org = Organization.objects.first()
        if not org:
            self.stdout.write(self.style.WARNING('No organization found.'))
            return
        admin = User.objects.filter(organization=org, role=UserRole.ADMIN).first() or User.objects.first()
        today = timezone.localdate()

        emp1, _ = Employee.objects.get_or_create(
            organization=org, code='EMP-001',
            defaults={
                'full_name': 'Rameshbhai Patel',
                'phone': '+91 98250 12345',
                'department': 'Production',
                'designation': 'Master Fabricator',
                'wage_type': WageType.MONTHLY,
                'base_salary': Decimal('28000.00'),
                'joining_date': today - timezone.timedelta(days=420),
                'address': 'Naroda, Ahmedabad',
                'created_by': admin,
            }
        )
        emp2, _ = Employee.objects.get_or_create(
            organization=org, code='EMP-002',
            defaults={
                'full_name': 'Mahesh Solanki',
                'phone': '+91 98981 55443',
                'department': 'Assembly',
                'designation': 'Welder',
                'wage_type': WageType.DAILY,
                'base_salary': Decimal('850.00'),
                'joining_date': today - timezone.timedelta(days=200),
                'address': 'Vatva GIDC, Ahmedabad',
                'created_by': admin,
            }
        )
        emp3, _ = Employee.objects.get_or_create(
            organization=org, code='EMP-003',
            defaults={
                'full_name': 'Suresh Chauhan',
                'phone': '+91 97120 99887',
                'department': 'Warehouse',
                'designation': 'Helper & Dispatch',
                'wage_type': WageType.MONTHLY,
                'base_salary': Decimal('16000.00'),
                'joining_date': today - timezone.timedelta(days=110),
                'address': 'Odhav, Ahmedabad',
                'created_by': admin,
            }
        )

        # Sample pending Upad (advance before salary)
        if not SalaryAdvance.objects.filter(organization=org, employee=emp1, status=AdvanceStatus.PENDING).exists():
            SalaryAdvance.objects.create(
                organization=org,
                employee=emp1,
                amount=Decimal('5000.00'),
                advance_date=today - timezone.timedelta(days=6),
                method=HrPaymentMethod.CASH,
                notes='Personal festival Upad before monthly salary',
                created_by=admin,
            )
        if not SalaryAdvance.objects.filter(organization=org, employee=emp2, status=AdvanceStatus.PENDING).exists():
            SalaryAdvance.objects.create(
                organization=org,
                employee=emp2,
                amount=Decimal('2000.00'),
                advance_date=today - timezone.timedelta(days=2),
                method=HrPaymentMethod.UPI,
                reference='UPI-994210',
                notes='Mid-week Upad',
                created_by=admin,
            )

        # Sample previous month salary payment
        if not SalaryPayment.objects.filter(organization=org, employee=emp1, period_label='November 2026').exists():
            SalaryPayment.objects.create(
                organization=org,
                employee=emp1,
                period_label='November 2026',
                payment_date=today - timezone.timedelta(days=10),
                gross_salary=Decimal('28000.00'),
                bonus=Decimal('1500.00'),
                advance_deducted=Decimal('3000.00'),
                other_deductions=Decimal('0.00'),
                net_paid=Decimal('26500.00'),
                method=HrPaymentMethod.BANK_TRANSFER,
                reference='SAL-NOV-001',
                notes='Settled November salary after Rs. 3,000 Upad deduction',
                created_by=admin,
            )

        self.stdout.write(self.style.SUCCESS(
            f'Seeded HR demo data for {org.name}: '
            f'{Employee.objects.filter(organization=org).count()} employees, '
            f'{SalaryAdvance.objects.filter(organization=org).count()} Upad records, '
            f'{SalaryPayment.objects.filter(organization=org).count()} salary payments.'
        ))
