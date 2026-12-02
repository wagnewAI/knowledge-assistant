from typing import Type

from django.conf import settings
from pydantic import BaseModel

from .exceptions import LLMConfigurationError
from .providers import OpenAIProvider, GeminiProvider


class LLMService:
    """
    Unified interface for interacting with different LLM providers.

    The provider is selected using LLM_DEFAULT_PROVIDER
    in Django settings.
    """

    def __init__(self, provider: str | None = None):
        self.provider_name = (
            provider or settings.LLM_DEFAULT_PROVIDER
        ).lower().strip()

        if self.provider_name == "openai":
            self.provider = OpenAIProvider()

        elif self.provider_name == "gemini":
            self.provider = GeminiProvider()

        else:
            raise LLMConfigurationError(
                f"Unsupported LLM provider: {self.provider_name}. "
                "Supported providers are: openai, gemini."
            )

    def generate(
        self,
        prompt: str,
        system_instruction: str = "",
    ) -> str:
        """
        Generate an ordinary text response.
        """

        return self.provider.generate(
            prompt=prompt,
            system_instruction=system_instruction,
        )

    def generate_structured(
        self,
        prompt: str,
        response_schema: Type[BaseModel],
        system_instruction: str = "",
    ) -> BaseModel:
        """
        Generate a response matching a Pydantic schema.
        """

        return self.provider.generate_structured(
            prompt=prompt,
            response_schema=response_schema,
            system_instruction=system_instruction,
        )
