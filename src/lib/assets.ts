import shopMidnightHowl from '../assets/images/shop_midnight_howl_1797853915935.jpg';
import shopSpiritWolf from '../assets/images/shop_spirit_wolf_1797853916768.jpg';
import shopAuroraFox from '../assets/images/shop_aurora_fox_1797853916976.jpg';
import shopInkSteel from '../assets/images/shop_ink_steel_1797853917440.jpg';
import shopDarkMoon from '../assets/images/shop_dark_moon_1797853915710.jpg';
import shopTrappedSouls from '../assets/images/shop_trapped_souls_1797853916430.jpg';
import shopShadowRaven from '../assets/images/shop_shadow_raven_1797936201394.jpg';
import shopCrimsonFox from '../assets/images/shop_crimson_fox_1797936201577.jpg';
import shopFrostWolf from '../assets/images/shop_frost_wolf_1797936204000.jpg';
import shopLunarEclipse from '../assets/images/shop_lunar_eclipse_1797936203384.jpg';
import shopPhantomEmber from '../assets/images/shop_phantom_ember_1797936203003.jpg';
import shopObsidianKitsune from '../assets/images/shop_obsidian_kitsune_1797936201839.jpg';
import type { ShopItem } from '../types';

export const STRIKE_IMAGES = {
  authHero: '/src/assets/images/strike_auth_hero_1797840956731.jpg',
  bannerMagma: '/src/assets/images/strike_banner_magma_1797840957580.jpg',
  bannerPrism: '/src/assets/images/strike_banner_prism_1797840956619.jpg',
  avatarStriker: '/src/assets/images/strike_avatar_striker_1797840957699.jpg',
  avatarApex: '/src/assets/images/strike_avatar_apex_1797840957328.jpg',
  shopMidnightHowl,
  shopSpiritWolf,
  shopAuroraFox,
  shopInkSteel,
  shopDarkMoon,
  shopTrappedSouls,
  shopShadowRaven,
  shopCrimsonFox,
  shopFrostWolf,
  shopLunarEclipse,
  shopPhantomEmber,
  shopObsidianKitsune,
} as const;

export const SERVER_BANNER_GRADIENTS: Array<{ id: string; label: string; css: string }> = [
  { id: 'blue', label: 'Electric Blue', css: 'linear-gradient(135deg, #2563EB 0%, #3B82F6 55%, #1D4ED8 100%)' },
  { id: 'pink', label: 'Neon Pink', css: 'linear-gradient(135deg, #DB2777 0%, #F472B6 55%, #BE185D 100%)' },
  { id: 'red', label: 'Crimson Flare', css: 'linear-gradient(135deg, #DC2626 0%, #F87171 55%, #991B1B 100%)' },
  { id: 'orange', label: 'Strike Orange', css: 'linear-gradient(135deg, #EA580C 0%, #FB923C 55%, #C2410C 100%)' },
  { id: 'yellow', label: 'Solar Gold', css: 'linear-gradient(135deg, #CA8A04 0%, #FDE047 55%, #A16207 100%)' },
  { id: 'purple', label: 'Amethyst Haze', css: 'linear-gradient(135deg, #7C3AED 0%, #A78BFA 55%, #5B21B6 100%)' },
  { id: 'sky', label: 'Azure Sky', css: 'linear-gradient(135deg, #0284C7 0%, #38BDF8 55%, #0369A1 100%)' },
  { id: 'mint', label: 'Aurora Mint', css: 'linear-gradient(135deg, #0D9488 0%, #5EEAD4 55%, #0F766E 100%)' },
  { id: 'olive', label: 'Moss Olive', css: 'linear-gradient(135deg, #4D7C0F 0%, #84CC16 55%, #3F6212 100%)' },
  { id: 'obsidian', label: 'Obsidian Noir', css: 'linear-gradient(135deg, #18181B 0%, #52525B 55%, #09090B 100%)' },
];

export function getServerBannerCss(bannerColor?: string): string {
  const match = SERVER_BANNER_GRADIENTS.find((g) => g.id === bannerColor);
  if (match) return match.css;
  if (bannerColor && (bannerColor.startsWith('#') || bannerColor.startsWith('linear-gradient'))) {
    return bannerColor;
  }
  return SERVER_BANNER_GRADIENTS[3].css;
}

