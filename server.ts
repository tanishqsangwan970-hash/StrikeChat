import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import dotenv from 'dotenv';
import { WebSocketServer, WebSocket } from 'ws';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'strike-db.json');
const DB_TMP_FILE = path.join(DATA_DIR, 'strike-db.tmp.json');
const DB_BACKUP_FILE = path.join(DATA_DIR, 'strike-db.backup.json');
const SESSION_COOKIE_NAME = 'strike_session';
const SESSION_TTL_MS = 5 * 365 * 24 * 60 * 60 * 1000; // 5 years, sliding-refreshed on every visit

const DEFAULT_AVATAR_STRIKER = '/src/assets/images/strike_avatar_striker_1797840957699.jpg';
const DEFAULT_AVATAR_APEX = '/src/assets/images/strike_avatar_apex_1797840957328.jpg';
const BANNER_MAGMA = '/src/assets/images/strike_banner_magma_1797840957580.jpg';
const BANNER_PRISM = '/src/assets/images/strike_banner_prism_1797840956619.jpg';

interface StoredUser {
  id: string;
  email: string;
  username: string;
  displayName: string;
  passwordHash: string;
  avatar: string;
  banner: string;
  bio: string;
  pronouns: string;
  customStatus: string;
  phone?: string;
  preferences?: StoredUserPreferences;
  currentActivity?: { name: string; startedAt: string } | null;
  gamePlaySeconds?: Record<string, number>;
  status: 'online' | 'idle' | 'dnd' | 'invisible';
  isOwner: boolean;
  isPlayer: boolean;
  playerSince?: string;
  sparks: number;
  boostTokens: number;
  inventory: string[];
  equippedFrame: string | null;
  equippedBannerItem: string | null;
  equippedNameEffect: string | null;
  equippedBadge: string | null;
  claimedQuests: Record<string, string>;
  createdAt: string;
  stats: {
    messagesSent: number;
    friendsAdded: number;
    serversJoined: number;
    profileUpdated: boolean;
  };
}

interface StoredUserPreferences {
  dmFromServerMembers: boolean;
  filterMessageRequests: boolean;
  allowFriendRequests: boolean;
  desktopNotifications: boolean;
  soundEffects: boolean;
  showActivityStatus: boolean;
  analyticsOptOut: boolean;
}

interface StoredSession {
  id?: string;
  tokenHash: string;
  userId: string;
  deviceLabel?: string;
  expiresAt: number;
  createdAt: string;
  lastActiveAt?: string;
}

interface StoredChannel {
  id: string;
  serverId: string;
  name: string;
  topic: string;
  type: 'text' | 'voice';
  createdAt: string;
}

interface StoredServerRule {
  id: string;
  title: string;
  description: string;
}

interface StoredWebhook {
  id: string;
  serverId: string;
  channelId: string;
  name: string;
  secret: string;
  createdBy: string;
  createdAt: string;
}

interface StoredSquad {
  id: string;
  serverId?: string | null;
  voiceChannelId?: string | null;
  creatorId: string;
  game: string;
  rank: string;
  region: string;
  maxSize: number;
  memberIds: string[];
  pendingMemberIds?: string[];
  note: string;
  status: 'open' | 'full';
  createdAt: string;
}

interface StoredBotConfig {
  enabled: boolean;
  logChannelId: string;
  prefix: string;
  commandAccess: 'everyone' | 'owner';
  permissions: Record<string, boolean>;
  settings: {
    autoModEnabled?: boolean;
    antiLinks?: boolean;
    strictDelete?: boolean;
    blockedWords?: string;
    slowmodeSeconds?: number;
    welcomeMessage?: string;
    xpPerMessage?: number;
    djVolume?: number;
    djOnly?: boolean;
    giveawayDurationMins?: number;
    giveawayMaxEntrants?: number;
    ticketPrefix?: string;
    ticketPanelText?: string;
    dailyBonus?: number;
    cooldownSeconds?: number;
  };
  updatedAt: string;
}

interface StoredServer {
  id: string;
  name: string;
  description: string;
  icon: string;
  iconColor: string;
  banner?: string;
  ownerId: string;
  inviteCode: string;
  boostCount: number;
  memberIds: string[];
  channels: StoredChannel[];
  rules?: StoredServerRule[];
  bots?: string[];
  botConfigs?: Record<string, StoredBotConfig>;
  botStats?: Record<string, { xp: number; level: number; warns: number; invites: number }>;
  isOfficial?: boolean;
  createdAt: string;
}

interface StoredMessage {
  id: string;
  targetType: 'channel' | 'dm';
  targetId: string;
  authorId: string;
  content: string;
  gifId?: string | null;
  imageUrl?: string | null;
  botMeta?: { botId: string; name: string; color: string; command?: string } | null;
  reactions: Array<{ emoji: string; userIds: string[] }>;
  editedAt?: string;
  createdAt: string;
}

interface StoredDmThread {
  id: string;
  participantIds: string[];
  lastMessageAt: string;
  createdAt: string;
}

interface StoredFriendRequest {
  id: string;
  fromUserId: string;
  toUserId: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt: string;
}

interface StoredShopItem {
  id: string;
  name: string;
  description: string;
  category: 'frame' | 'banner' | 'name_effect' | 'badge' | 'boost';
  priceSparks: number;
  rarity: 'common' | 'rare' | 'epic' | 'legendary';
  visualKey: string;
  imageUrl?: string;
  playerOnly?: boolean;
  createdAt: string;
}

interface StoredQuest {
  id: string;
  title: string;
  description: string;
  rewardSparks: number;
  actionType: 'daily_checkin' | 'send_message' | 'join_server' | 'update_profile' | 'add_friend' | 'play_game' | 'custom';
  targetCount: number;
  targetGame?: string;
  active: boolean;
  createdAt: string;
}

interface StoredGiveaway {
  id: string;
  title: string;
  description: string;
  prizeType: 'sparks' | 'item' | 'player';
  prizeAmount: number;
  prizeItemId?: string | null;
  endsAt: string;
  entrantIds: string[];
  winnerId?: string | null;
  winnerName?: string | null;
  status: 'active' | 'ended';
  createdAt: string;
}

interface StoredContactInquiry {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  createdAt: string;
}

interface StrikeDatabase {
  users: StoredUser[];
  sessions: StoredSession[];
  servers: StoredServer[];
  messages: StoredMessage[];
  dmThreads: StoredDmThread[];
  friendRequests: StoredFriendRequest[];
  shopItems: StoredShopItem[];
  quests: StoredQuest[];
  giveaways: StoredGiveaway[];
  inquiries: StoredContactInquiry[];
  squads: StoredSquad[];
  webhooks: StoredWebhook[];
  updatedAt: string;
}

type BotCategory = 'Moderation' | 'Music' | 'Leveling' | 'Fun & Games' | 'Utility' | 'Giveaways';

interface BotPermissionDef {
  key: string;
  label: string;
  description: string;
  locked?: boolean;
  defaultEnabled: boolean;
}

interface BotCommandDef {
  name: string;
  usage: string;
  description: string;
  adminOnly?: boolean;
}

interface BotCatalogEntry {
  id: string;
  name: string;
  category: BotCategory;
  description: string;
  color: string;
  prefix: string;
  permissions: BotPermissionDef[];
  commands: BotCommandDef[];
  defaultSettings: StoredBotConfig['settings'];
}

function getCategoryPermissions(category: BotCategory): BotPermissionDef[] {
  const base: BotPermissionDef[] = [
    { key: 'send_messages', label: 'Send Messages', description: 'Post replies and notices in text channels.', locked: true, defaultEnabled: true },
    { key: 'use_slash_commands', label: 'Use Slash Commands', description: 'Respond to /commands inside this server.', locked: true, defaultEnabled: true },
    { key: 'embed_links', label: 'Embed Rich Cards', description: 'Format alerts, leaderboards, and status cards.', defaultEnabled: true },
  ];
  switch (category) {
    case 'Moderation':
      return [
        ...base,
        { key: 'manage_messages', label: 'Manage Messages', description: 'Flag or block spam, links, and banned words.', locked: true, defaultEnabled: true },
        { key: 'timeout_members', label: 'Warn & Timeout Members', description: 'Issue warnings and enforce slowmode limits.', defaultEnabled: true },
        { key: 'view_audit_log', label: 'View Audit Log', description: 'Log moderation actions to your chosen channel.', defaultEnabled: true },
      ];
    case 'Music':
      return [
        ...base,
        { key: 'connect_voice', label: 'Connect to Voice', description: 'Join voice lounges to queue playlists.', locked: true, defaultEnabled: true },
        { key: 'speak_voice', label: 'Speak & Stream Audio', description: 'Broadcast music controls and DJ queue updates.', locked: true, defaultEnabled: true },
        { key: 'manage_queue', label: 'Manage Queue', description: 'Allow members to skip, pause, and reorder tracks.', defaultEnabled: true },
      ];
    case 'Leveling':
      return [
        ...base,
        { key: 'track_xp', label: 'Track Member XP', description: 'Automatically award XP when members chat.', locked: true, defaultEnabled: true },
        { key: 'manage_roles', label: 'Assign Level Roles', description: 'Celebrate level-ups and reward milestones.', defaultEnabled: true },
        { key: 'send_welcome', label: 'Welcome New Members', description: 'Post welcome cards when users join.', defaultEnabled: true },
      ];
    case 'Giveaways':
      return [
        ...base,
        { key: 'add_reactions', label: 'Add Entry Reactions', description: 'Attach entry icons to giveaway drops.', locked: true, defaultEnabled: true },
        { key: 'mention_everyone', label: 'Ping Announcements', description: 'Highlight live giveaway winners in chat.', defaultEnabled: true },
        { key: 'manage_events', label: 'Manage Giveaways', description: 'Start, reroll, and end timed giveaways.', defaultEnabled: true },
      ];
    case 'Fun & Games':
      return [
        ...base,
        { key: 'add_reactions', label: 'Add Reactions', description: 'React to polls, trivia, and game drops.', defaultEnabled: true },
        { key: 'economy_drops', label: 'Run Mini-Games', description: 'Enable rolls, coinflips, memes, and daily drops.', locked: true, defaultEnabled: true },
      ];
    case 'Utility':
    default:
      return [
        ...base,
        { key: 'manage_threads', label: 'Manage Tickets & Threads', description: 'Create organized support ticket notices.', locked: true, defaultEnabled: true },
        { key: 'read_history', label: 'Read Message History', description: 'Compute server stats, polls, and translations.', defaultEnabled: true },
      ];
  }
}

function getCategoryDefaultSettings(category: BotCategory): StoredBotConfig['settings'] {
  switch (category) {
    case 'Moderation':
      return {
        autoModEnabled: true,
        antiLinks: false,
        strictDelete: false,
        blockedWords: 'scam, phishing, free-nitro',
        slowmodeSeconds: 0,
      };
    case 'Leveling':
      return {
        welcomeMessage: 'Welcome {user} to {server}! Check the rules and say hi.',
        xpPerMessage: 15,
      };
    case 'Music':
      return {
        djVolume: 80,
        djOnly: false,
      };
    case 'Giveaways':
      return {
        giveawayDurationMins: 60,
        giveawayMaxEntrants: 250,
      };
    case 'Fun & Games':
      return {
        dailyBonus: 100,
        cooldownSeconds: 5,
      };
    case 'Utility':
    default:
      return {
        ticketPrefix: 'ticket-',
        ticketPanelText: 'Need help? Click or run /ticket to alert the server team.',
      };
  }
}

function getBotCommands(botId: string, category: BotCategory): BotCommandDef[] {
  const byCategory: Record<BotCategory, BotCommandDef[]> = {
    Moderation: [
      { name: 'warn', usage: '/warn @user reason', description: 'Log an official warning for a member.', adminOnly: true },
      { name: 'automod', usage: '/automod', description: 'Show current auto-mod rules and blocked words.' },
      { name: 'slowmode', usage: '/slowmode 10', description: 'Check or update slowmode interval.', adminOnly: true },
    ],
    Leveling: [
      { name: 'rank', usage: '/rank', description: 'View your current server level and XP.' },
      { name: 'welcome', usage: '/welcome', description: 'Preview the configured welcome card.' },
      { name: 'levels', usage: '/levels', description: 'Show top XP grinders in this server.' },
    ],
    Music: [
      { name: 'play', usage: '/play song name', description: 'Queue a track in the voice lounge.' },
      { name: 'queue', usage: '/queue', description: 'View current music queue & volume.' },
      { name: 'skip', usage: '/skip', description: 'Skip to the next track in queue.' },
    ],
    Giveaways: [
      { name: 'giveaway', usage: '/giveaway Prize Name', description: 'Post a quick giveaway card.', adminOnly: true },
      { name: 'rollwinner', usage: '/rollwinner', description: 'Pick a random member from this server.', adminOnly: true },
    ],
    'Fun & Games': [
      { name: 'roll', usage: '/roll 100', description: 'Roll a random number (default 1–100).' },
      { name: 'coinflip', usage: '/coinflip', description: 'Flip a coin for heads or tails.' },
      { name: 'meme', usage: '/meme', description: 'Drop a fresh gaming joke or meme line.' },
      { name: 'daily', usage: '/daily', description: 'Claim a fun bot streak message.' },
    ],
    Utility: [
      { name: 'stats', usage: '/stats', description: 'Show real member and message analytics.' },
      { name: 'ticket', usage: '/ticket issue', description: 'Open a support ticket message.' },
      { name: 'poll', usage: '/poll Question?', description: 'Post a community yes/no poll.' },
    ],
  };
  const base = byCategory[category] || [];
  if (botId === 'bot_strikeguard') {
    return [
      { name: 'guard', usage: '/guard', description: 'Check StrikeGuard shield & auto-mod status.' },
      ...base,
    ];
  }
  if (botId === 'bot_translator') {
    return [
      { name: 'translate', usage: '/translate hi hello', description: 'Quick translation helper card.' },
      ...base,
    ];
  }
  if (botId === 'bot_invitetracker') {
    return [
      { name: 'invites', usage: '/invites', description: 'Show your server invite link & member count.' },
      ...base,
    ];
  }
  if (botId === 'bot_sesh') {
    return [
      { name: 'event', usage: '/event Game Night 9PM', description: 'Post an RSVP game night card.' },
      ...base,
    ];
  }
  return base;
}

const RAW_BOT_LIST: Array<{
  id: string;
  name: string;
  category: BotCategory;
  description: string;
  color: string;
  prefix: string;
}> = [
  { id: 'bot_strikeguard', name: 'StrikeGuard', category: 'Moderation', description: 'Official Strike anti-spam, link filtering, and raid shield.', color: '#FF6A00', prefix: '/guard' },
  { id: 'bot_mee6', name: 'MEE6', category: 'Leveling', description: 'Welcome messages, XP leveling, rank cards, and auto-roles.', color: '#3B82F6', prefix: '!' },
  { id: 'bot_carl', name: 'Carl-bot', category: 'Moderation', description: 'Reaction roles, starboard, audit logs, and custom triggers.', color: '#10B981', prefix: '?' },
  { id: 'bot_dyno', name: 'Dyno', category: 'Moderation', description: 'Auto-moderation, slowmode, warns, and timed mutes.', color: '#2563EB', prefix: '?' },
  { id: 'bot_probot', name: 'ProBot', category: 'Leveling', description: 'Custom welcome banners, credits, leveling, and anti-raid.', color: '#6366F1', prefix: '#' },
  { id: 'bot_jockie', name: 'Jockie Music', category: 'Music', description: 'Voice lounge music queue and multi-room playback controls.', color: '#EC4899', prefix: 'm!' },
  { id: 'bot_fredboat', name: 'FredBoat', category: 'Music', description: 'High-quality playlists and queue management for voice channels.', color: '#F59E0B', prefix: ';;' },
  { id: 'bot_rythm', name: 'Rythm', category: 'Music', description: 'Seamless chill beats and DJ queues inside Strike voice lounges.', color: '#18181B', prefix: '!' },
  { id: 'bot_tickettool', name: 'Ticket Tool', category: 'Utility', description: 'Private support tickets and organized member help queues.', color: '#0EA5E9', prefix: '$' },
  { id: 'bot_giveawaybot', name: 'GiveawayBot', category: 'Giveaways', description: 'Automated timed giveaways with instant random winner picks.', color: '#EF4444', prefix: 'g!' },
  { id: 'bot_arcane', name: 'Arcane', category: 'Leveling', description: 'Voice and text XP leaderboards with automatic role rewards.', color: '#8B5CF6', prefix: '/' },
  { id: 'bot_tatsu', name: 'Tatsu', category: 'Leveling', description: 'Reputation points, customizable profile cards, and server quests.', color: '#14B8A6', prefix: 't!' },
  { id: 'bot_mudae', name: 'Mudae', category: 'Fun & Games', description: 'Collectible game and anime character rolls with server trading.', color: '#F43F5E', prefix: '$' },
  { id: 'bot_dankmemer', name: 'Dank Memer', category: 'Fun & Games', description: 'Memes, trivia battles, mini-games, and fun economy drops.', color: '#22C55E', prefix: 'pls' },
  { id: 'bot_owo', name: 'OwO', category: 'Fun & Games', description: 'Hunt pets, coinflip battles, daily streaks, and squad challenges.', color: '#A855F7', prefix: 'owo' },
  { id: 'bot_epicrpg', name: 'Epic RPG', category: 'Fun & Games', description: 'Text-based RPG adventures, boss raids, dungeons, and loot.', color: '#D97706', prefix: 'rpg' },
  { id: 'bot_koya', name: 'Koya', category: 'Utility', description: 'Multi-purpose welcome cards, moderation, and handy commands.', color: '#06B6D4', prefix: '^^' },
  { id: 'bot_sesh', name: 'Sesh', category: 'Utility', description: 'Game night scheduler, timezone reminders, and RSVP event cards.', color: '#EA580C', prefix: '/' },
  { id: 'bot_invitetracker', name: 'Invite Tracker', category: 'Utility', description: 'Track invite links, top recruiters, and new member joins.', color: '#0284C7', prefix: '/' },
  { id: 'bot_statbot', name: 'Statbot', category: 'Utility', description: 'Server analytics covering messages, voice time, and growth.', color: '#4F46E5', prefix: 's?' },
  { id: 'bot_yagpdb', name: 'YAGPDB', category: 'Moderation', description: 'Advanced auto-mod, Reddit/YouTube feeds, and custom scripts.', color: '#64748B', prefix: '-' },
  { id: 'bot_sapphire', name: 'Sapphire', category: 'Moderation', description: 'Verification gates, reaction menus, and clean server templates.', color: '#38BDF8', prefix: '/' },
  { id: 'bot_pollbot', name: 'PollBot', category: 'Utility', description: 'Quick yes/no and multi-choice community polls for any channel.', color: '#F97316', prefix: '/poll' },
  { id: 'bot_translator', name: 'Translator', category: 'Utility', description: 'Fast message translation helper for global squads.', color: '#059669', prefix: '/tr' },
];

const BOT_CATALOG: BotCatalogEntry[] = RAW_BOT_LIST.map((b) => ({
  ...b,
  permissions: getCategoryPermissions(b.category),
  commands: getBotCommands(b.id, b.category),
  defaultSettings: getCategoryDefaultSettings(b.category),
}));

