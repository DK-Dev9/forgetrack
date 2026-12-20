from rest_framework import serializers
from django.contrib.auth import authenticate
from .models import User, UserRole
from apps.organizations.models import Organization

class OrganizationSummarySerializer(serializers.ModelSerializer):
    class Meta:
        model = Organization
        fields = ['id', 'name', 'slug', 'is_active']


class UserSummarySerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ['id', 'email', 'full_name', 'role']


class UserDetailSerializer(serializers.ModelSerializer):
    organization = OrganizationSummarySerializer(read_only=True)
    assigned_orders_count = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            'id',
            'email',
            'full_name',
            'role',
            'employee_code',
            'department',
            'phone_number',
            'is_active',
            'organization',
            'assigned_orders_count',
            'last_login',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'last_login', 'created_at', 'updated_at', 'organization']

    def get_assigned_orders_count(self, obj) -> int:
        return obj.production_assignments.filter(is_active=True).count()


class UserCreateSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, required=False, allow_blank=True)

    class Meta:
        model = User
        fields = [
            'id',
            'email',
            'full_name',
            'role',
            'employee_code',
            'department',
            'phone_number',
            'is_active',
            'password',
        ]

    def validate_email(self, value):
        org = self.context['request'].user.organization
        if User.objects.filter(email=value).exists():
            raise serializers.ValidationError("A user with this email address already exists.")
        return value.lower()

    def create(self, validated_data):
        password = validated_data.pop('password', None)
        request_user = self.context['request'].user
        user = User(
            organization=request_user.organization,
            **validated_data
        )
        if password:
            user.set_password(password)
        else:
            # Default dev password for convenience if not provided
            user.set_password("ForgeTrackDemo123!")
        user.save()
        return user


class UserUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = [
            'full_name',
            'role',
            'employee_code',
            'department',
            'phone_number',
            'is_active',
        ]


class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True)

    def validate(self, attrs):
        email = attrs.get('email', '').lower()
        password = attrs.get('password')

        user = authenticate(
            request=self.context.get('request'),
            username=email,
            password=password
        )

        if not user:
            try:
                inactive_user = User.objects.get(email=email)
                if not inactive_user.is_active and inactive_user.check_password(password):
                    raise serializers.ValidationError("This user account has been deactivated.")
            except User.DoesNotExist:
                pass
            raise serializers.ValidationError("Invalid email or password.")

        attrs['user'] = user
        return attrs


class RegisterSerializer(serializers.Serializer):
    full_name = serializers.CharField(max_length=150)
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, min_length=8)
    company_name = serializers.CharField(max_length=255)
    phone = serializers.CharField(max_length=40, required=False, allow_blank=True, default='')
    currency = serializers.CharField(max_length=10, required=False, default='INR')

    def validate_email(self, value):
        email = value.strip().lower()
        if User.objects.filter(email__iexact=email).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return email

    def create(self, validated_data):
        from django.db import transaction
        from apps.inventory.models import Warehouse, UnitOfMeasure

        with transaction.atomic():
            org = Organization.objects.create(
                name=validated_data['company_name'].strip(),
                email=validated_data['email'],
                phone=validated_data.get('phone', '').strip(),
                currency=validated_data.get('currency', 'INR') or 'INR',
                is_active=True,
            )
            user = User.objects.create_user(
                email=validated_data['email'],
                password=validated_data['password'],
                full_name=validated_data['full_name'].strip(),
                role=UserRole.ADMIN,
                organization=org,
                phone_number=validated_data.get('phone', '').strip(),
                is_active=True,
            )
            # Seed starter warehouse & basic units of measure so the new company can work immediately
            Warehouse.objects.create(
                organization=org,
                code='WH-MAIN',
                name='Main Warehouse',
                is_active=True,
            )
            for code, name in [('pcs', 'Pieces'), ('kg', 'Kilograms'), ('m', 'Meters'), ('ltr', 'Liters')]:
                UnitOfMeasure.objects.create(organization=org, code=code, name=name)
        return user
