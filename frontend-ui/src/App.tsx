import { useState, useEffect } from 'react';
import type { TicketDetail, DemoScenario, ChatMessageAttachment } from './types';
import { 
  fetchInitialCleanState,
  fetchDemoScenarios,
  submitNewDispute,
  sendChatMessage,
  executeOperatorAction,
  sendOperatorReply
} from './services/api';
import { TopNav } from './components/TopNav';
import { CustomerScreen } from './components/CustomerScreen';
import { SupportScreen } from './components/SupportScreen';

export function App() {
  const [scenarios, setScenarios] = useState<DemoScenario[]>([]);
  const [selectedScenarioId, setSelectedScenarioId] = useState<string>('headphones_hitl');
  const [stagedScenario, setStagedScenario] = useState<DemoScenario | null>(null);
  const [ticketDetail, setTicketDetail] = useState<TicketDetail | null>(null);
  const [loadingAction, setLoadingAction] = useState<boolean>(false);
  const [isSending, setIsSending] = useState<boolean>(false);

  // 1. Initial Launch: Load scenarios and clean starting ticket
  useEffect(() => {
    const initApp = async () => {
      try {
        const [scenList, cleanState] = await Promise.all([
          fetchDemoScenarios(),
          fetchInitialCleanState()
        ]);
        setScenarios(scenList);
        setTicketDetail(cleanState);
      } catch (err) {
        console.error('App initialization error:', err);
      }
    };
    initApp();
  }, []);

  // 2. Scenario Click: Reset chat to a clean conversation and stage new test case
  const handleSelectScenario = async (scen: DemoScenario) => {
    setSelectedScenarioId(scen.id);
    setStagedScenario(scen);
    try {
      const cleanState = await fetchInitialCleanState();
      setTicketDetail(cleanState);
    } catch (err) {
      console.error('Scenario reset error:', err);
    }
  };

  // 3. Demo Button in Customer Bar: Reset chat and stage first scenario from backend
  const handleTriggerDemoStage = async () => {
    const defaultScen = scenarios.find(s => s.id === 'headphones_hitl') || scenarios[0];
    if (!defaultScen) return;
    setSelectedScenarioId(defaultScen.id);
    setStagedScenario(defaultScen);
    try {
      const cleanState = await fetchInitialCleanState();
      setTicketDetail(cleanState);
    } catch (err) {
      console.error('Demo reset error:', err);
    }
  };

  // 4. Clean Start: Reset to initial slate
  const handleCleanStart = async () => {
    setStagedScenario(null);
    try {
      const cleanState = await fetchInitialCleanState();
      setTicketDetail(cleanState);
    } catch (err) {
      console.error('Clean start error:', err);
    }
  };

  // 5. Send Message (Initial Dispute or Continuous Multi-Turn Chat)
  const handleSendMessage = async (text: string, attachment?: ChatMessageAttachment | null) => {
    if (!ticketDetail) return;
    setIsSending(true);

    try {
      const isInitialDispute = ticketDetail.messages.length <= 1;

      if (isInitialDispute) {
        // Runs real LangGraph multi-agent pipeline
        const updated = await submitNewDispute(
          text,
          ticketDetail.customer_email || undefined,
          attachment?.s3_key,
          attachment?.name,
          attachment?.url,
          ticketDetail.thread_id
        );
        setTicketDetail(updated);
      } else {
        // Continuous multi-turn chat with Groq LLM
        const updated = await sendChatMessage(ticketDetail.thread_id, text);
        setTicketDetail(updated);
      }
    } catch (err) {
      console.error('Message send error:', err);
      alert('Failed to send message. Please ensure FastAPI backend is running.');
    } finally {
      setIsSending(false);
    }
  };

  // 6. Support Operator Actions (APPROVED | PARTIAL_PAY | REPLACEMENT | REJECTED)
  const handleOperatorAction = async (
    action: 'APPROVED' | 'PARTIAL_PAY' | 'REPLACEMENT' | 'REJECTED' | 'REPLY', 
    amount?: number
  ) => {
    if (!ticketDetail) return;
    setLoadingAction(true);
    try {
      const updated = await executeOperatorAction(
        ticketDetail.thread_id,
        action,
        amount,
        'lead_mgr_01'
      );
      setTicketDetail(updated);
    } catch (err) {
      console.error('Operator decision error:', err);
      alert('Failed to execute operator decision.');
    } finally {
      setLoadingAction(false);
    }
  };

  // 7. Support Operator Reply Dispatch
  const handleOperatorReply = async (text: string) => {
    if (!ticketDetail) return;
    setLoadingAction(true);
    try {
      const updated = await sendOperatorReply(ticketDetail.thread_id, text);
      setTicketDetail(updated);
    } catch (err) {
      console.error('Operator reply error:', err);
    } finally {
      setLoadingAction(false);
    }
  };

  const pausedCount = ticketDetail?.is_paused ? 1 : 0;

  return (
    <div className="flex flex-col h-screen w-screen bg-slate-100 overflow-hidden select-none font-sans">
      {/* Top Navigation & Multi-Agent Architecture Bar */}
      <TopNav 
        pausedCount={pausedCount}
        currentStatus={ticketDetail?.workflow_status}
        scenarios={scenarios}
        selectedScenarioId={selectedScenarioId}
        onSelectScenario={handleSelectScenario}
        onCleanStart={handleCleanStart}
        loadingDemo={isSending}
      />

      {/* Main Dual-View Workspace */}
      <main className="flex-1 p-4 flex gap-4 overflow-hidden">
        {/* Left Screen: Customer Live Experience */}
        <CustomerScreen
          ticket={ticketDetail}
          onSendMessage={handleSendMessage}
          onTriggerDemoStage={handleTriggerDemoStage}
          stagedScenario={stagedScenario}
          onClearStagedScenario={() => setStagedScenario(null)}
          isSending={isSending}
        />

        {/* Right Screen: Multi-Agent Neural Operations Cockpit */}
        <SupportScreen
          ticket={ticketDetail}
          onOperatorAction={handleOperatorAction}
          onSendOperatorReply={handleOperatorReply}
          loadingAction={loadingAction}
        />
      </main>
    </div>
  );
}

export default App;
