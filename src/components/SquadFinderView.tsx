import React, { useMemo, useState } from 'react';
import {
  Check,
  Crown,
  Gamepad2,
  Globe,
  LogOut,
  MessageSquare,
  Plus,
  Search,
  Trash2,
  UserMinus,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import type { PublicUser, ServerItem, ShopItem, SquadItem } from '../types';
import { formatRelativeTime } from '../lib/assets';
import { StrikeAvatar, StrikeName } from './StrikeLogo';

const GAME_PRESETS = [
  'Valorant',
  'BGMI',
  'Minecraft',
  'CS2',
  'GTA V',
  'Apex Legends',
  'Free Fire',
  'Fortnite',
];

const RANKS = ['Any Rank', 'Beginner', 'Silver–Gold', 'Platinum–Diamond', 'Immortal / Pro'];
const REGIONS = ['India', 'Asia', 'EU', 'NA', 'Global'];

export function SquadFinderView({
  currentUser,
  users,
  squads,
  servers,
  activeServer,
  shopItems,
  onCreateSquad,
  onJoinSquad,
  onCancelRequest,
  onRespondRequest,
  onKickMember,
  onLeaveSquad,
  onDeleteSquad,
  onStartDm,
}: {
  currentUser: PublicUser;
  users: PublicUser[];
  squads: SquadItem[];
  servers: ServerItem[];
  activeServer?: ServerItem | null;
  shopItems: ShopItem[];
  onCreateSquad: (payload: {
    game: string;
    rank: string;
    region: string;
    maxSize: number;
    note: string;
    serverId: string | null;
    voiceChannelId: string | null;
  }) => Promise<void>;
  onJoinSquad: (squad: SquadItem) => Promise<void>;
  onCancelRequest: (squadId: string) => Promise<void>;
  onRespondRequest: (squadId: string, userId: string, action: 'accept' | 'decline') => Promise<void>;
  onKickMember: (squadId: string, userId: string) => Promise<void>;
  onLeaveSquad: (squadId: string) => Promise<void>;
  onDeleteSquad: (squadId: string) => Promise<void>;
  onStartDm: (userId: string) => Promise<void>;
}) {
  const [search, setSearch] = useState('');
  const [regionFilter, setRegionFilter] = useState('All');
  const [showOpenOnly, setShowOpenOnly] = useState(true);
  const [showCreate, setShowCreate] = useState(false);

  // Create form state
  const [game, setGame] = useState('Valorant');
  const [rank, setRank] = useState('Any Rank');
  const [region, setRegion] = useState('India');
  const [maxSize, setMaxSize] = useState(4);
  const [note, setNote] = useState('');
  const [selectedServerId, setSelectedServerId] = useState<string>(activeServer?.id || '');
  const [selectedVoiceId, setSelectedVoiceId] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const userMap = useMemo(() => {
    const map = new Map<string, PublicUser>();
    for (const u of users) map.set(u.id, u);
    return map;
  }, [users]);

  const targetServer = servers.find((s) => s.id === (activeServer?.id || selectedServerId)) ?? null;
  const voiceChannels = targetServer?.channels.filter((c) => c.type === 'voice') ?? [];

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return squads.filter((sq) => {
      if (activeServer && sq.serverId !== activeServer.id) return false;
      if (showOpenOnly && sq.status !== 'open') return false;
      if (regionFilter !== 'All' && sq.region !== regionFilter) return false;
      if (
        q &&
        !sq.game.toLowerCase().includes(q) &&
        !sq.rank.toLowerCase().includes(q) &&
        !sq.note.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [squads, activeServer, showOpenOnly, regionFilter, search]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await onCreateSquad({
        game: game.trim(),
        rank,
        region,
        maxSize,
        note: note.trim(),
        serverId: activeServer ? activeServer.id : selectedServerId || null,
        voiceChannelId: selectedVoiceId || null,
      });
      setNote('');
      setShowCreate(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not post squad.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col h-full bg-[#0C0C0F]">
      {/* Header */}
      <header className="h-14 shrink-0 px-6 border-b border-white/[0.07] flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <Gamepad2 className="w-4 h-4 text-[#FF6A00] shrink-0" />
          <h1 className="font-display font-bold text-white text-base truncate">
            {activeServer ? `${activeServer.name} · Squad Finder` : 'Squad Finder (LFG)'}
          </h1>
        </div>
        <button
          type="button"
          onClick={() => {
            setSelectedServerId(activeServer?.id || '');
            setShowCreate(true);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] text-xs font-semibold text-white cursor-pointer shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Post Squad</span>
        </button>
      </header>

      <div className="flex-1 overflow-y-auto px-6 py-6">
        <div className="max-w-5xl mx-auto space-y-6">
          {/* Intro + Filters */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl font-bold text-white">Find teammates fast</h2>
              <p className="text-xs text-zinc-400 mt-1">
                1-click join open squads and drop straight into voice chat with your crew.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search game or rank..."
                  className="pl-8 pr-3 py-1.5 rounded-lg bg-[#121216] border border-white/10 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-[#FF6A00] w-44"
                />
              </div>
              <select
                value={regionFilter}
                onChange={(e) => setRegionFilter(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg bg-[#121216] border border-white/10 text-xs text-white focus:outline-none focus:border-[#FF6A00]"
              >
                <option value="All">All Regions</option>
                {REGIONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setShowOpenOnly((v) => !v)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                  showOpenOnly
                    ? 'bg-[#FF6A00]/15 border-[#FF6A00]/50 text-[#FF9D52]'
                    : 'bg-[#121216] border-white/10 text-zinc-400 hover:text-white'
                }`}
              >
                Open Only
              </button>
            </div>
          </div>

          {/* Squad Cards Grid */}
          {filtered.length === 0 ? (
            <div className="py-16 text-center rounded-2xl border border-dashed border-white/10 bg-[#121216]/50">
              <Gamepad2 className="w-8 h-8 text-zinc-600 mx-auto mb-2.5" />
              <p className="text-sm font-medium text-zinc-300">No squads match right now.</p>
              <p className="text-xs text-zinc-500 mt-1">
                Post your own squad and invite teammates in one click.
              </p>
              <button
                type="button"
                onClick={() => setShowCreate(true)}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] text-xs font-semibold text-white cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create First Squad</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filtered.map((sq) => {
                const host = userMap.get(sq.creatorId);
                const amIn = sq.memberIds.includes(currentUser.id);
                const pendingIds = sq.pendingMemberIds || [];
                const amPending = pendingIds.includes(currentUser.id);
                const isHost = sq.creatorId === currentUser.id || currentUser.isOwner;
                const canClose = isHost;
                const fillPct = Math.min(100, Math.round((sq.memberIds.length / sq.maxSize) * 100));

                return (
                  <div
                    key={sq.id}
                    className={`rounded-xl bg-[#121216] border p-5 flex flex-col justify-between gap-4 transition-colors ${
                      amIn ? 'border-[#FF6A00]/60' : 'border-white/[0.08] hover:border-white/20'
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="font-display font-bold text-white text-lg truncate">
                              {sq.game}
                            </h3>
                            <span
                              className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
                                sq.status === 'open'
                                  ? 'bg-emerald-500/15 text-emerald-400'
                                  : 'bg-zinc-700/60 text-zinc-400'
                              }`}
                            >
                              {sq.status}
                            </span>
                          </div>
                          <div className="flex items-center gap-2.5 text-xs text-zinc-400 mt-1 flex-wrap">
                            <span>{sq.rank}</span>
                            <span>·</span>
                            <span className="inline-flex items-center gap-1">
                              <Globe className="w-3 h-3" />
                              {sq.region}
                            </span>
                            {sq.serverName && !activeServer && (
                              <>
                                <span>·</span>
                                <span className="text-[#FF9D52]">{sq.serverName}</span>
                              </>
                            )}
                          </div>
                        </div>
                        <span className="text-[11px] font-mono-tabular text-zinc-500 shrink-0">
                          {formatRelativeTime(sq.createdAt)}
                        </span>
                      </div>

                      {sq.note && (
                        <p className="text-xs text-zinc-300 leading-relaxed">{sq.note}</p>
                      )}

                      {sq.voiceChannelName && (
                        <div className="inline-flex items-center gap-1.5 text-[11px] text-[#FF9D52]">
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>Linked voice: {sq.voiceChannelName}</span>
                        </div>
                      )}

                      {/* Slot Bar + Member Avatars */}
                      <div className="space-y-2 pt-1">
                        <div className="flex items-center justify-between text-xs">
                          <div className="flex items-center -space-x-2">
                            {sq.memberIds.map((uid) => {
                              const m = userMap.get(uid);
                              if (!m) return null;
                              return (
                                <div key={uid} className="ring-2 ring-[#121216] rounded-full">
                                  <StrikeAvatar user={m} shopItems={shopItems} size="xs" />
                                </div>
                              );
                            })}
                          </div>
                          <span className="font-mono-tabular text-zinc-300 flex items-center gap-1">
                            <Users className="w-3.5 h-3.5 text-[#FF6A00]" />
                            {sq.memberIds.length} / {sq.maxSize}
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                          <div
                            style={{ width: `${fillPct}%` }}
                            className="h-full rounded-full bg-[#FF6A00] transition-all"
                          />
                        </div>

                        {/* Host Member Management (with Kick button) */}
                        {isHost && sq.memberIds.length > 0 && (
                          <div className="pt-2 space-y-1.5">
                            <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                              Squad Members
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {sq.memberIds.map((uid) => {
                                const m = userMap.get(uid);
                                const isSqHost = uid === sq.creatorId;
                                return (
                                  <div
                                    key={uid}
                                    className="inline-flex items-center gap-1.5 pl-1.5 pr-2 py-1 rounded-lg bg-[#09090B] border border-white/[0.08] text-[11px] text-zinc-200"
                                  >
                                    {m && <StrikeAvatar user={m} shopItems={shopItems} size="xs" />}
                                    <span className="max-w-[96px] truncate">
                                      {m?.displayName || 'Player'}
                                    </span>
                                    {isSqHost ? (
                                      <Crown className="w-3 h-3 text-[#FF6A00] shrink-0" />
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => onKickMember(sq.id, uid)}
                                        className="ml-0.5 text-zinc-500 hover:text-red-400 cursor-pointer"
                                        title={`Kick ${m?.displayName || 'member'}`}
                                      >
                                        <UserMinus className="w-3 h-3" />
                                      </button>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* Host Join Requests Queue (Accept / Decline) */}
                        {isHost && pendingIds.length > 0 && (
                          <div className="mt-2 p-2.5 rounded-xl bg-[#FF6A00]/10 border border-[#FF6A00]/30 space-y-2">
                            <div className="text-[11px] font-semibold text-[#FF9D52]">
                              Join Requests ({pendingIds.length})
                            </div>
                            {pendingIds.map((uid) => {
                              const reqUser = userMap.get(uid);
                              return (
                                <div
                                  key={uid}
                                  className="flex items-center justify-between gap-2 bg-[#09090B] rounded-lg px-2.5 py-1.5 border border-white/[0.06]"
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    {reqUser && (
                                      <StrikeAvatar user={reqUser} shopItems={shopItems} size="xs" />
                                    )}
                                    <span className="text-xs text-white font-medium truncate">
                                      {reqUser?.displayName || 'Player'}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-1 shrink-0">
                                    <button
                                      type="button"
                                      disabled={sq.status === 'full'}
                                      onClick={() => onRespondRequest(sq.id, uid, 'accept')}
                                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-500/20 hover:bg-emerald-500/30 disabled:opacity-40 text-[10px] font-semibold text-emerald-300 cursor-pointer"
                                    >
                                      <Check className="w-3 h-3" />
                                      <span>Accept</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => onRespondRequest(sq.id, uid, 'decline')}
                                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-red-500/15 hover:bg-red-500/25 text-[10px] font-semibold text-red-300 cursor-pointer"
                                    >
                                      <X className="w-3 h-3" />
                                      <span>Decline</span>
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Footer Actions */}
                    <div className="pt-3 border-t border-white/[0.06] flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        {host && (
                          <div className="flex items-center gap-1.5 text-xs text-zinc-400 truncate">
                            <span>Host:</span>
                            <StrikeName
                              user={host}
                              shopItems={shopItems}
                              showTags={false}
                              className="text-xs"
                            />
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {host && host.id !== currentUser.id && host.id !== 'system' && (
                          <button
                            type="button"
                            onClick={() => onStartDm(host.id)}
                            className="p-2 rounded-lg bg-white/[0.06] hover:bg-white/15 text-zinc-300 hover:text-white cursor-pointer"
                            title="Message host"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {canClose && (
                          <button
                            type="button"
                            onClick={() => onDeleteSquad(sq.id)}
                            className="p-2 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400 cursor-pointer"
                            title="Close squad"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {amIn ? (
                          <button
                            type="button"
                            onClick={() => onLeaveSquad(sq.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer"
                          >
                            <LogOut className="w-3.5 h-3.5" />
                            <span>Leave</span>
                          </button>
                        ) : amPending ? (
                          <button
                            type="button"
                            onClick={() => onCancelRequest(sq.id)}
                            className="px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-xs font-semibold text-amber-300 cursor-pointer"
                          >
                            Requested · Cancel
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={sq.status === 'full'}
                            onClick={() => onJoinSquad(sq)}
                            className="px-3.5 py-1.5 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] disabled:opacity-40 text-xs font-semibold text-white cursor-pointer"
                          >
                            {sq.status === 'full' ? 'Full' : 'Request to Join'}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Create Squad Modal */}
      {showCreate && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowCreate(false)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSubmit}
            className="w-full max-w-md rounded-2xl bg-[#121216] border border-white/10 p-6 shadow-2xl space-y-4 anim-strike-enter"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-white">Post a Squad (LFG)</h3>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="p-1 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">Game</label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {GAME_PRESETS.map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGame(g)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer ${
                      game === g
                        ? 'bg-[#FF6A00] text-white'
                        : 'bg-white/[0.06] text-zinc-300 hover:bg-white/[0.12]'
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
              <input
                type="text"
                required
                maxLength={48}
                value={game}
                onChange={(e) => setGame(e.target.value)}
                placeholder="Or type any game..."
                className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-white/10 text-sm text-white focus:outline-none focus:border-[#FF6A00]"
              />
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">Rank</label>
                <select
                  value={rank}
                  onChange={(e) => setRank(e.target.value)}
                  className="w-full px-2 py-2 rounded-lg bg-[#09090B] border border-white/10 text-xs text-white focus:outline-none focus:border-[#FF6A00]"
                >
                  {RANKS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">Region</label>
                <select
                  value={region}
                  onChange={(e) => setRegion(e.target.value)}
                  className="w-full px-2 py-2 rounded-lg bg-[#09090B] border border-white/10 text-xs text-white focus:outline-none focus:border-[#FF6A00]"
                >
                  {REGIONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">Max Size</label>
                <input
                  type="number"
                  min={2}
                  max={10}
                  value={maxSize}
                  onChange={(e) => setMaxSize(Math.max(2, Math.min(10, Number(e.target.value) || 4)))}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#09090B] border border-white/10 text-xs text-white font-mono-tabular focus:outline-none focus:border-[#FF6A00]"
                />
              </div>
            </div>

            {!activeServer && (
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  Server (optional)
                </label>
                <select
                  value={selectedServerId}
                  onChange={(e) => {
                    setSelectedServerId(e.target.value);
                    setSelectedVoiceId('');
                  }}
                  className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-white/10 text-xs text-white focus:outline-none focus:border-[#FF6A00]"
                >
                  <option value="">Global (all StrikeChat players)</option>
                  {servers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {voiceChannels.length > 0 && (
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  Link Voice Lounge (auto-join on click)
                </label>
                <select
                  value={selectedVoiceId}
                  onChange={(e) => setSelectedVoiceId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-white/10 text-xs text-white focus:outline-none focus:border-[#FF6A00]"
                >
                  <option value="">No linked voice room</option>
                  {voiceChannels.map((vc) => (
                    <option key={vc.id} value={vc.id}>
                      {vc.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">Note</label>
              <textarea
                rows={2}
                maxLength={200}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Need 2 chill teammates, mic on..."
                className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-white/10 text-sm text-white focus:outline-none focus:border-[#FF6A00] resize-none"
              />
            </div>

            {error && <p className="text-xs text-red-400">{error}</p>}

            <button
              type="submit"
              disabled={busy || !game.trim()}
              className="w-full py-2.5 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] disabled:opacity-50 text-sm font-semibold text-white cursor-pointer"
            >
              {busy ? 'Posting...' : 'Post Squad'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
