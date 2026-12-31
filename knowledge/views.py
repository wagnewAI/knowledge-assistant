
import logging

from drf_spectacular.utils import extend_schema
from drf_spectacular.types import OpenApiTypes

from .llm.exceptions import (
    LLMConfigurationError,
    LLMProviderError,
    LLMResponseError,
)
from pathlib import Path

from django.db import transaction
from django.http import FileResponse, Http404
from pypdf import PdfReader

from rest_framework import status, viewsets
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.exceptions import APIException, ValidationError
from rest_framework.parsers import MultiPartParser, FormParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .models import Chunk, Document
from .serializers import (
    AskSerializer,
    AskResponseSerializer,
    DocumentSerializer,
    HealthSerializer,
    ReindexResponseSerializer,
)
from .services import (
    clean_extracted_text,
    embed_texts,
    split_text_with_pages,
)

from .llm.langchain_rag import create_rag_chain
logger = logging.getLogger(__name__)

class DocumentViewSet(viewsets.ModelViewSet):
    serializer_class = DocumentSerializer
    lookup_value_regex = r"\d+"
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
                    (
                        page_number,
                        clean_extracted_text(page.extract_text() or ""),
                    )
                    for page_number, page in enumerate(pdf.pages, start=1)
                ]
            else:
                raw_text = path.read_text(
                    encoding="utf-8-sig",
                    errors="replace",
                )
                pages = [(None, clean_extracted_text(raw_text))]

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

    @extend_schema(
        request=None,
        responses={
            200: ReindexResponseSerializer,
            500: dict,
        },
        description="Rebuild the chunks and embeddings for an uploaded document.",
    )
    @action(detail=True, methods=["post"])
    def reindex(self, request, pk=None):
        document = self.get_object()

        try:
            path = Path(document.file.path)

            if path.suffix.lower() == ".pdf":
                pdf = PdfReader(path)

                pages = [
                    (
                        page_number,
                        clean_extracted_text(page.extract_text() or ""),
                    )
                    for page_number, page in enumerate(pdf.pages, start=1)
                ]
            else:
                raw_text = path.read_text(
                    encoding="utf-8-sig",
                    errors="replace",
                )
                pages = [(None, clean_extracted_text(raw_text))]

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
            logger.exception(
                "Document reindexing failed for document ID %s",
                document.id,
            )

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
                {"detail": document.error_message},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )
        return Response(
            {
                "detail": "Document reindexed successfully.",
                "document": DocumentSerializer(document).data,
            },
            status=status.HTTP_200_OK,
        )
    @extend_schema(
        responses={
            (200, "application/pdf"): OpenApiTypes.BINARY,
            (200, "text/plain"): OpenApiTypes.BINARY,
            (200, "text/markdown"): OpenApiTypes.BINARY,
        },
        description="Preview the uploaded PDF, TXT, or Markdown file.",
    )
    @action(detail=True, methods=["get"])
    def preview(self, request, pk=None):
        document = self.get_object()

        file_path = Path(document.file.name)
        extension = file_path.suffix.lower()

        content_types = {
            ".pdf": "application/pdf",
            ".txt": "text/plain; charset=utf-8",
            ".md": "text/markdown; charset=utf-8",
        }

        content_type = content_types.get(extension)

        if content_type is None:
            raise ValidationError(
                "Preview is not supported for this file type."
            )

        try:
            file = document.file.open("rb")
        except (FileNotFoundError, OSError):
            raise Http404("Document file not found.")

        response = FileResponse(
            file,
            content_type=content_type,
        )

        response["Content-Disposition"] = (
            f'inline; filename="{file_path.name}"'
        )
        response["X-Content-Type-Options"] = "nosniff"

        return response


@extend_schema(
    request=AskSerializer,
    responses={
        200: AskResponseSerializer,
        500: dict,
        502: dict,
        503: dict,
    },
    description="Answer a question using retrieved document evidence.",
)
@api_view(["POST"])
@permission_classes([IsAuthenticated])
def ask(request):
    serializer = AskSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)

    data = serializer.validated_data
    document_ids = data.get("document_ids")

    # Verify that selected documents belong to the current user.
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

    # Generate the answer whether or not document_ids were supplied.
    try:
        # Execute the LangChain RAG pipeline.
        rag_chain = create_rag_chain()

        result = rag_chain.invoke({
            "owner": request.user,
            "question": data["question"],
            "top_k": data["top_k"],
            "document_ids": document_ids,
        })

    except LLMConfigurationError:
        logger.exception("LLM configuration error.")

        return Response(
            {
                "error": "LLM configuration error.",
                "detail": "The AI service is not configured correctly.",
            },
            status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )

    except LLMProviderError:
        logger.exception("LLM provider request failed.")

        return Response(
            {
                "error": "AI provider temporarily unavailable.",
                "detail": "Please try again later.",
            },
            status=status.HTTP_503_SERVICE_UNAVAILABLE,
        )

    except LLMResponseError:
        logger.exception("Invalid LLM response.")

        return Response(
            {
                "error": "Invalid AI provider response.",
                "detail": "The AI service returned an unexpected response.",
            },
            status=status.HTTP_502_BAD_GATEWAY,
        )

    except Exception:
        logger.exception("Unexpected error while answering question.")

        return Response(
            {
                "error": "Unable to answer the question.",
                "detail": "An unexpected server error occurred.",
            },
            status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )

    return Response(
        result,
        status=status.HTTP_200_OK,
    )


@extend_schema(
    responses=HealthSerializer,
    description="Check whether the API is available.",
)
@api_view(["GET"])
@permission_classes([IsAuthenticated])
def health(request):
    return Response({
        "status": "ok",
    })
