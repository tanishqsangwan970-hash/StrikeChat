import {
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import type {
  BotAuditEntry,
  BotCatalogItem,
  BotConfig,
  BotMusicTrack,
  MessageBotEmbed,
  MessageBotMeta,
  MessageBotPanel,
  MessageItem,
  PublicUser,
  ServerItem,
} from '../types';
import { BOT_CATALOG, getBotById, suggestBotChannel } from './bots';
import { doesBotApplyToChannel, getBotPublishChannelIds } from './permissions';
import { db } from './firebase';

// In-memory slowmode tracker per server:channel:user
const slowmodeLastSent = new Map<string, number>();

function makeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${rand}`;
}

export type PublishPanelKind =
  | 'custom_embed'
  | 'ticket'
  | 'reaction_roles'
  | 'verify'
  | 'welcome'
  | 'giveaway'
  | 'music'
  | 'status';

function replaceTemplateVars(text: string, user: PublicUser, server: ServerItem): string {
  return text
    .replace(/\{user\}/gi, `@${user.displayName}`)
    .replace(/\{username\}/gi, user.username)
    .replace(/\{server\}/gi, server.name)
    .replace(/\{members\}/gi, String(server.memberIds.length));
}

export function appendAudit(
  config: BotConfig,
  action: string,
  actor: string,
  detail: string
): BotConfig {
  const entry: BotAuditEntry = {
    id: makeId('aud'),
    action,
    actor,
    detail: detail.slice(0, 220),
    createdAt: new Date().toISOString(),
  };
  const existing = Array.isArray(config.settings.auditLog) ? config.settings.auditLog : [];
  return {
    ...config,
    settings: {
      ...config.settings,
      auditLog: [entry, ...existing].slice(0, 25),
    },
    updatedAt: new Date().toISOString(),
  };
}

export function getEffectiveBotConfig(server: ServerItem, bot: BotCatalogItem): BotConfig {
  const existing = server.botConfigs?.[bot.id];
  const permissions: Record<string, boolean> = {};
  for (const p of bot.permissions) {
    permissions[p.key] = p.locked ? true : (existing?.permissions?.[p.key] ?? p.defaultEnabled);
  }
  return {
    enabled: existing?.enabled ?? true,
    logChannelId: existing?.logChannelId || suggestBotChannel(server, bot),
    scope: existing?.scope === 'selected' ? 'selected' : 'all',
    activeChannelIds: Array.isArray(existing?.activeChannelIds)
      ? existing!.activeChannelIds!.filter((id) => typeof id === 'string')
      : [],
    prefix: existing?.prefix || bot.prefix,
    commandAccess: existing?.commandAccess === 'owner' ? 'owner' : 'everyone',
    permissions,
    settings: {
      ...bot.defaultSettings,
      ...(existing?.settings || {}),
    },
    updatedAt: existing?.updatedAt || new Date().toISOString(),
  };
}

export async function postRichBotMessage(
  authorUid: string,
  serverId: string,
  channelId: string,
  bot: BotCatalogItem,
  content: string,
  opts?: {
    command?: string;
    embed?: MessageBotEmbed;
    panel?: MessageBotPanel;
    initialReactions?: Array<{ emoji: string; userIds: string[] }>;
  }
): Promise<MessageItem> {
  const msgId = makeId('msg');
  const colPath = `servers/${serverId}/messages`;
  const botMeta: MessageBotMeta = {
    botId: bot.id,
    name: bot.name,
    color: bot.color,
    verified: bot.verified,
    ...(opts?.command ? { command: opts.command } : {}),
    ...(opts?.embed ? { embed: opts.embed } : {}),
    ...(opts?.panel ? { panel: opts.panel } : {}),
  };
  const safeContent = content.slice(0, 4000);
  const reactions = (opts?.initialReactions || []).slice(0, 50);

  await setDoc(doc(db, colPath, msgId), {
    id: msgId,
    targetType: 'channel',
    targetId: channelId,
    serverId,
    authorId: authorUid,
    content: safeContent,
    gifId: null,
    imageUrl: null,
    botMeta,
    reactions,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  return {
    id: msgId,
    targetType: 'channel',
    targetId: channelId,
    authorId: authorUid,
    content: safeContent,
    botMeta,
    reactions,
    createdAt: new Date().toISOString(),
  };
}

export function buildPanelPayload(
  bot: BotCatalogItem,
  config: BotConfig,
  server: ServerItem,
  user: PublicUser,
  kind: PublishPanelKind,
  customArg?: string
): {
  content: string;
  command: string;
  embed: MessageBotEmbed;
  panel: MessageBotPanel;
  initialReactions?: Array<{ emoji: string; userIds: string[] }>;
} {
  const s = config.settings;

  switch (kind) {
    case 'ticket': {
      const options =
        Array.isArray(s.ticketOptions) && s.ticketOptions.length > 0
          ? s.ticketOptions
          : bot.defaultSettings.ticketOptions || [];
      return {
        content: '',
        command: 'ticket-panel',
        embed: {
          title: s.ticketPanelTitle || 'Support Tickets',
          description:
            s.ticketPanelText ||
            'Need help from our team? Click a button below to open a ticket.',
          color: bot.color,
          footer: `${bot.name} Ticket System · Prefix: ${s.ticketPrefix || 'ticket-'}`,
          fields: options.map((opt) => ({
            name: `${opt.emoji} ${opt.label}`,
            value: opt.description || 'Staff will respond shortly.',
            inline: true,
          })),
        },
        panel: {
          kind: 'ticket',
          title: s.ticketPanelTitle || 'Support Tickets',
          buttonLabel: 'Open Support Ticket',
          ticketOptions: options,
        },
      };
    }

    case 'reaction_roles': {
      const roles =
        Array.isArray(s.reactionRoles) && s.reactionRoles.length > 0
          ? s.reactionRoles
          : bot.defaultSettings.reactionRoles || [];
      return {
        content: '',
        command: 'roles-panel',
        embed: {
          title: s.reactionRoleTitle || 'Self-Assignable Roles',
          description:
            s.reactionRoleText || 'Click any button below to toggle your server role.',
          color: bot.color,
          footer: `${bot.name} Reaction Roles · Live Sync`,
          fields: roles.map((r) => ({
            name: `${r.emoji} ${r.label}`,
            value: 'Click button below to claim/remove',
            inline: true,
          })),
        },
        panel: {
          kind: 'reaction_roles',
          title: s.reactionRoleTitle || 'Self-Assignable Roles',
          reactionRoles: roles,
        },
      };
    }

    case 'verify':
      return {
        content: '',
        command: 'verify-panel',
        embed: {
          title: s.verifyTitle || 'Server Verification',
          description:
            s.verifyText ||
            'Click the Verify button below to confirm you read the rules and unlock chat.',
          color: '#10B981',
          footer: `${bot.name} Verification Gate`,
          fields: [
            { name: 'Server', value: server.name, inline: true },
            { name: 'Members', value: String(server.memberIds.length), inline: true },
          ],
        },
        panel: {
          kind: 'verify',
          title: s.verifyTitle || 'Server Verification',
          buttonLabel: s.verifyButtonLabel || '✅ Verify Me',
        },
      };

    case 'welcome':
      return {
        content: '',
        command: 'welcome',
        embed: {
          title: replaceTemplateVars(s.welcomeTitle || 'Welcome to {server}!', user, server),
          description: replaceTemplateVars(
            s.welcomeMessage || 'Welcome {user} to {server}! Check the rules and say hi.',
            user,
            server
          ),
          color: s.welcomeColor || bot.color,
          footer: `Member #${server.memberIds.length} · ${bot.name} Welcome System`,
          fields: [
            { name: 'Member', value: user.displayName, inline: true },
            { name: 'Total Members', value: String(server.memberIds.length), inline: true },
          ],
        },
        panel: {
          kind: 'welcome',
          title: 'Welcome Card',
        },
      };

    case 'giveaway': {
      const mins = Math.max(1, Number(s.giveawayDurationMins) || 60);
      const prize = customArg || s.giveawayPrize || '500 Sparks Drop';
      const endsAt = new Date(Date.now() + mins * 60_000).toISOString();
      return {
        content: '',
        command: 'giveaway',
        embed: {
          title: `🎉 GIVEAWAY: ${prize}`,
          description: `Hosted by **${user.displayName}**.\nClick **Enter Giveaway** below to join! Max entrants: **${s.giveawayMaxEntrants ?? 250}**.`,
          color: '#EF4444',
          footer: `${bot.name} · Ends in ${mins} min${mins === 1 ? '' : 's'}`,
          fields: [
            { name: 'Prize', value: prize, inline: true },
            { name: 'Hosted By', value: user.displayName, inline: true },
            { name: 'Duration', value: `${mins} min`, inline: true },
          ],
        },
        panel: {
          kind: 'giveaway',
          title: prize,
          buttonLabel: '🎉 Enter Giveaway',
          giveawayPrize: prize,
          giveawayEndsAt: endsAt,
          giveawayStatus: 'active',
        },
      };
    }

    case 'music': {
      const queue =
        Array.isArray(s.musicQueue) && s.musicQueue.length > 0
          ? s.musicQueue
          : bot.defaultSettings.musicQueue || [];
      const current = queue[0] || {
        id: 'trk_idle',
        title: 'Queue Empty',
        artist: 'Use /play song name',
        duration: '0:00',
        requestedBy: user.displayName,
      };
      return {
        content: '',
        command: 'music-panel',
        embed: {
          title: s.musicPlaying ? `🎵 Now Playing: ${current.title}` : `🎧 Music Queue (${queue.length} tracks)`,
          description:
            queue.length > 0
              ? queue
                  .slice(0, 5)
                  .map((t, idx) => `${idx === 0 ? '▶️' : `${idx + 1}.`} **${t.title}** — ${t.artist} \`${t.duration}\``)
                  .join('\n')
              : 'Use `/play song name` or add tracks in the Music Dashboard!',
          color: bot.color,
          footer: `${bot.name} · Volume ${s.djVolume ?? 80}%${s.djOnly ? ' · DJ Only' : ''}`,
          fields: [
            { name: 'Volume', value: `${s.djVolume ?? 80}%`, inline: true },
            { name: 'Status', value: s.musicPlaying ? 'Playing' : 'Ready', inline: true },
            { name: 'Queued', value: String(queue.length), inline: true },
          ],
        },
        panel: {
          kind: 'music',
          title: current.title,
          track: current,
        },
      };
    }

    case 'custom_embed':
      return {
        content: '',
        command: 'panel',
        embed: {
          title: replaceTemplateVars(s.panelTitle || `${bot.name} Panel`, user, server),
          description: replaceTemplateVars(
            s.panelDescription || bot.description,
            user,
            server
          ),
          color: s.panelColor || bot.color,
          footer: s.panelFooter || `${bot.name} · Custom Dashboard Panel`,
          imageUrl: s.panelImageUrl || undefined,
          fields: Array.isArray(s.panelFields)
            ? s.panelFields.filter((f) => f.name.trim() && f.value.trim()).slice(0, 10)
            : [],
        },
        panel: {
          kind: 'custom_embed',
          title: s.panelTitle || `${bot.name} Panel`,
          buttonLabel: s.panelButtonLabel || undefined,
        },
      };

    case 'status':
    default:
      return {
        content: '',
        command: 'status',
        embed: {
          title: `${bot.name} is Online`,
          description: `Connected to **${server.name}** and configured via Dashboard. Click my name or avatar anytime to open my **Dashboard Link**.`,
          color: bot.color,
          footer: `${bot.websiteLabel} · Verified APP`,
          fields: [
            { name: 'Category', value: bot.category, inline: true },
            { name: 'Prefix', value: config.prefix || bot.prefix, inline: true },
            { name: 'Commands', value: String(bot.commands.length), inline: true },
          ],
        },
        panel: {
          kind: 'status',
          title: `${bot.name} Status`,
        },
      };
  }
}

