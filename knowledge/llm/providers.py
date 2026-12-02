
from typing import Type

from django.conf import settings

from openai import OpenAI
from google import genai
from google.genai import types

from pydantic import BaseModel, ValidationError

from .exceptions import (
    LLMConfigurationError,
    LLMProviderError,
    LLMResponseError,
)


def convert_to_gemini_schema(
    response_schema: Type[BaseModel],
) -> dict:
    """
    Convert a Pydantic JSON Schema into a format
    accepted by Gemini's structured output API.

    The original Pydantic schema is not modified.
    """

    schema = response_schema.model_json_schema()

    def clean_schema(value):
        if isinstance(value, dict):
            value.pop("additionalProperties", None)

            for child in value.values():
                clean_schema(child)

        elif isinstance(value, list):
            for item in value:
                clean_schema(item)

    clean_schema(schema)

    return schema


class OpenAIProvider:
    """Handles text and structured generation using OpenAI."""

    def __init__(self):
        api_key = settings.OPENAI_API_KEY

        if not api_key:
            raise LLMConfigurationError(
                "OpenAI API key is not configured."
            )

        self.model = settings.OPENAI_CHAT_MODEL

        self.client = OpenAI(
            api_key=api_key,
            timeout=settings.LLM_TIMEOUT,
        )

    def generate(
        self,
        prompt: str,
        system_instruction: str = "",
    ) -> str:
        """Generate an ordinary text response."""

        try:
            response = self.client.responses.create(
                model=self.model,
                instructions=system_instruction or None,
                input=prompt,
                max_output_tokens=settings.LLM_MAX_OUTPUT_TOKENS,
            )

            if not response.output_text:
                raise LLMResponseError(
                    "OpenAI returned an empty response."
                )

            return response.output_text

        except LLMResponseError:
            raise

        except Exception as exc:
            raise LLMProviderError(
                f"OpenAI generation failed: {exc}"
            ) from exc

    def generate_structured(
        self,
        prompt: str,
        response_schema: Type[BaseModel],
        system_instruction: str = "",
    ) -> BaseModel:
        """Generate a response matching a Pydantic schema."""

        try:
            response = self.client.responses.parse(
                model=self.model,
                instructions=system_instruction or None,
                input=prompt,
                text_format=response_schema,
                max_output_tokens=settings.LLM_MAX_OUTPUT_TOKENS,
            )

            parsed = response.output_parsed

            if parsed is None:
                raise LLMResponseError(
                    "OpenAI did not return a valid structured response."
                )

            return parsed

        except LLMResponseError:
            raise

        except ValidationError as exc:
            raise LLMResponseError(
                f"OpenAI response validation failed: {exc}"
            ) from exc

        except Exception as exc:
            raise LLMProviderError(
                f"OpenAI structured generation failed: {exc}"
            ) from exc


class GeminiProvider:
    """Handles text and structured generation using Google Gemini."""

    def __init__(self):
        api_key = settings.GEMINI_API_KEY

        if not api_key:
            raise LLMConfigurationError(
                "Gemini API key is not configured."
            )

        self.model = settings.GEMINI_MODEL

        self.client = genai.Client(
            api_key=api_key,
            http_options=types.HttpOptions(
                timeout=settings.LLM_TIMEOUT * 1000
            ),
        )

    def generate(
        self,
        prompt: str,
        system_instruction: str = "",
    ) -> str:
        """Generate an ordinary text response."""

        try:
            response = self.client.models.generate_content(
                model=self.model,
                contents=prompt,
                config=types.GenerateContentConfig(
                    system_instruction=system_instruction or None,
                    max_output_tokens=settings.LLM_MAX_OUTPUT_TOKENS,
                ),
            )

            if not response.text:
                raise LLMResponseError(
                    "Gemini returned an empty response."
                )

            return response.text

        except LLMResponseError:
            raise

        except Exception as exc:
            raise LLMProviderError(
                f"Gemini generation failed: {exc}"
            ) from exc

    def generate_structured(
        self,
        prompt: str,
        response_schema: Type[BaseModel],
        system_instruction: str = "",
    ) -> BaseModel:
        """Generate a response matching a Pydantic schema."""

        try:
            gemini_schema = convert_to_gemini_schema(
                response_schema
            )

            response = self.client.models.generate_content(
                model=self.model,
                contents=prompt,
                config=types.GenerateContentConfig(
                    system_instruction=system_instruction or None,
                    max_output_tokens=settings.LLM_MAX_OUTPUT_TOKENS,
                    response_mime_type="application/json",
                    response_schema=gemini_schema,
                ),
            )

            parsed = response.parsed

            if isinstance(parsed, response_schema):
                return parsed

            if parsed is not None:
                return response_schema.model_validate(parsed)

            if response.text:
                return response_schema.model_validate_json(
                    response.text
                )

            raise LLMResponseError(
                "Gemini did not return a valid structured response."
            )

        except LLMResponseError:
            raise

        except ValidationError as exc:
            raise LLMResponseError(
                f"Gemini response validation failed: {exc}"
            ) from exc

        except Exception as exc:
            raise LLMProviderError(
                f"Gemini structured generation failed: {exc}"
            ) from exc
