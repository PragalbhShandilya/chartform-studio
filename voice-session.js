(function (root) {
  'use strict';

  const maxBytes = 2 * 1024 * 1024;
  const maxRecordingMs = 25000;
  const formats = ['audio/webm', 'audio/mp4', 'audio/ogg'];

  function create({ onState, onText, current }) {
    let active = null;
    let revision = 0;

    function release(session) {
      root.clearTimeout(session.deadline);
      root.clearInterval(session.watch);
      session.controller?.abort();
      if (session.recognition) {
        session.recognition.onstart = session.recognition.onresult = session.recognition.onerror = session.recognition.onend = null;
        try { session.recognition.abort(); } catch {}
      }
      if (session.recorder) {
        session.recorder.ondataavailable = session.recorder.onerror = session.recorder.onstop = null;
        if (session.recorder.state !== 'inactive') {
          try { session.recorder.stop(); } catch {}
        }
      }
      closeStream(session.stream);
      if (session.utterance) {
        session.utterance.onend = session.utterance.onerror = null;
        if (!session.speechEnded) root.speechSynthesis.cancel();
      }
    }

    function closeStream(stream) {
      for (const track of stream?.getTracks() || []) track.stop();
    }

    function clear(session) {
      if (active !== session) return;
      active = null;
      release(session);
    }

    function valid(session) {
      if (active !== session) return false;
      if (current()) return true;
      clear(session);
      return false;
    }

    function finish(session, status, detail) {
      if (!valid(session)) return;
      clear(session);
      onState(status, detail);
    }

    function emitText(session, text) {
      if (!valid(session)) return;
      text = typeof text === 'string' ? text.trim() : '';
      if (!text) return finish(session, 'error', 'No speech was detected.');
      const deliveredRevision = revision;
      clear(session);
      onState('idle');
      if (revision === deliveredRevision && current()) onText(text);
    }

    function begin(status) {
      if (!current()) return null;
      if (active) clear(active);
      const session = {};
      revision++;
      active = session;
      session.watch = root.setInterval(() => valid(session), 100);
      onState(status);
      return valid(session) ? session : null;
    }

    function startLocal(session, lang) {
      const Recognition = root.SpeechRecognition || root.webkitSpeechRecognition;
      if (!Recognition) throw new Error('Local speech recognition is unavailable.');
      const recognition = new Recognition();
      if (!('processLocally' in recognition)) throw new Error('Local speech recognition is unavailable.');
      recognition.processLocally = true;
      if (recognition.processLocally !== true) throw new Error('Local speech recognition is unavailable.');
      session.recognition = recognition;
      if (lang) recognition.lang = lang;
      recognition.continuous = false;
      recognition.interimResults = false;
      const results = [];
      recognition.onresult = (event) => {
        if (!valid(session)) return;
        for (let index = event.resultIndex ?? 0; index < event.results.length; index++) {
          if (event.results[index].isFinal) results[index] = event.results[index][0]?.transcript || '';
        }
      };
      recognition.onerror = () => finish(session, 'error', 'Local speech recognition could not finish.');
      recognition.onend = () => emitText(session, results.join(' '));
      recognition.onstart = () => {
        if (valid(session)) onState('listening');
      };
      recognition.start();
    }

    async function startCloud(session) {
      const Recorder = root.MediaRecorder;
      const media = root.navigator?.mediaDevices;
      if (!Recorder || !media?.getUserMedia) throw new Error('Audio recording is unavailable.');
      const format = formats.find((type) => Recorder.isTypeSupported?.(type));
      if (!format) throw new Error('No supported audio recording format is available.');
      const stream = await media.getUserMedia({ audio: true });
      if (!valid(session)) {
        closeStream(stream);
        return;
      }
      root.clearTimeout(session.deadline);
      session.stream = stream;
      const recorder = new Recorder(stream, { mimeType: format });
      session.recorder = recorder;
      const chunks = [];
      let size = 0;
      recorder.ondataavailable = (event) => {
        if (!valid(session) || !event.data?.size) return;
        size += event.data.size;
        if (size > maxBytes) return finish(session, 'error', 'The recording exceeds 2 MB.');
        chunks.push(event.data);
      };
      recorder.onerror = () => finish(session, 'error', 'Audio recording could not finish.');
      recorder.onstop = async () => {
        if (!valid(session) || session.controller) return;
        root.clearTimeout(session.deadline);
        closeStream(session.stream);
        session.stream = null;
        if (!size) return finish(session, 'error', 'No audio was recorded.');
        const type = (recorder.mimeType || format).split(';')[0].toLowerCase();
        if (!formats.includes(type)) return finish(session, 'error', 'The recording format is unsupported.');
        session.controller = new root.AbortController();
        session.deadline = root.setTimeout(() => finish(session, 'error', 'Transcription timed out.'), 20000);
        onState('transcribing');
        if (!valid(session)) return;
        try {
          const response = await root.fetch('/api/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': type, 'X-Chartform-Voice': 'consent' },
            body: new root.Blob(chunks, { type }),
            signal: session.controller.signal
          });
          if (!valid(session)) return;
          if (!response.ok) throw new Error();
          const payload = await response.json();
          emitText(session, payload?.text ?? payload?.transcript);
        } catch {
          finish(session, 'error', 'Transcription could not finish.');
        }
      };
      recorder.start(250);
      session.deadline = root.setTimeout(() => {
        if (valid(session)) stop();
      }, maxRecordingMs);
      if (valid(session)) onState('listening');
    }

    async function start(mode, lang) {
      const session = begin('starting');
      if (!session) return;
      session.deadline = root.setTimeout(() => finish(session, 'error', 'Voice capture timed out.'), 30000);
      try {
        if (mode === 'local') startLocal(session, lang);
        else if (mode === 'cloud') await startCloud(session);
        else finish(session, 'error', 'Choose a supported voice mode.');
      } catch {
        finish(session, 'error', mode === 'local'
          ? 'Local speech recognition is unavailable or could not start.'
          : 'Audio recording is unavailable or could not start.');
      }
    }

    function stop() {
      const session = active;
      if (!session || !valid(session)) return;
      try {
        if (session.recognition && !session.stopping) {
          session.stopping = true;
          session.recognition.stop();
        } else if (session.recorder && session.recorder.state !== 'inactive') {
          root.clearTimeout(session.deadline);
          session.deadline = root.setTimeout(() => finish(session, 'error', 'Audio recording could not finish.'), 3000);
          session.recorder.stop();
        } else if (!session.recognition && !session.recorder && !session.utterance) {
          finish(session, 'idle');
        }
      } catch {
        finish(session, 'error', 'Voice capture could not stop.');
      }
    }

    function cancel() {
      revision++;
      const session = active;
      if (session) finish(session, 'idle');
    }

    function speak(text, done) {
      if (!current()) return false;
      const synthesis = root.speechSynthesis;
      const voices = synthesis?.getVoices().filter((voice) => voice.localService === true) || [];
      const language = root.navigator?.language?.toLowerCase();
      const primary = language?.split('-')[0];
      const voice = (language && voices.find((item) => item.lang?.toLowerCase() === language))
        || (primary && voices.find((item) => item.lang?.toLowerCase().split('-')[0] === primary))
        || voices[0];
      if (!voice || !root.SpeechSynthesisUtterance || typeof text !== 'string' || !text.trim()) {
        onState('error', 'Local spoken replies are unavailable.');
        return false;
      }
      const session = begin('speaking');
      if (!session) return false;
      try {
        const utterance = new root.SpeechSynthesisUtterance(text);
        utterance.voice = voice;
        utterance.lang = voice.lang;
        session.utterance = utterance;
        utterance.onend = () => {
          if (!valid(session)) return;
          session.speechEnded = true;
          const deliveredRevision = revision;
          finish(session, 'idle');
          if (revision === deliveredRevision && current()) done?.();
        };
        utterance.onerror = () => {
          session.speechEnded = true;
          finish(session, 'error', 'Local spoken reply could not finish.');
        };
        session.deadline = root.setTimeout(() => finish(session, 'error', 'Local spoken reply timed out.'), 45000);
        synthesis.speak(utterance);
        return true;
      } catch {
        finish(session, 'error', 'Local spoken reply could not start.');
        return false;
      }
    }

    return { start, stop, cancel, speak };
  }

  root.ChartformVoiceSession = { create };
})(globalThis);
