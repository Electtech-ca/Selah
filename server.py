import base64
import binascii
import hmac
import io
import json
import mimetypes
import os
import re
import secrets
import time
from datetime import datetime, timezone
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, quote, urlsplit

import chat
import church
import db as database
import staff
import studio
from narration import VOICES, render_narration

ROOT = Path(__file__).resolve().parent
DATA = database.DATA
DATA.mkdir(parents=True, exist_ok=True)
KEY = os.environ.get("SELAH_REVIEW_KEY", "")
MAX_FILE = 20 * 1024 * 1024
THEMES = {"Faith", "Prayer", "Spiritual Growth", "Hope", "Worship", "Family", "Bible Study", "Testimony"}
MEDIA = {"Audio": {"audio/mpeg", "audio/wav", "audio/ogg", "audio/mp4"}, "Video": {"video/mp4", "video/webm"}}

def db():
    return database.connect()

with db() as connection:
    connection.executescript("""
    CREATE TABLE IF NOT EXISTS submissions (
      id TEXT PRIMARY KEY, title TEXT, author TEXT, kind TEXT, theme TEXT, scripture TEXT,
      body TEXT, mime TEXT, status TEXT, note TEXT DEFAULT '', created TEXT
    );
    CREATE TABLE IF NOT EXISTS rooms (id TEXT PRIMARY KEY, title TEXT, kind TEXT, start TEXT, host TEXT, description TEXT);
    CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY, target TEXT, author TEXT, body TEXT, created TEXT);
    """)
    chat.setup(connection)
    studio.setup(connection)
    church.setup(connection)
    staff.setup(connection)

def now():
    return datetime.now(timezone.utc).isoformat()

def clean(data, field, maximum, minimum=1):
    value = data.get(field, "")
    if not isinstance(value, str) or not minimum <= len(value.strip()) <= maximum:
        raise ValueError(f"Check the {field} field ({minimum}–{maximum} characters).")
    return value.strip()

def discussion_visible(connection, target):
    if target == "prayer-wall":
        return True
    room = connection.execute("SELECT 1 FROM rooms WHERE id=?", (target,)).fetchone()
    if room:
        return not studio.hidden(connection,"gathering",target)
    return bool(connection.execute("SELECT 1 FROM submissions WHERE id=? AND status='approved'", (target,)).fetchone())

