export const STRIKE_IMAGES = {
  authHero: '/src/assets/images/strike_auth_hero_1797840956731.jpg',
  bannerMagma: '/src/assets/images/strike_banner_magma_1797840957580.jpg',
  bannerPrism: '/src/assets/images/strike_banner_prism_1797840956619.jpg',
  avatarStriker: '/src/assets/images/strike_avatar_striker_1797840957699.jpg',
  avatarApex: '/src/assets/images/strike_avatar_apex_1797840957328.jpg',
} as const;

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
  {
    id: 'gif_gg',
    label: 'GG',
    caption: 'GG',
    sublabel: 'CLEAN WIN',
    tags: ['gg', 'win', 'victory', 'good game', 'clutch'],
    variant: 'gg',
  },
  {
    id: 'gif_fire',
    label: 'On Fire',
    caption: 'HEAT',
    sublabel: 'UNSTOPPABLE',
    tags: ['fire', 'hot', 'hype', 'lit', 'streak'],
    variant: 'fire',
  },
  {
    id: 'gif_volt',
    label: 'Strike Voltage',
    caption: 'STRIKE',
    sublabel: 'HIGH VOLTAGE',
    tags: ['strike', 'bolt', 'energy', 'spark', 'fast'],
    variant: 'volt',
  },
  {
    id: 'gif_clap',
    label: 'Respect',
    caption: 'W PLAY',
    sublabel: 'RESPECT',
    tags: ['w', 'clap', 'respect', 'nice', 'pro'],
    variant: 'clap',
  },
  {
    id: 'gif_locked',
    label: 'Locked In',
    caption: 'LOCKED IN',
    sublabel: 'ZERO DISTRACTIONS',
    tags: ['focus', 'locked', 'ready', 'ranked', 'grind'],
    variant: 'locked',
  },
  {
    id: 'gif_party',
    label: 'Squad Drop',
    caption: 'LETS GO',
    sublabel: 'DROP IN',
    tags: ['party', 'go', 'squad', 'hype', 'celebrate'],
    variant: 'party',
  },
  {
    id: 'gif_noway',
    label: 'No Way',
    caption: 'NO WAY',
    sublabel: 'INSANE CLIP',
    tags: ['shock', 'wow', 'clip', 'insane', 'omg'],
    variant: 'no_way',
  },
  {
    id: 'gif_boost',
    label: 'Boosted',
    caption: 'BOOSTED',
    sublabel: 'LEVEL UP',
    tags: ['boost', 'level', 'upgrade', 'sparks', 'player'],
    variant: 'boost',
  },
];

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
