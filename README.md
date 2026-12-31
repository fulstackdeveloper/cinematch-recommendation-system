# CineMatch

[Try CineMatch](https://fulstackdeveloper.github.io/cinematch-recommendation-system/) · [Build and deployment](https://github.com/fulstackdeveloper/cinematch-recommendation-system/actions)

Search for up to five favorites, filter by genre, or select **Similar** to start with one film. Every choice reranks 3,650 movies in your browser. Save a watchlist on the current device. Try Toy Story, Star Wars and Forrest Gump together, then remove one and compare.

## Model and evaluation

[Training](build.py) checks the MovieLens archive digest, keeps titles with at least five ratings and converts each rating to max(rating − 3, 0). Truncated SVD compresses the film-by-viewer matrix into 32 dimensions. Each movie combines a normalized collaborative vector and a normalized genre vector. We weight their similarities 76% and 24%, then add 0.12 times normalized log rating count. These are design choices. With no favorites we rank by historical rating count.

The [browser](site/rank.js) and [Python engine](engine.py) use the same rounded vectors. Each scores movies against the average of the selected vectors, excludes favorites and breaks ties by movie ID. The explanation identifies the closest favorite and any shared genres.

| Method | Precision@10 | Recall@10 | NDCG@10 |
| --- | ---: | ---: | ---: |
| Most rated | 0.081 | 0.049 | 0.099 |
| Hybrid | 0.131 | 0.098 | 0.150 |

The global cutoff is the 80th percentile of rating timestamps. Training uses only earlier ratings, including for catalog eligibility and popularity. Each profile uses its five most recent eligible likes (at least four stars). We exclude previously rated films and count later likes among remaining eligible titles as relevant. We average metrics over the 26 viewers with sufficient history and at least one eligible later like. NDCG rewards relevant films near the top. This small, selected cohort limits generalization. Missing ratings need not indicate dislike.

The production catalog uses all 100,836 ratings for eligibility and summary statistics. It covers films from a historical dataset ending in 2018. Real-time personalization runs locally on each change. Watchlists use browser storage and have no cross-device sync.

## Run locally

Use Python 3.11 and Node 22 or newer. From the project root, activate a virtual environment and run

```sh
python -m pip install -r requirements.txt
python -c "import gzip, pathlib; pathlib.Path('site/catalog.json').write_bytes(gzip.open('catalog.json.gz').read())"
python -m pytest -q
python -m uvicorn api:app --port 8000
```

Open http://localhost:8000 for the app and /docs for FastAPI. Search with GET /movies?q=Matrix. POST /recommend accepts JSON such as `{"picks":[1,260,356],"genre":"Comedy","limit":10}`. Run `python -m streamlit run dashboard.py` for an interactive model comparison.

For Docker use `docker build -t cinematch .` and `docker run --rm -p 8000:8000 cinematch`. GitHub Actions expands the trained catalog and runs tests before publishing the site directory to Pages. The API and Streamlit explorer are separate self-hosting options.

Run `python build.py` to reproduce training and evaluation. This requires the original archive from GroupLens on first use. To refresh the deployed catalog after training, run `python -c "import gzip, pathlib; pathlib.Path('catalog.json.gz').write_bytes(gzip.compress(pathlib.Path('site/catalog.json').read_bytes(),mtime=0))"` and commit the snapshot with the updated metrics. The compressed catalog and its transformations are distributed under the [MovieLens usage conditions](site/NOTICE.txt).

## Data credit

This noncommercial research demo uses [GroupLens MovieLens Latest Small](https://files.grouplens.org/datasets/movielens/ml-latest-small-README.html). The data and derived catalog remain subject to the original usage conditions. Commercial use requires prior permission. The build includes the full notice in the published site.

F. Maxwell Harper and Joseph A. Konstan (2015). [The MovieLens Datasets, History and Context](https://doi.org/10.1145/2827872). ACM Transactions on Interactive Intelligent Systems 5(4), article 19.

