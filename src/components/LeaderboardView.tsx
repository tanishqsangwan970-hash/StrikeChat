import React, { useEffect, useMemo, useState } from 'react';
import { Award, MessageSquare, Trophy, Zap } from 'lucide-react';
import type { LeaderboardEntry, PublicUser, ServerItem, ShopItem } from '../types';
import { computeServerLeaderboard } from '../lib/firestoreStore';
import { SparkIcon, StrikeAvatar, StrikeName } from './StrikeLogo';
import { GameActivityInline } from './GameActivityBadge';

type SortTab = 'activity' | 'messages' | 'sparks';

export function LeaderboardView({
  server,
  currentUser,
  shopItems,
  onStartDm,
}: {
  server: ServerItem;
  currentUser: PublicUser;
  shopItems: ShopItem[];
  onStartDm: (userId: string) => Promise<void>;
}) {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<SortTab>('activity');

  useEffect(() => {
    let active = true;
    setLoading(true);
    computeServerLeaderboard(server)
      .then((list) => {
        if (active) setEntries(list);
      })
      .catch(() => {
        if (active) setEntries([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [server.id, server.memberIds.length, server.channels.length]);

  const ranked = useMemo(() => {
    const copy = [...entries];
    copy.sort((a, b) => {
      if (tab === 'messages') return b.serverMessages - a.serverMessages || b.totalMessages - a.totalMessages;
      if (tab === 'sparks') {
        if (a.user.isOwner !== b.user.isOwner) return a.user.isOwner ? -1 : 1;
        return b.sparks - a.sparks;
      }
      return b.activityScore - a.activityScore;
    });
    return copy.map((e, idx) => ({ ...e, rank: idx + 1 }));
  }, [entries, tab]);

  const myEntry = ranked.find((e) => e.user.id === currentUser.id) ?? null;
  const top3 = ranked.slice(0, 3);

  const formatMetric = (entry: LeaderboardEntry): string => {
    if (tab === 'messages') return `${entry.serverMessages.toLocaleString()} msgs`;
    if (tab === 'sparks') return entry.user.isOwner ? '∞' : entry.sparks.toLocaleString();
    return `${entry.activityScore.toLocaleString()} pts`;
  };

  return (
    <div className="flex flex-col h-full bg-[#0C0C0F]">
      {/* Header */}
      <header className="h-14 shrink-0 px-6 border-b border-white/[0.07] flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <Trophy className="w-4 h-4 text-[#FF6A00] shrink-0" />
          <h1 className="font-display font-bold text-white text-base truncate">
            {server.name} Leaderboard
          </h1>
        </div>
        {myEntry && (
          <div className="text-xs text-zinc-400 shrink-0 flex items-center gap-1.5">
            <span>Your Rank:</span>
            <span className="font-mono-tabular font-bold text-[#FF8A33]">#{myEntry.rank}</span>
          </div>
        )}
      </header>

      <div className="flex-1 overflow-y-auto px-6 py-6">
        <div className="max-w-4xl mx-auto space-y-6">
          {/* Category Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl font-bold text-white">Top Strikers</h2>
              <p className="text-xs text-zinc-400 mt-1">
                Live rankings calculated from real server messages, activity, and Sparks.
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#121216] border border-white/[0.08]">
              {(
                [
                  { id: 'activity', label: 'Activity', icon: Zap },
                  { id: 'messages', label: 'Messages', icon: MessageSquare },
                  { id: 'sparks', label: 'Sparks', icon: Award },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    tab === id ? 'bg-[#FF6A00] text-white' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="py-16 text-center text-sm text-zinc-500">Loading leaderboard...</div>
          ) : ranked.length === 0 ? (
            <div className="py-16 text-center rounded-xl border border-dashed border-white/10 text-sm text-zinc-400">
              No ranked members yet. Start chatting in channels to climb the board!
            </div>
          ) : (
            <>
              {/* Top 3 Podium */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {top3.map((entry) => {
                  const accent =
                    entry.rank === 1
                      ? 'border-[#FF6A00]/60 bg-gradient-to-b from-[#FF6A00]/15 to-[#121216]'
                      : entry.rank === 2
                      ? 'border-zinc-400/40 bg-gradient-to-b from-white/[0.08] to-[#121216]'
                      : 'border-amber-700/50 bg-gradient-to-b from-amber-700/15 to-[#121216]';
                  const rankColor =
                    entry.rank === 1
                      ? 'text-[#FF8A33]'
                      : entry.rank === 2
                      ? 'text-zinc-200'
                      : 'text-amber-500';
                  return (
                    <div
                      key={entry.user.id}
                      className={`p-5 rounded-xl border flex flex-col items-center text-center ${accent}`}
                    >
                      <div className={`font-display text-lg font-extrabold font-mono-tabular ${rankColor}`}>
                        #{entry.rank}
                      </div>
                      <div className="mt-3">
                        <StrikeAvatar user={entry.user} shopItems={shopItems} size="lg" showPresence />
                      </div>
                      <div className="mt-3 min-w-0 w-full">
                        <StrikeName
                          user={entry.user}
                          shopItems={shopItems}
                          className="text-sm justify-center"
                        />
                        <div className="text-[11px] text-zinc-500 font-mono-tabular truncate">
                          @{entry.user.username}
                        </div>
                      </div>
                      {entry.user.currentActivity && (
                        <div className="mt-2 max-w-full">
                          <GameActivityInline activity={entry.user.currentActivity} />
                        </div>
                      )}
                      <div className="mt-4 pt-3 border-t border-white/[0.08] w-full flex items-center justify-center gap-1.5 font-mono-tabular text-base font-bold text-white">
                        {tab === 'sparks' && <SparkIcon className="w-4 h-4 text-[#FF6A00]" />}
                        <span>{formatMetric(entry)}</span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Full Rankings List */}
              <div className="rounded-xl bg-[#121216] border border-white/[0.08] divide-y divide-white/[0.06] overflow-hidden">
                {ranked.map((entry) => {
                  const isMe = entry.user.id === currentUser.id;
                  return (
                    <div
                      key={entry.user.id}
                      className={`px-4 py-3 flex items-center justify-between gap-4 ${
                        isMe ? 'bg-[#FF6A00]/[0.07]' : 'hover:bg-white/[0.025]'
                      }`}
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <span
                          className={`w-7 text-center font-mono-tabular text-sm font-bold shrink-0 ${
                            entry.rank <= 3 ? 'text-[#FF8A33]' : 'text-zinc-500'
                          }`}
                        >
                          #{entry.rank}
                        </span>
                        <StrikeAvatar user={entry.user} shopItems={shopItems} size="sm" showPresence />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 min-w-0">
                            <StrikeName user={entry.user} shopItems={shopItems} className="text-sm" />
                            {isMe && (
                              <span className="text-[10px] font-semibold text-[#FF8A33] uppercase">
                                You
                              </span>
                            )}
                          </div>
                          {entry.user.currentActivity ? (
                            <GameActivityInline activity={entry.user.currentActivity} />
                          ) : (
                            <div className="text-[11px] text-zinc-500 font-mono-tabular">
                              {entry.serverMessages} server msgs · {entry.totalMessages} total
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-mono-tabular text-sm font-bold text-white flex items-center gap-1">
                          {tab === 'sparks' && <SparkIcon className="w-3.5 h-3.5 text-[#FF6A00]" />}
                          {formatMetric(entry)}
                        </span>
                        {!isMe && (
                          <button
                            type="button"
                            onClick={() => onStartDm(entry.user.id)}
                            className="p-1.5 rounded-md bg-white/[0.06] hover:bg-white/15 text-zinc-300 hover:text-white cursor-pointer"
                            title="Message member"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
