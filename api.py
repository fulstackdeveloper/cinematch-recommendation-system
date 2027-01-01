from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException, Query, Response
from storage import configured_url, initialize, routes, connect
from accounts import endpoints
import logging
import time
import psycopg
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from engine import catalog, recommend, summary

database = configured_url()


@asynccontextmanager
async def lifespan(app):
    if database:
        initialize(database)
    yield


app = FastAPI(title="CineMatch", version="2.0", lifespan=lifespan)


@app.middleware("http")
async def observe(request, call_next):
    started = time.monotonic()
    response = await call_next(request)
    route = getattr(request.scope.get("route"), "path", "static")
    logging.getLogger("uvicorn.error").info("%s %s status=%s ms=%.1f", request.method,
        route, response.status_code, 1000 * (time.monotonic() - started))
    response.headers["X-Content-Type-Options"] = "nosniff"
    return response


@app.exception_handler(psycopg.Error)
async def unavailable(request, exc):
    return JSONResponse({"detail": "Library unavailable"}, status_code=503)


@app.get("/health")
def health():
    if database:
        with connect(database) as db:
            db.execute("SELECT 1 FROM accounts LIMIT 1")
    return {"movies": len(catalog), "postgres": bool(database)}


if database:
    app.include_router(routes(database))
    app.include_router(endpoints(lambda: connect(database)))

    @app.get("/runtime.js", include_in_schema=False)
    def runtime():
        return Response("window.useDatabase = true;", media_type="application/javascript",
                        headers={"Cache-Control": "no-store"})


class Profile(BaseModel):
    ratings: dict[int,int] = Field(default_factory=dict, max_length=5000)
    watched: list[int] = Field(default_factory=list, max_length=5000)
    picks: list[int] = Field(default_factory=list, max_length=5)
    genre: str = ""
    limit: int = Field(10, ge=1, le=50)


@app.get("/movies")
def search(q: str = Query(min_length=1, max_length=100)):
    return [summary(m) for m in catalog if q.casefold() in m["title"].casefold()][:50]


@app.post("/recommend")
def recommendations(profile: Profile):
    try:
        return recommend(profile.picks, profile.genre, profile.limit, profile.ratings, profile.watched)
    except ValueError as exc:
        raise HTTPException(422, detail=str(exc)) from exc


app.mount("/", StaticFiles(directory="site", html=True), name="site")

