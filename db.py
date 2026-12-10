"""Database connections for Selah.

Selah runs on SQLite by default, which needs no setup. Set DATABASE_URL to a
PostgreSQL address (postgresql://user:password@host:5432/selah) to use PostgreSQL
instead. The application writes portable SQL with ? placeholders; this module
adapts the few SQLite-only phrases when PostgreSQL is in use.
"""
import decimal
import os
import re
import sqlite3
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DATA = Path(os.environ.get("SELAH_DATA", ROOT / "data"))
URL = os.environ.get("DATABASE_URL", "").strip()
POSTGRES = URL.startswith(("postgres://", "postgresql://"))


def connect():
    if POSTGRES:
        return PostgresConnection()
    DATA.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(DATA / "selah.sqlite", timeout=15)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys=ON")
    return SqliteConnection(connection)


def columns(connection, table):
    """Names of a table's columns, on either database."""
    if POSTGRES:
        rows = connection.execute(
            "SELECT column_name FROM information_schema.columns WHERE table_schema=current_schema() AND table_name=?", (table,))
        return {row[0] for row in rows}
    return {row[1] for row in connection.execute(f"PRAGMA table_info({table})")}


class SqliteConnection:
    """sqlite3 with the same small surface as the PostgreSQL wrapper."""

    def __init__(self, connection):
        self.raw = connection

    def __getattr__(self, name):
        return getattr(self.raw, name)

    def insert(self, sql, params=()):
        return self.raw.execute(sql, params).lastrowid

    def __enter__(self):
        return self

    def __exit__(self, kind, value, trace):
        try:
            if kind:
                self.raw.rollback()
            else:
                self.raw.commit()
        finally:
            self.raw.close()


class Row(tuple):
    """A row that works like sqlite3.Row: by position, by name, and with dict()."""

    def __new__(cls, names, values):
        row = super().__new__(cls, values)
        row._names = names
        return row

    def __getitem__(self, key):
        if isinstance(key, str):
            return tuple.__getitem__(self, self._names.index(key))
        return tuple.__getitem__(self, key)

    def keys(self):
        return list(self._names)


def _plain(value):
    if isinstance(value, decimal.Decimal):
        return int(value) if value == value.to_integral_value() else float(value)
    if isinstance(value, memoryview):
        return value.tobytes()
    return value


def _row_factory(cursor):
    names = [column.name for column in cursor.description or []]
    return lambda values: Row(names, [_plain(value) for value in values])


SCHEMA_SWAPS = (
    (re.compile(r"\bINTEGER PRIMARY KEY AUTOINCREMENT\b", re.I), "BIGSERIAL PRIMARY KEY"),
    (re.compile(r"\bid INTEGER PRIMARY KEY\b(?! CHECK)", re.I), "id BIGSERIAL PRIMARY KEY"),
    (re.compile(r"\bBLOB\b", re.I), "BYTEA"),
)
QUERY_SWAPS = (
    (re.compile(r"\bCOLLATE NOCASE\b", re.I), ""),
    (re.compile(r"\bgroup_concat\(", re.I), "string_agg("),
)


def translate(sql, named=False):
    for pattern, replacement in QUERY_SWAPS:
        sql = pattern.sub(replacement, sql)
    ignore = re.match(r"\s*INSERT OR IGNORE INTO", sql, re.I)
    if ignore:
        sql = sql[:ignore.start()] + re.sub(r"INSERT OR IGNORE INTO", "INSERT INTO", sql[ignore.start():], count=1, flags=re.I)
        sql = sql.rstrip().rstrip(";") + " ON CONFLICT DO NOTHING"
    # psycopg uses %s and %(name)s placeholders, and a literal % must be doubled
    sql = sql.replace("%", "%%")
    if named:
        return re.sub(r"(?<![:\w]):([A-Za-z_]\w*)", r"%(\1)s", sql)
    return sql.replace("?", "%s")


class PostgresConnection:
    def __init__(self):
        import psycopg  # installed from requirements.txt when PostgreSQL is used
        self.raw = psycopg.connect(URL)

    def cursor(self):
        cursor = self.raw.cursor()
        cursor.row_factory = _row_factory
        return cursor

    def execute(self, sql, params=()):
        if re.fullmatch(r"\s*BEGIN( IMMEDIATE)?\s*", sql, re.I):
            return self.cursor()  # PostgreSQL already runs each request in one transaction
        cursor = self.cursor()
        if isinstance(params, dict):
            cursor.execute(translate(sql, named=True), params)
        else:
            cursor.execute(translate(sql), tuple(params) if params else None)
        return cursor

    def executemany(self, sql, rows):
        cursor = self.cursor()
        cursor.executemany(translate(sql), [tuple(row) for row in rows])
        return cursor

    def executescript(self, script):
        for pattern, replacement in SCHEMA_SWAPS:
            script = pattern.sub(replacement, script)
        for statement in script.split(";"):
            if statement.strip():
                self.raw.execute(statement)

    def insert(self, sql, params=()):
        return self.execute(sql.rstrip().rstrip(";") + " RETURNING id", params).fetchone()[0]

    def commit(self):
        self.raw.commit()

    def rollback(self):
        self.raw.rollback()

    def __enter__(self):
        return self

    def __exit__(self, kind, value, trace):
        try:
            if kind:
                self.raw.rollback()
            else:
                self.raw.commit()
        finally:
            self.raw.close()
