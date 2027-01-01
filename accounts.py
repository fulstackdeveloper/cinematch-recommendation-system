"""Accounts and a personal library for the single-server PostgreSQL edition."""
from collections import defaultdict, deque
from hashlib import sha256
import secrets
from threading import Lock
from time import monotonic

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, Field, SecretStr
import psycopg

from engine import ids

hasher = PasswordHasher()
dummy = hasher.hash(secrets.token_urlsafe())
attempts = defaultdict(deque)
lock = Lock()


class Login(BaseModel):
    username: str = Field(pattern=r"^[a-zA-Z0-9_]{3,32}$")
    password: SecretStr = Field(min_length=12, max_length=128)


class Entry(BaseModel):
    saved: bool
    rating: int = Field(ge=0, le=5)
    watched: bool


def schema(db):
    db.execute("""CREATE TABLE IF NOT EXISTS accounts (
        username text PRIMARY KEY, password_hash text NOT NULL,
        viewer text UNIQUE NOT NULL)""")
    db.execute("""CREATE TABLE IF NOT EXISTS sessions (
        token text PRIMARY KEY, username text REFERENCES accounts ON DELETE CASCADE,
        expires timestamptz NOT NULL)""")
    db.execute("""CREATE TABLE IF NOT EXISTS feedback (
        viewer text NOT NULL, movie_id integer REFERENCES movies(id),
        rating smallint NOT NULL CHECK (rating BETWEEN 0 AND 5),
        watched_at timestamptz, PRIMARY KEY(viewer,movie_id))""")


def digest(value):
    return sha256(value.encode()).hexdigest()


def identity(db, request, response):
    token = request.cookies.get("cm_session")
    if token:
        row = db.execute("""SELECT username,viewer FROM sessions JOIN accounts USING(username)
            WHERE token=%s AND expires>now()""", (digest(token),)).fetchone()
        if row:
            return row
        raise HTTPException(401, "Sign in again")
    cookie = request.cookies.get("cm_viewer")
    if not cookie:
        cookie = secrets.token_urlsafe(32)
        response.set_cookie("cm_viewer", cookie, httponly=True, samesite="strict",
                            secure=request.url.scheme == "https", max_age=31536000)
    return None, digest(cookie)


def verify(request, response):
    response.headers["Cache-Control"] = "private, no-store"
    if request.headers.get("X-CineMatch") != "library":
        raise HTTPException(403)


def endpoints(connection):
    router = APIRouter()

    @router.post("/api/account/{action}")
    def account(action: str, request: Request, response: Response, login: Login | None = None):
        verify(request, response)
        with connection() as db:
            if action == "logout":
                db.execute("DELETE FROM sessions WHERE token=%s",
                           (digest(request.cookies.get("cm_session", "")),))
                response.delete_cookie("cm_session")
                return {}
            if action not in ("register", "login") or not login:
                raise HTTPException(400)
            with lock:
                queue = attempts[request.client.host]
                now = monotonic()
                while queue and queue[0] < now - 60:
                    queue.popleft()
                if len(queue) >= 12:
                    raise HTTPException(429, "Try again in a minute")
                queue.append(now)
            name = login.username.lower()
            password = login.password.get_secret_value()
            if action == "register":
                try:
                    db.execute("INSERT INTO accounts VALUES (%s,%s,%s)",
                               (name, hasher.hash(password), secrets.token_hex(32)))
                except psycopg.errors.UniqueViolation:
                    raise HTTPException(409, "Username unavailable") from None
            else:
                row = db.execute("SELECT password_hash FROM accounts WHERE username=%s",
                                 (name,)).fetchone()
                try:
                    hasher.verify(row[0] if row else dummy, password)
                except VerifyMismatchError:
                    raise HTTPException(401, "Invalid credentials") from None
            token = secrets.token_urlsafe(32)
            db.execute("DELETE FROM sessions WHERE expires<=now() OR token=%s",
                       (digest(request.cookies.get("cm_session", "")),))
            db.execute("INSERT INTO sessions VALUES (%s,%s,now()+interval '7 days')",
                       (digest(token), name))
            response.set_cookie("cm_session", token, httponly=True, samesite="strict",
                                secure=request.url.scheme == "https", max_age=604800)
            return {"name": name}

    @router.get("/api/library")
    def library(request: Request, response: Response):
        verify(request, response)
        with connection() as db:
            name, viewer = identity(db, request, response)
            rows = db.execute("""SELECT movie_id,w.viewer IS NOT NULL,coalesce(rating,0),
                extract(epoch FROM watched_at)::bigint FROM feedback f FULL JOIN watchlist w
                USING(viewer,movie_id) WHERE viewer=%s""", (viewer,)).fetchall()
            return {"name": name, "items": {i: dict(saved=s,rating=r,watched=t or 0)
                    for i,s,r,t in rows if i in ids}}

    @router.put("/api/library/{movie}")
    def change(movie: int, entry: Entry, request: Request, response: Response):
        verify(request, response)
        if movie not in ids:
            raise HTTPException(404)
        with connection() as db:
            _, viewer = identity(db, request, response)
            if entry.saved:
                db.execute("INSERT INTO watchlist(viewer,movie_id) VALUES (%s,%s) ON CONFLICT DO NOTHING",
                           (viewer,movie))
            else:
                db.execute("DELETE FROM watchlist WHERE viewer=%s AND movie_id=%s", (viewer,movie))
            if entry.rating or entry.watched:
                db.execute("""INSERT INTO feedback VALUES (%s,%s,%s,CASE WHEN %s THEN now() END)
                   ON CONFLICT(viewer,movie_id) DO UPDATE SET rating=excluded.rating,
                   watched_at=CASE WHEN excluded.watched_at IS NOT NULL
                   THEN coalesce(feedback.watched_at,now()) END""",
                   (viewer,movie,entry.rating,entry.watched))
            else:
                db.execute("DELETE FROM feedback WHERE viewer=%s AND movie_id=%s", (viewer,movie))
        return {}

    return router
