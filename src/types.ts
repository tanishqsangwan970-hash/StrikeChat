export type UserStatus = 'online' | 'idle' | 'dnd' | 'invisible';

export interface PublicUser {
  id: string;
  email?: string;
  username: string;
  displayName: string;
  avatar: string;
  banner: string;
  bio: string;
  pronouns: string;
  customStatus: string;
  phone?: string;
  preferences?: UserPreferences;
  currentActivity?: GameActivity | null;
  gamePlaySeconds?: Record<string, number>;
  status: UserStatus;
  isOnline: boolean;
  lastSeenAt?: string;
  isOwner: boolean;
  isPlayer: boolean;
  playerSince?: string;
  sparks: number;
  boostTokens: number;
  inventory: string[];
  equippedFrame: string | null;
  equippedBannerItem: string | null;
  equippedNameEffect: string | null;
  equippedBadge: string | null;
  equippedNameplate?: string | null;
  equippedEffect?: string | null;
  claimedQuests: Record<string, string>;
  createdAt: string;
  stats: {
    messagesSent: number;
    friendsAdded: number;
    serversJoined: number;
    profileUpdated: boolean;
  };
}

export interface GameActivity {
  name: string;
  startedAt: string;
}

export interface UserPreferences {
  dmFromServerMembers: boolean;
  filterMessageRequests: boolean;
  allowFriendRequests: boolean;
  desktopNotifications: boolean;
  soundEffects: boolean;
  showActivityStatus: boolean;
  analyticsOptOut: boolean;
  blockedUserIds?: string[];
}

export interface ActiveSessionInfo {
  id: string;
  deviceLabel: string;
  createdAt: string;
  lastActiveAt: string;
  isCurrent: boolean;
}

export interface Channel {
  id: string;
  serverId: string;
  name: string;
  topic: string;
  type: 'text' | 'voice' | 'forum';
  icon?: string;
  isPrivate?: boolean;
  everyoneCanView?: boolean;
  everyoneCanSend?: boolean;
  allowedViewRoleIds?: string[];
  allowedSendRoleIds?: string[];
  createdAt: string;
}

export interface ServerRule {
  id: string;
  title: string;
  description: string;
}

export interface BotPermissionDef {
  key: string;
  label: string;
  description: string;
  locked?: boolean;
  defaultEnabled: boolean;
}

export interface BotCommandDef {
  name: string;
  usage: string;
  description: string;
  adminOnly?: boolean;
}

export interface BotEmbedField {
  name: string;
  value: string;
  inline?: boolean;
}

export interface BotCustomCommand {
  id: string;
  trigger: string;
  response: string;
  matchType: 'exact' | 'contains' | 'slash';
  enabled: boolean;
}

export interface BotReactionRoleOption {
  id: string;
  emoji: string;
  label: string;
  roleColor: string;
}

export interface BotTicketOption {
  id: string;
  emoji: string;
  label: string;
  description: string;
}

export interface BotMusicTrack {
  id: string;
  title: string;
  artist: string;
  duration: string;
  requestedBy: string;
}

export interface BotAuditEntry {
  id: string;
  action: string;
  actor: string;
  detail: string;
  createdAt: string;
}

export interface BotSettingsMap {
  autoModEnabled?: boolean;
  antiLinks?: boolean;
  antiSpam?: boolean;
  strictDelete?: boolean;
  blockedWords?: string;
  slowmodeSeconds?: number;
  maxCapsPercent?: number;
  welcomeEnabled?: boolean;
  welcomeMessage?: string;
  welcomeTitle?: string;
  welcomeColor?: string;
  goodbyeEnabled?: boolean;
  goodbyeMessage?: string;
  levelUpAnnouncements?: boolean;
  xpPerMessage?: number;
  djVolume?: number;
  djOnly?: boolean;
  musicPlaying?: boolean;
  musicQueue?: BotMusicTrack[];
  giveawayDurationMins?: number;
  giveawayMaxEntrants?: number;
  giveawayPrize?: string;
  ticketPrefix?: string;
  ticketPanelTitle?: string;
  ticketPanelText?: string;
  ticketOptions?: BotTicketOption[];
  reactionRoleTitle?: string;
  reactionRoleText?: string;
  reactionRoles?: BotReactionRoleOption[];
  verifyTitle?: string;
  verifyText?: string;
  verifyButtonLabel?: string;
  panelTitle?: string;
  panelDescription?: string;
  panelColor?: string;
  panelFooter?: string;
  panelImageUrl?: string;
  panelButtonLabel?: string;
  panelFields?: BotEmbedField[];
  customCommands?: BotCustomCommand[];
  auditLog?: BotAuditEntry[];
  dailyBonus?: number;
  cooldownSeconds?: number;
}

