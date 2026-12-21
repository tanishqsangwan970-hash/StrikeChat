import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Globe,
  LayoutDashboard,
  ShieldCheck,
  Terminal,
  X,
} from 'lucide-react';
import type { BotCatalogItem, ServerItem } from '../types';
import { getBotDashboardDisplayUrl, getBotDashboardHash } from '../lib/bots';

export function BotProfileCard({
  bot,
  server,
  canEdit,
  onClose,
  onOpenDashboard,
  onCopySuccess,
}: {
  bot: BotCatalogItem;
  server: ServerItem;
  canEdit: boolean;
  onClose: () => void;
  onOpenDashboard: (bot: BotCatalogItem, initialModule?: string) => void;
  onCopySuccess?: (text: string) => void;
}) {
  const [copied, setCopied] = useState(false);
  const cfg = server.botConfigs?.[bot.id];
  const isEnabled = cfg ? cfg.enabled !== false : true;
  const isInstalled = (server.bots || []).includes(bot.id);
  const workingCh =
    server.channels.find((c) => c.id === cfg?.logChannelId && c.type === 'text') ||
    server.channels.find((c) => c.type === 'text');
  const displayUrl = getBotDashboardDisplayUrl(server.id, bot);
  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}${getBotDashboardHash(server.id, bot)}`
      : displayUrl;

  function handleCopyLink() {
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    setCopied(true);
    onCopySuccess?.(`Copied ${bot.name} dashboard link!`);
    window.setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div
      className="fixed inset-0 z-[58] bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[350px] rounded-2xl bg-[#111115] border border-white/12 shadow-2xl overflow-hidden anim-strike-enter"
      >
        {/* Banner */}
        <div
          className="h-24 relative"
          style={{
            background: `linear-gradient(135deg, ${bot.color} 0%, #14141A 100%)`,
          }}
        >
          <button
            type="button"
            onClick={onClose}
            aria-label="Close bot profile"
            className="absolute top-3 right-3 w-7 h-7 rounded-full bg-black/45 hover:bg-black/70 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Overlapping Avatar + Badges */}
        <div className="px-4 -mt-10 flex items-end justify-between gap-2 relative z-10">
          <div className="relative">
            <div
              style={{ backgroundColor: bot.color }}
              className="w-20 h-20 rounded-full border-[5px] border-[#111115] flex items-center justify-center font-display font-extrabold text-white text-3xl shadow-xl"
            >
              {bot.name.charAt(0)}
            </div>
            <span
              className={`absolute bottom-1 right-1 w-5 h-5 rounded-full border-[3px] border-[#111115] ${
                isInstalled && isEnabled ? 'bg-emerald-500' : 'bg-zinc-500'
              }`}
              title={isInstalled ? (isEnabled ? 'Online' : 'Paused') : 'Not Installed'}
            />
          </div>

          <div className="flex items-center gap-1.5 pb-1">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#FF6A00] text-[10px] font-bold uppercase tracking-wider text-white">
              {bot.verified && <CheckCircle2 className="w-3 h-3" />}
              APP
            </span>
            <span className="px-2 py-0.5 rounded bg-white/[0.08] text-[10px] font-semibold text-zinc-200">
              {bot.category}
            </span>
          </div>
        </div>

        {/* Identity */}
        <div className="px-4 pt-3 pb-4 space-y-3.5">
          <div>
            <div className="flex items-baseline gap-1.5">
              <h3 className="font-display font-bold text-xl text-white leading-tight">
                {bot.name}
              </h3>
              <span className="text-xs font-mono-tabular text-zinc-500">#{bot.tag}</span>
            </div>
            <div className="text-xs text-zinc-400 mt-0.5 flex items-center gap-1.5">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isInstalled && isEnabled ? 'bg-emerald-400' : 'bg-zinc-500'
                }`}
              />
              <span>{bot.statusText}</span>
            </div>
          </div>

          {/* Card Body */}
          <div className="rounded-xl bg-[#09090B] border border-white/[0.08] p-3 space-y-3">
            {/* About */}
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-1">
                About Me
              </div>
              <p className="text-xs text-zinc-200 leading-relaxed">{bot.description}</p>
            </div>

            {/* Dashboard Link — Discord style */}
            <div className="pt-2.5 border-t border-white/[0.07]">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#FF9D52] mb-1.5 flex items-center gap-1">
                <Globe className="w-3 h-3" />
                <span>Dashboard Link</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onOpenDashboard(bot)}
                  className="flex-1 min-w-0 flex items-center gap-2 px-2.5 py-2 rounded-lg bg-[#16161C] hover:bg-[#1E1E26] border border-[#FF6A00]/35 hover:border-[#FF6A00] text-left transition-colors cursor-pointer group"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-[#FF9D52] shrink-0" />
                  <span className="text-[11px] font-mono-tabular text-[#FF9D52] group-hover:text-white truncate">
                    https://{displayUrl}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyLink}
                  title="Copy Dashboard Link"
                  className="p-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-zinc-300 hover:text-white cursor-pointer shrink-0"
                >
                  {copied ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>

            {/* Server Status */}
            <div className="pt-2.5 border-t border-white/[0.07] grid grid-cols-2 gap-2 text-[11px]">
              <div>
                <div className="text-[10px] uppercase font-bold text-zinc-500">Server Channel</div>
                <div className="text-zinc-200 font-medium truncate mt-0.5">
                  {workingCh ? `#${workingCh.name}` : 'None'}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase font-bold text-zinc-500">Status</div>
                <div
                  className={`font-semibold mt-0.5 ${
                    isInstalled && isEnabled ? 'text-emerald-400' : 'text-zinc-400'
                  }`}
                >
                  {isInstalled ? (isEnabled ? 'Active' : 'Paused') : 'Not Installed'}
                </div>
              </div>
            </div>

            {/* Commands Preview */}
            <div className="pt-2.5 border-t border-white/[0.07]">
              <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-1.5 flex items-center gap-1">
                <Terminal className="w-3 h-3" />
                <span>Popular Commands</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {bot.commands.slice(0, 5).map((cmd) => (
                  <span
                    key={cmd.name}
                    className="px-2 py-0.5 rounded bg-white/[0.06] border border-white/[0.08] text-[11px] font-mono-tabular text-zinc-200"
                  >
                    /{cmd.name}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => onOpenDashboard(bot)}
              className="w-full py-2.5 px-4 rounded-xl bg-[#FF6A00] hover:bg-[#e55f00] text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-lg shadow-[#FF6A00]/20"
            >
              <LayoutDashboard className="w-4 h-4" />
              <span>
                {canEdit ? `Open ${bot.name} Dashboard` : `View ${bot.name} Dashboard`}
              </span>
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onOpenDashboard(bot, 'panel_builder')}
                className="py-2 px-3 rounded-lg bg-white/[0.07] hover:bg-white/[0.12] text-zinc-200 text-xs font-semibold cursor-pointer transition-colors"
              >
                Panel Builder
              </button>
              <button
                type="button"
                onClick={() => onOpenDashboard(bot, 'permissions')}
                className="py-2 px-3 rounded-lg bg-white/[0.07] hover:bg-white/[0.12] text-zinc-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Permissions</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
