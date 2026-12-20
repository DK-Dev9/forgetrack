from rest_framework import generics, viewsets, permissions, status
from rest_framework.decorators import action
from rest_framework.response import Response
from .models import Organization
from .serializers import OrganizationSerializer
from apps.users.permissions import IsAdminUserRole


class CurrentOrganizationView(generics.RetrieveUpdateAPIView):
    serializer_class = OrganizationSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_permissions(self):
        if self.request.method in permissions.SAFE_METHODS:
            return [permissions.IsAuthenticated()]
        return [IsAdminUserRole()]

    def get_object(self):
        return self.request.user.organization


class OrganizationViewSet(viewsets.ModelViewSet):
    serializer_class = OrganizationSerializer
    permission_classes = [IsAdminUserRole]

    def get_queryset(self):
        user = self.request.user
        if user.is_superuser:
            return Organization.objects.all().order_by('name')
        if not user.organization_id:
            return Organization.objects.none()
        return Organization.objects.filter(tenant_id=user.organization.tenant_id).order_by('name')

    def perform_create(self, serializer):
        serializer.save(tenant_id=self.request.user.organization.tenant_id)

    def destroy(self, request, *args, **kwargs):
        org = self.get_object()
        if str(org.id) == str(request.user.organization_id):
            return Response(
                {'detail': 'Cannot delete the currently active organization. Switch to another company first.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if org.users.exists():
            return Response(
                {'detail': 'Cannot delete an organization that still has users assigned.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        org.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=True, methods=['post'])
    def switch(self, request, pk=None):
        org = self.get_object()
        if not org.is_active:
            return Response(
                {'detail': 'Cannot switch to an inactive/archived organization.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        request.user.organization = org
        request.user.save(update_fields=['organization', 'updated_at'])
        return Response(self.get_serializer(org).data)
