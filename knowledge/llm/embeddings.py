
from django.conf import settings

from google import genai
from google.genai import types

from .exceptions import (
    LLMConfigurationError,
    LLMProviderError,
    LLMResponseError,
)


class GeminiEmbeddingProvider:
    """
    Generates text embeddings using Google's Gemini API.
    """

    def __init__(self):
        api_key = settings.GEMINI_API_KEY

        if not api_key:
            raise LLMConfigurationError(
                "Gemini API key is not configured."
            )

        self.model = settings.GEMINI_EMBEDDING_MODEL

        self.client = genai.Client(
            api_key=api_key,
            http_options=types.HttpOptions(
                timeout=settings.LLM_TIMEOUT * 1000
            ),
        )

    def embed_texts(self, texts: list[str]) -> list[list[float]]:
        """
        Generate one embedding vector for each input text.

        Each text is sent separately to ensure that Gemini
        returns an individual vector for each input.
        """

        if not texts:
            return []

        vectors = []

        try:
            for text in texts:
                response = self.client.models.embed_content(
                    model=self.model,
                    contents=text,
                    config=types.EmbedContentConfig(
                        output_dimensionality=768,
                    ),
                )

                if not response.embeddings:
                    raise LLMResponseError(
                        "Gemini returned no embeddings."
                    )

                vector = response.embeddings[0].values

                if not vector:
                    raise LLMResponseError(
                        "Gemini returned an empty embedding."
                    )

                vectors.append(vector)

            return vectors

        except LLMResponseError:
            raise

        except Exception as exc:
            raise LLMProviderError(
                f"Gemini embedding generation failed: {exc}"
            ) from exc
