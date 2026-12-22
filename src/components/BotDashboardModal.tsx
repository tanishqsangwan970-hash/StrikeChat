import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  Gift,
  Globe,
  Hash,
  LayoutPanelTop,
  Lock,
  MessageSquarePlus,
  Music,
  Plus,
  Power,
  Send,
  Shield,
  ShieldCheck,
  Sparkles,
  Terminal,
  Ticket,
  Trash2,
  TrendingUp,
  UserCheck,
  X,
} from 'lucide-react';
import type {
  BotCatalogItem,
  BotConfig,
  BotCustomCommand,
  BotDashboardModule,
  BotEmbedField,
  BotMusicTrack,
  BotReactionRoleOption,
  BotSettingsMap,
  BotTicketOption,
  PublicUser,
  ServerItem,
} from '../types';
import { getBotDashboardDisplayUrl, getBotDashboardHash } from '../lib/bots';
import {
  getEffectiveBotConfig,
  publishBotPanelToChannel,
  type PublishPanelKind,
} from '../lib/botEngine';
import { postBotTestCard, saveBotConfig } from '../lib/firestoreStore';

const MODULE_META: Record<
  BotDashboardModule,
  { label: string; icon: React.ComponentType<{ className?: string }> }
> = {
  overview: { label: 'Overview', icon: Power },
  panel_builder: { label: 'Panel & Embed Builder', icon: LayoutPanelTop },
  automod: { label: 'Auto-Moderation', icon: Shield },
  verification: { label: 'Verification Panel', icon: ShieldCheck },
  reaction_roles: { label: 'Reaction Roles', icon: UserCheck },
  welcome: { label: 'Welcome & Goodbye', icon: Sparkles },
  leveling: { label: 'Leveling & XP', icon: TrendingUp },
  tickets: { label: 'Ticket Panels', icon: Ticket },
  music: { label: 'Music Player', icon: Music },
  giveaways: { label: 'Giveaways', icon: Gift },
  custom_commands: { label: 'Custom Commands', icon: MessageSquarePlus },
  permissions: { label: 'Permissions', icon: Lock },
  commands: { label: 'Slash Commands', icon: Terminal },
  audit_log: { label: 'Audit Log', icon: ClipboardList },
};

const COLOR_PRESETS = ['#FF6A00', '#3B82F6', '#10B981', '#0EA5E9', '#EF4444', '#8B5CF6', '#EC4899', '#F59E0B'];

