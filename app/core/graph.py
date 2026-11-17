from typing import Literal
from langgraph.graph import StateGraph, START, END
from langgraph.checkpoint.memory import MemorySaver
from langgraph.types import interrupt

from app.core.state import AgentState
from app.nodes.guardrail import guardrail_node
from app.nodes.context_enricher import context_enricher_node
from app.nodes.damage_inspector import damage_inspector_node
from app.nodes.policy_rag import policy_rag_node
from app.nodes.risk_evaluator import risk_evaluator_node
from app.nodes.executor import executor_node
from app.nodes.chat_responder import chat_responder_node


def human_review_node(state: AgentState) -> dict:
    """
    Pauses execution ONLY for REQUIRE_HITL decisions using LangGraph interrupt().
    Resumed via Command(resume={human_action_taken, human_reviewer_id, ...}).
    """
    human_payload = interrupt({
        "thread_id": state.get("thread_id"),
        "decision_rationale": state.get("decision_rationale"),
        "proposed_refund_amount": state.get("proposed_refund_amount"),
    })
    return {
        "human_action_taken": human_payload.get("human_action_taken"),
        "human_reviewer_id": human_payload.get("human_reviewer_id", "lead_mgr_01"),
        "human_notes": human_payload.get("human_notes"),
        "final_refund_amount": human_payload.get("final_refund_amount"),
    }


# --- CONDITIONAL ROUTING FUNCTIONS ---

def route_after_guardrail(state: AgentState) -> Literal["context_enricher", "policy_rag", "__end__"]:
    """If security guardrail fails, abort immediately; if human executive took over an active chat, mute AI; else route follow-up to policy_rag -> chat_responder."""
    if not state.get("security_passed", True):
        return END
    if state.get("is_follow_up"):
        if state.get("human_takeover") and state.get("workflow_status") == "WAITING_FOR_HUMAN":
            return END
        return "policy_rag"
    return "context_enricher"


def route_after_context_enricher(state: AgentState) -> Literal["damage_inspector", "policy_rag"]:
    """Skip damage inspection for general support/policy Q&A without an order or attachment."""
    if state.get("intent") == "SUPPORT_QA":
        return "policy_rag"
    return "damage_inspector"


def route_after_policy_rag(state: AgentState) -> Literal["chat_responder", "risk_evaluator"]:
    """Route general support/policy Q&A and follow-up questions to chat_responder, dispute claims to risk_evaluator."""
    if state.get("is_follow_up") or state.get("intent") == "SUPPORT_QA":
        return "chat_responder"
    return "risk_evaluator"


def route_after_risk_evaluator(state: AgentState) -> Literal["executor", "human_review", "__end__"]:
    """
    - AUTO_APPROVE -> executor directly (no human pause)
    - REQUIRE_HITL -> human_review (pauses via interrupt) -> executor
    - REJECT / CLARIFY -> END
    """
    decision = state.get("decision")
    if decision == "AUTO_APPROVE":
        return "executor"
    elif decision == "REQUIRE_HITL":
        return "human_review"
    return END


# --- GRAPH BUILDER ---

def build_graph(checkpointer=None):
    """Assembles the LangGraph state machine with conditional HITL interrupt."""
    workflow = StateGraph(AgentState)

    workflow.add_node("guardrail", guardrail_node)
    workflow.add_node("context_enricher", context_enricher_node)
    workflow.add_node("damage_inspector", damage_inspector_node)
    workflow.add_node("policy_rag", policy_rag_node)
    workflow.add_node("risk_evaluator", risk_evaluator_node)
    workflow.add_node("human_review", human_review_node)
    workflow.add_node("executor", executor_node)
    workflow.add_node("chat_responder", chat_responder_node)

    workflow.add_edge(START, "guardrail")

    workflow.add_conditional_edges(
        "guardrail",
        route_after_guardrail,
        {"context_enricher": "context_enricher", "policy_rag": "policy_rag", END: END}
    )

    workflow.add_conditional_edges(
        "context_enricher",
        route_after_context_enricher,
        {"damage_inspector": "damage_inspector", "policy_rag": "policy_rag"}
    )
    workflow.add_edge("damage_inspector", "policy_rag")

    workflow.add_conditional_edges(
        "policy_rag",
        route_after_policy_rag,
        {"chat_responder": "chat_responder", "risk_evaluator": "risk_evaluator"}
    )

    workflow.add_conditional_edges(
        "risk_evaluator",
        route_after_risk_evaluator,
        {"executor": "executor", "human_review": "human_review", END: END}
    )

    workflow.add_edge("human_review", "executor")
    workflow.add_edge("executor", END)
    workflow.add_edge("chat_responder", END)

    if checkpointer is None:
        try:
            import sqlite3
            from pathlib import Path
            from langgraph.checkpoint.sqlite import SqliteSaver

            db_path = Path(__file__).resolve().parents[2] / "data" / "checkpoints.db"
            db_path.parent.mkdir(parents=True, exist_ok=True)
            conn = sqlite3.connect(str(db_path), check_same_thread=False)
            checkpointer = SqliteSaver(conn)
        except Exception:
            checkpointer = MemorySaver()

    return workflow.compile(checkpointer=checkpointer)


def build_chat_graph():
    """Follow-up chat graph: guardrail -> policy_rag -> chat_responder -> END."""
    chat_wf = StateGraph(AgentState)
    chat_wf.add_node("guardrail", guardrail_node)
    chat_wf.add_node("policy_rag", policy_rag_node)
    chat_wf.add_node("chat_responder", chat_responder_node)

    chat_wf.add_edge(START, "guardrail")
    chat_wf.add_conditional_edges(
        "guardrail",
        route_after_guardrail,
        {"context_enricher": "policy_rag", "policy_rag": "policy_rag", END: END}
    )
    chat_wf.add_edge("policy_rag", "chat_responder")
    chat_wf.add_edge("chat_responder", END)
    return chat_wf.compile()


memory_checkpointer = MemorySaver()
customer_agent_app = build_graph(checkpointer=memory_checkpointer)
chat_agent_app = build_chat_graph()