function suggestBotChannel(server: StoredServer, botDef: BotCatalogEntry): string {
  const textChannels = server.channels.filter((c) => c.type === 'text');
  if (textChannels.length === 0) return '';
  const patterns: string[] =
    botDef.id === 'bot_tickettool'
      ? ['ticket', 'help', 'support']
      : botDef.id === 'bot_giveawaybot'
      ? ['giveaway', 'drop', 'event', 'prize']
      : botDef.id === 'bot_invitetracker'
      ? ['invite', 'welcome', 'log', 'join']
      : botDef.category === 'Leveling' || botDef.id === 'bot_koya'
      ? ['welcome', 'join', 'general', 'lobby']
      : botDef.category === 'Moderation'
      ? ['mod', 'log', 'rule', 'audit', 'staff']
      : botDef.category === 'Music'
      ? ['music', 'dj', 'song', 'lounge']
      : ['general', 'chat', 'bot'];

  for (const pat of patterns) {
    const hit = textChannels.find((c) => c.name.toLowerCase().includes(pat));
    if (hit) return hit.id;
  }
  return textChannels[0].id;
}

function buildDefaultBotConfig(botDef: BotCatalogEntry, server: StoredServer): StoredBotConfig {
  const suggestedChannel = suggestBotChannel(server, botDef);
  const permissions: Record<string, boolean> = {};
  for (const p of botDef.permissions) {
    permissions[p.key] = p.locked ? true : p.defaultEnabled;
  }
  return {
    enabled: true,
    logChannelId: suggestedChannel,
    prefix: botDef.prefix,
    commandAccess: 'everyone',
    permissions,
    settings: { ...botDef.defaultSettings },
    updatedAt: nowIso(),
  };
}

function getEffectiveBotConfig(server: StoredServer, botDef: BotCatalogEntry): StoredBotConfig {
  const existing = server.botConfigs?.[botDef.id];
  const base = buildDefaultBotConfig(botDef, server);
  if (!existing) return base;
  const mergedPerms: Record<string, boolean> = { ...base.permissions, ...(existing.permissions || {}) };
  for (const p of botDef.permissions) {
    if (p.locked) mergedPerms[p.key] = true;
  }
  return {
    ...base,
    ...existing,
    permissions: mergedPerms,
    settings: { ...base.settings, ...(existing.settings || {}) },
  };
}

function nowIso(): string {
  return new Date().toISOString();
}

function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
}

