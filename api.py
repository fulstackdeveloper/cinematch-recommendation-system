from fastapi import FastAPI, HTTPException, Query
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from engine import catalog, recommend, summary

app = FastAPI(title="CineMatch", version="1.0")


class Profile(BaseModel):
    picks: list[int] = Field(default_factory=list, max_length=5)
    genre: str = ""
    limit: int = Field(10, ge=1, le=50)


@app.get("/movies")
def search(q: str = Query(min_length=1, max_length=100)):
    return [summary(m) for m in catalog if q.casefold() in m["title"].casefold()][:50]


@app.post("/recommend")
def recommendations(profile: Profile):
    try:
        return recommend(profile.picks, profile.genre, profile.limit)
    except ValueError as exc:
        raise HTTPException(422, detail=str(exc)) from exc


app.mount("/", StaticFiles(directory="site", html=True), name="site")

