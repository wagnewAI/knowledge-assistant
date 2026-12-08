
from pydantic import BaseModel, ConfigDict, Field

from typing import Literal

class ResearchAnswer(BaseModel):
    """
    Defines the expected structure of an AI research answer.
    """

    model_config = ConfigDict(extra="forbid")

    answer: str = Field(
        description="A clear and detailed answer to the user's question."
    )

    key_points: list[str] = Field(
        default_factory=list,
        description="The main points extracted from the answer."
    )

    limitations: list[str] = Field(
        default_factory=list,
        description="Limitations, uncertainties, or missing information."
    )

class EvidenceAssessment(BaseModel):
    """
    Determines how much of a user's question is supported
    by retrieved document evidence.
    """

    model_config = ConfigDict(extra="forbid")

    status: Literal[
        "sufficient",
        "partial",
        "insufficient",
    ] = Field(
        description=(
            "Evidence coverage status. Use sufficient when all "
            "requested parts are supported, partial when some "
            "parts are supported and others are missing, and "
            "insufficient when no meaningful requested part "
            "is supported."
        )
    )

    supported_points: list[str] = Field(
        default_factory=list,
        description=(
            "Specific requested information points that are "
            "directly supported by the retrieved document evidence."
        )
    )

    missing_information: list[str] = Field(
        default_factory=list,
        description=(
            "Specific requested information points that are "
            "not supported by the retrieved document evidence."
        )
    )

    reason: str = Field(
        description=(
            "A concise explanation of the evidence coverage decision."
        )
    )