export interface BotConfig {
  enabled: boolean;
  logChannelId: string;
  scope?: 'all' | 'selected';
  activeChannelIds?: string[];
  prefix: string;
  commandAccess: 'everyone' | 'owner';
  permissions: Record<string, boolean>;
  settings: BotSettingsMap;
  updatedAt: string;
}

export type BotDashboardModule =
  | 'overview'
  | 'panel_builder'
  | 'welcome'
  | 'automod'
  | 'leveling'
  | 'reaction_roles'
  | 'tickets'
  | 'music'
  | 'giveaways'
  | 'verification'
  | 'custom_commands'
  | 'permissions'
  | 'commands'
  | 'audit_log';

export interface BotCatalogItem {
  id: string;
  slug: string;
  name: string;
  tag: string;
  category: 'Moderation' | 'Music' | 'Leveling' | 'Fun & Games' | 'Utility' | 'Giveaways';
  description: string;
  websiteLabel: string;
  color: string;
  prefix: string;
  statusText: string;
  verified: boolean;
  modules: BotDashboardModule[];
  permissions: BotPermissionDef[];
  commands: BotCommandDef[];
  defaultSettings: BotSettingsMap;
}

export interface ServerWebhook {
  id: string;
  serverId: string;
  channelId: string;
  name: string;
  secret?: string;
  url?: string;
  createdBy: string;
  createdAt: string;
}

export interface ServerCustomEmoji {
  id: string;
  name: string;
  emoji?: string;
  imageUrl?: string;
}

export interface ServerSticker {
  id: string;
  name: string;
  emoji: string;
  imageUrl?: string;
}

export interface ServerSound {
  id: string;
  name: string;
  emoji: string;
  tone: string;
}

export interface ServerRole {
  id: string;
  name: string;
  color: string;
  permissions: string[];
}

export interface ServerItem {
  id: string;
  name: string;
  description: string;
  icon: string;
  iconColor: string;
  iconUrl?: string;
  banner?: string;
  bannerColor?: string;
  tag?: string;
  tags?: string[];
  ownerId: string;
  inviteCode: string;
  boostCount: number;
  memberIds: string[];
  channels: Channel[];
  rules?: ServerRule[];
  bots?: string[];
  botConfigs?: Record<string, BotConfig>;
  botStats?: Record<string, { xp: number; level: number; warns: number; invites: number }>;
  customEmojis?: ServerCustomEmoji[];
  stickers?: ServerSticker[];
  soundboard?: ServerSound[];
  roles?: ServerRole[];
  memberRoles?: Record<string, string[]>;
  isOfficial?: boolean;
  createdAt: string;
}

export interface LeaderboardEntry {
  rank: number;
  user: PublicUser;
  serverMessages: number;
  totalMessages: number;
  sparks: number;
  activityScore: number;
}

export interface SquadItem {
  id: string;
  serverId?: string | null;
  serverName?: string | null;
  voiceChannelId?: string | null;
  voiceChannelName?: string | null;
  creatorId: string;
  game: string;
  rank: string;
  region: string;
  maxSize: number;
  memberIds: string[];
  pendingMemberIds?: string[];
  note: string;
  status: 'open' | 'full';
  createdAt: string;
}

export interface MessageReaction {
  emoji: string;
  userIds: string[];
}

export interface MessageBotEmbed {
  title?: string;
  description?: string;
  color?: string;
  footer?: string;
  imageUrl?: string;
  fields?: BotEmbedField[];
}

export interface MessageBotPanel {
  kind: 'ticket' | 'reaction_roles' | 'verify' | 'poll' | 'giveaway' | 'music' | 'welcome' | 'level_up' | 'custom_embed' | 'automod_alert' | 'status';
  title?: string;
  buttonLabel?: string;
  ticketOptions?: BotTicketOption[];
  reactionRoles?: BotReactionRoleOption[];
  pollOptions?: string[];
  giveawayPrize?: string;
  giveawayEndsAt?: string;
  giveawayStatus?: 'active' | 'ended';
  giveawayWinner?: string;
  track?: BotMusicTrack;
}

export interface MessageBotMeta {
  botId: string;
  name: string;
  color: string;
  command?: string;
  verified?: boolean;
  embed?: MessageBotEmbed;
  panel?: MessageBotPanel;
}

export interface MessageAttachment {
  name: string;
  mimeType: string;
  size: number;
  dataUrl: string;
}

export interface MessageReplyRef {
  id: string;
  authorId: string;
  authorName: string;
  content: string;
}

