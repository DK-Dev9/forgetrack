from django.contrib import admin
from .models import Employee, SalaryAdvance, SalaryPayment

admin.site.register(Employee)
admin.site.register(SalaryAdvance)
admin.site.register(SalaryPayment)
