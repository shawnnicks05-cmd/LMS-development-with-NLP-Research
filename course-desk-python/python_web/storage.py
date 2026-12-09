"""Storage for the shared ticket snapshot used by both CourseDesk servers."""
from contextlib import closing
import json
import os
from pathlib import Path
import sqlite3
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from uuid import UUID

DEFAULT_ID = "1d174396-0dbd-4739-9db7-f3adf325f054"
ROOT = Path(__file__).resolve().parents[1]


class Workspace:
    def __init__(self):
        self.id = str(UUID(os.getenv("SUPABASE_WORKSPACE_ID") or DEFAULT_ID))
        self.url = os.getenv("SUPABASE_URL", "").rstrip("/")
        self.key = os.getenv("SUPABASE_SECRET_KEY", "")
        self.local_path = ROOT / ".course-desk.sqlite3"
        if bool(self.url) != bool(self.key):
            raise ValueError("Set both Supabase variables to use shared storage.")

    @property
    def mode(self):
        return "supabase" if self.url else "local"

    def request(self, method, query, body=None, prefer=None):
        headers = {"apikey": self.key, "Content-Type": "application/json"}
        if self.key.startswith("eyJ"):
            headers["Authorization"] = f"Bearer {self.key}"
        if prefer:
            headers["Prefer"] = prefer
        data = json.dumps(body).encode() if body is not None else None
        request = Request(
            f"{self.url}/rest/v1/demo_workspaces?{urlencode(query)}",
            data=data, method=method, headers=headers,
        )
        with urlopen(request, timeout=10) as response:
            result = response.read()
        return json.loads(result) if result else []

    def read(self):
        if self.url:
            query = {"id": f"eq.{self.id}", "select": "revision,snapshot"}
            rows = self.request("GET", query)
            if not rows:
                self.request("POST", {"on_conflict": "id"},
                             {"id": self.id, "snapshot": {"tickets": []}},
                             "resolution=ignore-duplicates,return=minimal")
                rows = self.request("GET", query)
            return rows[0]["revision"], rows[0]["snapshot"]
        with closing(sqlite3.connect(self.local_path)) as database, database:
            database.execute("CREATE TABLE IF NOT EXISTS workspace (id TEXT PRIMARY KEY, revision INTEGER, snapshot TEXT)")
            database.execute("INSERT OR IGNORE INTO workspace VALUES (?, 0, ?)", (self.id, '{"tickets":[]}'))
            revision, snapshot = database.execute(
                "SELECT revision, snapshot FROM workspace WHERE id = ?", (self.id,),
            ).fetchone()
        return revision, json.loads(snapshot)

    def save(self, revision, state):
        if self.url:
            return bool(self.request(
                "PATCH", {"id": f"eq.{self.id}", "revision": f"eq.{revision}", "select": "revision"},
                {"revision": revision + 1, "snapshot": state}, "return=representation",
            ))
        with closing(sqlite3.connect(self.local_path)) as database, database:
            result = database.execute(
                "UPDATE workspace SET revision = ?, snapshot = ? WHERE id = ? AND revision = ?",
                (revision + 1, json.dumps(state), self.id, revision),
            )
            return result.rowcount == 1

    def change(self, operation):
        for _ in range(5):
            revision, state = self.read()
            result = operation(state)
            if result is None or self.save(revision, state):
                return result
        raise RuntimeError("The workspace changed concurrently. Try again.")
