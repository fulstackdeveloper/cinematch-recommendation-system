"""One-time setup for a local PostgreSQL server. Run with python setup_local.py."""
import os
from pathlib import Path
import secrets
import tkinter as tk
from tkinter import simpledialog, messagebox
import psycopg
from psycopg import sql

folder = Path(os.environ["LOCALAPPDATA"]) / "CineMatch"
config = folder / "database.txt"
server = dict(host="127.0.0.1", port=5432, connect_timeout=5)
root = tk.Tk()
root.withdraw()
root.attributes("-topmost", True)


def setup():
    folder.mkdir(parents=True, exist_ok=True)
    if config.exists():
        messagebox.showinfo("CineMatch", "CineMatch already has a local configuration.")
        return
    while True:
        password = simpledialog.askstring("CineMatch | PostgreSQL 15",
            "Enter your local postgres administrator password for 127.0.0.1:5432.\n"
            "Create database cinematch and login cinematch_app.\n"
            "Only the new app login will be saved in your local Windows profile.",
            show="*", parent=root)
        if password is None:
            return
        try:
            conn = psycopg.connect(**server, dbname="postgres", user="postgres",
                                   password=password, autocommit=True)
            break
        except psycopg.OperationalError:
            messagebox.showerror("CineMatch", "Could not sign in. Check the postgres password and server.")
    with conn:
        if conn.execute("SELECT 1 FROM pg_roles WHERE rolname='cinematch_app'").fetchone() or conn.execute(
                "SELECT 1 FROM pg_database WHERE datname='cinematch'").fetchone():
            messagebox.showerror("CineMatch", "Database or login already exists. No changes made.")
            return
        secret = secrets.token_urlsafe(36)
        with config.open("x", encoding="utf8") as out:
            out.write(f"postgresql://cinematch_app:{secret}@127.0.0.1:5432/cinematch")
        conn.execute(sql.SQL("CREATE ROLE cinematch_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD {}")
                     .format(sql.Literal(secret)))
        conn.execute("CREATE DATABASE cinematch")
        conn.execute("REVOKE ALL ON DATABASE cinematch FROM PUBLIC")
        conn.execute("GRANT CONNECT ON DATABASE cinematch TO cinematch_app")
        with psycopg.connect(**server, user="postgres", dbname="cinematch",
                             password=password) as db:
            db.execute("CREATE SCHEMA cinematch AUTHORIZATION cinematch_app")
            db.execute("ALTER ROLE cinematch_app IN DATABASE cinematch SET search_path = cinematch")
    with psycopg.connect(config.read_text()) as db:
        assert db.execute("SELECT current_schema()").fetchone()[0] == "cinematch"


if __name__ == "__main__":
    try:
        setup()
    except Exception as error:
        messagebox.showerror("CineMatch", f"Setup failed ({type(error).__name__}). Check database and role permissions.")
