from decimal import Decimal
from django.db.models import Q, Sum
from rest_framework import viewsets, status, permissions
from rest_framework.decorators import action
from rest_framework.response import Response
from apps.users.permissions import BaseOrganizationPermission
from apps.users.models import UserRole
from .models import Employee, SalaryAdvance, SalaryPayment, AdvanceStatus
from .serializers import (
    EmployeeSerializer,
    SalaryAdvanceSerializer,
    SalaryPaymentSerializer,
)


class HrPermission(BaseOrganizationPermission):
    def has_permission(self, request, view):
        if not super().has_permission(request, view):
            return False
        if request.method in permissions.SAFE_METHODS:
            return request.user.role in (
                UserRole.ADMIN,
                UserRole.PRODUCTION_MANAGER,
                UserRole.VIEWER,
            ) or request.user.is_superuser
        return request.user.role in (
            UserRole.ADMIN,
            UserRole.PRODUCTION_MANAGER,
        ) or request.user.is_superuser


class EmployeeViewSet(viewsets.ModelViewSet):
    serializer_class = EmployeeSerializer
    permission_classes = [HrPermission]

    def get_queryset(self):
        qs = Employee.objects.for_user(self.request.user)
        search = self.request.query_params.get('search')
        if search:
            qs = qs.filter(
                Q(full_name__icontains=search) |
                Q(code__icontains=search) |
                Q(department__icontains=search) |
                Q(phone__icontains=search)
            )
        is_active = self.request.query_params.get('is_active')
        if is_active in ('true', 'false'):
            qs = qs.filter(is_active=(is_active == 'true'))
        return qs

    def perform_create(self, serializer):
        serializer.save(organization=self.request.user.organization, created_by=self.request.user)

    def destroy(self, request, *args, **kwargs):
        emp = self.get_object()
        if emp.advances.exists() or emp.salary_payments.exists():
            return Response(
                {'detail': 'Cannot delete this employee because they have Upad or salary payment records. Uncheck Active to archive them instead.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        emp.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class SalaryAdvanceViewSet(viewsets.ModelViewSet):
    serializer_class = SalaryAdvanceSerializer
    permission_classes = [HrPermission]

    def get_queryset(self):
        qs = SalaryAdvance.objects.for_user(self.request.user).select_related('employee', 'created_by')
        employee_id = self.request.query_params.get('employee')
        if employee_id:
            qs = qs.filter(employee_id=employee_id)
        st = self.request.query_params.get('status')
        if st:
            qs = qs.filter(status=st)
        date_from = self.request.query_params.get('date_from')
        if date_from:
            qs = qs.filter(advance_date__gte=date_from)
        date_to = self.request.query_params.get('date_to')
        if date_to:
            qs = qs.filter(advance_date__lte=date_to)
        search = self.request.query_params.get('search')
        if search:
            qs = qs.filter(
                Q(employee__full_name__icontains=search) |
                Q(employee__code__icontains=search) |
                Q(reference__icontains=search)
            )
        return qs

    def perform_create(self, serializer):
        serializer.save(organization=self.request.user.organization, created_by=self.request.user)

    def destroy(self, request, *args, **kwargs):
        adv = self.get_object()
        if adv.status == AdvanceStatus.SETTLED:
            return Response(
                {'detail': 'Cannot delete an Upad that has already been settled in a salary payment.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        adv.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=False, methods=['get'])
    def summary(self, request):
        qs = self.get_queryset()
        total = qs.aggregate(s=Sum('amount'))['s'] or Decimal('0.00')
        pending = qs.filter(status=AdvanceStatus.PENDING).aggregate(s=Sum('amount'))['s'] or Decimal('0.00')
        settled = qs.filter(status=AdvanceStatus.SETTLED).aggregate(s=Sum('amount'))['s'] or Decimal('0.00')
        return Response({
            'total_upad': str(total),
            'pending_upad': str(pending),
            'settled_upad': str(settled),
            'count': qs.count(),
        })


class SalaryPaymentViewSet(viewsets.ModelViewSet):
    serializer_class = SalaryPaymentSerializer
    permission_classes = [HrPermission]

    def get_queryset(self):
        qs = SalaryPayment.objects.for_user(self.request.user).select_related('employee', 'created_by')
        employee_id = self.request.query_params.get('employee')
        if employee_id:
            qs = qs.filter(employee_id=employee_id)
        date_from = self.request.query_params.get('date_from')
        if date_from:
            qs = qs.filter(payment_date__gte=date_from)
        date_to = self.request.query_params.get('date_to')
        if date_to:
            qs = qs.filter(payment_date__lte=date_to)
        search = self.request.query_params.get('search')
        if search:
            qs = qs.filter(
                Q(employee__full_name__icontains=search) |
                Q(employee__code__icontains=search) |
                Q(period_label__icontains=search)
            )
        return qs

    def perform_create(self, serializer):
        serializer.save(organization=self.request.user.organization, created_by=self.request.user)

    @action(detail=False, methods=['get'])
    def summary(self, request):
        qs = self.get_queryset()
        gross = qs.aggregate(s=Sum('gross_salary'))['s'] or Decimal('0.00')
        upad_ded = qs.aggregate(s=Sum('advance_deducted'))['s'] or Decimal('0.00')
        net = qs.aggregate(s=Sum('net_paid'))['s'] or Decimal('0.00')
        return Response({
            'total_gross': str(gross),
            'total_upad_deducted': str(upad_ded),
            'total_net_paid': str(net),
            'count': qs.count(),
        })
