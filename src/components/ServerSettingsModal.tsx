import React, { useEffect, useMemo, useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Hash,
  KeyRound,
  Link2,
  Lock,
  Plus,
  RefreshCw,
  Rocket,
  ScrollText,
  Search,
  Send,
  Shield,
  Smile,
  Sparkles,
  Sticker,
  Tag,
  Trash2,
  Upload,
  Users,
  Volume2,
  Webhook,
  X,
} from 'lucide-react';
import type {
  BotCatalogItem,
  Channel,
  PublicUser,
  ServerCustomEmoji,
  ServerItem,
  ServerRole,
  ServerRule,
  ServerSound,
  ServerSticker,
  ServerWebhook,
} from '../types';
import { BOT_CATALOG } from '../lib/bots';
import { getServerBannerCss, SERVER_BANNER_GRADIENTS } from '../lib/assets';
import {
  createWebhook,
  deleteWebhook,
  listWebhooks,
  postBotTestCard,
  publishServerRules,
  saveServerRules,
  sendTestWebhook,
  toggleServerBot,
} from '../lib/firestoreStore';
import { BotDashboardModal } from './BotDashboardModal';
import { ChannelIcon, CHANNEL_ICON_PRESETS } from './ChannelIcon';
import { EmojiPicker } from './EmojiPicker';

type ServerSettingsTab =
  | 'profile'
  | 'tag'
  | 'engagement'
  | 'boost'
  | 'emoji'
  | 'stickers'
  | 'soundboard'
  | 'members'
  | 'roles'
  | 'invites'
  | 'access'
  | 'integrations'
  | 'apps';

const STARTER_RULES: Array<Omit<ServerRule, 'id'>> = [
  { title: 'Respect Everyone', description: 'Zero harassment, hate speech, or toxic attacks.' },
  { title: 'No Spam or Scams', description: 'Do not flood channels or post suspicious links.' },
  { title: 'Stay On Topic', description: 'Keep chats, clips, and squad posts in the right channels.' },
  { title: 'Keep It Safe', description: 'No NSFW or harmful content anywhere in the server.' },
  { title: 'Follow StrikeChat Terms', description: 'Help keep this community fun and welcoming.' },
];

const BOT_CATEGORIES = ['All', 'Moderation', 'Music', 'Leveling', 'Fun & Games', 'Utility', 'Giveaways'] as const;
const PRESET_TAGS = ['Hangout', 'Gaming', 'Giveaways', 'Clips', 'Voice Chat', 'Comp Squad'];
const ROLE_COLORS = ['#FF6A00', '#3B82F6', '#EC4899', '#10B981', '#A855F7', '#F59E0B', '#EF4444', '#E4E4E7'];
const SOUND_PRESETS = [
  { tone: 'horn', label: 'Air Horn', freq: 440 },
  { tone: 'chime', label: 'Victory Chime', freq: 660 },
  { tone: 'ping', label: 'Strike Ping', freq: 880 },
  { tone: 'drop', label: 'Bass Drop', freq: 140 },
];

function playSynthTone(tone: string) {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = tone === 'drop' ? 'sawtooth' : tone === 'horn' ? 'square' : 'sine';
    const preset = SOUND_PRESETS.find((p) => p.tone === tone) ?? SOUND_PRESETS[1];
    osc.frequency.setValueAtTime(preset.freq, ctx.currentTime);
    if (tone === 'drop') {
      osc.frequency.exponentialRampToValueAtTime(55, ctx.currentTime + 0.35);
    } else if (tone === 'chime') {
      osc.frequency.exponentialRampToValueAtTime(990, ctx.currentTime + 0.25);
    }
    gain.gain.setValueAtTime(0.14, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.38);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.4);
  } catch {
    // Audio unavailable
  }
}

function readResizedImage(file: File, maxDim = 512): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Image error'));
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = () => reject(new Error('Invalid image'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Read error'));
    reader.readAsDataURL(file);
  });
}

