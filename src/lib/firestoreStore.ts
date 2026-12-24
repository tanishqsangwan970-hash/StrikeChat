import { signInWithPopup, signOut, type User as FirebaseUser } from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type {
  ActiveSessionInfo,
  AppBootstrapPayload,
  BotConfig,
  Channel,
  ContactInquiry,
  DmThread,
  FriendRequest,
  GiftItem,
  GiveawayItem,
  GiveawayPrizeType,
  LeaderboardEntry,
  MessageAttachment,
  MessageItem,
  MessageReplyRef,
  PublicUser,
  QuestActionType,
  QuestItem,
  ServerCustomEmoji,
  ServerItem,
  ServerRole,
  ServerRule,
  ServerSound,
  ServerSticker,
  ServerWebhook,
  ShopCategory,
  ShopItem,
  ShopRarity,
  SquadItem,
  TypingUser,
  UserPreferences,
  UserReport,
  UserStatus,
  VoicePeerState,
  VoiceSignalMessage,
} from '../types';
import { clampShopPrice, SHOP_SPARKS_PRICE_OVERRIDES } from './assets';
import { BOT_CATALOG, buildDefaultBotConfig } from './bots';
import {
  appendAudit,
  executeSlashCommand,
  getSignaturePanelKind,
  publishBotPanelToChannel,
  runMemberJoinBotHooks,
  runMemberLeaveBotHooks,
} from './botEngine';
import { getBotPublishChannelIds } from './permissions';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './firebase';

const OWNER_EMAILS = new Set([
  'coralcove156@gmail.com',
  'tanishqsangwan970@gmail.com',
]);
const DEFAULT_AVATAR_STRIKER = '/src/assets/images/strike_avatar_striker_1797840957699.jpg';
const DEFAULT_AVATAR_APEX = '/src/assets/images/strike_avatar_apex_1797840957328.jpg';
const BANNER_MAGMA = '/src/assets/images/strike_banner_magma_1797840957580.jpg';
const BANNER_PRISM = '/src/assets/images/strike_banner_prism_1797840956619.jpg';

const MAX_IMAGE_LEN = 450_000;

