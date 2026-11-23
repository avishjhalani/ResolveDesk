import React, { useState, useRef, useEffect } from 'react';
import type { TicketDetail } from '../types';
import { 
  Check, X, Zap, Package, 
  AlertTriangle, CheckCircle2, ShieldCheck, Database, 
  Cpu, Eye, FileText, Send, Bot, MessageSquare
} from 'lucide-react';

interface SupportScreenProps {
  ticket: TicketDetail | null;
  onOperatorAction: (action: 'APPROVED' | 'PARTIAL_PAY' | 'REPLACEMENT' | 'REJECTED' | 'REPLY', amount?: number) => Promise<void>;
  onSendOperatorReply: (text: string) => Promise<void>;
  loadingAction: boolean;
}

const fmtMoney = (val: number) => (val % 1 === 0 ? val.toFixed(0) : val.toFixed(2));

export const SupportScreen: React.FC<SupportScreenProps> = ({
  ticket,
  onOperatorAction,
  onSendOperatorReply,
  loadingAction
}) => {
  const [selectedPartialPercent, setSelectedPartialPercent] = useState<number>(50);
  const [customAmount, setCustomAmount] = useState<string>('0.00');
  const [operatorReply, setOperatorReply] = useState<string>('');
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  const isClean = !ticket || ticket.thread_id.startsWith('clean_') || (ticket.messages?.length || 0) <= 1;
  const orderAmount = ticket?.order?.amount ?? ticket?.amount ?? 0;

  // Reset partial refund controls whenever switching tickets or clicking Clean Start
  useEffect(() => {
    setSelectedPartialPercent(50);
    setCustomAmount((orderAmount * 0.5).toFixed(2));
  }, [ticket?.thread_id, orderAmount]);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [ticket?.messages]);

  const partialAmount =
    selectedPartialPercent === 50
      ? orderAmount * 0.5
      : selectedPartialPercent === 75
      ? orderAmount * 0.75
      : Math.min(Math.max(parseFloat(customAmount) || 0, 0), orderAmount);

  const handlePartialSelect = (pct: number) => {
    setSelectedPartialPercent(pct);
    setCustomAmount((orderAmount * (pct / 100)).toFixed(2));
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!operatorReply.trim() || isClean) return;
    const msg = operatorReply;
    setOperatorReply('');
    await onSendOperatorReply(msg);
  };

  const isPaused = Boolean(ticket?.is_paused && ticket?.workflow_status === 'WAITING_FOR_HUMAN');
  const isCompleted = ticket?.workflow_status === 'COMPLETED';
  const isTerminated = ticket?.workflow_status === 'TERMINATED';
  const isGuardrailBlocked = ticket?.security_passed === false || (isTerminated && ticket?.decision === 'REJECT' && !ticket?.order);
  const canDecide = isPaused && !loadingAction && !isClean;

  const catalogImg = ticket?.catalog_image_url || ticket?.order?.catalog_image_url || null;
  const defectImg =
    ticket?.defect_image_url ||
    ticket?.damage_assessment?.defect_image_url ||
    ticket?.messages.find(m => m.attachment?.url)?.attachment?.url ||
    null;

  const damageConfidence = ticket?.damage_assessment?.confidence_score
    ? (ticket.damage_assessment.confidence_score * 100).toFixed(1)
    : null;

  const detectedIssue =
    ticket?.damage_assessment?.detected_issue ||
    (defectImg ? ticket?.refund_reason : null);

  const catalogSpecs = ticket?.product_catalog_spec || ticket?.order?.specs || '';
  const latencies = ticket?.node_latencies || {};

  const messages = ticket?.messages || [];

  return (
    <div className="flex-1 min-w-0 flex gap-3 h-full overflow-hidden select-none">
      {/* Main Operations Console (Center) */}
      <div className="flex-1 min-w-0 bg-white rounded-3xl border border-slate-200 shadow-md flex flex-col h-full overflow-y-auto p-3.5 space-y-2.5">
        {/* 1. Header */}
        <div className="flex items-center justify-between pb-2.5 border-b border-slate-200 shrink-0">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-bold text-slate-900">Refund Review</h1>
              <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-300">
                #{ticket?.thread_id || 'new'}
              </span>
            </div>
            <p className="text-[11px] text-slate-500">
              Inspect the order, compare photos, and choose an outcome.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {isPaused ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-300 text-amber-800 text-xs font-semibold">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                <span>Needs Review</span>
              </span>
            ) : isCompleted ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-300 text-emerald-800 text-xs font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>Resolved</span>
              </span>
            ) : isTerminated ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-50 border border-red-300 text-red-800 text-xs font-semibold">
                <AlertTriangle className="w-3.5 h-3.5 text-red-600" />
                <span>Blocked</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 text-slate-700 text-xs font-medium">
                <span>Ready</span>
              </span>
            )}
          </div>
        </div>

        {/* 2. Pipeline Strip */}
        <div className="p-2.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-800">Pipeline</span>
            <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
              isPaused
                ? 'bg-amber-100 text-amber-800 border border-amber-300'
                : isCompleted
                ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                : isTerminated
                ? 'bg-red-100 text-red-800 border border-red-300'
                : 'bg-slate-200 text-slate-700'
            }`}>
              {isClean ? 'Waiting' : isPaused ? 'Paused before payout' : isCompleted ? 'Completed' : isTerminated ? 'Terminated' : 'Active'}
            </span>
          </div>

          <div className="grid grid-cols-5 gap-1.5 items-stretch">
            {/* Guardrail */}
            <div className={`p-2 rounded-xl bg-white border space-y-1 ${
              isClean ? 'border-slate-200' : isGuardrailBlocked ? 'border-red-400 bg-red-50/40' : 'border-emerald-300'
            }`}>
              <div className="flex flex-wrap items-center justify-between gap-0.5 text-[10px]">
                <span className="font-semibold text-slate-800 flex items-center gap-1">
                  <ShieldCheck className={`w-3 h-3 shrink-0 ${isClean ? 'text-slate-400' : isGuardrailBlocked ? 'text-red-600' : 'text-emerald-600'}`} />
                  Guardrail
                </span>
                <span className="text-slate-400 font-mono text-[9px]">
                  {latencies.guardrail ? `${latencies.guardrail}ms` : '—'}
                </span>
              </div>
              <span className={`inline-block px-1.5 py-0.5 rounded font-semibold text-[9px] ${
                isClean
                  ? 'bg-slate-100 text-slate-500'
                  : isGuardrailBlocked
                  ? 'bg-red-100 text-red-800'
                  : 'bg-emerald-50 text-emerald-700'
              }`}>
                {isClean ? 'Waiting' : isGuardrailBlocked ? 'Blocked' : 'Passed'}
              </span>
            </div>

            {/* Lookup */}
            <div className={`p-2 rounded-xl bg-white border space-y-1 ${
              isClean || !latencies.context_enricher ? 'border-slate-200' : 'border-blue-300'
            }`}>
              <div className="flex flex-wrap items-center justify-between gap-0.5 text-[10px]">
                <span className="font-semibold text-slate-800 flex items-center gap-1">
                  <Database className={`w-3 h-3 shrink-0 ${latencies.context_enricher ? 'text-blue-600' : 'text-slate-400'}`} />
                  Lookup
                </span>
                <span className="text-slate-400 font-mono text-[9px]">
                  {latencies.context_enricher ? `${latencies.context_enricher}ms` : '—'}
                </span>
              </div>
              <span className={`inline-block px-1.5 py-0.5 rounded font-semibold text-[9px] truncate max-w-full ${
                latencies.context_enricher ? 'bg-blue-50 text-blue-700' : 'bg-slate-100 text-slate-500'
              }`}>
                {isClean ? 'Waiting' : isGuardrailBlocked ? 'Skipped' : ticket?.user_id || 'Not found'}
              </span>
            </div>

            {/* Policy */}
            <div className={`p-2 rounded-xl bg-white border space-y-1 ${
              isClean || !latencies.policy_rag ? 'border-slate-200' : 'border-indigo-300'
            }`}>
              <div className="flex flex-wrap items-center justify-between gap-0.5 text-[10px]">
                <span className="font-semibold text-slate-800 flex items-center gap-1">
                  <FileText className={`w-3 h-3 shrink-0 ${latencies.policy_rag ? 'text-indigo-600' : 'text-slate-400'}`} />
                  Policy
                </span>
                <span className="text-slate-400 font-mono text-[9px]">
                  {latencies.policy_rag ? `${latencies.policy_rag}ms` : '—'}
                </span>
              </div>
              <span className={`inline-block px-1.5 py-0.5 rounded font-semibold text-[9px] ${
                latencies.policy_rag ? 'bg-indigo-50 text-indigo-700' : 'bg-slate-100 text-slate-500'
              }`}>
                {isClean ? 'Waiting' : isGuardrailBlocked ? 'Skipped' : `${ticket?.policy_clauses?.length || 0} rules`}
              </span>
            </div>

            {/* Risk */}
            <div className={`p-2 rounded-xl bg-white space-y-1 ${
              isClean || !latencies.risk_evaluator
                ? 'border border-slate-200'
                : isPaused
                ? 'border-2 border-amber-500'
                : 'border border-amber-300'
            }`}>
              <div className="flex flex-wrap items-center justify-between gap-0.5 text-[10px]">
                <span className="font-semibold text-slate-800 flex items-center gap-1">
                  <Cpu className={`w-3 h-3 shrink-0 ${latencies.risk_evaluator ? 'text-amber-600' : 'text-slate-400'}`} />
                  Risk
                </span>
                <span className="text-slate-400 font-mono text-[9px]">
                  {latencies.risk_evaluator ? `${latencies.risk_evaluator}ms` : '—'}
                </span>
              </div>
              <span className={`inline-block px-1.5 py-0.5 rounded font-semibold text-[9px] truncate max-w-full ${
                !latencies.risk_evaluator
                  ? 'bg-slate-100 text-slate-500'
                  : ticket?.decision === 'REJECT'
                  ? 'bg-red-100 text-red-800'
                  : 'bg-amber-50 text-amber-800'
              }`}>
                {isClean ? 'Waiting' : isGuardrailBlocked ? 'Skipped' : ticket?.decision || 'Evaluated'}
              </span>
            </div>

            {/* Payout */}
            <div className={`p-2 rounded-xl bg-white space-y-1 ${
              isCompleted ? 'border border-emerald-400 bg-emerald-50/30' : 'border border-slate-200'
            }`}>
              <div className="flex flex-wrap items-center justify-between gap-0.5 text-[10px]">
                <span className="font-semibold text-slate-800 flex items-center gap-1">
                  <Zap className={`w-3 h-3 shrink-0 ${isCompleted ? 'text-emerald-600' : 'text-slate-400'}`} />
                  Payout
                </span>
                <span className="text-slate-400 font-mono text-[9px]">
                  {latencies.executor ? `${latencies.executor}ms` : '—'}
                </span>
              </div>
              <span className={`inline-block px-1.5 py-0.5 rounded font-semibold text-[9px] ${
                isCompleted
                  ? 'bg-emerald-100 text-emerald-800'
                  : isTerminated
                  ? 'bg-red-100 text-red-800'
                  : isPaused
                  ? 'bg-amber-50 text-amber-800'
                  : 'bg-slate-100 text-slate-500'
              }`}>
                {isClean ? 'Waiting' : isCompleted ? 'Sent' : isTerminated ? 'Blocked' : isPaused ? 'Paused' : 'Waiting'}
              </span>
            </div>
          </div>
        </div>

        {/* 3. Order Table */}
        <div className="p-2.5 rounded-2xl bg-white border border-slate-200 space-y-1.5">
          <div className="text-xs font-semibold text-slate-800">Order Details</div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 text-[10px] font-semibold">
                  <th className="py-1.5 px-2">Customer</th>
                  <th className="py-1.5 px-2">Order</th>
                  <th className="py-1.5 px-2">Transaction</th>
                  <th className="py-1.5 px-2">Amount</th>
                  <th className="py-1.5 px-2">Status</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="py-2 px-2 font-semibold text-slate-900">
                    {isClean ? '—' : ticket?.customer_name ? `${ticket.customer_name} (${ticket.user_id})` : isGuardrailBlocked ? 'Blocked User' : 'Unverified'}
                  </td>
                  <td className="py-2 px-2 font-semibold text-indigo-600 font-mono whitespace-nowrap">
                    {ticket?.order_id ? `#${ticket.order_id}` : '—'}
                  </td>
                  <td className="py-2 px-2 text-slate-600 font-mono text-[11px] whitespace-nowrap">
                    {ticket?.transaction_id || '—'}
                  </td>
                  <td className="py-2 px-2 font-bold text-slate-900 whitespace-nowrap">
                    {ticket?.order ? `$${orderAmount.toFixed(2)}` : '—'}
                  </td>
                  <td className="py-2 px-2 whitespace-nowrap">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                      isPaused
                        ? 'bg-amber-100 text-amber-900'
                        : isCompleted
                        ? 'bg-emerald-100 text-emerald-800'
                        : isTerminated
                        ? 'bg-red-100 text-red-800'
                        : 'bg-slate-100 text-slate-600'
                    }`}>
                      {isClean ? 'Waiting' : isPaused ? 'Paused' : isCompleted ? 'Completed' : isTerminated ? 'Terminated' : 'Ready'}
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* 4. Product Comparison (Full Width) */}
        <div className="p-2.5 rounded-2xl bg-white border border-slate-200 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
              <Eye className="w-3.5 h-3.5 text-indigo-600" />
              Product Comparison
            </span>
            {damageConfidence && (
              <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[9px] font-semibold">
                {damageConfidence}% match
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="p-2 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
              <div className="h-28 rounded-lg overflow-hidden border border-slate-200 bg-white flex items-center justify-center">
                {catalogImg ? (
                  <img
                    src={catalogImg}
                    alt="Catalog Item"
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <span className="text-[10px] text-slate-400">No catalog item.</span>
                )}
              </div>
              <div className="text-[10px] font-semibold text-slate-800">Catalog Item</div>
              <div className="text-[10px] text-slate-500 line-clamp-2">
                {catalogSpecs || 'Waiting for order lookup.'}
              </div>
            </div>

            <div className="p-2 rounded-xl bg-red-50/50 border border-red-200 space-y-1">
              <div className="h-28 rounded-lg overflow-hidden border border-slate-200 bg-white flex items-center justify-center">
                {defectImg ? (
                  <img
                    src={defectImg}
                    alt="Customer Photo"
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <span className="text-[10px] text-slate-400">No photo uploaded.</span>
                )}
              </div>
              <div className="text-[10px] font-semibold text-red-900">Customer Photo</div>
              <div className="text-[10px] text-red-700 line-clamp-2">
                {detectedIssue || 'Waiting for customer photo.'}
              </div>
            </div>
          </div>
        </div>

        {/* 5. Decision Bar */}
        <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
          <div className="flex items-center justify-between">
            <div className="text-xs font-semibold text-slate-900">Decision</div>
            <span className="text-[10px] text-slate-500">
              {canDecide
                ? 'Choose an action to settle and notify the customer.'
                : isCompleted || isTerminated
                ? 'This ticket is closed.'
                : 'Buttons enable when a claim needs review.'}
            </span>
          </div>

          <div className="grid grid-cols-4 gap-2">
            {/* Full Refund */}
            <div className="p-2 rounded-xl bg-white border border-emerald-300 flex flex-col justify-between space-y-1.5">
              <div>
                <div className="text-[10px] font-semibold text-emerald-800">Full Refund</div>
                <p className="text-[9px] text-slate-600 leading-snug">
                  Refunds ${orderAmount.toFixed(2)} to card.
                </p>
              </div>
              <button
                type="button"
                disabled={!canDecide}
                onClick={() => onOperatorAction('APPROVED')}
                className="w-full py-1.5 px-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-[11px] flex items-center justify-center gap-1 whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <Check className="w-3 h-3 shrink-0" />
                <span>Approve (${fmtMoney(orderAmount)})</span>
              </button>
            </div>

            {/* Partial Refund */}
            <div className="p-2 rounded-xl bg-white border border-amber-300 flex flex-col justify-between space-y-1.5">
              <div>
                <div className="text-[10px] font-semibold text-amber-800 mb-1">Partial Refund</div>
                <div className="flex flex-wrap items-center gap-1 mb-1">
                  <button
                    type="button"
                    disabled={!canDecide}
                    onClick={() => handlePartialSelect(50)}
                    className={`px-1.5 py-0.5 rounded text-[9px] font-semibold border cursor-pointer disabled:opacity-50 ${
                      selectedPartialPercent === 50 ? 'bg-amber-600 text-white border-amber-600' : 'bg-white text-amber-800 border-amber-300'
                    }`}
                  >
                    50%
                  </button>
                  <button
                    type="button"
                    disabled={!canDecide}
                    onClick={() => handlePartialSelect(75)}
                    className={`px-1.5 py-0.5 rounded text-[9px] font-semibold border cursor-pointer disabled:opacity-50 ${
                      selectedPartialPercent === 75 ? 'bg-amber-600 text-white border-amber-600' : 'bg-white text-amber-800 border-amber-300'
                    }`}
                  >
                    75%
                  </button>
                  <button
                    type="button"
                    disabled={!canDecide}
                    onClick={() => setSelectedPartialPercent(0)}
                    className={`px-1.5 py-0.5 rounded text-[9px] font-semibold border cursor-pointer disabled:opacity-50 ${
                      selectedPartialPercent === 0 ? 'bg-amber-600 text-white border-amber-600' : 'bg-white text-slate-700 border-slate-300'
                    }`}
                  >
                    Custom
                  </button>
                </div>
                {selectedPartialPercent === 0 && (
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    max={orderAmount || 9999}
                    disabled={!canDecide}
                    value={customAmount}
                    onChange={(e) => setCustomAmount(e.target.value)}
                    placeholder="Amount"
                    className="w-full px-1.5 py-0.5 text-[10px] border border-amber-300 rounded bg-amber-50/40 text-slate-900 focus:outline-none focus:border-amber-600"
                  />
                )}
              </div>
              <button
                type="button"
                disabled={!canDecide || partialAmount <= 0}
                onClick={() => onOperatorAction('PARTIAL_PAY', partialAmount)}
                className="w-full py-1.5 px-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold text-[11px] flex items-center justify-center gap-1 whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <Zap className="w-3 h-3 fill-white shrink-0" />
                <span>Partial (${fmtMoney(partialAmount)})</span>
              </button>
            </div>

            {/* Replacement */}
            <div className="p-2 rounded-xl bg-white border border-purple-300 flex flex-col justify-between space-y-1.5">
              <div>
                <div className="text-[10px] font-semibold text-purple-800">Replacement</div>
                <p className="text-[9px] text-slate-600 leading-snug">
                  Ships new unit + return label.
                </p>
              </div>
              <button
                type="button"
                disabled={!canDecide}
                onClick={() => onOperatorAction('REPLACEMENT')}
                className="w-full py-1.5 px-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white font-semibold text-[11px] flex items-center justify-center gap-1 whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <Package className="w-3 h-3 shrink-0" />
                <span>Replacement</span>
              </button>
            </div>

            {/* Reject */}
            <div className="p-2 rounded-xl bg-white border border-red-300 flex flex-col justify-between space-y-1.5">
              <div>
                <div className="text-[10px] font-semibold text-red-800">Reject</div>
                <p className="text-[9px] text-slate-600 leading-snug">
                  Declines request under policy.
                </p>
              </div>
              <button
                type="button"
                disabled={!canDecide}
                onClick={() => onOperatorAction('REJECTED')}
                className="w-full py-1.5 px-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold text-[11px] flex items-center justify-center gap-1 whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <X className="w-3 h-3 shrink-0" />
                <span>Reject</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Rightmost Rectangle: Live Support Chat & Reply Panel */}
      <div className="w-[300px] xl:w-[330px] bg-white rounded-3xl border border-slate-200 shadow-md flex flex-col h-full overflow-hidden shrink-0">
        <div className="px-4 py-3.5 bg-white border-b border-slate-100 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-purple-600 flex items-center justify-center text-white">
              <MessageSquare className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-bold text-slate-900 leading-tight">Support Chat</div>
              <div className="text-[10px] text-slate-400">Replying as Sarah Jenkins</div>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200 text-[10px] font-semibold">
            Live
          </span>
        </div>

        <div ref={chatScrollRef} className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-slate-50/40">
          {messages.map((msg, idx) => {
            const isCustomer = msg.sender === 'customer';
            const isLead = msg.name?.toLowerCase().includes('sarah') || msg.name?.toLowerCase().includes('lead');

            if (isCustomer) {
              return (
                <div key={idx} className="flex flex-col items-start gap-1">
                  <div className="max-w-[90%] bg-white border border-slate-200 text-slate-800 p-2.5 rounded-2xl rounded-tl-sm text-xs leading-relaxed shadow-sm break-words">
                    <div className="text-[10px] font-semibold text-indigo-600 mb-0.5">
                      {msg.name || 'Customer'} • {msg.timestamp}
                    </div>
                    <div>{msg.text}</div>
                  </div>
                  {msg.attachment?.url && (
                    <div className="w-[85%] rounded-lg overflow-hidden border border-slate-200 bg-slate-100 h-28">
                      <img src={msg.attachment.url} alt="Defect proof" className="w-full h-full object-contain" />
                    </div>
                  )}
                </div>
              );
            }

            return (
              <div key={idx} className="flex flex-col items-end gap-1">
                <div className={`max-w-[90%] p-2.5 rounded-2xl rounded-tr-sm text-xs leading-relaxed shadow-sm break-words ${
                  isLead 
                    ? 'bg-purple-600 text-white' 
                    : 'bg-indigo-50 border border-indigo-200 text-indigo-950'
                }`}>
                  <div className={`text-[10px] font-semibold mb-0.5 flex items-center gap-1 ${
                    isLead ? 'text-purple-200' : 'text-indigo-700'
                  }`}>
                    {!isLead && <Bot className="w-3 h-3" />}
                    <span>{msg.name || 'ResolveDesk Assistant'}</span>
                    <span>• {msg.timestamp}</span>
                  </div>
                  <div>{msg.text}</div>
                </div>
              </div>
            );
          })}
        </div>

        <form onSubmit={handleSendReply} className="p-3 bg-white border-t border-slate-200 flex items-center gap-2 shrink-0">
          <input
            type="text"
            value={operatorReply}
            onChange={(e) => setOperatorReply(e.target.value)}
            disabled={isClean}
            placeholder={isClean ? 'Waiting for customer...' : 'Reply to customer...'}
            className="flex-1 min-w-0 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-purple-500 disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={loadingAction || isClean || !operatorReply.trim()}
            className="w-8 h-8 rounded-lg bg-purple-600 hover:bg-purple-700 text-white flex items-center justify-center transition-colors disabled:opacity-50 cursor-pointer shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </form>
      </div>
    </div>
  );
};
