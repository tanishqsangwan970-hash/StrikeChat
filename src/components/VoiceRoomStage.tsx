import React, { useEffect, useRef } from 'react';
import {
  Camera,
  HeadphoneOff,
  Headphones,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  PhoneOff,
  Signal,
  Video,
  VideoOff,
  Volume2,
} from 'lucide-react';
import type { PublicUser, ShopItem, VoicePeerState } from '../types';
import { StrikeAvatar } from './StrikeLogo';

export interface ActiveVoiceRoom {
  serverId: string;
  serverName: string;
  channelId: string;
  channelName: string;
  joinedAt: string;
  expanded: boolean;
  muted: boolean;
  deafened: boolean;
  videoEnabled: boolean;
  listenOnlyNote?: string;
}

function PeerMediaTile({
  user,
  stream,
  isSelf,
  peerState,
  speaking,
  deafenedByMe,
  shopItems,
}: {
  user: PublicUser;
  stream: MediaStream | null;
  isSelf: boolean;
  peerState: VoicePeerState;
  speaking: boolean;
  deafenedByMe: boolean;
  shopItems: ShopItem[];
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const hasVideo = Boolean(
    stream &&
      peerState.video &&
      stream.getVideoTracks().some((t) => t.readyState === 'live' && t.enabled)
  );

  useEffect(() => {
    if (videoRef.current && stream && hasVideo) {
      if (videoRef.current.srcObject !== stream) {
        videoRef.current.srcObject = stream;
      }
      videoRef.current.play().catch(() => {});
    }
  }, [stream, hasVideo]);

  useEffect(() => {
    if (!isSelf && audioRef.current && stream) {
      if (audioRef.current.srcObject !== stream) {
        audioRef.current.srcObject = stream;
      }
      audioRef.current.muted = deafenedByMe;
      audioRef.current.play().catch(() => {});
    }
  }, [isSelf, stream, deafenedByMe]);

  return (
    <div
      className={`relative aspect-video rounded-2xl overflow-hidden bg-[#121218] border transition-all flex flex-col items-center justify-center ${
        speaking && !peerState.muted
          ? 'border-emerald-400 shadow-[0_0_0_2px_rgba(52,211,153,0.45)]'
          : 'border-white/10'
      }`}
    >
      {!isSelf && stream && <audio ref={audioRef} autoPlay playsInline className="hidden" />}

      {hasVideo ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted={isSelf}
          className={`w-full h-full object-cover ${isSelf ? 'scale-x-[-1]' : ''}`}
        />
      ) : (
        <div className="flex flex-col items-center justify-center gap-2 p-4">
          <div
            className={`rounded-full p-1 transition-all ${
              speaking && !peerState.muted ? 'ring-2 ring-emerald-400 ring-offset-2 ring-offset-[#121218]' : ''
            }`}
          >
            <StrikeAvatar user={user} shopItems={shopItems} size="lg" />
          </div>
          <div className="text-xs font-semibold text-zinc-200 truncate max-w-full">
            {user.displayName}
            {isSelf ? ' (You)' : ''}
          </div>
        </div>
      )}

      {/* Bottom Name + Status Overlay */}
      <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-2 pointer-events-none">
        <span className="px-2 py-0.5 rounded-md bg-black/70 backdrop-blur-xs text-[11px] font-medium text-white truncate">
          {user.displayName}
          {isSelf ? ' (You)' : ''}
        </span>
        <div className="flex items-center gap-1 shrink-0">
          {peerState.deafened && (
            <span className="p-1 rounded-md bg-red-500/85 text-white" title="Deafened">
              <HeadphoneOff className="w-3 h-3" />
            </span>
          )}
          {peerState.muted && (
            <span className="p-1 rounded-md bg-red-500/85 text-white" title="Muted">
              <MicOff className="w-3 h-3" />
            </span>
          )}
          {!peerState.muted && speaking && (
            <span className="p-1 rounded-md bg-emerald-500/85 text-white" title="Speaking">
              <Volume2 className="w-3 h-3" />
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

/** Persistent remote audio renderer so sound keeps playing even when the stage is minimized! */
export function VoiceRemoteAudioSink({
  remoteStreams,
  deafened,
}: {
  remoteStreams: Record<string, MediaStream>;
  deafened: boolean;
}) {
  return (
    <div className="hidden" aria-hidden="true">
      {Object.entries(remoteStreams).map(([peerId, stream]) => (
        <HiddenAudioPlayer key={peerId} stream={stream} muted={deafened} />
      ))}
    </div>
  );
}

function HiddenAudioPlayer({ stream, muted }: { stream: MediaStream; muted: boolean }) {
  const ref = useRef<HTMLAudioElement | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (el.srcObject !== stream) el.srcObject = stream;
    el.muted = muted;
    el.play().catch(() => {});
  }, [stream, muted]);
  return <audio ref={ref} autoPlay playsInline />;
}

/** Compact Discord-style Voice Connected dock bar shown in the left sidebar above the user strip. */
export function VoiceDockBar({
  room,
  memberCount,
  onToggleExpand,
  onToggleMute,
  onToggleDeafen,
  onToggleVideo,
  onDisconnect,
}: {
  room: ActiveVoiceRoom;
  memberCount: number;
  onToggleExpand: () => void;
  onToggleMute: () => void;
  onToggleDeafen: () => void;
  onToggleVideo: () => void;
  onDisconnect: () => void;
}) {
  return (
    <div className="px-2.5 py-2 bg-[#0D1110] border-t border-emerald-500/25 shrink-0">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onToggleExpand}
          className="min-w-0 flex-1 text-left group cursor-pointer"
          title="Open / Collapse Voice Stage"
        >
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-400">
            <Signal className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Voice Connected</span>
          </div>
          <div className="text-[11px] text-zinc-400 group-hover:text-zinc-200 truncate">
            {room.channelName} · {memberCount} in room
          </div>
        </button>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onToggleExpand}
            className="p-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
            title={room.expanded ? 'Minimize voice stage' : 'Open voice stage'}
          >
            {room.expanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={onDisconnect}
            className="p-1.5 rounded-md bg-red-500/15 hover:bg-red-500 text-red-400 hover:text-white transition-colors cursor-pointer"
            title="Disconnect from voice"
          >
            <PhoneOff className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
      <div className="mt-2 grid grid-cols-3 gap-1">
        <button
          type="button"
          onClick={onToggleMute}
          className={`flex items-center justify-center gap-1 py-1 rounded-md text-[10px] font-semibold transition-colors cursor-pointer ${
            room.muted
              ? 'bg-red-500/20 text-red-300 border border-red-500/40'
              : 'bg-white/[0.06] hover:bg-white/10 text-zinc-200'
          }`}
          title={room.muted ? 'Unmute mic' : 'Mute mic'}
        >
          {room.muted ? <MicOff className="w-3 h-3" /> : <Mic className="w-3 h-3" />}
          <span>{room.muted ? 'Muted' : 'Mic'}</span>
        </button>
        <button
          type="button"
          onClick={onToggleDeafen}
          className={`flex items-center justify-center gap-1 py-1 rounded-md text-[10px] font-semibold transition-colors cursor-pointer ${
            room.deafened
              ? 'bg-red-500/20 text-red-300 border border-red-500/40'
              : 'bg-white/[0.06] hover:bg-white/10 text-zinc-200'
          }`}
          title={room.deafened ? 'Undeafen' : 'Deafen'}
        >
          {room.deafened ? <HeadphoneOff className="w-3 h-3" /> : <Headphones className="w-3 h-3" />}
          <span>{room.deafened ? 'Deaf' : 'Audio'}</span>
        </button>
        <button
          type="button"
          onClick={onToggleVideo}
          className={`flex items-center justify-center gap-1 py-1 rounded-md text-[10px] font-semibold transition-colors cursor-pointer ${
            room.videoEnabled
              ? 'bg-[#FF6A00]/25 text-[#FF9D52] border border-[#FF6A00]/50'
              : 'bg-white/[0.06] hover:bg-white/10 text-zinc-200'
          }`}
          title={room.videoEnabled ? 'Turn off camera' : 'Turn on camera'}
        >
          {room.videoEnabled ? <Video className="w-3 h-3" /> : <VideoOff className="w-3 h-3" />}
          <span>Cam</span>
        </button>
      </div>
    </div>
  );
}

/** Expandable multi-person WebRTC Voice/Video Lounge stage overlaid cleanly inside the workspace. */
export function VoiceRoomStage({
  room,
  currentUser,
  membersInRoom,
  voiceStates,
  localStream,
  remoteStreams,
  speakingIds,
  shopItems,
  onToggleMute,
  onToggleDeafen,
  onToggleVideo,
  onMinimize,
  onTakeScreenshot,
  onDisconnect,
}: {
  room: ActiveVoiceRoom;
  currentUser: PublicUser;
  membersInRoom: PublicUser[];
  voiceStates: Record<string, VoicePeerState>;
  localStream: MediaStream | null;
  remoteStreams: Record<string, MediaStream>;
  speakingIds: Set<string>;
  shopItems: ShopItem[];
  onToggleMute: () => void;
  onToggleDeafen: () => void;
  onToggleVideo: () => void;
  onMinimize: () => void;
  onTakeScreenshot?: () => void;
  onDisconnect: () => void;
}) {
  const allParticipants = membersInRoom.some((m) => m.id === currentUser.id)
    ? membersInRoom
    : [currentUser, ...membersInRoom];

  const gridCols =
    allParticipants.length <= 1
      ? 'grid-cols-1 max-w-md'
      : allParticipants.length <= 2
      ? 'grid-cols-1 sm:grid-cols-2 max-w-3xl'
      : allParticipants.length <= 4
      ? 'grid-cols-2 max-w-4xl'
      : 'grid-cols-2 lg:grid-cols-3 max-w-5xl';

  return (
    <div className="shrink-0 bg-[#08080B] border-b border-white/[0.08] flex flex-col">
      {/* Header */}
      <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
          <div className="min-w-0">
            <div className="text-sm font-display font-bold text-white truncate">
              {room.channelName}
            </div>
            <div className="text-[11px] text-zinc-400 truncate">
              {room.serverName} · {allParticipants.length} connected
              {room.listenOnlyNote ? ` · ${room.listenOnlyNote}` : ''}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {onTakeScreenshot && (
            <button
              type="button"
              onClick={onTakeScreenshot}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-[#FF9D52] hover:bg-white/[0.08] cursor-pointer"
              title="Take Screenshot"
            >
              <Camera className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onMinimize}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/10 text-xs font-medium text-zinc-200 cursor-pointer"
            title="Minimize to chat"
          >
            <Minimize2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Minimize</span>
          </button>
        </div>
      </div>

      {/* Participant Grid */}
      <div className="px-4 py-5 flex items-center justify-center max-h-[42vh] overflow-y-auto">
        <div className={`w-full grid gap-3 ${gridCols}`}>
          {allParticipants.map((member) => {
            const isSelf = member.id === currentUser.id;
            const peerState: VoicePeerState = isSelf
              ? { muted: room.muted, deafened: room.deafened, video: room.videoEnabled }
              : voiceStates[member.id] || { muted: false, deafened: false, video: false };
            return (
              <PeerMediaTile
                key={member.id}
                user={member}
                stream={isSelf ? localStream : remoteStreams[member.id] || null}
                isSelf={isSelf}
                peerState={peerState}
                speaking={speakingIds.has(member.id)}
                deafenedByMe={room.deafened}
                shopItems={shopItems}
              />
            );
          })}
        </div>
      </div>

      {/* Controls */}
      <div className="px-4 pb-3.5 flex items-center justify-center gap-2.5">
        <button
          type="button"
          onClick={onToggleMute}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
            room.muted
              ? 'bg-red-500 hover:bg-red-600 text-white'
              : 'bg-white/[0.1] hover:bg-white/[0.16] text-white'
          }`}
          title={room.muted ? 'Unmute microphone' : 'Mute microphone'}
        >
          {room.muted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          <span>{room.muted ? 'Unmute' : 'Mute'}</span>
        </button>
        <button
          type="button"
          onClick={onToggleDeafen}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
            room.deafened
              ? 'bg-red-500 hover:bg-red-600 text-white'
              : 'bg-white/[0.1] hover:bg-white/[0.16] text-white'
          }`}
          title={room.deafened ? 'Undeafen' : 'Deafen audio'}
        >
          {room.deafened ? <HeadphoneOff className="w-4 h-4" /> : <Headphones className="w-4 h-4" />}
          <span>{room.deafened ? 'Undeafen' : 'Deafen'}</span>
        </button>
        <button
          type="button"
          onClick={onToggleVideo}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
            room.videoEnabled
              ? 'bg-[#FF6A00] hover:bg-[#e55f00] text-white'
              : 'bg-white/[0.1] hover:bg-white/[0.16] text-white'
          }`}
          title={room.videoEnabled ? 'Stop camera' : 'Start camera'}
        >
          {room.videoEnabled ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
          <span>{room.videoEnabled ? 'Stop Video' : 'Camera'}</span>
        </button>
        <button
          type="button"
          onClick={onDisconnect}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-xs font-semibold text-white transition-all cursor-pointer"
          title="Leave voice channel"
        >
          <PhoneOff className="w-4 h-4" />
          <span>Leave</span>
        </button>
      </div>
    </div>
  );
}
