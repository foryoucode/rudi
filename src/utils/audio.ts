// Audio synthesis and playback utility for Russian vocabulary words
// Supports Samsung Text-to-Speech (Samsung TTS), Google TTS, and browser Web Speech API

let audioCtx: AudioContext | null = null;
let cancelSpeech: (() => void) | undefined;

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
  cancelSpeech?.();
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

export type SpeechResult = { status: 'played' | 'cancelled' | 'error'; error?: string; voice?: string; fallback?: boolean };

export function speechMessage(result: SpeechResult): string {
  if (result.status !== 'error') return '';
  if (result.error === 'not-allowed') return 'Браузер не разрешил озвучку. Нажми на динамик ещё раз и проверь, разрешён ли звук для сайта.';
  if (result.error === 'language-unavailable' || result.error === 'voice-unavailable') return 'Русский голос недоступен. Проверь голос в настройках сайта и наличие русского голоса на устройстве.';
  if (result.error === 'unsupported') return 'Этот браузер не поддерживает озвучку. Открой сайт в другом браузере.';
  return 'Озвучка не запустилась. Нажми на динамик ещё раз. Если тишина осталась, проверь громкость, звук для сайта и другой голос в настройках.';
}

// Keep the utterance alive, wait for late voices, and report failures instead of hiding them.
export function speakWordWeb(
  word: string,
  rate = 0.9,
  voiceUri?: string
): Promise<SpeechResult> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') {
      resolve({ status: 'error', error: 'unsupported' });
      return;
    }
    stopSpeaking();
    const synth = window.speechSynthesis;
    let finished = false;
    let timer: ReturnType<typeof setTimeout>;
    let utterance: SpeechSynthesisUtterance | undefined;
    const detach = () => {
      clearTimeout(timer);
      if (utterance) { utterance.onend = null; utterance.onerror = null; utterance.onstart = null; }
    };
    const finish = (result: SpeechResult) => {
      if (finished) return;
      finished = true;
      detach();
      synth.removeEventListener('voiceschanged', onVoicesChanged);
      if (cancelSpeech === cancel) cancelSpeech = undefined;
      utterance = undefined;
      resolve(result);
    };
    const cancel = () => finish({ status: 'cancelled' });
    cancelSpeech = cancel;
    const run = (voice?: SpeechSynthesisVoice, fallback = false) => {
      if (finished) return;
      detach();
      let started = false;
      utterance = new SpeechSynthesisUtterance(word);
      utterance.lang = voice?.lang || 'ru-RU';
      if (voice) utterance.voice = voice;
      utterance.rate = Math.max(0.5, Math.min(Number.isFinite(rate) ? rate : 0.9, 1.3));
      utterance.pitch = 1;
      utterance.volume = 1;
      const fail = (error: string) => {
        if (finished) return;
        if (error === 'canceled' || error === 'interrupted') { finish({ status: 'cancelled' }); return; }
        // A remote voice may fail offline. Try a different Russian voice once.
        const alternatives = getRussianWebVoices().filter(v => v.voiceURI !== voice?.voiceURI);
        const backup = alternatives.find(v => v.localService) || alternatives[0];
        detach();
        try { synth.cancel(); } catch {}
        if (!fallback && !started && backup && error !== 'not-allowed') {
          timer = setTimeout(() => run(backup, true), 50);
        } else finish({ status: 'error', error });
      };
      utterance.onstart = () => {
        started = true;
        clearTimeout(timer);
        timer = setTimeout(() => fail('timeout'), Math.max(15000, word.length * 300 / utterance!.rate));
      };
      utterance.onend = () => finish({ status: 'played', voice: voice?.name, fallback });
      utterance.onerror = event => fail(event.error);
      timer = setTimeout(() => fail('timeout'), 5000);
      try {
        if (synth.paused) synth.resume();
        synth.speak(utterance);
      } catch { fail('synthesis-failed'); }
    };
    const voicesReady = () => {
      synth.removeEventListener('voiceschanged', onVoicesChanged);
      clearTimeout(timer);
      const voices = getRussianWebVoices();
      // Saved voice names/URIs can disappear after a browser or system update.
      const preferred = voices.find(v => v.voiceURI === voiceUri || v.name === voiceUri) || voices[0];
      run(preferred);
    };
    const onVoicesChanged = () => { if (getRussianWebVoices().length) voicesReady(); };
    if (getRussianWebVoices().length) voicesReady();
    else {
      synth.addEventListener('voiceschanged', onVoicesChanged);
      timer = setTimeout(voicesReady, 1500);
    }
  });
}

// Fetch and play natural Russian pronunciation
export async function pronounceRussianWord(
  word: string,
  rate = 0.9,
  webVoiceUri?: string
): Promise<SpeechResult> {
  return speakWordWeb(word, rate, webVoiceUri);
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