export function makeId(prefix: string): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}_${hex}`;
}

function makeInviteCode(): string {
  const bytes = new Uint8Array(3);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  return `STR-${hex}`;
}

function cleanText(input: unknown, maxLen: number): string {
  if (typeof input !== 'string') return '';
  return input.trim().slice(0, maxLen);
}

function cleanUsername(input: string): string {
  const base = input.toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 24);
  return base || 'striker';
}

function cleanImageUrl(input: unknown, fallback = ''): string {
  if (typeof input !== 'string') return fallback;
  const trimmed = input.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/src/assets/images/') || trimmed.startsWith('/assets/')) return trimmed;
  if (trimmed.startsWith('data:image/')) {
    const compact = trimmed.replace(/\s+/g, '');
    if (compact.length > MAX_IMAGE_LEN) return fallback;
    if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(compact)) {
      return compact;
    }
    return fallback;
  }
  if (trimmed.length > MAX_IMAGE_LEN) return fallback;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.toString();
  } catch {
    return fallback;
  }
  return fallback;
}

function tsToIso(value: unknown): string {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof value === 'string' && value) return value;
  return new Date().toISOString();
}

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input.trim().toLowerCase());
  const buf = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

export const PRESENCE_STALE_MS = 120_000;

export function isUserEffectivelyOnline(
  user: Pick<PublicUser, 'isOnline' | 'status' | 'lastSeenAt'>,
  nowMs = Date.now()
): boolean {
  if (!user.isOnline || user.status === 'invisible') return false;
  if (!user.lastSeenAt) return false;
  const seenMs = Date.parse(user.lastSeenAt);
  if (!Number.isFinite(seenMs)) return false;
  return nowMs - seenMs < PRESENCE_STALE_MS;
}

export async function sendPresenceHeartbeat(uid: string, isOnline: boolean): Promise<void> {
  if (!uid) return;
  try {
    await updateDoc(doc(db, 'users', uid), {
      isOnline,
      lastSeenAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal background presence ping
  }
}

export function defaultPreferences(): UserPreferences {
  return {
    dmFromServerMembers: true,
    filterMessageRequests: true,
    allowFriendRequests: true,
    desktopNotifications: true,
    soundEffects: true,
    showActivityStatus: true,
    analyticsOptOut: false,
    blockedUserIds: [],
  };
}

function mapPublicUser(data: Record<string, unknown>, privateData?: Record<string, unknown> | null): PublicUser {
  const lastSeenRaw = data.lastSeenAt;
  const lastSeenAt = lastSeenRaw ? tsToIso(lastSeenRaw) : undefined;
  const base: PublicUser = {
    id: String(data.id || ''),
    username: String(data.username || 'striker'),
    displayName: String(data.displayName || 'Striker'),
    avatar: String(data.avatar || DEFAULT_AVATAR_STRIKER),
    banner: String(data.banner || ''),
    bio: String(data.bio || ''),
    pronouns: String(data.pronouns || ''),
    customStatus: String(data.customStatus || ''),
    currentActivity: (data.currentActivity as PublicUser['currentActivity']) || null,
    status: (data.status as UserStatus) || 'online',
    isOnline: Boolean(data.isOnline) && data.status !== 'invisible',
    lastSeenAt,
    isOwner: Boolean(data.isOwner),
    isPlayer: Boolean(data.isPlayer),
    playerSince: data.playerSince ? String(data.playerSince) : undefined,
    sparks: Number(data.sparks ?? 0),
    boostTokens: Number(data.boostTokens ?? 0),
    inventory: Array.isArray(data.inventory) ? (data.inventory as string[]) : [],
    equippedFrame: (data.equippedFrame as string | null) ?? null,
    equippedBannerItem: (data.equippedBannerItem as string | null) ?? null,
    equippedNameEffect: (data.equippedNameEffect as string | null) ?? null,
    equippedBadge: (data.equippedBadge as string | null) ?? null,
    equippedNameplate: (data.equippedNameplate as string | null) ?? null,
    equippedEffect: (data.equippedEffect as string | null) ?? null,
    claimedQuests: {},
    createdAt: tsToIso(data.createdAt),
    stats: {
      messagesSent: Number((data.stats as Record<string, unknown> | undefined)?.messagesSent ?? 0),
      friendsAdded: Number((data.stats as Record<string, unknown> | undefined)?.friendsAdded ?? 0),
      serversJoined: Number((data.stats as Record<string, unknown> | undefined)?.serversJoined ?? 1),
      profileUpdated: Boolean((data.stats as Record<string, unknown> | undefined)?.profileUpdated),
    },
  };
  if (privateData) {
    base.email = String(privateData.email || '');
    base.phone = String(privateData.phone || '');
    base.preferences = { ...defaultPreferences(), ...((privateData.preferences as Partial<UserPreferences>) || {}) };
    base.claimedQuests = (privateData.claimedQuests as Record<string, string>) || {};
    base.gamePlaySeconds = (privateData.gamePlaySeconds as Record<string, number>) || {};
  }
  return base;
}

function mapServer(data: Record<string, unknown>): ServerItem {
  return {
    id: String(data.id || ''),
    name: String(data.name || 'Server'),
    description: String(data.description || ''),
    icon: String(data.icon || 'S'),
    iconColor: String(data.iconColor || '#FF6A00'),
    iconUrl: data.iconUrl ? String(data.iconUrl) : undefined,
    banner: data.banner ? String(data.banner) : undefined,
    bannerColor: data.bannerColor ? String(data.bannerColor) : undefined,
    tag: data.tag ? String(data.tag) : undefined,
    tags: Array.isArray(data.tags) ? (data.tags as string[]) : [],
    ownerId: String(data.ownerId || ''),
    inviteCode: String(data.inviteCode || ''),
    boostCount: Number(data.boostCount ?? 0),
    memberIds: Array.isArray(data.memberIds) ? (data.memberIds as string[]) : [],
    channels: Array.isArray(data.channels) ? (data.channels as Channel[]) : [],
    rules: Array.isArray(data.rules) ? (data.rules as ServerRule[]) : [],
    bots: Array.isArray(data.bots) ? (data.bots as string[]) : [],
    botConfigs: (data.botConfigs as Record<string, BotConfig>) || {},
    botStats: (data.botStats as ServerItem['botStats']) || {},
    customEmojis: Array.isArray(data.customEmojis) ? (data.customEmojis as ServerCustomEmoji[]) : [],
    stickers: Array.isArray(data.stickers) ? (data.stickers as ServerSticker[]) : [],
    soundboard: Array.isArray(data.soundboard) ? (data.soundboard as ServerSound[]) : [],
    roles: Array.isArray(data.roles) ? (data.roles as ServerRole[]) : [],
    memberRoles:
      data.memberRoles && typeof data.memberRoles === 'object'
        ? (data.memberRoles as Record<string, string[]>)
        : {},
    isOfficial: Boolean(data.isOfficial),
    createdAt: tsToIso(data.createdAt),
  };
}

function mapMessage(data: Record<string, unknown>): MessageItem {
  return {
    id: String(data.id || ''),
    targetType: data.targetType === 'dm' ? 'dm' : 'channel',
    targetId: String(data.targetId || ''),
    authorId: String(data.authorId || ''),
    content: String(data.content || ''),
    gifId: (data.gifId as string | null) ?? null,
    imageUrl: (data.imageUrl as string | null) ?? null,
    attachment: (data.attachment as MessageAttachment | null) ?? null,
    replyTo: (data.replyTo as MessageReplyRef | null) ?? null,
    threadParentId: data.threadParentId ? String(data.threadParentId) : null,
    threadTitle: data.threadTitle ? String(data.threadTitle) : null,
    threadTag: data.threadTag ? String(data.threadTag) : null,
    botMeta: (data.botMeta as MessageItem['botMeta']) ?? null,
    reactions: Array.isArray(data.reactions) ? (data.reactions as MessageItem['reactions']) : [],
    pinned: Boolean(data.pinned),
    pinnedBy: (data.pinnedBy as string | null) ?? null,
    pinnedAt: data.pinnedAt ? tsToIso(data.pinnedAt) : undefined,
    editedAt: data.editedAt ? tsToIso(data.editedAt) : undefined,
    createdAt: tsToIso(data.createdAt),
  };
}

function mapDmThread(data: Record<string, unknown>): DmThread {
  return {
    id: String(data.id || ''),
    participantIds: Array.isArray(data.participantIds) ? (data.participantIds as string[]) : [],
    lastMessageAt: tsToIso(data.lastMessageAt),
    createdAt: tsToIso(data.createdAt),
  };
}

function mapGift(data: Record<string, unknown>): GiftItem {
  return {
    id: String(data.id || ''),
    senderId: String(data.senderId || ''),
    senderName: String(data.senderName || 'Striker'),
    recipientId: String(data.recipientId || ''),
    kind: data.kind === 'membership' ? 'membership' : 'shop_item',
    itemId: data.itemId ? String(data.itemId) : null,
    itemName: String(data.itemName || 'Gift'),
    itemCategory: (data.itemCategory as ShopCategory | null) ?? null,
    bundleItems: Array.isArray(data.bundleItems) ? (data.bundleItems as string[]) : [],
    membershipTier:
      data.membershipTier === 'flare' || data.membershipTier === 'flare_basic'
        ? data.membershipTier
        : null,
    priceSparks: Number(data.priceSparks ?? 0),
    note: String(data.note || ''),
    status: data.status === 'claimed' ? 'claimed' : 'pending',
    createdAt: tsToIso(data.createdAt),
    claimedAt: data.claimedAt ? tsToIso(data.claimedAt) : undefined,
  };
}

function mapFriendRequest(data: Record<string, unknown>): FriendRequest {
  return {
    id: String(data.id || ''),
    fromUserId: String(data.fromUserId || ''),
    toUserId: String(data.toUserId || ''),
    status: (data.status as FriendRequest['status']) || 'pending',
    createdAt: tsToIso(data.createdAt),
  };
}

function mapShopItem(data: Record<string, unknown>): ShopItem {
  const id = String(data.id || '');
  const override = SHOP_SPARKS_PRICE_OVERRIDES[id];
  const rawPrice = override !== undefined ? override : Number(data.priceSparks ?? 0);
  return {
    id,
    name: String(data.name || ''),
    description: String(data.description || ''),
    category: (data.category as ShopCategory) || 'frame',
    priceSparks: clampShopPrice(rawPrice),
    rarity: (data.rarity as ShopRarity) || 'common',
    visualKey: String(data.visualKey || ''),
    imageUrl: data.imageUrl ? String(data.imageUrl) : undefined,
    playerOnly: Boolean(data.playerOnly),
    createdAt: tsToIso(data.createdAt),
  };
}

function mapQuest(data: Record<string, unknown>): QuestItem {
  return {
    id: String(data.id || ''),
    title: String(data.title || ''),
    description: String(data.description || ''),
    rewardSparks: Number(data.rewardSparks ?? 0),
    actionType: (data.actionType as QuestActionType) || 'custom',
    targetCount: Number(data.targetCount ?? 1),
    targetGame: data.targetGame ? String(data.targetGame) : undefined,
    active: Boolean(data.active),
    createdAt: tsToIso(data.createdAt),
  };
}

function mapGiveaway(data: Record<string, unknown>): GiveawayItem {
  return {
    id: String(data.id || ''),
    title: String(data.title || ''),
    description: String(data.description || ''),
    prizeType: (data.prizeType as GiveawayPrizeType) || 'sparks',
    prizeAmount: Number(data.prizeAmount ?? 0),
    prizeItemId: (data.prizeItemId as string | null) ?? null,
    endsAt: tsToIso(data.endsAt),
    entrantIds: Array.isArray(data.entrantIds) ? (data.entrantIds as string[]) : [],
    winnerId: (data.winnerId as string | null) ?? null,
    winnerName: (data.winnerName as string | null) ?? null,
    status: data.status === 'ended' ? 'ended' : 'active',
    createdAt: tsToIso(data.createdAt),
  };
}

function mapSquad(data: Record<string, unknown>): SquadItem {
  return {
    id: String(data.id || ''),
    serverId: (data.serverId as string | null) ?? null,
    serverName: (data.serverName as string | null) ?? null,
    voiceChannelId: (data.voiceChannelId as string | null) ?? null,
    voiceChannelName: (data.voiceChannelName as string | null) ?? null,
    creatorId: String(data.creatorId || ''),
    game: String(data.game || ''),
    rank: String(data.rank || 'Any Rank'),
    region: String(data.region || 'Global'),
    maxSize: Number(data.maxSize ?? 4),
    memberIds: Array.isArray(data.memberIds) ? (data.memberIds as string[]) : [],
    pendingMemberIds: Array.isArray(data.pendingMemberIds) ? (data.pendingMemberIds as string[]) : [],
    note: String(data.note || ''),
    status: data.status === 'full' ? 'full' : 'open',
    createdAt: tsToIso(data.createdAt),
  };
}

// --- Seed Initial Catalog (once per database via /meta/seed sentinel) ---
async function seedDatabaseIfEmpty(uid: string): Promise<void> {
  const seedRef = doc(db, 'meta', 'seed');
  try {
    const snap = await getDoc(seedRef);
    if (snap.exists()) return;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'meta/seed');
  }

  const now = serverTimestamp();
  const createdAtIso = new Date().toISOString();
  const batch = writeBatch(db);

  batch.set(seedRef, { seeded: true, seededBy: uid, createdAt: now });

  const officialServer = {
    id: 'srv_strike_hq',
    name: 'StrikeChat HQ',
    description: 'Official Strike community server for announcements, squad chat, showcase clips, and giveaways.',
    icon: 'S',
    iconColor: '#FF6A00',
    banner: BANNER_PRISM,
    ownerId: uid,
    inviteCode: 'STRIKEHQ',
    boostCount: 3,
    memberIds: [uid],
    isOfficial: true,
    rules: [],
    bots: [],
    botConfigs: {},
    botStats: {},
    channels: [
      { id: 'ch_hq_welcome', serverId: 'srv_strike_hq', name: 'welcome', topic: 'Start here — how StrikeChat servers, Sparks, Quests, and cloud sync work.', type: 'text', createdAt: createdAtIso },
      { id: 'ch_hq_general', serverId: 'srv_strike_hq', name: 'general', topic: 'Main hangout for chat, emojis, and GIFs.', type: 'text', createdAt: createdAtIso },
      { id: 'ch_hq_showcase', serverId: 'srv_strike_hq', name: 'clips-and-media', topic: 'Share highlights, setups, and custom Strike profiles.', type: 'text', createdAt: createdAtIso },
      { id: 'ch_hq_giveaways', serverId: 'srv_strike_hq', name: 'giveaways', topic: 'Active Spark drops and Flare giveaways hosted by the Owner.', type: 'text', createdAt: createdAtIso },
      { id: 'ch_hq_voice', serverId: 'srv_strike_hq', name: 'Strike Lounge', topic: 'Drop-in voice lobby for your squad.', type: 'voice', createdAt: createdAtIso },
    ],
    createdAt: now,
    updatedAt: now,
  };
  batch.set(doc(db, 'servers', 'srv_strike_hq'), officialServer);
  batch.set(doc(db, 'serverInvites', 'STRIKEHQ'), {
    code: 'STRIKEHQ',
    serverId: 'srv_strike_hq',
    serverName: 'StrikeChat HQ',
    createdBy: uid,
    createdAt: now,
  });
  batch.set(doc(db, 'servers', 'srv_strike_hq', 'messages', 'msg_welcome_01'), {
    id: 'msg_welcome_01',
    targetType: 'channel',
    targetId: 'ch_hq_welcome',
    serverId: 'srv_strike_hq',
    authorId: 'system',
    content:
      'Welcome to StrikeChat — built in orange, white, and black for your squad. Everything you create here (your account, profile, friends, DMs, servers, Sparks, quests, shop items, and giveaways) is now permanently saved to the cloud and syncs instantly across refreshes and devices.',
    gifId: null,
    imageUrl: null,
    botMeta: null,
    reactions: [{ emoji: '⚡', userIds: ['system'] }, { emoji: '🔥', userIds: ['system'] }],
    createdAt: now,
    updatedAt: now,
  });

  const starterShopItems: Array<Omit<ShopItem, 'createdAt'>> = [
    { id: 'item_frame_solar', name: 'Solar Flare Ring', description: 'Crisp electric orange ring with sharp rim glow around your avatar.', category: 'frame', priceSparks: 149, rarity: 'rare', visualKey: 'solar_flare' },
    { id: 'item_frame_obsidian', name: 'Obsidian Shard Frame', description: 'Angular dark steel border accented with molten orange corner notches.', category: 'frame', priceSparks: 199, rarity: 'epic', visualKey: 'obsidian_shard' },
    { id: 'item_frame_ember', name: 'Ember Halo', description: 'Dual-ring orange and pure white perimeter designed for top strikers.', category: 'frame', priceSparks: 349, rarity: 'epic', visualKey: 'ember_halo' },
    { id: 'item_frame_whiteout', name: 'Whiteout Prism', description: 'High-contrast platinum white frame exclusive to legendary profiles.', category: 'frame', priceSparks: 499, rarity: 'legendary', visualKey: 'whiteout_prism' },
    { id: 'item_banner_magma', name: 'Magma Horizon', description: 'Volcanic basalt terrain sliced by glowing orange fissure light.', category: 'banner', priceSparks: 229, rarity: 'epic', visualKey: 'magma_horizon', imageUrl: BANNER_MAGMA },
    { id: 'item_banner_prism', name: 'Prism Velocity', description: 'Sharp white, jet black, and electric orange refraction planes.', category: 'banner', priceSparks: 249, rarity: 'epic', visualKey: 'prism_velocity', imageUrl: BANNER_PRISM },
    { id: 'item_banner_carbon', name: 'Carbon Grid', description: 'Precision matte-black architectural grid with warm orange horizon fade.', category: 'banner', priceSparks: 129, rarity: 'common', visualKey: 'carbon_grid' },
    { id: 'item_name_molten', name: 'Molten Gradient', description: 'Sweeping amber-to-white gradient text for your messages and profile.', category: 'name_effect', priceSparks: 279, rarity: 'epic', visualKey: 'molten_gradient' },
    { id: 'item_badge_dayone', name: 'Day One Striker', description: 'Profile title recognizing early members of Strike.', category: 'badge', priceSparks: 99, rarity: 'common', visualKey: 'Day One' },
    { id: 'item_boost_pack', name: 'Server Boost Token', description: 'Adds 1 permanent boost to any Strike server you pick.', category: 'boost', priceSparks: 0, rarity: 'rare', visualKey: 'boost_token' },
  ];
  for (const item of starterShopItems) {
    batch.set(doc(db, 'shopItems', item.id), { ...item, imageUrl: item.imageUrl || '', playerOnly: false, createdAt: now });
  }

  const starterQuests: Array<Omit<QuestItem, 'createdAt'>> = [
    { id: 'quest_daily_checkin', title: 'Daily Check-In', description: 'Show up on Strike today and claim your starter Sparks bonus.', rewardSparks: 120, actionType: 'daily_checkin', targetCount: 1, active: true },
    { id: 'quest_first_message', title: 'First Strike Message', description: 'Send your first message in any server channel or direct message.', rewardSparks: 150, actionType: 'send_message', targetCount: 1, active: true },
    { id: 'quest_profile_setup', title: 'Customize Your ID', description: 'Save your bio, pronouns, banner, or avatar in User Settings.', rewardSparks: 180, actionType: 'update_profile', targetCount: 1, active: true },
    { id: 'quest_add_friend', title: 'Build Your Squad', description: 'Send a friend request using a StrikeChat ID or Gmail.', rewardSparks: 220, actionType: 'add_friend', targetCount: 1, active: true },
    { id: 'quest_join_server', title: 'Launch a Server', description: 'Create a new server or join a friend’s server with an invite code.', rewardSparks: 250, actionType: 'join_server', targetCount: 2, active: true },
    { id: 'quest_play_valorant_15', title: 'Play Valorant for 15 Minutes', description: 'Start playing Valorant — Strike tracks your live timer and unlocks the reward at 15:00.', rewardSparks: 350, actionType: 'play_game', targetCount: 15, targetGame: 'Valorant', active: true },
  ];
  for (const q of starterQuests) {
    batch.set(doc(db, 'quests', q.id), { ...q, targetGame: q.targetGame || '', createdAt: now });
  }

  const threeDays = Timestamp.fromDate(new Date(Date.now() + 3 * 24 * 60 * 60 * 1000));
  const sevenDays = Timestamp.fromDate(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000));
  batch.set(doc(db, 'giveaways', 'giveaway_launch_sparks'), {
    id: 'giveaway_launch_sparks',
    title: 'Strike Launch Spark Drop',
    description: 'Enter for a chance to win 1,500 Sparks to spend in the Strike Shop.',
    prizeType: 'sparks',
    prizeAmount: 1500,
    prizeItemId: null,
    endsAt: threeDays,
    entrantIds: [],
    winnerId: null,
    winnerName: null,
    status: 'active',
    createdAt: now,
    updatedAt: now,
  });
  batch.set(doc(db, 'giveaways', 'giveaway_player_pass'), {
    id: 'giveaway_player_pass',
    title: 'Founders Flare Membership',
    description: 'One lucky entrant unlocks Strike Flare membership perks and 2 Server Boosts.',
    prizeType: 'player',
    prizeAmount: 1,
    prizeItemId: null,
    endsAt: sevenDays,
    entrantIds: [],
    winnerId: null,
    winnerName: null,
    status: 'active',
    createdAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, 'squads', 'sq_seed_val'), {
    id: 'sq_seed_val',
    serverId: 'srv_strike_hq',
    serverName: 'StrikeChat HQ',
    voiceChannelId: 'ch_hq_voice',
    voiceChannelName: 'Strike Lounge',
    creatorId: uid,
    game: 'Valorant',
    rank: 'Silver–Gold',
    region: 'India',
    maxSize: 5,
    memberIds: [uid],
    pendingMemberIds: [],
    note: 'Chill comp queue — mic on, friendly comms.',
    status: 'open',
    createdAt: now,
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (err) {
    // Another client may have seeded at the same instant
    const recheck = await getDoc(seedRef);
    if (!recheck.exists()) handleFirestoreError(err, OperationType.WRITE, 'meta/seed');
  }
}

// --- Auth & Provisioning ---
export async function signInWithGoogle(): Promise<FirebaseUser> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutStrike(): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (uid) {
    try {
      await updateDoc(doc(db, 'users', uid), {
        isOnline: false,
        lastSeenAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Ignore offline sign-out errors
    }
  }
  await signOut(auth);
}

export async function ensureUserProfile(fbUser: FirebaseUser): Promise<PublicUser> {
  await seedDatabaseIfEmpty(fbUser.uid);

  const userRef = doc(db, 'users', fbUser.uid);
  const privateRef = doc(db, 'users', fbUser.uid, 'private', 'info');
  const email = (fbUser.email || '').trim().toLowerCase();
  const isOwnerEmail = Boolean(fbUser.emailVerified && OWNER_EMAILS.has(email));

  let userSnap;
  try {
    userSnap = await getDoc(userRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${fbUser.uid}`);
  }

  let privateData: Record<string, unknown> | null = null;
  if (!userSnap.exists()) {
    const rawBase = cleanUsername(email.split('@')[0] || fbUser.displayName || 'striker');
    let username = rawBase;
    const lookupCheck = await getDoc(doc(db, 'userLookups', username));
    if (lookupCheck.exists() && lookupCheck.data()?.userId !== fbUser.uid) {
      username = `${rawBase.slice(0, 18)}.${fbUser.uid.slice(0, 4).toLowerCase()}`;
    }

    const avatar = cleanImageUrl(fbUser.photoURL, isOwnerEmail ? DEFAULT_AVATAR_APEX : DEFAULT_AVATAR_STRIKER);
    const displayName = cleanText(fbUser.displayName || username, 48) || username;
    const batch = writeBatch(db);
    batch.set(userRef, {
      id: fbUser.uid,
      username,
      displayName,
      avatar: avatar || DEFAULT_AVATAR_STRIKER,
      banner: '',
      bio: 'On StrikeChat.',
      pronouns: '',
      customStatus: '',
      currentActivity: null,
      status: 'online',
      isOnline: true,
      lastSeenAt: serverTimestamp(),
      isOwner: isOwnerEmail,
      isPlayer: false,
      sparks: isOwnerEmail ? 2500 : 600,
      boostTokens: isOwnerEmail ? 2 : 0,
      inventory: [],
      equippedFrame: null,
      equippedBannerItem: null,
      equippedNameEffect: null,
      equippedBadge: null,
      stats: { messagesSent: 0, friendsAdded: 0, serversJoined: 1, profileUpdated: false },
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    privateData = {
      email,
      phone: '',
      preferences: defaultPreferences(),
      claimedQuests: {},
      gamePlaySeconds: {},
      updatedAt: serverTimestamp(),
    };
    batch.set(privateRef, privateData);
    batch.set(doc(db, 'userLookups', username), {
      userId: fbUser.uid,
      username,
      updatedAt: serverTimestamp(),
    });
    if (email) {
      const emailKey = await sha256Hex(email);
      batch.set(doc(db, 'userLookups', emailKey), {
        userId: fbUser.uid,
        username,
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${fbUser.uid}`);
    }

    // Ensure joined to official StrikeChat HQ
    try {
      await joinOfficialServerIfNeeded(fbUser.uid);
    } catch {
      // Non-fatal if already member
    }

    const fresh = await getDoc(userRef);
    const freshPriv = await getDoc(privateRef);
    return mapPublicUser(fresh.data() as Record<string, unknown>, freshPriv.data() as Record<string, unknown>);
  } else {
    // Existing user returning: mark online and ensure lookups + HQ membership exist
    const existingData = userSnap.data() as Record<string, unknown>;
    try {
      await updateDoc(userRef, {
        isOnline: existingData.status !== 'invisible',
        lastSeenAt: serverTimestamp(),
        ...(isOwnerEmail && !existingData.isOwner ? { isOwner: true } : {}),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${fbUser.uid}`);
    }
    try {
      await joinOfficialServerIfNeeded(fbUser.uid);
    } catch {
      // ignore
    }
    try {
      const privSnap = await getDoc(privateRef);
      privateData = privSnap.exists() ? (privSnap.data() as Record<string, unknown>) : null;
      if (!privateData) {
        const initPriv = {
          email,
          phone: '',
          preferences: defaultPreferences(),
          claimedQuests: {},
          gamePlaySeconds: {},
          updatedAt: serverTimestamp(),
        };
        await setDoc(privateRef, initPriv);
        privateData = initPriv;
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `users/${fbUser.uid}/private/info`);
    }
    const fresh = await getDoc(userRef);
    return mapPublicUser(fresh.data() as Record<string, unknown>, privateData);
  }
}

async function joinOfficialServerIfNeeded(uid: string): Promise<void> {
  const srvRef = doc(db, 'servers', 'srv_strike_hq');
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(srvRef);
    if (!snap.exists()) return;
    const members = Array.isArray(snap.data().memberIds) ? (snap.data().memberIds as string[]) : [];
    if (members.includes(uid) || members.length >= 200) return;
    tx.update(srvRef, { memberIds: [...members, uid], updatedAt: serverTimestamp() });
  });
}

