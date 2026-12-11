"""Church office: groups, members, meetings, invitations, attendance, announcements,
service records and reports.

Every function takes an open SQLite connection. Admin functions are only called by
server.py after the Admin Studio session has been checked. Member functions are
called with a private member key that the church office shares with each person.
"""
import re
import secrets
from datetime import date, datetime, timedelta, timezone

GROUPS = (
    ("choir", "Choir", "Music ministry, rehearsals and worship leading."),
    ("youth", "Youth Group", "Fellowship, Bible study and activities for young people."),
    ("elders", "Elders", "Oversight, prayer and counsel for the church."),
    ("women", "Women's Fellowship", "Prayer, Bible study and care among the women of the church."),
    ("ministers", "Ministers", "Pastors, preachers and ministers of the Word."),
    ("new-converts", "New Converts", "Foundation classes and follow-up for new believers."),
    ("workers", "Workers in Training", "Training for ushers, greeters, teachers and other workers."),
)
STATUSES = ("Member", "Visitor", "New convert")
SERVICE_KINDS = ("Sunday Service", "Midweek Service", "Prayer Meeting", "Special Service", "Vigil")
RSVP = ("yes", "no", "maybe")
REPEAT = {"none": 0, "weekly": 7, "fortnightly": 14, "monthly": 0}
COUNTS = ("men", "women", "children", "first_timers", "converts")
MONEY = ("offering", "tithe", "other_giving")
ID = re.compile(r"[a-z0-9-]{1,40}")


def setup(connection):
    connection.executescript("""
        CREATE TABLE IF NOT EXISTS church_groups (
            id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
            sort INTEGER NOT NULL DEFAULT 100, archived INTEGER NOT NULL DEFAULT 0
        );
        CREATE TABLE IF NOT EXISTS church_members (
            id TEXT PRIMARY KEY, name TEXT NOT NULL, phone TEXT NOT NULL DEFAULT '',
            email TEXT NOT NULL DEFAULT '', birthday TEXT NOT NULL DEFAULT '',
            status TEXT NOT NULL DEFAULT 'Member', joined TEXT NOT NULL, notes TEXT NOT NULL DEFAULT '',
            key TEXT NOT NULL UNIQUE, paused_until TEXT NOT NULL DEFAULT '', pause_note TEXT NOT NULL DEFAULT '',
            archived INTEGER NOT NULL DEFAULT 0, created TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS church_memberships (
            group_id TEXT NOT NULL, member_id TEXT NOT NULL, leader INTEGER NOT NULL DEFAULT 0,
            PRIMARY KEY(group_id, member_id)
        );
        CREATE TABLE IF NOT EXISTS church_meetings (
            id TEXT PRIMARY KEY, group_id TEXT NOT NULL, title TEXT NOT NULL, start TEXT NOT NULL,
            minutes INTEGER NOT NULL DEFAULT 60, place TEXT NOT NULL DEFAULT '', agenda TEXT NOT NULL DEFAULT '',
            notes TEXT NOT NULL DEFAULT '', guests INTEGER NOT NULL DEFAULT 0, expected INTEGER,
            taken INTEGER NOT NULL DEFAULT 0, cancelled INTEGER NOT NULL DEFAULT 0, series TEXT NOT NULL DEFAULT '',
            created TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS church_meetings_start ON church_meetings(start);
        CREATE TABLE IF NOT EXISTS church_rsvp (
            meeting_id TEXT NOT NULL, member_id TEXT NOT NULL, answer TEXT NOT NULL, at TEXT NOT NULL,
            PRIMARY KEY(meeting_id, member_id)
        );
        CREATE TABLE IF NOT EXISTS church_attendance (
            meeting_id TEXT NOT NULL, member_id TEXT NOT NULL, PRIMARY KEY(meeting_id, member_id)
        );
        CREATE TABLE IF NOT EXISTS church_tasks (
            id INTEGER PRIMARY KEY, meeting_id TEXT NOT NULL, text TEXT NOT NULL,
            owner TEXT NOT NULL DEFAULT '', done INTEGER NOT NULL DEFAULT 0
        );
        CREATE TABLE IF NOT EXISTS church_announcements (
            id TEXT PRIMARY KEY, title TEXT NOT NULL, body TEXT NOT NULL, group_id TEXT NOT NULL DEFAULT '',
            pinned INTEGER NOT NULL DEFAULT 0, expires TEXT NOT NULL DEFAULT '', created TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS church_services (
            id TEXT PRIMARY KEY, day TEXT NOT NULL, kind TEXT NOT NULL, preacher TEXT NOT NULL DEFAULT '',
            topic TEXT NOT NULL DEFAULT '', men INTEGER NOT NULL DEFAULT 0, women INTEGER NOT NULL DEFAULT 0,
            children INTEGER NOT NULL DEFAULT 0, first_timers INTEGER NOT NULL DEFAULT 0,
            converts INTEGER NOT NULL DEFAULT 0, offering INTEGER NOT NULL DEFAULT 0,
            tithe INTEGER NOT NULL DEFAULT 0, other_giving INTEGER NOT NULL DEFAULT 0,
            notes TEXT NOT NULL DEFAULT '', created TEXT NOT NULL
        );
    """)
    connection.executemany(
        "INSERT OR IGNORE INTO church_groups(id,name,description,sort) VALUES (?,?,?,?)",
        [(gid, name, about, index) for index, (gid, name, about) in enumerate(GROUPS)],
    )
    import db
    groups = db.columns(connection, "church_groups")
    if "open" not in groups:
        # Members may join an open group themselves. Elders and Ministers are chosen by the church.
        connection.execute("ALTER TABLE church_groups ADD COLUMN open INTEGER NOT NULL DEFAULT 1")
        connection.execute("UPDATE church_groups SET open=0 WHERE id IN ('elders','ministers')")
    members = db.columns(connection, "church_members")
    for column, definition in (("salt", "TEXT NOT NULL DEFAULT ''"), ("verifier", "TEXT NOT NULL DEFAULT ''"),
                               ("self_registered", "INTEGER NOT NULL DEFAULT 0"), ("reviewed", "INTEGER NOT NULL DEFAULT 1")):
        if column not in members:
            connection.execute(f"ALTER TABLE church_members ADD COLUMN {column} {definition}")


