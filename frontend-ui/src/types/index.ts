export interface TicketItem {
  thread_id: string;
  user_id: string;
  customer_name: string;
  customer_email: string;
  order_id: string;
  transaction_id: string;
  amount: number;
  channel: string;
  created_at: string;
  status: 'PROCESSING' | 'WAITING_FOR_HUMAN' | 'COMPLETED' | 'TERMINATED';
  decision?: 'AUTO_APPROVE' | 'REQUIRE_HITL' | 'REJECT' | 'CLARIFY';
  snippet: string;
}

export interface CustomerProfile {
  customer_id: string;
  email: string;
  account_age_days: number;
  lifetime_spend: number;
  total_refund_count_90d: number;
  risk_velocity_flag: boolean;
}

export interface OrderRecord {
  order_id: string;
  customer_id: string;
  item_name: string;
  item_category: string;
  amount: number;
  purchase_date: string;
  delivery_date?: string;
  is_delivered: boolean;
  is_final_sale: boolean;
  catalog_image_url?: string;
  demo_defect_image_url?: string;
  specs?: string;
  defect_description?: string;
  defect_category?: string;
  transaction_id?: string;
  payment_method?: string;
}

export interface DamageInspectionResult {
  is_damaged: boolean;
  confidence_score: number;
  detected_issue: string;
  notes: string;
  defect_image_url?: string;
}

export interface ChatMessageAttachment {
  name?: string;
  url?: string;
  size?: string;
  s3_key?: string;
}

export interface ChatMessage {
  sender: 'customer' | 'agent' | 'system';
  name: string;
  text: string;
  timestamp: string;
  attachment?: ChatMessageAttachment | null;
}

export interface TicketDetail {
  thread_id: string;
  user_id: string;
  customer_name?: string;
  customer_email?: string;
  order_id?: string;
  item_name?: string;
  amount?: number;
  transaction_id?: string;
  payment_method?: string;
  is_paused: boolean;
  next_pending_node: string[];
  workflow_status: 'PROCESSING' | 'WAITING_FOR_HUMAN' | 'COMPLETED' | 'TERMINATED';
  security_passed?: boolean;
  decision?: 'AUTO_APPROVE' | 'REQUIRE_HITL' | 'REJECT' | 'CLARIFY' | 'APPROVED' | null;
  rma_tracking_id?: string | null;
  decision_rationale?: string;
  refund_reason?: string;
  refund_category?: string;
  catalog_image_url?: string;
  defect_image_url?: string;
  product_catalog_spec?: string;
  damage_assessment?: DamageInspectionResult | null;
  risk_score: number;
  risk_reasons: string[];
  policy_clauses: string[];
  node_latencies?: Record<string, number>;
  stripe_refund_id?: string;
  outbound_customer_message?: string;
  customer?: CustomerProfile;
  order?: OrderRecord;
  messages: ChatMessage[];
}

export interface DemoScenario {
  id: string;
  title: string;
  order_id: string;
  item_name: string;
  amount: number;
  prompt_text: string;
  attachment_name?: string | null;
  attachment_url?: string | null;
  attachment_size?: string | null;
  defect_category?: string;
}
