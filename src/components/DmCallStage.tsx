import React, { useEffect, useRef } from 'react';
import {
  Camera,
  Mic,
  MicOff,
  MonitorUp,
  Phone,
  PhoneOff,
  Video,
  VideoOff,
} from 'lucide-react';
import type { PublicUser, ShopItem } from '../types';
import { StrikeAvatar } from './StrikeLogo';
import { formatElapsed, useNow } from './GameActivityBadge';

export interface ActiveCallState {
  threadId: string;
  partnerId: string;
  callType: 'voice' | 'video';
  status: 'calling' | 'connecting' | 'connected';
  startedAt: string;
  muted: boolean;
  cameraOff: boolean;
  sharingScreen: boolean;
  note?: string;
}

export interface IncomingCallState {
  threadId: string;
  fromUserId: string;
  fromDisplayName: string;
  fromAvatar: string;
  callType: 'voice' | 'video';
}

export function IncomingCallBanner({
  incoming,
  onAccept,
  onDecline,
}: {
  incoming: IncomingCallState;
  onAccept: (callType: 'voice' | 'video') => void;
  onDecline: () => void;
}) {
  return (
    <div className="fixed top-4 right-4 z-[80] w-80 rounded-2xl bg-[#141418] border border-[#FF6A00]/50 shadow-2xl p-4 anim-strike-enter">
      <div className="flex items-center gap-3">
        <div className="w-12 h-12 rounded-full overflow-hidden ring-2 ring-[#FF6A00] shrink-0 bg-zinc-900">
          {incoming.fromAvatar ? (
            <img
              src={incoming.fromAvatar}
              alt={incoming.fromDisplayName}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-white font-bold">
              {incoming.fromDisplayName.charAt(0).toUpperCase()}
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-bold text-white truncate">{incoming.fromDisplayName}</div>
          <div className="text-xs text-[#FF9D52]">
            Incoming {incoming.callType === 'video' ? 'video' : 'voice'} call...
          </div>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => onAccept('voice')}
          className="inline-flex items-center justify-center gap-1 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white cursor-pointer"
        >
          <Phone className="w-3.5 h-3.5" />
          <span>Voice</span>
        </button>
        <button
          type="button"
          onClick={() => onAccept('video')}
          className="inline-flex items-center justify-center gap-1 py-2 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] text-xs font-semibold text-white cursor-pointer"
        >
          <Video className="w-3.5 h-3.5" />
          <span>Video</span>
        </button>
        <button
          type="button"
          onClick={onDecline}
          className="inline-flex items-center justify-center gap-1 py-2 rounded-lg bg-red-600/80 hover:bg-red-600 text-xs font-semibold text-white cursor-pointer"
        >
          <PhoneOff className="w-3.5 h-3.5" />
          <span>Decline</span>
        </button>
      </div>
    </div>
  );
}

export function DmCallStage({
  call,
  currentUser,
  partner,
  shopItems,
  localStream,
  remoteStream,
  onToggleMute,
  onToggleCamera,
  onToggleScreenShare,
  onTakeScreenshot,
  onHangUp,
}: {
  call: ActiveCallState;
  currentUser: PublicUser;
  partner: PublicUser;
  shopItems: ShopItem[];
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  onToggleMute: () => void;
  onToggleCamera: () => void;
  onToggleScreenShare: () => void;
  onTakeScreenshot: (videoEl: HTMLVideoElement | null) => void;
  onHangUp: () => void;
}) {
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const now = useNow(1000, true);

  useEffect(() => {
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream]);

  useEffect(() => {
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = remoteStream;
    }
  }, [remoteStream]);

  const hasRemoteVideo = Boolean(
    remoteStream && remoteStream.getVideoTracks().some((t) => t.enabled && t.readyState === 'live')
  );
  const hasLocalVideo = Boolean(
    localStream &&
      !call.cameraOff &&
      localStream.getVideoTracks().some((t) => t.enabled && t.readyState === 'live')
  );

  const captureTarget = () =>
    hasRemoteVideo ? remoteVideoRef.current : hasLocalVideo ? localVideoRef.current : null;

  return (
    <div className="shrink-0 bg-[#070709] border-b border-white/[0.09] px-4 py-4">
      {/* Status Line */}
      <div className="flex items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-2 text-xs">
          <span
            className={`w-2 h-2 rounded-full ${
              call.status === 'connected' ? 'bg-emerald-400' : 'bg-[#FF6A00] animate-pulse'
            }`}
          />
          <span className="font-semibold text-white">
            {call.status === 'calling'
              ? `Calling ${partner.displayName}...`
              : call.status === 'connecting'
              ? `Connecting with ${partner.displayName}...`
              : `${call.callType === 'video' ? 'Video' : 'Voice'} Call · ${partner.displayName}`}
          </span>
          <span className="font-mono-tabular text-zinc-400">
            {formatElapsed(call.startedAt, now)}
          </span>
        </div>
        {call.note && <span className="text-[11px] text-amber-300 truncate">{call.note}</span>}
      </div>

      {/* Video / Avatar Tiles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-3xl mx-auto">
        {/* Remote Partner Tile */}
        <div className="relative aspect-video rounded-xl bg-[#121216] border border-white/[0.08] overflow-hidden flex items-center justify-center">
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            className={`w-full h-full object-cover ${hasRemoteVideo ? 'block' : 'hidden'}`}
          />
          {!hasRemoteVideo && (
            <div className="flex flex-col items-center gap-2">
              <StrikeAvatar user={partner} shopItems={shopItems} size="xl" showPresence />
              <span className="text-xs font-semibold text-white">{partner.displayName}</span>
              <span className="text-[11px] text-zinc-500">
                {call.status === 'connected' ? 'Audio connected' : 'Waiting to join...'}
              </span>
            </div>
          )}
          <span className="absolute bottom-2 left-2.5 px-2 py-0.5 rounded bg-black/65 text-[11px] font-medium text-white">
            {partner.displayName}
          </span>
        </div>

        {/* Local User Tile */}
        <div className="relative aspect-video rounded-xl bg-[#121216] border border-white/[0.08] overflow-hidden flex items-center justify-center">
          <video
            ref={localVideoRef}
            autoPlay
            muted
            playsInline
            className={`w-full h-full object-cover ${
              hasLocalVideo || call.sharingScreen ? 'block' : 'hidden'
            }`}
          />
          {!hasLocalVideo && !call.sharingScreen && (
            <div className="flex flex-col items-center gap-2">
              <StrikeAvatar user={currentUser} shopItems={shopItems} size="xl" showPresence />
              <span className="text-xs font-semibold text-white">You</span>
              <span className="text-[11px] text-zinc-500">
                {call.muted ? 'Muted' : 'Mic active'}
              </span>
            </div>
          )}
          <span className="absolute bottom-2 left-2.5 px-2 py-0.5 rounded bg-black/65 text-[11px] font-medium text-white">
            You {call.sharingScreen ? '· Sharing Screen' : ''}
          </span>
        </div>
      </div>

      {/* Call Controls */}
      <div className="mt-4 flex items-center justify-center gap-2.5 flex-wrap">
        <button
          type="button"
          onClick={onToggleMute}
          className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
            call.muted
              ? 'bg-red-500/20 text-red-400 hover:bg-red-500/30'
              : 'bg-white/10 text-white hover:bg-white/20'
          }`}
          title={call.muted ? 'Unmute microphone' : 'Mute microphone'}
        >
          {call.muted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
        </button>

        <button
          type="button"
          onClick={onToggleCamera}
          className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
            call.cameraOff
              ? 'bg-white/10 text-zinc-400 hover:bg-white/20'
              : 'bg-[#FF6A00] text-white hover:bg-[#e55f00]'
          }`}
          title={call.cameraOff ? 'Turn camera on' : 'Turn camera off'}
        >
          {call.cameraOff ? <VideoOff className="w-4 h-4" /> : <Video className="w-4 h-4" />}
        </button>

        <button
          type="button"
          onClick={onToggleScreenShare}
          className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
            call.sharingScreen
              ? 'bg-[#FF6A00] text-white hover:bg-[#e55f00]'
              : 'bg-white/10 text-white hover:bg-white/20'
          }`}
          title={call.sharingScreen ? 'Stop screen share' : 'Share screen'}
        >
          <MonitorUp className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => onTakeScreenshot(captureTarget())}
          className="h-10 px-3.5 rounded-full bg-white/10 hover:bg-[#FF6A00]/25 hover:text-[#FF9D52] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          title="Take screenshot of this call or screen"
        >
          <Camera className="w-4 h-4" />
          <span>Screenshot</span>
        </button>

        <button
          type="button"
          onClick={onHangUp}
          className="w-11 h-10 rounded-full bg-red-600 hover:bg-red-500 text-white flex items-center justify-center transition-colors cursor-pointer"
          title="End call"
        >
          <PhoneOff className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
