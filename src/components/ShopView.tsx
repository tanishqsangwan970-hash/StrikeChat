import React, { useMemo, useState } from 'react';
import { Check, Lock, Rocket, ShoppingBag } from 'lucide-react';
import type { PublicUser, ShopCategory, ShopItem } from '../types';
import { getNameEffectClasses } from '../lib/assets';
import { BannerSurface, SparkIcon, StrikeAvatar, StrikeName } from './StrikeLogo';

const CATEGORY_TABS: Array<{ id: 'all' | ShopCategory; label: string }> = [
  { id: 'all', label: 'All Items' },
  { id: 'frame', label: 'Frames' },
  { id: 'banner', label: 'Banners' },
  { id: 'name_effect', label: 'Name Effects' },
  { id: 'badge', label: 'Titles' },
  { id: 'boost', label: 'Boosts' },
];

export function ShopView({
  currentUser,
  shopItems,
  onBuyItem,
  onEquipItem,
}: {
  currentUser: PublicUser;
  shopItems: ShopItem[];
  onBuyItem: (itemId: string) => Promise<void>;
  onEquipItem: (category: 'frame' | 'banner' | 'name_effect' | 'badge', itemId: string | null) => Promise<void>;
}) {
  const [category, setCategory] = useState<'all' | ShopCategory>('all');
  const [previewItem, setPreviewItem] = useState<ShopItem | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    if (category === 'all') return shopItems;
    return shopItems.filter((item) => item.category === category);
  }, [shopItems, category]);

  const activePreview = previewItem ?? filtered[0] ?? null;

  const isEquipped = (item: ShopItem): boolean => {
    if (item.category === 'frame') return currentUser.equippedFrame === item.id;
    if (item.category === 'banner') return currentUser.equippedBannerItem === item.id;
    if (item.category === 'name_effect') return currentUser.equippedNameEffect === item.id;
    if (item.category === 'badge') return currentUser.equippedBadge === item.id;
    return false;
  };

  async function handleAction(item: ShopItem) {
    setBusyId(item.id);
    try {
      const owned = item.category !== 'boost' && currentUser.inventory.includes(item.id);
      if (owned) {
        await onEquipItem(
          item.category as 'frame' | 'banner' | 'name_effect' | 'badge',
          isEquipped(item) ? null : item.id
        );
      } else {
        await onBuyItem(item.id);
      }
    } finally {
      setBusyId(null);
    }
  }

  const previewBannerItem =
    activePreview?.category === 'banner'
      ? activePreview
      : shopItems.find((i) => i.id === currentUser.equippedBannerItem) ?? null;

  const previewFrameKey =
    activePreview?.category === 'frame' ? activePreview.visualKey : undefined;

  const previewEffectKey =
    activePreview?.category === 'name_effect' ? activePreview.visualKey : undefined;

  return (
    <div className="flex flex-col h-full bg-[#0C0C0F]">
      {/* Top Bar */}
      <header className="h-14 shrink-0 px-6 border-b border-white/[0.07] flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <ShoppingBag className="w-4 h-4 text-[#FF6A00]" />
          <h1 className="font-display font-bold text-white text-base">Sparks Shop</h1>
        </div>
        <div className="flex items-center gap-2 text-sm font-mono-tabular text-white shrink-0">
          <SparkIcon className="w-4 h-4 text-[#FF6A00]" />
          <span className="font-semibold">
            {currentUser.isOwner ? '∞ Unlimited' : currentUser.sparks.toLocaleString()}
          </span>
          <span className="text-zinc-400 text-xs font-sans">Sparks</span>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-6 py-6">
        <div className="max-w-6xl mx-auto">
          {/* Header + Live Preview Split */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-8 items-stretch">
            <div className="lg:col-span-7 flex flex-col justify-between p-6 rounded-xl bg-[#121216] border border-white/[0.08]">
              <div>
                <h2 className="font-display text-3xl font-bold tracking-tight text-white">
                  Equip your StrikeChat identity
                </h2>
                <p className="text-sm text-zinc-400 mt-2 max-w-xl leading-relaxed">
                  Spend Sparks earned from quests and giveaways on avatar frames, profile banners,
                  name effects, titles, and Server Boost tokens. Every purchase unlocks instantly
                  and persists to your account.
                </p>
              </div>
              <div className="mt-6 flex flex-wrap items-center gap-2">
                {CATEGORY_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setCategory(tab.id)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      category === tab.id
                        ? 'bg-[#FF6A00] text-white'
                        : 'bg-white/[0.05] text-zinc-300 hover:bg-white/10'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Live Profile Preview Card */}
            <div className="lg:col-span-5 rounded-xl bg-[#121216] border border-white/[0.08] overflow-hidden flex flex-col">
              <BannerSurface bannerUrl={currentUser.banner} bannerItem={previewBannerItem} heightClass="h-24" />
              <div className="px-5 pb-5 -mt-8 relative z-10 flex-1 flex flex-col">
                <StrikeAvatar
                  user={currentUser}
                  shopItems={shopItems}
                  overrideFrameKey={previewFrameKey}
                  size="lg"
                  showPresence
                />
                <div className="mt-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <StrikeName
                      user={currentUser}
                      shopItems={shopItems}
                      overrideEffectKey={previewEffectKey}
                      className="text-base"
                    />
                    <div className="text-xs text-zinc-400">
                      @{currentUser.username}
                      {currentUser.pronouns ? ` · ${currentUser.pronouns}` : ''}
                    </div>
                  </div>
                  {activePreview && (
                    <span className="text-[11px] font-mono-tabular text-[#FF8A33] shrink-0">
                      Previewing
                    </span>
                  )}
                </div>
                <p className="mt-2 text-xs text-zinc-400 line-clamp-2">
                  {activePreview
                    ? `${activePreview.name} — ${activePreview.description}`
                    : currentUser.bio || 'Select any item below to preview it on your profile.'}
                </p>
              </div>
            </div>
          </div>

          {/* Catalog Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((item) => {
              const owned = item.category !== 'boost' && currentUser.inventory.includes(item.id);
              const equipped = isEquipped(item);
              const lockedPlayer = Boolean(
                item.playerOnly && !currentUser.isPlayer && !currentUser.isOwner
              );
              const canAfford = currentUser.isOwner || currentUser.sparks >= item.priceSparks;
              const isSelected = activePreview?.id === item.id;

              return (
                <div
                  key={item.id}
                  onClick={() => setPreviewItem(item)}
                  className={`rounded-xl bg-[#121216] border transition-colors overflow-hidden flex flex-col cursor-pointer ${
                    isSelected
                      ? 'border-[#FF6A00]'
                      : 'border-white/[0.08] hover:border-white/20'
                  }`}
                >
                  {/* Visual Preview Area */}
                  <div className="h-28 relative overflow-hidden bg-[#09090B] flex items-center justify-center border-b border-white/[0.06]">
                    {item.category === 'banner' ? (
                      <BannerSurface bannerItem={item} heightClass="h-full" />
                    ) : item.category === 'frame' ? (
                      <StrikeAvatar
                        user={currentUser}
                        shopItems={shopItems}
                        overrideFrameKey={item.visualKey}
                        size="lg"
                      />
                    ) : item.category === 'name_effect' ? (
                      <span
                        className={`font-display text-2xl font-extrabold tracking-tight ${getNameEffectClasses(
                          item.visualKey
                        )}`}
                      >
                        {currentUser.displayName}
                      </span>
                    ) : item.category === 'badge' ? (
                      <div className="flex flex-col items-center">
                        <span className="font-mono-tabular text-xs tracking-wider text-zinc-400 mb-1">
                          Title Preview
                        </span>
                        <span className="font-display text-xl font-bold text-white">
                          {currentUser.displayName}{' '}
                          <span className="text-[#FF6A00]">· {item.visualKey}</span>
                        </span>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center gap-1.5 text-[#FF6A00]">
                        <Rocket className="w-8 h-8" />
                        <span className="font-mono-tabular text-xs text-zinc-300">
                          +1 Server Boost Token
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Body */}
                  <div className="p-4 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="text-[11px] font-mono-tabular text-zinc-400 capitalize mb-1">
                        {item.category.replace('_', ' ')} · {item.rarity}
                        {item.playerOnly ? ' · Flare Only' : ''}
                      </div>
                      <h3 className="font-display font-bold text-white text-base">{item.name}</h3>
                      <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                        {item.description}
                      </p>
                    </div>

                    <div className="mt-4 pt-3 border-t border-white/[0.06] flex items-center justify-between gap-3">
                      <div className="flex items-center gap-1 font-mono-tabular text-sm text-white">
                        <SparkIcon className="w-3.5 h-3.5 text-[#FF6A00]" />
                        <span>
                          {currentUser.isOwner ? 'Free (Owner)' : item.priceSparks.toLocaleString()}
                        </span>
                      </div>

                      <button
                        type="button"
                        disabled={busyId === item.id || (!owned && (lockedPlayer || !canAfford))}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleAction(item);
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                          equipped
                            ? 'bg-white/15 text-white hover:bg-white/20'
                            : owned
                            ? 'bg-white text-zinc-950 hover:bg-zinc-200'
                            : 'bg-[#FF6A00] text-white hover:bg-[#e55f00]'
                        }`}
                      >
                        {lockedPlayer ? (
                          <>
                            <Lock className="w-3 h-3" />
                            <span>Flare</span>
                          </>
                        ) : equipped ? (
                          <>
                            <Check className="w-3 h-3" />
                            <span>Equipped</span>
                          </>
                        ) : owned ? (
                          <span>Equip</span>
                        ) : (
                          <span>
                            {busyId === item.id
                              ? 'Unlocking...'
                              : currentUser.isOwner
                              ? item.category === 'boost'
                                ? 'Claim Free'
                                : 'Unlock Free'
                              : 'Buy'}
                          </span>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
