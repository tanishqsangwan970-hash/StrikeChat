import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Hash,
  LogOut,
  Plus,
  RefreshCw,
  Rocket,
  Trash2,
  Upload,
  User,
  Volume2,
  X,
} from 'lucide-react';
import type { PublicUser, ServerItem, ShopItem, UserStatus } from '../types';
import { PRESET_AVATARS, PRESET_BANNERS } from '../lib/assets';
import { BannerSurface, ProfileEffectOverlay, SparkIcon, StrikeAvatar, StrikeName } from './StrikeLogo';

const SERVER_COLORS = ['#FF6A00', '#EA580C', '#18181B', '#FFFFFF', '#F59E0B', '#DC2626'];

function readFileAsResizedDataUrl(
  file: File,
  target: 'avatar' | 'banner' = 'avatar'
): Promise<string> {
  const maxBytes = target === 'avatar' ? 220_000 : 320_000;
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result || '');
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

// --- Discord-style User Settings Modal ---
export function UserSettingsModal({
  open,
  user,
  shopItems,
  onClose,
  onSaveProfile,
  onEquipItem,
  onLogout,
}: {
  open: boolean;
  user: PublicUser;
  shopItems: ShopItem[];
  onClose: () => void;
  onSaveProfile: (updates: Partial<PublicUser>) => Promise<void>;
  onEquipItem: (
    category: 'frame' | 'banner' | 'name_effect' | 'badge',
    itemId: string | null
  ) => Promise<void>;
  onLogout: () => Promise<void>;
}) {
  const [section, setSection] = useState<'profile' | 'account' | 'inventory'>('profile');
  const [displayName, setDisplayName] = useState(user.displayName);
  const [username, setUsername] = useState(user.username);
  const [pronouns, setPronouns] = useState(user.pronouns);
  const [bio, setBio] = useState(user.bio);
  const [customStatus, setCustomStatus] = useState(user.customStatus);
  const [status, setStatus] = useState<UserStatus>(user.status);
  const [avatar, setAvatar] = useState(user.avatar);
  const [banner, setBanner] = useState(user.banner);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedMsg, setSavedMsg] = useState('');

  const prevOpenRef = useRef(false);
  const prevUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    const justOpened = open && !prevOpenRef.current;
    const userChanged = open && prevUserIdRef.current !== user.id;
    prevOpenRef.current = open;
    prevUserIdRef.current = user.id;
    if (justOpened || userChanged) {
      setDisplayName(user.displayName);
      setUsername(user.username);
      setPronouns(user.pronouns);
      setBio(user.bio);
      setCustomStatus(user.customStatus);
      setStatus(user.status);
      setAvatar(user.avatar);
      setBanner(user.banner);
      setError('');
      setSavedMsg('');
    }
  }, [open, user]);

  if (!open) return null;

  async function handleSave() {
    setError('');
    setSavedMsg('');
    setSaving(true);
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
      setSavedMsg('Profile saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save.');
    } finally {
      setSaving(false);
    }
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>, target: 'avatar' | 'banner') {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await readFileAsResizedDataUrl(file, target);
      if (target === 'avatar') setAvatar(dataUrl);
      else setBanner(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image upload failed.');
    }
  }

  const ownedItems = shopItems.filter((i) => user.inventory.includes(i.id));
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

  return (
    <div className="fixed inset-0 z-50 bg-[#09090B]/95 backdrop-blur-sm flex items-center justify-center p-0 sm:p-6">
      <div className="w-full h-full sm:h-[680px] sm:max-w-5xl bg-[#0E0E12] sm:rounded-2xl border border-white/10 flex overflow-hidden shadow-2xl">
        {/* Left Nav */}
        <aside className="w-48 sm:w-56 shrink-0 bg-[#09090B] border-r border-white/[0.07] p-4 flex flex-col justify-between">
          <div>
            <div className="text-[11px] font-semibold text-zinc-500 px-3 mb-2">User Settings</div>
            <nav className="space-y-1">
              {(
                [
                  { id: 'profile', label: 'Edit Profile' },
                  { id: 'account', label: 'My Account' },
                  { id: 'inventory', label: 'Shop Inventory' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`w-full text-left px-3 py-2 rounded-md text-sm font-medium transition-colors cursor-pointer ${
                    section === item.id
                      ? 'bg-[#FF6A00] text-white'
                      : 'text-zinc-400 hover:text-white hover:bg-white/[0.06]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </nav>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-md text-sm font-medium text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </aside>

        {/* Main Content */}
        <div className="flex-1 flex flex-col min-w-0">
          <div className="h-14 shrink-0 px-6 border-b border-white/[0.07] flex items-center justify-between">
            <h2 className="font-display font-bold text-white text-lg">
              {section === 'profile'
                ? 'Edit Profile'
                : section === 'account'
                ? 'My Account'
                : 'Shop Inventory'}
            </h2>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
              aria-label="Close settings"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-6">
            {section === 'profile' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Editor */}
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
                        className="w-full px-3 py-2 rounded-lg bg-[#141419] border border-white/10 text-sm text-white focus:outline-none focus:border-[#FF6A00]"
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
                        className="w-full px-3 py-2 rounded-lg bg-[#141419] border border-white/10 text-sm text-white font-mono-tabular focus:outline-none focus:border-[#FF6A00]"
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
                        className="w-full px-3 py-2 rounded-lg bg-[#141419] border border-white/10 text-sm text-white focus:outline-none focus:border-[#FF6A00]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-300 mb-1">
                        Presence Status
                      </label>
                      <select
                        value={status}
                        onChange={(e) => setStatus(e.target.value as UserStatus)}
                        className="w-full px-3 py-2 rounded-lg bg-[#141419] border border-white/10 text-sm text-white focus:outline-none focus:border-[#FF6A00]"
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
                      className="w-full px-3 py-2 rounded-lg bg-[#141419] border border-white/10 text-sm text-white focus:outline-none focus:border-[#FF6A00]"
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
                      className="w-full px-3 py-2 rounded-lg bg-[#141419] border border-white/10 text-sm text-white focus:outline-none focus:border-[#FF6A00] resize-none"
                    />
                  </div>

                  {/* Avatar Selector */}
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
                            avatar === preset.url ? 'border-[#FF6A00]' : 'border-transparent hover:border-white/30'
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
                  </div>

                  {/* Banner Selector */}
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
                            banner === preset.url ? 'border-[#FF6A00]' : 'border-white/10 hover:border-white/30'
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
                  </div>

                  {error && <p className="text-xs text-red-400">{error}</p>}
                  {savedMsg && <p className="text-xs text-[#FF8A33]">{savedMsg}</p>}

                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleSave}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] disabled:opacity-60 text-sm font-semibold text-white cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span>{saving ? 'Saving...' : 'Save Changes'}</span>
                  </button>
                </div>

                {/* Live Preview */}
                <div className="lg:col-span-5">
                  <div className="text-xs font-medium text-zinc-400 mb-2">Live Preview</div>
                  <div className="relative rounded-xl overflow-hidden bg-[#141419] border border-white/10">
                    {(() => {
                      const effectItem = shopItems.find((i) => i.id === user.equippedEffect);
                      return effectItem ? (
                        <ProfileEffectOverlay
                          effectKey={effectItem.visualKey}
                          imageUrl={effectItem.imageUrl}
                          previewMode
                        />
                      ) : null;
                    })()}
                    <BannerSurface
                      bannerUrl={banner}
                      bannerItem={shopItems.find((i) => i.id === user.equippedBannerItem)}
                      heightClass="h-24"
                    />
                    <div className="px-4 pb-5 -mt-9 relative z-10">
                      <StrikeAvatar user={previewUser} shopItems={shopItems} size="xl" showPresence />
                      <div className="mt-3">
                        <StrikeName user={previewUser} shopItems={shopItems} className="text-lg" />
                        <div className="text-xs text-zinc-400 mt-0.5">
                          @{previewUser.username}
                          {previewUser.pronouns ? ` · ${previewUser.pronouns}` : ''}
                        </div>
                      </div>
                      {previewUser.customStatus && (
                        <p className="mt-2.5 text-xs text-zinc-300">{previewUser.customStatus}</p>
                      )}
                      <div className="mt-4 pt-3 border-t border-white/[0.08]">
                        <div className="text-[11px] font-semibold text-zinc-400 mb-1">About Me</div>
                        <p className="text-xs text-zinc-300 leading-relaxed whitespace-pre-wrap">
                          {previewUser.bio || 'No bio added yet.'}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {section === 'account' && (
              <div className="max-w-xl space-y-5">
                <div className="p-5 rounded-xl bg-[#141419] border border-white/[0.08] space-y-3">
                  <div className="flex items-center gap-3">
                    <User className="w-5 h-5 text-[#FF6A00]" />
                    <div className="font-display font-bold text-white text-base">Account Details</div>
                  </div>
                  <div className="grid grid-cols-2 gap-4 pt-2 border-t border-white/[0.06] text-sm">
                    <div>
                      <div className="text-xs text-zinc-500">Gmail / Email</div>
                      <div className="text-zinc-200 mt-0.5 break-all">{user.email || 'Hidden'}</div>
                    </div>
                    <div>
                      <div className="text-xs text-zinc-500">StrikeChat ID</div>
                      <div className="text-zinc-200 font-mono-tabular mt-0.5">@{user.username}</div>
                    </div>
                    <div>
                      <div className="text-xs text-zinc-500">Sparks Balance</div>
                      <div className="text-[#FF8A33] font-mono-tabular font-semibold mt-0.5 flex items-center gap-1">
                        <SparkIcon className="w-3.5 h-3.5" />
                        <span>{user.sparks.toLocaleString()}</span>
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-zinc-500">Boost Tokens</div>
                      <div className="text-zinc-200 font-mono-tabular mt-0.5">{user.boostTokens}</div>
                    </div>
                  </div>
                </div>
                <div className="text-xs text-zinc-400 leading-relaxed">
                  Role: <span className="text-white font-medium">{user.isOwner ? 'Owner' : 'Member'}</span>
                  {' · '}
                  Membership: <span className="text-white font-medium">{user.isPlayer ? 'StrikeChat Flare' : 'Free'}</span>
                </div>
              </div>
            )}

            {section === 'inventory' && (
              <div className="space-y-4">
                {ownedItems.length === 0 ? (
                  <div className="py-12 text-center border border-dashed border-white/10 rounded-xl text-sm text-zinc-400">
                    You have not purchased any Shop items yet. Earn Sparks from Quests to unlock frames, banners, and name effects.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {ownedItems.map((item) => {
                      const active =
                        (item.category === 'frame' && user.equippedFrame === item.id) ||
                        (item.category === 'banner' && user.equippedBannerItem === item.id) ||
                        (item.category === 'name_effect' && user.equippedNameEffect === item.id) ||
                        (item.category === 'badge' && user.equippedBadge === item.id);
                      return (
                        <div
                          key={item.id}
                          className="p-4 rounded-xl bg-[#141419] border border-white/[0.08] flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-sm text-white truncate">
                              {item.name}
                            </div>
                            <div className="text-xs text-zinc-500 capitalize">
                              {item.category.replace('_', ' ')}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              onEquipItem(
                                item.category as 'frame' | 'banner' | 'name_effect' | 'badge',
                                active ? null : item.id
                              )
                            }
                            className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                              active
                                ? 'bg-white/15 text-white'
                                : 'bg-[#FF6A00] hover:bg-[#e55f00] text-white'
                            }`}
                          >
                            {active ? 'Unequip' : 'Equip'}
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

// --- Create / Join Server Modal ---
export function CreateServerModal({
  open,
  onClose,
  onCreate,
  onJoin,
}: {
  open: boolean;
  onClose: () => void;
  onCreate: (name: string, description: string, iconColor: string) => Promise<void>;
  onJoin: (inviteCode: string) => Promise<void>;
}) {
  const [mode, setMode] = useState<'create' | 'join'>('create');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState('#FF6A00');
  const [inviteCode, setInviteCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-[#121216] border border-white/10 p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-xl font-bold text-white">
            {mode === 'create' ? 'Create a Server' : 'Join a Server'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#09090B] mb-5">
          <button
            type="button"
            onClick={() => {
              setMode('create');
              setError('');
            }}
            className={`py-2 text-xs font-semibold rounded-md cursor-pointer ${
              mode === 'create' ? 'bg-[#FF6A00] text-white' : 'text-zinc-400 hover:text-white'
            }`}
          >
            Create New
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('join');
              setError('');
            }}
            className={`py-2 text-xs font-semibold rounded-md cursor-pointer ${
              mode === 'join' ? 'bg-[#FF6A00] text-white' : 'text-zinc-400 hover:text-white'
            }`}
          >
            Join with Code
          </button>
        </div>

        {mode === 'create' ? (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setError('');
              setBusy(true);
              try {
                await onCreate(name.trim(), description.trim(), color);
                setName('');
                setDescription('');
                onClose();
              } catch (err) {
                setError(err instanceof Error ? err.message : 'Failed to create server.');
              } finally {
                setBusy(false);
              }
            }}
            className="space-y-4"
          >
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">Server Name</label>
              <input
                required
                type="text"
                maxLength={48}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Night Runners"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#09090B] border border-white/10 text-sm text-white focus:outline-none focus:border-[#FF6A00]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">Description</label>
              <input
                type="text"
                maxLength={200}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What is this server about?"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#09090B] border border-white/10 text-sm text-white focus:outline-none focus:border-[#FF6A00]"
              />
            </div>
            <div>
              <span className="block text-xs font-medium text-zinc-300 mb-2">Icon Color</span>
              <div className="flex items-center gap-2">
                {SERVER_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setColor(hex)}
                    style={{ backgroundColor: hex }}
                    className={`w-7 h-7 rounded-full border-2 cursor-pointer ${
                      color === hex ? 'border-[#FF6A00] scale-110' : 'border-white/15'
                    }`}
                  />
                ))}
              </div>
            </div>
            {error && <p className="text-xs text-red-400">{error}</p>}
            <button
              type="submit"
              disabled={busy || !name.trim()}
              className="w-full py-2.5 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] disabled:opacity-50 text-sm font-semibold text-white cursor-pointer"
            >
              {busy ? 'Creating...' : 'Create Server'}
            </button>
          </form>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setError('');
              setBusy(true);
              try {
                await onJoin(inviteCode.trim());
                setInviteCode('');
                onClose();
              } catch (err) {
                setError(err instanceof Error ? err.message : 'Could not join server.');
              } finally {
                setBusy(false);
              }
            }}
            className="space-y-4"
          >
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">Invite Code</label>
              <input
                required
                type="text"
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                placeholder="STR-XXXXXX or STRIKEHQ"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#09090B] border border-white/10 text-sm font-mono-tabular text-white focus:outline-none focus:border-[#FF6A00]"
              />
            </div>
            {error && <p className="text-xs text-red-400">{error}</p>}
            <button
              type="submit"
              disabled={busy || !inviteCode.trim()}
              className="w-full py-2.5 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] disabled:opacity-50 text-sm font-semibold text-white cursor-pointer"
            >
              {busy ? 'Joining...' : 'Join Server'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

// --- Invite Friends Modal ---
export function InviteModal({
  server,
  friends,
  shopItems,
  onClose,
  onInviteFriend,
}: {
  server: ServerItem | null;
  friends: PublicUser[];
  shopItems: ShopItem[];
  onClose: () => void;
  onInviteFriend: (serverId: string, friendId: string) => Promise<void>;
}) {
  const [copied, setCopied] = useState(false);
  const [invitedIds, setInvitedIds] = useState<string[]>([]);
  if (!server) return null;

  const copyCode = () => {
    navigator.clipboard?.writeText(server.inviteCode).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-[#121216] border border-white/10 p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-display text-xl font-bold text-white">Invite to {server.name}</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <p className="text-xs text-zinc-400 mb-4">
          Share this code so friends can join your server instantly via Join Server.
        </p>

        <div className="flex items-center gap-2 p-2 rounded-lg bg-[#09090B] border border-white/10 mb-5">
          <span className="flex-1 px-2 font-mono-tabular font-semibold text-sm text-white">
            {server.inviteCode}
          </span>
          <button
            type="button"
            onClick={copyCode}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#FF6A00] hover:bg-[#e55f00] text-xs font-semibold text-white cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>

        <div className="text-xs font-semibold text-zinc-400 mb-2">Invite your friends directly</div>
        {friends.length === 0 ? (
          <p className="text-xs text-zinc-500 py-4">Add friends first to invite them in one click.</p>
        ) : (
          <div className="max-h-52 overflow-y-auto divide-y divide-white/[0.06]">
            {friends.map((friend) => {
              const alreadyIn = server.memberIds.includes(friend.id) || invitedIds.includes(friend.id);
              return (
                <div key={friend.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <StrikeAvatar user={friend} shopItems={shopItems} size="sm" />
                    <span className="text-sm text-white truncate">{friend.displayName}</span>
                  </div>
                  <button
                    type="button"
                    disabled={alreadyIn}
                    onClick={async () => {
                      await onInviteFriend(server.id, friend.id);
                      setInvitedIds((prev) => [...prev, friend.id]);
                    }}
                    className="px-3 py-1 rounded-md text-xs font-semibold bg-white/[0.08] hover:bg-[#FF6A00] disabled:opacity-45 text-white cursor-pointer"
                  >
                    {alreadyIn ? 'Joined' : 'Invite'}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

// --- Boost Server Modal ---
export function BoostModal({
  server,
  user,
  onClose,
  onBoost,
  onOpenFlare,
}: {
  server: ServerItem | null;
  user: PublicUser;
  onClose: () => void;
  onBoost: (serverId: string, useSparks: boolean) => Promise<void>;
  onOpenFlare?: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!server) return null;

  const hasMembership = user.isOwner || user.isPlayer;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-[#121216] border border-white/10 p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Rocket className="w-5 h-5 text-[#FF6A00]" />
            <h2 className="font-display text-xl font-bold text-white">Boost {server.name}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <p className="text-sm text-zinc-400 leading-relaxed mb-5">
          Boosting powers up {server.name} on StrikeChat. Currently at{' '}
          <span className="font-mono-tabular text-white font-semibold">{server.boostCount}</span>{' '}
          boosts.
        </p>

        {!hasMembership ? (
          <div className="space-y-4">
            <div className="rounded-xl bg-[#FF6A00]/10 border border-[#FF6A00]/30 p-4 space-y-1.5">
              <div className="text-sm font-bold text-[#FF9D52]">
                Flare Membership Required
              </div>
              <p className="text-xs text-zinc-300 leading-relaxed">
                Only members with an active <strong>Flare</strong> membership can boost servers on StrikeChat.
                Plans start at <strong>₹199/mo</strong> (Flare Basic) and <strong>₹499/mo</strong> (Flare) — both <strong>Coming Soon</strong>.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg bg-white/[0.08] hover:bg-white/15 text-xs font-semibold text-zinc-200 cursor-pointer"
              >
                Close
              </button>
              {onOpenFlare && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenFlare();
                  }}
                  className="px-4 py-2 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] text-xs font-semibold text-white cursor-pointer"
                >
                  View Flare Plans
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            {error && <p className="text-xs text-red-400 mb-3">{error}</p>}

            <div className="space-y-2.5">
              <button
                type="button"
                disabled={busy || (!user.isOwner && user.boostTokens < 1)}
                onClick={async () => {
                  setError('');
                  setBusy(true);
                  try {
                    await onBoost(server.id, false);
                    onClose();
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Failed to boost.');
                  } finally {
                    setBusy(false);
                  }
                }}
                className="w-full flex items-center justify-between px-4 py-3 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] disabled:opacity-45 text-white text-sm font-semibold cursor-pointer"
              >
                <span>{user.isOwner ? 'Boost Free (Owner)' : 'Use Boost Token'}</span>
                <span className="font-mono-tabular text-xs">
                  {user.isOwner ? '∞ Unlimited' : `${user.boostTokens} available`}
                </span>
              </button>
              <button
                type="button"
                disabled={busy || (!user.isOwner && user.sparks < 600)}
                onClick={async () => {
                  setError('');
                  setBusy(true);
                  try {
                    await onBoost(server.id, true);
                    onClose();
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Failed to boost.');
                  } finally {
                    setBusy(false);
                  }
                }}
                className="w-full flex items-center justify-between px-4 py-3 rounded-lg bg-white/[0.08] hover:bg-white/15 disabled:opacity-45 text-white text-sm font-semibold cursor-pointer"
              >
                <span>Boost with Sparks</span>
                <span className="font-mono-tabular text-xs inline-flex items-center gap-1">
                  <SparkIcon className="w-3.5 h-3.5 text-[#FF6A00]" />
                  {user.isOwner ? 'Free (∞)' : '600'}
                </span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// --- Server Settings Modal ---
export function ServerSettingsModal({
  server,
  canEdit,
  onClose,
  onUpdate,
  onCreateChannel,
  onDeleteChannel,
  onDeleteServer,
  onLeaveServer,
}: {
  server: ServerItem | null;
  canEdit: boolean;
  onClose: () => void;
  onUpdate: (
    serverId: string,
    payload: { name?: string; description?: string; iconColor?: string; regenerateInvite?: boolean }
  ) => Promise<void>;
  onCreateChannel: (serverId: string, name: string, type: 'text' | 'voice', topic: string) => Promise<void>;
  onDeleteChannel: (serverId: string, channelId: string) => Promise<void>;
  onDeleteServer: (serverId: string) => Promise<void>;
  onLeaveServer: (serverId: string) => Promise<void>;
}) {
  const [name, setName] = useState(server?.name || '');
  const [description, setDescription] = useState(server?.description || '');
  const [color, setColor] = useState(server?.iconColor || '#FF6A00');
  const [newChName, setNewChName] = useState('');
  const [newChType, setNewChType] = useState<'text' | 'voice'>('text');

  useEffect(() => {
    if (server) {
      setName(server.name);
      setDescription(server.description);
      setColor(server.iconColor);
    }
  }, [server]);

  if (!server) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      <div className="w-full max-w-xl max-h-[85vh] flex flex-col rounded-2xl bg-[#121216] border border-white/10 shadow-2xl overflow-hidden">
        <div className="h-14 shrink-0 px-6 border-b border-white/[0.08] flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-white">Server Settings · {server.name}</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          <div className="space-y-3">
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
                rows={2}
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
                  onClick={() =>
                    onUpdate(server.id, { name, description, iconColor: color })
                  }
                  className="px-4 py-1.5 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] text-xs font-semibold text-white cursor-pointer"
                >
                  Save Settings
                </button>
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-white/[0.08] flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-zinc-300">Invite Code</div>
              <div className="text-sm font-mono-tabular text-white mt-0.5">{server.inviteCode}</div>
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

          {/* Channels */}
          <div className="pt-4 border-t border-white/[0.08] space-y-3">
            <div className="text-xs font-semibold text-zinc-300">Channels</div>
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

          {!server.isOfficial && (
            <div className="pt-4 border-t border-white/[0.08] flex justify-end">
              {canEdit ? (
                <button
                  type="button"
                  onClick={async () => {
                    await onDeleteServer(server.id);
                    onClose();
                  }}
                  className="px-4 py-2 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-xs font-semibold text-red-400 cursor-pointer"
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
                  className="px-4 py-2 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-xs font-semibold text-red-400 cursor-pointer"
                >
                  Leave Server
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
