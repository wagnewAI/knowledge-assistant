from rest_framework import serializers

from .models import Document


class DocumentSerializer(serializers.ModelSerializer):
    file_name = serializers.SerializerMethodField()
    file_type = serializers.SerializerMethodField()
    chunk_count = serializers.IntegerField(
        source="chunks.count",
        read_only=True,
    )
    title = serializers.CharField(
        required=True,
        max_length=255,
    )

    file = serializers.FileField(
        required=True,
        write_only=False,
    )
    class Meta:
        model = Document
        fields = [
            "id",
            "title",
            "file",
            "file_name",
            "file_type",
            "status",
            "error_message",
            "chunk_count",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "status",
            "error_message",
            "file_name",
            "file_type",
            "chunk_count",
            "created_at",
            "updated_at",
        ]

    def get_file_name(self, obj) -> str:
        return obj.file.name.split("/")[-1]

    def get_file_type(self, obj) -> str:
        return obj.file.name.rsplit(".", 1)[-1].lower()

    # def get_chunk_count(self, obj):
    #     return obj.chunks.count()

    def validate_file(self, value):
        if not value.name.lower().endswith((".txt", ".md", ".pdf")):
            raise serializers.ValidationError(
                "Upload a .txt, .md, or .pdf file."
            )

        if value.size > 10 * 1024 * 1024:
            raise serializers.ValidationError(
                "File size must be 10 MB or less."
            )

        return value


class AskSerializer(serializers.Serializer):
    question = serializers.CharField(max_length=4000)
    document_ids = serializers.ListField(
        child=serializers.IntegerField(min_value=1), required=False, allow_empty=False
    )
    top_k = serializers.IntegerField(min_value=1, max_value=10, default=5)

class HealthSerializer(serializers.Serializer):
    status = serializers.CharField()

class ResearchAnswerSerializer(serializers.Serializer):
    answer = serializers.CharField()
    key_points = serializers.ListField(
        child=serializers.CharField(),
        required=False,
    )
    limitations = serializers.ListField(
        child=serializers.CharField(),
        required=False,
    )

class SourceSerializer(serializers.Serializer):
    document_id = serializers.IntegerField()
    title = serializers.CharField()
    chunk = serializers.IntegerField()
    page_number = serializers.IntegerField(
        allow_null=True,
    )
    score = serializers.FloatField()
    text = serializers.CharField()


class AskResponseSerializer(serializers.Serializer):
    answer = serializers.CharField()

    sources = SourceSerializer(many=True)

    evidence_status = serializers.ChoiceField(
        choices=[
            "sufficient",
            "partial",
            "insufficient",
        ]
    )

    supported_points = serializers.ListField(
        child=serializers.CharField(),
    )

    missing_information = serializers.ListField(
        child=serializers.CharField(),
    )

class ReindexResponseSerializer(serializers.Serializer):
    detail = serializers.CharField()
    document = DocumentSerializer()