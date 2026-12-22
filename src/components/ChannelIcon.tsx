import React from 'react';
import {
  Bell,
  BookOpen,
  Camera,
  Code2,
  Crown,
  Flame,
  Gamepad2,
  Gift,
  Globe,
  Hash,
  Headphones,
  Heart,
  Lock,
  Megaphone,
  MessageSquare,
  MessagesSquare,
  Mic,
  Music,
  Pin,
  Radio,
  Rocket,
  Shield,
  Sparkles,
  Star,
  Trophy,
  Video,
  Volume2,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import type { Channel } from '../types';

export const CHANNEL_ICON_PRESETS: Array<{ id: string; label: string; Icon: LucideIcon }> = [
  { id: 'lucide:megaphone', label: 'Announcements', Icon: Megaphone },
  { id: 'lucide:message', label: 'Chat', Icon: MessageSquare },
  { id: 'lucide:flame', label: 'Hype', Icon: Flame },
  { id: 'lucide:zap', label: 'Fast', Icon: Zap },
  { id: 'lucide:sparkles', label: 'Highlights', Icon: Sparkles },
  { id: 'lucide:gamepad', label: 'Gaming', Icon: Gamepad2 },
  { id: 'lucide:trophy', label: 'Wins', Icon: Trophy },
  { id: 'lucide:crown', label: 'VIP', Icon: Crown },
  { id: 'lucide:shield', label: 'Rules / Mod', Icon: Shield },
  { id: 'lucide:lock', label: 'Private', Icon: Lock },
  { id: 'lucide:book', label: 'Info / Guide', Icon: BookOpen },
  { id: 'lucide:pin', label: 'Pinned', Icon: Pin },
  { id: 'lucide:bell', label: 'Updates', Icon: Bell },
  { id: 'lucide:camera', label: 'Photos', Icon: Camera },
  { id: 'lucide:video', label: 'Clips', Icon: Video },
  { id: 'lucide:music', label: 'Music', Icon: Music },
  { id: 'lucide:headphones', label: 'Listen', Icon: Headphones },
  { id: 'lucide:mic', label: 'Mic / Stage', Icon: Mic },
  { id: 'lucide:radio', label: 'Live', Icon: Radio },
  { id: 'lucide:gift', label: 'Giveaways', Icon: Gift },
  { id: 'lucide:star', label: 'Favorites', Icon: Star },
  { id: 'lucide:heart', label: 'Community', Icon: Heart },
  { id: 'lucide:code', label: 'Dev', Icon: Code2 },
  { id: 'lucide:rocket', label: 'Launch', Icon: Rocket },
  { id: 'lucide:globe', label: 'General / World', Icon: Globe },
];

const ICON_MAP = new Map<string, LucideIcon>(CHANNEL_ICON_PRESETS.map((p) => [p.id, p.Icon]));

export function ChannelIcon({
  channel,
  iconOverride,
  active = false,
  size = 'sm',
  className = '',
}: {
  channel: Pick<Channel, 'type' | 'icon'>;
  iconOverride?: string;
  active?: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const icon = (iconOverride !== undefined ? iconOverride : channel.icon || '').trim();
  const dim = size === 'lg' ? 'w-6 h-6' : size === 'md' ? 'w-4 h-4' : 'w-4 h-4';
  const emojiSize =
    size === 'lg' ? 'text-2xl leading-none' : size === 'md' ? 'text-[15px] leading-none' : 'text-[14px] leading-none';
  const colorClass = active ? 'text-[#FF6A00]' : 'text-zinc-500';

  if (icon.startsWith('lucide:')) {
    const PresetIcon = ICON_MAP.get(icon);
    if (PresetIcon) {
      return <PresetIcon className={`${dim} shrink-0 ${colorClass} ${className}`} />;
    }
  }

  if (icon) {
    return (
      <span className={`${emojiSize} shrink-0 inline-flex items-center justify-center ${className}`}>
        {icon}
      </span>
    );
  }

  if (channel.type === 'voice') {
    return <Volume2 className={`${dim} shrink-0 ${colorClass} ${className}`} />;
  }
  if (channel.type === 'forum') {
    return <MessagesSquare className={`${dim} shrink-0 ${colorClass} ${className}`} />;
  }
  return <Hash className={`${dim} shrink-0 ${colorClass} ${className}`} />;
}
