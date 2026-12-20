from decimal import Decimal
from django.db import transaction
from django.db.models import Sum
from rest_framework import serializers
from .models import Employee, SalaryAdvance, SalaryPayment, AdvanceStatus


class EmployeeSerializer(serializers.ModelSerializer):
    pending_upad = serializers.SerializerMethodField()
    pending_upad_count = serializers.SerializerMethodField()
    salary_payment_count = serializers.SerializerMethodField()
    total_salary_paid = serializers.SerializerMethodField()
    created_by_name = serializers.CharField(source='created_by.full_name', read_only=True, allow_null=True)

    class Meta:
        model = Employee
        fields = [
            'id', 'code', 'full_name', 'phone', 'email',
            'department', 'designation', 'wage_type', 'base_salary',
            'joining_date', 'address', 'is_active', 'notes',
            'pending_upad', 'pending_upad_count',
            'salary_payment_count', 'total_salary_paid',
            'created_by_name', 'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'created_by_name', 'created_at', 'updated_at']
        extra_kwargs = {'code': {'required': False, 'allow_blank': True}}

    def get_pending_upad(self, obj):
        val = obj.advances.filter(status=AdvanceStatus.PENDING).aggregate(s=Sum('amount'))['s']
        return str(val or Decimal('0.00'))

    def get_pending_upad_count(self, obj):
        return obj.advances.filter(status=AdvanceStatus.PENDING).count()

    def get_salary_payment_count(self, obj):
        return obj.salary_payments.count()

    def get_total_salary_paid(self, obj):
        val = obj.salary_payments.aggregate(s=Sum('net_paid'))['s']
        return str(val or Decimal('0.00'))

    def validate_code(self, value):
        code = (value or '').strip()
        if not code:
            return code
        request = self.context.get('request')
        if request and request.user and request.user.organization_id:
            qs = Employee.objects.filter(
                organization_id=request.user.organization_id,
                code__iexact=code,
            )
            if self.instance:
                qs = qs.exclude(pk=self.instance.pk)
            if qs.exists():
                raise serializers.ValidationError(f"An employee with code '{code}' already exists.")
        return code

    def _generate_employee_code(self, organization):
        existing = Employee.objects.filter(
            organization=organization,
            code__startswith='EMP-',
        ).values_list('code', flat=True)
        max_seq = 0
        for code in existing:
            try:
                seq = int(code.split('-')[-1])
                if seq > max_seq:
                    max_seq = seq
            except (ValueError, IndexError):
                pass
        return f"EMP-{max_seq + 1:03d}"

    def create(self, validated_data):
        request = self.context['request']
        if not validated_data.get('code'):
            validated_data['code'] = self._generate_employee_code(request.user.organization)
        return super().create(validated_data)


class SalaryAdvanceSerializer(serializers.ModelSerializer):
    employee_name = serializers.CharField(source='employee.full_name', read_only=True)
    employee_code = serializers.CharField(source='employee.code', read_only=True)
    created_by_name = serializers.CharField(source='created_by.full_name', read_only=True, allow_null=True)

    class Meta:
        model = SalaryAdvance
        fields = [
            'id', 'employee', 'employee_name', 'employee_code',
            'amount', 'advance_date', 'method', 'reference',
            'status', 'settled_in_payment', 'notes',
            'created_by_name', 'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'status', 'settled_in_payment', 'created_by_name', 'created_at', 'updated_at']

    def validate_amount(self, value):
        if value <= 0:
            raise serializers.ValidationError("Upad amount must be greater than zero.")
        return value


class SalaryPaymentSerializer(serializers.ModelSerializer):
    employee_name = serializers.CharField(source='employee.full_name', read_only=True)
    employee_code = serializers.CharField(source='employee.code', read_only=True)
    created_by_name = serializers.CharField(source='created_by.full_name', read_only=True, allow_null=True)
    settle_pending_advances = serializers.BooleanField(write_only=True, required=False, default=True)

    class Meta:
        model = SalaryPayment
        fields = [
            'id', 'employee', 'employee_name', 'employee_code',
            'period_label', 'payment_date', 'days_worked',
            'gross_salary', 'bonus', 'advance_deducted',
            'other_deductions', 'net_paid', 'method',
            'reference', 'notes', 'settle_pending_advances',
            'created_by_name', 'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'net_paid', 'created_by_name', 'created_at', 'updated_at']

    def to_internal_value(self, data):
        if isinstance(data, dict):
            data = dict(data)
            for field in ('bonus', 'advance_deducted', 'other_deductions', 'gross_salary'):
                val = data.get(field)
                if val is None or (isinstance(val, str) and val.strip() == ''):
                    data[field] = '0'
            if 'days_worked' in data and (data['days_worked'] == '' or data['days_worked'] is None):
                data['days_worked'] = None
        return super().to_internal_value(data)

    def create(self, validated_data):
        settle = validated_data.pop('settle_pending_advances', True)
        gross = validated_data.get('gross_salary', Decimal('0.00'))
        bonus = validated_data.get('bonus', Decimal('0.00'))
        adv_ded = validated_data.get('advance_deducted', Decimal('0.00'))
        other_ded = validated_data.get('other_deductions', Decimal('0.00'))
        net_paid = (gross + bonus - adv_ded - other_ded).quantize(Decimal('0.01'))
        if net_paid < 0:
            raise serializers.ValidationError("Net payable amount cannot be negative.")
        validated_data['net_paid'] = net_paid

        with transaction.atomic():
            payment = super().create(validated_data)
            if settle and adv_ded > 0:
                pending_qs = SalaryAdvance.objects.filter(
                    organization=payment.organization,
                    employee=payment.employee,
                    status=AdvanceStatus.PENDING,
                ).order_by('advance_date', 'created_at')
                remaining = adv_ded
                for adv in pending_qs:
                    if remaining <= 0:
                        break
                    if adv.amount <= remaining:
                        adv.status = AdvanceStatus.SETTLED
                        adv.settled_in_payment = payment
                        adv.save(update_fields=['status', 'settled_in_payment', 'updated_at'])
                        remaining -= adv.amount
        return payment
