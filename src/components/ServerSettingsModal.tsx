import React, { useEffect, useMemo, useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Hash,
  Plus,
  RefreshCw,
  ScrollText,
  Search,
  Send,
  Settings,
  Trash2,
  Volume2,
  Webhook,
  X,
} from 'lucide-react';
import type { BotCatalogItem, ServerItem, ServerRule, ServerWebhook } from '../types';
import { apiRequest } from '../lib/api';
import { BotDashboardModal } from './BotDashboardModal';

type ServerSettingsTab = 'overview' | 'channels' | 'rules' | 'bots' | 'webhooks';

const SERVER_COLORS = ['#FF6A00', '#EA580C', '#18181B', '#FFFFFF', '#F59E0B', '#DC2626'];

const STARTER_RULES: Array<Omit<ServerRule, 'id'>> = [
  { title: 'Respect Everyone', description: 'Zero harassment, hate speech, or toxic attacks.' },
  { title: 'No Spam or Scams', description: 'Do not flood channels or post suspicious links.' },
  { title: 'Stay On Topic', description: 'Keep chats, clips, and squad posts in the right channels.' },
  { title: 'Keep It Safe', description: 'No NSFW or harmful content anywhere in the server.' },
  { title: 'Follow StrikeChat Terms', description: 'Help keep this community fun and welcoming.' },
];

const BOT_CATEGORIES = [
  'All',
  'Moderation',
  'Music',
  'Leveling',
  'Fun & Games',
  'Utility',
  'Giveaways',
] as const;

