"""API tests. They use the trained model in model/artifacts, so run training first."""
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

import config  # noqa: E402

ARTIFACTS = config.ARTIFACT_DIR / "seq2seq.weights.h5"
pytestmark = pytest.mark.skipif(not ARTIFACTS.exists(), reason="model not trained yet")


@pytest.fixture()
def client():
    import app as app_module
    app_module.app.config["TESTING"] = True
    return app_module.app.test_client(), app_module


def test_classic_page_has_tagline(client):
    c, _ = client
    res = c.get("/classic")
    assert res.status_code == 200
    assert b"Giving sign language a voice." in res.data


def test_health_reports_honest_recognition_status(client):
    c, _ = client
    data = c.get("/api/health").get_json()
    assert data["model_loaded"] is True
    assert data["recognition"] in ("not_trained", "experimental")
    assert data["languages_available"] == ["en"]


def test_recognize_rejects_malformed_landmarks(client):
    c, _ = client
    res = c.post("/api/recognize", json={"landmarks": [[[0.1, 0.2]]]})
    assert res.status_code == 400


def test_recognize_returns_503_when_untrained(client, monkeypatch):
    c, app_module = client
    monkeypatch.setattr(app_module, "TEMPLATES", None)
    res = c.post("/api/recognize", json={"landmarks": [None] * 5})
    assert res.status_code == 503
    assert res.get_json()["status"] == "not_trained"


def test_recognize_rejects_missing_landmarks(client):
    c, _ = client
    assert c.post("/api/recognize", json={}).status_code == 400
    too_many = {"landmarks": [[0.0]] * (config.MAX_LANDMARK_FRAMES + 1)}
    assert c.post("/api/recognize", json=too_many).status_code == 400


@pytest.fixture()
def history_db(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "HISTORY_DB", tmp_path / "history.db")
    import db
    db.init_db()
    return db


def test_history_crud_and_export(client, history_db):
    c, _ = client
    saved = c.post("/api/history", json={"gloss": "ME SCHOOL GO", "sentence": "I go to school."})
    assert saved.status_code == 201
    item_id = saved.get_json()["id"]

    found = c.get("/api/history?q=school").get_json()["items"]
    assert [i["id"] for i in found] == [item_id]
    assert c.get("/api/history?q=nomatch").get_json()["items"] == []

    assert c.delete(f"/api/history/{item_id}").status_code == 200
    assert c.delete(f"/api/history/{item_id}").status_code == 404

    csv_res = c.get("/api/history/export?format=csv")
    assert csv_res.status_code == 200
    assert "attachment" in csv_res.headers["Content-Disposition"]
    assert c.get("/api/history/export?format=xml").status_code == 400


def test_history_rejects_unavailable_language_and_empty_fields(client, history_db):
    c, _ = client
    assert c.post("/api/history", json={"gloss": "a", "sentence": "b", "language": "hi"}).status_code == 400
    assert c.post("/api/history", json={"gloss": "", "sentence": "b"}).status_code == 400


def test_speech_rejects_empty_text(client):
    c, _ = client
    assert c.post("/api/speech", json={"text": "  "}).status_code == 400


def test_vocab_is_a_list_of_gloss_tokens(client):
    c, _ = client
    tokens = c.get("/vocab").get_json()
    assert isinstance(tokens, list) and "ME" in tokens
    assert all(t == t.upper() for t in tokens)


def test_translate_returns_sentence(client):
    c, _ = client
    data = c.post("/translate", json={"gloss": "TOMORROW ME LUDHIANA GO"}).get_json()
    assert data["sentence"]
    assert data["oov"] == []
    assert data["decoding"] == "beam"


def test_translate_rejects_empty_and_long_input(client):
    c, _ = client
    assert c.post("/translate", json={"gloss": "  "}).status_code == 400
    too_long = " ".join(["ME"] * 20)
    assert c.post("/translate", json={"gloss": too_long}).status_code == 400


def test_unknown_gloss_is_flagged_with_suggestion(client):
    c, _ = client
    data = c.post("/translate", json={"gloss": "DOCTR CHECK PLEASE"}).get_json()
    assert data["oov"] == ["DOCTR"]
    assert "DOCTOR" in data["suggestions"]["DOCTR"]


def test_attention_matrix_has_expected_shape(client):
    c, _ = client
    data = c.post("/translate", json={"gloss": "YOU NAME WHAT", "attention": True}).get_json()
    att = data["attention"]
    assert att["source"] == ["YOU", "NAME", "WHAT"]
    assert len(att["weights"]) == len(att["target"])
    assert all(len(row) == 3 for row in att["weights"])


def test_metrics_endpoint(client):
    c, _ = client
    res = c.get("/metrics")
    if res.status_code == 404:
        pytest.skip("evaluation not run yet")
    body = res.get_json()
    assert "corpus_bleu" in body and "model" in body
    assert "sentences" not in body


def test_speak_uses_tts_and_validates_voice(client, monkeypatch):
    c, app_module = client
    fake = config.CACHE_DIR / "fake_test.mp3"
    config.CACHE_DIR.mkdir(parents=True, exist_ok=True)
    fake.write_bytes(b"ID3")
    monkeypatch.setattr(app_module.tts, "speak", lambda text, lang="en", tld="com": str(fake))
    data = c.post("/speak", json={"text": "I am fine.", "voice": "English (India)"}).get_json()
    assert data["url"] == "/audio/fake_test.mp3"
    assert c.post("/speak", json={"text": "Hi", "voice": "Martian"}).status_code == 400
    fake.unlink()
