import { Platform } from 'react-native';
import { impactLight, impactMedium, notifySuccess } from '@/utils/haptics';

export type PeekTapticKind = 'tap' | 'tick' | 'catch' | 'lock' | 'park';

let sharedAudioCtx: AudioContext | null = null;

function playWebTapticClick(kind: PeekTapticKind): void {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  try {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    if (!sharedAudioCtx) {
      sharedAudioCtx = new Ctor();
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume().catch(() => {});
    }

    const now = sharedAudioCtx.currentTime;
    const osc = sharedAudioCtx.createOscillator();
    const gain = sharedAudioCtx.createGain();

    const preset =
      kind === 'lock'
        ? { freq: 520, endFreq: 210, dur: 0.036, vol: 0.038 }
        : kind === 'catch'
          ? { freq: 680, endFreq: 420, dur: 0.03, vol: 0.032 }
          : kind === 'park'
            ? { freq: 440, endFreq: 190, dur: 0.032, vol: 0.03 }
            : kind === 'tick'
              ? { freq: 600, endFreq: 320, dur: 0.016, vol: 0.02 }
              : { freq: 480, endFreq: 240, dur: 0.022, vol: 0.024 };

    osc.type = 'sine';
    osc.frequency.setValueAtTime(preset.freq, now);
    osc.frequency.exponentialRampToValueAtTime(preset.endFreq, now + preset.dur);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(preset.vol, now + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + preset.dur);

    osc.connect(gain);
    gain.connect(sharedAudioCtx.destination);
    osc.start(now);
    osc.stop(now + preset.dur + 0.005);
  } catch {
    // Web Audio API may be gated before user gesture; fail silently.
  }
}

/**
 * Triggers native iOS/Android Taptic feedback alongside subtle Web Audio Taptic micro-clicks on web.
 */
export function triggerPeekTaptic(kind: PeekTapticKind): void {
  if (Platform.OS === 'web') {
    playWebTapticClick(kind);
    return;
  }
  if (kind === 'lock' || kind === 'catch') {
    void notifySuccess();
    return;
  }
  if (kind === 'park') {
    void impactMedium();
    return;
  }
  void impactLight();
}
