import React, { useEffect, useState } from 'react';
import { Gamepad2 } from 'lucide-react';
import type { GameActivity } from '../types';

export function formatElapsed(startedAt: string, nowMs: number): string {
  const startMs = Date.parse(startedAt);
  if (!Number.isFinite(startMs)) return '00:00';
  const totalSec = Math.max(0, Math.floor((nowMs - startMs) / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hrs > 0) return `${hrs}h ${pad(mins)}m ${pad(secs)}s`;
  return `${pad(mins)}:${pad(secs)}`;
}

export function useNow(intervalMs = 1000, active = true): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs, active]);
  return now;
}

export function GameActivityCard({
  activity,
  onStop,
}: {
  activity: GameActivity;
  onStop?: () => void;
}) {
  const now = useNow(1000, true);
  return (
    <div className="rounded-xl bg-[#131318] border border-[#FF6A00]/30 p-3.5 relative overflow-hidden">
      <div className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-[#FF6A00]/20 via-[#FF6A00] to-[#FF6A00]/20" />
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="text-[10px] font-bold uppercase tracking-wider text-[#FF8A33]">
          Playing a Game
        </span>
        {onStop && (
          <button
            type="button"
            onClick={onStop}
            className="text-[10px] font-medium text-zinc-400 hover:text-white cursor-pointer"
          >
            Stop
          </button>
        )}
      </div>
      <div className="flex items-center gap-3">
        <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#FF6A00]/30 to-[#1E140B] border border-[#FF6A00]/35 flex items-center justify-center shrink-0">
          <Gamepad2 className="w-5 h-5 text-[#FF8A33]" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-bold text-white truncate">{activity.name}</div>
          <div className="text-xs font-mono-tabular text-emerald-400 mt-0.5">
            {formatElapsed(activity.startedAt, now)} elapsed
          </div>
          <div className="text-[10px] text-zinc-500 mt-0.5">
            Started{' '}
            {new Date(activity.startedAt).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

export function GameActivityInline({ activity }: { activity: GameActivity }) {
  const now = useNow(1000, true);
  return (
    <div className="flex items-center gap-1 text-[11px] text-[#FF9D52] truncate">
      <Gamepad2 className="w-3 h-3 shrink-0" />
      <span className="truncate font-medium">Playing {activity.name}</span>
      <span className="font-mono-tabular text-zinc-500 shrink-0">
        · {formatElapsed(activity.startedAt, now)}
      </span>
    </div>
  );
}