# ---------- helpers ----------

def utcnow():
    return datetime.now(timezone.utc)


def stamp(value):
    return value.astimezone(timezone.utc).isoformat(timespec="seconds")


def moment(value, label="date and time"):
    try:
        result = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except (AttributeError, ValueError):
        raise ValueError(f"Choose a valid {label}.") from None
    if result.tzinfo is None:
        raise ValueError(f"Choose a valid {label}.")
    return result


def day(value, label="date", optional=True):
    if optional and value in ("", None):
        return ""
    try:
        return date.fromisoformat(value).isoformat()
    except (TypeError, ValueError):
        raise ValueError(f"Choose a valid {label}.") from None


def number(data, field, maximum=100000):
    value = data.get(field, 0)
    if value in ("", None):
        return 0
    try:
        value = int(value)
    except (TypeError, ValueError):
        raise ValueError(f"Enter a whole number for {field.replace('_', ' ')}.") from None
    if not 0 <= value <= maximum:
        raise ValueError(f"Check the {field.replace('_', ' ')} number.")
    return value


def cents(data, field):
    value = data.get(field, 0)
    if value in ("", None):
        return 0
    try:
        amount = round(float(str(value).replace(",", "")) * 100)
    except ValueError:
        raise ValueError(f"Enter an amount for {field.replace('_', ' ')}.") from None
    if not 0 <= amount <= 10**12:
        raise ValueError(f"Check the {field.replace('_', ' ')} amount.")
    return amount


def identifier(data, field="id", optional=False):
    value = data.get(field, "")
    if optional and value in ("", None):
        return ""
    if not isinstance(value, str) or not ID.fullmatch(value):
        raise ValueError("That item is no longer available. Refresh and try again.")
    return value


def paused(member, at=None):
    """True when the member has blocked invitations at the given moment."""
    until = member["paused_until"]
    at = at or stamp(utcnow())
    # A break only affects what is still to come: meetings already past keep their invitations.
    return bool(until) and stamp(utcnow() - timedelta(hours=3)) <= at < until


def group_exists(connection, gid):
    if not connection.execute("SELECT 1 FROM church_groups WHERE id=? AND archived=0", (gid,)).fetchone():
        raise ValueError("Choose a group.")


def roster(connection, meeting):
    """Everyone in the meeting's group, with whether they are invited or on a break."""
    rows = connection.execute("""
        SELECT m.id,m.name,m.phone,m.email,m.status,m.paused_until,m.pause_note,s.leader,
               coalesce(r.answer,'') AS rsvp, a.member_id IS NOT NULL AS present
        FROM church_memberships s JOIN church_members m ON m.id=s.member_id AND m.archived=0
        LEFT JOIN church_rsvp r ON r.meeting_id=? AND r.member_id=m.id
        LEFT JOIN church_attendance a ON a.meeting_id=? AND a.member_id=m.id
        WHERE s.group_id=? ORDER BY s.leader DESC, lower(m.name)
    """, (meeting["id"], meeting["id"], meeting["group_id"])).fetchall()
    people = []
    for row in rows:
        item = dict(row)
        item["present"] = bool(item["present"])
        item["leader"] = bool(item["leader"])
        item["away"] = paused(row, meeting["start"])
        if item["away"]:
            # A member on a break is not invited and their contact details are withheld.
            item["phone"] = item["email"] = ""
        item["invited"] = not item["away"]
        people.append(item)
    return people


def member_view(row, groups=None):
    item = {key: row[key] for key in ("id", "name", "phone", "email", "birthday", "status", "joined", "notes",
                                      "key", "paused_until", "pause_note", "archived")}
    item["self_registered"], item["reviewed"] = bool(row["self_registered"]), bool(row["reviewed"])
    item["away"] = paused(row)
    if groups is not None:
        item["groups"] = groups.get(row["id"], [])
    return item


# ---------- admin: read ----------

def state(connection):
    now = utcnow()
    memberships = {}
    for row in connection.execute("SELECT group_id,member_id,leader FROM church_memberships"):
        memberships.setdefault(row["member_id"], []).append({"id": row["group_id"], "leader": bool(row["leader"])})
    members = [member_view(row, memberships) for row in
               connection.execute("SELECT * FROM church_members ORDER BY archived, lower(name)")]
    groups = [dict(row) for row in connection.execute("""
        SELECT g.id,g.name,g.description,g.open,
          (SELECT count(*) FROM church_memberships s JOIN church_members m ON m.id=s.member_id AND m.archived=0 WHERE s.group_id=g.id) AS size,
          (SELECT group_concat(m.name, ', ') FROM church_memberships s JOIN church_members m ON m.id=s.member_id AND m.archived=0 WHERE s.group_id=g.id AND s.leader=1) AS leaders,
          (SELECT min(start) FROM church_meetings WHERE group_id=g.id AND cancelled=0 AND start>=?) AS next
        FROM church_groups g WHERE g.archived=0 ORDER BY g.sort, g.name
    """, (stamp(now - timedelta(hours=3)),))]
    meetings = [dict(row) for row in connection.execute("""
        SELECT t.id,t.group_id,t.title,t.start,t.minutes,t.place,t.cancelled,t.taken,t.guests,t.series,
          (SELECT count(*) FROM church_attendance a WHERE a.meeting_id=t.id) AS present
        FROM church_meetings t WHERE t.start>=? ORDER BY t.start
    """, (stamp(now - timedelta(days=120)),))]
    return {
        "groups": groups, "members": members, "meetings": meetings,
        "announcements": announcements(connection, everything=True),
        "services": [service_view(row) for row in connection.execute(
            "SELECT * FROM church_services ORDER BY day DESC, created DESC LIMIT 60")],
        "statuses": STATUSES, "serviceKinds": SERVICE_KINDS,
    }


