import type {
  BotCatalogItem,
  BotCommandDef,
  BotConfig,
  BotPermissionDef,
  BotSettingsMap,
  ServerItem,
} from '../types';

type BotCategory = BotCatalogItem['category'];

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

function getCategoryDefaultSettings(category: BotCategory): BotSettingsMap {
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
      return { djVolume: 80, djOnly: false };
    case 'Giveaways':
      return { giveawayDurationMins: 60, giveawayMaxEntrants: 250 };
    case 'Fun & Games':
      return { dailyBonus: 100, cooldownSeconds: 5 };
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
    return [{ name: 'guard', usage: '/guard', description: 'Check StrikeGuard shield & auto-mod status.' }, ...base];
  }
  if (botId === 'bot_translator') {
    return [{ name: 'translate', usage: '/translate hi hello', description: 'Quick translation helper card.' }, ...base];
  }
  if (botId === 'bot_invitetracker') {
    return [{ name: 'invites', usage: '/invites', description: 'Show your server invite link & member count.' }, ...base];
  }
  if (botId === 'bot_sesh') {
    return [{ name: 'event', usage: '/event Game Night 9PM', description: 'Post an RSVP game night card.' }, ...base];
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

export const BOT_CATALOG: BotCatalogItem[] = RAW_BOT_LIST.map((b) => ({
  ...b,
  permissions: getCategoryPermissions(b.category),
  commands: getBotCommands(b.id, b.category),
  defaultSettings: getCategoryDefaultSettings(b.category),
}));

export function suggestBotChannel(server: ServerItem, botDef: BotCatalogItem): string {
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

export function buildDefaultBotConfig(botDef: BotCatalogItem, server: ServerItem): BotConfig {
  const permissions: Record<string, boolean> = {};
  for (const p of botDef.permissions) {
    permissions[p.key] = p.locked ? true : p.defaultEnabled;
  }
  return {
    enabled: true,
    logChannelId: suggestBotChannel(server, botDef),
    prefix: botDef.prefix,
    commandAccess: 'everyone',
    permissions,
    settings: { ...botDef.defaultSettings },
    updatedAt: new Date().toISOString(),
  };
}
