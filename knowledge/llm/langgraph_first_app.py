
from typing import TypedDict

from langgraph.graph import StateGraph, START, END


# 1. Define the shared state
class ResearchState(TypedDict):
    question: str
    documents: list[str]
    evidence_status: str
    answer: str


# 2. Define the first node
def retrieve_documents(state: ResearchState):
    print("\nRetrieving documents...")

    return {
        "documents": [
            "Solar irradiance affects PV output.",
            "High temperatures can reduce panel efficiency.",
            "Cloud cover affects solar power generation.",
        ],
        "evidence_status": "sufficient",
    }


# 3. Define the second node
def generate_answer(state: ResearchState):
    print("\nGenerating answer...")

    documents = state["documents"]
    status = state["evidence_status"]

    answer = (
        f"Evidence status: {status}\n"
        + "\n".join(documents)
    )

    return {"answer": answer}


# 4. Build the graph
builder = StateGraph(ResearchState)

builder.add_node("retrieve", retrieve_documents)
builder.add_node("generate", generate_answer)

builder.add_edge(START, "retrieve")
builder.add_edge("retrieve", "generate")
builder.add_edge("generate", END)


# 5. Compile the graph
research_graph = builder.compile()


# 6. Execute the graph
if __name__ == "__main__":

    initial_state = {
        "question": "What factors affect solar PV power generation?",
        "documents": [],
        "evidence_status": "unknown",
        "answer": "",
    }

    result = research_graph.invoke(initial_state)

    print("\nFINAL RESULT:")
    print(result)
