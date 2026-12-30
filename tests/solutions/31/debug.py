def hybrid_search(bm25, dense, allowed, top_k=3, k=60):
    scores = {}
    for ranking in (bm25, dense):
        ranking = [doc for doc in ranking if doc in allowed]
        for rank, doc in enumerate(ranking, start=1):
            scores[doc] = scores.get(doc, 0) + 1 / (k + rank)
    order = sorted(scores, key=scores.get, reverse=True)
    return order[:top_k]
