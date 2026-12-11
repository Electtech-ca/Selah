import hashlib
import hmac
import json
import os
import re
import secrets
import threading
import time

import db
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SETUP_TOKEN = os.environ.get("SELAH_ADMIN_SETUP", "")
ADMIN_KEY = os.environ.get("SELAH_ADMIN_KEY", "")
SAMPLES = {"presence": "presence.mp3", "amazing-grace": "amazing-grace.mp3", "seasons": "seasons.mp4"}
STAGES = ("New", "In conversation", "Active", "Follow-up")
VIEW_ROUTES = {"home", "library", "read", "authors", "author", "book", "plan", "bible", "goals", "prayer", "meditation", "groups", "chat", "room", "schedule", "wall", "submit", "saved", "announcements", "me", "register", "signin"}
LOCK = threading.Lock()
SESSIONS = {}
ATTEMPTS = {}
METRICS = defaultdict(lambda: [0, 0, 0, 0.0])


def setup(connection):
    connection.executescript("""
        CREATE TABLE IF NOT EXISTS studio_owner (id INTEGER PRIMARY KEY CHECK(id=1), salt TEXT, verifier TEXT);
        CREATE TABLE IF NOT EXISTS studio_contacts (
            id TEXT PRIMARY KEY, name TEXT, email TEXT, role TEXT, stage TEXT, notes TEXT,
            updated TEXT, archived INTEGER DEFAULT 0
        );
        CREATE TABLE IF NOT EXISTS studio_audit (id INTEGER PRIMARY KEY, at TEXT, action TEXT, subject TEXT);
        CREATE TABLE IF NOT EXISTS studio_views (day TEXT, route TEXT, total INTEGER, PRIMARY KEY(day,route));
        CREATE TABLE IF NOT EXISTS studio_moderation (
            kind TEXT, target TEXT, hidden INTEGER NOT NULL, PRIMARY KEY(kind,target)
        );
    """)
    if "actor" not in db.columns(connection, "studio_audit"):
        connection.execute("ALTER TABLE studio_audit ADD COLUMN actor TEXT DEFAULT ''")
    existing = db.columns(connection, "submissions")
    for column, definition in (
        ("image", "TEXT DEFAULT ''"), ("time", "TEXT DEFAULT ''"), ("sample", "INTEGER DEFAULT 0"),
        ("youtube_id", "TEXT NOT NULL DEFAULT ''"), ("media_key", "TEXT DEFAULT ''"), ("revision", "INTEGER NOT NULL DEFAULT 0"),
        ("previous_status", "TEXT DEFAULT ''"),
    ):
        if column not in existing:
            connection.execute(f"ALTER TABLE submissions ADD COLUMN {column} {definition}")
    if os.environ.get("SELAH_SEED_LIBRARY", "1") != "0":
        now = datetime.now(timezone.utc)
        connection.executemany("INSERT OR IGNORE INTO rooms VALUES (?,?,?,?,?,?)", [
            ("morning-prayer","Morning Prayer Circle","Prayer",(now+timedelta(days=1)).replace(hour=7,minute=0,second=0,microsecond=0).isoformat(),"Selah Community","Begin the day with Psalm 23, shared prayer requests, and time to pray together."),
            ("john-study","The Gospel of John","Bible Study",(now+timedelta(days=3)).replace(hour=18,minute=0,second=0,microsecond=0).isoformat(),"Selah Community","Read John 1 together and discuss what it means for Jesus to be called the Word."),
        ])
        for index, item in enumerate(json.loads((ROOT / "sample-library.json").read_text())):
            mime = {"Audio": "audio/mpeg", "Video": "video/mp4"}.get(item["kind"], "")
            connection.execute("""
                INSERT OR IGNORE INTO submissions
                (id,title,author,kind,theme,scripture,body,mime,image,time,status,created,sample)
                VALUES (?,?,?,?,?,?,?,?,?,?,'approved',?,1)
            """, (*[item[key] for key in ("id","title","author","kind","theme","scripture","body")],
                  mime, item["image"], item["time"], f"2000-01-01T00:00:{59-index:02d}+00:00"))


CURRENT = threading.local()  # who is signed in for the request this thread is handling


def audit(connection, action, subject):
    who = getattr(CURRENT, "identity", None)
    connection.execute("INSERT INTO studio_audit(at,action,subject,actor) VALUES (?,?,?,?)",
                       (datetime.now(timezone.utc).isoformat(), action, subject, who["name"] if who else ""))


def hash_password(password, salt):
    return hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt), n=16384, r=8, p=1).hex()


