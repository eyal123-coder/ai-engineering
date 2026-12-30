import math


def dcg(gains):
    return sum(gain / math.log2(rank + 1) for rank, gain in enumerate(gains, start=1))


def ndcg_at_k(results, relevance, k):
    best = dcg(sorted(relevance.values(), reverse=True)[:k])
    if best == 0:
        return 0.0
    return dcg([relevance.get(doc, 0) for doc in results[:k]]) / best
