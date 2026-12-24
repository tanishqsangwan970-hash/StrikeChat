import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Check,
  ChevronRight,
  CreditCard,
  Flame,
  Gamepad2,
  Gift,
  KeyRound,
  Lock,
  LogOut,
  MessageSquare,
  Monitor,
  Pencil,
  Receipt,
  Rocket,
  Search,
  Shield,
  ShieldCheck,
  Smartphone,
  Trophy,
  Upload,
  User as UserIcon,
  Volume2,
  X,
} from 'lucide-react';
import type {
  ActiveSessionInfo,
  PublicUser,
  ShopItem,
  UserPreferences,
  UserStatus,
} from '../types';
import {
  getActiveSessionsInfo,
  updateUserAccount,
  updateUserActivity,
} from '../lib/firestoreStore';
import { getNameEffectClasses, PRESET_AVATARS, PRESET_BANNERS } from '../lib/assets';
import { BannerSurface, ProfileEffectOverlay, SparkIcon, StrikeAvatar, StrikeName } from './StrikeLogo';
import { GameActivityCard } from './GameActivityBadge';
import { ProfileBadgeRow } from './BadgesModal';
import type { AutoGameDetectState } from '../lib/autoGameDetect';
import { playTestSound } from '../lib/soundEffects';

type SettingsTab =
  | 'account'
  | 'profiles'
  | 'privacy'
  | 'messaging'
  | 'notifications'
  | 'flare'
  | 'boost'
  | 'subscriptions'
  | 'inventory';

type AccountAnchor = 'info' | 'security' | 'status';

const DEFAULT_PREFS: UserPreferences = {
  dmFromServerMembers: true,
  filterMessageRequests: true,
  allowFriendRequests: true,
  desktopNotifications: true,
  soundEffects: true,
  showActivityStatus: true,
  analyticsOptOut: false,
};

function readFileAsResizedDataUrl(
  file: File,
  target: 'avatar' | 'banner' = 'avatar'
): Promise<string> {
  const maxBytes = target === 'avatar' ? 220_000 : 320_000;
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result || '');
      // Preserve small animated GIFs directly so GIF avatars keep animating
      if (file.type === 'image/gif' && raw.length <= maxBytes && raw.startsWith('data:image/gif;base64,')) {
        resolve(raw);
        return;
      }
      const img = new Image();
      img.onload = () => {
        const dims = target === 'avatar' ? [420, 340, 260, 200] : [800, 640, 480];
        const qualities = [0.82, 0.72, 0.62, 0.5];
        for (const maxDim of dims) {
          const canvas = document.createElement('canvas');
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Could not process image.'));
            return;
          }
          ctx.fillStyle = '#09090B';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          for (const q of qualities) {
            const out = canvas.toDataURL('image/jpeg', q);
            if (out.length <= maxBytes) {
              resolve(out);
              return;
            }
          }
        }
        reject(new Error('Image is too large even after compression. Try a smaller photo.'));
      };
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.src = raw;
    };
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

function maskEmail(email: string): string {
  if (!email) return 'Not set';
  const [local, domain] = email.split('@');
  if (!domain) return '••••••••';
  const stars = '*'.repeat(Math.min(14, Math.max(6, local.length)));
  return `${stars}@${domain}`;
}

function maskPhone(phone: string): string {
  if (!phone) return 'Not added';
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 4) return '••••••••';
  return `${'*'.repeat(Math.max(6, digits.length - 4))}${digits.slice(-4)}`;
}

function ToggleRow({
  title,
  description,
  checked,
  disabled,
  onToggle,
}: {
  title: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onToggle: (next: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-6 py-4 border-b border-white/[0.06] last:border-b-0">
      <div className="min-w-0">
        <div className="text-sm font-medium text-white">{title}</div>
        <p className="text-xs text-zinc-400 mt-1 leading-relaxed">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onToggle(!checked)}
        className={`relative shrink-0 w-11 h-6 rounded-full transition-colors cursor-pointer disabled:opacity-50 ${
          checked ? 'bg-[#FF6A00]' : 'bg-zinc-700'
        }`}
      >
        <span
          className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  );
}

