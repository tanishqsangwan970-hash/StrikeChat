import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BellOff,
  Camera,
  CheckCheck,
  Copy,
  Crown,
  Gamepad2,
  Gift,
  Hash,
  HeadphoneOff,
  Headphones,
  Lock,
  LogOut,
  Menu,
  Mic,
  MicOff,
  Plus,
  Rocket,
  Settings,
  Shield,
  ShoppingBag,
  Trash2,
  Trophy,
  Unlock,
  UserPlus,
  Users,
  Video,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import type {
  ActiveNavView,
  AppBootstrapPayload,
  BotCatalogItem,
  ContactInquiry,
  DmThread,
  FriendRequest,
  GiftItem,
  GiveawayItem,
  MessageAttachment,
  MessageItem,
  MessageReplyRef,
  PublicUser,
  QuestActionType,
  QuestItem,
  ServerItem,
  ShopCategory,
  ShopItem,
  ShopRarity,
  SquadItem,
  UserReport,
  VoicePeerState,
} from './types';
import {
  ContactUsPage,
  type InfoPageKind,
  PricingPage,
  PrivacyPolicyPage,
  TermsPage,
} from './components/InfoPages';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from './lib/firebase';
import { BOT_CATALOG, getBotById, getBotDashboardHash } from './lib/bots';
import {
  checkAndEnforceAutoMod,
  drawGiveawayWinnerFromMessage,
  runPostMessageBotHooks,
} from './lib/botEngine';
import { EXTENDED_SHOP_ITEMS } from './lib/assets';
import {
  playCallConnectedSound,
  playCallEndedSound,
  playScreenshotSound,
  startIncomingRingtone,
  startOutgoingRingback,
  stopCallRinging,
  unlockCallAudio,
} from './lib/callAudio';
import {
  playFriendAcceptSound,
  playJoinVoiceSound,
  playLeaveVoiceSound,
  playMentionSound,
  playMessageReceivedSound,
  playMessageSentSound,
  playQuestClaimSound,
  playReactionSound,
  playShopPurchaseSound,
  playUiErrorSound,
  setSoundEffectsEnabled,
} from './lib/soundEffects';
import {
  acceptCallSession,
  createCallSession,
  endCallSession,
  postCallAnswer,
  postCallOffer,
  sendIceCandidate,
  subscribeCallCandidates,
  subscribeCallDoc,
  subscribeUserCalls,
} from './lib/callSignaling';
import {
  boostServer,
  buyShopItem,
  cancelSquadRequest,
  claimGift,
  claimQuest,
  createChannel,
  createGiveaway,
  createQuest,
  createServer,
  createShopItem,
  createSquad,
  deleteChannel,
  deleteGiveaway,
  deleteInquiry,
  deleteMessage,
  deleteQuest,
  deleteServer,
  deleteShopItem,
  deleteSquad,
  deleteUserReport,
  deleteVoiceSignal,
  drawGiveawayWinner,
  editMessage,
  enterGiveaway,
  equipUserItem,
  fetchBootstrapData,
  fetchInquiries,
  fetchOwnerOverview,
  fetchUserReports,
  grantSparks,
  inviteFriendToServer,
  isUserEffectivelyOnline,
  joinOrRequestSquad,
  joinServerByInvite,
  joinVoiceRoom,
  kickSquadMember,
  leaveServer,
  leaveSquad,
  leaveVoiceRoom,
  openOrCreateDmThread,
  resolveUserReport,
  respondSquadRequest,
  respondToFriendRequest,
  runSlashCommand,
  sendFriendRequest,
  sendMembershipGift,
  sendMessage,
  sendPresenceHeartbeat,
  sendShopItemGift,
  sendVoiceSignal,
  signOutStrike,
  submitUserReport,
  subscribeCoreCollections,
  subscribeIncomingGifts,
  subscribeMessages,
  subscribeServerRecentMessages,
  subscribeVoiceSignals,
  toggleBlockedUser,
  toggleMessageReaction,
  togglePinMessage,
  toggleQuest,
  updateChannelIcon,
  updateChannelPermissions,
  updateServer,
  updateUserActivity,
  updateUserProfile,
  updateVoiceRoomState,
} from './lib/firestoreStore';
import {
  canSendInChannel,
  canViewChannel,
  getViewableChannels,
} from './lib/permissions';
import { AuthView } from './components/AuthView';
import { ChatView } from './components/ChatView';
import { FriendsView } from './components/FriendsView';
import {
  BoostModal,
  CreateServerModal,
  InviteModal,
} from './components/Modals';
import { ServerSettingsModal } from './components/ServerSettingsModal';
import { BotDashboardModal } from './components/BotDashboardModal';
import { BotProfileCard } from './components/BotProfileCard';
import { ChannelIcon } from './components/ChannelIcon';
import { UserSettingsModal } from './components/UserSettingsModal';
import { LeaderboardView } from './components/LeaderboardView';
import { SquadFinderView } from './components/SquadFinderView';
import { OwnerPanelView } from './components/OwnerPanelView';
import { PlayerView } from './components/PlayerView';
import { QuestsView } from './components/QuestsView';
import { ShopView } from './components/ShopView';
import { SparkIcon, StrikeAvatar, StrikeMark, StrikeName } from './components/StrikeLogo';
import { GameActivityInline } from './components/GameActivityBadge';
import { captureScreenFrame, ScreenshotModal } from './components/ScreenshotModal';
import {
  IncomingCallBanner,
  type ActiveCallState,
  type IncomingCallState,
} from './components/DmCallStage';
import {
  VoiceDockBar,
  VoiceRemoteAudioSink,
  VoiceRoomStage,
  type ActiveVoiceRoom,
} from './components/VoiceRoomStage';
import { ReportModal, type ReportTarget } from './components/ReportModal';
import { GiftModal, type GiftTarget } from './components/GiftModal';
import { BadgesModal } from './components/BadgesModal';
import { StrikeLoadingScreen } from './components/StrikeLoadingScreen';
import { useAutoGameDetection } from './lib/autoGameDetect';

const VOICE_ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

