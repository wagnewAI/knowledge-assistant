
class LLMError(Exception):
    """Base exception for all LLM-related errors."""


class LLMConfigurationError(LLMError):
    """Raised when LLM configuration is missing or invalid."""


class LLMProviderError(LLMError):
    """Raised when an LLM provider request fails."""


class LLMResponseError(LLMError):
    """Raised when an LLM response is invalid or unexpected."""
