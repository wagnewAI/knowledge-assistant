
from pathlib import Path

from django.db import transaction

from pypdf import PdfReader

from rest_framework import status, viewsets
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.exceptions import APIException, ValidationError
from rest_framework.parsers import MultiPartParser, FormParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .models import Chunk, Document
from .serializers import AskSerializer, DocumentSerializer
# from .services import answer_question, embed_texts, split_text
from .services import (
    answer_question,
    embed_texts,
    split_text_with_pages,
)


class DocumentViewSet(viewsets.ModelViewSet):
    serializer_class = DocumentSerializer
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser]

    http_method_names = [
        "get",
        "post",
        "delete",
        "head",
        "options",
    ]

    def get_queryset(self):
        return Document.objects.filter(owner=self.request.user)

    def perform_create(self, serializer):
        document = serializer.save(owner=self.request.user)

        try:
            path = Path(document.file.path)

            # Preserve page numbers for PDF documents.
            if path.suffix.lower() == ".pdf":
                pdf = PdfReader(path)

                pages = [
                    (page_number, page.extract_text() or "")
                    for page_number, page in enumerate(pdf.pages, start=1)
                ]
            else:
                raw_text = path.read_text(
                    encoding="utf-8",
                    errors="replace",
                )
                pages = [(None, raw_text)]

            # Split text while retaining page metadata.
            chunks = split_text_with_pages(pages)

            if not chunks:
                raise ValueError(
                    "No readable text was found in the file."
                )

            texts = [chunk["text"] for chunk in chunks]
            vectors = embed_texts(texts)

            if len(vectors) != len(chunks):
                raise ValueError(
                    "Embedding count does not match chunk count."
                )

            with transaction.atomic():
                Chunk.objects.bulk_create([
                    Chunk(
                        document=document,
                        ordinal=index,
                        text=chunk["text"],
                        page_number=chunk["page_number"],
                        embedding=vector,
                    )
                    for index, (chunk, vector) in enumerate(
                        zip(chunks, vectors),
                        start=1,
                    )
                ])

                document.status = Document.Status.READY
                document.error_message = ""

                document.save(
                    update_fields=[
                        "status",
                        "error_message",
                        "updated_at",
                    ]
                )

        except Exception:
            document.status = Document.Status.FAILED
            document.error_message = (
                "Document processing failed. "
                "Check the server logs for details."
            )

            document.save(
                update_fields=[
                    "status",
                    "error_message",
                    "updated_at",
                ]
            )

    @action(detail=True, methods=["post"])
    def reindex(self, request, pk=None):
        document = self.get_object()

        try:
            path = Path(document.file.path)

            if path.suffix.lower() == ".pdf":
                pdf = PdfReader(path)

                pages = [
                    (page_number, page.extract_text() or "")
                    for page_number, page in enumerate(pdf.pages, start=1)
                ]
            else:
                raw_text = path.read_text(
                    encoding="utf-8",
                    errors="replace",
                )
                pages = [(None, raw_text)]

            chunks = split_text_with_pages(pages)

            if not chunks:
                raise ValueError(
                    "No readable text was found in the file."
                )

            texts = [chunk["text"] for chunk in chunks]
            vectors = embed_texts(texts)

            if len(vectors) != len(chunks):
                raise ValueError(
                    "Embedding count does not match chunk count."
                )

            with transaction.atomic():
                Chunk.objects.filter(document=document).delete()

                Chunk.objects.bulk_create([
                    Chunk(
                        document=document,
                        ordinal=index,
                        text=chunk["text"],
                        page_number=chunk["page_number"],
                        embedding=vector,
                    )
                    for index, (chunk, vector) in enumerate(
                        zip(chunks, vectors),
                        start=1,
                    )
                ])

                document.status = Document.Status.READY
                document.error_message = ""

                document.save(
                    update_fields=[
                        "status",
                        "error_message",
                        "updated_at",
                    ]
                )

        except Exception:
            document.status = Document.Status.FAILED
            document.error_message = (
                "Document reindexing failed. "
                "Check the server logs for details."
            )

            document.save(
                update_fields=[
                    "status",
                    "error_message",
                    "updated_at",
                ]
            )

        return Response(
            DocumentSerializer(document).data,
            status=status.HTTP_200_OK,
        )


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def ask(request):
    serializer = AskSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)

    data = serializer.validated_data
    document_ids = data.get("document_ids")

    if document_ids is not None:
        owned_ids = set(
            Document.objects.filter(
                owner=request.user,
                id__in=document_ids,
            ).values_list("id", flat=True)
        )

        if owned_ids != set(document_ids):
            raise ValidationError({
                "document_ids": (
                    "One or more documents are unavailable."
                )
            })

    try:
        result = answer_question(
            request.user,
            data["question"],
            data["top_k"],
            document_ids,
        )

    except Exception as exc:
        raise APIException(
            "Unable to answer the question. "
            "Check the server configuration and logs."
        ) from exc

    return Response(
        result,
        status=status.HTTP_200_OK,
    )


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def health(request):
    return Response({
        "status": "ok",
    })
