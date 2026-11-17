import hashlib
import time
import uuid
from app.core.state import AgentState
from app.tools.mock_stripe import process_stripe_refund

def executor_node(state: AgentState) -> dict:
    """
    Executes the final decision inside LangGraph:
      - REJECTED: terminates claim with policy decline notice
      - REPLACEMENT: generates RMA tracking ID and dispatches replacement
      - PARTIAL_PAY: processes partial Stripe refund (capped at order.amount)
      - APPROVED / AUTO_APPROVE: processes full Stripe refund (capped at order.amount)
    """
    start_time = time.time()
    latencies = dict(state.get("node_latencies") or {})
    messages = list(state.get("messages") or [])
    human_action = state.get("human_action_taken")
    reviewer = state.get("human_reviewer_id") or "lead_mgr_01"
    sender_name = f"Sarah Jenkins ({reviewer})" if human_action else "ResolveDesk Assistant"

    # 1. Human Rejected
    if human_action == "REJECTED":
        msg = state.get("human_notes") or "Your refund claim was reviewed by support management and declined under store policy."
        messages.append({
            "sender": "agent",
            "name": sender_name,
            "text": msg,
            "timestamp": "Just now",
        })
        latencies["executor"] = max(int((time.time() - start_time) * 1000), 15)
        return {
            "decision": "REJECT",
            "workflow_status": "TERMINATED",
            "outbound_customer_message": msg,
            "stripe_refund_id": None,
            "node_latencies": latencies,
            "messages": messages,
        }

    order = state.get("order")
    if not order:
        msg = "Unable to execute settlement without a valid order record."
        latencies["executor"] = max(int((time.time() - start_time) * 1000), 10)
        return {
            "workflow_status": "TERMINATED",
            "outbound_customer_message": msg,
            "node_latencies": latencies,
        }

    # 2. Replacement Approved
    if human_action == "REPLACEMENT":
        repl_id = f"RMA-REP-{uuid.uuid4().hex[:6].upper()}"
        msg = (
            f"Your replacement request has been approved! A brand new {order.item_name} "
            f"has been dispatched with express shipping (Tracking: #{repl_id}) along with a prepaid return shipping label."
        )
        messages.append({
            "sender": "agent",
            "name": sender_name,
            "text": msg,
            "timestamp": "Just now",
        })
        latencies["executor"] = max(int((time.time() - start_time) * 1000), 20)
        return {
            "decision": "APPROVED",
            "rma_tracking_id": repl_id,
            "outbound_customer_message": msg,
            "workflow_status": "COMPLETED",
            "node_latencies": latencies,
            "messages": messages,
        }

    # 3. Full or Partial Refund via Stripe (always capped at order.amount)
    raw_amount = state.get("final_refund_amount") if human_action == "PARTIAL_PAY" else state.get("proposed_refund_amount", order.amount)
    amount = min(float(raw_amount or order.amount), float(order.amount))

    idempotency_key = hashlib.sha256(f"{state['thread_id']}:{order.order_id}:{human_action or 'AUTO'}".encode()).hexdigest()
    refund_response = process_stripe_refund(
        order_id=order.order_id,
        amount=amount,
        idempotency_key=idempotency_key,
        reason=state.get("decision_rationale", "customer_dispute")
    )
    refund_id = refund_response.get("id")

    if human_action == "PARTIAL_PAY":
        customer_msg = (
            f"Your Partial Refund of ${amount:.2f} for order {order.order_id} ({order.item_name}) "
            f"has been approved and processed! (Stripe ID: {refund_id}). You may keep the product."
        )
    else:
        customer_msg = (
            f"Your refund of ${amount:.2f} for order {order.order_id} ({order.item_name}) has succeeded! "
            f"Transaction reference: {refund_id}. Funds will return to your original payment method in 3-5 business days."
        )

    messages.append({
        "sender": "agent",
        "name": sender_name,
        "text": customer_msg,
        "timestamp": "Just now",
    })
    latencies["executor"] = max(int((time.time() - start_time) * 1000), 1)

    return {
        "decision": "APPROVED",
        "final_refund_amount": amount,
        "stripe_refund_id": refund_id,
        "outbound_customer_message": customer_msg,
        "workflow_status": "COMPLETED",
        "node_latencies": latencies,
        "messages": messages,
    }