export const PRESET_AVATARS = [
  { id: 'hawk', label: 'Cyber Hawk', url: STRIKE_IMAGES.avatarStriker },
  { id: 'apex', label: 'White Visor', url: STRIKE_IMAGES.avatarApex },
  { id: 'ember_monogram', label: 'Ember Grid', url: STRIKE_IMAGES.bannerMagma },
  { id: 'prism_shard', label: 'Prism Cut', url: STRIKE_IMAGES.bannerPrism },
];

export const PRESET_BANNERS = [
  { id: 'none', label: 'Obsidian Default', url: '' },
  { id: 'magma', label: 'Magma Horizon', url: STRIKE_IMAGES.bannerMagma },
  { id: 'prism', label: 'Prism Velocity', url: STRIKE_IMAGES.bannerPrism },
  { id: 'blades', label: 'Monolith Blades', url: STRIKE_IMAGES.authHero },
  { id: 'midnight_howl', label: 'Midnight Howl', url: shopMidnightHowl },
  { id: 'ink_steel', label: 'Of Ink and Steel', url: shopInkSteel },
  { id: 'dark_moon', label: 'Dark Moon', url: shopDarkMoon },
  { id: 'shadow_raven', label: 'Shadow Raven', url: shopShadowRaven },
  { id: 'frost_wolf', label: 'Frost Wolf', url: shopFrostWolf },
  { id: 'lunar_eclipse', label: 'Lunar Eclipse', url: shopLunarEclipse },
];

export const SHOP_PRICE_MIN = 29;
export const SHOP_PRICE_MAX = 699;

export const SHOP_SPARKS_PRICE_OVERRIDES: Record<string, number> = {
  item_badge_dayone: 49,
  item_banner_carbon: 69,
  item_frame_solar: 79,
  item_frame_obsidian: 99,
  item_banner_magma: 119,
  item_banner_prism: 129,
  item_name_molten: 149,
  item_frame_ember: 179,
  item_frame_whiteout: 249,
};

export function clampShopPrice(price: number): number {
  const num = Math.round(Number(price) || 0);
  return Math.min(SHOP_PRICE_MAX, Math.max(SHOP_PRICE_MIN, num));
}

