"""Local PostgreSQL persistence. No credentials or personal lists in the static site."""
import hashlib
import os
from pathlib import Path
import secrets

import psycopg
from fastapi import APIRouter, HTTPException, Request, Response
from engine import catalog, ids
from accounts import schema


def configured_url():
    if os.getenv("CINEMATCH_DATABASE_URL"):
        return os.environ["CINEMATCH_DATABASE_URL"]
    if os.name == "nt":
        path = Path(os.environ["LOCALAPPDATA"]) / "CineMatch" / "database.txt"
        if path.exists():
            return path.read_text(encoding="utf8").strip()


def connect(url):
    return psycopg.connect(url, connect_timeout=4, options="-c search_path=cinematch")


def initialize(url):
    with connect(url) as db:
        db.execute("""CREATE TABLE IF NOT EXISTS movies (
            id integer PRIMARY KEY, title text NOT NULL, genres text[] NOT NULL,
            rating numeric(3,2) NOT NULL, rating_count integer NOT NULL)""")
        db.execute("""CREATE TABLE IF NOT EXISTS watchlist (
            viewer text NOT NULL, movie_id integer REFERENCES movies(id),
            added_at timestamptz DEFAULT now() NOT NULL,
            PRIMARY KEY(viewer, movie_id))""")
        schema(db)
        with db.cursor() as cur:
            cur.executemany("""INSERT INTO movies AS m VALUES (%s,%s,%s,%s,%s)
                ON CONFLICT(id) DO UPDATE SET title=excluded.title, genres=excluded.genres,
                rating=excluded.rating, rating_count=excluded.rating_count
                WHERE (m.title,m.genres,m.rating,m.rating_count) IS DISTINCT FROM
                (excluded.title,excluded.genres,excluded.rating,excluded.rating_count)""",
                [(m["id"], m["title"], m["genres"], m["rating"], m["count"]) for m in catalog])


def routes(url):
    router = APIRouter()

    @router.api_route("/api/watchlist", methods=["GET"])
    @router.api_route("/api/watchlist/{movie_id}", methods=["PUT","DELETE"])
    def watchlist(request: Request, response: Response, movie_id: int | None = None):
        if request.headers.get("X-CineMatch") != "watchlist":
            raise HTTPException(403)
        cookie = request.cookies.get("cm_viewer")
        if request.method != "GET":
            if not cookie:
                raise HTTPException(401, "Refresh the page to start a session")
            if movie_id not in ids:
                raise HTTPException(404, "Unknown movie")
        if not cookie:
            cookie = secrets.token_urlsafe(32)
            response.set_cookie("cm_viewer", cookie, httponly=True, samesite="strict",
                                secure=request.url.scheme == "https", max_age=31536000)
        viewer = hashlib.sha256(cookie.encode()).hexdigest()
        response.headers["Cache-Control"] = "private, no-store"
        try:
            with connect(url) as db:
                if request.method == "PUT":
                    db.execute("INSERT INTO watchlist(viewer,movie_id) VALUES (%s,%s) ON CONFLICT DO NOTHING",
                               (viewer,movie_id))
                elif request.method == "DELETE":
                    db.execute("DELETE FROM watchlist WHERE viewer=%s AND movie_id=%s", (viewer,movie_id))
                rows = db.execute("SELECT movie_id FROM watchlist WHERE viewer=%s ORDER BY added_at DESC",
                                  (viewer,)).fetchall()
            return [r[0] for r in rows if r[0] in ids]
        except psycopg.Error:
            raise HTTPException(503, "Watchlist database unavailable") from None

    return router
