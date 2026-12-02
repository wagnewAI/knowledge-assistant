
from unittest.mock import patch

from django.test import SimpleTestCase

from knowledge.llm.exceptions import (
    LLMConfigurationError,
    LLMProviderError,
)
from knowledge.llm.schemas import ResearchAnswer
from knowledge.llm.service import LLMService


class LLMServiceTests(SimpleTestCase):
    """Tests for the unified LLM service."""

    @patch("knowledge.llm.service.GeminiProvider")
    def test_select_gemini_provider(self, mock_gemini):
        """The service should initialize Gemini when requested."""

        llm = LLMService(provider="gemini")

        self.assertEqual(llm.provider_name, "gemini")
        mock_gemini.assert_called_once()

    @patch("knowledge.llm.service.OpenAIProvider")
    def test_select_openai_provider(self, mock_openai):
        """The service should initialize OpenAI when requested."""

        llm = LLMService(provider="openai")

        self.assertEqual(llm.provider_name, "openai")
        mock_openai.assert_called_once()

    def test_unsupported_provider(self):
        """Unsupported providers should raise a configuration error."""

        with self.assertRaises(LLMConfigurationError):
            LLMService(provider="unsupported")

    @patch("knowledge.llm.service.GeminiProvider")
    def test_generate_text(self, mock_gemini):
        """Text generation should delegate to the selected provider."""

        mock_provider = mock_gemini.return_value
        mock_provider.generate.return_value = "RAG uses external knowledge."

        llm = LLMService(provider="gemini")

        result = llm.generate(
            prompt="Explain RAG.",
            system_instruction="You are a research assistant.",
        )

        self.assertEqual(result, "RAG uses external knowledge.")

        mock_provider.generate.assert_called_once_with(
            prompt="Explain RAG.",
            system_instruction="You are a research assistant.",
        )

    @patch("knowledge.llm.service.GeminiProvider")
    def test_generate_structured(self, mock_gemini):
        """Structured generation should delegate to the provider."""

        expected_result = ResearchAnswer(
            answer="RAG retrieves relevant information before generating.",
            key_points=["Reduces hallucinations", "Uses external knowledge"],
            limitations=["Depends on retrieval quality"],
        )

        mock_provider = mock_gemini.return_value
        mock_provider.generate_structured.return_value = expected_result

        llm = LLMService(provider="gemini")

        result = llm.generate_structured(
            prompt="Explain RAG.",
            response_schema=ResearchAnswer,
            system_instruction="You are a research assistant.",
        )

        self.assertEqual(result, expected_result)
        self.assertIsInstance(result, ResearchAnswer)

        mock_provider.generate_structured.assert_called_once_with(
            prompt="Explain RAG.",
            response_schema=ResearchAnswer,
            system_instruction="You are a research assistant.",
        )

    @patch("knowledge.llm.service.GeminiProvider")
    def test_provider_error_is_propagated(self, mock_gemini):
        """Provider errors should propagate to the caller."""

        mock_provider = mock_gemini.return_value
        mock_provider.generate.side_effect = LLMProviderError(
            "Gemini API request failed."
        )

        llm = LLMService(provider="gemini")

        with self.assertRaises(LLMProviderError):
            llm.generate(prompt="Explain RAG.")
