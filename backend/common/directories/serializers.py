from rest_framework import serializers


class DirectoryInput(serializers.Serializer):
    expected_company_id = serializers.UUIDField()
    version = serializers.IntegerField(min_value=0, required=False)
    code = serializers.RegexField(r"^[A-Za-z0-9][A-Za-z0-9 ./_-]*$", max_length=40)
    name = serializers.CharField(max_length=160)
    is_active = serializers.BooleanField()

    def validate_code(self, value):
        return value.upper()

    def validate(self, attrs):
        unknown = set(self.initial_data) - set(self.fields)
        if unknown:
            raise serializers.ValidationError(
                {"non_field_errors": ["Unrecognized fields are not accepted."]}
            )
        updating = self.context.get("updating", False)
        if updating and "version" not in attrs:
            raise serializers.ValidationError({"version": ["This field is required."]})
        if not updating and "version" in attrs:
            raise serializers.ValidationError(
                {"version": ["Omit version when creating."]}
            )
        return attrs


class DirectoryQuery(serializers.Serializer):
    search = serializers.CharField(max_length=160, required=False, allow_blank=True)
    status = serializers.ChoiceField(
        choices=["active", "archived", "all"], default="active"
    )
