import React from 'react';
import type { DemoScenario } from '../types';
import { Zap, ShieldCheck, CheckCircle2, AlertTriangle, RefreshCw } from 'lucide-react';

interface TopNavProps {
  pausedCount: number;
  currentStatus?: string;
  scenarios: DemoScenario[];
  selectedScenarioId: string;
  onSelectScenario: (scenario: DemoScenario) => void;
  onCleanStart: () => void;
  loadingDemo: boolean;
}

export const TopNav: React.FC<TopNavProps> = ({
  pausedCount,
  currentStatus,
  scenarios,
  selectedScenarioId,
  onSelectScenario,
  onCleanStart,
  loadingDemo
}) => {
  return (
    <header className="h-14 px-6 bg-white border-b border-slate-200 flex items-center justify-between gap-4 shrink-0 z-20">
      {/* Brand */}
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center text-white">
          <Zap className="w-4 h-4 fill-white" />
        </div>
        <div>
          <span className="font-bold text-slate-900 text-sm tracking-tight">ResolveDesk</span>
          <div className="text-[11px] text-slate-500 hidden sm:block">
            Support & Refund Console
          </div>
        </div>
      </div>

      {/* Status Pill */}
      <div className="flex items-center">
        {pausedCount > 0 || currentStatus === 'WAITING_FOR_HUMAN' ? (
          <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-300 text-amber-800 text-xs font-semibold">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
            <span>Needs Review</span>
          </div>
        ) : currentStatus === 'COMPLETED' ? (
          <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-300 text-emerald-800 text-xs font-semibold">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            <span>Resolved</span>
          </div>
        ) : currentStatus === 'TERMINATED' ? (
          <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-50 border border-red-300 text-red-800 text-xs font-semibold">
            <AlertTriangle className="w-3.5 h-3.5 text-red-600" />
            <span>Blocked</span>
          </div>
        ) : (
          <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 border border-slate-200 text-slate-600 text-xs font-medium">
            <ShieldCheck className="w-3.5 h-3.5 text-slate-500" />
            <span>Ready</span>
          </div>
        )}
      </div>

      {/* Scenarios & Reset */}
      <div className="flex items-center gap-2">
        <div className="hidden lg:flex items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200">
          {scenarios.map((scen) => {
            const isSelected = selectedScenarioId === scen.id;
            return (
              <button
                key={scen.id}
                type="button"
                disabled={loadingDemo}
                onClick={() => onSelectScenario(scen)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white'
                }`}
              >
                {scen.title}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          disabled={loadingDemo}
          onClick={onCleanStart}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium cursor-pointer"
        >
          <RefreshCw className="w-3 h-3 text-slate-500" />
          <span>Clean Start</span>
        </button>

        <div className="flex items-center gap-2 pl-3 border-l border-slate-200">
          <div className="w-7 h-7 rounded-full bg-indigo-100 border border-indigo-200 flex items-center justify-center font-bold text-xs text-indigo-700">
            SJ
          </div>
          <div className="hidden xl:block text-left">
            <div className="text-xs font-semibold text-slate-900 leading-tight">Sarah Jenkins</div>
            <div className="text-[10px] text-slate-500">Support Lead</div>
          </div>
        </div>
      </div>
    </header>
  );
};
