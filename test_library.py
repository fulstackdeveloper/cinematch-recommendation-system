import secrets
import pytest
from fastapi.testclient import TestClient
from api import app, database
from storage import connect

def test_signed_feedback():
    client = TestClient(app)
    ratings = {"1":5, "260":1}
    response = client.post("/recommend", json={"ratings":ratings, "watched":[356]})
    assert response.status_code == 200
    result = [m["id"] for m in response.json()]
    assert not {1,260,356}.intersection(result)
    assert result != [m["id"] for m in client.post("/recommend", json={}).json()]
    assert client.post("/recommend", json={"ratings":{"1":6}}).status_code == 422
    # TestClient runs the real startup migration only as a context manager.
    with TestClient(app) as started:
        response = started.get("/health")
        assert response.status_code == 200
        assert response.json() == {"movies": 3650, "postgres": bool(database)}


@pytest.mark.skipif(not database, reason="Requires local PostgreSQL")
def test_account():
    login = dict(username="test_"+secrets.token_hex(6),password=secrets.token_urlsafe())
    headers = {"X-CineMatch":"library"}
    with TestClient(app,headers=headers) as c:
        assert c.post("/api/account/register",json=login).status_code == 200
        try:
            data = dict(saved=True,rating=5,watched=True)
            assert c.put("/api/library/1",json=data).status_code == 200
            assert c.post("/api/account/logout").status_code == 200
            assert not c.get("/api/library").json()["items"]
            assert c.post("/api/account/login",json=login).status_code == 200
            item = c.get("/api/library").json()["items"]["1"]
            assert item["saved"] and item["rating"]==5 and item["watched"]>0
            assert c.put("/api/library/1",json=dict(saved=False,rating=0,watched=False)).is_success
            assert not c.get("/api/library").json()["items"]
        finally:
            with connect(database) as db:
                for stmt in ["DELETE FROM feedback WHERE viewer=(SELECT viewer FROM accounts WHERE username=%s)",
                             "DELETE FROM watchlist WHERE viewer=(SELECT viewer FROM accounts WHERE username=%s)",
                             "DELETE FROM accounts WHERE username=%s"]:
                    db.execute(stmt,(login["username"],))
