import logging
from functools import lru_cache
from typing import Any, Literal, TypeAlias, TypedDict

from langgraph.graph import END, START, StateGraph

from ..models import Chunk
from .langchain_rag import (
    abstain_stage,
    evidence_stage,
    generation_stage,
    retrieval_stage,
)
from .schemas import EvidenceAssessment

logger = logging.getLogger(__name__)

RetrievalMatch: TypeAlias = tuple[float, Chunk]

class SourceReference(TypedDict):
    document_id: int
    title: str
    chunk: int
    page_number: int | None
    score: float
    text: str

# 1. Define the shared graph state
class ResearchState(TypedDict, total=False):
    # Input fields
    owner: Any
    question: str
    top_k: int
    document_ids: list[int] | None
    similarity_threshold: float
    use_reranker: bool

    # Internal processing fields
    matches: list[RetrievalMatch]
    assessment: EvidenceAssessment

    # Final response fields
    answer: str
    sources: list[SourceReference]
    evidence_status: Literal[
        "sufficient",
        "partial",
        "insufficient",
    ]
    supported_points: list[str]
    missing_information: list[str]


# 2. Retrieval node
def retrieve_node(state: ResearchState) -> dict:
    """Retrieve relevant document chunks."""

    logger.info("LangGraph: Retrieving documents...")

    return retrieval_stage(dict(state))


# 3. Evidence assessment node
def assess_evidence_node(state: ResearchState) -> dict:
    """Evaluate whether retrieved evidence supports the question."""

    logger.info("LangGraph: Assessing evidence...")

    return evidence_stage(dict(state))


# 4. Conditional routing function
def route_by_evidence(state: ResearchState) -> str:
    """Choose the next node based on evidence sufficiency."""

    status = state["assessment"].status

    if status == "insufficient":
        return "abstain"

    return "generate"


# 5. Answer generation node
def generate_node(state: ResearchState) -> dict:
    """Generate an evidence-grounded answer."""

    logger.info("LangGraph: Generating answer...")

    return generation_stage(dict(state))


# 6. Abstention node
def abstain_node(state: ResearchState) -> dict:
    """Return a safe response when evidence is insufficient."""

    logger.info("LangGraph: Insufficient evidence. Abstaining...")

    return abstain_stage(dict(state))


# 7. Build the graph
@lru_cache(maxsize=1)
def create_rag_graph():

    builder = StateGraph(ResearchState)

    builder.add_node("retrieve", retrieve_node)
    builder.add_node("assess", assess_evidence_node)
    builder.add_node("generate", generate_node)
    builder.add_node("abstain", abstain_node)

    # Sequential edges
    builder.add_edge(START, "retrieve")
    builder.add_edge("retrieve", "assess")

    # Conditional routing
    builder.add_conditional_edges(
        "assess",
        route_by_evidence,
        {
            "generate": "generate",
            "abstain": "abstain",
        },
    )

    # Endpoints
    builder.add_edge("generate", END)
    builder.add_edge("abstain", END)

    return builder.compile()


# 8. Execute graph and return the API response
def run_langgraph_rag(inputs: dict) -> dict:

    graph = create_rag_graph()

    result = graph.invoke(inputs)

    # Preserve the existing API response structure.
    return {
        "answer": result["answer"],
        "sources": result["sources"],
        "evidence_status": result["evidence_status"],
        "supported_points": result["supported_points"],
        "missing_information": result["missing_information"],
    }