export const EXTENDED_SHOP_ITEMS: Array<Omit<ShopItem, 'createdAt'>> = [
  {
    id: 'item_effect_midnight_howl',
    name: 'Midnight Howl',
    description: 'Ethereal full moon with a silhouetted white wolf howling into violet night mist.',
    category: 'effect',
    priceSparks: 0,
    priceInr: 99,
    comingSoon: true,
    rarity: 'epic',
    visualKey: 'midnight_howl',
    imageUrl: shopMidnightHowl,
  },
  {
    id: 'item_nameplate_spirit_wolf',
    name: 'Spirit Wolf',
    description: 'Glowing violet-eyed wolf nameplate that wraps behind your name across chats and sidebars.',
    category: 'nameplate',
    priceSparks: 0,
    priceInr: 99,
    comingSoon: true,
    rarity: 'epic',
    visualKey: 'spirit_wolf',
    imageUrl: shopSpiritWolf,
  },
  {
    id: 'item_frame_aurora_fox',
    name: 'Aurora Fox Noir',
    description: 'Silver-and-obsidian fox spirit decoration with pointed ears and curling rim-lit tail.',
    category: 'frame',
    priceSparks: 0,
    priceInr: 149,
    comingSoon: true,
    rarity: 'legendary',
    visualKey: 'aurora_fox',
    imageUrl: shopAuroraFox,
  },
  {
    id: 'item_effect_ink_steel',
    name: 'Of Ink and Steel',
    description: 'Minimalist sumi-e samurai standing beneath a torii gate under a crimson rising sun.',
    category: 'effect',
    priceSparks: 0,
    priceInr: 129,
    comingSoon: true,
    rarity: 'legendary',
    visualKey: 'ink_steel',
    imageUrl: shopInkSteel,
  },
  {
    id: 'item_bundle_dark_moon',
    name: '4pc Dark Moon Bundle',
    description: 'Includes Midnight Howl effect, Spirit Wolf nameplate, Aurora Fox Noir frame, and Dark Moon banner.',
    category: 'bundle',
    priceSparks: 0,
    priceInr: 299,
    originalPriceInr: 406,
    comingSoon: true,
    tag: '-26%',
    rarity: 'legendary',
    visualKey: 'dark_moon_bundle',
    imageUrl: shopDarkMoon,
    bundleItems: [
      'item_effect_midnight_howl',
      'item_nameplate_spirit_wolf',
      'item_frame_aurora_fox',
      'item_banner_dark_moon',
    ],
  },
  {
    id: 'item_effect_trapped_souls',
    name: 'Trapped Souls',
    description: 'Monochrome graphic-novel skeletal hand pressing through frosted dark glass.',
    category: 'effect',
    priceSparks: 0,
    priceInr: 119,
    comingSoon: true,
    tag: 'LIMITED',
    rarity: 'epic',
    visualKey: 'trapped_souls',
    imageUrl: shopTrappedSouls,
  },
  {
    id: 'item_banner_dark_moon',
    name: 'Dark Moon Shards',
    description: 'Swirling teal mist, silhouettes of flying crows, and shattered crystal shards.',
    category: 'banner',
    priceSparks: 0,
    priceInr: 59,
    comingSoon: true,
    rarity: 'epic',
    visualKey: 'dark_moon',
    imageUrl: shopDarkMoon,
  },
  {
    id: 'item_banner_ink_steel',
    name: 'Crimson Torii Banner',
    description: 'Wide sumi-e samurai banner painted with charcoal brush strokes and red sun.',
    category: 'banner',
    priceSparks: 0,
    priceInr: 59,
    comingSoon: true,
    rarity: 'epic',
    visualKey: 'ink_steel',
    imageUrl: shopInkSteel,
  },
  {
    id: 'item_boost_pack',
    name: 'Server Boost Token',
    description: 'Adds 1 permanent boost to any Strike server you pick.',
    category: 'boost',
    priceSparks: 0,
    priceInr: 29,
    comingSoon: true,
    rarity: 'rare',
    visualKey: 'boost_token',
  },
  // --- 10 New Dark-Fantasy INR Items (₹29–₹199, Coming Soon) ---
  {
    id: 'item_badge_night_howler',
    name: 'Night Howler',
    description: 'Moonlit pack title displayed next to your name across servers and DMs.',
    category: 'badge',
    priceSparks: 0,
    priceInr: 29,
    comingSoon: true,
    rarity: 'common',
    visualKey: 'HOWLER',
    tag: 'NEW',
  },
  {
    id: 'item_name_spectral_violet',
    name: 'Spectral Violet',
    description: 'Animated indigo, violet, and ice-cyan shimmer flowing across your display name.',
    category: 'name_effect',
    priceSparks: 0,
    priceInr: 49,
    comingSoon: true,
    rarity: 'rare',
    visualKey: 'spectral_violet',
    tag: 'NEW',
  },
  {
    id: 'item_nameplate_shadow_raven',
    name: 'Raven Mist',
    description: 'Spectral indigo feathers and mist sweeping quietly behind your name bar.',
    category: 'nameplate',
    priceSparks: 0,
    priceInr: 79,
    comingSoon: true,
    rarity: 'rare',
    visualKey: 'shadow_raven',
    imageUrl: shopShadowRaven,
    tag: 'NEW',
  },
  {
    id: 'item_banner_lunar_eclipse',
    name: 'Lunar Eclipse',
    description: 'Total eclipse blazing with a molten amber corona over pitch-black void clouds.',
    category: 'banner',
    priceSparks: 0,
    priceInr: 79,
    comingSoon: true,
    rarity: 'rare',
    visualKey: 'lunar_eclipse',
    imageUrl: shopLunarEclipse,
    tag: 'NEW',
  },
  {
    id: 'item_nameplate_frost_wolf',
    name: 'Frost Fang',
    description: 'Icy cyan aurora wolf nameplate that highlights your profile in member lists.',
    category: 'nameplate',
    priceSparks: 0,
    priceInr: 99,
    comingSoon: true,
    rarity: 'epic',
    visualKey: 'frost_wolf',
    imageUrl: shopFrostWolf,
    tag: 'NEW',
  },
  {
    id: 'item_banner_shadow_raven',
    name: 'Shadow Raven',
    description: 'Obsidian raven perched above drifting silver-violet embers in midnight fog.',
    category: 'banner',
    priceSparks: 0,
    priceInr: 99,
    comingSoon: true,
    rarity: 'epic',
    visualKey: 'shadow_raven',
    imageUrl: shopShadowRaven,
    tag: 'NEW',
  },
  {
    id: 'item_frame_crimson_fox',
    name: 'Crimson Fox',
    description: 'Blazing scarlet kitsune energy ring orbiting your avatar with molten amber sparks.',
    category: 'frame',
    priceSparks: 0,
    priceInr: 149,
    comingSoon: true,
    rarity: 'legendary',
    visualKey: 'crimson_fox',
    imageUrl: shopCrimsonFox,
    tag: 'NEW',
  },
  {
    id: 'item_banner_frost_wolf',
    name: 'Frost Wolf',
    description: 'Spectral ice wolf standing beneath glowing teal aurora borealis curtains.',
    category: 'banner',
    priceSparks: 0,
    priceInr: 129,
    comingSoon: true,
    rarity: 'epic',
    visualKey: 'frost_wolf',
    imageUrl: shopFrostWolf,
    tag: 'NEW',
  },
  {
    id: 'item_effect_phantom_ember',
    name: 'Phantom Ember',
    description: 'Ghostly teal and pale ember flame wisps spiraling through sumi-e ink smoke.',
    category: 'effect',
    priceSparks: 0,
    priceInr: 179,
    comingSoon: true,
    rarity: 'legendary',
    visualKey: 'phantom_ember',
    imageUrl: shopPhantomEmber,
    tag: 'NEW',
  },
  {
    id: 'item_frame_obsidian_kitsune',
    name: 'Obsidian Kitsune',
    description: 'Sumi-e ink and molten gold kitsune halo encircling your avatar in high contrast.',
    category: 'frame',
    priceSparks: 0,
    priceInr: 199,
    comingSoon: true,
    rarity: 'legendary',
    visualKey: 'obsidian_kitsune',
    imageUrl: shopObsidianKitsune,
    tag: 'NEW',
  },
];