function makeLocalId(prefix: string) {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

export function BotDashboardModal({
  server,
  bot,
  currentUser,
  users = [],
  canEdit,
  isSetupMode = false,
  initialModule,
  onClose,
  onSaved,
  onNotify,
}: {
  server: ServerItem | null;
  bot: BotCatalogItem | null;
  currentUser: PublicUser;
  users?: PublicUser[];
  canEdit: boolean;
  isSetupMode?: boolean;
  initialModule?: string;
  onClose: () => void;
  onSaved: (server: ServerItem) => void;
  onNotify: (msg: string, tone?: 'ok' | 'err') => void;
}) {
  const [activeMod, setActiveMod] = useState<BotDashboardModule>('overview');
  const [config, setConfig] = useState<BotConfig | null>(null);
  const [targetChannelId, setTargetChannelId] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);

  // Form states for addable items
  const [newFieldName, setNewFieldName] = useState('');
  const [newFieldValue, setNewFieldValue] = useState('');
  const [newCmdTrigger, setNewCmdTrigger] = useState('');
  const [newCmdResponse, setNewCmdResponse] = useState('');
  const [newCmdType, setNewCmdType] = useState<'exact' | 'contains' | 'slash'>('exact');
  const [newRoleEmoji, setNewRoleEmoji] = useState('🎮');
  const [newRoleLabel, setNewRoleLabel] = useState('');
  const [newRoleColor, setNewRoleColor] = useState('#FF6A00');
  const [newTicketEmoji, setNewTicketEmoji] = useState('🎫');
  const [newTicketLabel, setNewTicketLabel] = useState('');
  const [newTicketDesc, setNewTicketDesc] = useState('');
  const [newTrackTitle, setNewTrackTitle] = useState('');
  const [newTrackArtist, setNewTrackArtist] = useState('');

  useEffect(() => {
    if (!server || !bot) {
      setConfig(null);
      return;
    }
    const eff = getEffectiveBotConfig(server, bot);
    setConfig(eff);
    const fallbackCh =
      eff.logChannelId || server.channels.find((c) => c.type === 'text')?.id || '';
    setTargetChannelId(fallbackCh);
    if (initialModule && bot.modules.includes(initialModule as BotDashboardModule)) {
      setActiveMod(initialModule as BotDashboardModule);
    } else {
      setActiveMod('overview');
    }
  }, [server?.id, bot?.id, initialModule]);

  if (!server || !bot || !config) return null;

  const textChannels = server.channels.filter((c) => c.type === 'text');
  const selectedChannel =
    textChannels.find((c) => c.id === (targetChannelId || config.logChannelId)) ||
    textChannels[0];
  const isInstalled = (server.bots || []).includes(bot.id);
  const displayUrl = getBotDashboardDisplayUrl(server.id, bot);
  const fullHashUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}${getBotDashboardHash(server.id, bot)}`
      : displayUrl;

  function patchSetting<K extends keyof BotSettingsMap>(key: K, value: BotSettingsMap[K]) {
    setConfig((prev) =>
      prev ? { ...prev, settings: { ...prev.settings, [key]: value } } : prev
    );
  }

  function handleCopyDashboardUrl() {
    if (!bot) return;
    navigator.clipboard?.writeText(fullHashUrl).catch(() => {});
    setCopiedUrl(true);
    onNotify(`Copied ${bot.name} dashboard link!`);
    window.setTimeout(() => setCopiedUrl(false), 1800);
  }

  async function handleSave(deployPanel = false) {
    if (!server || !bot || !config) return;
    setSaving(true);
    try {
      const updatedCfg: BotConfig = {
        ...config,
        logChannelId: targetChannelId || config.logChannelId,
      };
      const res = await saveBotConfig(currentUser, server, bot.id, updatedCfg, deployPanel);
      onSaved(res.server);
      setConfig(res.server.botConfigs?.[bot.id] || updatedCfg);
      onNotify(
        res.deployedChannelName
          ? `${bot.name} saved & published to ${res.deployedChannelName}!`
          : `Saved ${bot.name} dashboard settings!`
      );
      if (isSetupMode) onClose();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save bot settings.', 'err');
    } finally {
      setSaving(false);
    }
  }

  function toggleActiveChannel(chId: string) {
    setConfig((prev) => {
      if (!prev) return prev;
      const cur = Array.isArray(prev.activeChannelIds) ? prev.activeChannelIds : [];
      const exists = cur.includes(chId);
      const next = exists ? cur.filter((id) => id !== chId) : [...cur, chId];
      const nextLog = next.includes(prev.logChannelId) ? prev.logChannelId : (next[0] || prev.logChannelId);
      return {
        ...prev,
        scope: 'selected',
        activeChannelIds: next,
        logChannelId: nextLog,
      };
    });
  }

  async function handlePublishPanel(kind: PublishPanelKind, customArg?: string) {
    if (!server || !bot || !config || !selectedChannel) {
      onNotify('Pick a text channel first.', 'err');
      return;
    }
    setPublishing(true);
    try {
      // Save latest settings first so the panel reflects unsaved edits
      let latestServer = server;
      if (canEdit) {
        const res = await saveBotConfig(
          currentUser,
          server,
          bot.id,
          { ...config, logChannelId: selectedChannel.id },
          false
        );
        latestServer = res.server;
        onSaved(res.server);
        setConfig(res.server.botConfigs?.[bot.id] || config);
      }
      await publishBotPanelToChannel(
        currentUser,
        latestServer,
        bot.id,
        selectedChannel.id,
        kind,
        customArg
      );
      onNotify(`${bot.name} published the ${kind.replace('_', ' ')} panel in #${selectedChannel.name}!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not publish panel.', 'err');
    } finally {
      setPublishing(false);
    }
  }

  async function handleTest() {
    if (!server || !bot) return;
    setSaving(true);
    try {
      const chName = await postBotTestCard(currentUser, server, bot.id);
      onNotify(`${bot.name} posted a status card in #${chName}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Bot test failed.', 'err');
    } finally {
      setSaving(false);
    }
  }

  const s = config.settings;
  const usersById = Object.fromEntries(users.map((u) => [u.id, u]));
  const xpLeaderboard = Object.entries(server.botStats || {})
    .map(([uid, st]) => ({
      uid,
      name: usersById[uid]?.displayName || (uid === currentUser.id ? currentUser.displayName : 'Member'),
      xp: st.xp || 0,
      level: st.level || 1,
      warns: st.warns || 0,
    }))
    .sort((a, b) => b.xp - a.xp);

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/85 backdrop-blur-sm flex items-center justify-center p-0 md:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full h-full md:h-[90vh] md:max-h-[820px] md:max-w-[1160px] flex flex-col md:rounded-2xl bg-[#0D0D11] border border-white/12 shadow-2xl overflow-hidden anim-strike-enter"
      >
        {/* Top Browser-Style Dashboard Address Bar */}
        <div className="px-4 py-2.5 bg-[#07070A] border-b border-white/[0.08] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <div className="hidden sm:flex items-center gap-1.5 mr-2 shrink-0">
              <span className="w-2.5 h-2.5 rounded-full bg-red-500/80" />
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400/80" />
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/80" />
            </div>
            <div className="flex-1 max-w-xl flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#14141A] border border-white/[0.08] min-w-0">
              <Globe className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="text-[11px] font-mono-tabular text-zinc-300 truncate">
                https://{displayUrl}/{activeMod}
              </span>
              <button
                type="button"
                onClick={handleCopyDashboardUrl}
                title="Copy shareable dashboard link"
                className="ml-auto inline-flex items-center gap-1 text-[10px] font-semibold text-[#FF9D52] hover:text-white cursor-pointer shrink-0"
              >
                {copiedUrl ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                <span>{copiedUrl ? 'Copied' : 'Copy Link'}</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`hidden sm:inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full ${
                config.enabled
                  ? 'bg-emerald-500/15 text-emerald-400'
                  : 'bg-zinc-700/60 text-zinc-300'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  config.enabled ? 'bg-emerald-400' : 'bg-zinc-400'
                }`}
              />
              {config.enabled ? 'Online' : 'Paused'}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/[0.07] hover:bg-white/[0.14] text-xs font-semibold text-zinc-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
              <span className="hidden sm:inline">Back to Server</span>
            </button>
          </div>
        </div>

        {/* Main Dashboard Split: Sidebar + Content */}
        <div className="flex-1 flex flex-col md:flex-row min-h-0">
          {/* Left Module Sidebar (MEE6 / Carl-bot / Dyno style) */}
          <aside className="w-full md:w-64 bg-[#0B0B0F] border-b md:border-b-0 md:border-r border-white/[0.07] flex flex-col shrink-0">
            <div className="p-4 border-b border-white/[0.06] flex items-center gap-3">
              <div
                style={{ backgroundColor: bot.color }}
                className="w-11 h-11 rounded-xl flex items-center justify-center font-display font-extrabold text-white text-lg shrink-0 shadow-lg"
              >
                {bot.name.charAt(0)}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-display font-bold text-white text-sm truncate">
                    {bot.name}
                  </span>
                  <span className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-[#FF6A00] text-[8px] font-bold uppercase text-white leading-none shrink-0">
                    <CheckCircle2 className="w-2.5 h-2.5" />
                    APP
                  </span>
                </div>
                <div className="text-[11px] text-zinc-400 truncate mt-0.5">
                  {server.name}
                </div>
              </div>
            </div>

            {/* Channel Scope Picker (Full Server or Multi-Channel) */}
            <div className="px-4 py-3 border-b border-white/[0.06] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                  <Hash className="w-3 h-3" />
                  <span>Where Bot Works</span>
                </label>
                <span className="text-[10px] font-mono-tabular text-[#FF9D52]">
                  {config.scope === 'selected'
                    ? `${(config.activeChannelIds || []).length} ch`
                    : 'All'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1">
                <button
                  type="button"
                  disabled={!canEdit}
                  onClick={() =>
                    setConfig((prev) => (prev ? { ...prev, scope: 'all' } : prev))
                  }
                  className={`px-2 py-1.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-60 ${
                    config.scope !== 'selected'
                      ? 'bg-[#FF6A00] text-white'
                      : 'bg-[#14141A] text-zinc-400 hover:text-white'
                  }`}
                >
                  Full Server
                </button>
                <button
                  type="button"
                  disabled={!canEdit}
                  onClick={() =>
                    setConfig((prev) => {
                      if (!prev) return prev;
                      const initial =
                        prev.activeChannelIds && prev.activeChannelIds.length > 0
                          ? prev.activeChannelIds
                          : targetChannelId
                          ? [targetChannelId]
                          : [];
                      return { ...prev, scope: 'selected', activeChannelIds: initial };
                    })
                  }
                  className={`px-2 py-1.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-60 ${
                    config.scope === 'selected'
                      ? 'bg-[#FF6A00] text-white'
                      : 'bg-[#14141A] text-zinc-400 hover:text-white'
                  }`}
                >
                  Pick Channels
                </button>
              </div>
              <div>
                <div className="text-[10px] text-zinc-500 mb-1">Primary / Log Channel</div>
                <select
                  value={targetChannelId}
                  onChange={(e) => {
                    setTargetChannelId(e.target.value);
                    setConfig((prev) =>
                      prev ? { ...prev, logChannelId: e.target.value } : prev
                    );
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#14141A] border border-white/10 text-xs text-white focus:outline-none focus:border-[#FF6A00]"
                >
                  {textChannels.map((c) => (
                    <option key={c.id} value={c.id}>
                      #{c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Module Links */}
            <nav className="flex-1 overflow-x-auto md:overflow-y-auto p-2 flex md:flex-col gap-1">
              {bot.modules.map((modId) => {
                const meta = MODULE_META[modId];
                const Icon = meta.icon;
                const active = activeMod === modId;
                return (
                  <button
                    key={modId}
                    type="button"
                    onClick={() => setActiveMod(modId)}
                    className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                      active
                        ? 'bg-[#FF6A00] text-white shadow-sm'
                        : 'text-zinc-400 hover:text-white hover:bg-white/[0.06]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{meta.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>

          {/* Right Module Workspace */}
          <div className="flex-1 flex flex-col min-w-0 min-h-0">
            <div className="flex-1 overflow-y-auto p-5 md:p-6 space-y-5">
              {!canEdit && (
                <div className="px-4 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200">
                  View-only mode — only the server owner can save changes or publish panels.
                </div>
              )}

              {isSetupMode && activeMod === 'overview' && (
                <div className="p-4 rounded-xl bg-[#FF6A00]/15 border border-[#FF6A00]/45 space-y-1.5">
                  <div className="text-sm font-bold text-white">
                    Step 1: Choose where {bot.name} should work automatically
                  </div>
                  <p className="text-xs text-zinc-200 leading-relaxed">
                    Run {bot.name} across your <strong>Full Server</strong> or pick one or more specific channels below (e.g., multiple welcome channels or mod channels). You can change this anytime.
                  </p>
                </div>
              )}

              {/* OVERVIEW */}
              {activeMod === 'overview' && (
                <div className="space-y-5">
                  <div>
                    <h2 className="font-display text-2xl font-bold text-white">
                      {bot.name} Overview
                    </h2>
                    <p className="text-sm text-zinc-400 mt-1">{bot.description}</p>
                  </div>

                  {/* Multi-channel / Full-Server Automatic Assignment Card */}
                  <div className="p-4 rounded-xl bg-[#14141A] border border-white/[0.1] space-y-3">
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <div>
                        <div className="text-sm font-bold text-white">
                          Active Channels (Auto-Run Scope)
                        </div>
                        <p className="text-xs text-zinc-400 mt-0.5">
                          {config.scope === 'selected'
                            ? `Working automatically in ${(config.activeChannelIds || []).length} selected channel(s).`
                            : `Working automatically across the full server (${textChannels.length} text channels).`}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={!canEdit}
                          onClick={() =>
                            setConfig((prev) => (prev ? { ...prev, scope: 'all' } : prev))
                          }
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                            config.scope !== 'selected'
                              ? 'bg-[#FF6A00] text-white'
                              : 'bg-white/[0.06] text-zinc-300 hover:bg-white/10'
                          }`}
                        >
                          Full Server (All)
                        </button>
                        <button
                          type="button"
                          disabled={!canEdit}
                          onClick={() =>
                            setConfig((prev) => {
                              if (!prev) return prev;
                              const nextIds =
                                prev.activeChannelIds && prev.activeChannelIds.length > 0
                                  ? prev.activeChannelIds
                                  : targetChannelId
                                  ? [targetChannelId]
                                  : textChannels[0]
                                  ? [textChannels[0].id]
                                  : [];
                              return { ...prev, scope: 'selected', activeChannelIds: nextIds };
                            })
                          }
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                            config.scope === 'selected'
                              ? 'bg-[#FF6A00] text-white'
                              : 'bg-white/[0.06] text-zinc-300 hover:bg-white/10'
                          }`}
                        >
                          Select Channels
                        </button>
                      </div>
                    </div>

                    {config.scope === 'selected' && (
                      <div className="pt-2 border-t border-white/[0.06] grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                        {textChannels.map((ch) => {
                          const checked = (config.activeChannelIds || []).includes(ch.id);
                          return (
                            <label
                              key={ch.id}
                              className={`flex items-center gap-2.5 px-3 py-2 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                                checked
                                  ? 'bg-[#FF6A00]/15 border-[#FF6A00]/60 text-white'
                                  : 'bg-[#0D0D11] border-white/[0.07] text-zinc-400 hover:text-zinc-200'
                              }`}
                            >
                              <input
                                type="checkbox"
                                disabled={!canEdit}
                                checked={checked}
                                onChange={() => toggleActiveChannel(ch.id)}
                                className="accent-[#FF6A00] rounded"
                              />
                              <span className="truncate">#{ch.name}</span>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="p-4 rounded-xl bg-[#14141A] border border-white/[0.08]">
                      <div className="text-[11px] text-zinc-400">Server Status</div>
                      <div className="text-lg font-display font-bold text-white mt-0.5 flex items-center gap-2">
                        <span
                          className={`w-2 h-2 rounded-full ${
                            config.enabled ? 'bg-emerald-400' : 'bg-zinc-500'
                          }`}
                        />
                        {config.enabled ? 'Active' : 'Paused'}
                      </div>
                    </div>
                    <div className="p-4 rounded-xl bg-[#14141A] border border-white/[0.08]">
                      <div className="text-[11px] text-zinc-400">Installed Modules</div>
                      <div className="text-lg font-display font-bold text-white mt-0.5">
                        {bot.modules.length} plugins
                      </div>
                    </div>
                    <div className="p-4 rounded-xl bg-[#14141A] border border-white/[0.08]">
                      <div className="text-[11px] text-zinc-400">Slash Commands</div>
                      <div className="text-lg font-display font-bold text-white mt-0.5">
                        {bot.commands.length} commands
                      </div>
                    </div>
                  </div>

                  <ToggleRow
                    title={`Enable ${bot.name} on ${server.name}`}
                    desc={`When enabled, ${bot.name} runs automatically (welcome/goodbye messages, auto-moderation, slowmode, XP leveling, and custom commands) across your selected scope.`}
                    checked={config.enabled}
                    disabled={!canEdit}
                    onToggle={() =>
                      setConfig((prev) => (prev ? { ...prev, enabled: !prev.enabled } : prev))
                    }
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-zinc-300 mb-1">
                        Command Prefix
                      </label>
                      <input
                        disabled={!canEdit}
                        type="text"
                        maxLength={8}
                        value={config.prefix}
                        onChange={(e) =>
                          setConfig((prev) => (prev ? { ...prev, prefix: e.target.value } : prev))
                        }
                        className="w-full px-3 py-2 rounded-lg bg-[#14141A] border border-white/10 text-xs font-mono-tabular text-white focus:outline-none focus:border-[#FF6A00]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-300 mb-1">
                        Who Can Run Commands?
                      </label>
                      <select
                        disabled={!canEdit}
                        value={config.commandAccess}
                        onChange={(e) =>
                          setConfig((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  commandAccess: e.target.value === 'owner' ? 'owner' : 'everyone',
                                }
                              : prev
                          )
                        }
                        className="w-full px-3 py-2 rounded-lg bg-[#14141A] border border-white/10 text-xs text-white focus:outline-none focus:border-[#FF6A00]"
                      >
                        <option value="everyone">All Server Members</option>
                        <option value="owner">Server Owner Only</option>
                      </select>
                    </div>
                  </div>

                  {/* Quick Jump Cards to Modules */}
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-zinc-400 mb-2.5">
                      Quick Setup Modules
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {bot.modules
                        .filter((m) => m !== 'overview')
                        .map((m) => {
                          const meta = MODULE_META[m];
                          const Icon = meta.icon;
                          return (
                            <button
                              key={m}
                              type="button"
                              onClick={() => setActiveMod(m)}
                              className="p-3.5 rounded-xl bg-[#14141A] hover:bg-[#1B1B23] border border-white/[0.08] hover:border-[#FF6A00]/50 flex items-center gap-3 text-left transition-colors cursor-pointer"
                            >
                              <div className="w-8 h-8 rounded-lg bg-[#FF6A00]/15 text-[#FF9D52] flex items-center justify-center shrink-0">
                                <Icon className="w-4 h-4" />
                              </div>
                              <div className="text-xs font-semibold text-white truncate">
                                {meta.label}
                              </div>
                            </button>
                          );
                        })}
                    </div>
                  </div>
                </div>
              )}

              {/* PANEL & EMBED BUILDER */}
              {activeMod === 'panel_builder' && (
                <div className="space-y-5">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div>
                      <h2 className="font-display text-2xl font-bold text-white">
                        Embed &amp; Panel Builder
                      </h2>
                      <p className="text-sm text-zinc-400 mt-0.5">
                        Design a custom Discord-style embed card and send it directly to #{selectedChannel?.name || 'channel'}.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={publishing || !canEdit || !selectedChannel}
                      onClick={() => void handlePublishPanel('custom_embed')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] disabled:opacity-50 text-xs font-bold text-white cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{publishing ? 'Sending...' : `Send to #${selectedChannel?.name || 'channel'}`}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    {/* Editor */}
                    <div className="space-y-3.5">
                      <div>
                        <label className="block text-xs font-medium text-zinc-300 mb-1">Title</label>
                        <input
                          disabled={!canEdit}
                          type="text"
                          value={s.panelTitle || ''}
                          onChange={(e) => patchSetting('panelTitle', e.target.value)}
                          className="w-full px-3 py-2 rounded-lg bg-[#14141A] border border-white/10 text-xs text-white focus:outline-none focus:border-[#FF6A00]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-zinc-300 mb-1">Description</label>
                        <textarea
                          disabled={!canEdit}
                          rows={4}
                          value={s.panelDescription || ''}
                          onChange={(e) => patchSetting('panelDescription', e.target.value)}
                          className="w-full px-3 py-2 rounded-lg bg-[#14141A] border border-white/10 text-xs text-white focus:outline-none focus:border-[#FF6A00] resize-none"
                        />
                        <p className="text-[11px] text-zinc-500 mt-1">
                          Variables: <code>{'{user}'}</code>, <code>{'{server}'}</code>, <code>{'{members}'}</code>
                        </p>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-zinc-300 mb-1.5">Accent Color</label>
                        <div className="flex flex-wrap gap-2">
                          {COLOR_PRESETS.map((c) => (
                            <button
                              key={c}
                              type="button"
                              disabled={!canEdit}
                              onClick={() => patchSetting('panelColor', c)}
                              style={{ backgroundColor: c }}
                              className={`w-7 h-7 rounded-lg cursor-pointer transition-transform ${
                                (s.panelColor || bot.color) === c
                                  ? 'ring-2 ring-white scale-110'
                                  : 'opacity-80 hover:opacity-100'
                              }`}
                            />
                          ))}
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-zinc-300 mb-1">Button Label (optional)</label>
                          <input
                            disabled={!canEdit}
                            type="text"
                            value={s.panelButtonLabel || ''}
                            onChange={(e) => patchSetting('panelButtonLabel', e.target.value)}
                            placeholder="Click Here"
                            className="w-full px-3 py-2 rounded-lg bg-[#14141A] border border-white/10 text-xs text-white focus:outline-none focus:border-[#FF6A00]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-zinc-300 mb-1">Footer Text</label>
                          <input
                            disabled={!canEdit}
                            type="text"
                            value={s.panelFooter || ''}
                            onChange={(e) => patchSetting('panelFooter', e.target.value)}
                            className="w-full px-3 py-2 rounded-lg bg-[#14141A] border border-white/10 text-xs text-white focus:outline-none focus:border-[#FF6A00]"
                          />
                        </div>
                      </div>

                      {/* Embed Fields */}
                      <div className="p-3.5 rounded-xl bg-[#14141A] border border-white/[0.08] space-y-2.5">
                        <div className="text-xs font-semibold text-white">Embed Fields</div>
                        {(s.panelFields || []).map((f, idx) => (
                          <div key={`${f.name}_${idx}`} className="flex items-center gap-2 text-xs">
                            <span className="font-semibold text-zinc-200 truncate">{f.name}:</span>
                            <span className="text-zinc-400 truncate flex-1">{f.value}</span>
                            {canEdit && (
                              <button
                                type="button"
                                onClick={() =>
                                  patchSetting(
                                    'panelFields',
                                    (s.panelFields || []).filter((_, i) => i !== idx)
                                  )
                                }
                                className="p-1 text-zinc-500 hover:text-red-400 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        ))}
                        {canEdit && (
                          <div className="flex gap-2 pt-1">
                            <input
                              type="text"
                              placeholder="Field name"
                              value={newFieldName}
                              onChange={(e) => setNewFieldName(e.target.value)}
                              className="w-1/3 px-2.5 py-1.5 rounded bg-[#09090B] border border-white/10 text-xs text-white focus:outline-none focus:border-[#FF6A00]"
                            />
                            <input
                              type="text"
                              placeholder="Field value"
                              value={newFieldValue}
                              onChange={(e) => setNewFieldValue(e.target.value)}
                              className="flex-1 px-2.5 py-1.5 rounded bg-[#09090B] border border-white/10 text-xs text-white focus:outline-none focus:border-[#FF6A00]"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                if (!newFieldName.trim() || !newFieldValue.trim()) return;
                                const next: BotEmbedField[] = [
                                  ...(s.panelFields || []),
                                  { name: newFieldName.trim(), value: newFieldValue.trim(), inline: true },
                                ];
                                patchSetting('panelFields', next);
                                setNewFieldName('');
                                setNewFieldValue('');
                              }}
                              className="px-2.5 py-1.5 rounded bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Live Discord Embed Preview */}
                    <div className="space-y-2">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                        Live Chat Preview
                      </div>
                      <div className="p-4 rounded-xl bg-[#16161C] border border-white/[0.08]">
                        <div className="flex items-start gap-3">
                          <div
                            style={{ backgroundColor: bot.color }}
                            className="w-9 h-9 rounded-full flex items-center justify-center font-display font-bold text-white text-sm shrink-0"
                          >
                            {bot.name.charAt(0)}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-sm font-bold text-white">{bot.name}</span>
                              <span className="px-1 py-0.5 rounded bg-[#FF6A00] text-[8px] font-bold uppercase text-white">
                                APP
                              </span>
                              <span className="text-[10px] text-zinc-500">Today</span>
                            </div>
                            <div
                              style={{ borderLeftColor: s.panelColor || bot.color }}
                              className="mt-2 rounded-lg bg-[#0D0D11] border border-white/[0.08] border-l-4 p-3.5 space-y-2"
                            >
                              <div className="text-sm font-bold text-white">
                                {s.panelTitle || `${bot.name} Panel`}
                              </div>
                              <p className="text-xs text-zinc-300 whitespace-pre-wrap leading-relaxed">
                                {s.panelDescription || 'Embed description preview.'}
                              </p>
                              {(s.panelFields || []).length > 0 && (
                                <div className="grid grid-cols-2 gap-2 pt-1">
                                  {(s.panelFields || []).map((f, i) => (
                                    <div key={i}>
                                      <div className="text-[11px] font-bold text-zinc-200">{f.name}</div>
                                      <div className="text-[11px] text-zinc-400">{f.value}</div>
                                    </div>
                                  ))}
                                </div>
                              )}
                              {s.panelFooter && (
                                <div className="text-[10px] text-zinc-500 pt-1 border-t border-white/[0.06]">
                                  {s.panelFooter}
                                </div>
                              )}
                            </div>
                            {s.panelButtonLabel && (
                              <div className="mt-2">
                                <span className="inline-flex items-center px-3 py-1.5 rounded-md bg-[#FF6A00] text-xs font-semibold text-white">
                                  {s.panelButtonLabel}
                                </span>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* AUTO-MODERATION */}
              {activeMod === 'automod' && (
                <div className="space-y-4">
                  <div>
                    <h2 className="font-display text-2xl font-bold text-white">Auto-Moderation</h2>
                    <p className="text-sm text-zinc-400 mt-1">
                      Rules actively scan messages in {server.name} in real time. Violations post alerts to #{selectedChannel?.name || 'mod-log'}.
                    </p>
                  </div>
                  <ToggleRow
                    title="Enable Auto-Moderation Shield"
                    desc="Scan incoming messages from non-owners automatically."
                    checked={Boolean(s.autoModEnabled)}
                    disabled={!canEdit}
                    onToggle={() => patchSetting('autoModEnabled', !s.autoModEnabled)}
                  />
                  <ToggleRow
                    title="Block External & Invite Links"
                    desc="Flag or block https://, www., and invite links."
                    checked={Boolean(s.antiLinks)}
                    disabled={!canEdit}
                    onToggle={() => patchSetting('antiLinks', !s.antiLinks)}
                  />
                  <ToggleRow
                    title="Strict Delete / Block Mode"
                    desc="Block violating messages from sending instead of only issuing a warning."
                    checked={Boolean(s.strictDelete)}
                    disabled={!canEdit}
                    onToggle={() => patchSetting('strictDelete', !s.strictDelete)}
                  />
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1">
                      Blocked Words (comma-separated)
                    </label>
                    <textarea
                      disabled={!canEdit}
                      rows={2}
                      value={s.blockedWords || ''}
                      onChange={(e) => patchSetting('blockedWords', e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-[#14141A] border border-white/10 text-xs text-white focus:outline-none focus:border-[#FF6A00] resize-none"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-zinc-300 mb-1">
                        Slowmode Interval (seconds)
                      </label>
                      <input
                        disabled={!canEdit}
                        type="number"
                        min={0}
                        max={300}
                        value={s.slowmodeSeconds ?? 0}
                        onChange={(e) => patchSetting('slowmodeSeconds', Number(e.target.value) || 0)}
                        className="w-full px-3 py-2 rounded-lg bg-[#14141A] border border-white/10 text-xs font-mono-tabular text-white focus:outline-none focus:border-[#FF6A00]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-300 mb-1">
                        Max Uppercase Caps ({s.maxCapsPercent ?? 80}%)
                      </label>
                      <input
                        disabled={!canEdit}
                        type="range"
                        min={40}
                        max={100}
                        value={s.maxCapsPercent ?? 80}
                        onChange={(e) => patchSetting('maxCapsPercent', Number(e.target.value))}
                        className="w-full accent-[#FF6A00] mt-2"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* VERIFICATION PANEL */}
              {activeMod === 'verification' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div>
                      <h2 className="font-display text-2xl font-bold text-white">Verification Panel</h2>
                      <p className="text-sm text-zinc-400 mt-0.5">
                        Post a one-click Verify button in your rules/welcome channel.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={publishing || !canEdit || !selectedChannel}
                      onClick={() => void handlePublishPanel('verify')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-bold text-white cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Publish Verify Panel</span>
                    </button>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1">Title</label>
                    <input
                      disabled={!canEdit}
                      type="text"
                      value={s.verifyTitle || ''}
                      onChange={(e) => patchSetting('verifyTitle', e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-[#14141A] border border-white/10 text-xs text-white focus:outline-none focus:border-[#FF6A00]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1">Instructions</label>
                    <textarea
                      disabled={!canEdit}
                      rows={3}
                      value={s.verifyText || ''}
                      onChange={(e) => patchSetting('verifyText', e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-[#14141A] border border-white/10 text-xs text-white focus:outline-none focus:border-[#FF6A00] resize-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1">Button Label</label>
                    <input
                      disabled={!canEdit}
                      type="text"
                      value={s.verifyButtonLabel || ''}
                      onChange={(e) => patchSetting('verifyButtonLabel', e.target.value)}
                      className="w-60 px-3 py-2 rounded-lg bg-[#14141A] border border-white/10 text-xs text-white focus:outline-none focus:border-[#FF6A00]"
                    />
                  </div>
                </div>
              )}

              {/* REACTION ROLES */}
              {activeMod === 'reaction_roles' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div>
                      <h2 className="font-display text-2xl font-bold text-white">Reaction Roles</h2>
                      <p className="text-sm text-zinc-400 mt-0.5">
                        Let members click role buttons inside chat to self-assign roles with live member counts.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={publishing || !canEdit || !selectedChannel}
                      onClick={() => void handlePublishPanel('reaction_roles')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] disabled:opacity-50 text-xs font-bold text-white cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Publish Role Panel</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-zinc-300 mb-1">Panel Title</label>
                      <input
                        disabled={!canEdit}
                        type="text"
                        value={s.reactionRoleTitle || ''}
                        onChange={(e) => patchSetting('reactionRoleTitle', e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-[#14141A] border border-white/10 text-xs text-white focus:outline-none focus:border-[#FF6A00]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-300 mb-1">Panel Message</label>
                      <input
                        disabled={!canEdit}
                        type="text"
                        value={s.reactionRoleText || ''}
                        onChange={(e) => patchSetting('reactionRoleText', e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-[#14141A] border border-white/10 text-xs text-white focus:outline-none focus:border-[#FF6A00]"
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    {(s.reactionRoles || []).map((r) => (
                      <div
                        key={r.id}
                        className="p-3 rounded-xl bg-[#14141A] border border-white/[0.08] flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="text-lg">{r.emoji}</span>
                          <span
                            style={{ backgroundColor: r.roleColor }}
                            className="w-2.5 h-2.5 rounded-full"
                          />
                          <span className="text-sm font-semibold text-white">{r.label}</span>
                        </div>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() =>
                              patchSetting(
                                'reactionRoles',
                                (s.reactionRoles || []).filter((x) => x.id !== r.id)
                              )
                            }
                            className="p-1.5 text-zinc-500 hover:text-red-400 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                  {canEdit && (
                    <div className="p-3.5 rounded-xl bg-[#14141A] border border-dashed border-white/15 flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        maxLength={4}
                        value={newRoleEmoji}
                        onChange={(e) => setNewRoleEmoji(e.target.value)}
                        className="w-12 text-center px-2 py-1.5 rounded bg-[#09090B] border border-white/10 text-sm text-white"
                      />
                      <input
                        type="text"
                        placeholder="Role name (e.g. Valorant)"
                        value={newRoleLabel}
                        onChange={(e) => setNewRoleLabel(e.target.value)}
                        className="flex-1 min-w-[140px] px-3 py-1.5 rounded bg-[#09090B] border border-white/10 text-xs text-white focus:outline-none focus:border-[#FF6A00]"
                      />
                      <input
                        type="color"
                        value={newRoleColor}
                        onChange={(e) => setNewRoleColor(e.target.value)}
                        className="w-9 h-8 rounded cursor-pointer bg-transparent border-0"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newRoleLabel.trim()) return;
                          const next: BotReactionRoleOption[] = [
                            ...(s.reactionRoles || []),
                            {
                              id: makeLocalId('rr'),
                              emoji: newRoleEmoji.trim() || '⭐',
                              label: newRoleLabel.trim(),
                              roleColor: newRoleColor,
                            },
                          ];
                          patchSetting('reactionRoles', next);
                          setNewRoleLabel('');
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] text-xs font-bold text-white cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Role</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* WELCOME & GOODBYE */}
              {activeMod === 'welcome' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div>
                      <h2 className="font-display text-2xl font-bold text-white">Welcome &amp; Goodbye</h2>
                      <p className="text-sm text-zinc-400 mt-0.5">
                        Greet new members with a styled embed card in #{selectedChannel?.name || 'welcome'}.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={publishing || !canEdit || !selectedChannel}
                      onClick={() => void handlePublishPanel('welcome')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] disabled:opacity-50 text-xs font-bold text-white cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Send Test Welcome</span>
                    </button>
                  </div>
                  <ToggleRow
                    title="Enable Welcome Embeds"
                    desc="Send a greeting card when members join."
                    checked={Boolean(s.welcomeEnabled)}
                    disabled={!canEdit}
                    onToggle={() => patchSetting('welcomeEnabled', !s.welcomeEnabled)}
                  />
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1">Welcome Title</label>
                    <input
                      disabled={!canEdit}
                      type="text"
                      value={s.welcomeTitle || ''}
                      onChange={(e) => patchSetting('welcomeTitle', e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-[#14141A] border border-white/10 text-xs text-white focus:outline-none focus:border-[#FF6A00]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1">Welcome Message</label>
                    <textarea
                      disabled={!canEdit}
                      rows={3}
                      value={s.welcomeMessage || ''}
                      onChange={(e) => patchSetting('welcomeMessage', e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-[#14141A] border border-white/10 text-xs text-white focus:outline-none focus:border-[#FF6A00] resize-none"
                    />
                    <p className="text-[11px] text-zinc-500 mt-1">
                      Placeholders: <code>{'{user}'}</code>, <code>{'{server}'}</code>, <code>{'{members}'}</code>
                    </p>
                  </div>
                  <div className="pt-3 border-t border-white/[0.07] space-y-3">
                    <ToggleRow
                      title="Enable Automatic Goodbye Messages"
                      desc="Post a farewell card automatically when a member leaves the server."
                      checked={Boolean(s.goodbyeEnabled)}
                      disabled={!canEdit}
                      onToggle={() => patchSetting('goodbyeEnabled', !s.goodbyeEnabled)}
                    />
                    {s.goodbyeEnabled && (
                      <div>
                        <label className="block text-xs font-medium text-zinc-300 mb-1">
                          Goodbye Message
                        </label>
                        <textarea
                          disabled={!canEdit}
                          rows={2}
                          value={s.goodbyeMessage || '{user} has left {server}. See you next time!'}
                          onChange={(e) => patchSetting('goodbyeMessage', e.target.value)}
                          className="w-full px-3 py-2 rounded-lg bg-[#14141A] border border-white/10 text-xs text-white focus:outline-none focus:border-[#FF6A00] resize-none"
                        />
                      </div>
                    )}
                  </div>
                  <div className="p-3.5 rounded-xl bg-[#14141A] border border-white/[0.08] space-y-2">
                    <div className="text-xs font-semibold text-white">
                      Welcome / Goodbye Channels (Select one or more)
                    </div>
                    <p className="text-[11px] text-zinc-400">
                      Automatically fires in every checked channel when someone joins or leaves.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 pt-1">
                      {textChannels.map((ch) => {
                        const checked =
                          config.scope === 'selected'
                            ? (config.activeChannelIds || []).includes(ch.id)
                            : ch.id === selectedChannel?.id;
                        return (
                          <label
                            key={ch.id}
                            className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-xs cursor-pointer ${
                              checked
                                ? 'bg-[#FF6A00]/15 border-[#FF6A00]/60 text-white'
                                : 'bg-[#0D0D11] border-white/[0.07] text-zinc-400'
                            }`}
                          >
                            <input
                              type="checkbox"
                              disabled={!canEdit}
                              checked={checked}
                              onChange={() => toggleActiveChannel(ch.id)}
                              className="accent-[#FF6A00]"
                            />
                            <span className="truncate">#{ch.name}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* LEVELING & XP */}
              {activeMod === 'leveling' && (
                <div className="space-y-4">
                  <div>
                    <h2 className="font-display text-2xl font-bold text-white">Leveling &amp; XP</h2>
                    <p className="text-sm text-zinc-400 mt-1">
                      Every message sent in {server.name} awards live XP saved in the database.
                    </p>
                  </div>
                  <ToggleRow
                    title="Announce Level-Ups"
                    desc="Post a celebratory Level-Up embed card when a member levels up."
                    checked={Boolean(s.levelUpAnnouncements)}
                    disabled={!canEdit}
                    onToggle={() => patchSetting('levelUpAnnouncements', !s.levelUpAnnouncements)}
                  />
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1">
                      XP Awarded Per Message ({s.xpPerMessage ?? 20} XP)
                    </label>
                    <input
                      disabled={!canEdit}
                      type="range"
                      min={5}
                      max={100}
                      value={s.xpPerMessage ?? 20}
                      onChange={(e) => patchSetting('xpPerMessage', Number(e.target.value))}
                      className="w-full max-w-sm accent-[#FF6A00]"
                    />
                  </div>
                  <div className="p-4 rounded-xl bg-[#14141A] border border-white/[0.08] space-y-2.5">
                    <div className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                      Live Server XP Leaderboard
                    </div>
                    {xpLeaderboard.length === 0 ? (
                      <div className="text-xs text-zinc-500">
                        No XP logged yet — send a chat message in any channel!
                      </div>
                    ) : (
                      xpLeaderboard.slice(0, 10).map((row, idx) => (
                        <div
                          key={row.uid}
                          className="flex items-center justify-between text-xs py-1.5 border-b border-white/[0.05] last:border-0"
                        >
                          <div className="flex items-center gap-2.5">
                            <span className="font-mono-tabular text-zinc-500 w-5">#{idx + 1}</span>
                            <span className="font-semibold text-white">{row.name}</span>
                          </div>
                          <span className="font-mono-tabular text-[#FF9D52]">
                            LVL {row.level} · {row.xp} XP
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* TICKET PANELS */}
              {activeMod === 'tickets' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div>
                      <h2 className="font-display text-2xl font-bold text-white">Ticket Panels</h2>
                      <p className="text-sm text-zinc-400 mt-0.5">
                        Configure Discord Ticket Tool style support panels with category buttons.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={publishing || !canEdit || !selectedChannel}
                      onClick={() => void handlePublishPanel('ticket')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0EA5E9] hover:bg-[#0284C7] disabled:opacity-50 text-xs font-bold text-white cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Publish Ticket Panel</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-zinc-300 mb-1">Panel Title</label>
                      <input
                        disabled={!canEdit}
                        type="text"
                        value={s.ticketPanelTitle || ''}
                        onChange={(e) => patchSetting('ticketPanelTitle', e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-[#14141A] border border-white/10 text-xs text-white focus:outline-none focus:border-[#FF6A00]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-300 mb-1">Ticket Prefix</label>
                      <input
                        disabled={!canEdit}
                        type="text"
                        value={s.ticketPrefix || 'ticket-'}
                        onChange={(e) => patchSetting('ticketPrefix', e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-[#14141A] border border-white/10 text-xs font-mono-tabular text-white focus:outline-none focus:border-[#FF6A00]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1">Support Panel Message</label>
                    <textarea
                      disabled={!canEdit}
                      rows={2}
                      value={s.ticketPanelText || ''}
                      onChange={(e) => patchSetting('ticketPanelText', e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-[#14141A] border border-white/10 text-xs text-white focus:outline-none focus:border-[#FF6A00] resize-none"
                    />
                  </div>
                  <div className="space-y-2">
                    {(s.ticketOptions || []).map((opt) => (
                      <div
                        key={opt.id}
                        className="p-3 rounded-xl bg-[#14141A] border border-white/[0.08] flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-white">
                            {opt.emoji} {opt.label}
                          </div>
                          <div className="text-xs text-zinc-400 truncate">{opt.description}</div>
                        </div>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() =>
                              patchSetting(
                                'ticketOptions',
                                (s.ticketOptions || []).filter((x) => x.id !== opt.id)
                              )
                            }
                            className="p-1.5 text-zinc-500 hover:text-red-400 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                  {canEdit && (
                    <div className="p-3.5 rounded-xl bg-[#14141A] border border-dashed border-white/15 flex flex-wrap gap-2">
                      <input
                        type="text"
                        maxLength={4}
                        value={newTicketEmoji}
                        onChange={(e) => setNewTicketEmoji(e.target.value)}
                        className="w-12 text-center px-2 py-1.5 rounded bg-[#09090B] border border-white/10 text-sm text-white"
                      />
                      <input
                        type="text"
                        placeholder="Category (e.g. Billing)"
                        value={newTicketLabel}
                        onChange={(e) => setNewTicketLabel(e.target.value)}
                        className="w-40 px-2.5 py-1.5 rounded bg-[#09090B] border border-white/10 text-xs text-white"
                      />
                      <input
                        type="text"
                        placeholder="Short description"
                        value={newTicketDesc}
                        onChange={(e) => setNewTicketDesc(e.target.value)}
                        className="flex-1 min-w-[140px] px-2.5 py-1.5 rounded bg-[#09090B] border border-white/10 text-xs text-white"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newTicketLabel.trim()) return;
                          const next: BotTicketOption[] = [
                            ...(s.ticketOptions || []),
                            {
                              id: makeLocalId('tk'),
                              emoji: newTicketEmoji.trim() || '🎫',
                              label: newTicketLabel.trim(),
                              description: newTicketDesc.trim() || 'Open a ticket with staff.',
                            },
                          ];
                          patchSetting('ticketOptions', next);
                          setNewTicketLabel('');
                          setNewTicketDesc('');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#0EA5E9] hover:bg-[#0284C7] text-xs font-bold text-white cursor-pointer"
                      >
                        Add Category
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* MUSIC PLAYER */}
              {activeMod === 'music' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div>
                      <h2 className="font-display text-2xl font-bold text-white">Music Player &amp; Queue</h2>
                      <p className="text-sm text-zinc-400 mt-0.5">
                        Manage DJ queue, default volume, and post the live Music Player panel to chat.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={publishing || !canEdit || !selectedChannel}
                      onClick={() => void handlePublishPanel('music')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] disabled:opacity-50 text-xs font-bold text-white cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Publish Queue Panel</span>
                    </button>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1">
                      Default Volume ({s.djVolume ?? 80}%)
                    </label>
                    <input
                      disabled={!canEdit}
                      type="range"
                      min={0}
                      max={150}
                      value={s.djVolume ?? 80}
                      onChange={(e) => patchSetting('djVolume', Number(e.target.value))}
                      className="w-full max-w-sm accent-[#FF6A00]"
                    />
                  </div>
                  <ToggleRow
                    title="DJ Only Controls"
                    desc="Restrict skipping and clearing tracks to server owners."
                    checked={Boolean(s.djOnly)}
                    disabled={!canEdit}
                    onToggle={() => patchSetting('djOnly', !s.djOnly)}
                  />
                  <div className="space-y-2">
                    {(s.musicQueue || []).map((t, i) => (
                      <div
                        key={t.id}
                        className="p-3 rounded-xl bg-[#14141A] border border-white/[0.08] flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-white truncate">
                            {i === 0 ? '▶️ ' : `${i + 1}. `}{t.title}
                          </div>
                          <div className="text-xs text-zinc-400">
                            {t.artist} · {t.duration} · by {t.requestedBy}
                          </div>
                        </div>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() =>
                              patchSetting(
                                'musicQueue',
                                (s.musicQueue || []).filter((x) => x.id !== t.id)
                              )
                            }
                            className="p-1.5 text-zinc-500 hover:text-red-400 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                  {canEdit && (
                    <div className="flex flex-wrap gap-2">
                      <input
                        type="text"
                        placeholder="Track title"
                        value={newTrackTitle}
                        onChange={(e) => setNewTrackTitle(e.target.value)}
                        className="flex-1 min-w-[150px] px-3 py-1.5 rounded-lg bg-[#14141A] border border-white/10 text-xs text-white"
                      />
                      <input
                        type="text"
                        placeholder="Artist"
                        value={newTrackArtist}
                        onChange={(e) => setNewTrackArtist(e.target.value)}
                        className="w-40 px-3 py-1.5 rounded-lg bg-[#14141A] border border-white/10 text-xs text-white"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newTrackTitle.trim()) return;
                          const trk: BotMusicTrack = {
                            id: makeLocalId('trk'),
                            title: newTrackTitle.trim(),
                            artist: newTrackArtist.trim() || 'Unknown Artist',
                            duration: '3:05',
                            requestedBy: currentUser.displayName,
                          };
                          patchSetting('musicQueue', [...(s.musicQueue || []), trk]);
                          setNewTrackTitle('');
                          setNewTrackArtist('');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] text-xs font-bold text-white cursor-pointer"
                      >
                        Add Track
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* GIVEAWAYS */}
              {activeMod === 'giveaways' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div>
                      <h2 className="font-display text-2xl font-bold text-white">Giveaway Builder</h2>
                      <p className="text-sm text-zinc-400 mt-0.5">
                        Launch an interactive giveaway card with live entrant counts and a Draw Winner button.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={publishing || !canEdit || !selectedChannel}
                      onClick={() => void handlePublishPanel('giveaway', s.giveawayPrize)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#EF4444] hover:bg-[#DC2626] disabled:opacity-50 text-xs font-bold text-white cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Start Giveaway</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-3">
                      <label className="block text-xs font-medium text-zinc-300 mb-1">Prize Name</label>
                      <input
                        disabled={!canEdit}
                        type="text"
                        value={s.giveawayPrize || ''}
                        onChange={(e) => patchSetting('giveawayPrize', e.target.value)}
                        placeholder="500 Sparks Drop"
                        className="w-full px-3 py-2 rounded-lg bg-[#14141A] border border-white/10 text-xs text-white focus:outline-none focus:border-[#FF6A00]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-300 mb-1">Duration (minutes)</label>
                      <input
                        disabled={!canEdit}
                        type="number"
                        min={1}
                        max={10080}
                        value={s.giveawayDurationMins ?? 60}
                        onChange={(e) =>
                          patchSetting('giveawayDurationMins', Number(e.target.value) || 60)
                        }
                        className="w-full px-3 py-2 rounded-lg bg-[#14141A] border border-white/10 text-xs font-mono-tabular text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-300 mb-1">Max Entrants</label>
                      <input
                        disabled={!canEdit}
                        type="number"
                        min={2}
                        max={10000}
                        value={s.giveawayMaxEntrants ?? 250}
                        onChange={(e) =>
                          patchSetting('giveawayMaxEntrants', Number(e.target.value) || 250)
                        }
                        className="w-full px-3 py-2 rounded-lg bg-[#14141A] border border-white/10 text-xs font-mono-tabular text-white"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* CUSTOM COMMANDS */}
              {activeMod === 'custom_commands' && (
                <div className="space-y-4">
                  <div>
                    <h2 className="font-display text-2xl font-bold text-white">Custom Commands &amp; Auto-Responders</h2>
                    <p className="text-sm text-zinc-400 mt-1">
                      Create custom triggers that {bot.name} replies to automatically in chat.
                    </p>
                  </div>
                  <div className="space-y-2">
                    {(s.customCommands || []).map((cc) => (
                      <div
                        key={cc.id}
                        className="p-3.5 rounded-xl bg-[#14141A] border border-white/[0.08] flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <code className="text-xs font-bold text-[#FF9D52]">
                              {cc.matchType === 'slash' ? `/${cc.trigger}` : cc.trigger}
                            </code>
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/[0.07] text-zinc-300 uppercase">
                              {cc.matchType}
                            </span>
                          </div>
                          <div className="text-xs text-zinc-400 mt-0.5 truncate">{cc.response}</div>
                        </div>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() =>
                              patchSetting(
                                'customCommands',
                                (s.customCommands || []).filter((x) => x.id !== cc.id)
                              )
                            }
                            className="p-1.5 text-zinc-500 hover:text-red-400 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                  {canEdit && (
                    <div className="p-4 rounded-xl bg-[#14141A] border border-dashed border-white/15 space-y-2.5">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="text"
                          placeholder="Trigger word (e.g. ip)"
                          value={newCmdTrigger}
                          onChange={(e) => setNewCmdTrigger(e.target.value)}
                          className="sm:col-span-2 px-3 py-2 rounded-lg bg-[#09090B] border border-white/10 text-xs text-white"
                        />
                        <select
                          value={newCmdType}
                          onChange={(e) =>
                            setNewCmdType(e.target.value as 'exact' | 'contains' | 'slash')
                          }
                          className="px-3 py-2 rounded-lg bg-[#09090B] border border-white/10 text-xs text-white"
                        >
                          <option value="exact">Exact Match</option>
                          <option value="contains">Contains Word</option>
                          <option value="slash">/Slash Command</option>
                        </select>
                      </div>
                      <textarea
                        rows={2}
                        placeholder="Bot reply (supports {user} and {server})..."
                        value={newCmdResponse}
                        onChange={(e) => setNewCmdResponse(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-white/10 text-xs text-white resize-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newCmdTrigger.trim() || !newCmdResponse.trim()) return;
                          const next: BotCustomCommand[] = [
                            ...(s.customCommands || []),
                            {
                              id: makeLocalId('cc'),
                              trigger: newCmdTrigger.trim(),
                              response: newCmdResponse.trim(),
                              matchType: newCmdType,
                              enabled: true,
                            },
                          ];
                          patchSetting('customCommands', next);
                          setNewCmdTrigger('');
                          setNewCmdResponse('');
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] text-xs font-bold text-white cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Command</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* PERMISSIONS */}
              {activeMod === 'permissions' && (
                <div className="space-y-3">
                  <div>
                    <h2 className="font-display text-2xl font-bold text-white">Bot Permissions</h2>
                    <p className="text-sm text-zinc-400 mt-1">
                      Core permissions are locked for reliability. Toggle optional permissions below.
                    </p>
                  </div>
                  {bot.permissions.map((perm) => {
                    const enabled = perm.locked ? true : Boolean(config.permissions[perm.key]);
                    return (
                      <div
                        key={perm.key}
                        className="p-3.5 rounded-xl bg-[#14141A] border border-white/[0.08] flex items-center justify-between gap-4"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-white">{perm.label}</span>
                            {perm.locked && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded bg-white/[0.08] text-zinc-300">
                                <Lock className="w-2.5 h-2.5" />
                                Required
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-zinc-400 mt-0.5">{perm.description}</p>
                        </div>
                        <button
                          type="button"
                          disabled={!canEdit || perm.locked}
                          onClick={() =>
                            setConfig((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    permissions: { ...prev.permissions, [perm.key]: !enabled },
                                  }
                                : prev
                            )
                          }
                          className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                            enabled ? 'bg-[#FF6A00]' : 'bg-zinc-700'
                          } ${perm.locked || !canEdit ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer'}`}
                        >
                          <span
                            className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                              enabled ? 'translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* SLASH COMMANDS */}
              {activeMod === 'commands' && (
                <div className="space-y-3">
                  <div>
                    <h2 className="font-display text-2xl font-bold text-white">Slash Commands</h2>
                    <p className="text-sm text-zinc-400 mt-1">
                      Type <code className="text-[#FF9D52]">/</code> in any text channel to use these commands live.
                    </p>
                  </div>
                  {bot.commands.map((cmd) => (
                    <div
                      key={cmd.name}
                      className="p-3.5 rounded-xl bg-[#14141A] border border-white/[0.08] flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <code className="text-sm font-bold text-white">/{cmd.name}</code>
                          <span className="text-[11px] font-mono-tabular text-zinc-500">
                            {cmd.usage}
                          </span>
                          {cmd.adminOnly && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#FF6A00]/20 text-[#FF9D52]">
                              Owner
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-zinc-400 mt-0.5">{cmd.description}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(`/${cmd.name}`).catch(() => {});
                          setCopiedCmd(cmd.name);
                          setTimeout(() => setCopiedCmd(null), 1500);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-white/[0.08] hover:bg-white/15 text-[11px] font-semibold text-white cursor-pointer shrink-0"
                      >
                        {copiedCmd === cmd.name ? (
                          <Check className="w-3 h-3 text-[#FF6A00]" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{copiedCmd === cmd.name ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* AUDIT LOG */}
              {activeMod === 'audit_log' && (
                <div className="space-y-3">
                  <div>
                    <h2 className="font-display text-2xl font-bold text-white">Dashboard Audit Log</h2>
                    <p className="text-sm text-zinc-400 mt-1">
                      Recent changes made to {bot.name} on {server.name}.
                    </p>
                  </div>
                  {(s.auditLog || []).length === 0 ? (
                    <div className="p-6 rounded-xl bg-[#14141A] border border-white/[0.08] text-xs text-zinc-500 text-center">
                      No changes logged yet. Save settings to record an entry.
                    </div>
                  ) : (
                    (s.auditLog || []).map((entry) => (
                      <div
                        key={entry.id}
                        className="p-3.5 rounded-xl bg-[#14141A] border border-white/[0.08] flex items-start justify-between gap-3"
                      >
                        <div>
                          <div className="text-xs font-bold text-white">{entry.action}</div>
                          <div className="text-xs text-zinc-400 mt-0.5">{entry.detail}</div>
                        </div>
                        <div className="text-[10px] font-mono-tabular text-zinc-500 text-right shrink-0">
                          <div>{entry.actor}</div>
                          <div>{new Date(entry.createdAt).toLocaleDateString()}</div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* Bottom Save Action Bar */}
            <div className="px-5 py-3.5 bg-[#09090B] border-t border-white/[0.08] flex items-center justify-between gap-3 flex-wrap shrink-0">
              <button
                type="button"
                disabled={saving || !isInstalled}
                onClick={() => void handleTest()}
                className="px-3.5 py-2 rounded-lg bg-white/[0.08] hover:bg-white/15 disabled:opacity-45 text-xs font-semibold text-zinc-200 cursor-pointer"
              >
                Send Status Card
              </button>
              <div className="flex items-center gap-2">
                {canEdit && (
                  <>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSave(false)}
                      className="px-3.5 py-2 rounded-lg bg-white/[0.09] hover:bg-white/15 disabled:opacity-50 text-xs font-semibold text-white cursor-pointer"
                    >
                      Save Changes
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSave(true)}
                      className="px-4 py-2 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] disabled:opacity-50 text-xs font-bold text-white cursor-pointer"
                    >
                      {saving
                        ? 'Publishing...'
                        : config.scope === 'selected' && (config.activeChannelIds || []).length > 1
                        ? `Save & Publish to ${(config.activeChannelIds || []).length} Channels`
                        : `Save & Publish Panel to #${selectedChannel?.name || 'channel'}`}
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ToggleRow({
  title,
  desc,
  checked,
  disabled,
  onToggle,
}: {
  title: string;
  desc: string;
  checked: boolean;
  disabled: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="p-3.5 rounded-xl bg-[#14141A] border border-white/[0.08] flex items-center justify-between gap-4">
      <div className="min-w-0">
        <div className="text-sm font-semibold text-white">{title}</div>
        <div className="text-xs text-zinc-400 mt-0.5">{desc}</div>
      </div>
      <button
        type="button"
        disabled={disabled}
        onClick={onToggle}
        className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
          checked ? 'bg-[#FF6A00]' : 'bg-zinc-700'
        } ${disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
      >
        <span
          className={`block w-5 h-5 rounded-full bg-white transition-transform ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  );
}
