import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Ban,
  Bell,
  BellOff,
  Camera,
  Check,
  Copy,
  CornerUpLeft,
  Download,
  Edit2,
  File as FileIcon,
  FileText,
  Film,
  Flag,
  Hash,
  Lock,
  Menu,
  MessageSquare,
  MessageSquarePlus,
  Music,
  PanelRightClose,
  PanelRightOpen,
  Paperclip,
  Phone,
  Pin,
  PinOff,
  Plus,
  Rocket,
  Search,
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
  MessageAttachment,
  MessageItem,
  MessageReplyRef,
  PublicUser,
  ServerItem,
  ShopItem,
  TypingUser,
} from '../types';
import { ProfileBadgeRow } from './BadgesModal';
import {
  clearTypingStatus,
  setTypingStatus,
  subscribeTypingIndicators,
} from '../lib/firestoreStore';
import { playTypingStartSound } from '../lib/soundEffects';
import {
  formatRelativeTime,
  getSavedGifs,
  removeSavedGif,
  saveCustomGif,
  STRIKE_GIFS,
  type SavedCustomGif,
} from '../lib/assets';
import { ChannelIcon } from './ChannelIcon';
import { EmojiPicker } from './EmojiPicker';
import { BannerSurface, ProfileEffectOverlay, StrikeAvatar, StrikeGifCard, StrikeName } from './StrikeLogo';
import { GameActivityCard, GameActivityInline } from './GameActivityBadge';
import {
  DmCallStage,
  DmIncomingCallBar,
  type ActiveCallState,
  type IncomingCallState,
} from './DmCallStage';
import {
  recordFrequentCommand,
  SlashCommandMenu,
  type SlashCommandEntry,
} from './SlashCommandMenu';
import { FORUM_TAGS, ThreadDrawer } from './ThreadDrawer';
import type { ReportTarget } from './ReportModal';

interface WebGifItem {
  id: string;
  title: string;
  url: string;
  previewUrl: string;
  source: string;
}

const QUICK_REACTIONS = ['⚡', '🔥', '😂', '👍', '❤️', '🎯'];

