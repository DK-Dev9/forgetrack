from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    EmployeeViewSet,
    SalaryAdvanceViewSet,
    SalaryPaymentViewSet,
)

router = DefaultRouter()
router.register(r'employees', EmployeeViewSet, basename='employee')
router.register(r'advances', SalaryAdvanceViewSet, basename='salary-advance')
router.register(r'payments', SalaryPaymentViewSet, basename='salary-payment')

urlpatterns = [
    path('', include(router.urls)),
]
