/* Polyphonic Web Audio Piano Synthesizer (iPad Safari Safe + Sound ON/OFF Toggle) */
(function (global) {
  'use strict';

  let ctx = null;
  let enabled = true;

  function ensureContext() {
    if (!ctx) {
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    return ctx;
  }

  function setEnabled(val) {
    enabled = Boolean(val);
    if (enabled) unlock();
  }

  function isEnabled() {
    return enabled;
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
      gain.connect(c.destination);
      osc.start(c.currentTime);
      osc.stop(c.currentTime + 0.02);
    } catch (e) {}
    return true;
  }

  function playTone(c, midi, startTime, duration, volume) {
    const freq = global.Theory.midiToFreq(midi);
    const master = c.createGain();
    master.gain.setValueAtTime(0.0001, startTime);
    master.gain.linearRampToValueAtTime(volume, startTime + 0.015);
    master.gain.exponentialRampToValueAtTime(volume * 0.45, startTime + Math.min(0.35, duration * 0.4));
    master.gain.exponentialRampToValueAtTime(0.0008, startTime + duration);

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

    osc1.connect(master);
    osc2.connect(g2);
    g2.connect(master);
    osc3.connect(g3);
    g3.connect(master);
    master.connect(c.destination);

    osc1.start(startTime);
    osc2.start(startTime);
    osc3.start(startTime);
    osc1.stop(startTime + duration + 0.04);
    osc2.stop(startTime + duration + 0.04);
    osc3.stop(startTime + duration + 0.04);
  }

  function schedulePlay(c, midiNotes, options) {
    const opts = options || {};
    const style = opts.style || 'block'; // block | arp | pulse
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


  function playClick(isAccent) {
    if (!enabled) return;
    const c = ensureContext();
    if (!c) return;
    const fire = () => {
      if (!enabled) return;
      const now = c.currentTime + 0.005;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(isAccent ? 1280 : 880, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(isAccent ? 0.24 : 0.14, now + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.055);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(now);
      osc.stop(now + 0.065);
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
    setEnabled,
    isEnabled,
    isReady: () => Boolean(ctx && ctx.state === 'running')
  };
})(window);
