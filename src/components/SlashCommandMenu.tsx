import React, { useMemo, useState } from 'react';
import { Clock, Terminal } from 'lucide-react';
import type { BotCatalogItem, ServerItem } from '../types';

export interface SlashCommandEntry {
  key: string;
  botId: string;
  botName: string;
  botColor: string;
  name: string;
  usage: string;
  description: string;
  argHint?: string;
  adminOnly?: boolean;
}

const BUILTIN_COMMANDS: SlashCommandEntry[] = [
  {
    key: 'strike:dashboard',
    botId: 'strike',
    botName: 'StrikeChat Engine',
    botColor: '#FF6A00',
    name: 'dashboard',
    usage: '/dashboard [bot]',
    argHint: '+1 optional',
    description: 'Open the bot settings dashboard right from chat',
    adminOnly: true,
  },
  {
    key: 'strike:help',
    botId: 'strike',
    botName: 'StrikeChat Engine',
    botColor: '#FF6A00',
    name: 'help',
    usage: '/help',
    description: 'Show all installed bot commands in this server',
  },
  {
    key: 'strike:rules',
    botId: 'strike',
    botName: 'StrikeChat Engine',
    botColor: '#FF6A00',
    name: 'rules',
    usage: '/rules',
    description: 'Post this server’s rules to the channel',
  },
  {
    key: 'strike:serverinfo',
    botId: 'strike',
    botName: 'StrikeChat Engine',
    botColor: '#FF6A00',
    name: 'serverinfo',
    usage: '/serverinfo',
    description: 'View members, channels, bots, and boost count',
  },
];

const FREQ_STORAGE_KEY = 'strike_freq_slash_cmds_v1';

