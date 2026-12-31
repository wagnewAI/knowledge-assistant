
from typing import TypedDict

from langgraph.graph import StateGraph, START, END


# 1. Define shared state
class ResearchState(TypedDict):
    question: str
    documents: list[str]
    evidence_status: str
    answer: str


# 2. Retrieve documents
def retrieve_documents(state: ResearchState):

    print("\nRetrieving documents...")

    question = state["question"]

    if "factors" in question.lower():
        documents = [
            "Solar irradiance affects PV output.",
            "High temperatures can reduce panel efficiency.",
            "Cloud cover affects solar power generation.",
        ]
        status = "sufficient"

    else:
        documents = [
            "Ethiopia has significant solar energy potential."
        ]
        status = "insufficient"

    return {
        "documents": documents,
        "evidence_status": status,
    }


# 3. Generate an answer
def generate_answer(state: ResearchState):

    print("\nGenerating answer...")

    documents = state["documents"]

    answer = (
        "Based on the retrieved evidence:\n"
        + "\n".join(documents)
    )

    return {"answer": answer}


# 4. Abstain when evidence is insufficient
def abstain(state: ResearchState):

    print("\nInsufficient evidence. Abstaining...")

    return {
        "answer": (
            "I could not find sufficient evidence "
            "in the available documents."
        )
    }


# 5. Conditional routing function
def route_by_evidence(state: ResearchState):

    if state["evidence_status"] == "sufficient":
        return "generate"

    return "abstain"


# 6. Build graph
builder = StateGraph(ResearchState)

builder.add_node("retrieve", retrieve_documents)
builder.add_node("generate", generate_answer)
builder.add_node("abstain", abstain)

builder.add_edge(START, "retrieve")

builder.add_conditional_edges(
    "retrieve",
    route_by_evidence,
    {
        "generate": "generate",
        "abstain": "abstain",
    },
)

builder.add_edge("generate", END)
builder.add_edge("abstain", END)


# 7. Compile graph
research_graph = builder.compile()


# 8. Test graph
if __name__ == "__main__":

    questions = [
        "What factors affect solar PV power generation?",
        "What was Ethiopia's exact solar PV capacity in 2026?",
    ]

    for question in questions:

        print("\n" + "=" * 60)
        print("QUESTION:", question)

        initial_state = {
            "question": question,
            "documents": [],
            "evidence_status": "unknown",
            "answer": "",
        }

        result = research_graph.invoke(initial_state)

        print("\nFINAL ANSWER:")
        print(result["answer"])

        print("\nEVIDENCE STATUS:")
        print(result["evidence_status"])
