import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { speakWordWeb, stopSpeaking, speechMessage } from '../src/utils/audio';

const google = { name: 'Google русский', voiceURI: 'google-ru', lang: 'ru-RU', localService: false } as SpeechSynthesisVoice;
const local = { name: 'Русский на устройстве', voiceURI: 'local-ru', lang: 'ru-RU', localService: true } as SpeechSynthesisVoice;

function setup(t: TestContext, voices: SpeechSynthesisVoice[] = [google, local]) {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const previousUtterance = Object.getOwnPropertyDescriptor(globalThis, 'SpeechSynthesisUtterance');
  class Utterance {
    voice?: SpeechSynthesisVoice;
    lang = ''; rate = 1; pitch = 1; volume = 1;
    onstart: (() => void) | null = null;
    onend: (() => void) | null = null;
    onerror: ((e: { error: string }) => void) | null = null;
    constructor(public text: string) {}
  }
  const spoken: Utterance[] = [];
  class Synth extends EventTarget {
    voices = voices;
    paused = false;
    resumes = 0;
    cancels = 0;
    getVoices() { return this.voices; }
    cancel() { this.cancels++; }
    resume() { this.paused = false; this.resumes++; }
    behavior = (u: Utterance) => { u.onstart?.(); u.onend?.(); };
    speak(u: Utterance) { spoken.push(u); queueMicrotask(() => this.behavior(u)); }
  }
  const synth = new Synth();
  Object.defineProperty(globalThis, 'window', { value: { speechSynthesis: synth }, configurable: true });
  Object.defineProperty(globalThis, 'SpeechSynthesisUtterance', { value: Utterance, configurable: true });
  t.after(() => {
    stopSpeaking();
    if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow); else delete (globalThis as any).window;
    if (previousUtterance) Object.defineProperty(globalThis, 'SpeechSynthesisUtterance', previousUtterance); else delete (globalThis as any).SpeechSynthesisUtterance;
  });
  return { synth, spoken };
}

test('missing saved voice falls back to an available Russian voice and resumes paused synthesis', async t => {
  const { synth, spoken } = setup(t);
  synth.paused = true;
  const result = await speakWordWeb('винегрет', 0.9, 'removed-voice');
  assert.equal(result.status, 'played');
  assert.equal(spoken[0].voice, google);
  assert.equal(spoken[0].lang, 'ru-RU');
  assert.equal(synth.resumes, 1);
});

test('waits for asynchronously loaded Russian voices', async t => {
  const { synth, spoken } = setup(t, []);
  const playing = speakWordWeb('винегрет');
  assert.equal(spoken.length, 0);
  synth.dispatchEvent(new Event('voiceschanged'));
  assert.equal(spoken.length, 0);
  synth.voices = [google];
  synth.dispatchEvent(new Event('voiceschanged'));
  assert.equal((await playing).status, 'played');
  assert.equal(spoken[0].voice, google);
});

test('network failure before speech retries once with local Russian voice', async t => {
  const { synth, spoken } = setup(t);
  synth.behavior = u => {
    if (u.voice === google) u.onerror?.({ error: 'network' });
    else { u.onstart?.(); u.onend?.(); }
  };
  const result = await speakWordWeb('винегрет');
  assert.equal(result.status, 'played');
  assert.equal(result.fallback, true);
  assert.deepEqual(spoken.map(u => u.voice), [google, local]);
});

test('autoplay block is visible to the user and does not trigger retry', async t => {
  const { synth, spoken } = setup(t);
  synth.behavior = u => u.onerror?.({ error: 'not-allowed' });
  const result = await speakWordWeb('винегрет');
  assert.equal(result.status, 'error');
  assert.match(speechMessage(result), /Нажми на динамик/);
  assert.equal(spoken.length, 1);
});

test('leaving a card while voices load cancels speech without a late replay', async t => {
  const { synth, spoken } = setup(t, []);
  const playing = speakWordWeb('винегрет');
  stopSpeaking();
  assert.equal((await playing).status, 'cancelled');
  synth.voices = [google];
  synth.dispatchEvent(new Event('voiceschanged'));
  assert.equal(spoken.length, 0);
});

test('silent engine times out, recovers the button and cancels the hanging queue', async t => {
  const { synth } = setup(t, [local]);
  synth.behavior = () => {};
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const playing = speakWordWeb('винегрет');
  await Promise.resolve();
  t.mock.timers.tick(5000);
  const result = await playing;
  assert.equal(result.status, 'error');
  assert.equal(result.error, 'timeout');
  assert.ok(synth.cancels >= 2);
});

test('starting another word settles the interrupted playback without an error', async t => {
  const { synth } = setup(t);
  synth.behavior = () => {};
  const first = speakWordWeb('винегрет');
  synth.behavior = u => { u.onstart?.(); u.onend?.(); };
  const second = speakWordWeb('пассажир');
  assert.equal((await first).status, 'cancelled');
  assert.equal((await second).status, 'played');
});
