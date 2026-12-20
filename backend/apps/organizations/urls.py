from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import CurrentOrganizationView, OrganizationViewSet

router = DefaultRouter()
router.register(r'', OrganizationViewSet, basename='organization')

urlpatterns = [
    path('current/', CurrentOrganizationView.as_view(), name='org-current'),
    path('', include(router.urls)),
]
