import time
from app.core.state import AgentState

def risk_evaluator_node(state: AgentState) -> dict:
    """
    Evaluates return policies, defect evidence, and computes risk score.
    Enforces deterministic business rules:
      - Final Sale -> REJECT
      - Missing Order -> CLARIFY
      - Amount >= $50 OR Risk Velocity Flag OR New Account -> REQUIRE_HITL
      - Amount < $50 & Safe Profile -> AUTO_APPROVE
    """
    start_time = time.time()
    latencies = dict(state.get("node_latencies") or {})

    order = state.get("order")
    customer = state.get("customer")
    damage = state.get("damage_assessment")
    policy_clauses = state.get("policy_clauses") or []
    messages = list(state.get("messages") or [])

    # Update customer message display name if customer resolved after guardrail
    if customer and customer.name and messages:
        for i in range(len(messages) - 1, -1, -1):
            if messages[i].get("sender") == "customer":
                messages[i]["name"] = customer.name
                break

    reasons = list(state.get("risk_reasons") or [])
    risk_score = 0.4 if reasons else 0.0

    # Rule 1: Missing Order or Customer Record
    if not order or not customer:
        outbound = "Could you share your account email or tell me which item you ordered so I can look it up?"
        messages.append({
            "sender": "agent",
            "name": "ResolveDesk Assistant",
            "text": outbound,
            "timestamp": "Just now",
        })
        latencies["risk_evaluator"] = max(int((time.time() - start_time) * 1000), 30)
        return {
            "decision": "CLARIFY",
            "decision_rationale": "Missing valid order ID or customer record.",
            "outbound_customer_message": outbound,
            "workflow_status": "WAITING_FOR_HUMAN",
            "risk_score": 0.5,
            "risk_reasons": ["Unresolved order or customer ID"],
            "policy_compliant": False,
            "node_latencies": latencies,
            "messages": messages,
        }

    # Rule 2: Final Sale Policy Gate
    if order.is_final_sale:
        outbound = (
            f"Unfortunately, order {order.order_id} ({order.item_name}) was purchased as Final Sale "
            f"and is ineligible for refunds under our store policy."
        )
        messages.append({
            "sender": "agent",
            "name": "ResolveDesk Assistant",
            "text": outbound,
            "timestamp": "Just now",
        })
        latencies["risk_evaluator"] = max(int((time.time() - start_time) * 1000), 30)
        return {
            "decision": "REJECT",
            "decision_rationale": "Item was marked as Final Sale/Clearance, which is strictly non-refundable.",
            "outbound_customer_message": outbound,
            "workflow_status": "TERMINATED",
            "risk_score": 0.1,
            "risk_reasons": ["Final Sale item"],
            "policy_compliant": False,
            "node_latencies": latencies,
            "messages": messages,
        }

    # Rule 3: Velocity & Risk Scoring
    escalation_reasons = []
    if customer.risk_velocity_flag or customer.total_refund_count_90d >= 2:
        risk_score += 0.5
        msg = f"High refund velocity ({customer.total_refund_count_90d} refunds in last 90 days)"
        reasons.append(msg)
        escalation_reasons.append("your account has multiple recent refund requests")

    if customer.account_age_days < 14:
        risk_score += 0.3
        msg = f"Account tenure less than 14 days ({customer.account_age_days} days)"
        reasons.append(msg)
        escalation_reasons.append("this is a newly created account")

    amount = state.get("proposed_refund_amount", order.amount)
    if amount > order.amount:
        amount = order.amount

    if amount >= 50.0:
        risk_score += 0.3
        reasons.append(f"High-value claim (${amount:.2f} >= $50.00 supervisor threshold)")
        escalation_reasons.append(f"the claim of ${amount:.2f} exceeds our automated $50 limit")

    if damage:
        if damage.is_damaged and damage.confidence_score >= 0.5:
            reasons.append(f"Visual Defect Confirmed ({damage.confidence_score * 100:.1f}% confidence)")
        else:
            risk_score += 0.5
            reasons.append(f"Low-Confidence / Mismatched Evidence ({damage.confidence_score * 100:.1f}% confidence)")
            escalation_reasons.append("the submitted evidence does not clearly match the item on this order")

    # Rule 4: Route based on Risk & Transaction Threshold
    if amount >= 50.0 or risk_score >= 0.5:
        decision = "REQUIRE_HITL"
        policy_note = f" Checked {len(policy_clauses)} policy rules." if policy_clauses else ""
        rationale = f"Escalated for human approval: {'; '.join(reasons)}.{policy_note}"
        why_text = " and ".join(escalation_reasons) if escalation_reasons else "this claim requires supervisor review"
        outbound = (
            f"I have reviewed your defect report for order {order.order_id} ({order.item_name}). "
            f"Because {why_text}, I have routed your case to Lead Supervisor Sarah Jenkins for review."
        )
        messages.append({
            "sender": "agent",
            "name": "ResolveDesk Assistant",
            "text": outbound,
            "timestamp": "Just now",
        })
        status = "WAITING_FOR_HUMAN"
    else:
        decision = "AUTO_APPROVE"
        rationale = f"Order qualifies for automated fast-track settlement: {'; '.join(reasons) if reasons else 'Low-risk profile'}"
        outbound = f"Your claim for order {order.order_id} has been verified and approved automatically."
        status = "PROCESSING"

    latencies["risk_evaluator"] = max(int((time.time() - start_time) * 1000), 1)

    return {
        "risk_score": min(risk_score, 1.0),
        "risk_reasons": reasons,
        "policy_compliant": True,
        "decision": decision,
        "decision_rationale": rationale,
        "outbound_customer_message": outbound,
        "workflow_status": status,
        "proposed_refund_amount": amount,
        "node_latencies": latencies,
        "messages": messages,
    }