// --- Bootstrap & Live Listeners ---
const inFlightBootstraps = new Map<string, Promise<AppBootstrapPayload>>();

export async function fetchBootstrapData(fbUser: FirebaseUser): Promise<AppBootstrapPayload> {
  const existing = inFlightBootstraps.get(fbUser.uid);
  if (existing) return existing;
  const promise = loadBootstrapDataInternal(fbUser).finally(() => {
    inFlightBootstraps.delete(fbUser.uid);
  });
  inFlightBootstraps.set(fbUser.uid, promise);
  return promise;
}

async function loadBootstrapDataInternal(fbUser: FirebaseUser): Promise<AppBootstrapPayload> {
  const me = await ensureUserProfile(fbUser);
  const uid = fbUser.uid;

  const [usersSnap, myServersSnap, officialSnap, dmSnap, frSnap, shopSnap, questSnap, gwSnap, voiceSnap] =
    await Promise.all([
      getDocs(query(collection(db, 'users'), limit(100))).catch((e) => handleFirestoreError(e, OperationType.LIST, 'users')),
      getDocs(query(collection(db, 'servers'), where('memberIds', 'array-contains', uid), limit(50))).catch((e) => handleFirestoreError(e, OperationType.LIST, 'servers')),
      getDocs(query(collection(db, 'servers'), where('isOfficial', '==', true), limit(5))).catch((e) => handleFirestoreError(e, OperationType.LIST, 'servers')),
      getDocs(query(collection(db, 'dmThreads'), where('participantIds', 'array-contains', uid), limit(50))).catch((e) => handleFirestoreError(e, OperationType.LIST, 'dmThreads')),
      getDocs(query(collection(db, 'friendRequests'), where('participantIds', 'array-contains', uid), limit(100))).catch((e) => handleFirestoreError(e, OperationType.LIST, 'friendRequests')),
      getDocs(query(collection(db, 'shopItems'), limit(100))).catch((e) => handleFirestoreError(e, OperationType.LIST, 'shopItems')),
      getDocs(query(collection(db, 'quests'), limit(50))).catch((e) => handleFirestoreError(e, OperationType.LIST, 'quests')),
      getDocs(query(collection(db, 'giveaways'), limit(50))).catch((e) => handleFirestoreError(e, OperationType.LIST, 'giveaways')),
      getDocs(query(collection(db, 'voiceChannels'), limit(50))).catch((e) => handleFirestoreError(e, OperationType.LIST, 'voiceChannels')),
    ]);

  const users = usersSnap.docs.map((d) => {
    const mapped = mapPublicUser(d.data() as Record<string, unknown>);
    return mapped.id === uid ? me : mapped;
  });

  const serverMap = new Map<string, ServerItem>();
  for (const d of officialSnap.docs) serverMap.set(d.id, mapServer(d.data() as Record<string, unknown>));
  for (const d of myServersSnap.docs) serverMap.set(d.id, mapServer(d.data() as Record<string, unknown>));
  const servers = Array.from(serverMap.values()).sort((a, b) => {
    if (a.isOfficial !== b.isOfficial) return a.isOfficial ? -1 : 1;
    return a.createdAt.localeCompare(b.createdAt);
  });

  const voicePresence: Record<string, string[]> = {};
  for (const d of voiceSnap.docs) {
    const raw = d.data() as Record<string, unknown>;
    voicePresence[d.id] = Array.isArray(raw.userIds) ? (raw.userIds as string[]) : [];
  }

  return {
    user: me,
    users,
    servers,
    dmThreads: dmSnap.docs.map((d) => mapDmThread(d.data() as Record<string, unknown>)).sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt)),
    friendRequests: frSnap.docs.map((d) => mapFriendRequest(d.data() as Record<string, unknown>)),
    shopItems: shopSnap.docs.map((d) => mapShopItem(d.data() as Record<string, unknown>)),
    quests: questSnap.docs.map((d) => mapQuest(d.data() as Record<string, unknown>)),
    giveaways: gwSnap.docs.map((d) => mapGiveaway(d.data() as Record<string, unknown>)),
    voicePresence,
    ownerPasscodeConfigured: false,
  };
}

export function subscribeCoreCollections(
  uid: string,
  callbacks: {
    onUsers: (users: PublicUser[]) => void;
    onMeUpdated: (patch: Partial<PublicUser>) => void;
    onServers: (servers: ServerItem[]) => void;
    onDmThreads: (threads: DmThread[]) => void;
    onFriendRequests: (reqs: FriendRequest[]) => void;
    onShopItems: (items: ShopItem[]) => void;
    onQuests: (quests: QuestItem[]) => void;
    onGiveaways: (gws: GiveawayItem[]) => void;
    onSquads: (squads: SquadItem[]) => void;
    onVoicePresence: (vp: Record<string, string[]>) => void;
    onVoiceStates?: (vs: Record<string, Record<string, VoicePeerState>>) => void;
  }
): () => void {
  const unsubs: Unsubscribe[] = [];
  const memberServers = new Map<string, ServerItem>();
  const officialServers = new Map<string, ServerItem>();

  const emitServers = () => {
    const merged = new Map<string, ServerItem>([...officialServers, ...memberServers]);
    callbacks.onServers(
      Array.from(merged.values()).sort((a, b) => {
        if (a.isOfficial !== b.isOfficial) return a.isOfficial ? -1 : 1;
        return a.createdAt.localeCompare(b.createdAt);
      })
    );
  };

  unsubs.push(
    onSnapshot(
      query(collection(db, 'users'), limit(100)),
      (snap) => {
        const list = snap.docs.map((d) => mapPublicUser(d.data() as Record<string, unknown>));
        callbacks.onUsers(list);
        const me = list.find((u) => u.id === uid);
        if (me) {
          const { claimedQuests: _cq, email: _e, phone: _p, preferences: _pr, gamePlaySeconds: _g, ...publicFields } = me;
          callbacks.onMeUpdated(publicFields);
        }
      },
      (e) => handleFirestoreError(e, OperationType.LIST, 'users')
    ),
    onSnapshot(
      doc(db, 'users', uid, 'private', 'info'),
      (snap) => {
        if (!snap.exists()) return;
        const priv = snap.data() as Record<string, unknown>;
        callbacks.onMeUpdated({
          email: String(priv.email || ''),
          phone: String(priv.phone || ''),
          preferences: { ...defaultPreferences(), ...((priv.preferences as Partial<UserPreferences>) || {}) },
          claimedQuests: (priv.claimedQuests as Record<string, string>) || {},
          gamePlaySeconds: (priv.gamePlaySeconds as Record<string, number>) || {},
        });
      },
      (e) => handleFirestoreError(e, OperationType.GET, `users/${uid}/private/info`)
    ),
    onSnapshot(
      query(collection(db, 'servers'), where('memberIds', 'array-contains', uid), limit(50)),
      (snap) => {
        memberServers.clear();
        for (const d of snap.docs) memberServers.set(d.id, mapServer(d.data() as Record<string, unknown>));
        emitServers();
      },
      (e) => handleFirestoreError(e, OperationType.LIST, 'servers')
    ),
    onSnapshot(
      query(collection(db, 'servers'), where('isOfficial', '==', true), limit(5)),
      (snap) => {
        officialServers.clear();
        for (const d of snap.docs) officialServers.set(d.id, mapServer(d.data() as Record<string, unknown>));
        emitServers();
      },
      (e) => handleFirestoreError(e, OperationType.LIST, 'servers')
    ),
    onSnapshot(
      query(collection(db, 'dmThreads'), where('participantIds', 'array-contains', uid), limit(50)),
      (snap) => {
        const threads = snap.docs
          .map((d) => mapDmThread(d.data() as Record<string, unknown>))
          .sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt));
        callbacks.onDmThreads(threads);
      },
      (e) => handleFirestoreError(e, OperationType.LIST, 'dmThreads')
    ),
    onSnapshot(
      query(collection(db, 'friendRequests'), where('participantIds', 'array-contains', uid), limit(100)),
      (snap) => {
        callbacks.onFriendRequests(snap.docs.map((d) => mapFriendRequest(d.data() as Record<string, unknown>)));
      },
      (e) => handleFirestoreError(e, OperationType.LIST, 'friendRequests')
    ),
    onSnapshot(
      query(collection(db, 'shopItems'), limit(100)),
      (snap) => callbacks.onShopItems(snap.docs.map((d) => mapShopItem(d.data() as Record<string, unknown>))),
      (e) => handleFirestoreError(e, OperationType.LIST, 'shopItems')
    ),
    onSnapshot(
      query(collection(db, 'quests'), limit(50)),
      (snap) => callbacks.onQuests(snap.docs.map((d) => mapQuest(d.data() as Record<string, unknown>))),
      (e) => handleFirestoreError(e, OperationType.LIST, 'quests')
    ),
    onSnapshot(
      query(collection(db, 'giveaways'), limit(50)),
      (snap) => callbacks.onGiveaways(snap.docs.map((d) => mapGiveaway(d.data() as Record<string, unknown>))),
      (e) => handleFirestoreError(e, OperationType.LIST, 'giveaways')
    ),
    onSnapshot(
      query(collection(db, 'squads'), limit(50)),
      (snap) => callbacks.onSquads(snap.docs.map((d) => mapSquad(d.data() as Record<string, unknown>))),
      (e) => handleFirestoreError(e, OperationType.LIST, 'squads')
    ),
    onSnapshot(
      query(collection(db, 'voiceChannels'), limit(50)),
      (snap) => {
        const map: Record<string, string[]> = {};
        const statesMap: Record<string, Record<string, VoicePeerState>> = {};
        for (const d of snap.docs) {
          const data = d.data() as Record<string, unknown>;
          map[d.id] = Array.isArray(data.userIds) ? (data.userIds as string[]) : [];
          if (data.voiceStates && typeof data.voiceStates === 'object') {
            statesMap[d.id] = data.voiceStates as Record<string, VoicePeerState>;
          } else {
            statesMap[d.id] = {};
          }
        }
        callbacks.onVoicePresence(map);
        callbacks.onVoiceStates?.(statesMap);
      },
      (e) => handleFirestoreError(e, OperationType.LIST, 'voiceChannels')
    )
  );

  return () => {
    for (const u of unsubs) u();
  };
}

