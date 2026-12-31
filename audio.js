/* Polyphonic Web Audio Piano Synthesizer (iPad Safari Safe + Master Volume + Warm Feedback Controls) */
(function (global) {
  'use strict';

  let ctx = null;
  let masterGain = null;
  let enabled = true;
  let masterVolume = 0.85;           // 0.0 .. 1.0 (works even when iPadOS locks hardware volume over USB-C)
  let feedbackEnabled = true;        // Separate toggle for right/wrong chimes & buzzes
  let autoMuteFeedbackOnMidi = true; // Auto-mute chimes/buzzes when USB-C MIDI keyboard is connected

  function ensureContext() {
    if (!ctx) {
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(masterVolume, ctx.currentTime);
      masterGain.connect(ctx.destination);
    }
    return ctx;
  }

  function getOutNode(c) {
    if (!masterGain && c) {
      masterGain = c.createGain();
      masterGain.gain.setValueAtTime(masterVolume, c.currentTime);
      masterGain.connect(c.destination);
    }
    return masterGain || (c && c.destination);
  }

  function setEnabled(val) {
    enabled = Boolean(val);
    if (enabled) unlock();
  }

  function isEnabled() {
    return enabled;
  }

  function setMasterVolume(vol01) {
    const clamped = Math.max(0, Math.min(1, Number(vol01)));
    masterVolume = isNaN(clamped) ? 0.85 : clamped;
    if (ctx && masterGain) {
      try {
        masterGain.gain.setTargetAtTime(masterVolume, ctx.currentTime, 0.015);
      } catch (e) {
        masterGain.gain.setValueAtTime(masterVolume, ctx.currentTime);
      }
    }
  }

  function getMasterVolume() {
    return masterVolume;
  }

  function setFeedbackEnabled(val) {
    feedbackEnabled = Boolean(val);
  }

  function isFeedbackEnabled() {
    return feedbackEnabled;
  }

  function setAutoMuteFeedbackOnMidi(val) {
    autoMuteFeedbackOnMidi = Boolean(val);
  }

  function isAutoMuteFeedbackOnMidi() {
    return autoMuteFeedbackOnMidi;
  }

  function shouldPlayFeedback() {
    if (!enabled || !feedbackEnabled) return false;
    if (autoMuteFeedbackOnMidi && global.MidiInput && typeof global.MidiInput.isConnected === 'function' && global.MidiInput.isConnected()) {
      return false;
    }
    return true;
  }

  function unlock() {
    const c = ensureContext();
    if (!c) return false;
    if (c.state !== 'running') {
      c.resume().catch(() => {});
    }
    try {
      const osc = c.createOscillator();
      const gain = c.createGain();
      gain.gain.setValueAtTime(0.0001, c.currentTime);
      osc.connect(gain);
      gain.connect(getOutNode(c));
      osc.start(c.currentTime);
      osc.stop(c.currentTime + 0.02);
    } catch (e) {}
    return true;
  }

  function playTone(c, midi, startTime, duration, volume) {
    const freq = global.Theory.midiToFreq(midi);
    const env = c.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(volume, startTime + 0.015);
    env.gain.exponentialRampToValueAtTime(volume * 0.45, startTime + Math.min(0.35, duration * 0.4));
    env.gain.exponentialRampToValueAtTime(0.0008, startTime + duration);

    const osc1 = c.createOscillator();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, startTime);

    const osc2 = c.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2, startTime);
    const g2 = c.createGain();
    g2.gain.setValueAtTime(0.24, startTime);

    const osc3 = c.createOscillator();
    osc3.type = 'sine';
    osc3.frequency.setValueAtTime(freq * 3, startTime);
    const g3 = c.createGain();
    g3.gain.setValueAtTime(0.08, startTime);

    osc1.connect(env);
    osc2.connect(g2);
    g2.connect(env);
    osc3.connect(g3);
    g3.connect(env);
    env.connect(getOutNode(c));

    osc1.start(startTime);
    osc2.start(startTime);
    osc3.start(startTime);
    osc1.stop(startTime + duration + 0.04);
    osc2.stop(startTime + duration + 0.04);
    osc3.stop(startTime + duration + 0.04);
  }

  function schedulePlay(c, midiNotes, options) {
    const opts = options || {};
    const style = opts.style || 'block'; // block | arp | pulse | strum
    const duration = opts.duration || 1.3;
    const ordered = Array.from(new Set(midiNotes)).sort((a, b) => a - b);
    const vol = Math.min(0.26, 0.72 / Math.max(1, ordered.length));
    const now = c.currentTime + 0.015;

    if (style === 'arp') {
      ordered.forEach((m, i) => {
        playTone(c, m, now + i * 0.075, duration, vol);
      });
    } else if (style === 'strum') {
      ordered.forEach((m, i) => {
        playTone(c, m, now + i * 0.036, duration, vol);
      });
    } else if (style === 'pulse') {
      const hits = opts.beats || 4;
      const step = Math.max(0.22, duration / hits);
      for (let h = 0; h < hits; h++) {
        const hitVol = h === 0 ? vol : vol * 0.72;
        ordered.forEach(m => playTone(c, m, now + h * step, step * 0.92, hitVol));
      }
    } else {
      ordered.forEach(m => playTone(c, m, now, duration, vol));
    }
  }

  function playNotes(midiNotes, options) {
    if (!enabled) return;
    const c = ensureContext();
    if (!c || !midiNotes || !midiNotes.length) return;
    if (c.state !== 'running') {
      c.resume().then(() => {
        if (enabled) schedulePlay(c, midiNotes, options);
      }).catch(() => {});
    } else {
      schedulePlay(c, midiNotes, options);
    }
  }

  function playClick(level) {
    if (!enabled) return;
    const c = ensureContext();
    if (!c) return;
    const fire = () => {
      if (!enabled) return;
      const now = c.currentTime + 0.005;
      const osc = c.createOscillator();
      const gain = c.createGain();
      let freq = 880;
      let amp = 0.14;
      let dur = 0.055;
      osc.type = 'sine';
      if (level === true || level === 'accent') {
        freq = 1280; amp = 0.24; dur = 0.055;
      } else if (level === 'secondary') {
        freq = 1040; amp = 0.18; dur = 0.050;
      } else if (level === 'sub') {
        osc.type = 'triangle';
        freq = 1640; amp = 0.075; dur = 0.030;
      }
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(amp, now + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0005, now + dur);
      osc.connect(gain);
      gain.connect(getOutNode(c));
      osc.start(now);
      osc.stop(now + dur + 0.01);
    };
    if (c.state !== 'running') {
      c.resume().then(fire).catch(() => {});
    } else {
      fire();
    }
  }

  // Warm, low-passed marimba-style confirmation chime (headphone-safe, zero shrill overtones)
  function playChime() {
    if (!shouldPlayFeedback()) return;
    const c = ensureContext();
    if (!c) return;
    const fire = () => {
      if (!shouldPlayFeedback()) return;
      const now = c.currentTime + 0.005;
      const filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1350, now);
      filter.connect(getOutNode(c));

      const notes = [523.25, 783.99]; // Warm C5 -> G5 soft wooden bell
      notes.forEach((freq, idx) => {
        const t = now + idx * 0.068;
        const osc = c.createOscillator();
        const gain = c.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);

        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.14, t + 0.014);
        gain.gain.exponentialRampToValueAtTime(0.0006, t + 0.26);

        osc.connect(gain);
        gain.connect(filter);
        osc.start(t);
        osc.stop(t + 0.29);
      });
    };
    if (c.state !== 'running') {
      c.resume().then(fire).catch(() => {});
    } else {
      fire();
    }
  }

  // Softened low-pass feedback buzz (headphone-safe)
  function playBuzz() {
    if (!shouldPlayFeedback()) return;
    const c = ensureContext();
    if (!c) return;
    const fire = () => {
      if (!shouldPlayFeedback()) return;
      const now = c.currentTime + 0.005;
      const filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(520, now);

      const gain = c.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.15, now + 0.014);
      gain.gain.setValueAtTime(0.13, now + 0.14);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.24);

      const osc1 = c.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.setValueAtTime(142, now);

      const osc2 = c.createOscillator();
      osc2.type = 'sawtooth';
      osc2.frequency.setValueAtTime(151, now);

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      gain.connect(getOutNode(c));

      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + 0.27);
      osc2.stop(now + 0.27);
    };
    if (c.state !== 'running') {
      c.resume().then(fire).catch(() => {});
    } else {
      fire();
    }
  }

  global.PianoAudio = {
    getContext: ensureContext,
    unlock,
    playNotes,
    playClick,
    playChime,
    playBuzz,
    setEnabled,
    isEnabled,
    setMasterVolume,
    getMasterVolume,
    setFeedbackEnabled,
    isFeedbackEnabled,
    setAutoMuteFeedbackOnMidi,
    isAutoMuteFeedbackOnMidi,
    isReady: () => Boolean(ctx && ctx.state === 'running')
  };
})(window);
