import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Lock,
  Power,
  Shield,
  SlidersHorizontal,
  Terminal,
  X,
} from 'lucide-react';
import type { BotCatalogItem, BotConfig, BotSettingsMap, ServerItem } from '../types';
import { apiRequest } from '../lib/api';

type DashTab = 'overview' | 'permissions' | 'settings' | 'commands';

function makeInitialConfig(bot: BotCatalogItem, server: ServerItem): BotConfig {
  const existing = server.botConfigs?.[bot.id];
  const firstText = server.channels.find((c) => c.type === 'text')?.id || '';
  const permissions: Record<string, boolean> = {};
  for (const p of bot.permissions) {
    permissions[p.key] = p.locked ? true : (existing?.permissions?.[p.key] ?? p.defaultEnabled);
  }
  return {
    enabled: existing?.enabled ?? true,
    logChannelId: existing?.logChannelId || firstText,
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

export function BotDashboardModal({
  server,
  bot,
  canEdit,
  isSetupMode = false,
  onClose,
  onSaved,
  onNotify,
}: {
  server: ServerItem | null;
  bot: BotCatalogItem | null;
  canEdit: boolean;
  isSetupMode?: boolean;
  onClose: () => void;
  onSaved: (server: ServerItem) => void;
  onNotify: (msg: string, tone?: 'ok' | 'err') => void;
}) {
  const [tab, setTab] = useState<DashTab>('overview');
  const [config, setConfig] = useState<BotConfig | null>(null);
  const [saving, setSaving] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);

  useEffect(() => {
    if (!server || !bot) {
      setConfig(null);
      return;
    }
    setConfig(makeInitialConfig(bot, server));
    setTab('overview');
  }, [server?.id, bot?.id]);

  if (!server || !bot || !config) return null;

  const textChannels = server.channels.filter((c) => c.type === 'text');
  const isInstalled = (server.bots || []).includes(bot.id);
  const selectedChannel = textChannels.find((c) => c.id === config.logChannelId) || textChannels[0];
  const channelLabel =
    bot.id === 'bot_tickettool'
      ? 'Support / Help Channel'
      : bot.id === 'bot_giveawaybot'
      ? 'Giveaway Drops Channel'
      : bot.id === 'bot_invitetracker'
      ? 'Member Join / Invite Log Channel'
      : bot.category === 'Leveling' || bot.id === 'bot_koya'
      ? 'Welcome & Level-Up Channel'
      : bot.category === 'Moderation'
      ? 'Moderation / Alert Log Channel'
      : bot.category === 'Music'
      ? 'Music Lounge Channel'
      : 'Working Channel';

  function patchSetting<K extends keyof BotSettingsMap>(key: K, value: BotSettingsMap[K]) {
    setConfig((prev) =>
      prev ? { ...prev, settings: { ...prev.settings, [key]: value } } : prev
    );
  }

  async function handleSave(deployPanel = true) {
    if (!server || !bot || !config) return;
    setSaving(true);
    try {
      const res = await apiRequest<{ server: ServerItem; deployedChannelName?: string | null }>(
        `/api/servers/${server.id}/bots/${bot.id}/config`,
        {
          method: 'PUT',
          body: JSON.stringify({ ...config, deployPanel }),
        }
      );
      onSaved(res.server);
      onNotify(
        res.deployedChannelName
          ? `${bot.name} is now LIVE automatically in #${res.deployedChannelName}!`
          : `Saved ${bot.name} dashboard settings!`
      );
      if (isSetupMode) onClose();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save bot settings.', 'err');
    } finally {
      setSaving(false);
    }
  }

  async function handleTest() {
    if (!server || !bot) return;
    setSaving(true);
    try {
      const res = await apiRequest<{ channelName: string }>(
        `/api/servers/${server.id}/bots/${bot.id}/test`,
        { method: 'POST' }
      );
      onNotify(`${bot.name} posted a status card in #${res.channelName}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Bot test failed.', 'err');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-center justify-center p-0 sm:p-5"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full h-full sm:h-[78vh] sm:max-h-[680px] sm:max-w-3xl flex flex-col sm:rounded-2xl bg-[#121216] border border-white/10 shadow-2xl overflow-hidden anim-strike-enter"
      >
        {/* Header */}
        <div className="px-6 py-4 bg-[#0B0B0F] border-b border-white/[0.08] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3.5 min-w-0">
            <div
              style={{ backgroundColor: bot.color }}
              className="w-11 h-11 rounded-xl flex items-center justify-center font-display font-bold text-white text-base shrink-0 shadow-lg"
            >
              {bot.name.charAt(0)}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-display font-bold text-white text-lg truncate">
                  {bot.name} Dashboard
                </h2>
                <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#FF6A00]/20 text-[#FF9D52]">
                  {bot.category}
                </span>
                <span
                  className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                    config.enabled
                      ? 'bg-emerald-500/15 text-emerald-400'
                      : 'bg-zinc-700/60 text-zinc-300'
                  }`}
                >
                  {config.enabled ? 'Active' : 'Paused'}
                </span>
              </div>
              <p className="text-xs text-zinc-400 truncate mt-0.5">
                {server.name} · {isInstalled ? 'Installed' : 'Not yet added'} · Run{' '}
                <code className="text-[#FF9D52]">/dashboard {bot.name}</code> anytime
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sub Navigation */}
        <div className="px-6 py-2 bg-[#0B0B0F] border-b border-white/[0.06] flex items-center gap-1 overflow-x-auto shrink-0">
          {(
            [
              { id: 'overview', label: 'Overview', icon: Power },
              { id: 'permissions', label: 'Permissions', icon: Shield },
              { id: 'settings', label: 'Job Settings', icon: SlidersHorizontal },
              { id: 'commands', label: `Commands (${bot.commands.length})`, icon: Terminal },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                tab === id
                  ? 'bg-[#FF6A00] text-white'
                  : 'text-zinc-400 hover:text-white hover:bg-white/[0.06]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {tab === 'overview' && (
            <div className="space-y-4">
              {isSetupMode && (
                <div className="p-4 rounded-xl bg-[#FF6A00]/15 border border-[#FF6A00]/40 space-y-1">
                  <div className="text-sm font-bold text-white">
                    Quick Setup — Tell {bot.name} Where to Work
                  </div>
                  <p className="text-xs text-zinc-200 leading-relaxed">
                    Choose the channel below, check the permissions tab if you want, and hit{' '}
                    <strong>Save &amp; Activate</strong>. {bot.name} will automatically post its panel
                    and start working right away — no slash commands needed!
                  </p>
                </div>
              )}

              <p className="text-sm text-zinc-300 leading-relaxed">{bot.description}</p>

              <div className="p-4 rounded-xl bg-[#09090B] border border-white/[0.08] flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-semibold text-white">Bot Status</div>
                  <div className="text-xs text-zinc-400 mt-0.5">
                    When active, {bot.name} works automatically in{' '}
                    <span className="text-[#FF9D52] font-medium">
                      #{selectedChannel?.name || 'general'}
                    </span>{' '}
                    — slash commands are only needed for previews &amp; stats.
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!canEdit}
                  onClick={() =>
                    setConfig((prev) => (prev ? { ...prev, enabled: !prev.enabled } : prev))
                  }
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50 ${
                    config.enabled
                      ? 'bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30'
                      : 'bg-white/10 text-zinc-300 hover:bg-white/20'
                  }`}
                >
                  {config.enabled ? 'Enabled' : 'Paused'}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#FF9D52] mb-1">
                    {channelLabel}
                  </label>
                  <select
                    disabled={!canEdit}
                    value={config.logChannelId}
                    onChange={(e) =>
                      setConfig((prev) =>
                        prev ? { ...prev, logChannelId: e.target.value } : prev
                      )
                    }
                    className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-[#FF6A00]/40 text-xs text-white focus:outline-none focus:border-[#FF6A00]"
                  >
                    {textChannels.map((c) => (
                      <option key={c.id} value={c.id}>
                        #{c.name}
                      </option>
                    ))}
                  </select>
                </div>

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
                    className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-white/10 text-xs font-mono-tabular text-white focus:outline-none focus:border-[#FF6A00]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Who Can Use Commands?
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { value: 'everyone', label: 'All Server Members' },
                      { value: 'owner', label: 'Server Owner Only' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={!canEdit}
                      onClick={() =>
                        setConfig((prev) =>
                          prev ? { ...prev, commandAccess: opt.value } : prev
                        )
                      }
                      className={`py-2.5 px-3 rounded-lg text-xs font-semibold border cursor-pointer disabled:opacity-50 ${
                        config.commandAccess === opt.value
                          ? 'bg-[#FF6A00]/15 border-[#FF6A00] text-white'
                          : 'bg-[#09090B] border-white/10 text-zinc-400 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'permissions' && (
            <div className="space-y-3">
              <p className="text-xs text-zinc-400">
                Core permissions are fixed and locked automatically when you add {bot.name} (just like Discord). You can toggle optional permissions below.
              </p>
              {bot.permissions.map((perm) => {
                const enabled = perm.locked ? true : Boolean(config.permissions[perm.key]);
                return (
                  <div
                    key={perm.key}
                    className="p-3.5 rounded-xl bg-[#09090B] border border-white/[0.08] flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-white">{perm.label}</span>
                        {perm.locked && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded bg-white/[0.08] text-zinc-300">
                            <Lock className="w-2.5 h-2.5" />
                            Fixed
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
                                permissions: {
                                  ...prev.permissions,
                                  [perm.key]: !enabled,
                                },
                              }
                            : prev
                        )
                      }
                      className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                        enabled ? 'bg-[#FF6A00]' : 'bg-zinc-700'
                      } ${perm.locked || !canEdit ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer'}`}
                      aria-label={perm.label}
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

          {tab === 'settings' && (
            <div className="space-y-4">
              {bot.category === 'Moderation' && (
                <>
                  <ToggleRow
                    title="Auto-Moderation"
                    desc="Automatically scan server messages for spam, links, and blocked words."
                    checked={Boolean(config.settings.autoModEnabled)}
                    disabled={!canEdit}
                    onToggle={() =>
                      patchSetting('autoModEnabled', !config.settings.autoModEnabled)
                    }
                  />
                  <ToggleRow
                    title="Block External Links"
                    desc="Flag or block suspicious https:// or invite links from non-owners."
                    checked={Boolean(config.settings.antiLinks)}
                    disabled={!canEdit}
                    onToggle={() => patchSetting('antiLinks', !config.settings.antiLinks)}
                  />
                  <ToggleRow
                    title="Strict Block Mode"
                    desc="Prevent matching messages from posting instead of only warning in chat."
                    checked={Boolean(config.settings.strictDelete)}
                    disabled={!canEdit}
                    onToggle={() => patchSetting('strictDelete', !config.settings.strictDelete)}
                  />
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1">
                      Blocked Words (comma separated)
                    </label>
                    <input
                      disabled={!canEdit}
                      type="text"
                      value={config.settings.blockedWords || ''}
                      onChange={(e) => patchSetting('blockedWords', e.target.value)}
                      placeholder="scam, phishing, spam"
                      className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-white/10 text-xs text-white focus:outline-none focus:border-[#FF6A00]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1">
                      Slowmode Interval (seconds)
                    </label>
                    <input
                      disabled={!canEdit}
                      type="number"
                      min={0}
                      max={300}
                      value={config.settings.slowmodeSeconds ?? 0}
                      onChange={(e) =>
                        patchSetting('slowmodeSeconds', Number(e.target.value) || 0)
                      }
                      className="w-40 px-3 py-2 rounded-lg bg-[#09090B] border border-white/10 text-xs font-mono-tabular text-white focus:outline-none focus:border-[#FF6A00]"
                    />
                  </div>
                </>
              )}

              {bot.category === 'Leveling' && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1">
                      Welcome Message Template
                    </label>
                    <textarea
                      disabled={!canEdit}
                      rows={3}
                      value={config.settings.welcomeMessage || ''}
                      onChange={(e) => patchSetting('welcomeMessage', e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-white/10 text-xs text-white focus:outline-none focus:border-[#FF6A00] resize-none"
                    />
                    <p className="text-[11px] text-zinc-500 mt-1">
                      Use <code>{'{user}'}</code> and <code>{'{server}'}</code> placeholders.
                    </p>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1">
                      XP Awarded Per Message
                    </label>
                    <input
                      disabled={!canEdit}
                      type="number"
                      min={1}
                      max={200}
                      value={config.settings.xpPerMessage ?? 15}
                      onChange={(e) =>
                        patchSetting('xpPerMessage', Number(e.target.value) || 15)
                      }
                      className="w-40 px-3 py-2 rounded-lg bg-[#09090B] border border-white/10 text-xs font-mono-tabular text-white focus:outline-none focus:border-[#FF6A00]"
                    />
                  </div>
                </>
              )}

              {bot.category === 'Music' && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1">
                      Default Volume ({config.settings.djVolume ?? 80}%)
                    </label>
                    <input
                      disabled={!canEdit}
                      type="range"
                      min={0}
                      max={150}
                      value={config.settings.djVolume ?? 80}
                      onChange={(e) => patchSetting('djVolume', Number(e.target.value))}
                      className="w-full accent-[#FF6A00]"
                    />
                  </div>
                  <ToggleRow
                    title="DJ Only Controls"
                    desc="Restrict skipping and queue management to server owners."
                    checked={Boolean(config.settings.djOnly)}
                    disabled={!canEdit}
                    onToggle={() => patchSetting('djOnly', !config.settings.djOnly)}
                  />
                </>
              )}

              {bot.category === 'Giveaways' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1">
                      Default Timer (minutes)
                    </label>
                    <input
                      disabled={!canEdit}
                      type="number"
                      min={1}
                      max={10080}
                      value={config.settings.giveawayDurationMins ?? 60}
                      onChange={(e) =>
                        patchSetting('giveawayDurationMins', Number(e.target.value) || 60)
                      }
                      className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-white/10 text-xs font-mono-tabular text-white focus:outline-none focus:border-[#FF6A00]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1">
                      Max Entrants
                    </label>
                    <input
                      disabled={!canEdit}
                      type="number"
                      min={2}
                      max={10000}
                      value={config.settings.giveawayMaxEntrants ?? 250}
                      onChange={(e) =>
                        patchSetting('giveawayMaxEntrants', Number(e.target.value) || 250)
                      }
                      className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-white/10 text-xs font-mono-tabular text-white focus:outline-none focus:border-[#FF6A00]"
                    />
                  </div>
                </div>
              )}

              {bot.category === 'Fun & Games' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1">
                      Daily Bot Coin Bonus
                    </label>
                    <input
                      disabled={!canEdit}
                      type="number"
                      min={10}
                      max={10000}
                      value={config.settings.dailyBonus ?? 100}
                      onChange={(e) =>
                        patchSetting('dailyBonus', Number(e.target.value) || 100)
                      }
                      className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-white/10 text-xs font-mono-tabular text-white focus:outline-none focus:border-[#FF6A00]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1">
                      Command Cooldown (seconds)
                    </label>
                    <input
                      disabled={!canEdit}
                      type="number"
                      min={0}
                      max={120}
                      value={config.settings.cooldownSeconds ?? 5}
                      onChange={(e) =>
                        patchSetting('cooldownSeconds', Number(e.target.value) || 0)
                      }
                      className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-white/10 text-xs font-mono-tabular text-white focus:outline-none focus:border-[#FF6A00]"
                    />
                  </div>
                </div>
              )}

              {bot.category === 'Utility' && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1">
                      Ticket Prefix
                    </label>
                    <input
                      disabled={!canEdit}
                      type="text"
                      maxLength={24}
                      value={config.settings.ticketPrefix || 'ticket-'}
                      onChange={(e) => patchSetting('ticketPrefix', e.target.value)}
                      className="w-52 px-3 py-2 rounded-lg bg-[#09090B] border border-white/10 text-xs font-mono-tabular text-white focus:outline-none focus:border-[#FF6A00]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1">
                      Support Panel Message
                    </label>
                    <textarea
                      disabled={!canEdit}
                      rows={3}
                      value={config.settings.ticketPanelText || ''}
                      onChange={(e) => patchSetting('ticketPanelText', e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-white/10 text-xs text-white focus:outline-none focus:border-[#FF6A00] resize-none"
                    />
                  </div>
                </>
              )}
            </div>
          )}

          {tab === 'commands' && (
            <div className="space-y-2.5">
              <p className="text-xs text-zinc-400">
                Type <code className="text-[#FF9D52]">/</code> in any text channel to use these commands from the Discord-style command picker.
              </p>
              {bot.commands.map((cmd) => (
                <div
                  key={cmd.name}
                  className="p-3.5 rounded-xl bg-[#09090B] border border-white/[0.08] flex items-center justify-between gap-3"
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
                      <>
                        <Check className="w-3 h-3 text-[#FF6A00]" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
              ))}
              <div className="p-3.5 rounded-xl bg-[#FF6A00]/10 border border-[#FF6A00]/25 text-xs text-zinc-200">
                Quick tip: Run <code className="text-[#FF9D52] font-semibold">/dashboard {bot.name}</code> in chat anytime to jump right back to this screen.
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-[#0B0B0F] border-t border-white/[0.08] flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            disabled={saving || !isInstalled}
            onClick={handleTest}
            className="px-3.5 py-2 rounded-lg bg-white/[0.08] hover:bg-white/15 disabled:opacity-45 text-xs font-semibold text-zinc-200 cursor-pointer"
          >
            Send Test Card
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg bg-white/[0.06] hover:bg-white/10 text-xs font-semibold text-zinc-300 cursor-pointer"
            >
              Close
            </button>
            {canEdit && (
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSave(true)}
                className="px-4 py-2 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] disabled:opacity-50 text-xs font-semibold text-white cursor-pointer"
              >
                {saving
                  ? 'Activating...'
                  : `Save & Activate in #${selectedChannel?.name || 'channel'}`}
              </button>
            )}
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
    <div className="p-3.5 rounded-xl bg-[#09090B] border border-white/[0.08] flex items-center justify-between gap-4">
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