def authentication(connection, data, ip, clean):
    mode = data.get("mode")
    password = clean(data, "password", 128)
    instant = time.monotonic()
    with LOCK:
        expired = [key for key, value in ATTEMPTS.items() if value[0] < instant - 300]
        for key in expired:
            ATTEMPTS.pop(key, None)
        stamp, count = ATTEMPTS.get(ip, (instant, 0))
        if count >= 12:
            return {"error": "Too many sign-in attempts. Try again in five minutes."}, 429
        ATTEMPTS[ip] = (stamp, count+1)
    email = data.get("email", "")
    if mode == "setup":
        code = clean(data, "code", 128)
        if not SETUP_TOKEN or not hmac.compare_digest(code.encode(), SETUP_TOKEN.encode()):
            return {"error": "This owner setup link is invalid."}, 403
        if len(password) < 14:
            raise ValueError("Choose a password with at least 14 characters.")
        salt = secrets.token_hex(16)
        inserted = connection.execute("INSERT OR IGNORE INTO studio_owner VALUES (1,?,?)",
                                      (salt, hash_password(password, salt)))
        if not inserted.rowcount:
            return {"error": "Owner setup is already complete. Sign in with your password."}, 409
        audit(connection, "Owner account configured", "Admin Studio")
    elif isinstance(email, str) and email.strip():
        import staff
        person = staff.sign_in(connection, email, password)
        if not person:
            return {"error": "That email and password don't match. Check them, or ask your admin for a new invitation link."}, 403
        with LOCK:
            ATTEMPTS.pop(ip, None)
        return {"token": start_session(person), "user": person}, 200
    else:
        owner = connection.execute("SELECT salt,verifier FROM studio_owner WHERE id=1").fetchone()
        valid = owner and hmac.compare_digest(hash_password(password, owner["salt"]), owner["verifier"])
        if not valid and not (ADMIN_KEY and hmac.compare_digest(ADMIN_KEY.encode(), password.encode())):
            return {"error": "The password is incorrect."}, 403
    with LOCK:
        ATTEMPTS.pop(ip, None)
    return {"token": start_session(OWNER), "user": OWNER}, 200


OWNER = {"id": "owner", "name": "Owner", "email": "", "role": "owner", "groups": []}


def start_session(person):
    token = secrets.token_urlsafe(32)
    instant = time.monotonic()
    with LOCK:
        for key in [key for key, (expires, _) in SESSIONS.items() if expires < instant]:
            SESSIONS.pop(key, None)
        SESSIONS[token] = (instant + 8*3600, dict(person))
    return token


def identity(header):
    """The signed-in person for an Authorization header, or None."""
    if not header.startswith("Bearer "):
        return None
    with LOCK:
        expires, person = SESSIONS.get(header[7:], (0, None))
    return person if expires > time.monotonic() else None


def end_sessions(user_id):
    with LOCK:
        for key in [key for key, (_, person) in SESSIONS.items() if person["id"] == user_id]:
            SESSIONS.pop(key, None)


def authorized(header, roles=("owner", "admin")):
    person = identity(header)
    return bool(person) and person["role"] in roles


def logout(header):
    with LOCK:
        SESSIONS.pop(header.removeprefix("Bearer "), None)


def record_request(path, status, elapsed):
    if not path.startswith("/api/") or path.startswith(("/api/studio", "/api/view")):
        return
    group = path.split("/")[2].split("?")[0]
    if group not in {"library","narrate","messages","chat","rooms","submit","status","review","review-media","church"}:
        group = "Other API"
    with LOCK:
        values = METRICS[group]
        values[0] += 1
        values[1] += int(400 <= status < 500)
        values[2] += int(status >= 500)
        values[3] += elapsed * 1000


def view(connection, data):
    route = data.get("route")
    if not isinstance(route, str) or route not in VIEW_ROUTES:
        raise ValueError("Unknown page.")
    connection.execute("""INSERT INTO studio_views VALUES (?,?,1)
        ON CONFLICT(day,route) DO UPDATE SET total=studio_views.total+1""",
        (datetime.now(timezone.utc).date().isoformat(), route))


def dashboard(connection):
    day = datetime.now(timezone.utc).date()
    dates = [(day - timedelta(days=offset)).isoformat() for offset in range(13,-1,-1)]
    daily = dict(connection.execute("SELECT day,sum(total) FROM studio_views WHERE day>=? GROUP BY day", (dates[0],)))
    stages = dict(connection.execute("SELECT stage,count(*) FROM studio_contacts WHERE archived=0 GROUP BY stage"))
    status = dict(connection.execute("SELECT status,count(*) FROM submissions GROUP BY status"))
    formats = dict(connection.execute("SELECT kind,count(*) FROM submissions WHERE status='approved' GROUP BY kind"))
    with LOCK:
        performance = [{"name":name,"requests":count,"client":client,"errors":errors,"ms":round(duration/count,1)}
                       for name,(count,client,errors,duration) in sorted(METRICS.items()) if count]
    return {
        "status": status, "formats": formats, "stages": stages,
        "daily": [{"day":date,"total":daily.get(date,0)} for date in dates],
        "pages": [dict(row) for row in connection.execute(
            "SELECT route,sum(total) AS total FROM studio_views WHERE day>=? GROUP BY route ORDER BY total DESC LIMIT 8", (dates[0],))],
        "performance": performance,
        "audit": [dict(row) for row in connection.execute("SELECT at,action,subject,actor FROM studio_audit ORDER BY id DESC LIMIT 20")],
    }


def contacts(connection):
    return [dict(row) for row in connection.execute("SELECT * FROM studio_contacts ORDER BY archived,updated DESC")]


