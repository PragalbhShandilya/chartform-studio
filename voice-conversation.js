(function (root) {
  'use strict';

  const fields = { ai: 'aiPrompt', studio: 'prompt', presenter: 'showCommandInput' };
  let active = null;

  function end() {
    const turn = active;
    if (!turn) return;
    active = null;
    root.clearTimeout(turn.rearm);
    root.clearInterval(turn.watch);
    turn.readiness?.abort();
    turn.voice.cancel();
    turn.request?.abort();
    turn.events.abort();
    turn.panel.remove();
  }

  function sameOwner(turn) {
    const next = turn.owner();
    return Array.isArray(next) && next.length === turn.scope.length
      && next.every((value, index) => Object.is(value, turn.scope[index]));
  }

  function safe(turn) {
    if (active !== turn) return false;
    try {
      return document.visibilityState === 'visible' && turn.valid() && turn.panel.isConnected
        && turn.input.isConnected && (turn.request || (
          sameOwner(turn) && turn.input.value === turn.draft
        ));
    } catch {
      return false;
    }
  }

  function phase(turn, value, message) {
    turn.panel.dataset.phase = value;
    turn.status.textContent = message;
    const listening = value === 'listening';
    turn.go.textContent = listening ? 'Finish speaking' : 'Start speaking';
    turn.go.disabled = !listening && !['idle', 'error'].includes(value);
    turn.select.disabled = !['idle', 'error'].includes(value);
  }

  function onVoiceState(turn, value, message) {
    if (!safe(turn)) {
      if (active === turn) end();
      return;
    }
    if (value === 'idle') {
      if (turn.panel.dataset.phase !== 'speaking') phase(turn, 'idle', 'Ready to speak.');
      return;
    }
    const labels = {
      starting: 'Starting microphone…', listening: 'Listening. Finish speaking to send your audio for transcription or complete local recognition.',
      transcribing: 'Transcribing…', speaking: 'Reading the reply aloud…', error: 'Voice is unavailable. You can retry or type your message.'
    };
    phase(turn, value, message || labels[value]);
  }

  function useTranscript(turn, text) {
    if (!safe(turn) || turn.busy()) {if(active===turn)end();return}
    const input = turn.input;
    const append = turn.key === 'presenter' || turn.draft.length > 0;
    const next = append && turn.draft ? turn.draft + ' ' + text : text;
    if (input.maxLength >= 0 && next.length > input.maxLength) {
      phase(turn, 'error', 'The transcript would exceed the message limit. Your draft is unchanged.');
      return;
    }
    turn.writing = true;
    turn.draft = input.value = next;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    turn.writing = false;
    if (!safe(turn)) {if(active===turn)end();return}
    if (append) {
      end();
      input.focus({ preventScroll: true });
      return;
    }
    phase(turn, 'waiting', 'Allow AI project access if prompted.');
    turn.submitting = true;
    try {
      input.form.requestSubmit();
    } finally {
      turn.submitting = false;
    }
    if (active === turn && !turn.request) {
      if (!safe(turn)) {if(active===turn)end();return}
      phase(turn, 'error', 'Chartform did not accept the message. Your transcript is in the composer.');
    }
  }

  function bind(request, hostForm) {
    const turn = active;
    if (!turn?.submitting || turn.request || hostForm !== turn.input.form
      || typeof request?.abort !== 'function') return false;
    turn.request = request;
    if (!safe(turn)) {
      end();
      return false;
    }
    return true;
  }

  function complete(request, reply) {
    const turn = active;
    if (!turn || turn.request !== request) return false;
    if (!safe(turn) || typeof reply !== 'string' || !reply.trim()) {
      end();
      return false;
    }
    const next = turn.owner();
    if (!Array.isArray(next)) {
      end();
      return false;
    }
    turn.scope = [...next];
    turn.draft = turn.input.value;
    turn.request = null;
    if (turn.draft) {
      end();
      return false;
    }
    if (!turn.voice.speak(reply, () => {
      if (!safe(turn)) {if(active===turn)end();return}
      // Never start another hosted recording without a fresh user action.
      if (turn.mode === 'cloud') {
        phase(turn, 'idle', 'Ready for another turn.');
        return;
      }
      phase(turn, 'waiting', 'Preparing to listen again…');
      turn.rearm = root.setTimeout(() => start(turn, turn.mode), 450);
    }) && safe(turn)) {
      phase(turn, 'error', 'A local spoken reply is unavailable. Read the reply in chat or choose Start speaking to continue.');
    }
    return true;
  }

  async function start(turn, mode) {
    if (!safe(turn)) {if(active===turn)end();return}
    if (turn.busy()) {
      phase(turn, 'error', 'Wait for the current chat request before speaking.');
      return;
    }
    if (mode !== 'local' && mode !== 'cloud') {
      phase(turn, 'error', 'Select a speech mode first.');
      return;
    }
    turn.mode = mode;
    if (mode === 'cloud') {
      phase(turn, 'waiting', 'Checking hosted transcription…');
      const readiness = new AbortController();
      turn.readiness = readiness;
      const timeout = root.setTimeout(() => readiness.abort(), 5000);
      try {
        const response = await root.fetch('/api/status', { signal: readiness.signal, cache: 'no-store' });
        if (!response.ok || (await response.json()).transcriptionReady !== true) throw new Error();
      } catch {
        if (safe(turn)) phase(turn, 'error', 'Hosted transcription is unavailable. You can type your message.');
        else if (active === turn) end();
        return;
      } finally {
        root.clearTimeout(timeout);
        if (turn.readiness === readiness) turn.readiness = null;
      }
      if (!safe(turn)) {if(active===turn)end();return}
      if (turn.busy()) {
        phase(turn, 'error', 'Wait for the current chat request before speaking.');
        return;
      }
    }
    turn.voice.start(mode, root.navigator.language);
  }

  function mount({ key, host, owner, valid, openChat, busy }) {
    if (!host || !Object.hasOwn(fields, key)) return;
    const launch = document.createElement('button');
    launch.type = 'button';
    launch.className = 'voice-launch';
    launch.textContent = key==='presenter'?'Hosted dictation':'Voice conversation';
    launch.setAttribute('aria-label', launch.textContent);
    host.append(launch);
    launch.addEventListener('click', (event) => {
      if (!event.isTrusted || busy()) return;
      end();
      openChat();
      if (!valid() || busy()) return;
      const input = document.getElementById(fields[key]);
      const parent = key === 'presenter' ? document.getElementById('deckShow') : document.body;
      const scope = owner();
      if (!input?.form || !parent || !Array.isArray(scope) || !root.ChartformVoiceSession) return;

      const panel = document.createElement('section');
      panel.className = 'voice-turn';
      panel.setAttribute('aria-label', 'Voice conversation');
      const presenter = key === 'presenter';
      panel.innerHTML = `
        <header><strong>Voice conversation</strong><button type="button" data-end>× End</button></header>
        <label>Transcription <select data-mode>${presenter
          ? '<option value="">Choose hosted transcription</option>'
          : '<option value="local">On this device</option>'}<option value="cloud">Hosted transcription</option></select></label>
        <p>Hosted transcription sends up to 25 seconds of audio to OpenAI and may incur usage costs.</p>
        <p>${presenter
          ? 'Your transcript goes into the presenter draft for review.'
          : 'An empty composer sends each transcript to chat, which may share the authorized project and conversation with OpenAI and edit slides. Drafts stay open for review. On-device listening resumes after a spoken reply. Hosted recording requires Start each time. Choose End to stop.'}</p>
        <button type="button" data-go>Start speaking</button><p role="status"></p>`;
      parent.append(panel);
      const turn = {
        key, panel, input, owner, valid, busy, scope: [...scope], draft: input.value,
        go: panel.querySelector('[data-go]'), select: panel.querySelector('[data-mode]'),
        status: panel.querySelector('[role="status"]'), events: new AbortController()
      };
      turn.voice = root.ChartformVoiceSession.create({
        current: () => Boolean(safe(turn)),
        onState: (value, message) => onVoiceState(turn, value, message),
        onText: (text) => useTranscript(turn, text)
      });
      active = turn;
      const options = { signal: turn.events.signal };
      panel.querySelector('[data-end]').addEventListener('click', (click) => {
        if (click.isTrusted) {
          end();
          if (launch.isConnected) launch.focus({ preventScroll: true });
        }
      }, options);
      turn.go.addEventListener('click', (click) => {
        if (!click.isTrusted) return;
        if (panel.dataset.phase === 'listening') turn.voice.stop();
        else if (['idle', 'error'].includes(panel.dataset.phase)) start(turn, turn.select.value);
      }, options);
      input.addEventListener('input', (change) => {
        if (!turn.writing && (change.isTrusted || !turn.submitting && !turn.request)) end();
      }, options);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState !== 'visible') end();
      }, options);
      root.addEventListener('hashchange', end, options);
      root.addEventListener('pagehide', end, options);
      document.addEventListener('keydown', (event) => {
        if (!event.isTrusted) return;
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopImmediatePropagation();
          end();
          if (launch.isConnected) launch.focus({ preventScroll: true });
        } else if (event.key !== 'Tab' && !panel.contains(event.target) && !event.target.closest?.('.cfProjectConsent')) {
          end();
        }
      }, { ...options, capture: true });
      document.addEventListener('pointerdown', (event) => {
        if (event.isTrusted && !panel.contains(event.target) && !event.target.closest?.('.cfProjectConsent')) end();
      }, { ...options, capture: true });
      turn.watch = root.setInterval(() => {
        if (!safe(turn)) end();
      }, 100);
      phase(turn, 'idle', 'Ready to speak.');
      turn.go.focus({ preventScroll: true });
    });
    return launch;
  }

  root.ChartformVoiceConversation = { mount, bind, complete, end };
})(globalThis);
