import React, { useMemo, useState } from 'react';
import {
  Check,
  Crown,
  Flame,
  Gamepad2,
  Gem,
  Gift,
  Lock,
  Monitor,
  Rocket,
  Sparkles,
  Sword,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import type { PublicUser } from '../types';
import {
  type BadgeIconKey,
  type ComputedBadge,
  computeUserBadges,
  getDisplayBadges,
  loadFeaturedBadgeIds,
  saveFeaturedBadgeIds,
} from '../lib/badges';

export function BadgeGlyph({
  iconKey,
  className = 'w-5 h-5',
  style,
}: {
  iconKey: BadgeIconKey;
  className?: string;
  style?: React.CSSProperties;
}) {
  switch (iconKey) {
    case 'gamepad':
      return <Gamepad2 className={className} style={style} />;
    case 'sword':
      return <Sword className={className} style={style} />;
    case 'monitor':
      return <Monitor className={className} style={style} />;
    case 'sparkles':
      return <Sparkles className={className} style={style} />;
    case 'gem':
      return <Gem className={className} style={style} />;
    case 'flame':
      return <Flame className={className} style={style} />;
    case 'trophy':
      return <Trophy className={className} style={style} />;
    case 'rocket':
      return <Rocket className={className} style={style} />;
    case 'crown':
      return <Crown className={className} style={style} />;
    case 'users':
      return <Users className={className} style={style} />;
    case 'gift':
      return <Gift className={className} style={style} />;
    default:
      return <Sparkles className={className} style={style} />;
  }
}

export function ProfileBadgeRow({
  user,
  max = 5,
  onClick,
  size = 'sm',
}: {
  user: PublicUser;
  max?: number;
  onClick?: () => void;
  size?: 'xs' | 'sm';
}) {
  const badges = useMemo(() => getDisplayBadges(user, max), [user, max]);
  if (badges.length === 0) return null;

  const iconCls = size === 'xs' ? 'w-3 h-3' : 'w-3.5 h-3.5';
  const boxCls = size === 'xs' ? 'w-5 h-5' : 'w-6 h-6';

  const content = (
    <span className="inline-flex items-center gap-1 flex-wrap">
      {badges.map((b) => (
        <span
          key={b.id}
          title={`${b.category}: ${b.tierLabel}`}
          className={`${boxCls} rounded-md bg-white/[0.06] border border-white/[0.1] inline-flex items-center justify-center shrink-0`}
        >
          <BadgeGlyph iconKey={b.iconKey} className={iconCls} style={{ color: b.color }} />
        </span>
      ))}
    </span>
  );

  if (!onClick) return content;

  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1 rounded-md hover:bg-white/[0.05] p-0.5 -m-0.5 transition-colors cursor-pointer"
      title="View Badges"
    >
      {content}
    </button>
  );
}

