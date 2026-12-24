import React, { useMemo, useState } from 'react';
import { Check, Clock, Gift, Lock, Rocket, Search, ShoppingBag } from 'lucide-react';
import type { GiftItem, PublicUser, ShopCategory, ShopItem } from '../types';
import { EXTENDED_SHOP_ITEMS, getNameEffectClasses } from '../lib/assets';
import { BannerSurface, ProfileEffectOverlay, SparkIcon, StrikeAvatar, StrikeName } from './StrikeLogo';

const CATEGORY_TABS: Array<{ id: 'featured' | ShopCategory; label: string }> = [
  { id: 'featured', label: 'Featured' },
  { id: 'frame', label: 'Frames' },
  { id: 'nameplate', label: 'Nameplates' },
  { id: 'effect', label: 'Effects' },
  { id: 'banner', label: 'Banners' },
  { id: 'bundle', label: 'Bundles' },
  { id: 'name_effect', label: 'Name Effects' },
  { id: 'badge', label: 'Titles' },
  { id: 'boost', label: 'Boosts' },
];

export function ShopView({
  currentUser,
  shopItems,
  pendingGifts = [],
  onBuyItem,
  onGiftItem,
  onClaimGift,
  onEquipItem,
}: {
  currentUser: PublicUser;
  shopItems: ShopItem[];
  pendingGifts?: GiftItem[];
  onBuyItem: (itemId: string) => Promise<void>;
  onGiftItem?: (item: ShopItem) => void;
  onClaimGift?: (gift: GiftItem) => Promise<void>;
  onEquipItem: (
    category: 'frame' | 'banner' | 'name_effect' | 'badge' | 'nameplate' | 'effect',
    itemId: string | null
  ) => Promise<void>;
}) {
  const [category, setCategory] = useState<'featured' | ShopCategory>('featured');
  const [searchQuery, setSearchQuery] = useState('');
  const [previewItem, setPreviewItem] = useState<ShopItem | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [claimingGiftId, setClaimingGiftId] = useState<string | null>(null);

  // Merge Firestore items with the curated dark-fantasy expansion pack so new artwork always appears
  const allCatalog = useMemo(() => {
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

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allCatalog.filter((item) => {
      if (category !== 'featured' && item.category !== category) return false;
      if (
        q &&
        !item.name.toLowerCase().includes(q) &&
        !item.description.toLowerCase().includes(q) &&
        !item.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [allCatalog, category, searchQuery]);

  const activePreview = previewItem ?? filtered[0] ?? null;

  const isEquipped = (item: ShopItem): boolean => {
    if (item.category === 'frame') return currentUser.equippedFrame === item.id;
    if (item.category === 'banner') return currentUser.equippedBannerItem === item.id;
    if (item.category === 'name_effect') return currentUser.equippedNameEffect === item.id;
    if (item.category === 'badge') return currentUser.equippedBadge === item.id;
    if (item.category === 'nameplate') return currentUser.equippedNameplate === item.id;
    if (item.category === 'effect') return currentUser.equippedEffect === item.id;
    return false;
  };

  async function handleAction(item: ShopItem) {
    if (!currentUser.isOwner && (item.comingSoon || item.priceInr !== undefined)) return;
    setBusyId(item.id);
    try {
      const owned = item.category !== 'boost' && currentUser.inventory.includes(item.id);
      const isEquippable = item.category !== 'boost' && item.category !== 'bundle';
      if (isEquippable && (owned || currentUser.isOwner)) {
        await onEquipItem(
          item.category as 'frame' | 'banner' | 'name_effect' | 'badge' | 'nameplate' | 'effect',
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
    activePreview?.category === 'banner' || activePreview?.category === 'bundle'
      ? activePreview
      : allCatalog.find((i) => i.id === currentUser.equippedBannerItem) ?? null;

  const previewProfileEffect =
    activePreview?.category === 'effect'
      ? activePreview
      : allCatalog.find((i) => i.id === currentUser.equippedEffect) ?? null;

  const previewFrameKey = activePreview?.category === 'frame' ? activePreview.visualKey : undefined;
  const previewEffectKey = activePreview?.category === 'name_effect' ? activePreview.visualKey : undefined;
  const previewNameplate =
    activePreview?.category === 'nameplate'
      ? activePreview
      : allCatalog.find((i) => i.id === currentUser.equippedNameplate) ?? null;

  return (
    <div className="flex flex-col h-full bg-[#0E0E12]">
      {/* Discord-style Shop Header */}
      <header className="shrink-0 px-6 border-b border-white/[0.08] bg-[#0B0B0F]">
        <div className="h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-5 min-w-0 overflow-x-auto">
            <div className="flex items-center gap-2 shrink-0">
              <ShoppingBag className="w-4 h-4 text-[#FF6A00]" />
              <span className="font-display font-bold text-white text-base">Shop</span>
            </div>
            <nav className="flex items-center gap-1">
              {CATEGORY_TABS.map((tab) => {
                const active = category === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setCategory(tab.id)}
                    className={`relative px-2.5 py-4 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                      active ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {tab.label}
                    {active && <span className="absolute inset-x-1 bottom-0 h-0.5 bg-[#FF6A00] rounded-full" />}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="relative hidden md:block w-48">
              <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Shop for Dark Moon..."
                className="w-full pl-8 pr-3 py-1.5 rounded-md bg-[#16161C] border border-white/[0.08] text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-[#FF6A00]"
              />
            </div>
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#16161C] border border-white/[0.08] text-xs font-mono-tabular text-white">
              <SparkIcon className="w-3.5 h-3.5 text-[#FF6A00]" />
              <span className="font-semibold">
                {currentUser.isOwner ? '∞' : currentUser.sparks.toLocaleString()}
              </span>
            </div>
          </div>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-6 py-6">
        <div className="max-w-6xl mx-auto space-y-6">
          {/* Pending Incoming Gifts Banner */}
          {pendingGifts.length > 0 && onClaimGift && (
            <div className="rounded-2xl bg-[#FF6A00]/10 border border-[#FF6A00]/35 p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#FF9D52]">
                <Gift className="w-4 h-4" />
                <span>
                  You have {pendingGifts.length} gift{pendingGifts.length > 1 ? 's' : ''} waiting to be claimed!
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {pendingGifts.map((g) => (
                  <div
                    key={g.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#0B0B0F] border border-white/10"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white truncate">
                        {g.itemName}
                      </div>
                      <div className="text-[11px] text-zinc-400 truncate">
                        From {g.senderName}
                        {g.note ? ` · "${g.note}"` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={claimingGiftId === g.id}
                      onClick={async () => {
                        setClaimingGiftId(g.id);
                        try {
                          await onClaimGift(g);
                        } finally {
                          setClaimingGiftId(null);
                        }
                      }}
                      className="px-3.5 py-1.5 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] disabled:opacity-50 text-xs font-semibold text-white shrink-0 cursor-pointer"
                    >
                      {claimingGiftId === g.id ? 'Claiming...' : 'Claim'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Live Profile Preview Banner */}
          {activePreview && (
            <div className="rounded-2xl bg-[#16161C] border border-white/[0.08] overflow-hidden grid grid-cols-1 lg:grid-cols-12">
              <div className="lg:col-span-7 p-6 flex flex-col justify-center">
                <div className="text-[11px] font-mono-tabular uppercase tracking-wider text-[#FF8A33]">
                  {activePreview.category.replace('_', ' ')} · {activePreview.rarity}
                  {activePreview.tag ? ` · ${activePreview.tag}` : ''}
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-white mt-1">
                  {activePreview.name}
                </h2>
                <p className="text-sm text-zinc-400 mt-2 max-w-lg leading-relaxed">
                  {activePreview.description}
                </p>
                {activePreview.bundleItems && (
                  <div className="mt-3 text-xs text-zinc-300">
                    Includes {activePreview.bundleItems.length} coordinated cosmetics for your StrikeChat profile.
                  </div>
                )}
                {(activePreview.comingSoon || activePreview.priceInr !== undefined) && (
                  <div className="mt-3 inline-flex items-center gap-2 w-fit px-3 py-1 rounded-md bg-white/[0.06] border border-white/15 text-xs text-zinc-200 font-medium">
                    <Clock className="w-3.5 h-3.5 text-[#FF8A33]" />
                    <span>
                      INR Drop · Coming Soon
                      {activePreview.priceInr !== undefined ? ` · ₹${activePreview.priceInr.toLocaleString('en-IN')}` : ''}
                      {currentUser.isOwner ? ' · Owner Early Access (Free)' : ''}
                    </span>
                  </div>
                )}
              </div>
              <div className="lg:col-span-5 relative overflow-hidden bg-[#0B0B0F] border-t lg:border-t-0 lg:border-l border-white/[0.08]">
                {previewProfileEffect && (
                  <ProfileEffectOverlay
                    effectKey={previewProfileEffect.visualKey}
                    imageUrl={previewProfileEffect.imageUrl}
                    previewMode
                  />
                )}
                <BannerSurface
                  bannerUrl={currentUser.banner}
                  bannerItem={previewBannerItem}
                  heightClass="h-24"
                />
                <div className="px-5 pb-5 -mt-8 relative z-10">
                  <StrikeAvatar
                    user={currentUser}
                    shopItems={allCatalog}
                    overrideFrameKey={previewFrameKey}
                    size="lg"
                    showPresence
                  />
                  <div className="mt-3 relative rounded-lg overflow-hidden px-2.5 py-2 bg-[#141418]">
                    {previewNameplate?.imageUrl && (
                      <>
                        <img
                          src={previewNameplate.imageUrl}
                          alt=""
                          className="absolute inset-0 w-full h-full object-cover opacity-75"
                        />
                        <div className="absolute inset-0 bg-gradient-to-r from-[#09090B]/85 via-[#09090B]/40 to-transparent" />
                      </>
                    )}
                    <div className="relative z-10">
                      <StrikeName
                        user={currentUser}
                        shopItems={allCatalog}
                        overrideEffectKey={previewEffectKey}
                        className="text-sm"
                      />
                      <div className="text-[11px] text-zinc-300">@{currentUser.username}</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Discord-style 3-column Shop Showcase Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((item) => {
              const owned = item.category !== 'boost' && currentUser.inventory.includes(item.id);
              const equipped = isEquipped(item);
              const lockedPlayer = Boolean(item.playerOnly && !currentUser.isPlayer && !currentUser.isOwner);
              const canAfford = currentUser.isOwner || currentUser.sparks >= item.priceSparks;
              const isSelected = activePreview?.id === item.id;

              return (
                <div
                  key={item.id}
                  onClick={() => setPreviewItem(item)}
                  className={`group rounded-2xl bg-[#16161C] border transition-all overflow-hidden flex flex-col cursor-pointer ${
                    isSelected ? 'border-[#FF6A00] shadow-[0_0_0_1px_rgba(255,106,0,0.4)]' : 'border-white/[0.07] hover:border-white/20'
                  }`}
                >
                  {/* Visual Showcase Area */}
                  <div className="h-52 relative overflow-hidden bg-[#0D0D11] flex items-center justify-center">
                    {item.tag && (
                      <span
                        className={`absolute top-3 left-3 z-20 px-2 py-0.5 rounded text-[10px] font-bold tracking-wider ${
                          item.tag === 'LIMITED'
                            ? 'bg-zinc-900/90 text-white border border-white/20'
                            : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        }`}
                      >
                        {item.tag}
                      </span>
                    )}
                    {item.comingSoon && (
                      <span className="absolute top-3 right-3 z-20 px-2 py-0.5 rounded text-[10px] font-bold tracking-wider bg-[#FF6A00]/90 text-white shadow">
                        COMING SOON
                      </span>
                    )}

                    {item.category === 'nameplate' && item.imageUrl ? (
                      <div className="w-full px-5 space-y-2.5">
                        <div className="h-10 rounded-lg bg-white/[0.04] flex items-center gap-3 px-3 opacity-35">
                          <div className="w-6 h-6 rounded-full bg-white/15" />
                          <div className="h-2.5 w-20 rounded bg-white/15" />
                        </div>
                        <div className="relative h-12 rounded-lg overflow-hidden border border-white/15 flex items-center gap-3 px-3 shadow-lg">
                          <img src={item.imageUrl} alt={item.name} className="absolute inset-0 w-full h-full object-cover" />
                          <div className="absolute inset-0 bg-gradient-to-r from-black/75 via-black/35 to-transparent" />
                          <div className="relative z-10 flex items-center gap-2.5 min-w-0">
                            <StrikeAvatar user={currentUser} size="sm" />
                            <span className="font-semibold text-sm text-white truncate">{currentUser.displayName}</span>
                          </div>
                        </div>
                        <div className="h-10 rounded-lg bg-white/[0.04] flex items-center gap-3 px-3 opacity-35">
                          <div className="w-6 h-6 rounded-full bg-white/15" />
                          <div className="h-2.5 w-24 rounded bg-white/15" />
                        </div>
                      </div>
                    ) : item.category === 'frame' && item.imageUrl ? (
                      <div className="relative flex items-center justify-center w-full h-full">
                        <div className="w-24 h-24 rounded-full bg-zinc-800/80 border border-white/10" />
                        <img
                          src={item.imageUrl}
                          alt={item.name}
                          className="absolute w-40 h-40 object-contain mix-blend-screen pointer-events-none transition-transform duration-300 group-hover:scale-105"
                        />
                      </div>
                    ) : item.category === 'effect' ? (
                      <div className="relative w-full h-full flex items-center justify-center p-4 bg-[#0B0B0F]">
                        {/* Miniature translucent profile card showing the live looping overlay */}
                        <div className="relative w-full max-w-[220px] rounded-xl bg-[#14141A] border border-white/10 overflow-hidden shadow-lg">
                          <div className="h-12 bg-gradient-to-br from-zinc-800 via-[#1a1a22] to-zinc-900" />
                          <div className="px-3 pb-3 -mt-5">
                            <div className="w-10 h-10 rounded-full bg-zinc-700 border-[3px] border-[#14141A]" />
                            <div className="mt-2 h-2.5 w-24 rounded bg-white/30" />
                            <div className="mt-1.5 h-2 w-16 rounded bg-white/15" />
                            <div className="mt-2.5 space-y-1">
                              <div className="h-1.5 w-full rounded bg-white/10" />
                              <div className="h-1.5 w-4/5 rounded bg-white/10" />
                            </div>
                          </div>
                          <ProfileEffectOverlay
                            effectKey={item.visualKey}
                            imageUrl={item.imageUrl}
                            previewMode
                          />
                        </div>
                        <span className="absolute bottom-2.5 right-3 z-20 px-1.5 py-0.5 rounded bg-black/70 border border-white/15 text-[9px] font-mono-tabular uppercase tracking-wider text-zinc-200">
                          Animated FX
                        </span>
                      </div>
                    ) : (item.category === 'bundle' || item.category === 'banner') && item.imageUrl ? (
                      <>
                        <img
                          src={item.imageUrl}
                          alt={item.name}
                          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#16161C] via-transparent to-black/10 pointer-events-none" />
                      </>
                    ) : item.category === 'banner' ? (
                      <BannerSurface bannerItem={item} heightClass="h-full" />
                    ) : item.category === 'frame' ? (
                      <StrikeAvatar user={currentUser} shopItems={allCatalog} overrideFrameKey={item.visualKey} size="xl" />
                    ) : item.category === 'name_effect' ? (
                      <span className={`font-display text-3xl font-extrabold tracking-tight ${getNameEffectClasses(item.visualKey)}`}>
                        {currentUser.displayName}
                      </span>
                    ) : item.category === 'badge' ? (
                      <div className="text-center px-4">
                        <div className="text-[11px] font-mono-tabular text-zinc-500 mb-1">Title Preview</div>
                        <div className="font-display text-xl font-bold text-white">
                          {currentUser.displayName} <span className="text-[#FF6A00]">· {item.visualKey}</span>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center gap-2 text-[#FF6A00]">
                        <Rocket className="w-10 h-10" />
                        <span className="font-mono-tabular text-xs text-zinc-300">+1 Server Boost Token</span>
                      </div>
                    )}
                  </div>

                  {/* Card Footer */}
                  <div className="p-4 flex-1 flex flex-col justify-between">
                    <div>
                      <h3 className="font-display font-bold text-white text-base leading-snug">{item.name}</h3>
                      <div className="text-[11px] text-zinc-500 capitalize mt-0.5">
                        {item.category.replace('_', ' ')} · {item.rarity}
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between gap-2">
                      {item.priceInr !== undefined ? (
                        <div className="flex items-center gap-1.5 font-mono-tabular text-sm font-bold text-white">
                          <span>₹{item.priceInr.toLocaleString('en-IN')}</span>
                          {item.originalPriceInr !== undefined && (
                            <span className="text-[11px] text-zinc-500 line-through font-normal">
                              ₹{item.originalPriceInr.toLocaleString('en-IN')}
                            </span>
                          )}
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5 font-mono-tabular text-sm font-bold text-white">
                          <SparkIcon className="w-3.5 h-3.5 text-[#FF6A00]" />
                          <span>{currentUser.isOwner ? 'Free' : item.priceSparks.toLocaleString()}</span>
                          {!currentUser.isOwner && item.originalPrice && (
                            <span className="text-[11px] text-zinc-500 line-through font-normal">
                              {item.originalPrice.toLocaleString()}
                            </span>
                          )}
                        </div>
                      )}

                      <div className="flex items-center gap-1.5 shrink-0">
                        {onGiftItem && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onGiftItem(item);
                            }}
                            title={`Gift ${item.name} to someone`}
                            aria-label={`Gift ${item.name} to someone`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white/[0.07] hover:bg-[#FF6A00]/25 border border-white/10 hover:border-[#FF6A00]/40 text-zinc-200 hover:text-[#FF9D52] transition-colors whitespace-nowrap cursor-pointer"
                          >
                            <Gift className="w-3.5 h-3.5" />
                            <span>Gift</span>
                          </button>
                        )}
                        {!currentUser.isOwner && (item.comingSoon || item.priceInr !== undefined) ? (
                          <button
                            type="button"
                            disabled
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap bg-white/[0.08] border border-white/10 text-zinc-300 cursor-not-allowed"
                          >
                            <Clock className="w-3 h-3 text-[#FF8A33]" />
                            <span>Coming Soon</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busyId === item.id || (!owned && !currentUser.isOwner && (lockedPlayer || !canAfford))}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleAction(item);
                            }}
                            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-45 ${
                              equipped
                                ? 'bg-white/15 text-white hover:bg-white/25'
                                : owned && item.category !== 'bundle'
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
                            ) : owned && item.category !== 'bundle' ? (
                              <span>Equip</span>
                            ) : (
                              <span>
                                {busyId === item.id
                                  ? 'Unlocking...'
                                  : currentUser.isOwner
                                  ? item.category === 'boost' || item.category === 'bundle'
                                    ? 'Claim Free'
                                    : 'Equip Free'
                                  : 'Buy'}
                              </span>
                            )}
                          </button>
                        )}
                      </div>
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
