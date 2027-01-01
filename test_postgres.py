import pytest
from fastapi.testclient import TestClient
from api import app, database


@pytest.mark.skipif(not database, reason="Requires configured CineMatch PostgreSQL")
def test_watchlist():
    headers = {"X-CineMatch": "watchlist"}
    path = "/api/watchlist"
    with TestClient(app, headers=headers) as first:
        assert "true" in first.get("/runtime.js").text
        assert first.get(path).json() == []
        session = first.cookies.get("cm_viewer")
        assert first.put(path + "/-1").status_code == 404
        assert first.put(path + "/1").json() == [1]
        assert first.put(path + "/1").json() == [1]
    with TestClient(app) as other:
        assert other.get(path).status_code == 403
        assert other.put(path + "/1", headers=headers).status_code == 401
        assert other.get(path, headers=headers).json() == []
    with TestClient(app, headers=headers, cookies={"cm_viewer": session}) as returning:
        assert returning.get(path).json() == [1]
        assert returning.delete(path + "/1").json() == []
        assert returning.get(path).json() == []
