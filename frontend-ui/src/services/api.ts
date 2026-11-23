import type { TicketItem, TicketDetail, DemoScenario } from '../types';

const API_BASE = '';

export async function fetchTickets(): Promise<TicketItem[]> {
  const res = await fetch(`${API_BASE}/api/tickets`);
  if (!res.ok) throw new Error('Failed to fetch tickets');
  return res.json();
}

export async function fetchTicketDetail(threadId: string): Promise<TicketDetail> {
  const res = await fetch(`${API_BASE}/api/tickets/${threadId}`);
  if (!res.ok) throw new Error(`Failed to fetch ticket ${threadId}`);
  return res.json();
}

export async function fetchInitialCleanState(): Promise<TicketDetail> {
  const res = await fetch(`${API_BASE}/api/demo/initial-state`);
  if (!res.ok) throw new Error('Failed to fetch initial state');
  return res.json();
}

export async function fetchDemoScenarios(): Promise<DemoScenario[]> {
  const res = await fetch(`${API_BASE}/api/demo/scenarios`);
  if (!res.ok) throw new Error('Failed to fetch demo scenarios');
  return res.json();
}

export async function uploadDisputeEvidence(file: File): Promise<{
  filename: string;
  s3_key: string;
  url: string;
  size: string;
}> {
  const formData = new FormData();
  formData.append('file', file);
  const res = await fetch(`${API_BASE}/api/dispute/upload`, {
    method: 'POST',
    body: formData
  });
  if (!res.ok) throw new Error('Failed to upload defect evidence');
  return res.json();
}

export async function submitNewDispute(
  message: string,
  customerEmail?: string,
  imageS3Key?: string,
  attachmentName?: string,
  attachmentUrl?: string,
  threadId?: string
): Promise<TicketDetail> {
  const res = await fetch(`${API_BASE}/api/dispute/submit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message,
      customer_email: customerEmail,
      image_s3_key: imageS3Key,
      attachment_name: attachmentName,
      attachment_url: attachmentUrl,
      thread_id: threadId
    })
  });
  if (!res.ok) throw new Error('Failed to submit dispute');
  return res.json();
}

export async function sendChatMessage(threadId: string, message: string): Promise<TicketDetail> {
  const res = await fetch(`${API_BASE}/api/chat/message`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      thread_id: threadId,
      message
    })
  });
  if (!res.ok) throw new Error('Failed to send chat message');
  return res.json();
}

export async function executeOperatorAction(
  threadId: string,
  action: 'APPROVED' | 'PARTIAL_PAY' | 'REPLACEMENT' | 'REJECTED' | 'REPLY',
  amount?: number,
  reviewerId: string = 'lead_mgr_01',
  notes?: string
): Promise<TicketDetail> {
  const res = await fetch(`${API_BASE}/api/operator/action`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      thread_id: threadId,
      action,
      amount,
      reviewer_id: reviewerId,
      notes
    })
  });
  if (!res.ok) throw new Error('Failed to submit operator action');
  return res.json();
}

export async function sendOperatorReply(
  threadId: string,
  text: string,
  reviewerId: string = 'lead_mgr_01'
): Promise<TicketDetail> {
  return executeOperatorAction(threadId, 'REPLY', undefined, reviewerId, text);
}
