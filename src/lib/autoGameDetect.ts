import { useEffect, useRef, useState } from 'react';
import type { PublicUser } from '../types';

export interface AutoGameDetectState {
  connectedGamepad: string | null;
  bridgeConnected: boolean;
  lastDetectedGame: string | null;
  detectionSource: 'gamepad' | 'companion' | 'manual' | null;
}

const FRIENDLY_PAD_NAMES: Array<{ match: RegExp; label: string }> = [
  { match: /xbox/i, label: 'Controller Gaming (Xbox)' },
  { match: /dualsense|playstation|sony|ps5|ps4|dualshock/i, label: 'Controller Gaming (PlayStation)' },
  { match: /nintendo|pro controller|joy-con/i, label: 'Controller Gaming (Switch)' },
];

function formatGamepadLabel(rawId: string): string {
  for (const entry of FRIENDLY_PAD_NAMES) {
    if (entry.match.test(rawId)) return entry.label;
  }
  return 'Controller Gaming';
}

export const STRIKE_COMPANION_EVENT = 'strikechat-companion';

export function useAutoGameDetection({
  user,
  enabled,
  onAutoActivity,
}: {
  user: PublicUser | null;
  enabled: boolean;
  onAutoActivity: (gameName: string) => Promise<void>;
}): AutoGameDetectState {
  const [connectedGamepad, setConnectedGamepad] = useState<string | null>(null);
  const [bridgeConnected, setBridgeConnected] = useState(false);
  const [lastDetectedGame, setLastDetectedGame] = useState<string | null>(null);
  const [detectionSource, setDetectionSource] = useState<'gamepad' | 'companion' | 'manual' | null>(
    null
  );

  const activeAutoGameRef = useRef<string | null>(null);
  const detectionSourceRef = useRef<'gamepad' | 'companion' | 'manual' | null>(null);
  const connectedGamepadRef = useRef<string | null>(null);
  const lastWriteMsRef = useRef(0);
  const onAutoActivityRef = useRef(onAutoActivity);
  onAutoActivityRef.current = onAutoActivity;
  const userRef = useRef(user);
  userRef.current = user;

  useEffect(() => {
    if (!enabled || !user?.id) return;

    const pushActivity = async (game: string, source: 'gamepad' | 'companion') => {
      const currentUser = userRef.current;
      if (!currentUser) return;
      if (currentUser.preferences?.showActivityStatus === false) return;
      const clean = game.trim().slice(0, 64);
      if (clean === activeAutoGameRef.current) return;
      if (clean && currentUser.currentActivity?.name === clean) {
        activeAutoGameRef.current = clean;
        detectionSourceRef.current = source;
        setLastDetectedGame(clean);
        setDetectionSource(source);
        return;
      }
      // Avoid spamming writes
      const now = Date.now();
      if (now - lastWriteMsRef.current < 4000) return;
      lastWriteMsRef.current = now;

      activeAutoGameRef.current = clean || null;
      detectionSourceRef.current = clean ? source : null;
      setLastDetectedGame(clean || null);
      setDetectionSource(clean ? source : null);
      try {
        await onAutoActivityRef.current(clean);
      } catch {
        // ignore transient errors
      }
    };

    // 1. Optional Desktop Companion Bridge via window.postMessage
    const onWindowMessage = (event: MessageEvent) => {
      const data = event.data;
      if (!data || typeof data !== 'object') return;
      if ((data as { source?: string }).source !== STRIKE_COMPANION_EVENT) return;
      setBridgeConnected(true);
      const rawGame = (data as { game?: unknown }).game;
      if (typeof rawGame === 'string') {
        void pushActivity(rawGame, 'companion');
      } else if (rawGame === null) {
        if (activeAutoGameRef.current && detectionSourceRef.current !== 'gamepad') {
          void pushActivity('', 'companion');
        }
      }
    };

    // 2. Real Web Gamepad API Detection (detects plugged-in controllers & active gaming input)
    let pollTimer: number | null = null;
    let lastButtonPressMs = 0;

    const stopPadPolling = () => {
      if (pollTimer !== null) {
        window.clearInterval(pollTimer);
        pollTimer = null;
      }
    };

    const startPadPolling = (padLabel: string) => {
      if (pollTimer !== null) return;
      pollTimer = window.setInterval(() => {
        const pads = navigator.getGamepads ? navigator.getGamepads() : [];
        const livePad = Array.from(pads).find((p) => p && p.connected);
        if (!livePad) {
          connectedGamepadRef.current = null;
          setConnectedGamepad(null);
          stopPadPolling();
          if (activeAutoGameRef.current === padLabel) {
            void pushActivity('', 'gamepad');
          }
          return;
        }
        const activeInput =
          livePad.buttons.some((b) => b.pressed || b.value > 0.3) ||
          livePad.axes.some((a) => Math.abs(a) > 0.35);
        if (activeInput) {
          lastButtonPressMs = Date.now();
          if (!userRef.current?.currentActivity?.name && activeAutoGameRef.current !== padLabel) {
            void pushActivity(padLabel, 'gamepad');
          }
        } else if (
          activeAutoGameRef.current === padLabel &&
          lastButtonPressMs > 0 &&
          Date.now() - lastButtonPressMs > 180_000
        ) {
          void pushActivity('', 'gamepad');
        }
      }, 3000);
    };

    const onPadConnected = (e: GamepadEvent) => {
      const label = formatGamepadLabel(e.gamepad.id);
      connectedGamepadRef.current = label;
      setConnectedGamepad(label);
      lastButtonPressMs = Date.now();
      startPadPolling(label);
      if (!userRef.current?.currentActivity?.name) {
        void pushActivity(label, 'gamepad');
      }
    };

    const onPadDisconnected = () => {
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      const stillConnected = Array.from(pads).find((p) => p && p.connected);
      if (!stillConnected) {
        const prev = connectedGamepadRef.current;
        connectedGamepadRef.current = null;
        setConnectedGamepad(null);
        stopPadPolling();
        if (prev && activeAutoGameRef.current === prev) {
          void pushActivity('', 'gamepad');
        }
      }
    };

    window.addEventListener('message', onWindowMessage);
    window.addEventListener('gamepadconnected', onPadConnected);
    window.addEventListener('gamepaddisconnected', onPadDisconnected);

    // Check already-connected gamepads on mount
    if (typeof navigator !== 'undefined' && navigator.getGamepads) {
      const existing = Array.from(navigator.getGamepads()).find((p) => p && p.connected);
      if (existing) {
        const label = formatGamepadLabel(existing.id);
        connectedGamepadRef.current = label;
        setConnectedGamepad(label);
        startPadPolling(label);
      }
    }

    return () => {
      window.removeEventListener('message', onWindowMessage);
      window.removeEventListener('gamepadconnected', onPadConnected);
      window.removeEventListener('gamepaddisconnected', onPadDisconnected);
      stopPadPolling();
    };
  }, [enabled, user?.id]);

  return {
    connectedGamepad,
    bridgeConnected,
    lastDetectedGame,
    detectionSource,
  };
}
