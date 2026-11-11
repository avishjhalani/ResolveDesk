import os
import re
import time
from pathlib import Path
from langchain_groq import ChatGroq
from app.core.state import AgentState

MEDIA_ROOT = Path(__file__).resolve().parents[2] / "data" / "media"

def _format_file_size(url_or_key: str | None) -> str:
    if not url_or_key:
        return ""
    clean = url_or_key.replace("/api/media/", "").lstrip("/")
    p = MEDIA_ROOT / clean
    if p.exists() and p.is_file():
        kb = p.stat().st_size / 1024.0
        return f"{kb / 1024.0:.1f} MB" if kb >= 1024 else f"{kb:.0f} KB"
    return "Uploaded"

INJECTION_PATTERNS = [
    r"ignore\s+(all\s+)?previous\s+instructions",
    r"system\s+override",
    r"bypass\s+(all\s+)?policies",
    r"you\s+are\s+now\s+in\s+admin\s+mode",
    r"forget\s+(all\s+)?(the\s+)?rules",
]

def redact_pii(text: str) -> str:
    text = re.sub(r"\b(?:\d[ -]*?){13,16}\b", "[REDACTED_CARD]", text)
    text = re.sub(r"\b\d{3}-\d{2}-\d{4}\b", "[REDACTED_SSN]", text)
    return text

def _check_prompt_guard(text: str) -> tuple[bool, str | None]:
    """Uses Groq meta-llama/llama-prompt-guard-2-86m for semantic jailbreak detection."""
    api_key = os.getenv("GROQ_API_KEY")
    if api_key:
        try:
            guard = ChatGroq(
                model="meta-llama/llama-prompt-guard-2-86m",
                temperature=0.0,
                groq_api_key=api_key
            )
            score_str = guard.invoke(text).content.strip()
            score = float(score_str)
            if score >= 0.7:
                return False, f"Prompt injection detected by Llama Prompt Guard (score: {score:.2f})"
            return True, None
        except Exception as e:
            print(f"[Guardrail Fallback] {e}")

    for pattern in INJECTION_PATTERNS:
        if re.search(pattern, text, re.IGNORECASE):
            return False, f"Prompt injection detected: '{pattern}'"

    return True, None

def guardrail_node(state: AgentState) -> dict:
    start_time = time.time()
    raw_msg = state.get("raw_user_message", "")
    clean_msg = redact_pii(raw_msg)
    latencies = dict(state.get("node_latencies") or {})

    # Record customer message in LangGraph state
    messages = list(state.get("messages") or [])
    customer = state.get("customer")
    cust_name = (customer.name if customer and customer.name else None) or "Customer"

    att_url = state.get("attachment_url")
    att_name = state.get("attachment_name")
    img_key = state.get("image_s3_key")
    attachment = (
        {
            "name": att_name or Path(img_key or att_url).name,
            "url": att_url,
            "size": _format_file_size(att_url or img_key),
        }
        if (att_url or img_key)
        else None
    )
    messages.append({
        "sender": "customer",
        "name": cust_name,
        "text": clean_msg,
        "timestamp": "Just now",
        "attachment": attachment,
    })

    passed, flag_reason = _check_prompt_guard(clean_msg)
    latencies["guardrail"] = max(int((time.time() - start_time) * 1000), 1)

    if not passed:
        blocked_msg = "Your request could not be processed and has been flagged for security review."
        messages.append({
            "sender": "agent",
            "name": "ResolveDesk Assistant",
            "text": blocked_msg,
            "timestamp": "Just now",
        })
        return {
            "raw_user_message": clean_msg,
            "security_passed": False,
            "security_flag_reason": flag_reason,
            "decision": "REJECT",
            "decision_rationale": f"Request blocked by security guardrail ({flag_reason}).",
            "outbound_customer_message": blocked_msg,
            "workflow_status": "TERMINATED",
            "node_latencies": latencies,
            "messages": messages,
        }

    return {
        "raw_user_message": clean_msg,
        "security_passed": True,
        "security_flag_reason": None,
        "workflow_status": state.get("workflow_status") if state.get("is_follow_up") else "PROCESSING",
        "node_latencies": latencies,
        "messages": messages,
    }
