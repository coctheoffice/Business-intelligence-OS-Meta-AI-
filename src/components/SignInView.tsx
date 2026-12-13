import React, { useState } from 'react';
import { ArrowRight, CalendarClock, Mail, PhoneCall, Workflow as WorkflowIcon } from 'lucide-react';
import { ASSET_PATHS } from '../lib/starterData';

interface SignInViewProps {
  onSignIn: () => Promise<void>;
  error: string | null;
}

export const SignInView: React.FC<SignInViewProps> = ({ onSignIn, error }) => {
  const [signingIn, setSigningIn] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const handleLogin = async () => {
    setSigningIn(true);
    try {
      await onSignIn();
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F3F2F1] dark:bg-slate-950 flex flex-col">
      <header className="w-full bg-[#0F6CBD] text-white px-6 lg:px-10 py-3.5 flex items-center justify-between gap-8">
        <span className="text-base font-bold tracking-tight whitespace-nowrap shrink-0">
          Outlook OS
        </span>
        <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-blue-100">
          <span className="whitespace-nowrap shrink-0">Mail &amp; Dialer</span>
          <span className="whitespace-nowrap shrink-0">Predictive Calendar</span>
          <span className="whitespace-nowrap shrink-0">Workflow Rules</span>
          <span className="whitespace-nowrap shrink-0">Customer People</span>
        </nav>
        <button
          type="button"
          onClick={handleLogin}
          disabled={signingIn}
          className="px-4 py-1.5 text-xs font-semibold text-[#0F6CBD] bg-white hover:bg-blue-50 disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0"
        >
          {signingIn ? 'Connecting...' : 'Sign In'}
        </button>
      </header>

      <main className="flex-1 w-full max-w-[1440px] mx-auto px-6 lg:px-10 py-10 lg:py-14 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-between space-y-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 lg:p-10">
          <div className="space-y-5">
            <p className="text-xs font-semibold text-[#0F6CBD] dark:text-blue-400 tracking-wide">
              Outlook OS using Meta AI
            </p>
            <h1 className="text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 dark:text-slate-100 leading-[1.12] [text-wrap:balance]">
              Create your company Outlook OS account in minutes.
            </h1>
            <p className="text-base text-slate-600 dark:text-slate-400 max-w-xl leading-relaxed">
              Sign in with Google to provision a dedicated corporate workspace with domain routing, team seats, unified Mail &amp; Phone Dialer, HD Video Meetings, and Meta AI workflow automation.
            </p>
          </div>

          <div className="space-y-4">
            <button
              type="button"
              onClick={handleLogin}
              disabled={signingIn}
              className="inline-flex items-center gap-3 px-6 py-3 text-sm font-semibold text-white bg-[#0F6CBD] hover:bg-[#0c5aa3] disabled:opacity-60 rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F6CBD]"
            >
              <span>{signingIn ? 'Connecting...' : 'Sign in & Create Company Account'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            {error && (
              <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-6 border-t border-slate-200 dark:border-slate-800">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100 font-semibold text-sm">
                <WorkflowIcon className="w-4 h-4 text-[#0F6CBD]" />
                <span>Meta AI Rules</span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Automate per-customer triggers and daily operational tasks.
              </p>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100 font-semibold text-sm">
                <CalendarClock className="w-4 h-4 text-[#0F6CBD]" />
                <span>Smart Calendar</span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Predictive daily blocks ranked by customer SLA urgency.
              </p>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100 font-semibold text-sm">
                <PhoneCall className="w-4 h-4 text-[#0F6CBD]" />
                <Mail className="w-4 h-4 text-[#0F6CBD]" />
                <span>Mail &amp; Dialer</span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                3-pane Outlook inbox paired with a built-in softphone dialer.
              </p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-6 min-h-[360px] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 relative">
          {!imgFailed ? (
            <img
              src={ASSET_PATHS.heroWorkspace}
              alt="Sunlit modern executive operations studio"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br from-slate-100 to-slate-200 dark:from-slate-900 dark:to-slate-800">
              <WorkflowIcon className="w-10 h-10 text-[#0F6CBD] mb-3" />
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Outlook OS Workspace
              </p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