export interface MessageItem {
  id: string;
  targetType: 'channel' | 'dm';
  targetId: string; // channelId or dmThreadId
  authorId: string;
  content: string;
  gifId?: string | null;
  imageUrl?: string | null;
  attachment?: MessageAttachment | null;
  replyTo?: MessageReplyRef | null;
  threadParentId?: string | null;
  threadTitle?: string | null;
  threadTag?: string | null;
  botMeta?: MessageBotMeta | null;
  reactions: MessageReaction[];
  pinned?: boolean;
  pinnedBy?: string | null;
  pinnedAt?: string;
  editedAt?: string;
  createdAt: string;
}

export interface DmThread {
  id: string;
  participantIds: string[];
  lastMessageAt: string;
  createdAt: string;
}

export interface FriendRequest {
  id: string;
  fromUserId: string;
  toUserId: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt: string;
}

export type ShopCategory =
  | 'frame'
  | 'banner'
  | 'name_effect'
  | 'badge'
  | 'boost'
  | 'nameplate'
  | 'effect'
  | 'bundle';
export type ShopRarity = 'common' | 'rare' | 'epic' | 'legendary';

export interface ShopItem {
  id: string;
  name: string;
  description: string;
  category: ShopCategory;
  priceSparks: number;
  originalPrice?: number;
  priceInr?: number;
  originalPriceInr?: number;
  comingSoon?: boolean;
  rarity: ShopRarity;
  visualKey: string;
  imageUrl?: string;
  tag?: string;
  bundleItems?: string[];
  playerOnly?: boolean;
  createdAt: string;
}

export type QuestActionType =
  | 'daily_checkin'
  | 'send_message'
  | 'join_server'
  | 'update_profile'
  | 'add_friend'
  | 'play_game'
  | 'custom';

export interface QuestItem {
  id: string;
  title: string;
  description: string;
  rewardSparks: number;
  actionType: QuestActionType;
  targetCount: number;
  targetGame?: string;
  active: boolean;
  createdAt: string;
}

export type GiveawayPrizeType = 'sparks' | 'item' | 'player';

export interface GiveawayItem {
  id: string;
  title: string;
  description: string;
  prizeType: GiveawayPrizeType;
  prizeAmount: number;
  prizeItemId?: string | null;
  endsAt: string;
  entrantIds: string[];
  winnerId?: string | null;
  winnerName?: string | null;
  status: 'active' | 'ended';
  createdAt: string;
}

export interface AppBootstrapPayload {
  user: PublicUser;
  users: PublicUser[];
  servers: ServerItem[];
  dmThreads: DmThread[];
  friendRequests: FriendRequest[];
  shopItems: ShopItem[];
  quests: QuestItem[];
  giveaways: GiveawayItem[];
  voicePresence: Record<string, string[]>;
  ownerPasscodeConfigured: boolean;
}

export interface ContactInquiry {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  createdAt: string;
}

export type ActiveNavView =
  | { kind: 'friends' }
  | { kind: 'squads'; serverId?: string }
  | { kind: 'dm'; threadId: string }
  | { kind: 'server'; serverId: string; channelId: string }
  | { kind: 'leaderboard'; serverId: string }
  | { kind: 'shop' }
  | { kind: 'quests' }
  | { kind: 'player' }
  | { kind: 'owner' }
  | { kind: 'contact' }
  | { kind: 'pricing' }
  | { kind: 'terms' }
  | { kind: 'privacy' };

export interface TypingUser {
  userId: string;
  displayName: string;
  channelId: string;
  updatedAtMs: number;
}

export interface VoicePeerState {
  muted: boolean;
  deafened: boolean;
  video: boolean;
}

export interface VoiceSignalMessage {
  id: string;
  fromUserId: string;
  toUserId: string;
  kind: 'offer' | 'answer' | 'ice';
  payload: string;
  createdAtMs: number;
}

export interface UserReport {
  id: string;
  reporterId: string;
  reporterName: string;
  targetUserId: string;
  targetUserName: string;
  messageId?: string | null;
  messageExcerpt?: string | null;
  serverId?: string | null;
  channelId?: string | null;
  reason: string;
  details: string;
  status: 'open' | 'resolved';
  createdAt: string;
}

export interface GiftItem {
  id: string;
  senderId: string;
  senderName: string;
  recipientId: string;
  kind: 'shop_item' | 'membership';
  itemId?: string | null;
  itemName: string;
  itemCategory?: ShopCategory | null;
  bundleItems?: string[];
  membershipTier?: 'flare_basic' | 'flare' | null;
  priceSparks: number;
  note: string;
  status: 'pending' | 'claimed';
  createdAt: string;
  claimedAt?: string;
}
