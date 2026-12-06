'use client';

import React, { useState, useRef } from 'react';
import AshaMobileVoice from './AshaMobileVoice';
import AnmApprovalDashboard from './AnmApprovalDashboard';
import { Play, RotateCcw, Smartphone, Monitor, Zap } from 'lucide-react';

export default function UnifiedSplitDemoShell() {
  const [demoState, setDemoState] = useState<'idle' | 'step1' | 'step2' | 'step3' | 'step4' | 'completed'>('idle');
  const [stepMessage, setStepMessage] = useState('Ready for 90-second live hackathon demo flow');
  const timersRef = useRef<any[]>([]);

  const clearTimers = () => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
  };

  const dispatchDemo = (payload: any) => {
    window.dispatchEvent(new CustomEvent('asha-demo-command', { detail: payload }));
  };

  const runDemoFlow = () => {
    clearTimers();
    // Step 1: Speak initial utterance
    setDemoState('step1');
    setStepMessage('0:00-0:15: Speaking: "Sunita ke bachche ko Penta-2 baaki hai, kal aayegi, aur uski behen ko bukhar hai."');
    dispatchDemo({
      type: 'TEXT_PROMPT',
      text: 'Sunita ke bachche ko Penta-2 baaki hai, kal aayegi, aur uski behen ko bukhar hai.',
      client_ts: Date.now()
    });

    // Step 2: Ambiguity Disambiguation
    timersRef.current.push(setTimeout(() => {
      setDemoState('step2');
      setStepMessage('0:15-0:30: Disambiguating 2 Sunitas -> Selecting "Ward 2 wali Sunita Devi"');
      dispatchDemo({
        type: 'MANUAL_SELECT_HOUSEHOLD',
        household_id: 'HH-01'
      });
    }, 3500));

    // Step 3: Mid-Sentence Barge-In
    timersRef.current.push(setTimeout(() => {
      setDemoState('step3');
      setStepMessage('0:30-0:48: Mid-sentence vocal barge-in: "Nahi, Penta-3!" (<100ms audio flush)');
      dispatchDemo({
        type: 'TEXT_PROMPT',
        text: 'Nahi, Penta-3!',
        client_ts: Date.now()
      });
    }, 7500));

    // Step 4: Confirm and atomic commit
    timersRef.current.push(setTimeout(() => {
      setDemoState('step4');
      setStepMessage('0:48-1:08: Confirming: "Haan, save kar do" -> 3 registers updated + fever sent to ANM');
      dispatchDemo({
        type: 'TEXT_PROMPT',
        text: 'Haan, save kar do',
        client_ts: Date.now()
      });
    }, 11500));

    // Completed
    timersRef.current.push(setTimeout(() => {
      setDemoState('completed');
      setStepMessage('1:08-1:28: Complete! Proved multi-register commit, ANM approval queue & instant barge-in.');
    }, 14500));
  };

  const simulateBargeIn = () => {
    dispatchDemo({
      type: 'TEXT_PROMPT',
      text: 'Nahi, Penta-3!',
      client_ts: Date.now()
    });
    setDemoState('step3');
    setStepMessage('Barge-in override simulated: Penta-2 -> Penta-3 with <100ms audio stop');
  };

  const resetFlow = () => {
    clearTimers();
    dispatchDemo({
      type: 'TEXT_PROMPT',
      text: 'undo',
      client_ts: Date.now()
    });
    setDemoState('idle');
    setStepMessage('Reset complete. Ready for evaluation.');
  };

  return (
    <div className="w-full min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
      
      {/* 90-SECOND HACKATHON HEADER CONTROL STRIP */}
      <div className="bg-slate-900 border-b border-slate-800 px-6 py-3 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-7 h-7 rounded bg-teal-500 flex items-center justify-center font-black text-slate-950 text-sm">
            AS
          </div>
          <div>
            <h2 className="font-extrabold text-sm text-white tracking-wide flex items-center gap-2">
              ASHA Saathi & ANM Live Synchronous Architecture
              <span className="text-[10px] bg-teal-950 text-teal-400 border border-teal-800 font-mono px-1.5 py-0.5 rounded">
                Track PS 02: Voice-Driven Agentic Automation
              </span>
            </h2>
            <p className="text-xs text-slate-400">Team Sutra AI • Dual-Screen Evaluator Console (Google Cloud Run + Gemini Live)</p>
          </div>
        </div>

        {/* Demo Triggers */}
        <div className="flex items-center gap-2">
          <button
            onClick={runDemoFlow}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs rounded-lg shadow transition-all active:scale-95"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Trigger 90s Demo Flow (Auto-play)</span>
          </button>

          <button
            onClick={simulateBargeIn}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs rounded-lg border border-slate-700 active:scale-95 transition-all"
          >
            <Zap className="w-3.5 h-3.5 text-amber-400" />
            <span>Simulate Barge-In (Penta-3)</span>
          </button>

          <button
            onClick={resetFlow}
            className="flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white text-xs rounded-lg border border-slate-700 active:scale-95 transition-all"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Undo / Reset</span>
          </button>
        </div>
      </div>

      {/* SYNCHRONOUS PIPE NOTIFICATION */}
      <div className="bg-teal-950/60 border-b border-teal-800/60 px-6 py-2 flex items-center justify-between text-xs">
        <div className="flex items-center gap-2 text-teal-300 font-mono">
          <span className="w-2 h-2 rounded-full bg-teal-400 animate-ping" />
          <span>Live Synchronous Pipe: {stepMessage}</span>
        </div>
        <div className="text-slate-400 font-mono text-[11px] flex items-center gap-2">
          <span>PHASE:</span>
          <span className="text-teal-400 font-bold uppercase">{demoState}</span>
        </div>
      </div>

      {/* SPLIT VIEWPORT CONTAINER */}
      <div className="flex-1 grid grid-cols-12 overflow-hidden">
        
        {/* LEFT COLUMN: ASHA MOBILE SMARTPHONE FRAME (390 x 844) */}
        <div className="col-span-12 xl:col-span-4 bg-slate-900/80 p-6 flex flex-col items-center justify-center border-r border-slate-800 overflow-y-auto">
          <div className="flex items-center gap-2 mb-2 text-xs font-bold text-slate-400 uppercase tracking-widest">
            <Smartphone className="w-4 h-4 text-teal-400" />
            <span>ASHA Frontline Phone (390 x 844)</span>
          </div>

          <div className="w-[390px] h-[820px] rounded-[44px] ring-[12px] ring-slate-800 shadow-2xl overflow-hidden border border-slate-700 bg-white relative flex flex-col">
            <div className="w-32 h-4 bg-slate-800 rounded-b-xl absolute top-0 left-1/2 -translate-x-1/2 z-50 flex items-center justify-center">
              <div className="w-3 h-3 rounded-full bg-slate-950" />
            </div>

            <div className="flex-1 overflow-y-auto pt-2">
              <AshaMobileVoice />
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: ANM APPROVAL DASHBOARD (TABLET/DESKTOP VIEW) */}
        <div className="col-span-12 xl:col-span-8 bg-[#F8FAFC] overflow-y-auto">
          <div className="p-3 bg-slate-800 text-slate-300 text-xs font-mono flex items-center justify-between border-b border-slate-700">
            <div className="flex items-center gap-2">
              <Monitor className="w-4 h-4 text-teal-400" />
              <span className="font-bold">SUPERVISORY DESKTOP CONSOLE (ANM WARD 2)</span>
            </div>
            <span className="text-slate-400">1440 x 900 Viewport Scaled</span>
          </div>

          <AnmApprovalDashboard />
        </div>

      </div>

    </div>
  );
}
