// Audio synthesis and playback utility for Russian vocabulary words
// Supports Samsung Text-to-Speech (Samsung TTS), Google TTS, and browser Web Speech API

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
    try {
      window.speechSynthesis.cancel();
    } catch (e) {}
  }
}

// Helper to check if a voice belongs to Samsung TTS engine
export function isSamsungVoice(voice: SpeechSynthesisVoice): boolean {
  if (!voice) return false;
  const name = (voice.name || '').toLowerCase();
  const uri = (voice.voiceURI || '').toLowerCase();
  return (
    name.includes('samsung') ||
    uri.includes('samsung') ||
    uri.includes('smt') ||
    uri.includes('com.samsung') ||
    uri.includes('sfg') ||
    uri.includes('dfg') ||
    name.includes('bixby') ||
    name.includes('sm-t')
  );
}

// Voice engine categorizer for clear badges
export function getVoiceEngineInfo(voice: SpeechSynthesisVoice): {
  engine: 'samsung' | 'google' | 'apple' | 'microsoft' | 'yandex' | 'system';
  label: string;
  badgeColor: string;
} {
  if (!voice) {
    return { engine: 'system', label: 'Системный', badgeColor: 'bg-slate-500/15 text-slate-400' };
  }

  const name = (voice.name || '').toLowerCase();
  const uri = (voice.voiceURI || '').toLowerCase();

  if (isSamsungVoice(voice)) {
    return {
      engine: 'samsung',
      label: 'Samsung TTS',
      badgeColor: 'bg-blue-500/20 text-blue-400 border border-blue-500/30',
    };
  }

  if (name.includes('google') || uri.includes('google')) {
    return {
      engine: 'google',
      label: 'Google TTS',
      badgeColor: 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30',
    };
  }

  if (name.includes('yandex') || uri.includes('yandex') || name.includes('alisa') || name.includes('алиса')) {
    return {
      engine: 'yandex',
      label: 'Yandex TTS',
      badgeColor: 'bg-amber-500/20 text-amber-400 border border-amber-500/30',
    };
  }

  if (name.includes('siri') || name.includes('apple') || name.includes('milena') || name.includes('yuri')) {
    return {
      engine: 'apple',
      label: 'Apple Voice',
      badgeColor: 'bg-purple-500/20 text-purple-400 border border-purple-500/30',
    };
  }

  if (name.includes('microsoft') || name.includes('natural') || name.includes('dmitry') || name.includes('svetlana')) {
    return {
      engine: 'microsoft',
      label: 'Microsoft Natural',
      badgeColor: 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/30',
    };
  }

  return {
    engine: 'system',
    label: voice.localService ? 'Локальный' : 'Системный',
    badgeColor: 'bg-slate-500/15 text-slate-400',
  };
}

// Speak using Web Speech API (speechSynthesis) with Russian / Samsung voice selection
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

    stopSpeaking();

    // Workaround for Chrome / Android / Samsung TTS speech queue hanging
    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
    }

    const utterance = new SpeechSynthesisUtterance(word);
    utterance.lang = 'ru-RU';
    utterance.rate = Math.max(0.5, Math.min(rate, 1.3));
    utterance.pitch = 1.0;

    const voices = window.speechSynthesis.getVoices();
    
    if (voiceUri) {
      const match = voices.find((v) => v.voiceURI === voiceUri || v.name === voiceUri);
      if (match) {
        utterance.voice = match;
        // On Samsung TTS, lang tag ru-RU is best
        utterance.lang = match.lang || 'ru-RU';
      }
    } else {
      // Find best Russian voice: prefer Samsung if present, then Google/Natural/Russian
      const ruVoices = voices.filter((v) =>
        v.lang.toLowerCase().startsWith('ru') ||
        v.lang.toLowerCase().includes('ru-') ||
        v.lang.toLowerCase().includes('ru_') ||
        v.name.toLowerCase().includes('russian') ||
        v.name.toLowerCase().includes('русск')
      );

      const samsungVoice = ruVoices.find(isSamsungVoice);
      const preferred = samsungVoice || ruVoices.find((v) =>
        v.name.toLowerCase().includes('google') ||
        v.name.toLowerCase().includes('natural') ||
        v.name.toLowerCase().includes('premium') ||
        v.name.toLowerCase().includes('yuri') ||
        v.name.toLowerCase().includes('milena')
      ) || ruVoices[0];

      if (preferred) {
        utterance.voice = preferred;
        utterance.lang = preferred.lang || 'ru-RU';
      }
    }

    let isFinished = false;
    const finish = () => {
      if (!isFinished) {
        isFinished = true;
        resolve();
      }
    };

    utterance.onend = finish;
    utterance.onerror = finish;

    // Safety timeout in case Android/Samsung TTS does not fire onend on background tab
    setTimeout(finish, 4500);

    try {
      window.speechSynthesis.speak(utterance);
    } catch (e) {
      finish();
    }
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

// Get list of available Russian voices in browser with Samsung priority sorting
export function getRussianWebVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  const voices = window.speechSynthesis.getVoices();
  
  const ruVoices = voices.filter(
    (v) =>
      v.lang.toLowerCase().startsWith('ru') ||
      v.lang.toLowerCase().includes('ru-') ||
      v.lang.toLowerCase().includes('ru_') ||
      v.name.toLowerCase().includes('russian') ||
      v.name.toLowerCase().includes('русск') ||
      (isSamsungVoice(v) && v.lang.toLowerCase().includes('ru'))
  );

  // Sort: Samsung voices first, then Google / Natural, then alphabetical
  return ruVoices.sort((a, b) => {
    const aSamsung = isSamsungVoice(a);
    const bSamsung = isSamsungVoice(b);
    if (aSamsung && !bSamsung) return -1;
    if (!aSamsung && bSamsung) return 1;

    const aGoogle = a.name.toLowerCase().includes('google');
    const bGoogle = b.name.toLowerCase().includes('google');
    if (aGoogle && !bGoogle) return -1;
    if (!aGoogle && bGoogle) return 1;

    return a.name.localeCompare(b.name, 'ru');
  });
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
