
from sentence_transformers import CrossEncoder

# Load the cross-encoder model
model = CrossEncoder("cross-encoder/ms-marco-MiniLM-L-6-v2")

question = "How can machine learning help forecast solar power generation?"

documents = [
    """
    Solar photovoltaic systems use machine learning models such as
    Random Forest, XGBoost, and LSTM to forecast solar PV power generation.
    """,
    """
    Solar irradiance, module temperature, weather conditions, and
    system efficiency affect solar electricity generation.
    """,
    """
    Artificial intelligence includes machine learning, deep learning,
    natural language processing, and computer vision.
    """,
]

# Pair the question with each candidate document
pairs = [
    (question, document)
    for document in documents
]

# Calculate relevance scores
scores = model.predict(pairs)

# Display documents in reranked order
ranked_results = sorted(
    zip(scores, documents),
    key=lambda item: item[0],
    reverse=True,
)

for rank, (score, document) in enumerate(ranked_results, start=1):
    print(f"\nRank: {rank}")
    print(f"Relevance score: {float(score):.4f}")
    print(f"Document: {document.strip()}")
