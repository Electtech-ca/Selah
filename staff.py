"""The admin team: people who help run Selah, and what each of them may do.

Roles
  owner   the church's main account (the Admin Studio owner password). Can do everything.
  admin   church staff. Can do everything except manage the team.
  leader  a group leader. Sees and runs only the groups they are given:
          their members, meetings, attendance and announcements. No giving or website tools.

People join through a private invitation link (#join/<code>) that sets their password.
"""
import hmac
import re
import secrets
from datetime import datetime, timedelta, timezone

ROLES = ("admin", "leader")
INVITE_DAYS = 7


def now():
    return datetime.now(timezone.utc).isoformat()


def setup(connection):
    connection.executescript("""
        CREATE TABLE IF NOT EXISTS staff_users (
            id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, role TEXT NOT NULL,
            salt TEXT DEFAULT '', verifier TEXT DEFAULT '', active INTEGER NOT NULL DEFAULT 1,
            created TEXT, last_login TEXT DEFAULT '', invite_code TEXT DEFAULT '', invite_expires TEXT DEFAULT ''
        );
        CREATE TABLE IF NOT EXISTS staff_groups (
            user_id TEXT NOT NULL, group_id TEXT NOT NULL, PRIMARY KEY(user_id, group_id)
        );
    """)


def _hash(password, salt):
    import studio
    return studio.hash_password(password, salt)


def _groups(connection, user_id):
    return [row[0] for row in connection.execute(
        "SELECT group_id FROM staff_groups WHERE user_id=? ORDER BY group_id", (user_id,))]


def person(connection, row):
    """What the app needs to know about a signed-in team member."""
    return {"id": row["id"], "name": row["name"], "email": row["email"], "role": row["role"],
            "groups": _groups(connection, row["id"]) if row["role"] == "leader" else []}


def sign_in(connection, email, password):
    row = connection.execute("SELECT * FROM staff_users WHERE email=? AND active=1",
                             (email.strip().lower(),)).fetchone()
    # Hash even when there is no such person, so a wrong email takes as long as a wrong password.
    salt = row["salt"] if row and row["salt"] else "00" * 16
    valid = hmac.compare_digest(_hash(password, salt), row["verifier"] if row and row["verifier"] else "x")
    if not row or not row["verifier"] or not valid:
        return None
    connection.execute("UPDATE staff_users SET last_login=? WHERE id=?", (now(), row["id"]))
    return person(connection, row)


def _clean_groups(connection, role, groups):
    if role != "leader":
        return []
    if not isinstance(groups, list) or not all(isinstance(g, str) for g in groups) or len(groups) > 50:
        raise ValueError("Choose the groups this leader looks after.")
    groups = list(dict.fromkeys(groups))
    for gid in groups:
        if not connection.execute("SELECT 1 FROM church_groups WHERE id=? AND archived=0", (gid,)).fetchone():
            raise ValueError("One of the chosen groups is no longer available.")
    if not groups:
        raise ValueError("Choose at least one group for a group leader.")
    return groups


def team(connection):
    rows = connection.execute("SELECT * FROM staff_users ORDER BY active DESC, lower(name)").fetchall()
    stamp = now()
    return [{
        "id": row["id"], "name": row["name"], "email": row["email"], "role": row["role"],
        "active": bool(row["active"]), "joined": bool(row["verifier"]), "last_login": row["last_login"],
        "invite_open": bool(row["invite_code"]) and row["invite_expires"] > stamp,
        "groups": _groups(connection, row["id"]),
    } for row in rows]


def _new_invite():
    return secrets.token_urlsafe(24), (datetime.now(timezone.utc) + timedelta(days=INVITE_DAYS)).isoformat()


def save(connection, data, clean, audit):
    """Invite someone new, or change a team member's name, role or groups."""
    uid = data.get("id") or ""
    name = clean(data, "name", 100)
    email = clean(data, "email", 160).lower()
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
        raise ValueError("Enter a valid email address.")
    role = data.get("role")
    if role not in ROLES:
        raise ValueError("Choose a role: admin or group leader.")
    groups = _clean_groups(connection, role, data.get("groups", []))
    taken = connection.execute("SELECT id FROM staff_users WHERE email=?", (email,)).fetchone()
    if taken and taken["id"] != uid:
        raise ValueError("Someone on the team already uses that email.")
    result = {}
    if uid:
        if not isinstance(uid, str) or not connection.execute(
                "UPDATE staff_users SET name=?,email=?,role=? WHERE id=?", (name, email, role, uid)).rowcount:
            raise ValueError("Team member not found.")
        audit(connection, "Updated team member", name)
    else:
        uid = secrets.token_hex(8)
        code, expires = _new_invite()
        connection.execute("""INSERT INTO staff_users(id,name,email,role,created,invite_code,invite_expires)
            VALUES (?,?,?,?,?,?,?)""", (uid, name, email, role, now(), code, expires))
        result = {"code": code, "expires": expires}
        audit(connection, "Invited team member", name)
    connection.execute("DELETE FROM staff_groups WHERE user_id=?", (uid,))
    connection.executemany("INSERT INTO staff_groups VALUES (?,?)", [(uid, gid) for gid in groups])
    return {"id": uid, **result}


def invite(connection, data, audit):
    """A fresh invitation link: for someone who lost theirs, or who forgot their password."""
    uid = data.get("id")
    row = connection.execute("SELECT name FROM staff_users WHERE id=?", (uid if isinstance(uid, str) else "",)).fetchone()
    if not row:
        raise ValueError("Team member not found.")
    code, expires = _new_invite()
    connection.execute("UPDATE staff_users SET invite_code=?,invite_expires=?,active=1 WHERE id=?", (code, expires, uid))
    audit(connection, "Sent new sign-in link", row["name"])
    return {"code": code, "expires": expires}


def set_active(connection, data, audit):
    uid = data.get("id")
    row = connection.execute("SELECT name FROM staff_users WHERE id=?", (uid if isinstance(uid, str) else "",)).fetchone()
    if not row or type(data.get("active")) is not bool:
        raise ValueError("Team member not found.")
    connection.execute("UPDATE staff_users SET active=? WHERE id=?", (int(data["active"]), uid))
    if not data["active"]:
        connection.execute("UPDATE staff_users SET invite_code='' WHERE id=?", (uid,))
    audit(connection, "Restored access" if data["active"] else "Removed access", row["name"])
    return {"ok": True}


def invitation(connection, code):
    """Who an invitation link is for, or None if it is used up or out of date."""
    if not isinstance(code, str) or not re.fullmatch(r"[A-Za-z0-9_-]{20,64}", code):
        return None
    row = connection.execute("SELECT * FROM staff_users WHERE invite_code=? AND active=1", (code,)).fetchone()
    if not row or row["invite_expires"] <= now():
        return None
    return row


def join(connection, data, clean):
    row = invitation(connection, data.get("code"))
    if not row:
        raise PermissionError("This invitation link has expired or was already used. Ask your admin for a new one.")
    password = clean(data, "password", 128, 10)
    salt = secrets.token_hex(16)
    connection.execute("""UPDATE staff_users SET salt=?,verifier=?,invite_code='',invite_expires='',last_login=?
        WHERE id=?""", (salt, _hash(password, salt), now(), row["id"]))
    return person(connection, row)