export function subscribeMessages(
  targetType: 'channel' | 'dm',
  serverId: string | null,
  targetId: string,
  onMessages: (messages: MessageItem[]) => void
): () => void {
  if (targetType === 'channel' && serverId) {
    const colPath = `servers/${serverId}/messages`;
    const q = query(
      collection(db, colPath),
      where('targetId', '==', targetId),
      limit(150)
    );
    return onSnapshot(
      q,
      (snap) => {
        const msgs = snap.docs
          .map((d) => mapMessage(d.data() as Record<string, unknown>))
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        onMessages(msgs);
      },
      (e) => handleFirestoreError(e, OperationType.LIST, colPath)
    );
  }
  const colPath = `dmThreads/${targetId}/messages`;
  const q = query(collection(db, colPath), orderBy('createdAt', 'desc'), limit(150));
  return onSnapshot(
    q,
    (snap) => {
      const msgs = snap.docs
        .map((d) => mapMessage(d.data() as Record<string, unknown>))
        .reverse();
      onMessages(msgs);
    },
    (e) => handleFirestoreError(e, OperationType.LIST, colPath)
  );
}

/** Single bounded listener per active server for real-time unread & @mention badges across channels. */
export function subscribeServerRecentMessages(
  serverId: string,
  onMessages: (messages: MessageItem[]) => void
): () => void {
  if (!serverId) {
    onMessages([]);
    return () => {};
  }
  const colPath = `servers/${serverId}/messages`;
  const q = query(collection(db, colPath), orderBy('createdAt', 'desc'), limit(80));
  return onSnapshot(
    q,
    (snap) => onMessages(snap.docs.map((d) => mapMessage(d.data() as Record<string, unknown>))),
    () => {
      onMessages([]);
    }
  );
}

// --- Real-Time Ephemeral Typing Indicators ---
function getTypingDocRef(
  targetType: 'channel' | 'dm',
  serverId: string | null,
  targetId: string,
  userId: string
) {
  if (targetType === 'channel' && serverId) {
    return doc(db, 'servers', serverId, 'typing', `${targetId}_${userId}`);
  }
  return doc(db, 'dmThreads', targetId, 'typing', userId);
}

export async function setTypingStatus(
  targetType: 'channel' | 'dm',
  serverId: string | null,
  targetId: string,
  user: Pick<PublicUser, 'id' | 'displayName'>
): Promise<void> {
  if (!targetId || !user.id) return;
  try {
    const ref = getTypingDocRef(targetType, serverId, targetId, user.id);
    await setDoc(ref, {
      userId: user.id,
      displayName: cleanText(user.displayName, 48) || 'Striker',
      channelId: targetId,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal ephemeral indicator — never disrupt chat input
  }
}

export async function clearTypingStatus(
  targetType: 'channel' | 'dm',
  serverId: string | null,
  targetId: string,
  userId: string
): Promise<void> {
  if (!targetId || !userId) return;
  try {
    await deleteDoc(getTypingDocRef(targetType, serverId, targetId, userId));
  } catch {
    // Non-fatal cleanup
  }
}

export function subscribeTypingIndicators(
  targetType: 'channel' | 'dm',
  serverId: string | null,
  targetId: string,
  onTyping: (users: TypingUser[]) => void
): () => void {
  if (!targetId || (targetType === 'channel' && !serverId)) {
    onTyping([]);
    return () => {};
  }
  const q =
    targetType === 'channel' && serverId
      ? query(
          collection(db, 'servers', serverId, 'typing'),
          where('channelId', '==', targetId),
          limit(20)
        )
      : query(collection(db, 'dmThreads', targetId, 'typing'), limit(5));

  return onSnapshot(
    q,
    (snap) => {
      const list: TypingUser[] = snap.docs
        .map((d) => {
          const data = d.data() as Record<string, unknown>;
          const rawTs = data.updatedAt;
          let updatedAtMs = Date.now();
          if (rawTs instanceof Timestamp) updatedAtMs = rawTs.toMillis();
          else if (
            rawTs &&
            typeof rawTs === 'object' &&
            'toMillis' in rawTs &&
            typeof (rawTs as { toMillis: () => number }).toMillis === 'function'
          ) {
            updatedAtMs = (rawTs as { toMillis: () => number }).toMillis();
          }
          return {
            userId: String(data.userId || ''),
            displayName: String(data.displayName || 'Striker'),
            channelId: String(data.channelId || targetId),
            updatedAtMs,
          };
        })
        .filter((u) => Boolean(u.userId));
      onTyping(list);
    },
    () => {
      // Silently ignore ephemeral listener failures
      onTyping([]);
    }
  );
}

// --- Profile & Account ---
export async function updateUserProfile(
  user: PublicUser,
  updates: Partial<{
    displayName: string;
    username: string;
    pronouns: string;
    bio: string;
    customStatus: string;
    status: UserStatus;
    avatar: string;
    banner: string;
  }>
): Promise<PublicUser> {
  const nextUsername = updates.username ? cleanUsername(updates.username) : user.username;
  if (nextUsername !== user.username) {
    const existingLookup = await getDoc(doc(db, 'userLookups', nextUsername));
    if (existingLookup.exists() && existingLookup.data()?.userId !== user.id) {
      throw new Error('That StrikeChat ID is already taken.');
    }
  }
  let nextAvatar = user.avatar;
  if (updates.avatar !== undefined) {
    const rawAvatar = updates.avatar.trim();
    if (!rawAvatar) {
      nextAvatar = '';
    } else {
      const cleaned = cleanImageUrl(rawAvatar, '');
      if (!cleaned) {
        throw new Error('Avatar image is too large or unsupported. Please upload a JPG, PNG, WebP, or GIF image.');
      }
      nextAvatar = cleaned;
    }
  }
  let nextBanner = user.banner;
  if (updates.banner !== undefined) {
    const rawBanner = updates.banner.trim();
    if (!rawBanner) {
      nextBanner = '';
    } else {
      const cleaned = cleanImageUrl(rawBanner, '');
      if (!cleaned) {
        throw new Error('Banner image is too large or unsupported. Please upload a JPG, PNG, WebP, or GIF image.');
      }
      nextBanner = cleaned;
    }
  }
  const patch: Record<string, unknown> = {
    displayName: updates.displayName !== undefined ? cleanText(updates.displayName, 48) || user.displayName : user.displayName,
    username: nextUsername,
    pronouns: updates.pronouns !== undefined ? cleanText(updates.pronouns, 40) : user.pronouns,
    bio: updates.bio !== undefined ? cleanText(updates.bio, 300) : user.bio,
    customStatus: updates.customStatus !== undefined ? cleanText(updates.customStatus, 80) : user.customStatus,
    status: updates.status || user.status,
    isOnline: (updates.status || user.status) !== 'invisible',
    lastSeenAt: serverTimestamp(),
    avatar: nextAvatar,
    banner: nextBanner,
    stats: { ...user.stats, profileUpdated: true },
    updatedAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  batch.update(doc(db, 'users', user.id), patch);
  if (nextUsername !== user.username) {
    batch.delete(doc(db, 'userLookups', user.username));
    batch.set(doc(db, 'userLookups', nextUsername), {
      userId: user.id,
      username: nextUsername,
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${user.id}`);
  }
  return {
    ...user,
    displayName: patch.displayName as string,
    username: nextUsername,
    pronouns: patch.pronouns as string,
    bio: patch.bio as string,
    customStatus: patch.customStatus as string,
    status: patch.status as UserStatus,
    isOnline: patch.isOnline as boolean,
    avatar: patch.avatar as string,
    banner: patch.banner as string,
    stats: { ...user.stats, profileUpdated: true },
  };
}

export async function updateUserAccount(
  user: PublicUser,
  payload: { username?: string; email?: string; phone?: string; preferences?: Partial<UserPreferences> }
): Promise<PublicUser> {
  let updated = { ...user };
  if (payload.username && cleanUsername(payload.username) !== user.username) {
    updated = await updateUserProfile(updated, { username: payload.username });
  }
  const nextPrefs = { ...defaultPreferences(), ...(user.preferences || {}), ...(payload.preferences || {}) };
  const nextPhone = payload.phone !== undefined ? cleanText(payload.phone, 32) : user.phone || '';
  try {
    await updateDoc(doc(db, 'users', user.id, 'private', 'info'), {
      phone: nextPhone,
      preferences: nextPrefs,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${user.id}/private/info`);
  }
  return { ...updated, phone: nextPhone, preferences: nextPrefs };
}

export async function updateUserActivity(user: PublicUser, gameName: string): Promise<PublicUser> {
  const cleaned = cleanText(gameName, 64);
  const nextPlaySeconds = { ...(user.gamePlaySeconds || {}) };
  if (user.currentActivity) {
    const elapsed = Math.max(0, Math.round((Date.now() - Date.parse(user.currentActivity.startedAt)) / 1000));
    const key = user.currentActivity.name.toLowerCase();
    nextPlaySeconds[key] = (nextPlaySeconds[key] || 0) + elapsed;
  }
  const nextActivity = cleaned ? { name: cleaned, startedAt: new Date().toISOString() } : null;
  const batch = writeBatch(db);
  batch.update(doc(db, 'users', user.id), { currentActivity: nextActivity, updatedAt: serverTimestamp() });
  batch.update(doc(db, 'users', user.id, 'private', 'info'), { gamePlaySeconds: nextPlaySeconds, updatedAt: serverTimestamp() });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${user.id}`);
  }
  return { ...user, currentActivity: nextActivity, gamePlaySeconds: nextPlaySeconds };
}

export async function equipUserItem(
  user: PublicUser,
  category: ShopCategory,
  itemId: string | null
): Promise<PublicUser> {
  const field =
    category === 'frame'
      ? 'equippedFrame'
      : category === 'banner'
      ? 'equippedBannerItem'
      : category === 'name_effect'
      ? 'equippedNameEffect'
      : category === 'badge'
      ? 'equippedBadge'
      : category === 'nameplate'
      ? 'equippedNameplate'
      : category === 'effect'
      ? 'equippedEffect'
      : null;
  if (!field) return user;
  const isAlreadyOwned = !itemId || user.inventory.includes(itemId);
  if (itemId && !isAlreadyOwned && !user.isOwner) {
    throw new Error('You do not own this item yet.');
  }
  const nextInventory =
    itemId && !isAlreadyOwned && user.isOwner
      ? Array.from(new Set([...user.inventory, itemId]))
      : user.inventory;
  try {
    await updateDoc(doc(db, 'users', user.id), {
      [field]: itemId,
      ...(nextInventory !== user.inventory ? { inventory: nextInventory } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${user.id}`);
  }
  return { ...user, [field]: itemId, inventory: nextInventory };
}

export function getActiveSessionsInfo(): ActiveSessionInfo[] {
  return [
    {
      id: 'current_browser',
      deviceLabel: 'This Browser (Persistent Cloud Login)',
      createdAt: new Date().toISOString(),
      lastActiveAt: new Date().toISOString(),
      isCurrent: true,
    },
  ];
}

// --- Messages ---
export async function sendMessage(
  user: PublicUser,
  targetType: 'channel' | 'dm',
  serverId: string | null,
  targetId: string,
  content: string,
  gifId?: string | null,
  imageUrl?: string | null,
  attachment?: MessageAttachment | null,
  replyTo?: MessageReplyRef | null,
  threadMeta?: {
    threadParentId?: string | null;
    threadTitle?: string | null;
    threadTag?: string | null;
  }
): Promise<{ message: MessageItem; user: PublicUser }> {
  const cleaned = cleanText(content, 4000);
  const safeImage = imageUrl ? cleanImageUrl(imageUrl, '') : null;
  let safeAttachment: MessageAttachment | null = null;
  if (attachment && attachment.dataUrl) {
    const rawData = attachment.dataUrl.trim();
    if (rawData.length <= 750_000 && rawData.startsWith('data:')) {
      safeAttachment = {
        name: cleanText(attachment.name, 160) || 'file',
        mimeType: cleanText(attachment.mimeType, 120) || 'application/octet-stream',
        size: Math.max(0, Math.min(1_048_576, Number(attachment.size) || 0)),
        dataUrl: rawData,
      };
    } else {
      throw new Error('File attachment is too large (max ~500 KB).');
    }
  }
  const safeReplyTo: MessageReplyRef | null =
    replyTo && replyTo.id && replyTo.authorId
      ? {
          id: cleanText(replyTo.id, 128),
          authorId: cleanText(replyTo.authorId, 128),
          authorName: cleanText(replyTo.authorName, 64) || 'Member',
          content: cleanText(replyTo.content, 240),
        }
      : null;
  const safeThreadParentId = threadMeta?.threadParentId ? cleanText(threadMeta.threadParentId, 128) : null;
  const safeThreadTitle = threadMeta?.threadTitle ? cleanText(threadMeta.threadTitle, 120) : null;
  const safeThreadTag = threadMeta?.threadTag ? cleanText(threadMeta.threadTag, 32) : null;
  if (!cleaned && !gifId && !safeImage && !safeAttachment) {
    throw new Error('Message cannot be empty.');
  }
  const msgId = makeId('msg');
  const colPath = targetType === 'channel' && serverId ? `servers/${serverId}/messages` : `dmThreads/${targetId}/messages`;
  const payload = {
    id: msgId,
    targetType,
    targetId,
    ...(targetType === 'channel' && serverId ? { serverId } : {}),
    authorId: user.id,
    content: cleaned,
    gifId: gifId || null,
    imageUrl: safeImage || null,
    attachment: safeAttachment,
    ...(safeReplyTo ? { replyTo: safeReplyTo } : {}),
    ...(safeThreadParentId ? { threadParentId: safeThreadParentId } : {}),
    ...(safeThreadTitle ? { threadTitle: safeThreadTitle } : {}),
    ...(safeThreadTag ? { threadTag: safeThreadTag } : {}),
    botMeta: null,
    reactions: [],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  batch.set(doc(db, colPath, msgId), payload);
  const nextStats = { ...user.stats, messagesSent: (user.stats.messagesSent || 0) + 1 };
  batch.update(doc(db, 'users', user.id), { stats: nextStats, updatedAt: serverTimestamp() });
  if (targetType === 'dm') {
    batch.update(doc(db, 'dmThreads', targetId), { lastMessageAt: serverTimestamp(), updatedAt: serverTimestamp() });
  }
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, colPath);
  }
  return {
    message: {
      id: msgId,
      targetType,
      targetId,
      authorId: user.id,
      content: cleaned,
      gifId: gifId || null,
      imageUrl: safeImage || null,
      attachment: safeAttachment,
      replyTo: safeReplyTo,
      threadParentId: safeThreadParentId,
      threadTitle: safeThreadTitle,
      threadTag: safeThreadTag,
      botMeta: null,
      reactions: [],
      createdAt: new Date().toISOString(),
    },
    user: { ...user, stats: nextStats },
  };
}

export async function editMessage(
  targetType: 'channel' | 'dm',
  serverId: string | null,
  targetId: string,
  messageId: string,
  content: string
): Promise<void> {
  const colPath = targetType === 'channel' && serverId ? `servers/${serverId}/messages` : `dmThreads/${targetId}/messages`;
  try {
    await updateDoc(doc(db, colPath, messageId), {
      content: cleanText(content, 4000),
      editedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${colPath}/${messageId}`);
  }
}

export async function deleteMessage(
  targetType: 'channel' | 'dm',
  serverId: string | null,
  targetId: string,
  messageId: string
): Promise<void> {
  const colPath = targetType === 'channel' && serverId ? `servers/${serverId}/messages` : `dmThreads/${targetId}/messages`;
  try {
    await deleteDoc(doc(db, colPath, messageId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${colPath}/${messageId}`);
  }
}

export async function togglePinMessage(
  userId: string,
  targetType: 'channel' | 'dm',
  serverId: string | null,
  targetId: string,
  message: MessageItem
): Promise<MessageItem> {
  const colPath = targetType === 'channel' && serverId ? `servers/${serverId}/messages` : `dmThreads/${targetId}/messages`;
  const nextPinned = !message.pinned;
  try {
    await updateDoc(doc(db, colPath, message.id), {
      pinned: nextPinned,
      pinnedBy: nextPinned ? userId : null,
      pinnedAt: nextPinned ? serverTimestamp() : null,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${colPath}/${message.id}`);
  }
  return {
    ...message,
    pinned: nextPinned,
    pinnedBy: nextPinned ? userId : null,
    pinnedAt: nextPinned ? new Date().toISOString() : undefined,
  };
}

export async function toggleMessageReaction(
  userId: string,
  targetType: 'channel' | 'dm',
  serverId: string | null,
  targetId: string,
  message: MessageItem,
  emoji: string
): Promise<MessageItem> {
  const colPath = targetType === 'channel' && serverId ? `servers/${serverId}/messages` : `dmThreads/${targetId}/messages`;
  const existingIdx = message.reactions.findIndex((r) => r.emoji === emoji);
  const nextReactions = message.reactions.map((r) => ({ ...r, userIds: [...r.userIds] }));
  if (existingIdx >= 0) {
    const entry = nextReactions[existingIdx];
    if (entry.userIds.includes(userId)) {
      entry.userIds = entry.userIds.filter((id) => id !== userId);
      if (entry.userIds.length === 0) nextReactions.splice(existingIdx, 1);
    } else {
      entry.userIds.push(userId);
    }
  } else if (nextReactions.length < 50) {
    nextReactions.push({ emoji: cleanText(emoji, 16), userIds: [userId] });
  }
  try {
    await updateDoc(doc(db, colPath, message.id), { reactions: nextReactions, updatedAt: serverTimestamp() });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${colPath}/${message.id}`);
  }
  return { ...message, reactions: nextReactions };
}

// --- Direct Messages ---
export async function openOrCreateDmThread(myId: string, otherUserId: string, existingThreads: DmThread[]): Promise<DmThread> {
  if (!myId || !otherUserId || myId === otherUserId) {
    throw new Error('Cannot start a direct message with yourself.');
  }
  const existing = existingThreads.find(
    (t) => t.participantIds.length === 2 && t.participantIds.includes(myId) && t.participantIds.includes(otherUserId)
  );
  if (existing) return existing;
  const sorted = [myId, otherUserId].sort();
  const id = `dm_${sorted[0].slice(0, 12)}_${sorted[1].slice(0, 12)}`;
  const ref = doc(db, 'dmThreads', id);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) return mapDmThread(snap.data() as Record<string, unknown>);
  } catch {
    // Non-existent doc read may be rejected on older rules; proceed to create thread.
  }
  try {
    await setDoc(ref, {
      id,
      participantIds: sorted,
      lastMessageAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `dmThreads/${id}`);
  }
  const nowIso = new Date().toISOString();
  return { id, participantIds: sorted, lastMessageAt: nowIso, createdAt: nowIso };
}

// --- Friends ---
export async function sendFriendRequest(
  user: PublicUser,
  identifier: string,
  existingRequests: FriendRequest[]
): Promise<{ request: FriendRequest; user: PublicUser }> {
  const cleaned = identifier.trim().toLowerCase().replace(/^@/, '');
  if (!cleaned) throw new Error('Enter a StrikeChat ID or Gmail address.');
  const lookupKey = cleaned.includes('@') ? await sha256Hex(cleaned) : cleaned;
  let targetUserId: string | null = null;
  try {
    const snap = await getDoc(doc(db, 'userLookups', lookupKey));
    if (snap.exists()) targetUserId = String(snap.data().userId || '');
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `userLookups/${lookupKey}`);
  }
  if (!targetUserId) throw new Error('No StrikeChat member found with that ID or Gmail.');
  if (targetUserId === user.id) throw new Error('You cannot add yourself.');
  const dup = existingRequests.find(
    (r) =>
      ((r.fromUserId === user.id && r.toUserId === targetUserId) ||
        (r.fromUserId === targetUserId && r.toUserId === user.id)) &&
      r.status !== 'declined'
  );
  if (dup) throw new Error(dup.status === 'accepted' ? 'Already friends!' : 'Friend request already pending.');
  const reqId = makeId('fr');
  const participants = [user.id, targetUserId].sort();
  const nextStats = { ...user.stats, friendsAdded: (user.stats.friendsAdded || 0) + 1 };
  const batch = writeBatch(db);
  batch.set(doc(db, 'friendRequests', reqId), {
    id: reqId,
    fromUserId: user.id,
    toUserId: targetUserId,
    participantIds: participants,
    status: 'pending',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'users', user.id), { stats: nextStats, updatedAt: serverTimestamp() });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `friendRequests/${reqId}`);
  }
  return {
    request: { id: reqId, fromUserId: user.id, toUserId: targetUserId, status: 'pending', createdAt: new Date().toISOString() },
    user: { ...user, stats: nextStats },
  };
}

