
from sentence_transformers import CrossEncoder


class Reranker:
    """
    Rerank retrieved document chunks using a cross-encoder.
    """

    MODEL_NAME = "cross-encoder/ms-marco-MiniLM-L-6-v2"

    def __init__(self):
        self.model = CrossEncoder(self.MODEL_NAME)

    def rerank(self, question, candidates, top_k=5):
        """
        Args:
            question: User's question.
            candidates: List of (similarity_score, chunk) tuples.
            top_k: Number of final chunks to return.

        Returns:
            List of (reranking_score, chunk) tuples.
        """

        if not candidates:
            return []

        pairs = [
            (question, chunk.text)
            for similarity_score, chunk in candidates
        ]

        scores = self.model.predict(pairs)

        ranked_results = [
            (float(score), chunk)
            for score, (_, chunk) in zip(scores, candidates)
        ]

        ranked_results.sort(
            key=lambda item: item[0],
            reverse=True,
        )

        return ranked_results[:top_k]
