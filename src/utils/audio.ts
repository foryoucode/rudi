// Audio synthesis and playback utility for Russian vocabulary words

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext {
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    audioCtx = new AudioContextClass();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
  return audioCtx;
}

export const SAMPLE_PHRASES = [
  'Словарные слова: собака, берёза, горизонт, путешествие.',
  'Аккуратный ученик блестяще запомнил словарное слово.',
  'Корабль, вокзал, пассажир, коллекция, иллюстрация.',
  'Прекрасная погода, интересный рассказ и отличный результат.',
];

// Cancel any active speech synthesis
export function stopSpeaking(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

// Speak using Web Speech API (speechSynthesis) with Russian voice selection
export function speakWordWeb(
  word: string,
  rate = 0.9,
  voiceUri?: string
): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      resolve();
      return;
    }

    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(word);
    utterance.lang = 'ru-RU';
    utterance.rate = Math.max(0.5, Math.min(rate, 1.3));
    utterance.pitch = 1.0;

    const voices = window.speechSynthesis.getVoices();
    if (voiceUri) {
      const match = voices.find((v) => v.voiceURI === voiceUri);
      if (match) utterance.voice = match;
    } else {
      // Find best Russian voice (prefer natural / Google / Yuri / Milena / Pavel)
      const ruVoices = voices.filter((v) =>
        v.lang.toLowerCase().startsWith('ru') ||
        v.lang.toLowerCase().includes('ru-') ||
        v.name.toLowerCase().includes('russian')
      );
      const preferred = ruVoices.find((v) =>
        v.name.toLowerCase().includes('google') ||
        v.name.toLowerCase().includes('natural') ||
        v.name.toLowerCase().includes('premium') ||
        v.name.toLowerCase().includes('yuri') ||
        v.name.toLowerCase().includes('milena')
      ) || ruVoices[0];

      if (preferred) utterance.voice = preferred;
    }

    utterance.onend = () => resolve();
    utterance.onerror = () => resolve();

    window.speechSynthesis.speak(utterance);
  });
}

// Fetch and play natural Russian pronunciation
export async function pronounceRussianWord(
  word: string,
  rate = 0.9,
  webVoiceUri?: string
): Promise<void> {
  await speakWordWeb(word, rate, webVoiceUri);
}

// Get list of available Russian voices in browser
export function getRussianWebVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  const voices = window.speechSynthesis.getVoices();
  return voices.filter(
    (v) =>
      v.lang.toLowerCase().startsWith('ru') ||
      v.lang.toLowerCase().includes('ru-') ||
      v.lang.toLowerCase().includes('ru_') ||
      v.name.toLowerCase().includes('russian') ||
      v.name.toLowerCase().includes('русск')
  );
}

// Audio Sound Effects (Success celebration chime, subtle mistake chime, pen click)
export function playSoundEffect(type: 'success' | 'error' | 'click' | 'pen'): void {
  try {
    const ctx = getAudioContext();
    const now = ctx.currentTime;

    if (type === 'success') {
      // Harmonic celebratory chord (C5 - E5 - G5 - C6)
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.08);

        gain.gain.setValueAtTime(0, now + idx * 0.08);
        gain.gain.linearRampToValueAtTime(0.2, now + idx * 0.08 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.45);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(now + idx * 0.08);
        osc.stop(now + idx * 0.08 + 0.5);
      });
    } else if (type === 'error') {
      // Gentle mellow low wobble (not harsh)
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(260, now);
      osc.frequency.linearRampToValueAtTime(210, now + 0.25);

      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 0.35);
    } else if (type === 'click') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(800, now);
      osc.frequency.exponentialRampToValueAtTime(300, now + 0.04);

      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 0.05);
    }
  } catch (err) {
    // Ignore audio context errors on muted browsers
  }
}