def save_contact(connection, data, clean, now):
    identifier = clean(data,"id",40,0)
    name, email = clean(data,"name",100), clean(data,"email",160,0)
    if email and not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+",email):
        raise ValueError("Enter a valid email address.")
    stage = clean(data,"stage",25)
    if stage not in STAGES:
        raise ValueError("Choose a contact stage.")
    values = (name,email,clean(data,"role",60,0),stage,clean(data,"notes",5000,0),now())
    if identifier:
        changed = connection.execute("UPDATE studio_contacts SET name=?,email=?,role=?,stage=?,notes=?,updated=? WHERE id=?", (*values,identifier))
        if not changed.rowcount:
            raise ValueError("Contact not found.")
    else:
        identifier = secrets.token_hex(16)
        connection.execute("INSERT INTO studio_contacts(id,name,email,role,stage,notes,updated) VALUES (?,?,?,?,?,?,?)", (identifier,*values))
    audit(connection,"Saved contact",name)
    return {"id": identifier}


def archive_contact(connection, data, clean):
    identifier = clean(data, "id", 40)
    contact = connection.execute("SELECT name FROM studio_contacts WHERE id=?", (identifier,)).fetchone()
    if not contact or type(data.get("hidden")) is not bool:
        raise ValueError("Choose an available contact.")
    connection.execute("UPDATE studio_contacts SET archived=? WHERE id=?", (int(data["hidden"]),identifier))
    audit(connection, "Archived contact" if data["hidden"] else "Restored contact",contact["name"])
    return {"ok": True}


def hidden(connection, kind, target):
    return bool(connection.execute(
        "SELECT 1 FROM studio_moderation WHERE kind=? AND target=? AND hidden=1", (kind,str(target))
    ).fetchone())


def community(connection):
    return {
        "gatherings": [dict(row) for row in connection.execute("""
            SELECT r.*,coalesce(m.hidden,0) AS hidden FROM rooms r
            LEFT JOIN studio_moderation m ON m.kind='gathering' AND m.target=r.id ORDER BY start DESC LIMIT 150
        """)],
        "groups": [dict(row) for row in connection.execute("""
            SELECT r.*,coalesce(m.hidden,0) AS hidden FROM chat_rooms r
            LEFT JOIN studio_moderation m ON m.kind='group' AND m.target=r.id ORDER BY created DESC LIMIT 150
        """)],
        "messages": [dict(row) for row in connection.execute("""
            SELECT p.id,p.author,p.body,p.filename,p.created,r.name,coalesce(m.hidden,0) AS hidden
            FROM chat_posts p JOIN chat_rooms r ON r.id=p.room
            LEFT JOIN studio_moderation m ON m.kind='message' AND m.target=CAST(p.id AS TEXT)
            ORDER BY p.id DESC LIMIT 100
        """)],
        "discussion": [dict(row) for row in connection.execute("""
            SELECT p.id,p.author,p.body,p.created,p.target,coalesce(m.hidden,0) AS hidden
            FROM messages p
            LEFT JOIN studio_moderation m ON m.kind='discussion' AND m.target=CAST(p.id AS TEXT)
            ORDER BY p.id DESC LIMIT 100
        """)],
    }


def moderate(connection, data, clean):
    kind, identifier = clean(data,"kind",15), clean(data,"id",80)
    targets = {"gathering":("rooms","title"),"group":("chat_rooms","name"),
               "message":("chat_posts","author"),"discussion":("messages","author")}
    if kind not in targets or type(data.get("hidden")) is not bool:
        raise ValueError("Choose a valid moderation action.")
    table, name = targets[kind]
    target = connection.execute(f"SELECT {name} FROM {table} WHERE id=?", (identifier,)).fetchone()
    if not target:
        raise ValueError("This community item is unavailable.")
    connection.execute("INSERT INTO studio_moderation VALUES (?,?,?) ON CONFLICT(kind,target) DO UPDATE SET hidden=excluded.hidden",
                       (kind,identifier,int(data["hidden"])))
    audit(connection,("Hid " if data["hidden"] else "Restored ")+kind,target[name])
    return {"ok": True}


def save_gathering(connection, data, clean):
    identifier = clean(data,"id",40,0)
    title, kind = clean(data,"title",100), clean(data,"kind",20)
    start = datetime.fromisoformat(clean(data,"start",40))
    if kind not in {"Prayer","Bible Study"} or start.tzinfo is None:
        raise ValueError("Choose a valid format and date.")
    if not identifier and start <= datetime.now(timezone.utc):
        raise ValueError("Choose a future date and time.")
    values = (title,kind,start.astimezone(timezone.utc).isoformat(),clean(data,"host",55),clean(data,"description",700))
    if identifier:
        if not connection.execute("UPDATE rooms SET title=?,kind=?,start=?,host=?,description=? WHERE id=?", (*values,identifier)).rowcount:
            raise ValueError("Gathering not found.")
    else:
        identifier = secrets.token_hex(12)
        connection.execute("INSERT INTO rooms VALUES (?,?,?,?,?,?)",(identifier,*values))
    audit(connection,"Saved gathering",title)
    return {"id":identifier}
