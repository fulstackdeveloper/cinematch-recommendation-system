import json
from pathlib import Path
import pandas as pd
import streamlit as st
from engine import catalog, ids, recommend

st.set_page_config(page_title="CineMatch research", layout="wide")
st.title("CineMatch · Ranking explorer")
st.caption("Historical MovieLens ratings through September 2018 · Research demo")
picks = st.multiselect("Choose up to five films", list(ids),
                       format_func=lambda i: catalog[ids[i]]["title"], max_selections=5)
genre = st.selectbox("Genre", [""] + sorted({g for m in catalog for g in m["genres"]}),
                     format_func=lambda g: g or "All genres")
st.dataframe(recommend(picks, genre), hide_index=True, use_container_width=True)
metrics = json.loads(Path("site/metrics.json").read_text())
st.subheader("Evaluation on later ratings")
st.caption(f"{metrics['users']} qualifying viewers. Scores are averages across viewers at rank 10.")
comparison = pd.DataFrame({k:metrics[k] for k in ["popular","hybrid","feedback"]})
st.bar_chart(comparison, stack=False)
st.table(comparison.T)
st.caption("Feedback uses the five seeds plus earlier ratings. All three methods exclude seen titles.")
st.markdown("[MovieLens usage conditions and citation](https://files.grouplens.org/datasets/movielens/ml-latest-small-README.html)")

