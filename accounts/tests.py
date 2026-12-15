from django.contrib.auth.models import User
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken
from rest_framework_simplejwt.tokens import RefreshToken


class LogoutSecurityTests(APITestCase):
    def setUp(self):
        self.user_a = User.objects.create_user(
            username="logout_user_a",
            password="TestPassword123!",
        )
        self.user_b = User.objects.create_user(
            username="logout_user_b",
            password="TestPassword123!",
        )

        self.logout_url = reverse("logout")

    def test_user_can_logout_with_own_refresh_token(self):
        refresh = RefreshToken.for_user(self.user_a)

        self.client.force_authenticate(user=self.user_a)

        response = self.client.post(
            self.logout_url,
            {"refresh": str(refresh)},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)

        self.assertTrue(
            BlacklistedToken.objects.filter(
                token__jti=refresh["jti"]
            ).exists()
        )

    def test_user_cannot_logout_another_users_session(self):
        refresh = RefreshToken.for_user(self.user_a)

        self.client.force_authenticate(user=self.user_b)

        response = self.client.post(
            self.logout_url,
            {"refresh": str(refresh)},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

        self.assertFalse(
            BlacklistedToken.objects.filter(
                token__jti=refresh["jti"]
            ).exists()
        )

    def test_logout_rejects_invalid_refresh_token(self):
        self.client.force_authenticate(user=self.user_a)

        response = self.client.post(
            self.logout_url,
            {"refresh": "invalid-refresh-token"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)