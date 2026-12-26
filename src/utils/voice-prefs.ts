export interface TwinVoicePrefs {
  voiceURI: string;
  rate: number;
  pitch: number;
  greetingText: string;
}

export const DEFAULT_VOICE_PREFS: TwinVoicePrefs = {
  voiceURI: '',
  rate: 0.98,
  pitch: 0.96,
  greetingText:
    "Hi! I'm DavidOkereke AI — an intelligent extension of David Okereke Chidozie. Feel free to ask me anything about his work, background, or ideas.",
};

const STORAGE_KEY = 'davidokereke-voice-prefs';

export function loadVoicePrefs(): TwinVoicePrefs {
  if (typeof window === 'undefined') return DEFAULT_VOICE_PREFS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_VOICE_PREFS;
    const parsed = JSON.parse(raw) as Partial<TwinVoicePrefs>;
    return {
      voiceURI: typeof parsed.voiceURI === 'string' ? parsed.voiceURI : '',
      rate:
        typeof parsed.rate === 'number' && parsed.rate >= 0.7 && parsed.rate <= 1.35
          ? parsed.rate
          : DEFAULT_VOICE_PREFS.rate,
      pitch:
        typeof parsed.pitch === 'number' && parsed.pitch >= 0.7 && parsed.pitch <= 1.3
          ? parsed.pitch
          : DEFAULT_VOICE_PREFS.pitch,
      greetingText:
        typeof parsed.greetingText === 'string' && parsed.greetingText.trim().length > 0
          ? parsed.greetingText.trim().slice(0, 320)
          : DEFAULT_VOICE_PREFS.greetingText,
    };
  } catch {
    return DEFAULT_VOICE_PREFS;
  }
}

export function saveVoicePrefs(prefs: TwinVoicePrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage failures
  }
}

export function pickPreferredVoice(
  voices: SpeechSynthesisVoice[],
  preferredURI?: string
): SpeechSynthesisVoice | null {
  if (voices.length === 0) return null;
  if (preferredURI) {
    const exact = voices.find((v) => v.voiceURI === preferredURI);
    if (exact) return exact;
  }
  const naturalEnglish =
    voices.find((v) => /en[-_](NG|GB|US)/i.test(v.lang) && /natural|neural|google|daniel|samantha|microsoft/i.test(v.name)) ||
    voices.find((v) => /en[-_](NG|GB|US)/i.test(v.lang)) ||
    voices.find((v) => v.lang.toLowerCase().startsWith('en'));
  return naturalEnglish ?? voices[0];
}

export function speakWithTwinVoice(
  text: string,
  callbacks?: {
    onRealEnd?: () => void;
    overridePrefs?: Partial<TwinVoicePrefs>;
  }
): { started: boolean } {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return { started: false };
  }
  const clean = text.trim();
  if (!clean) return { started: false };

  try {
    const prefs = { ...loadVoicePrefs(), ...callbacks?.overridePrefs };
    const startedAt = Date.now();
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(clean);
    const voices = window.speechSynthesis.getVoices();
    const chosen = pickPreferredVoice(voices, prefs.voiceURI);
    if (chosen) utter.voice = chosen;
    utter.rate = prefs.rate;
    utter.pitch = prefs.pitch;
    utter.onend = () => {
      if (Date.now() - startedAt > 1200) {
        callbacks?.onRealEnd?.();
      }
    };
    utter.onerror = () => {
      // Do not abruptly kill visual animation on silent headless/browser devices
    };
    window.speechSynthesis.speak(utter);
    return { started: true };
  } catch {
    return { started: false };
  }
}

export function stopTwinVoice(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}
