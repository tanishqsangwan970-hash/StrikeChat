import type {
  BotCatalogItem,
  BotCommandDef,
  BotConfig,
  BotDashboardModule,
  BotPermissionDef,
  BotSettingsMap,
  ServerItem,
} from '../types';

type BotCategory = BotCatalogItem['category'];

function getCategoryPermissions(category: BotCategory): BotPermissionDef[] {
  const base: BotPermissionDef[] = [
    { key: 'send_messages', label: 'Send Messages', description: 'Post replies, embeds, and interactive panels in text channels.', locked: true, defaultEnabled: true },
    { key: 'use_slash_commands', label: 'Use Slash Commands', description: 'Respond to /commands inside this server.', locked: true, defaultEnabled: true },
    { key: 'embed_links', label: 'Embed Rich Cards', description: 'Format alerts, leaderboards, polls, and panel cards.', defaultEnabled: true },
    { key: 'add_reactions', label: 'Add Reactions', description: 'Attach reaction emojis to polls, giveaways, and role panels.', defaultEnabled: true },
  ];
  switch (category) {
    case 'Moderation':
      return [
        ...base,
        { key: 'manage_messages', label: 'Manage Messages', description: 'Flag or block spam, links, caps, and banned words.', locked: true, defaultEnabled: true },
        { key: 'timeout_members', label: 'Warn & Timeout Members', description: 'Issue warnings and enforce slowmode limits.', defaultEnabled: true },
        { key: 'view_audit_log', label: 'View Audit Log', description: 'Log moderation actions to your chosen channel.', defaultEnabled: true },
        { key: 'manage_roles', label: 'Manage Roles', description: 'Assign reaction roles and verification roles.', defaultEnabled: true },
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
        { key: 'manage_roles', label: 'Assign Level & Reaction Roles', description: 'Celebrate level-ups and reward milestones.', defaultEnabled: true },
        { key: 'send_welcome', label: 'Welcome New Members', description: 'Post welcome cards when users join.', defaultEnabled: true },
      ];
    case 'Giveaways':
      return [
        ...base,
        { key: 'mention_everyone', label: 'Ping Announcements', description: 'Highlight live giveaway winners in chat.', defaultEnabled: true },
        { key: 'manage_events', label: 'Manage Giveaways', description: 'Start, reroll, and end timed giveaways.', locked: true, defaultEnabled: true },
      ];
    case 'Fun & Games':
      return [
        ...base,
        { key: 'economy_drops', label: 'Run Mini-Games', description: 'Enable rolls, coinflips, memes, and daily drops.', locked: true, defaultEnabled: true },
      ];
    case 'Utility':
    default:
      return [
        ...base,
        { key: 'manage_threads', label: 'Manage Tickets & Threads', description: 'Create organized support ticket panels and threads.', locked: true, defaultEnabled: true },
        { key: 'read_history', label: 'Read Message History', description: 'Compute server stats, polls, and translations.', defaultEnabled: true },
        { key: 'manage_roles', label: 'Manage Roles', description: 'Assign roles from verification and reaction panels.', defaultEnabled: true },
      ];
  }
}

function getBotModules(botId: string, category: BotCategory): BotDashboardModule[] {
  const mods: BotDashboardModule[] = ['overview', 'panel_builder'];

  if (category === 'Moderation') {
    mods.push('automod');
  }
  if (botId === 'bot_sapphire' || botId === 'bot_strikeguard' || botId === 'bot_dyno') {
    mods.push('verification');
  }
  if (botId === 'bot_carl' || botId === 'bot_mee6' || botId === 'bot_probot' || botId === 'bot_sapphire' || botId === 'bot_yagpdb') {
    mods.push('reaction_roles');
  }
  if (category === 'Leveling' || botId === 'bot_koya' || botId === 'bot_carl') {
    mods.push('welcome');
  }
  if (category === 'Leveling') {
    mods.push('leveling');
  }
  if (botId === 'bot_tickettool' || botId === 'bot_koya' || botId === 'bot_strikeguard' || botId === 'bot_carl') {
    mods.push('tickets');
  }
  if (category === 'Music') {
    mods.push('music');
  }
  if (category === 'Giveaways' || botId === 'bot_mee6' || botId === 'bot_dyno') {
    mods.push('giveaways');
  }

  mods.push('custom_commands', 'permissions', 'commands', 'audit_log');
  return Array.from(new Set(mods));
}

