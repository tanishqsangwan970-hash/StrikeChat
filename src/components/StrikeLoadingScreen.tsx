import React, { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { StrikeMark } from './StrikeLogo';

const LOADING_TIPS = [
  'Right-click any channel to manage permissions, privacy, and send locks.',
  'Gift Sparks cosmetics or Flare memberships straight to anyone on your squad.',
  'Open User Settings → Badges to view your tiers and pin favorites to your profile.',
  'Connect a game controller and StrikeChat automatically reflects your live play status.',
  'Use Slash Commands inside server channels to trigger bots, polls, and fun drops.',
  'Complete daily quests to stack Sparks for animated frames, banners, and nameplates.',
  'Hop into a Voice Lounge to talk live and share quick screenshots with your squad.',
  'Customizing your banner, pronouns, and status makes your profile stand out.',
];

export function StrikeLoadingScreen({
  statusText = 'Opening StrikeChat...',
  onRetry,
  onSkipToSignIn,
}: {
  statusText?: string;
  onRetry?: () => void;
  onSkipToSignIn?: () => void;
}) {
  const [tipIndex, setTipIndex] = useState(0);
  const [tipVisible, setTipVisible] = useState(true);
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    const tipTimer = window.setInterval(() => {
      setTipVisible(false);
      window.setTimeout(() => {
        setTipIndex((i) => (i + 1) % LOADING_TIPS.length);
        setTipVisible(true);
      }, 240);
    }, 3600);

    const clock = window.setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);

    return () => {
      window.clearInterval(tipTimer);
      window.clearInterval(clock);
    };
  }, []);

  const dynamicStatus =
    elapsedSec >= 25
      ? 'Still connecting — thanks for hanging tight!'
      : elapsedSec >= 10
      ? 'Warming up your servers and direct messages...'
      : statusText;

  return (
    <div className="relative min-h-screen w-full bg-[#09090B] flex flex-col items-center justify-center px-6 text-center overflow-hidden">
      <div className="pointer-events-none absolute w-[360px] h-[360px] rounded-full bg-[#FF6A00]/15 blur-3xl animate-pulse" />

      <div className="relative mb-6 flex items-center justify-center animate-bounce" style={{ animationDuration: '2.6s' }}>
        <div className="absolute -inset-2.5 rounded-[28%] border-2 border-[#FF6A00]/30 animate-ping" style={{ animationDuration: '2.4s' }} />
        <StrikeMark size={72} className="relative shadow-[0_12px_40px_rgba(255,106,0,0.3)]" />
      </div>

      <div className="text-[11px] font-extrabold tracking-[0.16em] uppercase text-[#FF8A33] mb-2.5">
        Did you know
      </div>

      <p
        className={`max-w-sm min-h-[44px] text-sm text-zinc-200 leading-relaxed transition-opacity duration-300 ${
          tipVisible ? 'opacity-100' : 'opacity-0'
        }`}
      >
        {LOADING_TIPS[tipIndex]}
      </p>

      <div className="w-56 h-1 rounded-full bg-white/[0.08] overflow-hidden mt-6 mb-3.5">
        <div className="h-full w-2/5 rounded-full bg-gradient-to-r from-[#FF6A00] to-[#FFB067] anim-splash-slide" />
      </div>

      <div className="text-xs font-medium text-zinc-400">{dynamicStatus}</div>
      {elapsedSec >= 4 && (
        <div className="mt-1 text-[11px] text-zinc-600 font-mono-tabular">
          Loading {elapsedSec}s
        </div>
      )}

      {elapsedSec >= 12 && (onRetry || onSkipToSignIn) && (
        <div className="mt-5 flex items-center gap-2.5">
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          )}
          {onSkipToSignIn && (
            <button
              type="button"
              onClick={onSkipToSignIn}
              className="px-4 py-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-semibold text-zinc-200 transition-colors cursor-pointer"
            >
              Go to Sign In
            </button>
          )}
        </div>
      )}
    </div>
  );
}