export default function App() {
  const [booting, setBooting] = useState(true);
  const [bootStatus, setBootStatus] = useState('Opening StrikeChat...');
  const [bootAttempt, setBootAttempt] = useState(0);
  const [user, setUser] = useState<PublicUser | null>(null);
  const [users, setUsers] = useState<PublicUser[]>([]);
  const [servers, setServers] = useState<ServerItem[]>([]);
  const [dmThreads, setDmThreads] = useState<DmThread[]>([]);
  const [friendRequests, setFriendRequests] = useState<FriendRequest[]>([]);
  const [shopItems, setShopItems] = useState<ShopItem[]>([]);
  const [quests, setQuests] = useState<QuestItem[]>([]);
  const [giveaways, setGiveaways] = useState<GiveawayItem[]>([]);
  const [voicePresence, setVoicePresence] = useState<Record<string, string[]>>({});
  const [voiceStates, setVoiceStates] = useState<Record<string, Record<string, VoicePeerState>>>({});
  const [ownerPasscodeConfigured, setOwnerPasscodeConfigured] = useState(false);
  const [ownerStats, setOwnerStats] = useState<{
    users: number;
    servers: number;
    messages: number;
    sparksInCirculation: number;
    onlineUsers: number;
    activeQuests: number;
    activeGiveaways: number;
    inquiries?: number;
  } | null>(null);
  const [ownerInquiries, setOwnerInquiries] = useState<ContactInquiry[]>([]);
  const [ownerReports, setOwnerReports] = useState<UserReport[]>([]);
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);
  const [publicPage, setPublicPage] = useState<InfoPageKind | null>(null);

  // Presence staleness clock (updates every 30s so idle/closed users go offline automatically)
  const [presenceNowMs, setPresenceNowMs] = useState(() => Date.now());

  // Unread tracking & Mute preferences (persisted in localStorage, zero extra Firestore writes)
  const [lastReadMap, setLastReadMap] = useState<Record<string, string>>({});
  const [mutedChannelIds, setMutedChannelIds] = useState<string[]>([]);
  const [mutedServerIds, setMutedServerIds] = useState<string[]>([]);
  const [serverRecentMsgs, setServerRecentMsgs] = useState<MessageItem[]>([]);
  const mutedChannelIdsRef = useRef<string[]>([]);
  const mutedServerIdsRef = useRef<string[]>([]);
  useEffect(() => {
    mutedChannelIdsRef.current = mutedChannelIds;
    mutedServerIdsRef.current = mutedServerIds;
  }, [mutedChannelIds, mutedServerIds]);

  // Multi-person WebRTC Server Voice Room state
  const [activeVoiceRoom, setActiveVoiceRoom] = useState<ActiveVoiceRoom | null>(null);
  const [voiceLocalStream, setVoiceLocalStream] = useState<MediaStream | null>(null);
  const [voiceRemoteStreams, setVoiceRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [voiceSpeakingIds, setVoiceSpeakingIds] = useState<Set<string>>(new Set());
  const voicePeersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const voiceLocalStreamRef = useRef<MediaStream | null>(null);
  const voiceRemoteStreamsRef = useRef<Record<string, MediaStream>>({});
  const activeVoiceRoomRef = useRef<ActiveVoiceRoom | null>(null);
  useEffect(() => {
    activeVoiceRoomRef.current = activeVoiceRoom;
  }, [activeVoiceRoom]);
  useEffect(() => {
    voiceLocalStreamRef.current = voiceLocalStream;
  }, [voiceLocalStream]);

  const [nav, setNav] = useState<ActiveNavView>({ kind: 'friends' });
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);

  // Modals & context menu
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [showUserSettings, setShowUserSettings] = useState(false);
  const [showBadgesModal, setShowBadgesModal] = useState(false);
  const [showCreateServer, setShowCreateServer] = useState(false);
  const [inviteServerId, setInviteServerId] = useState<string | null>(null);
  const [boostServerId, setBoostServerId] = useState<string | null>(null);
  const [settingsServerId, setSettingsServerId] = useState<string | null>(null);
  const [settingsInitialTab, setSettingsInitialTab] = useState<'engagement' | undefined>(
    undefined
  );
  const [settingsPermChannelId, setSettingsPermChannelId] = useState<string | null>(null);
  const [settingsIconPickerChannelId, setSettingsIconPickerChannelId] = useState<string | null>(null);
  const [pendingGifts, setPendingGifts] = useState<GiftItem[]>([]);
  const [giftTarget, setGiftTarget] = useState<GiftTarget | null>(null);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    serverId: string;
  } | null>(null);
  const [channelContextMenu, setChannelContextMenu] = useState<{
    x: number;
    y: number;
    serverId: string;
    channelId: string;
  } | null>(null);
  const [toast, setToast] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);

  // DM Voice / Video Call + Screenshot state
  const [activeCall, setActiveCall] = useState<ActiveCallState | null>(null);
  const [incomingCall, setIncomingCall] = useState<IncomingCallState | null>(null);
  const [ringMuted, setRingMuted] = useState(false);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [screenshot, setScreenshot] = useState<{ imageUrl: string; sourceLabel: string } | null>(
    null
  );
  const [squads, setSquads] = useState<SquadItem[]>([]);
  const [botCatalog, setBotCatalog] = useState<BotCatalogItem[]>([]);
  const [directBotDash, setDirectBotDash] = useState<{
    serverId: string;
    botId: string;
    initialModule?: string;
  } | null>(null);
  const [botProfileModal, setBotProfileModal] = useState<{
    serverId: string;
    botId: string;
  } | null>(null);

  const navRef = useRef(nav);
  navRef.current = nav;
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const activeCallRef = useRef<ActiveCallState | null>(null);
  activeCallRef.current = activeCall;
  const activeCallIdRef = useRef<string | null>(null);
  const lastIncomingCallIdRef = useRef<string | null>(null);
  const remoteDescSetRef = useRef(false);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const seenIceIdsRef = useRef<Set<string>>(new Set());
  const callDocUnsubRef = useRef<(() => void) | null>(null);
  const candidatesUnsubRef = useRef<(() => void) | null>(null);
  const connectedSoundPlayedRef = useRef(false);

  const prevMessageIdsRef = useRef<Set<string>>(new Set());
  const messagesLoadedForTargetRef = useRef<string>('');
  const serversRef = useRef<ServerItem[]>(servers);
  serversRef.current = servers;
  const userRef = useRef<PublicUser | null>(user);
  userRef.current = user;
  const prevDmLastMsgAtRef = useRef<Map<string, string>>(new Map());

  const notify = useCallback((text: string, tone: 'ok' | 'err' = 'ok') => {
    if (tone === 'err') playUiErrorSound();
    setToast({ text, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 2800);
  }, []);

  const applyBootstrap = useCallback((payload: AppBootstrapPayload) => {
    setUser(payload.user);
    setUsers(payload.users);
    setServers(payload.servers);
    setDmThreads(payload.dmThreads);
    setFriendRequests(payload.friendRequests);
    setShopItems(payload.shopItems);
    setQuests(payload.quests);
    setGiveaways(payload.giveaways);
    setBotCatalog(BOT_CATALOG);
    setVoicePresence(payload.voicePresence || {});
    setOwnerPasscodeConfigured(Boolean(payload.ownerPasscodeConfigured));

    const official = payload.servers[0];
    if (official && official.channels[0]) {
      setNav({ kind: 'server', serverId: official.id, channelId: official.channels[0].id });
    } else {
      setNav({ kind: 'friends' });
    }
  }, []);

  // Restore persistent Firebase Auth session on mount (retries transient wake-up failures)
  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!active) return;
      if (!fbUser) {
        setUser(null);
        setBooting(false);
        return;
      }
      setBootStatus('Syncing your servers & direct messages...');
      const delays = [0, 1500, 3000];
      let lastErr: unknown = null;
      for (let i = 0; i < delays.length; i++) {
        if (!active) return;
        if (delays[i] > 0) {
          setBootStatus('Reconnecting to StrikeChat...');
          await new Promise((resolve) => window.setTimeout(resolve, delays[i]));
          if (!active) return;
        }
        try {
          const payload = await fetchBootstrapData(fbUser);
          if (active) {
            applyBootstrap(payload);
            setBooting(false);
          }
          return;
        } catch (err) {
          lastErr = err;
        }
      }
      console.error('Failed to load StrikeChat profile:', lastErr);
      if (active) setBooting(false);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [applyBootstrap, bootAttempt]);

  // Real-time Firestore sync across tabs, refreshes, and devices
  useEffect(() => {
    if (!user?.id) return;
    const unsub = subscribeCoreCollections(user.id, {
      onUsers: setUsers,
      onMeUpdated: (patch) =>
        setUser((prev) => (prev ? { ...prev, ...patch } : prev)),
      onServers: setServers,
      onDmThreads: setDmThreads,
      onFriendRequests: setFriendRequests,
      onShopItems: setShopItems,
      onQuests: setQuests,
      onGiveaways: setGiveaways,
      onSquads: setSquads,
      onVoicePresence: setVoicePresence,
      onVoiceStates: setVoiceStates,
    });
    return unsub;
  }, [user?.id]);

  // Subscribe to incoming pending gifts in real time
  useEffect(() => {
    if (!user?.id) {
      setPendingGifts([]);
      return;
    }
    return subscribeIncomingGifts(user.id, setPendingGifts);
  }, [user?.id]);

  // Play soft notification when a background DM receives a newer message
  useEffect(() => {
    if (!user?.id) return;
    const prevMap = prevDmLastMsgAtRef.current;
    const activeThreadId = nav.kind === 'dm' ? nav.threadId : '';
    let shouldPing = false;
    const initialized = prevMap.size > 0;
    for (const t of dmThreads) {
      const prevAt = prevMap.get(t.id);
      if (
        initialized &&
        prevAt !== undefined &&
        t.lastMessageAt > prevAt &&
        t.id !== activeThreadId &&
        !mutedChannelIdsRef.current.includes(t.id)
      ) {
        shouldPing = true;
      }
      prevMap.set(t.id, t.lastMessageAt);
    }
    if (shouldPing) playMessageReceivedSound();
  }, [dmThreads, nav, user?.id]);

  // Automatic in-browser game detection (Gamepad API + optional desktop companion bridge)
  const autoGameDetect = useAutoGameDetection({
    user,
    enabled: Boolean(user?.id && user.preferences?.showActivityStatus !== false),
    onAutoActivity: async (gameName) => {
      const current = userRef.current;
      if (!current) return;
      const updated = await updateUserActivity(current, gameName);
      setUser(updated);
    },
  });

  // Real-time online/offline heartbeat (every 45s while visible + offline ping on hide/close)
  useEffect(() => {
    if (!user?.id) return;
    const uid = user.id;
    const shouldBeOnline = user.status !== 'invisible';

    void sendPresenceHeartbeat(uid, shouldBeOnline);

    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void sendPresenceHeartbeat(uid, shouldBeOnline);
      }
    }, 45_000);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void sendPresenceHeartbeat(uid, shouldBeOnline);
      } else {
        void sendPresenceHeartbeat(uid, false);
      }
    };
    const onUnload = () => {
      void sendPresenceHeartbeat(uid, false);
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onUnload);
    window.addEventListener('beforeunload', onUnload);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onUnload);
      window.removeEventListener('beforeunload', onUnload);
    };
  }, [user?.id, user?.status]);

  // Periodically refresh local presence clock so stale users automatically appear offline
  useEffect(() => {
    const t = window.setInterval(() => setPresenceNowMs(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);

  // Load/save per-user read timestamps & mute lists from localStorage
  useEffect(() => {
    if (!user?.id) return;
    try {
      const raw = window.localStorage.getItem(`strikechat_readstate_${user.id}`);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          lastReadMap?: Record<string, string>;
          mutedChannelIds?: string[];
          mutedServerIds?: string[];
        };
        setLastReadMap(parsed.lastReadMap || {});
        setMutedChannelIds(Array.isArray(parsed.mutedChannelIds) ? parsed.mutedChannelIds : []);
        setMutedServerIds(Array.isArray(parsed.mutedServerIds) ? parsed.mutedServerIds : []);
      }
    } catch {
      // ignore storage errors
    }
  }, [user?.id]);

  const persistReadState = useCallback(
    (nextRead: Record<string, string>, nextMutedCh: string[], nextMutedSrv: string[]) => {
      if (!user?.id) return;
      try {
        window.localStorage.setItem(
          `strikechat_readstate_${user.id}`,
          JSON.stringify({
            lastReadMap: nextRead,
            mutedChannelIds: nextMutedCh,
            mutedServerIds: nextMutedSrv,
          })
        );
      } catch {
        // ignore quota/storage errors
      }
    },
    [user?.id]
  );

  const markTargetRead = useCallback(
    (targetId: string, iso?: string) => {
      const stamp = iso || new Date().toISOString();
      setLastReadMap((prev) => {
        if (prev[targetId] && prev[targetId] >= stamp) return prev;
        const next = { ...prev, [targetId]: stamp };
        persistReadState(next, mutedChannelIdsRef.current, mutedServerIdsRef.current);
        return next;
      });
    },
    [persistReadState]
  );

  const toggleMuteChannel = useCallback(
    (channelId: string) => {
      setMutedChannelIds((prev) => {
        const next = prev.includes(channelId)
          ? prev.filter((id) => id !== channelId)
          : [...prev, channelId];
        persistReadState(lastReadMap, next, mutedServerIdsRef.current);
        return next;
      });
    },
    [lastReadMap, persistReadState]
  );

  const toggleMuteServer = useCallback(
    (serverId: string) => {
      setMutedServerIds((prev) => {
        const next = prev.includes(serverId)
          ? prev.filter((id) => id !== serverId)
          : [...prev, serverId];
        persistReadState(lastReadMap, mutedChannelIdsRef.current, next);
        return next;
      });
    },
    [lastReadMap, persistReadState]
  );

  // Subscribe to recent messages in active server for real-time unread & @mention badges
  const activeServerIdForBadges =
    nav.kind === 'server' || nav.kind === 'leaderboard' || (nav.kind === 'squads' && nav.serverId)
      ? (nav as { serverId?: string }).serverId || ''
      : '';
  useEffect(() => {
    if (!user?.id || !activeServerIdForBadges) {
      setServerRecentMsgs([]);
      return;
    }
    return subscribeServerRecentMessages(activeServerIdForBadges, setServerRecentMsgs);
  }, [user?.id, activeServerIdForBadges]);

  // Mark currently open channel or DM as read when viewed
  useEffect(() => {
    if (nav.kind === 'server' && nav.channelId) {
      markTargetRead(nav.channelId);
    } else if (nav.kind === 'dm' && nav.threadId) {
      markTargetRead(nav.threadId);
    }
  }, [nav, markTargetRead]);

  // Keep chat SFX enabled state synced with User Settings preference
  useEffect(() => {
    setSoundEffectsEnabled(user?.preferences?.soundEffects !== false);
  }, [user?.preferences?.soundEffects]);

  // Deep-link support for shareable Discord-style bot dashboard links (#/dashboard/:serverId/:botSlug)
  useEffect(() => {
    const syncHash = () => {
      const hash = window.location.hash || '';
      const match = hash.match(/^#\/dashboard\/([^/]+)\/([^/]+)/);
      if (!match) return;
      const srvId = decodeURIComponent(match[1]);
      const botSlug = decodeURIComponent(match[2]);
      const foundBot = getBotById(botSlug);
      if (foundBot && servers.some((s) => s.id === srvId)) {
        setDirectBotDash({ serverId: srvId, botId: foundBot.id });
      }
    };
    syncHash();
    window.addEventListener('hashchange', syncHash);
    return () => window.removeEventListener('hashchange', syncHash);
  }, [servers]);

  // Unlock Web Audio API on the first user gesture so ringtones can play reliably
  useEffect(() => {
    const unlock = () => {
      unlockCallAudio();
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  // Real-time Firestore incoming call listener (works from ANY view/server/DM)
  useEffect(() => {
    if (!user?.id) return;
    const unsub = subscribeUserCalls(user.id, (calls) => {
      const nowMs = Date.now();
      const ringingForMe = calls.find(
        (c) =>
          c.calleeId === user.id &&
          c.status === 'ringing' &&
          nowMs - c.createdAtMs < 90_000 &&
          activeCallIdRef.current !== c.id
      );

      if (ringingForMe) {
        if (lastIncomingCallIdRef.current !== ringingForMe.id) {
          lastIncomingCallIdRef.current = ringingForMe.id;
          setRingMuted(false);
        }
        setIncomingCall({
          callId: ringingForMe.id,
          threadId: ringingForMe.threadId,
          fromUserId: ringingForMe.callerId,
          fromDisplayName: ringingForMe.callerName,
          fromAvatar: ringingForMe.callerAvatar,
          callType: ringingForMe.callType,
        });
      } else {
        lastIncomingCallIdRef.current = null;
        setIncomingCall(null);
      }
    });
    return () => {
      unsub();
    };
  }, [user?.id]);

  // Synthesize incoming ringtone / outgoing ringback in sync with call state
  useEffect(() => {
    if (incomingCall && !ringMuted) {
      startIncomingRingtone();
    } else if (activeCall?.status === 'calling') {
      startOutgoingRingback();
    } else {
      stopCallRinging();
    }
    return () => {
      stopCallRinging();
    };
  }, [incomingCall, ringMuted, activeCall?.status]);

  // Cleanup active call listeners/media when component unmounts
  useEffect(() => {
    return () => {
      stopCallRinging();
      detachCallListeners();
      cleanupCallMedia();
    };
  }, []);

  // --- WebRTC DM Voice / Video Call helpers (Firestore Signaling) ---
  function detachCallListeners() {
    if (callDocUnsubRef.current) {
      callDocUnsubRef.current();
      callDocUnsubRef.current = null;
    }
    if (candidatesUnsubRef.current) {
      candidatesUnsubRef.current();
      candidatesUnsubRef.current = null;
    }
    activeCallIdRef.current = null;
    remoteDescSetRef.current = false;
    pendingIceRef.current = [];
    seenIceIdsRef.current.clear();
    connectedSoundPlayedRef.current = false;
  }

  function cleanupCallMedia() {
    if (pcRef.current) {
      try {
        pcRef.current.close();
      } catch {
        // ignore
      }
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    setLocalStream(null);
    setRemoteStream(null);
  }

  async function flushPendingIce(pc: RTCPeerConnection) {
    const queue = pendingIceRef.current;
    pendingIceRef.current = [];
    for (const candidate of queue) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // Ignore stale ICE candidate
      }
    }
  }

  function markConnected() {
    setActiveCall((prev) => (prev ? { ...prev, status: 'connected' } : prev));
    if (!connectedSoundPlayedRef.current) {
      connectedSoundPlayedRef.current = true;
      playCallConnectedSound();
    }
  }

  function ensurePeerConnection(callId: string, myUserId: string): RTCPeerConnection {
    if (pcRef.current) return pcRef.current;
    const pc = new RTCPeerConnection({
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
      ],
    });
    pc.onicecandidate = (e) => {
      if (e.candidate) {
        void sendIceCandidate(callId, myUserId, e.candidate.toJSON()).catch(() => {});
      }
    };
    pc.ontrack = (e) => {
      const stream = e.streams[0];
      if (stream) {
        setRemoteStream(stream);
        markConnected();
      }
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') {
        markConnected();
      }
    };
    const local = localStreamRef.current;
    if (local) {
      local.getTracks().forEach((track) => pc.addTrack(track, local));
    }
    pcRef.current = pc;
    return pc;
  }

  function attachIceListener(callId: string, myUserId: string) {
    candidatesUnsubRef.current = subscribeCallCandidates(callId, myUserId, (candidateId, candidate) => {
      if (seenIceIdsRef.current.has(candidateId)) return;
      seenIceIdsRef.current.add(candidateId);
      const pc = pcRef.current;
      if (pc && remoteDescSetRef.current && pc.remoteDescription) {
        void pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
      } else {
        pendingIceRef.current.push(candidate);
      }
    });
  }

  async function acquireMedia(
    callType: 'voice' | 'video'
  ): Promise<{ stream: MediaStream | null; note?: string }> {
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      return { stream: null, note: 'Microphone/camera unavailable in this browser.' };
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: callType === 'video',
      });
      return { stream };
    } catch {
      try {
        const audioOnly = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        return {
          stream: audioOnly,
          note: callType === 'video' ? 'Camera unavailable — joined with voice.' : undefined,
        };
      } catch {
        return {
          stream: null,
          note: 'Mic/camera permission denied — you can still share screen or take screenshots.',
        };
      }
    }
  }

  async function handleStartCall(threadId: string, partnerId: string, callType: 'voice' | 'video') {
    if (!user) return;
    unlockCallAudio();
    detachCallListeners();
    cleanupCallMedia();

    const { stream, note } = await acquireMedia(callType);
    localStreamRef.current = stream;
    setLocalStream(stream);

    setActiveCall({
      threadId,
      partnerId,
      callType,
      status: 'calling',
      startedAt: new Date().toISOString(),
      muted: false,
      cameraOff: callType !== 'video' || !stream?.getVideoTracks().length,
      sharingScreen: false,
      note,
    });

    try {
      const session = await createCallSession(user, threadId, partnerId, callType);
      activeCallIdRef.current = session.id;
      setActiveCall((prev) => (prev ? { ...prev, callId: session.id } : prev));

      const pc = ensurePeerConnection(session.id, user.id);
      attachIceListener(session.id, user.id);

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      if (pc.localDescription?.sdp) {
        await postCallOffer(session.id, pc.localDescription.sdp);
      }

      callDocUnsubRef.current = subscribeCallDoc(session.id, async (docSnap) => {
        if (activeCallIdRef.current !== session.id) return;
        if (!docSnap || docSnap.status === 'declined' || docSnap.status === 'ended') {
          const wasDeclined = docSnap?.status === 'declined';
          detachCallListeners();
          cleanupCallMedia();
          setActiveCall(null);
          playCallEndedSound();
          notify(wasDeclined ? 'Call declined.' : 'Call ended.', wasDeclined ? 'err' : 'ok');
          return;
        }
        if (docSnap.status === 'accepted') {
          setActiveCall((prev) =>
            prev
              ? {
                  ...prev,
                  callType: docSnap.callType,
                  status: prev.status === 'calling' ? 'connecting' : prev.status,
                }
              : prev
          );
          if (docSnap.answer?.sdp && !remoteDescSetRef.current) {
            try {
              await pc.setRemoteDescription(new RTCSessionDescription(docSnap.answer));
              remoteDescSetRef.current = true;
              await flushPendingIce(pc);
              markConnected();
            } catch {
              // Ignore stale answer
            }
          }
        }
      });
    } catch (err) {
      detachCallListeners();
      cleanupCallMedia();
      setActiveCall(null);
      stopCallRinging();
      notify(err instanceof Error ? err.message : 'Could not start call.', 'err');
    }
  }

  async function handleAcceptIncomingCall(callType: 'voice' | 'video') {
    if (!user || !incomingCall?.callId) return;
    unlockCallAudio();
    stopCallRinging();

    const { callId, threadId, fromUserId } = incomingCall;
    lastIncomingCallIdRef.current = null;
    setIncomingCall(null);
    setNav({ kind: 'dm', threadId });

    detachCallListeners();
    cleanupCallMedia();

    const { stream, note } = await acquireMedia(callType);
    localStreamRef.current = stream;
    setLocalStream(stream);

    activeCallIdRef.current = callId;
    setActiveCall({
      callId,
      threadId,
      partnerId: fromUserId,
      callType,
      status: 'connecting',
      startedAt: new Date().toISOString(),
      muted: false,
      cameraOff: callType !== 'video' || !stream?.getVideoTracks().length,
      sharingScreen: false,
      note,
    });

    try {
      const pc = ensurePeerConnection(callId, user.id);
      attachIceListener(callId, user.id);
      await acceptCallSession(callId, callType);

      let answering = false;
      callDocUnsubRef.current = subscribeCallDoc(callId, async (docSnap) => {
        if (activeCallIdRef.current !== callId) return;
        if (!docSnap || docSnap.status === 'declined' || docSnap.status === 'ended') {
          detachCallListeners();
          cleanupCallMedia();
          setActiveCall(null);
          playCallEndedSound();
          notify('Call ended.');
          return;
        }
        if (docSnap.offer?.sdp && !remoteDescSetRef.current && !answering) {
          answering = true;
          try {
            await pc.setRemoteDescription(new RTCSessionDescription(docSnap.offer));
            remoteDescSetRef.current = true;
            await flushPendingIce(pc);
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            if (pc.localDescription?.sdp) {
              await postCallAnswer(callId, pc.localDescription.sdp);
            }
            markConnected();
          } catch {
            answering = false;
          }
        }
      });
    } catch (err) {
      detachCallListeners();
      cleanupCallMedia();
      setActiveCall(null);
      notify(err instanceof Error ? err.message : 'Could not accept call.', 'err');
    }
  }

  function handleDeclineIncomingCall() {
    if (!incomingCall) return;
    unlockCallAudio();
    stopCallRinging();
    const callId = incomingCall.callId;
    lastIncomingCallIdRef.current = null;
    setIncomingCall(null);
    playCallEndedSound();
    if (callId) {
      void endCallSession(callId, 'declined');
    }
  }

  function handleHangUpCall() {
    const callId = activeCallRef.current?.callId ?? activeCallIdRef.current;
    detachCallListeners();
    cleanupCallMedia();
    setActiveCall(null);
    playCallEndedSound();
    if (callId) {
      void endCallSession(callId, 'ended');
    }
  }

  function handleToggleCallMute() {
    const stream = localStreamRef.current;
    setActiveCall((prev) => {
      if (!prev) return prev;
      const nextMuted = !prev.muted;
      stream?.getAudioTracks().forEach((t) => {
        t.enabled = !nextMuted;
      });
      return { ...prev, muted: nextMuted };
    });
  }

  async function handleToggleCallCamera() {
    const call = activeCallRef.current;
    if (!call) return;
    const stream = localStreamRef.current;
    const existingVideo = stream?.getVideoTracks()[0];
    if (existingVideo) {
      const nextOff = !call.cameraOff;
      existingVideo.enabled = !nextOff;
      setActiveCall((prev) =>
        prev ? { ...prev, cameraOff: nextOff, callType: nextOff ? prev.callType : 'video' } : prev
      );
      return;
    }
    try {
      const camStream = await navigator.mediaDevices.getUserMedia({ video: true });
      const videoTrack = camStream.getVideoTracks()[0];
      if (!videoTrack) return;
      const nextLocal = stream
        ? new MediaStream([...stream.getAudioTracks(), videoTrack])
        : new MediaStream([videoTrack]);
      localStreamRef.current = nextLocal;
      setLocalStream(nextLocal);
      const pc = pcRef.current;
      if (pc) {
        const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (sender) await sender.replaceTrack(videoTrack);
        else pc.addTrack(videoTrack, nextLocal);
      }
      setActiveCall((prev) => (prev ? { ...prev, cameraOff: false, callType: 'video' } : prev));
    } catch {
      notify('Could not access camera.', 'err');
    }
  }

  async function handleToggleCallScreenShare() {
    const call = activeCallRef.current;
    if (!call) return;
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getDisplayMedia !== 'function') {
      notify('Screen share is not supported in this browser.', 'err');
      return;
    }
    if (call.sharingScreen) {
      const stream = localStreamRef.current;
      stream?.getVideoTracks().forEach((t) => t.stop());
      const audioOnly = stream ? new MediaStream(stream.getAudioTracks()) : null;
      localStreamRef.current = audioOnly;
      setLocalStream(audioOnly);
      setActiveCall((prev) => (prev ? { ...prev, sharingScreen: false } : prev));
      return;
    }
    try {
      const screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      const track = screenStream.getVideoTracks()[0];
      if (!track) return;
      const audioTracks = localStreamRef.current?.getAudioTracks() || [];
      const combined = new MediaStream([...audioTracks, track]);
      localStreamRef.current = combined;
      setLocalStream(combined);
      const pc = pcRef.current;
      if (pc) {
        const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (sender) await sender.replaceTrack(track);
        else pc.addTrack(track, combined);
      }
      track.onended = () => {
        setActiveCall((prev) => (prev ? { ...prev, sharingScreen: false } : prev));
      };
      setActiveCall((prev) => (prev ? { ...prev, sharingScreen: true, cameraOff: false } : prev));
    } catch {
      notify('Screen share cancelled.', 'err');
    }
  }

  async function handleTakeScreenshot(videoEl?: HTMLVideoElement | null, sourceLabel = 'StrikeChat') {
    unlockCallAudio();
    try {
      const imageUrl = await captureScreenFrame(videoEl);
      playScreenshotSound();
      setScreenshot({ imageUrl, sourceLabel });
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Screenshot cancelled.', 'err');
    }
  }

  // Subscribe to real-time messages when active channel/DM changes
  const activeMsgTargetType = nav.kind === 'server' ? 'channel' : nav.kind === 'dm' ? 'dm' : null;
  const activeMsgServerId = nav.kind === 'server' ? nav.serverId : null;
  const activeMsgTargetId =
    nav.kind === 'server' ? nav.channelId : nav.kind === 'dm' ? nav.threadId : null;

  useEffect(() => {
    if (!user?.id || !activeMsgTargetType || !activeMsgTargetId) return;
    const currentUser = userRef.current;
    if (activeMsgTargetType === 'channel' && activeMsgServerId && currentUser) {
      const srv = serversRef.current.find((s) => s.id === activeMsgServerId);
      const ch = srv?.channels.find((c) => c.id === activeMsgTargetId);
      if (srv && (!ch || !canViewChannel(currentUser, srv, ch))) {
        setMessages([]);
        setLoadingMessages(false);
        return;
      }
    }
    const targetKey = `${activeMsgTargetType}:${activeMsgServerId || ''}:${activeMsgTargetId}`;
    messagesLoadedForTargetRef.current = '';
    prevMessageIdsRef.current.clear();
    setLoadingMessages(true);
    const unsub = subscribeMessages(
      activeMsgTargetType,
      activeMsgServerId,
      activeMsgTargetId,
      (nextMsgs) => {
        const latestUser = userRef.current;
        if (messagesLoadedForTargetRef.current !== targetKey) {
          messagesLoadedForTargetRef.current = targetKey;
          prevMessageIdsRef.current = new Set(nextMsgs.map((m) => m.id));
        } else if (latestUser) {
          const newIncoming = nextMsgs.filter(
            (m) => !prevMessageIdsRef.current.has(m.id) && m.authorId !== latestUser.id
          );
          if (newIncoming.length > 0) {
            const isMuted =
              mutedChannelIdsRef.current.includes(activeMsgTargetId) ||
              (activeMsgServerId ? mutedServerIdsRef.current.includes(activeMsgServerId) : false);
            if (!isMuted) {
              const myHandle = `@${latestUser.username.toLowerCase()}`;
              const mentionedMe = newIncoming.some((m) => {
                const lower = m.content.toLowerCase();
                return (
                  lower.includes(myHandle) ||
                  lower.includes('@everyone') ||
                  lower.includes('@here')
                );
              });
              if (mentionedMe) playMentionSound();
              else playMessageReceivedSound();
            }
            markTargetRead(activeMsgTargetId);
          }
          prevMessageIdsRef.current = new Set(nextMsgs.map((m) => m.id));
        }
        setMessages(nextMsgs);
        setLoadingMessages(false);
      }
    );
    return () => {
      unsub();
    };
  }, [user?.id, activeMsgTargetType, activeMsgServerId, activeMsgTargetId, markTargetRead]);

  // Redirect non-owners away from Owner Panel and fetch overview for verified owners
  useEffect(() => {
    if (nav.kind !== 'owner') return;
    if (!user?.isOwner) {
      setNav({ kind: 'friends' });
      return;
    }
    fetchOwnerOverview(users, servers, quests, giveaways)
      .then(setOwnerStats)
      .catch(() => {});
    fetchInquiries()
      .then(setOwnerInquiries)
      .catch(() => {});
    fetchUserReports()
      .then(setOwnerReports)
      .catch(() => {});
  }, [user?.isOwner, nav.kind, servers, users, quests, giveaways]);

  // Close context menus / modals on Escape or window click
  useEffect(() => {
    const closeMenu = () => {
      setContextMenu(null);
      setChannelContextMenu(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setContextMenu(null);
        setChannelContextMenu(null);
        setShowUserSettings(false);
        setShowBadgesModal(false);
        setShowCreateServer(false);
        setInviteServerId(null);
        setBoostServerId(null);
        setSettingsServerId(null);
        setGiftTarget(null);
      }
    };
    window.addEventListener('click', closeMenu);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('click', closeMenu);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  // Apply real-time presence staleness timeout across the entire app so closed tabs show offline
  const effectiveUsers = useMemo(() => {
    return users.map((u) => {
      if (user && u.id === user.id) {
        return { ...u, isOnline: user.status !== 'invisible' };
      }
      return {
        ...u,
        isOnline: isUserEffectivelyOnline(u, presenceNowMs),
      };
    });
  }, [users, user, presenceNowMs]);

  const userMap = useMemo(() => {
    const map = new Map<string, PublicUser>();
    for (const u of effectiveUsers) map.set(u.id, u);
    return map;
  }, [effectiveUsers]);

  // Compute unread & mention badges per channel and DM thread
  const channelUnreadMap = useMemo(() => {
    const map = new Map<string, { unread: boolean; mentions: number }>();
    if (!user) return map;
    const myHandle = `@${user.username.toLowerCase()}`;
    const activeChannelId = nav.kind === 'server' ? nav.channelId : '';
    for (const msg of serverRecentMsgs) {
      if (msg.targetId === activeChannelId) continue;
      if (msg.authorId === user.id) continue;
      const lastRead = lastReadMap[msg.targetId] || '';
      if (!lastRead || msg.createdAt > lastRead) {
        const prev = map.get(msg.targetId) || { unread: false, mentions: 0 };
        const lower = (msg.content || '').toLowerCase();
        const isMention = lower.includes(myHandle) || lower.includes('@everyone') || lower.includes('@here');
        map.set(msg.targetId, {
          unread: true,
          mentions: prev.mentions + (isMention ? 1 : 0),
        });
      }
    }
    return map;
  }, [serverRecentMsgs, lastReadMap, user, nav]);

  const unreadDmThreadIds = useMemo(() => {
    const set = new Set<string>();
    const activeThreadId = nav.kind === 'dm' ? nav.threadId : '';
    for (const t of dmThreads) {
      if (t.id === activeThreadId) continue;
      if (mutedChannelIds.includes(t.id)) continue;
      const lastRead = lastReadMap[t.id] || '';
      if (!lastRead || t.lastMessageAt > lastRead) {
        set.add(t.id);
      }
    }
    return set;
  }, [dmThreads, lastReadMap, mutedChannelIds, nav]);

  const mergedShopItems = useMemo(() => {
    const map = new Map<string, ShopItem>();
    for (const ext of EXTENDED_SHOP_ITEMS) {
      map.set(ext.id, { ...ext, createdAt: new Date().toISOString() });
    }
    for (const live of shopItems) {
      const ext = EXTENDED_SHOP_ITEMS.find((e) => e.id === live.id);
      map.set(
        live.id,
        ext
          ? {
              ...live,
              imageUrl: ext.imageUrl || live.imageUrl,
              tag: ext.tag || live.tag,
              bundleItems: ext.bundleItems || live.bundleItems,
              originalPrice: ext.originalPrice || live.originalPrice,
              priceInr: ext.priceInr,
              originalPriceInr: ext.originalPriceInr,
              comingSoon: ext.comingSoon,
            }
          : live
      );
    }
    return Array.from(map.values());
  }, [shopItems]);

  const acceptedFriends = useMemo(() => {
    if (!user) return [];
    return friendRequests
      .filter((r) => r.status === 'accepted')
      .map((r) => {
        const id = r.fromUserId === user.id ? r.toUserId : r.fromUserId;
        return userMap.get(id);
      })
      .filter((u): u is PublicUser => Boolean(u));
  }, [friendRequests, user, userMap]);

  // Squads are synced live via subscribeCoreCollections above

  const activeServer =
    nav.kind === 'server' || nav.kind === 'leaderboard' || (nav.kind === 'squads' && nav.serverId)
      ? servers.find((s) => s.id === (nav as { serverId?: string }).serverId) ?? null
      : null;
  const viewableChannels = useMemo(() => {
    if (!user || !activeServer) return [];
    return getViewableChannels(user, activeServer);
  }, [user, activeServer]);
  const activeChannel =
    nav.kind === 'server' && activeServer
      ? viewableChannels.find((c) => c.id === nav.channelId) ?? viewableChannels[0] ?? null
      : null;
  const activeDmThread =
    nav.kind === 'dm' ? dmThreads.find((t) => t.id === nav.threadId) ?? null : null;

  useEffect(() => {
    if (nav.kind !== 'server' || !activeServer || !user) return;
    if (viewableChannels.length === 0) return;
    if (!viewableChannels.some((c) => c.id === nav.channelId)) {
      setNav({ kind: 'server', serverId: activeServer.id, channelId: viewableChannels[0].id });
    }
  }, [nav, activeServer, user, viewableChannels]);

  const isHomeSection =
    nav.kind === 'friends' ||
    (nav.kind === 'squads' && !nav.serverId) ||
    nav.kind === 'dm' ||
    nav.kind === 'shop' ||
    nav.kind === 'quests' ||
    nav.kind === 'player' ||
    nav.kind === 'owner' ||
    nav.kind === 'contact' ||
    nav.kind === 'pricing' ||
    nav.kind === 'terms' ||
    nav.kind === 'privacy';

  // --- Multi-Person WebRTC Voice Room Engine (must stay above early returns) ---
  const cleanupVoiceConnections = useCallback(() => {
    voicePeersRef.current.forEach((pc) => {
      try {
        pc.close();
      } catch {
        // ignore
      }
    });
    voicePeersRef.current.clear();
    if (voiceLocalStreamRef.current) {
      voiceLocalStreamRef.current.getTracks().forEach((t) => t.stop());
      voiceLocalStreamRef.current = null;
    }
    voiceRemoteStreamsRef.current = {};
    setVoiceLocalStream(null);
    setVoiceRemoteStreams({});
    setVoiceSpeakingIds(new Set());
  }, []);

  const ensureVoicePeerConnection = useCallback(
    (channelId: string, myUid: string, peerId: string) => {
      const existing = voicePeersRef.current.get(peerId);
      if (existing) return existing;
      const pc = new RTCPeerConnection(VOICE_ICE_SERVERS);
      const local = voiceLocalStreamRef.current;
      if (local) {
        local.getTracks().forEach((track) => {
          pc.addTrack(track, local);
        });
      }
      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          void sendVoiceSignal(channelId, myUid, peerId, 'ice', ev.candidate.toJSON());
        }
      };
      pc.ontrack = (ev) => {
        const stream = ev.streams[0];
        if (!stream) return;
        voiceRemoteStreamsRef.current = { ...voiceRemoteStreamsRef.current, [peerId]: stream };
        setVoiceRemoteStreams({ ...voiceRemoteStreamsRef.current });
      };
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'closed' || pc.connectionState === 'failed') {
          pc.close();
          voicePeersRef.current.delete(peerId);
          const next = { ...voiceRemoteStreamsRef.current };
          delete next[peerId];
          voiceRemoteStreamsRef.current = next;
          setVoiceRemoteStreams(next);
        }
      };
      voicePeersRef.current.set(peerId, pc);
      return pc;
    },
    []
  );

  // Sync WebRTC mesh offers/answers/ICE whenever activeVoiceRoom or room participants change
  useEffect(() => {
    if (!activeVoiceRoom || !user?.id) return;
    const { channelId } = activeVoiceRoom;
    const myUid = user.id;

    const unsub = subscribeVoiceSignals(channelId, myUid, async (sig) => {
      if (!sig.fromUserId || sig.fromUserId === myUid) return;
      try {
        const parsed = JSON.parse(sig.payload);
        const pc = ensureVoicePeerConnection(channelId, myUid, sig.fromUserId);
        if (sig.kind === 'offer') {
          await pc.setRemoteDescription(new RTCSessionDescription(parsed));
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          await sendVoiceSignal(channelId, myUid, sig.fromUserId, 'answer', answer);
        } else if (sig.kind === 'answer') {
          if (pc.signalingState === 'have-local-offer') {
            await pc.setRemoteDescription(new RTCSessionDescription(parsed));
          }
        } else if (sig.kind === 'ice') {
          await pc.addIceCandidate(new RTCIceCandidate(parsed));
        }
      } catch {
        // ignore transient SDP/ICE races
      } finally {
        void deleteVoiceSignal(channelId, sig.id);
      }
    });

    return () => {
      unsub();
    };
  }, [activeVoiceRoom?.channelId, user?.id, ensureVoicePeerConnection]);

  // Initiate offers deterministically (higher uid offers to lower uid) when members join/leave
  useEffect(() => {
    if (!activeVoiceRoom || !user?.id) return;
    const { channelId } = activeVoiceRoom;
    const myUid = user.id;
    const members = voicePresence[channelId] || [];

    // Close connections for peers who left
    for (const [peerId, pc] of voicePeersRef.current.entries()) {
      if (!members.includes(peerId)) {
        pc.close();
        voicePeersRef.current.delete(peerId);
        const next = { ...voiceRemoteStreamsRef.current };
        delete next[peerId];
        voiceRemoteStreamsRef.current = next;
        setVoiceRemoteStreams(next);
      }
    }

    // Create connections for new peers
    members.forEach((peerId) => {
      if (peerId === myUid) return;
      if (voicePeersRef.current.has(peerId)) return;
      const pc = ensureVoicePeerConnection(channelId, myUid, peerId);
      if (myUid > peerId) {
        pc.createOffer()
          .then((offer) => pc.setLocalDescription(offer).then(() => offer))
          .then((offer) => sendVoiceSignal(channelId, myUid, peerId, 'offer', offer))
          .catch(() => {});
      }
    });
  }, [activeVoiceRoom?.channelId, voicePresence, user?.id, ensureVoicePeerConnection]);

  // Lightweight audio speaking level detector for active voice room
  useEffect(() => {
    if (!activeVoiceRoom || !user?.id) return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    let ctx: AudioContext | null = null;
    try {
      ctx = new AudioCtx();
    } catch {
      return;
    }
    const analysers = new Map<string, { analyser: AnalyserNode; data: Uint8Array<ArrayBuffer> }>();
    const attach = (id: string, stream: MediaStream | null) => {
      if (!ctx || !stream || stream.getAudioTracks().length === 0) return;
      if (analysers.has(id)) return;
      try {
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        analysers.set(id, { analyser, data: new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount)) });
      } catch {
        // ignore audio graph errors
      }
    };
    attach(user.id, voiceLocalStream);
    Object.entries(voiceRemoteStreams).forEach(([pid, stream]) => attach(pid, stream));

    const timer = window.setInterval(() => {
      const next = new Set<string>();
      analysers.forEach(({ analyser, data }, id) => {
        analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        const avg = sum / (data.length || 1);
        if (avg > 18) next.add(id);
      });
      setVoiceSpeakingIds((prev) => {
        if (prev.size === next.size && [...prev].every((v) => next.has(v))) return prev;
        return next;
      });
    }, 160);

    return () => {
      window.clearInterval(timer);
      ctx?.close().catch(() => {});
    };
  }, [activeVoiceRoom?.channelId, voiceLocalStream, voiceRemoteStreams, user?.id]);

  // Clean up voice room on unmount or logout
  useEffect(() => {
    return () => {
      const room = activeVoiceRoomRef.current;
      const uid = auth.currentUser?.uid;
      if (room && uid) {
        void leaveVoiceRoom(uid, room.serverId, room.channelId);
      }
      cleanupVoiceConnections();
    };
  }, [cleanupVoiceConnections]);

  if (booting) {
    return (
      <StrikeLoadingScreen
        statusText={bootStatus}
        onRetry={() => {
          setBootStatus('Retrying connection...');
          setBootAttempt((n) => n + 1);
        }}
        onSkipToSignIn={() => setBooting(false)}
      />
    );
  }

  if (!user) {
    if (publicPage === 'contact') {
      return (
        <ContactUsPage
          isAuthenticated={false}
          onNavigate={setPublicPage}
          onBack={() => setPublicPage(null)}
        />
      );
    }
    if (publicPage === 'pricing') {
      return (
        <PricingPage
          isAuthenticated={false}
          onNavigate={setPublicPage}
          onBack={() => setPublicPage(null)}
          onSelectPlan={() => setPublicPage(null)}
        />
      );
    }
    if (publicPage === 'terms') {
      return (
        <TermsPage
          isAuthenticated={false}
          onNavigate={setPublicPage}
          onBack={() => setPublicPage(null)}
        />
      );
    }
    if (publicPage === 'privacy') {
      return (
        <PrivacyPolicyPage
          isAuthenticated={false}
          onNavigate={setPublicPage}
          onBack={() => setPublicPage(null)}
        />
      );
    }
    return <AuthView onAuthenticated={applyBootstrap} onOpenPage={setPublicPage} />;
  }

  const contextServer = contextMenu ? servers.find((s) => s.id === contextMenu.serverId) ?? null : null;
  const channelCtxServer = channelContextMenu
    ? servers.find((s) => s.id === channelContextMenu.serverId) ?? null
    : null;
  const channelCtxChannel =
    channelCtxServer && channelContextMenu
      ? channelCtxServer.channels.find((c) => c.id === channelContextMenu.channelId) ?? null
      : null;
  const inviteServer = inviteServerId ? servers.find((s) => s.id === inviteServerId) ?? null : null;
  const boostTargetServer = boostServerId ? servers.find((s) => s.id === boostServerId) ?? null : null;
  const settingsServer = settingsServerId ? servers.find((s) => s.id === settingsServerId) ?? null : null;

  async function handleJoinOrLeaveVoice(srv: ServerItem, chId: string, chName: string) {
    if (!user) return;
    const currentlyHere = activeVoiceRoom?.channelId === chId;
    if (currentlyHere) {
      await handleLeaveVoiceRoom();
      return;
    }
    if (activeVoiceRoom) {
      await leaveVoiceRoom(user.id, activeVoiceRoom.serverId, activeVoiceRoom.channelId);
      cleanupVoiceConnections();
    }
    let stream: MediaStream | null = null;
    let listenOnlyNote: string | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    } catch {
      listenOnlyNote = 'Listen-only (no mic)';
    }
    voiceLocalStreamRef.current = stream;
    setVoiceLocalStream(stream);
    const nextRoom: ActiveVoiceRoom = {
      serverId: srv.id,
      serverName: srv.name,
      channelId: chId,
      channelName: chName,
      joinedAt: new Date().toISOString(),
      expanded: true,
      muted: !stream,
      deafened: false,
      videoEnabled: false,
      listenOnlyNote,
    };
    setActiveVoiceRoom(nextRoom);
    await joinVoiceRoom(user.id, srv.id, chId, {
      muted: nextRoom.muted,
      deafened: false,
      video: false,
    });
    playJoinVoiceSound();
    notify(listenOnlyNote ? `Joined ${chName} in listen-only mode` : `Connected to ${chName}`);
  }

  async function handleLeaveVoiceRoom() {
    const room = activeVoiceRoom;
    if (!room || !user) return;
    setActiveVoiceRoom(null);
    cleanupVoiceConnections();
    await leaveVoiceRoom(user.id, room.serverId, room.channelId);
    playLeaveVoiceSound();
    notify(`Left ${room.channelName}`);
  }

  async function handleToggleVoiceMute() {
    if (!activeVoiceRoom || !user) return;
    const nextMuted = !activeVoiceRoom.muted;
    if (voiceLocalStreamRef.current) {
      voiceLocalStreamRef.current.getAudioTracks().forEach((t) => {
        t.enabled = !nextMuted;
      });
    }
    const nextDeafened = nextMuted ? activeVoiceRoom.deafened : false;
    setActiveVoiceRoom((prev) =>
      prev ? { ...prev, muted: nextMuted, deafened: nextDeafened } : prev
    );
    await updateVoiceRoomState(user.id, activeVoiceRoom.serverId, activeVoiceRoom.channelId, {
      muted: nextMuted,
      deafened: nextDeafened,
      video: activeVoiceRoom.videoEnabled,
    });
  }

  async function handleToggleVoiceDeafen() {
    if (!activeVoiceRoom || !user) return;
    const nextDeafened = !activeVoiceRoom.deafened;
    const nextMuted = nextDeafened ? true : false;
    if (voiceLocalStreamRef.current) {
      voiceLocalStreamRef.current.getAudioTracks().forEach((t) => {
        t.enabled = !nextMuted;
      });
    }
    setActiveVoiceRoom((prev) =>
      prev ? { ...prev, deafened: nextDeafened, muted: nextMuted } : prev
    );
    await updateVoiceRoomState(user.id, activeVoiceRoom.serverId, activeVoiceRoom.channelId, {
      muted: nextMuted,
      deafened: nextDeafened,
      video: activeVoiceRoom.videoEnabled,
    });
  }

  async function handleToggleVoiceVideo() {
    if (!activeVoiceRoom || !user) return;
    const turningOn = !activeVoiceRoom.videoEnabled;
    if (turningOn) {
      try {
        const camStream = await navigator.mediaDevices.getUserMedia({ video: true });
        const camTrack = camStream.getVideoTracks()[0];
        if (!camTrack) return;
        let combined = voiceLocalStreamRef.current;
        if (combined) {
          combined.getVideoTracks().forEach((t) => {
            t.stop();
            combined!.removeTrack(t);
          });
          combined.addTrack(camTrack);
        } else {
          combined = new MediaStream([camTrack]);
          voiceLocalStreamRef.current = combined;
        }
        setVoiceLocalStream(new MediaStream(combined.getTracks()));
        voicePeersRef.current.forEach((pc, peerId) => {
          const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
          if (sender) {
            void sender.replaceTrack(camTrack);
          } else {
            pc.addTrack(camTrack, combined!);
            if (user.id > peerId) {
              pc.createOffer()
                .then((offer) => pc.setLocalDescription(offer).then(() => offer))
                .then((offer) => sendVoiceSignal(activeVoiceRoom.channelId, user.id, peerId, 'offer', offer))
                .catch(() => {});
            }
          }
        });
        setActiveVoiceRoom((prev) => (prev ? { ...prev, videoEnabled: true } : prev));
        await updateVoiceRoomState(user.id, activeVoiceRoom.serverId, activeVoiceRoom.channelId, {
          muted: activeVoiceRoom.muted,
          deafened: activeVoiceRoom.deafened,
          video: true,
        });
      } catch {
        notify('Camera permission denied or unavailable.', 'err');
      }
    } else {
      if (voiceLocalStreamRef.current) {
        voiceLocalStreamRef.current.getVideoTracks().forEach((t) => {
          t.stop();
          voiceLocalStreamRef.current!.removeTrack(t);
        });
        setVoiceLocalStream(new MediaStream(voiceLocalStreamRef.current.getTracks()));
      }
      setActiveVoiceRoom((prev) => (prev ? { ...prev, videoEnabled: false } : prev));
      await updateVoiceRoomState(user.id, activeVoiceRoom.serverId, activeVoiceRoom.channelId, {
        muted: activeVoiceRoom.muted,
        deafened: activeVoiceRoom.deafened,
        video: false,
      });
    }
  }

  async function handleToggleBlockUser(targetUserId: string) {
    if (!user) return;
    const wasBlocked = (user.preferences?.blockedUserIds || []).includes(targetUserId);
    const updated = await toggleBlockedUser(user, targetUserId);
    setUser(updated);
    notify(wasBlocked ? 'User unblocked.' : 'User blocked.');
  }

  // --- Handlers ---
  async function handleLogout() {
    if (activeVoiceRoom && user) {
      await leaveVoiceRoom(user.id, activeVoiceRoom.serverId, activeVoiceRoom.channelId);
      setActiveVoiceRoom(null);
      cleanupVoiceConnections();
    }
    await signOutStrike();
    setUser(null);
    setShowUserSettings(false);
    setMessages([]);
  }

  async function handleOpenDm(targetUserId: string) {
    if (!user) return;
    try {
      const thread = await openOrCreateDmThread(user.id, targetUserId, dmThreads);
      setDmThreads((prev) => (prev.some((t) => t.id === thread.id) ? prev : [thread, ...prev]));
      setNav({ kind: 'dm', threadId: thread.id });
      markTargetRead(thread.id);
      setMobileDrawerOpen(false);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not open direct message.', 'err');
    }
  }

  async function handleSendMessage(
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
  ) {
    if (!user || (nav.kind !== 'server' && nav.kind !== 'dm')) return;
    const targetType = nav.kind === 'server' ? 'channel' : 'dm';
    const serverId = nav.kind === 'server' ? nav.serverId : null;
    const targetId = nav.kind === 'server' ? nav.channelId : nav.threadId;
    try {
      const targetServer =
        targetType === 'channel' && serverId
          ? servers.find((s) => s.id === serverId) ?? null
          : null;
      if (targetServer && targetType === 'channel') {
        const targetCh = targetServer.channels.find((c) => c.id === targetId);
        if (!canSendInChannel(user, targetServer, targetCh)) {
          notify('You do not have permission to send messages in this channel.', 'err');
          return;
        }
      }
      // Real pre-message Auto-Mod check (strict block mode)
      if (targetServer && targetType === 'channel' && content.trim()) {
        const modRes = await checkAndEnforceAutoMod(user, targetServer, targetId, content);
        if (modRes.blocked) {
          notify(modRes.reason || 'Message blocked by Auto-Mod.', 'err');
          return;
        }
      }
      const res = await sendMessage(
        user,
        targetType,
        serverId,
        targetId,
        content,
        gifId,
        imageUrl,
        attachment,
        replyTo,
        threadMeta
      );
      setMessages((prev) => (prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]));
      prevMessageIdsRef.current.add(res.message.id);
      playMessageSentSound();
      setUser(res.user);
      // Real post-message XP / leveling / custom command hooks
      if (targetServer && targetType === 'channel' && content.trim() && !threadMeta?.threadParentId) {
        void runPostMessageBotHooks(res.user, targetServer, targetId, content);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to send message.', 'err');
    }
  }

  async function handleEditMessage(messageId: string, content: string) {
    if (nav.kind !== 'server' && nav.kind !== 'dm') return;
    const targetType = nav.kind === 'server' ? 'channel' : 'dm';
    const serverId = nav.kind === 'server' ? nav.serverId : null;
    const targetId = nav.kind === 'server' ? nav.channelId : nav.threadId;
    await editMessage(targetType, serverId, targetId, messageId, content);
  }

  async function handleDeleteMessage(messageId: string) {
    if (nav.kind !== 'server' && nav.kind !== 'dm') return;
    const targetType = nav.kind === 'server' ? 'channel' : 'dm';
    const serverId = nav.kind === 'server' ? nav.serverId : null;
    const targetId = nav.kind === 'server' ? nav.channelId : nav.threadId;
    await deleteMessage(targetType, serverId, targetId, messageId);
    setMessages((prev) => prev.filter((m) => m.id !== messageId));
  }

  async function handleToggleReaction(messageId: string, emoji: string) {
    if (!user || (nav.kind !== 'server' && nav.kind !== 'dm')) return;
    const targetType = nav.kind === 'server' ? 'channel' : 'dm';
    const serverId = nav.kind === 'server' ? nav.serverId : null;
    const targetId = nav.kind === 'server' ? nav.channelId : nav.threadId;
    const msg = messages.find((m) => m.id === messageId);
    if (!msg) return;
    const updated = await toggleMessageReaction(user.id, targetType, serverId, targetId, msg, emoji);
    playReactionSound();
    setMessages((prev) => prev.map((m) => (m.id === messageId ? updated : m)));
  }

  async function handleTogglePinMessage(messageId: string) {
    if (!user || (nav.kind !== 'server' && nav.kind !== 'dm')) return;
    const targetType = nav.kind === 'server' ? 'channel' : 'dm';
    const serverId = nav.kind === 'server' ? nav.serverId : null;
    const targetId = nav.kind === 'server' ? nav.channelId : nav.threadId;
    const msg = messages.find((m) => m.id === messageId);
    if (!msg) return;
    try {
      const updated = await togglePinMessage(user.id, targetType, serverId, targetId, msg);
      setMessages((prev) => prev.map((m) => (m.id === messageId ? updated : m)));
      notify(updated.pinned ? 'Message pinned.' : 'Message unpinned.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not update pin.', 'err');
    }
  }

  return (
    <div className="h-screen w-screen flex overflow-hidden bg-[#09090B] text-white select-none">
      {/* 1. Leftmost Server Rail (58px mobile / 72px desktop) */}
      <nav
        aria-label="Servers"
        className="w-[58px] sm:w-[72px] shrink-0 bg-[#070709] border-r border-white/[0.06] flex flex-col items-center py-3 gap-2 overflow-y-auto"
      >
        {/* Home / DMs Button */}
        <button
          type="button"
          onClick={() => {
            setNav({ kind: 'friends' });
            if (window.innerWidth < 768) {
              setMobileDrawerOpen(true);
            }
          }}
          className={`relative w-11 h-11 sm:w-12 sm:h-12 rounded-2xl flex items-center justify-center transition-all cursor-pointer ${
            isHomeSection
              ? 'ring-2 ring-[#FF6A00] rounded-xl'
              : 'hover:rounded-xl opacity-90 hover:opacity-100'
          }`}
          title="StrikeChat Home & DMs"
        >
          <StrikeMark size={38} />
          {unreadDmThreadIds.size > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 border-2 border-[#070709] text-[10px] font-bold text-white flex items-center justify-center">
              {unreadDmThreadIds.size}
            </span>
          )}
        </button>

        <div className="w-7 sm:w-8 h-px bg-white/10 my-1 shrink-0" />

        {/* Server Icons */}
        {servers.map((srv) => {
          const active = nav.kind === 'server' && nav.serverId === srv.id;
          return (
            <div key={srv.id} className="relative flex items-center justify-center w-full group">
              {active && (
                <span className="absolute left-0 w-1 h-8 rounded-r-full bg-[#FF6A00]" />
              )}
              <button
                type="button"
                onClick={() => {
                  const srvViewable = getViewableChannels(user, srv);
                  const firstText =
                    srvViewable.find((c) => c.type === 'text') ??
                    srvViewable[0] ??
                    srv.channels[0];
                  if (firstText) {
                    setNav({ kind: 'server', serverId: srv.id, channelId: firstText.id });
                  }
                  if (window.innerWidth < 768) {
                    setMobileDrawerOpen(true);
                  }
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setContextMenu({
                    x: Math.min(e.clientX, window.innerWidth - 220),
                    y: Math.min(e.clientY, window.innerHeight - 200),
                    serverId: srv.id,
                  });
                }}
                style={{ backgroundColor: srv.iconUrl ? 'transparent' : srv.iconColor }}
                className={`w-11 h-11 sm:w-12 sm:h-12 flex items-center justify-center font-display font-extrabold text-xs sm:text-sm overflow-hidden transition-all cursor-pointer ${
                  srv.iconColor.toLowerCase() === '#ffffff' ? 'text-zinc-950' : 'text-white'
                } ${
                  active
                    ? 'rounded-xl ring-2 ring-[#FF6A00]'
                    : 'rounded-3xl hover:rounded-xl hover:opacity-95'
                }`}
                title={`${srv.name} (Right-click for Invite, Boost, Settings)`}
              >
                {srv.iconUrl ? (
                  <img src={srv.iconUrl} alt={srv.name} className="w-full h-full object-cover" />
                ) : (
                  srv.icon
                )}
              </button>
            </div>
          );
        })}

        {/* Add / Join Server */}
        <button
          type="button"
          onClick={() => setShowCreateServer(true)}
          className="w-11 h-11 sm:w-12 sm:h-12 rounded-3xl hover:rounded-xl bg-[#141418] hover:bg-[#FF6A00] text-[#FF6A00] hover:text-white border border-white/[0.08] flex items-center justify-center transition-all cursor-pointer shrink-0"
          title="Create or Join a Server"
        >
          <Plus className="w-5 h-5" />
        </button>

        {/* Bottom quick links */}
        <div className="mt-auto pt-3 flex flex-col items-center gap-2 shrink-0">
          <div className="w-7 sm:w-8 h-px bg-white/10" />
          <button
            type="button"
            onClick={() => {
              setNav({ kind: 'shop' });
              setMobileDrawerOpen(false);
            }}
            className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
              nav.kind === 'shop'
                ? 'bg-[#FF6A00] text-white'
                : 'bg-[#141418] text-zinc-400 hover:text-white'
            }`}
            title="Sparks Shop"
          >
            <ShoppingBag className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setNav({ kind: 'quests' });
              setMobileDrawerOpen(false);
            }}
            className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
              nav.kind === 'quests'
                ? 'bg-[#FF6A00] text-white'
                : 'bg-[#141418] text-zinc-400 hover:text-white'
            }`}
            title="Quests & Giveaways"
          >
            <Gift className="w-4 h-4" />
          </button>
          {user.isOwner && (
            <button
              type="button"
              onClick={() => {
                setNav({ kind: 'owner' });
                setMobileDrawerOpen(false);
              }}
              className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                nav.kind === 'owner'
                  ? 'bg-[#FF6A00] text-white'
                  : 'bg-[#141418] text-zinc-400 hover:text-[#FF8A33]'
              }`}
              title="Owner Panel"
            >
              <Crown className="w-4 h-4" />
            </button>
          )}
        </div>
      </nav>

      {/* Mobile Navigation Backdrop */}
      {mobileDrawerOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/65 backdrop-blur-[2px] md:hidden"
          onClick={() => setMobileDrawerOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* 2. Secondary Navigation Sidebar (240px desktop / slide-over drawer mobile) */}
      <aside
        className={`${
          mobileDrawerOpen
            ? 'fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] shadow-2xl'
            : 'hidden'
        } md:static md:z-auto md:flex md:w-60 md:shadow-none flex-col shrink-0 bg-[#101014] border-r border-white/[0.06] min-h-0`}
      >
        {isHomeSection ? (
          <>
            <div className="h-14 shrink-0 px-4 border-b border-white/[0.07] flex items-center justify-between gap-2">
              <span className="font-display font-extrabold text-white tracking-tight text-lg">
                StrikeChat
              </span>
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 text-xs font-mono-tabular text-[#FF8A33]">
                  <SparkIcon className="w-3.5 h-3.5" />
                  {user.isOwner ? '∞' : user.sparks.toLocaleString()}
                </span>
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(false)}
                  className="md:hidden p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
                  aria-label="Close navigation menu"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-2.5 space-y-5">
              <div className="space-y-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setNav({ kind: 'friends' });
                    setMobileDrawerOpen(false);
                  }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                    nav.kind === 'friends'
                      ? 'bg-[#FF6A00]/15 text-white'
                      : 'text-zinc-400 hover:text-white hover:bg-white/[0.05]'
                  }`}
                >
                  <Users className="w-4 h-4 text-[#FF6A00]" />
                  <span>Friends</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNav({ kind: 'squads' });
                    setMobileDrawerOpen(false);
                  }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                    nav.kind === 'squads' && !nav.serverId
                      ? 'bg-[#FF6A00]/15 text-white'
                      : 'text-zinc-400 hover:text-white hover:bg-white/[0.05]'
                  }`}
                >
                  <Gamepad2 className="w-4 h-4 text-[#FF6A00]" />
                  <span>Squad Finder</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNav({ kind: 'shop' });
                    setMobileDrawerOpen(false);
                  }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                    nav.kind === 'shop'
                      ? 'bg-[#FF6A00]/15 text-white'
                      : 'text-zinc-400 hover:text-white hover:bg-white/[0.05]'
                  }`}
                >
                  <ShoppingBag className="w-4 h-4 text-[#FF6A00]" />
                  <span className="flex-1 text-left">Sparks Shop</span>
                  {pendingGifts.length > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-[#FF6A00] text-[10px] font-bold text-white leading-none">
                      {pendingGifts.length}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNav({ kind: 'quests' });
                    setMobileDrawerOpen(false);
                  }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                    nav.kind === 'quests'
                      ? 'bg-[#FF6A00]/15 text-white'
                      : 'text-zinc-400 hover:text-white hover:bg-white/[0.05]'
                  }`}
                >
                  <Gift className="w-4 h-4 text-[#FF6A00]" />
                  <span>Quests & Giveaways</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNav({ kind: 'player' });
                    setMobileDrawerOpen(false);
                  }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                    nav.kind === 'player'
                      ? 'bg-[#FF6A00]/15 text-white'
                      : 'text-zinc-400 hover:text-white hover:bg-white/[0.05]'
                  }`}
                >
                  <Zap className="w-4 h-4 text-[#FF6A00]" />
                  <span>Flare</span>
                </button>
                {user.isOwner && (
                  <button
                    type="button"
                    onClick={() => {
                      setNav({ kind: 'owner' });
                      setMobileDrawerOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                      nav.kind === 'owner'
                        ? 'bg-[#FF6A00]/15 text-white'
                        : 'text-zinc-400 hover:text-white hover:bg-white/[0.05]'
                    }`}
                  >
                    <Crown className="w-4 h-4 text-[#FF6A00]" />
                    <span>Owner Panel</span>
                  </button>
                )}
              </div>

              <div className="px-3 pt-3 border-t border-white/[0.06] flex flex-wrap gap-x-3 gap-y-1.5 text-[11px] text-zinc-500">
                {(
                  [
                    { id: 'contact', label: 'Contact' },
                    { id: 'pricing', label: 'Pricing' },
                    { id: 'terms', label: 'Terms' },
                    { id: 'privacy', label: 'Privacy' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setNav({ kind: item.id });
                      setMobileDrawerOpen(false);
                    }}
                    className={`cursor-pointer transition-colors ${
                      nav.kind === item.id ? 'text-[#FF8A33]' : 'hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div>
                <div className="px-3 mb-1.5 text-[11px] font-semibold text-zinc-500 flex items-center justify-between">
                  <span>Direct Messages</span>
                  <button
                    type="button"
                    onClick={() => {
                      setNav({ kind: 'friends' });
                      setMobileDrawerOpen(false);
                    }}
                    className="hover:text-white cursor-pointer"
                    title="Start a DM"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
                {dmThreads.length === 0 ? (
                  <p className="px-3 py-2 text-xs text-zinc-500">
                    No conversations yet. Message anyone from Friends or DMs.
                  </p>
                ) : (
                  <div className="space-y-0.5">
                    {dmThreads.map((thread) => {
                      const otherId = thread.participantIds.find((id) => id !== user.id) ?? user.id;
                      const other: PublicUser = userMap.get(otherId) ?? {
                        id: otherId,
                        username: otherId.slice(0, 8),
                        displayName: 'Strike Member',
                        avatar: '',
                        banner: '',
                        bio: '',
                        pronouns: '',
                        customStatus: '',
                        status: 'invisible',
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
                        createdAt: thread.createdAt,
                        stats: { messagesSent: 0, friendsAdded: 0, serversJoined: 0, profileUpdated: false },
                      };
                      const active = nav.kind === 'dm' && nav.threadId === thread.id;
                      const isUnread = unreadDmThreadIds.has(thread.id);
                      const isMuted = mutedChannelIds.includes(thread.id);
                      return (
                        <button
                          key={thread.id}
                          type="button"
                          onClick={() => {
                            setNav({ kind: 'dm', threadId: thread.id });
                            markTargetRead(thread.id);
                            setMobileDrawerOpen(false);
                          }}
                          className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                            active
                              ? 'bg-white/10 text-white'
                              : isMuted
                              ? 'text-zinc-500 opacity-65 hover:opacity-100 hover:bg-white/[0.04]'
                              : 'text-zinc-400 hover:text-white hover:bg-white/[0.05]'
                          }`}
                        >
                          <StrikeAvatar user={other} shopItems={mergedShopItems} size="sm" showPresence />
                          <div className="min-w-0 flex-1">
                            <div className={`text-xs truncate flex items-center gap-1.5 ${isUnread ? 'font-bold text-white' : 'font-medium text-white'}`}>
                              <span className="truncate">{other.displayName}</span>
                              {isMuted && <BellOff className="w-3 h-3 text-zinc-500 shrink-0" />}
                            </div>
                            <div className="text-[11px] text-zinc-500 truncate">
                              @{other.username}
                            </div>
                          </div>
                          {isUnread && (
                            <span className="w-2 h-2 rounded-full bg-[#FF6A00] shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </>
        ) : activeServer ? (
          <>
            <div className="h-14 shrink-0 px-4 border-b border-white/[0.07] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="font-display font-bold text-white text-sm truncate">
                  {activeServer.name}
                </div>
                <div className="text-[11px] font-mono-tabular text-zinc-500">
                  {activeServer.boostCount} boosts · {activeServer.memberIds.length} members
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setSettingsServerId(activeServer.id);
                    setMobileDrawerOpen(false);
                  }}
                  className="p-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
                  title="Server Settings"
                >
                  <Settings className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(false)}
                  className="md:hidden p-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
                  aria-label="Close channel menu"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="px-2.5 pt-2.5 pb-1 grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setInviteServerId(activeServer.id)}
                className="flex items-center justify-center gap-1 py-1.5 rounded-md bg-white/[0.05] hover:bg-white/10 text-xs font-medium text-zinc-200 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5 text-[#FF6A00]" />
                <span>Invite</span>
              </button>
              <button
                type="button"
                onClick={() => setBoostServerId(activeServer.id)}
                className="flex items-center justify-center gap-1 py-1.5 rounded-md bg-white/[0.05] hover:bg-[#FF6A00]/20 text-xs font-medium text-zinc-200 cursor-pointer"
              >
                <Rocket className="w-3.5 h-3.5 text-[#FF6A00]" />
                <span>Boost</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-2.5 space-y-5">
              {/* Server Highlights: Leaderboard & Squad Finder */}
              <div className="space-y-0.5 pb-2 border-b border-white/[0.06]">
                <button
                  type="button"
                  onClick={() => {
                    setNav({ kind: 'leaderboard', serverId: activeServer.id });
                    setMobileDrawerOpen(false);
                  }}
                  className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-sm transition-colors cursor-pointer ${
                    nav.kind === 'leaderboard'
                      ? 'bg-[#FF6A00]/15 text-white font-medium'
                      : 'text-zinc-400 hover:text-white hover:bg-white/[0.05]'
                  }`}
                >
                  <Trophy className="w-4 h-4 shrink-0 text-[#FF6A00]" />
                  <span className="truncate">Leaderboard</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNav({ kind: 'squads', serverId: activeServer.id });
                    setMobileDrawerOpen(false);
                  }}
                  className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-sm transition-colors cursor-pointer ${
                    nav.kind === 'squads' && nav.serverId === activeServer.id
                      ? 'bg-[#FF6A00]/15 text-white font-medium'
                      : 'text-zinc-400 hover:text-white hover:bg-white/[0.05]'
                  }`}
                >
                  <Gamepad2 className="w-4 h-4 shrink-0 text-[#FF6A00]" />
                  <span className="truncate">Squad Finder</span>
                </button>
              </div>

              {/* Text Channels */}
              <div>
                <div className="px-2 mb-1 text-[11px] font-semibold text-zinc-500">
                  Text Channels
                </div>
                <div className="space-y-0.5">
                  {activeServer.channels
                    .filter((c) => c.type === 'text' && canViewChannel(user, activeServer, c))
                    .map((ch) => {
                      const active = activeChannel?.id === ch.id;
                      const isRestricted = Boolean(ch.isPrivate || ch.everyoneCanView === false);
                      const isMuted =
                        mutedChannelIds.includes(ch.id) || mutedServerIds.includes(activeServer.id);
                      const unreadInfo = channelUnreadMap.get(ch.id);
                      const showUnreadDot = Boolean(unreadInfo?.unread && !active && !isMuted);
                      const mentionCount = !active ? unreadInfo?.mentions || 0 : 0;
                      return (
                        <button
                          key={ch.id}
                          type="button"
                          onClick={() => {
                            setNav({
                              kind: 'server',
                              serverId: activeServer.id,
                              channelId: ch.id,
                            });
                            markTargetRead(ch.id);
                            setMobileDrawerOpen(false);
                          }}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setContextMenu(null);
                            setChannelContextMenu({
                              x: Math.min(e.clientX, window.innerWidth - 230),
                              y: Math.min(e.clientY, window.innerHeight - 310),
                              serverId: activeServer.id,
                              channelId: ch.id,
                            });
                          }}
                          className={`group relative w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-sm transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#FF6A00]/15 text-white font-medium'
                              : isMuted
                              ? 'text-zinc-600 hover:text-zinc-300 hover:bg-white/[0.04]'
                              : showUnreadDot
                              ? 'text-white font-semibold hover:bg-white/[0.06]'
                              : 'text-zinc-400 hover:text-white hover:bg-white/[0.05]'
                          }`}
                        >
                          {showUnreadDot && (
                            <span className="absolute -left-1 top-1/2 -translate-y-1/2 w-1.5 h-3.5 rounded-r-full bg-white" />
                          )}
                          <ChannelIcon channel={ch} active={active} />
                          <span className="truncate flex-1 text-left">{ch.name}</span>
                          {isMuted && <BellOff className="w-3 h-3 shrink-0 text-zinc-600" />}
                          {isRestricted && (
                            <Lock className="w-3 h-3 shrink-0 text-amber-400/80" />
                          )}
                          {(activeServer.ownerId === user.id || user.isOwner) && (
                            <span
                              role="button"
                              tabIndex={0}
                              onClick={(e) => {
                                e.stopPropagation();
                                setSettingsInitialTab('engagement');
                                setSettingsPermChannelId(ch.id);
                                setSettingsIconPickerChannelId(null);
                                setSettingsServerId(activeServer.id);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.stopPropagation();
                                  setSettingsInitialTab('engagement');
                                  setSettingsPermChannelId(ch.id);
                                  setSettingsIconPickerChannelId(null);
                                  setSettingsServerId(activeServer.id);
                                }
                              }}
                              className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-white/10 text-zinc-400 hover:text-white transition-opacity shrink-0"
                              title="Manage Channel Permissions"
                            >
                              <Settings className="w-3.5 h-3.5" />
                            </span>
                          )}
                          {mentionCount > 0 && (
                            <span className="px-1.5 py-0.5 rounded-full bg-red-500 text-[10px] font-bold text-white leading-none shrink-0">
                              {mentionCount}
                            </span>
                          )}
                        </button>
                      );
                    })}
                </div>
              </div>

              {/* Forum Channels */}
              {activeServer.channels.some((c) => c.type === 'forum' && canViewChannel(user, activeServer, c)) && (
                <div>
                  <div className="px-2 mb-1 text-[11px] font-semibold text-zinc-500">
                    Forums
                  </div>
                  <div className="space-y-0.5">
                    {activeServer.channels
                      .filter((c) => c.type === 'forum' && canViewChannel(user, activeServer, c))
                      .map((ch) => {
                        const active = activeChannel?.id === ch.id;
                        const isMuted =
                          mutedChannelIds.includes(ch.id) || mutedServerIds.includes(activeServer.id);
                        const unreadInfo = channelUnreadMap.get(ch.id);
                        const mentionCount = !active ? unreadInfo?.mentions || 0 : 0;
                        return (
                          <button
                            key={ch.id}
                            type="button"
                            onClick={() => {
                              setNav({
                                kind: 'server',
                                serverId: activeServer.id,
                                channelId: ch.id,
                              });
                              markTargetRead(ch.id);
                              setMobileDrawerOpen(false);
                            }}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setContextMenu(null);
                              setChannelContextMenu({
                                x: Math.min(e.clientX, window.innerWidth - 230),
                                y: Math.min(e.clientY, window.innerHeight - 310),
                                serverId: activeServer.id,
                                channelId: ch.id,
                              });
                            }}
                            className={`group w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-sm transition-colors cursor-pointer ${
                              active
                                ? 'bg-[#FF6A00]/15 text-white font-medium'
                                : isMuted
                                ? 'text-zinc-600 hover:text-zinc-300 hover:bg-white/[0.04]'
                                : unreadInfo?.unread
                                ? 'text-white font-semibold hover:bg-white/[0.06]'
                                : 'text-zinc-400 hover:text-white hover:bg-white/[0.05]'
                            }`}
                          >
                            <ChannelIcon channel={ch} active={active} />
                            <span className="truncate flex-1 text-left">{ch.name}</span>
                            {isMuted && <BellOff className="w-3 h-3 shrink-0 text-zinc-600" />}
                            {(activeServer.ownerId === user.id || user.isOwner) && (
                              <span
                                role="button"
                                tabIndex={0}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSettingsInitialTab('engagement');
                                  setSettingsPermChannelId(ch.id);
                                  setSettingsIconPickerChannelId(null);
                                  setSettingsServerId(activeServer.id);
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.stopPropagation();
                                    setSettingsInitialTab('engagement');
                                    setSettingsPermChannelId(ch.id);
                                    setSettingsIconPickerChannelId(null);
                                    setSettingsServerId(activeServer.id);
                                  }
                                }}
                                className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-white/10 text-zinc-400 hover:text-white transition-opacity shrink-0"
                                title="Manage Channel Permissions"
                              >
                                <Settings className="w-3.5 h-3.5" />
                              </span>
                            )}
                            {mentionCount > 0 && (
                              <span className="px-1.5 py-0.5 rounded-full bg-red-500 text-[10px] font-bold text-white leading-none shrink-0">
                                {mentionCount}
                              </span>
                            )}
                          </button>
                        );
                      })}
                  </div>
                </div>
              )}

              {/* Voice Lounges (Live Multi-Person WebRTC) */}
              <div>
                <div className="px-2 mb-1 text-[11px] font-semibold text-zinc-500">
                  Voice Lounges
                </div>
                <div className="space-y-1">
                  {activeServer.channels
                    .filter((c) => c.type === 'voice' && canViewChannel(user, activeServer, c))
                    .map((ch) => {
                      const membersInRoom = voicePresence[ch.id] ?? [];
                      const amInRoom = activeVoiceRoom?.channelId === ch.id || membersInRoom.includes(user.id);
                      const isRestricted = Boolean(ch.isPrivate || ch.everyoneCanView === false);
                      const roomStates = voiceStates[ch.id] || {};
                      return (
                        <div key={ch.id}>
                          <button
                            type="button"
                            onClick={() => {
                              void handleJoinOrLeaveVoice(activeServer, ch.id, ch.name);
                            }}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setContextMenu(null);
                              setChannelContextMenu({
                                x: Math.min(e.clientX, window.innerWidth - 230),
                                y: Math.min(e.clientY, window.innerHeight - 310),
                                serverId: activeServer.id,
                                channelId: ch.id,
                              });
                            }}
                            className={`group w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md text-sm transition-colors cursor-pointer ${
                              amInRoom
                                ? 'bg-emerald-500/15 text-emerald-200 font-medium border border-emerald-500/25'
                                : 'text-zinc-400 hover:text-white hover:bg-white/[0.05]'
                            }`}
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <ChannelIcon channel={ch} active={amInRoom} />
                              <span className="truncate">{ch.name}</span>
                              {isRestricted && (
                                <Lock className="w-3 h-3 shrink-0 text-amber-400/80" />
                              )}
                            </span>
                            <span className="flex items-center gap-1.5 shrink-0">
                              {(activeServer.ownerId === user.id || user.isOwner) && (
                                <span
                                  role="button"
                                  tabIndex={0}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSettingsInitialTab('engagement');
                                    setSettingsPermChannelId(ch.id);
                                    setSettingsIconPickerChannelId(null);
                                    setSettingsServerId(activeServer.id);
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                      e.stopPropagation();
                                      setSettingsInitialTab('engagement');
                                      setSettingsPermChannelId(ch.id);
                                      setSettingsIconPickerChannelId(null);
                                      setSettingsServerId(activeServer.id);
                                    }
                                  }}
                                  className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-white/10 text-zinc-400 hover:text-white transition-opacity"
                                  title="Manage Voice Permissions"
                                >
                                  <Settings className="w-3.5 h-3.5" />
                                </span>
                              )}
                              {amInRoom && (
                                <span
                                  role="button"
                                  tabIndex={0}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void handleTakeScreenshot(null, `Voice: ${ch.name}`);
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                      e.stopPropagation();
                                      void handleTakeScreenshot(null, `Voice: ${ch.name}`);
                                    }
                                  }}
                                  className="p-1 rounded hover:bg-white/15 text-[#FF9D52] cursor-pointer"
                                  title="Take Screenshot of Voice Channel"
                                >
                                  <Camera className="w-3.5 h-3.5" />
                                </span>
                              )}
                              {membersInRoom.length > 0 && (
                                <span className="text-[11px] font-mono-tabular text-emerald-400">
                                  {membersInRoom.length}
                                </span>
                              )}
                            </span>
                          </button>
                          {membersInRoom.length > 0 && (
                            <div className="pl-7 pt-1 space-y-1">
                              {membersInRoom.map((uid) => {
                                const member = userMap.get(uid);
                                if (!member) return null;
                                const pState = roomStates[uid];
                                const speaking = voiceSpeakingIds.has(uid);
                                return (
                                  <div key={uid} className="flex items-center gap-2 text-xs text-zinc-300 pr-2">
                                    <span className={speaking ? 'ring-2 ring-emerald-400 rounded-full' : ''}>
                                      <StrikeAvatar user={member} shopItems={mergedShopItems} size="xs" />
                                    </span>
                                    <span className="truncate flex-1">{member.displayName}</span>
                                    {pState?.deafened && <HeadphoneOff className="w-3 h-3 text-red-400 shrink-0" />}
                                    {pState?.muted && !pState?.deafened && <MicOff className="w-3 h-3 text-red-400 shrink-0" />}
                                    {pState?.video && <Video className="w-3 h-3 text-[#FF8A33] shrink-0" />}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                </div>
              </div>
            </div>
          </>
        ) : null}

        {/* Discord-style Voice Connected Dock Bar */}
        {activeVoiceRoom && (
          <VoiceDockBar
            room={activeVoiceRoom}
            memberCount={(voicePresence[activeVoiceRoom.channelId] || [user.id]).length}
            onToggleExpand={() =>
              setActiveVoiceRoom((prev) => (prev ? { ...prev, expanded: !prev.expanded } : prev))
            }
            onToggleMute={() => void handleToggleVoiceMute()}
            onToggleDeafen={() => void handleToggleVoiceDeafen()}
            onToggleVideo={() => void handleToggleVoiceVideo()}
            onDisconnect={() => void handleLeaveVoiceRoom()}
          />
        )}

        {/* Bottom Current User Strip */}
        <div className="h-[60px] shrink-0 px-2.5 bg-[#0A0A0D] border-t border-white/[0.07] flex items-center justify-between gap-1">
          <button
            type="button"
            onClick={() => setShowUserSettings(true)}
            className="flex items-center gap-2 min-w-0 flex-1 text-left px-1.5 py-1 rounded-lg hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            <StrikeAvatar user={user} shopItems={mergedShopItems} size="sm" showPresence />
            <div className="min-w-0 flex-1">
              <StrikeName user={user} shopItems={mergedShopItems} showTags={false} className="text-xs" />
              {user.currentActivity ? (
                <GameActivityInline activity={user.currentActivity} />
              ) : (
                <div className="text-[11px] text-zinc-500 truncate">
                  {user.customStatus || `@${user.username}`}
                </div>
              )}
            </div>
          </button>
          {activeVoiceRoom && (
            <>
              <button
                type="button"
                onClick={() => void handleToggleVoiceMute()}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer shrink-0 ${
                  activeVoiceRoom.muted
                    ? 'bg-red-500/20 text-red-400'
                    : 'text-zinc-400 hover:text-white hover:bg-white/10'
                }`}
                title={activeVoiceRoom.muted ? 'Unmute Mic' : 'Mute Mic'}
              >
                {activeVoiceRoom.muted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => void handleToggleVoiceDeafen()}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer shrink-0 ${
                  activeVoiceRoom.deafened
                    ? 'bg-red-500/20 text-red-400'
                    : 'text-zinc-400 hover:text-white hover:bg-white/10'
                }`}
                title={activeVoiceRoom.deafened ? 'Undeafen' : 'Deafen'}
              >
                {activeVoiceRoom.deafened ? <HeadphoneOff className="w-4 h-4" /> : <Headphones className="w-4 h-4" />}
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setShowUserSettings(true)}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            title="User Settings & Edit Profile"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* 3. Main Viewport */}
      <main className="flex-1 min-w-0 min-h-0 flex flex-col select-text">
        {/* Persistent remote voice audio playback even when stage is minimized */}
        {activeVoiceRoom && (
          <VoiceRemoteAudioSink
            remoteStreams={voiceRemoteStreams}
            deafened={activeVoiceRoom.deafened}
          />
        )}
        {/* Expandable Live Multi-Person WebRTC Voice Lounge Stage */}
        {activeVoiceRoom && activeVoiceRoom.expanded && (
          <VoiceRoomStage
            room={activeVoiceRoom}
            currentUser={user}
            membersInRoom={(voicePresence[activeVoiceRoom.channelId] || [user.id])
              .map((uid) => userMap.get(uid))
              .filter((u): u is PublicUser => Boolean(u))}
            voiceStates={voiceStates[activeVoiceRoom.channelId] || {}}
            localStream={voiceLocalStream}
            remoteStreams={voiceRemoteStreams}
            speakingIds={voiceSpeakingIds}
            shopItems={mergedShopItems}
            onToggleMute={() => void handleToggleVoiceMute()}
            onToggleDeafen={() => void handleToggleVoiceDeafen()}
            onToggleVideo={() => void handleToggleVoiceVideo()}
            onMinimize={() =>
              setActiveVoiceRoom((prev) => (prev ? { ...prev, expanded: false } : prev))
            }
            onTakeScreenshot={() =>
              void handleTakeScreenshot(null, `Voice: ${activeVoiceRoom.channelName}`)
            }
            onDisconnect={() => void handleLeaveVoiceRoom()}
          />
        )}
        {nav.kind === 'friends' && (
          <FriendsView
            currentUser={user}
            users={effectiveUsers}
            friendRequests={friendRequests}
            dmThreads={dmThreads}
            shopItems={mergedShopItems}
            onSendFriendRequest={async (identifier) => {
              const res = await sendFriendRequest(user, identifier, friendRequests);
              setFriendRequests((prev) =>
                prev.some((r) => r.id === res.request.id) ? prev : [res.request, ...prev]
              );
              setUser(res.user);
              notify('Friend request sent.');
            }}
            onRespondRequest={async (requestId, action) => {
              const status = await respondToFriendRequest(requestId, action);
              setFriendRequests((prev) =>
                prev.map((r) => (r.id === requestId ? { ...r, status } : r))
              );
              if (action === 'accept') playFriendAcceptSound();
              notify(
                action === 'accept'
                  ? 'Friend request accepted.'
                  : action === 'decline'
                  ? 'Request declined.'
                  : 'Friend removed.'
              );
            }}
            onOpenDm={handleOpenDm}
            onOpenDmThread={(threadId) => {
              setNav({ kind: 'dm', threadId });
              markTargetRead(threadId);
              setMobileDrawerOpen(false);
            }}
            onOpenMobileMenu={() => setMobileDrawerOpen(true)}
          />
        )}

        {nav.kind === 'server' && activeServer && !activeChannel && (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center bg-[#0C0C10]">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className="md:hidden mb-4 inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/10 text-sm text-white cursor-pointer"
            >
              <Menu className="w-4 h-4" />
              <span>Open Menu</span>
            </button>
            <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center mb-3">
              <Lock className="w-6 h-6 text-amber-400" />
            </div>
            <h2 className="font-display font-bold text-lg text-white">No Visible Channels</h2>
            <p className="text-sm text-zinc-400 max-w-sm mt-1">
              All channels in {activeServer.name} are private to staff or specific roles.
            </p>
            {(activeServer.ownerId === user.id || user.isOwner) && (
              <button
                type="button"
                onClick={() => setSettingsServerId(activeServer.id)}
                className="mt-4 px-4 py-2 rounded-lg bg-[#FF6A00] hover:bg-[#FF7D24] text-sm font-semibold text-white cursor-pointer"
              >
                Open Server Settings
              </button>
            )}
          </div>
        )}

        {((nav.kind === 'server' && activeChannel) || nav.kind === 'dm') && (
          <ChatView
            currentUser={user}
            users={effectiveUsers}
            servers={servers}
            shopItems={mergedShopItems}
            messages={messages}
            loadingMessages={loadingMessages}
            targetType={nav.kind === 'server' ? 'channel' : 'dm'}
            server={activeServer}
            channel={activeChannel}
            dmThread={activeDmThread}
            canSend={nav.kind === 'dm' || canSendInChannel(user, activeServer, activeChannel)}
            isChannelMuted={
              nav.kind === 'server' && activeChannel
                ? mutedChannelIds.includes(activeChannel.id) || (activeServer ? mutedServerIds.includes(activeServer.id) : false)
                : nav.kind === 'dm' && activeDmThread
                ? mutedChannelIds.includes(activeDmThread.id)
                : false
            }
            onToggleMuteChannel={() => {
              const id = nav.kind === 'server' ? activeChannel?.id : activeDmThread?.id;
              if (id) {
                toggleMuteChannel(id);
                notify(
                  mutedChannelIds.includes(id)
                    ? 'Notifications unmuted.'
                    : 'Notifications muted.'
                );
              }
            }}
            blockedUserIds={user.preferences?.blockedUserIds || []}
            onToggleBlockUser={handleToggleBlockUser}
            onOpenReport={(target) => setReportTarget(target)}
            onOpenMobileMenu={() => setMobileDrawerOpen(true)}
            onSendMessage={handleSendMessage}
            onEditMessage={handleEditMessage}
            onDeleteMessage={handleDeleteMessage}
            onToggleReaction={handleToggleReaction}
            onTogglePinMessage={handleTogglePinMessage}
            onOpenInvite={activeServer ? () => setInviteServerId(activeServer.id) : undefined}
            onOpenBoost={activeServer ? () => setBoostServerId(activeServer.id) : undefined}
            onOpenServerSettings={
              activeServer ? () => setSettingsServerId(activeServer.id) : undefined
            }
            onStartDm={handleOpenDm}
            activeCall={activeCall}
            incomingCall={incomingCall}
            localStream={localStream}
            remoteStream={remoteStream}
            onStartCall={handleStartCall}
            onAcceptIncomingCall={handleAcceptIncomingCall}
            onDeclineIncomingCall={handleDeclineIncomingCall}
            onToggleCallMute={handleToggleCallMute}
            onToggleCallCamera={handleToggleCallCamera}
            onToggleCallScreenShare={handleToggleCallScreenShare}
            onHangUpCall={handleHangUpCall}
            onTakeScreenshot={handleTakeScreenshot}
            onOpenGiveaways={() => setNav({ kind: 'quests' })}
            botCatalog={botCatalog}
            onOpenBotProfile={
              activeServer
                ? (botId: string) => setBotProfileModal({ serverId: activeServer.id, botId })
                : undefined
            }
            onDrawGiveawayWinner={
              activeServer && activeChannel
                ? async (msg: MessageItem) => {
                    try {
                      const usersMap = Object.fromEntries(users.map((u) => [u.id, u]));
                      await drawGiveawayWinnerFromMessage(
                        user,
                        activeServer,
                        activeChannel.id,
                        msg,
                        usersMap
                      );
                      notify('Giveaway winner announced!');
                    } catch (err) {
                      notify(err instanceof Error ? err.message : 'Could not draw winner.', 'err');
                    }
                  }
                : undefined
            }
            onRunSlashCommand={
              activeServer && activeChannel
                ? async (input: string) => {
                    try {
                      const usersMap = Object.fromEntries(users.map((u) => [u.id, u]));
                      const res = await runSlashCommand(
                        user,
                        activeServer,
                        activeChannel.id,
                        input,
                        usersMap
                      );
                      if (res.updatedServer) {
                        setServers((prev) =>
                          prev.map((s) => (s.id === res.updatedServer!.id ? res.updatedServer! : s))
                        );
                      }
                      if (res.openBotDashboard) {
                        if (res.openBotDashboard.botId) {
                          const b = getBotById(res.openBotDashboard.botId);
                          if (b) {
                            window.history.replaceState(
                              null,
                              '',
                              getBotDashboardHash(res.openBotDashboard.serverId, b)
                            );
                          }
                          setDirectBotDash({
                            serverId: res.openBotDashboard.serverId,
                            botId: res.openBotDashboard.botId,
                          });
                        } else {
                          setSettingsServerId(res.openBotDashboard.serverId);
                        }
                      }
                    } catch (err) {
                      notify(err instanceof Error ? err.message : 'Command failed.', 'err');
                      throw err;
                    }
                  }
                : undefined
            }
          />
        )}

        {nav.kind === 'leaderboard' && activeServer && (
          <LeaderboardView
            server={activeServer}
            currentUser={user}
            shopItems={mergedShopItems}
            onStartDm={handleOpenDm}
          />
        )}

        {nav.kind === 'squads' && (
          <SquadFinderView
            currentUser={user}
            users={effectiveUsers}
            squads={squads}
            servers={servers}
            activeServer={nav.serverId ? activeServer : null}
            shopItems={mergedShopItems}
            onCreateSquad={async (payload) => {
              const sq = await createSquad(user, payload);
              setSquads((prev) => (prev.some((s) => s.id === sq.id) ? prev : [sq, ...prev]));
              notify(`Posted ${sq.game} squad!`);
            }}
            onJoinSquad={async (sq) => {
              const res = await joinOrRequestSquad(user, sq);
              setSquads((prev) => prev.map((s) => (s.id === sq.id ? res.squad : s)));
              notify(res.joined ? `Joined ${sq.game} squad!` : `Join request sent to the ${sq.game} squad host!`);
            }}
            onCancelRequest={async (squadId) => {
              const target = squads.find((s) => s.id === squadId);
              if (!target) return;
              const updated = await cancelSquadRequest(user.id, target);
              setSquads((prev) => prev.map((s) => (s.id === squadId ? updated : s)));
              notify('Join request canceled.');
            }}
            onRespondRequest={async (squadId, targetUserId, action) => {
              const target = squads.find((s) => s.id === squadId);
              if (!target) return;
              const updated = await respondSquadRequest(target, targetUserId, action);
              setSquads((prev) => prev.map((s) => (s.id === squadId ? updated : s)));
              notify(action === 'accept' ? 'Player accepted into your squad!' : 'Join request declined.');
            }}
            onKickMember={async (squadId, targetUserId) => {
              const target = squads.find((s) => s.id === squadId);
              if (!target) return;
              const updated = await kickSquadMember(target, targetUserId);
              setSquads((prev) => prev.map((s) => (s.id === squadId ? updated : s)));
              notify('Member kicked from squad.');
            }}
            onLeaveSquad={async (squadId) => {
              const target = squads.find((s) => s.id === squadId);
              if (!target) return;
              const res = await leaveSquad(user.id, target);
              if (res.deleted) setSquads((prev) => prev.filter((s) => s.id !== squadId));
              else if (res.squad) setSquads((prev) => prev.map((s) => (s.id === squadId ? res.squad! : s)));
              notify('Left squad.');
            }}
            onDeleteSquad={async (squadId) => {
              await deleteSquad(squadId);
              setSquads((prev) => prev.filter((s) => s.id !== squadId));
              notify('Squad closed.');
            }}
            onStartDm={handleOpenDm}
          />
        )}

        {nav.kind === 'shop' && (
          <ShopView
            currentUser={user}
            shopItems={mergedShopItems}
            pendingGifts={pendingGifts}
            onBuyItem={async (itemId) => {
              try {
                const item = mergedShopItems.find((i) => i.id === itemId);
                if (!item) return;
                const updated = await buyShopItem(user, item);
                setUser(updated);
                playShopPurchaseSound();
                notify(`Purchased ${item.name}.`);
              } catch (err) {
                notify(err instanceof Error ? err.message : 'Purchase failed.', 'err');
              }
            }}
            onEquipItem={async (category, itemId) => {
              const updated = await equipUserItem(user, category, itemId);
              setUser(updated);
              notify(itemId ? 'Equipped to your profile.' : 'Unequipped.');
            }}
            onGiftItem={(item) => setGiftTarget({ kind: 'shop', item })}
            onClaimGift={async (gift) => {
              try {
                const updated = await claimGift(user, gift);
                setUser(updated);
                playShopPurchaseSound();
                notify(`Claimed ${gift.itemName} from ${gift.senderName}!`);
              } catch (err) {
                notify(err instanceof Error ? err.message : 'Could not claim gift.', 'err');
              }
            }}
          />
        )}

        {nav.kind === 'quests' && (
          <QuestsView
            currentUser={user}
            quests={quests}
            giveaways={giveaways}
            shopItems={mergedShopItems}
            onClaimQuest={async (questId) => {
              try {
                const quest = quests.find((q) => q.id === questId);
                if (!quest) return;
                const res = await claimQuest(user, quest);
                setUser(res.user);
                playQuestClaimSound();
                notify(`Claimed +${res.reward} Sparks.`);
              } catch (err) {
                notify(err instanceof Error ? err.message : 'Could not claim quest.', 'err');
              }
            }}
            onEnterGiveaway={async (giveawayId) => {
              try {
                const gw = giveaways.find((g) => g.id === giveawayId);
                if (!gw) return;
                const updated = await enterGiveaway(user.id, gw);
                setGiveaways((prev) => prev.map((g) => (g.id === giveawayId ? updated : g)));
                notify('Entered giveaway.');
              } catch (err) {
                notify(err instanceof Error ? err.message : 'Could not enter.', 'err');
              }
            }}
            onSetActivity={async (gameName) => {
              const updated = await updateUserActivity(user, gameName);
              setUser(updated);
              notify(
                gameName
                  ? `Now tracking ${gameName} playtime!`
                  : 'Paused game tracking (progress saved).'
              );
            }}
          />
        )}

        {nav.kind === 'player' && (
          <PlayerView
            currentUser={user}
            onOpenContact={() => setNav({ kind: 'contact' })}
            onGiftPlan={(tier, name, priceInr) =>
              setGiftTarget({ kind: 'membership', tier, name, priceInr })
            }
          />
        )}

        {nav.kind === 'owner' && user.isOwner && (
          <OwnerPanelView
            currentUser={user}
            users={effectiveUsers}
            shopItems={shopItems}
            quests={quests}
            giveaways={giveaways}
            ownerPasscodeConfigured={ownerPasscodeConfigured}
            stats={ownerStats}
            onClaimOwner={async () => {
              notify('Owner access is managed automatically for the verified project owner email.', 'err');
            }}
            onCreateShopItem={async (data: {
              name: string;
              description: string;
              category: ShopCategory;
              priceSparks: number;
              rarity: ShopRarity;
              visualKey: string;
              playerOnly?: boolean;
            }) => {
              await createShopItem(data);
              notify('Shop item published.');
            }}
            onDeleteShopItem={async (itemId) => {
              await deleteShopItem(itemId);
              notify('Shop item removed.');
            }}
            onCreateQuest={async (data: {
              title: string;
              description: string;
              rewardSparks: number;
              actionType: QuestActionType;
              targetCount: number;
              targetGame?: string;
            }) => {
              await createQuest(data);
              notify('Quest added.');
            }}
            onToggleQuest={async (questId, active) => {
              await toggleQuest(questId, active);
              notify(active ? 'Quest reactivated.' : 'Quest ended.');
            }}
            onDeleteQuest={async (questId) => {
              await deleteQuest(questId);
              notify('Quest deleted.');
            }}
            onCreateGiveaway={async (data) => {
              await createGiveaway(data);
              notify('Giveaway launched.');
            }}
            onDrawGiveaway={async (giveawayId) => {
              try {
                const gw = giveaways.find((g) => g.id === giveawayId);
                if (!gw) return;
                const updated = await drawGiveawayWinner(gw, users);
                setGiveaways((prev) => prev.map((g) => (g.id === giveawayId ? updated : g)));
                notify(`Winner drawn: ${updated.winnerName}.`);
              } catch (err) {
                notify(err instanceof Error ? err.message : 'Could not draw winner.', 'err');
              }
            }}
            onDeleteGiveaway={async (giveawayId) => {
              await deleteGiveaway(giveawayId);
              notify('Giveaway removed.');
            }}
            onGrantSparks={async (userId, amount) => {
              const target = users.find((u) => u.id === userId);
              if (!target) return;
              await grantSparks(target, amount);
              notify(`Updated Sparks by ${amount >= 0 ? `+${amount}` : amount}.`);
            }}
            inquiries={ownerInquiries}
            onDeleteInquiry={async (inquiryId) => {
              await deleteInquiry(inquiryId);
              setOwnerInquiries((prev) => prev.filter((i) => i.id !== inquiryId));
              notify('Inquiry removed.');
            }}
            reports={ownerReports}
            onResolveReport={async (reportId) => {
              await resolveUserReport(reportId);
              setOwnerReports((prev) =>
                prev.map((r) => (r.id === reportId ? { ...r, status: 'resolved' } : r))
              );
              notify('Report marked resolved.');
            }}
            onDeleteReport={async (reportId) => {
              await deleteUserReport(reportId);
              setOwnerReports((prev) => prev.filter((r) => r.id !== reportId));
              notify('Report deleted.');
            }}
          />
        )}

        {nav.kind === 'contact' && (
          <ContactUsPage
            isAuthenticated={true}
            defaultName={user.displayName}
            defaultEmail={user.email || ''}
            onNavigate={(page) => setNav({ kind: page })}
            onBack={() => setNav({ kind: 'friends' })}
          />
        )}

        {nav.kind === 'pricing' && (
          <PricingPage
            isAuthenticated={true}
            isPlayer={user.isPlayer}
            onNavigate={(page) => setNav({ kind: page })}
            onBack={() => setNav({ kind: 'friends' })}
            onSelectPlan={() => setNav({ kind: 'player' })}
            onGiftPlan={(tier, name, priceInr) =>
              setGiftTarget({ kind: 'membership', tier, name, priceInr })
            }
          />
        )}

        {nav.kind === 'terms' && (
          <TermsPage
            isAuthenticated={true}
            onNavigate={(page) => setNav({ kind: page })}
            onBack={() => setNav({ kind: 'friends' })}
          />
        )}

        {nav.kind === 'privacy' && (
          <PrivacyPolicyPage
            isAuthenticated={true}
            onNavigate={(page) => setNav({ kind: page })}
            onBack={() => setNav({ kind: 'friends' })}
          />
        )}
      </main>

      {/* Right-click Server Context Menu */}
      {contextMenu && contextServer && (
        <div
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onClick={(e) => e.stopPropagation()}
          className="fixed z-50 w-52 py-1.5 rounded-xl bg-[#16161C] border border-white/15 shadow-2xl anim-strike-enter"
        >
          <div className="px-3 py-1.5 text-xs font-semibold text-zinc-400 border-b border-white/[0.07] truncate">
            {contextServer.name}
          </div>
          <button
            type="button"
            onClick={() => {
              setInviteServerId(contextServer.id);
              setContextMenu(null);
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-white hover:bg-[#FF6A00] transition-colors cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Invite Friends</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setBoostServerId(contextServer.id);
              setContextMenu(null);
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-white hover:bg-[#FF6A00] transition-colors cursor-pointer"
          >
            <Rocket className="w-3.5 h-3.5" />
            <span>Boost Server</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSettingsServerId(contextServer.id);
              setContextMenu(null);
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <Settings className="w-3.5 h-3.5" />
            <span>Server Settings</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const wasMuted = mutedServerIds.includes(contextServer.id);
              toggleMuteServer(contextServer.id);
              setContextMenu(null);
              notify(wasMuted ? `Unmuted ${contextServer.name}` : `Muted ${contextServer.name}`);
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            {mutedServerIds.includes(contextServer.id) ? (
              <Bell className="w-3.5 h-3.5 text-[#FF8A33]" />
            ) : (
              <BellOff className="w-3.5 h-3.5 text-zinc-400" />
            )}
            <span>
              {mutedServerIds.includes(contextServer.id) ? 'Unmute Server' : 'Mute Server'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              const nowIso = new Date().toISOString();
              contextServer.channels.forEach((ch) => markTargetRead(ch.id, nowIso));
              setContextMenu(null);
              notify(`Marked ${contextServer.name} as read.`);
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <CheckCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>Mark as Read</span>
          </button>
          {!contextServer.isOfficial && (
            <>
              <div className="my-1 h-px bg-white/[0.07]" />
              {contextServer.ownerId === user.id || user.isOwner ? (
                <button
                  type="button"
                  onClick={async () => {
                    await deleteServer(contextServer.id);
                    setServers((prev) => prev.filter((s) => s.id !== contextServer.id));
                    if (nav.kind === 'server' && nav.serverId === contextServer.id) {
                      setNav({ kind: 'friends' });
                    }
                    setContextMenu(null);
                    notify('Server deleted.');
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-red-400 hover:bg-red-500/15 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Server</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={async () => {
                    await leaveServer(contextServer, user.id, user);
                    setServers((prev) => prev.filter((s) => s.id !== contextServer.id));
                    if (nav.kind === 'server' && nav.serverId === contextServer.id) {
                      setNav({ kind: 'friends' });
                    }
                    setContextMenu(null);
                    notify('Left server.');
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-red-400 hover:bg-red-500/15 transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Leave Server</span>
                </button>
              )}
            </>
          )}
        </div>
      )}

      {/* Right-click Channel Context Menu */}
      {channelContextMenu && channelCtxServer && channelCtxChannel && (() => {
        const canManage = channelCtxServer.ownerId === user.id || user.isOwner;
        const isMuted = mutedChannelIds.includes(channelCtxChannel.id);
        const isPrivate = Boolean(
          channelCtxChannel.isPrivate || channelCtxChannel.everyoneCanView === false
        );
        const sendLocked = channelCtxChannel.everyoneCanSend === false;
        const isTextOrForum = channelCtxChannel.type === 'text' || channelCtxChannel.type === 'forum';
        return (
          <div
            style={{ left: channelContextMenu.x, top: channelContextMenu.y }}
            onClick={(e) => e.stopPropagation()}
            className="fixed z-50 w-56 py-1.5 rounded-xl bg-[#16161C] border border-white/15 shadow-2xl anim-strike-enter"
          >
            <div className="px-3 py-1.5 text-xs font-semibold text-zinc-400 border-b border-white/[0.07] truncate flex items-center gap-1.5">
              <ChannelIcon channel={channelCtxChannel} active={false} />
              <span className="truncate">{channelCtxChannel.name}</span>
            </div>
            {isTextOrForum && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    markTargetRead(channelCtxChannel.id, new Date().toISOString());
                    setChannelContextMenu(null);
                    notify(`Marked #${channelCtxChannel.name} as read.`);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <CheckCheck className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Mark as Read</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    toggleMuteChannel(channelCtxChannel.id);
                    setChannelContextMenu(null);
                    notify(
                      isMuted
                        ? `Unmuted #${channelCtxChannel.name}`
                        : `Muted #${channelCtxChannel.name}`
                    );
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  {isMuted ? (
                    <Bell className="w-3.5 h-3.5 text-[#FF8A33]" />
                  ) : (
                    <BellOff className="w-3.5 h-3.5 text-zinc-400" />
                  )}
                  <span>{isMuted ? 'Unmute Channel' : 'Mute Channel'}</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(channelCtxChannel.id);
                  notify('Channel ID copied.');
                } catch {
                  notify('Could not copy channel ID.', 'err');
                }
                setChannelContextMenu(null);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5 text-zinc-400" />
              <span>Copy Channel ID</span>
            </button>
            {canManage && (
              <>
                <div className="my-1 h-px bg-white/[0.07]" />
                <button
                  type="button"
                  onClick={() => {
                    setSettingsInitialTab('engagement');
                    setSettingsPermChannelId(channelCtxChannel.id);
                    setSettingsIconPickerChannelId(null);
                    setSettingsServerId(channelCtxServer.id);
                    setChannelContextMenu(null);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-white hover:bg-[#FF6A00] transition-colors cursor-pointer"
                >
                  <Shield className="w-3.5 h-3.5" />
                  <span>Manage Permissions</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const nextPrivate = !isPrivate;
                    setChannelContextMenu(null);
                    try {
                      const updated = await updateChannelPermissions(
                        channelCtxServer,
                        channelCtxChannel.id,
                        { isPrivate: nextPrivate, everyoneCanView: !nextPrivate }
                      );
                      setServers((prev) =>
                        prev.map((s) => (s.id === channelCtxServer.id ? updated : s))
                      );
                      notify(
                        nextPrivate
                          ? `#${channelCtxChannel.name} is now private.`
                          : `#${channelCtxChannel.name} is now public.`
                      );
                    } catch (err) {
                      notify(
                        err instanceof Error ? err.message : 'Failed to update visibility.',
                        'err'
                      );
                    }
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  {isPrivate ? (
                    <Unlock className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Lock className="w-3.5 h-3.5 text-amber-400" />
                  )}
                  <span>{isPrivate ? 'Make Channel Public' : 'Make Channel Private'}</span>
                </button>
                {isTextOrForum && (
                  <button
                    type="button"
                    onClick={async () => {
                      const nextCanSend = sendLocked;
                      setChannelContextMenu(null);
                      try {
                        const updated = await updateChannelPermissions(
                          channelCtxServer,
                          channelCtxChannel.id,
                          { everyoneCanSend: nextCanSend }
                        );
                        setServers((prev) =>
                          prev.map((s) => (s.id === channelCtxServer.id ? updated : s))
                        );
                        notify(
                          nextCanSend
                            ? `Unlocked messages in #${channelCtxChannel.name}.`
                            : `Locked messages in #${channelCtxChannel.name}.`
                        );
                      } catch (err) {
                        notify(
                          err instanceof Error ? err.message : 'Failed to update send lock.',
                          'err'
                        );
                      }
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-white hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    {sendLocked ? (
                      <Unlock className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Lock className="w-3.5 h-3.5 text-zinc-400" />
                    )}
                    <span>{sendLocked ? 'Unlock Sending' : 'Lock Sending (@everyone)'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setSettingsInitialTab('engagement');
                    setSettingsPermChannelId(null);
                    setSettingsIconPickerChannelId(channelCtxChannel.id);
                    setSettingsServerId(channelCtxServer.id);
                    setChannelContextMenu(null);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <Settings className="w-3.5 h-3.5 text-zinc-400" />
                  <span>Edit Channel Icon</span>
                </button>
                {channelCtxServer.channels.length > 1 && (
                  <>
                    <div className="my-1 h-px bg-white/[0.07]" />
                    <button
                      type="button"
                      onClick={async () => {
                        const targetSrv = channelCtxServer;
                        const chId = channelCtxChannel.id;
                        const chName = channelCtxChannel.name;
                        setChannelContextMenu(null);
                        try {
                          const updated = await deleteChannel(targetSrv, chId);
                          setServers((prev) =>
                            prev.map((s) => (s.id === targetSrv.id ? updated : s))
                          );
                          if (
                            nav.kind === 'server' &&
                            nav.serverId === targetSrv.id &&
                            nav.channelId === chId
                          ) {
                            const nextCh =
                              getViewableChannels(user, updated)[0] ?? updated.channels[0];
                            if (nextCh) {
                              setNav({ kind: 'server', serverId: targetSrv.id, channelId: nextCh.id });
                            } else {
                              setNav({ kind: 'friends' });
                            }
                          }
                          notify(`Deleted #${chName}.`);
                        } catch (err) {
                          notify(
                            err instanceof Error ? err.message : 'Failed to delete channel.',
                            'err'
                          );
                        }
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-red-400 hover:bg-red-500/15 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Channel</span>
                    </button>
                  </>
                )}
              </>
            )}
          </div>
        );
      })()}

      {/* Modals */}
      <UserSettingsModal
        open={showUserSettings}
        user={user}
        shopItems={mergedShopItems}
        allUsers={effectiveUsers}
        onToggleBlock={handleToggleBlockUser}
        onOpenBadges={() => setShowBadgesModal(true)}
        autoGameDetect={autoGameDetect}
        onClose={() => setShowUserSettings(false)}
        onUserUpdated={(updated) => setUser(updated)}
        onSaveProfile={async (updates) => {
          const updated = await updateUserProfile(user, updates);
          setUser(updated);
          notify('Profile saved.');
        }}
        onEquipItem={async (category, itemId) => {
          const updated = await equipUserItem(user, category, itemId);
          setUser(updated);
          notify(itemId ? 'Cosmetic equipped.' : 'Cosmetic removed.');
        }}
        onLogout={handleLogout}
      />

      <BadgesModal
        open={showBadgesModal}
        user={user}
        onClose={() => setShowBadgesModal(false)}
        onSaved={() => notify('Featured badges updated.')}
      />

      <GiftModal
        target={giftTarget}
        currentUser={user}
        users={effectiveUsers}
        friendIds={acceptedFriends.map((f) => f.id)}
        shopItems={mergedShopItems}
        onClose={() => setGiftTarget(null)}
        onConfirmGift={async (target, recipient, note) => {
          if (target.kind === 'shop') {
            const res = await sendShopItemGift(user, recipient, target.item, note, dmThreads);
            setUser(res.sender);
            playShopPurchaseSound();
            notify(
              res.instant
                ? `Gifted ${target.item.name} directly to ${recipient.displayName}!`
                : `Sent ${target.item.name} gift to ${recipient.displayName}!`
            );
          } else {
            await sendMembershipGift(user, recipient, target.tier, target.name, note, dmThreads);
            playShopPurchaseSound();
            notify(`Gifted ${target.name} membership to ${recipient.displayName}!`);
          }
          setGiftTarget(null);
        }}
      />

      <CreateServerModal
        open={showCreateServer}
        onClose={() => setShowCreateServer(false)}
        onCreate={async (name, description, iconColor) => {
          const res = await createServer(user, name, description, iconColor);
          setServers((prev) =>
            prev.some((s) => s.id === res.server.id) ? prev : [...prev, res.server]
          );
          setUser(res.user);
          setNav({
            kind: 'server',
            serverId: res.server.id,
            channelId: res.server.channels[0].id,
          });
          notify(`Created ${res.server.name}.`);
        }}
        onJoin={async (inviteCode) => {
          const res = await joinServerByInvite(user, inviteCode);
          setServers((prev) =>
            prev.some((s) => s.id === res.server.id) ? prev : [...prev, res.server]
          );
          setUser(res.user);
          const firstViewable =
            getViewableChannels(res.user, res.server)[0] ?? res.server.channels[0];
          if (firstViewable) {
            setNav({
              kind: 'server',
              serverId: res.server.id,
              channelId: firstViewable.id,
            });
          }
          notify(`Joined ${res.server.name}.`);
        }}
      />

      <InviteModal
        server={inviteServer}
        friends={acceptedFriends}
        shopItems={mergedShopItems}
        onClose={() => setInviteServerId(null)}
        onInviteFriend={async (serverId, friendId) => {
          const target = servers.find((s) => s.id === serverId);
          if (!target) return;
          await inviteFriendToServer(target, friendId);
          notify('Friend invited to server.');
        }}
      />

      <BoostModal
        server={boostTargetServer}
        user={user}
        onClose={() => setBoostServerId(null)}
        onBoost={async (serverId, useSparks) => {
          const target = servers.find((s) => s.id === serverId);
          if (!target) return;
          const res = await boostServer(target, user, useSparks);
          setServers((prev) => prev.map((s) => (s.id === serverId ? res.server : s)));
          setUser(res.user);
          notify(`Boosted ${res.server.name}!`);
        }}
        onOpenFlare={() => setNav({ kind: 'player' })}
      />

      {botProfileModal && (() => {
        const pSrv = servers.find((s) => s.id === botProfileModal.serverId);
        const pBot = getBotById(botProfileModal.botId);
        if (!pSrv || !pBot) return null;
        return (
          <BotProfileCard
            bot={pBot}
            server={pSrv}
            canEdit={pSrv.ownerId === user.id || user.isOwner}
            onClose={() => setBotProfileModal(null)}
            onCopySuccess={(t) => notify(t)}
            onOpenDashboard={(b, mod) => {
              setBotProfileModal(null);
              window.history.replaceState(null, '', getBotDashboardHash(pSrv.id, b));
              setDirectBotDash({ serverId: pSrv.id, botId: b.id, initialModule: mod });
            }}
          />
        );
      })()}

      <BotDashboardModal
        server={
          directBotDash
            ? servers.find((s) => s.id === directBotDash.serverId) ?? null
            : null
        }
        bot={
          directBotDash
            ? botCatalog.find((b) => b.id === directBotDash.botId) ?? null
            : null
        }
        currentUser={user}
        users={effectiveUsers}
        initialModule={directBotDash?.initialModule}
        canEdit={Boolean(
          directBotDash &&
            servers.some(
              (s) =>
                s.id === directBotDash.serverId &&
                (s.ownerId === user.id || user.isOwner)
            )
        )}
        onClose={() => {
          setDirectBotDash(null);
          if (window.location.hash.startsWith('#/dashboard/')) {
            window.history.replaceState(null, '', window.location.pathname + window.location.search);
          }
        }}
        onSaved={(updated) => {
          setServers((prev) =>
            prev.map((s) => (s.id === updated.id ? updated : s))
          );
        }}
        onNotify={notify}
      />

      <ServerSettingsModal
        server={settingsServer}
        currentUser={user}
        users={effectiveUsers}
        initialTab={settingsInitialTab}
        initialPermChannelId={settingsPermChannelId}
        initialIconPickerChannelId={settingsIconPickerChannelId}
        canEdit={Boolean(settingsServer && (settingsServer.ownerId === user.id || user.isOwner))}
        onClose={() => {
          setSettingsServerId(null);
          setSettingsInitialTab(undefined);
          setSettingsPermChannelId(null);
          setSettingsIconPickerChannelId(null);
        }}
        onUpdate={async (serverId, payload) => {
          await updateServer(serverId, payload);
          notify('Server updated.');
        }}
        onServerReplaced={(updated) => {
          setServers((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
        }}
        onNotify={notify}
        onCreateChannel={async (serverId, name, type, topic, icon) => {
          const target = servers.find((s) => s.id === serverId);
          if (!target) return;
          const updated = await createChannel(target, name, type, topic, icon);
          setServers((prev) => prev.map((s) => (s.id === serverId ? updated : s)));
          notify(`Created channel ${name}.`);
        }}
        onUpdateChannelIcon={async (serverId, channelId, icon) => {
          const target = servers.find((s) => s.id === serverId);
          if (!target) return;
          const updated = await updateChannelIcon(target, channelId, icon);
          setServers((prev) => prev.map((s) => (s.id === serverId ? updated : s)));
          notify(icon ? 'Channel icon updated.' : 'Channel icon reset to default.');
        }}
        onUpdateChannelPermissions={async (serverId, channelId, perms) => {
          const target = servers.find((s) => s.id === serverId);
          if (!target) return;
          const updated = await updateChannelPermissions(target, channelId, perms);
          setServers((prev) => prev.map((s) => (s.id === serverId ? updated : s)));
          notify('Channel permissions updated.');
        }}
        onDeleteChannel={async (serverId, channelId) => {
          const target = servers.find((s) => s.id === serverId);
          if (!target) return;
          const updated = await deleteChannel(target, channelId);
          setServers((prev) => prev.map((s) => (s.id === serverId ? updated : s)));
          if (nav.kind === 'server' && nav.serverId === serverId && nav.channelId === channelId) {
            const nextCh = getViewableChannels(user, updated)[0] ?? updated.channels[0];
            if (nextCh) {
              setNav({ kind: 'server', serverId, channelId: nextCh.id });
            } else {
              setNav({ kind: 'friends' });
            }
          }
          notify('Channel removed.');
        }}
        onDeleteServer={async (serverId) => {
          await deleteServer(serverId);
          setServers((prev) => prev.filter((s) => s.id !== serverId));
          setNav({ kind: 'friends' });
          notify('Server deleted.');
        }}
        onLeaveServer={async (serverId) => {
          const target = servers.find((s) => s.id === serverId);
          if (!target) return;
          await leaveServer(target, user.id, user);
          setServers((prev) => prev.filter((s) => s.id !== serverId));
          setNav({ kind: 'friends' });
          notify('Left server.');
        }}
      />

      {/* Incoming DM Call Banner */}
      {incomingCall && (
        <IncomingCallBanner
          incoming={incomingCall}
          ringMuted={ringMuted}
          onToggleRingMute={() => {
            unlockCallAudio();
            setRingMuted((m) => !m);
          }}
          onAccept={handleAcceptIncomingCall}
          onDecline={handleDeclineIncomingCall}
        />
      )}

      {/* Screenshot Preview Modal */}
      <ScreenshotModal
        imageUrl={screenshot?.imageUrl ?? null}
        sourceLabel={screenshot?.sourceLabel ?? 'StrikeChat'}
        canSendToChat={nav.kind === 'server' || nav.kind === 'dm'}
        onClose={() => setScreenshot(null)}
        onSendToChat={async (caption, imageUrl) => {
          await handleSendMessage(caption, null, imageUrl);
          notify('Screenshot sent to chat.');
        }}
      />

      {/* Report User / Message Modal */}
      <ReportModal
        target={reportTarget}
        onClose={() => setReportTarget(null)}
        onSubmit={async (payload) => {
          await submitUserReport(user, payload);
          notify('Report submitted for moderation review.');
        }}
      />

      {/* Toast Feedback */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-[60] px-4 py-2.5 rounded-lg text-xs font-semibold shadow-xl border anim-strike-enter ${
            toast.tone === 'err'
              ? 'bg-red-950/95 border-red-500/40 text-red-200'
              : 'bg-[#16161C]/95 border-[#FF6A00]/50 text-white'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
