import json
from pathlib import Path
from typing import Optional, Dict
from app.core.state import CustomerProfile, OrderRecord

BASE_DIR = Path(__file__).resolve().parents[2]
DATA_DIR = BASE_DIR / "test"

CUSTOMER_FILE = DATA_DIR / "customers.json"
ORDERS_FILE = DATA_DIR / "orders.json"

CUSTOMER_DB: Dict[str, CustomerProfile] = {}
ORDERS_DB: Dict[str, OrderRecord] = {}


def load_seed_data():
    """Load seed data into the db."""
    global CUSTOMER_DB, ORDERS_DB

    if CUSTOMER_FILE.exists():
        with open(CUSTOMER_FILE, "r", encoding="utf-8") as f:
            customers_raw = json.load(f)
            CUSTOMER_DB = {
                c["customer_id"]: CustomerProfile(**c) for c in customers_raw
            }
        print(f"[DB] Loaded {len(CUSTOMER_DB)} customers from {CUSTOMER_FILE.name}")
    else:
        print(f"[DB Warning] {CUSTOMER_FILE} not found!")

    if ORDERS_FILE.exists():
        with open(ORDERS_FILE, "r", encoding="utf-8") as f:
            orders_raw = json.load(f)
            ORDERS_DB = {
                o["order_id"].upper(): OrderRecord(**o) for o in orders_raw
            }
        print(f"[DB] Loaded {len(ORDERS_DB)} orders from {ORDERS_FILE.name}")
    else:
        print(f"[DB Warning] {ORDERS_FILE} not found!")


load_seed_data()


def get_customer_by_email(email: str) -> Optional[CustomerProfile]:
    for customer in CUSTOMER_DB.values():
        if customer.email.lower() == email.strip().lower():
            return customer
    return None


def get_customer_by_id(customer_id: str) -> Optional[CustomerProfile]:
    return CUSTOMER_DB.get(customer_id)


def get_order_by_id(order_id: str) -> Optional[OrderRecord]:
    return ORDERS_DB.get(order_id.strip().upper())