class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT / "public", **kwargs)

    def handle_one_request(self):
        self.request_started = time.monotonic()
        super().handle_one_request()

    def log_request(self, code="-", size="-"):
        if isinstance(code, int) and hasattr(self, "path"):
            studio.record_request(urlsplit(self.path).path, code, time.monotonic()-self.request_started)
        super().log_request(code, size)

    def end_headers(self):
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")
        super().end_headers()

    def reply(self, data, status=200):
        result = json.dumps(data, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(result)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(result)

    def authorized(self):
        token = self.headers.get("Authorization", "").encode()
        return bool(KEY) and hmac.compare_digest(token, f"Bearer {KEY}".encode())

    def do_HEAD(self):
        match = re.fullmatch(r"/chat-file/([1-9][0-9]{0,17})", urlsplit(self.path).path)
        if match:
            return self.chat_file(int(match[1]), head=True)
        return super().do_HEAD()

    def signed_in(self):
        """Who is signed in to the Admin Portal for this request (also recorded for the audit log)."""
        person = studio.identity(self.headers.get("Authorization", ""))
        studio.CURRENT.identity = person
        return person

    def do_GET(self):
        self.signed_in()
        url = urlsplit(self.path)
        path = url.path
        match = re.fullmatch(r"/chat-file/([1-9][0-9]{0,17})", path)
        if match:
            return self.chat_file(int(match[1]))
        if path.startswith("/api/studio/"):
            return self.studio_get(path)
        if path.startswith("/api/chat"):
            return self.chat_get(path, parse_qs(url.query))
        if path.startswith("/api/church/"):
            return self.church_get(path, parse_qs(url.query))
        if path.startswith("/media/"):
            return self.media(path.removeprefix("/media/"))
        if path.startswith("/api/review-media/"):
            return self.media(path.removeprefix("/api/review-media/"), self.authorized())
        if not path.startswith("/api/"):
            return super().do_GET()
        with db() as connection:
            if path == "/api/library":
                query = "SELECT id,title,author,kind,theme,scripture,body,mime,image,time,sample,youtube_id FROM submissions WHERE status='approved' ORDER BY created DESC"
                return self.reply([dict(row) for row in connection.execute(query)])
            if path == "/api/rooms":
                return self.reply([dict(row) for row in connection.execute("SELECT * FROM rooms WHERE id NOT IN (SELECT target FROM studio_moderation WHERE kind='gathering' AND hidden=1) ORDER BY start LIMIT 300")])
            if path == "/api/review":
                if not self.authorized():
                    return self.reply({"error": "A reviewer key is required."}, 403)
                return self.reply([dict(row) for row in connection.execute("SELECT * FROM submissions ORDER BY created DESC LIMIT 300")])
            match = re.fullmatch(r"/api/(status|messages)/([a-zA-Z0-9-]{1,80})", path)
            if match:
                route, target = match.groups()
                if route == "status":
                    row = connection.execute("SELECT status,note FROM submissions WHERE id=?", (target,)).fetchone()
                    return self.reply(dict(row) if row else {"error": "Submission not found."}, 200 if row else 404)
                if not discussion_visible(connection,target):
                    return self.reply({"error": "Discussion unavailable."},404)
                rows = connection.execute("SELECT author,body,created FROM messages WHERE target=? AND CAST(id AS TEXT) NOT IN (SELECT target FROM studio_moderation WHERE kind='discussion' AND hidden=1) ORDER BY id DESC LIMIT 100", (target,))
                return self.reply([dict(row) for row in reversed(list(rows))])
        self.reply({"error": "Not found."}, 404)

    def media(self, identifier, reviewer=False):
        if not re.fullmatch(r"[a-z0-9-]{1,40}", identifier):
            return self.send_error(404)
        with db() as connection:
            row = connection.execute("SELECT mime,status,media_key,sample FROM submissions WHERE id=?", (identifier,)).fetchone()
        if not row or not row["mime"] or (row["status"] != "approved" and not reviewer):
            return self.send_error(404)
        filename = studio.SAMPLES.get(identifier) if row["sample"] and not row["media_key"] else None
        path = ROOT / "media-samples" / filename if filename else DATA / (row["media_key"] or identifier)
        if not path.is_file():
            return self.send_error(404)
        self.stream(path, row["mime"])

    def stream(self, path, mime):
        with path.open("rb") as file:
            self.stream_file(file, path.stat().st_size, mime)

    def stream_file(self, file, size, mime, disposition=None, head=False):
        start, end = 0, size - 1
        range_header = self.headers.get("Range")
        if range_header:
            match = re.fullmatch(r"bytes=(\d*)-(\d*)", range_header)
            if not match or not any(match.groups()):
                return self.send_error(416)
            lo, hi = match.groups()
            start = int(lo) if lo else max(0, size - int(hi))
            end = min(end, int(hi)) if lo and hi else end
            if start > end:
                return self.send_error(416)
        self.send_response(206 if range_header else 200)
        self.send_header("Content-Type", mime)
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Cache-Control", "no-store")
        if disposition:
            self.send_header("Content-Disposition", disposition)
        if range_header:
            self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        self.send_header("Content-Length", str(end - start + 1))
        self.end_headers()
        if head:
            return
        file.seek(start)
        remaining = end - start + 1
        while remaining:
            chunk = file.read(min(remaining, 65536))
            if not chunk:
                break
            try:
                self.wfile.write(chunk)
            except (BrokenPipeError, ConnectionResetError):
                break
            remaining -= len(chunk)

    def chat_file(self, post, head=False):
        with db() as connection:
            row = connection.execute("SELECT filename,mime,content FROM chat_posts WHERE id=? AND content IS NOT NULL                 AND CAST(id AS TEXT) NOT IN (SELECT target FROM studio_moderation WHERE kind='message' AND hidden=1)                 AND room NOT IN (SELECT target FROM studio_moderation WHERE kind='group' AND hidden=1)", (post,)).fetchone()
        if not row:
            return self.send_error(404)
        viewable = row["mime"].startswith(("audio/", "video/", "image/"))
        disposition = "inline" if viewable else "attachment"
        disposition += "; filename*=UTF-8''" + quote(row["filename"], safe="")
        self.stream_file(io.BytesIO(row["content"]), len(row["content"]), row["mime"], disposition, head)

    def chat_get(self, path, query):
        with db() as connection:
            if path == "/api/chat/rooms":
                return self.reply(chat.rooms(connection))
            match = re.fullmatch(r"/api/chat/rooms/([a-z0-9-]{1,30})", path)
            if not match or studio.hidden(connection,"group",match[1]) or not connection.execute("SELECT 1 FROM chat_rooms WHERE id=?", (match[1],)).fetchone():
                return self.reply({"error": "Group not found."}, 404)
            before = query.get("before", [""])[0]
            if before and not re.fullmatch(r"[1-9][0-9]{0,17}", before):
                return self.reply({"error": "Invalid message cursor."}, 400)
            actor = chat.identity(self.headers.get("X-Chat-Client", ""))
            return self.reply(chat.posts(connection, match[1], actor, int(before) if before else 2**63 - 1))

    def chat_post(self, path, data):
        actor = chat.identity(self.headers.get("X-Chat-Client", ""))
        if not actor:
            return self.reply({"error": "Reload the chat and try again."}, 400)
        with db() as connection:
            if path == "/api/chat/rooms":
                result = chat.create_room(connection, data, clean, now)
            else:
                match = re.fullmatch(r"/api/chat/rooms/([a-z0-9-]{1,30})/(posts|reactions)", path)
                if not match or studio.hidden(connection,"group",match[1]) or not connection.execute("SELECT 1 FROM chat_rooms WHERE id=?", (match[1],)).fetchone():
                    return self.reply({"error": "Group not found."}, 404)
                if match[2] == "reactions":
                    result = chat.react(connection, match[1], actor, data)
                else:
                    result = chat.add_post(connection, match[1], actor, data, clean, now)
        self.reply(result, 201)

    def do_POST(self):
        self.signed_in()
        path = urlsplit(self.path).path
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length < MAX_FILE * 1.4:
                return self.reply({"error": "Request is empty or exceeds the 20 MB file limit."}, 413)
            if path.startswith("/api/studio/") and path not in {"/api/studio/session","/api/studio/content"} and length > 32768:
                return self.reply({"error": "Admin request is too large."}, 413)
            if path == "/api/studio/content" and not self.studio_authorized():
                return self.studio_denied()
            if path.startswith("/api/church/") and length > 65536:
                return self.reply({"error": "Request is too large."}, 413)
            if path in {"/api/narrate","/api/view","/api/studio/session","/api/studio/join","/api/church/register","/api/church/member-login"} and length > 4096:
                return self.reply({"error": "Request is too long."}, 413)
            if self.headers.get_content_type() != "application/json":
                return self.reply({"error": "Expected JSON."}, 415)
            data = json.loads(self.rfile.read(length))
            if not isinstance(data, dict):
                raise ValueError("Expected a JSON object.")
            if path.startswith("/api/studio/"):
                return self.studio_post(path, data)
            if path == "/api/view":
                with db() as connection:
                    studio.view(connection,data)
                return self.reply({"ok": True},201)
            if path == "/api/narrate":
                return self.narrate(data)
            if path.startswith("/api/chat/"):
                return self.chat_post(path, data)
            if path.startswith("/api/church/"):
                return self.church_post(path, data)
            with db() as connection:
                if path == "/api/submit":
                    result = self.submit(connection, data)
                elif path == "/api/rooms":
                    identifier = secrets.token_hex(12)
                    kind = clean(data, "kind", 20)
                    if kind not in {"Prayer", "Bible Study"}:
                        raise ValueError("Choose prayer or Bible study.")
                    start = datetime.fromisoformat(clean(data, "start", 40))
                    if start.tzinfo is None or start <= datetime.now(timezone.utc):
                        raise ValueError("Choose a future date and time.")
                    connection.execute("INSERT INTO rooms VALUES (?,?,?,?,?,?)", (identifier, clean(data, "title", 100), kind, start.astimezone(timezone.utc).isoformat(), clean(data, "host", 55), clean(data, "description", 700)))
                    result = {"id": identifier}
                elif path == "/api/review":
                    if not self.authorized():
                        return self.reply({"error": "A reviewer key is required."}, 403)
                    status = clean(data, "status", 10)
                    if status not in {"approved", "rejected"}:
                        raise ValueError("Choose a review decision.")
                    note = clean(data, "note", 800, 1 if status == "rejected" else 0)
                    changed = connection.execute("UPDATE submissions SET status=?,note=?,revision=revision+1 WHERE id=? AND status='pending'", (status, note, clean(data, "id", 40)))
                    if changed.rowcount != 1:
                        return self.reply({"error": "Submission is no longer pending."}, 409)
                    studio.audit(connection,"Reviewed submission",clean(data,"id",40))
                    result = {"status": status}
                elif re.fullmatch(r"/api/messages/[a-zA-Z0-9-]{1,80}", path):
                    target = path.rsplit("/", 1)[-1]
                    if not discussion_visible(connection,target):
                        return self.reply({"error": "Discussion unavailable."},404)
                    connection.execute("INSERT INTO messages(target,author,body,created) VALUES (?,?,?,?)", (target, clean(data, "author", 55), clean(data, "body", 1500), now()))
                    result = {"ok": True}
                else:
                    return self.reply({"error": "Not found."}, 404)
            self.reply(result, 201)
        except (ValueError, TypeError, UnicodeError, binascii.Error) as error:
            self.reply({"error": str(error)}, 400)

    def narrate(self, data):
        text = clean(data, "text", 420)
        voice = clean(data, "voice", 12)
        if voice not in VOICES:
            raise ValueError("Choose an available narration voice.")
        try:
            audio = render_narration(text, voice)
        except Exception as error:
            self.log_error("Narration failed: %s", error)
            return self.reply({"error": "Narration is temporarily unavailable."}, 503)
        self.send_response(200)
        self.send_header("Content-Type", "audio/wav")
        self.send_header("Content-Length", str(len(audio)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        try:
            self.wfile.write(audio)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def content_fields(self, data):
        title, author = clean(data, "title", 120), clean(data, "author", 55)
        kind, theme = clean(data, "kind", 12), clean(data, "theme", 30)
        scripture = clean(data, "scripture", 160, 3)
        body = clean(data, "body", 24000, 40)
        if theme not in THEMES or kind not in {"Article", *MEDIA}:
            raise ValueError("Choose a valid theme and format.")
        return title,author,kind,theme,scripture,body

    def media_upload(self,data,kind):
        if kind in MEDIA:
            mime = clean(data, "mime", 40)
            if mime not in MEDIA[kind]:
                raise ValueError("Use MP3, WAV, OGG or M4A for audio, or MP4 or WebM for video.")
            raw = base64.b64decode(clean(data, "file", MAX_FILE * 4 // 3 + 8), validate=True)
            if not 0 < len(raw) <= MAX_FILE:
                raise ValueError("Choose a media file of up to 20 MB.")
            signatures = {
                "audio/mpeg": raw.startswith(b"ID3") or (len(raw) > 2 and raw[0] == 255 and raw[1] & 224 == 224),
                "audio/wav": raw.startswith(b"RIFF") and raw[8:12] == b"WAVE",
                "audio/ogg": raw.startswith(b"OggS"),
                "audio/mp4": raw[4:8] == b"ftyp",
                "video/mp4": raw[4:8] == b"ftyp",
                "video/webm": raw.startswith(bytes.fromhex("1a45dfa3")),
            }
            if not signatures[mime]:
                raise ValueError("The file contents do not match the selected media format.")
            return mime, raw
        return "", None

    def youtube_source(self,data,kind):
        identifier = clean(data,"youtube_id",11,0)
        if identifier and (
            kind != "Video" or data.get("file") or not re.fullmatch(r"[A-Za-z0-9_-]{11}",identifier)
        ):
            raise ValueError("Choose either a YouTube video or an uploaded video file.")
        return identifier

    def submit(self, connection, data):
        if data.get("attest") is not True:
            raise ValueError("Confirm the submission standard before continuing.")
        identifier = secrets.token_hex(16)
        fields = self.content_fields(data)
        youtube_id = self.youtube_source(data,fields[2])
        mime, raw = ("",None) if youtube_id else self.media_upload(data,fields[2])
        if raw is not None:
            (DATA / identifier).write_bytes(raw)
        connection.execute("INSERT INTO submissions(id,title,author,kind,theme,scripture,body,mime,youtube_id,status,created) VALUES (?,?,?,?,?,?,?,?,?,?,?)", (identifier,*fields,mime,youtube_id,"pending",now()))
        return {"id": identifier, "status": "pending"}

    def studio_denied(self):
        if self.signed_in():
            return self.reply({"error": "This part of the Admin Portal is for church admins. Ask the owner if you need it."},403)
        return self.reply({"error": "Sign in to the Admin Portal."},401)

    def studio_authorized(self):
        return studio.authorized(self.headers.get("Authorization",""))

    def studio_get(self,path):
        if path == "/api/studio/me":
            person = self.signed_in()
            return self.reply(person) if person else self.reply({"error": "Sign in to the Admin Portal."},401)
        if path.startswith("/api/studio/join/"):
            with db() as connection:
                row = staff.invitation(connection, path.removeprefix("/api/studio/join/"))
                if not row:
                    return self.reply({"error": "This invitation link has expired or was already used. Ask your admin for a new one."},404)
                return self.reply({"name": row["name"], "email": row["email"], "role": row["role"]})
        if not self.studio_authorized():
            return self.studio_denied()
        if path.startswith("/api/studio/media/"):
            return self.media(path.rsplit("/",1)[-1],True)
        with db() as connection:
            if path == "/api/studio/dashboard":
                return self.reply(studio.dashboard(connection))
            if path == "/api/studio/content":
                return self.reply([dict(row) for row in connection.execute("SELECT * FROM submissions ORDER BY created DESC")])
            if path == "/api/studio/contacts":
                return self.reply(studio.contacts(connection))
            if path == "/api/studio/community":
                return self.reply(studio.community(connection))
            if path == "/api/studio/team":
                return self.reply(staff.team(connection))
        return self.reply({"error": "Admin page not found."},404)

    def studio_post(self,path,data):
        with db() as connection:
            if path == "/api/studio/session":
                result,status = studio.authentication(connection,data,self.client_address[0],clean)
                connection.commit()
                return self.reply(result,status)
            if path == "/api/studio/join":
                try:
                    person = staff.join(connection,data,clean)
                except PermissionError as error:
                    return self.reply({"error": str(error)},403)
                studio.CURRENT.identity = person
                studio.audit(connection,"Joined the team",person["name"])
                return self.reply({"token": studio.start_session(person), "user": person},201)
            if path == "/api/studio/logout" and self.signed_in():
                studio.logout(self.headers.get("Authorization",""))
                return self.reply({"ok":True},201)
            if not self.studio_authorized():
                return self.studio_denied()
            if path == "/api/studio/team":
                result = staff.save(connection,data,clean,studio.audit)
                studio.end_sessions(result["id"])
            elif path == "/api/studio/team-invite":
                result = staff.invite(connection,data,studio.audit)
            elif path == "/api/studio/team-active":
                result = staff.set_active(connection,data,studio.audit)
                studio.end_sessions(data["id"])
            elif path == "/api/studio/content":
                result = self.save_content(connection,data)
            elif path == "/api/studio/archive":
                result = self.archive_content(connection,data)
            elif path == "/api/studio/contacts":
                result = studio.save_contact(connection,data,clean,now)
            elif path == "/api/studio/contact-archive":
                result = studio.archive_contact(connection,data,clean)
            elif path == "/api/studio/moderation":
                result = studio.moderate(connection,data,clean)
            elif path == "/api/studio/gatherings":
                result = studio.save_gathering(connection,data,clean)
            elif path == "/api/studio/groups":
                identifier = clean(data,"id",40,0)
                name,category = clean(data,"name",55),clean(data,"category",20)
                description = clean(data,"description",240,0)
                if category not in chat.CATEGORIES:
                    raise ValueError("Choose a group category.")
                if identifier:
                    if not connection.execute("UPDATE chat_rooms SET name=?,category=?,description=? WHERE id=?", (name,category,description,identifier)).rowcount:
                        raise ValueError("Group not found.")
                else:
                    identifier = chat.create_room(connection,data,clean,now)["id"]
                studio.audit(connection,"Saved group",name)
                result = {"id":identifier}
            else:
                return self.reply({"error":"Admin action not found."},404)
        return self.reply(result,201)

    def save_content(self,connection,data):
        identifier = clean(data,"id",40,0)
        fields = self.content_fields(data)
        title,_,kind,_,_,_ = fields
        status = clean(data,"status",12)
        if status not in {"draft","pending","approved","rejected"}:
            raise ValueError("Choose a supported publishing status.")
        if status == "approved" and data.get("attest") is not True:
            raise ValueError("Confirm doctrinal approval and rights before publishing.")
        note = clean(data,"note",800,1 if status=="rejected" else 0)
        connection.execute("BEGIN IMMEDIATE")
        existing = connection.execute("SELECT * FROM submissions WHERE id=?", (identifier,)).fetchone() if identifier else None
        if identifier and (not existing or existing["revision"] != data.get("revision") or existing["status"]=="archived"):
            raise ValueError("This resource changed. Refresh before editing.")
        identifier = identifier or secrets.token_hex(16)
        media_key, mime, raw = "", "", None
        youtube_id = self.youtube_source(data,kind)
        if kind in MEDIA and not youtube_id:
            if data.get("file"):
                mime,raw = self.media_upload(data,kind)
                media_key = secrets.token_hex(16)
            elif existing and existing["kind"]==kind:
                media_key,mime = existing["media_key"],existing["mime"]
                if "youtube_id" not in data:
                    youtube_id = existing["youtube_id"]
            if not mime and not youtube_id and status != "draft":
                raise ValueError("Add a media file or YouTube video before submitting or publishing.")
        try:
            if raw is not None:
                (DATA / media_key).write_bytes(raw)
            if existing:
                connection.execute("""
                    UPDATE submissions SET title=?,author=?,kind=?,theme=?,scripture=?,body=?,
                    mime=?,media_key=?,youtube_id=?,status=?,note=?,sample=CASE WHEN ? THEN 0 ELSE sample END,revision=revision+1 WHERE id=?
                """,(*fields,mime,media_key,youtube_id,status,note,raw is not None or bool(youtube_id),identifier))
            else:
                connection.execute("""
                    INSERT INTO submissions(id,title,author,kind,theme,scripture,body,mime,media_key,youtube_id,status,note,created)
                    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
                """,(identifier,*fields,mime,media_key,youtube_id,status,note,now()))
            studio.audit(connection,"Saved "+status+" resource",title)
            connection.commit()
        except Exception:
            if raw is not None:
                (DATA / media_key).unlink(missing_ok=True)
            raise
        return {"id":identifier,"status":status}

    def archive_content(self,connection,data):
        identifier = clean(data,"id",40)
        connection.execute("BEGIN IMMEDIATE")
        item = connection.execute("SELECT status,previous_status,title,revision FROM submissions WHERE id=?", (identifier,)).fetchone()
        if not item or item["revision"] != data.get("revision") or type(data.get("hidden")) is not bool:
            raise ValueError("This resource changed. Refresh before editing.")
        if data["hidden"]:
            if item["status"]=="archived":
                raise ValueError("This resource is already archived.")
            connection.execute("UPDATE submissions SET previous_status=status,status='archived',revision=revision+1 WHERE id=?", (identifier,))
        else:
            if item["status"]!="archived":
                raise ValueError("This resource is already active.")
            connection.execute("UPDATE submissions SET status=?,previous_status='',revision=revision+1 WHERE id=?", (item["previous_status"] or "draft",identifier))
        studio.audit(connection,"Archived resource" if data["hidden"] else "Restored resource",item["title"])
        return {"ok":True}

    THROTTLE = {}

    def church_throttle(self):
        """At most 20 registrations or member sign-ins from one address in ten minutes."""
        instant, ip = time.monotonic(), self.client_address[0]
        with studio.LOCK:
            for key in [key for key, (start, _) in Handler.THROTTLE.items() if start < instant - 600]:
                Handler.THROTTLE.pop(key, None)
            start, count = Handler.THROTTLE.get(ip, (instant, 0))
            Handler.THROTTLE[ip] = (start, count + 1)
        return count < 20

    def office_person(self):
        """The signed-in owner, admin or group leader, for Church Office requests."""
        person = self.signed_in()
        return person if person and person["role"] in ("owner", "admin", "leader") else None

    def church_member(self, connection):
        return church.member_by_key(connection, self.headers.get("X-Member-Key", ""))

    def church_pause(self, connection, data):
        member = connection.execute("SELECT id,name FROM church_members WHERE id=?", (church.identifier(data, "member"),)).fetchone()
        if not member:
            raise ValueError("Member not found.")
        result = church.set_pause(connection, member["id"], data, clean)
        studio.audit(connection, "Set break" if result["paused_until"] else "Ended break", member["name"])
        return result

    def church_get(self, path, query):
        with db() as connection:
            if path == "/api/church/announcements":
                return self.reply(church.announcements(connection))
            if path == "/api/church/groups":
                return self.reply(church.open_groups(connection))
            if path == "/api/church/me":
                member = self.church_member(connection)
                if not member:
                    return self.reply({"error": "This personal link is no longer active. Ask the church office for a new one."}, 404)
                return self.reply(church.member_home(connection, member))
            if not path.startswith("/api/church/admin/"):
                return self.reply({"error": "Not found."}, 404)
            person = self.office_person()
            if not person:
                return self.reply({"error": "Sign in to the Admin Portal."}, 401)
            scope = person["groups"] if person["role"] == "leader" else None
            if path == "/api/church/admin/state":
                return self.reply(church.state(connection) if scope is None else church.scoped_state(connection, scope))
            if path == "/api/church/admin/report":
                try:
                    return self.reply(church.report(connection, query.get("from", [""])[0], query.get("to", [""])[0], scope))
                except ValueError as error:
                    return self.reply({"error": str(error)}, 400)
            match = re.fullmatch(r"/api/church/admin/meeting/([a-z0-9-]{1,40})", path)
            if match:
                if scope is not None and not church.meeting_in_scope(connection, match[1], scope):
                    return self.reply({"error": "This meeting belongs to another group."}, 403)
                try:
                    return self.reply(church.meeting_detail(connection, match[1]))
                except LookupError as error:
                    return self.reply({"error": str(error)}, 404)
        return self.reply({"error": "Not found."}, 404)

    def church_post(self, path, data):
        if path in ("/api/church/register", "/api/church/member-login"):
            if not self.church_throttle():
                return self.reply({"error": "Too many tries. Please wait ten minutes and try again."}, 429)
            with db() as connection:
                try:
                    if path == "/api/church/register":
                        return self.reply(church.register(connection, data, clean, now, studio.audit), 201)
                    return self.reply(church.member_sign_in(connection, data), 201)
                except PermissionError as error:
                    return self.reply({"error": str(error)}, 403)
        with db() as connection:
            if path.startswith("/api/church/me/"):
                member = self.church_member(connection)
                if not member:
                    return self.reply({"error": "This personal link is no longer active. Ask the church office for a new one."}, 404)
                if path == "/api/church/me/rsvp":
                    return self.reply(church.rsvp(connection, member, data))
                if path == "/api/church/me/pause":
                    return self.reply(church.set_pause(connection, member["id"], data, clean))
                if path == "/api/church/me/profile":
                    return self.reply(church.update_profile(connection, member, data, clean))
                if path == "/api/church/me/password":
                    return self.reply(church.set_member_password(connection, member, data, clean))
                if path == "/api/church/me/groups":
                    return self.reply(church.member_groups(connection, member, data))
                return self.reply({"error": "Not found."}, 404)
            person = self.office_person()
            if not person:
                return self.reply({"error": "Sign in to the Admin Portal."}, 401)
            audit = studio.audit
            actions = {
                "member": lambda: church.save_member(connection, data, clean, now, audit),
                "member-archive": lambda: church.archive_member(connection, data, audit),
                "member-link": lambda: church.new_key(connection, data, audit),
                "member-pause": lambda: self.church_pause(connection, data),
                "member-welcome": lambda: church.welcome(connection, data, audit),
                "group": lambda: church.save_group(connection, data, clean, audit),
                "group-members": lambda: church.group_members(connection, data, audit),
                "group-archive": lambda: church.archive_group(connection, data, audit),
                "meeting": lambda: church.save_meeting(connection, data, clean, now, audit),
                "meeting-cancel": lambda: church.cancel_meeting(connection, data, audit),
                "meeting-delete": lambda: church.delete_meeting(connection, data, audit),
                "attendance": lambda: church.save_attendance(connection, data, clean, audit),
                "task": lambda: church.save_task(connection, data, clean),
                "announcement": lambda: church.save_announcement(connection, data, clean, now, audit),
                "announcement-delete": lambda: church.delete_announcement(connection, data, audit),
                "service": lambda: church.save_service(connection, data, clean, now, audit),
                "service-delete": lambda: church.delete_service(connection, data, audit),
            }
            handler = actions.get(path.removeprefix("/api/church/admin/")) if path.startswith("/api/church/admin/") else None
            if not handler:
                return self.reply({"error": "Not found."}, 404)
            if person["role"] == "leader":
                try:
                    church.check_leader(connection, path.removeprefix("/api/church/admin/"), data, person["groups"])
                except PermissionError as error:
                    return self.reply({"error": str(error)}, 403)
            return self.reply(handler(), 201)


if __name__ == "__main__":
    mimetypes.add_type("image/webp", ".webp")
    ThreadingHTTPServer(("0.0.0.0", int(os.environ.get("PORT", 3000))), Handler).serve_forever()
