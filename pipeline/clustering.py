"""Embed articles and cluster them into stories (SPEC §5.2)."""
from __future__ import annotations

import hashlib
import logging
from datetime import datetime
from typing import Callable, Sequence

import numpy as np

log = logging.getLogger("clustering")

Embedder = Callable[[list[str]], np.ndarray]
_model_cache: dict[str, object] = {}


def e5_embedder(model_name: str) -> Embedder:
    """multilingual-e5 with the 'passage: ' prefix; returns L2-normalised vectors."""

    def embed(texts: list[str]) -> np.ndarray:
        if model_name not in _model_cache:
            from sentence_transformers import SentenceTransformer

            log.info("loading embedding model %s", model_name)
            _model_cache[model_name] = SentenceTransformer(model_name, device="cpu")
        model = _model_cache[model_name]
        vecs = model.encode(["passage: " + t for t in texts], batch_size=32, normalize_embeddings=True, show_progress_bar=False)
        return np.asarray(vecs, dtype=np.float32)

    return embed


def article_text(a: dict) -> str:
    return f"{a['title']}. {a['description']}".strip()


def agglomerate(vectors: np.ndarray, threshold: float) -> list[list[int]]:
    """Average-linkage agglomerative clustering on cosine distance. Returns index groups."""
    n = len(vectors)
    if n == 0:
        return []
    if n == 1:
        return [[0]]
    from sklearn.cluster import AgglomerativeClustering

    labels = AgglomerativeClustering(
        n_clusters=None, metric="cosine", linkage="average", distance_threshold=threshold
    ).fit_predict(vectors)
    groups: dict[int, list[int]] = {}
    for i, lab in enumerate(labels):
        groups.setdefault(int(lab), []).append(i)
    return list(groups.values())


def cluster_id_for(links: Sequence[str]) -> str:
    return hashlib.sha1("\n".join(sorted(links)).encode()).hexdigest()[:12]


def build_clusters(articles: list[dict], vectors: np.ndarray, threshold: float, join_threshold: float) -> list[dict]:
    """Cluster national and local separately; a local article very close to a national cluster
    is also added to it (recorded in both). Each cluster: {cluster_id, scope, articles, earliest}."""
    idx_by_scope = {s: [i for i, a in enumerate(articles) if a["scope"] == s] for s in ("national", "local")}
    clusters: list[dict] = []
    national_groups: list[list[int]] = []
    for scope, idxs in idx_by_scope.items():
        groups = agglomerate(vectors[idxs], threshold) if idxs else []
        groups = [[idxs[j] for j in g] for g in groups]
        if scope == "national":
            national_groups = groups
        for g in groups:
            clusters.append({"scope": scope, "_idx": g})

    # Local articles that clearly belong to a national story join it too.
    if national_groups and idx_by_scope["local"]:
        centroids = np.stack([vectors[g].mean(axis=0) for g in national_groups])
        centroids /= np.linalg.norm(centroids, axis=1, keepdims=True) + 1e-9
        for li in idx_by_scope["local"]:
            sims = centroids @ vectors[li]
            best = int(np.argmax(sims))
            if 1.0 - float(sims[best]) < join_threshold:
                for c in clusters:
                    if c["scope"] == "national" and c["_idx"] == national_groups[best]:
                        c["_idx"] = c["_idx"] + [li]
                        c.setdefault("joined_local", []).append(li)
                        break

    out = []
    for c in clusters:
        arts = sorted((articles[i] for i in c["_idx"]), key=lambda a: a["published_at"])
        out.append(
            {
                "cluster_id": cluster_id_for([a["url"] for a in arts]),
                "scope": c["scope"],
                "articles": arts,
                "earliest": min(_dt(a["published_at"]) for a in arts),
            }
        )
    return out


def _dt(v) -> datetime:
    return v if isinstance(v, datetime) else datetime.fromisoformat(v)
