import React, { useMemo, useState } from 'react';
import { Check, Menu, MessageSquare, Search, UserPlus, Users, X } from 'lucide-react';
import type { DmThread, FriendRequest, PublicUser, ShopItem } from '../types';
import { StrikeAvatar, StrikeName } from './StrikeLogo';

export function FriendsView({
  currentUser,
  users,
  friendRequests,
  dmThreads = [],
  shopItems,
  onSendFriendRequest,
  onRespondRequest,
  onOpenDm,
  onOpenDmThread,
  onOpenMobileMenu,
}: {
  currentUser: PublicUser;
  users: PublicUser[];
  friendRequests: FriendRequest[];
  dmThreads?: DmThread[];
  shopItems: ShopItem[];
  onSendFriendRequest: (identifier: string) => Promise<void>;
  onRespondRequest: (requestId: string, action: 'accept' | 'decline' | 'remove') => Promise<void>;
  onOpenDm: (userId: string) => Promise<void>;
  onOpenDmThread?: (threadId: string) => void;
  onOpenMobileMenu?: () => void;
}) {
  const [tab, setTab] = useState<'online' | 'all' | 'dms' | 'pending' | 'add'>('online');
  const [search, setSearch] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [addError, setAddError] = useState('');
  const [addSuccess, setAddSuccess] = useState('');
  const [busy, setBusy] = useState(false);

  const userMap = useMemo(() => {
    const map = new Map<string, PublicUser>();
    for (const u of users) map.set(u.id, u);
    return map;
  }, [users]);

  const acceptedFriends = useMemo(() => {
    return friendRequests
      .filter((r) => r.status === 'accepted')
      .map((r) => {
        const friendId = r.fromUserId === currentUser.id ? r.toUserId : r.fromUserId;
        return { request: r, user: userMap.get(friendId) };
      })
      .filter((item): item is { request: FriendRequest; user: PublicUser } => Boolean(item.user));
  }, [friendRequests, currentUser.id, userMap]);

  const pendingRequests = useMemo(() => {
    return friendRequests
      .filter((r) => r.status === 'pending')
      .map((r) => {
        const incoming = r.toUserId === currentUser.id;
        const otherId = incoming ? r.fromUserId : r.toUserId;
        return { request: r, incoming, user: userMap.get(otherId) };
      })
      .filter(
        (item): item is { request: FriendRequest; incoming: boolean; user: PublicUser } =>
          Boolean(item.user)
      );
  }, [friendRequests, currentUser.id, userMap]);

  const filteredFriends = useMemo(() => {
    const base = tab === 'online' ? acceptedFriends.filter((f) => f.user.isOnline) : acceptedFriends;
    const q = search.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (f) =>
        f.user.displayName.toLowerCase().includes(q) ||
        f.user.username.toLowerCase().includes(q)
    );
  }, [acceptedFriends, tab, search]);

  const directorySuggestions = useMemo(() => {
    const excluded = new Set<string>([currentUser.id, 'system']);
    for (const r of friendRequests) {
      if (r.status === 'accepted' || r.status === 'pending') {
        excluded.add(r.fromUserId);
        excluded.add(r.toUserId);
      }
    }
    return users.filter((u) => !excluded.has(u.id)).slice(0, 8);
  }, [users, currentUser.id, friendRequests]);

  const activeDmEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return dmThreads
      .map((thread) => {
        const otherId = thread.participantIds.find((id) => id !== currentUser.id) ?? currentUser.id;
        const other = userMap.get(otherId);
        return other ? { thread, other } : null;
      })
      .filter((entry): entry is { thread: DmThread; other: PublicUser } => Boolean(entry))
      .filter(({ other }) =>
        !q
          ? true
          : other.displayName.toLowerCase().includes(q) ||
            other.username.toLowerCase().includes(q)
      );
  }, [dmThreads, currentUser.id, userMap, search]);

  const allMessageableMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users
      .filter((u) => u.id !== currentUser.id && u.id !== 'system')
      .filter((u) =>
        !q
          ? true
          : u.displayName.toLowerCase().includes(q) || u.username.toLowerCase().includes(q)
      );
  }, [users, currentUser.id, search]);

  async function handleAddSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!identifier.trim()) return;
    setAddError('');
    setAddSuccess('');
    setBusy(true);
    try {
      await onSendFriendRequest(identifier.trim());
      setAddSuccess(`Friend request sent to ${identifier.trim()}.`);
      setIdentifier('');
    } catch (err) {
      setAddError(err instanceof Error ? err.message : 'Could not send request.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col h-full bg-[#0C0C0F]">
      {/* Top Bar */}
      <div className="h-14 shrink-0 px-3 sm:px-5 border-b border-white/[0.07] flex items-center justify-between gap-2 sm:gap-4">
        <div className="flex items-center gap-2 sm:gap-4 min-w-0 flex-1">
          {onOpenMobileMenu && (
            <button
              type="button"
              onClick={onOpenMobileMenu}
              className="md:hidden p-2 -ml-1 rounded-lg text-zinc-300 hover:text-white hover:bg-white/[0.08] cursor-pointer shrink-0"
              aria-label="Open menu and DMs"
              title="Open menu & DMs"
            >
              <Menu className="w-5 h-5" />
            </button>
          )}
          <div className="hidden sm:flex items-center gap-2 text-white font-display font-bold text-base shrink-0">
            <Users className="w-4 h-4 text-[#FF6A00]" />
            <span>Friends</span>
          </div>
          <div className="hidden sm:block h-4 w-px bg-white/10 shrink-0" />
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            {(['dms', 'online', 'all', 'pending'] as const).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  tab === key
                    ? 'bg-white/10 text-white'
                    : 'text-zinc-400 hover:text-white hover:bg-white/[0.05]'
                }`}
              >
                {key === 'dms' ? 'DMs' : key.charAt(0).toUpperCase() + key.slice(1)}
                {key === 'dms' && dmThreads.length > 0 && (
                  <span className="ml-1 text-zinc-400 font-mono-tabular">
                    {dmThreads.length}
                  </span>
                )}
                {key === 'pending' && pendingRequests.length > 0 && (
                  <span className="ml-1.5 text-[#FF6A00] font-mono-tabular">
                    {pendingRequests.length}
                  </span>
                )}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setTab('add')}
              className={`px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === 'add'
                  ? 'bg-[#FF6A00] text-white'
                  : 'bg-[#FF6A00]/15 text-[#FF8A33] hover:bg-[#FF6A00]/25'
              }`}
            >
              Add Friend
            </button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto px-6 py-6">
        {tab === 'add' ? (
          <div className="max-w-2xl">
            <h2 className="font-display text-xl font-bold text-white mb-1">Add a Friend</h2>
            <p className="text-sm text-zinc-400 mb-5">
              Invite friends by their StrikeChat ID (for example <span className="font-mono-tabular text-zinc-200">@alex</span>) or Gmail address.
            </p>
            <form
              onSubmit={handleAddSubmit}
              className="flex flex-col sm:flex-row gap-2.5 p-2 rounded-xl bg-[#121216] border border-white/10 focus-within:border-[#FF6A00] transition-colors"
            >
              <input
                type="text"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="Enter StrikeChat ID or Gmail..."
                className="flex-1 bg-transparent px-3 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={busy || !identifier.trim()}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] disabled:opacity-50 text-white text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                <span>Send Request</span>
              </button>
            </form>
            {addError && <p className="mt-3 text-xs text-red-400">{addError}</p>}
            {addSuccess && <p className="mt-3 text-xs text-[#FF8A33]">{addSuccess}</p>}

            {directorySuggestions.length > 0 && (
              <div className="mt-10">
                <h3 className="text-xs font-semibold text-zinc-400 mb-3">
                  Other members on StrikeChat
                </h3>
                <div className="divide-y divide-white/[0.06] border-t border-b border-white/[0.06]">
                  {directorySuggestions.map((person) => (
                    <div key={person.id} className="flex items-center justify-between py-3 gap-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <StrikeAvatar user={person} shopItems={shopItems} size="md" showPresence />
                        <div className="min-w-0">
                          <StrikeName user={person} shopItems={shopItems} />
                          <div className="text-xs text-zinc-500 truncate">
                            @{person.username}
                            {person.pronouns ? ` · ${person.pronouns}` : ''}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onOpenDm(person.id)}
                          className="px-3 py-1.5 rounded-md bg-white/[0.06] hover:bg-white/10 text-xs font-medium text-white transition-colors cursor-pointer"
                        >
                          Message
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            setAddError('');
                            try {
                              await onSendFriendRequest(person.username);
                              setAddSuccess(`Request sent to ${person.displayName}.`);
                            } catch (err) {
                              setAddError(err instanceof Error ? err.message : 'Failed to send.');
                            }
                          }}
                          className="px-3 py-1.5 rounded-md bg-[#FF6A00] hover:bg-[#e55f00] text-xs font-semibold text-white transition-colors cursor-pointer"
                        >
                          Add
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : tab === 'dms' ? (
          <div className="max-w-3xl space-y-6">
            <div className="relative">
              <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search DMs or any StrikeChat member..."
                className="w-full pl-10 pr-4 py-2 rounded-lg bg-[#121216] border border-white/10 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-[#FF6A00]"
              />
            </div>

            <div>
              <div className="text-xs font-semibold text-zinc-400 mb-3">
                Recent Direct Messages · {activeDmEntries.length}
              </div>
              {activeDmEntries.length === 0 ? (
                <div className="py-10 text-center border border-dashed border-white/10 rounded-xl">
                  <p className="text-sm font-medium text-white mb-1">No active DMs yet</p>
                  <p className="text-xs text-zinc-500">
                    Pick any member below to start a direct message — you don&apos;t have to be friends first.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-white/[0.06] border-t border-b border-white/[0.06]">
                  {activeDmEntries.map(({ thread, other }) => (
                    <button
                      key={thread.id}
                      type="button"
                      onClick={() => {
                        if (onOpenDmThread) onOpenDmThread(thread.id);
                        else void onOpenDm(other.id);
                      }}
                      className="w-full flex items-center justify-between py-3 px-1 gap-3 hover:bg-white/[0.03] transition-colors text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <StrikeAvatar user={other} shopItems={shopItems} size="md" showPresence />
                        <div className="min-w-0">
                          <StrikeName user={other} shopItems={shopItems} />
                          <div className="text-xs text-zinc-500 truncate">
                            @{other.username}
                            {other.customStatus ? ` · ${other.customStatus}` : ''}
                          </div>
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white/[0.07] text-xs font-medium text-white shrink-0">
                        <MessageSquare className="w-3.5 h-3.5 text-[#FF6A00]" />
                        <span>Open</span>
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {allMessageableMembers.length > 0 && (
              <div>
                <div className="text-xs font-semibold text-zinc-400 mb-3">
                  All Members · {allMessageableMembers.length}
                </div>
                <div className="divide-y divide-white/[0.06] border-t border-b border-white/[0.06]">
                  {allMessageableMembers.map((person) => (
                    <div key={person.id} className="flex items-center justify-between py-3 gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <StrikeAvatar user={person} shopItems={shopItems} size="md" showPresence />
                        <div className="min-w-0">
                          <StrikeName user={person} shopItems={shopItems} />
                          <div className="text-xs text-zinc-500 truncate">
                            @{person.username} · {person.isOnline ? 'Online' : 'Offline'}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void onOpenDm(person.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#FF6A00]/15 hover:bg-[#FF6A00] text-xs font-semibold text-[#FF9D52] hover:text-white transition-colors shrink-0 cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>Message</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : tab === 'pending' ? (
          <div className="max-w-3xl">
            <h2 className="text-xs font-semibold text-zinc-400 mb-3">
              Pending Requests · {pendingRequests.length}
            </h2>
            {pendingRequests.length === 0 ? (
              <div className="py-16 text-center border border-dashed border-white/10 rounded-xl">
                <p className="text-sm font-medium text-white mb-1">No pending requests</p>
                <p className="text-xs text-zinc-500 mb-4">
                  When someone adds your StrikeChat ID (@{currentUser.username}), it will appear here.
                </p>
                <button
                  type="button"
                  onClick={() => setTab('add')}
                  className="px-4 py-2 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] text-xs font-semibold text-white cursor-pointer"
                >
                  Add a Friend
                </button>
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06] border-t border-b border-white/[0.06]">
                {pendingRequests.map(({ request, incoming, user }) => (
                  <div key={request.id} className="flex items-center justify-between py-3 gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <StrikeAvatar user={user} shopItems={shopItems} size="md" showPresence />
                      <div className="min-w-0">
                        <StrikeName user={user} shopItems={shopItems} />
                        <div className="text-xs text-zinc-500">
                          {incoming ? 'Incoming request' : 'Outgoing request'} · @{user.username}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {incoming && (
                        <button
                          type="button"
                          onClick={() => onRespondRequest(request.id, 'accept')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-[#FF6A00] hover:bg-[#e55f00] text-xs font-semibold text-white cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Accept</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onRespondRequest(request.id, 'decline')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-white/[0.06] hover:bg-red-500/20 hover:text-red-300 text-xs font-medium text-zinc-300 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>{incoming ? 'Decline' : 'Cancel'}</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="max-w-3xl">
            <div className="relative mb-5">
              <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search friends by name or StrikeChat ID..."
                className="w-full pl-10 pr-4 py-2 rounded-lg bg-[#121216] border border-white/10 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-[#FF6A00]"
              />
            </div>

            <div className="text-xs font-semibold text-zinc-400 mb-3">
              {tab === 'online' ? 'Online' : 'All Friends'} · {filteredFriends.length}
            </div>

            {filteredFriends.length === 0 ? (
              <div className="py-16 text-center border border-dashed border-white/10 rounded-xl">
                <p className="text-sm font-medium text-white mb-1">
                  {tab === 'online' ? 'No friends online right now' : 'Your friends list is empty'}
                </p>
                <p className="text-xs text-zinc-500 mb-4">
                  Share your StrikeChat ID <span className="font-mono-tabular text-zinc-300">@{currentUser.username}</span> or add friends directly.
                </p>
                <button
                  type="button"
                  onClick={() => setTab('add')}
                  className="px-4 py-2 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] text-xs font-semibold text-white cursor-pointer"
                >
                  Find Friends
                </button>
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06] border-t border-b border-white/[0.06]">
                {filteredFriends.map(({ request, user }) => (
                  <div key={request.id} className="flex items-center justify-between py-3 gap-4 group">
                    <div className="flex items-center gap-3 min-w-0">
                      <StrikeAvatar user={user} shopItems={shopItems} size="md" showPresence />
                      <div className="min-w-0">
                        <StrikeName user={user} shopItems={shopItems} />
                        <div className="text-xs text-zinc-500 truncate">
                          {user.customStatus || (user.isOnline ? 'Online' : 'Offline')}
                          {user.pronouns ? ` · ${user.pronouns}` : ''}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onOpenDm(user.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white/[0.07] hover:bg-[#FF6A00] text-xs font-medium text-white transition-colors cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>Message</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onRespondRequest(request.id, 'remove')}
                        title="Remove friend"
                        className="p-1.5 rounded-md text-zinc-500 hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
