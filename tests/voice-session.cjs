'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

async function main() {
  const timers = new Map();
  const states = [];
  const texts = [];
  let current = true;
  let recognition;
  let recorder;
  let utterance;
  let stopped = 0;
  let synthesisCancelled = false;
  let calls = 0;
  const timer = (fn, ms) => {
    const id = Symbol();
    timers.set(id, { fn, ms });
    return id;
  };
  const fire = (ms) => {
    const entry = [...timers.values()].find((item) => item.ms === ms);
    assert.ok(entry, 'Expected timer ' + ms);
    entry.fn();
  };
  const stream = { getTracks: () => [{ stop: () => stopped++ }] };
  const env = {
    Blob, AbortController,
    setInterval: timer, setTimeout: timer,
    clearInterval: (id) => timers.delete(id), clearTimeout: (id) => timers.delete(id),
    SpeechRecognition: class {
      constructor() { recognition = this; this.processLocally = false; }
      start() { assert.equal(this.processLocally, true); this.onstart(); }
      stop() { this.onend(); }
      abort() {}
    },
    MediaRecorder: class {
      static isTypeSupported(type) { return type === 'audio/webm'; }
      constructor(_, { mimeType }) { recorder = this; this.mimeType = mimeType; }
      start() { this.state = 'recording'; }
      stop() { this.state = 'inactive'; return this.onstop?.(); }
    },
    navigator: { language: 'en-GB', mediaDevices: { getUserMedia: async () => stream } },
    fetch: async (url, request) => {
      calls++;
      assert.equal(url, '/api/transcribe');
      assert.equal(request.method, 'POST');
      assert.equal(request.headers['Content-Type'], 'audio/webm');
      assert.equal(request.headers['X-Chartform-Voice'], 'consent');
      assert.equal(await request.body.text(), 'mock audio');
      return { ok: true, json: async () => ({ text: ' cloud text ' }) };
    },
    SpeechSynthesisUtterance: class { constructor(text) { utterance = this; this.text = text; } },
    speechSynthesis: {
      getVoices: () => [
        { localService: false, lang: 'en-GB' },
        { localService: true, lang: 'en-US' },
        { localService: true, lang: 'en-GB' }
      ],
      speak: (item) => {
        assert.equal(item.voice.localService, true);
        assert.equal(item.lang, 'en-GB');
      },
      cancel: () => { synthesisCancelled = true; }
    }
  };
  vm.runInNewContext(fs.readFileSync(require.resolve('../voice-session.js'), 'utf8'), env);
  const voice = env.ChartformVoiceSession.create({
    current: () => current,
    onState: (state) => states.push(state),
    onText: (text) => texts.push(text)
  });

  await voice.start('local', 'en-GB');
  const final = [{ transcript: ' local text ' }];
  final.isFinal = true;
  recognition.onresult({ resultIndex: 0, results: [final] });
  voice.stop();
  assert.deepEqual(states, ['starting', 'listening', 'idle']);
  assert.deepEqual(texts, ['local text']);
  await voice.start('local');
  voice.stop();
  assert.equal(states.at(-1), 'error');
  await voice.start('local');
  fire(30000);
  assert.equal(states.at(-1), 'error');
  assert.equal(calls, 0);

  const originalRecognition = env.SpeechRecognition;
  env.SpeechRecognition = class {};
  await voice.start('local');
  assert.equal(states.at(-1), 'error');
  assert.equal(stopped, 0);
  env.SpeechRecognition = originalRecognition;

  await voice.start('cloud');
  recorder.ondataavailable({ data: new Blob(['mock audio']) });
  fire(25000);
  await new Promise(setImmediate);
  assert.deepEqual(states.slice(-4), ['starting', 'listening', 'transcribing', 'idle']);
  assert.deepEqual(texts, ['local text', 'cloud text']);
  assert.equal(calls, 1);
  assert.equal(stopped, 1);

  await voice.start('cloud');
  recorder.ondataavailable({ data: new Blob([new Uint8Array(2 * 1024 * 1024 + 1)]) });
  assert.equal(states.at(-1), 'error');
  assert.equal(calls, 1);
  assert.equal(stopped, 2);

  let resolveStream;
  const originalMedia = env.navigator.mediaDevices.getUserMedia;
  env.navigator.mediaDevices.getUserMedia = () => new Promise((resolve) => { resolveStream = resolve; });
  const pending = voice.start('cloud');
  voice.cancel();
  resolveStream(stream);
  await pending;
  assert.equal(stopped, 3);
  env.navigator.mediaDevices.getUserMedia = originalMedia;

  let resolveFetch;
  let signal;
  env.fetch = (_, request) => new Promise((resolve) => {
    resolveFetch = resolve;
    signal = request.signal;
  });
  for (const timeout of [100, 20000]) {
    current = true;
    await voice.start('cloud');
    recorder.ondataavailable({ data: new Blob(['mock audio']) });
    voice.stop();
    if (timeout === 100) current = false;
    fire(timeout);
    assert.equal(signal.aborted, true);
    resolveFetch({ ok: true, json: async () => ({ text: 'late' }) });
    await new Promise(setImmediate);
    assert.deepEqual(texts, ['local text', 'cloud text']);
  }

  let completed = 0;
  assert.equal(voice.speak('Reply', () => completed++), true);
  utterance.onend();
  assert.equal(completed, 1);
  assert.equal(voice.speak('Again', () => completed++), true);
  const lateSpeech = utterance.onend;
  fire(45000);
  lateSpeech();
  assert.equal(completed, 1);
  assert.equal(synthesisCancelled, true);
  assert.equal(states.at(-1), 'error');
  env.speechSynthesis.getVoices = () => [{ localService: false }];
  assert.equal(voice.speak('Remote only'), false);
  assert.equal(timers.size, 0);

  console.log('Voice session mocks passed.');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
