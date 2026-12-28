import sqlite3
import os
import json
from pathlib import Path
from datetime import datetime

# Resolve DB path anchored to backend root directory
BASE_DIR = Path(__file__).resolve().parent.parent.parent
DB_PATH = os.getenv("DB_PATH", str(BASE_DIR / "stylear.db"))

def get_db_connection():
    """
    Creates an SQLite connection with 30s timeout and autocommit (isolation_level=None).
    This completely eliminates 'database is locked' errors under concurrent web requests.
    """
    conn = sqlite3.connect(DB_PATH, timeout=30.0, isolation_level=None)
    conn.row_factory = sqlite3.Row
    try:
        conn.execute("PRAGMA journal_mode=WAL;")
    except Exception:
        pass
    return conn

def init_db():
    conn = get_db_connection()
    cursor = conn.cursor()
    
    # Users table
    cursor.execute('''
    CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        role TEXT DEFAULT 'customer',
        name TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
    ''')
    
    # Safe column migration for existing databases
    try:
        cursor.execute("ALTER TABLE users ADD COLUMN name TEXT")
    except sqlite3.OperationalError:
        pass  # Column already exists
    
    # Orders table
    cursor.execute('''
    CREATE TABLE IF NOT EXISTS orders (
        id TEXT PRIMARY KEY,
        customer_email TEXT NOT NULL,
        items TEXT NOT NULL, -- JSON string
        address TEXT NOT NULL, -- JSON string
        total_price TEXT NOT NULL,
        payment_method TEXT NOT NULL,
        status TEXT DEFAULT 'Processing',
        timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
    )
    ''')
    
    # OTP storage table
    cursor.execute('''
    CREATE TABLE IF NOT EXISTS otps (
        email TEXT PRIMARY KEY,
        otp TEXT NOT NULL,
        expires_at DATETIME NOT NULL
    )
    ''')

    # Optional administrator for a fresh local database. Never ship credentials.
    email = os.getenv("STYLEAR_ADMIN_EMAIL", "").strip().lower()
    password = os.getenv("STYLEAR_ADMIN_PASSWORD")
    if email and password:
        cursor.execute("SELECT 1 FROM users WHERE email = ?", (email,))
        if not cursor.fetchone():
            cursor.execute(
                "INSERT INTO users (email, password, role, name) VALUES (?, ?, ?, ?)",
                (email, password, "admin", "System Administrator")
            )

    conn.close()
    print(f"Database initialized successfully at {DB_PATH}.")

# User Operations
def create_user(email: str, password: str, role: str = 'customer', name: str = None) -> bool:
    if not email or not password:
        return False
    normalized_email = email.strip().lower()
    conn = get_db_connection()
    try:
        conn.execute(
            "INSERT INTO users (email, password, role, name) VALUES (?, ?, ?, ?)",
            (normalized_email, password, role, name)
        )
        return True
    except sqlite3.IntegrityError:
        return False
    finally:
        conn.close()

def get_user(email: str):
    if not email:
        return None
    normalized_email = email.strip().lower()
    conn = get_db_connection()
    try:
        row = conn.execute("SELECT * FROM users WHERE LOWER(email) = ?", (normalized_email,)).fetchone()
        return dict(row) if row else None
    finally:
        conn.close()

def update_user_password(email: str, new_password: str) -> bool:
    if not email or not new_password:
        return False
    normalized_email = email.strip().lower()
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute("UPDATE users SET password = ? WHERE LOWER(email) = ?", (new_password, normalized_email))
        return cursor.rowcount > 0
    finally:
        conn.close()

# Order Operations
def _format_order_row(row) -> dict:
    d = dict(row)
    # Ensure frontend camelCase properties are also populated
    d['customerEmail'] = d.get('customer_email')
    d['totalPrice'] = d.get('total_price')
    d['paymentMethod'] = d.get('payment_method')
    return d

def save_order(order_data: dict):
    conn = get_db_connection()
    try:
        customer_email = order_data.get('customerEmail') or order_data.get('customer_email') or 'Guest'
        if '@' in customer_email:
            customer_email = customer_email.strip().lower()
        total_price = order_data.get('totalPrice') or order_data.get('total_price') or '$0.00'
        payment_method = order_data.get('paymentMethod') or order_data.get('payment_method') or 'Card'
        
        items_raw = order_data.get('items', [])
        items_val = items_raw if isinstance(items_raw, str) else json.dumps(items_raw)
        
        address_raw = order_data.get('address', {})
        address_val = address_raw if isinstance(address_raw, str) else json.dumps(address_raw)

        conn.execute('''
            INSERT INTO orders (id, customer_email, items, address, total_price, payment_method, status)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        ''', (
            order_data['id'],
            customer_email,
            items_val,
            address_val,
            total_price,
            payment_method,
            order_data.get('status', 'Processing')
        ))
    finally:
        conn.close()

def get_user_orders(email: str) -> list:
    if not email:
        return []
    normalized_email = email.strip().lower()
    conn = get_db_connection()
    try:
        orders = conn.execute(
            "SELECT * FROM orders WHERE LOWER(customer_email) = ? ORDER BY timestamp DESC", 
            (normalized_email,)
        ).fetchall()
        return [_format_order_row(r) for r in orders]
    finally:
        conn.close()

def get_all_orders() -> list:
    conn = get_db_connection()
    try:
        orders = conn.execute("SELECT * FROM orders ORDER BY timestamp DESC").fetchall()
        return [_format_order_row(r) for r in orders]
    finally:
        conn.close()

def delete_order(order_id: str) -> bool:
    conn = get_db_connection()
    try:
        return conn.execute("DELETE FROM orders WHERE id = ?", (order_id,)).rowcount == 1
    finally:
        conn.close()

def update_order_status(order_id: str, status: str) -> bool:
    if not order_id or not status:
        return False
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute("UPDATE orders SET status = ? WHERE id = ?", (status, order_id))
        return cursor.rowcount > 0
    finally:
        conn.close()

# OTP Operations
def save_otp(email: str, otp: str, expires_at: datetime):
    normalized_email = email.strip().lower()
    conn = get_db_connection()
    try:
        conn.execute(
            "INSERT OR REPLACE INTO otps (email, otp, expires_at) VALUES (?, ?, ?)", 
            (normalized_email, str(otp), expires_at.isoformat())
        )
    finally:
        conn.close()

def get_otp(email: str):
    if not email:
        return None
    normalized_email = email.strip().lower()
    conn = get_db_connection()
    try:
        row = conn.execute("SELECT * FROM otps WHERE LOWER(email) = ?", (normalized_email,)).fetchone()
        return dict(row) if row else None
    finally:
        conn.close()

def delete_otp(email: str):
    if not email:
        return
    normalized_email = email.strip().lower()
    conn = get_db_connection()
    try:
        conn.execute("DELETE FROM otps WHERE LOWER(email) = ?", (normalized_email,))
    finally:
        conn.close()