export interface StrikeGifDef {
  id: string;
  label: string;
  caption: string;
  sublabel: string;
  tags: string[];
  variant: 'gg' | 'fire' | 'volt' | 'clap' | 'locked' | 'party' | 'no_way' | 'boost';
}

export const STRIKE_GIFS: StrikeGifDef[] = [
  { id: 'gif_gg', label: 'GG', caption: 'GG', sublabel: 'CLEAN WIN', tags: ['gg', 'win', 'victory', 'good game', 'clutch'], variant: 'gg' },
  { id: 'gif_fire', label: 'On Fire', caption: 'HEAT', sublabel: 'UNSTOPPABLE', tags: ['fire', 'hot', 'hype', 'lit', 'streak'], variant: 'fire' },
  { id: 'gif_volt', label: 'Strike Voltage', caption: 'STRIKE', sublabel: 'HIGH VOLTAGE', tags: ['strike', 'bolt', 'energy', 'spark', 'fast'], variant: 'volt' },
  { id: 'gif_clap', label: 'Respect', caption: 'W PLAY', sublabel: 'RESPECT', tags: ['w', 'clap', 'respect', 'nice', 'pro'], variant: 'clap' },
  { id: 'gif_locked', label: 'Locked In', caption: 'LOCKED IN', sublabel: 'ZERO DISTRACTIONS', tags: ['focus', 'locked', 'ready', 'ranked', 'grind'], variant: 'locked' },
  { id: 'gif_party', label: 'Squad Drop', caption: 'LETS GO', sublabel: 'DROP IN', tags: ['party', 'go', 'squad', 'hype', 'celebrate'], variant: 'party' },
  { id: 'gif_noway', label: 'No Way', caption: 'NO WAY', sublabel: 'INSANE CLIP', tags: ['shock', 'wow', 'clip', 'insane', 'omg'], variant: 'no_way' },
  { id: 'gif_boost', label: 'Boosted', caption: 'BOOSTED', sublabel: 'LEVEL UP', tags: ['boost', 'level', 'upgrade', 'sparks', 'player'], variant: 'boost' },
  { id: 'gif_clutch', label: 'Clutch', caption: 'CLUTCH', sublabel: '1V5 WIN', tags: ['clutch', 'ace', 'win', 'pro', 'insane'], variant: 'fire' },
  { id: 'gif_lol', label: 'LOL', caption: 'LMAO', sublabel: 'NO CHANCE', tags: ['lol', 'lmao', 'funny', 'laugh', 'meme'], variant: 'party' },
  { id: 'gif_bruh', label: 'Bruh', caption: 'BRUH', sublabel: 'SERIOUSLY?', tags: ['bruh', 'bro', 'wtf', 'shock', 'fail'], variant: 'no_way' },
  { id: 'gif_sheesh', label: 'Sheesh', caption: 'SHEESH', sublabel: 'ICE COLD', tags: ['sheesh', 'cold', 'ice', 'clean', 'drip'], variant: 'volt' },
  { id: 'gif_rip', label: 'RIP', caption: 'RIP', sublabel: 'PRESS F', tags: ['rip', 'dead', 'f', 'fail', 'sad'], variant: 'locked' },
  { id: 'gif_ez', label: 'Too Easy', caption: 'TOO EZ', sublabel: 'NO SWEAT', tags: ['ez', 'easy', 'win', 'gg', 'diff'], variant: 'gg' },
  { id: 'gif_facts', label: 'Facts', caption: 'FACTS', sublabel: '100% REAL', tags: ['facts', 'true', 'real', 'agree', 'yes'], variant: 'clap' },
  { id: 'gif_afk', label: 'AFK', caption: 'BRB', sublabel: 'AWAY FROM KEYBOARD', tags: ['afk', 'brb', 'wait', 'pause', 'sleep'], variant: 'boost' },
];

