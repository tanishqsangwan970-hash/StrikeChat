import React, { useState } from 'react';
import { Camera, Download, Send, X } from 'lucide-react';

export async function captureScreenFrame(videoEl?: HTMLVideoElement | null): Promise<string> {
  const renderToDataUrl = (source: HTMLVideoElement, maxW = 1280): string => {
    const srcW = source.videoWidth || 1280;
    const srcH = source.videoHeight || 720;
    const scale = Math.min(1, maxW / srcW);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(srcW * scale));
    canvas.height = Math.max(1, Math.round(srcH * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not prepare screenshot canvas.');
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.85);
  };

  // Capture directly from active video call/screen-share element if available
  if (videoEl && videoEl.readyState >= 2 && videoEl.videoWidth > 0) {
    return renderToDataUrl(videoEl);
  }

  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getDisplayMedia !== 'function') {
    throw new Error('Screen capture is not supported in this browser.');
  }

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getDisplayMedia({
      video: true,
      audio: false,
    });
  } catch (err) {
    const name = err instanceof DOMException ? err.name : '';
    if (name === 'NotAllowedError') {
      throw new Error('Screen capture was cancelled or blocked by browser permissions.');
    }
    throw new Error('Could not start screen capture. Try sharing a window or tab.');
  }

  try {
    const tempVideo = document.createElement('video');
    tempVideo.srcObject = stream;
    tempVideo.muted = true;
    await tempVideo.play();
    // Wait one animation frame for reliable frame data
    await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
    if (tempVideo.videoWidth === 0) {
      await new Promise((resolve) => setTimeout(resolve, 180));
    }
    return renderToDataUrl(tempVideo);
  } finally {
    stream.getTracks().forEach((t) => t.stop());
  }
}

export function ScreenshotModal({
  imageUrl,
  sourceLabel,
  canSendToChat,
  onClose,
  onSendToChat,
}: {
  imageUrl: string | null;
  sourceLabel: string;
  canSendToChat: boolean;
  onClose: () => void;
  onSendToChat: (caption: string, imageUrl: string) => Promise<void>;
}) {
  const [caption, setCaption] = useState('');
  const [sending, setSending] = useState(false);

  if (!imageUrl) return null;

  const handleDownload = () => {
    const a = document.createElement('a');
    a.href = imageUrl;
    a.download = `strike-screenshot-${Date.now()}.jpg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-2xl bg-[#121216] border border-white/10 overflow-hidden shadow-2xl anim-strike-enter"
      >
        <div className="h-14 px-5 border-b border-white/[0.08] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-white">
            <Camera className="w-4 h-4 text-[#FF6A00]" />
            <span className="font-display font-bold text-sm">Screenshot Preview</span>
            <span className="text-xs text-zinc-500">· {sourceLabel}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="rounded-xl overflow-hidden bg-black border border-white/10 max-h-[55vh] flex items-center justify-center">
            <img src={imageUrl} alt="Captured screenshot" className="w-full h-full object-contain" />
          </div>

          {canSendToChat && (
            <input
              type="text"
              maxLength={240}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Add an optional caption..."
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#09090B] border border-white/10 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-[#FF6A00]"
            />
          )}

          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white/[0.08] hover:bg-white/15 text-xs font-semibold text-white cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download</span>
            </button>
            {canSendToChat && (
              <button
                type="button"
                disabled={sending}
                onClick={async () => {
                  setSending(true);
                  try {
                    await onSendToChat(caption.trim(), imageUrl);
                    setCaption('');
                    onClose();
                  } finally {
                    setSending(false);
                  }
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] disabled:opacity-50 text-xs font-semibold text-white cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{sending ? 'Sending...' : 'Send to Chat'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
