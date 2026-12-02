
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
