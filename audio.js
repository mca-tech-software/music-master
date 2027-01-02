/* Polyphonic Web Audio Multi-Instrument Synthesizer (Piano, Guitar, Banjo, Hammered Dulcimer) (iPad Safari & MIDIWeb Browser Auto-Recovery + Master Volume + Warm Feedback Controls) */
(function (global) {
  'use strict';

  let ctx = null;
  let masterGain = null;
  let enabled = true;
  let masterVolume = 0.85;           // 0.0 .. 1.0 (works even when iPadOS locks hardware volume over USB-C)
  let feedbackEnabled = true;        // Separate toggle for right/wrong chimes & buzzes
  let autoMuteFeedbackOnMidi = true; // Auto-mute chimes/buzzes when USB-C MIDI keyboard is connected

  // Live Mic protection & clock-freeze auto-recovery state
  const activeMicSources = new Set();
  let micActiveFlag = false;
  let lastClockSampleTime = 0;
  let lastClockSampleWall = 0;
  let recoveryInFlight = false;

  function isMicActive() {
    if (micActiveFlag || activeMicSources.size > 0) return true;
    if (global.NotesTrainerModule && global.NotesTrainerModule.micActive) return true;
    if (global.VocalModule && global.VocalModule.micActive) return true;
    return false;
  }

  function setMicActive(val, sourceKey) {
    if (sourceKey) {
      if (val) activeMicSources.add(String(sourceKey));
      else activeMicSources.delete(String(sourceKey));
    } else {
      micActiveFlag = Boolean(val);
      if (!val) activeMicSources.clear();
    }
  }

  function createFreshContext() {
    const AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return null;
    if (ctx) {
      try { ctx.onstatechange = null; } catch (e) {}
      if (ctx.state !== 'closed') {
        try { ctx.close().catch(() => {}); } catch (e) {}
      }
    }
    try {
      ctx = new AC({ latencyHint: 'interactive' });
    } catch (e) {
      ctx = new AC();
    }
    masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(masterVolume, ctx.currentTime);
    masterGain.connect(ctx.destination);
    lastClockSampleTime = ctx.currentTime;
    lastClockSampleWall = performance.now();

    const boundCtx = ctx;
    try {
      boundCtx.onstatechange = () => {
        if (ctx !== boundCtx) return;
        if (boundCtx.state === 'closed' || boundCtx.state === 'interrupted') {
          if (!isMicActive()) {
            rebuildContext('statechange:' + boundCtx.state);
          }
        }
      };
    } catch (e) {}

    return ctx;
  }

  function rebuildContext(reason) {
    if (isMicActive()) return ctx;
    const fresh = createFreshContext();
    if (fresh && fresh.state !== 'running') {
      try { fresh.resume().catch(() => {}); } catch (e) {}
    }
    return fresh;
  }

  function isClockFrozen(c) {
    if (!c || c.state !== 'running') return false;
    const nowWall = performance.now();
    const curTime = c.currentTime;
    if (lastClockSampleWall > 0 && (nowWall - lastClockSampleWall) > 350) {
      const deltaAudio = curTime - lastClockSampleTime;
      lastClockSampleTime = curTime;
      lastClockSampleWall = nowWall;
      return deltaAudio < 0.001;
    }
    if (lastClockSampleWall === 0) {
      lastClockSampleTime = curTime;
      lastClockSampleWall = nowWall;
    }
    return false;
  }

  function ensureContext() {
    if (!ctx) {
      return createFreshContext();
    }
    if (ctx.state === 'closed') {
      return createFreshContext();
    }
    if (!isMicActive()) {
      if (ctx.state === 'interrupted' || isClockFrozen(ctx)) {
        return rebuildContext('ensure:' + ctx.state);
      }
    }
    return ctx;
  }

  function recoverIfStalled(reason) {
    if (isMicActive()) return false;
    if (!ctx) {
      createFreshContext();
      return true;
    }
    if (ctx.state === 'closed' || ctx.state === 'interrupted') {
      rebuildContext(reason || 'stalled');
      return true;
    }
    if (ctx.state === 'suspended') {
      try { ctx.resume().catch(() => {}); } catch (e) {}
    }
    if (recoveryInFlight) return false;
    recoveryInFlight = true;

    const probedCtx = ctx;
    const t0 = probedCtx.currentTime;
    setTimeout(() => {
      recoveryInFlight = false;
      if (isMicActive()) return;
      if (ctx !== probedCtx) return;
      const stalled = (
        probedCtx.state === 'closed' ||
        probedCtx.state === 'interrupted' ||
        (probedCtx.state === 'running' && (probedCtx.currentTime - t0) < 0.005)
      );
      if (stalled) {
        rebuildContext((reason || 'probe') + ':frozen');
      } else if (probedCtx.state === 'running') {
        lastClockSampleTime = probedCtx.currentTime;
        lastClockSampleWall = performance.now();
      }
    }, 180);
    return true;
  }

  function runWithHealthyContext(callback) {
    let c = ensureContext();
    if (!c) return;
    if (c.state === 'running') {
      lastClockSampleTime = c.currentTime;
      lastClockSampleWall = performance.now();
      try {
        callback(c);
      } catch (e) {
        if (!isMicActive()) {
          const fresh = rebuildContext('play-error');
          if (fresh) {
            fresh.resume().then(() => { try { callback(fresh); } catch (e2) {} }).catch(() => {});
          }
        }
      }
      return;
    }

    const attempted = c;
    let settled = false;
    const fallbackTimer = setTimeout(() => {
      if (settled || isMicActive()) return;
      settled = true;
      if (ctx === attempted && attempted.state !== 'running') {
        const fresh = rebuildContext('resume-timeout');
        if (fresh) {
          fresh.resume().then(() => { try { callback(fresh); } catch (e) {} }).catch(() => {});
        }
      }
    }, 260);

    attempted.resume().then(() => {
      if (settled) return;
      settled = true;
      clearTimeout(fallbackTimer);
      if (!enabled) return;
      if (attempted.state === 'running') {
        lastClockSampleTime = attempted.currentTime;
        lastClockSampleWall = performance.now();
        callback(attempted);
      } else if (!isMicActive()) {
        const fresh = rebuildContext('post-resume-not-running');
        if (fresh) {
          fresh.resume().then(() => { if (enabled) callback(fresh); }).catch(() => {});
        }
      }
    }).catch(() => {
      if (settled) return;
      settled = true;
      clearTimeout(fallbackTimer);
      if (!isMicActive()) {
        const fresh = rebuildContext('resume-rejected');
        if (fresh) {
          fresh.resume().then(() => { if (enabled) callback(fresh); }).catch(() => {});
        }
      }
    });
  }

  function getOutNode(c) {
    if ((!masterGain || masterGain.context !== c) && c) {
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

  let cachedNoiseBuf = null;
  let cachedNoiseCtx = null;

  function getNoiseBuffer(c) {
    if (cachedNoiseBuf && cachedNoiseCtx === c) return cachedNoiseBuf;
    const len = Math.max(256, Math.floor(c.sampleRate * 0.06));
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.28));
    }
    cachedNoiseBuf = buf;
    cachedNoiseCtx = c;
    return buf;
  }

  function addTransientBurst(c, startTime, destNode, filterFreq, qVal, gainAmt, burstSec) {
    try {
      const src = c.createBufferSource();
      src.buffer = getNoiseBuffer(c);
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(filterFreq, startTime);
      bp.Q.setValueAtTime(qVal, startTime);
      const g = c.createGain();
      g.gain.setValueAtTime(gainAmt, startTime);
      g.gain.exponentialRampToValueAtTime(0.0005, startTime + burstSec);
      src.connect(bp);
      bp.connect(g);
      g.connect(destNode);
      src.start(startTime);
      src.stop(startTime + burstSec + 0.01);
    } catch (e) {}
  }

  function resolveVoice(options) {
    if (options && options.voice) return options.voice;
    const inst = global.AppState && global.AppState.instrument;
    if (inst === 'guitar' || inst === 'banjo' || inst === 'dulcimer') return inst;
    return 'piano';
  }

  function playTone(c, midi, startTime, duration, volume, voice) {
    const freq = global.Theory.midiToFreq(midi);
    const out = getOutNode(c);
    const v = voice || 'piano';

    if (v === 'banjo') {
      // 5-String Open G Banjo: sharp metallic pick snap + drum-head resonator peak (~1.9 kHz) + tight dry decay
      const dur = Math.min(duration, 0.78);
      const env = c.createGain();
      env.gain.setValueAtTime(0.0001, startTime);
      env.gain.linearRampToValueAtTime(volume * 1.15, startTime + 0.004);
      env.gain.exponentialRampToValueAtTime(volume * 0.28, startTime + Math.min(0.14, dur * 0.25));
      env.gain.exponentialRampToValueAtTime(0.0007, startTime + dur);

      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(Math.min(7200, freq * 11), startTime);
      lp.frequency.exponentialRampToValueAtTime(Math.min(2200, Math.max(900, freq * 2.8)), startTime + dur * 0.65);

      const head = c.createBiquadFilter();
      head.type = 'peaking';
      head.frequency.setValueAtTime(1900, startTime);
      head.Q.setValueAtTime(2.3, startTime);
      head.gain.setValueAtTime(6.5, startTime);

      const osc1 = c.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.setValueAtTime(freq, startTime);
      const g1 = c.createGain();
      g1.gain.setValueAtTime(0.62, startTime);

      const osc2 = c.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(freq * 2, startTime);
      const g2 = c.createGain();
      g2.gain.setValueAtTime(0.32, startTime);

      const osc3 = c.createOscillator();
      osc3.type = 'sine';
      osc3.frequency.setValueAtTime(freq * 3, startTime);
      const g3 = c.createGain();
      g3.gain.setValueAtTime(0.18, startTime);

      osc1.connect(g1); g1.connect(lp);
      osc2.connect(g2); g2.connect(lp);
      osc3.connect(g3); g3.connect(lp);
      lp.connect(head);
      head.connect(env);
      env.connect(out);

      addTransientBurst(c, startTime, head, 3300, 1.8, volume * 0.55, 0.018);

      osc1.start(startTime); osc2.start(startTime); osc3.start(startTime);
      osc1.stop(startTime + dur + 0.04); osc2.stop(startTime + dur + 0.04); osc3.stop(startTime + dur + 0.04);
      return;
    }

    if (v === 'dulcimer') {
      // 16/15 Hammered Dulcimer: wooden mallet tink + dual detuned course strings (±4 cents) + metallic shimmer & longer ring
      const dur = Math.max(duration, 1.55);
      const env = c.createGain();
      env.gain.setValueAtTime(0.0001, startTime);
      env.gain.linearRampToValueAtTime(volume * 1.05, startTime + 0.005);
      env.gain.exponentialRampToValueAtTime(volume * 0.42, startTime + 0.24);
      env.gain.exponentialRampToValueAtTime(0.0007, startTime + dur);

      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(Math.min(7800, freq * 10), startTime);
      lp.frequency.exponentialRampToValueAtTime(Math.min(2600, Math.max(1100, freq * 3.2)), startTime + dur * 0.8);

      const oscA = c.createOscillator();
      oscA.type = 'triangle';
      oscA.frequency.setValueAtTime(freq, startTime);
      oscA.detune.setValueAtTime(-4.2, startTime);

      const oscB = c.createOscillator();
      oscB.type = 'triangle';
      oscB.frequency.setValueAtTime(freq, startTime);
      oscB.detune.setValueAtTime(4.2, startTime);
      const gCourse = c.createGain();
      gCourse.gain.setValueAtTime(0.55, startTime);

      const osc2 = c.createOscillator();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(freq * 2, startTime);
      osc2.detune.setValueAtTime(3.0, startTime);
      const g2 = c.createGain();
      g2.gain.setValueAtTime(0.28, startTime);

      const osc3 = c.createOscillator();
      osc3.type = 'sine';
      osc3.frequency.setValueAtTime(freq * 3.008, startTime);
      const g3 = c.createGain();
      g3.gain.setValueAtTime(0.14, startTime);

      oscA.connect(gCourse);
      oscB.connect(gCourse);
      gCourse.connect(lp);
      osc2.connect(g2); g2.connect(lp);
      osc3.connect(g3); g3.connect(lp);
      lp.connect(env);
      env.connect(out);

      addTransientBurst(c, startTime, env, 4300, 3.2, volume * 0.42, 0.014);

      oscA.start(startTime); oscB.start(startTime); osc2.start(startTime); osc3.start(startTime);
      oscA.stop(startTime + dur + 0.05); oscB.stop(startTime + dur + 0.05);
      osc2.stop(startTime + dur + 0.05); osc3.stop(startTime + dur + 0.05);
      return;
    }

    if (v === 'guitar') {
      // Acoustic Steel-String Guitar: crisp pick transient + bright-to-warm lowpass sweep + ~180 Hz wooden body resonance
      const dur = Math.max(duration, 1.15);
      const env = c.createGain();
      env.gain.setValueAtTime(0.0001, startTime);
      env.gain.linearRampToValueAtTime(volume * 1.08, startTime + 0.006);
      env.gain.exponentialRampToValueAtTime(volume * 0.36, startTime + Math.min(0.28, dur * 0.32));
      env.gain.exponentialRampToValueAtTime(0.0007, startTime + dur);

      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(Math.min(6200, freq * 9), startTime);
      lp.frequency.exponentialRampToValueAtTime(Math.min(1400, Math.max(650, freq * 2.1)), startTime + dur * 0.72);

      const body = c.createBiquadFilter();
      body.type = 'peaking';
      body.frequency.setValueAtTime(185, startTime);
      body.Q.setValueAtTime(1.4, startTime);
      body.gain.setValueAtTime(4.2, startTime);

      const osc1 = c.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.setValueAtTime(freq, startTime);
      const g1 = c.createGain();
      g1.gain.setValueAtTime(0.45, startTime);

      const osc2 = c.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(freq, startTime);
      const g2 = c.createGain();
      g2.gain.setValueAtTime(0.55, startTime);

      const osc3 = c.createOscillator();
      osc3.type = 'sine';
      osc3.frequency.setValueAtTime(freq * 2, startTime);
      const g3 = c.createGain();
      g3.gain.setValueAtTime(0.20, startTime);

      osc1.connect(g1); g1.connect(lp);
      osc2.connect(g2); g2.connect(lp);
      osc3.connect(g3); g3.connect(lp);
      lp.connect(body);
      body.connect(env);
      env.connect(out);

      addTransientBurst(c, startTime, body, 2500, 1.5, volume * 0.38, 0.016);

      osc1.start(startTime); osc2.start(startTime); osc3.start(startTime);
      osc1.stop(startTime + dur + 0.04); osc2.stop(startTime + dur + 0.04); osc3.stop(startTime + dur + 0.04);
      return;
    }

    // Default: Warm Piano (triangle + harmonics + gentle felt-hammer lowpass sweep)
    const env = c.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(volume, startTime + 0.012);
    env.gain.exponentialRampToValueAtTime(volume * 0.45, startTime + Math.min(0.35, duration * 0.4));
    env.gain.exponentialRampToValueAtTime(0.0008, startTime + duration);

    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(Math.min(5400, Math.max(1400, freq * 7)), startTime);
    lp.frequency.exponentialRampToValueAtTime(Math.min(2000, Math.max(750, freq * 2.4)), startTime + duration * 0.8);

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

    osc1.connect(lp);
    osc2.connect(g2);
    g2.connect(lp);
    osc3.connect(g3);
    g3.connect(lp);
    lp.connect(env);
    env.connect(out);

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
    const voice = resolveVoice(opts);
    const ordered = Array.from(new Set(midiNotes)).sort((a, b) => a - b);
    const vol = Math.min(0.26, 0.72 / Math.max(1, ordered.length));
    const now = c.currentTime + (opts.immediate ? 0.002 : 0.012);

    if (style === 'arp') {
      let arpStep = 0.075;
      if (voice === 'guitar' || voice === 'banjo') {
        const sp = (global.AppState && global.AppState.pickSpeed) || 'normal';
        if (sp === 'slow') arpStep = 0.165;
        else if (sp === 'practice') arpStep = 0.275;
      }
      const noteDur = Math.max(duration, ordered.length * arpStep + 0.55);
      ordered.forEach((m, i) => {
        playTone(c, m, now + i * arpStep, noteDur, vol, voice);
      });
    } else if (style === 'strum') {
      const strumGap = voice === 'banjo' ? 0.028 : 0.036;
      ordered.forEach((m, i) => {
        playTone(c, m, now + i * strumGap, duration, vol, voice);
      });
    } else if (style === 'pulse') {
      const hits = opts.beats || 4;
      const step = Math.max(0.22, duration / hits);
      for (let h = 0; h < hits; h++) {
        const hitVol = h === 0 ? vol : vol * 0.72;
        ordered.forEach(m => playTone(c, m, now + h * step, step * 0.92, hitVol, voice));
      }
    } else {
      ordered.forEach(m => playTone(c, m, now, duration, vol, voice));
    }
  }

  function playNotes(midiNotes, options) {
    if (!enabled || !midiNotes || !midiNotes.length) return;
    runWithHealthyContext((c) => {
      if (enabled) schedulePlay(c, midiNotes, options);
    });
  }

  function playClick(level) {
    if (!enabled) return;
    runWithHealthyContext((c) => {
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
    });
  }

  // Warm, low-passed marimba-style confirmation chime (headphone-safe, zero shrill overtones)
  function playChime() {
    if (!shouldPlayFeedback()) return;
    runWithHealthyContext((c) => {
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
    });
  }

  // Softened low-pass feedback buzz (headphone-safe)
  function playBuzz() {
    if (!shouldPlayFeedback()) return;
    runWithHealthyContext((c) => {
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
    });
  }

  // Auto-recover when returning from background in iPadOS PWA / MIDIWeb Browser
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && enabled) {
        recoverIfStalled('visibility');
      }
    });
  }

  // App-wide instant touch helper: fires on pointerdown with zero iPadOS finger-up delay
  // while preventing duplicate synthetic click firing and keeping keyboard accessibility.
  global.bindInstantTap = function (el, handler, options) {
    if (!el || typeof handler !== 'function') return;
    const stopProp = Boolean(options && options.stopPropagation);
    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (stopProp) e.stopPropagation();
      el._lastInstantTapAt = performance.now();
      handler(e);
    });
    el.addEventListener('click', (e) => {
      if (stopProp) e.stopPropagation();
      if (performance.now() - (el._lastInstantTapAt || 0) < 650) return;
      handler(e);
    });
  };

  global.PianoAudio = {
    getContext: ensureContext,
    unlock,
    recoverIfStalled,
    setMicActive,
    isMicActive,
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