export function ServerSettingsModal({
  server,
  canEdit,
  onClose,
  onUpdate,
  onServerReplaced,
  onCreateChannel,
  onDeleteChannel,
  onDeleteServer,
  onLeaveServer,
  onNotify,
}: {
  server: ServerItem | null;
  canEdit: boolean;
  onClose: () => void;
  onUpdate: (
    serverId: string,
    payload: { name?: string; description?: string; iconColor?: string; regenerateInvite?: boolean }
  ) => Promise<void>;
  onServerReplaced: (server: ServerItem) => void;
  onCreateChannel: (serverId: string, name: string, type: 'text' | 'voice', topic: string) => Promise<void>;
  onDeleteChannel: (serverId: string, channelId: string) => Promise<void>;
  onDeleteServer: (serverId: string) => Promise<void>;
  onLeaveServer: (serverId: string) => Promise<void>;
  onNotify: (msg: string, tone?: 'ok' | 'err') => void;
}) {
  const [tab, setTab] = useState<ServerSettingsTab>('overview');
  const [name, setName] = useState(server?.name || '');
  const [description, setDescription] = useState(server?.description || '');
  const [color, setColor] = useState(server?.iconColor || '#FF6A00');
  const [newChName, setNewChName] = useState('');
  const [newChType, setNewChType] = useState<'text' | 'voice'>('text');

  // Rules state
  const [rules, setRules] = useState<ServerRule[]>(server?.rules || []);
  const [newRuleTitle, setNewRuleTitle] = useState('');
  const [newRuleDesc, setNewRuleDesc] = useState('');
  const [publishChannelId, setPublishChannelId] = useState('');
  const [rulesBusy, setRulesBusy] = useState(false);

  // Bots state
  const [botCatalog, setBotCatalog] = useState<BotCatalogItem[]>([]);
  const [botSearch, setBotSearch] = useState('');
  const [botCategory, setBotCategory] = useState<(typeof BOT_CATEGORIES)[number]>('All');
  const [botBusyId, setBotBusyId] = useState<string | null>(null);
  const [dashboardBot, setDashboardBot] = useState<BotCatalogItem | null>(null);
  const [dashboardSetupMode, setDashboardSetupMode] = useState(false);

  // Webhooks state
  const [webhooks, setWebhooks] = useState<ServerWebhook[]>([]);
  const [whName, setWhName] = useState('');
  const [whChannelId, setWhChannelId] = useState('');
  const [whBusy, setWhBusy] = useState(false);
  const [copiedHookId, setCopiedHookId] = useState<string | null>(null);

  useEffect(() => {
    if (!server) return;
    setName(server.name);
    setDescription(server.description);
    setColor(server.iconColor);
    setRules(server.rules || []);
    const firstText = server.channels.find((c) => c.type === 'text')?.id || '';
    setPublishChannelId(firstText);
    setWhChannelId(firstText);
  }, [server?.id, server?.rules, server?.name, server?.description, server?.iconColor]);

  useEffect(() => {
    if (!server) return;
    apiRequest<{ bots: BotCatalogItem[] }>('/api/bots/catalog')
      .then((res) => setBotCatalog(res.bots || []))
      .catch(() => {});
    apiRequest<{ webhooks: ServerWebhook[] }>(`/api/servers/${server.id}/webhooks`)
      .then((res) => setWebhooks(res.webhooks || []))
      .catch(() => setWebhooks([]));
  }, [server?.id]);

  const filteredBots = useMemo(() => {
    const q = botSearch.trim().toLowerCase();
    return botCatalog.filter((b) => {
      if (botCategory !== 'All' && b.category !== botCategory) return false;
      if (
        q &&
        !b.name.toLowerCase().includes(q) &&
        !b.description.toLowerCase().includes(q) &&
        !b.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [botCatalog, botSearch, botCategory]);

  if (!server) return null;

  const textChannels = server.channels.filter((c) => c.type === 'text');
  const installedBotIds = server.bots || [];

  async function saveRules(nextRules: ServerRule[]) {
    if (!server) return;
    setRulesBusy(true);
    try {
      const res = await apiRequest<{ server: ServerItem }>(`/api/servers/${server.id}/rules`, {
        method: 'PUT',
        body: JSON.stringify({ rules: nextRules }),
      });
      setRules(res.server.rules || []);
      onServerReplaced(res.server);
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
      await apiRequest(`/api/servers/${server.id}/rules/publish`, {
        method: 'POST',
        body: JSON.stringify({ channelId: publishChannelId }),
      });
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
      const res = await apiRequest<{ server: ServerItem; added: boolean; needsSetup?: boolean; bot: BotCatalogItem }>(
        `/api/servers/${server.id}/bots/toggle`,
        {
          method: 'POST',
          body: JSON.stringify({ botId }),
        }
      );
      onServerReplaced(res.server);
      if (res.added) {
        setDashboardSetupMode(true);
        setDashboardBot(res.bot);
        onNotify(`Choose which channel ${res.bot.name} should work in.`);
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
      const res = await apiRequest<{ channelName: string }>(
        `/api/servers/${server.id}/bots/${botId}/test`,
        { method: 'POST' }
      );
      onNotify(`Bot posted a test message in #${res.channelName}.`);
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
      const res = await apiRequest<{ webhook: ServerWebhook }>(
        `/api/servers/${server.id}/webhooks`,
        {
          method: 'POST',
          body: JSON.stringify({ name: whName.trim(), channelId: whChannelId }),
        }
      );
      setWebhooks((prev) => [res.webhook, ...prev]);
      setWhName('');
      onNotify('Webhook created.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not create webhook.', 'err');
    } finally {
      setWhBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-0 sm:p-5"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full h-full sm:h-[82vh] sm:max-h-[720px] sm:max-w-4xl flex sm:rounded-2xl bg-[#121216] border border-white/10 shadow-2xl overflow-hidden anim-strike-enter"
      >
        {/* Left Navigation */}
        <aside className="w-44 sm:w-52 shrink-0 bg-[#0B0B0F] border-r border-white/[0.08] p-3 flex flex-col">
          <div className="px-2.5 pb-3 mb-2 border-b border-white/[0.07]">
            <div className="text-[11px] font-semibold text-zinc-500 uppercase tracking-wider">
              Server Settings
            </div>
            <div className="font-display font-bold text-white text-sm truncate mt-0.5">
              {server.name}
            </div>
          </div>

          <nav className="space-y-0.5 flex-1">
            {(
              [
                { id: 'overview', label: 'Overview', icon: Settings },
                { id: 'channels', label: 'Channels', icon: Hash },
                { id: 'rules', label: `Rules (${rules.length})`, icon: ScrollText },
                { id: 'bots', label: `Bots (${installedBotIds.length})`, icon: Bot },
                { id: 'webhooks', label: `Webhooks (${webhooks.length})`, icon: Webhook },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  tab === id
                    ? 'bg-white/[0.09] text-white'
                    : 'text-zinc-400 hover:text-white hover:bg-white/[0.04]'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${tab === id ? 'text-[#FF6A00]' : ''}`} />
                <span className="truncate">{label}</span>
              </button>
            ))}
          </nav>

          {!server.isOfficial && (
            <div className="pt-3 border-t border-white/[0.07]">
              {canEdit ? (
                <button
                  type="button"
                  onClick={async () => {
                    await onDeleteServer(server.id);
                    onClose();
                  }}
                  className="w-full py-2 px-3 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-xs font-semibold text-red-400 cursor-pointer"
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
                  className="w-full py-2 px-3 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-xs font-semibold text-red-400 cursor-pointer"
                >
                  Leave Server
                </button>
              )}
            </div>
          )}
        </aside>

        {/* Main Content */}
        <div className="flex-1 flex flex-col min-w-0">
          <div className="h-14 shrink-0 px-6 border-b border-white/[0.08] flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-white capitalize">{tab}</h2>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-6">
            {/* OVERVIEW */}
            {tab === 'overview' && (
              <div className="max-w-lg space-y-5">
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">Server Name</label>
                  <input
                    disabled={!canEdit}
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-white/10 text-sm text-white disabled:opacity-60 focus:outline-none focus:border-[#FF6A00]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">Description</label>
                  <textarea
                    disabled={!canEdit}
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-white/10 text-sm text-white disabled:opacity-60 focus:outline-none focus:border-[#FF6A00] resize-none"
                  />
                </div>
                {canEdit && (
                  <div className="flex items-center justify-between gap-4 pt-1">
                    <div className="flex items-center gap-2">
                      {SERVER_COLORS.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => setColor(hex)}
                          style={{ backgroundColor: hex }}
                          className={`w-6 h-6 rounded-full border-2 cursor-pointer ${
                            color === hex ? 'border-[#FF6A00]' : 'border-white/15'
                          }`}
                        />
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => onUpdate(server.id, { name, description, iconColor: color })}
                      className="px-4 py-2 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] text-xs font-semibold text-white cursor-pointer"
                    >
                      Save Settings
                    </button>
                  </div>
                )}
                <div className="pt-5 border-t border-white/[0.08] flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-zinc-300">Invite Code</div>
                    <div className="text-sm font-mono-tabular text-white mt-0.5">
                      {server.inviteCode}
                    </div>
                  </div>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => onUpdate(server.id, { regenerateInvite: true })}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white/[0.07] hover:bg-white/15 text-xs font-medium text-white cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Reset Code</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* CHANNELS */}
            {tab === 'channels' && (
              <div className="max-w-lg space-y-4">
                <div className="space-y-1.5">
                  {server.channels.map((ch) => (
                    <div
                      key={ch.id}
                      className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#09090B] border border-white/[0.06]"
                    >
                      <div className="flex items-center gap-2 text-sm text-zinc-200">
                        {ch.type === 'voice' ? (
                          <Volume2 className="w-4 h-4 text-[#FF6A00]" />
                        ) : (
                          <Hash className="w-4 h-4 text-zinc-400" />
                        )}
                        <span>{ch.name}</span>
                      </div>
                      {canEdit && server.channels.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onDeleteChannel(server.id, ch.id)}
                          className="p-1 text-zinc-500 hover:text-red-400 cursor-pointer"
                          title="Delete channel"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                {canEdit && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!newChName.trim()) return;
                      await onCreateChannel(server.id, newChName.trim(), newChType, '');
                      setNewChName('');
                    }}
                    className="flex items-center gap-2 pt-2"
                  >
                    <select
                      value={newChType}
                      onChange={(e) => setNewChType(e.target.value as 'text' | 'voice')}
                      className="px-2.5 py-2 rounded-lg bg-[#09090B] border border-white/10 text-xs text-white focus:outline-none"
                    >
                      <option value="text">Text</option>
                      <option value="voice">Voice</option>
                    </select>
                    <input
                      type="text"
                      value={newChName}
                      onChange={(e) => setNewChName(e.target.value)}
                      placeholder="new-channel"
                      className="flex-1 px-3 py-2 rounded-lg bg-[#09090B] border border-white/10 text-xs text-white focus:outline-none focus:border-[#FF6A00]"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-[#FF6A00] text-xs font-semibold text-white cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add</span>
                    </button>
                  </form>
                )}
              </div>
            )}

            {/* RULES */}
            {tab === 'rules' && (
              <div className="max-w-2xl space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display font-bold text-white text-base">Server Rules</h3>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      Set clear rules for your community and post them to any text channel in one click.
                    </p>
                  </div>
                  {canEdit && rules.length === 0 && (
                    <button
                      type="button"
                      disabled={rulesBusy}
                      onClick={() =>
                        saveRules(
                          STARTER_RULES.map((r, i) => ({
                            id: `rule_starter_${i}`,
                            ...r,
                          }))
                        )
                      }
                      className="px-3 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/15 text-xs font-semibold text-white cursor-pointer"
                    >
                      Load Starter Rules
                    </button>
                  )}
                </div>

                {rules.length === 0 ? (
                  <div className="py-10 text-center rounded-xl border border-dashed border-white/10 text-xs text-zinc-500">
                    No rules added yet. Add rules below or click Load Starter Rules.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {rules.map((rule, idx) => (
                      <div
                        key={rule.id}
                        className="p-3.5 rounded-xl bg-[#09090B] border border-white/[0.07] flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-white">
                            <span className="text-[#FF8A33] font-mono-tabular mr-2">
                              {idx + 1}.
                            </span>
                            {rule.title}
                          </div>
                          {rule.description && (
                            <p className="text-xs text-zinc-400 mt-1">{rule.description}</p>
                          )}
                        </div>
                        {canEdit && (
                          <button
                            type="button"
                            disabled={rulesBusy}
                            onClick={() => saveRules(rules.filter((r) => r.id !== rule.id))}
                            className="p-1.5 text-zinc-500 hover:text-red-400 cursor-pointer shrink-0"
                            title="Delete rule"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {canEdit && (
                  <>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!newRuleTitle.trim()) return;
                        void saveRules([
                          ...rules,
                          {
                            id: `rule_${Date.now()}`,
                            title: newRuleTitle.trim(),
                            description: newRuleDesc.trim(),
                          },
                        ]);
                        setNewRuleTitle('');
                        setNewRuleDesc('');
                      }}
                      className="p-4 rounded-xl bg-[#09090B] border border-white/[0.08] space-y-2.5"
                    >
                      <div className="text-xs font-semibold text-zinc-300">Add New Rule</div>
                      <input
                        type="text"
                        required
                        maxLength={80}
                        value={newRuleTitle}
                        onChange={(e) => setNewRuleTitle(e.target.value)}
                        placeholder="Rule title (e.g. No Self-Promotion)"
                        className="w-full px-3 py-2 rounded-lg bg-[#121216] border border-white/10 text-xs text-white focus:outline-none focus:border-[#FF6A00]"
                      />
                      <input
                        type="text"
                        maxLength={320}
                        value={newRuleDesc}
                        onChange={(e) => setNewRuleDesc(e.target.value)}
                        placeholder="Short explanation (optional)"
                        className="w-full px-3 py-2 rounded-lg bg-[#121216] border border-white/10 text-xs text-white focus:outline-none focus:border-[#FF6A00]"
                      />
                      <button
                        type="submit"
                        disabled={rulesBusy}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] disabled:opacity-50 text-xs font-semibold text-white cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Rule</span>
                      </button>
                    </form>

                    {rules.length > 0 && textChannels.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/[0.08]">
                        <select
                          value={publishChannelId}
                          onChange={(e) => setPublishChannelId(e.target.value)}
                          className="px-3 py-2 rounded-lg bg-[#09090B] border border-white/10 text-xs text-white focus:outline-none"
                        >
                          {textChannels.map((c) => (
                            <option key={c.id} value={c.id}>
                              #{c.name}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={rulesBusy}
                          onClick={handlePublishRules}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white text-zinc-950 hover:bg-zinc-200 text-xs font-semibold cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Post Rules to Channel</span>
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* BOTS (All 24 Discord-style bots built in!) */}
            {tab === 'bots' && (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display font-bold text-white text-base">
                      Bot Directory ({botCatalog.length} Bots)
                    </h3>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      Add moderation, music, leveling, giveaway, ticket, and fun bots directly to your server.
                    </p>
                  </div>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={botSearch}
                      onChange={(e) => setBotSearch(e.target.value)}
                      placeholder="Search bots (MEE6, Dyno...)"
                      className="pl-8 pr-3 py-1.5 rounded-lg bg-[#09090B] border border-white/10 text-xs text-white focus:outline-none focus:border-[#FF6A00] w-56"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {BOT_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setBotCategory(cat)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer ${
                        botCategory === cat
                          ? 'bg-[#FF6A00] text-white'
                          : 'bg-white/[0.05] text-zinc-400 hover:text-white'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {filteredBots.map((bot) => {
                    const added = installedBotIds.includes(bot.id);
                    const cfg = server.botConfigs?.[bot.id];
                    const isActive = cfg ? cfg.enabled : true;
                    return (
                      <div
                        key={bot.id}
                        className={`p-3.5 rounded-xl bg-[#09090B] border flex flex-col justify-between gap-3 ${
                          added ? 'border-[#FF6A00]/50' : 'border-white/[0.07]'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <div
                            style={{ backgroundColor: bot.color }}
                            className="w-10 h-10 rounded-xl flex items-center justify-center font-display font-bold text-white text-sm shrink-0"
                          >
                            {bot.name.charAt(0)}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-semibold text-sm text-white truncate">
                                {bot.name}
                              </span>
                              <span className="text-[10px] font-mono-tabular px-1.5 py-0.5 rounded bg-white/[0.08] text-zinc-300">
                                {bot.prefix}
                              </span>
                              {added && (
                                <span
                                  className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                                    isActive
                                      ? 'bg-emerald-500/15 text-emerald-400'
                                      : 'bg-zinc-700/60 text-zinc-300'
                                  }`}
                                >
                                  {isActive ? 'Active' : 'Paused'}
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-[#FF9D52] font-medium">
                              {bot.category} · {bot.permissions?.length || 0} perms · {bot.commands?.length || 0} cmds
                            </div>
                            <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                              {bot.description}
                            </p>
                            {bot.commands && bot.commands.length > 0 && (
                              <div className="flex flex-wrap gap-1 mt-2">
                                {bot.commands.slice(0, 3).map((cmd) => (
                                  <span
                                    key={cmd.name}
                                    className="text-[10px] font-mono-tabular px-1.5 py-0.5 rounded bg-white/[0.05] text-zinc-300"
                                  >
                                    /{cmd.name}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/[0.05] flex-wrap">
                          {added && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setDashboardSetupMode(false);
                                  setDashboardBot(bot);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#FF6A00]/20 hover:bg-[#FF6A00]/30 text-[11px] font-semibold text-[#FF9D52] cursor-pointer"
                              >
                                <Settings className="w-3 h-3" />
                                <span>Dashboard</span>
                              </button>
                              <button
                                type="button"
                                disabled={botBusyId === bot.id}
                                onClick={() => handleTestBot(bot.id)}
                                className="px-2.5 py-1 rounded-md bg-white/[0.08] hover:bg-white/15 text-[11px] font-medium text-zinc-200 cursor-pointer"
                              >
                                Test Post
                              </button>
                            </>
                          )}
                          {canEdit && (
                            <button
                              type="button"
                              disabled={botBusyId === bot.id}
                              onClick={() => handleToggleBot(bot.id)}
                              className={`inline-flex items-center gap-1 px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                                added
                                  ? 'bg-red-500/15 hover:bg-red-500/25 text-red-300'
                                  : 'bg-[#FF6A00] hover:bg-[#e55f00] text-white'
                              }`}
                            >
                              {added ? (
                                <span>Remove</span>
                              ) : (
                                <>
                                  <Plus className="w-3 h-3" />
                                  <span>Add Bot</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* WEBHOOKS */}
            {tab === 'webhooks' && (
              <div className="max-w-2xl space-y-5">
                <div>
                  <h3 className="font-display font-bold text-white text-base">Webhooks</h3>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Create live webhook URLs so external apps, GitHub repos, or scripts can post directly into your StrikeChat channels.
                  </p>
                </div>

                {canEdit && (
                  <form
                    onSubmit={handleCreateWebhook}
                    className="p-4 rounded-xl bg-[#09090B] border border-white/[0.08] flex flex-col sm:flex-row gap-2.5"
                  >
                    <input
                      type="text"
                      required
                      maxLength={48}
                      value={whName}
                      onChange={(e) => setWhName(e.target.value)}
                      placeholder="Webhook name (e.g. GitHub Updates)"
                      className="flex-1 px-3 py-2 rounded-lg bg-[#121216] border border-white/10 text-xs text-white focus:outline-none focus:border-[#FF6A00]"
                    />
                    <select
                      value={whChannelId}
                      onChange={(e) => setWhChannelId(e.target.value)}
                      className="px-3 py-2 rounded-lg bg-[#121216] border border-white/10 text-xs text-white focus:outline-none"
                    >
                      {textChannels.map((c) => (
                        <option key={c.id} value={c.id}>
                          #{c.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="submit"
                      disabled={whBusy || !whName.trim()}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] disabled:opacity-50 text-xs font-semibold text-white cursor-pointer shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Create</span>
                    </button>
                  </form>
                )}

                {webhooks.length === 0 ? (
                  <div className="py-10 text-center rounded-xl border border-dashed border-white/10 text-xs text-zinc-500">
                    No webhooks created yet.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {webhooks.map((hook) => {
                      const ch = server.channels.find((c) => c.id === hook.channelId);
                      return (
                        <div
                          key={hook.id}
                          className="p-4 rounded-xl bg-[#09090B] border border-white/[0.08] space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-white truncate">
                                {hook.name}
                              </div>
                              <div className="text-[11px] text-zinc-500">
                                Posts to <span className="text-[#FF9D52]">#{ch?.name || 'channel'}</span>
                              </div>
                            </div>
                            {canEdit && (
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await apiRequest(
                                      `/api/servers/${server.id}/webhooks/${hook.id}/test`,
                                      { method: 'POST', body: JSON.stringify({}) }
                                    );
                                    onNotify(`Sent test webhook to #${ch?.name || 'channel'}.`);
                                  }}
                                  className="px-2.5 py-1.5 rounded-md bg-white/[0.08] hover:bg-white/15 text-[11px] font-medium text-white cursor-pointer"
                                >
                                  Send Test
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await apiRequest(
                                      `/api/servers/${server.id}/webhooks/${hook.id}`,
                                      { method: 'DELETE' }
                                    );
                                    setWebhooks((prev) => prev.filter((w) => w.id !== hook.id));
                                    onNotify('Webhook deleted.');
                                  }}
                                  className="p-1.5 text-zinc-500 hover:text-red-400 cursor-pointer"
                                  title="Delete webhook"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>

                          {canEdit && hook.url && (
                            <div className="flex items-center gap-2">
                              <input
                                type="text"
                                readOnly
                                value={hook.url}
                                className="flex-1 px-2.5 py-1.5 rounded-md bg-[#121216] border border-white/10 text-[11px] font-mono-tabular text-zinc-300"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard?.writeText(hook.url || '').catch(() => {});
                                  setCopiedHookId(hook.id);
                                  setTimeout(() => setCopiedHookId(null), 1600);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-white/[0.08] hover:bg-white/15 text-[11px] font-semibold text-white cursor-pointer"
                              >
                                {copiedHookId === hook.id ? (
                                  <>
                                    <Check className="w-3 h-3 text-[#FF6A00]" />
                                    <span>Copied</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3 h-3" />
                                    <span>Copy URL</span>
                                  </>
                                )}
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      <BotDashboardModal
        server={server}
        bot={dashboardBot}
        canEdit={canEdit}
        isSetupMode={dashboardSetupMode}
        onClose={() => {
          setDashboardBot(null);
          setDashboardSetupMode(false);
        }}
        onSaved={onServerReplaced}
        onNotify={onNotify}
      />
    </div>
  );
}