export function recordFrequentCommand(cmdName: string) {
  try {
    const raw = localStorage.getItem(FREQ_STORAGE_KEY);
    const list: string[] = raw ? JSON.parse(raw) : [];
    const next = [cmdName.toLowerCase(), ...list.filter((c) => c !== cmdName.toLowerCase())].slice(0, 6);
    localStorage.setItem(FREQ_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

function readFrequentCommands(): string[] {
  try {
    const raw = localStorage.getItem(FREQ_STORAGE_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function SlashCommandMenu({
  query,
  server,
  botCatalog,
  onSelect,
}: {
  query: string;
  server: ServerItem;
  botCatalog: BotCatalogItem[];
  onSelect: (cmd: SlashCommandEntry) => void;
}) {
  const [selectedRail, setSelectedRail] = useState<string>('all');

  const installedBots = useMemo(() => {
    const ids = new Set(server.bots || []);
    return botCatalog.filter((b) => ids.has(b.id));
  }, [server.bots, botCatalog]);

  const allEntries = useMemo<SlashCommandEntry[]>(() => {
    const list: SlashCommandEntry[] = [...BUILTIN_COMMANDS];
    for (const bot of installedBots) {
      for (const c of bot.commands || []) {
        const hasArgs = c.usage.trim().split(/\s+/).length > 1;
        list.push({
          key: `${bot.id}:${c.name}`,
          botId: bot.id,
          botName: bot.name,
          botColor: bot.color,
          name: c.name,
          usage: c.usage,
          description: c.description,
          argHint: hasArgs ? '+1 arg' : undefined,
          adminOnly: c.adminOnly,
        });
      }
    }
    return list;
  }, [installedBots]);

  const cleanQuery = query.replace(/^\//, '').trim().toLowerCase().split(/\s+/)[0] || '';

  const frequentEntries = useMemo(() => {
    const saved = readFrequentCommands();
    const picked: SlashCommandEntry[] = [];
    for (const name of saved) {
      const found = allEntries.find((e) => e.name.toLowerCase() === name);
      if (found && !picked.some((p) => p.key === found.key)) picked.push(found);
    }
    if (picked.length < 5) {
      for (const e of allEntries) {
        if (!picked.some((p) => p.key === e.key)) picked.push(e);
        if (picked.length >= 5) break;
      }
    }
    return picked;
  }, [allEntries]);

  const groups = useMemo(() => {
    const filtered = allEntries.filter((e) => {
      if (selectedRail !== 'all' && e.botId !== selectedRail) return false;
      if (
        cleanQuery &&
        !e.name.toLowerCase().includes(cleanQuery) &&
        !e.botName.toLowerCase().includes(cleanQuery) &&
        !e.description.toLowerCase().includes(cleanQuery)
      ) {
        return false;
      }
      return true;
    });
    const map = new Map<string, { botId: string; botName: string; botColor: string; items: SlashCommandEntry[] }>();
    for (const item of filtered) {
      const existing = map.get(item.botId);
      if (existing) {
        existing.items.push(item);
      } else {
        map.set(item.botId, {
          botId: item.botId,
          botName: item.botName,
          botColor: item.botColor,
          items: [item],
        });
      }
    }
    return Array.from(map.values());
  }, [allEntries, selectedRail, cleanQuery]);

  const railBots = useMemo(
    () => [
      { id: 'strike', name: 'StrikeChat Engine', color: '#FF6A00' },
      ...installedBots.map((b) => ({ id: b.id, name: b.name, color: b.color })),
    ],
    [installedBots]
  );

  return (
    <div className="mb-2 h-80 max-h-[50vh] rounded-xl bg-[#16161B] border border-white/10 shadow-2xl overflow-hidden flex anim-strike-enter">
      {/* Left Bot Icon Rail (Discord-style) */}
      <div className="w-12 shrink-0 bg-[#0D0D11] border-r border-white/[0.07] py-2 flex flex-col items-center gap-1.5 overflow-y-auto">
        <button
          type="button"
          onClick={() => setSelectedRail('all')}
          title="Frequently Used & All Commands"
          className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
            selectedRail === 'all'
              ? 'bg-white/15 text-white ring-2 ring-[#FF6A00]'
              : 'text-zinc-400 hover:text-white hover:bg-white/[0.08]'
          }`}
        >
          <Clock className="w-4 h-4" />
        </button>

        <div className="w-5 h-px bg-white/10 my-0.5 shrink-0" />

        {railBots.map((rb) => {
          const active = selectedRail === rb.id;
          return (
            <button
              key={rb.id}
              type="button"
              onClick={() => setSelectedRail(rb.id)}
              title={rb.name}
              style={{ backgroundColor: rb.color }}
              className={`w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-display font-bold text-white transition-all cursor-pointer shrink-0 ${
                active
                  ? 'ring-2 ring-white scale-105'
                  : 'opacity-80 hover:opacity-100 hover:rounded-xl'
              }`}
            >
              {rb.name.charAt(0)}
            </button>
          );
        })}
      </div>

      {/* Right Scrollable Command Rows */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-3">
        {selectedRail === 'all' && !cleanQuery && frequentEntries.length > 0 && (
          <div>
            <div className="flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold text-zinc-400">
              <Clock className="w-3.5 h-3.5" />
              <span>Frequently Used</span>
            </div>
            <div className="space-y-0.5 mt-0.5">
              {frequentEntries.map((cmd) => (
                <CommandRow key={`freq_${cmd.key}`} cmd={cmd} onSelect={onSelect} />
              ))}
            </div>
          </div>
        )}

        {groups.length === 0 ? (
          <div className="py-12 text-center text-xs text-zinc-500 flex flex-col items-center gap-2">
            <Terminal className="w-5 h-5 text-zinc-600" />
            <span>No matching commands found. Add more bots in Server Settings → Bots.</span>
          </div>
        ) : (
          groups.map((grp) => (
            <div key={grp.botId}>
              <div className="flex items-center gap-2 px-2.5 py-1 text-[11px] font-semibold text-zinc-300">
                <span
                  style={{ backgroundColor: grp.botColor }}
                  className="w-4 h-4 rounded-full inline-flex items-center justify-center text-[9px] font-bold text-white shrink-0"
                >
                  {grp.botName.charAt(0)}
                </span>
                <span>{grp.botName}</span>
              </div>
              <div className="space-y-0.5 mt-0.5">
                {grp.items.map((cmd) => (
                  <CommandRow key={cmd.key} cmd={cmd} onSelect={onSelect} />
                ))}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

function CommandRow({
  cmd,
  onSelect,
}: {
  cmd: SlashCommandEntry;
  onSelect: (cmd: SlashCommandEntry) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(cmd)}
      className="w-full px-2.5 py-2 rounded-lg hover:bg-white/[0.07] transition-colors flex items-center justify-between gap-3 text-left cursor-pointer group"
    >
      <div className="flex items-center gap-3 min-w-0">
        <div
          style={{ backgroundColor: cmd.botColor }}
          className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-display font-bold text-white shrink-0 shadow-sm"
        >
          {cmd.botName.charAt(0)}
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-sm font-semibold text-white group-hover:text-[#FF9D52] transition-colors">
              /{cmd.name}
            </span>
            {cmd.argHint && (
              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-white/[0.08] text-zinc-300">
                {cmd.argHint}
              </span>
            )}
            {cmd.adminOnly && (
              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-[#FF6A00]/20 text-[#FF9D52]">
                Owner
              </span>
            )}
          </div>
          <p className="text-xs text-zinc-400 truncate mt-0.5">{cmd.description}</p>
        </div>
      </div>
      <span className="text-[11px] font-medium text-zinc-500 shrink-0 hidden sm:inline">
        {cmd.botName}
      </span>
    </button>
  );
}
