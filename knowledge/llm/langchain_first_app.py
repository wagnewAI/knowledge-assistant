
from django.conf import settings

from langchain_core.prompts import PromptTemplate
from langchain_core.runnables import RunnableLambda

from .service import LLMService


def generate_research_answer(prompt_value) -> str:
    """
    Generate an answer using the existing LLMService.

    LangChain passes a StringPromptValue from PromptTemplate.
    Convert it to a regular Python string before calling LLMService.
    """

    prompt_text = prompt_value.to_string()

    llm = LLMService()

    return llm.generate(
        prompt=prompt_text,
        system_instruction=(
            "You are ResearchAI, an AI research assistant. "
            "Provide clear, accurate, and well-structured explanations."
        ),
    )


def create_research_chain():
    """
    Build a LangChain LCEL chain.

    PromptTemplate -> RunnableLambda
    """

    prompt = PromptTemplate.from_template(
        """
        You are helping a user understand an AI concept.

        Topic: {topic}

        Explain the topic using:
        1. A simple definition.
        2. How it works.
        3. A practical Python example.
        4. Its applications in AI development.
        """
    )

    llm_runnable = RunnableLambda(
        generate_research_answer
    )

    research_chain = prompt | llm_runnable

    return research_chain


def main():
    print("=" * 60)
    print("RESEARCHAI - FIRST LANGCHAIN APPLICATION")
    print("=" * 60)

    print("LLM provider:", settings.LLM_DEFAULT_PROVIDER)

    research_chain = create_research_chain()

    topic = "Retrieval-Augmented Generation (RAG)"

    print("\nTopic:", topic)
    print("\nGenerating answer...\n")

    result = research_chain.invoke({
        "topic": topic
    })

    print("=" * 60)
    print("RESEARCHAI ANSWER")
    print("=" * 60)
    print(result)


if __name__ == "__main__":
    import django
    import os

    os.environ.setdefault(
        "DJANGO_SETTINGS_MODULE",
        "config.settings"
    )

    django.setup()

    main()
