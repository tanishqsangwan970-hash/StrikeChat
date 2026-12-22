import React, { useEffect, useRef, useState } from 'react';
import {
  Flag,
  MessageSquare,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import type { MessageItem, PublicUser, ShopItem } from '../types';
import { formatRelativeTime } from '../lib/assets';
import { StrikeAvatar, StrikeName } from './StrikeLogo';

export const FORUM_TAGS = ['Discussion', 'Question', 'Showcase', 'Guide', 'Bug', 'Idea'];

export function ThreadDrawer({
  parentMessage,
  replies,
  currentUser,
  userMap,
  shopItems,
  isForumPost = false,
  canSend = true,
  blockedUserIds = [],
  onClose,
  onSendReply,
  onDeleteMessage,
  onReportMessage,
  renderContent,
}: {
  parentMessage: MessageItem;
  replies: MessageItem[];
  currentUser: PublicUser;
  userMap: Map<string, PublicUser>;
  shopItems: ShopItem[];
  isForumPost?: boolean;
  canSend?: boolean;
  blockedUserIds?: string[];
  onClose: () => void;
  onSendReply: (content: string) => Promise<void>;
  onDeleteMessage: (id: string) => Promise<void>;
  onReportMessage?: (msg: MessageItem, authorName: string) => void;
  renderContent: (content: string) => React.ReactNode;
}) {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [revealedBlocked, setRevealedBlocked] = useState<Set<string>>(new Set());
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [replies.length]);

  const parentAuthor = userMap.get(parentMessage.authorId) ?? {
    id: parentMessage.authorId,
    username: 'member',
    displayName: 'StrikeChat User',
    avatar: '',
    banner: '',
    bio: '',
    pronouns: '',
    customStatus: '',
    status: 'invisible' as const,
    isOnline: false,
    isOwner: false,
    isPlayer: false,
    sparks: 0,
    boostTokens: 0,
    inventory: [],
    equippedFrame: null,
    equippedBannerItem: null,
    equippedNameEffect: null,
    equippedBadge: null,
    claimedQuests: {},
    createdAt: parentMessage.createdAt,
    stats: { messagesSent: 0, friendsAdded: 0, serversJoined: 0, profileUpdated: false },
  };

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text || sending || !canSend) return;
    setSending(true);
    try {
      await onSendReply(text);
      setDraft('');
    } finally {
      setSending(false);
    }
  }

  return (
    <aside className="w-full sm:w-[340px] lg:w-[380px] shrink-0 border-l border-white/[0.08] bg-[#0B0B10] flex flex-col min-h-0">
      {/* Header */}
      <div className="h-14 shrink-0 px-4 border-b border-white/[0.07] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <MessageSquare className="w-4 h-4 text-[#FF6A00] shrink-0" />
          <div className="min-w-0">
            <div className="text-sm font-display font-bold text-white truncate">
              {parentMessage.threadTitle || (isForumPost ? 'Forum Post' : 'Thread')}
            </div>
            <div className="text-[11px] text-zinc-500">
              {replies.length} {replies.length === 1 ? 'reply' : 'replies'}
              {parentMessage.threadTag ? ` · ${parentMessage.threadTag}` : ''}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
          title="Close thread"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Parent Message + Replies */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {/* Starter Post */}
        <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/[0.08]">
          <div className="flex items-center gap-2.5 mb-2">
            <StrikeAvatar user={parentAuthor} shopItems={shopItems} size="sm" showPresence />
            <div className="min-w-0">
              <StrikeName user={parentAuthor} shopItems={shopItems} className="text-xs" />
              <div className="text-[10px] text-zinc-500 font-mono-tabular">
                {formatRelativeTime(parentMessage.createdAt)}
              </div>
            </div>
            {parentMessage.threadTag && (
              <span className="ml-auto px-2 py-0.5 rounded bg-[#FF6A00]/20 text-[#FF9D52] text-[10px] font-semibold">
                {parentMessage.threadTag}
              </span>
            )}
          </div>
          {parentMessage.threadTitle && (
            <h4 className="font-display font-bold text-sm text-white mb-1.5">
              {parentMessage.threadTitle}
            </h4>
          )}
          <div className="text-sm text-zinc-200 leading-relaxed whitespace-pre-wrap break-words">
            {renderContent(parentMessage.content)}
          </div>
          {parentMessage.imageUrl && (
            <img
              src={parentMessage.imageUrl}
              alt="Post media"
              className="mt-2.5 rounded-lg max-h-56 w-full object-cover border border-white/10"
            />
          )}
        </div>

        <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
          <span className="h-px flex-1 bg-white/[0.07]" />
          <span>{replies.length} {replies.length === 1 ? 'Reply' : 'Replies'}</span>
          <span className="h-px flex-1 bg-white/[0.07]" />
        </div>

        {replies.length === 0 ? (
          <p className="text-xs text-zinc-500 text-center py-6">
            No replies yet. Start the discussion below!
          </p>
        ) : (
          <div className="space-y-3">
            {replies.map((reply) => {
              const author = userMap.get(reply.authorId) ?? parentAuthor;
              const isBlocked = blockedUserIds.includes(reply.authorId) && !revealedBlocked.has(reply.id);
              const canManage = reply.authorId === currentUser.id || currentUser.isOwner;
              if (isBlocked) {
                return (
                  <div
                    key={reply.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white/[0.02] border border-white/[0.05] text-[11px] text-zinc-500"
                  >
                    <span>Blocked message</span>
                    <button
                      type="button"
                      onClick={() =>
                        setRevealedBlocked((prev) => {
                          const next = new Set(prev);
                          next.add(reply.id);
                          return next;
                        })
                      }
                      className="text-zinc-300 hover:text-white underline cursor-pointer"
                    >
                      Show
                    </button>
                  </div>
                );
              }
              return (
                <div
                  key={reply.id}
                  className="group relative flex items-start gap-2.5 p-2 -mx-2 rounded-lg hover:bg-white/[0.03]"
                >
                  <StrikeAvatar user={author} shopItems={shopItems} size="xs" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-1.5">
                      <StrikeName user={author} shopItems={shopItems} className="text-xs" />
                      <span className="text-[10px] text-zinc-500 font-mono-tabular">
                        {formatRelativeTime(reply.createdAt)}
                      </span>
                    </div>
                    <div className="text-xs text-zinc-200 leading-relaxed whitespace-pre-wrap break-words mt-0.5">
                      {renderContent(reply.content)}
                    </div>
                  </div>
                  <div className="hidden group-hover:flex items-center gap-0.5 absolute top-1.5 right-1.5 bg-[#16161C] border border-white/10 rounded-md p-0.5">
                    {onReportMessage && reply.authorId !== currentUser.id && (
                      <button
                        type="button"
                        onClick={() => onReportMessage(reply, author.displayName)}
                        className="p-1 rounded hover:bg-red-500/20 text-zinc-400 hover:text-red-400 cursor-pointer"
                        title="Report reply"
                      >
                        <Flag className="w-3 h-3" />
                      </button>
                    )}
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => void onDeleteMessage(reply.id)}
                        className="p-1 rounded hover:bg-red-500/20 text-zinc-400 hover:text-red-400 cursor-pointer"
                        title="Delete reply"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Composer */}
      <form onSubmit={handleSubmit} className="p-3 border-t border-white/[0.07] shrink-0">
        {canSend ? (
          <div className="flex items-center gap-2 rounded-xl bg-[#15151B] border border-white/10 focus-within:border-[#FF6A00] px-3 py-2">
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={isForumPost ? 'Reply to this post...' : 'Reply in thread...'}
              maxLength={2000}
              className="flex-1 bg-transparent text-xs text-white placeholder-zinc-500 focus:outline-none min-w-0"
            />
            <button
              type="submit"
              disabled={!draft.trim() || sending}
              className="p-1.5 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] disabled:opacity-40 text-white cursor-pointer shrink-0"
              title="Send reply"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <div className="text-center text-xs text-zinc-500 py-1.5">
            You do not have permission to reply in this channel.
          </div>
        )}
      </form>
    </aside>
  );
}
