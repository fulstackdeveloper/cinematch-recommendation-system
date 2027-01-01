"""Train a compact hybrid recommender and measure top-ten retrieval."""
import hashlib
import json
import re
import zipfile
from pathlib import Path
from urllib.request import urlopen

import numpy as np
import pandas as pd
from sklearn.decomposition import TruncatedSVD
from sklearn.preprocessing import normalize
from threadpoolctl import threadpool_limits

URL = "https://files.grouplens.org/datasets/movielens/ml-latest-small.zip"
DIGEST = "696d65a3dfceac7c45750ad32df2c259311949efec81f0f144fdfb91ebc9e436"
SITE = Path("site")


def dataset():
    path = Path("movies.zip")
    if not path.exists():
        with urlopen(URL, timeout=60) as response:
            path.write_bytes(response.read())
    if hashlib.sha256(path.read_bytes()).hexdigest() != DIGEST:
        raise ValueError("Unexpected MovieLens archive. Check upstream version.")
    with zipfile.ZipFile(path) as archive:
        def read(name):
            return archive.read("ml-latest-small/" + name)
        SITE.joinpath("NOTICE.txt").write_bytes(read("README.txt"))
        from io import BytesIO
        return [pd.read_csv(BytesIO(read(f + ".csv"))) for f in ("movies", "ratings")]


def train(movies, ratings):
    stats = ratings.groupby("movieId").rating.agg(["size", "mean"])
    df = movies.join(stats, on="movieId").query("size >= 5").sort_values("movieId")
    matrix = ratings.pivot(index="movieId", columns="userId", values="rating").loc[df.movieId]
    positive = (matrix.fillna(0).to_numpy() - 3).clip(min=0)
    latent = normalize(TruncatedSVD(32, random_state=42).fit_transform(positive))
    genres = normalize(df.genres.str.get_dummies("|").to_numpy(dtype=float))
    popularity = np.log1p(df["size"].to_numpy()) / np.log1p(df["size"].max())
    vectors = np.hstack([np.sqrt(.76)*latent, np.sqrt(.24)*genres])
    return df, np.rint(vectors*1000).astype(int), popularity.round(6)


def evaluate(movies, ratings):
    # A single global cutoff keeps every test rating out of the fitted model.
    cutoff = int(ratings.timestamp.quantile(.80))
    history = ratings[ratings.timestamp < cutoff]
    future = ratings[ratings.timestamp >= cutoff]
    df, vectors, pop = train(movies, history)
    index = {m:i for i,m in enumerate(df.movieId)}
    results = {"popular": [], "hybrid": [], "feedback": []}
    discounts = 1 / np.log2(np.arange(2, 12))
    for uid, old in history.groupby("userId"):
        likes = old[(old.rating >= 4) & old.movieId.isin(index)].sort_values(
            ["timestamp", "movieId"]).tail(5)
        seen = set(old.movieId)
        actual = set(future[(future.userId == uid) & (future.rating >= 4)].movieId)
        targets = {index[m] for m in actual - seen if m in index}
        if len(likes) < 5 or not targets:
            continue
        profile = vectors[likes.movieId.map(index).to_list()].mean(axis=0)
        # Full history scenario with the same five explicit seeds.
        weights = {index[m]:(np.clip(round(r),1,5)-3)/2 for m,r in
                   zip(old.movieId, old.rating) if m in index}
        weights.update({index[m]:2 for m in likes.movieId})
        w = np.array(list(weights.values()))
        feedback = w @ vectors[list(weights)] / abs(w).sum()
        for key, score in [("popular", pop.copy()), ("hybrid", vectors @ profile / 1e6 + .12*pop),
                           ("feedback", vectors @ feedback / 1e6 + .12*pop)]:
            score[[index[m] for m in seen if m in index]] = -np.inf
            top = np.argsort(-score, kind="stable")[:10]
            hits = np.array([i in targets for i in top])
            results[key].append([hits.mean(), hits.sum()/len(targets),
                                 (hits @ discounts)/discounts[:len(targets)].sum()])
    return {"cutoff": cutoff, "users": len(results["popular"]),
            **{k:dict(zip(["precision","recall","ndcg"], np.mean(v, axis=0).round(5).tolist()))
               for k,v in results.items()}}


def main():
    movies, ratings = dataset()
    metrics = evaluate(movies, ratings)
    df, vectors, pop = train(movies, ratings)
    catalog = []
    for i, row in enumerate(df.itertuples()):
        title = re.sub(r", (The|An|A)(?= \(\d{4}\)$)", "", row.title)
        article = re.search(r", (The|An|A) \(\d{4}\)$", row.title)
        if article:
            title = article[1] + " " + title
        catalog.append(dict(id=row.movieId, title=title, genres=row.genres.split("|"),
                            count=row.size, rating=round(row.mean, 2), pop=pop[i], v=vectors[i].tolist()))
    metrics.update(movies=len(df), ratings=len(ratings))
    print(metrics)
    SITE.joinpath("catalog.json").write_text(json.dumps(catalog, separators=(",",":")), encoding="utf8")
    SITE.joinpath("metrics.json").write_text(json.dumps(metrics, indent=2), encoding="utf8")


if __name__ == "__main__":
    with threadpool_limits(limits=1):
        main()

