import React, { useState } from 'react';
import { Flame, Sparkles, Zap } from 'lucide-react';
import type { PublicUser, ShopItem } from '../types';
import {
  getBannerBackgroundStyle,
  getNameEffectClasses,
  STRIKE_GIFS,
  STRIKE_IMAGES,
} from '../lib/assets';

export const STRIKE_LOGO_URL = '/assets/aistudio/Orange_S_Chat_App_Icon_6f8377dd.png';

export function StrikeMark({ size = 28, className = '' }: { size?: number; className?: string }) {
  return (
    <img
      src={STRIKE_LOGO_URL}
      alt="StrikeChat"
      width={size}
      height={size}
      style={{ width: size, height: size }}
      className={`rounded-[24%] object-cover shrink-0 select-none ${className}`}
      draggable={false}
    />
  );
}

export function SparkIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M13 2L4.5 13H11.5L10.5 22L19.5 10.5H12.5L13 2Z" fill="currentColor" />
    </svg>
  );
}

// Discord-style animated avatar decoration layer
function AvatarDecorationOverlay({
  frameKey,
  size,
}: {
  frameKey?: string | null;
  size: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
}) {
  if (!frameKey) return null;
  const showParticles = size === 'md' || size === 'lg' || size === 'xl';

  if (frameKey === 'solar_flare') {
    return (
      <div className="pointer-events-none absolute -inset-[3px] z-10">
        <div
          className="absolute inset-0 rounded-full anim-strike-spin-fast"
          style={{
            background:
              'conic-gradient(from 0deg, #ff6a00, #ffd59e, #ff6a00 28%, transparent 50%, #ff6a00 72%, #ffffff 88%, #ff6a00)',
            WebkitMask: 'radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2px))',
            mask: 'radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2px))',
          }}
        />
        <div className="absolute -inset-1 rounded-full bg-[#FF6A00]/25 blur-sm anim-strike-glow" />
        {showParticles && (
          <>
            <span className="absolute -top-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-white shadow-[0_0_6px_#FF6A00] anim-strike-twinkle" />
            <span
              className="absolute -bottom-0.5 right-1 w-1.5 h-1.5 rounded-full bg-[#FF6A00] anim-strike-twinkle"
              style={{ animationDelay: '0.8s' }}
            />
          </>
        )}
      </div>
    );
  }

  if (frameKey === 'obsidian_shard') {
    return (
      <div className="pointer-events-none absolute -inset-[4px] z-10">
        <div className="absolute inset-0 rounded-full border-2 border-zinc-400/70 shadow-[inset_0_0_8px_rgba(255,106,0,0.45)]" />
        <div className="absolute inset-0 rounded-full anim-strike-spin-slow">
          <span className="absolute -top-1 left-1/2 -translate-x-1/2 w-2 h-2 rotate-45 bg-[#FF6A00] border border-white/80" />
          <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-2 h-2 rotate-45 bg-white border border-[#FF6A00]" />
          <span className="absolute top-1/2 -left-1 -translate-y-1/2 w-1.5 h-1.5 rotate-45 bg-[#FF6A00]" />
          <span className="absolute top-1/2 -right-1 -translate-y-1/2 w-1.5 h-1.5 rotate-45 bg-white" />
        </div>
      </div>
    );
  }

  if (frameKey === 'ember_halo') {
    return (
      <div className="pointer-events-none absolute -inset-[4px] z-10">
        <div className="absolute inset-0 rounded-full border-2 border-[#FF6A00] anim-strike-glow shadow-[0_0_16px_rgba(255,106,0,0.7)]" />
        <div className="absolute -inset-[2px] rounded-full border border-dashed border-white/75 anim-strike-spin-rev" />
        {showParticles && (
          <>
            <span className="absolute bottom-2 -left-1 w-1.5 h-1.5 rounded-full bg-[#FF8A33] anim-strike-ember" />
            <span
              className="absolute bottom-3 -right-1 w-1.5 h-1.5 rounded-full bg-white anim-strike-ember"
              style={{ animationDelay: '0.7s' }}
            />
            <span
              className="absolute bottom-1 left-1/4 w-1 h-1 rounded-full bg-[#FF6A00] anim-strike-ember"
              style={{ animationDelay: '1.3s' }}
            />
          </>
        )}
      </div>
    );
  }

  if (frameKey === 'whiteout_prism') {
    return (
      <div className="pointer-events-none absolute -inset-[4px] z-10">
        <div
          className="absolute inset-0 rounded-full anim-strike-spin"
          style={{
            background:
              'conic-gradient(from 0deg, #ffffff, #ff6a00, #ffffff 35%, #a1a1aa 55%, #ffffff 78%, #ff6a00)',
            WebkitMask: 'radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2px))',
            mask: 'radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2px))',
          }}
        />
        <div className="absolute -inset-1 rounded-full bg-white/20 blur-sm anim-strike-glow" />
        {showParticles && (
          <>
            <span className="absolute -top-1.5 right-2 text-[10px] text-white anim-strike-twinkle">
              ✦
            </span>
            <span
              className="absolute -bottom-1 left-1 text-[9px] text-[#FF8A33] anim-strike-twinkle"
              style={{ animationDelay: '1s' }}
            >
              ✦
            </span>
          </>
        )}
      </div>
    );
  }

  if (frameKey === 'aurora_fox') {
    return (
      <div className="pointer-events-none absolute -inset-[28%] z-10 flex items-center justify-center">
        <img
          src={STRIKE_IMAGES.shopAuroraFox}
          alt=""
          className="w-full h-full object-contain rounded-full mix-blend-screen select-none"
          draggable={false}
        />
      </div>
    );
  }

  return (
    <div className="pointer-events-none absolute -inset-[3px] z-10 rounded-full border-2 border-[#FF6A00] anim-strike-glow" />
  );
}

export function StrikeAvatar({
  user,
  shopItems,
  size = 'md',
  showPresence = false,
  overrideFrameKey,
  className = '',
}: {
  user: Pick<PublicUser, 'displayName' | 'avatar' | 'isOnline' | 'status' | 'equippedFrame'>;
  shopItems?: ShopItem[];
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  showPresence?: boolean;
  overrideFrameKey?: string | null;
  className?: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  const dims =
    size === 'xs'
      ? 'w-6 h-6 text-[10px]'
      : size === 'sm'
      ? 'w-8 h-8 text-xs'
      : size === 'md'
      ? 'w-10 h-10 text-sm'
      : size === 'lg'
      ? 'w-14 h-14 text-lg'
      : 'w-20 h-20 text-2xl';

  const frameItem =
    overrideFrameKey !== undefined
      ? null
      : shopItems?.find((i) => i.id === user.equippedFrame);
  const frameKey = overrideFrameKey !== undefined ? overrideFrameKey : frameItem?.visualKey;

  const statusColor =
    user.status === 'dnd'
      ? 'bg-red-500'
      : user.status === 'idle'
      ? 'bg-amber-400'
      : user.isOnline
      ? 'bg-[#FF6A00]'
      : 'bg-zinc-600';

  const dotDims =
    size === 'xl'
      ? 'w-4 h-4 border-[3px]'
      : size === 'lg'
      ? 'w-3.5 h-3.5 border-2'
      : 'w-2.5 h-2.5 border-2';

  const initials = (user.displayName || 'S').slice(0, 2).toUpperCase();

  return (
    <div className={`relative shrink-0 inline-flex ${className}`}>
      <AvatarDecorationOverlay frameKey={frameKey} size={size} />
      <div
        className={`${dims} relative z-0 rounded-full overflow-hidden bg-zinc-900 flex items-center justify-center font-display font-bold text-white select-none`}
      >
        {user.avatar && !imgFailed ? (
          <img
            src={user.avatar}
            alt={`${user.displayName} avatar`}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-zinc-800 via-zinc-900 to-[#3a1a05] flex items-center justify-center">
            {initials}
          </div>
        )}
      </div>
      {showPresence && (
        <span
          className={`absolute -bottom-0.5 -right-0.5 z-20 ${dotDims} rounded-full border-[#09090B] ${statusColor}`}
          title={user.isOnline ? user.status : 'offline'}
        />
      )}
    </div>
  );
}

export function StrikeName({
  user,
  shopItems,
  overrideEffectKey,
  showTags = true,
  className = '',
}: {
  user: Pick<PublicUser, 'displayName' | 'equippedNameEffect' | 'equippedBadge' | 'isOwner' | 'isPlayer'> & {
    equippedNameplate?: string | null;
  };
  shopItems: ShopItem[];
  overrideEffectKey?: string | null;
  showTags?: boolean;
  className?: string;
}) {
  const effectItem =
    overrideEffectKey !== undefined
      ? null
      : shopItems.find((i) => i.id === user.equippedNameEffect);
  const effectKey = overrideEffectKey !== undefined ? overrideEffectKey : effectItem?.visualKey;
  const effectClass = getNameEffectClasses(effectKey);
  const badgeItem = shopItems.find((i) => i.id === user.equippedBadge);

  return (
    <span className={`inline-flex items-center gap-1.5 min-w-0 ${className}`}>
      <span className={`font-semibold truncate ${effectClass}`}>{user.displayName}</span>
      {showTags && user.isOwner && (
        <span
          className="inline-flex items-center gap-0.5 text-[10px] font-medium text-[#FF8A33] shrink-0"
          title="Server Owner"
        >
          <SparkIcon className="w-3 h-3" />
          <span>Owner</span>
        </span>
      )}
      {showTags && user.isPlayer && !user.isOwner && (
        <span
          className="inline-flex items-center gap-0.5 text-[10px] font-medium text-white/80 shrink-0"
          title="StrikeChat Flare Member"
        >
          <SparkIcon className="w-3 h-3 text-[#FF6A00]" />
          <span>Flare</span>
        </span>
      )}
      {showTags && badgeItem && (
        <span className="text-[10px] font-mono-tabular text-zinc-400 shrink-0">
          · {badgeItem.visualKey}
        </span>
      )}
    </span>
  );
}

export function BannerSurface({
  bannerUrl,
  bannerItem,
  heightClass = 'h-24',
  animated = true,
  children,
}: {
  bannerUrl?: string;
  bannerItem?: ShopItem | null;
  heightClass?: string;
  animated?: boolean;
  children?: React.ReactNode;
}) {
  const resolvedUrl = bannerItem?.imageUrl || bannerUrl || '';
  const visualKey = bannerItem?.visualKey;
  const bgStyle = getBannerBackgroundStyle(visualKey);

  return (
    <div className={`relative w-full ${heightClass} overflow-hidden ${bgStyle}`}>
      {resolvedUrl && (
        <img
          src={resolvedUrl}
          alt="Profile banner"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
      )}

      {/* Animated Banner Decoration Overlays */}
      {animated && (
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          {visualKey === 'magma_horizon' && (
            <>
              <span className="absolute bottom-0 left-[14%] w-1.5 h-1.5 rounded-full bg-[#FF8A33] anim-banner-ember" />
              <span
                className="absolute bottom-0 left-[38%] w-1 h-1 rounded-full bg-white anim-banner-ember"
                style={{ animationDelay: '0.9s' }}
              />
              <span
                className="absolute bottom-0 left-[63%] w-2 h-2 rounded-full bg-[#FF6A00]/90 anim-banner-ember"
                style={{ animationDelay: '1.7s' }}
              />
              <span
                className="absolute bottom-0 left-[84%] w-1.5 h-1.5 rounded-full bg-[#FFD099] anim-banner-ember"
                style={{ animationDelay: '2.5s' }}
              />
            </>
          )}
          {visualKey === 'prism_velocity' && (
            <>
              <div className="absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/30 to-transparent anim-banner-sweep" />
              <div
                className="absolute inset-y-0 w-1/4 bg-gradient-to-r from-transparent via-[#FF6A00]/35 to-transparent anim-banner-sweep"
                style={{ animationDelay: '2.1s' }}
              />
            </>
          )}
          {visualKey === 'carbon_grid' && (
            <div
              className="absolute inset-0 -top-6 opacity-30 anim-grid-drift"
              style={{
                backgroundImage:
                  'linear-gradient(rgba(255,106,0,0.28) 1px, transparent 1px), linear-gradient(90deg, rgba(255,106,0,0.28) 1px, transparent 1px)',
                backgroundSize: '24px 24px',
              }}
            />
          )}
          {visualKey === 'amber_eclipse' && (
            <div className="absolute left-1/2 bottom-0 -translate-x-1/2 translate-y-1/2 w-48 h-48 rounded-full border border-[#FF6A00]/50 border-dashed anim-strike-spin-slow" />
          )}
          {!visualKey && resolvedUrl && (
            <div className="absolute inset-y-0 w-1/4 bg-gradient-to-r from-transparent via-white/10 to-transparent anim-banner-sweep" />
          )}
        </div>
      )}

      <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-black/10 pointer-events-none" />
      {children}
    </div>
  );
}

export function StrikeGifCard({
  gifId,
  compact = false,
}: {
  gifId: string;
  compact?: boolean;
}) {
  const def = STRIKE_GIFS.find((g) => g.id === gifId) ?? STRIKE_GIFS[0];
  const bg =
    def.variant === 'fire'
      ? 'from-[#2a0f00] via-[#09090b] to-[#521e00]'
      : def.variant === 'volt'
      ? 'from-[#09090b] via-[#1c1008] to-[#FF6A00]/40'
      : def.variant === 'boost'
      ? 'from-[#18181b] via-[#2c1505] to-[#09090b]'
      : 'from-[#0f0f12] via-[#18181b] to-[#271204]';

  const Icon =
    def.variant === 'fire'
      ? Flame
      : def.variant === 'volt' || def.variant === 'boost'
      ? Zap
      : Sparkles;

  return (
    <div
      className={`relative overflow-hidden rounded-lg border border-white/10 bg-gradient-to-br ${bg} ${
        compact ? 'h-24 w-full' : 'h-36 w-64 max-w-full'
      } flex flex-col items-center justify-center select-none`}
    >
      <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-16 overflow-hidden pointer-events-none opacity-35">
        <div className="w-[140%] h-full bg-gradient-to-r from-transparent via-[#FF6A00] to-transparent skew-x-[-24deg] anim-strike-bars" />
      </div>
      <div className="absolute w-24 h-24 rounded-full border border-dashed border-[#FF6A00]/40 anim-strike-spin pointer-events-none" />
      <div className="relative z-10 flex flex-col items-center text-center px-3 anim-strike-word">
        <div className="flex items-center gap-1.5 text-[#FF6A00] mb-0.5">
          <Icon className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
        </div>
        <span
          className={`font-display font-extrabold tracking-tight text-white leading-none ${
            compact ? 'text-lg' : 'text-3xl'
          }`}
        >
          {def.caption}
        </span>
        <span className="mt-1 text-[10px] font-mono-tabular tracking-[0.18em] text-white/75">
          {def.sublabel}
        </span>
      </div>
      <span className="absolute top-1.5 left-2 text-[9px] font-mono-tabular text-white/60 tracking-wider">
        GIF
      </span>
    </div>
  );
}
