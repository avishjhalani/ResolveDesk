import time
import hashlib
from pathlib import Path
import chromadb
from app.core.state import AgentState

BASE_DIR = Path(__file__).resolve().parents[2]
POLICY_FILE = BASE_DIR / "data" / "policies" / "refund_policy.md"
CHROMA_DIR = BASE_DIR / "data" / "chroma_db"
HASH_FILE = CHROMA_DIR / "policy_hash.txt"

def _get_policy_collection():
    CHROMA_DIR.mkdir(parents=True, exist_ok=True)
    client = chromadb.PersistentClient(path=str(CHROMA_DIR))
    collection = client.get_or_create_collection(name="refund_policies")

    if POLICY_FILE.exists():
        raw_text = POLICY_FILE.read_text(encoding="utf-8")
        current_hash = hashlib.sha256(raw_text.encode("utf-8")).hexdigest()
        saved_hash = HASH_FILE.read_text(encoding="utf-8").strip() if HASH_FILE.exists() else ""

        sections = [s.strip() for s in raw_text.split("## ") if s.strip()]
        docs = [f"## {s}" for s in sections]
        ids = [f"policy_{i}" for i in range(len(docs))]

        if collection.count() != len(docs) or current_hash != saved_hash:
            existing = collection.get()
            if existing and existing.get("ids"):
                collection.delete(ids=existing["ids"])
            collection.add(documents=docs, ids=ids)
            HASH_FILE.write_text(current_hash, encoding="utf-8")
            print(f"[RAG] Re-indexed {len(docs)} policy sections into ChromaDB.")

    return collection

def policy_rag_node(state: AgentState) -> dict:
    """Retrieves relevant return policies from ChromaDB."""
    start_time = time.time()
    latencies = dict(state.get("node_latencies") or {})

    collection = _get_policy_collection()

    order = state.get("order")
    category = order.item_category if order else "general"
    item_name = order.item_name if order else ""
    is_final = order.is_final_sale if order else False
    query = (
        f"Item: {item_name}. Category: {category}. Final sale: {is_final}. "
        f"Amount: {state.get('proposed_refund_amount', 0)}. {state.get('raw_user_message', '')}"
    )

    is_qa = state.get("intent") == "SUPPORT_QA" or state.get("is_follow_up")
    n_results = min(max(collection.count(), 1), 8 if is_qa else 2)
    results = collection.query(query_texts=[query], n_results=n_results)
    clauses = results["documents"][0] if results and results.get("documents") else []

    latencies["policy_rag"] = max(int((time.time() - start_time) * 1000), 1)

    return {
        "policy_clauses": clauses,
        "node_latencies": latencies
    }