export function ServerSettingsModal({
  server,
  currentUser,
  users = [],
  canEdit,
  onClose,
  onUpdate,
  onServerReplaced,
  onCreateChannel,
  onUpdateChannelIcon,
  onUpdateChannelPermissions,
  onDeleteChannel,
  onDeleteServer,
  onLeaveServer,
  onNotify,
  initialTab,
  initialPermChannelId,
  initialIconPickerChannelId,
}: {
  server: ServerItem | null;
  currentUser: PublicUser;
  users?: PublicUser[];
  canEdit: boolean;
  onClose: () => void;
  initialTab?: ServerSettingsTab | null;
  initialPermChannelId?: string | null;
  initialIconPickerChannelId?: string | null;
  onUpdate: (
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
  ) => Promise<void>;
  onServerReplaced: (server: ServerItem) => void;
  onCreateChannel: (
    serverId: string,
    name: string,
    type: 'text' | 'voice' | 'forum',
    topic: string,
    icon?: string
  ) => Promise<void>;
  onUpdateChannelIcon?: (serverId: string, channelId: string, icon: string) => Promise<void>;
  onUpdateChannelPermissions?: (
    serverId: string,
    channelId: string,
    perms: Partial<Pick<Channel, 'isPrivate' | 'everyoneCanView' | 'everyoneCanSend' | 'allowedViewRoleIds' | 'allowedSendRoleIds'>>
  ) => Promise<void>;
  onDeleteChannel: (serverId: string, channelId: string) => Promise<void>;
  onDeleteServer: (serverId: string) => Promise<void>;
  onLeaveServer: (serverId: string) => Promise<void>;
  onNotify: (msg: string, tone?: 'ok' | 'err') => void;
}) {
  const [tab, setTab] = useState<ServerSettingsTab>('profile');
  const [name, setName] = useState(server?.name || '');
  const [description, setDescription] = useState(server?.description || '');
  const [iconUrl, setIconUrl] = useState(server?.iconUrl || '');
  const [iconColor, setIconColor] = useState(server?.iconColor || '#FF6A00');
  const [banner, setBanner] = useState(server?.banner || '');
  const [bannerColor, setBannerColor] = useState(server?.bannerColor || 'orange');
  const [serverTag, setServerTag] = useState(server?.tag || '');
  const [serverTags, setServerTags] = useState<string[]>(server?.tags || []);
  const [newTagInput, setNewTagInput] = useState('');
  const [saving, setSaving] = useState(false);

  // Emoji pickers for inputs
  const [emojiTarget, setEmojiTarget] = useState<'none' | 'name' | 'desc' | 'channel' | 'tag' | 'customEmoji' | 'sticker' | 'sound'>('none');

  // Channels & Rules
  const [newChName, setNewChName] = useState('');
  const [newChType, setNewChType] = useState<'text' | 'voice' | 'forum'>('text');
  const [newChIcon, setNewChIcon] = useState('');
  const [iconPickerChannelId, setIconPickerChannelId] = useState<string | null>(null);
  const [iconPickerTab, setIconPickerTab] = useState<'icons' | 'emojis'>('icons');
  const [rules, setRules] = useState<ServerRule[]>(server?.rules || []);
  const [newRuleTitle, setNewRuleTitle] = useState('');
  const [newRuleDesc, setNewRuleDesc] = useState('');
  const [publishChannelId, setPublishChannelId] = useState('');
  const [rulesBusy, setRulesBusy] = useState(false);

  // Expression
  const [customEmojis, setCustomEmojis] = useState<ServerCustomEmoji[]>(server?.customEmojis || []);
  const [newEmojiName, setNewEmojiName] = useState('');
  const [newEmojiChar, setNewEmojiChar] = useState('🔥');
  const [stickers, setStickers] = useState<ServerSticker[]>(server?.stickers || []);
  const [newStickerName, setNewStickerName] = useState('');
  const [newStickerEmoji, setNewStickerEmoji] = useState('⚡');
  const [soundboard, setSoundboard] = useState<ServerSound[]>(server?.soundboard || []);
  const [newSoundName, setNewSoundName] = useState('');
  const [newSoundEmoji, setNewSoundEmoji] = useState('📣');
  const [newSoundTone, setNewSoundTone] = useState('horn');

  // Roles & Channel Permissions
  const [roles, setRoles] = useState<ServerRole[]>(server?.roles || []);
  const [memberRoles, setMemberRoles] = useState<Record<string, string[]>>(server?.memberRoles || {});
  const [permChannelId, setPermChannelId] = useState<string | null>(null);
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleColor, setNewRoleColor] = useState('#FF6A00');

  // Bots & Webhooks
  const [botCatalog, setBotCatalog] = useState<BotCatalogItem[]>([]);
  const [botSearch, setBotSearch] = useState('');
  const [botCategory, setBotCategory] = useState<(typeof BOT_CATEGORIES)[number]>('All');
  const [botBusyId, setBotBusyId] = useState<string | null>(null);
  const [dashboardBot, setDashboardBot] = useState<BotCatalogItem | null>(null);
  const [dashboardSetupMode, setDashboardSetupMode] = useState(false);
  const [webhooks, setWebhooks] = useState<ServerWebhook[]>([]);
  const [whName, setWhName] = useState('');
  const [whChannelId, setWhChannelId] = useState('');
  const [whBusy, setWhBusy] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    if (!server) return;
    setName(server.name);
    setDescription(server.description);
    setIconUrl(server.iconUrl || '');
    setIconColor(server.iconColor || '#FF6A00');
    setBanner(server.banner || '');
    setBannerColor(server.bannerColor || 'orange');
    setServerTag(server.tag || '');
    setServerTags(server.tags || []);
    setRules(server.rules || []);
    setCustomEmojis(server.customEmojis || []);
    setStickers(server.stickers || []);
    setSoundboard(server.soundboard || []);
    setRoles(server.roles || []);
    setMemberRoles(server.memberRoles || {});
    const firstText = server.channels.find((c) => c.type === 'text')?.id || '';
    setPublishChannelId(firstText);
    setWhChannelId(firstText);
  }, [server?.id, server?.name, server?.description, server?.iconUrl, server?.iconColor, server?.banner, server?.bannerColor, server?.tag, server?.tags, server?.rules, server?.customEmojis, server?.stickers, server?.soundboard, server?.roles, server?.memberRoles]);

  useEffect(() => {
    if (!server) return;
    setBotCatalog(BOT_CATALOG);
    listWebhooks(server.id).then(setWebhooks).catch(() => setWebhooks([]));
  }, [server?.id]);

  useEffect(() => {
    if (!server) return;
    if (initialTab) setTab(initialTab);
    if (initialPermChannelId !== undefined) setPermChannelId(initialPermChannelId);
    if (initialIconPickerChannelId !== undefined) setIconPickerChannelId(initialIconPickerChannelId);
  }, [server?.id, initialTab, initialPermChannelId, initialIconPickerChannelId]);

  const filteredBots = useMemo(() => {
    const q = botSearch.trim().toLowerCase();
    return botCatalog.filter((b) => {
      if (botCategory !== 'All' && b.category !== botCategory) return false;
      if (q && !b.name.toLowerCase().includes(q) && !b.description.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [botCatalog, botSearch, botCategory]);

  if (!server) return null;

  const textChannels = server.channels.filter((c) => c.type === 'text');
  const installedBotIds = server.bots || [];
  const membersList = server.memberIds
    .map((id) => users.find((u) => u.id === id))
    .filter((u): u is PublicUser => Boolean(u));
  const onlineCount = membersList.filter((m) => m.isOnline).length || 1;
  const estDate = new Date(server.createdAt).toLocaleDateString([], { month: 'short', year: 'numeric' });
  const bannerCss = getServerBannerCss(bannerColor);

  async function saveProfileChanges() {
    if (!server || !canEdit) return;
    setSaving(true);
    try {
      await onUpdate(server.id, {
        name: name.trim() || server.name,
        description: description.trim(),
        iconColor,
        iconUrl,
        banner,
        bannerColor,
        tag: serverTag.trim().slice(0, 12),
        tags: serverTags,
      });
    } finally {
      setSaving(false);
    }
  }

  async function saveRulesList(nextRules: ServerRule[]) {
    if (!server) return;
    setRulesBusy(true);
    try {
      const updated = await saveServerRules(server, nextRules);
      setRules(updated.rules || []);
      onServerReplaced(updated);
      onNotify('Server rules saved.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save rules.', 'err');
    } finally {
      setRulesBusy(false);
    }
  }

  async function handlePublishRules() {
    if (!server || !publishChannelId) return;
    setRulesBusy(true);
    try {
      await publishServerRules(currentUser, server, publishChannelId);
      onNotify('Rules posted to channel!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not publish rules.', 'err');
    } finally {
      setRulesBusy(false);
    }
  }

  async function handleToggleBot(botId: string) {
    if (!server) return;
    setBotBusyId(botId);
    try {
      const res = await toggleServerBot(server, botId);
      onServerReplaced(res.server);
      if (res.added) {
        setDashboardSetupMode(true);
        setDashboardBot(res.bot);
        onNotify(`Choose which channel(s) or Full Server ${res.bot.name} should work in.`);
      } else {
        onNotify(`Removed ${res.bot.name}.`);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update bot.', 'err');
    } finally {
      setBotBusyId(null);
    }
  }

  async function handleTestBot(botId: string) {
    if (!server) return;
    setBotBusyId(botId);
    try {
      const ch = await postBotTestCard(currentUser, server, botId);
      onNotify(`Bot posted a test message in #${ch}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Bot test failed.', 'err');
    } finally {
      setBotBusyId(null);
    }
  }

  async function handleCreateWebhook(e: React.FormEvent) {
    e.preventDefault();
    if (!server || !whName.trim() || !whChannelId) return;
    setWhBusy(true);
    try {
      const hook = await createWebhook(currentUser, server.id, whChannelId, whName.trim());
      setWebhooks((prev) => [hook, ...prev]);
      setWhName('');
      onNotify('Webhook created.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not create webhook.', 'err');
    } finally {
      setWhBusy(false);
    }
  }

  const navGroups: Array<{ heading: string; items: Array<{ id: ServerSettingsTab; label: string; icon: React.ComponentType<{ className?: string }> }> }> = [
    {
      heading: server.name,
      items: [
        { id: 'profile', label: 'Server Profile', icon: Sparkles },
        { id: 'tag', label: 'Server Tag', icon: Tag },
        { id: 'engagement', label: 'Engagement', icon: Hash },
        { id: 'boost', label: 'Boost Perks', icon: Rocket },
      ],
    },
    {
      heading: 'Expression',
      items: [
        { id: 'emoji', label: 'Emoji', icon: Smile },
        { id: 'stickers', label: 'Stickers', icon: Sticker },
        { id: 'soundboard', label: 'Soundboard', icon: Volume2 },
      ],
    },
    {
      heading: 'People',
      items: [
        { id: 'members', label: 'Members', icon: Users },
        { id: 'roles', label: 'Roles', icon: Shield },
        { id: 'invites', label: 'Invites', icon: Link2 },
        { id: 'access', label: 'Access', icon: KeyRound },
      ],
    },
    {
      heading: 'Apps',
      items: [
        { id: 'integrations', label: 'Integrations', icon: Webhook },
        { id: 'apps', label: 'App Directory', icon: Bot },
      ],
    },
  ];

  const showPreviewCard = tab === 'profile' || tab === 'tag';

  return (
    <div className="fixed inset-0 z-50 bg-[#141418] text-zinc-100 flex flex-col md:flex-row overflow-hidden anim-strike-enter">
      {/* Mobile Top Bar + Horizontal Tab Strip */}
      <div className="md:hidden shrink-0 bg-[#0E0E12] border-b border-white/[0.08]">
        <div className="h-12 px-4 flex items-center justify-between gap-2">
          <div className="font-display font-bold text-white text-sm truncate">
            {server.name} · Settings
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/[0.07] text-zinc-200 cursor-pointer shrink-0"
            aria-label="Close server settings"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex items-center gap-1 overflow-x-auto px-3 pb-2.5">
          {navGroups.flatMap((g) => g.items).map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setTab(id);
                  setEmojiTarget('none');
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                  active ? 'bg-[#FF6A00] text-white' : 'bg-white/[0.05] text-zinc-400'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Left Settings Sidebar (Desktop) */}
      <aside className="hidden md:flex w-56 lg:w-64 shrink-0 bg-[#0E0E12] border-r border-white/[0.06] flex-col items-end overflow-y-auto py-10 px-4">
        <div className="w-48 space-y-5">
          {navGroups.map((group, gi) => (
            <div key={group.heading} className={gi > 0 ? 'pt-4 border-t border-white/[0.07]' : ''}>
              <div className="px-2.5 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 truncate">
                {group.heading}
              </div>
              <div className="space-y-0.5">
                {group.items.map(({ id, label, icon: Icon }) => {
                  const active = tab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setTab(id);
                        setEmojiTarget('none');
                      }}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-[13px] font-medium transition-colors cursor-pointer ${
                        active ? 'bg-white/[0.11] text-white' : 'text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-200'
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#FF6A00]' : 'text-zinc-500'}`} />
                      <span className="truncate">{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          {!server.isOfficial && (
            <div className="pt-4 border-t border-white/[0.07]">
              {canEdit ? (
                <button
                  type="button"
                  onClick={async () => {
                    await onDeleteServer(server.id);
                    onClose();
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-md text-[13px] font-medium text-red-400 hover:bg-red-500/15 cursor-pointer"
                >
                  Delete Server
                </button>
              ) : (
                <button
                  type="button"
                  onClick={async () => {
                    await onLeaveServer(server.id);
                    onClose();
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-md text-[13px] font-medium text-red-400 hover:bg-red-500/15 cursor-pointer"
                >
                  Leave Server
                </button>
              )}
            </div>
          )}
        </div>
      </aside>

      {/* Center Content + Live Preview Card + ESC Close */}
      <div className="flex-1 flex overflow-y-auto px-4 sm:px-8 md:px-10 py-6 md:py-10 gap-8 md:gap-10 min-w-0">
        <div className="flex-1 max-w-2xl min-w-0 space-y-6 pb-16">
          {/* SERVER PROFILE (Matches Discord screenshot) */}
          {tab === 'profile' && (
            <>
              <div>
                <h2 className="font-display text-2xl font-bold text-white">Server Profile</h2>
                <p className="text-sm text-zinc-400 mt-1">
                  Customize how your server appears in invite links, chat, and member cards.
                </p>
              </div>

              {/* Name */}
              <div className="space-y-2 pb-6 border-b border-white/[0.07]">
                <label className="block text-sm font-semibold text-white">Name</label>
                <div className="relative flex items-center gap-2">
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="flex-1 px-3.5 py-2.5 rounded-lg bg-[#09090B] border border-white/10 text-sm text-white focus:outline-none focus:border-[#FF6A00] disabled:opacity-60"
                  />
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => setEmojiTarget((p) => (p === 'name' ? 'none' : 'name'))}
                      className="p-2.5 rounded-lg bg-white/[0.07] hover:bg-white/15 text-zinc-300 cursor-pointer"
                      title="Insert emoji"
                    >
                      <Smile className="w-4 h-4" />
                    </button>
                  )}
                  {emojiTarget === 'name' && (
                    <div className="absolute right-0 top-full mt-2 z-40 p-3 rounded-xl bg-[#18181E] border border-white/15 shadow-2xl">
                      <EmojiPicker compact onSelect={(emoji) => { setName((v) => v + emoji); setEmojiTarget('none'); }} />
                    </div>
                  )}
                </div>
              </div>

              {/* Icon */}
              <div className="space-y-2.5 pb-6 border-b border-white/[0.07]">
                <div className="text-sm font-semibold text-white">Icon</div>
                <p className="text-xs text-zinc-400">We recommend an image of at least 512×512.</p>
                {canEdit && (
                  <div className="flex items-center gap-3 pt-1">
                    <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] text-xs font-semibold text-white cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Change Server Icon</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          try {
                            setIconUrl(await readResizedImage(file, 256));
                          } catch {
                            onNotify('Could not read icon image.', 'err');
                          }
                        }}
                      />
                    </label>
                    {iconUrl && (
                      <button
                        type="button"
                        onClick={() => setIconUrl('')}
                        className="px-3.5 py-2 rounded-lg bg-white/[0.07] hover:bg-white/15 text-xs font-medium text-zinc-200 cursor-pointer"
                      >
                        Remove Icon
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Banner Swatches (Matches Screenshot 2 5x2 grid) */}
              <div className="space-y-3 pb-6 border-b border-white/[0.07]">
                <div className="flex items-center justify-between">
                  <div className="text-sm font-semibold text-white">Banner</div>
                  {canEdit && (
                    <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#FF8A33] hover:text-[#FFA866] cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload Banner Image</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          try {
                            setBanner(await readResizedImage(file, 640));
                          } catch {
                            onNotify('Could not read banner image.', 'err');
                          }
                        }}
                      />
                    </label>
                  )}
                </div>
                <div className="grid grid-cols-5 gap-2.5 max-w-md">
                  {SERVER_BANNER_GRADIENTS.map((swatch) => {
                    const selected = !banner && bannerColor === swatch.id;
                    return (
                      <button
                        key={swatch.id}
                        type="button"
                        disabled={!canEdit}
                        onClick={() => {
                          setBanner('');
                          setBannerColor(swatch.id);
                        }}
                        title={swatch.label}
                        style={{ background: swatch.css }}
                        className={`h-11 rounded-lg transition-all cursor-pointer disabled:opacity-60 ${
                          selected ? 'ring-2 ring-white ring-offset-2 ring-offset-[#141418] scale-[1.03]' : 'hover:scale-[1.03] opacity-90 hover:opacity-100'
                        }`}
                      />
                    );
                  })}
                </div>
                {banner && canEdit && (
                  <button
                    type="button"
                    onClick={() => setBanner('')}
                    className="text-xs text-red-400 hover:underline cursor-pointer"
                  >
                    Remove custom banner image
                  </button>
                )}
              </div>

              {/* Description */}
              <div className="space-y-2 pb-6 border-b border-white/[0.07]">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-semibold text-white">Description</label>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => setEmojiTarget((p) => (p === 'desc' ? 'none' : 'desc'))}
                      className="text-xs text-zinc-400 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Smile className="w-3.5 h-3.5" />
                      <span>Emoji</span>
                    </button>
                  )}
                </div>
                <div className="relative">
                  <textarea
                    rows={3}
                    disabled={!canEdit}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Tell people what your server is about..."
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#09090B] border border-white/10 text-sm text-white focus:outline-none focus:border-[#FF6A00] resize-none disabled:opacity-60"
                  />
                  {emojiTarget === 'desc' && (
                    <div className="absolute right-0 top-full mt-2 z-40 p-3 rounded-xl bg-[#18181E] border border-white/15 shadow-2xl">
                      <EmojiPicker compact onSelect={(emoji) => { setDescription((v) => v + emoji); setEmojiTarget('none'); }} />
                    </div>
                  )}
                </div>
              </div>

              {/* Traits / Tags */}
              <div className="space-y-3">
                <div className="text-sm font-semibold text-white">Traits</div>
                <div className="flex flex-wrap gap-2">
                  {PRESET_TAGS.map((t) => {
                    const on = serverTags.includes(t);
                    return (
                      <button
                        key={t}
                        type="button"
                        disabled={!canEdit}
                        onClick={() =>
                          setServerTags((prev) =>
                            prev.includes(t) ? prev.filter((x) => x !== t) : prev.length < 5 ? [...prev, t] : prev
                          )
                        }
                        className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                          on ? 'bg-[#FF6A00] text-white' : 'bg-white/[0.07] text-zinc-300 hover:bg-white/15'
                        }`}
                      >
                        {t}
                      </button>
                    );
                  })}
                </div>
                {canEdit && (
                  <div className="flex gap-2 max-w-sm">
                    <input
                      type="text"
                      value={newTagInput}
                      onChange={(e) => setNewTagInput(e.target.value)}
                      placeholder="Custom trait (supports emojis)..."
                      className="flex-1 px-3 py-1.5 rounded-lg bg-[#09090B] border border-white/10 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const clean = newTagInput.trim().slice(0, 24);
                        if (clean && !serverTags.includes(clean) && serverTags.length < 5) {
                          setServerTags((prev) => [...prev, clean]);
                          setNewTagInput('');
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white cursor-pointer"
                    >
                      Add
                    </button>
                  </div>
                )}
              </div>

              {canEdit && (
                <div className="pt-4">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={saveProfileChanges}
                    className="px-5 py-2.5 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] disabled:opacity-50 text-sm font-semibold text-white cursor-pointer"
                  >
                    {saving ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              )}
            </>
          )}

          {/* SERVER TAG */}
          {tab === 'tag' && (
            <div className="space-y-5">
              <div>
                <h2 className="font-display text-2xl font-bold text-white">Server Tag</h2>
                <p className="text-sm text-zinc-400 mt-1">
                  Create a short badge (with emojis!) that represents your community.
                </p>
              </div>
              <div className="relative flex items-center gap-2 max-w-sm">
                <input
                  type="text"
                  disabled={!canEdit}
                  maxLength={12}
                  value={serverTag}
                  onChange={(e) => setServerTag(e.target.value)}
                  placeholder="e.g. ⚡ WOLF"
                  className="flex-1 px-3.5 py-2.5 rounded-lg bg-[#09090B] border border-white/10 text-sm text-white focus:outline-none focus:border-[#FF6A00]"
                />
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => setEmojiTarget((p) => (p === 'tag' ? 'none' : 'tag'))}
                    className="p-2.5 rounded-lg bg-white/[0.07] hover:bg-white/15 text-zinc-300 cursor-pointer"
                  >
                    <Smile className="w-4 h-4" />
                  </button>
                )}
                {emojiTarget === 'tag' && (
                  <div className="absolute right-0 top-full mt-2 z-40 p-3 rounded-xl bg-[#18181E] border border-white/15 shadow-2xl">
                    <EmojiPicker compact onSelect={(emoji) => { setServerTag((v) => (v + emoji).slice(0, 12)); setEmojiTarget('none'); }} />
                  </div>
                )}
              </div>
              {canEdit && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={saveProfileChanges}
                  className="px-5 py-2.5 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] text-sm font-semibold text-white cursor-pointer"
                >
                  Save Tag
                </button>
              )}
            </div>
          )}

          {/* ENGAGEMENT (Channels with emojis + Rules) */}
          {tab === 'engagement' && (
            <div className="space-y-8">
              <div>
                <h2 className="font-display text-2xl font-bold text-white">Engagement</h2>
                <p className="text-sm text-zinc-400 mt-1">
                  Manage text &amp; voice channels (emojis supported!) and community rules.
                </p>
              </div>

              {/* Channels */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-white">
                    Channels ({server.channels.length})
                  </h3>
                  {canEdit && (
                    <span className="text-[11px] text-zinc-500">
                      Click any channel icon to customize it
                    </span>
                  )}
                </div>
                <div className="space-y-1.5">
                  {server.channels.map((ch) => {
                    const pickerOpen = iconPickerChannelId === ch.id;
                    const permsOpen = permChannelId === ch.id;
                    const isPrivate = Boolean(ch.isPrivate || ch.everyoneCanView === false);
                    const everyoneReadOnly = ch.everyoneCanSend === false;
                    return (
                      <div
                        key={ch.id}
                        className="relative rounded-lg bg-[#09090B] border border-white/[0.06]"
                      >
                        <div className="flex items-center justify-between gap-2 px-3 py-2">
                          <div className="flex items-center gap-2.5 text-sm text-zinc-200 min-w-0">
                            {canEdit && onUpdateChannelIcon ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setIconPickerChannelId((prev) => (prev === ch.id ? null : ch.id));
                                  setIconPickerTab('icons');
                                }}
                                className={`w-8 h-8 rounded-md flex items-center justify-center border transition-colors cursor-pointer shrink-0 ${
                                  pickerOpen
                                    ? 'bg-[#FF6A00]/20 border-[#FF6A00]'
                                    : 'bg-white/[0.05] border-white/10 hover:border-[#FF6A00]/70 hover:bg-white/[0.09]'
                                }`}
                                title="Change channel icon or emoji"
                              >
                                <ChannelIcon channel={ch} active={ch.type === 'voice' || Boolean(ch.icon)} />
                              </button>
                            ) : (
                              <span className="w-8 h-8 rounded-md flex items-center justify-center bg-white/[0.03] shrink-0">
                                <ChannelIcon channel={ch} active={ch.type === 'voice'} />
                              </span>
                            )}
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="truncate font-medium">{ch.name}</span>
                                {isPrivate && (
                                  <Lock className="w-3 h-3 text-[#FF9D52] shrink-0" />
                                )}
                              </div>
                              <div className="text-[10px] text-zinc-500 capitalize">
                                {ch.type} channel
                                {isPrivate ? ' · private (staff)' : ''}
                                {!isPrivate && everyoneReadOnly ? ' · read-only' : ''}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            {canEdit && onUpdateChannelPermissions && (
                              <button
                                type="button"
                                onClick={() => setPermChannelId((prev) => (prev === ch.id ? null : ch.id))}
                                className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                                  permsOpen
                                    ? 'bg-[#FF6A00]/20 text-[#FF9D52]'
                                    : isPrivate || everyoneReadOnly
                                    ? 'bg-white/[0.07] text-[#FF9D52] hover:bg-white/[0.12]'
                                    : 'text-zinc-400 hover:text-white hover:bg-white/[0.07]'
                                }`}
                                title="Channel permissions (view, send, private staff access)"
                              >
                                <Shield className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">Perms</span>
                              </button>
                            )}
                            {canEdit && server.channels.length > 1 && (
                              <button
                                type="button"
                                onClick={() => onDeleteChannel(server.id, ch.id)}
                                className="p-1.5 text-zinc-500 hover:text-red-400 cursor-pointer shrink-0"
                                title="Delete channel"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Inline Channel Permissions Panel */}
                        {permsOpen && canEdit && onUpdateChannelPermissions && (
                          <div className="px-3.5 py-3 border-t border-white/[0.07] bg-[#101015] space-y-3 rounded-b-lg">
                            <div className="flex items-center justify-between gap-2">
                              <div>
                                <div className="text-xs font-semibold text-white">
                                  #{ch.name} Permissions
                                </div>
                                <div className="text-[11px] text-zinc-400">
                                  Control who can see this channel and send messages. Server owner always has access.
                                </div>
                              </div>
                            </div>

                            <div className="space-y-2">
                              <label className="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-[#09090B] border border-white/[0.07] cursor-pointer">
                                <div>
                                  <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                                    <Lock className="w-3.5 h-3.5 text-[#FF6A00]" />
                                    Private Channel (Staff / Selected Roles Only)
                                  </div>
                                  <div className="text-[11px] text-zinc-400">
                                    Hidden from @everyone and members without allowed roles.
                                  </div>
                                </div>
                                <input
                                  type="checkbox"
                                  checked={isPrivate}
                                  onChange={(e) => {
                                    const nextPrivate = e.target.checked;
                                    void onUpdateChannelPermissions(server.id, ch.id, {
                                      isPrivate: nextPrivate,
                                      everyoneCanView: !nextPrivate,
                                    });
                                  }}
                                  className="accent-[#FF6A00] w-4 h-4 shrink-0"
                                />
                              </label>

                              <label className="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-[#09090B] border border-white/[0.07] cursor-pointer">
                                <div>
                                  <div className="text-xs font-semibold text-white">
                                    @everyone Can Send Messages
                                  </div>
                                  <div className="text-[11px] text-zinc-400">
                                    Turn off for announcement or read-only channels.
                                  </div>
                                </div>
                                <input
                                  type="checkbox"
                                  checked={ch.everyoneCanSend !== false}
                                  onChange={(e) =>
                                    void onUpdateChannelPermissions(server.id, ch.id, {
                                      everyoneCanSend: e.target.checked,
                                    })
                                  }
                                  className="accent-[#FF6A00] w-4 h-4 shrink-0"
                                />
                              </label>
                            </div>

                            {/* Role-based Overrides */}
                            <div className="pt-2 border-t border-white/[0.06] space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                                  Role Access Overrides
                                </div>
                                {roles.length === 0 && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const staffRole: ServerRole = {
                                        id: `role_staff_${Date.now()}`,
                                        name: 'Staff',
                                        color: '#FF6A00',
                                        permissions: ['view_channel', 'send_messages', 'manage_messages'],
                                      };
                                      const nextRoles = [...roles, staffRole];
                                      setRoles(nextRoles);
                                      await onUpdate(server.id, { roles: nextRoles });
                                      onNotify('Created Staff role! Assign it in Members.');
                                    }}
                                    className="px-2 py-1 rounded bg-[#FF6A00]/20 hover:bg-[#FF6A00]/30 text-[10px] font-semibold text-[#FF9D52] cursor-pointer"
                                  >
                                    + Create Staff Role
                                  </button>
                                )}
                              </div>

                              {roles.length === 0 ? (
                                <p className="text-[11px] text-zinc-500">
                                  No roles yet. Create a Staff role above or in the Roles tab, then assign it to members.
                                </p>
                              ) : (
                                <div className="space-y-1.5">
                                  {roles.map((role) => {
                                    const viewIds = ch.allowedViewRoleIds || [];
                                    const sendIds = ch.allowedSendRoleIds || [];
                                    const canViewRole = viewIds.includes(role.id);
                                    const canSendRole = sendIds.includes(role.id);
                                    return (
                                      <div
                                        key={role.id}
                                        className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-[#09090B] border border-white/[0.06]"
                                      >
                                        <div className="flex items-center gap-2 min-w-0">
                                          <span
                                            className="w-2.5 h-2.5 rounded-full shrink-0"
                                            style={{ backgroundColor: role.color }}
                                          />
                                          <span className="text-xs font-medium text-white truncate">
                                            {role.name}
                                          </span>
                                        </div>
                                        <div className="flex items-center gap-3 text-[11px] text-zinc-300">
                                          <label className="flex items-center gap-1.5 cursor-pointer">
                                            <input
                                              type="checkbox"
                                              checked={canViewRole}
                                              onChange={(e) => {
                                                const nextView = e.target.checked
                                                  ? [...new Set([...viewIds, role.id])]
                                                  : viewIds.filter((id) => id !== role.id);
                                                void onUpdateChannelPermissions(server.id, ch.id, {
                                                  allowedViewRoleIds: nextView,
                                                });
                                              }}
                                              className="accent-[#FF6A00]"
                                            />
                                            <span>View</span>
                                          </label>
                                          <label className="flex items-center gap-1.5 cursor-pointer">
                                            <input
                                              type="checkbox"
                                              checked={canSendRole}
                                              onChange={(e) => {
                                                const nextSend = e.target.checked
                                                  ? [...new Set([...sendIds, role.id])]
                                                  : sendIds.filter((id) => id !== role.id);
                                                const nextView = e.target.checked
                                                  ? [...new Set([...viewIds, role.id])]
                                                  : viewIds;
                                                void onUpdateChannelPermissions(server.id, ch.id, {
                                                  allowedSendRoleIds: nextSend,
                                                  allowedViewRoleIds: nextView,
                                                });
                                              }}
                                              className="accent-[#FF6A00]"
                                            />
                                            <span>Send</span>
                                          </label>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          </div>
                        )}

                        {pickerOpen && canEdit && onUpdateChannelIcon && (
                          <div className="absolute left-3 top-full mt-1.5 z-50 w-72 rounded-xl bg-[#18181E] border border-white/15 shadow-2xl p-3 space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => setIconPickerTab('icons')}
                                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                                    iconPickerTab === 'icons'
                                      ? 'bg-[#FF6A00] text-white'
                                      : 'text-zinc-400 hover:text-white hover:bg-white/[0.06]'
                                  }`}
                                >
                                  Icons
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setIconPickerTab('emojis')}
                                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                                    iconPickerTab === 'emojis'
                                      ? 'bg-[#FF6A00] text-white'
                                      : 'text-zinc-400 hover:text-white hover:bg-white/[0.06]'
                                  }`}
                                >
                                  Emojis
                                </button>
                              </div>
                              <div className="flex items-center gap-1">
                                {ch.icon && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await onUpdateChannelIcon(server.id, ch.id, '');
                                      setIconPickerChannelId(null);
                                    }}
                                    className="px-2 py-1 rounded text-[10px] text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
                                  >
                                    Reset
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setIconPickerChannelId(null)}
                                  className="p-1 text-zinc-400 hover:text-white cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            {iconPickerTab === 'icons' ? (
                              <div className="grid grid-cols-5 gap-1.5">
                                {CHANNEL_ICON_PRESETS.map(({ id, label, Icon }) => {
                                  const selected = ch.icon === id;
                                  return (
                                    <button
                                      key={id}
                                      type="button"
                                      onClick={async () => {
                                        await onUpdateChannelIcon(server.id, ch.id, id);
                                        setIconPickerChannelId(null);
                                      }}
                                      title={label}
                                      className={`h-9 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                                        selected
                                          ? 'bg-[#FF6A00] text-white'
                                          : 'bg-[#0C0C0F] text-zinc-300 hover:bg-white/10 hover:text-white'
                                      }`}
                                    >
                                      <Icon className="w-4 h-4" />
                                    </button>
                                  );
                                })}
                              </div>
                            ) : (
                              <EmojiPicker
                                compact
                                serverEmojis={customEmojis}
                                onSelect={async (emoji) => {
                                  await onUpdateChannelIcon(server.id, ch.id, emoji);
                                  setIconPickerChannelId(null);
                                }}
                              />
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
                {canEdit && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!newChName.trim()) return;
                      await onCreateChannel(
                        server.id,
                        newChName.trim(),
                        newChType,
                        '',
                        newChIcon || undefined
                      );
                      setNewChName('');
                      setNewChIcon('');
                      setEmojiTarget('none');
                      setIconPickerChannelId(null);
                    }}
                    className="relative flex items-center gap-2 pt-2"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setIconPickerChannelId((prev) => (prev === 'new' ? null : 'new'));
                        setIconPickerTab('icons');
                      }}
                      className={`w-9 h-9 rounded-lg border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                        iconPickerChannelId === 'new'
                          ? 'bg-[#FF6A00]/20 border-[#FF6A00]'
                          : 'bg-[#09090B] border-white/10 hover:border-[#FF6A00]/70'
                      }`}
                      title="Pick icon or emoji for new channel"
                    >
                      <ChannelIcon
                        channel={{ type: newChType, icon: newChIcon }}
                        active={Boolean(newChIcon)}
                      />
                    </button>
                    <select
                      value={newChType}
                      onChange={(e) => setNewChType(e.target.value as 'text' | 'voice' | 'forum')}
                      className="px-2.5 py-2 rounded-lg bg-[#09090B] border border-white/10 text-xs text-white"
                    >
                      <option value="text">Text</option>
                      <option value="voice">Voice</option>
                      <option value="forum">Forum</option>
                    </select>
                    <input
                      type="text"
                      value={newChName}
                      onChange={(e) => setNewChName(e.target.value)}
                      placeholder="announcements"
                      className="flex-1 px-3 py-2 rounded-lg bg-[#09090B] border border-white/10 text-xs text-white focus:outline-none focus:border-[#FF6A00]"
                    />
                    <button
                      type="button"
                      onClick={() => setEmojiTarget((p) => (p === 'channel' ? 'none' : 'channel'))}
                      className="p-2 rounded-lg bg-white/[0.07] hover:bg-white/15 text-zinc-300 cursor-pointer"
                      title="Add emoji to channel name"
                    >
                      <Smile className="w-4 h-4" />
                    </button>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg bg-[#FF6A00] text-xs font-semibold text-white cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add</span>
                    </button>

                    {iconPickerChannelId === 'new' && (
                      <div className="absolute left-0 bottom-full mb-2 z-50 w-72 rounded-xl bg-[#18181E] border border-white/15 shadow-2xl p-3 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setIconPickerTab('icons')}
                              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                                iconPickerTab === 'icons'
                                  ? 'bg-[#FF6A00] text-white'
                                  : 'text-zinc-400 hover:text-white hover:bg-white/[0.06]'
                              }`}
                            >
                              Icons
                            </button>
                            <button
                              type="button"
                              onClick={() => setIconPickerTab('emojis')}
                              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                                iconPickerTab === 'emojis'
                                  ? 'bg-[#FF6A00] text-white'
                                  : 'text-zinc-400 hover:text-white hover:bg-white/[0.06]'
                              }`}
                            >
                              Emojis
                            </button>
                          </div>
                          <div className="flex items-center gap-1">
                            {newChIcon && (
                              <button
                                type="button"
                                onClick={() => {
                                  setNewChIcon('');
                                  setIconPickerChannelId(null);
                                }}
                                className="px-2 py-1 rounded text-[10px] text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
                              >
                                Reset
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setIconPickerChannelId(null)}
                              className="p-1 text-zinc-400 hover:text-white cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {iconPickerTab === 'icons' ? (
                          <div className="grid grid-cols-5 gap-1.5">
                            {CHANNEL_ICON_PRESETS.map(({ id, label, Icon }) => {
                              const selected = newChIcon === id;
                              return (
                                <button
                                  key={id}
                                  type="button"
                                  onClick={() => {
                                    setNewChIcon(id);
                                    setIconPickerChannelId(null);
                                  }}
                                  title={label}
                                  className={`h-9 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                                    selected
                                      ? 'bg-[#FF6A00] text-white'
                                      : 'bg-[#0C0C0F] text-zinc-300 hover:bg-white/10 hover:text-white'
                                  }`}
                                >
                                  <Icon className="w-4 h-4" />
                                </button>
                              );
                            })}
                          </div>
                        ) : (
                          <EmojiPicker
                            compact
                            serverEmojis={customEmojis}
                            onSelect={(emoji) => {
                              setNewChIcon(emoji);
                              setIconPickerChannelId(null);
                            }}
                          />
                        )}
                      </div>
                    )}

                    {emojiTarget === 'channel' && (
                      <div className="absolute right-0 bottom-full mb-2 z-40 p-3 rounded-xl bg-[#18181E] border border-white/15 shadow-2xl">
                        <EmojiPicker
                          compact
                          serverEmojis={customEmojis}
                          onSelect={(emoji) => setNewChName((v) => v + emoji)}
                        />
                      </div>
                    )}
                  </form>
                )}
              </div>

              {/* Rules */}
              <div className="pt-6 border-t border-white/[0.07] space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                    <ScrollText className="w-4 h-4 text-[#FF6A00]" />
                    Server Rules ({rules.length})
                  </h3>
                  {canEdit && rules.length === 0 && (
                    <button
                      type="button"
                      disabled={rulesBusy}
                      onClick={() => saveRulesList(STARTER_RULES.map((r, i) => ({ id: `rule_starter_${i}`, ...r })))}
                      className="px-3 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/15 text-xs font-semibold text-white cursor-pointer"
                    >
                      Load Starter Rules
                    </button>
                  )}
                </div>
                {rules.map((rule, idx) => (
                  <div key={rule.id} className="p-3 rounded-lg bg-[#09090B] border border-white/[0.07] flex items-start justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-white">
                        <span className="text-[#FF8A33] font-mono-tabular mr-2">{idx + 1}.</span>
                        {rule.title}
                      </div>
                      {rule.description && <p className="text-xs text-zinc-400 mt-0.5">{rule.description}</p>}
                    </div>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => saveRulesList(rules.filter((r) => r.id !== rule.id))}
                        className="p-1 text-zinc-500 hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
                {canEdit && (
                  <div className="space-y-2.5 pt-2">
                    <input
                      type="text"
                      value={newRuleTitle}
                      onChange={(e) => setNewRuleTitle(e.target.value)}
                      placeholder="Rule title"
                      className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-white/10 text-xs text-white"
                    />
                    <input
                      type="text"
                      value={newRuleDesc}
                      onChange={(e) => setNewRuleDesc(e.target.value)}
                      placeholder="Rule description"
                      className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-white/10 text-xs text-white"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={!newRuleTitle.trim() || rulesBusy}
                        onClick={async () => {
                          await saveRulesList([
                            ...rules,
                            { id: `rule_${Date.now()}`, title: newRuleTitle.trim(), description: newRuleDesc.trim() },
                          ]);
                          setNewRuleTitle('');
                          setNewRuleDesc('');
                        }}
                        className="px-3.5 py-2 rounded-lg bg-[#FF6A00] text-xs font-semibold text-white cursor-pointer disabled:opacity-45"
                      >
                        Add Rule
                      </button>
                      {textChannels.length > 0 && (
                        <>
                          <select
                            value={publishChannelId}
                            onChange={(e) => setPublishChannelId(e.target.value)}
                            className="px-2.5 py-2 rounded-lg bg-[#09090B] border border-white/10 text-xs text-white"
                          >
                            {textChannels.map((c) => (
                              <option key={c.id} value={c.id}>#{c.name}</option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={rulesBusy}
                            onClick={handlePublishRules}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/[0.08] hover:bg-white/15 text-xs font-medium text-white cursor-pointer"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>Post Rules</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* BOOST PERKS */}
          {tab === 'boost' && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-2xl font-bold text-white">Boost Perks</h2>
                <p className="text-sm text-zinc-400 mt-1">
                  Current Boosts: <span className="font-mono-tabular text-[#FF8A33] font-bold">{server.boostCount}</span>
                </p>
              </div>
              {[
                { level: 1, req: 2, perks: 'Custom Server Tag, 50 Emoji slots, HD voice rooms' },
                { level: 2, req: 5, perks: 'Custom Server Banner, 100 Emoji slots, Soundboard' },
                { level: 3, req: 10, perks: 'Priority Squad Finder spotlight, custom invite vanity' },
              ].map((tier) => {
                const unlocked = server.boostCount >= tier.req;
                return (
                  <div
                    key={tier.level}
                    className={`p-4 rounded-xl border ${unlocked ? 'bg-[#FF6A00]/10 border-[#FF6A00]/50' : 'bg-[#09090B] border-white/[0.08]'}`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-display font-bold text-white">Level {tier.level}</span>
                      <span className="text-xs font-mono-tabular text-zinc-400">
                        {unlocked ? 'Unlocked' : `${server.boostCount}/${tier.req} Boosts`}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-400 mt-1.5">{tier.perks}</p>
                  </div>
                );
              })}
            </div>
          )}

          {/* EMOJI */}
          {tab === 'emoji' && (
            <div className="space-y-5">
              <div>
                <h2 className="font-display text-2xl font-bold text-white">Emoji</h2>
                <p className="text-sm text-zinc-400 mt-1">Add custom emojis members can use across this server and channel names.</p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {customEmojis.map((em) => (
                  <div key={em.id} className="p-3 rounded-lg bg-[#09090B] border border-white/[0.07] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-2xl">{em.emoji}</span>
                      <span className="text-xs font-mono-tabular text-zinc-300 truncate">:{em.name}:</span>
                    </div>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={async () => {
                          const next = customEmojis.filter((x) => x.id !== em.id);
                          setCustomEmojis(next);
                          await onUpdate(server.id, { customEmojis: next });
                        }}
                        className="p-1 text-zinc-500 hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              {canEdit && (
                <div className="relative flex items-center gap-2 max-w-md pt-2">
                  <button
                    type="button"
                    onClick={() => setEmojiTarget((p) => (p === 'customEmoji' ? 'none' : 'customEmoji'))}
                    className="w-10 h-10 rounded-lg bg-[#09090B] border border-white/10 text-xl cursor-pointer"
                  >
                    {newEmojiChar}
                  </button>
                  <input
                    type="text"
                    value={newEmojiName}
                    onChange={(e) => setNewEmojiName(e.target.value.replace(/[^a-zA-Z0-9_]/g, ''))}
                    placeholder="emoji_name"
                    className="flex-1 px-3 py-2 rounded-lg bg-[#09090B] border border-white/10 text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      if (!newEmojiName.trim()) return;
                      const next = [...customEmojis, { id: `em_${Date.now()}`, name: newEmojiName.trim(), emoji: newEmojiChar }];
                      setCustomEmojis(next);
                      setNewEmojiName('');
                      await onUpdate(server.id, { customEmojis: next });
                    }}
                    className="px-4 py-2 rounded-lg bg-[#FF6A00] text-xs font-semibold text-white cursor-pointer"
                  >
                    Add Emoji
                  </button>
                  {emojiTarget === 'customEmoji' && (
                    <div className="absolute left-0 top-full mt-2 z-40 p-3 rounded-xl bg-[#18181E] border border-white/15 shadow-2xl">
                      <EmojiPicker compact onSelect={(emoji) => { setNewEmojiChar(emoji); setEmojiTarget('none'); }} />
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* STICKERS */}
          {tab === 'stickers' && (
            <div className="space-y-5">
              <div>
                <h2 className="font-display text-2xl font-bold text-white">Stickers</h2>
                <p className="text-sm text-zinc-400 mt-1">Create custom emoji stickers for your community.</p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {stickers.map((st) => (
                  <div key={st.id} className="p-4 rounded-xl bg-[#09090B] border border-white/[0.07] flex flex-col items-center relative">
                    <span className="text-4xl">{st.emoji}</span>
                    <span className="text-xs text-zinc-300 mt-2 truncate max-w-full">{st.name}</span>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={async () => {
                          const next = stickers.filter((x) => x.id !== st.id);
                          setStickers(next);
                          await onUpdate(server.id, { stickers: next });
                        }}
                        className="absolute top-1.5 right-1.5 p-1 text-zinc-500 hover:text-red-400 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              {canEdit && (
                <div className="relative flex items-center gap-2 max-w-md pt-2">
                  <button
                    type="button"
                    onClick={() => setEmojiTarget((p) => (p === 'sticker' ? 'none' : 'sticker'))}
                    className="w-10 h-10 rounded-lg bg-[#09090B] border border-white/10 text-xl cursor-pointer"
                  >
                    {newStickerEmoji}
                  </button>
                  <input
                    type="text"
                    value={newStickerName}
                    onChange={(e) => setNewStickerName(e.target.value)}
                    placeholder="Sticker name"
                    className="flex-1 px-3 py-2 rounded-lg bg-[#09090B] border border-white/10 text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      if (!newStickerName.trim()) return;
                      const next = [...stickers, { id: `st_${Date.now()}`, name: newStickerName.trim(), emoji: newStickerEmoji }];
                      setStickers(next);
                      setNewStickerName('');
                      await onUpdate(server.id, { stickers: next });
                    }}
                    className="px-4 py-2 rounded-lg bg-[#FF6A00] text-xs font-semibold text-white cursor-pointer"
                  >
                    Add Sticker
                  </button>
                  {emojiTarget === 'sticker' && (
                    <div className="absolute left-0 top-full mt-2 z-40 p-3 rounded-xl bg-[#18181E] border border-white/15 shadow-2xl">
                      <EmojiPicker compact onSelect={(emoji) => { setNewStickerEmoji(emoji); setEmojiTarget('none'); }} />
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* SOUNDBOARD */}
          {tab === 'soundboard' && (
            <div className="space-y-5">
              <div>
                <h2 className="font-display text-2xl font-bold text-white">Soundboard</h2>
                <p className="text-sm text-zinc-400 mt-1">Click any pad to preview soundboard effects.</p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {soundboard.map((sb) => (
                  <div key={sb.id} className="p-3 rounded-xl bg-[#09090B] border border-white/[0.08] flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => playSynthTone(sb.tone)}
                      className="flex items-center gap-2 text-sm text-white hover:text-[#FF8A33] cursor-pointer min-w-0"
                    >
                      <span className="text-lg">{sb.emoji}</span>
                      <span className="truncate">{sb.name}</span>
                    </button>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={async () => {
                          const next = soundboard.filter((x) => x.id !== sb.id);
                          setSoundboard(next);
                          await onUpdate(server.id, { soundboard: next });
                        }}
                        className="p-1 text-zinc-500 hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              {canEdit && (
                <div className="relative flex flex-wrap items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setEmojiTarget((p) => (p === 'sound' ? 'none' : 'sound'))}
                    className="w-10 h-10 rounded-lg bg-[#09090B] border border-white/10 text-xl cursor-pointer"
                  >
                    {newSoundEmoji}
                  </button>
                  <input
                    type="text"
                    value={newSoundName}
                    onChange={(e) => setNewSoundName(e.target.value)}
                    placeholder="Sound name"
                    className="w-40 px-3 py-2 rounded-lg bg-[#09090B] border border-white/10 text-xs text-white"
                  />
                  <select
                    value={newSoundTone}
                    onChange={(e) => setNewSoundTone(e.target.value)}
                    className="px-2.5 py-2 rounded-lg bg-[#09090B] border border-white/10 text-xs text-white"
                  >
                    {SOUND_PRESETS.map((p) => (
                      <option key={p.tone} value={p.tone}>{p.label}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!newSoundName.trim()) return;
                      const next = [...soundboard, { id: `sb_${Date.now()}`, name: newSoundName.trim(), emoji: newSoundEmoji, tone: newSoundTone }];
                      setSoundboard(next);
                      setNewSoundName('');
                      await onUpdate(server.id, { soundboard: next });
                    }}
                    className="px-4 py-2 rounded-lg bg-[#FF6A00] text-xs font-semibold text-white cursor-pointer"
                  >
                    Add Sound
                  </button>
                  {emojiTarget === 'sound' && (
                    <div className="absolute left-0 top-full mt-2 z-40 p-3 rounded-xl bg-[#18181E] border border-white/15 shadow-2xl">
                      <EmojiPicker compact onSelect={(emoji) => { setNewSoundEmoji(emoji); setEmojiTarget('none'); }} />
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* MEMBERS (with Role Assignment for channel permissions) */}
          {tab === 'members' && (
            <div className="space-y-4">
              <div>
                <h2 className="font-display text-2xl font-bold text-white">Members ({membersList.length})</h2>
                <p className="text-sm text-zinc-400 mt-1">
                  Assign roles to grant members access to private or read-only channels.
                </p>
              </div>
              <div className="rounded-xl bg-[#09090B] border border-white/[0.08] divide-y divide-white/[0.06]">
                {membersList.map((m) => {
                  const assignedIds = memberRoles[m.id] || [];
                  const isSrvOwner = m.id === server.ownerId;
                  return (
                    <div key={m.id} className="px-4 py-3 space-y-2">
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-white truncate">{m.displayName}</div>
                          <div className="text-xs text-zinc-500 font-mono-tabular">@{m.username}</div>
                        </div>
                        <span className="text-xs text-zinc-400 shrink-0">
                          {isSrvOwner ? 'Owner' : m.isOnline ? 'Online' : 'Offline'}
                        </span>
                      </div>
                      {roles.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          {roles.map((role) => {
                            const hasRole = assignedIds.includes(role.id);
                            return (
                              <button
                                key={role.id}
                                type="button"
                                disabled={!canEdit}
                                onClick={async () => {
                                  const nextForUser = hasRole
                                    ? assignedIds.filter((id) => id !== role.id)
                                    : [...assignedIds, role.id];
                                  const nextMap = { ...memberRoles, [m.id]: nextForUser };
                                  setMemberRoles(nextMap);
                                  await onUpdate(server.id, { memberRoles: nextMap });
                                }}
                                className={`inline-flex items-center gap-1.5 px-2 py-1 rounded text-[11px] font-medium border transition-colors ${
                                  hasRole
                                    ? 'bg-white/[0.12] border-white/25 text-white'
                                    : 'bg-transparent border-white/[0.08] text-zinc-500 hover:text-zinc-200'
                                } ${canEdit ? 'cursor-pointer' : 'opacity-70 cursor-default'}`}
                              >
                                <span
                                  className="w-2 h-2 rounded-full shrink-0"
                                  style={{ backgroundColor: role.color }}
                                />
                                <span>{role.name}</span>
                                {hasRole && <Check className="w-3 h-3 text-[#FF8A33]" />}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ROLES */}
          {tab === 'roles' && (
            <div className="space-y-5">
              <div>
                <h2 className="font-display text-2xl font-bold text-white">Roles</h2>
                <p className="text-sm text-zinc-400 mt-1">Organize members with custom colored roles.</p>
              </div>
              <div className="space-y-2">
                {roles.map((role) => (
                  <div key={role.id} className="px-4 py-3 rounded-lg bg-[#09090B] border border-white/[0.07] flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <span className="w-3 h-3 rounded-full" style={{ backgroundColor: role.color }} />
                      <span className="text-sm font-medium text-white">{role.name}</span>
                    </div>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={async () => {
                          const next = roles.filter((r) => r.id !== role.id);
                          setRoles(next);
                          await onUpdate(server.id, { roles: next });
                        }}
                        className="p-1 text-zinc-500 hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              {canEdit && (
                <div className="space-y-3 pt-2">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newRoleName}
                      onChange={(e) => setNewRoleName(e.target.value)}
                      placeholder="Role name (e.g. 🔥 VIP)"
                      className="flex-1 max-w-xs px-3 py-2 rounded-lg bg-[#09090B] border border-white/10 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        if (!newRoleName.trim()) return;
                        const next = [...roles, { id: `role_${Date.now()}`, name: newRoleName.trim(), color: newRoleColor, permissions: ['send_messages'] }];
                        setRoles(next);
                        setNewRoleName('');
                        await onUpdate(server.id, { roles: next });
                      }}
                      className="px-4 py-2 rounded-lg bg-[#FF6A00] text-xs font-semibold text-white cursor-pointer"
                    >
                      Create Role
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    {ROLE_COLORS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setNewRoleColor(hex)}
                        style={{ backgroundColor: hex }}
                        className={`w-6 h-6 rounded-full cursor-pointer ${newRoleColor === hex ? 'ring-2 ring-white ring-offset-2 ring-offset-[#141418]' : ''}`}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* INVITES */}
          {tab === 'invites' && (
            <div className="space-y-5">
              <h2 className="font-display text-2xl font-bold text-white">Invites</h2>
              <div className="p-5 rounded-xl bg-[#09090B] border border-white/[0.08] flex items-center justify-between gap-4">
                <div>
                  <div className="text-xs text-zinc-400">Active Invite Code</div>
                  <div className="font-mono-tabular text-xl font-bold text-white mt-1">{server.inviteCode}</div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(server.inviteCode).catch(() => {});
                      setCopiedCode(true);
                      setTimeout(() => setCopiedCode(false), 1600);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#FF6A00] text-xs font-semibold text-white cursor-pointer"
                  >
                    {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedCode ? 'Copied' : 'Copy'}</span>
                  </button>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => onUpdate(server.id, { regenerateInvite: true })}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/[0.08] hover:bg-white/15 text-xs font-medium text-white cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Reset</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ACCESS */}
          {tab === 'access' && (
            <div className="space-y-4">
              <h2 className="font-display text-2xl font-bold text-white">Access</h2>
              <div className="p-5 rounded-xl bg-[#09090B] border border-white/[0.08] space-y-2 text-sm text-zinc-300">
                <div>Visibility: <span className="text-white font-semibold">{server.isOfficial ? 'Public Official Server' : 'Invite Only'}</span></div>
                <p className="text-xs text-zinc-400">
                  Members can join using your active invite code <span className="font-mono-tabular text-zinc-200">{server.inviteCode}</span>.
                </p>
              </div>
            </div>
          )}

          {/* INTEGRATIONS (Webhooks) */}
          {tab === 'integrations' && (
            <div className="space-y-5">
              <h2 className="font-display text-2xl font-bold text-white">Integrations &amp; Webhooks</h2>
              {canEdit && (
                <form onSubmit={handleCreateWebhook} className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={whName}
                    onChange={(e) => setWhName(e.target.value)}
                    placeholder="Webhook name"
                    className="flex-1 min-w-[160px] px-3 py-2 rounded-lg bg-[#09090B] border border-white/10 text-xs text-white"
                  />
                  <select
                    value={whChannelId}
                    onChange={(e) => setWhChannelId(e.target.value)}
                    className="px-2.5 py-2 rounded-lg bg-[#09090B] border border-white/10 text-xs text-white"
                  >
                    {textChannels.map((c) => (
                      <option key={c.id} value={c.id}>#{c.name}</option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    disabled={whBusy || !whName.trim()}
                    className="px-4 py-2 rounded-lg bg-[#FF6A00] text-xs font-semibold text-white cursor-pointer disabled:opacity-45"
                  >
                    Create
                  </button>
                </form>
              )}
              <div className="space-y-2">
                {webhooks.map((hook) => (
                  <div key={hook.id} className="p-3.5 rounded-xl bg-[#09090B] border border-white/[0.08] flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-white">{hook.name}</div>
                      <div className="text-xs text-zinc-500">
                        #{server.channels.find((c) => c.id === hook.channelId)?.name || 'channel'}
                      </div>
                    </div>
                    {canEdit && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            await sendTestWebhook(currentUser, server, hook.channelId, hook.name);
                            onNotify('Test message posted.');
                          }}
                          className="px-3 py-1.5 rounded-md bg-white/[0.08] hover:bg-white/15 text-xs text-white cursor-pointer"
                        >
                          Test
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteWebhook(server.id, hook.id);
                            setWebhooks((prev) => prev.filter((w) => w.id !== hook.id));
                          }}
                          className="p-1.5 text-zinc-500 hover:text-red-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* APP DIRECTORY (24 Bots) */}
          {tab === 'apps' && (
            <div className="space-y-4">
              <div>
                <h2 className="font-display text-2xl font-bold text-white">App Directory</h2>
                <p className="text-sm text-zinc-400 mt-1">Install and configure StrikeChat bots ({installedBotIds.length} active).</p>
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={botSearch}
                  onChange={(e) => setBotSearch(e.target.value)}
                  placeholder="Search bots..."
                  className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#09090B] border border-white/10 text-xs text-white"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {BOT_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setBotCategory(cat)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                      botCategory === cat ? 'bg-[#FF6A00] text-white' : 'bg-white/[0.06] text-zinc-400 hover:text-white'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {filteredBots.map((bot) => {
                  const installed = installedBotIds.includes(bot.id);
                  return (
                    <div key={bot.id} className="p-3.5 rounded-xl bg-[#09090B] border border-white/[0.08] flex flex-col gap-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <div style={{ backgroundColor: bot.color }} className="w-9 h-9 rounded-lg flex items-center justify-center font-bold text-white text-sm shrink-0">
                            {bot.name.charAt(0)}
                          </div>
                          <div>
                            <div className="text-sm font-bold text-white">{bot.name}</div>
                            <div className="text-[11px] text-zinc-500">{bot.category}</div>
                          </div>
                        </div>
                      </div>
                      <p className="text-xs text-zinc-400 line-clamp-2">{bot.description}</p>
                      <div className="text-[10px] font-mono-tabular text-[#FF9D52]/90 truncate">
                        https://{bot.websiteLabel}
                      </div>
                      <div className="flex items-center gap-2 mt-auto flex-wrap">
                        {canEdit && (
                          <button
                            type="button"
                            disabled={botBusyId === bot.id}
                            onClick={() => handleToggleBot(bot.id)}
                            className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                              installed ? 'bg-red-500/15 text-red-300' : 'bg-[#FF6A00] text-white'
                            }`}
                          >
                            {installed ? 'Remove' : 'Add'}
                          </button>
                        )}
                        {installed && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setDashboardSetupMode(false);
                                setDashboardBot(bot);
                              }}
                              className="px-3 py-1.5 rounded-md bg-[#FF6A00]/20 hover:bg-[#FF6A00]/30 border border-[#FF6A00]/40 text-xs font-semibold text-[#FF9D52] cursor-pointer"
                            >
                              Dashboard ↗
                            </button>
                            <button
                              type="button"
                              onClick={() => handleTestBot(bot.id)}
                              className="px-3 py-1.5 rounded-md bg-white/[0.08] text-xs text-zinc-300 cursor-pointer"
                            >
                              Test
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Live Discord-style Server Card Preview */}
        {showPreviewCard && (
          <div className="hidden lg:block w-72 shrink-0 pt-2">
            <div className="sticky top-2 rounded-2xl overflow-hidden bg-[#1D1D23] border border-white/10 shadow-2xl">
              <div className="h-28 relative overflow-hidden" style={{ background: bannerCss }}>
                {banner && <img src={banner} alt="" className="w-full h-full object-cover" />}
              </div>
              <div className="px-4 pb-5 -mt-9 relative z-10">
                <div
                  style={{ backgroundColor: iconColor }}
                  className="w-16 h-16 rounded-2xl border-4 border-[#1D1D23] overflow-hidden flex items-center justify-center font-display font-extrabold text-xl text-white shadow-lg"
                >
                  {iconUrl ? (
                    <img src={iconUrl} alt={name} className="w-full h-full object-cover" />
                  ) : (
                    Array.from(name || 'S').slice(0, 2).join('').toUpperCase()
                  )}
                </div>
                <div className="mt-3 flex items-center gap-2 flex-wrap">
                  <h3 className="font-display font-bold text-lg text-white leading-tight truncate">
                    {name || 'Server Name'}
                  </h3>
                  {serverTag && (
                    <span className="px-1.5 py-0.5 rounded bg-white/10 text-[10px] font-semibold text-zinc-200">
                      {serverTag}
                    </span>
                  )}
                </div>
                <div className="mt-1 flex items-center gap-2 text-xs text-zinc-400">
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-emerald-400" />
                    {onlineCount} Online
                  </span>
                  <span>·</span>
                  <span>{server.memberIds.length} Members</span>
                </div>
                <div className="text-[11px] text-zinc-500 mt-0.5">Est. {estDate}</div>
                <p className="text-xs text-zinc-300 mt-3 leading-relaxed">
                  {description || 'Add a description to introduce your community.'}
                </p>
                {serverTags.length > 0 && (
                  <div className="mt-3.5 flex flex-wrap gap-1.5">
                    {serverTags.map((t) => (
                      <span
                        key={t}
                        className="px-2.5 py-1 rounded-full bg-white/[0.08] text-[11px] font-medium text-zinc-200"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Far Right Close Button (Matches Discord ESC circle) */}
        <div className="shrink-0 flex flex-col items-center pt-1">
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full border-2 border-zinc-500 hover:border-white text-zinc-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            title="Close (Esc)"
          >
            <X className="w-5 h-5" />
          </button>
          <span className="mt-1.5 text-[10px] font-semibold tracking-wider text-zinc-500">ESC</span>
        </div>
      </div>

      {/* Bot Dashboard Sub-Modal */}
      {dashboardBot && (
        <BotDashboardModal
          server={server}
          bot={dashboardBot}
          currentUser={currentUser}
          users={users}
          canEdit={canEdit}
          isSetupMode={dashboardSetupMode}
          onClose={() => setDashboardBot(null)}
          onSaved={(updated) => onServerReplaced(updated)}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}