def meeting_detail(connection, mid):
    meeting = connection.execute("SELECT * FROM church_meetings WHERE id=?", (mid,)).fetchone()
    if not meeting:
        raise LookupError("Meeting not found.")
    item = dict(meeting)
    item["people"] = roster(connection, meeting)
    item["tasks"] = [dict(row) for row in connection.execute(
        "SELECT id,text,owner,done FROM church_tasks WHERE meeting_id=? ORDER BY id", (mid,))]
    group = connection.execute("SELECT name FROM church_groups WHERE id=?", (meeting["group_id"],)).fetchone()
    item["group_name"] = group["name"] if group else "Group"
    return item


def service_view(row):
    item = dict(row)
    for field in MONEY:
        item[field] = item[field] / 100
    item["total"] = item["men"] + item["women"] + item["children"]
    return item


# ---------- admin: write ----------

def save_member(connection, data, clean, now, audit):
    mid = identifier(data, optional=True)
    name = clean(data, "name", 100)
    email = clean(data, "email", 160, 0)
    if email and not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
        raise ValueError("Enter a valid email address, or leave it empty.")
    status = clean(data, "status", 20)
    if status not in STATUSES:
        raise ValueError("Choose a membership status.")
    values = (name, clean(data, "phone", 40, 0), email, day(data.get("birthday"), "birthday"), status,
              day(data.get("joined")) or utcnow().date().isoformat(), clean(data, "notes", 2000, 0))
    groups = data.get("groups", [])
    leaders = set(data.get("leads", []))
    if not isinstance(groups, list) or not all(isinstance(g, str) for g in groups) or len(groups) > 50:
        raise ValueError("Choose the member's groups.")
    for gid in groups:
        group_exists(connection, gid)
    if mid:
        if not connection.execute("UPDATE church_members SET name=?,phone=?,email=?,birthday=?,status=?,joined=?,notes=? WHERE id=?",
                                  (*values, mid)).rowcount:
            raise ValueError("Member not found.")
    else:
        mid = secrets.token_hex(8)
        connection.execute("""INSERT INTO church_members(id,name,phone,email,birthday,status,joined,notes,key,created)
            VALUES (?,?,?,?,?,?,?,?,?,?)""", (mid, *values, secrets.token_urlsafe(18), now()))
    connection.execute("DELETE FROM church_memberships WHERE member_id=?", (mid,))
    connection.executemany("INSERT INTO church_memberships VALUES (?,?,?)",
                           [(gid, mid, int(gid in leaders)) for gid in dict.fromkeys(groups)])
    audit(connection, "Saved member", name)
    return {"id": mid}


def archive_member(connection, data, audit):
    mid = identifier(data)
    row = connection.execute("SELECT name FROM church_members WHERE id=?", (mid,)).fetchone()
    if not row or type(data.get("archived")) is not bool:
        raise ValueError("Member not found.")
    connection.execute("UPDATE church_members SET archived=? WHERE id=?", (int(data["archived"]), mid))
    audit(connection, "Archived member" if data["archived"] else "Restored member", row["name"])
    return {"ok": True}


def new_key(connection, data, audit):
    mid = identifier(data)
    row = connection.execute("SELECT name FROM church_members WHERE id=?", (mid,)).fetchone()
    if not row:
        raise ValueError("Member not found.")
    key = secrets.token_urlsafe(18)
    connection.execute("UPDATE church_members SET key=? WHERE id=?", (key, mid))
    audit(connection, "Replaced personal link", row["name"])
    return {"key": key}


