import React, { useState } from 'react';
import { CheckCircle2, Gamepad2, Gift, Play, Square, Trophy } from 'lucide-react';
import type { GiveawayItem, PublicUser, QuestItem, ShopItem } from '../types';
import { formatShortTimeLeft } from '../lib/assets';
import { SparkIcon } from './StrikeLogo';
import { useNow } from './GameActivityBadge';

function formatMmSs(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function QuestsView({
  currentUser,
  quests,
  giveaways,
  shopItems,
  onClaimQuest,
  onEnterGiveaway,
  onSetActivity,
}: {
  currentUser: PublicUser;
  quests: QuestItem[];
  giveaways: GiveawayItem[];
  shopItems: ShopItem[];
  onClaimQuest: (questId: string) => Promise<void>;
  onEnterGiveaway: (giveawayId: string) => Promise<void>;
  onSetActivity?: (gameName: string) => Promise<void>;
}) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [activityBusy, setActivityBusy] = useState<string | null>(null);
  const nowMs = useNow();
  const todayKey = new Date().toISOString().slice(0, 10);

  function getProgress(quest: QuestItem): {
    current: number;
    target: number;
    eligible: boolean;
    claimed: boolean;
    progressLabel: string;
    isTrackingNow: boolean;
  } {
    const claimRecord = currentUser.claimedQuests[quest.id];
    const claimed =
      quest.actionType === 'daily_checkin' ? claimRecord === todayKey : Boolean(claimRecord);

    if (quest.actionType === 'play_game') {
      const targetSec = Math.max(1, quest.targetCount) * 60;
      const targetKey = (quest.targetGame || '').trim().toLowerCase();
      const bankedMap = currentUser.gamePlaySeconds || {};
      const activeGame = currentUser.currentActivity?.name?.trim().toLowerCase() || '';
      const activeElapsed = currentUser.currentActivity?.startedAt
        ? Math.max(0, Math.floor((nowMs - new Date(currentUser.currentActivity.startedAt).getTime()) / 1000))
        : 0;
      let playedSec = 0;
      let isTrackingNow = false;
      if (targetKey && targetKey !== 'any') {
        playedSec = bankedMap[targetKey] || 0;
        if (activeGame === targetKey) {
          playedSec += activeElapsed;
          isTrackingNow = true;
        }
      } else {
        playedSec = Object.values(bankedMap).reduce((sum, n) => sum + (Number(n) || 0), 0);
        if (activeGame) {
          playedSec += activeElapsed;
          isTrackingNow = true;
        }
      }
      const clamped = Math.min(playedSec, targetSec);
      return {
        current: clamped,
        target: targetSec,
        eligible: playedSec >= targetSec,
        claimed,
        progressLabel: `${formatMmSs(clamped)} / ${formatMmSs(targetSec)}`,
        isTrackingNow,
      };
    }

    let current = quest.targetCount;
    if (quest.actionType === 'send_message') current = currentUser.stats.messagesSent;
    if (quest.actionType === 'join_server') current = currentUser.stats.serversJoined;
    if (quest.actionType === 'update_profile') current = currentUser.stats.profileUpdated ? 1 : 0;
    if (quest.actionType === 'add_friend') current = currentUser.stats.friendsAdded;

    const clamped = Math.min(current, quest.targetCount);
    return {
      current: clamped,
      target: quest.targetCount,
      eligible: current >= quest.targetCount,
      claimed,
      progressLabel: `${clamped}/${quest.targetCount}`,
      isTrackingNow: false,
    };
  }

  const activeQuests = quests.filter((q) => q.active);

  return (
    <div className="flex flex-col h-full bg-[#0C0C0F]">
      <header className="h-14 shrink-0 px-6 border-b border-white/[0.07] flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <Gift className="w-4 h-4 text-[#FF6A00]" />
          <h1 className="font-display font-bold text-white text-base">Quests & Giveaways</h1>
        </div>
        <div className="flex items-center gap-3 text-xs text-zinc-400">
          {currentUser.isPlayer && (
            <span className="text-[#FF8A33] font-medium">+20% Flare Spark Bonus</span>
          )}
          <div className="flex items-center gap-1.5 font-mono-tabular text-sm text-white">
            <SparkIcon className="w-4 h-4 text-[#FF6A00]" />
            <span>{currentUser.isOwner ? '∞' : currentUser.sparks.toLocaleString()}</span>
          </div>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-6 py-6">
        <div className="max-w-5xl mx-auto space-y-10">
          {/* Quests Section */}
          <section>
            <div className="mb-4">
              <h2 className="font-display text-2xl font-bold text-white">Active Quests</h2>
              <p className="text-sm text-zinc-400 mt-1">
                Complete quests added by the StrikeChat Owner — including timed Play-a-Game quests tracked live on your device.
              </p>
            </div>

            {activeQuests.length === 0 ? (
              <div className="py-12 text-center border border-dashed border-white/10 rounded-xl text-sm text-zinc-500">
                No active quests right now. Check back soon.
              </div>
            ) : (
              <div className="divide-y divide-white/[0.07] border-t border-b border-white/[0.07]">
                {activeQuests.map((quest) => {
                  const prog = getProgress(quest);
                  const payout = Math.round(
                    quest.rewardSparks * (currentUser.isPlayer ? 1.2 : 1)
                  );
                  const pct = Math.min(100, Math.round((prog.current / Math.max(1, prog.target)) * 100));
                  const gameLabel = quest.targetGame || 'Valorant';

                  return (
                    <div
                      key={quest.id}
                      className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-display font-semibold text-white text-base">
                            {quest.title}
                          </h3>
                          {quest.actionType === 'play_game' && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#FF6A00]/15 text-[#FF9D52] text-[10px] font-semibold">
                              <Gamepad2 className="w-3 h-3" />
                              <span>{gameLabel} · {quest.targetCount} min</span>
                            </span>
                          )}
                          {prog.isTrackingNow && !prog.claimed && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-400">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                              <span>Tracking Live</span>
                            </span>
                          )}
                          {prog.claimed && (
                            <span className="inline-flex items-center gap-1 text-xs text-zinc-400">
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#FF6A00]" />
                              <span>Claimed</span>
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-zinc-400 mt-1">{quest.description}</p>
                        <div className="mt-3 flex items-center gap-3 max-w-sm">
                          <div className="flex-1 h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#FF6A00] transition-all duration-300"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="text-[11px] font-mono-tabular text-zinc-300 shrink-0">
                            {prog.progressLabel}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 flex-wrap shrink-0">
                        <div className="flex items-center gap-1.5 font-mono-tabular text-sm font-semibold text-white mr-1">
                          <SparkIcon className="w-4 h-4 text-[#FF6A00]" />
                          <span>+{payout}</span>
                        </div>
                        {quest.actionType === 'play_game' && !prog.claimed && !prog.eligible && onSetActivity && (
                          <button
                            type="button"
                            disabled={activityBusy === quest.id}
                            onClick={async () => {
                              setActivityBusy(quest.id);
                              try {
                                await onSetActivity(prog.isTrackingNow ? '' : gameLabel);
                              } finally {
                                setActivityBusy(null);
                              }
                            }}
                            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                              prog.isTrackingNow
                                ? 'bg-red-500/15 hover:bg-red-500/25 text-red-300'
                                : 'bg-white/[0.1] hover:bg-white/20 text-white'
                            }`}
                          >
                            {prog.isTrackingNow ? (
                              <>
                                <Square className="w-3 h-3" />
                                <span>Pause</span>
                              </>
                            ) : (
                              <>
                                <Play className="w-3 h-3" />
                                <span>Play {gameLabel}</span>
                              </>
                            )}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={prog.claimed || !prog.eligible || busyId === quest.id}
                          onClick={async () => {
                            setBusyId(quest.id);
                            try {
                              await onClaimQuest(quest.id);
                            } finally {
                              setBusyId(null);
                            }
                          }}
                          className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                            prog.claimed
                              ? 'bg-white/[0.06] text-zinc-400'
                              : prog.eligible
                              ? 'bg-[#FF6A00] hover:bg-[#e55f00] text-white'
                              : 'bg-white/[0.08] text-zinc-300'
                          }`}
                        >
                          {prog.claimed
                            ? 'Claimed'
                            : prog.eligible
                            ? busyId === quest.id
                              ? 'Claiming...'
                              : 'Claim Sparks'
                            : 'In Progress'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Giveaways Section */}
          <section>
            <div className="mb-4">
              <h2 className="font-display text-2xl font-bold text-white">Live Giveaways</h2>
              <p className="text-sm text-zinc-400 mt-1">
                Hosted directly from the Owner Panel. One entry per StrikeChat account.
              </p>
            </div>

            {giveaways.length === 0 ? (
              <div className="py-12 text-center border border-dashed border-white/10 rounded-xl text-sm text-zinc-500">
                No giveaways scheduled yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {giveaways.map((gw) => {
                  const entered = gw.entrantIds.includes(currentUser.id);
                  const prizeItem = gw.prizeItemId
                    ? shopItems.find((i) => i.id === gw.prizeItemId)
                    : null;
                  const prizeLabel =
                    gw.prizeType === 'sparks'
                      ? `${gw.prizeAmount.toLocaleString()} Sparks`
                      : gw.prizeType === 'player'
                      ? 'StrikeChat Flare Membership'
                      : prizeItem?.name || 'Shop Item';

                  return (
                    <div
                      key={gw.id}
                      className="p-5 rounded-xl bg-[#121216] border border-white/[0.08] flex flex-col justify-between"
                    >
                      <div>
                        <div className="text-[11px] font-mono-tabular text-zinc-400 mb-1.5">
                          {gw.status === 'active'
                            ? `Active · ${formatShortTimeLeft(gw.endsAt)}`
                            : 'Ended · Winner drawn'}
                          <span> · {gw.entrantIds.length} entrants</span>
                        </div>
                        <h3 className="font-display text-lg font-bold text-white">{gw.title}</h3>
                        <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                          {gw.description}
                        </p>
                        <div className="mt-4 flex items-center gap-2 text-sm font-semibold text-[#FF8A33]">
                          <Trophy className="w-4 h-4 shrink-0" />
                          <span>Prize: {prizeLabel}</span>
                        </div>
                      </div>

                      <div className="mt-5 pt-4 border-t border-white/[0.07] flex items-center justify-between gap-3">
                        {gw.status === 'ended' ? (
                          <div className="text-xs text-zinc-300">
                            Winner:{' '}
                            <span className="font-semibold text-white">
                              {gw.winnerName || 'Selected'}
                            </span>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={entered || busyId === gw.id}
                            onClick={async () => {
                              setBusyId(gw.id);
                              try {
                                await onEnterGiveaway(gw.id);
                              } finally {
                                setBusyId(null);
                              }
                            }}
                            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed ${
                              entered
                                ? 'bg-white/10 text-zinc-200'
                                : 'bg-[#FF6A00] hover:bg-[#e55f00] text-white'
                            }`}
                          >
                            {entered ? 'Entered' : busyId === gw.id ? 'Entering...' : 'Enter Giveaway'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
