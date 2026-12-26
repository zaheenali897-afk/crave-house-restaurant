import re

from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from .models import Address, CustomerProfile, User


def clean_phone(value):
    value = (value or "").strip()
    if value and not (re.fullmatch(r"[+\d][\d\s().-]+", value) and 7 <= len(re.sub(r"\D", "", value)) <= 15):
        raise serializers.ValidationError("Enter a phone number we can call.")
    return value


def check_password(password, user=None):
    try:
        validate_password(password, user)
    except DjangoValidationError as exc:
        raise serializers.ValidationError(" ".join(exc.messages)) from exc
    return password


class UserSerializer(serializers.ModelSerializer):
    phone = serializers.CharField(source="profile.phone", default="", read_only=True)
    marketing_opt_in = serializers.BooleanField(source="profile.marketing_opt_in", default=False, read_only=True)

    class Meta:
        model = User
        fields = ["id", "email", "name", "role", "phone", "marketing_opt_in"]
        read_only_fields = fields


class SignupSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=120)
    email = serializers.EmailField()
    phone = serializers.CharField(max_length=40, required=False, allow_blank=True, validators=[])
    password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate_email(self, value):
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("There is already an account with this email. Sign in instead.")
        return value.lower()

    def validate_phone(self, value):
        return clean_phone(value)

    def validate(self, data):
        try:
            check_password(data["password"], User(email=data["email"], name=data["name"]))
        except serializers.ValidationError as exc:
            raise serializers.ValidationError({"password": exc.detail}) from exc
        return data

    def create(self, data):
        user = User.objects.create_user(data["email"], data["password"], name=data["name"])
        CustomerProfile.objects.create(user=user, phone=data.get("phone", ""))
        return user


class ProfileSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=120)
    phone = serializers.CharField(max_length=40, required=False, allow_blank=True)
    marketing_opt_in = serializers.BooleanField(required=False)

    def validate_phone(self, value):
        return clean_phone(value)

    def update(self, user, data):
        user.name = data["name"]
        user.save(update_fields=["name", "updated_at"])
        profile, _ = CustomerProfile.objects.get_or_create(user=user)
        profile.phone = data.get("phone", profile.phone)
        profile.marketing_opt_in = data.get("marketing_opt_in", profile.marketing_opt_in)
        profile.save()
        return user


class AddressSerializer(serializers.ModelSerializer):
    class Meta:
        model = Address
        fields = ["id", "label", "line", "city", "instructions", "is_default"]