function getCategoryDefaultSettings(botId: string, name: string, color: string, category: BotCategory): BotSettingsMap {
  const base: BotSettingsMap = {
    panelTitle: `${name} Control Panel`,
    panelDescription: `Official ${name} interactive embed for this server. Customize title, fields, color, footer, and button right from the dashboard!`,
    panelColor: color,
    panelFooter: `Powered by ${name} · StrikeChat Dashboard`,
    panelImageUrl: '',
    panelButtonLabel: category === 'Moderation' ? 'Check Status' : category === 'Music' ? 'Open Queue' : 'Interact',
    panelFields: [
      { name: 'Status', value: 'Online & Active', inline: true },
      { name: 'Prefix', value: 'Slash /', inline: true },
    ],
    welcomeEnabled: category === 'Leveling' || botId === 'bot_koya' || botId === 'bot_carl',
    welcomeTitle: 'Welcome to {server}!',
    welcomeMessage: 'Hey {user}, welcome to **{server}**! Grab your roles, check the rules, and say hi in chat.',
    welcomeColor: color,
    goodbyeEnabled: false,
    goodbyeMessage: '{user} left {server}. Safe travels!',
    levelUpAnnouncements: category === 'Leveling',
    xpPerMessage: 20,
    autoModEnabled: category === 'Moderation',
    antiLinks: false,
    antiSpam: true,
    strictDelete: false,
    blockedWords: 'scam, phishing, free-nitro',
    slowmodeSeconds: 0,
    maxCapsPercent: 80,
    djVolume: 80,
    djOnly: false,
    musicPlaying: false,
    musicQueue: [
      { id: 'trk_1', title: 'Midnight Drift (Lo-Fi)', artist: 'Strike Radio', duration: '3:12', requestedBy: 'AutoDJ' },
      { id: 'trk_2', title: 'Clutch Time Beat', artist: 'Neon Pulse', duration: '2:48', requestedBy: 'AutoDJ' },
    ],
    giveawayDurationMins: 60,
    giveawayMaxEntrants: 250,
    giveawayPrize: '500 Sparks Drop',
    ticketPrefix: 'ticket-',
    ticketPanelTitle: 'Support Tickets',
    ticketPanelText: 'Need help from the staff team? Pick a category below to open a private support ticket.',
    ticketOptions: [
      { id: 'tk_general', emoji: '🎫', label: 'General Support', description: 'Questions about the server or channels.' },
      { id: 'tk_report', emoji: '🛡️', label: 'Report a Member', description: 'Report rule violations privately.' },
      { id: 'tk_partner', emoji: '🤝', label: 'Partnership / Appeal', description: 'Apply for partnerships or ban appeals.' },
    ],
    reactionRoleTitle: 'Self-Assignable Roles',
    reactionRoleText: 'Click a button below to toggle your server roles instantly!',
    reactionRoles: [
      { id: 'rr_gamer', emoji: '🎮', label: 'Gamer', roleColor: '#FF6A00' },
      { id: 'rr_music', emoji: '🎧', label: 'Music Fan', roleColor: '#EC4899' },
      { id: 'rr_events', emoji: '📢', label: 'Events Ping', roleColor: '#0EA5E9' },
      { id: 'rr_lfg', emoji: '⚔️', label: 'Squad LFG', roleColor: '#10B981' },
    ],
    verifyTitle: 'Server Verification',
    verifyText: 'Please read the server rules and click Verify below to unlock all channels and chat with the squad.',
    verifyButtonLabel: '✅ Verify Me',
    customCommands: [
      {
        id: 'cc_welcome',
        trigger: 'rules',
        response: 'Be respectful, no spam or scam links, and have fun with the squad!',
        matchType: 'exact',
        enabled: true,
      },
    ],
    auditLog: [],
    dailyBonus: 100,
    cooldownSeconds: 5,
  };
  return base;
}