export function UserSettingsModal({
  open,
  user,
  shopItems,
  onClose,
  onUserUpdated,
  onSaveProfile,
  onEquipItem,
  onLogout,
  allUsers = [],
  onToggleBlock,
  onOpenBadges,
  autoGameDetect,
}: {
  open: boolean;
  user: PublicUser;
  shopItems: ShopItem[];
  allUsers?: PublicUser[];
  onToggleBlock?: (targetUserId: string) => Promise<void>;
  onOpenBadges?: () => void;
  autoGameDetect?: AutoGameDetectState;
  onClose: () => void;
  onUserUpdated: (updated: PublicUser) => void;
  onSaveProfile: (updates: Partial<PublicUser>) => Promise<void>;
  onEquipItem: (
    category: 'frame' | 'banner' | 'name_effect' | 'badge' | 'nameplate' | 'effect',
    itemId: string | null
  ) => Promise<void>;
  onLogout: () => Promise<void>;
}) {
  const [tab, setTab] = useState<SettingsTab>('account');
  const [accountSub, setAccountSub] = useState<AccountAnchor>('info');
  const [searchQuery, setSearchQuery] = useState('');

  // Reveal toggles for Account Info
  const [revealEmail, setRevealEmail] = useState(false);
  const [revealPhone, setRevealPhone] = useState(false);

  // Inline editors for Account Info & Password
  const [editingField, setEditingField] = useState<'none' | 'username' | 'email' | 'phone' | 'password'>('none');
  const [editUsername, setEditUsername] = useState(user.username);
  const [editEmail, setEditEmail] = useState(user.email || '');
  const [editPhone, setEditPhone] = useState(user.phone || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [accountBusy, setAccountBusy] = useState(false);
  const [accountError, setAccountError] = useState('');
  const [accountSuccess, setAccountSuccess] = useState('');

  // Logged-in sessions
  const [sessions, setSessions] = useState<ActiveSessionInfo[]>([]);
  const [showDevices, setShowDevices] = useState(false);
  const [loadingSessions, setLoadingSessions] = useState(false);

  // Preferences state
  const [prefsBusy, setPrefsBusy] = useState(false);
  const prefs: UserPreferences = { ...DEFAULT_PREFS, ...(user.preferences || {}) };

  // Profile editor state
  const [displayName, setDisplayName] = useState(user.displayName);
  const [username, setUsername] = useState(user.username);
  const [pronouns, setPronouns] = useState(user.pronouns);
  const [bio, setBio] = useState(user.bio);
  const [customStatus, setCustomStatus] = useState(user.customStatus);
  const [status, setStatus] = useState<UserStatus>(user.status);
  const [avatar, setAvatar] = useState(user.avatar);
  const [banner, setBanner] = useState(user.banner);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [profileSaved, setProfileSaved] = useState('');
  const [gameName, setGameName] = useState(user.currentActivity?.name || '');
  const [activityBusy, setActivityBusy] = useState(false);

  const prevOpenRef = useRef(false);
  const prevUserIdRef = useRef<string | null>(null);

  // Sync draft editor fields only when modal opens or active user changes,
  // never on background Firestore snapshots (which would wipe staged avatar uploads).
  useEffect(() => {
    const justOpened = open && !prevOpenRef.current;
    const userChanged = open && prevUserIdRef.current !== user.id;
    prevOpenRef.current = open;
    prevUserIdRef.current = user.id;
    if (!justOpened && !userChanged) return;
    setDisplayName(user.displayName);
    setUsername(user.username);
    setPronouns(user.pronouns);
    setBio(user.bio);
    setCustomStatus(user.customStatus);
    setStatus(user.status);
    setAvatar(user.avatar);
    setBanner(user.banner);
    setEditUsername(user.username);
    setEditEmail(user.email || '');
    setEditPhone(user.phone || '');
    setProfileError('');
    setProfileSaved('');
    setAccountError('');
    setAccountSuccess('');
  }, [open, user]);

  useEffect(() => {
    if (!open) return;
    setLoadingSessions(true);
    setSessions(getActiveSessionsInfo());
    setLoadingSessions(false);
  }, [open]);

  const navMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const match = (label: string, keywords = '') =>
      !q || label.toLowerCase().includes(q) || keywords.toLowerCase().includes(q);
    return {
      account: match('Account', 'username email phone password security devices status'),
      profiles: match('Profiles', 'avatar banner bio pronouns status decorations'),
      privacy: match('Data & Privacy', 'activity analytics data'),
      messaging: match('Messaging Permissions', 'dm messages friends requests'),
      notifications: match('Notifications', 'alerts sound desktop'),
      flare: match('Flare', 'membership plans 199 499 pricing'),
      boost: match('Server Boost', 'boost tokens perks'),
      subscriptions: match('Subscriptions', 'billing plan status'),
      inventory: match('Gift Inventory', 'shop items frames banners badges sparks'),
    };
  }, [searchQuery]);

  const [equipBusyKey, setEquipBusyKey] = useState<string | null>(null);

  const ownedByCategory = useMemo(() => {
    const byCat = {
      frame: [] as ShopItem[],
      banner: [] as ShopItem[],
      nameplate: [] as ShopItem[],
      effect: [] as ShopItem[],
      name_effect: [] as ShopItem[],
      badge: [] as ShopItem[],
    };
    for (const item of shopItems) {
      if (item.category === 'boost' || item.category === 'bundle') continue;
      if (!user.isOwner && !user.inventory.includes(item.id)) continue;
      if (item.category in byCat) {
        byCat[item.category as keyof typeof byCat].push(item);
      }
    }
    return byCat;
  }, [shopItems, user.inventory, user.isOwner]);

  const equippedNameplateItem = useMemo(
    () => shopItems.find((i) => i.id === user.equippedNameplate) ?? null,
    [shopItems, user.equippedNameplate]
  );
  const equippedEffectItem = useMemo(
    () => shopItems.find((i) => i.id === user.equippedEffect) ?? null,
    [shopItems, user.equippedEffect]
  );

  if (!open) return null;

  const jumpToAccountAnchor = (anchor: AccountAnchor) => {
    setTab('account');
    setAccountSub(anchor);
    requestAnimationFrame(() => {
      const el = document.getElementById(`strike-settings-${anchor}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  async function saveAccountField(payload: { username?: string; email?: string; phone?: string }) {
    setAccountBusy(true);
    setAccountError('');
    setAccountSuccess('');
    try {
      const updated = await updateUserAccount(user, payload);
      onUserUpdated(updated);
      setEditingField('none');
      setAccountSuccess('Account updated and saved permanently.');
    } catch (err) {
      setAccountError(err instanceof Error ? err.message : 'Failed to update account.');
    } finally {
      setAccountBusy(false);
    }
  }

  async function savePassword(e: React.FormEvent) {
    e.preventDefault();
    setAccountError('');
    setAccountSuccess('Your StrikeChat account is secured by Google Sign-In. Manage your password directly in your Google Account settings.');
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setEditingField('none');
  }

  async function revokeOtherDevices() {
    setAccountBusy(true);
    setAccountError('');
    setAccountSuccess('');
    try {
      setSessions(getActiveSessionsInfo());
      setAccountSuccess('Your current browser session stays permanently signed in.');
    } finally {
      setAccountBusy(false);
    }
  }

  async function updatePreference(key: keyof UserPreferences, value: boolean) {
    setPrefsBusy(true);
    try {
      const updated = await updateUserAccount(user, { preferences: { [key]: value } });
      onUserUpdated(updated);
    } finally {
      setPrefsBusy(false);
    }
  }

  async function handleSaveProfile() {
    setProfileError('');
    setProfileSaved('');
    setSavingProfile(true);
    try {
      await onSaveProfile({
        displayName,
        username,
        pronouns,
        bio,
        customStatus,
        status,
        avatar,
        banner,
      });
      setProfileSaved('Profile saved.');
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Failed to save profile.');
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleFileUpload(
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'avatar' | 'banner'
  ) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setProfileError('');
    setProfileSaved('');
    try {
      const dataUrl = await readFileAsResizedDataUrl(file, target);
      if (target === 'avatar') {
        setAvatar(dataUrl);
        setProfileSaved('Avatar ready — click Save Changes to apply it everywhere.');
      } else {
        setBanner(dataUrl);
        setProfileSaved('Banner ready — click Save Changes to apply it everywhere.');
      }
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Image upload failed.');
    }
  }

  const ownedItems = shopItems.filter((i) => {
    const isEquippable = i.category !== 'boost' && i.category !== 'bundle';
    if (!isEquippable) return false;
    return user.isOwner || user.inventory.includes(i.id);
  });

  async function handleEquipCosmetic(
    category: 'frame' | 'banner' | 'name_effect' | 'badge' | 'nameplate' | 'effect',
    itemId: string | null
  ) {
    setEquipBusyKey(`${category}:${itemId ?? 'none'}`);
    try {
      await onEquipItem(category, itemId);
    } finally {
      setEquipBusyKey(null);
    }
  }
  const previewUser: PublicUser = {
    ...user,
    displayName: displayName || user.displayName,
    username: username || user.username,
    pronouns,
    bio,
    customStatus,
    status,
    avatar,
    banner,
  };

  const tabTitles: Record<SettingsTab, string> = {
    account: 'Account',
    profiles: 'Profiles',
    privacy: 'Data & Privacy',
    messaging: 'Messaging Permissions',
    notifications: 'Notifications',
    flare: 'Flare',
    boost: 'Server Boost',
    subscriptions: 'Subscriptions',
    inventory: 'Gift Inventory',
  };

  const otherDeviceCount = sessions.filter((s) => !s.isCurrent).length;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-0 sm:p-5"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full h-full sm:h-[84vh] sm:max-h-[760px] sm:max-w-[1060px] bg-[#141418] sm:rounded-2xl border border-white/[0.1] flex overflow-hidden shadow-2xl anim-strike-enter"
      >
        {/* Left Navigation Rail (Discord-style) */}
        <aside className="w-52 sm:w-64 shrink-0 bg-[#0D0D11] border-r border-white/[0.07] flex flex-col">
          {/* Mini User Header + Edit Profiles */}
          <div className="p-4 pb-3">
            <button
              type="button"
              onClick={() => setTab('profiles')}
              className="w-full flex items-center gap-3 p-1.5 -m-1.5 rounded-xl hover:bg-white/[0.05] transition-colors text-left cursor-pointer"
            >
              <StrikeAvatar user={user} shopItems={shopItems} size="md" showPresence />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-white truncate leading-tight">
                  {user.displayName}
                </div>
                <div className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-white mt-0.5">
                  <span>Edit Profiles</span>
                  <Pencil className="w-3 h-3" />
                </div>
              </div>
            </button>

            {/* Search Settings */}
            <div className="relative mt-4">
              <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search"
                className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#09090B] border border-white/[0.08] text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-[#FF6A00]"
              />
            </div>
          </div>

          {/* Nav Links */}
          <nav className="flex-1 overflow-y-auto px-3 pb-4 space-y-0.5">
            {navMatches.account && (
              <div>
                <button
                  type="button"
                  onClick={() => jumpToAccountAnchor('info')}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors cursor-pointer ${
                    tab === 'account'
                      ? 'bg-white/[0.09] text-white'
                      : 'text-zinc-400 hover:text-white hover:bg-white/[0.04]'
                  }`}
                >
                  <UserIcon className="w-4 h-4 shrink-0" />
                  <span>Account</span>
                </button>
                {tab === 'account' && (
                  <div className="ml-5 pl-3 mt-1 mb-2 border-l border-white/[0.12] space-y-0.5">
                    {(
                      [
                        { id: 'info', label: 'Account Info' },
                        { id: 'security', label: 'Password & Security' },
                        { id: 'status', label: 'Account Status' },
                      ] as const
                    ).map((sub) => (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => jumpToAccountAnchor(sub.id)}
                        className={`w-full text-left px-2 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                          accountSub === sub.id
                            ? 'text-white bg-white/[0.05]'
                            : 'text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {sub.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {navMatches.profiles && (
              <button
                type="button"
                onClick={() => setTab('profiles')}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors cursor-pointer ${
                  tab === 'profiles'
                    ? 'bg-white/[0.09] text-white'
                    : 'text-zinc-400 hover:text-white hover:bg-white/[0.04]'
                }`}
              >
                <Pencil className="w-4 h-4 shrink-0" />
                <span>Profiles</span>
              </button>
            )}

            {onOpenBadges && (
              <button
                type="button"
                onClick={onOpenBadges}
                className="w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium text-zinc-400 hover:text-white hover:bg-white/[0.04] transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <Trophy className="w-4 h-4 shrink-0 text-[#FF8A33]" />
                  <span>Badges</span>
                </span>
                <ChevronRight className="w-3.5 h-3.5 opacity-60" />
              </button>
            )}

            {navMatches.privacy && (
              <button
                type="button"
                onClick={() => setTab('privacy')}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors cursor-pointer ${
                  tab === 'privacy'
                    ? 'bg-white/[0.09] text-white'
                    : 'text-zinc-400 hover:text-white hover:bg-white/[0.04]'
                }`}
              >
                <Shield className="w-4 h-4 shrink-0" />
                <span>Data &amp; Privacy</span>
              </button>
            )}

            {navMatches.messaging && (
              <button
                type="button"
                onClick={() => setTab('messaging')}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors cursor-pointer ${
                  tab === 'messaging'
                    ? 'bg-white/[0.09] text-white'
                    : 'text-zinc-400 hover:text-white hover:bg-white/[0.04]'
                }`}
              >
                <MessageSquare className="w-4 h-4 shrink-0" />
                <span>Messaging Permissions</span>
              </button>
            )}

            {navMatches.notifications && (
              <button
                type="button"
                onClick={() => setTab('notifications')}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors cursor-pointer ${
                  tab === 'notifications'
                    ? 'bg-white/[0.09] text-white'
                    : 'text-zinc-400 hover:text-white hover:bg-white/[0.04]'
                }`}
              >
                <Bell className="w-4 h-4 shrink-0" />
                <span>Notifications</span>
              </button>
            )}

            {(navMatches.flare ||
              navMatches.boost ||
              navMatches.subscriptions ||
              navMatches.inventory) && (
              <>
                <div className="my-3 mx-3 border-t border-white/[0.08]" />
                <div className="px-3 pb-1 text-[11px] font-semibold text-zinc-500">Billing</div>
              </>
            )}

            {navMatches.flare && (
              <button
                type="button"
                onClick={() => setTab('flare')}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors cursor-pointer ${
                  tab === 'flare'
                    ? 'bg-white/[0.09] text-white'
                    : 'text-zinc-400 hover:text-white hover:bg-white/[0.04]'
                }`}
              >
                <Flame className="w-4 h-4 shrink-0 text-[#FF6A00]" />
                <span>Flare</span>
              </button>
            )}

            {navMatches.boost && (
              <button
                type="button"
                onClick={() => setTab('boost')}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors cursor-pointer ${
                  tab === 'boost'
                    ? 'bg-white/[0.09] text-white'
                    : 'text-zinc-400 hover:text-white hover:bg-white/[0.04]'
                }`}
              >
                <Rocket className="w-4 h-4 shrink-0" />
                <span>Server Boost</span>
              </button>
            )}

            {navMatches.subscriptions && (
              <button
                type="button"
                onClick={() => setTab('subscriptions')}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors cursor-pointer ${
                  tab === 'subscriptions'
                    ? 'bg-white/[0.09] text-white'
                    : 'text-zinc-400 hover:text-white hover:bg-white/[0.04]'
                }`}
              >
                <Receipt className="w-4 h-4 shrink-0" />
                <span>Subscriptions</span>
              </button>
            )}

            {navMatches.inventory && (
              <button
                type="button"
                onClick={() => setTab('inventory')}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors cursor-pointer ${
                  tab === 'inventory'
                    ? 'bg-white/[0.09] text-white'
                    : 'text-zinc-400 hover:text-white hover:bg-white/[0.04]'
                }`}
              >
                <Gift className="w-4 h-4 shrink-0" />
                <span>Gift Inventory</span>
              </button>
            )}
          </nav>

          {/* Bottom Log Out */}
          <div className="p-3 border-t border-white/[0.07]">
            <button
              type="button"
              onClick={onLogout}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span>Log Out</span>
            </button>
          </div>
        </aside>

        {/* Right Main Content Pane */}
        <div className="flex-1 flex flex-col min-w-0 bg-[#141418]">
          {/* Header */}
          <div className="h-14 shrink-0 px-6 sm:px-8 border-b border-white/[0.07] flex items-center justify-between">
            <h2 className="font-display font-semibold text-base text-white">{tabTitles[tab]}</h2>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
              aria-label="Close settings"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto px-6 sm:px-10 py-8">
            {/* ACCOUNT TAB (mirrors attached screenshot) */}
            {tab === 'account' && (
              <div className="max-w-2xl space-y-10">
                {(accountError || accountSuccess) && (
                  <div
                    className={`px-4 py-2.5 rounded-lg text-xs font-medium border ${
                      accountError
                        ? 'bg-red-500/10 border-red-500/30 text-red-300'
                        : 'bg-[#FF6A00]/10 border-[#FF6A00]/30 text-[#FF9D52]'
                    }`}
                  >
                    {accountError || accountSuccess}
                  </div>
                )}

                {/* Account Info */}
                <section id="strike-settings-info">
                  <h3 className="font-display text-xl font-bold text-white mb-5">Account Info</h3>

                  <div className="space-y-5">
                    {/* Username Row */}
                    <div>
                      <div className="flex items-center justify-between gap-4">
                        <span className="text-sm font-medium text-zinc-200">Username</span>
                        <div className="flex items-center gap-4 min-w-0">
                          <span className="text-sm font-semibold text-white font-mono-tabular truncate">
                            {user.username}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setAccountError('');
                              setAccountSuccess('');
                              setEditUsername(user.username);
                              setEditingField(editingField === 'username' ? 'none' : 'username');
                            }}
                            className="px-4 py-1.5 rounded-md bg-white/[0.09] hover:bg-white/[0.15] text-xs font-semibold text-white transition-colors cursor-pointer shrink-0"
                          >
                            {editingField === 'username' ? 'Cancel' : 'Edit'}
                          </button>
                        </div>
                      </div>
                      {editingField === 'username' && (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            saveAccountField({ username: editUsername });
                          }}
                          className="mt-3 flex items-center gap-2 p-3 rounded-xl bg-[#0D0D11] border border-white/[0.08]"
                        >
                          <input
                            type="text"
                            maxLength={24}
                            value={editUsername}
                            onChange={(e) =>
                              setEditUsername(e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, ''))
                            }
                            placeholder="new_strike_id"
                            className="flex-1 px-3 py-2 rounded-lg bg-[#141418] border border-white/10 text-sm text-white font-mono-tabular focus:outline-none focus:border-[#FF6A00]"
                          />
                          <button
                            type="submit"
                            disabled={accountBusy}
                            className="px-4 py-2 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] disabled:opacity-60 text-xs font-semibold text-white cursor-pointer"
                          >
                            Save
                          </button>
                        </form>
                      )}
                    </div>

                    {/* Email Row */}
                    <div>
                      <div className="flex items-center justify-between gap-4">
                        <span className="text-sm font-medium text-zinc-200">Email</span>
                        <div className="flex items-center gap-4 min-w-0">
                          <div className="text-sm text-white flex items-center gap-2 min-w-0">
                            <span className="truncate font-medium">
                              {revealEmail ? user.email || 'Not set' : maskEmail(user.email || '')}
                            </span>
                            {user.email && (
                              <button
                                type="button"
                                onClick={() => setRevealEmail((v) => !v)}
                                className="text-xs font-medium text-[#FF8A33] hover:text-[#FF6A00] shrink-0 cursor-pointer"
                              >
                                {revealEmail ? 'Hide' : 'Reveal'}
                              </button>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setAccountError('');
                              setAccountSuccess('');
                              setEditEmail(user.email || '');
                              setEditingField(editingField === 'email' ? 'none' : 'email');
                            }}
                            className="px-4 py-1.5 rounded-md bg-white/[0.09] hover:bg-white/[0.15] text-xs font-semibold text-white transition-colors cursor-pointer shrink-0"
                          >
                            {editingField === 'email' ? 'Cancel' : 'Edit'}
                          </button>
                        </div>
                      </div>
                      {editingField === 'email' && (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            saveAccountField({ email: editEmail });
                          }}
                          className="mt-3 flex items-center gap-2 p-3 rounded-xl bg-[#0D0D11] border border-white/[0.08]"
                        >
                          <input
                            type="email"
                            required
                            maxLength={160}
                            value={editEmail}
                            onChange={(e) => setEditEmail(e.target.value)}
                            placeholder="you@gmail.com"
                            className="flex-1 px-3 py-2 rounded-lg bg-[#141418] border border-white/10 text-sm text-white focus:outline-none focus:border-[#FF6A00]"
                          />
                          <button
                            type="submit"
                            disabled={accountBusy}
                            className="px-4 py-2 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] disabled:opacity-60 text-xs font-semibold text-white cursor-pointer"
                          >
                            Save
                          </button>
                        </form>
                      )}
                    </div>

                    {/* Phone Number Row */}
                    <div>
                      <div className="flex items-center justify-between gap-4">
                        <span className="text-sm font-medium text-zinc-200">Phone Number</span>
                        <div className="flex items-center gap-4 min-w-0">
                          <div className="text-sm text-white flex items-center gap-2 min-w-0">
                            <span className="truncate font-medium font-mono-tabular">
                              {user.phone
                                ? revealPhone
                                  ? user.phone
                                  : maskPhone(user.phone)
                                : 'Not added'}
                            </span>
                            {user.phone && (
                              <button
                                type="button"
                                onClick={() => setRevealPhone((v) => !v)}
                                className="text-xs font-medium text-[#FF8A33] hover:text-[#FF6A00] shrink-0 cursor-pointer"
                              >
                                {revealPhone ? 'Hide' : 'Reveal'}
                              </button>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setAccountError('');
                              setAccountSuccess('');
                              setEditPhone(user.phone || '');
                              setEditingField(editingField === 'phone' ? 'none' : 'phone');
                            }}
                            className="px-4 py-1.5 rounded-md bg-white/[0.09] hover:bg-white/[0.15] text-xs font-semibold text-white transition-colors cursor-pointer shrink-0"
                          >
                            {editingField === 'phone' ? 'Cancel' : user.phone ? 'Edit' : 'Add'}
                          </button>
                        </div>
                      </div>
                      {editingField === 'phone' && (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            saveAccountField({ phone: editPhone });
                          }}
                          className="mt-3 flex items-center gap-2 p-3 rounded-xl bg-[#0D0D11] border border-white/[0.08]"
                        >
                          <input
                            type="tel"
                            maxLength={24}
                            value={editPhone}
                            onChange={(e) => setEditPhone(e.target.value)}
                            placeholder="+91 98765 43210 (leave blank to remove)"
                            className="flex-1 px-3 py-2 rounded-lg bg-[#141418] border border-white/10 text-sm text-white font-mono-tabular focus:outline-none focus:border-[#FF6A00]"
                          />
                          <button
                            type="submit"
                            disabled={accountBusy}
                            className="px-4 py-2 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] disabled:opacity-60 text-xs font-semibold text-white cursor-pointer"
                          >
                            Save
                          </button>
                        </form>
                      )}
                    </div>
                  </div>
                </section>

                <hr className="border-white/[0.08]" />

                {/* Password & Security */}
                <section id="strike-settings-security">
                  <h3 className="font-display text-xl font-bold text-white mb-5">
                    Password &amp; Security
                  </h3>

                  <div className="space-y-4">
                    {/* Password Row */}
                    <div>
                      <div className="flex items-center justify-between gap-4">
                        <span className="text-sm font-medium text-zinc-200">Password</span>
                        <button
                          type="button"
                          onClick={() => {
                            setAccountError('');
                            setAccountSuccess('');
                            setCurrentPassword('');
                            setNewPassword('');
                            setConfirmPassword('');
                            setEditingField(editingField === 'password' ? 'none' : 'password');
                          }}
                          className="px-4 py-1.5 rounded-md bg-white/[0.09] hover:bg-white/[0.15] text-xs font-semibold text-white transition-colors cursor-pointer"
                        >
                          {editingField === 'password' ? 'Cancel' : 'Edit'}
                        </button>
                      </div>
                      {editingField === 'password' && (
                        <form
                          onSubmit={savePassword}
                          className="mt-3 space-y-3 p-4 rounded-xl bg-[#0D0D11] border border-white/[0.08]"
                        >
                          <div className="flex items-center gap-2 text-xs text-zinc-400">
                            <KeyRound className="w-3.5 h-3.5 text-[#FF6A00]" />
                            <span>Your current device stays logged in after updating your password.</span>
                          </div>
                          <input
                            type="password"
                            required
                            value={currentPassword}
                            onChange={(e) => setCurrentPassword(e.target.value)}
                            placeholder="Current password"
                            className="w-full px-3 py-2 rounded-lg bg-[#141418] border border-white/10 text-sm text-white focus:outline-none focus:border-[#FF6A00]"
                          />
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <input
                              type="password"
                              required
                              minLength={6}
                              value={newPassword}
                              onChange={(e) => setNewPassword(e.target.value)}
                              placeholder="New password (6+ chars)"
                              className="w-full px-3 py-2 rounded-lg bg-[#141418] border border-white/10 text-sm text-white focus:outline-none focus:border-[#FF6A00]"
                            />
                            <input
                              type="password"
                              required
                              minLength={6}
                              value={confirmPassword}
                              onChange={(e) => setConfirmPassword(e.target.value)}
                              placeholder="Confirm new password"
                              className="w-full px-3 py-2 rounded-lg bg-[#141418] border border-white/10 text-sm text-white focus:outline-none focus:border-[#FF6A00]"
                            />
                          </div>
                          <button
                            type="submit"
                            disabled={accountBusy}
                            className="px-4 py-2 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] disabled:opacity-60 text-xs font-semibold text-white cursor-pointer"
                          >
                            Update Password
                          </button>
                        </form>
                      )}
                    </div>

                    {/* Logged-in Devices Row */}
                    <div>
                      <button
                        type="button"
                        onClick={() => setShowDevices((v) => !v)}
                        className="w-full flex items-center justify-between gap-4 py-1.5 text-left group cursor-pointer"
                      >
                        <span className="text-sm font-medium text-zinc-200 group-hover:text-white transition-colors">
                          Logged-in Devices
                        </span>
                        <span className="inline-flex items-center gap-2 text-sm text-zinc-400 group-hover:text-white transition-colors">
                          <span className="font-mono-tabular">
                            {loadingSessions
                              ? '...'
                              : `${sessions.length} ${sessions.length === 1 ? 'device' : 'devices'}`}
                          </span>
                          <ChevronRight
                            className={`w-4 h-4 transition-transform ${showDevices ? 'rotate-90' : ''}`}
                          />
                        </span>
                      </button>

                      {showDevices && (
                        <div className="mt-3 p-4 rounded-xl bg-[#0D0D11] border border-white/[0.08] space-y-3">
                          {sessions.length === 0 ? (
                            <p className="text-xs text-zinc-500">No active device records found.</p>
                          ) : (
                            <div className="space-y-2.5">
                              {sessions.map((ses) => {
                                const isMobile = /Android|iOS/.test(ses.deviceLabel);
                                return (
                                  <div
                                    key={ses.id}
                                    className="flex items-center justify-between gap-3 py-2 border-b border-white/[0.06] last:border-b-0"
                                  >
                                    <div className="flex items-center gap-3 min-w-0">
                                      {isMobile ? (
                                        <Smartphone className="w-4 h-4 text-zinc-400 shrink-0" />
                                      ) : (
                                        <Monitor className="w-4 h-4 text-zinc-400 shrink-0" />
                                      )}
                                      <div className="min-w-0">
                                        <div className="text-xs font-semibold text-white flex items-center gap-2">
                                          <span className="truncate">{ses.deviceLabel}</span>
                                          {ses.isCurrent && (
                                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#FF6A00]/20 text-[#FF9D52] font-semibold">
                                              This device
                                            </span>
                                          )}
                                        </div>
                                        <div className="text-[11px] text-zinc-500 mt-0.5">
                                          Last active{' '}
                                          {new Date(ses.lastActiveAt).toLocaleDateString([], {
                                            month: 'short',
                                            day: 'numeric',
                                            year: 'numeric',
                                          })}
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          {otherDeviceCount > 0 && (
                            <button
                              type="button"
                              disabled={accountBusy}
                              onClick={revokeOtherDevices}
                              className="mt-2 px-3.5 py-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-xs font-semibold text-red-300 transition-colors cursor-pointer"
                            >
                              Sign out all other devices ({otherDeviceCount})
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Persistent Login Assurance */}
                    <div className="mt-2 flex items-start gap-3 p-3.5 rounded-xl bg-[#0D0D11] border border-white/[0.07]">
                      <ShieldCheck className="w-4 h-4 text-[#FF6A00] shrink-0 mt-0.5" />
                      <div className="text-xs text-zinc-400 leading-relaxed">
                        <span className="text-zinc-200 font-medium">Persistent Sign-In Active:</span>{' '}
                        Your StrikeChat ID, friends, DMs, servers, and messages are saved permanently in
                        cloud storage, and your Google Sign-In session stays active across refreshes and
                        visits until you click Log Out.
                      </div>
                    </div>
                  </div>
                </section>

                <hr className="border-white/[0.08]" />

                {/* Account Status */}
                <section id="strike-settings-status">
                  <h3 className="font-display text-xl font-bold text-white mb-4">Account Status</h3>
                  <div className="p-5 rounded-xl bg-[#0D0D11] border border-white/[0.08] grid grid-cols-2 sm:grid-cols-3 gap-5 text-sm">
                    <div>
                      <div className="text-xs text-zinc-500">Standing</div>
                      <div className="text-emerald-400 font-semibold mt-1">Good Standing</div>
                    </div>
                    <div>
                      <div className="text-xs text-zinc-500">Role</div>
                      <div className="text-white font-semibold mt-1">
                        {user.isOwner ? 'Owner' : 'Member'}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-zinc-500">Membership</div>
                      <div className="text-white font-semibold mt-1">
                        {user.isPlayer ? 'Flare Active' : 'Free'}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-zinc-500">Sparks Balance</div>
                      <div className="text-[#FF8A33] font-mono-tabular font-semibold mt-1 flex items-center gap-1">
                        <SparkIcon className="w-3.5 h-3.5" />
                        <span>{user.isOwner ? '∞ Unlimited' : user.sparks.toLocaleString()}</span>
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-zinc-500">Boost Tokens</div>
                      <div className="text-white font-mono-tabular font-semibold mt-1">
                        {user.isOwner ? '∞ Unlimited' : user.boostTokens}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-zinc-500">Member Since</div>
                      <div className="text-zinc-200 font-mono-tabular mt-1">
                        {new Date(user.createdAt).toLocaleDateString([], {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </div>
                    </div>
                  </div>
                </section>
              </div>
            )}

            {/* PROFILES TAB */}
            {tab === 'profiles' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 max-w-4xl">
                <div className="lg:col-span-7 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-zinc-300 mb-1">
                        Display Name
                      </label>
                      <input
                        type="text"
                        maxLength={48}
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-[#0D0D11] border border-white/10 text-sm text-white focus:outline-none focus:border-[#FF6A00]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-300 mb-1">
                        StrikeChat ID
                      </label>
                      <input
                        type="text"
                        maxLength={24}
                        value={username}
                        onChange={(e) =>
                          setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, ''))
                        }
                        className="w-full px-3 py-2 rounded-lg bg-[#0D0D11] border border-white/10 text-sm text-white font-mono-tabular focus:outline-none focus:border-[#FF6A00]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-zinc-300 mb-1">
                        Pronouns
                      </label>
                      <input
                        type="text"
                        maxLength={32}
                        value={pronouns}
                        onChange={(e) => setPronouns(e.target.value)}
                        placeholder="he/him, she/her, they/them"
                        className="w-full px-3 py-2 rounded-lg bg-[#0D0D11] border border-white/10 text-sm text-white focus:outline-none focus:border-[#FF6A00]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-300 mb-1">
                        Presence Status
                      </label>
                      <select
                        value={status}
                        onChange={(e) => setStatus(e.target.value as UserStatus)}
                        className="w-full px-3 py-2 rounded-lg bg-[#0D0D11] border border-white/10 text-sm text-white focus:outline-none focus:border-[#FF6A00]"
                      >
                        <option value="online">Online</option>
                        <option value="idle">Idle</option>
                        <option value="dnd">Do Not Disturb</option>
                        <option value="invisible">Invisible</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1">
                      Custom Status
                    </label>
                    <input
                      type="text"
                      maxLength={60}
                      value={customStatus}
                      onChange={(e) => setCustomStatus(e.target.value)}
                      placeholder="Queueing ranked, chilling in Lounge..."
                      className="w-full px-3 py-2 rounded-lg bg-[#0D0D11] border border-white/10 text-sm text-white focus:outline-none focus:border-[#FF6A00]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1">
                      Bio (About Me)
                    </label>
                    <textarea
                      rows={3}
                      maxLength={260}
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      placeholder="Tell your squad a bit about yourself..."
                      className="w-full px-3 py-2 rounded-lg bg-[#0D0D11] border border-white/10 text-sm text-white focus:outline-none focus:border-[#FF6A00] resize-none"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-xs font-medium text-zinc-300">Avatar</span>
                      <label className="inline-flex items-center gap-1 text-xs text-[#FF8A33] hover:text-[#FF6A00] cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Upload image</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif"
                          className="hidden"
                          onChange={(e) => handleFileUpload(e, 'avatar')}
                        />
                      </label>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      {PRESET_AVATARS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => setAvatar(preset.url)}
                          className={`w-11 h-11 rounded-full overflow-hidden border-2 transition-colors cursor-pointer ${
                            avatar === preset.url
                              ? 'border-[#FF6A00]'
                              : 'border-transparent hover:border-white/30'
                          }`}
                          title={preset.label}
                        >
                          <img
                            src={preset.url}
                            alt={preset.label}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </button>
                      ))}
                    </div>

                    {ownedByCategory.frame.length > 0 && (
                      <div className="mt-3 pt-3 border-t border-white/[0.06]">
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-[11px] font-semibold text-zinc-400">
                            Avatar Decoration / Frame {user.isOwner ? '(Owner Free)' : '(Owned)'}
                          </span>
                          {user.equippedFrame && (
                            <button
                              type="button"
                              onClick={() => handleEquipCosmetic('frame', null)}
                              disabled={equipBusyKey !== null}
                              className="text-[11px] text-zinc-400 hover:text-white cursor-pointer"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                          {ownedByCategory.frame.map((item) => {
                            const active = user.equippedFrame === item.id;
                            return (
                              <button
                                key={item.id}
                                type="button"
                                disabled={equipBusyKey !== null}
                                onClick={() => handleEquipCosmetic('frame', active ? null : item.id)}
                                className={`flex items-center gap-2 p-2 rounded-lg border text-left transition-colors cursor-pointer disabled:opacity-50 ${
                                  active
                                    ? 'bg-[#FF6A00]/15 border-[#FF6A00] text-white'
                                    : 'bg-[#0D0D11] border-white/10 text-zinc-300 hover:border-white/25'
                                }`}
                              >
                                <div className="shrink-0">
                                  <StrikeAvatar
                                    user={previewUser}
                                    shopItems={shopItems}
                                    overrideFrameKey={item.visualKey}
                                    size="xs"
                                  />
                                </div>
                                <span className="text-[11px] font-medium truncate">{item.name}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-xs font-medium text-zinc-300">Banner</span>
                      <label className="inline-flex items-center gap-1 text-xs text-[#FF8A33] hover:text-[#FF6A00] cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Upload banner</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif"
                          className="hidden"
                          onChange={(e) => handleFileUpload(e, 'banner')}
                        />
                      </label>
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                      {PRESET_BANNERS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => setBanner(preset.url)}
                          className={`h-11 rounded-lg overflow-hidden border-2 transition-colors cursor-pointer ${
                            banner === preset.url
                              ? 'border-[#FF6A00]'
                              : 'border-white/10 hover:border-white/30'
                          }`}
                          title={preset.label}
                        >
                          {preset.url ? (
                            <img
                              src={preset.url}
                              alt={preset.label}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full bg-gradient-to-br from-zinc-900 to-[#2a1406]" />
                          )}
                        </button>
                      ))}
                    </div>

                    {ownedByCategory.banner.length > 0 && (
                      <div className="mt-3 pt-3 border-t border-white/[0.06]">
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-[11px] font-semibold text-zinc-400">
                            Shop Banners {user.isOwner ? '(Owner Free)' : '(Owned)'}
                          </span>
                          {user.equippedBannerItem && (
                            <button
                              type="button"
                              onClick={() => handleEquipCosmetic('banner', null)}
                              disabled={equipBusyKey !== null}
                              className="text-[11px] text-zinc-400 hover:text-white cursor-pointer"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                          {ownedByCategory.banner.map((item) => {
                            const active = user.equippedBannerItem === item.id;
                            return (
                              <button
                                key={item.id}
                                type="button"
                                disabled={equipBusyKey !== null}
                                onClick={() => handleEquipCosmetic('banner', active ? null : item.id)}
                                className={`relative h-12 rounded-lg overflow-hidden border-2 text-left transition-colors cursor-pointer disabled:opacity-50 ${
                                  active
                                    ? 'border-[#FF6A00]'
                                    : 'border-white/10 hover:border-white/30'
                                }`}
                                title={item.name}
                              >
                                <BannerSurface bannerItem={item} heightClass="h-full" />
                                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent flex items-end px-2 pb-1">
                                  <span className="text-[10px] font-semibold text-white truncate">
                                    {item.name}
                                  </span>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Owned Cosmetics Pickers: Nameplate, Profile Effect, Name Effect, Title */}
                  {(ownedByCategory.nameplate.length > 0 ||
                    ownedByCategory.effect.length > 0 ||
                    ownedByCategory.name_effect.length > 0 ||
                    ownedByCategory.badge.length > 0) ? (
                    <div className="pt-4 mt-4 border-t border-white/[0.08] space-y-4">
                      {ownedByCategory.nameplate.length > 0 && (
                        <div>
                          <div className="flex items-center justify-between mb-1.5">
                            <span className="text-xs font-medium text-zinc-300">
                              Nameplate {user.isOwner ? '(Owner Free)' : '(Owned)'}
                            </span>
                            {user.equippedNameplate && (
                              <button
                                type="button"
                                onClick={() => handleEquipCosmetic('nameplate', null)}
                                disabled={equipBusyKey !== null}
                                className="text-[11px] text-zinc-400 hover:text-white cursor-pointer"
                              >
                                Remove
                              </button>
                            )}
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {ownedByCategory.nameplate.map((item) => {
                              const active = user.equippedNameplate === item.id;
                              return (
                                <button
                                  key={item.id}
                                  type="button"
                                  disabled={equipBusyKey !== null}
                                  onClick={() => handleEquipCosmetic('nameplate', active ? null : item.id)}
                                  className={`relative h-11 rounded-lg overflow-hidden border-2 flex items-center px-3 transition-colors cursor-pointer disabled:opacity-50 ${
                                    active
                                      ? 'border-[#FF6A00]'
                                      : 'border-white/10 hover:border-white/30'
                                  }`}
                                >
                                  {item.imageUrl && (
                                    <>
                                      <img
                                        src={item.imageUrl}
                                        alt=""
                                        className="absolute inset-0 w-full h-full object-cover opacity-80"
                                      />
                                      <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/45 to-transparent" />
                                    </>
                                  )}
                                  <span className="relative z-10 text-xs font-semibold text-white truncate">
                                    {item.name}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {ownedByCategory.effect.length > 0 && (
                        <div>
                          <div className="flex items-center justify-between mb-1.5">
                            <span className="text-xs font-medium text-zinc-300">
                              Profile Effect {user.isOwner ? '(Owner Free)' : '(Owned)'}
                            </span>
                            {user.equippedEffect && (
                              <button
                                type="button"
                                onClick={() => handleEquipCosmetic('effect', null)}
                                disabled={equipBusyKey !== null}
                                className="text-[11px] text-zinc-400 hover:text-white cursor-pointer"
                              >
                                Remove
                              </button>
                            )}
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                            {ownedByCategory.effect.map((item) => {
                              const active = user.equippedEffect === item.id;
                              return (
                                <button
                                  key={item.id}
                                  type="button"
                                  disabled={equipBusyKey !== null}
                                  onClick={() => handleEquipCosmetic('effect', active ? null : item.id)}
                                  className={`relative h-14 rounded-lg overflow-hidden border-2 text-left transition-colors cursor-pointer disabled:opacity-50 ${
                                    active
                                      ? 'border-[#FF6A00]'
                                      : 'border-white/10 hover:border-white/30'
                                  }`}
                                >
                                  {item.imageUrl && (
                                    <img
                                      src={item.imageUrl}
                                      alt=""
                                      className="absolute inset-0 w-full h-full object-cover opacity-85"
                                    />
                                  )}
                                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent flex flex-col justify-between p-1.5">
                                    <span className="self-end px-1 py-0.5 rounded bg-black/65 border border-white/15 text-[8px] font-mono-tabular uppercase tracking-wider text-zinc-200">
                                      Loop FX
                                    </span>
                                    <span className="text-[10px] font-semibold text-white truncate">
                                      {item.name}
                                    </span>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {ownedByCategory.name_effect.length > 0 && (
                        <div>
                          <div className="flex items-center justify-between mb-1.5">
                            <span className="text-xs font-medium text-zinc-300">
                              Name Effect {user.isOwner ? '(Owner Free)' : '(Owned)'}
                            </span>
                            {user.equippedNameEffect && (
                              <button
                                type="button"
                                onClick={() => handleEquipCosmetic('name_effect', null)}
                                disabled={equipBusyKey !== null}
                                className="text-[11px] text-zinc-400 hover:text-white cursor-pointer"
                              >
                                Remove
                              </button>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {ownedByCategory.name_effect.map((item) => {
                              const active = user.equippedNameEffect === item.id;
                              return (
                                <button
                                  key={item.id}
                                  type="button"
                                  disabled={equipBusyKey !== null}
                                  onClick={() => handleEquipCosmetic('name_effect', active ? null : item.id)}
                                  className={`px-3 py-1.5 rounded-lg border text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                                    active
                                      ? 'bg-[#FF6A00]/15 border-[#FF6A00]'
                                      : 'bg-[#0D0D11] border-white/10 hover:border-white/25'
                                  }`}
                                >
                                  <span className={getNameEffectClasses(item.visualKey)}>{item.name}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {ownedByCategory.badge.length > 0 && (
                        <div>
                          <div className="flex items-center justify-between mb-1.5">
                            <span className="text-xs font-medium text-zinc-300">
                              Profile Title / Badge {user.isOwner ? '(Owner Free)' : '(Owned)'}
                            </span>
                            {user.equippedBadge && (
                              <button
                                type="button"
                                onClick={() => handleEquipCosmetic('badge', null)}
                                disabled={equipBusyKey !== null}
                                className="text-[11px] text-zinc-400 hover:text-white cursor-pointer"
                              >
                                Remove
                              </button>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {ownedByCategory.badge.map((item) => {
                              const active = user.equippedBadge === item.id;
                              return (
                                <button
                                  key={item.id}
                                  type="button"
                                  disabled={equipBusyKey !== null}
                                  onClick={() => handleEquipCosmetic('badge', active ? null : item.id)}
                                  className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                                    active
                                      ? 'bg-[#FF6A00]/15 border-[#FF6A00] text-white'
                                      : 'bg-[#0D0D11] border-white/10 text-zinc-300 hover:border-white/25'
                                  }`}
                                >
                                  {item.name} <span className="text-[#FF8A33]">· {item.visualKey}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="pt-3 border-t border-white/[0.06] text-[11px] text-zinc-500">
                      Frames, shop banners, nameplates, effects, and titles you buy in the Shop will appear here automatically.
                    </div>
                  )}

                  {profileError && <p className="text-xs text-red-400">{profileError}</p>}
                  {profileSaved && <p className="text-xs text-[#FF8A33]">{profileSaved}</p>}

                  <button
                    type="button"
                    disabled={savingProfile}
                    onClick={handleSaveProfile}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] disabled:opacity-60 text-sm font-semibold text-white cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span>{savingProfile ? 'Saving...' : 'Save Changes'}</span>
                  </button>

                  {/* Playing a Game (Auto-Detection + Manual Override) */}
                  <div className="pt-5 mt-5 border-t border-white/[0.08] space-y-3">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
                        <Gamepad2 className="w-4 h-4 text-[#FF6A00]" />
                        <span>Playing a Game (Shown Live on Your Profile)</span>
                      </div>
                      {onOpenBadges && (
                        <button
                          type="button"
                          onClick={onOpenBadges}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/[0.06] hover:bg-white/[0.12] text-[11px] font-semibold text-[#FF9D52] cursor-pointer"
                        >
                          <Trophy className="w-3 h-3" />
                          <span>View Badges</span>
                        </button>
                      )}
                    </div>
                    <div className="rounded-lg bg-[#0D0D11] border border-white/[0.07] px-3 py-2.5 space-y-1">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-medium text-zinc-200">Auto-Detection</span>
                        <span
                          className={`font-semibold ${
                            autoGameDetect?.connectedGamepad || autoGameDetect?.bridgeConnected
                              ? 'text-emerald-400'
                              : 'text-zinc-400'
                          }`}
                        >
                          {autoGameDetect?.bridgeConnected
                            ? 'Companion Bridge Active'
                            : autoGameDetect?.connectedGamepad
                            ? `Detected: ${autoGameDetect.connectedGamepad}`
                            : 'Listening for controller / bridge'}
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-500 leading-relaxed">
                        Controllers and companion apps update your profile automatically when activity status is enabled. Browser tabs cannot scan desktop PC programs directly, so you can also pick a game below.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {['Valorant', 'Minecraft', 'BGMI', 'GTA V', 'CS2', 'Apex Legends'].map(
                        (preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setGameName(preset)}
                            className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                              gameName === preset
                                ? 'bg-[#FF6A00] text-white'
                                : 'bg-white/[0.06] text-zinc-300 hover:bg-white/[0.12]'
                            }`}
                          >
                            {preset}
                          </button>
                        )
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        maxLength={64}
                        value={gameName}
                        onChange={(e) => setGameName(e.target.value)}
                        placeholder="Game name (e.g. Valorant)"
                        className="flex-1 px-3 py-2 rounded-lg bg-[#0D0D11] border border-white/10 text-sm text-white focus:outline-none focus:border-[#FF6A00]"
                      />
                      <button
                        type="button"
                        disabled={activityBusy || !gameName.trim()}
                        onClick={async () => {
                          setActivityBusy(true);
                          try {
                            const updated = await updateUserActivity(user, gameName.trim());
                            onUserUpdated(updated);
                          } finally {
                            setActivityBusy(false);
                          }
                        }}
                        className="px-3.5 py-2 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] disabled:opacity-50 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
                      >
                        Start
                      </button>
                      {user.currentActivity && (
                        <button
                          type="button"
                          disabled={activityBusy}
                          onClick={async () => {
                            setActivityBusy(true);
                            try {
                              const updated = await updateUserActivity(user, '');
                              onUserUpdated(updated);
                              setGameName('');
                            } finally {
                              setActivityBusy(false);
                            }
                          }}
                          className="px-3 py-2 rounded-lg bg-white/[0.08] hover:bg-white/15 text-xs font-semibold text-zinc-200 cursor-pointer"
                        >
                          Stop
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Live Animated Preview */}
                <div className="lg:col-span-5">
                  <div className="text-xs font-medium text-zinc-400 mb-2">Live Preview</div>
                  <div className="relative rounded-xl overflow-hidden bg-[#0D0D11] border border-white/10">
                    {equippedEffectItem && (
                      <ProfileEffectOverlay
                        effectKey={equippedEffectItem.visualKey}
                        imageUrl={equippedEffectItem.imageUrl}
                        previewMode
                      />
                    )}
                    <BannerSurface
                      bannerUrl={banner}
                      bannerItem={shopItems.find((i) => i.id === user.equippedBannerItem)}
                      heightClass="h-28"
                      animated
                    />
                    <div className="px-4 pb-5 -mt-10 relative z-10">
                      <div className="inline-flex rounded-full p-1 bg-[#0D0D11]">
                        <StrikeAvatar user={previewUser} shopItems={shopItems} size="xl" showPresence />
                      </div>
                      <div className="mt-3 relative rounded-xl bg-[#141418] border border-white/[0.08] p-3.5 overflow-hidden">
                        <div className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-transparent via-[#FF6A00] to-transparent anim-bio-shimmer" />
                        <div className="relative rounded-lg px-2 py-1.5 -mx-2 -mt-1 overflow-hidden">
                          {equippedNameplateItem?.imageUrl && (
                            <>
                              <img
                                src={equippedNameplateItem.imageUrl}
                                alt=""
                                className="absolute inset-0 w-full h-full object-cover opacity-75"
                              />
                              <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/40 to-transparent" />
                            </>
                          )}
                          <div className="relative z-10">
                            <StrikeName user={previewUser} shopItems={shopItems} className="text-lg" />
                            <div className="text-xs text-zinc-300 mt-0.5">
                              @{previewUser.username}
                              {previewUser.pronouns ? ` · ${previewUser.pronouns}` : ''}
                            </div>
                            <div className="mt-2">
                              <ProfileBadgeRow
                                user={previewUser}
                                max={6}
                                size="xs"
                                onClick={onOpenBadges}
                              />
                            </div>
                          </div>
                        </div>
                        {previewUser.customStatus && (
                          <p className="mt-2 text-xs text-zinc-300">{previewUser.customStatus}</p>
                        )}
                        <div className="mt-3 pt-3 border-t border-white/[0.07]">
                          <div className="text-[11px] font-semibold text-zinc-400 mb-1">About Me</div>
                          <p className="text-xs text-zinc-300 leading-relaxed whitespace-pre-wrap">
                            {previewUser.bio || 'No bio added yet.'}
                          </p>
                        </div>
                      </div>
                      {user.currentActivity && (
                        <div className="mt-3">
                          <GameActivityCard activity={user.currentActivity} />
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* DATA & PRIVACY */}
            {tab === 'privacy' && (
              <div className="max-w-2xl space-y-6">
                <div>
                  <h3 className="font-display text-xl font-bold text-white">Data &amp; Privacy</h3>
                  <p className="text-xs text-zinc-400 mt-1">
                    Control how your StrikeChat profile activity and preferences are shared.
                  </p>
                </div>
                <div className="rounded-xl bg-[#0D0D11] border border-white/[0.08] px-5">
                  <ToggleRow
                    title="Show Activity Status"
                    description="Allow friends and server members to see when you are online or active."
                    checked={prefs.showActivityStatus}
                    disabled={prefsBusy}
                    onToggle={(v) => updatePreference('showActivityStatus', v)}
                  />
                  <ToggleRow
                    title="Opt Out of Usage Analytics"
                    description="Keep usage telemetry strictly limited to essential login and message delivery."
                    checked={prefs.analyticsOptOut}
                    disabled={prefsBusy}
                    onToggle={(v) => updatePreference('analyticsOptOut', v)}
                  />
                </div>
                <div className="rounded-xl bg-[#0D0D11] border border-white/[0.08] p-5 space-y-3">
                  <div>
                    <h4 className="font-display font-bold text-sm text-white">Blocked Users</h4>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      Blocked members&apos; messages are collapsed in channels and you cannot send each other DMs until unblocked.
                    </p>
                  </div>
                  {(prefs.blockedUserIds || []).length === 0 ? (
                    <div className="text-xs text-zinc-500 py-3">
                      You have not blocked anyone.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {(prefs.blockedUserIds || []).map((blockedId) => {
                        const target = allUsers.find((u) => u.id === blockedId);
                        return (
                          <div
                            key={blockedId}
                            className="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-[#14141A] border border-white/[0.07]"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-white truncate">
                                {target?.displayName || 'Unknown User'}
                              </div>
                              <div className="text-[11px] text-zinc-500 truncate">
                                @{target?.username || blockedId.slice(0, 8)}
                              </div>
                            </div>
                            {onToggleBlock && (
                              <button
                                type="button"
                                onClick={() => void onToggleBlock(blockedId)}
                                className="px-2.5 py-1 rounded-md bg-white/[0.08] hover:bg-white/15 text-[11px] font-semibold text-zinc-200 cursor-pointer shrink-0"
                              >
                                Unblock
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
                <div className="flex items-start gap-3 p-4 rounded-xl bg-[#0D0D11] border border-white/[0.07] text-xs text-zinc-400 leading-relaxed">
                  <Lock className="w-4 h-4 text-[#FF6A00] shrink-0 mt-0.5" />
                  <span>
                    Authentication is secured by Google Sign-In, private details are separated from
                    public profiles, and database security rules protect your account and conversations
                    in real time.
                  </span>
                </div>
              </div>
            )}

            {/* MESSAGING PERMISSIONS */}
            {tab === 'messaging' && (
              <div className="max-w-2xl space-y-6">
                <div>
                  <h3 className="font-display text-xl font-bold text-white">
                    Messaging Permissions
                  </h3>
                  <p className="text-xs text-zinc-400 mt-1">
                    Choose who can reach you through direct messages and friend requests.
                  </p>
                </div>
                <div className="rounded-xl bg-[#0D0D11] border border-white/[0.08] px-5">
                  <ToggleRow
                    title="Allow Direct Messages from Server Members"
                    description="Let members who share a server with you start a DM conversation."
                    checked={prefs.dmFromServerMembers}
                    disabled={prefsBusy}
                    onToggle={(v) => updatePreference('dmFromServerMembers', v)}
                  />
                  <ToggleRow
                    title="Filter Unknown Message Requests"
                    description="Separate first-time messages from non-friends for easier review."
                    checked={prefs.filterMessageRequests}
                    disabled={prefsBusy}
                    onToggle={(v) => updatePreference('filterMessageRequests', v)}
                  />
                  <ToggleRow
                    title="Allow Friend Requests"
                    description="Let anyone send you a friend request using your StrikeChat ID."
                    checked={prefs.allowFriendRequests}
                    disabled={prefsBusy}
                    onToggle={(v) => updatePreference('allowFriendRequests', v)}
                  />
                </div>
              </div>
            )}

            {/* NOTIFICATIONS */}
            {tab === 'notifications' && (
              <div className="max-w-2xl space-y-6">
                <div>
                  <h3 className="font-display text-xl font-bold text-white">Notifications</h3>
                  <p className="text-xs text-zinc-400 mt-1">
                    Adjust how StrikeChat alerts you about new messages and friend activity.
                  </p>
                </div>
                <div className="rounded-xl bg-[#0D0D11] border border-white/[0.08] px-5">
                  <ToggleRow
                    title="Desktop Alerts"
                    description="Show visual highlights inside StrikeChat when new DMs or mentions arrive."
                    checked={prefs.desktopNotifications}
                    disabled={prefsBusy}
                    onToggle={(v) => updatePreference('desktopNotifications', v)}
                  />
                  <ToggleRow
                    title="Message Sound Effects"
                    description="Play subtle chime feedback for sent and incoming chat events."
                    checked={prefs.soundEffects}
                    disabled={prefsBusy}
                    onToggle={(v) => updatePreference('soundEffects', v)}
                  />
                  <div className="py-3.5 flex items-center justify-between gap-4 border-t border-white/[0.06]">
                    <div>
                      <div className="text-sm font-medium text-white">Preview Audio</div>
                      <div className="text-xs text-zinc-400 mt-0.5">
                        Test StrikeChat sound effects (messages, mentions, voice, shop, quests).
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={playTestSound}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.08] hover:bg-[#FF6A00] text-xs font-semibold text-white transition-colors cursor-pointer shrink-0"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>Test Sound</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* BILLING: FLARE */}
            {tab === 'flare' && (
              <div className="max-w-2xl space-y-6">
                <div>
                  <h3 className="font-display text-xl font-bold text-white">StrikeChat Flare</h3>
                  <p className="text-xs text-zinc-400 mt-1">
                    Flare is a paid monthly membership in Indian Rupees (₹). It cannot be unlocked
                    with Sparks. Both plans are launching soon.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-5 rounded-xl bg-[#0D0D11] border border-white/10 flex flex-col">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display font-bold text-white text-base">
                        Flare Basic
                      </span>
                      <span className="text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded bg-white/10 text-zinc-300">
                        Coming Soon
                      </span>
                    </div>
                    <div className="mt-3 font-display text-2xl font-bold text-white">
                      ₹199<span className="text-xs font-normal text-zinc-400"> / month</span>
                    </div>
                    <ul className="mt-4 space-y-2 text-xs text-zinc-300 flex-1">
                      <li>• Animated profile avatar frames &amp; banners</li>
                      <li>• Custom bio shimmer effects</li>
                      <li>• 2,000 character messages &amp; Flare badge</li>
                      <li>• Paid in INR · Not unlockable with Sparks</li>
                    </ul>
                    <button
                      type="button"
                      disabled
                      className="mt-5 w-full py-2 rounded-lg bg-white/[0.08] text-zinc-400 text-xs font-semibold cursor-not-allowed"
                    >
                      Coming Soon
                    </button>
                  </div>

                  <div className="p-5 rounded-xl bg-[#0D0D11] border border-[#FF6A00]/40 flex flex-col">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display font-bold text-white text-base">Flare</span>
                      <span className="text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded bg-[#FF6A00]/20 text-[#FF9D52]">
                        Coming Soon
                      </span>
                    </div>
                    <div className="mt-3 font-display text-2xl font-bold text-white">
                      ₹499<span className="text-xs font-normal text-zinc-400"> / month</span>
                    </div>
                    <ul className="mt-4 space-y-2 text-xs text-zinc-300 flex-1">
                      <li>• Everything in Flare Basic</li>
                      <li>• Full animated name &amp; profile decorations</li>
                      <li>• 2 monthly Server Boost tokens included</li>
                      <li>• 20% bonus Sparks from Quests</li>
                      <li>• Paid in INR · Not unlockable with Sparks</li>
                    </ul>
                    <button
                      type="button"
                      disabled
                      className="mt-5 w-full py-2 rounded-lg bg-[#FF6A00]/30 text-[#FFB57A] text-xs font-semibold cursor-not-allowed"
                    >
                      Coming Soon
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* BILLING: SERVER BOOST */}
            {tab === 'boost' && (
              <div className="max-w-2xl space-y-5">
                <h3 className="font-display text-xl font-bold text-white">Server Boost</h3>
                <div className="p-5 rounded-xl bg-[#0D0D11] border border-white/[0.08] flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <div className="w-10 h-10 rounded-xl bg-[#FF6A00]/15 flex items-center justify-center">
                      <Rocket className="w-5 h-5 text-[#FF6A00]" />
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-white">Available Boost Tokens</div>
                      <div className="text-xs text-zinc-400 mt-0.5">
                        Right-click any server icon or use its top header to boost it.
                      </div>
                    </div>
                  </div>
                  <div className="font-display text-2xl font-bold text-[#FF8A33] font-mono-tabular">
                    {user.isOwner ? '∞' : user.boostTokens}
                  </div>
                </div>
                <p className="text-xs text-zinc-400">
                  You can also boost any server directly for 600 Sparks from the Boost modal.
                </p>
              </div>
            )}

            {/* BILLING: SUBSCRIPTIONS */}
            {tab === 'subscriptions' && (
              <div className="max-w-2xl space-y-5">
                <h3 className="font-display text-xl font-bold text-white">Subscriptions</h3>
                <div className="p-5 rounded-xl bg-[#0D0D11] border border-white/[0.08] flex items-center gap-4">
                  <div className="w-10 h-10 rounded-xl bg-white/[0.06] flex items-center justify-center shrink-0">
                    <CreditCard className="w-5 h-5 text-zinc-300" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-semibold text-white">
                      {user.isPlayer ? 'StrikeChat Flare Active' : 'No active paid subscriptions'}
                    </div>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      Flare Basic (₹199/mo) and Flare (₹499/mo) will open for billing once launched.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* BILLING: GIFT INVENTORY */}
            {tab === 'inventory' && (
              <div className="max-w-3xl space-y-5">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h3 className="font-display text-xl font-bold text-white">Gift Inventory</h3>
                    <p className="text-xs text-zinc-400 mt-1">
                      Decorations and items unlocked with Sparks from the StrikeChat Shop.
                    </p>
                  </div>
                  <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0D0D11] border border-white/[0.08] text-xs font-semibold text-[#FF8A33] font-mono-tabular">
                    <SparkIcon className="w-3.5 h-3.5" />
                    <span>{user.isOwner ? '∞ Unlimited' : user.sparks.toLocaleString()}</span>
                  </div>
                </div>

                {ownedItems.length === 0 ? (
                  <div className="py-12 text-center border border-dashed border-white/10 rounded-xl text-sm text-zinc-400">
                    You have not purchased any Shop items yet. Earn Sparks from Quests to unlock
                    animated frames, banners, and name effects.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {ownedItems.map((item) => {
                      const active =
                        (item.category === 'frame' && user.equippedFrame === item.id) ||
                        (item.category === 'banner' && user.equippedBannerItem === item.id) ||
                        (item.category === 'name_effect' && user.equippedNameEffect === item.id) ||
                        (item.category === 'badge' && user.equippedBadge === item.id) ||
                        (item.category === 'nameplate' && user.equippedNameplate === item.id) ||
                        (item.category === 'effect' && user.equippedEffect === item.id);
                      const isOwned = user.inventory.includes(item.id);
                      return (
                        <div
                          key={item.id}
                          className="p-4 rounded-xl bg-[#0D0D11] border border-white/[0.08] flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-sm text-white truncate">
                              {item.name}
                            </div>
                            <div className="text-xs text-zinc-500 capitalize">
                              {item.category.replace('_', ' ')}
                              {item.comingSoon && user.isOwner ? ' · Owner Free' : ''}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              onEquipItem(
                                item.category as
                                  | 'frame'
                                  | 'banner'
                                  | 'name_effect'
                                  | 'badge'
                                  | 'nameplate'
                                  | 'effect',
                                active ? null : item.id
                              )
                            }
                            className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer shrink-0 ${
                              active
                                ? 'bg-white/15 text-white'
                                : 'bg-[#FF6A00] hover:bg-[#e55f00] text-white'
                            }`}
                          >
                            {active ? 'Unequip' : !isOwned && user.isOwner ? 'Equip Free' : 'Equip'}
                          </button>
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
    </div>
  );
}
