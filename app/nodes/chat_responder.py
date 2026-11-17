import time
from app.core.state import AgentState
from app.core.llm import get_llm

def chat_responder_node(state: AgentState) -> dict:
    """
    Handles follow-up customer questions inside LangGraph after guardrail & policy RAG.
    Uses full LangGraph state (resolution taken, RMA tracking, Stripe ID, history, and policies).
    """
    start_time = time.time()
    latencies = dict(state.get("node_latencies") or {})
    messages = list(state.get("messages") or [])

    order = state.get("order")
    customer = state.get("customer")
    cust_name = (customer.name if customer and customer.name else None) or "Customer"
    order_id = order.order_id if order else "your order"
    item_name = order.item_name if order else "your item"
    amount = order.amount if order else 0.0
    status = state.get("workflow_status", "PROCESSING")
    decision = state.get("decision", "")
    human_action = state.get("human_action_taken")
    rma_id = state.get("rma_tracking_id")
    stripe_id = state.get("stripe_refund_id")
    final_amt = state.get("final_refund_amount")
    rationale = state.get("decision_rationale", "")
    clauses = "\n".join(state.get("policy_clauses") or [])
    user_msg = state.get("raw_user_message", "")

    history_lines = "\n".join(
        f"{m.get('name', m.get('sender'))}: {m.get('text', '')}"
        for m in messages[-8:]
    )

    order_context = (
        f"Order: {order_id} ({item_name}, ${amount:.2f}). "
        f"Ticket state: workflow_status={status}, decision={decision}, human_action_taken={human_action}, "
        f"rma_tracking_id={rma_id}, stripe_refund_id={stripe_id}, final_refund_amount={final_amt}. "
        f"Rationale: {rationale}."
        if order
        else "General customer support / policy inquiry (no specific order attached yet)."
    )

    try:
        llm = get_llm(temperature=0.2)
        system_prompt = (
            f"You are ResolveDesk Assistant, a helpful and factual customer support AI. "
            f"Speaking with {cust_name}. NEVER use square bracket placeholders like [Customer Name]. "
            f"{order_context}\n"
            f"Store policies:\n{clauses}\n\n"
            f"Recent conversation:\n{history_lines}\n\n"
            f"Rules: Answer the customer's question directly and clearly using the store policies, "
            f"ticket state, and conversation history above. If they ask about company refund, return, "
            f"or category policies, summarize the exact rules clearly without demanding an Order ID. "
            f"If a replacement or refund was already approved/scheduled, state that clearly with its tracking/reference ID "
            f"and do NOT say the request is being reviewed again. Keep it concise in plain text (no markdown asterisks)."
        )
        response = llm.invoke([
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_msg}
        ])
        reply_text = response.content.replace("**", "")
    except Exception as e:
        print(f"[Chat Responder Fallback] {e}")
        reply_text = (
            f"Your ticket for {order_id} is currently {status}."
            + (f" Replacement tracking: #{rma_id}." if rma_id else "")
        )

    messages.append({
        "sender": "agent",
        "name": "ResolveDesk Assistant",
        "text": reply_text,
        "timestamp": "Just now",
    })

    latencies["chat_responder"] = max(int((time.time() - start_time) * 1000), 50)

    result = {
        "outbound_customer_message": reply_text,
        "node_latencies": latencies,
        "messages": messages,
        "is_follow_up": False,
    }
    if not state.get("decision") and not order:
        result["decision"] = "CLARIFY"
        result["workflow_status"] = "WAITING_FOR_HUMAN"
        result["decision_rationale"] = "General support / policy Q&A handled by ResolveDesk Assistant."
    return result