function makeInviteCode(): string {
  return `STR-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function safeTimingEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function sanitizeImageUrl(input: unknown, fallback = ''): string {
  if (typeof input !== 'string') return fallback;
  const trimmed = input.trim();
  if (!trimmed) return '';
  if (trimmed.length > 450_000) return fallback;
  if (trimmed.startsWith('/src/assets/images/')) return trimmed;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return fallback;
  }
  return fallback;
}

function sanitizeText(input: unknown, maxLen: number): string {
  if (typeof input !== 'string') return '';
  return input.trim().slice(0, maxLen);
}

function createInitialShopItems(): StoredShopItem[] {
  const createdAt = nowIso();
  return [
    {
      id: 'item_frame_solar',
      name: 'Solar Flare Ring',
      description: 'Crisp electric orange ring with sharp rim glow around your avatar.',
      category: 'frame',
      priceSparks: 350,
      rarity: 'rare',
      visualKey: 'solar_flare',
      createdAt,
    },
    {
      id: 'item_frame_obsidian',
      name: 'Obsidian Shard Frame',
      description: 'Angular dark steel border accented with molten orange corner notches.',
      category: 'frame',
      priceSparks: 480,
      rarity: 'epic',
      visualKey: 'obsidian_shard',
      createdAt,
    },
    {
      id: 'item_frame_ember',
      name: 'Ember Halo',
      description: 'Dual-ring orange and pure white perimeter designed for top strikers.',
      category: 'frame',
      priceSparks: 650,
      rarity: 'epic',
      visualKey: 'ember_halo',
      createdAt,
    },
    {
      id: 'item_frame_whiteout',
      name: 'Whiteout Prism',
      description: 'High-contrast platinum white frame exclusive to legendary profiles.',
      category: 'frame',
      priceSparks: 900,
      rarity: 'legendary',
      visualKey: 'whiteout_prism',
      createdAt,
    },
    {
      id: 'item_banner_magma',
      name: 'Magma Horizon',
      description: 'Volcanic basalt terrain sliced by glowing orange fissure light.',
      category: 'banner',
      priceSparks: 500,
      rarity: 'epic',
      visualKey: 'magma_horizon',
      imageUrl: BANNER_MAGMA,
      createdAt,
    },
    {
      id: 'item_banner_prism',
      name: 'Prism Velocity',
      description: 'Sharp white, jet black, and electric orange refraction planes.',
      category: 'banner',
      priceSparks: 550,
      rarity: 'epic',
      visualKey: 'prism_velocity',
      imageUrl: BANNER_PRISM,
      createdAt,
    },
    {
      id: 'item_banner_carbon',
      name: 'Carbon Grid',
      description: 'Precision matte-black architectural grid with warm orange horizon fade.',
      category: 'banner',
      priceSparks: 300,
      rarity: 'common',
      visualKey: 'carbon_grid',
      createdAt,
    },
    {
      id: 'item_banner_eclipse',
      name: 'Amber Eclipse',
      description: 'Solar corona glow rising behind an obsidian monolith.',
      category: 'banner',
      priceSparks: 420,
      rarity: 'rare',
      visualKey: 'amber_eclipse',
      createdAt,
    },
    {
      id: 'item_name_ignite',
      name: 'Ignite Orange',
      description: 'Display your name in signature high-contrast Strike orange.',
      category: 'name_effect',
      priceSparks: 250,
      rarity: 'common',
      visualKey: 'ignite_orange',
      createdAt,
    },
    {
      id: 'item_name_platinum',
      name: 'Pure Platinum',
      description: 'Clean razor-bright silver-white display nameplate.',
      category: 'name_effect',
      priceSparks: 300,
      rarity: 'rare',
      visualKey: 'pure_platinum',
      createdAt,
    },
    {
      id: 'item_name_molten',
      name: 'Molten Gradient',
      description: 'Sweeping amber-to-white gradient text for your messages and profile.',
      category: 'name_effect',
      priceSparks: 600,
      rarity: 'epic',
      visualKey: 'molten_gradient',
      createdAt,
    },
    {
      id: 'item_badge_dayone',
      name: 'Day One Striker',
      description: 'Profile title recognizing early members of Strike.',
      category: 'badge',
      priceSparks: 200,
      rarity: 'common',
      visualKey: 'Day One',
      createdAt,
    },
    {
      id: 'item_badge_voltage',
      name: 'High Voltage',
      description: 'Compact orange profile title shown beside your username.',
      category: 'badge',
      priceSparks: 400,
      rarity: 'rare',
      visualKey: 'Voltage',
      createdAt,
    },
    {
      id: 'item_badge_apex',
      name: 'Apex Operator',
      description: 'Elite black-and-orange title for Strike veterans.',
      category: 'badge',
      priceSparks: 850,
      rarity: 'legendary',
      visualKey: 'Apex',
      createdAt,
    },
    {
      id: 'item_boost_pack',
      name: 'Server Boost Token',
      description: 'Adds 1 permanent boost to any Strike server you pick.',
      category: 'boost',
      priceSparks: 600,
      rarity: 'rare',
      visualKey: 'boost_token',
      createdAt,
    },
  ];
}

function createInitialQuests(): StoredQuest[] {
  const createdAt = nowIso();
  return [
    {
      id: 'quest_daily_checkin',
      title: 'Daily Check-In',
      description: 'Show up on Strike today and claim your starter Sparks bonus.',
      rewardSparks: 120,
      actionType: 'daily_checkin',
      targetCount: 1,
      active: true,
      createdAt,
    },
    {
      id: 'quest_first_message',
      title: 'First Strike Message',
      description: 'Send your first message in any server channel or direct message.',
      rewardSparks: 150,
      actionType: 'send_message',
      targetCount: 1,
      active: true,
      createdAt,
    },
    {
      id: 'quest_profile_setup',
      title: 'Customize Your ID',
      description: 'Save your bio, pronouns, banner, or avatar in User Settings.',
      rewardSparks: 180,
      actionType: 'update_profile',
      targetCount: 1,
      active: true,
      createdAt,
    },
    {
      id: 'quest_add_friend',
      title: 'Build Your Squad',
      description: 'Send a friend request using a Strike ID or Gmail.',
      rewardSparks: 220,
      actionType: 'add_friend',
      targetCount: 1,
      active: true,
      createdAt,
    },
    {
      id: 'quest_join_server',
      title: 'Launch a Server',
      description: 'Create a new server or join a friend’s server with an invite code.',
      rewardSparks: 250,
      actionType: 'join_server',
      targetCount: 2,
      active: true,
      createdAt,
    },
    {
      id: 'quest_play_valorant_15',
      title: 'Play Valorant for 15 Minutes',
      description: 'Start playing Valorant on your device — Strike tracks your live timer and unlocks the reward at 15:00.',
      rewardSparks: 350,
      actionType: 'play_game',
      targetCount: 15,
      targetGame: 'Valorant',
      active: true,
      createdAt,
    },
  ];
}

function createInitialGiveaways(): StoredGiveaway[] {
  const createdAt = nowIso();
  const nextWeek = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const threeDays = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();
  return [
    {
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
      createdAt,
    },
    {
      id: 'giveaway_player_pass',
      title: 'Founders Flare Membership',
      description: 'One lucky entrant unlocks Strike Flare membership perks and 2 Server Boosts.',
      prizeType: 'player',
      prizeAmount: 1,
      prizeItemId: null,
      endsAt: nextWeek,
      entrantIds: [],
      winnerId: null,
      winnerName: null,
      status: 'active',
      createdAt,
    },
  ];
}

function createOfficialServer(): StoredServer {
  const createdAt = nowIso();
  return {
    id: 'srv_strike_hq',
    name: 'StrikeChat HQ',
    description: 'Official Strike community server for announcements, squad chat, showcase clips, and giveaways.',
    icon: 'S',
    iconColor: '#FF6A00',
    banner: BANNER_PRISM,
    ownerId: 'system',
    inviteCode: 'STRIKEHQ',
    boostCount: 3,
    memberIds: [],
    isOfficial: true,
    createdAt,
    channels: [
      {
        id: 'ch_hq_welcome',
        serverId: 'srv_strike_hq',
        name: 'welcome',
        topic: 'Start here — how Strike servers, Sparks, Quests, Flare, and saved data work.',
        type: 'text',
        createdAt,
      },
      {
        id: 'ch_hq_general',
        serverId: 'srv_strike_hq',
        name: 'general',
        topic: 'Main hangout for chat, emojis, and GIFs.',
        type: 'text',
        createdAt,
      },
      {
        id: 'ch_hq_showcase',
        serverId: 'srv_strike_hq',
        name: 'clips-and-media',
        topic: 'Share highlights, setups, and custom Strike profiles.',
        type: 'text',
        createdAt,
      },
      {
        id: 'ch_hq_giveaways',
        serverId: 'srv_strike_hq',
        name: 'giveaways',
        topic: 'Active Spark drops and Flare giveaways hosted by the Owner.',
        type: 'text',
        createdAt,
      },
      {
        id: 'ch_hq_voice',
        serverId: 'srv_strike_hq',
        name: 'Strike Lounge',
        topic: 'Drop-in voice lobby for your squad.',
        type: 'voice',
        createdAt,
      },
    ],
  };
}

function createSeedDatabase(): StrikeDatabase {
  const createdAt = nowIso();
  return {
    users: [],
    sessions: [],
    servers: [createOfficialServer()],
    messages: [
      {
        id: 'msg_welcome_01',
        targetType: 'channel',
        targetId: 'ch_hq_welcome',
        authorId: 'system',
        content:
          'Welcome to StrikeChat — built in orange, white, and black for your squad. Everything you create here (accounts, profiles, friends, DMs, servers, Sparks, quests, shop items, and giveaways) saves straight to persistent storage within seconds.\n\nQuick start:\n1. Open User Settings (gear icon at bottom-left) to manage your Account, Avatar, Banner, Bio, and Pronouns.\n2. Right-click any server icon to Invite Friends, Boost Server, or open Server Settings.\n3. Visit the Shop to spend Sparks on animated avatar frames, banners, name effects, and titles.\n4. Check Quests & Giveaways to earn Sparks and enter live drops.\n5. Explore Flare Basic (₹199/mo) and Flare (₹499/mo) — Coming Soon.',
        gifId: null,
        reactions: [
          { emoji: '⚡', userIds: ['system'] },
          { emoji: '🔥', userIds: ['system'] },
        ],
        createdAt,
      },
    ],
    dmThreads: [],
    friendRequests: [],
    shopItems: createInitialShopItems(),
    quests: createInitialQuests(),
    giveaways: createInitialGiveaways(),
    inquiries: [],
    squads: [
      {
        id: 'sq_seed_val',
        serverId: 'srv_strike_hq',
        voiceChannelId: 'ch_hq_voice',
        creatorId: 'system',
        game: 'Valorant',
        rank: 'Silver–Gold',
        region: 'India',
        maxSize: 5,
        memberIds: ['system'],
        note: 'Chill comp queue — mic on, friendly comms.',
        status: 'open',
        createdAt,
      },
      {
        id: 'sq_seed_bgmi',
        serverId: 'srv_strike_hq',
        voiceChannelId: 'ch_hq_voice',
        creatorId: 'system',
        game: 'BGMI',
        rank: 'Any Rank',
        region: 'India',
        maxSize: 4,
        memberIds: ['system'],
        note: 'Erangel classics & hot drops tonight.',
        status: 'open',
        createdAt,
      },
    ],
    webhooks: [],
    updatedAt: createdAt,
  };
}

function defaultPreferences(): StoredUserPreferences {
  return {
    dmFromServerMembers: true,
    filterMessageRequests: true,
    allowFriendRequests: true,
    desktopNotifications: true,
    soundEffects: true,
    showActivityStatus: true,
    analyticsOptOut: false,
  };
}

function parseDeviceLabel(userAgent: string | undefined): string {
  if (!userAgent) return 'Web Browser';
  const ua = userAgent;
  let browser = 'Browser';
  if (/Edg\//.test(ua)) browser = 'Edge';
  else if (/Chrome\//.test(ua)) browser = 'Chrome';
  else if (/Firefox\//.test(ua)) browser = 'Firefox';
  else if (/Safari\//.test(ua) && !/Chrome\//.test(ua)) browser = 'Safari';
  let os = 'Device';
  if (/Windows/.test(ua)) os = 'Windows';
  else if (/Mac OS X|Macintosh/.test(ua)) os = 'macOS';
  else if (/Android/.test(ua)) os = 'Android';
  else if (/iPhone|iPad|iOS/.test(ua)) os = 'iOS';
  else if (/Linux/.test(ua)) os = 'Linux';
  return `${browser} on ${os}`;
}

function normalizeLoadedDatabase(parsed: Partial<StrikeDatabase>): StrikeDatabase {
  const seed = createSeedDatabase();
  const users: StoredUser[] = Array.isArray(parsed.users)
    ? parsed.users.map((u) => ({
        ...u,
        phone: typeof u.phone === 'string' ? u.phone : '',
        preferences: { ...defaultPreferences(), ...(u.preferences || {}) },
        inventory: Array.isArray(u.inventory) ? u.inventory : [],
        claimedQuests: u.claimedQuests && typeof u.claimedQuests === 'object' ? u.claimedQuests : {},
        gamePlaySeconds: u.gamePlaySeconds && typeof u.gamePlaySeconds === 'object' ? u.gamePlaySeconds : {},
        stats: {
          messagesSent: u.stats?.messagesSent ?? 0,
          friendsAdded: u.stats?.friendsAdded ?? 0,
          serversJoined: u.stats?.serversJoined ?? 1,
          profileUpdated: Boolean(u.stats?.profileUpdated),
        },
      }))
    : [];
  const sessions: StoredSession[] = Array.isArray(parsed.sessions)
    ? parsed.sessions.map((s) => ({
        ...s,
        id: s.id || makeId('ses'),
        deviceLabel: s.deviceLabel || 'Web Browser',
        lastActiveAt: s.lastActiveAt || s.createdAt || nowIso(),
        expiresAt: typeof s.expiresAt === 'number' ? s.expiresAt : Date.now() + SESSION_TTL_MS,
      }))
    : [];
  return {
    users,
    sessions,
    servers: Array.isArray(parsed.servers) && parsed.servers.length > 0
      ? parsed.servers.map((s) => ({
          ...s,
          rules: Array.isArray(s.rules) ? s.rules : [],
          bots: Array.isArray(s.bots) ? s.bots : [],
          botConfigs: s.botConfigs && typeof s.botConfigs === 'object' ? s.botConfigs : {},
          botStats: s.botStats && typeof s.botStats === 'object' ? s.botStats : {},
        }))
      : seed.servers,
    messages: Array.isArray(parsed.messages) ? parsed.messages : seed.messages,
    dmThreads: Array.isArray(parsed.dmThreads) ? parsed.dmThreads : [],
    friendRequests: Array.isArray(parsed.friendRequests) ? parsed.friendRequests : [],
    shopItems: Array.isArray(parsed.shopItems) && parsed.shopItems.length > 0 ? parsed.shopItems : seed.shopItems,
    quests: (() => {
      const list = Array.isArray(parsed.quests) ? parsed.quests : seed.quests;
      if (!list.some((q) => q.actionType === 'play_game')) {
        const starterGameQuest = seed.quests.find((q) => q.actionType === 'play_game');
        if (starterGameQuest) return [...list, starterGameQuest];
      }
      return list;
    })(),
    giveaways: Array.isArray(parsed.giveaways) ? parsed.giveaways : seed.giveaways,
    inquiries: Array.isArray(parsed.inquiries) ? parsed.inquiries : [],
    squads: Array.isArray(parsed.squads) ? parsed.squads : seed.squads,
    webhooks: Array.isArray(parsed.webhooks) ? parsed.webhooks : [],
    updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : nowIso(),
  };
}

function loadDatabase(): StrikeDatabase {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tryRead = (filePath: string): StrikeDatabase | null => {
    if (!fs.existsSync(filePath)) return null;
    try {
      const raw = fs.readFileSync(filePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<StrikeDatabase>;
      if (!parsed || typeof parsed !== 'object') return null;
      return normalizeLoadedDatabase(parsed);
    } catch {
      return null;
    }
  };
  const primary = tryRead(DB_FILE);
  if (primary) return primary;
  const backup = tryRead(DB_BACKUP_FILE);
  if (backup) {
    fs.writeFileSync(DB_FILE, JSON.stringify(backup, null, 2), 'utf8');
    return backup;
  }
  const seed = createSeedDatabase();
  fs.writeFileSync(DB_FILE, JSON.stringify(seed, null, 2), 'utf8');
  return seed;
}

const db: StrikeDatabase = loadDatabase();

function persistDb(): void {
  db.updatedAt = nowIso();
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const serialized = JSON.stringify(db, null, 2);
  if (fs.existsSync(DB_FILE)) {
    try {
      fs.copyFileSync(DB_FILE, DB_BACKUP_FILE);
    } catch {
      // Ignore backup copy failure so primary write still completes
    }
  }
  fs.writeFileSync(DB_TMP_FILE, serialized, 'utf8');
  fs.renameSync(DB_TMP_FILE, DB_FILE);
}

// Track live WebSocket connections and voice lobby presence in memory
const userSockets = new Map<string, Set<WebSocket>>();
const voicePresence = new Map<string, Set<string>>();

function getOnlineUserIds(): Set<string> {
  const online = new Set<string>();
  for (const [uid, sockets] of userSockets.entries()) {
    if (sockets.size > 0) online.add(uid);
  }
  return online;
}

function getVoicePresenceObject(): Record<string, string[]> {
  const result: Record<string, string[]> = {};
  for (const [channelId, uids] of voicePresence.entries()) {
    result[channelId] = Array.from(uids);
  }
  return result;
}

function toPublicUser(user: StoredUser, includeEmail = false): Record<string, unknown> {
  const online = userSockets.has(user.id) && (userSockets.get(user.id)?.size ?? 0) > 0;
  const payload: Record<string, unknown> = {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    avatar: user.avatar,
    banner: user.banner,
    bio: user.bio,
    pronouns: user.pronouns,
    customStatus: user.customStatus,
    currentActivity: user.currentActivity || null,
    status: user.status,
    isOnline: online && user.status !== 'invisible',
    isOwner: user.isOwner,
    isPlayer: user.isPlayer,
    playerSince: user.playerSince,
    sparks: user.sparks,
    boostTokens: user.boostTokens,
    inventory: user.inventory,
    equippedFrame: user.equippedFrame,
    equippedBannerItem: user.equippedBannerItem,
    equippedNameEffect: user.equippedNameEffect,
    equippedBadge: user.equippedBadge,
    claimedQuests: includeEmail ? user.claimedQuests : {},
    ...(includeEmail ? { gamePlaySeconds: user.gamePlaySeconds || {} } : {}),
    createdAt: user.createdAt,
    stats: user.stats,
  };
  if (includeEmail) {
    payload.email = user.email;
    payload.phone = user.phone || '';
    payload.preferences = { ...defaultPreferences(), ...(user.preferences || {}) };
  }
  return payload;
}

function broadcastEvent(type: string, data: unknown, targetUserIds?: string[]): void {
  const message = JSON.stringify({ type, data, ts: nowIso() });
  if (targetUserIds) {
    for (const uid of targetUserIds) {
      const sockets = userSockets.get(uid);
      if (!sockets) continue;
      for (const ws of sockets) {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(message);
        }
      }
    }
    return;
  }
  for (const sockets of userSockets.values()) {
    for (const ws of sockets) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(message);
      }
    }
  }
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    try {
      result[key] = decodeURIComponent(value);
    } catch {
      result[key] = value;
    }
  }
  return result;
}

function isSecureRequest(req: express.Request): boolean {
  if (req.secure) return true;
  const proto = req.headers['x-forwarded-proto'];
  if (typeof proto === 'string' && proto.split(',')[0].trim() === 'https') return true;
  return false;
}

function setSessionCookie(req: express.Request, res: express.Response, token: string): void {
  const maxAge = Math.floor(SESSION_TTL_MS / 1000);
  const secure = isSecureRequest(req);
  if (secure) {
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=None; Partitioned`
    );
  } else {
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax`
    );
  }
}

function clearSessionCookie(req: express.Request, res: express.Response): void {
  const secure = isSecureRequest(req);
  if (secure) {
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`
    );
  } else {
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`
    );
  }
}

function extractToken(req: express.Request): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim() || null;
  }
  const cookies = parseCookies(req.headers.cookie);
  return cookies[SESSION_COOKIE_NAME] || null;
}

function getSessionAndUserFromToken(token: string | null): { user: StoredUser; session: StoredSession } | null {
  if (!token) return null;
  const tokenHash = hashToken(token);
  const session = db.sessions.find((s) => s.tokenHash === tokenHash && s.expiresAt > Date.now());
  if (!session) return null;
  const user = db.users.find((u) => u.id === session.userId);
  if (!user) return null;
  return { user, session };
}

function getUserFromToken(token: string | null): StoredUser | null {
  return getSessionAndUserFromToken(token)?.user ?? null;
}

function createSession(userId: string, deviceLabel = 'Web Browser'): string {
  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(token);
  const createdAt = nowIso();
  db.sessions = db.sessions.filter((s) => s.expiresAt > Date.now());
  db.sessions.push({
    id: makeId('ses'),
    tokenHash,
    userId,
    deviceLabel,
    expiresAt: Date.now() + SESSION_TTL_MS,
    createdAt,
    lastActiveAt: createdAt,
  });
  persistDb();
  return token;
}

function refreshSessionIfNeeded(req: express.Request, res: express.Response, token: string, session: StoredSession): void {
  const now = Date.now();
  const nextExpiry = now + SESSION_TTL_MS;
  const lastActiveMs = session.lastActiveAt ? Date.parse(session.lastActiveAt) : 0;
  // Refresh server-side expiry & lastActiveAt when > 1 hour since last touch so sessions stay alive across years
  if (nextExpiry - session.expiresAt > 60 * 60 * 1000 || now - lastActiveMs > 60 * 60 * 1000) {
    session.expiresAt = nextExpiry;
    session.lastActiveAt = nowIso();
    const label = parseDeviceLabel(req.headers['user-agent']);
    if (!session.deviceLabel || session.deviceLabel === 'Web Browser') {
      session.deviceLabel = label;
    }
    persistDb();
  }
  setSessionCookie(req, res, token);
}

function userCanAccessTarget(userId: string, targetType: 'channel' | 'dm', targetId: string): { allowed: boolean; recipients: string[] } {
  if (targetType === 'channel') {
    const server = db.servers.find((s) => s.channels.some((c) => c.id === targetId));
    if (!server) return { allowed: false, recipients: [] };
    if (!server.memberIds.includes(userId)) return { allowed: false, recipients: [] };
    return { allowed: true, recipients: server.memberIds };
  }
  const thread = db.dmThreads.find((t) => t.id === targetId);
  if (!thread || !thread.participantIds.includes(userId)) {
    return { allowed: false, recipients: [] };
  }
  return { allowed: true, recipients: thread.participantIds };
}

function getSystemUserPayload(): Record<string, unknown> {
  return {
    id: 'system',
    username: 'strike',
    displayName: 'Strike Guide',
    avatar: DEFAULT_AVATAR_STRIKER,
    banner: BANNER_PRISM,
    bio: 'Official Strike onboarding guide and announcement account.',
    pronouns: 'they/them',
    customStatus: 'Welcome to Strike',
    status: 'online',
    isOnline: true,
    isOwner: true,
    isPlayer: true,
    sparks: 0,
    boostTokens: 0,
    inventory: [],
    equippedFrame: 'item_frame_solar',
    equippedBannerItem: 'item_banner_prism',
    equippedNameEffect: 'item_name_ignite',
    equippedBadge: 'item_badge_apex',
    claimedQuests: {},
    createdAt: nowIso(),
    stats: {
      messagesSent: 1,
      friendsAdded: 0,
      serversJoined: 1,
      profileUpdated: true,
    },
  };
}

function buildBootstrapForUser(user: StoredUser) {
  const userServers = db.servers.filter((s) => s.memberIds.includes(user.id));
  const userDmThreads = db.dmThreads.filter((t) => t.participantIds.includes(user.id));
  const userFriendRequests = db.friendRequests.filter(
    (fr) => fr.fromUserId === user.id || fr.toUserId === user.id
  );
  const publicUsers = [
    getSystemUserPayload(),
    ...db.users.map((u) => toPublicUser(u, u.id === user.id || user.isOwner)),
  ];
  return {
    user: toPublicUser(user, true),
    users: publicUsers,
    servers: userServers,
    dmThreads: userDmThreads,
    friendRequests: userFriendRequests,
    shopItems: db.shopItems,
    quests: db.quests,
    giveaways: db.giveaways,
    voicePresence: getVoicePresenceObject(),
    ownerPasscodeConfigured: Boolean(process.env.STRIKE_OWNER_PASSCODE?.trim()),
    lastSavedAt: db.updatedAt,
  };
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);

  // Ultra-fast health probe used by wake-up recovery splash & uptime monitors
  app.get('/api/health', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ ok: true, uptime: Math.round(process.uptime()) });
  });

  app.use(express.json({ limit: '4mb' }));

  // CSRF / Origin safeguard on cookie-authenticated mutations
  app.use('/api', (req, res, next) => {
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
      const origin = req.headers.origin;
      const host = req.headers['x-forwarded-host'] || req.headers.host;
      const customHeader = req.headers['x-requested-with'];
      if (origin && host) {
        try {
          const originHost = new URL(origin).host;
          const expectedHost = String(host).split(',')[0].trim();
          if (originHost !== expectedHost && customHeader !== 'Strike') {
            res.status(403).json({ error: 'Cross-origin request blocked.' });
            return;
          }
        } catch {
          res.status(403).json({ error: 'Invalid request origin.' });
          return;
        }
      }
    }
    next();
  });

  const requireAuth = (req: express.Request, res: express.Response): StoredUser | null => {
    const user = getUserFromToken(extractToken(req));
    if (!user) {
      res.status(401).json({ error: 'Please sign in to Strike first.' });
      return null;
    }
    return user;
  };

  const requireOwner = (req: express.Request, res: express.Response): StoredUser | null => {
    const user = requireAuth(req, res);
    if (!user) return null;
    if (!user.isOwner) {
      res.status(403).json({ error: 'Owner permissions required.' });
      return null;
    }
    return user;
  };

  // --- Auth Routes ---
  app.post('/api/auth/signup', (req, res) => {
    const email = sanitizeText(req.body?.email, 160).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const displayName = sanitizeText(req.body?.displayName, 48);
    const rawUsername = sanitizeText(req.body?.username, 32)
      .toLowerCase()
      .replace(/[^a-z0-9._-]/g, '');

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Please enter a valid Gmail or email address.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    if (db.users.some((u) => u.email === email)) {
      res.status(409).json({ error: 'An account with this email already exists. Try signing in.' });
      return;
    }

    const baseUsername = rawUsername || email.split('@')[0].replace(/[^a-z0-9._-]/g, '') || 'striker';
    let username = baseUsername.slice(0, 24);
    let suffix = 1;
    while (db.users.some((u) => u.username === username)) {
      username = `${baseUsername.slice(0, 20)}${suffix++}`;
    }

    const configuredOwnerEmail = (process.env.STRIKE_OWNER_EMAIL || 'tanishqsangwan970@gmail.com')
      .trim()
      .toLowerCase();
    const shouldBeOwner = email === configuredOwnerEmail || db.users.length === 0;

    const createdAt = nowIso();
    const newUser: StoredUser = {
      id: makeId('usr'),
      email,
      username,
      displayName: displayName || username,
      passwordHash: hashPassword(password),
      avatar: db.users.length % 2 === 0 ? DEFAULT_AVATAR_STRIKER : DEFAULT_AVATAR_APEX,
      banner: '',
      bio: 'New on StrikeChat.',
      pronouns: '',
      customStatus: '',
      status: 'online',
      isOwner: shouldBeOwner,
      isPlayer: false,
      sparks: shouldBeOwner ? 2500 : 600,
      boostTokens: shouldBeOwner ? 2 : 0,
      inventory: [],
      equippedFrame: null,
      equippedBannerItem: null,
      equippedNameEffect: null,
      equippedBadge: null,
      claimedQuests: {},
      createdAt,
      stats: {
        messagesSent: 0,
        friendsAdded: 0,
        serversJoined: 1,
        profileUpdated: false,
      },
    };

    db.users.push(newUser);
    const official = db.servers.find((s) => s.id === 'srv_strike_hq');
    if (official && !official.memberIds.includes(newUser.id)) {
      official.memberIds.push(newUser.id);
    }

    const token = createSession(newUser.id, parseDeviceLabel(req.headers['user-agent']));
    setSessionCookie(req, res, token);
    persistDb();

    broadcastEvent('user:updated', toPublicUser(newUser, false));
    res.status(201).json(buildBootstrapForUser(newUser));
  });

  app.post('/api/auth/login', (req, res) => {
    const email = sanitizeText(req.body?.email, 160).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    const user = db.users.find((u) => u.email === email);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const token = createSession(user.id, parseDeviceLabel(req.headers['user-agent']));
    setSessionCookie(req, res, token);
    res.json(buildBootstrapForUser(user));
  });

  app.post('/api/auth/logout', (req, res) => {
    const token = extractToken(req);
    if (token) {
      const tokenHash = hashToken(token);
      db.sessions = db.sessions.filter((s) => s.tokenHash !== tokenHash);
      persistDb();
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.get('/api/bootstrap', (req, res) => {
    const token = extractToken(req);
    const match = getSessionAndUserFromToken(token);
    if (!match || !token) {
      res.status(401).json({ error: 'Please sign in to Strike first.' });
      return;
    }
    // Sliding-refresh cookie & session expiry on every app load so users remain logged in across updates & years
    refreshSessionIfNeeded(req, res, token, match.session);
    res.json(buildBootstrapForUser(match.user));
  });

  // --- Profile & User Settings ---
  app.patch('/api/me/profile', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;

    const displayName = sanitizeText(req.body?.displayName, 48);
    const bio = sanitizeText(req.body?.bio, 260);
    const pronouns = sanitizeText(req.body?.pronouns, 32);
    const customStatus = sanitizeText(req.body?.customStatus, 60);
    const status = req.body?.status;

    if (displayName) user.displayName = displayName;
    if (typeof req.body?.bio === 'string') user.bio = bio;
    if (typeof req.body?.pronouns === 'string') user.pronouns = pronouns;
    if (typeof req.body?.customStatus === 'string') user.customStatus = customStatus;
    if (['online', 'idle', 'dnd', 'invisible'].includes(status)) {
      user.status = status;
    }
    if (typeof req.body?.avatar === 'string') {
      user.avatar = sanitizeImageUrl(req.body.avatar, user.avatar);
    }
    if (typeof req.body?.banner === 'string') {
      user.banner = req.body.banner.trim() === '' ? '' : sanitizeImageUrl(req.body.banner, user.banner);
    }
    if (typeof req.body?.username === 'string') {
      const desired = sanitizeText(req.body.username, 24).toLowerCase().replace(/[^a-z0-9._-]/g, '');
      if (desired.length >= 2 && desired !== user.username) {
        const exists = db.users.some((u) => u.id !== user.id && u.username === desired);
        if (exists) {
          res.status(409).json({ error: 'That Strike ID is already taken.' });
          return;
        }
        user.username = desired;
      }
    }

    user.stats.profileUpdated = true;
    persistDb();

    broadcastEvent('user:updated', toPublicUser(user, false));
    res.json({ user: toPublicUser(user, true), lastSavedAt: db.updatedAt });
  });

  app.patch('/api/me/account', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;

    if (typeof req.body?.username === 'string') {
      const desired = sanitizeText(req.body.username, 24).toLowerCase().replace(/[^a-z0-9._-]/g, '');
      if (desired.length < 2) {
        res.status(400).json({ error: 'Username must be at least 2 characters.' });
        return;
      }
      if (desired !== user.username) {
        const exists = db.users.some((u) => u.id !== user.id && u.username === desired);
        if (exists) {
          res.status(409).json({ error: 'That Strike ID is already taken.' });
          return;
        }
        user.username = desired;
      }
    }

    if (typeof req.body?.email === 'string') {
      const nextEmail = sanitizeText(req.body.email, 160).toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }
      if (nextEmail !== user.email) {
        const exists = db.users.some((u) => u.id !== user.id && u.email === nextEmail);
        if (exists) {
          res.status(409).json({ error: 'That email is already registered to another account.' });
          return;
        }
        user.email = nextEmail;
      }
    }

    if (typeof req.body?.phone === 'string') {
      const rawPhone = req.body.phone.trim();
      if (rawPhone === '') {
        user.phone = '';
      } else {
        const cleaned = rawPhone.replace(/[^\d+\-() ]/g, '').slice(0, 24);
        const digitCount = cleaned.replace(/\D/g, '').length;
        if (digitCount < 7 || digitCount > 15) {
          res.status(400).json({ error: 'Please enter a valid phone number.' });
          return;
        }
        user.phone = cleaned;
      }
    }

    if (req.body?.preferences && typeof req.body.preferences === 'object') {
      const current = { ...defaultPreferences(), ...(user.preferences || {}) };
      const incoming = req.body.preferences as Partial<StoredUserPreferences>;
      for (const key of Object.keys(current) as Array<keyof StoredUserPreferences>) {
        if (typeof incoming[key] === 'boolean') {
          current[key] = incoming[key] as boolean;
        }
      }
      user.preferences = current;
    }

    persistDb();
    broadcastEvent('user:updated', toPublicUser(user, false));
    res.json({ user: toPublicUser(user, true), lastSavedAt: db.updatedAt });
  });

  app.post('/api/me/password', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;
    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    if (!verifyPassword(currentPassword, user.passwordHash)) {
      res.status(400).json({ error: 'Current password is incorrect.' });
      return;
    }
    if (newPassword.length < 6) {
      res.status(400).json({ error: 'New password must be at least 6 characters.' });
      return;
    }
    user.passwordHash = hashPassword(newPassword);
    persistDb();
    res.json({ ok: true, lastSavedAt: db.updatedAt });
  });

  app.get('/api/me/sessions', (req, res) => {
    const token = extractToken(req);
    const match = getSessionAndUserFromToken(token);
    if (!match || !token) {
      res.status(401).json({ error: 'Please sign in to Strike first.' });
      return;
    }
    const currentHash = hashToken(token);
    const sessions = db.sessions
      .filter((s) => s.userId === match.user.id && s.expiresAt > Date.now())
      .map((s) => ({
        id: s.id || s.tokenHash.slice(0, 12),
        deviceLabel: s.deviceLabel || 'Web Browser',
        createdAt: s.createdAt,
        lastActiveAt: s.lastActiveAt || s.createdAt,
        isCurrent: s.tokenHash === currentHash,
      }))
      .sort((a, b) => Number(b.isCurrent) - Number(a.isCurrent) || b.lastActiveAt.localeCompare(a.lastActiveAt));
    res.json({ sessions });
  });

  app.delete('/api/me/sessions/others', (req, res) => {
    const token = extractToken(req);
    const match = getSessionAndUserFromToken(token);
    if (!match || !token) {
      res.status(401).json({ error: 'Please sign in to Strike first.' });
      return;
    }
    const currentHash = hashToken(token);
    db.sessions = db.sessions.filter(
      (s) => s.userId !== match.user.id || s.tokenHash === currentHash
    );
    persistDb();
    const remaining = db.sessions
      .filter((s) => s.userId === match.user.id && s.expiresAt > Date.now())
      .map((s) => ({
        id: s.id || s.tokenHash.slice(0, 12),
        deviceLabel: s.deviceLabel || 'Web Browser',
        createdAt: s.createdAt,
        lastActiveAt: s.lastActiveAt || s.createdAt,
        isCurrent: s.tokenHash === currentHash,
      }));
    res.json({ sessions: remaining, lastSavedAt: db.updatedAt });
  });

  app.patch('/api/me/activity', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;
    const rawName = typeof req.body?.name === 'string' ? sanitizeText(req.body.name, 64) : '';
    const sameGame =
      Boolean(rawName) &&
      user.currentActivity &&
      user.currentActivity.name.toLowerCase() === rawName.toLowerCase();

    // Bank elapsed seconds into cumulative gamePlaySeconds when stopping or switching games
    if (user.currentActivity && !sameGame) {
      const startedMs = new Date(user.currentActivity.startedAt).getTime();
      if (Number.isFinite(startedMs) && startedMs > 0) {
        const elapsedSec = Math.max(0, Math.min(12 * 3600, Math.floor((Date.now() - startedMs) / 1000)));
        if (elapsedSec > 0) {
          user.gamePlaySeconds = user.gamePlaySeconds && typeof user.gamePlaySeconds === 'object' ? user.gamePlaySeconds : {};
          const key = user.currentActivity.name.trim().toLowerCase();
          user.gamePlaySeconds[key] = (user.gamePlaySeconds[key] || 0) + elapsedSec;
        }
      }
    }

    if (!rawName) {
      user.currentActivity = null;
    } else {
      user.currentActivity = {
        name: rawName,
        startedAt: sameGame && user.currentActivity ? user.currentActivity.startedAt : nowIso(),
      };
    }
    persistDb();
    broadcastEvent('user:updated', toPublicUser(user, false));
    res.json({ user: toPublicUser(user, true), lastSavedAt: db.updatedAt });
  });

  app.post('/api/me/equip', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;

    const { category, itemId } = req.body ?? {};
    if (!['frame', 'banner', 'name_effect', 'badge'].includes(category)) {
      res.status(400).json({ error: 'Invalid cosmetic slot.' });
      return;
    }

    if (itemId !== null && itemId !== '') {
      if (typeof itemId !== 'string') {
        res.status(400).json({ error: 'Invalid item ID.' });
        return;
      }
      const item = db.shopItems.find((i) => i.id === itemId && i.category === category);
      if (!item) {
        res.status(404).json({ error: 'Item not found in this category.' });
        return;
      }
      if (!user.isOwner && !user.inventory.includes(itemId)) {
        res.status(403).json({ error: 'You do not own this item yet.' });
        return;
      }
      if (user.isOwner && !user.inventory.includes(itemId)) {
        user.inventory.push(itemId);
      }
    }

    const nextValue = itemId ? String(itemId) : null;
    if (category === 'frame') user.equippedFrame = nextValue;
    if (category === 'banner') user.equippedBannerItem = nextValue;
    if (category === 'name_effect') user.equippedNameEffect = nextValue;
    if (category === 'badge') user.equippedBadge = nextValue;

    persistDb();
    broadcastEvent('user:updated', toPublicUser(user, false));
    res.json({ user: toPublicUser(user, true), lastSavedAt: db.updatedAt });
  });

  // --- Flare Paid Membership (Coming Soon — INR only, not unlocked with Sparks) ---
  app.post('/api/player/activate', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;
    res.status(403).json({
      error: 'Flare Basic (₹199/month) and Flare (₹499/month) are coming soon. Memberships require payment in INR and cannot be unlocked with Sparks.',
    });
  });

  // --- Servers & Channels ---
  app.post('/api/servers', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;

    const name = sanitizeText(req.body?.name, 48);
    const description = sanitizeText(req.body?.description, 200);
    const iconColor = /^#[0-9a-fA-F]{6}$/.test(req.body?.iconColor) ? req.body.iconColor : '#FF6A00';
    if (!name) {
      res.status(400).json({ error: 'Server name is required.' });
      return;
    }

    const serverId = makeId('srv');
    const createdAt = nowIso();
    const generalId = makeId('ch');
    const server: StoredServer = {
      id: serverId,
      name,
      description: description || `${name} community server on StrikeChat.`,
      icon: name.trim().slice(0, 2).toUpperCase(),
      iconColor,
      ownerId: user.id,
      inviteCode: makeInviteCode(),
      boostCount: 0,
      memberIds: [user.id],
      createdAt,
      channels: [
        {
          id: generalId,
          serverId,
          name: 'general',
          topic: `Welcome to ${name}.`,
          type: 'text',
          createdAt,
        },
        {
          id: makeId('ch'),
          serverId,
          name: 'announcements',
          topic: 'Important updates from the server owner.',
          type: 'text',
          createdAt,
        },
        {
          id: makeId('ch'),
          serverId,
          name: 'Lounge',
          topic: 'Voice hangout room.',
          type: 'voice',
          createdAt,
        },
      ],
    };

    db.servers.push(server);
    db.messages.push({
      id: makeId('msg'),
      targetType: 'channel',
      targetId: generalId,
      authorId: user.id,
      content: `Created ${name}. Right-click the server icon or use Invite at the top to bring your friends in.`,
      gifId: null,
      reactions: [],
      createdAt,
    });
    user.stats.serversJoined = db.servers.filter((s) => s.memberIds.includes(user.id)).length;
    persistDb();

    broadcastEvent('server:created', server, [user.id]);
    broadcastEvent('user:updated', toPublicUser(user, false));
    res.status(201).json({ server, user: toPublicUser(user, true), lastSavedAt: db.updatedAt });
  });

  app.post('/api/servers/join', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;

    const code = sanitizeText(req.body?.inviteCode, 32).toUpperCase();
    const server = db.servers.find((s) => s.inviteCode.toUpperCase() === code);
    if (!server) {
      res.status(404).json({ error: 'Invite code not found. Double-check and try again.' });
      return;
    }

    if (!server.memberIds.includes(user.id)) {
      server.memberIds.push(user.id);
      user.stats.serversJoined = db.servers.filter((s) => s.memberIds.includes(user.id)).length;

      // Automatic bot jobs on member join: Welcomer / Leveling & Invite Tracker
      const installedIds = Array.isArray(server.bots) ? server.bots : [];
      const joinMessages: StoredMessage[] = [];
      for (const botId of installedIds) {
        const botDef = BOT_CATALOG.find((b) => b.id === botId);
        if (!botDef) continue;
        const cfg = getEffectiveBotConfig(server, botDef);
        if (!cfg.enabled) continue;
        const ch =
          server.channels.find((c) => c.id === cfg.logChannelId && c.type === 'text') ||
          server.channels.find((c) => c.type === 'text');
        if (!ch) continue;

        if ((botDef.category === 'Leveling' && cfg.permissions.send_welcome !== false) || botDef.id === 'bot_koya') {
          const text = (cfg.settings.welcomeMessage || 'Welcome {user} to {server}! Check the rules and say hi.')
            .replace('{user}', user.displayName)
            .replace('{server}', server.name);
          const welcomeMsg: StoredMessage = {
            id: makeId('msg'),
            targetType: 'channel',
            targetId: ch.id,
            authorId: 'system',
            botMeta: { botId: botDef.id, name: botDef.name, color: botDef.color, command: 'auto-welcome' },
            content: `👋 ${text}`,
            gifId: null,
            imageUrl: null,
            reactions: [{ emoji: '👋', userIds: [] }],
            createdAt: nowIso(),
          };
          db.messages.push(welcomeMsg);
          joinMessages.push(welcomeMsg);
        } else if (botDef.id === 'bot_invitetracker') {
          const invMsg: StoredMessage = {
            id: makeId('msg'),
            targetType: 'channel',
            targetId: ch.id,
            authorId: 'system',
            botMeta: { botId: botDef.id, name: botDef.name, color: botDef.color, command: 'auto-join' },
            content: `🔗 **${user.displayName}** (@${user.username}) joined via invite code \`${server.inviteCode}\`! Total members: **${server.memberIds.length}**.`,
            gifId: null,
            imageUrl: null,
            reactions: [],
            createdAt: nowIso(),
          };
          db.messages.push(invMsg);
          joinMessages.push(invMsg);
        }
      }

      persistDb();
      broadcastEvent('server:updated', server, server.memberIds);
      broadcastEvent('user:updated', toPublicUser(user, false));
      for (const jm of joinMessages) {
        broadcastEvent('message:created', jm, server.memberIds);
      }
    }

    res.json({ server, user: toPublicUser(user, true), lastSavedAt: db.updatedAt });
  });

  app.patch('/api/servers/:serverId', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;

    const server = db.servers.find((s) => s.id === req.params.serverId);
    if (!server) {
      res.status(404).json({ error: 'Server not found.' });
      return;
    }
    if (server.ownerId !== user.id && !user.isOwner) {
      res.status(403).json({ error: 'Only the server owner can edit settings.' });
      return;
    }

    const name = sanitizeText(req.body?.name, 48);
    const description = sanitizeText(req.body?.description, 220);
    if (name) {
      server.name = name;
      server.icon = name.trim().slice(0, 2).toUpperCase();
    }
    if (typeof req.body?.description === 'string') {
      server.description = description;
    }
    if (/^#[0-9a-fA-F]{6}$/.test(req.body?.iconColor)) {
      server.iconColor = req.body.iconColor;
    }
    if (req.body?.regenerateInvite === true) {
      server.inviteCode = makeInviteCode();
    }

    persistDb();
    broadcastEvent('server:updated', server, server.memberIds);
    res.json({ server, lastSavedAt: db.updatedAt });
  });

  app.delete('/api/servers/:serverId', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;

    const server = db.servers.find((s) => s.id === req.params.serverId);
    if (!server) {
      res.status(404).json({ error: 'Server not found.' });
      return;
    }
    if (server.isOfficial) {
      res.status(400).json({ error: 'StrikeChat HQ cannot be deleted.' });
      return;
    }
    if (server.ownerId !== user.id && !user.isOwner) {
      res.status(403).json({ error: 'Only the server owner can delete this server.' });
      return;
    }

    const members = [...server.memberIds];
    const channelIds = new Set(server.channels.map((c) => c.id));
    db.servers = db.servers.filter((s) => s.id !== server.id);
    db.messages = db.messages.filter((m) => !(m.targetType === 'channel' && channelIds.has(m.targetId)));
    persistDb();

    broadcastEvent('server:deleted', { serverId: server.id }, members);
    res.json({ ok: true, lastSavedAt: db.updatedAt });
  });

  app.post('/api/servers/:serverId/leave', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;

    const server = db.servers.find((s) => s.id === req.params.serverId);
    if (!server) {
      res.status(404).json({ error: 'Server not found.' });
      return;
    }
    if (server.isOfficial) {
      res.status(400).json({ error: 'You cannot leave StrikeChat HQ.' });
      return;
    }
    if (server.ownerId === user.id) {
      res.status(400).json({ error: 'As owner, delete the server instead of leaving.' });
      return;
    }

    const prevMembers = [...server.memberIds];
    server.memberIds = server.memberIds.filter((id) => id !== user.id);
    user.stats.serversJoined = db.servers.filter((s) => s.memberIds.includes(user.id)).length;
    persistDb();

    broadcastEvent('server:updated', server, prevMembers);
    res.json({ ok: true, lastSavedAt: db.updatedAt });
  });

  app.post('/api/servers/:serverId/boost', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;

    const server = db.servers.find((s) => s.id === req.params.serverId);
    if (!server || !server.memberIds.includes(user.id)) {
      res.status(404).json({ error: 'Server not found.' });
      return;
    }

    if (!user.isOwner && !user.isPlayer) {
      res.status(403).json({
        error: 'Server boosting requires an active Flare membership (Flare Basic ₹199/mo or Flare ₹499/mo — Coming Soon).',
      });
      return;
    }

    const useSparks = req.body?.useSparks === true;
    if (!user.isOwner) {
      if (user.boostTokens > 0 && !useSparks) {
        user.boostTokens -= 1;
      } else if (useSparks) {
        if (user.sparks < 600) {
          res.status(400).json({ error: 'Boosting directly costs 600 Sparks or 1 Boost Token.' });
          return;
        }
        user.sparks -= 600;
      } else {
        res.status(400).json({ error: 'You have no Boost Tokens left. Spend 600 Sparks to boost this server.' });
        return;
      }
    }

    server.boostCount += 1;
    persistDb();
    broadcastEvent('server:updated', server, server.memberIds);
    broadcastEvent('user:updated', toPublicUser(user, false));
    res.json({ server, user: toPublicUser(user, true), lastSavedAt: db.updatedAt });
  });

  app.post('/api/servers/:serverId/invite-friend', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;

    const server = db.servers.find((s) => s.id === req.params.serverId);
    if (!server || !server.memberIds.includes(user.id)) {
      res.status(404).json({ error: 'Server not found.' });
      return;
    }
    const friendId = sanitizeText(req.body?.friendId, 64);
    const friend = db.users.find((u) => u.id === friendId);
    if (!friend) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    if (!server.memberIds.includes(friend.id)) {
      server.memberIds.push(friend.id);
      friend.stats.serversJoined = db.servers.filter((s) => s.memberIds.includes(friend.id)).length;
      persistDb();
      broadcastEvent('server:updated', server, server.memberIds);
      broadcastEvent('user:updated', toPublicUser(friend, false));
    }
    res.json({ server, invited: friend.displayName, lastSavedAt: db.updatedAt });
  });

  // --- Server Leaderboard ---
  app.get('/api/servers/:serverId/leaderboard', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;
    const server = db.servers.find((s) => s.id === req.params.serverId);
    if (!server || !server.memberIds.includes(user.id)) {
      res.status(404).json({ error: 'Server not found.' });
      return;
    }

    const channelIds = new Set(server.channels.map((c) => c.id));
    const msgCounts = new Map<string, number>();
    for (const m of db.messages) {
      if (m.targetType === 'channel' && channelIds.has(m.targetId)) {
        msgCounts.set(m.authorId, (msgCounts.get(m.authorId) || 0) + 1);
      }
    }

    const entries = server.memberIds
      .map((id) => db.users.find((u) => u.id === id))
      .filter((u): u is StoredUser => Boolean(u))
      .map((u) => {
        const serverMessages = msgCounts.get(u.id) || 0;
        const activityScore =
          serverMessages * 10 +
          (u.stats?.friendsAdded || 0) * 25 +
          (u.stats?.serversJoined || 0) * 15 +
          (u.inventory?.length || 0) * 5;
        return {
          rank: 0,
          user: toPublicUser(u, false),
          serverMessages,
          totalMessages: u.stats?.messagesSent || 0,
          sparks: u.sparks,
          activityScore,
        };
      });

    res.json({
      serverId: server.id,
      serverName: server.name,
      entries,
    });
  });

  // --- Server Rules, Bots & Webhooks ---
  app.get('/api/bots/catalog', (_req, res) => {
    res.json({ bots: BOT_CATALOG });
  });

  // Live GIF Search & Trending proxy (uses KLIPY_API_KEY, GIPHY_API_KEY, or TENOR_API_KEY if configured)
  type GifSearchResult = { id: string; title: string; url: string; previewUrl: string; source: string };

  async function fetchExternalGifs(mode: 'trending' | 'search', queryText: string): Promise<{ gifs: GifSearchResult[]; provider: string | null }> {
    const q = encodeURIComponent(queryText.trim());
    const klipyKey = (process.env.KLIPY_API_KEY || '').trim();
    const giphyKey = (process.env.GIPHY_API_KEY || '').trim();
    const tenorKey = (process.env.TENOR_API_KEY || '').trim();

    if (klipyKey) {
      const endpoint =
        mode === 'search' && q
          ? `https://api.klipy.com/api/v1/${klipyKey}/gifs/search?q=${q}&per_page=24`
          : `https://api.klipy.com/api/v1/${klipyKey}/gifs/trending?per_page=24`;
      const resp = await fetch(endpoint);
      if (resp.ok) {
        const json = (await resp.json()) as { data?: { data?: Array<Record<string, unknown>> } | Array<Record<string, unknown>> };
        const items = Array.isArray(json.data) ? json.data : json.data?.data || [];
        const gifs: GifSearchResult[] = [];
        for (const item of items) {
          const file = (item.file as Record<string, Record<string, { url?: string }>> | undefined) || {};
          const fullUrl = file.hd?.gif?.url || file.md?.gif?.url || file.sm?.gif?.url || '';
          const prevUrl = file.sm?.gif?.url || file.xs?.gif?.url || fullUrl;
          if (fullUrl) {
            gifs.push({ id: String(item.id || fullUrl), title: String(item.title || 'GIF'), url: fullUrl, previewUrl: prevUrl, source: 'klipy' });
          }
        }
        if (gifs.length) return { gifs, provider: 'KLIPY' };
      }
    }

    if (giphyKey) {
      const endpoint =
        mode === 'search' && q
          ? `https://api.giphy.com/v1/gifs/search?api_key=${encodeURIComponent(giphyKey)}&q=${q}&limit=24&rating=pg-13`
          : `https://api.giphy.com/v1/gifs/trending?api_key=${encodeURIComponent(giphyKey)}&limit=24&rating=pg-13`;
      const resp = await fetch(endpoint);
      if (resp.ok) {
        const json = (await resp.json()) as { data?: Array<Record<string, unknown>> };
        const items = json.data || [];
        const gifs: GifSearchResult[] = [];
        for (const item of items) {
          const images = (item.images as Record<string, { url?: string }> | undefined) || {};
          const fullUrl = images.downsized_medium?.url || images.original?.url || '';
          const prevUrl = images.fixed_height_small?.url || images.fixed_width_small?.url || fullUrl;
          if (fullUrl) {
            gifs.push({ id: String(item.id || fullUrl), title: String(item.title || 'GIF'), url: fullUrl, previewUrl: prevUrl, source: 'giphy' });
          }
        }
        if (gifs.length) return { gifs, provider: 'GIPHY' };
      }
    }

    if (tenorKey) {
      const endpoint =
        mode === 'search' && q
          ? `https://tenor.googleapis.com/v2/search?key=${encodeURIComponent(tenorKey)}&q=${q}&limit=24&contentfilter=medium`
          : `https://tenor.googleapis.com/v2/featured?key=${encodeURIComponent(tenorKey)}&limit=24&contentfilter=medium`;
      const resp = await fetch(endpoint);
      if (resp.ok) {
        const json = (await resp.json()) as { results?: Array<Record<string, unknown>> };
        const items = json.results || [];
        const gifs: GifSearchResult[] = [];
        for (const item of items) {
          const formats = (item.media_formats as Record<string, { url?: string }> | undefined) || {};
          const fullUrl = formats.gif?.url || formats.mediumgif?.url || formats.tinygif?.url || '';
          const prevUrl = formats.tinygif?.url || formats.nanogif?.url || fullUrl;
          if (fullUrl) {
            gifs.push({ id: String(item.id || fullUrl), title: String(item.content_description || 'GIF'), url: fullUrl, previewUrl: prevUrl, source: 'tenor' });
          }
        }
        if (gifs.length) return { gifs, provider: 'Tenor' };
      }
    }

    return { gifs: [], provider: null };
  }

  app.get('/api/gifs/trending', async (_req, res) => {
    try {
      const result = await fetchExternalGifs('trending', '');
      res.json(result);
    } catch {
      res.json({ gifs: [], provider: null });
    }
  });

  app.get('/api/gifs/search', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.slice(0, 80) : '';
    try {
      const result = await fetchExternalGifs('search', q);
      res.json(result);
    } catch {
      res.json({ gifs: [], provider: null });
    }
  });

  app.put('/api/servers/:serverId/rules', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;
    const server = db.servers.find((s) => s.id === req.params.serverId);
    if (!server || !server.memberIds.includes(user.id)) {
      res.status(404).json({ error: 'Server not found.' });
      return;
    }
    if (server.ownerId !== user.id && !user.isOwner) {
      res.status(403).json({ error: 'Only the server owner can edit rules.' });
      return;
    }
    const rawRules = Array.isArray(req.body?.rules) ? req.body.rules : [];
    server.rules = rawRules.slice(0, 20).map((r: Partial<StoredServerRule>) => ({
      id: typeof r.id === 'string' && r.id.trim() ? sanitizeText(r.id, 48) : makeId('rule'),
      title: sanitizeText(r.title, 80) || 'Rule',
      description: sanitizeText(r.description, 320),
    }));
    persistDb();
    broadcastEvent('server:updated', server, server.memberIds);
    res.json({ server, lastSavedAt: db.updatedAt });
  });

  app.post('/api/servers/:serverId/rules/publish', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;
    const server = db.servers.find((s) => s.id === req.params.serverId);
    if (!server || !server.memberIds.includes(user.id)) {
      res.status(404).json({ error: 'Server not found.' });
      return;
    }
    if (server.ownerId !== user.id && !user.isOwner) {
      res.status(403).json({ error: 'Only the server owner can publish rules.' });
      return;
    }
    const channelId = sanitizeText(req.body?.channelId, 64);
    const channel = server.channels.find((c) => c.id === channelId && c.type === 'text');
    if (!channel) {
      res.status(404).json({ error: 'Text channel not found.' });
      return;
    }
    const rules = server.rules || [];
    if (rules.length === 0) {
      res.status(400).json({ error: 'Add at least one rule before publishing.' });
      return;
    }
    const formatted =
      `📜 **${server.name} — Server Rules**\n\n` +
      rules.map((r, i) => `${i + 1}. **${r.title}**${r.description ? ` — ${r.description}` : ''}`).join('\n');
    const msg: StoredMessage = {
      id: makeId('msg'),
      targetType: 'channel',
      targetId: channel.id,
      authorId: user.id,
      content: formatted,
      gifId: null,
      imageUrl: null,
      reactions: [{ emoji: '✅', userIds: [user.id] }],
      createdAt: nowIso(),
    };
    db.messages.push(msg);
    persistDb();
    broadcastEvent('message:created', msg, server.memberIds);
    res.status(201).json({ message: msg });
  });

  app.post('/api/servers/:serverId/bots/toggle', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;
    const server = db.servers.find((s) => s.id === req.params.serverId);
    if (!server || !server.memberIds.includes(user.id)) {
      res.status(404).json({ error: 'Server not found.' });
      return;
    }
    if (server.ownerId !== user.id && !user.isOwner) {
      res.status(403).json({ error: 'Only the server owner can manage bots.' });
      return;
    }
    const botId = sanitizeText(req.body?.botId, 48);
    const botDef = BOT_CATALOG.find((b) => b.id === botId);
    if (!botDef) {
      res.status(404).json({ error: 'Bot not found.' });
      return;
    }
    server.bots = Array.isArray(server.bots) ? server.bots : [];
    server.botConfigs = server.botConfigs && typeof server.botConfigs === 'object' ? server.botConfigs : {};
    const exists = server.bots.includes(botId);
    if (exists) {
      server.bots = server.bots.filter((id) => id !== botId);
    } else {
      server.bots.push(botId);
      if (!server.botConfigs[botId]) {
        server.botConfigs[botId] = buildDefaultBotConfig(botDef, server);
      }
    }
    persistDb();
    broadcastEvent('server:updated', server, server.memberIds);
    res.json({
      server,
      added: !exists,
      needsSetup: !exists,
      bot: botDef,
      lastSavedAt: db.updatedAt,
    });
  });

  app.put('/api/servers/:serverId/bots/:botId/config', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;
    const server = db.servers.find((s) => s.id === req.params.serverId);
    if (!server || !server.memberIds.includes(user.id)) {
      res.status(404).json({ error: 'Server not found.' });
      return;
    }
    if (server.ownerId !== user.id && !user.isOwner) {
      res.status(403).json({ error: 'Only the server owner can configure bot settings.' });
      return;
    }
    const botDef = BOT_CATALOG.find((b) => b.id === req.params.botId);
    if (!botDef) {
      res.status(404).json({ error: 'Bot not found.' });
      return;
    }
    server.botConfigs = server.botConfigs && typeof server.botConfigs === 'object' ? server.botConfigs : {};
    const current = getEffectiveBotConfig(server, botDef);
    const body = req.body || {};

    const nextPerms: Record<string, boolean> = { ...current.permissions };
    if (body.permissions && typeof body.permissions === 'object') {
      for (const p of botDef.permissions) {
        if (p.locked) {
          nextPerms[p.key] = true;
        } else if (typeof body.permissions[p.key] === 'boolean') {
          nextPerms[p.key] = body.permissions[p.key];
        }
      }
    }

    const logChannelId =
      typeof body.logChannelId === 'string' && server.channels.some((c) => c.id === body.logChannelId && c.type === 'text')
        ? body.logChannelId
        : current.logChannelId;

    const rawSettings = body.settings && typeof body.settings === 'object' ? body.settings : {};
    const nextSettings: StoredBotConfig['settings'] = {
      ...current.settings,
      ...(typeof rawSettings.autoModEnabled === 'boolean' ? { autoModEnabled: rawSettings.autoModEnabled } : {}),
      ...(typeof rawSettings.antiLinks === 'boolean' ? { antiLinks: rawSettings.antiLinks } : {}),
      ...(typeof rawSettings.strictDelete === 'boolean' ? { strictDelete: rawSettings.strictDelete } : {}),
      ...(typeof rawSettings.blockedWords === 'string' ? { blockedWords: sanitizeText(rawSettings.blockedWords, 400) } : {}),
      ...(typeof rawSettings.slowmodeSeconds === 'number' ? { slowmodeSeconds: Math.max(0, Math.min(300, Math.round(rawSettings.slowmodeSeconds))) } : {}),
      ...(typeof rawSettings.welcomeMessage === 'string' ? { welcomeMessage: sanitizeText(rawSettings.welcomeMessage, 280) } : {}),
      ...(typeof rawSettings.xpPerMessage === 'number' ? { xpPerMessage: Math.max(1, Math.min(200, Math.round(rawSettings.xpPerMessage))) } : {}),
      ...(typeof rawSettings.djVolume === 'number' ? { djVolume: Math.max(0, Math.min(150, Math.round(rawSettings.djVolume))) } : {}),
      ...(typeof rawSettings.djOnly === 'boolean' ? { djOnly: rawSettings.djOnly } : {}),
      ...(typeof rawSettings.giveawayDurationMins === 'number' ? { giveawayDurationMins: Math.max(1, Math.min(10080, Math.round(rawSettings.giveawayDurationMins))) } : {}),
      ...(typeof rawSettings.giveawayMaxEntrants === 'number' ? { giveawayMaxEntrants: Math.max(2, Math.min(10000, Math.round(rawSettings.giveawayMaxEntrants))) } : {}),
      ...(typeof rawSettings.ticketPrefix === 'string' ? { ticketPrefix: sanitizeText(rawSettings.ticketPrefix, 24) || 'ticket-' } : {}),
      ...(typeof rawSettings.ticketPanelText === 'string' ? { ticketPanelText: sanitizeText(rawSettings.ticketPanelText, 240) } : {}),
      ...(typeof rawSettings.dailyBonus === 'number' ? { dailyBonus: Math.max(10, Math.min(10000, Math.round(rawSettings.dailyBonus))) } : {}),
      ...(typeof rawSettings.cooldownSeconds === 'number' ? { cooldownSeconds: Math.max(0, Math.min(120, Math.round(rawSettings.cooldownSeconds))) } : {}),
    };

    const nextConfig: StoredBotConfig = {
      enabled: typeof body.enabled === 'boolean' ? body.enabled : current.enabled,
      logChannelId,
      prefix: typeof body.prefix === 'string' && body.prefix.trim() ? sanitizeText(body.prefix.trim(), 8) : current.prefix,
      commandAccess: body.commandAccess === 'owner' ? 'owner' : 'everyone',
      permissions: nextPerms,
      settings: nextSettings,
      updatedAt: nowIso(),
    };

    server.botConfigs[botDef.id] = nextConfig;

    // Auto-deploy live bot panel into the selected channel when saved/activated
    let deployedChannelName: string | null = null;
    const deployPanel = body.deployPanel === true;
    if (deployPanel && nextConfig.enabled) {
      const targetChannel =
        server.channels.find((c) => c.id === nextConfig.logChannelId && c.type === 'text') ||
        server.channels.find((c) => c.type === 'text');
      if (targetChannel) {
        deployedChannelName = targetChannel.name;
        let panelContent = '';
        let panelReactions: Array<{ emoji: string; userIds: string[] }> = [];
        if (botDef.id === 'bot_tickettool') {
          panelContent =
            `🎫 **Support Tickets — ${server.name}**\n` +
            `${nextConfig.settings.ticketPanelText || 'Need help? Click the button below to open a ticket automatically.'}\n` +
            `• Prefix: \`${nextConfig.settings.ticketPrefix || 'ticket-'}\` · Active in **#${targetChannel.name}** (no slash command needed!)`;
        } else if (botDef.id === 'bot_giveawaybot') {
          panelContent =
            `🎉 **Giveaway Drops Active in #${targetChannel.name}**\n` +
            `All new giveaways will automatically be announced right here with instant entry!\n` +
            `• Default Timer: **${nextConfig.settings.giveawayDurationMins || 60} min** · Max Entrants: **${nextConfig.settings.giveawayMaxEntrants || 250}**`;
          panelReactions = [{ emoji: '🎉', userIds: [] }];
        } else if (botDef.category === 'Leveling' || botDef.id === 'bot_koya') {
          const preview = (nextConfig.settings.welcomeMessage || 'Welcome {user} to {server}!')
            .replace('{user}', user.displayName)
            .replace('{server}', server.name);
          panelContent =
            `👋 **${botDef.name} Welcomer is LIVE in #${targetChannel.name}**\n` +
            `Every new member who joins **${server.name}** will automatically receive a welcome card here (no slash command needed!).\n` +
            `• Preview: ${preview}\n` +
            `• Auto XP Tracking: **+${nextConfig.settings.xpPerMessage || 15} XP per message**`;
        } else if (botDef.category === 'Moderation') {
          panelContent =
            `🛡️ **${botDef.name} Auto-Mod Shield is LIVE in #${targetChannel.name}**\n` +
            `Automatically scanning messages — no slash commands needed!\n` +
            `• Anti-Links: **${nextConfig.settings.antiLinks ? 'ON' : 'OFF'}** · Strict Block: **${nextConfig.settings.strictDelete ? 'ON' : 'OFF'}**\n` +
            `• Blocked Words: ${nextConfig.settings.blockedWords ? `\`${nextConfig.settings.blockedWords}\`` : 'None'}`;
        } else if (botDef.category === 'Music') {
          panelContent =
            `🎵 **${botDef.name} Music Lounge Ready in #${targetChannel.name}**\n` +
            `• Default Volume: **${nextConfig.settings.djVolume ?? 80}%** · DJ Only: **${nextConfig.settings.djOnly ? 'ON' : 'OFF'}**`;
          panelReactions = [{ emoji: '🎵', userIds: [] }];
        } else if (botDef.id === 'bot_invitetracker') {
          panelContent =
            `🔗 **Invite Tracker Active in #${targetChannel.name}**\n` +
            `New member joins will be logged here automatically with your server invite code \`${server.inviteCode}\`.`;
        } else {
          panelContent =
            `✅ **${botDef.name} is LIVE in #${targetChannel.name}**\n` +
            `Permissions saved and active automatically. Use \`/\` only anytime you want previews or analytics (like \`/stats\`, \`/leaderboard\`, or \`/help\`).`;
        }

        const panelMsg: StoredMessage = {
          id: makeId('msg'),
          targetType: 'channel',
          targetId: targetChannel.id,
          authorId: 'system',
          botMeta: { botId: botDef.id, name: botDef.name, color: botDef.color, command: 'auto-panel' },
          content: panelContent,
          gifId: null,
          imageUrl: null,
          reactions: panelReactions,
          createdAt: nowIso(),
        };
        db.messages.push(panelMsg);
        broadcastEvent('message:created', panelMsg, server.memberIds);
      }
    }

    persistDb();
    broadcastEvent('server:updated', server, server.memberIds);
    res.json({ server, config: nextConfig, deployedChannelName, lastSavedAt: db.updatedAt });
  });

  app.post('/api/servers/:serverId/bots/:botId/test', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;
    const server = db.servers.find((s) => s.id === req.params.serverId);
    if (!server || !server.memberIds.includes(user.id)) {
      res.status(404).json({ error: 'Server not found.' });
      return;
    }
    const botDef = BOT_CATALOG.find((b) => b.id === req.params.botId);
    if (!botDef) {
      res.status(404).json({ error: 'Bot not found.' });
      return;
    }
    const cfg = getEffectiveBotConfig(server, botDef);
    const targetChannel =
      server.channels.find((c) => c.id === cfg.logChannelId && c.type === 'text') ||
      server.channels.find((c) => c.type === 'text');
    if (!targetChannel) {
      res.status(404).json({ error: 'No text channel available.' });
      return;
    }
    const activePerms = botDef.permissions
      .filter((p) => cfg.permissions[p.key])
      .map((p) => p.label)
      .join(', ');
    const msg: StoredMessage = {
      id: makeId('msg'),
      targetType: 'channel',
      targetId: targetChannel.id,
      authorId: 'system',
      botMeta: { botId: botDef.id, name: botDef.name, color: botDef.color, command: '/status' },
      content:
        `🤖 **${botDef.name}** is ${cfg.enabled ? 'ACTIVE' : 'PAUSED'} in **${server.name}**!\n` +
        `• Prefix: \`${cfg.prefix}\` · Access: ${cfg.commandAccess === 'owner' ? 'Owner Only' : 'Everyone'}\n` +
        `• Permissions: ${activePerms}\n` +
        `• Try: ${botDef.commands.map((c) => `\`/${c.name}\``).join(' ')} or \`/dashboard ${botDef.name}\``,
      gifId: null,
      imageUrl: null,
      reactions: [],
      createdAt: nowIso(),
    };
    db.messages.push(msg);
    persistDb();
    broadcastEvent('message:created', msg, server.memberIds);
    res.status(201).json({ message: msg, channelName: targetChannel.name });
  });

  app.post('/api/servers/:serverId/channels/:channelId/command', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;
    const server = db.servers.find((s) => s.id === req.params.serverId);
    if (!server || !server.memberIds.includes(user.id)) {
      res.status(404).json({ error: 'Server not found.' });
      return;
    }
    const channel = server.channels.find((c) => c.id === req.params.channelId && c.type === 'text');
    if (!channel) {
      res.status(404).json({ error: 'Channel not found.' });
      return;
    }
    const raw = sanitizeText(req.body?.input, 300).trim();
    if (!raw.startsWith('/')) {
      res.status(400).json({ error: 'Slash commands must start with /.' });
      return;
    }
    const [rawCmd, ...argParts] = raw.slice(1).split(/\s+/);
    const cmd = (rawCmd || '').toLowerCase();
    const argText = argParts.join(' ').trim();
    const isServerAdmin = server.ownerId === user.id || user.isOwner;
    const installedIds = server.bots || [];
    const installedBots = BOT_CATALOG.filter((b) => installedIds.includes(b.id));

    const postBotReply = (
      botMeta: { botId: string; name: string; color: string; command: string },
      content: string,
      reactions: Array<{ emoji: string; userIds: string[] }> = []
    ): StoredMessage => {
      const m: StoredMessage = {
        id: makeId('msg'),
        targetType: 'channel',
        targetId: channel.id,
        authorId: 'system',
        botMeta,
        content,
        gifId: null,
        imageUrl: null,
        reactions,
        createdAt: nowIso(),
      };
      db.messages.push(m);
      persistDb();
      broadcastEvent('message:created', m, server.memberIds);
      return m;
    };

    // Universal dashboard command: opens the bot dashboard modal right from chat
    if (cmd === 'dashboard' || cmd === 'botsettings' || cmd === 'settings') {
      if (!isServerAdmin) {
        const msg = postBotReply(
          { botId: 'strike', name: 'StrikeChat Bot Engine', color: '#FF6A00', command: `/${cmd}` },
          `🔒 Only the **${server.name}** owner can open the Bot Dashboard.`
        );
        res.json({ message: msg });
        return;
      }
      const query = argText.toLowerCase();
      const matchedBot = query
        ? installedBots.find((b) => b.name.toLowerCase().includes(query) || b.id.toLowerCase().includes(query)) ||
          BOT_CATALOG.find((b) => b.name.toLowerCase().includes(query) || b.id.toLowerCase().includes(query))
        : installedBots[0];
      const msg = postBotReply(
        { botId: 'strike', name: 'StrikeChat Bot Engine', color: '#FF6A00', command: `/${cmd}` },
        matchedBot
          ? `⚙️ Opening dashboard for **${matchedBot.name}** (${matchedBot.category})...`
          : `⚙️ Opening **Server Settings → Bots** so you can add and configure bots.`
      );
      res.json({
        message: msg,
        openBotDashboard: matchedBot ? { serverId: server.id, botId: matchedBot.id } : { serverId: server.id, botId: null },
      });
      return;
    }

    if (cmd === 'help') {
      const lines =
        installedBots.length === 0
          ? ['No bots are installed yet. Owners can add bots in **Server Settings → Bots** or run `/dashboard`.']
          : installedBots.map((b) => `• **${b.name}** (${b.category}): ${b.commands.map((c) => `\`/${c.name}\``).join(', ')}`);
      const msg = postBotReply(
        { botId: 'strike', name: 'StrikeChat Bot Engine', color: '#FF6A00', command: '/help' },
        `📖 **Installed Bot Commands in ${server.name}**\n${lines.join('\n')}\n\nBuilt-in: \`/dashboard [bot]\` · \`/rules\` · \`/serverinfo\``
      );
      res.json({ message: msg });
      return;
    }

    if (cmd === 'rules') {
      const rules = server.rules || [];
      const text =
        rules.length === 0
          ? `📜 No rules have been set for **${server.name}** yet. Owners can add rules in **Server Settings → Rules**.`
          : `📜 **${server.name} — Server Rules**\n` +
            rules.map((r, i) => `${i + 1}. **${r.title}**${r.description ? ` — ${r.description}` : ''}`).join('\n');
      const msg = postBotReply(
        { botId: 'strike', name: 'StrikeGuard', color: '#FF6A00', command: '/rules' },
        text
      );
      res.json({ message: msg });
      return;
    }

    if (cmd === 'serverinfo' || cmd === 'botinfo') {
      const channelIds = new Set(server.channels.map((c) => c.id));
      const msgCount = db.messages.filter((m) => m.targetType === 'channel' && channelIds.has(m.targetId)).length;
      const msg = postBotReply(
        { botId: 'strike', name: 'StrikeChat Bot Engine', color: '#FF6A00', command: `/${cmd}` },
        `📊 **${server.name}**\n• Members: **${server.memberIds.length}** · Channels: **${server.channels.length}** · Messages: **${msgCount}**\n• Installed Bots: **${installedBots.length}** (${installedBots.map((b) => b.name).join(', ') || 'none'})\n• Boosts: **${server.boostCount}** · Invite: \`${server.inviteCode}\``
      );
      res.json({ message: msg });
      return;
    }

    // Match command against installed bots
    let matched: { bot: BotCatalogEntry; cmdDef: BotCommandDef } | null = null;
    for (const bot of installedBots) {
      const found = bot.commands.find((c) => c.name.toLowerCase() === cmd);
      if (found) {
        matched = { bot, cmdDef: found };
        break;
      }
    }

    if (!matched) {
      res.status(404).json({
        error: `No installed bot handles "/${cmd}". Add the bot in Server Settings → Bots or type /help.`,
      });
      return;
    }

    const { bot, cmdDef } = matched;
    const cfg = getEffectiveBotConfig(server, bot);
    if (!cfg.enabled) {
      res.status(400).json({
        error: `${bot.name} is currently paused. Re-enable it via /dashboard ${bot.name}.`,
      });
      return;
    }
    if ((cmdDef.adminOnly || cfg.commandAccess === 'owner') && !isServerAdmin) {
      res.status(403).json({
        error: `Only the server owner can run /${cmdDef.name} on ${bot.name}.`,
      });
      return;
    }

    server.botStats = server.botStats && typeof server.botStats === 'object' ? server.botStats : {};
    const myStats = server.botStats[user.id] || { xp: 0, level: 1, warns: 0, invites: 0 };

    let reply = '';
    let reactions: Array<{ emoji: string; userIds: string[] }> = [];

    switch (cmd) {
      case 'guard':
      case 'automod':
        reply =
          `🛡️ **${bot.name} Shield Status**\n` +
          `• Auto-Mod: **${cfg.settings.autoModEnabled ? 'ON' : 'OFF'}**\n` +
          `• Anti-Links: **${cfg.settings.antiLinks ? 'ON' : 'OFF'}** · Strict Block: **${cfg.settings.strictDelete ? 'ON' : 'OFF'}**\n` +
          `• Blocked Words: ${cfg.settings.blockedWords ? `\`${cfg.settings.blockedWords}\`` : 'None'}\n` +
          `• Slowmode: **${cfg.settings.slowmodeSeconds || 0}s** · Manage with \`/dashboard ${bot.name}\``;
        break;
      case 'warn': {
        const targetText = argText || 'a member';
        server.botStats[user.id] = { ...myStats, warns: myStats.warns + 1 };
        reply = `⚠️ **${bot.name} Warning Logged** — ${targetText}\nIssued by **${user.displayName}**. (Check logs in **Server Settings → Bots**.)`;
        break;
      }
      case 'slowmode': {
        const secs = Math.max(0, Math.min(300, Number.parseInt(argText, 10) || 0));
        server.botConfigs = server.botConfigs || {};
        server.botConfigs[bot.id] = {
          ...cfg,
          settings: { ...cfg.settings, slowmodeSeconds: secs },
          updatedAt: nowIso(),
        };
        broadcastEvent('server:updated', server, server.memberIds);
        reply = `⏱️ **${bot.name}** updated slowmode interval to **${secs}s**.`;
        break;
      }
      case 'rank':
        reply = `🏆 **${user.displayName}** — Level **${myStats.level}** · **${myStats.xp} XP** (+${cfg.settings.xpPerMessage || 15} XP/msg)`;
        break;
      case 'welcome': {
        const preview = (cfg.settings.welcomeMessage || 'Welcome {user} to {server}!')
          .replace('{user}', user.displayName)
          .replace('{server}', server.name);
        reply = `👋 **Welcome Preview (${bot.name})**\n${preview}`;
        break;
      }
      case 'levels': {
        const top = Object.entries(server.botStats)
          .sort((a, b) => b[1].xp - a[1].xp)
          .slice(0, 5)
          .map(([uid, st], idx) => {
            const u = db.users.find((x) => x.id === uid);
            return `${idx + 1}. **${u?.displayName || 'Member'}** — Lv.${st.level} (${st.xp} XP)`;
          });
        reply = top.length
          ? `📈 **${bot.name} XP Leaders**\n${top.join('\n')}`
          : `📈 No XP recorded yet. Start chatting in **${server.name}** to earn XP!`;
        break;
      }
      case 'play':
        reply = `🎵 **${bot.name}** queued: **${argText || 'Strike Lo-Fi Beats'}** · Volume: **${cfg.settings.djVolume ?? 80}%**${cfg.settings.djOnly ? ' (DJ Only)' : ''}`;
        reactions = [{ emoji: '🎵', userIds: [] }, { emoji: '⏭️', userIds: [] }];
        break;
      case 'queue':
        reply = `🎶 **${bot.name} Queue** — Volume: **${cfg.settings.djVolume ?? 80}%** · DJ Mode: **${cfg.settings.djOnly ? 'ON' : 'OFF'}**\nUse \`/play <song>\` to add tracks!`;
        break;
      case 'skip':
        reply = `⏭️ **${bot.name}** skipped to the next track in the lounge queue.`;
        break;
      case 'giveaway':
        reply = `🎉 **${bot.name} Giveaway Alert!**\nPrize: **${argText || 'Mystery Reward'}** · Default timer: **${cfg.settings.giveawayDurationMins || 60} min** · Max entrants: **${cfg.settings.giveawayMaxEntrants || 250}**\nReact with 🎉 to join!`;
        reactions = [{ emoji: '🎉', userIds: [user.id] }];
        break;
      case 'rollwinner': {
        const pickId = server.memberIds[Math.floor(Math.random() * server.memberIds.length)];
        const winner = db.users.find((u) => u.id === pickId);
        reply = `🏆 **${bot.name} Winner Picked!** Congratulations **${winner?.displayName || 'Member'}**!`;
        break;
      }
      case 'roll': {
        const max = Math.max(2, Math.min(1000000, Number.parseInt(argText, 10) || 100));
        const val = Math.floor(Math.random() * max) + 1;
        reply = `🎲 **${user.displayName}** rolled **${val}** (1–${max})`;
        break;
      }
      case 'coinflip':
        reply = `🪙 **${user.displayName}** flipped **${Math.random() < 0.5 ? 'HEADS' : 'TAILS'}**!`;
        break;
      case 'meme': {
        const memes = [
          'Me: "One last ranked match." *3 hours later, down 40 RR*',
          'When your teammate says "trust me, I know a lineup" and flashes the whole squad.',
          'FPS drops by 2: "Unplayable, literally broken."',
          'Checking the Strike leaderboard after sending one "hi".',
        ];
        reply = `😂 ${memes[Math.floor(Math.random() * memes.length)]}`;
        break;
      }
      case 'daily':
        reply = `🎁 **${bot.name} Daily Streak!** ${user.displayName} claimed today's bonus check-in (**${cfg.settings.dailyBonus || 100} bot coins**).`;
        break;
      case 'stats': {
        const chIds = new Set(server.channels.map((c) => c.id));
        const mCount = db.messages.filter((m) => m.targetType === 'channel' && chIds.has(m.targetId)).length;
        reply = `📊 **${server.name} Stats (${bot.name})**\n• Members: **${server.memberIds.length}** · Total Channel Messages: **${mCount}** · Bots Active: **${installedBots.length}**`;
        break;
      }
      case 'ticket':
        reply = `🎫 **Ticket Opened** (\`${cfg.settings.ticketPrefix || 'ticket-'}${Math.floor(100 + Math.random() * 899)}\`)\nOpened by **${user.displayName}**${argText ? ` — ${argText}` : ''}\n${cfg.settings.ticketPanelText || ''}`;
        break;
      case 'poll':
        reply = `📊 **Poll by ${user.displayName}**\n${argText || 'Should we run custom games tonight?'}`;
        reactions = [{ emoji: '👍', userIds: [] }, { emoji: '👎', userIds: [] }];
        break;
      case 'translate':
        reply = `🌐 **${bot.name}** quick note: Translation ready for "${argText || 'hello squad'}".`;
        break;
      case 'invites':
        reply = `🔗 **${server.name} Invite** — Code: \`${server.inviteCode}\` · Current members: **${server.memberIds.length}**`;
        break;
      case 'event':
        reply = `📅 **Event Scheduled (${bot.name})**\n**${argText || 'Squad Game Night'}** — React with ✅ to RSVP!`;
        reactions = [{ emoji: '✅', userIds: [user.id] }];
        break;
      default:
        reply = `🤖 **${bot.name}** executed \`/${cmd}\`${argText ? ` (${argText})` : ''}.`;
    }

    const msg = postBotReply(
      { botId: bot.id, name: bot.name, color: bot.color, command: `/${cmd}` },
      reply,
      reactions
    );
    res.status(201).json({ message: msg, server });
  });

  app.get('/api/servers/:serverId/webhooks', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;
    const server = db.servers.find((s) => s.id === req.params.serverId);
    if (!server || !server.memberIds.includes(user.id)) {
      res.status(404).json({ error: 'Server not found.' });
      return;
    }
    const canManage = server.ownerId === user.id || user.isOwner;
    const baseUrl = `${req.protocol}://${req.get('host')}`;
    const list = db.webhooks
      .filter((w) => w.serverId === server.id)
      .map((w) => ({
        id: w.id,
        serverId: w.serverId,
        channelId: w.channelId,
        name: w.name,
        createdBy: w.createdBy,
        createdAt: w.createdAt,
        ...(canManage ? { secret: w.secret, url: `${baseUrl}/api/webhooks/${w.id}/${w.secret}` } : {}),
      }));
    res.json({ webhooks: list });
  });

  app.post('/api/servers/:serverId/webhooks', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;
    const server = db.servers.find((s) => s.id === req.params.serverId);
    if (!server || !server.memberIds.includes(user.id)) {
      res.status(404).json({ error: 'Server not found.' });
      return;
    }
    if (server.ownerId !== user.id && !user.isOwner) {
      res.status(403).json({ error: 'Only the server owner can create webhooks.' });
      return;
    }
    const name = sanitizeText(req.body?.name, 48);
    const channelId = sanitizeText(req.body?.channelId, 64);
    const channel = server.channels.find((c) => c.id === channelId && c.type === 'text');
    if (!name || !channel) {
      res.status(400).json({ error: 'Webhook name and valid text channel are required.' });
      return;
    }
    const hook: StoredWebhook = {
      id: makeId('wh'),
      serverId: server.id,
      channelId: channel.id,
      name,
      secret: crypto.randomBytes(18).toString('hex'),
      createdBy: user.id,
      createdAt: nowIso(),
    };
    db.webhooks.push(hook);
    persistDb();
    const baseUrl = `${req.protocol}://${req.get('host')}`;
    res.status(201).json({
      webhook: { ...hook, url: `${baseUrl}/api/webhooks/${hook.id}/${hook.secret}` },
    });
  });

  app.delete('/api/servers/:serverId/webhooks/:webhookId', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;
    const server = db.servers.find((s) => s.id === req.params.serverId);
    if (!server || (server.ownerId !== user.id && !user.isOwner)) {
      res.status(403).json({ error: 'Only the server owner can delete webhooks.' });
      return;
    }
    db.webhooks = db.webhooks.filter(
      (w) => !(w.id === req.params.webhookId && w.serverId === server.id)
    );
    persistDb();
    res.json({ ok: true });
  });

  app.post('/api/servers/:serverId/webhooks/:webhookId/test', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;
    const server = db.servers.find((s) => s.id === req.params.serverId);
    if (!server || (server.ownerId !== user.id && !user.isOwner)) {
      res.status(403).json({ error: 'Only the server owner can test webhooks.' });
      return;
    }
    const hook = db.webhooks.find((w) => w.id === req.params.webhookId && w.serverId === server.id);
    if (!hook) {
      res.status(404).json({ error: 'Webhook not found.' });
      return;
    }
    const text = sanitizeText(req.body?.content, 500) || `Live webhook test from **${hook.name}**!`;
    const msg: StoredMessage = {
      id: makeId('msg'),
      targetType: 'channel',
      targetId: hook.channelId,
      authorId: 'system',
      content: `🔗 [${hook.name} Webhook] ${text}`,
      gifId: null,
      imageUrl: null,
      reactions: [],
      createdAt: nowIso(),
    };
    db.messages.push(msg);
    persistDb();
    broadcastEvent('message:created', msg, server.memberIds);
    res.status(201).json({ message: msg });
  });

  // External webhook receiver endpoint (POST JSON { content, username? })
  app.post('/api/webhooks/:webhookId/:secret', (req, res) => {
    const hook = db.webhooks.find((w) => w.id === req.params.webhookId);
    if (!hook) {
      res.status(404).json({ error: 'Webhook not found.' });
      return;
    }
    const provided = Buffer.from(String(req.params.secret || ''), 'utf8');
    const expected = Buffer.from(hook.secret, 'utf8');
    if (provided.length !== expected.length || !crypto.timingSafeEqual(provided, expected)) {
      res.status(403).json({ error: 'Invalid webhook secret.' });
      return;
    }
    const server = db.servers.find((s) => s.id === hook.serverId);
    if (!server) {
      res.status(404).json({ error: 'Server not found.' });
      return;
    }
    const content = sanitizeText(req.body?.content, 1500);
    if (!content) {
      res.status(400).json({ error: 'Webhook content required.' });
      return;
    }
    const displaySender = sanitizeText(req.body?.username, 40) || hook.name;
    const msg: StoredMessage = {
      id: makeId('msg'),
      targetType: 'channel',
      targetId: hook.channelId,
      authorId: 'system',
      content: `🔗 [${displaySender}] ${content}`,
      gifId: null,
      imageUrl: null,
      reactions: [],
      createdAt: nowIso(),
    };
    db.messages.push(msg);
    persistDb();
    broadcastEvent('message:created', msg, server.memberIds);
    res.status(201).json({ ok: true, messageId: msg.id });
  });

  // --- Squad Finder (LFG) ---
  function enrichSquad(sq: StoredSquad) {
    const srv = sq.serverId ? db.servers.find((s) => s.id === sq.serverId) : null;
    const vc = srv && sq.voiceChannelId ? srv.channels.find((c) => c.id === sq.voiceChannelId) : null;
    return {
      ...sq,
      pendingMemberIds: Array.isArray(sq.pendingMemberIds) ? sq.pendingMemberIds : [],
      serverName: srv?.name ?? null,
      voiceChannelName: vc?.name ?? null,
    };
  }

  app.get('/api/squads', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;
    const filterServerId = typeof req.query.serverId === 'string' ? req.query.serverId : '';
    const userServerIds = new Set(db.servers.filter((s) => s.memberIds.includes(user.id)).map((s) => s.id));
    const list = db.squads
      .filter((sq) => {
        if (filterServerId) return sq.serverId === filterServerId && userServerIds.has(filterServerId);
        return !sq.serverId || userServerIds.has(sq.serverId);
      })
      .map(enrichSquad)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({ squads: list });
  });

  app.post('/api/squads', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;
    const game = sanitizeText(req.body?.game, 48);
    const rank = sanitizeText(req.body?.rank, 32) || 'Any Rank';
    const region = sanitizeText(req.body?.region, 24) || 'India';
    const note = sanitizeText(req.body?.note, 200);
    const maxSize = Math.max(2, Math.min(10, Math.round(Number(req.body?.maxSize) || 4)));
    const serverId = typeof req.body?.serverId === 'string' && req.body.serverId.trim()
      ? sanitizeText(req.body.serverId, 64)
      : null;
    let voiceChannelId: string | null = null;

    if (!game) {
      res.status(400).json({ error: 'Game name is required.' });
      return;
    }
    if (serverId) {
      const srv = db.servers.find((s) => s.id === serverId && s.memberIds.includes(user.id));
      if (!srv) {
        res.status(403).json({ error: 'You are not a member of that server.' });
        return;
      }
      if (typeof req.body?.voiceChannelId === 'string' && req.body.voiceChannelId.trim()) {
        const vc = srv.channels.find((c) => c.id === req.body.voiceChannelId && c.type === 'voice');
        if (vc) voiceChannelId = vc.id;
      }
    }

    const sq: StoredSquad = {
      id: makeId('sq'),
      serverId,
      voiceChannelId,
      creatorId: user.id,
      game,
      rank,
      region,
      maxSize,
      memberIds: [user.id],
      note,
      status: 'open',
      createdAt: nowIso(),
    };
    db.squads.unshift(sq);
    persistDb();
    const enriched = enrichSquad(sq);
    broadcastEvent('squad:updated', enriched);
    res.status(201).json({ squad: enriched });
  });

  app.post('/api/squads/:squadId/join', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;
    const sq = db.squads.find((s) => s.id === req.params.squadId);
    if (!sq) {
      res.status(404).json({ error: 'Squad not found.' });
      return;
    }
    if (sq.serverId) {
      const srv = db.servers.find((s) => s.id === sq.serverId && s.memberIds.includes(user.id));
      if (!srv) {
        res.status(403).json({ error: 'Join that server first to request joining this squad.' });
        return;
      }
    }
    if (sq.memberIds.includes(user.id)) {
      res.json({ squad: enrichSquad(sq), joined: true });
      return;
    }
    if (sq.memberIds.length >= sq.maxSize) {
      res.status(409).json({ error: 'This squad is already full.' });
      return;
    }
    sq.pendingMemberIds = Array.isArray(sq.pendingMemberIds) ? sq.pendingMemberIds : [];
    if (!sq.pendingMemberIds.includes(user.id)) {
      sq.pendingMemberIds.push(user.id);
      persistDb();
    }
    const enriched = enrichSquad(sq);
    broadcastEvent('squad:updated', enriched);
    res.json({ squad: enriched, requested: true });
  });

  app.post('/api/squads/:squadId/requests/cancel', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;
    const sq = db.squads.find((s) => s.id === req.params.squadId);
    if (!sq) {
      res.status(404).json({ error: 'Squad not found.' });
      return;
    }
    sq.pendingMemberIds = (sq.pendingMemberIds || []).filter((id) => id !== user.id);
    persistDb();
    const enriched = enrichSquad(sq);
    broadcastEvent('squad:updated', enriched);
    res.json({ squad: enriched });
  });

  app.post('/api/squads/:squadId/requests/:targetUserId/respond', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;
    const sq = db.squads.find((s) => s.id === req.params.squadId);
    if (!sq) {
      res.status(404).json({ error: 'Squad not found.' });
      return;
    }
    if (sq.creatorId !== user.id && !user.isOwner) {
      res.status(403).json({ error: 'Only the squad host can approve or decline requests.' });
      return;
    }
    const targetUserId = sanitizeText(req.params.targetUserId, 64);
    const action = req.body?.action === 'accept' ? 'accept' : 'decline';
    sq.pendingMemberIds = Array.isArray(sq.pendingMemberIds) ? sq.pendingMemberIds : [];
    if (!sq.pendingMemberIds.includes(targetUserId)) {
      res.status(404).json({ error: 'Join request not found.' });
      return;
    }
    sq.pendingMemberIds = sq.pendingMemberIds.filter((id) => id !== targetUserId);
    if (action === 'accept') {
      if (sq.memberIds.length >= sq.maxSize) {
        res.status(409).json({ error: 'Squad is already full.' });
        return;
      }
      if (!sq.memberIds.includes(targetUserId)) {
        sq.memberIds.push(targetUserId);
      }
      sq.status = sq.memberIds.length >= sq.maxSize ? 'full' : 'open';
    }
    persistDb();
    const enriched = enrichSquad(sq);
    broadcastEvent('squad:updated', enriched);
    res.json({ squad: enriched, action });
  });

  app.post('/api/squads/:squadId/kick/:targetUserId', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;
    const sq = db.squads.find((s) => s.id === req.params.squadId);
    if (!sq) {
      res.status(404).json({ error: 'Squad not found.' });
      return;
    }
    if (sq.creatorId !== user.id && !user.isOwner) {
      res.status(403).json({ error: 'Only the squad host can kick members.' });
      return;
    }
    const targetUserId = sanitizeText(req.params.targetUserId, 64);
    if (targetUserId === sq.creatorId) {
      res.status(400).json({ error: 'The squad host cannot be kicked.' });
      return;
    }
    sq.memberIds = sq.memberIds.filter((id) => id !== targetUserId);
    sq.pendingMemberIds = (sq.pendingMemberIds || []).filter((id) => id !== targetUserId);
    sq.status = sq.memberIds.length >= sq.maxSize ? 'full' : 'open';
    persistDb();
    const enriched = enrichSquad(sq);
    broadcastEvent('squad:updated', enriched);
    res.json({ squad: enriched });
  });

  app.post('/api/squads/:squadId/leave', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;
    const sq = db.squads.find((s) => s.id === req.params.squadId);
    if (!sq) {
      res.status(404).json({ error: 'Squad not found.' });
      return;
    }
    sq.memberIds = sq.memberIds.filter((id) => id !== user.id);
    sq.pendingMemberIds = (sq.pendingMemberIds || []).filter((id) => id !== user.id);
    if (sq.memberIds.length === 0) {
      db.squads = db.squads.filter((s) => s.id !== sq.id);
      persistDb();
      broadcastEvent('squad:deleted', { squadId: sq.id });
      res.json({ deleted: true, squadId: sq.id });
      return;
    }
    if (sq.creatorId === user.id) {
      sq.creatorId = sq.memberIds[0];
    }
    sq.status = sq.memberIds.length >= sq.maxSize ? 'full' : 'open';
    persistDb();
    const enriched = enrichSquad(sq);
    broadcastEvent('squad:updated', enriched);
    res.json({ squad: enriched });
  });

  app.delete('/api/squads/:squadId', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;
    const sq = db.squads.find((s) => s.id === req.params.squadId);
    if (!sq) {
      res.status(404).json({ error: 'Squad not found.' });
      return;
    }
    if (sq.creatorId !== user.id && !user.isOwner) {
      res.status(403).json({ error: 'Only the squad host or Owner can close this squad.' });
      return;
    }
    db.squads = db.squads.filter((s) => s.id !== sq.id);
    persistDb();
    broadcastEvent('squad:deleted', { squadId: sq.id });
    res.json({ ok: true });
  });

  app.post('/api/servers/:serverId/channels', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;

    const server = db.servers.find((s) => s.id === req.params.serverId);
    if (!server) {
      res.status(404).json({ error: 'Server not found.' });
      return;
    }
    if (server.ownerId !== user.id && !user.isOwner) {
      res.status(403).json({ error: 'Only the server owner can create channels.' });
      return;
    }
    const type = req.body?.type === 'voice' ? 'voice' : 'text';
    const rawName = sanitizeText(req.body?.name, 32);
    const name = type === 'text' ? rawName.toLowerCase().replace(/[^a-z0-9-]/g, '-') : rawName;
    if (!name) {
      res.status(400).json({ error: 'Channel name is required.' });
      return;
    }
    const channel: StoredChannel = {
      id: makeId('ch'),
      serverId: server.id,
      name,
      topic: sanitizeText(req.body?.topic, 140),
      type,
      createdAt: nowIso(),
    };
    server.channels.push(channel);
    persistDb();

    broadcastEvent('server:updated', server, server.memberIds);
    res.status(201).json({ channel, server, lastSavedAt: db.updatedAt });
  });

  app.delete('/api/servers/:serverId/channels/:channelId', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;

    const server = db.servers.find((s) => s.id === req.params.serverId);
    if (!server) {
      res.status(404).json({ error: 'Server not found.' });
      return;
    }
    if (server.ownerId !== user.id && !user.isOwner) {
      res.status(403).json({ error: 'Only the server owner can delete channels.' });
      return;
    }
    if (server.channels.length <= 1) {
      res.status(400).json({ error: 'A server must have at least one channel.' });
      return;
    }
    server.channels = server.channels.filter((c) => c.id !== req.params.channelId);
    db.messages = db.messages.filter((m) => !(m.targetType === 'channel' && m.targetId === req.params.channelId));
    persistDb();
    broadcastEvent('server:updated', server, server.memberIds);
    res.json({ server, lastSavedAt: db.updatedAt });
  });

  // --- Voice Lounge Join/Leave Presence ---
  app.post('/api/voice/:channelId/toggle', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;

    const channelId = req.params.channelId;
    const server = db.servers.find((s) => s.channels.some((c) => c.id === channelId && c.type === 'voice'));
    if (!server || !server.memberIds.includes(user.id)) {
      res.status(404).json({ error: 'Voice channel not found.' });
      return;
    }

    const existing = voicePresence.get(channelId) ?? new Set<string>();
    const joining = !existing.has(user.id);
    // Remove user from any other voice room first
    for (const [cid, set] of voicePresence.entries()) {
      set.delete(user.id);
      if (set.size === 0) voicePresence.delete(cid);
    }
    if (joining) {
      const next = voicePresence.get(channelId) ?? new Set<string>();
      next.add(user.id);
      voicePresence.set(channelId, next);
    }

    const payload = getVoicePresenceObject();
    broadcastEvent('voice:updated', payload);
    res.json({ voicePresence: payload, joined: joining });
  });

  // --- Friends & DMs ---
  app.post('/api/friends/request', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;

    const identifier = sanitizeText(req.body?.identifier, 160).toLowerCase().replace(/^@/, '');
    if (!identifier) {
      res.status(400).json({ error: 'Enter a Strike ID or Gmail to add a friend.' });
      return;
    }

    const target = db.users.find((u) => u.username === identifier || u.email === identifier);
    if (!target) {
      res.status(404).json({ error: `No Strike account found matching "${identifier}".` });
      return;
    }
    if (target.id === user.id) {
      res.status(400).json({ error: 'You cannot send a friend request to yourself.' });
      return;
    }

    const existing = db.friendRequests.find(
      (fr) =>
        (fr.fromUserId === user.id && fr.toUserId === target.id) ||
        (fr.fromUserId === target.id && fr.toUserId === user.id)
    );
    if (existing) {
      if (existing.status === 'accepted') {
        res.status(409).json({ error: 'You are already friends.' });
        return;
      }
      if (existing.status === 'pending') {
        res.status(409).json({ error: 'A friend request is already pending.' });
        return;
      }
      existing.fromUserId = user.id;
      existing.toUserId = target.id;
      existing.status = 'pending';
      existing.createdAt = nowIso();
      user.stats.friendsAdded += 1;
      persistDb();
      broadcastEvent('friend:updated', existing, [user.id, target.id]);
      broadcastEvent('user:updated', toPublicUser(user, false));
      res.json({ request: existing, user: toPublicUser(user, true), lastSavedAt: db.updatedAt });
      return;
    }

    const request: StoredFriendRequest = {
      id: makeId('fr'),
      fromUserId: user.id,
      toUserId: target.id,
      status: 'pending',
      createdAt: nowIso(),
    };
    db.friendRequests.push(request);
    user.stats.friendsAdded += 1;
    persistDb();

    broadcastEvent('friend:updated', request, [user.id, target.id]);
    broadcastEvent('user:updated', toPublicUser(user, false));
    res.status(201).json({ request, user: toPublicUser(user, true), lastSavedAt: db.updatedAt });
  });

  app.post('/api/friends/:requestId/respond', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;

    const fr = db.friendRequests.find((r) => r.id === req.params.requestId);
    if (!fr || (fr.toUserId !== user.id && fr.fromUserId !== user.id)) {
      res.status(404).json({ error: 'Friend request not found.' });
      return;
    }

    const action = req.body?.action;
    if (action === 'accept' && fr.toUserId === user.id) {
      fr.status = 'accepted';
    } else if (action === 'decline' || action === 'remove') {
      fr.status = 'declined';
    } else {
      res.status(400).json({ error: 'Invalid friend request action.' });
      return;
    }

    persistDb();
    broadcastEvent('friend:updated', fr, [fr.fromUserId, fr.toUserId]);
    res.json({ request: fr, lastSavedAt: db.updatedAt });
  });

  app.post('/api/dms', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;

    const targetUserId = sanitizeText(req.body?.userId, 64);
    const target = db.users.find((u) => u.id === targetUserId);
    if (!target || target.id === user.id) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    let thread = db.dmThreads.find(
      (t) => t.participantIds.includes(user.id) && t.participantIds.includes(target.id)
    );
    if (!thread) {
      const createdAt = nowIso();
      thread = {
        id: makeId('dm'),
        participantIds: [user.id, target.id],
        lastMessageAt: createdAt,
        createdAt,
      };
      db.dmThreads.push(thread);
      persistDb();
      broadcastEvent('dm:created', thread, thread.participantIds);
    }

    res.json({ thread, lastSavedAt: db.updatedAt });
  });

  // --- Messages (Channels & DMs) ---
  app.get('/api/messages/:targetType/:targetId', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;

    const targetType = req.params.targetType === 'dm' ? 'dm' : 'channel';
    const targetId = req.params.targetId;
    const access = userCanAccessTarget(user.id, targetType, targetId);
    if (!access.allowed) {
      res.status(403).json({ error: 'You do not have access to this conversation.' });
      return;
    }

    const list = db.messages
      .filter((m) => m.targetType === targetType && m.targetId === targetId)
      .slice(-200);
    res.json({ messages: list });
  });

  app.post('/api/messages', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;

    const targetType = req.body?.targetType === 'dm' ? 'dm' : 'channel';
    const targetId = sanitizeText(req.body?.targetId, 64);
    const content = sanitizeText(req.body?.content, user.isPlayer || user.isOwner ? 2000 : 1000);
    const gifId = typeof req.body?.gifId === 'string' ? sanitizeText(req.body.gifId, 64) : null;
    let imageUrl: string | null = null;
    if (typeof req.body?.imageUrl === 'string' && req.body.imageUrl.trim()) {
      const candidate = req.body.imageUrl.trim();
      const isValidDataImg =
        /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(candidate) &&
        candidate.length <= 3_500_000;
      const isValidUrl = /^(\/src\/|\/assets\/|https:\/\/)/.test(candidate) && candidate.length <= 500;
      if (!isValidDataImg && !isValidUrl) {
        res.status(400).json({ error: 'Screenshot image is invalid or too large.' });
        return;
      }
      imageUrl = candidate;
    }

    if (!content && !gifId && !imageUrl) {
      res.status(400).json({ error: 'Message cannot be empty.' });
      return;
    }

    const access = userCanAccessTarget(user.id, targetType, targetId);
    if (!access.allowed) {
      res.status(403).json({ error: 'You do not have access to send messages here.' });
      return;
    }

    // Live automated bot jobs inside server text channels (auto-mod + XP leveling)
    let botAlertMsg: StoredMessage | null = null;
    let botLevelMsg: StoredMessage | null = null;
    let updatedServerForBots: StoredServer | null = null;

    if (targetType === 'channel' && content) {
      const server = db.servers.find((s) => s.channels.some((c) => c.id === targetId));
      if (server && Array.isArray(server.bots) && server.bots.length > 0) {
        const isServerAdmin = server.ownerId === user.id || user.isOwner;
        const lower = content.toLowerCase();

        // 1) Moderation bots auto-mod check
        if (!isServerAdmin) {
          const modBot = BOT_CATALOG.find(
            (b) => b.category === 'Moderation' && server.bots!.includes(b.id)
          );
          if (modBot) {
            const cfg = getEffectiveBotConfig(server, modBot);
            if (cfg.enabled && cfg.settings.autoModEnabled && cfg.permissions.manage_messages) {
              const blockedList = (cfg.settings.blockedWords || '')
                .split(',')
                .map((w) => w.trim().toLowerCase())
                .filter(Boolean);
              const hitWord = blockedList.find((w) => lower.includes(w));
              const hitLink = cfg.settings.antiLinks && /https?:\/\/\S+|discord\.gg\/\S+/i.test(content);
              if (hitWord || hitLink) {
                server.botStats = server.botStats || {};
                const prev = server.botStats[user.id] || { xp: 0, level: 1, warns: 0, invites: 0 };
                server.botStats[user.id] = { ...prev, warns: prev.warns + 1 };
                updatedServerForBots = server;

                const reason = hitLink ? 'External links are blocked' : `Blocked word "${hitWord}" detected`;
                if (cfg.settings.strictDelete) {
                  botAlertMsg = {
                    id: makeId('msg'),
                    targetType: 'channel',
                    targetId: cfg.logChannelId && server.channels.some((c) => c.id === cfg.logChannelId) ? cfg.logChannelId : targetId,
                    authorId: 'system',
                    botMeta: { botId: modBot.id, name: modBot.name, color: modBot.color, command: 'auto-mod' },
                    content: `🛡️ **${modBot.name} Auto-Mod** blocked a message from **${user.displayName}** — ${reason}.`,
                    gifId: null,
                    imageUrl: null,
                    reactions: [],
                    createdAt: nowIso(),
                  };
                  db.messages.push(botAlertMsg);
                  persistDb();
                  broadcastEvent('message:created', botAlertMsg, server.memberIds);
                  broadcastEvent('server:updated', server, server.memberIds);
                  res.status(403).json({
                    error: `${modBot.name} blocked your message: ${reason}.`,
                  });
                  return;
                } else {
                  botAlertMsg = {
                    id: makeId('msg'),
                    targetType: 'channel',
                    targetId,
                    authorId: 'system',
                    botMeta: { botId: modBot.id, name: modBot.name, color: modBot.color, command: 'auto-mod' },
                    content: `⚠️ **${modBot.name} Auto-Mod** flagged **${user.displayName}**: ${reason}.`,
                    gifId: null,
                    imageUrl: null,
                    reactions: [],
                    createdAt: nowIso(),
                  };
                }
              }
            }
          }
        }

        // 2) Leveling bots XP tracking
        const lvlBot = BOT_CATALOG.find(
          (b) => b.category === 'Leveling' && server.bots!.includes(b.id)
        );
        if (lvlBot) {
          const cfg = getEffectiveBotConfig(server, lvlBot);
          if (cfg.enabled && cfg.permissions.track_xp) {
            server.botStats = server.botStats || {};
            const prev = server.botStats[user.id] || { xp: 0, level: 1, warns: 0, invites: 0 };
            const gain = cfg.settings.xpPerMessage || 15;
            const nextXp = prev.xp + gain;
            const nextLevel = Math.floor(nextXp / 100) + 1;
            server.botStats[user.id] = { ...prev, xp: nextXp, level: nextLevel };
            updatedServerForBots = server;
            if (nextLevel > prev.level) {
              botLevelMsg = {
                id: makeId('msg'),
                targetType: 'channel',
                targetId,
                authorId: 'system',
                botMeta: { botId: lvlBot.id, name: lvlBot.name, color: lvlBot.color, command: 'level-up' },
                content: `🎉 GG **${user.displayName}**! You reached **Level ${nextLevel}** (${nextXp} XP)!`,
                gifId: null,
                imageUrl: null,
                reactions: [],
                createdAt: nowIso(),
              };
            }
          }
        }
      }
    }

    const msg: StoredMessage = {
      id: makeId('msg'),
      targetType,
      targetId,
      authorId: user.id,
      content,
      gifId,
      imageUrl,
      reactions: [],
      createdAt: nowIso(),
    };
    db.messages.push(msg);
    if (botAlertMsg) db.messages.push(botAlertMsg);
    if (botLevelMsg) db.messages.push(botLevelMsg);

    if (targetType === 'dm') {
      const thread = db.dmThreads.find((t) => t.id === targetId);
      if (thread) thread.lastMessageAt = msg.createdAt;
    }
    user.stats.messagesSent += 1;
    persistDb();

    broadcastEvent('message:created', msg, access.recipients);
    if (botAlertMsg) broadcastEvent('message:created', botAlertMsg, access.recipients);
    if (botLevelMsg) broadcastEvent('message:created', botLevelMsg, access.recipients);
    if (updatedServerForBots) broadcastEvent('server:updated', updatedServerForBots, updatedServerForBots.memberIds);
    broadcastEvent('user:updated', toPublicUser(user, false));
    res.status(201).json({ message: msg, user: toPublicUser(user, true), lastSavedAt: db.updatedAt });
  });

  app.patch('/api/messages/:messageId', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;

    const msg = db.messages.find((m) => m.id === req.params.messageId);
    if (!msg) {
      res.status(404).json({ error: 'Message not found.' });
      return;
    }
    if (msg.authorId !== user.id && !user.isOwner) {
      res.status(403).json({ error: 'You can only edit your own messages.' });
      return;
    }
    const content = sanitizeText(req.body?.content, user.isPlayer || user.isOwner ? 2000 : 1000);
    if (!content) {
      res.status(400).json({ error: 'Message cannot be empty.' });
      return;
    }

    msg.content = content;
    msg.editedAt = nowIso();
    persistDb();

    const access = userCanAccessTarget(user.id, msg.targetType, msg.targetId);
    broadcastEvent('message:updated', msg, access.recipients.length ? access.recipients : undefined);
    res.json({ message: msg, lastSavedAt: db.updatedAt });
  });

  app.delete('/api/messages/:messageId', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;

    const msg = db.messages.find((m) => m.id === req.params.messageId);
    if (!msg) {
      res.status(404).json({ error: 'Message not found.' });
      return;
    }
    if (msg.authorId !== user.id && !user.isOwner) {
      res.status(403).json({ error: 'You can only delete your own messages.' });
      return;
    }

    const access = userCanAccessTarget(user.id, msg.targetType, msg.targetId);
    db.messages = db.messages.filter((m) => m.id !== msg.id);
    persistDb();

    broadcastEvent(
      'message:deleted',
      { messageId: msg.id, targetType: msg.targetType, targetId: msg.targetId },
      access.recipients.length ? access.recipients : undefined
    );
    res.json({ ok: true, lastSavedAt: db.updatedAt });
  });

  app.post('/api/messages/:messageId/react', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;

    const msg = db.messages.find((m) => m.id === req.params.messageId);
    if (!msg) {
      res.status(404).json({ error: 'Message not found.' });
      return;
    }
    const access = userCanAccessTarget(user.id, msg.targetType, msg.targetId);
    if (!access.allowed) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }

    const emoji = sanitizeText(req.body?.emoji, 16);
    if (!emoji) {
      res.status(400).json({ error: 'Emoji required.' });
      return;
    }

    let entry = msg.reactions.find((r) => r.emoji === emoji);
    if (!entry) {
      entry = { emoji, userIds: [user.id] };
      msg.reactions.push(entry);
    } else if (entry.userIds.includes(user.id)) {
      entry.userIds = entry.userIds.filter((id) => id !== user.id);
      if (entry.userIds.length === 0) {
        msg.reactions = msg.reactions.filter((r) => r.emoji !== emoji);
      }
    } else {
      entry.userIds.push(user.id);
    }

    persistDb();
    broadcastEvent('message:updated', msg, access.recipients);
    res.json({ message: msg, lastSavedAt: db.updatedAt });
  });

  // --- Sparks Shop ---
  app.post('/api/shop/buy/:itemId', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;

    const item = db.shopItems.find((i) => i.id === req.params.itemId);
    if (!item) {
      res.status(404).json({ error: 'Shop item not found.' });
      return;
    }
    if (!user.isOwner && item.playerOnly && !user.isPlayer) {
      res.status(403).json({ error: 'This item requires Strike Flare membership (Coming Soon).' });
      return;
    }
    if (item.category !== 'boost' && user.inventory.includes(item.id)) {
      res.status(409).json({ error: 'You already own this item.' });
      return;
    }
    if (!user.isOwner && user.sparks < item.priceSparks) {
      res.status(400).json({ error: `Not enough Sparks. You need ${item.priceSparks - user.sparks} more Sparks.` });
      return;
    }

    if (!user.isOwner) {
      user.sparks -= item.priceSparks;
    }
    if (item.category === 'boost') {
      user.boostTokens += 1;
    } else {
      user.inventory.push(item.id);
      if (item.category === 'frame') user.equippedFrame = item.id;
      if (item.category === 'banner') user.equippedBannerItem = item.id;
      if (item.category === 'name_effect') user.equippedNameEffect = item.id;
      if (item.category === 'badge') user.equippedBadge = item.id;
    }

    persistDb();
    broadcastEvent('user:updated', toPublicUser(user, false));
    res.json({ user: toPublicUser(user, true), item, lastSavedAt: db.updatedAt });
  });

  // --- Quests ---
  app.post('/api/quests/:questId/claim', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;

    const quest = db.quests.find((q) => q.id === req.params.questId && q.active);
    if (!quest) {
      res.status(404).json({ error: 'Quest not found or no longer active.' });
      return;
    }

    const todayKey = new Date().toISOString().slice(0, 10);
    const lastClaim = user.claimedQuests[quest.id];
    if (quest.actionType === 'daily_checkin') {
      if (lastClaim === todayKey) {
        res.status(409).json({ error: 'Daily Check-In already claimed today.' });
        return;
      }
    } else if (lastClaim) {
      res.status(409).json({ error: 'Quest reward already claimed.' });
      return;
    }

    let eligible = true;
    if (quest.actionType === 'send_message') eligible = user.stats.messagesSent >= quest.targetCount;
    if (quest.actionType === 'join_server') eligible = user.stats.serversJoined >= quest.targetCount;
    if (quest.actionType === 'update_profile') eligible = user.stats.profileUpdated;
    if (quest.actionType === 'add_friend') eligible = user.stats.friendsAdded >= quest.targetCount;
    if (quest.actionType === 'play_game') {
      const requiredSeconds = Math.max(1, quest.targetCount) * 60;
      const targetKey = (quest.targetGame || '').trim().toLowerCase();
      const bankedMap = user.gamePlaySeconds || {};
      let playedSeconds = 0;
      if (targetKey && targetKey !== 'any') {
        playedSeconds = bankedMap[targetKey] || 0;
        if (user.currentActivity && user.currentActivity.name.trim().toLowerCase() === targetKey) {
          const startedMs = new Date(user.currentActivity.startedAt).getTime();
          if (Number.isFinite(startedMs) && startedMs > 0) {
            playedSeconds += Math.max(0, Math.min(12 * 3600, Math.floor((Date.now() - startedMs) / 1000)));
          }
        }
      } else {
        playedSeconds = Object.values(bankedMap).reduce((sum, s) => sum + (Number(s) || 0), 0);
        if (user.currentActivity) {
          const startedMs = new Date(user.currentActivity.startedAt).getTime();
          if (Number.isFinite(startedMs) && startedMs > 0) {
            playedSeconds += Math.max(0, Math.min(12 * 3600, Math.floor((Date.now() - startedMs) / 1000)));
          }
        }
      }
      eligible = playedSeconds >= requiredSeconds;
    }

    if (!eligible) {
      res.status(400).json({ error: 'Complete this quest goal first to claim your Sparks.' });
      return;
    }

    const bonusMultiplier = user.isPlayer ? 1.2 : 1.0;
    const reward = Math.round(quest.rewardSparks * bonusMultiplier);
    user.sparks += reward;
    user.claimedQuests[quest.id] = quest.actionType === 'daily_checkin' ? todayKey : nowIso();
    persistDb();

    broadcastEvent('user:updated', toPublicUser(user, false));
    res.json({ user: toPublicUser(user, true), reward, lastSavedAt: db.updatedAt });
  });

  // --- Giveaways ---
  app.post('/api/giveaways/:giveawayId/enter', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;

    const giveaway = db.giveaways.find((g) => g.id === req.params.giveawayId);
    if (!giveaway || giveaway.status !== 'active') {
      res.status(404).json({ error: 'Giveaway is closed or unavailable.' });
      return;
    }
    if (giveaway.entrantIds.includes(user.id)) {
      res.status(409).json({ error: 'You already entered this giveaway.' });
      return;
    }

    giveaway.entrantIds.push(user.id);
    persistDb();
    broadcastEvent('giveaway:updated', giveaway);
    res.json({ giveaway, lastSavedAt: db.updatedAt });
  });

  // --- Owner Claim & Panel Routes ---
  app.post('/api/owner/claim', (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;

    const configuredPasscode = (process.env.STRIKE_OWNER_PASSCODE || '').trim();
    if (!configuredPasscode) {
      res.status(400).json({
        error: 'Set STRIKE_OWNER_PASSCODE in your environment secrets to unlock passcode-based owner claiming.',
      });
      return;
    }
    const provided = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (!safeTimingEqualString(provided, configuredPasscode)) {
      res.status(403).json({ error: 'Incorrect owner passcode.' });
      return;
    }
    user.isOwner = true;
    persistDb();
    broadcastEvent('user:updated', toPublicUser(user, false));
    res.json({ user: toPublicUser(user, true) });
  });

  app.post('/api/owner/shop', (req, res) => {
    if (!requireOwner(req, res)) return;

    const name = sanitizeText(req.body?.name, 60);
    const description = sanitizeText(req.body?.description, 220);
    const category = req.body?.category;
    const rarity = req.body?.rarity;
    const priceSparks = Math.max(0, Math.min(1_000_000, Math.round(Number(req.body?.priceSparks) || 0)));
    const visualKey = sanitizeText(req.body?.visualKey, 48) || 'solar_flare';

    if (!name || !['frame', 'banner', 'name_effect', 'badge', 'boost'].includes(category)) {
      res.status(400).json({ error: 'Provide an item name and valid category.' });
      return;
    }

    const item: StoredShopItem = {
      id: makeId('item'),
      name,
      description: description || `Limited Strike ${category.replace('_', ' ')} item.`,
      category,
      priceSparks,
      rarity: ['common', 'rare', 'epic', 'legendary'].includes(rarity) ? rarity : 'rare',
      visualKey,
      imageUrl: req.body?.imageUrl ? sanitizeImageUrl(req.body.imageUrl) : undefined,
      playerOnly: req.body?.playerOnly === true,
      createdAt: nowIso(),
    };

    db.shopItems.unshift(item);
    persistDb();
    broadcastEvent('shop:updated', db.shopItems);
    res.status(201).json({ item, shopItems: db.shopItems, lastSavedAt: db.updatedAt });
  });

  app.delete('/api/owner/shop/:itemId', (req, res) => {
    if (!requireOwner(req, res)) return;

    db.shopItems = db.shopItems.filter((i) => i.id !== req.params.itemId);
    persistDb();
    broadcastEvent('shop:updated', db.shopItems);
    res.json({ shopItems: db.shopItems, lastSavedAt: db.updatedAt });
  });

  app.post('/api/owner/quests', (req, res) => {
    if (!requireOwner(req, res)) return;

    const title = sanitizeText(req.body?.title, 64);
    const description = sanitizeText(req.body?.description, 220);
    const rewardSparks = Math.max(10, Math.min(100_000, Math.round(Number(req.body?.rewardSparks) || 100)));
    const actionType = [
      'daily_checkin',
      'send_message',
      'join_server',
      'update_profile',
      'add_friend',
      'play_game',
      'custom',
    ].includes(req.body?.actionType)
      ? req.body.actionType
      : 'custom';
    const targetCount = Math.max(1, Math.min(600, Math.round(Number(req.body?.targetCount) || 1)));
    const targetGame = actionType === 'play_game' ? sanitizeText(req.body?.targetGame, 64) || 'Valorant' : undefined;

    if (!title) {
      res.status(400).json({ error: 'Quest title is required.' });
      return;
    }

    const quest: StoredQuest = {
      id: makeId('quest'),
      title,
      description:
        description ||
        (actionType === 'play_game'
          ? `Play ${targetGame} for ${targetCount} minutes on your device to earn Sparks.`
          : 'Complete this quest to earn Sparks.'),
      rewardSparks,
      actionType,
      targetCount,
      ...(targetGame ? { targetGame } : {}),
      active: true,
      createdAt: nowIso(),
    };

    db.quests.unshift(quest);
    persistDb();
    broadcastEvent('quest:updated', db.quests);
    res.status(201).json({ quest, quests: db.quests, lastSavedAt: db.updatedAt });
  });

  app.patch('/api/owner/quests/:questId', (req, res) => {
    if (!requireOwner(req, res)) return;
    const quest = db.quests.find((q) => q.id === req.params.questId);
    if (!quest) {
      res.status(404).json({ error: 'Quest not found.' });
      return;
    }
    if (typeof req.body?.active === 'boolean') quest.active = req.body.active;
    if (typeof req.body?.rewardSparks === 'number') {
      quest.rewardSparks = Math.max(10, Math.min(100_000, Math.round(req.body.rewardSparks)));
    }
    persistDb();
    broadcastEvent('quest:updated', db.quests);
    res.json({ quests: db.quests, lastSavedAt: db.updatedAt });
  });

  app.delete('/api/owner/quests/:questId', (req, res) => {
    if (!requireOwner(req, res)) return;
    db.quests = db.quests.filter((q) => q.id !== req.params.questId);
    persistDb();
    broadcastEvent('quest:updated', db.quests);
    res.json({ quests: db.quests, lastSavedAt: db.updatedAt });
  });

  app.post('/api/owner/giveaways', (req, res) => {
    if (!requireOwner(req, res)) return;

    const title = sanitizeText(req.body?.title, 64);
    const description = sanitizeText(req.body?.description, 220);
    const prizeType = ['sparks', 'item', 'player'].includes(req.body?.prizeType) ? req.body.prizeType : 'sparks';
    const prizeAmount = Math.max(1, Math.min(1_000_000, Math.round(Number(req.body?.prizeAmount) || 500)));
    const prizeItemId = typeof req.body?.prizeItemId === 'string' ? req.body.prizeItemId : null;
    const durationDays = Math.max(1, Math.min(90, Number(req.body?.durationDays) || 3));

    if (!title) {
      res.status(400).json({ error: 'Giveaway title is required.' });
      return;
    }

    const giveaway: StoredGiveaway = {
      id: makeId('gw'),
      title,
      description: description || 'Enter now for a Strike giveaway drop.',
      prizeType,
      prizeAmount,
      prizeItemId: prizeType === 'item' ? prizeItemId : null,
      endsAt: new Date(Date.now() + durationDays * 24 * 60 * 60 * 1000).toISOString(),
      entrantIds: [],
      winnerId: null,
      winnerName: null,
      status: 'active',
      createdAt: nowIso(),
    };

    db.giveaways.unshift(giveaway);

    // Automatically announce new giveaways in every server with GiveawayBot enabled!
    const gwAnnouncements: Array<{ msg: StoredMessage; recipients: string[] }> = [];
    const gwBot = BOT_CATALOG.find((b) => b.id === 'bot_giveawaybot');
    if (gwBot) {
      for (const srv of db.servers) {
        if (!Array.isArray(srv.bots) || !srv.bots.includes('bot_giveawaybot')) continue;
        const cfg = getEffectiveBotConfig(srv, gwBot);
        if (!cfg.enabled) continue;
        const ch =
          srv.channels.find((c) => c.id === cfg.logChannelId && c.type === 'text') ||
          srv.channels.find((c) => c.type === 'text');
        if (!ch) continue;
        const prizeText =
          giveaway.prizeType === 'sparks'
            ? `${giveaway.prizeAmount.toLocaleString()} Sparks`
            : giveaway.prizeType === 'player'
            ? 'StrikeChat Flare Membership'
            : 'Exclusive Shop Item';
        const announceMsg: StoredMessage = {
          id: makeId('msg'),
          targetType: 'channel',
          targetId: ch.id,
          authorId: 'system',
          botMeta: { botId: gwBot.id, name: gwBot.name, color: gwBot.color, command: 'auto-giveaway' },
          content:
            `🎉 **NEW GIVEAWAY: ${giveaway.title}**\n` +
            `${giveaway.description}\n` +
            `• Prize: **${prizeText}**\n` +
            `• Click below or open **Quests & Giveaways** to enter!`,
          gifId: null,
          imageUrl: null,
          reactions: [{ emoji: '🎉', userIds: [] }],
          createdAt: nowIso(),
        };
        db.messages.push(announceMsg);
        gwAnnouncements.push({ msg: announceMsg, recipients: srv.memberIds });
      }
    }

    persistDb();
    broadcastEvent('giveaway:updated', giveaway);
    for (const a of gwAnnouncements) {
      broadcastEvent('message:created', a.msg, a.recipients);
    }
    res.status(201).json({ giveaway, giveaways: db.giveaways, lastSavedAt: db.updatedAt });
  });

  app.post('/api/owner/giveaways/:giveawayId/draw', (req, res) => {
    if (!requireOwner(req, res)) return;

    const giveaway = db.giveaways.find((g) => g.id === req.params.giveawayId);
    if (!giveaway) {
      res.status(404).json({ error: 'Giveaway not found.' });
      return;
    }
    if (giveaway.status === 'ended') {
      res.status(400).json({ error: 'Winner already drawn.' });
      return;
    }
    if (giveaway.entrantIds.length === 0) {
      res.status(400).json({ error: 'No one has entered this giveaway yet.' });
      return;
    }

    const randomIndex = crypto.randomInt(0, giveaway.entrantIds.length);
    const winnerId = giveaway.entrantIds[randomIndex];
    const winner = db.users.find((u) => u.id === winnerId);
    giveaway.status = 'ended';
    giveaway.winnerId = winnerId;
    giveaway.winnerName = winner?.displayName || 'Unknown User';

    if (winner) {
      if (giveaway.prizeType === 'sparks') {
        winner.sparks += giveaway.prizeAmount;
      } else if (giveaway.prizeType === 'player') {
        winner.isPlayer = true;
        winner.playerSince = winner.playerSince || nowIso();
        winner.boostTokens += 2;
      } else if (giveaway.prizeType === 'item' && giveaway.prizeItemId) {
        if (!winner.inventory.includes(giveaway.prizeItemId)) {
          winner.inventory.push(giveaway.prizeItemId);
        }
      }
      broadcastEvent('user:updated', toPublicUser(winner, false));
    }

    persistDb();
    broadcastEvent('giveaway:updated', giveaway);
    res.json({ giveaway, lastSavedAt: db.updatedAt });
  });

  app.delete('/api/owner/giveaways/:giveawayId', (req, res) => {
    if (!requireOwner(req, res)) return;
    db.giveaways = db.giveaways.filter((g) => g.id !== req.params.giveawayId);
    persistDb();
    broadcastEvent('giveaway:deleted', { giveawayId: req.params.giveawayId });
    res.json({ giveaways: db.giveaways, lastSavedAt: db.updatedAt });
  });

  app.post('/api/owner/grant-sparks', (req, res) => {
    if (!requireOwner(req, res)) return;

    const targetUserId = sanitizeText(req.body?.userId, 64);
    const amount = Math.max(-10_000_000, Math.min(10_000_000, Math.round(Number(req.body?.amount) || 0)));
    const target = db.users.find((u) => u.id === targetUserId);
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    target.sparks = Math.max(0, target.sparks + amount);
    persistDb();
    broadcastEvent('user:updated', toPublicUser(target, false));
    res.json({ user: toPublicUser(target, true), lastSavedAt: db.updatedAt });
  });

  app.get('/api/owner/overview', (req, res) => {
    if (!requireOwner(req, res)) return;
    const totalSparks = db.users.reduce((sum, u) => sum + u.sparks, 0);
    res.json({
      stats: {
        users: db.users.length,
        servers: db.servers.length,
        messages: db.messages.length,
        sparksInCirculation: totalSparks,
        onlineUsers: getOnlineUserIds().size,
        activeQuests: db.quests.filter((q) => q.active).length,
        activeGiveaways: db.giveaways.filter((g) => g.status === 'active').length,
        inquiries: db.inquiries.length,
      },
      lastSavedAt: db.updatedAt,
    });
  });

  // --- Public Contact Us & Owner Inquiries ---
  app.post('/api/contact', (req, res) => {
    const name = sanitizeText(req.body?.name, 80);
    const email = sanitizeText(req.body?.email, 160).toLowerCase();
    const subject = sanitizeText(req.body?.subject, 120);
    const message = sanitizeText(req.body?.message, 2000);

    if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !message) {
      res.status(400).json({ error: 'Please provide your name, a valid email, and a message.' });
      return;
    }

    const inquiry: StoredContactInquiry = {
      id: makeId('inq'),
      name,
      email,
      subject: subject || 'General Inquiry',
      message,
      createdAt: nowIso(),
    };
    db.inquiries.unshift(inquiry);
    persistDb();
    res.status(201).json({ ok: true, inquiry });
  });

  app.get('/api/owner/inquiries', (req, res) => {
    if (!requireOwner(req, res)) return;
    res.json({ inquiries: db.inquiries });
  });

  app.delete('/api/owner/inquiries/:inquiryId', (req, res) => {
    if (!requireOwner(req, res)) return;
    db.inquiries = db.inquiries.filter((i) => i.id !== req.params.inquiryId);
    persistDb();
    res.json({ inquiries: db.inquiries });
  });

  // --- Vite middleware in dev / static dist in prod ---
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, allowedHosts: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(
      express.static(distDir, {
        index: false,
        setHeaders: (res, filePath) => {
          if (filePath.endsWith(`${path.sep}sw.js`) || filePath.endsWith(`${path.sep}splash.html`)) {
            res.setHeader('Cache-Control', 'no-cache, max-age=0');
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=2592000');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws, req) => {
    const cookies = parseCookies(req.headers.cookie);
    const token = cookies[SESSION_COOKIE_NAME] || null;
    const user = getUserFromToken(token);
    if (!user) {
      ws.close(1008, 'Authentication required');
      return;
    }

    const set = userSockets.get(user.id) ?? new Set<WebSocket>();
    set.add(ws);
    userSockets.set(user.id, set);

    broadcastEvent('presence:update', { userId: user.id, isOnline: user.status !== 'invisible' });

    // Relay DM WebRTC voice/video call signaling strictly between thread participants
    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw)) as {
          type?: string;
          threadId?: string;
          callType?: 'voice' | 'video';
          signal?: unknown;
        };
        if (!msg || typeof msg.type !== 'string' || !msg.threadId) return;
        const allowedTypes = new Set([
          'call:invite',
          'call:accept',
          'call:decline',
          'call:hangup',
          'call:signal',
        ]);
        if (!allowedTypes.has(msg.type)) return;
        const threadId = sanitizeText(msg.threadId, 64);
        const access = userCanAccessTarget(user.id, 'dm', threadId);
        if (!access.allowed) return;
        const targets = access.recipients.filter((id) => id !== user.id);
        if (targets.length === 0) return;

        broadcastEvent(
          msg.type,
          {
            threadId,
            fromUserId: user.id,
            fromDisplayName: user.displayName,
            fromAvatar: user.avatar,
            callType: msg.callType === 'video' ? 'video' : 'voice',
            signal: msg.signal,
          },
          targets
        );
      } catch {
        // Ignore malformed socket message
      }
    });

    ws.on('close', () => {
      const current = userSockets.get(user.id);
      if (current) {
        current.delete(ws);
        if (current.size === 0) {
          userSockets.delete(user.id);
          // Also clear voice presence
          let changedVoice = false;
          for (const [cid, members] of voicePresence.entries()) {
            if (members.delete(user.id)) {
              changedVoice = true;
              if (members.size === 0) voicePresence.delete(cid);
            }
          }
          if (changedVoice) {
            broadcastEvent('voice:updated', getVoicePresenceObject());
          }
          broadcastEvent('presence:update', { userId: user.id, isOnline: false });
        }
      }
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Strike server listening on http://localhost:${PORT}`);
  });

  const gracefulShutdown = () => {
    wss.clients.forEach((client) => {
      try {
        client.close(1001, 'Server restarting');
      } catch {
        // ignore close error
      }
    });
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on('SIGTERM', gracefulShutdown);
  process.on('SIGINT', gracefulShutdown);
}

startServer().catch((err) => {
  console.error('Failed to start Strike server:', err);
  process.exit(1);
});