export async function respondToFriendRequest(
  reqId: string,
  action: 'accept' | 'decline' | 'remove'
): Promise<FriendRequest['status']> {
  const nextStatus: FriendRequest['status'] = action === 'accept' ? 'accepted' : 'declined';
  try {
    await updateDoc(doc(db, 'friendRequests', reqId), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `friendRequests/${reqId}`);
  }
  return nextStatus;
}

// --- Servers, Channels, Rules, Bots, Webhooks ---
export async function createServer(
  user: PublicUser,
  name: string,
  description: string,
  iconColor: string
): Promise<{ server: ServerItem; user: PublicUser }> {
  const cleanName = cleanText(name, 64);
  if (!cleanName) throw new Error('Server name is required.');
  const serverId = makeId('srv');
  const inviteCode = makeInviteCode();
  const nowIso = new Date().toISOString();
  const channels: Channel[] = [
    { id: makeId('ch'), serverId, name: 'general', topic: `Welcome to ${cleanName}!`, type: 'text', createdAt: nowIso },
    { id: makeId('ch'), serverId, name: 'lounge', topic: 'Voice hangout for your squad.', type: 'voice', createdAt: nowIso },
  ];
  const icon = Array.from(cleanName).slice(0, 2).join('').toUpperCase() || 'S';
  const nextStats = { ...user.stats, serversJoined: (user.stats.serversJoined || 1) + 1 };
  const batch = writeBatch(db);
  batch.set(doc(db, 'servers', serverId), {
    id: serverId,
    name: cleanName,
    description: cleanText(description, 300),
    icon,
    iconColor: cleanText(iconColor, 24) || '#FF6A00',
    banner: '',
    ownerId: user.id,
    inviteCode,
    boostCount: 0,
    memberIds: [user.id],
    channels,
    rules: [],
    bots: [],
    botConfigs: {},
    botStats: {},
    isOfficial: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'serverInvites', inviteCode), {
    code: inviteCode,
    serverId,
    serverName: cleanName,
    createdBy: user.id,
    createdAt: serverTimestamp(),
  });
  batch.update(doc(db, 'users', user.id), { stats: nextStats, updatedAt: serverTimestamp() });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `servers/${serverId}`);
  }
  return {
    server: {
      id: serverId,
      name: cleanName,
      description: cleanText(description, 300),
      icon,
      iconColor: cleanText(iconColor, 24) || '#FF6A00',
      ownerId: user.id,
      inviteCode,
      boostCount: 0,
      memberIds: [user.id],
      channels,
      rules: [],
      bots: [],
      botConfigs: {},
      botStats: {},
      isOfficial: false,
      createdAt: nowIso,
    },
    user: { ...user, stats: nextStats },
  };
}

export async function joinServerByInvite(
  user: PublicUser,
  inviteCodeRaw: string
): Promise<{ server: ServerItem; user: PublicUser }> {
  const code = cleanText(inviteCodeRaw, 32).toUpperCase();
  if (!code) throw new Error('Enter a valid invite code.');
  const inviteSnap = await getDoc(doc(db, 'serverInvites', code));
  if (!inviteSnap.exists()) throw new Error('Invite code not found.');
  const serverId = String(inviteSnap.data().serverId || '');
  const srvRef = doc(db, 'servers', serverId);
  const srvSnap = await getDoc(srvRef);
  if (!srvSnap.exists()) throw new Error('Server no longer exists.');
  const srvData = mapServer(srvSnap.data() as Record<string, unknown>);
  if (!srvData.memberIds.includes(user.id)) {
    const nextMembers = [...srvData.memberIds, user.id];
    const nextStats = { ...user.stats, serversJoined: (user.stats.serversJoined || 1) + 1 };
    const batch = writeBatch(db);
    batch.update(srvRef, { memberIds: nextMembers, updatedAt: serverTimestamp() });
    batch.update(doc(db, 'users', user.id), { stats: nextStats, updatedAt: serverTimestamp() });
    await batch.commit();
    const updatedServer = { ...srvData, memberIds: nextMembers };
    void runMemberJoinBotHooks(user, updatedServer, user.id);
    return { server: updatedServer, user: { ...user, stats: nextStats } };
  }
  return { server: srvData, user };
}

export async function updateServer(
  serverId: string,
  payload: Partial<{
    name: string;
    description: string;
    iconColor: string;
    iconUrl: string;
    banner: string;
    bannerColor: string;
    tag: string;
    tags: string[];
    customEmojis: ServerCustomEmoji[];
    stickers: ServerSticker[];
    soundboard: ServerSound[];
    roles: ServerRole[];
    memberRoles: Record<string, string[]>;
    regenerateInvite: boolean;
  }>
): Promise<void> {
  const patch: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (payload.name !== undefined) {
    const clean = cleanText(payload.name, 64);
    patch.name = clean;
    patch.icon = Array.from(clean).slice(0, 2).join('').toUpperCase() || 'S';
  }
  if (payload.description !== undefined) patch.description = cleanText(payload.description, 300);
  if (payload.iconColor !== undefined) patch.iconColor = cleanText(payload.iconColor, 24);
  if (payload.iconUrl !== undefined) patch.iconUrl = payload.iconUrl ? cleanImageUrl(payload.iconUrl, '') : '';
  if (payload.banner !== undefined) patch.banner = payload.banner ? cleanImageUrl(payload.banner, '') : '';
  if (payload.bannerColor !== undefined) patch.bannerColor = cleanText(payload.bannerColor, 64);
  if (payload.tag !== undefined) patch.tag = cleanText(payload.tag, 24);
  if (payload.tags !== undefined) patch.tags = payload.tags.slice(0, 10).map((t) => cleanText(t, 24)).filter(Boolean);
  if (payload.customEmojis !== undefined) patch.customEmojis = payload.customEmojis.slice(0, 100);
  if (payload.stickers !== undefined) patch.stickers = payload.stickers.slice(0, 50);
  if (payload.soundboard !== undefined) patch.soundboard = payload.soundboard.slice(0, 50);
  if (payload.roles !== undefined) patch.roles = payload.roles.slice(0, 30);
  if (payload.memberRoles !== undefined) patch.memberRoles = payload.memberRoles;
  if (payload.regenerateInvite) patch.inviteCode = makeInviteCode();
  try {
    await updateDoc(doc(db, 'servers', serverId), patch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `servers/${serverId}`);
  }
}

