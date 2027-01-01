import json
from pathlib import Path
import numpy as np

catalog = json.loads(Path("site/catalog.json").read_text(encoding="utf8"))
ids = {m["id"]: i for i, m in enumerate(catalog)}
vectors = np.array([m["v"] for m in catalog])
pop = np.array([m["pop"] for m in catalog])


def summary(m):
    return {k: v for k, v in m.items() if k not in ("v", "pop")}


def recommend(picks, genre="", limit=10, ratings=None, watched=None):
    if len(set(picks)) != len(picks) or len(picks) > 5 or any(p not in ids for p in picks):
        raise ValueError("Choose up to five distinct IDs from the catalog.")
    ratings = ratings or {}
    excluded = set(picks) | set(ratings) | set(watched or [])
    if not excluded.issubset(ids) or any(not 1 <= r <= 5 for r in ratings.values()):
        raise ValueError("Unknown film or invalid rating")
    weights = {p:(r-3)/2 for p,r in ratings.items() if r != 3}
    weights.update({p:2 for p in picks})
    scores = pop.copy()
    if weights:
        selected = [ids[p] for p in weights]
        w = np.array(list(weights.values()))
        scores = vectors @ (w @ vectors[selected] / abs(w).sum()) / 1e6 + .12 * pop
    order = np.argsort(-scores, kind="stable")
    return [summary(catalog[i]) for i in order if catalog[i]["id"] not in excluded
            and (not genre or genre in catalog[i]["genres"])][:limit]

