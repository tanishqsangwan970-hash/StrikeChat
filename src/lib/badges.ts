import type { PublicUser } from '../types';

export type BadgeIconKey =
  | 'gamepad'
  | 'sword'
  | 'monitor'
  | 'sparkles'
  | 'gem'
  | 'flame'
  | 'trophy'
  | 'rocket'
  | 'crown'
  | 'users'
  | 'gift';

export interface BadgeTier {
  label: string;
  target: number;
  color: string;
}

export interface ComputedBadge {
  id: string;
  category: string;
  tierLabel: string;
  description: string;
  progressHint: string;
  iconKey: BadgeIconKey;
  color: string;
  unlocked: boolean;
  currentValue: number;
  unit: string;
  nextTarget: number | null;
  progressPct: number;
  progressLabel: string;
  statLine: string;
  tiers?: BadgeTier[];
  currentTierIndex: number; // -1 if locked
}

const FEATURED_KEY_PREFIX = 'strikechat_featured_badges_';

export function loadFeaturedBadgeIds(userId: string): string[] | null {
  try {
    const raw = window.localStorage.getItem(`${FEATURED_KEY_PREFIX}${userId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : null;
  } catch {
    return null;
  }
}

export function saveFeaturedBadgeIds(userId: string, badgeIds: string[]): void {
  try {
    window.localStorage.setItem(
      `${FEATURED_KEY_PREFIX}${userId}`,
      JSON.stringify(badgeIds.slice(0, 6))
    );
  } catch {
    // ignore storage errors
  }
}

function buildTieredBadge(params: {
  id: string;
  category: string;
  description: string;
  progressHint: string;
  iconKey: BadgeIconKey;
  currentValue: number;
  unit: string;
  unitSingular?: string;
  tiers: BadgeTier[];
}): ComputedBadge {
  const { id, category, description, progressHint, iconKey, currentValue, unit, unitSingular, tiers } =
    params;
  let currentTierIndex = -1;
  for (let i = 0; i < tiers.length; i++) {
    if (currentValue >= tiers[i].target) currentTierIndex = i;
  }
  const unlocked = currentTierIndex >= 0;
  const activeTier = unlocked ? tiers[currentTierIndex] : tiers[0];
  const nextTier = tiers[currentTierIndex + 1] ?? null;

  const prevFloor = unlocked ? tiers[currentTierIndex].target : 0;
  const nextTarget = nextTier ? nextTier.target : null;
  const progressPct = nextTarget
    ? Math.max(0, Math.min(100, Math.round(((currentValue - prevFloor) / Math.max(1, nextTarget - prevFloor)) * 100)))
    : 100;

  const remaining = nextTarget ? Math.max(0, nextTarget - currentValue) : 0;
  const unitText = (n: number) => (n === 1 && unitSingular ? unitSingular : unit);
  const progressLabel = nextTarget
    ? `${remaining} more ${unitText(remaining)}`
    : 'Max tier reached';

  return {
    id,
    category,
    tierLabel: unlocked ? activeTier.label.toUpperCase() : tiers[0].label.toUpperCase(),
    description,
    progressHint,
    iconKey,
    color: activeTier.color,
    unlocked,
    currentValue,
    unit,
    nextTarget,
    progressPct,
    progressLabel,
    statLine: `${currentValue} ${unitText(currentValue)}`,
    tiers,
    currentTierIndex,
  };
}

export function computeUserBadges(user: PublicUser): {
  all: ComputedBadge[];
  unlocked: ComputedBadge[];
  available: ComputedBadge[];
} {
  const gamesPlayedCount = Object.keys(user.gamePlaySeconds || {}).filter(
    (k) => (user.gamePlaySeconds?.[k] || 0) > 0
  ).length;
  const totalGameMins = Math.floor(
    Object.values(user.gamePlaySeconds || {}).reduce((acc, s) => acc + (s || 0), 0) / 60
  );
  const messagesSent = user.stats?.messagesSent || 0;
  const friendsAdded = user.stats?.friendsAdded || 0;
  const serversJoined = Math.max(1, user.stats?.serversJoined || 0);
  const inventoryCount = (user.inventory || []).length;
  const joinedLabel = (() => {
    try {
      return new Date(user.createdAt).toLocaleDateString([], {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    } catch {
      return 'Early Member';
    }
  })();

  const all: ComputedBadge[] = [
    buildTieredBadge({
      id: 'game_variety',
      category: 'Game Variety',
      description: 'Play games with StrikeChat activity tracking active to level up this badge.',
      progressHint:
        'Connect a controller, use a desktop companion bridge, or start a game quest to record games automatically.',
      iconKey: 'gamepad',
      currentValue: gamesPlayedCount,
      unit: 'games',
      unitSingular: 'game',
      tiers: [
        { label: 'Sampler', target: 1, color: '#94A3B8' },
        { label: 'Dabbler', target: 3, color: '#A3E635' },
        { label: 'Enthusiast', target: 6, color: '#22C55E' },
        { label: 'Ranger', target: 10, color: '#38BDF8' },
      ],
    }),
    buildTieredBadge({
      id: 'playtime',
      category: 'Dedicated Player',
      description: 'Log gameplay minutes across your sessions to unlock higher ranks.',
      progressHint: 'Keep StrikeChat active while playing games to grow your total playtime.',
      iconKey: 'sword',
      currentValue: totalGameMins,
      unit: 'mins played',
      unitSingular: 'min played',
      tiers: [
        { label: 'Starter', target: 10, color: '#A78BFA' },
        { label: 'Grinder', target: 60, color: '#818CF8' },
        { label: 'Veteran', target: 300, color: '#F59E0B' },
        { label: 'Legend', target: 1000, color: '#FF6A00' },
      ],
    }),
    buildTieredBadge({
      id: 'chatter',
      category: 'Squad Chatter',
      description: 'Stay active in servers and direct messages to advance your chatter rank.',
      progressHint: 'Send messages in any server channel or DM conversation.',
      iconKey: 'monitor',
      currentValue: messagesSent,
      unit: 'messages',
      unitSingular: 'message',
      tiers: [
        { label: 'Newcomer', target: 1, color: '#94A3B8' },
        { label: 'Regular', target: 25, color: '#38BDF8' },
        { label: 'Talker', target: 100, color: '#818CF8' },
        { label: 'Icon', target: 500, color: '#FF6A00' },
      ],
    }),
    buildTieredBadge({
      id: 'social',
      category: 'Squad Builder',
      description: 'Connect with friends and build out your StrikeChat circle.',
      progressHint: 'Send and accept friend requests from the Friends tab.',
      iconKey: 'users',
      currentValue: friendsAdded,
      unit: 'friends',
      unitSingular: 'friend',
      tiers: [
        { label: 'Ally', target: 1, color: '#34D399' },
        { label: 'Connector', target: 5, color: '#2DD4BF' },
        { label: 'Captain', target: 15, color: '#60A5FA' },
        { label: 'Leader', target: 30, color: '#C084FC' },
      ],
    }),
    buildTieredBadge({
      id: 'collector',
      category: 'Shop Collector',
      description: 'Collect avatar frames, banners, nameplates, and profile effects.',
      progressHint: 'Unlock items in the Sparks Shop or receive gifts from friends.',
      iconKey: 'gem',
      currentValue: inventoryCount,
      unit: 'items',
      unitSingular: 'item',
      tiers: [
        { label: 'Stylish', target: 1, color: '#F472B6' },
        { label: 'Curator', target: 4, color: '#E879F9' },
        { label: 'Vault Keeper', target: 8, color: '#A855F7' },
        { label: 'Mythic', target: 15, color: '#FF6A00' },
      ],
    }),
    buildTieredBadge({
      id: 'explorer',
      category: 'Server Explorer',
      description: 'Join communities and discover new squads across StrikeChat.',
      progressHint: 'Create or join servers via invite codes.',
      iconKey: 'trophy',
      currentValue: serversJoined,
      unit: 'servers',
      unitSingular: 'server',
      tiers: [
        { label: 'Visitor', target: 1, color: '#64748B' },
        { label: 'Scout', target: 3, color: '#38BDF8' },
        { label: 'Voyager', target: 6, color: '#FBBF24' },
        { label: 'Pioneer', target: 10, color: '#FF6A00' },
      ],
    }),
    {
      id: 'early_member',
      category: 'Community',
      tierLabel: 'STRIKE MEMBER',
      description: 'Awarded to every member who joined the StrikeChat community.',
      progressHint: 'Unlocked permanently on account creation.',
      iconKey: 'sparkles',
      color: '#FF8A33',
      unlocked: true,
      currentValue: 1,
      unit: 'joined',
      nextTarget: null,
      progressPct: 100,
      progressLabel: 'Unlocked',
      statLine: `Joined ${joinedLabel}`,
      currentTierIndex: 0,
    },
    {
      id: 'profile_pro',
      category: 'Identity',
      tierLabel: 'CUSTOMIZED',
      description: 'Customize your avatar, bio, pronouns, or banner to stand out.',
      progressHint: 'Save changes inside User Settings → Profiles.',
      iconKey: 'gift',
      color: '#F472B6',
      unlocked: Boolean(user.stats?.profileUpdated || user.bio?.trim()),
      currentValue: user.stats?.profileUpdated || user.bio?.trim() ? 1 : 0,
      unit: 'saved',
      nextTarget: user.stats?.profileUpdated || user.bio?.trim() ? null : 1,
      progressPct: user.stats?.profileUpdated || user.bio?.trim() ? 100 : 0,
      progressLabel:
        user.stats?.profileUpdated || user.bio?.trim() ? 'Unlocked' : 'Save your profile once',
      statLine: user.stats?.profileUpdated || user.bio?.trim() ? 'Profile personalized' : 'Not yet saved',
      currentTierIndex: user.stats?.profileUpdated || user.bio?.trim() ? 0 : -1,
    },
    {
      id: 'flare',
      category: 'Membership',
      tierLabel: 'FLARE',
      description: 'Exclusive badge for StrikeChat Flare members supporting the community.',
      progressHint: 'Unlocked with an active Flare membership or gift.',
      iconKey: 'flame',
      color: '#FF6A00',
      unlocked: Boolean(user.isPlayer),
      currentValue: user.isPlayer ? 1 : 0,
      unit: 'active',
      nextTarget: user.isPlayer ? null : 1,
      progressPct: user.isPlayer ? 100 : 0,
      progressLabel: user.isPlayer ? 'Active membership' : 'Available via Flare',
      statLine: user.isPlayer ? 'Flare Active' : 'Not active yet',
      currentTierIndex: user.isPlayer ? 0 : -1,
    },
    {
      id: 'booster',
      category: 'Server Support',
      tierLabel: 'BOOSTER',
      description: 'Hold or spend Server Boost Tokens to upgrade your favorite communities.',
      progressHint: 'Acquire Boost Tokens from the Sparks Shop or Flare.',
      iconKey: 'rocket',
      color: '#E879F9',
      unlocked: (user.boostTokens || 0) > 0,
      currentValue: user.boostTokens || 0,
      unit: 'tokens',
      nextTarget: (user.boostTokens || 0) > 0 ? null : 1,
      progressPct: (user.boostTokens || 0) > 0 ? 100 : 0,
      progressLabel: (user.boostTokens || 0) > 0 ? 'Booster ready' : '1 more token',
      statLine: `${user.boostTokens || 0} boost token${(user.boostTokens || 0) === 1 ? '' : 's'}`,
      currentTierIndex: (user.boostTokens || 0) > 0 ? 0 : -1,
    },
    {
      id: 'owner',
      category: 'Platform',
      tierLabel: 'STRIKE OWNER',
      description: 'Verified creator and platform owner of StrikeChat.',
      progressHint: 'Reserved exclusively for the verified platform owner.',
      iconKey: 'crown',
      color: '#FBBF24',
      unlocked: Boolean(user.isOwner),
      currentValue: user.isOwner ? 1 : 0,
      unit: 'role',
      nextTarget: user.isOwner ? null : 1,
      progressPct: user.isOwner ? 100 : 0,
      progressLabel: user.isOwner ? 'Verified Owner' : 'Owner only',
      statLine: user.isOwner ? 'Platform Owner' : 'Locked',
      currentTierIndex: user.isOwner ? 0 : -1,
    },
  ];

  const unlocked = all.filter((b) => b.unlocked);
  const available = all.filter((b) => !b.unlocked);
  return { all, unlocked, available };
}

export function getDisplayBadges(user: PublicUser, max = 5): ComputedBadge[] {
  const { unlocked } = computeUserBadges(user);
  const featuredIds = loadFeaturedBadgeIds(user.id);
  if (featuredIds && featuredIds.length > 0) {
    const map = new Map(unlocked.map((b) => [b.id, b]));
    const picked = featuredIds.map((id) => map.get(id)).filter((b): b is ComputedBadge => Boolean(b));
    if (picked.length > 0) return picked.slice(0, max);
  }
  return unlocked.slice(0, max);
}
