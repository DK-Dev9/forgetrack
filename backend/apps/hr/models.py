from decimal import Decimal
from django.db import models
from django.conf import settings
from django.utils import timezone
from apps.organizations.models import OrganizationBaseModel


class WageType(models.TextChoices):
    MONTHLY = 'MONTHLY', 'Monthly Salary'
    DAILY = 'DAILY', 'Daily Wage'


class HrPaymentMethod(models.TextChoices):
    CASH = 'CASH', 'Cash'
    UPI = 'UPI', 'UPI'
    BANK_TRANSFER = 'BANK_TRANSFER', 'Bank Transfer'
    CHEQUE = 'CHEQUE', 'Cheque'


class AdvanceStatus(models.TextChoices):
    PENDING = 'PENDING', 'Pending Deduction'
    SETTLED = 'SETTLED', 'Settled in Salary'


class Employee(OrganizationBaseModel):
    code = models.CharField(max_length=40, db_index=True)
    full_name = models.CharField(max_length=150)
    phone = models.CharField(max_length=40, blank=True)
    email = models.EmailField(blank=True)
    department = models.CharField(max_length=100, blank=True, default='Production')
    designation = models.CharField(max_length=100, blank=True)
    wage_type = models.CharField(
        max_length=20,
        choices=WageType.choices,
        default=WageType.MONTHLY,
    )
    base_salary = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=Decimal('0.00'),
        help_text="Monthly salary amount or per-day wage rate",
    )
    joining_date = models.DateField(default=timezone.localdate)
    address = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)
    notes = models.TextField(blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='created_employees',
    )

    class Meta:
        db_table = 'hr_employees'
        unique_together = ('organization', 'code')
        ordering = ['full_name']

    def __str__(self):
        return f"[{self.code}] {self.full_name}"


class SalaryPayment(OrganizationBaseModel):
    employee = models.ForeignKey(
        Employee,
        on_delete=models.PROTECT,
        related_name='salary_payments',
    )
    period_label = models.CharField(max_length=60, help_text="e.g. December 2026")
    payment_date = models.DateField(default=timezone.localdate)
    days_worked = models.DecimalField(
        max_digits=6,
        decimal_places=2,
        null=True,
        blank=True,
        help_text="Optional days worked (used for daily wage employees)",
    )
    gross_salary = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    bonus = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    advance_deducted = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    other_deductions = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    net_paid = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    method = models.CharField(
        max_length=30,
        choices=HrPaymentMethod.choices,
        default=HrPaymentMethod.CASH,
    )
    reference = models.CharField(max_length=120, blank=True)
    notes = models.TextField(blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='recorded_salary_payments',
    )

    class Meta:
        db_table = 'hr_salary_payments'
        ordering = ['-payment_date', '-created_at']

    def __str__(self):
        return f"{self.employee.full_name} — {self.period_label} (Net: {self.net_paid})"


class SalaryAdvance(OrganizationBaseModel):
    """Represents 'Upad' — money given to an employee before salary day."""
    employee = models.ForeignKey(
        Employee,
        on_delete=models.PROTECT,
        related_name='advances',
    )
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    advance_date = models.DateField(default=timezone.localdate)
    method = models.CharField(
        max_length=30,
        choices=HrPaymentMethod.choices,
        default=HrPaymentMethod.CASH,
    )
    reference = models.CharField(max_length=120, blank=True)
    status = models.CharField(
        max_length=20,
        choices=AdvanceStatus.choices,
        default=AdvanceStatus.PENDING,
        db_index=True,
    )
    settled_in_payment = models.ForeignKey(
        SalaryPayment,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='settled_advances',
    )
    notes = models.TextField(blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='recorded_salary_advances',
    )

    class Meta:
        db_table = 'hr_salary_advances'
        ordering = ['-advance_date', '-created_at']

    def __str__(self):
        return f"Upad {self.employee.full_name}: {self.amount} ({self.status})"
