from typing import List, Optional, Literal, TypedDict, Dict, Any
from pydantic import BaseModel

class CustomerProfile(BaseModel):
    customer_id: str
    name: Optional[str] = None
    email: str
    account_age_days: int
    lifetime_spend: float
    total_refund_count_90d: int
    risk_velocity_flag: bool = False

class OrderRecord(BaseModel):
    order_id: str
    customer_id: str
    item_name: str
    item_category: str
    amount: float
    purchase_date: str
    delivery_date: Optional[str] = None
    is_delivered: bool = True
    is_final_sale: bool = False
    catalog_image_url: Optional[str] = None
    demo_defect_image_url: Optional[str] = None
    specs: Optional[str] = None
    defect_description: Optional[str] = None
    defect_category: Optional[str] = None
    transaction_id: Optional[str] = None
    payment_method: Optional[str] = None

class DamageInspectionResult(BaseModel):
    is_damaged: bool
    confidence_score: float
    detected_issue: str
    notes: str
    defect_image_url: Optional[str] = None

class AgentState(TypedDict, total=False):
    thread_id: str
    raw_user_message: str
    customer_email: Optional[str]
    image_s3_key: Optional[str]
    attachment_name: Optional[str]
    attachment_url: Optional[str]
    is_follow_up: bool
    intent: Optional[Literal["DISPUTE_CLAIM", "SUPPORT_QA"]]

    customer: Optional[CustomerProfile]
    order: Optional[OrderRecord]

    security_passed: bool
    security_flag_reason: Optional[str]

    damage_assessment: Optional[DamageInspectionResult]
    policy_clauses: List[str]
    policy_compliant: bool

    risk_score: float
    risk_reasons: List[str]

    decision: Optional[Literal["AUTO_APPROVE", "REQUIRE_HITL", "REJECT", "CLARIFY", "APPROVED"]]
    proposed_refund_amount: float
    decision_rationale: str

    human_action_taken: Optional[Literal["APPROVED", "PARTIAL_PAY", "REPLACEMENT", "REJECTED"]]
    human_takeover: bool
    human_reviewer_id: Optional[str]
    human_notes: Optional[str]
    final_refund_amount: Optional[float]

    stripe_refund_id: Optional[str]
    rma_tracking_id: Optional[str]
    outbound_customer_message: str
    workflow_status: Literal["PROCESSING", "WAITING_FOR_HUMAN", "COMPLETED", "TERMINATED"]
    node_latencies: Dict[str, int]
    messages: List[Dict[str, Any]]