export function getSignaturePanelKind(bot: BotCatalogItem): PublishPanelKind {
  if (bot.id === 'bot_tickettool') return 'ticket';
  if (bot.id === 'bot_carl') return 'reaction_roles';
  if (bot.id === 'bot_sapphire') return 'verify';
  if (bot.category === 'Giveaways') return 'giveaway';
  if (bot.category === 'Music') return 'music';
  if (bot.category === 'Leveling' || bot.id === 'bot_koya') return 'welcome';
  return 'custom_embed';
}

export async function publishBotPanelToChannel(
  user: PublicUser,
  server: ServerItem,
  botId: string,
  channelId: string,
  kind: PublishPanelKind,
  customArg?: string
): Promise<MessageItem> {
  const bot = getBotById(botId);
  if (!bot) throw new Error('Bot not found.');
  const ch = server.channels.find((c) => c.id === channelId && c.type === 'text');
  if (!ch) throw new Error('Select a valid text channel.');
  const config = getEffectiveBotConfig(server, bot);
  const payload = buildPanelPayload(bot, config, server, user, kind, customArg);
  return postRichBotMessage(user.id, server.id, ch.id, bot, payload.content, {
    command: payload.command,
    embed: payload.embed,
    panel: payload.panel,
    initialReactions: payload.initialReactions,
  });
}

