import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Copy,
  Edit2,
  Hash,
  PanelRightClose,
  PanelRightOpen,
  Phone,
  Rocket,
  Send,
  Settings,
  Smile,
  Trash2,
  UserPlus,
  Video,
  X,
} from 'lucide-react';
import type {
  BotCatalogItem,
  Channel,
  DmThread,
  MessageItem,
  PublicUser,
  ServerItem,
  ShopItem,
} from '../types';
import {
  EMOJI_CATEGORIES,
  formatRelativeTime,
  STRIKE_GIFS,
} from '../lib/assets';
import { BannerSurface, StrikeAvatar, StrikeGifCard, StrikeName } from './StrikeLogo';
import { GameActivityCard, GameActivityInline } from './GameActivityBadge';
import { DmCallStage, type ActiveCallState } from './DmCallStage';
import {
  recordFrequentCommand,
  SlashCommandMenu,
  type SlashCommandEntry,
} from './SlashCommandMenu';

const QUICK_REACTIONS = ['⚡', '🔥', '😂', '👍', '❤️', '🎯'];

export function ChatView({
  currentUser,
  users,
  servers = [],
  shopItems,
  messages,
  loadingMessages,
  targetType,
  server,
  channel,
  dmThread,
  onSendMessage,
  onEditMessage,
  onDeleteMessage,
  onToggleReaction,
  onOpenInvite,
  onOpenBoost,
  onOpenServerSettings,
  onStartDm,
  activeCall,
  localStream,
  remoteStream,
  onStartCall,
  onToggleCallMute,
  onToggleCallCamera,
  onToggleCallScreenShare,
  onHangUpCall,
  onTakeScreenshot,
  botCatalog = [],
  onRunSlashCommand,
  onOpenGiveaways,
}: {
  currentUser: PublicUser;
  users: PublicUser[];
  servers?: ServerItem[];
  shopItems: ShopItem[];
  messages: MessageItem[];
  loadingMessages: boolean;
  targetType: 'channel' | 'dm';
  server?: ServerItem | null;
  channel?: Channel | null;
  dmThread?: DmThread | null;
  onSendMessage: (content: string, gifId?: string | null, imageUrl?: string | null) => Promise<void>;
  onEditMessage: (messageId: string, content: string) => Promise<void>;
  onDeleteMessage: (messageId: string) => Promise<void>;
  onToggleReaction: (messageId: string, emoji: string) => Promise<void>;
  onOpenInvite?: () => void;
  onOpenBoost?: () => void;
  onOpenServerSettings?: () => void;
  onStartDm: (userId: string) => Promise<void>;
  activeCall?: ActiveCallState | null;
  localStream?: MediaStream | null;
  remoteStream?: MediaStream | null;
  onStartCall?: (threadId: string, partnerId: string, callType: 'voice' | 'video') => void;
  onToggleCallMute?: () => void;
  onToggleCallCamera?: () => void;
  onToggleCallScreenShare?: () => void;
  onHangUpCall?: () => void;
  onTakeScreenshot?: (videoEl?: HTMLVideoElement | null, sourceLabel?: string) => void;
  botCatalog?: BotCatalogItem[];
  onRunSlashCommand?: (input: string) => Promise<void>;
  onOpenGiveaways?: () => void;
}) {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [showSidePanel, setShowSidePanel] = useState(true);
  const [pickerTab, setPickerTab] = useState<'none' | 'emoji' | 'gif'>('none');
  const [emojiCategory, setEmojiCategory] = useState(EMOJI_CATEGORIES[0].id);
  const [gifSearch, setGifSearch] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingContent, setEditingContent] = useState('');
  const [reactMenuId, setReactMenuId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const userMap = useMemo(() => {
    const map = new Map<string, PublicUser>();
    for (const u of users) map.set(u.id, u);
    return map;
  }, [users]);

  const dmPartner = useMemo(() => {
    if (targetType !== 'dm' || !dmThread) return null;
    const otherId = dmThread.participantIds.find((id) => id !== currentUser.id) || currentUser.id;
    return userMap.get(otherId) ?? null;
  }, [targetType, dmThread, currentUser.id, userMap]);

  const mutualServers = useMemo(() => {
    if (!dmPartner) return [];
    return servers.filter((s) => s.memberIds.includes(dmPartner.id));
  }, [servers, dmPartner]);

  const serverMembers = useMemo(() => {
    if (!server) return [];
    return server.memberIds
      .map((id) => userMap.get(id))
      .filter((u): u is PublicUser => Boolean(u))
      .sort((a, b) => {
        if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
        return a.displayName.localeCompare(b.displayName);
      });
  }, [server, userMap]);

  const filteredGifs = useMemo(() => {
    const q = gifSearch.trim().toLowerCase();
    if (!q) return STRIKE_GIFS;
    return STRIKE_GIFS.filter(
      (g) =>
        g.label.toLowerCase().includes(q) ||
        g.caption.toLowerCase().includes(q) ||
        g.tags.some((t) => t.includes(q))
    );
  }, [gifSearch]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, channel?.id, dmThread?.id]);

  async function handleSubmit(e?: React.FormEvent) {
    e?.preventDefault();
    const content = draft.trim();
    if (!content || sending) return;
    setSending(true);
    try {
      if (targetType === 'channel' && content.startsWith('/') && onRunSlashCommand) {
        const cmdToken = content.slice(1).split(/\s+/)[0];
        if (cmdToken) recordFrequentCommand(cmdToken);
        await onRunSlashCommand(content);
      } else {
        await onSendMessage(content, null);
      }
      setDraft('');
      setPickerTab('none');
      textareaRef.current?.focus();
    } finally {
      setSending(false);
    }
  }

  async function handlePickSlashCommand(cmd: SlashCommandEntry) {
    if (cmd.argHint && cmd.name !== 'dashboard') {
      setDraft(`/${cmd.name} `);
      textareaRef.current?.focus();
      return;
    }
    if (!onRunSlashCommand) {
      setDraft(`/${cmd.name}`);
      textareaRef.current?.focus();
      return;
    }
    setSending(true);
    try {
      recordFrequentCommand(cmd.name);
      await onRunSlashCommand(`/${cmd.name}`);
      setDraft('');
      textareaRef.current?.focus();
    } finally {
      setSending(false);
    }
  }

  async function handleSendGif(gifId: string) {
    setSending(true);
    try {
      await onSendMessage('', gifId);
      setPickerTab('none');
    } finally {
      setSending(false);
    }
  }

  function insertEmoji(emoji: string) {
    setDraft((prev) => `${prev}${emoji}`);
    textareaRef.current?.focus();
  }

  const maxChars = currentUser.isPlayer || currentUser.isOwner ? 2000 : 1000;
  const activeEmojiGroup =
    EMOJI_CATEGORIES.find((c) => c.id === emojiCategory) ?? EMOJI_CATEGORIES[0];

  return (
    <div className="flex h-full min-h-0 bg-[#0C0C0F]">
      {/* Chat Column */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        {/* Header */}
        <header className="h-14 shrink-0 px-4 sm:px-5 border-b border-white/[0.07] flex items-center justify-between gap-3 bg-[#0C0C0F]">
          <div className="flex items-center gap-2.5 min-w-0">
            {targetType === 'channel' && channel ? (
              <>
                <Hash className="w-4 h-4 text-[#FF6A00] shrink-0" />
                <span className="font-display font-bold text-white text-base truncate">
                  {channel.name}
                </span>
                {channel.topic && (
                  <>
                    <span className="hidden md:inline text-white/15 shrink-0">|</span>
                    <span className="hidden md:inline text-xs text-zinc-400 truncate">
                      {channel.topic}
                    </span>
                  </>
                )}
              </>
            ) : dmPartner ? (
              <>
                <StrikeAvatar user={dmPartner} shopItems={shopItems} size="sm" showPresence />
                <div className="min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <StrikeName user={dmPartner} shopItems={shopItems} />
                    {dmPartner.pronouns && (
                      <span className="text-xs text-zinc-500 hidden sm:inline">
                        · {dmPartner.pronouns}
                      </span>
                    )}
                  </div>
                </div>
              </>
            ) : null}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {targetType === 'channel' && server && (
              <>
                {onOpenBoost && (
                  <button
                    type="button"
                    onClick={onOpenBoost}
                    className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-white/[0.05] hover:bg-[#FF6A00]/20 hover:text-[#FF8A33] text-xs font-medium text-zinc-300 transition-colors whitespace-nowrap cursor-pointer"
                    title="Boost Server"
                  >
                    <Rocket className="w-3.5 h-3.5" />
                    <span>Boost</span>
                    {server.boostCount > 0 && (
                      <span className="font-mono-tabular text-[#FF8A33]">{server.boostCount}</span>
                    )}
                  </button>
                )}
                {onOpenInvite && (
                  <button
                    type="button"
                    onClick={onOpenInvite}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-white/[0.05] hover:bg-white/10 text-xs font-medium text-zinc-200 transition-colors whitespace-nowrap cursor-pointer"
                    title="Invite Friends"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Invite</span>
                  </button>
                )}
                {onOpenServerSettings && (
                  <button
                    type="button"
                    onClick={onOpenServerSettings}
                    className="p-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
                    title="Server Settings"
                  >
                    <Settings className="w-4 h-4" />
                  </button>
                )}
              </>
            )}
            {targetType === 'dm' && dmThread && dmPartner && dmPartner.id !== currentUser.id && (
              <>
                {onStartCall && (
                  <>
                    <button
                      type="button"
                      onClick={() => onStartCall(dmThread.id, dmPartner.id, 'voice')}
                      className="p-1.5 rounded-md text-zinc-300 hover:text-white hover:bg-emerald-500/20 transition-colors cursor-pointer"
                      title="Start Voice Call"
                    >
                      <Phone className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartCall(dmThread.id, dmPartner.id, 'video')}
                      className="p-1.5 rounded-md text-zinc-300 hover:text-white hover:bg-[#FF6A00]/20 transition-colors cursor-pointer"
                      title="Start Video Call"
                    >
                      <Video className="w-4 h-4" />
                    </button>
                  </>
                )}
                {onTakeScreenshot && (
                  <button
                    type="button"
                    onClick={() => onTakeScreenshot(null, `DM with ${dmPartner.displayName}`)}
                    className="p-1.5 rounded-md text-zinc-300 hover:text-[#FF8A33] hover:bg-white/[0.08] transition-colors cursor-pointer"
                    title="Take Screenshot"
                  >
                    <Camera className="w-4 h-4" />
                  </button>
                )}
              </>
            )}
            <button
              type="button"
              onClick={() => setShowSidePanel((prev) => !prev)}
              className="p-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
              title={showSidePanel ? 'Hide sidebar' : 'Show sidebar'}
            >
              {showSidePanel ? (
                <PanelRightClose className="w-4 h-4" />
              ) : (
                <PanelRightOpen className="w-4 h-4" />
              )}
            </button>
          </div>
        </header>

        {/* Active DM Voice / Video Call Stage */}
        {targetType === 'dm' &&
          dmThread &&
          dmPartner &&
          activeCall &&
          activeCall.threadId === dmThread.id &&
          onToggleCallMute &&
          onToggleCallCamera &&
          onToggleCallScreenShare &&
          onHangUpCall && (
            <DmCallStage
              call={activeCall}
              currentUser={currentUser}
              partner={dmPartner}
              shopItems={shopItems}
              localStream={localStream ?? null}
              remoteStream={remoteStream ?? null}
              onToggleMute={onToggleCallMute}
              onToggleCamera={onToggleCallCamera}
              onToggleScreenShare={onToggleCallScreenShare}
              onTakeScreenshot={(videoEl) =>
                onTakeScreenshot?.(videoEl, `Call with ${dmPartner.displayName}`)
              }
              onHangUp={onHangUpCall}
            />
          )}

        {/* Message List */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-4">
          {/* Conversation Intro */}
          <div className="pb-5 mb-2 border-b border-white/[0.06]">
            {targetType === 'channel' && channel ? (
              <div>
                <div className="w-12 h-12 rounded-2xl bg-[#FF6A00]/15 text-[#FF6A00] flex items-center justify-center mb-3">
                  <Hash className="w-6 h-6" />
                </div>
                <h2 className="font-display text-2xl font-bold text-white">
                  Welcome to #{channel.name}
                </h2>
                <p className="text-sm text-zinc-400 mt-1 max-w-xl">
                  {channel.topic || `Start the conversation in ${server?.name ?? 'this server'}.`}
                </p>
              </div>
            ) : dmPartner ? (
              <div className="flex flex-col items-start">
                <StrikeAvatar user={dmPartner} shopItems={shopItems} size="lg" showPresence />
                <h2 className="font-display text-2xl font-bold text-white mt-3">
                  {dmPartner.displayName}
                </h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  @{dmPartner.username}
                  {dmPartner.pronouns ? ` · ${dmPartner.pronouns}` : ''}
                </p>
                <p className="text-sm text-zinc-400 mt-2 max-w-lg">
                  This is the beginning of your direct message history with {dmPartner.displayName}.
                </p>
              </div>
            ) : null}
          </div>

          {loadingMessages ? (
            <div className="space-y-4 py-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="flex items-start gap-3 animate-pulse">
                  <div className="w-10 h-10 rounded-full bg-white/[0.06]" />
                  <div className="space-y-2 flex-1">
                    <div className="h-3.5 w-36 rounded bg-white/[0.06]" />
                    <div className="h-3.5 w-2/3 rounded bg-white/[0.05]" />
                  </div>
                </div>
              ))}
            </div>
          ) : messages.length === 0 ? (
            <div className="py-10 text-sm text-zinc-500">
              No messages yet. Say hi or drop a StrikeChat GIF below.
            </div>
          ) : (
            messages.map((msg) => {
              const author = userMap.get(msg.authorId) ?? {
                id: msg.authorId,
                username: 'member',
                displayName: 'StrikeChat User',
                avatar: '',
                banner: '',
                bio: '',
                pronouns: '',
                customStatus: '',
                status: 'invisible' as const,
                isOnline: false,
                isOwner: false,
                isPlayer: false,
                sparks: 0,
                boostTokens: 0,
                inventory: [],
                equippedFrame: null,
                equippedBannerItem: null,
                equippedNameEffect: null,
                equippedBadge: null,
                claimedQuests: {},
                createdAt: msg.createdAt,
                stats: { messagesSent: 0, friendsAdded: 0, serversJoined: 0, profileUpdated: false },
              };
              const canManage = msg.authorId === currentUser.id || currentUser.isOwner;
              const isEditing = editingId === msg.id;

              const botMeta = msg.botMeta;
              return (
                <div
                  key={msg.id}
                  className="group relative flex items-start gap-3.5 px-2 py-1.5 -mx-2 rounded-lg hover:bg-white/[0.025] transition-colors anim-strike-enter"
                >
                  {botMeta ? (
                    <div
                      style={{ backgroundColor: botMeta.color }}
                      className="w-10 h-10 rounded-full flex items-center justify-center font-display font-bold text-white text-sm shrink-0 shadow-md"
                    >
                      {botMeta.name.charAt(0)}
                    </div>
                  ) : (
                    <StrikeAvatar user={author} shopItems={shopItems} size="md" />
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      {botMeta ? (
                        <>
                          <span className="font-display font-bold text-sm text-white">
                            {botMeta.name}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-[#FF6A00] text-[9px] font-bold uppercase tracking-wider text-white leading-none">
                            APP
                          </span>
                          {botMeta.command && (
                            <span className="text-[10px] font-mono-tabular px-1.5 py-0.5 rounded bg-white/[0.07] text-[#FF9D52]">
                              {botMeta.command}
                            </span>
                          )}
                        </>
                      ) : (
                        <StrikeName user={author} shopItems={shopItems} />
                      )}
                      <span className="text-[11px] font-mono-tabular text-zinc-500">
                        {formatRelativeTime(msg.createdAt)}
                        {msg.editedAt ? ' · edited' : ''}
                      </span>
                    </div>

                    {isEditing ? (
                      <div className="mt-1.5 space-y-2 max-w-xl">
                        <input
                          type="text"
                          value={editingContent}
                          onChange={(e) => setEditingContent(e.target.value)}
                          onKeyDown={async (e) => {
                            if (e.key === 'Enter' && editingContent.trim()) {
                              await onEditMessage(msg.id, editingContent.trim());
                              setEditingId(null);
                            } else if (e.key === 'Escape') {
                              setEditingId(null);
                            }
                          }}
                          autoFocus
                          className="w-full px-3 py-1.5 rounded-md bg-[#16161B] border border-[#FF6A00] text-sm text-white focus:outline-none"
                        />
                        <div className="flex items-center gap-2 text-xs">
                          <button
                            type="button"
                            onClick={async () => {
                              if (editingContent.trim()) {
                                await onEditMessage(msg.id, editingContent.trim());
                              }
                              setEditingId(null);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#FF6A00] text-white font-medium cursor-pointer"
                          >
                            <Check className="w-3 h-3" />
                            <span>Save</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white/10 text-zinc-300 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                            <span>Cancel</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        {msg.content && (
                          <p className="text-[14px] text-zinc-200 leading-relaxed whitespace-pre-wrap break-words mt-0.5">
                            {msg.content}
                          </p>
                        )}
                        {msg.gifId && (
                          <div className="mt-2">
                            <StrikeGifCard gifId={msg.gifId} />
                          </div>
                        )}
                        {msg.imageUrl && (
                          <div className="mt-2 max-w-md rounded-xl overflow-hidden border border-white/10 bg-black">
                            <img
                              src={msg.imageUrl}
                              alt="Shared screenshot"
                              className="w-full max-h-80 object-contain"
                            />
                          </div>
                        )}
                        {botMeta && botMeta.botId === 'bot_tickettool' && botMeta.command === 'auto-panel' && onRunSlashCommand && (
                          <div className="mt-2.5">
                            <button
                              type="button"
                              onClick={() => void onRunSlashCommand('/ticket Support Request')}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0EA5E9] hover:bg-[#0284C7] text-xs font-semibold text-white cursor-pointer transition-colors"
                            >
                              <span>🎫 Open Support Ticket</span>
                            </button>
                          </div>
                        )}
                        {botMeta && botMeta.botId === 'bot_giveawaybot' && (botMeta.command === 'auto-panel' || botMeta.command === 'auto-giveaway') && onOpenGiveaways && (
                          <div className="mt-2.5">
                            <button
                              type="button"
                              onClick={onOpenGiveaways}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] text-xs font-semibold text-white cursor-pointer transition-colors"
                            >
                              <span>🎉 View &amp; Enter Giveaways</span>
                            </button>
                          </div>
                        )}
                      </>
                    )}

                    {/* Reactions */}
                    {msg.reactions.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 mt-2">
                        {msg.reactions.map((r) => {
                          const reacted = r.userIds.includes(currentUser.id);
                          return (
                            <button
                              key={r.emoji}
                              type="button"
                              onClick={() => onToggleReaction(msg.id, r.emoji)}
                              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs border transition-colors cursor-pointer ${
                                reacted
                                  ? 'bg-[#FF6A00]/20 border-[#FF6A00]/60 text-white'
                                  : 'bg-white/[0.04] border-white/[0.08] text-zinc-300 hover:border-white/20'
                              }`}
                            >
                              <span>{r.emoji}</span>
                              <span className="font-mono-tabular text-[11px]">{r.userIds.length}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Hover Message Actions */}
                  {!isEditing && (
                    <div className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity absolute right-2 -top-3 flex items-center gap-0.5 p-0.5 rounded-lg bg-[#16161B] border border-white/10 shadow-lg">
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() =>
                            setReactMenuId((prev) => (prev === msg.id ? null : msg.id))
                          }
                          className="p-1.5 rounded hover:bg-white/10 text-zinc-400 hover:text-white cursor-pointer"
                          title="Add reaction"
                        >
                          <Smile className="w-3.5 h-3.5" />
                        </button>
                        {reactMenuId === msg.id && (
                          <div className="absolute right-0 top-full mt-1 flex items-center gap-1 p-1.5 rounded-lg bg-[#18181E] border border-white/15 shadow-xl z-30">
                            {QUICK_REACTIONS.map((emoji) => (
                              <button
                                key={emoji}
                                type="button"
                                onClick={() => {
                                  onToggleReaction(msg.id, emoji);
                                  setReactMenuId(null);
                                }}
                                className="w-7 h-7 flex items-center justify-center rounded hover:bg-white/10 text-sm cursor-pointer"
                              >
                                {emoji}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                      {canManage && msg.content && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(msg.id);
                            setEditingContent(msg.content);
                          }}
                          className="p-1.5 rounded hover:bg-white/10 text-zinc-400 hover:text-white cursor-pointer"
                          title="Edit message"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => onDeleteMessage(msg.id)}
                          className="p-1.5 rounded hover:bg-red-500/20 text-zinc-400 hover:text-red-400 cursor-pointer"
                          title="Delete message"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        {/* Composer */}
        <div className="relative shrink-0 px-4 sm:px-5 pb-4 pt-2">
          {/* Emoji / GIF Popover */}
          {pickerTab !== 'none' && (
            <div className="absolute bottom-full right-5 mb-2 w-80 sm:w-96 rounded-xl bg-[#141418] border border-white/15 shadow-2xl overflow-hidden z-30 anim-strike-enter">
              <div className="flex items-center justify-between px-3 py-2 border-b border-white/[0.08]">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setPickerTab('emoji')}
                    className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                      pickerTab === 'emoji'
                        ? 'bg-[#FF6A00] text-white'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    Emojis
                  </button>
                  <button
                    type="button"
                    onClick={() => setPickerTab('gif')}
                    className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                      pickerTab === 'gif'
                        ? 'bg-[#FF6A00] text-white'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    GIFs
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setPickerTab('none')}
                  className="p-1 text-zinc-400 hover:text-white cursor-pointer"
                  aria-label="Close picker"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {pickerTab === 'emoji' ? (
                <div className="p-3">
                  <div className="flex items-center gap-1 mb-2.5 overflow-x-auto">
                    {EMOJI_CATEGORIES.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setEmojiCategory(cat.id)}
                        className={`px-2.5 py-1 rounded text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                          emojiCategory === cat.id
                            ? 'bg-white/15 text-white'
                            : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-8 gap-1">
                    {activeEmojiGroup.emojis.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => insertEmoji(emoji)}
                        className="h-9 flex items-center justify-center rounded-md hover:bg-white/10 text-xl transition-transform active:scale-90 cursor-pointer"
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="p-3">
                  <input
                    type="text"
                    value={gifSearch}
                    onChange={(e) => setGifSearch(e.target.value)}
                    placeholder="Search StrikeChat GIFs (gg, hype, fire, win)..."
                    className="w-full px-3 py-1.5 mb-2.5 rounded-md bg-[#09090B] border border-white/10 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-[#FF6A00]"
                  />
                  <div className="grid grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-0.5">
                    {filteredGifs.map((gif) => (
                      <button
                        key={gif.id}
                        type="button"
                        onClick={() => handleSendGif(gif.id)}
                        className="rounded-lg overflow-hidden hover:ring-2 hover:ring-[#FF6A00] transition-all cursor-pointer text-left"
                      >
                        <StrikeGifCard gifId={gif.id} compact />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Discord-style Slash Command Picker */}
          {targetType === 'channel' && server && draft.startsWith('/') && (
            <SlashCommandMenu
              query={draft}
              server={server}
              botCatalog={botCatalog}
              onSelect={handlePickSlashCommand}
            />
          )}

          <form
            onSubmit={handleSubmit}
            className="flex items-end gap-2 px-3 py-2 rounded-xl bg-[#141418] border border-white/10 focus-within:border-[#FF6A00]/80 transition-colors"
          >
            {targetType === 'channel' && server && (
              <button
                type="button"
                onClick={() => {
                  setDraft((prev) => (prev.startsWith('/') ? '' : '/'));
                  textareaRef.current?.focus();
                }}
                className={`w-7 h-7 rounded-md text-xs font-mono-tabular font-bold flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                  draft.startsWith('/')
                    ? 'bg-[#FF6A00] text-white'
                    : 'bg-white/[0.07] text-zinc-300 hover:bg-white/15 hover:text-white'
                }`}
                title="Browse bot slash commands (/)"
              >
                /
              </button>
            )}
            <textarea
              ref={textareaRef}
              rows={1}
              value={draft}
              maxLength={maxChars}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
              placeholder={
                targetType === 'channel' && channel
                  ? `Message #${channel.name}`
                  : dmPartner
                  ? `Message @${dmPartner.username}`
                  : 'Write a message...'
              }
              className="flex-1 bg-transparent py-1.5 text-sm text-white placeholder-zinc-500 focus:outline-none resize-none max-h-32 leading-relaxed"
            />
            {onTakeScreenshot && (
              <button
                type="button"
                onClick={() =>
                  onTakeScreenshot(
                    null,
                    targetType === 'dm' && dmPartner
                      ? `DM with ${dmPartner.displayName}`
                      : channel
                      ? `#${channel.name}`
                      : 'StrikeChat'
                  )
                }
                className="p-1.5 rounded-md text-zinc-400 hover:text-[#FF8A33] hover:bg-white/[0.07] transition-colors cursor-pointer shrink-0"
                title="Capture & send screenshot"
              >
                <Camera className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setPickerTab((p) => (p === 'gif' ? 'none' : 'gif'))}
              className={`px-2 py-1.5 rounded-md text-[11px] font-mono-tabular font-bold transition-colors cursor-pointer shrink-0 ${
                pickerTab === 'gif'
                  ? 'bg-[#FF6A00] text-white'
                  : 'text-zinc-400 hover:text-white hover:bg-white/[0.07]'
              }`}
              title="Send StrikeChat GIF"
            >
              GIF
            </button>
            <button
              type="button"
              onClick={() => setPickerTab((p) => (p === 'emoji' ? 'none' : 'emoji'))}
              className={`p-1.5 rounded-md transition-colors cursor-pointer shrink-0 ${
                pickerTab === 'emoji'
                  ? 'bg-[#FF6A00] text-white'
                  : 'text-zinc-400 hover:text-white hover:bg-white/[0.07]'
              }`}
              title="Add emoji"
            >
              <Smile className="w-4 h-4" />
            </button>
            <button
              type="submit"
              disabled={!draft.trim() || sending}
              className="p-1.5 rounded-md bg-[#FF6A00] hover:bg-[#e55f00] disabled:opacity-40 text-white transition-colors cursor-pointer shrink-0"
              title="Send message"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>

      {/* Right Context Sidebar — full top-to-bottom in DMs as in Discord */}
      {showSidePanel && (
        <aside
          className={`flex flex-col shrink-0 h-full border-l border-white/[0.08] bg-[#0B0B0F] overflow-y-auto ${
            targetType === 'dm'
              ? 'hidden lg:flex w-80'
              : 'hidden xl:flex w-64'
          }`}
        >
          {targetType === 'dm' && dmPartner ? (
            <div className="flex flex-col min-h-full relative overflow-hidden">
              {/* Animated Banner */}
              <BannerSurface
                bannerUrl={dmPartner.banner}
                bannerItem={shopItems.find((i) => i.id === dmPartner.equippedBannerItem)}
                heightClass="h-32 shrink-0"
                animated
              />

              {/* Subtle ambient aura matching equipped cosmetics */}
              <div className="flex-1 px-4 pb-6 -mt-11 relative z-10 flex flex-col">
                <div className="inline-flex rounded-full p-1 bg-[#0B0B0F] w-fit">
                  <StrikeAvatar user={dmPartner} shopItems={shopItems} size="xl" showPresence />
                </div>

                {/* Animated Profile Info Card */}
                <div className="mt-3 relative rounded-xl bg-[#131318] border border-white/[0.08] p-4 overflow-hidden">
                  <div className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-transparent via-[#FF6A00] to-transparent anim-bio-shimmer" />
                  <StrikeName user={dmPartner} shopItems={shopItems} className="text-lg" />
                  <div className="text-xs text-zinc-400 mt-0.5 flex items-center gap-1.5 flex-wrap">
                    <span className="font-mono-tabular">@{dmPartner.username}</span>
                    {dmPartner.pronouns && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{dmPartner.pronouns}</span>
                      </>
                    )}
                  </div>

                  {dmPartner.customStatus && (
                    <div className="mt-3 pt-2.5 border-t border-white/[0.06] text-xs text-zinc-200 leading-relaxed">
                      {dmPartner.customStatus}
                    </div>
                  )}

                  <div className="mt-3.5 pt-3 border-t border-white/[0.07]">
                    <div className="text-[11px] font-semibold text-zinc-400 mb-1.5">About Me</div>
                    <p className="text-xs text-zinc-200 leading-relaxed whitespace-pre-wrap break-words">
                      {dmPartner.bio || 'No bio added yet.'}
                    </p>
                  </div>

                  <div className="mt-4 pt-3 border-t border-white/[0.07] grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <div className="text-[11px] font-semibold text-zinc-400 mb-0.5">
                        Member Since
                      </div>
                      <div className="font-mono-tabular text-zinc-200">
                        {new Date(dmPartner.createdAt).toLocaleDateString([], {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] font-semibold text-zinc-400 mb-0.5">
                        Activity
                      </div>
                      <div className="font-mono-tabular text-zinc-200">
                        {dmPartner.stats.messagesSent} msgs
                      </div>
                    </div>
                  </div>
                </div>

                {/* Live Playing Game Activity */}
                {dmPartner.currentActivity && (
                  <div className="mt-3">
                    <GameActivityCard activity={dmPartner.currentActivity} />
                  </div>
                )}

                {/* Mutual Servers */}
                <div className="mt-3 rounded-xl bg-[#131318] border border-white/[0.08] p-4">
                  <div className="text-[11px] font-semibold text-zinc-400 mb-2.5">
                    Mutual Servers · {mutualServers.length}
                  </div>
                  {mutualServers.length === 0 ? (
                    <p className="text-xs text-zinc-500">No shared servers yet.</p>
                  ) : (
                    <div className="space-y-2">
                      {mutualServers.map((srv) => (
                        <div key={srv.id} className="flex items-center gap-2.5">
                          <div
                            style={{ backgroundColor: srv.iconColor }}
                            className={`w-7 h-7 rounded-lg flex items-center justify-center font-display font-bold text-[11px] shrink-0 ${
                              srv.iconColor.toLowerCase() === '#ffffff'
                                ? 'text-zinc-950'
                                : 'text-white'
                            }`}
                          >
                            {srv.icon}
                          </div>
                          <span className="text-xs font-medium text-zinc-200 truncate">
                            {srv.name}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Bottom Action */}
                <div className="mt-auto pt-4">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(`@${dmPartner.username}`).catch(() => {});
                      setCopiedId(true);
                      setTimeout(() => setCopiedId(false), 1600);
                    }}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg bg-white/[0.06] hover:bg-white/10 text-xs font-semibold text-white transition-colors cursor-pointer"
                  >
                    {copiedId ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#FF6A00]" />
                        <span>Copied StrikeChat ID</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-zinc-400" />
                        <span>Copy StrikeChat ID</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="p-4">
              {server && (
                <div className="pb-4 mb-4 border-b border-white/[0.07]">
                  <div className="text-xs font-semibold text-zinc-400 mb-1">About server</div>
                  <p className="text-xs text-zinc-300 leading-relaxed">{server.description}</p>
                  <div className="mt-2.5 text-[11px] font-mono-tabular text-zinc-500">
                    {serverMembers.length} members · {server.boostCount} boosts
                  </div>
                </div>
              )}
              <div className="text-[11px] font-semibold text-zinc-400 mb-2">
                Members · {serverMembers.length}
              </div>
              <div className="space-y-1">
                {serverMembers.map((member) => (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => {
                      if (member.id !== currentUser.id && member.id !== 'system') {
                        onStartDm(member.id);
                      }
                    }}
                    className={`w-full flex items-center gap-2.5 px-2 py-1.5 rounded-lg text-left transition-colors ${
                      member.id !== currentUser.id && member.id !== 'system'
                        ? 'hover:bg-white/[0.05] cursor-pointer'
                        : 'cursor-default'
                    }`}
                  >
                    <StrikeAvatar user={member} shopItems={shopItems} size="sm" showPresence />
                    <div className="min-w-0 flex-1">
                      <StrikeName user={member} shopItems={shopItems} className="text-xs" />
                      {member.currentActivity ? (
                        <GameActivityInline activity={member.currentActivity} />
                      ) : member.customStatus ? (
                        <div className="text-[11px] text-zinc-500 truncate">
                          {member.customStatus}
                        </div>
                      ) : null}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </aside>
      )}
    </div>
  );
}
