from django.contrib import admin
from .models import (
    Partner,
    PurchaseOrder,
    PurchaseOrderLine,
    SalesOrder,
    SalesOrderLine,
    Invoice,
    InvoiceLine,
    Payment,
)

admin.site.register(Partner)
admin.site.register(PurchaseOrder)
admin.site.register(PurchaseOrderLine)
admin.site.register(SalesOrder)
admin.site.register(SalesOrderLine)
admin.site.register(Invoice)
admin.site.register(InvoiceLine)
admin.site.register(Payment)
