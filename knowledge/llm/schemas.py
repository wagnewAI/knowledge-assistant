
from pydantic import BaseModel, ConfigDict, Field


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
    Determines whether retrieved document evidence is sufficient
    to answer a user's question.
    """

    model_config = ConfigDict(extra="forbid")

    is_sufficient: bool = Field(
        description=(
            "True only when the retrieved evidence directly supports "
            "a reliable answer to the user's question."
        )
    )

    supported_points: list[str] = Field(
        default_factory=list,
        description=(
            "Facts from the retrieved evidence that directly support "
            "an answer to the question."
        )
    )

    missing_information: list[str] = Field(
        default_factory=list,
        description=(
            "Important information requested by the user but absent "
            "from the retrieved evidence."
        )
    )

    reason: str = Field(
        description=(
            "A concise explanation of why the evidence is sufficient "
            "or insufficient."
        )
    )
