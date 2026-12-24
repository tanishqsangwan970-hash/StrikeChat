import React, { useEffect, useMemo, useState } from 'react';
import { Clock, Crown, Gift, Search, Send, X, Zap } from 'lucide-react';
import type { PublicUser, ShopItem } from '../types';
import { SparkIcon, StrikeAvatar, StrikeName } from './StrikeLogo';

export type GiftTarget =
  | { kind: 'shop'; item: ShopItem }
  | { kind: 'membership'; tier: 'flare_basic' | 'flare'; name: string; priceInr: number };

export function GiftModal({
  target,
  currentUser,
  users,
  friendIds,
  shopItems,
  onClose,
  onConfirmGift,
}: {
  target: GiftTarget | null;
  currentUser: PublicUser;
  users: PublicUser[];
  friendIds: string[];
  shopItems: ShopItem[];
  onClose: () => void;
  onConfirmGift: (target: GiftTarget, recipient: PublicUser, note: string) => Promise<void>;
}) {
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!target) return;
    setSearch('');
    setSelectedId(null);
    setNote('');
    setError('');
  }, [target]);

  const candidates = useMemo(() => {
    const q = search.trim().toLowerCase();
    const friendSet = new Set(friendIds);
    return users
      .filter((u) => u.id !== currentUser.id && u.id !== 'system')
      .filter((u) =>
        !q
          ? true
          : u.displayName.toLowerCase().includes(q) ||
            u.username.toLowerCase().includes(q)
      )
      .sort((a, b) => {
        const af = friendSet.has(a.id) ? 0 : 1;
        const bf = friendSet.has(b.id) ? 0 : 1;
        if (af !== bf) return af - bf;
        if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
        return a.displayName.localeCompare(b.displayName);
      });
  }, [users, currentUser.id, friendIds, search]);

  if (!target) return null;

  const selectedUser = candidates.find((u) => u.id === selectedId) ?? null;
  const isMembership = target.kind === 'membership';
  const isInrComingSoon =
    !currentUser.isOwner &&
    (isMembership ||
      Boolean(target.item.comingSoon || target.item.priceInr !== undefined));
  const sparksCost =
    target.kind === 'shop' && !currentUser.isOwner ? target.item.priceSparks : 0;
  const canAfford = currentUser.isOwner || isInrComingSoon || currentUser.sparks >= sparksCost;
  const friendSet = new Set(friendIds);

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!target || !selectedUser) return;
    setError('');
    setSending(true);
    try {
      await onConfirmGift(target, selectedUser, note.trim());
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send gift.');
    } finally {
      setSending(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSend}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-[#131318] border border-white/15 shadow-2xl overflow-hidden anim-strike-enter"
      >
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#FF6A00]/20 text-[#FF8A33] flex items-center justify-center shrink-0">
              <Gift className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display font-bold text-white text-sm truncate">
                Send a Gift
              </h2>
              <p className="text-[11px] text-zinc-400 truncate">
                Pick a friend or member to receive it
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Gift Item / Membership Summary */}
          <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#0B0B0F] border border-white/[0.08]">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-lg bg-[#1A1A22] border border-white/10 flex items-center justify-center overflow-hidden shrink-0">
                {target.kind === 'membership' ? (
                  target.tier === 'flare' ? (
                    <Crown className="w-5 h-5 text-[#FF6A00]" />
                  ) : (
                    <Zap className="w-5 h-5 text-[#FF8A33]" />
                  )
                ) : target.item.imageUrl ? (
                  <img
                    src={target.item.imageUrl}
                    alt={target.item.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Gift className="w-5 h-5 text-[#FF6A00]" />
                )}
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-white truncate">
                  {target.kind === 'membership' ? target.name : target.item.name}
                </div>
                <div className="text-[11px] text-zinc-400 capitalize">
                  {target.kind === 'membership'
                    ? `Membership · +${target.tier === 'flare' ? 2 : 1} Boost Token${target.tier === 'flare' ? 's' : ''}`
                    : `${target.item.category.replace('_', ' ')} · ${target.item.rarity}`}
                </div>
              </div>
            </div>
            <div className="text-right shrink-0">
              {currentUser.isOwner ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#FF6A00]/20 text-[11px] font-semibold text-[#FF9D52]">
                  Free (Owner)
                </span>
              ) : target.kind === 'membership' ? (
                <span className="font-mono-tabular text-xs font-bold text-white">
                  ₹{target.priceInr}/mo
                </span>
              ) : target.item.priceInr !== undefined ? (
                <span className="font-mono-tabular text-xs font-bold text-white">
                  ₹{target.item.priceInr.toLocaleString('en-IN')}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 font-mono-tabular text-xs font-bold text-white">
                  <SparkIcon className="w-3.5 h-3.5 text-[#FF6A00]" />
                  {target.item.priceSparks.toLocaleString()}
                </span>
              )}
            </div>
          </div>

          {isInrComingSoon ? (
            <div className="p-4 rounded-xl bg-white/[0.04] border border-white/10 text-center space-y-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FF8A33]">
                <Clock className="w-4 h-4" />
                <span>Gifting Coming Soon</span>
              </div>
              <p className="text-xs text-zinc-400 leading-relaxed">
                INR memberships and INR shop drops cannot be gifted with Sparks yet. They will unlock for gifting as soon as real-money payments launch.
              </p>
            </div>
          ) : (
            <>
              {/* Recipient Picker */}
              <div className="space-y-2">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  Choose Recipient
                </label>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search friends or members..."
                    className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#0B0B0F] border border-white/10 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-[#FF6A00]"
                  />
                </div>
                <div className="max-h-48 overflow-y-auto rounded-xl border border-white/[0.07] bg-[#0B0B0F] divide-y divide-white/[0.05]">
                  {candidates.length === 0 ? (
                    <div className="px-3 py-5 text-center text-xs text-zinc-500">
                      No members match your search.
                    </div>
                  ) : (
                    candidates.map((person) => {
                      const active = selectedId === person.id;
                      const isFriend = friendSet.has(person.id);
                      const alreadyOwns =
                        target.kind === 'shop' &&
                        target.item.category !== 'boost' &&
                        target.item.category !== 'bundle' &&
                        person.inventory?.includes(target.item.id);
                      return (
                        <button
                          key={person.id}
                          type="button"
                          onClick={() => setSelectedId(person.id)}
                          className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 text-left transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#FF6A00]/20 text-white'
                              : 'hover:bg-white/[0.05] text-zinc-200'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <StrikeAvatar
                              user={person}
                              shopItems={shopItems}
                              size="sm"
                              showPresence
                            />
                            <div className="min-w-0">
                              <StrikeName user={person} shopItems={shopItems} className="text-xs" />
                              <div className="text-[11px] text-zinc-500 truncate">
                                @{person.username}
                                {isFriend ? ' · Friend' : ''}
                              </div>
                            </div>
                          </div>
                          {alreadyOwns && (
                            <span className="text-[10px] font-medium text-zinc-400 shrink-0">
                              Owns
                            </span>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Optional note */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  Gift Message (optional)
                </label>
                <input
                  type="text"
                  maxLength={240}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Write a short note..."
                  className="w-full px-3 py-2 rounded-lg bg-[#0B0B0F] border border-white/10 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-[#FF6A00]"
                />
              </div>

              {!canAfford && (
                <p className="text-xs text-red-400">
                  You need {sparksCost.toLocaleString()} Sparks (you have{' '}
                  {currentUser.sparks.toLocaleString()}).
                </p>
              )}
              {error && <p className="text-xs text-red-400">{error}</p>}
            </>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-white/[0.08] bg-[#0E0E12] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg text-xs font-medium text-zinc-300 hover:text-white hover:bg-white/[0.08] cursor-pointer"
          >
            {isInrComingSoon ? 'Close' : 'Cancel'}
          </button>
          {!isInrComingSoon && (
            <button
              type="submit"
              disabled={!selectedUser || !canAfford || sending}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] disabled:opacity-45 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>
                {sending
                  ? 'Sending...'
                  : currentUser.isOwner
                  ? 'Send Gift Free'
                  : `Send Gift (${sparksCost.toLocaleString()} Sparks)`}
              </span>
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
