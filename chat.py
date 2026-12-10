import base64
import hashlib
import io
import re
import secrets

import zipfile
from pathlib import Path

FILE_LIMIT = 12 * 1024 * 1024
EMOJI = ("❤️", "🙏", "🙌", "😂", "✨", "👍", "🎶", "🔥")
ART = {
    "amen", "peace", "joy", "grace", "worship", "praying",
    "coffee-study", "psalm-playlist", "group-chat-amen",
}
ROOMS = (
    ("commons", "The Commons", "Community", "Meet someone new, share a little joy, and catch up with the Selah community."),
    ("scripture-together", "Scripture Together", "Bible study", "Share study notes, questions, and passages you are reading."),
    ("prayer-circle", "Prayer Circle", "Prayer", "Share prayer requests and encourage one another."),
    ("worship-room", "Worship Room", "Music", "Trade songs, share recordings, and talk about worship."),
)
CATEGORIES = {row[2] for row in ROOMS}
TYPES = {
    ".jpg": ("image/jpeg", lambda b: b.startswith(b"\xff\xd8\xff")),
    ".jpeg": ("image/jpeg", lambda b: b.startswith(b"\xff\xd8\xff")),
    ".png": ("image/png", lambda b: b.startswith(b"\x89PNG\r\n\x1a\n")),
    ".gif": ("image/gif", lambda b: b.startswith((b"GIF87a", b"GIF89a"))),
    ".webp": ("image/webp", lambda b: b.startswith(b"RIFF") and b[8:12] == b"WEBP"),
    ".mp3": ("audio/mpeg", lambda b: b.startswith(b"ID3") or (len(b) > 2 and b[0] == 255 and b[1] & 224 == 224)),
    ".wav": ("audio/wav", lambda b: b.startswith(b"RIFF") and b[8:12] == b"WAVE"),
    ".ogg": ("audio/ogg", lambda b: b.startswith(b"OggS")),
    ".m4a": ("audio/mp4", lambda b: b[4:8] == b"ftyp"),
    ".mp4": ("video/mp4", lambda b: b[4:8] == b"ftyp"),
    ".webm": ("video/webm", lambda b: b.startswith(bytes.fromhex("1a45dfa3"))),
    ".pdf": ("application/pdf", lambda b: b.startswith(b"%PDF-")),
    ".txt": ("text/plain", lambda b: "\0" not in b.decode("utf-8")),
    ".csv": ("text/csv", lambda b: "\0" not in b.decode("utf-8")),
}
OFFICE = {
    ".docx": ("application/vnd.openxmlformats-officedocument.wordprocessingml.document", "word/document.xml"),
    ".xlsx": ("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "xl/workbook.xml"),
    ".pptx": ("application/vnd.openxmlformats-officedocument.presentationml.presentation", "ppt/presentation.xml"),
}


def setup(connection):
    connection.executescript("""
        CREATE TABLE IF NOT EXISTS chat_rooms (
            id TEXT PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL,
            description TEXT NOT NULL, created TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS chat_posts (
            id INTEGER PRIMARY KEY AUTOINCREMENT, room TEXT NOT NULL, author TEXT NOT NULL,
            actor TEXT NOT NULL, body TEXT NOT NULL, created TEXT NOT NULL, reply_to INTEGER,
            sticker TEXT NOT NULL, track TEXT NOT NULL, filename TEXT, mime TEXT, content BLOB,
            nonce TEXT, UNIQUE(actor, nonce)
        );
        CREATE INDEX IF NOT EXISTS chat_posts_room ON chat_posts(room, id);
        CREATE TABLE IF NOT EXISTS chat_reactions (
            post INTEGER NOT NULL, actor TEXT NOT NULL, emoji TEXT NOT NULL,
            PRIMARY KEY(post, actor, emoji)
        );
    """)
    connection.executemany("INSERT OR IGNORE INTO chat_rooms VALUES (?,?,?,?, '1970-01-01')", ROOMS)


def identity(value):
    if not re.fullmatch(r"[a-f0-9]{48}", value):
        return ""
    return hashlib.sha256(value.encode()).hexdigest()


def rooms(connection):
    return [dict(row) for row in connection.execute("SELECT * FROM chat_rooms WHERE id NOT IN (SELECT target FROM studio_moderation WHERE kind='group' AND hidden=1) ORDER BY created, id")]


def create_room(connection, data, clean, now):
    category = clean(data, "category", 20)
    if category not in CATEGORIES:
        raise ValueError("Choose a group category.")
    room = secrets.token_hex(10)
    connection.execute("INSERT INTO chat_rooms VALUES (?,?,?,?,?)", (
        room, clean(data, "name", 55), category, clean(data, "description", 240, 0), now(),
    ))
    return {"id": room}


def posts(connection, room, actor, before):
    rows = connection.execute("""
        SELECT p.id,p.author,p.body,p.created,p.reply_to,p.sticker,p.track,p.filename,p.mime,
               p.actor,r.author AS reply_author,substr(r.body,1,140) AS reply_body
        FROM chat_posts p LEFT JOIN chat_posts r ON r.id=p.reply_to AND r.room=p.room AND CAST(r.id AS TEXT) NOT IN (SELECT target FROM studio_moderation WHERE kind='message' AND hidden=1)
        WHERE p.room=? AND p.id<? AND CAST(p.id AS TEXT) NOT IN (SELECT target FROM studio_moderation WHERE kind='message' AND hidden=1) ORDER BY p.id DESC LIMIT 51
    """, (room, before)).fetchall()
    visible = rows[:50]
    results = {}
    for row in reversed(visible):
        item = dict(row)
        item["mine"] = bool(actor and item.pop("actor") == actor)
        item.pop("actor", None)
        item["reactions"] = []
        results[item["id"]] = item
    if results:
        marks = ",".join("?" for _ in results)
        for reaction in connection.execute(
            f"SELECT post,emoji,count(*) AS count,max(CASE WHEN actor=? THEN 1 ELSE 0 END) AS mine FROM chat_reactions WHERE post IN ({marks}) GROUP BY post,emoji",
            (actor, *results),
        ):
            results[reaction["post"]]["reactions"].append({
                "emoji": reaction["emoji"], "count": reaction["count"], "mine": bool(reaction["mine"]),
            })
    removed = [row[0] for row in connection.execute("""
        SELECT p.id FROM studio_moderation m JOIN chat_posts p ON CAST(p.id AS TEXT)=m.target
        WHERE m.kind='message' AND m.hidden=1 AND p.room=?
    """,(room,))]
    return {"posts": list(results.values()), "older": len(rows) > len(visible), "removed": removed}


def attachment(data, clean):
    filename = clean(data, "filename", 150, 0)
    encoded = data.get("file")
    if not filename and not encoded:
        return None, None, None
    if not filename or not isinstance(encoded, str) or len(encoded) > FILE_LIMIT * 4 // 3 + 8:
        raise ValueError("Choose a file up to 12 MB.")
    filename = re.sub(r"[\x00-\x1f\x7f/\\]", "_", filename)
    extension = Path(filename).suffix.lower()
    raw = base64.b64decode(encoded, validate=True)
    if not 0 < len(raw) <= FILE_LIMIT:
        raise ValueError("Choose a file up to 12 MB.")
    if extension in TYPES:
        mime, check = TYPES[extension]
        valid = check(raw)
    elif extension in OFFICE:
        mime, part = OFFICE[extension]
        try:
            with zipfile.ZipFile(io.BytesIO(raw)) as doc:
                valid = part in doc.namelist() and "[Content_Types].xml" in doc.namelist()
        except zipfile.BadZipFile:
            valid = False
    else:
        raise ValueError("Choose an image, video, audio file, PDF, Word, Excel, PowerPoint, CSV, or text file.")
    if not valid:
        raise ValueError("The file contents don’t match its extension.")
    return filename, mime, raw


def add_post(connection, room, actor, data, clean, now):
    nonce = clean(data, "nonce", 36)
    if not re.fullmatch(r"[a-f0-9-]{36}", nonce):
        raise ValueError("Refresh the chat and try again.")
    body = clean(data, "body", 3000, 0)
    sticker = clean(data, "sticker", 40, 0)
    track = clean(data, "track", 40, 0)
    filename, mime, raw = attachment(data, clean)
    if not (body or sticker or track or filename):
        raise ValueError("Write a message or add something to share.")
    if sticker and sticker not in ART:
        raise ValueError("Choose a sticker or comic from the picker.")
    if track:
        track_row = connection.execute(
            "SELECT 1 FROM submissions WHERE id=? AND kind='Audio' AND status='approved'", (track,)
        ).fetchone()
        if not track_row:
            raise ValueError("Choose a published audio resource.")
    reply_to = data.get("reply_to")
    if reply_to is not None and (
        type(reply_to) is not int or not 0 < reply_to < 2**63 or not connection.execute(
            "SELECT 1 FROM chat_posts WHERE room=? AND id=?", (room, reply_to)
        ).fetchone()
    ):
        raise ValueError("That reply is no longer available in this group.")
    connection.execute("""
        INSERT INTO chat_posts(room,author,actor,body,created,reply_to,sticker,track,filename,mime,content,nonce)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(actor,nonce) DO NOTHING
    """, (room, clean(data, "author", 55), actor, body, now(), reply_to, sticker, track, filename, mime, raw, nonce))
    post = connection.execute("SELECT id FROM chat_posts WHERE actor=? AND nonce=?", (actor, nonce)).fetchone()
    return {"id": post["id"]}


def react(connection, room, actor, data):
    post = data.get("post")
    emoji = data.get("emoji")
    active = data.get("active")
    if type(post) is not int or not 0 < post < 2**63 or emoji not in EMOJI or type(active) is not bool:
        raise ValueError("Choose a reaction.")
    if not connection.execute("SELECT 1 FROM chat_posts WHERE room=? AND id=?", (room, post)).fetchone():
        raise ValueError("That message is no longer available in this group.")
    if active:
        connection.execute("INSERT OR IGNORE INTO chat_reactions VALUES (?,?,?)", (post, actor, emoji))
    else:
        connection.execute("DELETE FROM chat_reactions WHERE post=? AND actor=? AND emoji=?", (post, actor, emoji))
    reactions = connection.execute(
        "SELECT emoji,count(*) AS count,max(CASE WHEN actor=? THEN 1 ELSE 0 END) AS mine FROM chat_reactions WHERE post=? GROUP BY emoji",
        (actor, post),
    )
    return {"reactions": [
        {"emoji": item["emoji"], "count": item["count"], "mine": bool(item["mine"])}
        for item in reactions
    ]}