export async function createChannel(
  server: ServerItem,
  name: string,
  type: 'text' | 'voice' | 'forum',
  topic: string,
  icon?: string
): Promise<ServerItem> {
  // Preserve emojis, unicode characters, and clean spacing cleanly
  const cleanName = cleanText(name, 48).replace(/\s+/g, '-');
  const cleanIcon = cleanText(icon || '', 32);
  const ch: Channel = {
    id: makeId('ch'),
    serverId: server.id,
    name: cleanName || 'new-channel',
    topic: cleanText(topic, 200),
    type,
    ...(cleanIcon ? { icon: cleanIcon } : {}),
    createdAt: new Date().toISOString(),
  };
  const channels = [...server.channels, ch];
  await updateDoc(doc(db, 'servers', server.id), { channels, updatedAt: serverTimestamp() });
  return { ...server, channels };
}

export async function updateChannelIcon(
  server: ServerItem,
  channelId: string,
  icon: string
): Promise<ServerItem> {
  const cleanIcon = cleanText(icon, 32);
  const channels = server.channels.map((ch) => {
    if (ch.id !== channelId) return ch;
    if (cleanIcon) return { ...ch, icon: cleanIcon };
    const next = { ...ch };
    delete next.icon;
    return next;
  });
  await updateDoc(doc(db, 'servers', server.id), { channels, updatedAt: serverTimestamp() });
  return { ...server, channels };
}

export async function updateChannelPermissions(
  server: ServerItem,
  channelId: string,
  perms: Partial<Pick<Channel, 'isPrivate' | 'everyoneCanView' | 'everyoneCanSend' | 'allowedViewRoleIds' | 'allowedSendRoleIds'>>
): Promise<ServerItem> {
  const channels = server.channels.map((ch) => {
    if (ch.id !== channelId) return ch;
    return {
      ...ch,
      ...perms,
    };
  });
  await updateDoc(doc(db, 'servers', server.id), { channels, updatedAt: serverTimestamp() });
  return { ...server, channels };
}

export async function deleteChannel(server: ServerItem, channelId: string): Promise<ServerItem> {
  const channels = server.channels.filter((c) => c.id !== channelId);
  if (channels.length === 0) throw new Error('Server must keep at least one channel.');
  await updateDoc(doc(db, 'servers', server.id), { channels, updatedAt: serverTimestamp() });
  return { ...server, channels };
}

export async function inviteFriendToServer(server: ServerItem, friendId: string): Promise<void> {
  if (server.memberIds.includes(friendId)) return;
  await updateDoc(doc(db, 'servers', server.id), {
    memberIds: [...server.memberIds, friendId],
    updatedAt: serverTimestamp(),
  });
}

export async function boostServer(
  server: ServerItem,
  user: PublicUser,
  useSparks: boolean
): Promise<{ server: ServerItem; user: PublicUser }> {
  let nextSparks = user.sparks;
  let nextTokens = user.boostTokens;
  if (useSparks) {
    if (!user.isOwner && user.sparks < 600) throw new Error('You need 600 Sparks to boost.');
    if (!user.isOwner) nextSparks -= 600;
  } else {
    if (!user.isOwner && user.boostTokens < 1) throw new Error('No Boost Tokens available.');
    if (!user.isOwner) nextTokens -= 1;
  }
  const nextBoostCount = server.boostCount + 1;
  const batch = writeBatch(db);
  batch.update(doc(db, 'servers', server.id), { boostCount: nextBoostCount, updatedAt: serverTimestamp() });
  batch.update(doc(db, 'users', user.id), { sparks: nextSparks, boostTokens: nextTokens, updatedAt: serverTimestamp() });
  await batch.commit();
  return {
    server: { ...server, boostCount: nextBoostCount },
    user: { ...user, sparks: nextSparks, boostTokens: nextTokens },
  };
}

export async function deleteServer(serverId: string): Promise<void> {
  await deleteDoc(doc(db, 'servers', serverId));
}

export async function leaveServer(server: ServerItem, userId: string, leavingUser?: PublicUser): Promise<void> {
  if (leavingUser) {
    await runMemberLeaveBotHooks(leavingUser, server);
  }
  const nextMembers = server.memberIds.filter((id) => id !== userId);
  await updateDoc(doc(db, 'servers', server.id), { memberIds: nextMembers, updatedAt: serverTimestamp() });
}

export async function saveServerRules(server: ServerItem, rules: ServerRule[]): Promise<ServerItem> {
  const clean = rules.slice(0, 30).map((r) => ({
    id: r.id || makeId('rule'),
    title: cleanText(r.title, 80),
    description: cleanText(r.description, 300),
  }));
  await updateDoc(doc(db, 'servers', server.id), { rules: clean, updatedAt: serverTimestamp() });
  return { ...server, rules: clean };
}

export async function publishServerRules(user: PublicUser, server: ServerItem, channelId: string): Promise<void> {
  const lines = (server.rules || []).map((r, i) => `${i + 1}. **${r.title}** — ${r.description}`);
  const content = lines.length > 0 ? `**${server.name} Rules**\n${lines.join('\n')}` : `**${server.name} Rules**\nBe respectful and have fun!`;
  await sendMessage(user, 'channel', server.id, channelId, content);
}

export async function toggleServerBot(
  server: ServerItem,
  botId: string
): Promise<{ server: ServerItem; added: boolean; bot: (typeof BOT_CATALOG)[number] }> {
  const bot = BOT_CATALOG.find((b) => b.id === botId);
  if (!bot) throw new Error('Bot not found.');
  const bots = [...(server.bots || [])];
  const botConfigs = { ...(server.botConfigs || {}) };
  let added = false;
  if (bots.includes(botId)) {
    const nextBots = bots.filter((id) => id !== botId);
    delete botConfigs[botId];
    await updateDoc(doc(db, 'servers', server.id), { bots: nextBots, botConfigs, updatedAt: serverTimestamp() });
    return { server: { ...server, bots: nextBots, botConfigs }, added: false, bot };
  }
  bots.push(botId);
  botConfigs[botId] = buildDefaultBotConfig(bot, server);
  added = true;
  await updateDoc(doc(db, 'servers', server.id), { bots, botConfigs, updatedAt: serverTimestamp() });
  return { server: { ...server, bots, botConfigs }, added, bot };
}

export async function saveBotConfig(
  user: PublicUser,
  server: ServerItem,
  botId: string,
  config: BotConfig,
  deployPanel: boolean
): Promise<{ server: ServerItem; deployedChannelName: string | null }> {
  const bot = BOT_CATALOG.find((b) => b.id === botId);
  if (!bot) throw new Error('Bot not found.');
  const audited = appendAudit(
    config,
    deployPanel ? 'Saved & Deployed Panel' : 'Saved Settings',
    user.displayName,
    deployPanel ? `Deployed ${bot.name} panel to channel` : `Updated ${bot.name} dashboard settings`
  );
  const nextConfigs = { ...(server.botConfigs || {}), [botId]: audited };
  await updateDoc(doc(db, 'servers', server.id), { botConfigs: nextConfigs, updatedAt: serverTimestamp() });
  const updatedServer = { ...server, botConfigs: nextConfigs };
  let deployedChannelName: string | null = null;
  if (deployPanel) {
    const targetIds = getBotPublishChannelIds(audited, updatedServer);
    const deployedNames: string[] = [];
    for (const chId of targetIds) {
      const ch = server.channels.find((c) => c.id === chId && c.type === 'text');
      if (ch) {
        await publishBotPanelToChannel(user, updatedServer, bot.id, ch.id, getSignaturePanelKind(bot));
        deployedNames.push(`#${ch.name}`);
      }
    }
    if (deployedNames.length > 0) {
      deployedChannelName = deployedNames.join(', ');
    }
  }
  return { server: updatedServer, deployedChannelName };
}

export async function postBotTestCard(user: PublicUser, server: ServerItem, botId: string): Promise<string> {
  const bot = BOT_CATALOG.find((b) => b.id === botId);
  if (!bot) throw new Error('Bot not found.');
  const chId = server.botConfigs?.[botId]?.logChannelId || server.channels.find((c) => c.type === 'text')?.id;
  const ch = server.channels.find((c) => c.id === chId && c.type === 'text');
  if (!ch) throw new Error('No text channel available.');
  await publishBotPanelToChannel(user, server, bot.id, ch.id, 'status');
  return ch.name;
}

export async function runSlashCommand(
  user: PublicUser,
  server: ServerItem,
  channelId: string,
  rawInput: string,
  usersMap?: Record<string, PublicUser>
): Promise<{
  message?: MessageItem;
  openBotDashboard?: { serverId: string; botId: string | null };
  updatedServer?: ServerItem;
}> {
  return executeSlashCommand(user, server, channelId, rawInput, usersMap);
}

export async function listWebhooks(serverId: string): Promise<ServerWebhook[]> {
  const snap = await getDocs(query(collection(db, 'servers', serverId, 'webhooks'), limit(50)));
  return snap.docs.map((d) => {
    const data = d.data() as Record<string, unknown>;
    return {
      id: String(data.id),
      serverId: String(data.serverId),
      channelId: String(data.channelId),
      name: String(data.name),
      createdBy: String(data.createdBy),
      createdAt: tsToIso(data.createdAt),
    };
  });
}

export async function createWebhook(user: PublicUser, serverId: string, channelId: string, name: string): Promise<ServerWebhook> {
  const id = makeId('wh');
  const secret = makeId('sec');
  await setDoc(doc(db, 'servers', serverId, 'webhooks', id), {
    id,
    serverId,
    channelId,
    name: cleanText(name, 64),
    secret,
    createdBy: user.id,
    createdAt: serverTimestamp(),
  });
  return { id, serverId, channelId, name: cleanText(name, 64), createdBy: user.id, createdAt: new Date().toISOString() };
}

export async function deleteWebhook(serverId: string, webhookId: string): Promise<void> {
  await deleteDoc(doc(db, 'servers', serverId, 'webhooks', webhookId));
}

export async function sendTestWebhook(user: PublicUser, server: ServerItem, channelId: string, name: string): Promise<void> {
  await sendMessage(user, 'channel', server.id, channelId, `[Webhook: ${name}] Test payload delivered cleanly.`);
}

export async function computeServerLeaderboard(server: ServerItem): Promise<LeaderboardEntry[]> {
  const [usersSnap, msgsSnap] = await Promise.all([
    getDocs(query(collection(db, 'users'), limit(100))),
    getDocs(query(collection(db, 'servers', server.id, 'messages'), limit(300))),
  ]);
  const counts = new Map<string, number>();
  for (const d of msgsSnap.docs) {
    const a = String(d.data().authorId || '');
    counts.set(a, (counts.get(a) || 0) + 1);
  }
  const entries: LeaderboardEntry[] = usersSnap.docs
    .map((d) => mapPublicUser(d.data() as Record<string, unknown>))
    .filter((u) => server.memberIds.includes(u.id))
    .map((u) => {
      const serverMessages = counts.get(u.id) || 0;
      const totalMessages = u.stats.messagesSent || 0;
      const activityScore = serverMessages * 15 + totalMessages * 5 + Math.round(u.sparks / 25);
      return { rank: 0, user: u, serverMessages, totalMessages, sparks: u.sparks, activityScore };
    })
    .sort((a, b) => b.activityScore - a.activityScore)
    .map((e, i) => ({ ...e, rank: i + 1 }));
  return entries;
}

// --- Shop, Quests, Giveaways ---
export async function buyShopItem(user: PublicUser, item: ShopItem): Promise<PublicUser> {
  if (!user.isOwner && (item.comingSoon || item.priceInr !== undefined)) {
    throw new Error('This item will be available in INR soon.');
  }
  if (item.category !== 'boost' && item.category !== 'bundle' && user.inventory.includes(item.id)) {
    throw new Error('You already own this item.');
  }
  if (!user.isOwner && user.sparks < item.priceSparks) {
    throw new Error('Not enough Sparks.');
  }
  const nextSparks = user.isOwner ? user.sparks : user.sparks - item.priceSparks;
  const invSet = new Set(user.inventory);
  if (item.category === 'bundle' && item.bundleItems?.length) {
    invSet.add(item.id);
    for (const subId of item.bundleItems) invSet.add(subId);
  } else if (item.category !== 'boost') {
    invSet.add(item.id);
  }
  const nextInventory = Array.from(invSet);
  const nextTokens = item.category === 'boost' ? user.boostTokens + 1 : user.boostTokens;
  await updateDoc(doc(db, 'users', user.id), {
    sparks: nextSparks,
    inventory: nextInventory,
    boostTokens: nextTokens,
    updatedAt: serverTimestamp(),
  });
  return { ...user, sparks: nextSparks, inventory: nextInventory, boostTokens: nextTokens };
}

export function subscribeIncomingGifts(
  uid: string,
  onGifts: (gifts: GiftItem[]) => void
): () => void {
  const q = query(
    collection(db, 'gifts'),
    where('recipientId', '==', uid),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => mapGift(d.data() as Record<string, unknown>))
        .filter((g) => g.status === 'pending')
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onGifts(list);
    },
    () => {
      onGifts([]);
    }
  );
}

