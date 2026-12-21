import {
  Timestamp,
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import type { PublicUser } from '../types';
import { db } from './firebase';

export interface CallSessionDoc {
  id: string;
  threadId: string;
  callerId: string;
  calleeId: string;
  callerName: string;
  callerAvatar: string;
  participantIds: string[];
  callType: 'voice' | 'video';
  status: 'ringing' | 'accepted' | 'declined' | 'ended';
  offer?: { type: 'offer'; sdp: string } | null;
  answer?: { type: 'answer'; sdp: string } | null;
  createdAtMs: number;
}

function makeCallId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${rand}`;
}

function toMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

function parseCallDoc(data: Record<string, unknown>): CallSessionDoc {
  return {
    id: String(data.id || ''),
    threadId: String(data.threadId || ''),
    callerId: String(data.callerId || ''),
    calleeId: String(data.calleeId || ''),
    callerName: String(data.callerName || 'Member'),
    callerAvatar: typeof data.callerAvatar === 'string' ? data.callerAvatar : '',
    participantIds: Array.isArray(data.participantIds) ? (data.participantIds as string[]) : [],
    callType: data.callType === 'video' ? 'video' : 'voice',
    status:
      data.status === 'accepted' || data.status === 'declined' || data.status === 'ended'
        ? data.status
        : 'ringing',
    offer:
      data.offer && typeof data.offer === 'object'
        ? (data.offer as { type: 'offer'; sdp: string })
        : null,
    answer:
      data.answer && typeof data.answer === 'object'
        ? (data.answer as { type: 'answer'; sdp: string })
        : null,
    createdAtMs: toMs(data.createdAt),
  };
}

export async function createCallSession(
  caller: PublicUser,
  threadId: string,
  calleeId: string,
  callType: 'voice' | 'video'
): Promise<CallSessionDoc> {
  const callId = makeCallId('call');
  const safeAvatar =
    typeof caller.avatar === 'string' && caller.avatar.length <= 450_000 ? caller.avatar : '';
  const callerName = (caller.displayName || caller.username || 'Member').slice(0, 64);

  // Close any stale ringing calls in this thread first (best effort)
  try {
    const staleSnap = await getDocs(
      query(collection(db, 'calls'), where('participantIds', 'array-contains', caller.id), limit(10))
    );
    for (const d of staleSnap.docs) {
      const parsed = parseCallDoc(d.data() as Record<string, unknown>);
      if (parsed.threadId === threadId && (parsed.status === 'ringing' || parsed.status === 'accepted')) {
        await updateDoc(doc(db, 'calls', parsed.id), {
          status: 'ended',
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
    }
  } catch {
    // ignore cleanup error
  }

  await setDoc(doc(db, 'calls', callId), {
    id: callId,
    threadId,
    callerId: caller.id,
    calleeId,
    callerName,
    callerAvatar: safeAvatar,
    participantIds: [caller.id, calleeId],
    callType,
    status: 'ringing',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  return {
    id: callId,
    threadId,
    callerId: caller.id,
    calleeId,
    callerName,
    callerAvatar: safeAvatar,
    participantIds: [caller.id, calleeId],
    callType,
    status: 'ringing',
    offer: null,
    answer: null,
    createdAtMs: Date.now(),
  };
}

export async function postCallOffer(callId: string, sdp: string): Promise<void> {
  await updateDoc(doc(db, 'calls', callId), {
    offer: { type: 'offer', sdp: sdp.slice(0, 40000) },
    updatedAt: serverTimestamp(),
  });
}

export async function acceptCallSession(
  callId: string,
  callType: 'voice' | 'video'
): Promise<void> {
  await updateDoc(doc(db, 'calls', callId), {
    status: 'accepted',
    callType,
    updatedAt: serverTimestamp(),
  });
}

export async function postCallAnswer(callId: string, sdp: string): Promise<void> {
  await updateDoc(doc(db, 'calls', callId), {
    answer: { type: 'answer', sdp: sdp.slice(0, 40000) },
    updatedAt: serverTimestamp(),
  });
}

export async function endCallSession(
  callId: string,
  finalStatus: 'declined' | 'ended'
): Promise<void> {
  try {
    await updateDoc(doc(db, 'calls', callId), {
      status: finalStatus,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Call may already be closed
  }
}

export async function sendIceCandidate(
  callId: string,
  senderId: string,
  candidate: RTCIceCandidateInit
): Promise<void> {
  const id = makeCallId('ice');
  const cleanCandidate: Record<string, unknown> = {};
  if (typeof candidate.candidate === 'string') cleanCandidate.candidate = candidate.candidate;
  if (typeof candidate.sdpMid === 'string' || candidate.sdpMid === null) cleanCandidate.sdpMid = candidate.sdpMid;
  if (typeof candidate.sdpMLineIndex === 'number' || candidate.sdpMLineIndex === null) {
    cleanCandidate.sdpMLineIndex = candidate.sdpMLineIndex;
  }
  if (typeof candidate.usernameFragment === 'string' || candidate.usernameFragment === null) {
    cleanCandidate.usernameFragment = candidate.usernameFragment;
  }
  await setDoc(doc(db, 'calls', callId, 'candidates', id), {
    id,
    senderId,
    candidate: cleanCandidate,
    createdAt: serverTimestamp(),
  });
}

export function subscribeUserCalls(
  userId: string,
  onUpdate: (calls: CallSessionDoc[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'calls'),
    where('participantIds', 'array-contains', userId),
    limit(15)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => parseCallDoc(d.data() as Record<string, unknown>))
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onUpdate(list);
    },
    (err) => {
      console.warn('Call signaling listener error:', err);
    }
  );
}

export function subscribeCallDoc(
  callId: string,
  onUpdate: (call: CallSessionDoc | null) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'calls', callId),
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
        return;
      }
      onUpdate(parseCallDoc(snap.data() as Record<string, unknown>));
    },
    (err) => {
      console.warn('Call doc listener error:', err);
    }
  );
}

export function subscribeCallCandidates(
  callId: string,
  myUserId: string,
  onRemoteCandidate: (candidateId: string, candidate: RTCIceCandidateInit) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'calls', callId, 'candidates'),
    (snap) => {
      for (const change of snap.docChanges()) {
        if (change.type !== 'added') continue;
        const data = change.doc.data() as Record<string, unknown>;
        if (String(data.senderId) === myUserId) continue;
        if (data.candidate && typeof data.candidate === 'object') {
          onRemoteCandidate(change.doc.id, data.candidate as RTCIceCandidateInit);
        }
      }
    },
    (err) => {
      console.warn('ICE candidate listener error:', err);
    }
  );
}