function getBotCommands(botId: string, category: BotCategory): BotCommandDef[] {
  const byCategory: Record<BotCategory, BotCommandDef[]> = {
    Moderation: [
      { name: 'warn', usage: '/warn @user reason', description: 'Log an official warning for a member.', adminOnly: true },
      { name: 'automod', usage: '/automod', description: 'Show current auto-mod rules and blocked words.' },
      { name: 'slowmode', usage: '/slowmode 10', description: 'Check or update slowmode interval.', adminOnly: true },
      { name: 'verify', usage: '/verify', description: 'Post the interactive server verification panel.', adminOnly: true },
      { name: 'roles', usage: '/roles', description: 'Post the self-assignable reaction roles panel.', adminOnly: true },
    ],
    Leveling: [
      { name: 'rank', usage: '/rank', description: 'View your current server level, XP, and rank bar.' },
      { name: 'welcome', usage: '/welcome', description: 'Preview the configured welcome embed card.' },
      { name: 'levels', usage: '/levels', description: 'Show top XP grinders in this server.' },
    ],
    Music: [
      { name: 'play', usage: '/play song name', description: 'Queue a track in the voice lounge.' },
      { name: 'queue', usage: '/queue', description: 'View current music queue & volume controls.' },
      { name: 'skip', usage: '/skip', description: 'Skip to the next track in queue.' },
    ],
    Giveaways: [
      { name: 'giveaway', usage: '/giveaway Prize Name', description: 'Post a live interactive giveaway card.', adminOnly: true },
      { name: 'rollwinner', usage: '/rollwinner', description: 'Pick a random winner from this server.', adminOnly: true },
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
      { name: 'ticketpanel', usage: '/ticketpanel', description: 'Post the interactive Ticket Tool panel.', adminOnly: true },
      { name: 'poll', usage: '/poll Question?', description: 'Post a community yes/no live poll.' },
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
  slug: string;
  name: string;
  tag: string;
  category: BotCategory;
  description: string;
  websiteLabel: string;
  color: string;
  prefix: string;
  statusText: string;
}> = [
  { id: 'bot_strikeguard', slug: 'strikeguard', name: 'StrikeGuard', tag: '0001', category: 'Moderation', description: 'Official Strike anti-spam, link filtering, verification panels, and raid shield.', websiteLabel: 'strikeguard.strikechat.app', color: '#FF6A00', prefix: '/guard', statusText: 'Watching over server' },
  { id: 'bot_mee6', slug: 'mee6', name: 'MEE6', tag: '4876', category: 'Leveling', description: 'Welcome cards, XP leveling, reaction roles, custom commands, and auto-mod.', websiteLabel: 'mee6.strikechat.app', color: '#3B82F6', prefix: '!', statusText: 'mee6.xyz · /rank' },
  { id: 'bot_carl', slug: 'carl-bot', name: 'Carl-bot', tag: '1536', category: 'Moderation', description: 'Reaction roles, custom embeds, starboard, welcome messages, and auto-mod.', websiteLabel: 'carl.strikechat.app', color: '#10B981', prefix: '?', statusText: 'carl.gg · /roles' },
  { id: 'bot_dyno', slug: 'dyno', name: 'Dyno', tag: '3861', category: 'Moderation', description: 'Auto-moderation, slowmode, warnings, custom commands, and moderation logs.', websiteLabel: 'dyno.strikechat.app', color: '#2563EB', prefix: '?', statusText: 'dyno.gg · /automod' },
  { id: 'bot_probot', slug: 'probot', name: 'ProBot', tag: '5828', category: 'Leveling', description: 'Custom welcome banners, credits, XP leveling, reaction roles, and anti-raid.', websiteLabel: 'probot.strikechat.app', color: '#6366F1', prefix: '#', statusText: 'probot.io · /welcome' },
  { id: 'bot_jockie', slug: 'jockie-music', name: 'Jockie Music', tag: '6206', category: 'Music', description: 'Voice lounge music queue and multi-room playback controls.', websiteLabel: 'jockie.strikechat.app', color: '#EC4899', prefix: 'm!', statusText: 'Listening to /play' },
  { id: 'bot_fredboat', slug: 'fredboat', name: 'FredBoat', tag: '1844', category: 'Music', description: 'High-quality playlists and queue management for voice channels.', websiteLabel: 'fredboat.strikechat.app', color: '#F59E0B', prefix: ';;', statusText: 'DJ ready · /queue' },
  { id: 'bot_rythm', slug: 'rythm', name: 'Rythm', tag: '3722', category: 'Music', description: 'Seamless chill beats and DJ queues inside Strike voice lounges.', websiteLabel: 'rythm.strikechat.app', color: '#71717A', prefix: '!', statusText: 'Playing beats · /play' },
  { id: 'bot_tickettool', slug: 'ticket-tool', name: 'Ticket Tool', tag: '4843', category: 'Utility', description: 'Private support ticket panels, ticket categories, and organized help queues.', websiteLabel: 'tickettool.strikechat.app', color: '#0EA5E9', prefix: '$', statusText: 'tickettool.xyz · /ticket' },
  { id: 'bot_giveawaybot', slug: 'giveawaybot', name: 'GiveawayBot', tag: '5381', category: 'Giveaways', description: 'Automated timed giveaways with interactive entry buttons and winner rolls.', websiteLabel: 'giveawaybot.strikechat.app', color: '#EF4444', prefix: 'g!', statusText: '🎉 /giveaway' },
  { id: 'bot_arcane', slug: 'arcane', name: 'Arcane', tag: '7800', category: 'Leveling', description: 'Voice and text XP leaderboards with automatic role rewards.', websiteLabel: 'arcane.strikechat.app', color: '#8B5CF6', prefix: '/', statusText: 'arcane.bot · /levels' },
  { id: 'bot_tatsu', slug: 'tatsu', name: 'Tatsu', tag: '1720', category: 'Leveling', description: 'Reputation points, customizable profile cards, and server quests.', websiteLabel: 'tatsu.strikechat.app', color: '#14B8A6', prefix: 't!', statusText: 'tatsu.gg · /rank' },
  { id: 'bot_mudae', slug: 'mudae', name: 'Mudae', tag: '0807', category: 'Fun & Games', description: 'Collectible game and anime character rolls with server trading.', websiteLabel: 'mudae.strikechat.app', color: '#F43F5E', prefix: '$', statusText: 'Rolling · /roll' },
  { id: 'bot_dankmemer', slug: 'dank-memer', name: 'Dank Memer', tag: '5192', category: 'Fun & Games', description: 'Memes, trivia battles, mini-games, and fun economy drops.', websiteLabel: 'dankmemer.strikechat.app', color: '#22C55E', prefix: 'pls', statusText: 'Posting /meme' },
  { id: 'bot_owo', slug: 'owo', name: 'OwO', tag: '8456', category: 'Fun & Games', description: 'Hunt pets, coinflip battles, daily streaks, and squad challenges.', websiteLabel: 'owo.strikechat.app', color: '#A855F7', prefix: 'owo', statusText: 'owo /daily' },
  { id: 'bot_epicrpg', slug: 'epic-rpg', name: 'Epic RPG', tag: '5559', category: 'Fun & Games', description: 'Text-based RPG adventures, boss raids, dungeons, and loot.', websiteLabel: 'epicrpg.strikechat.app', color: '#D97706', prefix: 'rpg', statusText: 'Dungeon ready' },
  { id: 'bot_koya', slug: 'koya', name: 'Koya', tag: '3492', category: 'Utility', description: 'Multi-purpose welcome cards, ticket panels, moderation, and handy commands.', websiteLabel: 'koya.strikechat.app', color: '#06B6D4', prefix: '^^', statusText: 'koya.gg · /welcome' },
  { id: 'bot_sesh', slug: 'sesh', name: 'Sesh', tag: '8088', category: 'Utility', description: 'Game night scheduler, timezone reminders, and RSVP event cards.', websiteLabel: 'sesh.strikechat.app', color: '#EA580C', prefix: '/', statusText: 'sesh.fyi · /event' },
  { id: 'bot_invitetracker', slug: 'invite-tracker', name: 'Invite Tracker', tag: '3911', category: 'Utility', description: 'Track invite links, top recruiters, and new member joins.', websiteLabel: 'invites.strikechat.app', color: '#0284C7', prefix: '/', statusText: 'Tracking /invites' },
  { id: 'bot_statbot', slug: 'statbot', name: 'Statbot', tag: '3472', category: 'Utility', description: 'Server analytics covering messages, voice time, and growth.', websiteLabel: 'statbot.strikechat.app', color: '#4F46E5', prefix: 's?', statusText: 'Analyzing /stats' },
  { id: 'bot_yagpdb', slug: 'yagpdb', name: 'YAGPDB', tag: '8760', category: 'Moderation', description: 'Advanced auto-mod, reaction roles, custom commands, and feeds.', websiteLabel: 'yagpdb.strikechat.app', color: '#64748B', prefix: '-', statusText: 'yagpdb.xyz' },
  { id: 'bot_sapphire', slug: 'sapphire', name: 'Sapphire', tag: '6723', category: 'Moderation', description: 'Verification gates, reaction menus, custom embeds, and clean templates.', websiteLabel: 'sapphire.strikechat.app', color: '#38BDF8', prefix: '/', statusText: 'sapph.xyz · /verify' },
  { id: 'bot_pollbot', slug: 'pollbot', name: 'PollBot', tag: '2201', category: 'Utility', description: 'Quick yes/no and multi-choice live community polls for any channel.', websiteLabel: 'pollbot.strikechat.app', color: '#F97316', prefix: '/poll', statusText: 'Running /poll' },
  { id: 'bot_translator', slug: 'translator', name: 'Translator', tag: '9042', category: 'Utility', description: 'Fast message translation helper for global squads.', websiteLabel: 'translate.strikechat.app', color: '#059669', prefix: '/tr', statusText: '/translate ready' },
];

export const BOT_CATALOG: BotCatalogItem[] = RAW_BOT_LIST.map((b) => ({
  ...b,
  verified: true,
  modules: getBotModules(b.id, b.category),
  permissions: getCategoryPermissions(b.category),
  commands: getBotCommands(b.id, b.category),
  defaultSettings: getCategoryDefaultSettings(b.id, b.name, b.color, b.category),
}));

export function getBotById(botId: string): BotCatalogItem | undefined {
  return BOT_CATALOG.find((b) => b.id === botId || b.slug === botId);
}

export function getBotDashboardHash(serverId: string, bot: BotCatalogItem): string {
  return `#/dashboard/${encodeURIComponent(serverId)}/${encodeURIComponent(bot.slug)}`;
}

export function getBotDashboardDisplayUrl(serverId: string, bot: BotCatalogItem): string {
  return `${bot.websiteLabel}/manage/${serverId.replace(/^srv_/, '').slice(0, 8)}`;
}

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
    scope: 'all',
    activeChannelIds: [],
    prefix: botDef.prefix,
    commandAccess: 'everyone',
    permissions,
    settings: { ...botDef.defaultSettings },
    updatedAt: new Date().toISOString(),
  };
}