export async function sendShopItemGift(
  sender: PublicUser,
  recipient: PublicUser,
  item: ShopItem,
  note: string,
  existingThreads: DmThread[]
): Promise<{ sender: PublicUser; gift: GiftItem; instant: boolean }> {
  if (!recipient.id || recipient.id === sender.id) {
    throw new Error('Pick another member to gift this item to.');
  }
  if (!sender.isOwner && (item.comingSoon || item.priceInr !== undefined)) {
    throw new Error('This INR item will be available for gifting soon.');
  }
  if (!sender.isOwner && item.priceSparks <= 0) {
    throw new Error('This item cannot be gifted with Sparks right now.');
  }
  if (!sender.isOwner && sender.sparks < item.priceSparks) {
    throw new Error('Not enough Sparks to send this gift.');
  }

  const giftId = makeId('gift');
  const cleanedNote = cleanText(note, 240);
  const bundleIds = Array.isArray(item.bundleItems) ? item.bundleItems : [];
  const priceSparks = sender.isOwner ? 0 : item.priceSparks;
  const instant = Boolean(sender.isOwner);
  const nextSenderSparks = sender.isOwner ? sender.sparks : sender.sparks - item.priceSparks;

  const batch = writeBatch(db);
  if (instant) {
    const recInv = new Set(recipient.inventory || []);
    if (item.category === 'bundle' && bundleIds.length > 0) {
      recInv.add(item.id);
      for (const subId of bundleIds) recInv.add(subId);
    } else if (item.category !== 'boost') {
      recInv.add(item.id);
    }
    const nextRecTokens = item.category === 'boost' ? (recipient.boostTokens || 0) + 1 : (recipient.boostTokens || 0);
    batch.update(doc(db, 'users', recipient.id), {
      inventory: Array.from(recInv),
      boostTokens: nextRecTokens,
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.update(doc(db, 'users', sender.id), {
      sparks: nextSenderSparks,
      updatedAt: serverTimestamp(),
    });
  }

  batch.set(doc(db, 'gifts', giftId), {
    id: giftId,
    senderId: sender.id,
    senderName: cleanText(sender.displayName, 64) || 'Striker',
    recipientId: recipient.id,
    kind: 'shop_item',
    itemId: item.id,
    itemName: cleanText(item.name, 120),
    itemCategory: item.category,
    bundleItems: bundleIds,
    membershipTier: null,
    priceSparks,
    note: cleanedNote,
    status: instant ? 'claimed' : 'pending',
    createdAt: serverTimestamp(),
    ...(instant ? { claimedAt: serverTimestamp() } : {}),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `gifts/${giftId}`);
  }

  // Send a DM notification so the recipient sees the gift right in their inbox
  try {
    const thread = await openOrCreateDmThread(sender.id, recipient.id, existingThreads);
    const giftText = instant
      ? `🎁 I gifted you **${item.name}** from the StrikeChat Shop — it's already unlocked in your inventory!${cleanedNote ? `\n"${cleanedNote}"` : ''}`
      : `🎁 I sent you **${item.name}** as a gift from the StrikeChat Shop! Open the **Shop** to claim it.${cleanedNote ? `\n"${cleanedNote}"` : ''}`;
    await sendMessage(sender, 'dm', null, thread.id, giftText);
  } catch {
    // Gift record is already committed even if DM notification fails
  }

  const nowIso = new Date().toISOString();
  return {
    sender: { ...sender, sparks: nextSenderSparks },
    gift: {
      id: giftId,
      senderId: sender.id,
      senderName: sender.displayName,
      recipientId: recipient.id,
      kind: 'shop_item',
      itemId: item.id,
      itemName: item.name,
      itemCategory: item.category,
      bundleItems: bundleIds,
      membershipTier: null,
      priceSparks,
      note: cleanedNote,
      status: instant ? 'claimed' : 'pending',
      createdAt: nowIso,
      claimedAt: instant ? nowIso : undefined,
    },
    instant,
  };
}

export async function sendMembershipGift(
  sender: PublicUser,
  recipient: PublicUser,
  tier: 'flare_basic' | 'flare',
  planName: string,
  note: string,
  existingThreads: DmThread[]
): Promise<GiftItem> {
  if (!sender.isOwner) {
    throw new Error('Flare membership gifting launches soon with INR payments.');
  }
  if (!recipient.id || recipient.id === sender.id) {
    throw new Error('Pick another member to gift this membership to.');
  }
  const giftId = makeId('gift');
  const cleanedNote = cleanText(note, 240);
  const boostBonus = tier === 'flare' ? 2 : 1;
  const nowIso = new Date().toISOString();

  const batch = writeBatch(db);
  batch.update(doc(db, 'users', recipient.id), {
    isPlayer: true,
    playerSince: recipient.playerSince || nowIso,
    boostTokens: (recipient.boostTokens || 0) + boostBonus,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'gifts', giftId), {
    id: giftId,
    senderId: sender.id,
    senderName: cleanText(sender.displayName, 64) || 'Owner',
    recipientId: recipient.id,
    kind: 'membership',
    itemId: null,
    itemName: cleanText(planName, 120),
    itemCategory: null,
    bundleItems: [],
    membershipTier: tier,
    priceSparks: 0,
    note: cleanedNote,
    status: 'claimed',
    createdAt: serverTimestamp(),
    claimedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `gifts/${giftId}`);
  }

  try {
    const thread = await openOrCreateDmThread(sender.id, recipient.id, existingThreads);
    const giftText = `⚡ I gifted you **${planName}** membership (+${boostBonus} Server Boost Token${boostBonus > 1 ? 's' : ''})! Enjoy your Flare perks.${cleanedNote ? `\n"${cleanedNote}"` : ''}`;
    await sendMessage(sender, 'dm', null, thread.id, giftText);
  } catch {
    // Membership grant is already committed
  }

  return {
    id: giftId,
    senderId: sender.id,
    senderName: sender.displayName,
    recipientId: recipient.id,
    kind: 'membership',
    itemId: null,
    itemName: planName,
    itemCategory: null,
    bundleItems: [],
    membershipTier: tier,
    priceSparks: 0,
    note: cleanedNote,
    status: 'claimed',
    createdAt: nowIso,
    claimedAt: nowIso,
  };
}

export async function claimGift(recipient: PublicUser, gift: GiftItem): Promise<PublicUser> {
  if (gift.status !== 'pending') throw new Error('This gift has already been claimed.');
  if (gift.recipientId !== recipient.id) throw new Error('This gift belongs to another member.');

  const invSet = new Set(recipient.inventory || []);
  let nextTokens = recipient.boostTokens || 0;

  if (gift.kind === 'shop_item') {
    if (gift.itemCategory === 'bundle' && gift.bundleItems?.length) {
      if (gift.itemId) invSet.add(gift.itemId);
      for (const subId of gift.bundleItems) invSet.add(subId);
    } else if (gift.itemCategory === 'boost') {
      nextTokens += 1;
    } else if (gift.itemId) {
      invSet.add(gift.itemId);
    }
  }

  const nextInventory = Array.from(invSet);
  const batch = writeBatch(db);
  batch.update(doc(db, 'gifts', gift.id), {
    status: 'claimed',
    claimedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'users', recipient.id), {
    inventory: nextInventory,
    boostTokens: nextTokens,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `gifts/${gift.id}`);
  }

  return {
    ...recipient,
    inventory: nextInventory,
    boostTokens: nextTokens,
  };
}

export async function claimQuest(user: PublicUser, quest: QuestItem): Promise<{ user: PublicUser; reward: number }> {
  if (user.claimedQuests[quest.id]) throw new Error('Quest already claimed.');
  const bonus = user.isPlayer ? Math.round(quest.rewardSparks * 1.25) : quest.rewardSparks;
  const nextSparks = user.sparks + bonus;
  const nextClaimed = { ...user.claimedQuests, [quest.id]: new Date().toISOString() };
  const batch = writeBatch(db);
  batch.update(doc(db, 'users', user.id), { sparks: nextSparks, updatedAt: serverTimestamp() });
  batch.update(doc(db, 'users', user.id, 'private', 'info'), { claimedQuests: nextClaimed, updatedAt: serverTimestamp() });
  await batch.commit();
  return { user: { ...user, sparks: nextSparks, claimedQuests: nextClaimed }, reward: bonus };
}

export async function enterGiveaway(userId: string, giveaway: GiveawayItem): Promise<GiveawayItem> {
  if (giveaway.status !== 'active') throw new Error('Giveaway has ended.');
  if (giveaway.entrantIds.includes(userId)) throw new Error('Already entered!');
  const next = [...giveaway.entrantIds, userId];
  await updateDoc(doc(db, 'giveaways', giveaway.id), { entrantIds: next, updatedAt: serverTimestamp() });
  return { ...giveaway, entrantIds: next };
}

// --- Squad Finder ---
export async function createSquad(
  user: PublicUser,
  payload: { serverId?: string | null; voiceChannelId?: string | null; game: string; rank: string; region: string; maxSize: number; note: string }
): Promise<SquadItem> {
  const id = makeId('sq');
  const docData = {
    id,
    serverId: payload.serverId || null,
    serverName: null,
    voiceChannelId: payload.voiceChannelId || null,
    voiceChannelName: null,
    creatorId: user.id,
    game: cleanText(payload.game, 64),
    rank: cleanText(payload.rank, 48) || 'Any Rank',
    region: cleanText(payload.region, 48) || 'Global',
    maxSize: Math.max(2, Math.min(20, Number(payload.maxSize) || 5)),
    memberIds: [user.id],
    pendingMemberIds: [],
    note: cleanText(payload.note, 240),
    status: 'open' as const,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  await setDoc(doc(db, 'squads', id), docData);
  return { ...docData, createdAt: new Date().toISOString() };
}

export async function joinOrRequestSquad(user: PublicUser, squad: SquadItem): Promise<{ squad: SquadItem; joined?: boolean; requested?: boolean }> {
  if (squad.memberIds.includes(user.id)) return { squad, joined: true };
  const pending = squad.pendingMemberIds || [];
  if (pending.includes(user.id)) return { squad, requested: true };
  const nextPending = [...pending, user.id];
  await updateDoc(doc(db, 'squads', squad.id), { pendingMemberIds: nextPending, updatedAt: serverTimestamp() });
  return { squad: { ...squad, pendingMemberIds: nextPending }, requested: true };
}

export async function cancelSquadRequest(userId: string, squad: SquadItem): Promise<SquadItem> {
  const nextPending = (squad.pendingMemberIds || []).filter((id) => id !== userId);
  await updateDoc(doc(db, 'squads', squad.id), { pendingMemberIds: nextPending, updatedAt: serverTimestamp() });
  return { ...squad, pendingMemberIds: nextPending };
}

export async function respondSquadRequest(squad: SquadItem, targetUserId: string, action: 'accept' | 'decline'): Promise<SquadItem> {
  const nextPending = (squad.pendingMemberIds || []).filter((id) => id !== targetUserId);
  const nextMembers = action === 'accept' && !squad.memberIds.includes(targetUserId)
    ? [...squad.memberIds, targetUserId]
    : squad.memberIds;
  const status: SquadItem['status'] = nextMembers.length >= squad.maxSize ? 'full' : 'open';
  await updateDoc(doc(db, 'squads', squad.id), { memberIds: nextMembers, pendingMemberIds: nextPending, status, updatedAt: serverTimestamp() });
  return { ...squad, memberIds: nextMembers, pendingMemberIds: nextPending, status };
}

export async function kickSquadMember(squad: SquadItem, targetUserId: string): Promise<SquadItem> {
  const nextMembers = squad.memberIds.filter((id) => id !== targetUserId);
  await updateDoc(doc(db, 'squads', squad.id), { memberIds: nextMembers, status: 'open', updatedAt: serverTimestamp() });
  return { ...squad, memberIds: nextMembers, status: 'open' };
}

export async function leaveSquad(userId: string, squad: SquadItem): Promise<{ squad?: SquadItem; deleted?: boolean }> {
  if (squad.creatorId === userId) {
    await deleteDoc(doc(db, 'squads', squad.id));
    return { deleted: true };
  }
  const nextMembers = squad.memberIds.filter((id) => id !== userId);
  await updateDoc(doc(db, 'squads', squad.id), { memberIds: nextMembers, status: 'open', updatedAt: serverTimestamp() });
  return { squad: { ...squad, memberIds: nextMembers, status: 'open' } };
}

export async function deleteSquad(squadId: string): Promise<void> {
  await deleteDoc(doc(db, 'squads', squadId));
}

// --- Voice Presence & Multi-Person WebRTC Room Signaling ---
export async function toggleVoiceChannel(
  userId: string,
  serverId: string,
  channelId: string,
  currentPresence: Record<string, string[]>
): Promise<{ joined: boolean }> {
  const list = currentPresence[channelId] || [];
  const amIn = list.includes(userId);
  if (amIn) {
    await leaveVoiceRoom(userId, serverId, channelId);
    return { joined: false };
  }
  await joinVoiceRoom(userId, serverId, channelId, { muted: false, deafened: false, video: false });
  return { joined: true };
}

export async function joinVoiceRoom(
  userId: string,
  serverId: string,
  channelId: string,
  peerState: VoicePeerState
): Promise<void> {
  const ref = doc(db, 'voiceChannels', channelId);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    const data = snap.exists() ? (snap.data() as Record<string, unknown>) : {};
    const prevIds = Array.isArray(data.userIds) ? (data.userIds as string[]) : [];
    const nextIds = prevIds.includes(userId) ? prevIds : [...prevIds, userId];
    const prevStates =
      data.voiceStates && typeof data.voiceStates === 'object'
        ? { ...(data.voiceStates as Record<string, VoicePeerState>) }
        : {};
    prevStates[userId] = peerState;
    tx.set(ref, {
      channelId,
      serverId,
      userIds: nextIds,
      voiceStates: prevStates,
      updatedAt: serverTimestamp(),
    });
  });
}

export async function leaveVoiceRoom(
  userId: string,
  serverId: string,
  channelId: string
): Promise<void> {
  const ref = doc(db, 'voiceChannels', channelId);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return;
    const data = snap.data() as Record<string, unknown>;
    const prevIds = Array.isArray(data.userIds) ? (data.userIds as string[]) : [];
    const nextIds = prevIds.filter((id) => id !== userId);
    const prevStates =
      data.voiceStates && typeof data.voiceStates === 'object'
        ? { ...(data.voiceStates as Record<string, VoicePeerState>) }
        : {};
    delete prevStates[userId];
    tx.set(ref, {
      channelId,
      serverId,
      userIds: nextIds,
      voiceStates: prevStates,
      updatedAt: serverTimestamp(),
    });
  });
}

