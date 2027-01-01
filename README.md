# CineMatch 2.0

[Open the deployed app](https://fulstackdeveloper.github.io/cinematch-recommendation-system/) · [Build and deployment](https://github.com/fulstackdeveloper/cinematch-recommendation-system/actions)

Choose up to five favorites, compare similar films, and rate what you’ve watched. Try **Toy Story (1995)**, **Star Wars (1977)** and **Forrest Gump (1994)**. Open **Model lab** to compare ranking methods.

## How it works

- GitHub Pages serves React, Tailwind CSS and 3,650 compressed-vector movie records. Ranking runs in the browser on each change. Movies come from a historical MovieLens dataset ending in 2018.
- **Trending** fetches the US iTunes top movies feed when opened or refreshed. Chart titles and available preview links are separate from the training set. Catalog trailers open a YouTube search. Wikipedia provides available lead images and summaries matched on title, year and film description. Missing metadata falls back to a title card.
- Guests on Pages use browser storage. Sign up with a username and password to save ratings, watch dates and watchlists in Supabase Postgres. Signing in or reloading fetches the latest cloud data. Guest and signed-in libraries stay separate. No email recovery. Avoid reusing passwords.
- The hosted registration function creates Supabase Auth users with reserved internal addresses. Only the public anon key appears in the site. Row-level security restricts each library to its owner. The server key stays inside the function. The local FastAPI edition uses its own accounts, Argon2 hashes and HTTP-only cookies. Accounts are separate across editions.
- Wikipedia receives page title requests and Apple receives chart requests. The pipeline never trains on personal libraries. Third-party services can impose quotas, pause idle projects or change availability.

## Ranking and evidence

[Training](build.py) verifies the MovieLens ZIP digest, filters to movies with at least five ratings and computes positive interactions as max(rating − 3, 0). Truncated SVD produces 32 latent dimensions. The embedding combines normalized collaborative and genre vectors with similarity weights of 76% and 24%. Ranking adds 0.12 times normalized log popularity. With no signal the app sorts by rating count. Selected, rated and watched items are excluded.

Explicit picks weigh 2 each. With no picks, or with **Include my ratings** enabled, each other rating contributes (stars − 3) / 2. Divide by total absolute weight to keep the scale stable. Explanations show the nearest positive seed and a shared genre when available. These describe similarities, not causal effects.

| Method | Precision@10 | Recall@10 | NDCG@10 |
| --- | ---: | ---: | ---: |
| Most rated | 0.081 | 0.049 | 0.099 |
| Five picks | **0.131** | **0.098** | **0.150** |
| Five picks plus ratings | 0.108 | 0.064 | 0.116 |

The global cutoff is the 80th percentile of rating timestamps. Training uses only earlier ratings, including for eligibility and popularity. Five picks are the most recent eligible likes (at least four stars). Feedback also uses earlier ratings rounded to whole stars. Later likes among remaining eligible movies are relevant. We average across 26 viewers with sufficient history and at least one eligible later like. Small sample size and missing ratings limit generalization. Including all feedback reduced measured performance, so it is optional when explicit picks exist. The shipped catalog fits all 100,836 ratings.

## Run locally

Use Python 3.11 and Node 22 or newer. Create and activate a fresh .venv in the repository, then run

```sh
python -m pip install -r requirements.txt
npm ci
npm run build
python -c "import gzip, pathlib; pathlib.Path('site/catalog.json').write_bytes(gzip.open('catalog.json.gz').read())"
python -m pytest -q
python -m uvicorn api:app --host 127.0.0.1 --port 8000
```

Open [CineMatch](http://127.0.0.1:8000/) and [API docs](http://127.0.0.1:8000/docs). GET /health checks the catalog and configured database. GET /movies?q=Matrix searches the catalog. POST /recommend accepts `{"picks":[1,260],"ratings":{"356":5},"watched":[296],"limit":10}`. Use `python -m streamlit run dashboard.py` for the Python explorer. Docker users can run `docker build -t cinematch .` and `docker run --rm -p 127.0.0.1:8000:8000 cinematch`.

For a private Windows database run `python setup_local.py` once with PostgreSQL available on port 5432. This creates database and schema cinematch, plus the cinematch_app login. The generated app connection string is stored in plaintext under `%LOCALAPPDATA%\CineMatch\database.txt`. Keep it private. The admin password is never saved. Alternatively set CINEMATCH_DATABASE_URL for a database with a writable cinematch schema. Launch `run_local.cmd` and open [port 8765](http://127.0.0.1:8765/). Local guest lists depend on a browser cookie. Never expose this server or database directly to the internet.

## Deployment and verification

1. Forks should remove window.cineCloud from site/runtime.js for guest-only mode or replace it with their own Supabase URL and public anon key. Apply the SQL under supabase/migrations in a fresh project. Deploy supabase/functions/register with JWT verification enabled. Never add server keys to the repository.
2. Choose GitHub Actions as the Pages source. Pushes test against a disposable PostgreSQL service, build the UI and deploy the checked-in model snapshot. Manual and monthly runs refit from the pinned MovieLens dataset, log metrics to MLflow and archive the experiment for 30 days. Retraining the same snapshot does not add recent titles.
3. Run `python build.py` to reproduce training. For tracking, run `python -m pip install -r tracking-requirements.txt` and `python track.py`. The default tracking database is cinematch.db. Set MLFLOW_TRACKING_URI to use an existing MLflow server. To update the compressed snapshot use `python -c "import gzip,pathlib;pathlib.Path('catalog.json.gz').write_bytes(gzip.compress(pathlib.Path('site/catalog.json').read_bytes(),mtime=0))"`.
4. With Chrome installed, set CINEMATCH_URL to the running app and run `npx playwright test tests/ui.spec.js`. Network access is necessary for the chart. The opt-in `node tests/cloud.mjs` creates two disposable test accounts and checks authorization. Remove those test IDs from the test project's Auth dashboard afterward.
5. FastAPI logs route, status and duration. GitHub Actions verifies the deployment and records test failures. Supabase provides function and database logs. Free-tier limits apply. Before a high-traffic launch, add abuse protection, recovery, data retention controls and load tests.

## Credits

[MovieLens usage conditions](site/NOTICE.txt) apply to the research dataset and transformations. F. Maxwell Harper and Joseph A. Konstan (2015), [The MovieLens Datasets](https://doi.org/10.1145/2827872). Wikipedia extracts are attributed via film detail links under [CC BY-SA](https://creativecommons.org/licenses/by-sa/4.0/). Images retain their respective rights. Apple provides [US chart data and preview links](https://itunes.apple.com/us/rss/topmovies/limit=25/json).