function formatFileSize(bytes: number): string {
  if (!bytes || bytes < 1024) return `${Math.max(0, Math.round(bytes))} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read file.'));
    };
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

async function compressImageForChat(file: File, maxDataLen = 380_000): Promise<string> {
  const raw = await readFileAsDataUrl(file);
  if (file.type === 'image/gif') {
    if (raw.length <= 420_000) return raw;
    throw new Error('This GIF is too large (>310 KB). Try pasting its link or uploading a smaller GIF.');
  }
  if (raw.length <= maxDataLen && (file.type === 'image/png' || file.type === 'image/webp' || file.type === 'image/jpeg')) {
    return raw;
  }
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not load image.'));
    el.src = raw;
  });

  const maxDims = [1280, 960, 720, 512];
  const qualities = [0.85, 0.72, 0.58, 0.45];
  for (const maxDim of maxDims) {
    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) break;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    for (const q of qualities) {
      const candidate = canvas.toDataURL('image/jpeg', q);
      if (candidate.length <= maxDataLen) return candidate;
    }
  }
  throw new Error('Image is still too large after compression. Try a smaller image.');
}

function SpoilerInline({ text }: { text: string }) {
  const [revealed, setRevealed] = useState(false);
  return (
    <button
      type="button"
      onClick={() => setRevealed((r) => !r)}
      title={revealed ? 'Hide spoiler' : 'Click to reveal spoiler'}
      className={`px-1 py-0.5 rounded text-left transition-colors cursor-pointer ${
        revealed
          ? 'bg-white/[0.1] text-zinc-100'
          : 'bg-zinc-800 text-transparent hover:bg-zinc-700 select-none'
      }`}
    >
      {text}
    </button>
  );
}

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
  onTogglePinMessage,
  onOpenInvite,
  onOpenBoost,
  onOpenServerSettings,
  onStartDm,
  activeCall,
  incomingCall,
  localStream,
  remoteStream,
  onStartCall,
  onAcceptIncomingCall,
  onDeclineIncomingCall,
  onToggleCallMute,
  onToggleCallCamera,
  onToggleCallScreenShare,
  onHangUpCall,
  onTakeScreenshot,
  botCatalog = [],
  onRunSlashCommand,
  onOpenGiveaways,
  onOpenBotProfile,
  onDrawGiveawayWinner,
  canSend = true,
  onOpenMobileMenu,
  isChannelMuted = false,
  onToggleMuteChannel,
  blockedUserIds = [],
  onToggleBlockUser,
  onOpenReport,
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
  onSendMessage: (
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
  ) => Promise<void>;
  onEditMessage: (messageId: string, content: string) => Promise<void>;
  onDeleteMessage: (messageId: string) => Promise<void>;
  onToggleReaction: (messageId: string, emoji: string) => Promise<void>;
  onTogglePinMessage?: (messageId: string) => Promise<void>;
  onOpenInvite?: () => void;
  onOpenBoost?: () => void;
  onOpenServerSettings?: () => void;
  onStartDm: (userId: string) => Promise<void>;
  activeCall?: ActiveCallState | null;
  incomingCall?: IncomingCallState | null;
  localStream?: MediaStream | null;
  remoteStream?: MediaStream | null;
  onStartCall?: (threadId: string, partnerId: string, callType: 'voice' | 'video') => void;
  onAcceptIncomingCall?: (callType: 'voice' | 'video') => void;
  onDeclineIncomingCall?: () => void;
  onToggleCallMute?: () => void;
  onToggleCallCamera?: () => void;
  onToggleCallScreenShare?: () => void;
  onHangUpCall?: () => void;
  onTakeScreenshot?: (videoEl?: HTMLVideoElement | null, sourceLabel?: string) => void;
  botCatalog?: BotCatalogItem[];
  onRunSlashCommand?: (input: string) => Promise<void>;
  onOpenGiveaways?: () => void;
  onOpenBotProfile?: (botId: string) => void;
  onDrawGiveawayWinner?: (msg: MessageItem) => void;
  canSend?: boolean;
  onOpenMobileMenu?: () => void;
  isChannelMuted?: boolean;
  onToggleMuteChannel?: () => void;
  blockedUserIds?: string[];
  onToggleBlockUser?: (userId: string) => Promise<void>;
  onOpenReport?: (target: ReportTarget) => void;
}) {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [showSidePanel, setShowSidePanel] = useState(true);
  const [pickerTab, setPickerTab] = useState<'none' | 'emoji' | 'gif'>('none');
  const [gifSubTab, setGifSubTab] = useState<'web' | 'saved' | 'strike'>('web');
  const [gifSearch, setGifSearch] = useState('');
  const [webGifs, setWebGifs] = useState<WebGifItem[]>([]);
  const [gifProvider, setGifProvider] = useState<string | null>(null);
  const [gifLoading, setGifLoading] = useState(false);
  const [customGifUrl, setCustomGifUrl] = useState('');
  const [customGifLabel, setCustomGifLabel] = useState('');
  const [savedGifs, setSavedGifs] = useState<SavedCustomGif[]>(() => getSavedGifs());
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [mentionIndex, setMentionIndex] = useState(0);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingContent, setEditingContent] = useState('');
  const [reactMenuId, setReactMenuId] = useState<string | null>(null);
  const [reactFullPickerId, setReactFullPickerId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState(false);
  const [pendingImage, setPendingImage] = useState<{ url: string; name: string; size: number } | null>(null);
  const [pendingAttachment, setPendingAttachment] = useState<MessageAttachment | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [processingFile, setProcessingFile] = useState(false);
  const [draggingOver, setDraggingOver] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<{ url: string; name?: string } | null>(null);
  const [showPinsPanel, setShowPinsPanel] = useState(false);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [replyingTo, setReplyingTo] = useState<MessageReplyRef | null>(null);
  const [showSearchPanel, setShowSearchPanel] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFilter, setSearchFilter] = useState<'all' | 'image' | 'file' | 'link' | 'pinned'>('all');
  const [profileCardUser, setProfileCardUser] = useState<PublicUser | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [copiedProfileId, setCopiedProfileId] = useState(false);
  const [activeThreadParentId, setActiveThreadParentId] = useState<string | null>(null);
  const [revealedBlockedIds, setRevealedBlockedIds] = useState<Set<string>>(new Set());
  const [forumTagFilter, setForumTagFilter] = useState<string>('All');
  const [forumSearch, setForumSearch] = useState('');
  const [showNewForumPost, setShowNewForumPost] = useState(false);
  const [forumPostTitle, setForumPostTitle] = useState('');
  const [forumPostTag, setForumPostTag] = useState<string>(FORUM_TAGS[0]);
  const [forumPostBody, setForumPostBody] = useState('');
  const [creatingForumPost, setCreatingForumPost] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const editTextareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Real-time typing indicator state (quota-safe throttled writes)
  const [typingUsers, setTypingUsers] = useState<TypingUser[]>([]);
  const [typingClock, setTypingClock] = useState(() => Date.now());
  const typingActiveRef = useRef(false);
  const lastTypingWriteRef = useRef(0);
  const typingIdleTimerRef = useRef<number | null>(null);
  const prevTypersIdsRef = useRef<Set<string>>(new Set());
  const activeTypingTargetKey =
    targetType === 'channel' && server && channel
      ? `channel:${server.id}:${channel.id}`
      : targetType === 'dm' && dmThread
      ? `dm::${dmThread.id}`
      : '';
  const activeTypingTargetId = targetType === 'channel' ? channel?.id || '' : dmThread?.id || '';
  const activeTypingServerId = targetType === 'channel' ? server?.id || null : null;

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

  const pinnedMessages = useMemo(() => {
    return messages
      .filter((m) => m.pinned)
      .sort((a, b) => {
        const ta = new Date(a.pinnedAt || a.createdAt).getTime();
        const tb = new Date(b.pinnedAt || b.createdAt).getTime();
        return tb - ta;
      });
  }, [messages]);

  function jumpToMessage(messageId: string) {
    setShowPinsPanel(false);
    const el = document.getElementById(`msg-${messageId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightedMsgId(messageId);
      window.setTimeout(() => {
        setHighlightedMsgId((prev) => (prev === messageId ? null : prev));
      }, 1800);
    }
  }

  useEffect(() => {
    setShowPinsPanel(false);
    setShowSearchPanel(false);
    setSearchQuery('');
    setSearchFilter('all');
    setReplyingTo(null);
    setProfileCardUser(null);
    setActiveThreadParentId(null);
    setShowNewForumPost(false);
    setForumTagFilter('All');
    setForumSearch('');
  }, [channel?.id, dmThread?.id]);

  const isForumChannel = targetType === 'channel' && channel?.type === 'forum';
  const topLevelMessages = useMemo(
    () => messages.filter((m) => !m.threadParentId),
    [messages]
  );
  const threadRepliesByParent = useMemo(() => {
    const map = new Map<string, MessageItem[]>();
    for (const m of messages) {
      if (!m.threadParentId) continue;
      const list = map.get(m.threadParentId) || [];
      list.push(m);
      map.set(m.threadParentId, list);
    }
    return map;
  }, [messages]);
  const activeThreadParent = useMemo(
    () =>
      activeThreadParentId
        ? messages.find((m) => m.id === activeThreadParentId) ?? null
        : null,
    [activeThreadParentId, messages]
  );
  const filteredForumPosts = useMemo(() => {
    if (!isForumChannel) return [];
    const q = forumSearch.trim().toLowerCase();
    return [...topLevelMessages].reverse().filter((post) => {
      if (forumTagFilter !== 'All' && (post.threadTag || 'Discussion') !== forumTagFilter) {
        return false;
      }
      if (!q) return true;
      return (
        (post.threadTitle || '').toLowerCase().includes(q) ||
        (post.content || '').toLowerCase().includes(q)
      );
    });
  }, [isForumChannel, topLevelMessages, forumTagFilter, forumSearch]);

  const searchResults = useMemo(() => {
    if (!showSearchPanel) return [];
    const q = searchQuery.trim().toLowerCase();
    return [...messages]
      .reverse()
      .filter((m) => {
        if (searchFilter === 'image' && !m.imageUrl && !m.gifId) return false;
        if (searchFilter === 'file' && !m.attachment) return false;
        if (searchFilter === 'link' && !/https?:\/\/\S+/i.test(m.content || '')) return false;
        if (searchFilter === 'pinned' && !m.pinned) return false;
        if (!q) return true;
        const authorName = (userMap.get(m.authorId)?.displayName || m.botMeta?.name || '').toLowerCase();
        const authorUser = (userMap.get(m.authorId)?.username || '').toLowerCase();
        return (
          (m.content || '').toLowerCase().includes(q) ||
          (m.attachment?.name || '').toLowerCase().includes(q) ||
          authorName.includes(q) ||
          authorUser.includes(q)
        );
      })
      .slice(0, 40);
  }, [showSearchPanel, searchQuery, searchFilter, messages, userMap]);

  // Subscribe to live typing indicators for current channel or DM
  useEffect(() => {
    if (!activeTypingTargetId || (targetType === 'channel' && !activeTypingServerId)) {
      setTypingUsers([]);
      prevTypersIdsRef.current.clear();
      return;
    }
    const unsub = subscribeTypingIndicators(
      targetType,
      activeTypingServerId,
      activeTypingTargetId,
      (list) => {
        const now = Date.now();
        const others = list.filter(
          (u) => u.userId !== currentUser.id && now - u.updatedAtMs < 6500
        );
        const hasNewTyper = others.some((u) => !prevTypersIdsRef.current.has(u.userId));
        if (hasNewTyper && targetType === 'dm') {
          playTypingStartSound();
        }
        prevTypersIdsRef.current = new Set(others.map((u) => u.userId));
        setTypingUsers(others);
      }
    );
    return () => {
      unsub();
      if (typingIdleTimerRef.current !== null) {
        window.clearTimeout(typingIdleTimerRef.current);
        typingIdleTimerRef.current = null;
      }
      if (typingActiveRef.current) {
        typingActiveRef.current = false;
        lastTypingWriteRef.current = 0;
        void clearTypingStatus(
          targetType,
          activeTypingServerId,
          activeTypingTargetId,
          currentUser.id
        );
      }
    };
  }, [activeTypingTargetKey, activeTypingTargetId, activeTypingServerId, targetType, currentUser.id]);

  // Local expiry ticker (only runs while someone is actively typing; zero extra DB reads)
  useEffect(() => {
    if (typingUsers.length === 0) return;
    const id = window.setInterval(() => {
      setTypingClock(Date.now());
    }, 1500);
    return () => window.clearInterval(id);
  }, [typingUsers.length]);

  const activeTypers = useMemo(
    () =>
      typingUsers.filter(
        (u) => u.userId !== currentUser.id && typingClock - u.updatedAtMs < 6500
      ),
    [typingUsers, typingClock, currentUser.id]
  );

  function stopMyTyping() {
    if (typingIdleTimerRef.current !== null) {
      window.clearTimeout(typingIdleTimerRef.current);
      typingIdleTimerRef.current = null;
    }
    if (!typingActiveRef.current || !activeTypingTargetId) return;
    typingActiveRef.current = false;
    lastTypingWriteRef.current = 0;
    void clearTypingStatus(
      targetType,
      activeTypingServerId,
      activeTypingTargetId,
      currentUser.id
    );
  }

  function notifyMyTyping(nextValue: string) {
    if (!activeTypingTargetId) return;
    if (!nextValue.trim()) {
      stopMyTyping();
      return;
    }
    const now = Date.now();
    if (now - lastTypingWriteRef.current >= 3500) {
      typingActiveRef.current = true;
      lastTypingWriteRef.current = now;
      void setTypingStatus(targetType, activeTypingServerId, activeTypingTargetId, {
        id: currentUser.id,
        displayName: currentUser.displayName,
      });
    }
    if (typingIdleTimerRef.current !== null) {
      window.clearTimeout(typingIdleTimerRef.current);
    }
    typingIdleTimerRef.current = window.setTimeout(() => {
      stopMyTyping();
    }, 4500);
  }

  const typingText = useMemo(() => {
    if (activeTypers.length === 0) return '';
    const names = activeTypers.map((u) => userMap.get(u.userId)?.displayName || u.displayName);
    if (names.length === 1) return `${names[0]} is typing...`;
    if (names.length === 2) return `${names[0]} and ${names[1]} are typing...`;
    if (names.length === 3) return `${names[0]}, ${names[1]}, and ${names[2]} are typing...`;
    return 'Several people are typing...';
  }, [activeTypers, userMap]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, channel?.id, dmThread?.id]);

  async function processDeviceFile(file: File) {
    setUploadError(null);
    setProcessingFile(true);
    try {
      if (file.type.startsWith('image/')) {
        const compressed = await compressImageForChat(file);
        setPendingAttachment(null);
        setPendingImage({ url: compressed, name: file.name || 'image.png', size: file.size });
      } else {
        if (file.size > 500_000) {
          setUploadError(`"${file.name}" is ${formatFileSize(file.size)}. Max direct file size is 500 KB.`);
          return;
        }
        const dataUrl = await readFileAsDataUrl(file);
        if (dataUrl.length > 740_000) {
          setUploadError(`"${file.name}" is too large to sync. Please pick a file under 500 KB.`);
          return;
        }
        setPendingImage(null);
        setPendingAttachment({
          name: file.name || 'file',
          mimeType: file.type || 'application/octet-stream',
          size: file.size,
          dataUrl,
        });
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Failed to attach file.');
    } finally {
      setProcessingFile(false);
    }
  }

  // Auto-grow composer textarea for multi-line messages
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [draft]);

  // Auto-grow inline edit textarea so edited paragraphs match how they were sent
  useEffect(() => {
    if (!editingId) return;
    const el = editTextareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(Math.max(el.scrollHeight, 64), 320)}px`;
  }, [editingId, editingContent]);

  async function handleSubmit(e?: React.FormEvent) {
    e?.preventDefault();
    const content = draft.trim();
    const hasUpload = Boolean(pendingImage || pendingAttachment);
    if ((!content && !hasUpload) || sending || processingFile) return;
    setSending(true);
    try {
      if (!hasUpload && targetType === 'channel' && content.startsWith('/') && onRunSlashCommand) {
        const cmdToken = content.slice(1).split(/\s+/)[0];
        if (cmdToken) recordFrequentCommand(cmdToken);
        await onRunSlashCommand(content);
      } else {
        await onSendMessage(
          content,
          null,
          pendingImage?.url ?? null,
          pendingAttachment ?? null,
          replyingTo
        );
      }
      setDraft('');
      stopMyTyping();
      setReplyingTo(null);
      setPendingImage(null);
      setPendingAttachment(null);
      setUploadError(null);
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

  // Live web GIF fetch when GIF picker opens or search changes
  useEffect(() => {
    if (pickerTab !== 'gif' || gifSubTab !== 'web') return;
    let active = true;
    const timer = window.setTimeout(async () => {
      setGifLoading(true);
      try {
        const q = gifSearch.trim();
        const url = q ? `/api/gifs/search?q=${encodeURIComponent(q)}` : '/api/gifs/trending';
        const res = await fetch(url);
        if (!res.ok) throw new Error('GIF fetch failed');
        const data = (await res.json()) as { gifs?: WebGifItem[]; provider?: string | null };
        if (active) {
          setWebGifs(Array.isArray(data.gifs) ? data.gifs : []);
          setGifProvider(data.provider || null);
        }
      } catch {
        if (active) {
          setWebGifs([]);
          setGifProvider(null);
        }
      } finally {
        if (active) setGifLoading(false);
      }
    }, 280);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [pickerTab, gifSubTab, gifSearch]);

  // Mention candidates in BOTH server channels and DMs
  const mentionCandidates = useMemo(() => {
    const base: Array<{ id: string; username: string; displayName: string; isSpecial?: boolean }> = [];
    if (targetType === 'channel') {
      base.push({ id: 'everyone', username: 'everyone', displayName: 'Notify everyone in this channel', isSpecial: true });
      for (const m of serverMembers) {
        if (m.id !== 'system') base.push({ id: m.id, username: m.username, displayName: m.displayName });
      }
    } else if (dmThread) {
      for (const pid of dmThread.participantIds) {
        const u = userMap.get(pid);
        if (u) base.push({ id: u.id, username: u.username, displayName: u.displayName });
      }
    }
    if (mentionQuery === null) return [];
    const q = mentionQuery.toLowerCase();
    return base
      .filter((c) => !q || c.username.toLowerCase().includes(q) || c.displayName.toLowerCase().includes(q))
      .slice(0, 8);
  }, [targetType, serverMembers, dmThread, userMap, mentionQuery]);

  function updateMentionState(text: string, caret: number) {
    const before = text.slice(0, caret);
    const match = before.match(/(?:^|\s)@([a-zA-Z0-9._-]*)$/);
    if (match) {
      setMentionQuery(match[1]);
      setMentionIndex(0);
    } else {
      setMentionQuery(null);
    }
  }

  function applyMention(username: string) {
    const el = textareaRef.current;
    const caret = el?.selectionStart ?? draft.length;
    const before = draft.slice(0, caret);
    const after = draft.slice(caret);
    const replaced = before.replace(/(?:^|\s)@([a-zA-Z0-9._-]*)$/, (m) => {
      const lead = m.startsWith(' ') || m.startsWith('\n') ? m[0] : '';
      return `${lead}@${username} `;
    });
    const next = replaced + after;
    setDraft(next);
    setMentionQuery(null);
    window.requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(replaced.length, replaced.length);
    });
  }

  function isMessageMentioningMe(text: string): boolean {
    if (!text) return false;
    const lower = text.toLowerCase();
    const myHandle = `@${currentUser.username.toLowerCase()}`;
    return (
      (targetType === 'channel' && /(?:^|\s)@everyone(?:\b|$)/i.test(text)) ||
      lower.includes(myHandle)
    );
  }

  function renderInlineFormatted(segment: string, keyPrefix: string): React.ReactNode[] {
    // Parse inline code, spoilers, bold, italic, strikethrough, safe links, and @mentions
    const tokenRe =
      /(`[^`\n]+`|\|\|[^|\n]+\|\||\*\*[^*\n]+\*\*|~~[^~\n]+~~|\*[^*\n]+\*|https?:\/\/[^\s<]+|@[a-zA-Z0-9._-]+)/g;
    const parts = segment.split(tokenRe);
    return parts.map((part, idx) => {
      const k = `${keyPrefix}_${idx}`;
      if (!part) return null;
      if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
        return (
          <code
            key={k}
            className="px-1.5 py-0.5 rounded bg-black/50 border border-white/10 font-mono text-[12px] text-[#FFB37A]"
          >
            {part.slice(1, -1)}
          </code>
        );
      }
      if (part.startsWith('||') && part.endsWith('||') && part.length > 4) {
        return <SpoilerInline key={k} text={part.slice(2, -2)} />;
      }
      if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
        return (
          <strong key={k} className="font-bold text-white">
            {part.slice(2, -2)}
          </strong>
        );
      }
      if (part.startsWith('~~') && part.endsWith('~~') && part.length > 4) {
        return (
          <del key={k} className="line-through text-zinc-400">
            {part.slice(2, -2)}
          </del>
        );
      }
      if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
        return (
          <em key={k} className="italic text-zinc-100">
            {part.slice(1, -1)}
          </em>
        );
      }
      if (/^https?:\/\//i.test(part)) {
        try {
          const parsed = new URL(part);
          if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
            return (
              <a
                key={k}
                href={parsed.toString()}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sky-400 hover:text-sky-300 underline decoration-sky-400/50 break-all"
              >
                {part}
              </a>
            );
          }
        } catch {
          return <React.Fragment key={k}>{part}</React.Fragment>;
        }
      }
      if (part.startsWith('@') && part.length > 1) {
        const handle = part.slice(1).toLowerCase();
        const isEveryone = handle === 'everyone' && targetType === 'channel';
        const isMe = handle === currentUser.username.toLowerCase();
        const matchesUser =
          isEveryone ||
          isMe ||
          users.some((u) => u.username.toLowerCase() === handle);
        if (matchesUser) {
          return (
            <span
              key={k}
              className={`px-1 py-0.5 rounded font-semibold transition-colors ${
                isMe || isEveryone
                  ? 'bg-[#FF6A00]/25 text-[#FFB37A]'
                  : 'bg-white/[0.12] text-[#FF9D52]'
              }`}
            >
              {part}
            </span>
          );
        }
      }
      return <React.Fragment key={k}>{part}</React.Fragment>;
    });
  }

  function renderRichContent(text: string) {
    const blocks = text.split(/(```[\s\S]*?```)/g);
    return blocks.map((block, bIdx) => {
      if (block.startsWith('```') && block.endsWith('```') && block.length >= 6) {
        const inner = block.slice(3, -3).replace(/^[a-zA-Z0-9_+-]+\n/, '');
        return (
          <pre
            key={`cb_${bIdx}`}
            className="my-1.5 p-3 rounded-lg bg-[#09090D] border border-white/10 font-mono text-[12px] text-zinc-200 overflow-x-auto leading-relaxed whitespace-pre"
          >
            <code>{inner.trimEnd()}</code>
          </pre>
        );
      }
      return <React.Fragment key={`tx_${bIdx}`}>{renderInlineFormatted(block, `s_${bIdx}`)}</React.Fragment>;
    });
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

  async function handleSendGifUrl(url: string) {
    const trimmed = url.trim();
    if (!trimmed) return;
    setSending(true);
    try {
      await onSendMessage('', null, trimmed);
      setCustomGifUrl('');
      setCustomGifLabel('');
      setPickerTab('none');
    } finally {
      setSending(false);
    }
  }

  function handleUploadGifFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 340_000) {
      setCustomGifLabel('File too large (>340KB) — paste a GIF link instead');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCustomGifUrl(reader.result);
        setCustomGifLabel(file.name.replace(/\.[^.]+$/, ''));
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  }

  function insertEmoji(emoji: string) {
    setDraft((prev) => `${prev}${emoji}`);
    textareaRef.current?.focus();
  }

  const maxChars = currentUser.isPlayer || currentUser.isOwner ? 2000 : 1000;

  return (
    <div className="flex h-full min-h-0 bg-[#0C0C0F]">
      {/* Chat Column */}
      <div
        className="relative flex-1 flex flex-col min-w-0 min-h-0"
        onDragOver={(e) => {
          if (e.dataTransfer?.types?.includes('Files')) {
            e.preventDefault();
            setDraggingOver(true);
          }
        }}
        onDragLeave={(e) => {
          if (e.currentTarget === e.target) setDraggingOver(false);
        }}
        onDrop={(e) => {
          if (e.dataTransfer?.files?.length) {
            e.preventDefault();
            setDraggingOver(false);
            void processDeviceFile(e.dataTransfer.files[0]);
          }
        }}
      >
        {draggingOver && (
          <div className="pointer-events-none absolute inset-3 z-40 rounded-2xl border-2 border-dashed border-[#FF6A00] bg-[#0C0C0F]/85 backdrop-blur-sm flex flex-col items-center justify-center gap-2 text-center">
            <Paperclip className="w-8 h-8 text-[#FF6A00]" />
            <div className="font-display font-bold text-white text-base">Drop image or file to attach</div>
            <div className="text-xs text-zinc-400">Images auto-compress · Any file up to 500 KB</div>
          </div>
        )}
        {/* Header */}
        <header className="h-14 shrink-0 px-3 sm:px-5 border-b border-white/[0.07] flex items-center justify-between gap-2 bg-[#0C0C0F]">
          <div className="flex items-center gap-2 min-w-0">
            {onOpenMobileMenu && (
              <button
                type="button"
                onClick={onOpenMobileMenu}
                className="md:hidden p-2 -ml-1 rounded-lg text-zinc-300 hover:text-white hover:bg-white/[0.08] cursor-pointer shrink-0"
                aria-label="Open menu, channels, and DMs"
                title="Open channels & DMs"
              >
                <Menu className="w-5 h-5" />
              </button>
            )}
            {targetType === 'channel' && channel ? (
              <>
                <ChannelIcon channel={channel} active size="sm" />
                <span className="font-display font-bold text-white text-sm sm:text-base truncate">
                  {channel.name}
                </span>
                {(channel.isPrivate || channel.everyoneCanView === false) && (
                  <Lock className="w-3.5 h-3.5 text-[#FF9D52] shrink-0" />
                )}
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
                    {activeTypers.some((u) => u.userId === dmPartner.id) ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#FF8A33] shrink-0">
                        <span className="inline-flex items-center gap-0.5">
                          <span className="w-1 h-1 rounded-full bg-[#FF8A33] anim-typing-dot" />
                          <span className="w-1 h-1 rounded-full bg-[#FF8A33] anim-typing-dot" style={{ animationDelay: '0.18s' }} />
                          <span className="w-1 h-1 rounded-full bg-[#FF8A33] anim-typing-dot" style={{ animationDelay: '0.36s' }} />
                        </span>
                        <span>typing</span>
                      </span>
                    ) : dmPartner.pronouns ? (
                      <span className="text-xs text-zinc-500 hidden sm:inline">
                        · {dmPartner.pronouns}
                      </span>
                    ) : null}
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
            {onToggleMuteChannel && (
              <button
                type="button"
                onClick={onToggleMuteChannel}
                className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                  isChannelMuted
                    ? 'bg-zinc-800 text-zinc-400 hover:text-white'
                    : 'text-zinc-400 hover:text-white hover:bg-white/[0.08]'
                }`}
                title={isChannelMuted ? 'Unmute notifications' : 'Mute notifications'}
              >
                {isChannelMuted ? <BellOff className="w-4 h-4" /> : <Bell className="w-4 h-4" />}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setShowSearchPanel((prev) => !prev);
                setShowPinsPanel(false);
              }}
              className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                showSearchPanel
                  ? 'bg-[#FF6A00]/20 text-[#FF8A33]'
                  : 'text-zinc-400 hover:text-white hover:bg-white/[0.08]'
              }`}
              title="Search messages"
            >
              <Search className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setShowPinsPanel((prev) => !prev);
                setShowSearchPanel(false);
              }}
              className={`relative inline-flex items-center gap-1 p-1.5 rounded-md transition-colors cursor-pointer ${
                showPinsPanel
                  ? 'bg-[#FF6A00]/20 text-[#FF8A33]'
                  : 'text-zinc-400 hover:text-white hover:bg-white/[0.08]'
              }`}
              title="Pinned Messages"
            >
              <Pin className="w-4 h-4" />
              {pinnedMessages.length > 0 && (
                <span className="text-[10px] font-mono-tabular font-bold px-1 rounded bg-[#FF6A00] text-white leading-tight">
                  {pinnedMessages.length}
                </span>
              )}
            </button>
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

        {/* In-Channel / DM Search Popover */}
        {showSearchPanel && (
          <div className="absolute top-14 right-3 sm:right-5 z-40 w-[24rem] max-w-[calc(100%-1.5rem)] max-h-[68vh] flex flex-col rounded-xl bg-[#141418] border border-white/15 shadow-2xl overflow-hidden anim-strike-enter">
            <div className="p-3 border-b border-white/[0.08] bg-[#101014] space-y-2.5 shrink-0">
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    autoFocus
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={`Search ${targetType === 'dm' && dmPartner ? `@${dmPartner.username}` : `#${channel?.name || 'channel'}`}...`}
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#09090B] border border-white/10 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-[#FF6A00]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setShowSearchPanel(false)}
                  className="p-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
                  title="Close search"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                {(['all', 'image', 'file', 'link', 'pinned'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setSearchFilter(f)}
                    className={`px-2 py-0.5 rounded text-[11px] font-medium capitalize shrink-0 cursor-pointer transition-colors ${
                      searchFilter === f
                        ? 'bg-[#FF6A00] text-white'
                        : 'bg-white/[0.06] text-zinc-400 hover:text-white'
                    }`}
                  >
                    {f === 'all' ? 'All' : f === 'image' ? 'Images' : f === 'file' ? 'Files' : f === 'link' ? 'Links' : 'Pinned'}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
              {searchResults.length === 0 ? (
                <div className="py-8 text-center text-xs text-zinc-500">
                  No matching messages found.
                </div>
              ) : (
                searchResults.map((res) => {
                  const resAuthor = userMap.get(res.authorId);
                  return (
                    <button
                      key={res.id}
                      type="button"
                      onClick={() => {
                        setShowSearchPanel(false);
                        jumpToMessage(res.id);
                      }}
                      className="w-full text-left p-2.5 rounded-lg bg-white/[0.03] hover:bg-[#FF6A00]/15 border border-white/[0.05] hover:border-[#FF6A00]/40 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-semibold text-white truncate">
                          {res.botMeta?.name || resAuthor?.displayName || 'Member'}
                        </span>
                        <span className="font-mono-tabular text-zinc-500 shrink-0">
                          {formatRelativeTime(res.createdAt)}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-300 mt-1 line-clamp-2 break-words">
                        {res.content || (res.imageUrl ? '[Image]' : res.attachment ? `[File: ${res.attachment.name}]` : res.gifId ? '[GIF]' : '')}
                      </p>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* Pinned Messages Popover */}
        {showPinsPanel && (
          <div className="absolute top-14 right-3 sm:right-5 z-40 w-[23rem] max-w-[calc(100%-1.5rem)] max-h-[65vh] flex flex-col rounded-xl bg-[#141418] border border-white/15 shadow-2xl overflow-hidden anim-strike-enter">
            <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between gap-2 shrink-0 bg-[#101014]">
              <div className="flex items-center gap-2">
                <Pin className="w-4 h-4 text-[#FF6A00]" />
                <span className="font-display font-bold text-sm text-white">Pinned Messages</span>
                <span className="text-xs font-mono-tabular text-zinc-500">
                  ({pinnedMessages.length})
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowPinsPanel(false)}
                className="p-1 rounded-md text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
                title="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
              {pinnedMessages.length === 0 ? (
                <div className="py-10 text-center px-4">
                  <Pin className="w-7 h-7 text-zinc-600 mx-auto mb-2" />
                  <div className="text-sm font-semibold text-zinc-300">No pinned messages yet</div>
                  <p className="text-xs text-zinc-500 mt-1">
                    Hover over any message and click the pin icon to highlight it here.
                  </p>
                </div>
              ) : (
                pinnedMessages.map((pm) => {
                  const pAuthor = userMap.get(pm.authorId);
                  return (
                    <div
                      key={pm.id}
                      className="p-3 rounded-lg bg-[#0C0C0F] border border-white/[0.08] space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {pAuthor ? (
                            <StrikeAvatar user={pAuthor} shopItems={shopItems} size="xs" />
                          ) : (
                            <div className="w-6 h-6 rounded-full bg-zinc-700 shrink-0" />
                          )}
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-white truncate">
                              {pm.botMeta?.name || pAuthor?.displayName || 'StrikeChat User'}
                            </div>
                            <div className="text-[10px] font-mono-tabular text-zinc-500">
                              {formatRelativeTime(pm.createdAt)}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => jumpToMessage(pm.id)}
                            className="px-2 py-0.5 rounded bg-white/[0.08] hover:bg-[#FF6A00] text-[10px] font-semibold text-zinc-200 hover:text-white transition-colors cursor-pointer"
                          >
                            Jump
                          </button>
                          {onTogglePinMessage && (
                            <button
                              type="button"
                              onClick={() => void onTogglePinMessage(pm.id)}
                              className="p-1 rounded hover:bg-white/10 text-zinc-400 hover:text-white cursor-pointer"
                              title="Unpin message"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                      {pm.content && (
                        <p className="text-xs text-zinc-200 leading-relaxed whitespace-pre-wrap break-words line-clamp-4">
                          {renderRichContent(pm.content)}
                        </p>
                      )}
                      {pm.imageUrl && (
                        <img
                          src={pm.imageUrl}
                          alt="Pinned attachment"
                          className="max-h-28 rounded-md border border-white/10 object-cover"
                        />
                      )}
                      {pm.gifId && !pm.imageUrl && (
                        <div className="text-[11px] text-[#FF8A33] font-medium">GIF attachment</div>
                      )}
                      {pm.attachment && (
                        <div className="text-[11px] text-zinc-400 truncate">
                          📎 {pm.attachment.name}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* Incoming DM Call Inline Bar */}
        {targetType === 'dm' &&
          dmThread &&
          incomingCall &&
          incomingCall.threadId === dmThread.id &&
          !activeCall &&
          onAcceptIncomingCall &&
          onDeclineIncomingCall && (
            <DmIncomingCallBar
              incoming={incomingCall}
              onAccept={onAcceptIncomingCall}
              onDecline={onDeclineIncomingCall}
            />
          )}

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

        {/* Forum Channel View OR Standard Message Timeline */}
        {isForumChannel ? (
          <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.07]">
              <div>
                <h2 className="font-display text-2xl font-bold text-white flex items-center gap-2">
                  <ChannelIcon channel={channel!} active size="lg" />
                  <span>{channel?.name}</span>
                </h2>
                <p className="text-xs text-zinc-400 mt-1">
                  {channel?.topic || 'Browse community posts, ask questions, and join threaded discussions.'}
                </p>
              </div>
              {canSend && (
                <button
                  type="button"
                  onClick={() => setShowNewForumPost((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] text-xs font-semibold text-white cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Post</span>
                </button>
              )}
            </div>

            {showNewForumPost && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const title = forumPostTitle.trim();
                  const body = forumPostBody.trim();
                  if (!title || !body || creatingForumPost) return;
                  setCreatingForumPost(true);
                  try {
                    await onSendMessage(body, null, null, null, null, {
                      threadTitle: title,
                      threadTag: forumPostTag,
                    });
                    setForumPostTitle('');
                    setForumPostBody('');
                    setShowNewForumPost(false);
                  } finally {
                    setCreatingForumPost(false);
                  }
                }}
                className="p-4 rounded-xl bg-[#13131A] border border-[#FF6A00]/40 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white">Create Forum Post</span>
                  <button
                    type="button"
                    onClick={() => setShowNewForumPost(false)}
                    className="p-1 text-zinc-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <input
                  type="text"
                  value={forumPostTitle}
                  onChange={(e) => setForumPostTitle(e.target.value)}
                  maxLength={110}
                  placeholder="Post title..."
                  className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-white/10 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-[#FF6A00]"
                />
                <div className="flex flex-wrap gap-1.5">
                  {FORUM_TAGS.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setForumPostTag(tag)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                        forumPostTag === tag
                          ? 'bg-[#FF6A00] text-white'
                          : 'bg-white/[0.06] text-zinc-400 hover:text-white'
                      }`}
                    >
                      {tag}
                    </button>
                  ))}
                </div>
                <textarea
                  value={forumPostBody}
                  onChange={(e) => setForumPostBody(e.target.value)}
                  rows={3}
                  maxLength={3500}
                  placeholder="Write your post..."
                  className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-white/10 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-[#FF6A00] resize-none"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowNewForumPost(false)}
                    className="px-3 py-1.5 rounded-lg bg-white/[0.07] text-xs font-semibold text-zinc-300 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!forumPostTitle.trim() || !forumPostBody.trim() || creatingForumPost}
                    className="px-4 py-1.5 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] disabled:opacity-40 text-xs font-semibold text-white cursor-pointer"
                  >
                    {creatingForumPost ? 'Posting...' : 'Publish Post'}
                  </button>
                </div>
              </form>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[180px] max-w-xs">
                <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={forumSearch}
                  onChange={(e) => setForumSearch(e.target.value)}
                  placeholder="Search posts..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#14141A] border border-white/10 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-[#FF6A00]"
                />
              </div>
              {['All', ...FORUM_TAGS].map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setForumTagFilter(tag)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer ${
                    forumTagFilter === tag
                      ? 'bg-[#FF6A00]/20 text-[#FF9D52] border border-[#FF6A00]/40'
                      : 'bg-white/[0.04] text-zinc-400 hover:text-white border border-transparent'
                  }`}
                >
                  {tag}
                </button>
              ))}
            </div>

            {filteredForumPosts.length === 0 ? (
              <div className="py-12 text-center border border-dashed border-white/10 rounded-xl text-sm text-zinc-500">
                No posts yet. Click &ldquo;New Post&rdquo; to start a topic!
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredForumPosts.map((post) => {
                  const author = userMap.get(post.authorId);
                  const replyCount = (threadRepliesByParent.get(post.id) || []).length;
                  const isActive = activeThreadParentId === post.id;
                  return (
                    <button
                      key={post.id}
                      type="button"
                      onClick={() => setActiveThreadParentId(post.id)}
                      className={`text-left p-4 rounded-xl border transition-all cursor-pointer flex flex-col gap-2 ${
                        isActive
                          ? 'bg-[#FF6A00]/10 border-[#FF6A00]/60'
                          : 'bg-[#111116] border-white/[0.08] hover:border-white/20 hover:bg-[#15151C]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-display font-bold text-sm text-white line-clamp-2">
                          {post.threadTitle || post.content.slice(0, 60)}
                        </h3>
                        <span className="px-2 py-0.5 rounded bg-white/[0.07] text-[#FF9D52] text-[10px] font-semibold shrink-0">
                          {post.threadTag || 'Discussion'}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-400 line-clamp-2">{post.content}</p>
                      <div className="mt-auto pt-2 flex items-center justify-between text-[11px] text-zinc-500">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {author && <StrikeAvatar user={author} shopItems={shopItems} size="xs" />}
                          <span className="truncate text-zinc-300">{author?.displayName || 'Member'}</span>
                          <span>· {formatRelativeTime(post.createdAt)}</span>
                        </div>
                        <span className="inline-flex items-center gap-1 text-[#FF9D52] font-mono-tabular shrink-0">
                          <MessageSquare className="w-3 h-3" />
                          {replyCount}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-4">
          {/* Conversation Intro */}
          <div className="pb-5 mb-2 border-b border-white/[0.06]">
            {targetType === 'channel' && channel ? (
              <div>
                <div className="w-12 h-12 rounded-2xl bg-[#FF6A00]/15 text-[#FF6A00] flex items-center justify-center mb-3">
                  <ChannelIcon channel={channel} active size="lg" />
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
          ) : topLevelMessages.length === 0 ? (
            <div className="py-10 text-sm text-zinc-500">
              No messages yet. Say hi or drop a StrikeChat GIF below.
            </div>
          ) : (
            topLevelMessages.map((msg) => {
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
              const isBlockedMsg =
                blockedUserIds.includes(msg.authorId) && !revealedBlockedIds.has(msg.id);
              if (isBlockedMsg) {
                return (
                  <div
                    id={`msg-${msg.id}`}
                    key={msg.id}
                    className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-white/[0.025] border border-white/[0.06] text-xs text-zinc-500"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Ban className="w-3.5 h-3.5 text-zinc-500" />
                      <span>1 blocked message from {author.displayName}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setRevealedBlockedIds((prev) => {
                          const next = new Set(prev);
                          next.add(msg.id);
                          return next;
                        })
                      }
                      className="text-zinc-300 hover:text-white underline cursor-pointer shrink-0"
                    >
                      Show
                    </button>
                  </div>
                );
              }
              const canManage = msg.authorId === currentUser.id || currentUser.isOwner;
              const isEditing = editingId === msg.id;

              const botMeta = msg.botMeta;
              const mentionsMe = msg.authorId !== currentUser.id && isMessageMentioningMe(msg.content);
              const isHighlighted = highlightedMsgId === msg.id;
              const threadRepliesCount = (threadRepliesByParent.get(msg.id) || []).length;
              const pinnerName = msg.pinnedBy
                ? userMap.get(msg.pinnedBy)?.displayName || 'a member'
                : null;
              return (
                <div
                  id={`msg-${msg.id}`}
                  key={msg.id}
                  className={`group relative flex flex-col px-2 py-1.5 -mx-2 rounded-lg transition-all anim-strike-enter ${
                    isHighlighted
                      ? 'bg-[#FF6A00]/20 ring-1 ring-[#FF6A00]/70'
                      : mentionsMe
                      ? 'bg-[#FF6A00]/[0.09] border-l-2 border-[#FF6A00] hover:bg-[#FF6A00]/[0.14]'
                      : msg.pinned
                      ? 'bg-amber-500/[0.05] border-l-2 border-amber-400/70 hover:bg-amber-500/[0.08]'
                      : 'hover:bg-white/[0.025]'
                  }`}
                >
                  {msg.pinned && (
                    <div className="flex items-center gap-1.5 text-[10px] font-semibold text-amber-300/90 pl-[54px] mb-1">
                      <Pin className="w-3 h-3" />
                      <span>Pinned{pinnerName ? ` by ${pinnerName}` : ''}</span>
                    </div>
                  )}
                  {msg.replyTo && (
                    <button
                      type="button"
                      onClick={() => jumpToMessage(msg.replyTo!.id)}
                      className="flex items-center gap-2 pl-[26px] mb-1 text-left group/reply cursor-pointer max-w-full"
                    >
                      <span className="w-6 h-3 border-l-2 border-t-2 border-zinc-600/80 rounded-tl-md shrink-0 -mb-1" />
                      <CornerUpLeft className="w-3 h-3 text-zinc-500 shrink-0" />
                      <span className="text-[11px] font-semibold text-[#FF9D52] shrink-0 group-hover/reply:underline">
                        @{msg.replyTo.authorName}
                      </span>
                      <span className="text-[11px] text-zinc-400 truncate group-hover/reply:text-zinc-200">
                        {msg.replyTo.content || 'Attachment'}
                      </span>
                    </button>
                  )}
                  <div className="flex items-start gap-3.5 w-full min-w-0">
                    {botMeta ? (
                      <button
                        type="button"
                        onClick={() => onOpenBotProfile?.(botMeta.botId)}
                        title={`View ${botMeta.name} profile & dashboard link`}
                        style={{ backgroundColor: botMeta.color }}
                        className="w-10 h-10 rounded-full flex items-center justify-center font-display font-bold text-white text-sm shrink-0 shadow-md hover:ring-2 hover:ring-[#FF6A00] transition-all cursor-pointer"
                      >
                        {botMeta.name.charAt(0)}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setProfileCardUser(author)}
                        className="rounded-full cursor-pointer shrink-0 focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
                        title={`View ${author.displayName}'s profile`}
                      >
                        <StrikeAvatar user={author} shopItems={shopItems} size="md" />
                      </button>
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                      {botMeta ? (
                        <>
                          <button
                            type="button"
                            onClick={() => onOpenBotProfile?.(botMeta.botId)}
                            title={`Open ${botMeta.name} profile & dashboard link`}
                            className="font-display font-bold text-sm text-white hover:underline cursor-pointer"
                          >
                            {botMeta.name}
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenBotProfile?.(botMeta.botId)}
                            className="px-1.5 py-0.5 rounded bg-[#FF6A00] hover:bg-[#e55f00] text-[9px] font-bold uppercase tracking-wider text-white leading-none cursor-pointer"
                          >
                            APP
                          </button>
                          {botMeta.command && (
                            <span className="text-[10px] font-mono-tabular px-1.5 py-0.5 rounded bg-white/[0.07] text-[#FF9D52]">
                              {botMeta.command}
                            </span>
                          )}
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setProfileCardUser(author)}
                          className="hover:underline cursor-pointer text-left"
                        >
                          <StrikeName user={author} shopItems={shopItems} />
                        </button>
                      )}
                      <span className="text-[11px] font-mono-tabular text-zinc-500">
                        {formatRelativeTime(msg.createdAt)}
                        {msg.editedAt ? ' · edited' : ''}
                      </span>
                    </div>

                    {isEditing ? (
                      <div className="mt-1.5 space-y-2 max-w-2xl">
                        <textarea
                          ref={editTextareaRef}
                          value={editingContent}
                          onChange={(e) => setEditingContent(e.target.value)}
                          rows={Math.min(10, Math.max(2, editingContent.split('\n').length))}
                          onKeyDown={async (e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                              e.preventDefault();
                              if (editingContent.trim()) {
                                await onEditMessage(msg.id, editingContent.trim());
                              }
                              setEditingId(null);
                            } else if (e.key === 'Escape') {
                              e.preventDefault();
                              setEditingId(null);
                            }
                          }}
                          autoFocus
                          className="w-full px-3 py-2 rounded-lg bg-[#16161B] border border-[#FF6A00] text-[14px] leading-relaxed text-white whitespace-pre-wrap break-words resize-y min-h-[64px] max-h-80 focus:outline-none"
                        />
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <button
                            type="button"
                            onClick={async () => {
                              if (editingContent.trim()) {
                                await onEditMessage(msg.id, editingContent.trim());
                              }
                              setEditingId(null);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#FF6A00] hover:bg-[#e55f00] text-white font-medium cursor-pointer"
                          >
                            <Check className="w-3 h-3" />
                            <span>Save</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white/10 hover:bg-white/15 text-zinc-300 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                            <span>Cancel</span>
                          </button>
                          <span className="text-[11px] text-zinc-500 ml-1">
                            Shift+Enter for new line · Enter to save · Esc to cancel
                          </span>
                        </div>
                      </div>
                    ) : (
                      <>
                        {msg.content && (
                          <p className="text-[14px] text-zinc-200 leading-relaxed whitespace-pre-wrap break-words mt-0.5">
                            {renderRichContent(msg.content)}
                          </p>
                        )}
                        {msg.gifId && (
                          <div className="mt-2">
                            <StrikeGifCard gifId={msg.gifId} />
                          </div>
                        )}
                        {msg.imageUrl && (
                          <button
                            type="button"
                            onClick={() => setLightboxImage({ url: msg.imageUrl!, name: 'image' })}
                            className="mt-2 block max-w-md rounded-xl overflow-hidden border border-white/10 bg-black hover:border-[#FF6A00]/60 transition-colors cursor-zoom-in"
                            title="Click to enlarge"
                          >
                            <img
                              src={msg.imageUrl}
                              alt="Shared image"
                              className="w-full max-h-80 object-contain"
                            />
                          </button>
                        )}
                        {msg.attachment && (
                          <div className="mt-2 max-w-md rounded-xl border border-white/10 bg-[#14141A] overflow-hidden">
                            {msg.attachment.mimeType.startsWith('audio/') && (
                              <div className="px-3 pt-3">
                                <audio controls src={msg.attachment.dataUrl} className="w-full h-9" />
                              </div>
                            )}
                            {msg.attachment.mimeType.startsWith('video/') && (
                              <video
                                controls
                                src={msg.attachment.dataUrl}
                                className="w-full max-h-64 bg-black"
                              />
                            )}
                            <div className="flex items-center gap-3 px-3 py-2.5">
                              <div className="w-9 h-9 rounded-lg bg-[#FF6A00]/15 text-[#FF8A33] flex items-center justify-center shrink-0">
                                {msg.attachment.mimeType.startsWith('audio/') ? (
                                  <Music className="w-4 h-4" />
                                ) : msg.attachment.mimeType.startsWith('video/') ? (
                                  <Film className="w-4 h-4" />
                                ) : msg.attachment.mimeType.includes('pdf') ||
                                  msg.attachment.mimeType.startsWith('text/') ? (
                                  <FileText className="w-4 h-4" />
                                ) : (
                                  <FileIcon className="w-4 h-4" />
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-semibold text-white truncate">
                                  {msg.attachment.name}
                                </div>
                                <div className="text-[11px] font-mono-tabular text-zinc-500">
                                  {formatFileSize(msg.attachment.size)}
                                </div>
                              </div>
                              <a
                                href={msg.attachment.dataUrl}
                                download={msg.attachment.name}
                                className="p-2 rounded-lg bg-white/[0.06] hover:bg-[#FF6A00] text-zinc-300 hover:text-white transition-colors shrink-0"
                                title={`Download ${msg.attachment.name}`}
                              >
                                <Download className="w-4 h-4" />
                              </a>
                            </div>
                          </div>
                        )}
                        {botMeta?.embed && (
                          <div
                            style={{ borderLeftColor: botMeta.embed.color || botMeta.color || '#FF6A00' }}
                            className="mt-2 max-w-xl rounded-lg bg-[#121218] border border-white/[0.08] border-l-4 p-3.5 space-y-2 shadow-sm"
                          >
                            {botMeta.embed.title && (
                              <div className="text-sm font-display font-bold text-white leading-snug">
                                {botMeta.embed.title}
                              </div>
                            )}
                            {botMeta.embed.description && (
                              <div className="text-[13px] text-zinc-200 whitespace-pre-wrap leading-relaxed">
                                {renderRichContent(botMeta.embed.description)}
                              </div>
                            )}
                            {botMeta.embed.fields && botMeta.embed.fields.length > 0 && (
                              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-1">
                                {botMeta.embed.fields.map((f, idx) => (
                                  <div key={`${f.name}_${idx}`} className={f.inline === false ? 'col-span-2 sm:col-span-3' : ''}>
                                    <div className="text-[11px] font-bold text-zinc-200">{f.name}</div>
                                    <div className="text-[11px] text-zinc-400 break-words">{f.value}</div>
                                  </div>
                                ))}
                              </div>
                            )}
                            {botMeta.embed.imageUrl && (
                              <img
                                src={botMeta.embed.imageUrl}
                                alt=""
                                className="rounded-lg max-h-60 object-contain border border-white/10"
                              />
                            )}
                            {botMeta.embed.footer && (
                              <div className="pt-1.5 border-t border-white/[0.06] flex items-center justify-between gap-2 text-[10px] text-zinc-500">
                                <span>{botMeta.embed.footer}</span>
                                {onOpenBotProfile && (
                                  <button
                                    type="button"
                                    onClick={() => onOpenBotProfile(botMeta.botId)}
                                    className="text-[#FF9D52] hover:text-white font-semibold cursor-pointer shrink-0"
                                  >
                                    Dashboard ↗
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                        {/* Interactive Discord-style Bot Panel Buttons */}
                        {botMeta?.panel?.kind === 'ticket' && onRunSlashCommand && (
                          <div className="mt-2 flex flex-wrap gap-2">
                            {(botMeta.panel.ticketOptions && botMeta.panel.ticketOptions.length > 0
                              ? botMeta.panel.ticketOptions
                              : [{ id: 'default', emoji: '🎫', label: 'Open Support Ticket', description: '' }]
                            ).map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => void onRunSlashCommand(`/ticket ${opt.label}`)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0EA5E9] hover:bg-[#0284C7] text-xs font-semibold text-white cursor-pointer transition-colors"
                              >
                                <span>{opt.emoji}</span>
                                <span>{opt.label}</span>
                              </button>
                            ))}
                          </div>
                        )}
                        {botMeta?.panel?.kind === 'reaction_roles' && botMeta.panel.reactionRoles && (
                          <div className="mt-2 flex flex-wrap gap-2">
                            {botMeta.panel.reactionRoles.map((role) => {
                              const reaction = msg.reactions.find((r) => r.emoji === role.emoji);
                              const count = reaction?.userIds.length || 0;
                              const active = Boolean(reaction?.userIds.includes(currentUser.id));
                              return (
                                <button
                                  key={role.id}
                                  type="button"
                                  onClick={() => void onToggleReaction(msg.id, role.emoji)}
                                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                                    active
                                      ? 'bg-[#FF6A00]/20 border-[#FF6A00] text-white'
                                      : 'bg-[#181820] border-white/10 text-zinc-200 hover:border-white/25'
                                  }`}
                                >
                                  <span>{role.emoji}</span>
                                  <span>{role.label}</span>
                                  <span className="font-mono-tabular text-[11px] opacity-80">{count}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                        {botMeta?.panel?.kind === 'verify' && (() => {
                          const rx = msg.reactions.find((r) => r.emoji === '✅');
                          const count = rx?.userIds.length || 0;
                          const verified = Boolean(rx?.userIds.includes(currentUser.id));
                          return (
                            <div className="mt-2 flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => void onToggleReaction(msg.id, '✅')}
                                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                                  verified
                                    ? 'bg-emerald-600/30 border border-emerald-500 text-emerald-200'
                                    : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                                }`}
                              >
                                <span>{verified ? '✅ Verified' : botMeta.panel?.buttonLabel || '✅ Verify Me'}</span>
                                <span className="font-mono-tabular opacity-85">({count})</span>
                              </button>
                            </div>
                          );
                        })()}
                        {botMeta?.panel?.kind === 'poll' && (() => {
                          const yesCount = msg.reactions.find((r) => r.emoji === '👍')?.userIds.length || 0;
                          const noCount = msg.reactions.find((r) => r.emoji === '👎')?.userIds.length || 0;
                          const total = Math.max(1, yesCount + noCount);
                          const yesPct = yesCount + noCount > 0 ? Math.round((yesCount / total) * 100) : 0;
                          const noPct = yesCount + noCount > 0 ? Math.round((noCount / total) * 100) : 0;
                          const votedYes = Boolean(msg.reactions.find((r) => r.emoji === '👍')?.userIds.includes(currentUser.id));
                          const votedNo = Boolean(msg.reactions.find((r) => r.emoji === '👎')?.userIds.includes(currentUser.id));
                          return (
                            <div className="mt-2 max-w-md space-y-2">
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => void onToggleReaction(msg.id, '👍')}
                                  className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold border cursor-pointer flex items-center justify-between ${
                                    votedYes ? 'bg-emerald-500/20 border-emerald-500 text-white' : 'bg-[#181820] border-white/10 text-zinc-200 hover:border-white/25'
                                  }`}
                                >
                                  <span>👍 Yes</span>
                                  <span className="font-mono-tabular">{yesCount} ({yesPct}%)</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void onToggleReaction(msg.id, '👎')}
                                  className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold border cursor-pointer flex items-center justify-between ${
                                    votedNo ? 'bg-red-500/20 border-red-500 text-white' : 'bg-[#181820] border-white/10 text-zinc-200 hover:border-white/25'
                                  }`}
                                >
                                  <span>👎 No</span>
                                  <span className="font-mono-tabular">{noCount} ({noPct}%)</span>
                                </button>
                              </div>
                              <div className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden flex">
                                <div className="bg-emerald-500 h-full transition-all" style={{ width: `${yesPct}%` }} />
                                <div className="bg-red-500 h-full transition-all" style={{ width: `${noPct}%` }} />
                              </div>
                            </div>
                          );
                        })()}
                        {botMeta?.panel?.kind === 'giveaway' && (() => {
                          const rx = msg.reactions.find((r) => r.emoji === '🎉');
                          const count = rx?.userIds.length || 0;
                          const entered = Boolean(rx?.userIds.includes(currentUser.id));
                          const canDraw = Boolean(server && (server.ownerId === currentUser.id || currentUser.isOwner));
                          return (
                            <div className="mt-2 flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => void onToggleReaction(msg.id, '🎉')}
                                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                                  entered
                                    ? 'bg-[#FF6A00]/25 border border-[#FF6A00] text-white'
                                    : 'bg-[#EF4444] hover:bg-[#DC2626] text-white'
                                }`}
                              >
                                <span>{entered ? '🎉 Entered!' : '🎉 Enter Giveaway'}</span>
                                <span className="font-mono-tabular opacity-90">({count})</span>
                              </button>
                              {canDraw && onDrawGiveawayWinner && (
                                <button
                                  type="button"
                                  onClick={() => onDrawGiveawayWinner(msg)}
                                  className="px-3 py-2 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-xs font-semibold text-zinc-200 cursor-pointer"
                                >
                                  Draw Winner
                                </button>
                              )}
                            </div>
                          );
                        })()}
                        {botMeta?.panel?.kind === 'music' && onRunSlashCommand && (
                          <div className="mt-2 flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => void onRunSlashCommand('/queue')}
                              className="px-3 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-xs font-semibold text-zinc-200 cursor-pointer"
                            >
                              📜 Queue
                            </button>
                            <button
                              type="button"
                              onClick={() => void onRunSlashCommand('/skip')}
                              className="px-3 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-xs font-semibold text-zinc-200 cursor-pointer"
                            >
                              ⏭️ Skip
                            </button>
                          </div>
                        )}
                        {botMeta?.panel?.kind === 'custom_embed' && botMeta.panel.buttonLabel && onOpenBotProfile && (
                          <div className="mt-2">
                            <button
                              type="button"
                              onClick={() => onOpenBotProfile(botMeta.botId)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] text-xs font-semibold text-white cursor-pointer"
                            >
                              <span>{botMeta.panel.buttonLabel}</span>
                            </button>
                          </div>
                        )}
                        {botMeta && !botMeta.panel && botMeta.botId === 'bot_tickettool' && botMeta.command === 'auto-panel' && onRunSlashCommand && (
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
                        {botMeta && !botMeta.panel && botMeta.botId === 'bot_giveawaybot' && (botMeta.command === 'auto-panel' || botMeta.command === 'auto-giveaway') && onOpenGiveaways && (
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
                          <div className="absolute right-0 top-full mt-1 p-1.5 rounded-lg bg-[#18181E] border border-white/15 shadow-xl z-30">
                            <div className="flex items-center gap-1">
                              {QUICK_REACTIONS.map((emoji) => (
                                <button
                                  key={emoji}
                                  type="button"
                                  onClick={() => {
                                    onToggleReaction(msg.id, emoji);
                                    setReactMenuId(null);
                                    setReactFullPickerId(null);
                                  }}
                                  className="w-7 h-7 flex items-center justify-center rounded hover:bg-white/10 text-sm cursor-pointer"
                                >
                                  {emoji}
                                </button>
                              ))}
                              <button
                                type="button"
                                title="More emojis"
                                onClick={() =>
                                  setReactFullPickerId((prev) => (prev === msg.id ? null : msg.id))
                                }
                                className="w-7 h-7 flex items-center justify-center rounded hover:bg-white/10 text-xs font-bold text-zinc-300 cursor-pointer"
                              >
                                +
                              </button>
                            </div>
                            {reactFullPickerId === msg.id && (
                              <div className="mt-2 pt-2 border-t border-white/10">
                                <EmojiPicker
                                  compact
                                  serverEmojis={server?.customEmojis || []}
                                  onSelect={(emoji) => {
                                    onToggleReaction(msg.id, emoji);
                                    setReactMenuId(null);
                                    setReactFullPickerId(null);
                                  }}
                                />
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setReplyingTo({
                            id: msg.id,
                            authorId: msg.authorId,
                            authorName: botMeta?.name || author.displayName,
                            content: (
                              msg.content ||
                              (msg.imageUrl ? 'Image' : msg.attachment ? msg.attachment.name : msg.gifId ? 'GIF' : '')
                            ).slice(0, 180),
                          });
                          textareaRef.current?.focus();
                        }}
                        className="p-1.5 rounded hover:bg-white/10 text-zinc-400 hover:text-white cursor-pointer"
                        title="Reply"
                      >
                        <CornerUpLeft className="w-3.5 h-3.5" />
                      </button>
                      {msg.content && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(msg.content);
                              setCopiedMsgId(msg.id);
                              window.setTimeout(() => setCopiedMsgId((p) => (p === msg.id ? null : p)), 1400);
                            } catch {
                              // ignore clipboard denial
                            }
                          }}
                          className="p-1.5 rounded hover:bg-white/10 text-zinc-400 hover:text-white cursor-pointer"
                          title="Copy text"
                        >
                          {copiedMsgId === msg.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                      {onTogglePinMessage && (
                        <button
                          type="button"
                          onClick={() => void onTogglePinMessage(msg.id)}
                          className={`p-1.5 rounded hover:bg-white/10 cursor-pointer ${
                            msg.pinned ? 'text-amber-300 hover:text-white' : 'text-zinc-400 hover:text-white'
                          }`}
                          title={msg.pinned ? 'Unpin message' : 'Pin message'}
                        >
                          {msg.pinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
                        </button>
                      )}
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
                      <button
                        type="button"
                        onClick={() => setActiveThreadParentId(msg.id)}
                        className="p-1.5 rounded hover:bg-white/10 text-zinc-400 hover:text-white cursor-pointer"
                        title="Open thread"
                      >
                        <MessageSquarePlus className="w-3.5 h-3.5" />
                      </button>
                      {onOpenReport && msg.authorId !== currentUser.id && (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenReport({
                              targetUserId: msg.authorId,
                              targetUserName: botMeta?.name || author.displayName,
                              messageId: msg.id,
                              messageExcerpt: msg.content.slice(0, 300),
                              serverId: server?.id || null,
                              channelId: channel?.id || dmThread?.id || null,
                            })
                          }
                          className="p-1.5 rounded hover:bg-red-500/20 text-zinc-400 hover:text-red-400 cursor-pointer"
                          title="Report message"
                        >
                          <Flag className="w-3.5 h-3.5" />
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
                  {threadRepliesCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setActiveThreadParentId(msg.id)}
                      className="mt-1.5 ml-[52px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#16161E] hover:bg-[#FF6A00]/15 border border-white/[0.08] hover:border-[#FF6A00]/40 text-[11px] font-semibold text-[#FF9D52] w-fit cursor-pointer transition-colors"
                    >
                      <MessageSquare className="w-3 h-3" />
                      <span>
                        {threadRepliesCount} {threadRepliesCount === 1 ? 'reply' : 'replies'} · Open thread
                      </span>
                    </button>
                  )}
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>
        )}

        {/* Composer (hidden on Forum board where New Post button is used) */}
        {!isForumChannel && (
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
                  <EmojiPicker
                    serverEmojis={server?.customEmojis || []}
                    onSelect={insertEmoji}
                  />
                </div>
              ) : (
                <div className="p-3 space-y-2.5">
                  <div className="flex items-center gap-1">
                    {(
                      [
                        { id: 'web', label: 'All GIFs' },
                        { id: 'saved', label: `Saved (${savedGifs.length})` },
                        { id: 'strike', label: 'Strike Pack' },
                      ] as const
                    ).map((sub) => (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => setGifSubTab(sub.id)}
                        className={`px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer ${
                          gifSubTab === sub.id ? 'bg-white/15 text-white' : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        {sub.label}
                      </button>
                    ))}
                    {gifProvider && (
                      <span className="ml-auto text-[10px] text-zinc-500 font-mono-tabular">
                        {gifProvider}
                      </span>
                    )}
                  </div>

                  {gifSubTab === 'web' && (
                    <div className="space-y-2">
                      <input
                        type="text"
                        value={gifSearch}
                        onChange={(e) => setGifSearch(e.target.value)}
                        placeholder="Search any GIF (anime, cat, meme, hype)..."
                        className="w-full px-3 py-1.5 rounded-md bg-[#09090B] border border-white/10 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-[#FF6A00]"
                      />
                      {gifLoading ? (
                        <div className="py-6 text-center text-xs text-zinc-500">Searching GIFs...</div>
                      ) : webGifs.length > 0 ? (
                        <div className="grid grid-cols-2 gap-1.5 max-h-48 overflow-y-auto pr-0.5">
                          {webGifs.map((g) => (
                            <div key={g.id} className="group relative rounded-lg overflow-hidden bg-[#09090B]">
                              <button
                                type="button"
                                onClick={() => handleSendGifUrl(g.url)}
                                className="w-full h-24 block cursor-pointer"
                                title={g.title}
                              >
                                <img
                                  src={g.previewUrl || g.url}
                                  alt={g.title}
                                  className="w-full h-full object-cover"
                                  loading="lazy"
                                />
                              </button>
                              <button
                                type="button"
                                onClick={() => setSavedGifs(saveCustomGif(g.title, g.url))}
                                className="opacity-0 group-hover:opacity-100 absolute top-1 right-1 px-1.5 py-0.5 rounded bg-black/75 text-[10px] text-white cursor-pointer"
                                title="Save to favorites"
                              >
                                Save
                              </button>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="p-2.5 rounded-lg bg-[#09090B] border border-white/[0.08] space-y-2">
                          <div className="text-[11px] text-zinc-400 leading-relaxed">
                            Paste any GIF URL from Tenor, GIPHY, Imgur, or Discord — or upload a GIF — to send and save it.
                          </div>
                          <div className="flex gap-1.5">
                            <input
                              type="text"
                              value={customGifUrl}
                              onChange={(e) => setCustomGifUrl(e.target.value)}
                              placeholder="https://... .gif"
                              className="flex-1 min-w-0 px-2.5 py-1.5 rounded bg-[#141418] border border-white/10 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-[#FF6A00]"
                            />
                            <label className="px-2.5 py-1.5 rounded bg-white/[0.08] hover:bg-white/15 text-[11px] font-medium text-zinc-200 cursor-pointer shrink-0">
                              File
                              <input type="file" accept="image/gif,image/webp" className="hidden" onChange={handleUploadGifFile} />
                            </label>
                          </div>
                          {customGifUrl && (
                            <div className="space-y-1.5">
                              <img
                                src={customGifUrl}
                                alt="Preview"
                                className="w-full max-h-28 object-contain rounded bg-black"
                              />
                              <div className="flex gap-1.5">
                                <input
                                  type="text"
                                  value={customGifLabel}
                                  onChange={(e) => setCustomGifLabel(e.target.value)}
                                  placeholder="Label (optional)"
                                  className="flex-1 min-w-0 px-2 py-1 rounded bg-[#141418] border border-white/10 text-[11px] text-white"
                                />
                                <button
                                  type="button"
                                  onClick={() => setSavedGifs(saveCustomGif(customGifLabel, customGifUrl))}
                                  className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 text-[11px] font-medium text-white cursor-pointer"
                                >
                                  Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleSendGifUrl(customGifUrl)}
                                  className="px-3 py-1 rounded bg-[#FF6A00] hover:bg-[#e55f00] text-[11px] font-semibold text-white cursor-pointer"
                                >
                                  Send
                                </button>
                              </div>
                            </div>
                          )}
                          <div className="text-[10px] text-zinc-500">
                            Tip: Add <span className="font-mono-tabular">KLIPY_API_KEY</span>, <span className="font-mono-tabular">GIPHY_API_KEY</span>, or <span className="font-mono-tabular">TENOR_API_KEY</span> in secrets to enable live global search.
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {gifSubTab === 'saved' && (
                    <div className="space-y-2">
                      {savedGifs.length === 0 ? (
                        <div className="py-6 text-center text-xs text-zinc-500">
                          No saved GIFs yet. Paste a GIF URL or click Save on any GIF.
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 gap-1.5 max-h-56 overflow-y-auto pr-0.5">
                          {savedGifs.map((g) => (
                            <div key={g.url} className="group relative rounded-lg overflow-hidden bg-[#09090B]">
                              <button
                                type="button"
                                onClick={() => handleSendGifUrl(g.url)}
                                className="w-full h-24 block cursor-pointer"
                                title={g.label}
                              >
                                <img src={g.url} alt={g.label} className="w-full h-full object-cover" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setSavedGifs(removeSavedGif(g.url))}
                                className="opacity-0 group-hover:opacity-100 absolute top-1 right-1 p-1 rounded bg-black/80 text-red-400 cursor-pointer"
                                title="Remove"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {gifSubTab === 'strike' && (
                    <div>
                      <input
                        type="text"
                        value={gifSearch}
                        onChange={(e) => setGifSearch(e.target.value)}
                        placeholder="Filter Strike Pack (gg, clutch, bruh, rip)..."
                        className="w-full px-3 py-1.5 mb-2 rounded-md bg-[#09090B] border border-white/10 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-[#FF6A00]"
                      />
                      <div className="grid grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-0.5">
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
            </div>
          )}

          {/* @mention Autocomplete Popup (Servers & DMs) */}
          {mentionQuery !== null && mentionCandidates.length > 0 && (
            <div className="absolute bottom-full left-4 right-4 sm:left-5 sm:right-auto sm:w-80 mb-2 rounded-xl bg-[#141418] border border-white/15 shadow-2xl overflow-hidden z-30">
              <div className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-500 border-b border-white/[0.06]">
                Mention Someone
              </div>
              <div className="max-h-52 overflow-y-auto py-1">
                {mentionCandidates.map((cand, idx) => (
                  <button
                    key={cand.id}
                    type="button"
                    onClick={() => applyMention(cand.username)}
                    className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-left text-xs cursor-pointer ${
                      idx === mentionIndex ? 'bg-[#FF6A00]/20 text-white' : 'text-zinc-300 hover:bg-white/[0.06]'
                    }`}
                  >
                    <span className="font-semibold text-[#FF9D52] truncate">@{cand.username}</span>
                    <span className="text-[11px] text-zinc-500 truncate">{cand.displayName}</span>
                  </button>
                ))}
              </div>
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

          {/* Pending upload preview & inline error */}
          {uploadError && (
            <div className="mb-2 flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-red-950/70 border border-red-500/35 text-xs text-red-200">
              <span>{uploadError}</span>
              <button
                type="button"
                onClick={() => setUploadError(null)}
                className="p-0.5 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {processingFile && (
            <div className="mb-2 px-3 py-2 rounded-lg bg-[#141418] border border-white/10 text-xs text-zinc-400">
              Preparing attachment...
            </div>
          )}

          {pendingImage && (
            <div className="mb-2 inline-flex items-center gap-3 p-2 pr-3 rounded-xl bg-[#141418] border border-white/10 max-w-full">
              <img
                src={pendingImage.url}
                alt={pendingImage.name}
                className="w-12 h-12 rounded-lg object-cover border border-white/10 shrink-0"
              />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white truncate max-w-[200px]">
                  {pendingImage.name}
                </div>
                <div className="text-[11px] font-mono-tabular text-zinc-500">
                  Ready to send · image
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPendingImage(null)}
                className="p-1 rounded-md text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
                title="Remove image"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {pendingAttachment && (
            <div className="mb-2 inline-flex items-center gap-3 p-2.5 pr-3 rounded-xl bg-[#141418] border border-white/10 max-w-full">
              <div className="w-9 h-9 rounded-lg bg-[#FF6A00]/15 text-[#FF8A33] flex items-center justify-center shrink-0">
                <FileIcon className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white truncate max-w-[220px]">
                  {pendingAttachment.name}
                </div>
                <div className="text-[11px] font-mono-tabular text-zinc-500">
                  {formatFileSize(pendingAttachment.size)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPendingAttachment(null)}
                className="p-1 rounded-md text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
                title="Remove file"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void processDeviceFile(file);
              e.target.value = '';
            }}
          />

          {replyingTo && (
            <div className="mb-1.5 flex items-center justify-between gap-2 px-3 py-1.5 rounded-t-xl rounded-b-md bg-[#18181F] border border-white/10 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <CornerUpLeft className="w-3.5 h-3.5 text-[#FF8A33] shrink-0" />
                <span className="text-zinc-400 shrink-0">Replying to</span>
                <span className="font-semibold text-white truncate">@{replyingTo.authorName}</span>
                {replyingTo.content && (
                  <span className="text-zinc-500 truncate hidden sm:inline">
                    — {replyingTo.content}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setReplyingTo(null)}
                className="p-0.5 rounded text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
                title="Cancel reply"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {targetType === 'dm' && dmPartner && blockedUserIds.includes(dmPartner.id) ? (
            <div className="flex items-center justify-between gap-2.5 px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-200">
              <span className="flex items-center gap-2">
                <Ban className="w-4 h-4 text-red-400 shrink-0" />
                <span>You blocked {dmPartner.displayName}. Unblock to send messages.</span>
              </span>
              {onToggleBlockUser && (
                <button
                  type="button"
                  onClick={() => void onToggleBlockUser(dmPartner.id)}
                  className="px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/20 text-xs font-semibold text-white cursor-pointer shrink-0"
                >
                  Unblock
                </button>
              )}
            </div>
          ) : targetType === 'channel' && !canSend ? (
            <div className="flex items-center gap-2.5 px-4 py-3 rounded-xl bg-[#141418] border border-white/[0.08] text-xs text-zinc-400">
              <Lock className="w-4 h-4 text-[#FF8A33] shrink-0" />
              <span>
                You do not have permission to send messages in{' '}
                <strong className="text-zinc-200">#{channel?.name || 'this channel'}</strong>.
              </span>
            </div>
          ) : (
          <form
            onSubmit={handleSubmit}
            className="flex items-end gap-2 px-3 py-2 rounded-xl bg-[#141418] border border-white/10 focus-within:border-[#FF6A00]/80 transition-colors"
          >
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="p-1.5 rounded-md text-zinc-400 hover:text-[#FF8A33] hover:bg-white/[0.07] transition-colors cursor-pointer shrink-0"
              title="Upload image or any file from your device"
            >
              <Paperclip className="w-4 h-4" />
            </button>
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
              onChange={(e) => {
                setDraft(e.target.value);
                notifyMyTyping(e.target.value);
                updateMentionState(e.target.value, e.target.selectionStart ?? e.target.value.length);
              }}
              onBlur={stopMyTyping}
              onClick={(e) => updateMentionState(draft, e.currentTarget.selectionStart ?? draft.length)}
              onPaste={(e) => {
                const file = Array.from(e.clipboardData?.files || [])[0];
                if (file) {
                  e.preventDefault();
                  void processDeviceFile(file);
                }
              }}
              onKeyDown={(e) => {
                if (mentionQuery !== null && mentionCandidates.length > 0) {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setMentionIndex((i) => (i + 1) % mentionCandidates.length);
                    return;
                  }
                  if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setMentionIndex((i) => (i - 1 + mentionCandidates.length) % mentionCandidates.length);
                    return;
                  }
                  if (e.key === 'Tab' || (e.key === 'Enter' && !e.shiftKey)) {
                    e.preventDefault();
                    applyMention(mentionCandidates[mentionIndex].username);
                    return;
                  }
                  if (e.key === 'Escape') {
                    setMentionQuery(null);
                    return;
                  }
                }
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
              placeholder={
                targetType === 'channel' && channel
                  ? `Message #${channel.name} — type @ to ping`
                  : dmPartner
                  ? `Message @${dmPartner.username} — type @ to ping`
                  : 'Write a message...'
              }
              className="flex-1 bg-transparent py-1.5 text-sm text-white placeholder-zinc-500 focus:outline-none resize-none max-h-40 leading-relaxed"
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
              disabled={(!draft.trim() && !pendingImage && !pendingAttachment) || sending || processingFile}
              className="p-1.5 rounded-md bg-[#FF6A00] hover:bg-[#e55f00] disabled:opacity-40 text-white transition-colors cursor-pointer shrink-0"
              title="Send message"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
          )}
          {/* Fixed-height live typing indicator bar so chat never shifts */}
          <div className="h-5 mt-1 px-1 flex items-center gap-2 text-[11px] text-zinc-400">
            {typingText && (
              <>
                <span className="inline-flex items-center gap-0.5 shrink-0" aria-hidden="true">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#FF8A33] anim-typing-dot" />
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-[#FF8A33] anim-typing-dot"
                    style={{ animationDelay: '0.18s' }}
                  />
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-[#FF8A33] anim-typing-dot"
                    style={{ animationDelay: '0.36s' }}
                  />
                </span>
                <span className="truncate font-medium text-zinc-300">{typingText}</span>
              </>
            )}
          </div>
        </div>
        )}
      </div>

      {/* Discord-style Thread & Forum Discussion Drawer */}
      {activeThreadParent && (
        <ThreadDrawer
          parentMessage={activeThreadParent}
          replies={threadRepliesByParent.get(activeThreadParent.id) || []}
          currentUser={currentUser}
          userMap={userMap}
          shopItems={shopItems}
          isForumPost={isForumChannel}
          canSend={targetType === 'dm' || canSend}
          blockedUserIds={blockedUserIds}
          onClose={() => setActiveThreadParentId(null)}
          onSendReply={async (content) => {
            await onSendMessage(content, null, null, null, null, {
              threadParentId: activeThreadParent.id,
            });
          }}
          onDeleteMessage={onDeleteMessage}
          onReportMessage={
            onOpenReport
              ? (msg, authorName) =>
                  onOpenReport({
                    targetUserId: msg.authorId,
                    targetUserName: authorName,
                    messageId: msg.id,
                    messageExcerpt: msg.content.slice(0, 300),
                    serverId: server?.id || null,
                    channelId: channel?.id || dmThread?.id || null,
                  })
              : undefined
          }
          renderContent={renderRichContent}
        />
      )}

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
              {(() => {
                const partnerEffect = shopItems.find((i) => i.id === dmPartner.equippedEffect);
                return partnerEffect ? (
                  <ProfileEffectOverlay
                    effectKey={partnerEffect.visualKey}
                    imageUrl={partnerEffect.imageUrl}
                  />
                ) : null;
              })()}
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
                  <div className="mt-2">
                    <ProfileBadgeRow user={dmPartner} max={6} size="xs" />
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
                {serverMembers.map((member) => {
                  const nameplateItem = shopItems.find((i) => i.id === member.equippedNameplate && i.imageUrl);
                  return (
                    <button
                      key={member.id}
                      type="button"
                      onClick={() => setProfileCardUser(member)}
                      className="relative overflow-hidden w-full flex items-center gap-2.5 px-2 py-1.5 rounded-lg text-left transition-colors hover:bg-white/[0.06] cursor-pointer"
                    >
                      {nameplateItem?.imageUrl && (
                        <>
                          <img
                            src={nameplateItem.imageUrl}
                            alt=""
                            className="absolute inset-0 w-full h-full object-cover opacity-55 pointer-events-none"
                          />
                          <div className="absolute inset-0 bg-gradient-to-r from-[#0B0B0F]/85 via-[#0B0B0F]/45 to-transparent pointer-events-none" />
                        </>
                      )}
                      <div className="relative z-10 flex items-center gap-2.5 min-w-0 flex-1">
                        <StrikeAvatar user={member} shopItems={shopItems} size="sm" showPresence />
                        <div className="min-w-0 flex-1">
                          <StrikeName user={member} shopItems={shopItems} className="text-xs" />
                          {member.currentActivity ? (
                            <GameActivityInline activity={member.currentActivity} />
                          ) : member.customStatus ? (
                            <div className="text-[11px] text-zinc-400 truncate">
                              {member.customStatus}
                            </div>
                          ) : null}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Installed Server Bots — Discord style clickable list */}
              {server && (server.bots || []).length > 0 && (() => {
                const installedBots = botCatalog.filter((b) => (server.bots || []).includes(b.id));
                if (installedBots.length === 0) return null;
                return (
                  <div className="mt-5 pt-4 border-t border-white/[0.07]">
                    <div className="text-[11px] font-semibold text-zinc-400 mb-2 flex items-center justify-between">
                      <span>Bots · {installedBots.length}</span>
                      <span className="text-[10px] text-zinc-500">Click for Dashboard</span>
                    </div>
                    <div className="space-y-1">
                      {installedBots.map((bot) => {
                        const enabled = server.botConfigs?.[bot.id]?.enabled !== false;
                        return (
                          <button
                            key={bot.id}
                            type="button"
                            onClick={() => onOpenBotProfile?.(bot.id)}
                            className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-lg text-left hover:bg-white/[0.06] transition-colors cursor-pointer group"
                          >
                            <div className="relative shrink-0">
                              <div
                                style={{ backgroundColor: bot.color }}
                                className="w-8 h-8 rounded-full flex items-center justify-center font-display font-bold text-white text-xs shadow-sm"
                              >
                                {bot.name.charAt(0)}
                              </div>
                              <span
                                className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-[#0B0B0F] ${
                                  enabled ? 'bg-emerald-500' : 'bg-zinc-500'
                                }`}
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="text-xs font-semibold text-white group-hover:text-[#FF9D52] truncate transition-colors">
                                  {bot.name}
                                </span>
                                <span className="px-1 py-0.5 rounded bg-[#FF6A00] text-[8px] font-bold uppercase text-white leading-none shrink-0">
                                  APP
                                </span>
                              </div>
                              <div className="text-[10px] text-zinc-400 truncate">
                                {bot.statusText}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}
            </div>
          )}
        </aside>
      )}

      {/* Discord-style Member Profile Card Popover */}
      {profileCardUser && (() => {
        const effectItem = shopItems.find((i) => i.id === profileCardUser.equippedEffect);
        const nameplateItem = shopItems.find((i) => i.id === profileCardUser.equippedNameplate && i.imageUrl);
        const roleIds = server?.memberRoles?.[profileCardUser.id] || [];
        const assignedRoles = (server?.roles || []).filter((r) => roleIds.includes(r.id));
        return (
          <div
            onClick={() => setProfileCardUser(null)}
            className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-[340px] rounded-2xl overflow-hidden bg-[#0D0D12] border border-white/15 shadow-2xl anim-strike-enter"
            >
              {effectItem && (
                <ProfileEffectOverlay
                  effectKey={effectItem.visualKey}
                  imageUrl={effectItem.imageUrl}
                  previewMode
                />
              )}
              <button
                type="button"
                onClick={() => setProfileCardUser(null)}
                className="absolute top-3 right-3 z-40 p-1.5 rounded-full bg-black/60 hover:bg-black/80 text-white/90 cursor-pointer"
                title="Close profile"
              >
                <X className="w-4 h-4" />
              </button>
              <BannerSurface
                bannerUrl={profileCardUser.banner}
                bannerItem={shopItems.find((i) => i.id === profileCardUser.equippedBannerItem)}
                heightClass="h-24"
                animated
              />
              <div className="px-4 pb-5 -mt-10 relative z-10">
                <div className="inline-flex rounded-full p-1 bg-[#0D0D12]">
                  <StrikeAvatar user={profileCardUser} shopItems={shopItems} size="xl" showPresence />
                </div>
                <div className="mt-2.5 rounded-xl bg-[#14141A] border border-white/[0.08] p-3.5 overflow-hidden">
                  <div className="relative rounded-lg px-2 py-1.5 -mx-2 -mt-1 overflow-hidden">
                    {nameplateItem?.imageUrl && (
                      <>
                        <img
                          src={nameplateItem.imageUrl}
                          alt=""
                          className="absolute inset-0 w-full h-full object-cover opacity-75 pointer-events-none"
                        />
                        <div className="absolute inset-0 bg-gradient-to-r from-[#09090B]/85 via-[#09090B]/40 to-transparent pointer-events-none" />
                      </>
                    )}
                    <div className="relative z-10">
                      <StrikeName user={profileCardUser} shopItems={shopItems} className="text-lg" />
                      <div className="text-xs text-zinc-300 mt-0.5">
                        @{profileCardUser.username}
                        {profileCardUser.pronouns ? ` · ${profileCardUser.pronouns}` : ''}
                      </div>
                      <div className="mt-2">
                        <ProfileBadgeRow user={profileCardUser} max={6} size="xs" />
                      </div>
                    </div>
                  </div>
                  {profileCardUser.customStatus && (
                    <p className="mt-2 text-xs text-zinc-300">{profileCardUser.customStatus}</p>
                  )}
                  <div className="mt-3 pt-3 border-t border-white/[0.07]">
                    <div className="text-[11px] font-semibold text-zinc-400 mb-1">About Me</div>
                    <p className="text-xs text-zinc-300 leading-relaxed whitespace-pre-wrap break-words">
                      {profileCardUser.bio || 'No bio added yet.'}
                    </p>
                  </div>
                  {assignedRoles.length > 0 && (
                    <div className="mt-3 pt-3 border-t border-white/[0.07]">
                      <div className="text-[11px] font-semibold text-zinc-400 mb-1.5">Roles</div>
                      <div className="flex flex-wrap gap-1.5">
                        {assignedRoles.map((role) => (
                          <span
                            key={role.id}
                            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-white/[0.06] border border-white/10 text-[11px] text-zinc-200"
                          >
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: role.color || '#FF6A00' }}
                            />
                            {role.name}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                  <div className="mt-3 pt-3 border-t border-white/[0.07] text-[11px] text-zinc-400">
                    Member since{' '}
                    <span className="font-mono-tabular text-zinc-200">
                      {new Date(profileCardUser.createdAt).toLocaleDateString([], {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </span>
                  </div>
                </div>
                <div className="mt-3 flex flex-col gap-2">
                  <div className="flex items-center gap-2">
                    {profileCardUser.id !== currentUser.id && profileCardUser.id !== 'system' && (
                      <button
                        type="button"
                        onClick={() => {
                          const targetId = profileCardUser.id;
                          setProfileCardUser(null);
                          onStartDm(targetId);
                        }}
                        className="flex-1 py-2 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] text-xs font-semibold text-white cursor-pointer"
                      >
                        Message
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(profileCardUser.username);
                          setCopiedProfileId(true);
                          window.setTimeout(() => setCopiedProfileId(false), 1500);
                        } catch {
                          // ignore
                        }
                      }}
                      className="px-3 py-2 rounded-lg bg-white/[0.08] hover:bg-white/15 text-xs font-semibold text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {copiedProfileId ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedProfileId ? 'Copied' : 'Copy ID'}</span>
                    </button>
                  </div>
                  {profileCardUser.id !== currentUser.id && profileCardUser.id !== 'system' && (onToggleBlockUser || onOpenReport) && (
                    <div className="flex items-center gap-2">
                      {onToggleBlockUser && (
                        <button
                          type="button"
                          onClick={async () => {
                            await onToggleBlockUser(profileCardUser.id);
                          }}
                          className="flex-1 py-1.5 rounded-lg bg-white/[0.06] hover:bg-red-500/20 text-[11px] font-semibold text-zinc-300 hover:text-red-300 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          <span>
                            {blockedUserIds.includes(profileCardUser.id) ? 'Unblock' : 'Block'}
                          </span>
                        </button>
                      )}
                      {onOpenReport && (
                        <button
                          type="button"
                          onClick={() => {
                            const target = profileCardUser;
                            setProfileCardUser(null);
                            onOpenReport({
                              targetUserId: target.id,
                              targetUserName: target.displayName,
                              serverId: server?.id || null,
                              channelId: channel?.id || dmThread?.id || null,
                            });
                          }}
                          className="flex-1 py-1.5 rounded-lg bg-white/[0.06] hover:bg-red-500/20 text-[11px] font-semibold text-zinc-300 hover:text-red-300 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Flag className="w-3.5 h-3.5" />
                          <span>Report</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {lightboxImage && (
        <div
          onClick={() => setLightboxImage(null)}
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex flex-col items-center justify-center p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-4xl max-h-[85vh] flex flex-col items-center gap-3"
          >
            <img
              src={lightboxImage.url}
              alt={lightboxImage.name || 'Preview'}
              className="max-w-full max-h-[76vh] rounded-xl border border-white/15 object-contain bg-black"
            />
            <div className="flex items-center gap-2">
              <a
                href={lightboxImage.url}
                download={lightboxImage.name || 'strikechat-image.jpg'}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] text-xs font-semibold text-white transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download</span>
              </a>
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Close</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