export function BadgesModal({
  open,
  user,
  onClose,
  onSaved,
}: {
  open: boolean;
  user: PublicUser;
  onClose: () => void;
  onSaved?: (badgeIds: string[]) => void;
}) {
  const { unlocked, available, all } = useMemo(() => computeUserBadges(user), [user]);
  const [selectedId, setSelectedId] = useState<string>(() => unlocked[0]?.id || all[0]?.id || 'game_variety');
  const [customizing, setCustomizing] = useState(false);
  const [featuredIds, setFeaturedIds] = useState<string[]>(() => {
    const saved = loadFeaturedBadgeIds(user.id);
    if (saved && saved.length > 0) return saved;
    return unlocked.slice(0, 5).map((b) => b.id);
  });

  if (!open) return null;

  const selected: ComputedBadge =
    all.find((b) => b.id === selectedId) || unlocked[0] || all[0];

  function toggleFeatured(badgeId: string) {
    setFeaturedIds((prev) => {
      if (prev.includes(badgeId)) return prev.filter((id) => id !== badgeId);
      if (prev.length >= 6) return [...prev.slice(1), badgeId];
      return [...prev, badgeId];
    });
  }

  function handleSaveCustomize() {
    saveFeaturedBadgeIds(user.id, featuredIds);
    onSaved?.(featuredIds);
    setCustomizing(false);
  }

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[780px] max-h-[88vh] rounded-2xl bg-[#16161C] border border-white/[0.12] shadow-2xl overflow-hidden flex flex-col sm:flex-row anim-strike-enter"
      >
        {/* Left Column — Badge Grids */}
        <div className="sm:w-[300px] shrink-0 bg-[#111116] border-b sm:border-b-0 sm:border-r border-white/[0.08] p-5 flex flex-col justify-between overflow-y-auto">
          <div className="space-y-5">
            <div>
              <h2 className="font-display text-xl font-bold text-white leading-tight">
                Your badges
              </h2>
              <p className="text-xs text-zinc-400 mt-1.5 leading-relaxed">
                {customizing
                  ? 'Select up to 6 unlocked badges to feature on your profile.'
                  : 'Browse your badges and discover new ones you can unlock.'}
              </p>
            </div>

            {/* Unlocked Grid */}
            <div>
              <div className="text-[11px] font-semibold text-zinc-400 mb-2">
                Unlocked ({unlocked.length})
              </div>
              <div className="grid grid-cols-4 gap-2">
                {unlocked.map((b) => {
                  const isSelected = selected.id === b.id;
                  const isFeatured = featuredIds.includes(b.id);
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => {
                        setSelectedId(b.id);
                        if (customizing) toggleFeatured(b.id);
                      }}
                      title={`${b.category}: ${b.tierLabel}`}
                      className={`relative h-12 rounded-xl flex items-center justify-center border transition-all cursor-pointer ${
                        customizing && isFeatured
                          ? 'bg-[#FF6A00]/15 border-[#FF6A00] ring-1 ring-[#FF6A00]/50'
                          : isSelected
                          ? 'bg-white/[0.09] border-[#6366F1] ring-1 ring-[#6366F1]/50'
                          : 'bg-white/[0.04] border-white/[0.08] hover:bg-white/[0.08] hover:border-white/20'
                      }`}
                    >
                      <BadgeGlyph iconKey={b.iconKey} className="w-5 h-5" style={{ color: b.color }} />
                      {customizing && isFeatured && (
                        <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#FF6A00] text-white flex items-center justify-center">
                          <Check className="w-2.5 h-2.5" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Available to Unlock Grid */}
            {available.length > 0 && (
              <div>
                <div className="text-[11px] font-semibold text-zinc-400 mb-2">
                  Available to unlock
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {available.map((b) => {
                    const isSelected = selected.id === b.id;
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => setSelectedId(b.id)}
                        title={`${b.category}: Locked`}
                        className={`h-12 rounded-xl flex items-center justify-center border transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-white/[0.09] border-[#6366F1] ring-1 ring-[#6366F1]/50'
                            : 'bg-white/[0.03] border-white/[0.07] hover:bg-white/[0.06] opacity-75 hover:opacity-100'
                        }`}
                      >
                        <BadgeGlyph iconKey={b.iconKey} className="w-5 h-5" style={{ color: b.color }} />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="mt-6 pt-3 border-t border-white/[0.06]">
            {customizing ? (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const saved = loadFeaturedBadgeIds(user.id);
                    setFeaturedIds(saved && saved.length > 0 ? saved : unlocked.slice(0, 5).map((b) => b.id));
                    setCustomizing(false);
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] text-xs font-semibold text-zinc-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveCustomize}
                  className="flex-1 py-2.5 rounded-xl bg-[#FF6A00] hover:bg-[#e55f00] text-xs font-semibold text-white cursor-pointer"
                >
                  Save ({featuredIds.length}/6)
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setCustomizing(true)}
                className="w-full py-2.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] border border-white/[0.08] text-xs font-semibold text-white transition-colors cursor-pointer"
              >
                Customize Your Badges
              </button>
            )}
          </div>
        </div>

        {/* Right Column — Featured Badge Details */}
        <div className="flex-1 relative p-6 overflow-y-auto flex flex-col items-center">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>

          {/* Emblem Showcase */}
          <div className="mt-4 mb-5 relative flex items-center justify-center">
            <div
              className="w-28 h-28 rounded-3xl border border-white/15 flex items-center justify-center shadow-2xl"
              style={{
                background: `radial-gradient(circle at 35% 30%, ${selected.color}40, #18181F 72%)`,
                boxShadow: selected.unlocked ? `0 0 42px ${selected.color}30` : 'none',
              }}
            >
              <BadgeGlyph
                iconKey={selected.iconKey}
                className={`w-14 h-14 ${selected.unlocked ? '' : 'opacity-45'}`}
                style={{ color: selected.color }}
              />
            </div>
            {!selected.unlocked && (
              <span className="absolute -bottom-2 -right-2 w-8 h-8 rounded-full bg-[#1C1C24] border border-white/15 flex items-center justify-center text-zinc-300 shadow-lg">
                <Lock className="w-4 h-4" />
              </span>
            )}
          </div>

          <div className="text-center">
            <div className="text-xs font-medium text-zinc-400">{selected.category}</div>
            <h3 className="font-display text-3xl font-extrabold tracking-wide text-white mt-0.5">
              {selected.tierLabel}
            </h3>
            <div className="text-xs text-zinc-400 mt-1">
              {selected.statLine}
              {selected.unlocked ? ' · Unlocked' : ' · Locked'}
            </div>
          </div>

          {/* Progress Card */}
          <div className="w-full mt-6 rounded-xl bg-[#0D0D12] border border-white/[0.08] p-4 space-y-4">
            <div>
              <div className="text-xs font-semibold text-zinc-200 mb-2.5">Your progress</div>
              <div className="flex items-center gap-3">
                <span className="w-9 h-9 rounded-lg bg-white/[0.05] border border-white/[0.08] flex items-center justify-center shrink-0">
                  <BadgeGlyph
                    iconKey={selected.iconKey}
                    className="w-5 h-5"
                    style={{ color: selected.color }}
                  />
                </span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between text-xs font-semibold text-zinc-200 mb-1.5">
                    <span>{selected.progressLabel}</span>
                    <span className="font-mono-tabular text-zinc-400">{selected.progressPct}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-white/[0.08] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${Math.max(4, selected.progressPct)}%`,
                        background: `linear-gradient(90deg, ${selected.color}, #FF6A00)`,
                      }}
                    />
                  </div>
                </div>
                <span className="w-9 h-9 rounded-lg bg-white/[0.05] border border-white/[0.08] flex items-center justify-center shrink-0">
                  <BadgeGlyph
                    iconKey={selected.iconKey}
                    className={`w-5 h-5 ${selected.nextTarget === null ? '' : 'opacity-45'}`}
                    style={{ color: selected.nextTarget === null ? selected.color : '#94A3B8' }}
                  />
                </span>
              </div>
            </div>

            <div className="pt-3 border-t border-white/[0.07]">
              <p className="text-xs font-semibold text-white leading-relaxed">
                {selected.description}
              </p>
              <p className="text-[11px] text-zinc-400 mt-1 leading-relaxed">
                {selected.progressHint}
              </p>
            </div>

            {selected.tiers && selected.tiers.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2">
                {selected.tiers.map((tier, idx) => {
                  const earned = idx <= selected.currentTierIndex;
                  return (
                    <div
                      key={tier.label}
                      className={`rounded-lg px-2 py-3 text-center border transition-colors ${
                        earned
                          ? 'bg-white/[0.05] border-white/[0.12]'
                          : 'bg-white/[0.02] border-white/[0.05] opacity-60'
                      }`}
                    >
                      <div className="flex justify-center mb-1.5">
                        <BadgeGlyph
                          iconKey={selected.iconKey}
                          className="w-6 h-6"
                          style={{ color: earned ? tier.color : '#64748B' }}
                        />
                      </div>
                      <div className="text-[11px] font-semibold text-white leading-tight">
                        {tier.label}
                      </div>
                      <div className="mt-0.5 text-[10px] text-zinc-400 flex items-center justify-center gap-0.5">
                        {!earned && <Lock className="w-2.5 h-2.5" />}
                        <span>
                          {tier.target} {selected.unit}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
