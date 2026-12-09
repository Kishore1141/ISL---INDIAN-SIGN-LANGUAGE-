"""Translation history stored in SQLite (standard library, no server needed).

Each row is one saved translation. Timestamps are UTC ISO strings, so they sort and compare as text.
"""
import csv
import io
import json
import sqlite3
from datetime import datetime, timezone

import config

SCHEMA = """
CREATE TABLE IF NOT EXISTS history (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at  TEXT NOT NULL,
    gloss       TEXT NOT NULL,
    tokens      TEXT NOT NULL,
    sentence    TEXT NOT NULL,
    language    TEXT NOT NULL,
    decoding    TEXT NOT NULL,
    oov         TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_history_created ON history(created_at);
"""


def connect() -> sqlite3.Connection:
    config.HISTORY_DB.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(config.HISTORY_DB)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    with connect() as conn:
        conn.executescript(SCHEMA)


def _row_to_dict(row: sqlite3.Row) -> dict:
    return {
        "id": row["id"],
        "created_at": row["created_at"],
        "gloss": row["gloss"],
        "tokens": json.loads(row["tokens"]),
        "sentence": row["sentence"],
        "language": row["language"],
        "decoding": row["decoding"],
        "oov": json.loads(row["oov"]),
    }


def insert(item: dict) -> dict:
    created = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    with connect() as conn:
        cur = conn.execute(
            "INSERT INTO history (created_at, gloss, tokens, sentence, language, decoding, oov) VALUES (?,?,?,?,?,?,?)",
            (created, item["gloss"], json.dumps(item["tokens"]), item["sentence"], item["language"],
             item["decoding"], json.dumps(item["oov"])),
        )
        new_id = cur.lastrowid
    return get(new_id)


def get(item_id: int) -> dict | None:
    with connect() as conn:
        row = conn.execute("SELECT * FROM history WHERE id = ?", (item_id,)).fetchone()
    return _row_to_dict(row) if row else None


def list_items(q: str = "", date_from: str = "", date_to: str = "", language: str = "", limit: int = 200) -> list[dict]:
    clauses, params = [], []
    if q:
        like = f"%{q.replace('%', '').replace('_', '')}%"
        clauses.append("(gloss LIKE ? OR sentence LIKE ?)")
        params += [like, like]
    if date_from:
        clauses.append("created_at >= ?")
        params.append(f"{date_from}T00:00:00Z")
    if date_to:
        clauses.append("created_at <= ?")
        params.append(f"{date_to}T23:59:59Z")
    if language:
        clauses.append("language = ?")
        params.append(language)
    where = ("WHERE " + " AND ".join(clauses)) if clauses else ""
    sql = f"SELECT * FROM history {where} ORDER BY created_at DESC, id DESC LIMIT ?"
    params.append(max(1, min(int(limit), 1000)))
    with connect() as conn:
        rows = conn.execute(sql, params).fetchall()
    return [_row_to_dict(r) for r in rows]


def delete(item_id: int) -> bool:
    with connect() as conn:
        cur = conn.execute("DELETE FROM history WHERE id = ?", (item_id,))
        return cur.rowcount > 0


def clear() -> int:
    with connect() as conn:
        cur = conn.execute("DELETE FROM history")
        return cur.rowcount


def export(fmt: str) -> tuple[str, str]:
    """Return (text, mimetype) for every saved translation."""
    items = list_items(limit=1000)
    if fmt == "json":
        return json.dumps(items, indent=2, ensure_ascii=False), "application/json"
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["id", "created_at", "language", "gloss", "sentence", "decoding", "unknown_signs"])
    for i in items:
        writer.writerow([i["id"], i["created_at"], i["language"], i["gloss"], i["sentence"], i["decoding"],
                         " ".join(i["oov"])])
    return buf.getvalue(), "text/csv"
