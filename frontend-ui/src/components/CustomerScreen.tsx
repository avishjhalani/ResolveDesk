import React, { useState, useRef, useEffect } from 'react';
import type { TicketDetail, ChatMessageAttachment, DemoScenario } from '../types';
import { uploadDisputeEvidence } from '../services/api';
import { Bot, Paperclip, Send, Zap, AlertTriangle, CheckCircle2, X, Loader2 } from 'lucide-react';

interface CustomerScreenProps {
  ticket: TicketDetail | null;
  onSendMessage: (text: string, attachment?: ChatMessageAttachment | null) => Promise<void>;
  onTriggerDemoStage: () => void;
  stagedScenario?: DemoScenario | null;
  onClearStagedScenario?: () => void;
  isSending: boolean;
}

export const CustomerScreen: React.FC<CustomerScreenProps> = ({
  ticket,
  onSendMessage,
  onTriggerDemoStage,
  stagedScenario,
  onClearStagedScenario,
  isSending
}) => {
  const [inputText, setInputText] = useState('');
  const [stagedAttachment, setStagedAttachment] = useState<ChatMessageAttachment | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Auto-fill input text and stage attachment when a scenario is selected
  useEffect(() => {
    if (stagedScenario) {
      setInputText(stagedScenario.prompt_text);
      if (stagedScenario.attachment_url) {
        setStagedAttachment({
          name: stagedScenario.attachment_name || 'defect_proof.jpg',
          url: stagedScenario.attachment_url,
          size: stagedScenario.attachment_size || '1.8 MB'
        });
      } else {
        setStagedAttachment(null);
      }
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [stagedScenario]);

  // Scroll to bottom on new messages
  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [ticket?.messages, isSending]);

  const handleSend = async (e?: React.FormEvent) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!inputText.trim() && !stagedAttachment) return;
    const msg = inputText;
    const att = stagedAttachment;
    setInputText('');
    setStagedAttachment(null);
    if (onClearStagedScenario) onClearStagedScenario();
    await onSendMessage(msg, att);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploading(true);
    try {
      const data = await uploadDisputeEvidence(file);
      setStagedAttachment({
        name: data.filename,
        url: data.url,
        size: data.size,
        s3_key: data.s3_key
      });
    } catch (err) {
      console.error('File upload error:', err);
      // Fallback local blob URL
      setStagedAttachment({
        name: file.name,
        url: URL.createObjectURL(file),
        size: `${(file.size / (1024 * 1024)).toFixed(1)} MB`
      });
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const renderFormattedText = (text: string) => {
    const parts = text.split(/(\*\*[^*]+\*\*)/g);
    return parts.map((part, i) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return <strong key={i} className="font-bold">{part.slice(2, -2)}</strong>;
      }
      return part;
    });
  };

  const messages = ticket?.messages || [];
  const orderId = ticket?.order?.order_id || ticket?.order_id || '';
  const itemName = ticket?.order?.item_name || ticket?.item_name || '';
  const orderAmount = ticket?.order?.amount || ticket?.amount || 0;
  const catalogImg = ticket?.catalog_image_url || ticket?.order?.catalog_image_url || '';

  const isCleanSession = !ticket || ticket.thread_id?.startsWith('clean_') || ticket.thread_id === 'ticket_initial_clean' || messages.length <= 1;
  const hasOrder = Boolean(ticket?.order && ticket?.order_id);

  return (
    <div className="w-[330px] xl:w-[360px] bg-white rounded-3xl border border-slate-200 shadow-md flex flex-col h-full overflow-hidden shrink-0 select-none">
      {/* Hidden Real File Input */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        accept="image/*"
        className="hidden"
      />

      {/* 1. Customer Support AI Header */}
      <div className="px-5 py-3.5 bg-white border-b border-slate-100 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-indigo-600 flex items-center justify-center text-white shadow-sm">
            <Bot className="w-4 h-4" />
          </div>
          <div>
            <div className="text-xs font-bold text-slate-900 leading-tight">Customer Support AI</div>
            <div className="text-[10px] text-slate-400">
              Replies instantly
            </div>
          </div>
        </div>

        {/* Live Agent Status */}
        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-semibold">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
          <span>Online</span>
        </div>
      </div>

      {/* 2. Order Context Banner (Shown dynamically once an order/dispute is active) */}
      {!isCleanSession && hasOrder && (
        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-100 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={catalogImg}
              alt={itemName}
              className="w-8 h-8 rounded-lg object-cover border border-slate-200 shrink-0"
              onError={(e) => {
                (e.target as HTMLElement).style.display = 'none';
              }}
            />
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-800 leading-tight truncate">
                #{orderId} • {itemName}
              </div>
              <div className="text-[10px] text-slate-500">
                {ticket?.order?.delivery_date ? `Delivered ${ticket.order.delivery_date}` : 'Delivered 2 days ago'} • ${orderAmount.toFixed(2)} USD
              </div>
            </div>
          </div>
          <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
            ticket?.order?.is_final_sale 
              ? 'bg-red-50 text-red-700 border border-red-200' 
              : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
          }`}>
            {ticket?.order?.is_final_sale ? 'FINAL SALE' : 'WARRANTY ACTIVE'}
          </span>
        </div>
      )}

      {/* 3. Live Dynamic Chat Stream */}
      <div ref={chatScrollRef} className="flex-1 overflow-y-auto p-4 space-y-3.5 bg-white">
        <div className="text-center">
          <span className="text-[10px] font-medium text-slate-400 bg-slate-50 px-2.5 py-1 rounded-full border border-slate-100">
            Live Support Session
          </span>
        </div>

        {/* Render Dynamic Messages */}
        {messages.map((msg, idx) => {
          if (msg.sender === 'system') {
            return (
              <div key={idx} className="flex items-center justify-center my-1">
                <div className="px-3 py-1 rounded-full bg-amber-50 border border-amber-300 text-amber-800 text-[10px] font-semibold flex items-center gap-1.5 shadow-sm">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-ping"></span>
                  {msg.text}
                </div>
              </div>
            );
          }

          if (msg.sender === 'customer') {
            const hasAttachment = msg.attachment && (msg.attachment.url || msg.attachment.name);
            return (
              <div key={idx} className="flex flex-col items-end gap-1.5">
                <div className="max-w-[85%] bg-indigo-600 text-white p-3 rounded-2xl rounded-tr-sm text-xs leading-relaxed shadow-sm">
                  <div className="text-[10px] font-semibold text-indigo-200 mb-0.5">
                    {msg.name || 'You'} • {msg.timestamp}
                  </div>
                  <div>{renderFormattedText(msg.text)}</div>
                </div>

                {/* Real Photographic Defect Proof Card */}
                {hasAttachment && (
                  <div className="w-[85%] p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="font-semibold text-slate-800">Defect photo</span>
                      {ticket?.damage_assessment?.confidence_score && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold text-[9px] flex items-center gap-1">
                          <CheckCircle2 className="w-2.5 h-2.5" />
                          {(ticket.damage_assessment.confidence_score * 100).toFixed(1)}% match
                        </span>
                      )}
                    </div>
                    {msg.attachment?.url && (
                      <div className="relative rounded-lg overflow-hidden border border-slate-200 h-28 bg-slate-900">
                        <img
                          src={msg.attachment.url}
                          alt="Customer Defect Evidence"
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-transparent to-transparent flex items-end p-2">
                          <span className="text-white text-[9px] font-mono truncate">
                            {msg.attachment.name || 'defect_evidence.jpg'}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          }

          // Agent & Lead Operator Messages
          const isLead = msg.name?.toLowerCase().includes('sarah') || msg.name?.toLowerCase().includes('lead');
          return (
            <div key={idx} className="flex gap-2.5 max-w-[92%] items-start">
              <div className={`w-7 h-7 rounded-full flex items-center justify-center text-white shrink-0 shadow-sm mt-0.5 ${
                isLead ? 'bg-purple-600' : 'bg-indigo-600'
              }`}>
                {isLead ? <span className="text-[10px] font-bold">SJ</span> : <Bot className="w-3.5 h-3.5" />}
              </div>
              <div className={`p-3 rounded-2xl rounded-tl-sm text-xs leading-relaxed border space-y-1 ${
                isLead 
                  ? 'bg-purple-50/70 border-purple-200 text-purple-950' 
                  : 'bg-slate-50 border-slate-200 text-slate-800'
              }`}>
                <div className="flex items-center gap-2">
                  <span className={`text-[10px] font-bold ${isLead ? 'text-purple-700' : 'text-indigo-600'}`}>
                    {msg.name || 'ResolveDesk Assistant'}
                  </span>
                  <span className="text-[9px] text-slate-400">{msg.timestamp}</span>
                </div>
                <div className="text-xs text-slate-800">{renderFormattedText(msg.text)}</div>
              </div>
            </div>
          );
        })}

        {/* Live Typing Indicator */}
        {isSending && (
          <div className="flex gap-2 items-center text-slate-500 text-xs py-1">
            <div className="w-6 h-6 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-600 animate-spin">
              <Loader2 className="w-3.5 h-3.5" />
            </div>
            <span className="text-[11px] font-medium text-indigo-700">
              Checking order and policy...
            </span>
          </div>
        )}

        {/* Live HITL Paused Alert Banner */}
        {ticket?.is_paused && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-amber-800 text-[11px]">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
              <span>Waiting for supervisor review</span>
            </div>
            <p className="text-[10px] text-amber-800 leading-snug">
              {ticket?.risk_reasons && ticket.risk_reasons.length > 0
                ? `Flagged for review: ${ticket.risk_reasons.join('; ')}. Sarah Jenkins is reviewing your request now.`
                : 'Your request is being reviewed by Lead Supervisor Sarah Jenkins.'}
            </p>
          </div>
        )}
      </div>

      {/* 4. Interactive Staged Attachment Preview Chip */}
      {stagedAttachment && (
        <div className="px-3 py-2 bg-indigo-50/80 border-t border-indigo-100 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {stagedAttachment.url && (
              <img
                src={stagedAttachment.url}
                alt="Attachment Preview"
                className="w-7 h-7 rounded object-cover border border-indigo-200 shrink-0"
              />
            )}
            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-indigo-900 truncate">
                {stagedAttachment.name}
              </div>
              <div className="text-[9px] text-indigo-600">
                Attached ({stagedAttachment.size || '1.8 MB'})
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setStagedAttachment(null)}
            className="w-5 h-5 rounded-full bg-indigo-200 hover:bg-indigo-300 text-indigo-800 flex items-center justify-center cursor-pointer transition-colors"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* 5. Staged Scenario Prompt Bar */}
      {stagedScenario && (
        <div className="px-3 py-1 bg-amber-50 border-t border-amber-200 flex items-center justify-between text-[10px] text-amber-800">
          <span>Ready to send. Press Enter or click Send.</span>
          <button
            type="button"
            onClick={() => {
              if (onClearStagedScenario) onClearStagedScenario();
              setInputText('');
              setStagedAttachment(null);
            }}
            className="text-amber-700 hover:text-amber-900 font-bold ml-2 underline cursor-pointer"
          >
            Clear
          </button>
        </div>
      )}

      {/* 6. Customer Input Bar with Real File Upload & Send */}
      <form onSubmit={handleSend} className="p-3 bg-white border-t border-slate-200 flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={isUploading || isSending}
          title="Upload Real Defect Image Proof"
          className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
        >
          {isUploading ? <Loader2 className="w-4 h-4 animate-spin text-indigo-600" /> : <Paperclip className="w-4 h-4" />}
        </button>

        {/* [⚡ Demo] button right next to the pin icon! */}
        <button
          type="button"
          onClick={onTriggerDemoStage}
          title="Stage realistic demo scenario text and defect photo"
          className="h-8 px-2.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 font-bold text-xs flex items-center gap-1 transition-all shadow-sm cursor-pointer"
        >
          <Zap className="w-3.5 h-3.5 fill-indigo-600" />
          <span>Demo</span>
        </button>

        <input
          ref={inputRef}
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder="Message support..."
          disabled={isSending}
          className="flex-1 min-w-0 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-indigo-500 transition-colors disabled:opacity-50"
        />

        <button
          type="button"
          onClick={handleSend}
          disabled={isSending || (!inputText.trim() && !stagedAttachment)}
          className="w-8 h-8 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white flex items-center justify-center transition-colors shadow-sm shadow-indigo-600/30 cursor-pointer disabled:opacity-50"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>
    </div>
  );
};
