import json
import subprocess
from fastapi.testclient import TestClient
from api import app
from streamlit.testing.v1 import AppTest

client = TestClient(app)


def test_parity():
    result = client.post("/recommend", json={"picks":[1,260,356]}).json()
    assert [m["id"] for m in result] == json.loads(subprocess.check_output(["node","test.js"]))
    assert "v" not in result[0]


def test_inputs():
    for bad in [[1,1], [-1], [1,2,3,4,5,6]]:
        assert client.post("/recommend", json={"picks":bad}).status_code == 422
    assert any(m["id"] == 1 for m in client.get("/movies?q=Toy%20Story").json())
    assert client.get("/").status_code == 200


def test_dashboard():
    view = AppTest.from_file("dashboard.py", default_timeout=60).run()
    assert not view.exception
    view.multiselect[0].set_value([1]).run()
    assert not view.exception
    assert 1 not in view.dataframe[0].value.id.values

