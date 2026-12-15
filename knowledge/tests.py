from django.contrib.auth.models import User
from rest_framework import status
from rest_framework.test import APITestCase

from .models import Document
from django.core.files.uploadedfile import SimpleUploadedFile
from django.urls import reverse


class DocumentTenantIsolationTests(APITestCase):

    def setUp(self):
        self.user_a = User.objects.create_user(
            username="tenant_a",
            email="tenant_a@example.com",
            password="TestPassword123!",
        )

        self.user_b = User.objects.create_user(
            username="tenant_b",
            email="tenant_b@example.com",
            password="TestPassword123!",
        )
    def test_user_cannot_see_another_users_documents(self):
        document = Document.objects.create(
            owner=self.user_a,
            title="User A Private Document",
            file=SimpleUploadedFile(
                "private.txt",
                b"This is private content for User A.",
                content_type="text/plain",
            ),
        )

        self.client.force_authenticate(user=self.user_b)

        response = self.client.get(reverse("document-list"))

        self.assertEqual(response.status_code, status.HTTP_200_OK)

        returned_ids = [item["id"] for item in response.data]

        self.assertNotIn(document.id, returned_ids)

    def test_user_cannot_access_another_users_document_detail(self):
        document = Document.objects.create(
            owner=self.user_a,
            title="User A Private Document",
            file=SimpleUploadedFile(
                "private.txt",
                b"This is private content for User A.",
                content_type="text/plain",
            ),
        )

        self.client.force_authenticate(user=self.user_b)

        response = self.client.get(
            reverse("document-detail", kwargs={"pk": document.id})
        )

        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_user_cannot_delete_another_users_document(self):
        document = Document.objects.create(
            owner=self.user_a,
            title="User A Private Document",
            file=SimpleUploadedFile(
                "private.txt",
                b"This is private content for User A.",
                content_type="text/plain",
            ),
        )

        self.client.force_authenticate(user=self.user_b)

        response = self.client.delete(
            reverse("document-detail", kwargs={"pk": document.id})
        )

        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

        self.assertTrue(
            Document.objects.filter(
                id=document.id,
                owner=self.user_a,
            ).exists()
        )

    def test_user_cannot_preview_another_users_document(self):
        document = Document.objects.create(
            owner=self.user_a,
            title="User A Private Document",
            file=SimpleUploadedFile(
                "private.txt",
                b"This is private content for User A.",
                content_type="text/plain",
            ),
        )

        self.client.force_authenticate(user=self.user_b)

        response = self.client.get(
            reverse("document-preview", kwargs={"pk": document.id})
        )

        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_user_cannot_reindex_another_users_document(self):
        document = Document.objects.create(
            owner=self.user_a,
            title="User A Private Document",
            file=SimpleUploadedFile(
                "private.txt",
                b"This is private content for User A.",
                content_type="text/plain",
            ),
        )

        self.client.force_authenticate(user=self.user_b)

        response = self.client.post(
            reverse("document-reindex", kwargs={"pk": document.id})
        )

        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_user_cannot_ask_using_another_users_document(self):
        document = Document.objects.create(
            owner=self.user_a,
            title="User A Private Document",
            file=SimpleUploadedFile(
                "private.txt",
                b"This is private content for User A.",
                content_type="text/plain",
            ),
        )

        self.client.force_authenticate(user=self.user_b)

        response = self.client.post(
            reverse("ask"),
            {
                "question": "What does this document say?",
                "document_ids": [document.id],
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)