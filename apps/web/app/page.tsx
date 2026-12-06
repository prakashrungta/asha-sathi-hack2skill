import Link from 'next/link';
import { Smartphone, Monitor, Columns, Sparkles, ArrowRight } from 'lucide-react';

export default function HomePage() {
  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col justify-center items-center p-6 selection:bg-teal-500 selection:text-slate-950">
      <div className="max-w-2xl w-full space-y-8 text-center">
        
        {/* Brand */}
        <div className="space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-950 border border-teal-800 text-teal-400 text-xs font-mono font-semibold">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Built with Gemini • Track PS 02</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight">
            ASHA Saathi <span className="text-teal-400">(आशा साथी)</span>
          </h1>
          <p className="text-lg text-slate-300">
            One-handed Hindi/Hinglish Voice Workflow Automation for Rural Indian Community Health Workers
          </p>
          <p className="text-xs text-slate-500 font-mono">
            Next.js PWA + Node.js WebSocket Gateway + Gemini Live API + 7 Deterministic Tools
          </p>
        </div>

        {/* Navigation Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-left">
          
          {/* Split Demo View */}
          <Link
            href="/split"
            className="group p-5 bg-gradient-to-b from-teal-950/40 to-slate-900 border border-teal-800/80 hover:border-teal-500 rounded-2xl transition-all shadow-xl hover:shadow-teal-950/50 flex flex-col justify-between"
          >
            <div>
              <div className="w-10 h-10 rounded-xl bg-teal-500/20 text-teal-400 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
                <Columns className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-base text-white group-hover:text-teal-300 flex items-center gap-1.5">
                <span>Unified Split View</span>
                <span className="text-[10px] bg-teal-400 text-slate-950 font-black px-1.5 py-0.2 rounded">DEMO</span>
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Side-by-side live evaluator console. Phone PWA + ANM Dashboard with 90s auto-play.
              </p>
            </div>
            <div className="mt-4 flex items-center gap-1 text-xs font-bold text-teal-400 group-hover:translate-x-1 transition-transform">
              <span>Open Split Console</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </div>
          </Link>

          {/* ASHA Phone Screen */}
          <Link
            href="/asha"
            className="group p-5 bg-slate-900 border border-slate-800 hover:border-blue-500 rounded-2xl transition-all shadow-lg flex flex-col justify-between"
          >
            <div>
              <div className="w-10 h-10 rounded-xl bg-blue-500/20 text-blue-400 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
                <Smartphone className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-base text-white group-hover:text-blue-300">
                ASHA Mobile PWA
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Standalone 390x844 mobile screen for frontline health workers in Hindi/Hinglish.
              </p>
            </div>
            <div className="mt-4 flex items-center gap-1 text-xs font-bold text-blue-400 group-hover:translate-x-1 transition-transform">
              <span>Open Mobile App</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </div>
          </Link>

          {/* ANM Desktop Screen */}
          <Link
            href="/anm"
            className="group p-5 bg-slate-900 border border-slate-800 hover:border-slate-500 rounded-2xl transition-all shadow-lg flex flex-col justify-between"
          >
            <div>
              <div className="w-10 h-10 rounded-xl bg-slate-800 text-slate-300 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
                <Monitor className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-base text-white group-hover:text-slate-200">
                ANM Dashboard
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Supervisory triage queue (fever warnings, duplicates), due lists & audit log.
              </p>
            </div>
            <div className="mt-4 flex items-center gap-1 text-xs font-bold text-slate-300 group-hover:translate-x-1 transition-transform">
              <span>Open Dashboard</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </div>
          </Link>

        </div>

        {/* Footer info */}
        <div className="pt-6 border-t border-slate-800/80 text-xs text-slate-500 flex items-center justify-between">
          <span>Team Sutra AI • Hack2skill Built with Gemini Hackathon</span>
          <span className="font-mono text-teal-500">v2.4 Production Ready</span>
        </div>

      </div>
    </div>
  );
}