export interface SavedCustomGif {
  id: string;
  label: string;
  url: string;
}

const SAVED_GIFS_KEY = 'strikechat_saved_gifs';

export function getSavedGifs(): SavedCustomGif[] {
  try {
    const raw = localStorage.getItem(SAVED_GIFS_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed)
      ? parsed.filter((x): x is SavedCustomGif => Boolean(x && typeof x === 'object' && 'url' in x))
      : [];
  } catch {
    return [];
  }
}

export function saveCustomGif(label: string, url: string): SavedCustomGif[] {
  const cleanUrl = url.trim();
  const prev = getSavedGifs().filter((g) => g.url !== cleanUrl);
  const next = [{ id: `fav_${Date.now()}`, label: label.trim() || 'Saved GIF', url: cleanUrl }, ...prev].slice(0, 60);
  try {
    localStorage.setItem(SAVED_GIFS_KEY, JSON.stringify(next));
  } catch {
    // ignore quota
  }
  return next;
}

export function removeSavedGif(url: string): SavedCustomGif[] {
  const next = getSavedGifs().filter((g) => g.url !== url);
  try {
    localStorage.setItem(SAVED_GIFS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export interface EmojiCategory {
  id: string;
  label: string;
  emojis: string[];
}

export const EMOJI_CATEGORIES: EmojiCategory[] = [
  {
    id: 'strike',
    label: 'Strike',
    emojis: ['⚡', '🔥', '🧡', '🖤', '🤍', '💥', '🏆', '👑', '🎯', '🚀', '⚔️', '🛡️', '💎', '✨', '🎮', '🕹️'],
  },
  {
    id: 'faces',
    label: 'Faces',
    emojis: ['😀', '😄', '😂', '🤣', '😎', '🤩', '🥳', '😤', '🤯', '😱', '😏', '🫡', '🤔', '😭', '😴', '🫶'],
  },
  {
    id: 'hands',
    label: 'Gestures',
    emojis: ['👍', '👎', '👏', '🙌', '🤝', '✌️', '🤞', '💪', '👊', '🤙', '🫡', '🙏', '👀', '💯', '✅', '❌'],
  },
  {
    id: 'vibes',
    label: 'Vibes',
    emojis: ['🎧', '🎤', '📣', '🎉', '🎊', '🎁', '⭐', '🌟', '☄️', '🔊', '💬', '📸', '🎬', '🧩', '⏱️', '🏁'],
  },
];

export function getFrameClasses(visualKey?: string | null): string {
  switch (visualKey) {
    case 'solar_flare':
      return 'ring-2 ring-[#FF6A00] shadow-[0_0_0_2px_rgba(9,9,11,1),0_0_12px_rgba(255,106,0,0.65)]';
    case 'obsidian_shard':
      return 'ring-2 ring-zinc-300 shadow-[0_0_0_3px_#18181b,0_0_0_4px_#FF6A00]';
    case 'ember_halo':
      return 'ring-2 ring-white shadow-[0_0_0_4px_rgba(255,106,0,0.9),0_0_14px_rgba(255,106,0,0.5)]';
    case 'whiteout_prism':
      return 'ring-2 ring-white shadow-[0_0_0_3px_#09090b,0_0_0_5px_#f8f8fa,0_0_16px_rgba(255,255,255,0.45)]';
    case 'aurora_fox':
      return 'ring-2 ring-zinc-200 shadow-[0_0_14px_rgba(226,232,240,0.55)]';
    case 'crimson_fox':
      return 'ring-2 ring-orange-500 shadow-[0_0_0_2px_#09090b,0_0_14px_rgba(239,68,68,0.75)]';
    case 'obsidian_kitsune':
      return 'ring-2 ring-amber-300 shadow-[0_0_0_2px_#09090b,0_0_16px_rgba(251,191,36,0.65)]';
    default:
      return '';
  }
}

export function getNameEffectClasses(visualKey?: string | null): string {
  switch (visualKey) {
    case 'ignite_orange':
      return 'anim-name-ignite';
    case 'pure_platinum':
      return 'anim-name-platinum drop-shadow-[0_0_8px_rgba(255,255,255,0.28)]';
    case 'molten_gradient':
      return 'anim-name-molten drop-shadow-[0_0_8px_rgba(255,106,0,0.3)]';
    case 'spectral_violet':
      return 'anim-name-spectral drop-shadow-[0_0_10px_rgba(167,139,250,0.4)]';
    default:
      return 'text-zinc-100';
  }
}

export function getBannerBackgroundStyle(visualKey?: string | null): string {
  switch (visualKey) {
    case 'carbon_grid':
      return 'bg-[radial-gradient(circle_at_80%_20%,rgba(255,106,0,0.32),transparent_55%),linear-gradient(135deg,#09090b_0%,#18181b_55%,#27150a_100%)]';
    case 'amber_eclipse':
      return 'bg-[radial-gradient(circle_at_50%_100%,rgba(255,106,0,0.75),rgba(255,106,0,0.18)_36%,#09090b_70%)]';
    case 'dark_moon':
      return 'bg-[radial-gradient(circle_at_70%_30%,rgba(20,184,166,0.35),transparent_55%),linear-gradient(135deg,#041314_0%,#09090b_60%,#0a1e20_100%)]';
    case 'ink_steel':
      return 'bg-[linear-gradient(135deg,#18181b_0%,#27272a_55%,#3f1212_100%)]';
    case 'shadow_raven':
      return 'bg-[radial-gradient(circle_at_75%_30%,rgba(139,92,246,0.38),transparent_55%),linear-gradient(135deg,#09090b_0%,#131022_60%,#07070c_100%)]';
    case 'frost_wolf':
      return 'bg-[radial-gradient(circle_at_70%_25%,rgba(34,211,238,0.35),transparent_55%),linear-gradient(135deg,#06131c_0%,#09090b_60%,#0c2029_100%)]';
    case 'lunar_eclipse':
      return 'bg-[radial-gradient(circle_at_50%_45%,rgba(249,115,22,0.45),rgba(127,29,29,0.25)_42%,#09090b_72%)]';
    case 'phantom_ember':
      return 'bg-[radial-gradient(circle_at_55%_40%,rgba(45,212,191,0.32),rgba(251,146,60,0.16)_45%,#09090b_75%)]';
    default:
      return 'bg-[linear-gradient(135deg,#18181b_0%,#09090b_60%,#2a1406_100%)]';
  }
}

export function formatRelativeTime(iso: string): string {
  const date = new Date(iso);
  const now = new Date();
  const diffSec = Math.floor((now.getTime() - date.getTime()) / 1000);
  if (diffSec < 45) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  const isToday = date.toDateString() === now.toDateString();
  const timeStr = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (isToday) return `Today at ${timeStr}`;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return `Yesterday at ${timeStr}`;
  return `${date.toLocaleDateString([], { month: 'short', day: 'numeric' })} · ${timeStr}`;
}

export function formatShortTimeLeft(iso: string): string {
  const diffMs = new Date(iso).getTime() - Date.now();
  if (diffMs <= 0) return 'Ending soon';
  const days = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diffMs / (1000 * 60 * 60)) % 24);
  if (days > 0) return `${days}d ${hours}h left`;
  const mins = Math.floor((diffMs / (1000 * 60)) % 60);
  return `${hours}h ${mins}m left`;
}
