import React, { useMemo, useState } from 'react';
import { Clock, Search } from 'lucide-react';
import type { ServerCustomEmoji } from '../types';
import {
  ALL_EMOJIS,
  FULL_EMOJI_CATEGORIES,
  getRecentEmojis,
  pushRecentEmoji,
} from '../lib/emojiData';

export function EmojiPicker({
  onSelect,
  serverEmojis = [],
  compact = false,
}: {
  onSelect: (emoji: string) => void;
  serverEmojis?: ServerCustomEmoji[];
  compact?: boolean;
}) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string>('smileys');
  const [recent, setRecent] = useState<string[]>(() => getRecentEmojis());

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return null;
    const unicodeHits = ALL_EMOJIS.filter((item) => item.keywords.includes(q)).map((i) => ({
      key: i.char,
      char: i.char,
      label: i.name,
    }));
    const customHits = serverEmojis
      .filter((ce) => ce.name.toLowerCase().includes(q) && ce.emoji)
      .map((ce) => ({ key: ce.id, char: ce.emoji || '', label: `:${ce.name}:` }));
    return [...customHits, ...unicodeHits];
  }, [search, serverEmojis]);

  const activeGroup =
    FULL_EMOJI_CATEGORIES.find((c) => c.id === category) ?? FULL_EMOJI_CATEGORIES[0];

  function handlePick(emoji: string) {
    setRecent(pushRecentEmoji(emoji));
    onSelect(emoji);
  }

  return (
    <div className={compact ? 'w-72' : 'w-full'}>
      <div className="relative mb-2">
        <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search all emojis (fire, wolf, skull, heart...)"
          className="w-full pl-8 pr-3 py-1.5 rounded-md bg-[#09090B] border border-white/10 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-[#FF6A00]"
        />
      </div>

      {!filtered && (
        <div className="flex items-center gap-0.5 mb-2 overflow-x-auto pb-1">
          {recent.length > 0 && (
            <button
              type="button"
              onClick={() => setCategory('recent')}
              title="Recent"
              className={`px-2 py-1 rounded text-sm shrink-0 cursor-pointer ${
                category === 'recent' ? 'bg-white/15 text-white' : 'text-zinc-400 hover:bg-white/[0.06]'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
            </button>
          )}
          {serverEmojis.length > 0 && (
            <button
              type="button"
              onClick={() => setCategory('server')}
              title="Server Emojis"
              className={`px-2 py-1 rounded text-[10px] font-semibold shrink-0 cursor-pointer ${
                category === 'server' ? 'bg-[#FF6A00] text-white' : 'text-zinc-400 hover:bg-white/[0.06]'
              }`}
            >
              SRV
            </button>
          )}
          {FULL_EMOJI_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.id)}
              title={cat.label}
              className={`px-2 py-1 rounded text-base leading-none shrink-0 cursor-pointer ${
                category === cat.id ? 'bg-white/15' : 'hover:bg-white/[0.06] opacity-75 hover:opacity-100'
              }`}
            >
              {cat.icon}
            </button>
          ))}
        </div>
      )}

      <div className={`${compact ? 'max-h-52' : 'max-h-60'} overflow-y-auto pr-0.5`}>
        {filtered ? (
          filtered.length === 0 ? (
            <div className="py-6 text-center text-xs text-zinc-500">No emojis match "{search}".</div>
          ) : (
            <div className="grid grid-cols-8 gap-0.5">
              {filtered.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  title={item.label}
                  onClick={() => handlePick(item.char)}
                  className="h-8 flex items-center justify-center rounded hover:bg-white/10 text-xl transition-transform active:scale-90 cursor-pointer"
                >
                  {item.char}
                </button>
              ))}
            </div>
          )
        ) : category === 'recent' ? (
          <div>
            <div className="text-[10px] font-semibold text-zinc-500 uppercase tracking-wider mb-1">
              Recently Used
            </div>
            <div className="grid grid-cols-8 gap-0.5">
              {recent.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => handlePick(emoji)}
                  className="h-8 flex items-center justify-center rounded hover:bg-white/10 text-xl transition-transform active:scale-90 cursor-pointer"
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>
        ) : category === 'server' ? (
          <div>
            <div className="text-[10px] font-semibold text-zinc-500 uppercase tracking-wider mb-1">
              Server Emojis
            </div>
            <div className="grid grid-cols-6 gap-1">
              {serverEmojis.map((ce) => (
                <button
                  key={ce.id}
                  type="button"
                  title={`:${ce.name}:`}
                  onClick={() => handlePick(ce.emoji || `:${ce.name}:`)}
                  className="h-9 flex items-center justify-center rounded hover:bg-white/10 cursor-pointer"
                >
                  {ce.imageUrl ? (
                    <img src={ce.imageUrl} alt={ce.name} className="w-6 h-6 object-contain rounded" />
                  ) : (
                    <span className="text-xl">{ce.emoji}</span>
                  )}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div>
            <div className="text-[10px] font-semibold text-zinc-500 uppercase tracking-wider mb-1">
              {activeGroup.label}
            </div>
            <div className="grid grid-cols-8 gap-0.5">
              {activeGroup.emojis.map((item) => (
                <button
                  key={`${activeGroup.id}-${item.char}`}
                  type="button"
                  title={item.name}
                  onClick={() => handlePick(item.char)}
                  className="h-8 flex items-center justify-center rounded hover:bg-white/10 text-xl transition-transform active:scale-90 cursor-pointer"
                >
                  {item.char}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