export async function updateVoiceRoomState(
  userId: string,
  serverId: string,
  channelId: string,
  peerState: VoicePeerState
): Promise<void> {
  const ref = doc(db, 'voiceChannels', channelId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      const data = snap.exists() ? (snap.data() as Record<string, unknown>) : {};
      const prevIds = Array.isArray(data.userIds) ? (data.userIds as string[]) : [userId];
      const nextIds = prevIds.includes(userId) ? prevIds : [...prevIds, userId];
      const prevStates =
        data.voiceStates && typeof data.voiceStates === 'object'
          ? { ...(data.voiceStates as Record<string, VoicePeerState>) }
          : {};
      prevStates[userId] = peerState;
      tx.set(ref, {
        channelId,
        serverId,
        userIds: nextIds,
        voiceStates: prevStates,
        updatedAt: serverTimestamp(),
      });
    });
  } catch {
    // Non-fatal state indicator update
  }
}

export async function sendVoiceSignal(
  channelId: string,
  fromUserId: string,
  toUserId: string,
  kind: 'offer' | 'answer' | 'ice',
  payload: unknown
): Promise<void> {
  const serialized = JSON.stringify(payload);
  if (!serialized || serialized.length > 39_000) return;
  const id = makeId('vsig');
  try {
    await setDoc(doc(db, 'voiceChannels', channelId, 'signals', id), {
      id,
      fromUserId,
      toUserId,
      kind,
      payload: serialized,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Ignore transient signaling errors
  }
}

export function subscribeVoiceSignals(
  channelId: string,
  myUserId: string,
  onSignal: (sig: VoiceSignalMessage) => void
): () => void {
  const q = query(
    collection(db, 'voiceChannels', channelId, 'signals'),
    where('toUserId', '==', myUserId),
    limit(60)
  );
  const seen = new Set<string>();
  return onSnapshot(
    q,
    (snap) => {
      for (const change of snap.docChanges()) {
        if (change.type !== 'added') continue;
        if (seen.has(change.doc.id)) continue;
        seen.add(change.doc.id);
        const data = change.doc.data() as Record<string, unknown>;
        const rawTs = data.createdAt;
        const createdAtMs =
          rawTs instanceof Timestamp ? rawTs.toMillis() : Date.now();
        onSignal({
          id: String(data.id || change.doc.id),
          fromUserId: String(data.fromUserId || ''),
          toUserId: String(data.toUserId || ''),
          kind: data.kind === 'offer' || data.kind === 'answer' ? data.kind : 'ice',
          payload: String(data.payload || ''),
          createdAtMs,
        });
      }
    },
    () => {
      // Non-fatal
    }
  );
}

export async function deleteVoiceSignal(channelId: string, signalId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'voiceChannels', channelId, 'signals', signalId));
  } catch {
    // Ignore already-deleted signals
  }
}

// --- User Block & Moderation Reports ---
export async function toggleBlockedUser(user: PublicUser, targetUserId: string): Promise<PublicUser> {
  const current = user.preferences?.blockedUserIds || [];
  const exists = current.includes(targetUserId);
  const nextBlocked = exists ? current.filter((id) => id !== targetUserId) : [...current, targetUserId];
  return updateUserAccount(user, { preferences: { blockedUserIds: nextBlocked } });
}

export async function submitUserReport(
  reporter: PublicUser,
  payload: {
    targetUserId: string;
    targetUserName: string;
    messageId?: string | null;
    messageExcerpt?: string | null;
    serverId?: string | null;
    channelId?: string | null;
    reason: string;
    details: string;
  }
): Promise<void> {
  const id = makeId('rpt');
  await setDoc(doc(db, 'reports', id), {
    id,
    reporterId: reporter.id,
    reporterName: cleanText(reporter.displayName, 64) || 'Member',
    targetUserId: cleanText(payload.targetUserId, 128),
    targetUserName: cleanText(payload.targetUserName, 64) || 'Member',
    ...(payload.messageId ? { messageId: cleanText(payload.messageId, 128) } : {}),
    ...(payload.messageExcerpt ? { messageExcerpt: cleanText(payload.messageExcerpt, 380) } : {}),
    ...(payload.serverId ? { serverId: cleanText(payload.serverId, 128) } : {}),
    ...(payload.channelId ? { channelId: cleanText(payload.channelId, 128) } : {}),
    reason: cleanText(payload.reason, 80) || 'Other',
    details: cleanText(payload.details, 1000),
    status: 'open',
    createdAt: serverTimestamp(),
  });
}

export async function fetchUserReports(): Promise<UserReport[]> {
  try {
    const snap = await getDocs(query(collection(db, 'reports'), orderBy('createdAt', 'desc'), limit(50)));
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: String(data.id || d.id),
        reporterId: String(data.reporterId || ''),
        reporterName: String(data.reporterName || 'Member'),
        targetUserId: String(data.targetUserId || ''),
        targetUserName: String(data.targetUserName || 'Member'),
        messageId: data.messageId ? String(data.messageId) : null,
        messageExcerpt: data.messageExcerpt ? String(data.messageExcerpt) : null,
        serverId: data.serverId ? String(data.serverId) : null,
        channelId: data.channelId ? String(data.channelId) : null,
        reason: String(data.reason || 'Other'),
        details: String(data.details || ''),
        status: data.status === 'resolved' ? 'resolved' : 'open',
        createdAt: tsToIso(data.createdAt),
      };
    });
  } catch {
    return [];
  }
}

export async function resolveUserReport(id: string): Promise<void> {
  await updateDoc(doc(db, 'reports', id), { status: 'resolved' });
}

export async function deleteUserReport(id: string): Promise<void> {
  await deleteDoc(doc(db, 'reports', id));
}

// --- Owner Panel & Contact ---
export async function submitContactInquiry(data: { name: string; email: string; subject: string; message: string }): Promise<void> {
  const id = makeId('inq');
  await setDoc(doc(db, 'inquiries', id), {
    id,
    name: cleanText(data.name, 80),
    email: cleanText(data.email, 160),
    subject: cleanText(data.subject, 120) || 'General Inquiry',
    message: cleanText(data.message, 2000),
    createdAt: serverTimestamp(),
  });
}

export async function fetchOwnerOverview(users: PublicUser[], servers: ServerItem[], quests: QuestItem[], giveaways: GiveawayItem[]) {
  const inqCount = (await getCountFromServer(collection(db, 'inquiries'))).data().count;
  return {
    users: users.length,
    servers: servers.length,
    messages: users.reduce((sum, u) => sum + (u.stats.messagesSent || 0), 0),
    sparksInCirculation: users.reduce((sum, u) => sum + (u.sparks || 0), 0),
    onlineUsers: users.filter((u) => u.isOnline).length,
    activeQuests: quests.filter((q) => q.active).length,
    activeGiveaways: giveaways.filter((g) => g.status === 'active').length,
    inquiries: inqCount,
  };
}

export async function fetchInquiries(): Promise<ContactInquiry[]> {
  const snap = await getDocs(query(collection(db, 'inquiries'), orderBy('createdAt', 'desc'), limit(50)));
  return snap.docs.map((d) => {
    const data = d.data() as Record<string, unknown>;
    return {
      id: String(data.id),
      name: String(data.name),
      email: String(data.email),
      subject: String(data.subject),
      message: String(data.message),
      createdAt: tsToIso(data.createdAt),
    };
  });
}

export async function deleteInquiry(id: string): Promise<void> {
  await deleteDoc(doc(db, 'inquiries', id));
}

export async function createShopItem(data: {
  name: string;
  description: string;
  category: ShopCategory;
  priceSparks: number;
  rarity: ShopRarity;
  visualKey: string;
  playerOnly?: boolean;
}): Promise<void> {
  const id = makeId('item');
  await setDoc(doc(db, 'shopItems', id), {
    id,
    name: cleanText(data.name, 80),
    description: cleanText(data.description, 300),
    category: data.category,
    priceSparks: clampShopPrice(data.priceSparks),
    rarity: data.rarity,
    visualKey: cleanText(data.visualKey, 64),
    imageUrl: '',
    playerOnly: Boolean(data.playerOnly),
    createdAt: serverTimestamp(),
  });
}

export async function deleteShopItem(itemId: string): Promise<void> {
  await deleteDoc(doc(db, 'shopItems', itemId));
}

export async function createQuest(data: {
  title: string;
  description: string;
  rewardSparks: number;
  actionType: QuestActionType;
  targetCount: number;
  targetGame?: string;
}): Promise<void> {
  const id = makeId('quest');
  await setDoc(doc(db, 'quests', id), {
    id,
    title: cleanText(data.title, 120),
    description: cleanText(data.description, 400),
    rewardSparks: Math.max(0, Math.round(data.rewardSparks)),
    actionType: data.actionType,
    targetCount: Math.max(1, Math.round(data.targetCount)),
    targetGame: cleanText(data.targetGame || '', 64),
    active: true,
    createdAt: serverTimestamp(),
  });
}

export async function toggleQuest(questId: string, active: boolean): Promise<void> {
  await updateDoc(doc(db, 'quests', questId), { active });
}

export async function deleteQuest(questId: string): Promise<void> {
  await deleteDoc(doc(db, 'quests', questId));
}

export async function createGiveaway(data: {
  title: string;
  description: string;
  prizeType: GiveawayPrizeType;
  prizeAmount: number;
  prizeItemId?: string | null;
  durationHours?: number;
  durationDays?: number;
}): Promise<void> {
  const id = makeId('gw');
  const hours = data.durationHours ?? (data.durationDays ? data.durationDays * 24 : 24);
  const endsAt = Timestamp.fromDate(new Date(Date.now() + Math.max(1, hours) * 3600 * 1000));
  await setDoc(doc(db, 'giveaways', id), {
    id,
    title: cleanText(data.title, 120),
    description: cleanText(data.description, 400),
    prizeType: data.prizeType,
    prizeAmount: Math.max(0, Math.round(data.prizeAmount)),
    prizeItemId: data.prizeItemId || null,
    endsAt,
    entrantIds: [],
    winnerId: null,
    winnerName: null,
    status: 'active',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function drawGiveawayWinner(giveaway: GiveawayItem, users: PublicUser[]): Promise<GiveawayItem> {
  if (giveaway.entrantIds.length === 0) throw new Error('No entrants yet.');
  const winnerId = giveaway.entrantIds[Math.floor(Math.random() * giveaway.entrantIds.length)];
  const winner = users.find((u) => u.id === winnerId);
  const winnerName = winner?.displayName || 'Strike Member';
  const batch = writeBatch(db);
  batch.update(doc(db, 'giveaways', giveaway.id), {
    status: 'ended',
    winnerId,
    winnerName,
    updatedAt: serverTimestamp(),
  });
  if (winner) {
    if (giveaway.prizeType === 'sparks') {
      batch.update(doc(db, 'users', winner.id), { sparks: winner.sparks + giveaway.prizeAmount, updatedAt: serverTimestamp() });
    } else if (giveaway.prizeType === 'player') {
      batch.update(doc(db, 'users', winner.id), { isPlayer: true, playerSince: new Date().toISOString(), boostTokens: winner.boostTokens + 2, updatedAt: serverTimestamp() });
    } else if (giveaway.prizeType === 'item' && giveaway.prizeItemId && !winner.inventory.includes(giveaway.prizeItemId)) {
      batch.update(doc(db, 'users', winner.id), { inventory: [...winner.inventory, giveaway.prizeItemId], updatedAt: serverTimestamp() });
    }
  }
  await batch.commit();
  return { ...giveaway, status: 'ended', winnerId, winnerName };
}

export async function deleteGiveaway(giveawayId: string): Promise<void> {
  await deleteDoc(doc(db, 'giveaways', giveawayId));
}

export async function grantSparks(target: PublicUser, amount: number): Promise<void> {
  await updateDoc(doc(db, 'users', target.id), {
    sparks: Math.max(0, target.sparks + Math.round(amount)),
    updatedAt: serverTimestamp(),
  });
}
