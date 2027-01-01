"""Write an MLflow experiment to local SQLite or a configured tracking server."""
import json
from pathlib import Path
import os
import mlflow

metrics = json.loads(Path("site/metrics.json").read_text())
mlflow.set_tracking_uri(os.getenv("MLFLOW_TRACKING_URI", "sqlite:///cinematch.db"))
mlflow.set_experiment("CineMatch")
with mlflow.start_run():
    mlflow.log_params({k: metrics[k] for k in ["movies","ratings","cutoff","users"]})
    mlflow.log_params(dict(latent=32, genre_weight=.24, popularity_bonus=.12, seed=42))
    mlflow.log_metrics({f"{method}_{key}_10": value
                        for method in ["popular", "hybrid", "feedback"]
                        for key,value in metrics[method].items()})
    mlflow.log_artifact("site/metrics.json")
    print("Tracked", mlflow.active_run().info.run_id)
