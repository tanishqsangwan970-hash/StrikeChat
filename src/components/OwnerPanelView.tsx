import React, { useState } from 'react';
import {
  Crown,
  Gift,
  Plus,
  Shield,
  ShoppingBag,
  Trash2,
  Trophy,
  Users,
} from 'lucide-react';
import type {
  ContactInquiry,
  GiveawayItem,
  PublicUser,
  QuestActionType,
  QuestItem,
  ShopCategory,
  ShopItem,
  ShopRarity,
  UserReport,
} from '../types';
import { formatRelativeTime } from '../lib/assets';
import { SparkIcon, StrikeAvatar } from './StrikeLogo';

export function OwnerPanelView({
  currentUser,
  users,
  shopItems,
  quests,
  giveaways,
  ownerPasscodeConfigured,
  stats,
  onClaimOwner,
  onCreateShopItem,
  onDeleteShopItem,
  onCreateQuest,
  onToggleQuest,
  onDeleteQuest,
  onCreateGiveaway,
  onDrawGiveaway,
  onDeleteGiveaway,
  onGrantSparks,
  inquiries,
  onDeleteInquiry,
  reports = [],
  onResolveReport,
  onDeleteReport,
}: {
  currentUser: PublicUser;
  users: PublicUser[];
  shopItems: ShopItem[];
  quests: QuestItem[];
  giveaways: GiveawayItem[];
  inquiries: ContactInquiry[];
  reports?: UserReport[];
  onResolveReport?: (id: string) => Promise<void>;
  onDeleteReport?: (id: string) => Promise<void>;
  ownerPasscodeConfigured: boolean;
  stats: {
    users: number;
    servers: number;
    messages: number;
    sparksInCirculation: number;
    onlineUsers: number;
    activeQuests: number;
    activeGiveaways: number;
    inquiries?: number;
  } | null;
  onClaimOwner: (passcode: string) => Promise<void>;
  onCreateShopItem: (data: {
    name: string;
    description: string;
    category: ShopCategory;
    priceSparks: number;
    rarity: ShopRarity;
    visualKey: string;
    playerOnly?: boolean;
  }) => Promise<void>;
  onDeleteShopItem: (itemId: string) => Promise<void>;
  onCreateQuest: (data: {
    title: string;
    description: string;
    rewardSparks: number;
    actionType: QuestActionType;
    targetCount: number;
    targetGame?: string;
  }) => Promise<void>;
  onToggleQuest: (questId: string, active: boolean) => Promise<void>;
  onDeleteQuest: (questId: string) => Promise<void>;
  onCreateGiveaway: (data: {
    title: string;
    description: string;
    prizeType: 'sparks' | 'item' | 'player';
    prizeAmount: number;
    prizeItemId?: string;
    durationDays: number;
  }) => Promise<void>;
  onDrawGiveaway: (giveawayId: string) => Promise<void>;
  onDeleteGiveaway: (giveawayId: string) => Promise<void>;
  onGrantSparks: (userId: string, amount: number) => Promise<void>;
  onDeleteInquiry: (inquiryId: string) => Promise<void>;
}) {
  const [tab, setTab] = useState<'overview' | 'giveaways' | 'shop' | 'quests' | 'users' | 'inbox'>('overview');
  const [passcode, setPasscode] = useState('');
  const [claimError, setClaimError] = useState('');

  // New Shop Item state
  const [itemName, setItemName] = useState('');
  const [itemDesc, setItemDesc] = useState('');
  const [itemCategory, setItemCategory] = useState<ShopCategory>('frame');
  const [itemRarity, setItemRarity] = useState<ShopRarity>('epic');
  const [itemPrice, setItemPrice] = useState(450);
  const [itemVisualKey, setItemVisualKey] = useState('solar_flare');
  const [itemPlayerOnly, setItemPlayerOnly] = useState(false);

  // New Quest state
  const [questTitle, setQuestTitle] = useState('');
  const [questDesc, setQuestDesc] = useState('');
  const [questReward, setQuestReward] = useState(200);
  const [questType, setQuestType] = useState<QuestActionType>('custom');
  const [questTarget, setQuestTarget] = useState(1);
  const [questGame, setQuestGame] = useState('Valorant');

  // New Giveaway state
  const [gwTitle, setGwTitle] = useState('');
  const [gwDesc, setGwDesc] = useState('');
  const [gwPrizeType, setGwPrizeType] = useState<'sparks' | 'item' | 'player'>('sparks');
  const [gwAmount, setGwAmount] = useState(1000);
  const [gwItemId, setGwItemId] = useState(shopItems[0]?.id || '');
  const [gwDays, setGwDays] = useState(3);

  // Grant Sparks state
  const [grantAmounts, setGrantAmounts] = useState<Record<string, number>>({});

  if (!currentUser.isOwner) {
    return (
      <div className="flex flex-col items-center justify-center h-full px-6 bg-[#0C0C0F]">
        <div className="w-full max-w-md p-6 rounded-xl bg-[#121216] border border-white/10">
          <div className="flex items-center gap-2.5 text-[#FF6A00] mb-3">
            <Shield className="w-5 h-5" />
            <h1 className="font-display text-xl font-bold text-white">Owner Panel Locked</h1>
          </div>
          <p className="text-sm text-zinc-400 leading-relaxed mb-4">
            This panel lets the StrikeChat owner manage giveaways, quests, shop items, and Sparks.
            Access is automatically granted when signed in with the verified owner Google account.
          </p>
          {ownerPasscodeConfigured && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setClaimError('');
                try {
                  await onClaimOwner(passcode);
                  setPasscode('');
                } catch (err) {
                  setClaimError(err instanceof Error ? err.message : 'Invalid passcode.');
                }
              }}
              className="space-y-3"
            >
              <input
                type="password"
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="Enter Owner Passcode"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#09090B] border border-white/10 text-sm text-white focus:outline-none focus:border-[#FF6A00]"
              />
              {claimError && <p className="text-xs text-red-400">{claimError}</p>}
              <button
                type="submit"
                className="w-full py-2.5 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] text-sm font-semibold text-white cursor-pointer"
              >
                Unlock Owner Panel
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  const realUsers = users.filter((u) => u.id !== 'system');

  return (
    <div className="flex flex-col h-full bg-[#0C0C0F]">
      <header className="h-14 shrink-0 px-6 border-b border-white/[0.07] flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <Crown className="w-4 h-4 text-[#FF6A00]" />
          <h1 className="font-display font-bold text-white text-base">Owner Panel</h1>
        </div>
        <div className="flex items-center gap-1 overflow-x-auto">
          {(
            [
              { id: 'overview', label: 'Overview' },
              { id: 'giveaways', label: 'Giveaways' },
              { id: 'shop', label: 'Shop Items' },
              { id: 'quests', label: 'Quests' },
              { id: 'users', label: 'Users & Sparks' },
              { id: 'inbox', label: `Inbox (${inquiries.length})` },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                tab === item.id
                  ? 'bg-[#FF6A00] text-white'
                  : 'text-zinc-400 hover:text-white hover:bg-white/[0.05]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-6 py-6">
        <div className="max-w-5xl mx-auto">
          {tab === 'overview' && (
            <div className="space-y-8">
              <div>
                <h2 className="font-display text-2xl font-bold text-white">StrikeChat Control</h2>
                <p className="text-sm text-zinc-400 mt-1">
                  Manage live giveaways, publish new shop drops, end or launch quests, and distribute Sparks.
                </p>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="p-4 rounded-xl bg-[#121216] border border-white/[0.08]">
                  <div className="text-xs text-zinc-400">Accounts</div>
                  <div className="font-mono-tabular text-2xl font-bold text-white mt-1">
                    {stats?.users ?? realUsers.length}
                  </div>
                </div>
                <div className="p-4 rounded-xl bg-[#121216] border border-white/[0.08]">
                  <div className="text-xs text-zinc-400">Messages Saved</div>
                  <div className="font-mono-tabular text-2xl font-bold text-white mt-1">
                    {stats?.messages ?? '—'}
                  </div>
                </div>
                <div className="p-4 rounded-xl bg-[#121216] border border-white/[0.08]">
                  <div className="text-xs text-zinc-400">Sparks Supply</div>
                  <div className="font-mono-tabular text-2xl font-bold text-[#FF8A33] mt-1">
                    {(stats?.sparksInCirculation ?? 0).toLocaleString()}
                  </div>
                </div>
                <div className="p-4 rounded-xl bg-[#121216] border border-white/[0.08]">
                  <div className="text-xs text-zinc-400">Live Giveaways</div>
                  <div className="font-mono-tabular text-2xl font-bold text-white mt-1">
                    {giveaways.filter((g) => g.status === 'active').length}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                <button
                  type="button"
                  onClick={() => setTab('giveaways')}
                  className="p-4 rounded-xl bg-[#121216] border border-white/[0.08] hover:border-[#FF6A00] text-left transition-colors cursor-pointer"
                >
                  <Trophy className="w-5 h-5 text-[#FF6A00] mb-2" />
                  <div className="font-semibold text-sm text-white">Host a Giveaway</div>
                  <div className="text-xs text-zinc-400 mt-0.5">Drop Sparks, Shop Items, or Flare passes.</div>
                </button>
                <button
                  type="button"
                  onClick={() => setTab('shop')}
                  className="p-4 rounded-xl bg-[#121216] border border-white/[0.08] hover:border-[#FF6A00] text-left transition-colors cursor-pointer"
                >
                  <ShoppingBag className="w-5 h-5 text-[#FF6A00] mb-2" />
                  <div className="font-semibold text-sm text-white">Add Shop Item</div>
                  <div className="text-xs text-zinc-400 mt-0.5">Publish frames, banners, name effects, and titles.</div>
                </button>
                <button
                  type="button"
                  onClick={() => setTab('quests')}
                  className="p-4 rounded-xl bg-[#121216] border border-white/[0.08] hover:border-[#FF6A00] text-left transition-colors cursor-pointer"
                >
                  <Gift className="w-5 h-5 text-[#FF6A00] mb-2" />
                  <div className="font-semibold text-sm text-white">Create or End Quest</div>
                  <div className="text-xs text-zinc-400 mt-0.5">Control how members earn Sparks across StrikeChat.</div>
                </button>
              </div>
            </div>
          )}

          {tab === 'giveaways' && (
            <div className="space-y-8">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!gwTitle.trim()) return;
                  await onCreateGiveaway({
                    title: gwTitle.trim(),
                    description: gwDesc.trim(),
                    prizeType: gwPrizeType,
                    prizeAmount: gwAmount,
                    prizeItemId: gwPrizeType === 'item' ? gwItemId : undefined,
                    durationDays: gwDays,
                  });
                  setGwTitle('');
                  setGwDesc('');
                }}
                className="p-5 rounded-xl bg-[#121216] border border-white/[0.08] space-y-4"
              >
                <h3 className="font-display font-bold text-white text-lg">Create Giveaway</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    required
                    type="text"
                    value={gwTitle}
                    onChange={(e) => setGwTitle(e.target.value)}
                    placeholder="Giveaway title (e.g. Weekend Spark Drop)"
                    className="px-3.5 py-2 rounded-lg bg-[#09090B] border border-white/10 text-sm text-white focus:outline-none focus:border-[#FF6A00]"
                  />
                  <select
                    value={gwPrizeType}
                    onChange={(e) => setGwPrizeType(e.target.value as 'sparks' | 'item' | 'player')}
                    className="px-3.5 py-2 rounded-lg bg-[#09090B] border border-white/10 text-sm text-white focus:outline-none focus:border-[#FF6A00]"
                  >
                    <option value="sparks">Prize: Sparks</option>
                    <option value="item">Prize: Shop Item</option>
                    <option value="player">Prize: StrikeChat Flare Membership</option>
                  </select>
                </div>
                <input
                  type="text"
                  value={gwDesc}
                  onChange={(e) => setGwDesc(e.target.value)}
                  placeholder="Short description for entrants..."
                  className="w-full px-3.5 py-2 rounded-lg bg-[#09090B] border border-white/10 text-sm text-white focus:outline-none focus:border-[#FF6A00]"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {gwPrizeType === 'sparks' ? (
                    <input
                      type="number"
                      min={1}
                      value={gwAmount}
                      onChange={(e) => setGwAmount(Number(e.target.value))}
                      placeholder="Sparks amount"
                      className="px-3.5 py-2 rounded-lg bg-[#09090B] border border-white/10 text-sm text-white font-mono-tabular focus:outline-none focus:border-[#FF6A00]"
                    />
                  ) : gwPrizeType === 'item' ? (
                    <select
                      value={gwItemId}
                      onChange={(e) => setGwItemId(e.target.value)}
                      className="px-3.5 py-2 rounded-lg bg-[#09090B] border border-white/10 text-sm text-white focus:outline-none focus:border-[#FF6A00]"
                    >
                      {shopItems.map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="px-3.5 py-2 rounded-lg bg-[#09090B] border border-white/10 text-xs text-zinc-400 flex items-center">
                      Grants StrikeChat Flare + 2 Boost Tokens
                    </div>
                  )}
                  <input
                    type="number"
                    min={1}
                    max={90}
                    value={gwDays}
                    onChange={(e) => setGwDays(Number(e.target.value))}
                    placeholder="Duration in days"
                    className="px-3.5 py-2 rounded-lg bg-[#09090B] border border-white/10 text-sm text-white font-mono-tabular focus:outline-none focus:border-[#FF6A00]"
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] text-xs font-semibold text-white cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Launch Giveaway</span>
                </button>
              </form>

              <div className="divide-y divide-white/[0.07] border-t border-b border-white/[0.07]">
                {giveaways.map((gw) => (
                  <div key={gw.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="font-semibold text-white text-sm">{gw.title}</div>
                      <div className="text-xs text-zinc-400 font-mono-tabular mt-0.5">
                        {gw.status === 'active' ? 'Active' : `Winner: ${gw.winnerName || 'Drawn'}`} ·{' '}
                        {gw.entrantIds.length} entrants
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {gw.status === 'active' && (
                        <button
                          type="button"
                          onClick={() => onDrawGiveaway(gw.id)}
                          className="px-3 py-1.5 rounded-md bg-[#FF6A00] hover:bg-[#e55f00] text-xs font-semibold text-white cursor-pointer"
                        >
                          Draw Winner
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteGiveaway(gw.id)}
                        className="p-1.5 rounded-md text-zinc-500 hover:text-red-400 hover:bg-red-500/10 cursor-pointer"
                        title="Delete giveaway"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'shop' && (
            <div className="space-y-8">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!itemName.trim()) return;
                  await onCreateShopItem({
                    name: itemName.trim(),
                    description: itemDesc.trim(),
                    category: itemCategory,
                    priceSparks: itemPrice,
                    rarity: itemRarity,
                    visualKey: itemVisualKey,
                    playerOnly: itemPlayerOnly,
                  });
                  setItemName('');
                  setItemDesc('');
                }}
                className="p-5 rounded-xl bg-[#121216] border border-white/[0.08] space-y-4"
              >
                <h3 className="font-display font-bold text-white text-lg">Add Shop Item</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    required
                    type="text"
                    value={itemName}
                    onChange={(e) => setItemName(e.target.value)}
                    placeholder="Item name"
                    className="px-3.5 py-2 rounded-lg bg-[#09090B] border border-white/10 text-sm text-white focus:outline-none focus:border-[#FF6A00]"
                  />
                  <select
                    value={itemCategory}
                    onChange={(e) => {
                      const cat = e.target.value as ShopCategory;
                      setItemCategory(cat);
                      if (cat === 'frame') setItemVisualKey('solar_flare');
                      if (cat === 'banner') setItemVisualKey('carbon_grid');
                      if (cat === 'name_effect') setItemVisualKey('ignite_orange');
                      if (cat === 'badge') setItemVisualKey('Striker');
                      if (cat === 'boost') setItemVisualKey('boost_token');
                    }}
                    className="px-3.5 py-2 rounded-lg bg-[#09090B] border border-white/10 text-sm text-white focus:outline-none focus:border-[#FF6A00]"
                  >
                    <option value="frame">Avatar Frame</option>
                    <option value="banner">Profile Banner</option>
                    <option value="name_effect">Name Effect</option>
                    <option value="badge">Profile Title</option>
                    <option value="boost">Boost Token</option>
                  </select>
                  <input
                    type="number"
                    min={99}
                    max={1000}
                    value={itemPrice}
                    onChange={(e) => setItemPrice(Number(e.target.value))}
                    placeholder="Price (99–1000 Sparks)"
                    className="px-3.5 py-2 rounded-lg bg-[#09090B] border border-white/10 text-sm text-white font-mono-tabular focus:outline-none focus:border-[#FF6A00]"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    value={itemDesc}
                    onChange={(e) => setItemDesc(e.target.value)}
                    placeholder="Item description"
                    className="sm:col-span-2 px-3.5 py-2 rounded-lg bg-[#09090B] border border-white/10 text-sm text-white focus:outline-none focus:border-[#FF6A00]"
                  />
                  <select
                    value={itemRarity}
                    onChange={(e) => setItemRarity(e.target.value as ShopRarity)}
                    className="px-3.5 py-2 rounded-lg bg-[#09090B] border border-white/10 text-sm text-white focus:outline-none focus:border-[#FF6A00]"
                  >
                    <option value="common">Common</option>
                    <option value="rare">Rare</option>
                    <option value="epic">Epic</option>
                    <option value="legendary">Legendary</option>
                  </select>
                </div>
                <div className="flex flex-wrap items-center gap-4">
                  <input
                    type="text"
                    value={itemVisualKey}
                    onChange={(e) => setItemVisualKey(e.target.value)}
                    placeholder="Style key / badge label"
                    className="px-3.5 py-2 rounded-lg bg-[#09090B] border border-white/10 text-xs text-white font-mono-tabular focus:outline-none focus:border-[#FF6A00]"
                  />
                  <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={itemPlayerOnly}
                      onChange={(e) => setItemPlayerOnly(e.target.checked)}
                      className="accent-[#FF6A00]"
                    />
                    <span>Flare members only</span>
                  </label>
                  <button
                    type="submit"
                    className="ml-auto inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] text-xs font-semibold text-white cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Publish Item</span>
                  </button>
                </div>
              </form>

              <div className="divide-y divide-white/[0.07] border-t border-b border-white/[0.07]">
                {shopItems.map((item) => (
                  <div key={item.id} className="py-3 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="font-semibold text-white text-sm truncate">{item.name}</div>
                      <div className="text-xs text-zinc-500 font-mono-tabular capitalize">
                        {item.category.replace('_', ' ')} · {item.rarity} · {item.priceSparks} Sparks
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteShopItem(item.id)}
                      className="p-1.5 rounded-md text-zinc-500 hover:text-red-400 hover:bg-red-500/10 cursor-pointer"
                      title="Delete item"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'quests' && (
            <div className="space-y-8">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!questTitle.trim()) return;
                  await onCreateQuest({
                    title: questTitle.trim(),
                    description: questDesc.trim(),
                    rewardSparks: questReward,
                    actionType: questType,
                    targetCount: questTarget,
                    ...(questType === 'play_game' ? { targetGame: questGame.trim() || 'Valorant' } : {}),
                  });
                  setQuestTitle('');
                  setQuestDesc('');
                }}
                className="p-5 rounded-xl bg-[#121216] border border-white/[0.08] space-y-4"
              >
                <h3 className="font-display font-bold text-white text-lg">Create Quest</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    required
                    type="text"
                    value={questTitle}
                    onChange={(e) => setQuestTitle(e.target.value)}
                    placeholder="Quest title"
                    className="px-3.5 py-2 rounded-lg bg-[#09090B] border border-white/10 text-sm text-white focus:outline-none focus:border-[#FF6A00]"
                  />
                  <input
                    type="number"
                    min={10}
                    value={questReward}
                    onChange={(e) => setQuestReward(Number(e.target.value))}
                    placeholder="Sparks reward"
                    className="px-3.5 py-2 rounded-lg bg-[#09090B] border border-white/10 text-sm text-white font-mono-tabular focus:outline-none focus:border-[#FF6A00]"
                  />
                </div>
                <input
                  type="text"
                  value={questDesc}
                  onChange={(e) => setQuestDesc(e.target.value)}
                  placeholder="Instructions for members..."
                  className="w-full px-3.5 py-2 rounded-lg bg-[#09090B] border border-white/10 text-sm text-white focus:outline-none focus:border-[#FF6A00]"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <select
                    value={questType}
                    onChange={(e) => {
                      const next = e.target.value as QuestActionType;
                      setQuestType(next);
                      if (next === 'play_game' && questTarget < 5) setQuestTarget(15);
                    }}
                    className="px-3.5 py-2 rounded-lg bg-[#09090B] border border-white/10 text-sm text-white focus:outline-none focus:border-[#FF6A00]"
                  >
                    <option value="custom">Instant / Owner Event</option>
                    <option value="play_game">Play a Game (Minutes)</option>
                    <option value="daily_checkin">Daily Check-In</option>
                    <option value="send_message">Send Messages</option>
                    <option value="join_server">Join/Create Servers</option>
                    <option value="update_profile">Update Profile</option>
                    <option value="add_friend">Add Friends</option>
                  </select>
                  <input
                    type="number"
                    min={1}
                    max={questType === 'play_game' ? 600 : 100}
                    value={questTarget}
                    onChange={(e) => setQuestTarget(Number(e.target.value))}
                    placeholder={questType === 'play_game' ? 'Minutes required (e.g. 15)' : 'Target count'}
                    className="px-3.5 py-2 rounded-lg bg-[#09090B] border border-white/10 text-sm text-white font-mono-tabular focus:outline-none focus:border-[#FF6A00]"
                  />
                </div>
                {questType === 'play_game' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={questGame}
                      onChange={(e) => setQuestGame(e.target.value)}
                      placeholder="Game name (e.g. Valorant, BGMI, Minecraft, Any)"
                      className="px-3.5 py-2 rounded-lg bg-[#09090B] border border-white/10 text-sm text-white focus:outline-none focus:border-[#FF6A00]"
                    />
                    <p className="text-xs text-zinc-400 self-center">
                      Tracked automatically on the player&apos;s device ({questTarget} min target).
                    </p>
                  </div>
                )}
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] text-xs font-semibold text-white cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Quest</span>
                </button>
              </form>

              <div className="divide-y divide-white/[0.07] border-t border-b border-white/[0.07]">
                {quests.map((q) => (
                  <div key={q.id} className="py-3.5 flex items-center justify-between gap-4">
                    <div>
                      <div className="font-semibold text-white text-sm">{q.title}</div>
                      <div className="text-xs text-zinc-500 font-mono-tabular">
                        +{q.rewardSparks} Sparks · {q.active ? 'Active' : 'Ended'}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onToggleQuest(q.id, !q.active)}
                        className="px-3 py-1.5 rounded-md bg-white/[0.07] hover:bg-white/15 text-xs font-medium text-white cursor-pointer"
                      >
                        {q.active ? 'End Quest' : 'Reactivate'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteQuest(q.id)}
                        className="p-1.5 rounded-md text-zinc-500 hover:text-red-400 hover:bg-red-500/10 cursor-pointer"
                        title="Delete quest"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'users' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-zinc-300">
                <Users className="w-4 h-4 text-[#FF6A00]" />
                <span className="font-display font-bold text-lg text-white">
                  Registered Members ({realUsers.length})
                </span>
              </div>
              <div className="divide-y divide-white/[0.07] border-t border-b border-white/[0.07]">
                {realUsers.map((user) => {
                  const amt = grantAmounts[user.id] ?? 250;
                  return (
                    <div
                      key={user.id}
                      className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <StrikeAvatar user={user} shopItems={shopItems} size="md" showPresence />
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-white truncate">
                            {user.displayName}{' '}
                            {user.isOwner && (
                              <span className="text-[11px] text-[#FF8A33] font-normal">· Owner</span>
                            )}
                          </div>
                          <div className="text-xs text-zinc-500 truncate font-mono-tabular">
                            @{user.username} {user.email ? `· ${user.email}` : ''}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 flex-wrap">
                        <span className="inline-flex items-center gap-1 font-mono-tabular text-xs text-white mr-2">
                          <SparkIcon className="w-3.5 h-3.5 text-[#FF6A00]" />
                          {user.isOwner ? '∞ Unlimited' : user.sparks.toLocaleString()}
                        </span>
                        <input
                          type="number"
                          value={amt}
                          onChange={(e) =>
                            setGrantAmounts((prev) => ({
                              ...prev,
                              [user.id]: Number(e.target.value),
                            }))
                          }
                          className="w-24 px-2 py-1.5 rounded-md bg-[#121216] border border-white/10 text-xs font-mono-tabular text-white focus:outline-none focus:border-[#FF6A00]"
                        />
                        <button
                          type="button"
                          onClick={() => onGrantSparks(user.id, amt)}
                          className="px-3 py-1.5 rounded-md bg-[#FF6A00] hover:bg-[#e55f00] text-xs font-semibold text-white cursor-pointer"
                        >
                          Give Sparks
                        </button>
                        <button
                          type="button"
                          onClick={() => onGrantSparks(user.id, 10000)}
                          className="px-2.5 py-1.5 rounded-md bg-white/[0.08] hover:bg-white/15 text-[11px] font-semibold text-zinc-200 cursor-pointer"
                          title="Gift 10,000 Sparks"
                        >
                          +10k
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
              <p className="text-[11px] text-zinc-500">
                As Owner, you have unlimited Sparks and free access to all shop items and perks. Giving Sparks never deducts from your balance.
              </p>
            </div>
          )}

          {tab === 'inbox' && (
            <div className="space-y-8">
              <div className="space-y-4">
                <div>
                  <h2 className="font-display text-2xl font-bold text-white">
                    Moderation Reports ({reports.filter((r) => r.status === 'open').length} open)
                  </h2>
                  <p className="text-sm text-zinc-400 mt-1">
                    User and message reports submitted by StrikeChat members.
                  </p>
                </div>
                {reports.length === 0 ? (
                  <div className="py-8 text-center border border-dashed border-white/10 rounded-xl text-sm text-zinc-500">
                    No moderation reports submitted yet.
                  </div>
                ) : (
                  <div className="divide-y divide-white/[0.07] border-t border-b border-white/[0.07]">
                    {reports.map((rpt) => (
                      <div key={rpt.id} className="py-4 flex items-start justify-between gap-4">
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                rpt.status === 'open'
                                  ? 'bg-red-500/20 text-red-300'
                                  : 'bg-emerald-500/20 text-emerald-300'
                              }`}
                            >
                              {rpt.status}
                            </span>
                            <span className="font-semibold text-sm text-white">{rpt.reason}</span>
                            <span className="text-xs text-zinc-500 font-mono-tabular">
                              · {formatRelativeTime(rpt.createdAt)}
                            </span>
                          </div>
                          <div className="text-xs text-[#FF8A33]">
                            Target: <span className="font-semibold">{rpt.targetUserName}</span> · Reported by {rpt.reporterName}
                          </div>
                          {rpt.messageExcerpt && (
                            <div className="mt-1.5 px-3 py-2 rounded-lg bg-white/[0.04] border border-white/[0.07] text-xs text-zinc-300">
                              &ldquo;{rpt.messageExcerpt}&rdquo;
                            </div>
                          )}
                          {rpt.details && (
                            <p className="text-xs text-zinc-300 leading-relaxed whitespace-pre-wrap pt-1">
                              {rpt.details}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {rpt.status === 'open' && onResolveReport && (
                            <button
                              type="button"
                              onClick={() => void onResolveReport(rpt.id)}
                              className="px-2.5 py-1.5 rounded-md bg-emerald-600/20 hover:bg-emerald-600/40 text-[11px] font-semibold text-emerald-300 cursor-pointer"
                            >
                              Resolve
                            </button>
                          )}
                          {onDeleteReport && (
                            <button
                              type="button"
                              onClick={() => void onDeleteReport(rpt.id)}
                              className="p-1.5 rounded-md text-zinc-500 hover:text-red-400 hover:bg-red-500/10 cursor-pointer"
                              title="Delete report"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-4">
                <div>
                  <h2 className="font-display text-2xl font-bold text-white">Contact Us Inbox</h2>
                  <p className="text-sm text-zinc-400 mt-1">
                    Messages submitted from the StrikeChat Contact Us page.
                  </p>
                </div>
                {inquiries.length === 0 ? (
                  <div className="py-12 text-center border border-dashed border-white/10 rounded-xl text-sm text-zinc-500">
                    No messages yet.
                  </div>
                ) : (
                  <div className="divide-y divide-white/[0.07] border-t border-b border-white/[0.07]">
                    {inquiries.map((inq) => (
                      <div key={inq.id} className="py-4 flex items-start justify-between gap-4">
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-sm text-white">{inq.subject}</span>
                            <span className="text-xs text-zinc-500 font-mono-tabular">
                              · {formatRelativeTime(inq.createdAt)}
                            </span>
                          </div>
                          <div className="text-xs text-[#FF8A33] font-mono-tabular">
                            {inq.name} · {inq.email}
                          </div>
                          <p className="text-sm text-zinc-300 leading-relaxed whitespace-pre-wrap pt-1">
                            {inq.message}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteInquiry(inq.id)}
                          className="p-1.5 rounded-md text-zinc-500 hover:text-red-400 hover:bg-red-500/10 cursor-pointer shrink-0"
                          title="Delete inquiry"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
