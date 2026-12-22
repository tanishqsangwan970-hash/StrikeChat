// Zero-dependency Web Audio sound effects engine for StrikeChat.
// Reuses the shared AudioContext from callAudio.ts and honors the user's
// "Message Sound Effects" preference in User Settings.

import { playSynthTone, unlockCallAudio } from './callAudio';

let soundEffectsEnabled = true;
const lastPlayedMap = new Map<string, number>();

export function setSoundEffectsEnabled(enabled: boolean) {
  soundEffectsEnabled = enabled;
}

export function isSoundEffectsEnabled(): boolean {
  return soundEffectsEnabled;
}

function canPlay(key: string, cooldownMs: number): boolean {
  if (!soundEffectsEnabled) return false;
  const now = Date.now();
  const prev = lastPlayedMap.get(key) ?? 0;
  if (now - prev < cooldownMs) return false;
  lastPlayedMap.set(key, now);
  return true;
}

export function playMessageSentSound() {
  if (!canPlay('msg_sent', 120)) return;
  playSynthTone(520, 0.0, 0.06, 0.055, 'sine');
  playSynthTone(760, 0.04, 0.09, 0.05, 'triangle');
}

export function playMessageReceivedSound() {
  if (!canPlay('msg_recv', 280)) return;
  playSynthTone(659.25, 0.0, 0.08, 0.065, 'sine'); // E5
  playSynthTone(880, 0.065, 0.14, 0.06, 'sine'); // A5
}

export function playMentionSound() {
  if (!canPlay('mention', 400)) return;
  playSynthTone(783.99, 0.0, 0.09, 0.08, 'triangle'); // G5
  playSynthTone(1046.5, 0.075, 0.11, 0.08, 'triangle'); // C6
  playSynthTone(1318.5, 0.15, 0.18, 0.07, 'sine'); // E6
}

export function playTypingStartSound() {
  if (!canPlay('typing', 4500)) return;
  playSynthTone(420, 0.0, 0.045, 0.025, 'sine');
  playSynthTone(520, 0.04, 0.055, 0.02, 'sine');
}

export function playReactionSound() {
  if (!canPlay('reaction', 120)) return;
  playSynthTone(580, 0.0, 0.045, 0.05, 'sine');
  playSynthTone(920, 0.035, 0.07, 0.045, 'triangle');
}

export function playJoinVoiceSound() {
  if (!canPlay('voice_join', 250)) return;
  playSynthTone(440, 0.0, 0.09, 0.07, 'triangle'); // A4
  playSynthTone(659.25, 0.08, 0.14, 0.075, 'triangle'); // E5
}

export function playLeaveVoiceSound() {
  if (!canPlay('voice_leave', 250)) return;
  playSynthTone(587.33, 0.0, 0.09, 0.07, 'triangle'); // D5
  playSynthTone(392.0, 0.08, 0.14, 0.07, 'triangle'); // G4
}

export function playFriendAcceptSound() {
  if (!canPlay('friend_accept', 300)) return;
  playSynthTone(523.25, 0.0, 0.09, 0.07, 'sine'); // C5
  playSynthTone(659.25, 0.075, 0.1, 0.07, 'sine'); // E5
  playSynthTone(783.99, 0.15, 0.18, 0.075, 'triangle'); // G5
}

export function playShopPurchaseSound() {
  if (!canPlay('shop_buy', 300)) return;
  playSynthTone(698.46, 0.0, 0.08, 0.075, 'triangle'); // F5
  playSynthTone(880, 0.06, 0.09, 0.075, 'triangle'); // A5
  playSynthTone(1046.5, 0.12, 0.11, 0.08, 'sine'); // C6
  playSynthTone(1396.91, 0.19, 0.22, 0.07, 'sine'); // F6
}

export function playQuestClaimSound() {
  if (!canPlay('quest_claim', 300)) return;
  playSynthTone(523.25, 0.0, 0.08, 0.07, 'triangle');
  playSynthTone(659.25, 0.065, 0.08, 0.07, 'triangle');
  playSynthTone(783.99, 0.13, 0.09, 0.075, 'triangle');
  playSynthTone(1046.5, 0.195, 0.24, 0.08, 'sine');
}

export function playUiErrorSound() {
  if (!canPlay('ui_error', 280)) return;
  playSynthTone(240, 0.0, 0.09, 0.065, 'triangle');
  playSynthTone(185, 0.08, 0.14, 0.06, 'sine');
}

export function playTestSound() {
  unlockCallAudio();
  playSynthTone(523.25, 0.0, 0.09, 0.085, 'sine');
  playSynthTone(659.25, 0.07, 0.1, 0.085, 'triangle');
  playSynthTone(987.77, 0.14, 0.2, 0.08, 'sine');
}
