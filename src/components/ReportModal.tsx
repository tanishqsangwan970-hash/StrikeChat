import React, { useState } from 'react';
import { Flag, X } from 'lucide-react';

const REPORT_REASONS = [
  'Harassment / Bullying',
  'Spam / Scam',
  'Inappropriate Content',
  'Impersonation',
  'Hate Speech',
  'Other',
];

export interface ReportTarget {
  targetUserId: string;
  targetUserName: string;
  messageId?: string | null;
  messageExcerpt?: string | null;
  serverId?: string | null;
  channelId?: string | null;
}

export function ReportModal({
  target,
  onClose,
  onSubmit,
}: {
  target: ReportTarget | null;
  onClose: () => void;
  onSubmit: (payload: ReportTarget & { reason: string; details: string }) => Promise<void>;
}) {
  const [reason, setReason] = useState(REPORT_REASONS[0]);
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!target) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!target || submitting) return;
    setSubmitting(true);
    try {
      await onSubmit({
        ...target,
        reason,
        details: details.trim(),
      });
      setDetails('');
      setReason(REPORT_REASONS[0]);
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[70] bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-[#111116] border border-white/15 shadow-2xl overflow-hidden anim-strike-enter"
      >
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-red-500/15 border border-red-500/30 flex items-center justify-center text-red-400">
              <Flag className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-display font-bold text-sm text-white">
                {target.messageId ? 'Report Message' : 'Report User'}
              </h3>
              <p className="text-[11px] text-zinc-400 truncate max-w-[260px]">
                Reporting {target.targetUserName}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {target.messageExcerpt && (
            <div className="p-3 rounded-lg bg-white/[0.04] border border-white/[0.08] text-xs text-zinc-300">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500 mb-1">
                Reported Message
              </div>
              <p className="line-clamp-3 break-words">{target.messageExcerpt}</p>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-zinc-300 mb-2">
              Reason
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {REPORT_REASONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setReason(r)}
                  className={`px-3 py-2 rounded-lg text-left text-xs font-medium border transition-colors cursor-pointer ${
                    reason === r
                      ? 'bg-red-500/20 border-red-500/60 text-white'
                      : 'bg-[#09090B] border-white/[0.08] text-zinc-400 hover:text-white hover:border-white/20'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
              Additional details (optional)
            </label>
            <textarea
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              rows={3}
              maxLength={1000}
              placeholder="Share any context that helps moderators review this report..."
              className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-white/10 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-red-400 resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-white/[0.07] hover:bg-white/15 text-xs font-semibold text-zinc-200 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 disabled:opacity-50 text-xs font-semibold text-white cursor-pointer"
            >
              {submitting ? 'Submitting...' : 'Submit Report'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