def save_group(connection, data, clean, audit):
    gid = identifier(data, optional=True)
    name, about = clean(data, "name", 60), clean(data, "description", 240, 0)
    is_open = int(data.get("open") in (True, "on", "1", 1))
    if gid:
        if not connection.execute("UPDATE church_groups SET name=?,description=?,open=? WHERE id=? AND archived=0",
                                  (name, about, is_open, gid)).rowcount:
            raise ValueError("Group not found.")
    else:
        gid = (re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")[:24] or "group") + "-" + secrets.token_hex(3)
        connection.execute("INSERT INTO church_groups(id,name,description,open) VALUES (?,?,?,?)", (gid, name, about, is_open))
    audit(connection, "Saved group", name)
    return {"id": gid}


def group_members(connection, data, audit):
    gid = identifier(data, "group")
    group_exists(connection, gid)
    add, remove = data.get("add", []), data.get("remove", [])
    if not isinstance(add, list) or not isinstance(remove, list) or len(add) + len(remove) > 2000:
        raise ValueError("Choose people to add or remove.")
    for mid in add:
        if isinstance(mid, str) and connection.execute("SELECT 1 FROM church_members WHERE id=? AND archived=0", (mid,)).fetchone():
            connection.execute("INSERT OR IGNORE INTO church_memberships VALUES (?,?,0)", (gid, mid))
    for mid in remove:
        connection.execute("DELETE FROM church_memberships WHERE group_id=? AND member_id=?", (gid, mid))
    if "leader" in data:
        connection.execute("UPDATE church_memberships SET leader=? WHERE group_id=? AND member_id=?",
                           (int(data.get("leader") is True), gid, identifier(data, "member")))
    audit(connection, "Updated group members", gid)
    return {"ok": True}


def archive_group(connection, data, audit):
    gid = identifier(data)
    row = connection.execute("SELECT name FROM church_groups WHERE id=?", (gid,)).fetchone()
    if not row:
        raise ValueError("Group not found.")
    connection.execute("UPDATE church_groups SET archived=1 WHERE id=?", (gid,))
    audit(connection, "Removed group", row["name"])
    return {"ok": True}


def add_month(value, months):
    month = value.month - 1 + months
    year, month = value.year + month // 12, month % 12 + 1
    days = [31, 29 if year % 4 == 0 and (year % 100 or year % 400 == 0) else 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
    return value.replace(year=year, month=month, day=min(value.day, days[month - 1]))


def save_meeting(connection, data, clean, now, audit):
    mid = identifier(data, optional=True)
    gid = identifier(data, "group")
    group_exists(connection, gid)
    start = moment(clean(data, "start", 40))
    minutes = number(data, "minutes", 24 * 60) or 60
    values = dict(group_id=gid, title=clean(data, "title", 100), minutes=minutes,
                  place=clean(data, "place", 300, 0), agenda=clean(data, "agenda", 6000, 0))
    if mid:
        changed = connection.execute("""UPDATE church_meetings SET group_id=:group_id,title=:title,start=:start,
            minutes=:minutes,place=:place,agenda=:agenda WHERE id=:id""", {**values, "start": stamp(start), "id": mid})
        if not changed.rowcount:
            raise ValueError("Meeting not found.")
        audit(connection, "Updated meeting", values["title"])
        return {"id": mid, "created": 1}
    if start < utcnow() - timedelta(days=366):
        raise ValueError("Choose a date within the last year or in the future.")
    repeat = data.get("repeat", "none")
    if repeat not in REPEAT:
        raise ValueError("Choose how often the meeting repeats.")
    count = 1 if repeat == "none" else number(data, "count", 52) or 1
    series = secrets.token_hex(6) if count > 1 else ""
    first = None
    for index in range(count):
        when = add_month(start, index) if repeat == "monthly" else start + timedelta(days=REPEAT[repeat] * index)
        new = secrets.token_hex(8)
        first = first or new
        connection.execute("""INSERT INTO church_meetings(id,group_id,title,start,minutes,place,agenda,series,created)
            VALUES (?,?,?,?,?,?,?,?,?)""", (new, gid, values["title"], stamp(when), minutes, values["place"],
                                            values["agenda"], series, now()))
    audit(connection, "Scheduled meeting" + (f" ×{count}" if count > 1 else ""), values["title"])
    return {"id": first, "created": count}


def cancel_meeting(connection, data, audit):
    mid = identifier(data)
    row = connection.execute("SELECT title FROM church_meetings WHERE id=?", (mid,)).fetchone()
    if not row or type(data.get("cancelled")) is not bool:
        raise ValueError("Meeting not found.")
    connection.execute("UPDATE church_meetings SET cancelled=? WHERE id=?", (int(data["cancelled"]), mid))
    audit(connection, "Cancelled meeting" if data["cancelled"] else "Restored meeting", row["title"])
    return {"ok": True}


def delete_meeting(connection, data, audit):
    mid = identifier(data)
    row = connection.execute("SELECT title FROM church_meetings WHERE id=?", (mid,)).fetchone()
    if not row:
        raise ValueError("Meeting not found.")
    for table in ("church_rsvp", "church_attendance", "church_tasks"):
        connection.execute(f"DELETE FROM {table} WHERE meeting_id=?", (mid,))
    connection.execute("DELETE FROM church_meetings WHERE id=?", (mid,))
    audit(connection, "Deleted meeting", row["title"])
    return {"ok": True}


def save_attendance(connection, data, clean, audit):
    mid = identifier(data, "meeting")
    meeting = connection.execute("SELECT * FROM church_meetings WHERE id=?", (mid,)).fetchone()
    if not meeting:
        raise ValueError("Meeting not found.")
    present = data.get("present", [])
    if not isinstance(present, list):
        raise ValueError("Choose who was present.")
    people = roster(connection, meeting)
    known = {person["id"] for person in people}
    present = [pid for pid in dict.fromkeys(present) if pid in known]
    expected = sum(1 for person in people if person["invited"] or person["id"] in present)
    connection.execute("DELETE FROM church_attendance WHERE meeting_id=?", (mid,))
    connection.executemany("INSERT INTO church_attendance VALUES (?,?)", [(mid, pid) for pid in present])
    connection.execute("UPDATE church_meetings SET guests=?,expected=?,taken=1,notes=? WHERE id=?",
                       (number(data, "guests", 100000), expected, clean(data, "notes", 8000, 0), mid))
    audit(connection, "Recorded attendance", meeting["title"])
    return {"present": len(present), "expected": expected}


def save_task(connection, data, clean):
    mid = identifier(data, "meeting")
    if not connection.execute("SELECT 1 FROM church_meetings WHERE id=?", (mid,)).fetchone():
        raise ValueError("Meeting not found.")
    task = data.get("id")
    if data.get("delete") is True:
        if type(task) is not int:
            raise ValueError("Task not found.")
        connection.execute("DELETE FROM church_tasks WHERE id=? AND meeting_id=?", (task, mid))
        return {"ok": True}
    if task:
        if type(task) is not int or not connection.execute(
                "UPDATE church_tasks SET done=? WHERE id=? AND meeting_id=?", (int(bool(data.get("done"))), task, mid)).rowcount:
            raise ValueError("Task not found.")
        return {"id": task}
    task = connection.insert("INSERT INTO church_tasks(meeting_id,text,owner) VALUES (?,?,?)",
                             (mid, clean(data, "text", 200), clean(data, "owner", 80, 0)))
    return {"id": task}


def announcements(connection, everything=False, groups=None):
    today = utcnow().date().isoformat()
    rows = connection.execute("""
        SELECT a.*, coalesce(g.name,'') AS group_name FROM church_announcements a
        LEFT JOIN church_groups g ON g.id=a.group_id ORDER BY a.pinned DESC, a.created DESC LIMIT 200
    """).fetchall()
    result = []
    for row in rows:
        item = dict(row)
        item["pinned"] = bool(item["pinned"])
        item["expired"] = bool(item["expires"]) and item["expires"] < today
        if everything or (not item["expired"] and (not item["group_id"] or (groups and item["group_id"] in groups))):
            result.append(item)
    return result


def save_announcement(connection, data, clean, now, audit):
    aid = identifier(data, optional=True)
    gid = data.get("group", "")
    if gid:
        group_exists(connection, identifier(data, "group"))
    values = (clean(data, "title", 120), clean(data, "body", 4000), gid, int(data.get("pinned") is True),
              day(data.get("expires"), "end date"))
    if aid:
        if not connection.execute("UPDATE church_announcements SET title=?,body=?,group_id=?,pinned=?,expires=? WHERE id=?",
                                  (*values, aid)).rowcount:
            raise ValueError("Announcement not found.")
    else:
        aid = secrets.token_hex(8)
        connection.execute("INSERT INTO church_announcements VALUES (?,?,?,?,?,?,?)", (aid, *values, now()))
    audit(connection, "Posted announcement", values[0])
    return {"id": aid}


def delete_announcement(connection, data, audit):
    aid = identifier(data)
    row = connection.execute("SELECT title FROM church_announcements WHERE id=?", (aid,)).fetchone()
    if not row:
        raise ValueError("Announcement not found.")
    connection.execute("DELETE FROM church_announcements WHERE id=?", (aid,))
    audit(connection, "Deleted announcement", row["title"])
    return {"ok": True}


def save_service(connection, data, clean, now, audit):
    sid = identifier(data, optional=True)
    kind = clean(data, "kind", 40)
    if kind not in SERVICE_KINDS:
        raise ValueError("Choose the kind of service.")
    values = (day(data.get("day"), "service date", optional=False), kind, clean(data, "preacher", 100, 0),
              clean(data, "topic", 200, 0), *[number(data, f) for f in COUNTS], *[cents(data, f) for f in MONEY],
              clean(data, "notes", 3000, 0))
    columns = ("day", "kind", "preacher", "topic", *COUNTS, *MONEY, "notes")
    if sid:
        if not connection.execute(f"UPDATE church_services SET {','.join(c + '=?' for c in columns)} WHERE id=?",
                                  (*values, sid)).rowcount:
            raise ValueError("Service record not found.")
    else:
        sid = secrets.token_hex(8)
        connection.execute(f"INSERT INTO church_services(id,{','.join(columns)},created) VALUES ({','.join('?' * (len(columns) + 2))})",
                           (sid, *values, now()))
    audit(connection, "Saved service record", f"{kind} {values[0]}")
    return {"id": sid}


def delete_service(connection, data, audit):
    sid = identifier(data)
    row = connection.execute("SELECT kind,day FROM church_services WHERE id=?", (sid,)).fetchone()
    if not row:
        raise ValueError("Service record not found.")
    connection.execute("DELETE FROM church_services WHERE id=?", (sid,))
    audit(connection, "Deleted service record", f"{row['kind']} {row['day']}")
    return {"ok": True}


def set_pause(connection, member_id, data, clean):
    """Block or unblock invitations for a member until a chosen date."""
    until = data.get("until", "")
    note = clean(data, "note", 120, 0)
    if until:
        end = moment(until, "end date for your break")
        if end <= utcnow():
            raise ValueError("Choose a date in the future.")
        if end > utcnow() + timedelta(days=366):
            raise ValueError("Choose a break of up to one year.")
        until = stamp(end)
    else:
        note = ""
    connection.execute("UPDATE church_members SET paused_until=?,pause_note=? WHERE id=?", (until, note, member_id))
    return {"paused_until": until, "pause_note": note}


# ---------- reports ----------

def report(connection, start, end, scope=None):
    """The church report for a date range. With scope (a leader's group ids), only those groups."""
    start_day, end_day = day(start, "start date", False), day(end, "end date", False)
    if end_day < start_day:
        raise ValueError("The end date must be after the start date.")
    lo = f"{start_day}T00:00:00+00:00"
    hi = f"{(date.fromisoformat(end_day) + timedelta(days=1)).isoformat()}T00:00:00+00:00"
    now = stamp(utcnow())
    groups = []
    for group in connection.execute("SELECT id,name FROM church_groups WHERE archived=0 ORDER BY sort,name").fetchall():
        if scope is not None and group["id"] not in scope:
            continue
        rows = connection.execute("""
            SELECT t.id,t.guests,t.expected,t.taken,(SELECT count(*) FROM church_attendance a WHERE a.meeting_id=t.id) AS present
            FROM church_meetings t WHERE t.group_id=? AND t.cancelled=0 AND t.start>=? AND t.start<? AND t.start<=?
        """, (group["id"], lo, hi, now)).fetchall()
        taken = [row for row in rows if row["taken"]]
        attendance = sum(row["present"] + row["guests"] for row in taken)
        expected = sum(row["expected"] or 0 for row in taken)
        present = sum(row["present"] for row in taken)
        cancelled = connection.execute("SELECT count(*) FROM church_meetings WHERE group_id=? AND cancelled=1 AND start>=? AND start<?",
                                       (group["id"], lo, hi)).fetchone()[0]
        size = connection.execute("""SELECT count(*) FROM church_memberships s JOIN church_members m ON m.id=s.member_id
            AND m.archived=0 WHERE s.group_id=?""", (group["id"],)).fetchone()[0]
        groups.append({
            "id": group["id"], "name": group["name"], "members": size, "held": len(rows), "recorded": len(taken),
            "cancelled": cancelled, "attendance": attendance,
            "average": round(attendance / len(taken), 1) if taken else 0,
            "rate": round(100 * present / expected) if expected else None,
            "guests": sum(row["guests"] for row in taken),
        })
    members = connection.execute("SELECT * FROM church_members WHERE archived=0").fetchall()
    if scope is not None:
        inside = in_scope(connection, scope)
        members = [row for row in members if row["id"] in inside]
    status = {name: 0 for name in STATUSES}
    for row in members:
        status[row["status"]] = status.get(row["status"], 0) + 1
    joined = [row for row in members if start_day <= row["joined"] <= end_day]
    services = [] if scope is not None else [service_view(row) for row in connection.execute(
        "SELECT * FROM church_services WHERE day>=? AND day<=? ORDER BY day", (start_day, end_day))]
    totals = {field: sum(item[field] for item in services) for field in (*COUNTS, *MONEY, "total")}
    totals["average"] = round(totals["total"] / len(services), 1) if services else 0
    birthdays = []
    for row in members:
        if row["birthday"]:
            for year in range(int(start_day[:4]), int(end_day[:4]) + 1):
                try:
                    when = date(year, int(row["birthday"][5:7]), int(row["birthday"][8:10])).isoformat()
                except ValueError:
                    when = date(year, 3, 1).isoformat()
                if start_day <= when <= end_day:
                    birthdays.append({"name": row["name"], "day": when})
    return {
        "from": start_day, "to": end_day, "groups": groups,
        "membership": {"active": len(members), "status": status, "joined": len(joined),
                       "new_converts": sum(1 for row in joined if row["status"] == "New convert"),
                       "visitors": sum(1 for row in joined if row["status"] == "Visitor"),
                       "on_break": sum(1 for row in members if paused(row))},
        "services": services, "service_totals": totals, "follow_up": follow_up(connection, scope),
        "birthdays": sorted(birthdays, key=lambda item: item["day"]),
        "announcements": sum(1 for row in connection.execute(
            "SELECT group_id FROM church_announcements WHERE created>=? AND created<?", (lo, hi))
            if scope is None or row["group_id"] in scope),
    }


def follow_up(connection, scope=None):
    """Members who missed the last three recorded meetings of one of their groups."""
    result = {}
    for group in connection.execute("SELECT id,name FROM church_groups WHERE archived=0").fetchall():
        if scope is not None and group["id"] not in scope:
            continue
        recent = [row["id"] for row in connection.execute("""SELECT id FROM church_meetings WHERE group_id=? AND taken=1
            AND cancelled=0 ORDER BY start DESC LIMIT 3""", (group["id"],))]
        if len(recent) < 3:
            continue
        marks = ",".join("?" * len(recent))
        for row in connection.execute(f"""
            SELECT m.id,m.name,m.phone,m.paused_until FROM church_memberships s
            JOIN church_members m ON m.id=s.member_id AND m.archived=0 WHERE s.group_id=? AND m.joined<=(
              SELECT substr(min(start),1,10) FROM church_meetings WHERE id IN ({marks}))
            AND NOT EXISTS (SELECT 1 FROM church_attendance a WHERE a.member_id=m.id AND a.meeting_id IN ({marks}))
        """, (group["id"], *recent, *recent)):
            if paused(row):
                continue
            entry = result.setdefault(row["id"], {"name": row["name"], "phone": row["phone"], "groups": []})
            entry["groups"].append(group["name"])
    return sorted(result.values(), key=lambda item: item["name"].lower())


# ---------- group leaders ----------
# A group leader sees and runs only their own groups. These checks run before each change they make.

LEADER_ACTIONS = {"member", "member-link", "member-pause", "member-welcome", "group-members", "meeting", "meeting-cancel",
                  "meeting-delete", "attendance", "task", "announcement", "announcement-delete"}


def in_scope(connection, scope):
    """Ids of the active members who belong to at least one of the given groups."""
    if not scope:
        return set()
    marks = ",".join("?" * len(scope))
    return {row[0] for row in connection.execute(
        f"SELECT DISTINCT member_id FROM church_memberships WHERE group_id IN ({marks})", tuple(scope))}


def scoped_state(connection, scope):
    """The office as a group leader sees it."""
    result = state(connection)
    inside = in_scope(connection, scope)
    result["groups"] = [group for group in result["groups"] if group["id"] in scope]
    result["members"] = [member for member in result["members"] if member["id"] in inside and not member["archived"]]
    result["meetings"] = [meeting for meeting in result["meetings"] if meeting["group_id"] in scope]
    result["announcements"] = [item for item in result["announcements"] if item["group_id"] in scope]
    result["services"] = []
    return result


def _meeting_group(connection, mid):
    row = connection.execute("SELECT group_id FROM church_meetings WHERE id=?", (mid if isinstance(mid, str) else "",)).fetchone()
    return row["group_id"] if row else None


def check_leader(connection, action, data, scope):
    """Stop a group leader from changing anything outside their groups. May narrow data in place."""
    denied = PermissionError("Group leaders can only change their own groups. Ask a church admin for help with this.")
    if action not in LEADER_ACTIONS:
        raise denied
    scope = set(scope)
    if action == "member":
        mid = data.get("id") or ""
        current = {row["group_id"]: row["leader"] for row in connection.execute(
            "SELECT group_id,leader FROM church_memberships WHERE member_id=?", (mid if isinstance(mid, str) else "",))}
        if mid and not scope & set(current):
            raise denied
        chosen, leads = data.get("groups", []), data.get("leads", [])
        if not isinstance(chosen, list) or not isinstance(leads, list):
            raise ValueError("Choose the member's groups.")
        mine = [gid for gid in chosen if gid in scope]
        if not mine:
            raise ValueError("Add this person to at least one of your groups.")
        others = [gid for gid in current if gid not in scope]
        data["groups"] = mine + others
        data["leads"] = [gid for gid in leads if gid in scope] + [gid for gid in others if current[gid]]
    elif action in ("member-link", "member-pause", "member-welcome"):
        if data.get("member" if action == "member-pause" else "id") not in in_scope(connection, scope):
            raise denied
    elif action == "group-members":
        if data.get("group") not in scope:
            raise denied
    elif action == "meeting":
        if data.get("group") not in scope or (data.get("id") and _meeting_group(connection, data["id"]) not in scope):
            raise denied
    elif action in ("meeting-cancel", "meeting-delete"):
        if _meeting_group(connection, data.get("id")) not in scope:
            raise denied
    elif action in ("attendance", "task"):
        if _meeting_group(connection, data.get("meeting")) not in scope:
            raise denied
    elif action in ("announcement", "announcement-delete"):
        if action == "announcement" and data.get("group") not in scope:
            raise ValueError("Choose which of your groups this announcement is for.")
        aid = data.get("id")
        if aid:
            row = connection.execute("SELECT group_id FROM church_announcements WHERE id=?",
                                     (aid if isinstance(aid, str) else "",)).fetchone()
            if not row or row["group_id"] not in scope:
                raise denied


def meeting_in_scope(connection, mid, scope):
    return _meeting_group(connection, mid) in set(scope)


# ---------- members ----------

def member_by_key(connection, key):
    if not isinstance(key, str) or not re.fullmatch(r"[A-Za-z0-9_-]{20,40}", key):
        return None
    return connection.execute("SELECT * FROM church_members WHERE key=? AND archived=0", (key,)).fetchone()


def member_home(connection, member):
    groups = [dict(row) for row in connection.execute("""
        SELECT g.id,g.name,s.leader FROM church_memberships s JOIN church_groups g ON g.id=s.group_id AND g.archived=0
        WHERE s.member_id=? ORDER BY g.sort,g.name""", (member["id"],))]
    ids = {group["id"] for group in groups}
    invites = []
    if ids:
        marks = ",".join("?" * len(ids))
        for row in connection.execute(f"""
            SELECT t.id,t.title,t.start,t.minutes,t.place,t.agenda,t.cancelled,g.name AS group_name,coalesce(r.answer,'') AS rsvp
            FROM church_meetings t JOIN church_groups g ON g.id=t.group_id
            LEFT JOIN church_rsvp r ON r.meeting_id=t.id AND r.member_id=?
            WHERE t.group_id IN ({marks}) AND t.start>=? ORDER BY t.start LIMIT 40
        """, (member["id"], *ids, stamp(utcnow() - timedelta(hours=3)))):
            item = dict(row)
            item["away"] = paused(member, row["start"])
            invites.append(item)
    history = []
    if ids:
        marks = ",".join("?" * len(ids))
        for row in connection.execute(f"""
            SELECT t.id,t.title,t.start,g.name AS group_name,
              EXISTS(SELECT 1 FROM church_attendance a WHERE a.meeting_id=t.id AND a.member_id=?) AS present
            FROM church_meetings t JOIN church_groups g ON g.id=t.group_id
            WHERE t.group_id IN ({marks}) AND t.taken=1 AND t.cancelled=0 AND t.start>=? ORDER BY t.start DESC LIMIT 12
        """, (member["id"], *ids, member["joined"])):
            item = dict(row)
            item["present"] = bool(item["present"])
            history.append(item)
    return {
        "member": {"name": member["name"], "paused_until": member["paused_until"],
                   "pause_note": member["pause_note"], "away": paused(member),
                   "phone": member["phone"], "email": member["email"], "birthday": member["birthday"],
                   "status": member["status"], "joined": member["joined"], "has_password": bool(member["verifier"])},
        "groups": groups, "invites": invites, "history": history, "open_groups": open_groups(connection),
        "announcements": announcements(connection, groups=ids),
    }


# ---------- members helping themselves ----------

def open_groups(connection):
    """Groups that anyone may join from the member app."""
    return [dict(row) for row in connection.execute(
        "SELECT id,name,description FROM church_groups WHERE archived=0 AND open=1 ORDER BY sort,name")]


def _member_password(data, clean):
    password = data.get("password", "")
    if not isinstance(password, str) or not 8 <= len(password) <= 128:
        raise ValueError("Choose a password with at least 8 characters.")
    import studio
    salt = secrets.token_hex(16)
    return salt, studio.hash_password(password, salt)


def _contact(connection, data, clean, member_id=""):
    phone, email = clean(data, "phone", 40, 0), clean(data, "email", 160, 0).lower()
    if email and not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
        raise ValueError("Enter a valid email address, or leave it empty.")
    if email and connection.execute("SELECT 1 FROM church_members WHERE lower(email)=? AND id<>? AND archived=0",
                                    (email, member_id)).fetchone():
        raise ValueError("This email is already registered. Use Member sign in, or ask the church office for your link.")
    return phone, email


def register(connection, data, clean, now, audit):
    """A new person adds themselves to the church directory from the member app."""
    name = clean(data, "name", 100, 2)
    phone, email = _contact(connection, data, clean)
    if not phone and not email:
        raise ValueError("Add a phone number or an email so the church can reach you.")
    status = data.get("status", "Visitor")
    if status not in STATUSES:
        raise ValueError("Tell us whether you are a member, a visitor or a new convert.")
    salt, verifier = ("", "")
    if data.get("password"):
        if not email:
            raise ValueError("Add your email to sign in with a password, or leave the password empty.")
        salt, verifier = _member_password(data, clean)
    groups = data.get("groups", [])
    allowed = {group["id"] for group in open_groups(connection)}
    if not isinstance(groups, list) or any(gid not in allowed for gid in groups):
        raise ValueError("Choose from the groups listed.")
    mid, key = secrets.token_hex(8), secrets.token_urlsafe(18)
    connection.execute("""INSERT INTO church_members(id,name,phone,email,birthday,status,joined,notes,key,created,
        salt,verifier,self_registered,reviewed) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,1,0)""",
        (mid, name, phone, email, day(data.get("birthday"), "birthday"), status, utcnow().date().isoformat(),
         "", key, now(), salt, verifier))
    connection.executemany("INSERT INTO church_memberships VALUES (?,?,0)", [(gid, mid) for gid in dict.fromkeys(groups)])
    audit(connection, "Registered online", name)
    return {"key": key}


def member_sign_in(connection, data):
    email = data.get("email", "")
    password = data.get("password", "")
    if not isinstance(email, str) or not isinstance(password, str):
        raise ValueError("Enter your email and password.")
    import hmac
    import studio
    row = connection.execute("SELECT key,salt,verifier FROM church_members WHERE lower(email)=? AND archived=0 AND verifier<>''",
                             (email.strip().lower(),)).fetchone()
    salt = row["salt"] if row else "00" * 16
    valid = hmac.compare_digest(studio.hash_password(password[:128], salt), row["verifier"] if row else "x")
    if not row or not valid:
        raise PermissionError("That email and password don't match. You can also open the personal link the church sent you.")
    return {"key": row["key"]}


def update_profile(connection, member, data, clean):
    name = clean(data, "name", 100, 2)
    phone, email = _contact(connection, data, clean, member["id"])
    if not phone and not email:
        raise ValueError("Keep a phone number or an email so the church can reach you.")
    if not email and member["verifier"]:
        raise ValueError("Your email is how you sign in. Keep an email, or ask the office to remove your password.")
    connection.execute("UPDATE church_members SET name=?,phone=?,email=?,birthday=? WHERE id=?",
                       (name, phone, email, day(data.get("birthday"), "birthday"), member["id"]))
    return {"ok": True}


def set_member_password(connection, member, data, clean):
    if not member["email"]:
        raise ValueError("Add your email in My details first. You will sign in with it.")
    salt, verifier = _member_password(data, clean)
    connection.execute("UPDATE church_members SET salt=?,verifier=? WHERE id=?", (salt, verifier, member["id"]))
    return {"ok": True}


def member_groups(connection, member, data):
    """Join or leave groups that are open to everyone."""
    gid, join = data.get("group"), data.get("join")
    if type(join) is not bool or gid not in {group["id"] for group in open_groups(connection)}:
        raise ValueError("Choose one of the open groups.")
    if join:
        connection.execute("INSERT OR IGNORE INTO church_memberships VALUES (?,?,0)", (gid, member["id"]))
    else:
        row = connection.execute("SELECT leader FROM church_memberships WHERE group_id=? AND member_id=?", (gid, member["id"])).fetchone()
        if row and row["leader"]:
            raise ValueError("You lead this group. Ask the church office if you want to step down.")
        connection.execute("DELETE FROM church_memberships WHERE group_id=? AND member_id=?", (gid, member["id"]))
    return {"ok": True}


def welcome(connection, data, audit):
    row = connection.execute("SELECT name FROM church_members WHERE id=?", (identifier(data),)).fetchone()
    if not row:
        raise ValueError("Member not found.")
    connection.execute("UPDATE church_members SET reviewed=1 WHERE id=?", (identifier(data),))
    audit(connection, "Welcomed new registration", row["name"])
    return {"ok": True}


def rsvp(connection, member, data):
    mid = identifier(data, "meeting")
    answer = data.get("answer")
    if answer not in RSVP:
        raise ValueError("Choose yes, no or maybe.")
    meeting = connection.execute("""SELECT t.start,t.cancelled FROM church_meetings t JOIN church_memberships s
        ON s.group_id=t.group_id AND s.member_id=? WHERE t.id=?""", (member["id"], mid)).fetchone()
    if not meeting or meeting["cancelled"]:
        raise ValueError("This meeting is no longer available.")
    if paused(member, meeting["start"]):
        raise ValueError("You're taking a break from invitations. End your break to reply.")
    connection.execute("""INSERT INTO church_rsvp VALUES (?,?,?,?)
        ON CONFLICT(meeting_id,member_id) DO UPDATE SET answer=excluded.answer, at=excluded.at""",
                       (mid, member["id"], answer, stamp(utcnow())))
    return {"answer": answer}
