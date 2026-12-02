import os
import sqlite3
from datetime import datetime

# Path database fallback SQLite
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
SQLITE_PATH = os.path.join(BASE_DIR, "dokumen_ai.db")

class Database:
    def __init__(self):
        self.driver = None
        self.conn = None
        self._init_connection()
        self._init_tables()
        self._seed_default_users()

    def _init_connection(self):
        # 1. Coba koneksi ke PostgreSQL lokal
        try:
            import psycopg2
            self.conn = psycopg2.connect(
                dbname="dokumen_ai",
                user="postgres",
                password="icjel2704",
                host="localhost",
                connect_timeout=3
            )
            self.driver = "postgres"
            print("[DATABASE] Berhasil terhubung ke PostgreSQL 'dokumen_ai'.")
        except Exception as e:
            # 2. Fallback otomatis ke SQLite lokal jika PostgreSQL offline
            print(f"[DATABASE] PostgreSQL tidak dapat diakses ({e}). Menggunakan SQLite fallback.")
            self.conn = sqlite3.connect(SQLITE_PATH, check_same_thread=False)
            self.driver = "sqlite"
            print(f"[DATABASE] Berhasil terhubung ke SQLite di: {SQLITE_PATH}")

    def get_cursor(self):
        try:
            if self.driver == "postgres":
                # Cek jika koneksi tertutup
                if self.conn.closed:
                    self._init_connection()
            return self.conn.cursor()
        except Exception:
            self._init_connection()
            return self.conn.cursor()

    def execute(self, sql: str, params: tuple = None):
        cursor = self.get_cursor()
        try:
            adapted_sql = sql
            if self.driver == "sqlite":
                adapted_sql = adapted_sql.replace("%s", "?")
                adapted_sql = adapted_sql.replace("SERIAL PRIMARY KEY", "INTEGER PRIMARY KEY AUTOINCREMENT")
                adapted_sql = adapted_sql.replace("CURRENT_TIMESTAMP", "datetime('now', 'localtime')")

            if params:
                cursor.execute(adapted_sql, params)
            else:
                cursor.execute(adapted_sql)
            self.conn.commit()
            return cursor
        except Exception as e:
            try:
                self.conn.rollback()
            except Exception:
                pass
            raise e

    def fetchall(self, sql: str, params: tuple = None):
        cur = self.execute(sql, params)
        return cur.fetchall()

    def fetchone(self, sql: str, params: tuple = None):
        cur = self.execute(sql, params)
        return cur.fetchone()

    def _init_tables(self):
        # 1. Tabel Surat
        if self.driver == "postgres":
            self.execute("""
                CREATE TABLE IF NOT EXISTS surat (
                    id SERIAL PRIMARY KEY,
                    nama_file VARCHAR(255) NOT NULL,
                    isi TEXT,
                    kategori VARCHAR(100),
                    arsip VARCHAR(100),
                    status VARCHAR(50) DEFAULT 'selesai',
                    jenis_surat VARCHAR(50),
                    tanggal_upload TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                );
            """)
        else:
            self.execute("""
                CREATE TABLE IF NOT EXISTS surat (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    nama_file TEXT NOT NULL,
                    isi TEXT,
                    kategori TEXT,
                    arsip TEXT,
                    status TEXT DEFAULT 'selesai',
                    jenis_surat TEXT,
                    nomor_surat TEXT,
                    judul TEXT,
                    tanggal_surat TEXT,
                    tanggal_upload TIMESTAMP DEFAULT (datetime('now', 'localtime'))
                );
            """)

        # 2. Tabel Users (Hak Akses Admin & Pengguna Internal)
        if self.driver == "postgres":
            self.execute("""
                CREATE TABLE IF NOT EXISTS users (
                    id SERIAL PRIMARY KEY,
                    username VARCHAR(100) UNIQUE NOT NULL,
                    password VARCHAR(255) NOT NULL,
                    nama_lengkap VARCHAR(150) NOT NULL,
                    role VARCHAR(50) NOT NULL,
                    status VARCHAR(20) DEFAULT 'aktif',
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                );
            """)
        else:
            self.execute("""
                CREATE TABLE IF NOT EXISTS users (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    username TEXT UNIQUE NOT NULL,
                    password TEXT NOT NULL,
                    nama_lengkap TEXT NOT NULL,
                    role TEXT NOT NULL,
                    status TEXT DEFAULT 'aktif',
                    created_at TIMESTAMP DEFAULT (datetime('now', 'localtime'))
                );
            """)

        # 3. Tabel Activity Logs (Catatan Aktivitas Administrasi)
        if self.driver == "postgres":
            self.execute("""
                CREATE TABLE IF NOT EXISTS activity_logs (
                    id SERIAL PRIMARY KEY,
                    username VARCHAR(100) NOT NULL,
                    role VARCHAR(50) NOT NULL,
                    aktivitas VARCHAR(255) NOT NULL,
                    detail TEXT,
                    ip_address VARCHAR(50),
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                );
            """)
        else:
            self.execute("""
                CREATE TABLE IF NOT EXISTS activity_logs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    username TEXT NOT NULL,
                    role TEXT NOT NULL,
                    aktivitas TEXT NOT NULL,
                    detail TEXT,
                    ip_address TEXT,
                    created_at TIMESTAMP DEFAULT (datetime('now', 'localtime'))
                );
            """)

    def _seed_default_users(self):
        # Akun Admin Default
        admin = self.fetchone("SELECT id FROM users WHERE username = %s", ("admin",))
        if not admin:
            self.execute("""
                INSERT INTO users (username, password, nama_lengkap, role, status)
                VALUES (%s, %s, %s, %s, %s)
            """, ("admin", "admin123", "Administrator Sistem", "admin", "aktif"))
            print("[DATABASE] Akun default 'admin' (password: admin123) berhasil dibuat.")

        # Akun Pengguna Internal Default
        user = self.fetchone("SELECT id FROM users WHERE username = %s", ("user",))
        if not user:
            self.execute("""
                INSERT INTO users (username, password, nama_lengkap, role, status)
                VALUES (%s, %s, %s, %s, %s)
            """, ("user", "user123", "Petugas Pengarsipan", "pengguna", "aktif"))
            print("[DATABASE] Akun default 'user' (password: user123) berhasil dibuat.")

db = Database()