// --- Real Pre-Message Auto-Mod Check ---
export async function checkAndEnforceAutoMod(
  user: PublicUser,
  server: ServerItem,
  channelId: string,
  content: string
): Promise<{ blocked: boolean; reason?: string }> {
  const trimmed = content.trim();
  if (!trimmed || trimmed.startsWith('/')) return { blocked: false };
  const isOwner = server.ownerId === user.id || user.isOwner;
  if (isOwner) return { blocked: false };

  const installedIds = server.bots || [];
  const modBots = BOT_CATALOG.filter(
    (b) => installedIds.includes(b.id) && b.category === 'Moderation'
  );
  if (modBots.length === 0) return { blocked: false };

  for (const bot of modBots) {
    const cfg = getEffectiveBotConfig(server, bot);
    if (!cfg.enabled || !cfg.settings.autoModEnabled) continue;
    if (!doesBotApplyToChannel(cfg, channelId)) continue;

    let violation: string | null = null;

    // 0. Slowmode enforcement
    const slowmodeSec = Number(cfg.settings.slowmodeSeconds) || 0;
    if (slowmodeSec > 0) {
      const key = `${server.id}:${channelId}:${user.id}`;
      const lastMs = slowmodeLastSent.get(key) || 0;
      const nowMs = Date.now();
      const elapsedSec = (nowMs - lastMs) / 1000;
      if (lastMs > 0 && elapsedSec < slowmodeSec) {
        const wait = Math.max(1, Math.ceil(slowmodeSec - elapsedSec));
        return {
          blocked: true,
          reason: `${bot.name} slowmode: wait ${wait}s before sending another message.`,
        };
      }
      slowmodeLastSent.set(key, nowMs);
    }

    // 1. Blocked words
    const words = (cfg.settings.blockedWords || '')
      .split(',')
      .map((w) => w.trim().toLowerCase())
      .filter(Boolean);
    const lower = trimmed.toLowerCase();
    const matchedWord = words.find((w) => lower.includes(w));
    if (matchedWord) {
      violation = `Blocked word detected (\`${matchedWord}\`)`;
    }

    // 2. Anti-links
    if (!violation && cfg.settings.antiLinks) {
      if (/(https?:\/\/|discord\.gg\/|www\.)/i.test(trimmed)) {
        violation = 'External links are blocked in this server';
      }
    }

    // 3. Caps filter
    if (!violation && trimmed.length >= 12 && (cfg.settings.maxCapsPercent ?? 80) < 100) {
      const letters = trimmed.replace(/[^a-zA-Z]/g, '');
      if (letters.length >= 10) {
        const upperCount = letters.replace(/[^A-Z]/g, '').length;
        const pct = Math.round((upperCount / letters.length) * 100);
        if (pct >= (cfg.settings.maxCapsPercent ?? 80)) {
          violation = `Excessive caps (${pct}% uppercase)`;
        }
      }
    }

    if (violation) {
      // Increment warning in botStats (allowed for server members in firestore.rules)
      const prevStats = server.botStats?.[user.id] || { xp: 0, level: 1, warns: 0, invites: 0 };
      const nextWarns = (prevStats.warns || 0) + 1;
      const nextBotStats = {
        ...(server.botStats || {}),
        [user.id]: { ...prevStats, warns: nextWarns },
      };
      try {
        await updateDoc(doc(db, 'servers', server.id), {
          botStats: nextBotStats,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // non-fatal
      }

      const logChannelId =
        server.channels.find((c) => c.id === cfg.logChannelId && c.type === 'text')?.id || channelId;

      await postRichBotMessage(user.id, server.id, logChannelId, bot, '', {
        command: 'automod',
        embed: {
          title: `🛡️ Auto-Mod Alert (${cfg.settings.strictDelete ? 'Message Blocked' : 'Warning'})`,
          description: `**${user.displayName}** triggered Auto-Mod: ${violation}.`,
          color: '#EF4444',
          footer: `${bot.name} Auto-Moderation · Warning #${nextWarns}`,
          fields: [
            { name: 'Member', value: user.displayName, inline: true },
            { name: 'Total Warns', value: String(nextWarns), inline: true },
          ],
        },
        panel: { kind: 'automod_alert' },
      });

      if (cfg.settings.strictDelete) {
        return {
          blocked: true,
          reason: `${bot.name} blocked your message: ${violation}.`,
        };
      }
      return { blocked: false };
    }
  }
  return { blocked: false };
}

// --- Real Post-Message Hooks: XP/Leveling & Custom Commands ---
export async function runPostMessageBotHooks(
  user: PublicUser,
  server: ServerItem,
  channelId: string,
  content: string
): Promise<void> {
  const trimmed = content.trim();
  if (!trimmed || trimmed.startsWith('/')) return;

  const installedIds = server.bots || [];
  if (installedIds.length === 0) return;

  const installedBots = BOT_CATALOG.filter((b) => installedIds.includes(b.id));

  // 1. Custom Commands / Auto-Responders across all active bots
  const lower = trimmed.toLowerCase();
  for (const bot of installedBots) {
    const cfg = getEffectiveBotConfig(server, bot);
    if (!cfg.enabled || !doesBotApplyToChannel(cfg, channelId)) continue;
    const cmds = Array.isArray(cfg.settings.customCommands) ? cfg.settings.customCommands : [];
    for (const cc of cmds) {
      if (!cc.enabled || !cc.trigger.trim() || !cc.response.trim()) continue;
      const trig = cc.trigger.trim().toLowerCase();
      const prefix = (cfg.prefix || bot.prefix || '!').toLowerCase();
      const hit =
        cc.matchType === 'contains'
          ? lower.includes(trig)
          : cc.matchType === 'exact' && (lower === trig || lower === `${prefix}${trig}`);
      if (hit) {
        await postRichBotMessage(user.id, server.id, channelId, bot, '', {
          command: cc.trigger,
          embed: {
            description: replaceTemplateVars(cc.response, user, server),
            color: bot.color,
            footer: `${bot.name} Custom Command`,
          },
          panel: { kind: 'custom_embed' },
        });
        break;
      }
    }
  }

  // 2. XP & Leveling (first active Leveling bot applying to this channel)
  const levelBot = installedBots.find((b) => {
    if (b.category !== 'Leveling') return false;
    const c = getEffectiveBotConfig(server, b);
    return c.enabled && doesBotApplyToChannel(c, channelId);
  });
  if (levelBot) {
    const cfg = getEffectiveBotConfig(server, levelBot);
    const gain = Math.max(1, Math.min(200, Number(cfg.settings.xpPerMessage) || 20));
    const prev = server.botStats?.[user.id] || { xp: 0, level: 1, warns: 0, invites: 0 };
    const nextXp = (prev.xp || 0) + gain;
    const nextLevel = Math.floor(nextXp / 100) + 1;
    const leveledUp = nextLevel > (prev.level || 1);
    const nextBotStats = {
      ...(server.botStats || {}),
      [user.id]: { ...prev, xp: nextXp, level: nextLevel },
    };
    try {
      await updateDoc(doc(db, 'servers', server.id), {
        botStats: nextBotStats,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // non-fatal
    }
    if (leveledUp && cfg.settings.levelUpAnnouncements) {
      const targetCh =
        server.channels.find((c) => c.id === cfg.logChannelId && c.type === 'text')?.id || channelId;
      await postRichBotMessage(user.id, server.id, targetCh, levelBot, '', {
        command: 'level-up',
        embed: {
          title: `⬆️ Level Up! ${user.displayName} reached Level ${nextLevel}`,
          description: `Keep chatting in **${server.name}** to climb the XP leaderboard!`,
          color: levelBot.color,
          footer: `${levelBot.name} Leveling · ${nextXp} Total XP`,
          fields: [
            { name: 'Level', value: String(nextLevel), inline: true },
            { name: 'Total XP', value: String(nextXp), inline: true },
          ],
        },
        panel: { kind: 'level_up' },
      });
    }
  }
}

// --- Automatic Welcome Bot Trigger (fires on member join) ---
export async function runMemberJoinBotHooks(
  member: PublicUser,
  server: ServerItem,
  authorUid: string = member.id
): Promise<void> {
  const installedIds = server.bots || [];
  if (installedIds.length === 0) return;

  const welcomeBots = BOT_CATALOG.filter((b) => installedIds.includes(b.id) && b.modules.includes('welcome'));
  for (const bot of welcomeBots) {
    const cfg = getEffectiveBotConfig(server, bot);
    if (!cfg.enabled || cfg.settings.welcomeEnabled === false) continue;

    const targetIds = getBotPublishChannelIds(cfg, server);
    const payload = buildPanelPayload(bot, cfg, server, member, 'welcome');
    for (const chId of targetIds) {
      try {
        await postRichBotMessage(authorUid, server.id, chId, bot, payload.content, {
          command: 'welcome',
          embed: payload.embed,
          panel: payload.panel,
        });
      } catch {
        // non-fatal per channel
      }
    }
  }
}

// --- Automatic Goodbye Bot Trigger (fires before member leaves) ---
export async function runMemberLeaveBotHooks(
  member: PublicUser,
  server: ServerItem
): Promise<void> {
  const installedIds = server.bots || [];
  if (installedIds.length === 0) return;

  const welcomeBots = BOT_CATALOG.filter((b) => installedIds.includes(b.id) && b.modules.includes('welcome'));
  for (const bot of welcomeBots) {
    const cfg = getEffectiveBotConfig(server, bot);
    if (!cfg.enabled || !cfg.settings.goodbyeEnabled) continue;

    const targetIds = getBotPublishChannelIds(cfg, server);
    const msg = replaceTemplateVars(
      cfg.settings.goodbyeMessage || '{user} has left {server}. See you next time!',
      member,
      server
    );
    for (const chId of targetIds) {
      try {
        await postRichBotMessage(member.id, server.id, chId, bot, '', {
          command: 'goodbye',
          embed: {
            title: `Goodbye, ${member.displayName}`,
            description: msg,
            color: '#71717A',
            footer: `${bot.name} · ${Math.max(0, server.memberIds.length - 1)} members remaining`,
          },
          panel: { kind: 'welcome', title: 'Member Left' },
        });
      } catch {
        // non-fatal per channel
      }
    }
  }
}

// --- Full Slash Command Execution Engine ---
export async function executeSlashCommand(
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
  const trimmed = rawInput.trim().replace(/^\//, '');
  const [cmdRaw, ...restParts] = trimmed.split(/\s+/);
  const cmd = (cmdRaw || '').toLowerCase();
  const arg = restParts.join(' ').trim();
  const isOwner = server.ownerId === user.id || user.isOwner;

  // /dashboard [bot]
  if (cmd === 'dashboard') {
    const match = arg
      ? BOT_CATALOG.find(
          (b) =>
            b.name.toLowerCase().includes(arg.toLowerCase()) ||
            b.slug.toLowerCase().includes(arg.toLowerCase())
        )
      : undefined;
    return { openBotDashboard: { serverId: server.id, botId: match?.id || null } };
  }

  const installedIds = server.bots || [];
  const installedBots = BOT_CATALOG.filter((b) => installedIds.includes(b.id));

  // Built-in StrikeChat Engine commands
  const engineBot = BOT_CATALOG[0];
  if (cmd === 'help') {
    const fields = installedBots.slice(0, 8).map((b) => ({
      name: b.name,
      value: b.commands.map((c) => `\`/${c.name}\``).join(' '),
      inline: true,
    }));
    const message = await postRichBotMessage(user.id, server.id, channelId, engineBot, '', {
      command: 'help',
      embed: {
        title: `⚡ ${server.name} Bot Commands`,
        description:
          installedBots.length > 0
            ? `Type \`/dashboard BotName\` or click any bot in the member list to open its full Dashboard Link!`
            : `No bots installed yet. Open **Server Settings → App Directory** to install bots.`,
        color: '#FF6A00',
        footer: `${installedBots.length} active bots`,
        fields,
      },
      panel: { kind: 'status' },
    });
    return { message };
  }

  if (cmd === 'serverinfo' || cmd === 'stats') {
    const statBot = installedBots.find((b) => b.id === 'bot_statbot') || engineBot;
    const message = await postRichBotMessage(user.id, server.id, channelId, statBot, '', {
      command: cmd,
      embed: {
        title: `📊 ${server.name} Overview`,
        description: server.description || 'Community server on StrikeChat.',
        color: statBot.color,
        footer: `Invite Code: ${server.inviteCode}`,
        fields: [
          { name: 'Members', value: String(server.memberIds.length), inline: true },
          { name: 'Channels', value: String(server.channels.length), inline: true },
          { name: 'Boosts', value: String(server.boostCount), inline: true },
          { name: 'Bots', value: String(installedBots.length), inline: true },
        ],
      },
      panel: { kind: 'status' },
    });
    return { message };
  }

  if (cmd === 'rules') {
    const rules = server.rules || [];
    const message = await postRichBotMessage(user.id, server.id, channelId, engineBot, '', {
      command: 'rules',
      embed: {
        title: `📜 ${server.name} Rules`,
        description:
          rules.length > 0
            ? rules.map((r, i) => `**${i + 1}. ${r.title}** — ${r.description}`).join('\n')
            : '1. Be respectful to all squad members.\n2. No spam or scam links.\n3. Have fun!',
        color: '#FF6A00',
      },
      panel: { kind: 'custom_embed' },
    });
    return { message };
  }

  // Check custom slash commands configured inside any installed bot
  for (const b of installedBots) {
    const cfg = getEffectiveBotConfig(server, b);
    const custom = (cfg.settings.customCommands || []).find(
      (c) => c.enabled && c.matchType === 'slash' && c.trigger.replace(/^\//, '').toLowerCase() === cmd
    );
    if (custom) {
      const message = await postRichBotMessage(user.id, server.id, channelId, b, '', {
        command: cmd,
        embed: {
          title: `/${cmd}`,
          description: replaceTemplateVars(custom.response, user, server),
          color: b.color,
          footer: `${b.name} Custom Slash Command`,
        },
        panel: { kind: 'custom_embed' },
      });
      return { message };
    }
  }

  // Pick matching installed bot (or fallback to catalog bot for that command)
  const bot =
    installedBots.find((b) => b.commands.some((c) => c.name === cmd)) ||
    BOT_CATALOG.find((b) => b.commands.some((c) => c.name === cmd)) ||
    installedBots[0] ||
    engineBot;
  const config = getEffectiveBotConfig(server, bot);

  // Panel-publishing commands
  if (cmd === 'ticketpanel') {
    const payload = buildPanelPayload(bot, config, server, user, 'ticket');
    const message = await postRichBotMessage(user.id, server.id, channelId, bot, '', payload);
    return { message };
  }

  if (cmd === 'ticket') {
    const ticketNum = Math.floor(1000 + Math.random() * 9000);
    const prefix = config.settings.ticketPrefix || 'ticket-';
    const message = await postRichBotMessage(user.id, server.id, channelId, bot, '', {
      command: 'ticket',
      embed: {
        title: `🎫 Ticket Opened: ${prefix}${ticketNum}`,
        description: `Opened by **${user.displayName}**\n**Reason:** ${arg || 'General Support'}\n\nOur server staff has been notified and will reply right here.`,
        color: '#0EA5E9',
        footer: `${bot.name} Support · Status: Open`,
        fields: [
          { name: 'Ticket ID', value: `#${prefix}${ticketNum}`, inline: true },
          { name: 'Status', value: 'Open', inline: true },
        ],
      },
      panel: { kind: 'status' },
    });
    return { message };
  }

  if (cmd === 'roles') {
    const payload = buildPanelPayload(bot, config, server, user, 'reaction_roles');
    const message = await postRichBotMessage(user.id, server.id, channelId, bot, '', payload);
    return { message };
  }

  if (cmd === 'verify') {
    const payload = buildPanelPayload(bot, config, server, user, 'verify');
    const message = await postRichBotMessage(user.id, server.id, channelId, bot, '', payload);
    return { message };
  }

  if (cmd === 'welcome') {
    const payload = buildPanelPayload(bot, config, server, user, 'welcome');
    const message = await postRichBotMessage(user.id, server.id, channelId, bot, '', payload);
    return { message };
  }

  if (cmd === 'giveaway') {
    const payload = buildPanelPayload(
      bot,
      config,
      server,
      user,
      'giveaway',
      arg || config.settings.giveawayPrize || '500 Sparks Drop'
    );
    const message = await postRichBotMessage(user.id, server.id, channelId, bot, '', payload);
    return { message };
  }

  if (cmd === 'rollwinner') {
    const ids = server.memberIds.length > 0 ? server.memberIds : [user.id];
    const winnerId = ids[Math.floor(Math.random() * ids.length)];
    const winnerName = usersMap?.[winnerId]?.displayName || (winnerId === user.id ? user.displayName : 'Lucky Member');
    const message = await postRichBotMessage(user.id, server.id, channelId, bot, '', {
      command: 'rollwinner',
      embed: {
        title: `🎉 Winner Selected!`,
        description: `Congratulations **${winnerName}**! You won the random draw in **${server.name}**.`,
        color: '#EF4444',
        footer: `${bot.name} Random Draw`,
      },
      panel: { kind: 'status' },
    });
    return { message };
  }

  // Moderation commands
  if (cmd === 'guard' || cmd === 'automod') {
    const s = config.settings;
    const message = await postRichBotMessage(user.id, server.id, channelId, bot, '', {
      command: cmd,
      embed: {
        title: `🛡️ ${bot.name} Protection Status`,
        description: s.autoModEnabled
          ? `Shield is **ACTIVE** and protecting **${server.name}**.`
          : `Shield is currently **PAUSED**. Enable it in the Dashboard!`,
        color: s.autoModEnabled ? '#10B981' : '#71717A',
        footer: `${bot.websiteLabel} · /dashboard ${bot.name}`,
        fields: [
          { name: 'Anti-Links', value: s.antiLinks ? 'On' : 'Off', inline: true },
          { name: 'Strict Block', value: s.strictDelete ? 'Block' : 'Warn', inline: true },
          { name: 'Slowmode', value: `${s.slowmodeSeconds ?? 0}s`, inline: true },
          { name: 'Blocked Words', value: s.blockedWords || 'None', inline: false },
        ],
      },
      panel: { kind: 'status' },
    });
    return { message };
  }

  if (cmd === 'warn') {
    const reason = arg || 'Please follow server rules.';
    const message = await postRichBotMessage(user.id, server.id, channelId, bot, '', {
      command: 'warn',
      embed: {
        title: `⚠️ Official Warning`,
        description: `${reason}`,
        color: '#F59E0B',
        footer: `Issued by ${user.displayName} via ${bot.name}`,
      },
      panel: { kind: 'automod_alert' },
    });
    return { message };
  }

  if (cmd === 'slowmode') {
    const secs = Math.max(0, Math.min(300, Number(arg) || 0));
    let updatedServer: ServerItem | undefined;
    if (isOwner) {
      const nextCfg = appendAudit(
        { ...config, settings: { ...config.settings, slowmodeSeconds: secs } },
        'Slowmode Updated',
        user.displayName,
        `Set slowmode to ${secs}s`
      );
      const nextConfigs = { ...(server.botConfigs || {}), [bot.id]: nextCfg };
      await updateDoc(doc(db, 'servers', server.id), {
        botConfigs: nextConfigs,
        updatedAt: serverTimestamp(),
      });
      updatedServer = { ...server, botConfigs: nextConfigs };
    }
    const message = await postRichBotMessage(user.id, server.id, channelId, bot, '', {
      command: 'slowmode',
      embed: {
        title: `⏱️ Slowmode`,
        description: isOwner
          ? `Slowmode is now set to **${secs} seconds**.`
          : `Current slowmode is **${config.settings.slowmodeSeconds ?? 0} seconds**. (Server owners can change it.)`,
        color: bot.color,
      },
      panel: { kind: 'status' },
    });
    return { message, updatedServer };
  }

  // Leveling commands
  if (cmd === 'rank') {
    const stat = server.botStats?.[user.id] || { xp: 0, level: 1, warns: 0, invites: 0 };
    const xpInLevel = (stat.xp || 0) % 100;
    const filled = Math.round(xpInLevel / 10);
    const bar = '█'.repeat(filled) + '░'.repeat(10 - filled);
    const message = await postRichBotMessage(user.id, server.id, channelId, bot, '', {
      command: 'rank',
      embed: {
        title: `📈 ${user.displayName}'s Rank Card`,
        description: `\`${bar}\` **${xpInLevel} / 100 XP** to Level ${(stat.level || 1) + 1}`,
        color: bot.color,
        footer: `${bot.name} Leveling System`,
        fields: [
          { name: 'Level', value: String(stat.level || 1), inline: true },
          { name: 'Total XP', value: String(stat.xp || 0), inline: true },
          { name: 'Warnings', value: String(stat.warns || 0), inline: true },
        ],
      },
      panel: { kind: 'level_up' },
    });
    return { message };
  }

  if (cmd === 'levels') {
    const entries = Object.entries(server.botStats || {})
      .map(([uid, st]) => ({
        uid,
        name: usersMap?.[uid]?.displayName || (uid === user.id ? user.displayName : 'Member'),
        xp: st.xp || 0,
        level: st.level || 1,
      }))
      .sort((a, b) => b.xp - a.xp)
      .slice(0, 8);
    const message = await postRichBotMessage(user.id, server.id, channelId, bot, '', {
      command: 'levels',
      embed: {
        title: `🏆 ${server.name} XP Leaderboard`,
        description:
          entries.length > 0
            ? entries.map((e, i) => `**#${i + 1}** ${e.name} — Level **${e.level}** (${e.xp} XP)`).join('\n')
            : 'No XP recorded yet — send a message to start leveling up!',
        color: bot.color,
        footer: `${bot.name} Leveling`,
      },
      panel: { kind: 'level_up' },
    });
    return { message };
  }

  // Music commands
  if (cmd === 'play') {
    const title = arg || 'Lo-Fi Chill Beats';
    const newTrack: BotMusicTrack = {
      id: makeId('trk'),
      title,
      artist: 'Queued Request',
      duration: `${2 + Math.floor(Math.random() * 3)}:${String(Math.floor(Math.random() * 60)).padStart(2, '0')}`,
      requestedBy: user.displayName,
    };
    let updatedServer: ServerItem | undefined;
    if (isOwner) {
      const nextQueue = [...(config.settings.musicQueue || []), newTrack].slice(0, 20);
      const nextCfg = appendAudit(
        {
          ...config,
          settings: { ...config.settings, musicQueue: nextQueue, musicPlaying: true },
        },
        'Track Queued',
        user.displayName,
        title
      );
      const nextConfigs = { ...(server.botConfigs || {}), [bot.id]: nextCfg };
      await updateDoc(doc(db, 'servers', server.id), {
        botConfigs: nextConfigs,
        updatedAt: serverTimestamp(),
      });
      updatedServer = { ...server, botConfigs: nextConfigs };
    }
    const message = await postRichBotMessage(user.id, server.id, channelId, bot, '', {
      command: 'play',
      embed: {
        title: `🎵 Queued: ${title}`,
        description: `Requested by **${user.displayName}** · Volume **${config.settings.djVolume ?? 80}%**`,
        color: bot.color,
        footer: `${bot.name} Music Player`,
      },
      panel: { kind: 'music', title, track: newTrack },
    });
    return { message, updatedServer };
  }

  if (cmd === 'queue') {
    const payload = buildPanelPayload(bot, config, server, user, 'music');
    const message = await postRichBotMessage(user.id, server.id, channelId, bot, '', payload);
    return { message };
  }

  if (cmd === 'skip') {
    const queue = [...(config.settings.musicQueue || [])];
    const skipped = queue.shift();
    let updatedServer: ServerItem | undefined;
    if (isOwner && skipped) {
      const nextCfg = {
        ...config,
        settings: { ...config.settings, musicQueue: queue },
        updatedAt: new Date().toISOString(),
      };
      const nextConfigs = { ...(server.botConfigs || {}), [bot.id]: nextCfg };
      await updateDoc(doc(db, 'servers', server.id), {
        botConfigs: nextConfigs,
        updatedAt: serverTimestamp(),
      });
      updatedServer = { ...server, botConfigs: nextConfigs };
    }
    const message = await postRichBotMessage(user.id, server.id, channelId, bot, '', {
      command: 'skip',
      embed: {
        title: '⏭️ Skipped Track',
        description: skipped
          ? `Skipped **${skipped.title}**. Up next: **${queue[0]?.title || 'Queue empty'}**.`
          : 'No tracks left in the queue.',
        color: bot.color,
      },
      panel: { kind: 'music' },
    });
    return { message, updatedServer };
  }

  // Poll command (interactive!)
  if (cmd === 'poll') {
    const question = arg || 'Should we run a squad game night tonight?';
    const message = await postRichBotMessage(user.id, server.id, channelId, bot, '', {
      command: 'poll',
      embed: {
        title: `📊 ${question}`,
        description: `Poll started by **${user.displayName}**. Click 👍 or 👎 below to cast your live vote!`,
        color: bot.color,
        footer: `${bot.name} Live Poll`,
      },
      panel: {
        kind: 'poll',
        title: question,
        pollOptions: ['👍 Yes', '👎 No'],
      },
    });
    return { message };
  }

  // Fun & utility commands
  if (cmd === 'roll') {
    const max = Math.max(2, Math.min(10000, Number(arg) || 100));
    const rolled = Math.floor(Math.random() * max) + 1;
    const message = await postRichBotMessage(user.id, server.id, channelId, bot, '', {
      command: 'roll',
      embed: {
        title: `🎲 Dice Roll`,
        description: `**${user.displayName}** rolled **${rolled}** (1–${max}).`,
        color: bot.color,
      },
    });
    return { message };
  }

  if (cmd === 'coinflip') {
    const side = Math.random() > 0.5 ? 'Heads' : 'Tails';
    const message = await postRichBotMessage(user.id, server.id, channelId, bot, '', {
      command: 'coinflip',
      embed: {
        title: `🪙 Coin Flip`,
        description: `**${user.displayName}** flipped **${side}**!`,
        color: bot.color,
      },
    });
    return { message };
  }

  if (cmd === 'meme') {
    const jokes = [
      'Me: "Just one more match before sleep." Sun rising 4 hours later: 👁️👄👁️',
      'Squad comms: "He is literally ONE shot!" — Enemy has full shields and a dream.',
      'Teammate: "Trust me, I know a shortcut." *Instantly runs into 4 enemies.*',
      'Ping at 18ms: I miss. Ping at 180ms: I also miss, but dramatically.',
    ];
    const message = await postRichBotMessage(user.id, server.id, channelId, bot, '', {
      command: 'meme',
      embed: {
        title: `😂 Fresh Meme`,
        description: jokes[Math.floor(Math.random() * jokes.length)],
        color: bot.color,
      },
    });
    return { message };
  }

  if (cmd === 'daily') {
    const bonus = config.settings.dailyBonus ?? 100;
    const message = await postRichBotMessage(user.id, server.id, channelId, bot, '', {
      command: 'daily',
      embed: {
        title: `🎁 Daily Streak Claimed`,
        description: `**${user.displayName}** claimed **+${bonus} ${bot.name} coins**! Come back tomorrow.`,
        color: bot.color,
      },
    });
    return { message };
  }

  if (cmd === 'invites') {
    const message = await postRichBotMessage(user.id, server.id, channelId, bot, '', {
      command: 'invites',
      embed: {
        title: `📨 Server Invites`,
        description: `Share invite code **\`${server.inviteCode}\`** to bring friends to **${server.name}** (${server.memberIds.length} members).`,
        color: bot.color,
      },
    });
    return { message };
  }

  if (cmd === 'event') {
    const message = await postRichBotMessage(user.id, server.id, channelId, bot, '', {
      command: 'event',
      embed: {
        title: `📅 Event: ${arg || 'Squad Game Night'}`,
        description: `Hosted by **${user.displayName}**. React ✅ below to RSVP!`,
        color: bot.color,
        footer: `${bot.name} Event Scheduler`,
      },
    });
    return { message };
  }

  if (cmd === 'translate') {
    const message = await postRichBotMessage(user.id, server.id, channelId, bot, '', {
      command: 'translate',
      embed: {
        title: `🌐 Translation Helper`,
        description: arg
          ? `Original: **${arg}**\nStatus: Ready for global squad chat!`
          : 'Usage: `/translate your message here`',
        color: bot.color,
      },
    });
    return { message };
  }

  const message = await postRichBotMessage(user.id, server.id, channelId, bot, '', {
    command: cmd,
    embed: {
      description: `\`/${cmd}\` ran for **${user.displayName}**. Open **Dashboard** to configure ${bot.name}!`,
      color: bot.color,
    },
  });
  return { message };
}

export async function drawGiveawayWinnerFromMessage(
  user: PublicUser,
  server: ServerItem,
  channelId: string,
  msg: MessageItem,
  usersMap: Record<string, PublicUser>
): Promise<MessageItem> {
  const bot = getBotById(msg.botMeta?.botId || 'bot_giveawaybot') || BOT_CATALOG[9];
  const entrants = msg.reactions.find((r) => r.emoji === '🎉')?.userIds || [];
  const prize = msg.botMeta?.panel?.giveawayPrize || 'Giveaway Prize';
  if (entrants.length === 0) {
    return postRichBotMessage(user.id, server.id, channelId, bot, '', {
      command: 'giveaway-end',
      embed: {
        title: `🎉 Giveaway Ended — No Entrants`,
        description: `Nobody entered **${prize}** yet.`,
        color: '#71717A',
      },
    });
  }
  const winnerId = entrants[Math.floor(Math.random() * entrants.length)];
  const winnerName = usersMap[winnerId]?.displayName || 'Lucky Member';
  return postRichBotMessage(user.id, server.id, channelId, bot, '', {
    command: 'giveaway-winner',
    embed: {
      title: `🏆 Giveaway Winner: ${winnerName}!`,
      description: `Congratulations **${winnerName}**! You won **${prize}** out of **${entrants.length}** entrants!`,
      color: '#10B981',
      footer: `${bot.name} · Drawn by ${user.displayName}`,
    },
  });
}
