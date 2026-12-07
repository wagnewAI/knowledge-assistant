
from .services import retrieve
from .services import retrieve, get_reranker

def evaluate_retrieval(
    owner,
    test_cases,
    top_k=5,
    similarity_threshold=0.60,
    use_reranker=False,
):
    """
    Evaluate document retrieval using expected document IDs.

    Each test case contains:
        question: The question to test.
        expected_document_ids: IDs of relevant documents.

    Metrics:
        Precision@k
        Recall@k
        Reciprocal Rank
        Hit Rate
        Rejection Rate
    """

    results_summary = []

    answerable_tests = 0
    successful_tests = 0

    unanswerable_tests = 0
    correctly_rejected_tests = 0

    precision_scores = []
    recall_scores = []
    reciprocal_ranks = []

    for test_case in test_cases:
        question = test_case["question"]

        expected_ids = set(
            test_case.get("expected_document_ids", [])
        )

        matches = retrieve(
            owner=owner,
            question=question,
            top_k=top_k,
            similarity_threshold=similarity_threshold,
            use_reranker=use_reranker,
        )

        # Preserve ranking order while removing duplicate document IDs.
        ranked_document_ids = list(
            dict.fromkeys(
                chunk.document_id
                for score, chunk in matches
            )
        )

        retrieved_ids = set(ranked_document_ids)

        relevant_ids = expected_ids.intersection(retrieved_ids)

        if expected_ids:
            answerable_tests += 1

            # Hit rate: Did we retrieve at least one expected document?
            hit = bool(relevant_ids)

            if hit:
                successful_tests += 1

            # Precision@k: Relevant retrieved documents / all retrieved documents.
            precision = (
                len(relevant_ids) / min(top_k, len(ranked_document_ids))
                if ranked_document_ids else 0.0
            )

            # Recall@k: Relevant retrieved documents / all expected documents.
            recall = len(relevant_ids) / len(expected_ids)

            # Reciprocal rank: 1 / position of first relevant document.
            reciprocal_rank = 0.0

            for rank, document_id in enumerate(
                ranked_document_ids,
                start=1,
            ):
                if document_id in expected_ids:
                    reciprocal_rank = 1.0 / rank
                    break

            precision_scores.append(precision)
            recall_scores.append(recall)
            reciprocal_ranks.append(reciprocal_rank)

            relevant_found = hit

        else:
            unanswerable_tests += 1

            relevant_found = not retrieved_ids

            if relevant_found:
                correctly_rejected_tests += 1

            precision = None
            recall = None
            reciprocal_rank = None

        results_summary.append({
            "question": question,
            "expected_document_ids": sorted(expected_ids),
            "retrieved_document_ids": ranked_document_ids,
            "retrieved_chunks": len(matches),
            "relevant_documents_found": sorted(relevant_ids),
            "precision_at_k": (
                round(precision, 4)
                if precision is not None else None
            ),
            "recall_at_k": (
                round(recall, 4)
                if recall is not None else None
            ),
            "reciprocal_rank": (
                round(reciprocal_rank, 4)
                if reciprocal_rank is not None else None
            ),
            "relevant_found": relevant_found,
            "scores": [
                round(float(score), 4)
                for score, chunk in matches
            ],
        })

    # Macro averages: each answerable question contributes equally.
    hit_rate = (
        successful_tests / answerable_tests
        if answerable_tests else 0.0
    )

    mean_precision = (
        sum(precision_scores) / len(precision_scores)
        if precision_scores else 0.0
    )

    mean_recall = (
        sum(recall_scores) / len(recall_scores)
        if recall_scores else 0.0
    )

    mrr = (
        sum(reciprocal_ranks) / len(reciprocal_ranks)
        if reciprocal_ranks else 0.0
    )

    rejection_rate = (
        correctly_rejected_tests / unanswerable_tests
        if unanswerable_tests else 0.0
    )

    return {
        "use_reranker": use_reranker,
        "total_tests": len(test_cases),
        "answerable_tests": answerable_tests,
        "successful_tests": successful_tests,
        "hit_rate": round(hit_rate, 4),
        "precision_at_k": round(mean_precision, 4),
        "recall_at_k": round(mean_recall, 4),
        "mrr": round(mrr, 4),
        "unanswerable_tests": unanswerable_tests,
        "correctly_rejected_tests": correctly_rejected_tests,
        "rejection_rate": round(rejection_rate, 4),
        "details": results_summary,
    }

def evaluate_reranker_confidence(
    owner,
    test_cases,
    top_k=5,
):
    """
    Inspect the highest cross-encoder relevance score
    for each evaluation question.
    """

    reranker = get_reranker()
    results = []

    for test_case in test_cases:
        question = test_case["question"]
        expected_ids = test_case.get(
            "expected_document_ids", []
        )

        candidates = retrieve(
            owner=owner,
            question=question,
            top_k=top_k,
            use_reranker=False,
        )

        reranked = reranker.rerank(
            question=question,
            candidates=candidates,
            top_k=top_k,
        )

        best_score = (
            reranked[0][0]
            if reranked else None
        )

        results.append({
            "question": question,
            "answerable": bool(expected_ids),
            "expected_document_ids": expected_ids,
            "best_score": (
                round(float(best_score), 4)
                if best_score is not None else None
            ),
            "best_document_id": (
                reranked[0][1].document_id
                if reranked else None
            ),
        })

    return results