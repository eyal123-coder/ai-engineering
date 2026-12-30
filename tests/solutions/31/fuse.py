def normalize(scores):
    if not scores:
        return {}
    low, high = min(scores.values()), max(scores.values())
    if low == high:
        return {doc: 1.0 for doc in scores}
    return {doc: (score - low) / (high - low) for doc, score in scores.items()}


def fuse_scores(bm25, dense, alpha=0.5):
    bm25, dense = normalize(bm25), normalize(dense)
    fused = {doc: alpha * dense.get(doc, 0) + (1 - alpha) * bm25.get(doc, 0) for doc in bm25.keys() | dense.keys()}
    return sorted(fused, key=lambda doc: (-fused[doc], doc))
