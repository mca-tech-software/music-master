/* Mode 4: Rhythm Coach — Free-Play Timing Monitor & Guided Rhythm Exercises (USB-C MIDI + Touch Pads) */
(function (global) {
  'use strict';

  // Built-in Exercise Library (beat positions are 0-indexed within the multi-bar loop)
  // For Two-Hand Split mode: lh = left hand (< C4), rh = right hand (>= C4).
  // For Any-Key mode: uses `any` (or merges rh/lh).
  const EXERCISES = [
    {
      id: 'found-quarters',
      pack: 'Foundations',
      name: 'Quarter-Note Pulse (4/4)',
      desc: 'Steady quarter notes on beats 1, 2, 3, 4. Lock right into the center of the click.',
      beatsPerBar: 4,
      bars: 2,
      feel: 'straight',
      gapBars: [],
      any: [0, 1, 2, 3, 4, 5, 6, 7],
      lh:  [0, 2, 4, 6],
      rh:  [0, 1, 2, 3, 4, 5, 6, 7]
    },
    {
      id: 'found-eighths',
      pack: 'Foundations',
      name: '8th-Note Subdivisions (4/4)',
      desc: 'Even straight 8th notes (1 & 2 & 3 & 4 &). Keep the "&" hits steady without rushing.',
      beatsPerBar: 4,
      bars: 1,
      feel: 'straight',
      gapBars: [],
      any: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5],
      lh:  [0, 1, 2, 3],
      rh:  [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5]
    },
    {
      id: 'found-rests',
      pack: 'Foundations',
      name: 'Rests & Clean Space (4/4)',
      desc: 'Leave clean silence on beats 3 (bar 1) and beat 1 (bar 2). Playing on a rest counts off-beat.',
      beatsPerBar: 4,
      bars: 2,
      feel: 'straight',
      gapBars: [],
      any: [0, 1, 3, 3.5, 5, 6, 7],
      lh:  [0, 3, 5, 7],
      rh:  [0, 1, 3.5, 5, 6]
    },
    {
      id: 'jazz-charleston',
      pack: 'Smooth Jazz',
      name: 'Charleston Comping (Swing)',
      desc: 'Classic jazz comping on beat 1 and the "&" of 2 with swing feel.',
      beatsPerBar: 4,
      bars: 2,
      feel: 'swing',
      gapBars: [],
      any: [0, 1.5, 4, 5.5],
      lh:  [0, 2, 4, 6],
      rh:  [0, 1.5, 4, 5.5]
    },
    {
      id: 'jazz-anticipation',
      pack: 'Smooth Jazz',
      name: 'Beat-1 Anticipation (& of 4)',
      desc: 'Push into bar 2 early on the "&" of beat 4, then hold across beat 1 — essential smooth jazz phrasing.',
      beatsPerBar: 4,
      bars: 2,
      feel: 'swing',
      gapBars: [],
      any: [0, 1.5, 3.5, 5.5, 7],
      lh:  [0, 2, 3.5, 6],
      rh:  [0, 1.5, 3.5, 5.5, 7]
    },
    {
      id: 'jazz-swing-comp',
      pack: 'Smooth Jazz',
      name: 'Two-Hand Swing Comping',
      desc: 'LH walks steady quarter notes while RH comps syncopated jazz hits on the upbeats.',
      beatsPerBar: 4,
      bars: 2,
      feel: 'swing',
      gapBars: [],
      any: [0, 1.5, 2.5, 4, 5.5, 7.5],
      lh:  [0, 1, 2, 3, 4, 5, 6, 7],
      rh:  [0.5, 2, 3.5, 5.5, 7]
    },
    {
      id: 'jazz-bossa',
      pack: 'Smooth Jazz',
      name: 'Bossa Nova Comping (Straight)',
      desc: 'Straight 8th-note Brazilian groove: LH bass pulse on 1, 2&, 3, 4& with RH bossa clave comping.',
      beatsPerBar: 4,
      bars: 2,
      feel: 'straight',
      gapBars: [],
      any: [0, 1.5, 3, 4.5, 6],
      lh:  [0, 1.5, 2, 3.5, 4, 5.5, 6, 7.5],
      rh:  [0, 1.5, 3, 4.5, 6]
    },
    {
      id: 'clock-gap',
      pack: 'Internal Clock',
      name: 'Gap-Click (2 Bars On, 1 Bar Silent)',
      desc: 'Metronome clicks for bars 1–2, then goes silent on bar 3 while you hold steady time.',
      beatsPerBar: 4,
      bars: 3,
      feel: 'straight',
      gapBars: [2], // 0-indexed bar 2 (Bar 3) is silent!
      any: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
      lh:  [0, 2, 4, 6, 8, 10],
      rh:  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
    }
  ];

  // Convert a logical beat position (where .5 is off-beat 8th) into actual time-beat position applying Swing feel
  function applyFeel(logicalBeat, feel) {
    if (feel !== 'swing') return logicalBeat;
    const whole = Math.floor(logicalBeat);
    const frac = logicalBeat - whole;
    if (Math.abs(frac - 0.5) < 0.02) {
      return whole + (2 / 3); // 2:1 jazz triplet swing
    }
    return logicalBeat;
  }

  // Generate subdivision grid offsets inside 1 beat
  function getGridOffsets(subdiv, feel) {
    if (subdiv === 'quarter') return [0];
    if (subdiv === 'eighth') return feel === 'swing' ? [0, 2 / 3] : [0, 0.5];
    if (subdiv === 'triplet') return [0, 1 / 3, 2 / 3];
    if (subdiv === 'sixteenth') return [0, 0.25, 0.5, 0.75];
    return [0];
  }

  const RhythmModule = {
    mode: 'free',             // 'free' | 'exercise'
    running: false,
    paused: false,
    countingIn: false,

    // User-configurable parameters
    bpm: 72,                  // 20..200
    timeSig: '4/4',           // '4/4' | '3/4' | '6/8'
    subdiv: 'eighth',         // 'quarter' | 'eighth' | 'triplet' | 'sixteenth'
    feel: 'straight',         // 'straight' | 'swing'
    clickSound: true,         // true = audible click, false = silent visual-only
    toleranceMs: 35,          // 15..200ms custom on-beat window
    offsetMs: 0,              // -100..+100ms audio/speaker calibration

    // Exercise settings
    exerciseId: 'jazz-charleston',
    handMode: 'any',          // 'any' | 'split' (LH < C4, RH >= C4)

    // Clock / Playback state
    originTime: 0,            // performance.now() corresponding to beat 0 of current cycle
    countInStart: 0,
    countInBeats: 4,
    lastClickBeatIdx: -1,
    rafId: null,
    pausedBarIndex: 0,
    cycleIndex: 0,

    // Tap tempo timestamps
    tapTimes: [],

    // Chord-roll grouping (45ms per hand channel)
    lastHitAt: { any: 0, lh: 0, rh: 0 },

    // Live gauge & history
    lastDeltaMs: null,        // negative = early, positive = late
    lastGrade: null,          // 'ok' | 'warn' | 'err'
    freeHistory: [],          // [{ barBeat, deltaMs, grade, time }]
    exerciseTargets: [],      // [{ id, hand, logicalBeat, actualBeat, status: 'pending'|'ok'|'warn'|'miss', deltaMs }]
    exerciseWrongHits: [],    // [{ actualBeat, hand }]

    // Session Stats
    stats: {
      onBeat: 0,
      earlyLate: 0,
      offBeat: 0,
      missed: 0,
      streak: 0,
      bestStreak: 0,
      deltas: []              // recent ms offsets for average tendency
    },

    init() {
      // Load saved preferences from AppState if available
      if (global.AppState) {
        if (typeof global.AppState.rhythmBpm === 'number') {
          this.bpm = Math.max(20, Math.min(200, Math.round(global.AppState.rhythmBpm)));
        }
        if (typeof global.AppState.rhythmToleranceMs === 'number') {
          this.toleranceMs = Math.max(15, Math.min(200, Math.round(global.AppState.rhythmToleranceMs)));
        }
        if (typeof global.AppState.rhythmOffsetMs === 'number') {
          this.offsetMs = Math.max(-100, Math.min(100, Math.round(global.AppState.rhythmOffsetMs)));
        }
      }

      this.populateExercises();
      this.bindControls();
      if (global.MidiInput) {
        global.MidiInput.subscribe((evt) => this.handleMidiEvent(evt));
      }
      this.syncControlsUI();
      this.buildExerciseTargets();
      this.renderBeatDots(-1);
      this.renderGauge();
      this.renderVisualStrip(0);
      this.updateStatsUI();
    },

    getActiveExercise() {
      return EXERCISES.find(e => e.id === this.exerciseId) || EXERCISES[0];
    },

    getBeatsPerBar() {
      if (this.mode === 'exercise') {
        return this.getActiveExercise().beatsPerBar;
      }
      if (this.timeSig === '3/4') return 3;
      if (this.timeSig === '6/8') return 6;
      return 4;
    },

    getActiveFeel() {
      if (this.mode === 'exercise') {
        return this.getActiveExercise().feel;
      }
      return this.feel;
    },

    getBeatMs() {
      return 60000 / Math.max(20, Math.min(200, this.bpm));
    },

    populateExercises() {
      const sel = document.getElementById('rh-exercise-select');
      if (!sel) return;
      sel.innerHTML = '';
      const packs = ['Foundations', 'Smooth Jazz', 'Internal Clock'];
      packs.forEach(pack => {
        const grp = document.createElement('optgroup');
        grp.label = pack;
        EXERCISES.filter(e => e.pack === pack).forEach(ex => {
          const opt = document.createElement('option');
          opt.value = ex.id;
          opt.textContent = ex.name;
          grp.appendChild(opt);
        });
        sel.appendChild(grp);
      });
      sel.value = this.exerciseId;
    },

    bindControls() {
      // Mode Switcher
      document.getElementById('rh-mode-free').addEventListener('click', () => this.setMode('free'));
      document.getElementById('rh-mode-exercise').addEventListener('click', () => this.setMode('exercise'));

      // Start / Stop & Pause / Resume
      document.getElementById('rh-start-stop').addEventListener('click', () => {
        if (this.running) this.stop();
        else this.start();
      });

      document.getElementById('rh-pause-resume').addEventListener('click', () => {
        if (!this.running) return;
        if (this.paused) this.resume();
        else this.pause();
      });

      document.getElementById('rh-reset-stats').addEventListener('click', () => this.resetStats());

      // BPM Controls (20..200)
      const setBpm = (val) => {
        const next = Math.max(20, Math.min(200, Math.round(Number(val) || 72)));
        this.bpm = next;
        if (global.AppState) {
          global.AppState.rhythmBpm = next;
          global.AppState.save();
        }
        this.syncControlsUI();
        if (this.running && !this.paused) {
          // Restart cleanly from bar start at new tempo without penalizing
          this._restartClockFromBar(0, this.mode === 'exercise');
        }
      };

      document.getElementById('rh-bpm-m5').addEventListener('click', () => setBpm(this.bpm - 5));
      document.getElementById('rh-bpm-m1').addEventListener('click', () => setBpm(this.bpm - 1));
      document.getElementById('rh-bpm-p1').addEventListener('click', () => setBpm(this.bpm + 1));
      document.getElementById('rh-bpm-p5').addEventListener('click', () => setBpm(this.bpm + 5));
      document.getElementById('rh-bpm-slider').addEventListener('input', (e) => setBpm(e.target.value));
      document.getElementById('rh-bpm-num').addEventListener('change', (e) => setBpm(e.target.value));

      // Tap Tempo
      document.getElementById('rh-tap-tempo').addEventListener('click', () => {
        const now = performance.now();
        if (this.tapTimes.length && (now - this.tapTimes[this.tapTimes.length - 1]) > 3200) {
          this.tapTimes = [];
        }
        this.tapTimes.push(now);
        if (this.tapTimes.length > 5) this.tapTimes.shift();
        if (this.tapTimes.length >= 2) {
          let sum = 0;
          for (let i = 1; i < this.tapTimes.length; i++) sum += (this.tapTimes[i] - this.tapTimes[i - 1]);
          const avgMs = sum / (this.tapTimes.length - 1);
          if (avgMs > 250 && avgMs < 3100) {
            setBpm(Math.round(60000 / avgMs));
          }
        }
      });

      // Free-Play Grid Controls
      document.getElementById('rh-timesig').addEventListener('change', (e) => {
        this.timeSig = e.target.value;
        this.freeHistory = [];
        this.renderBeatDots(-1);
        this.renderVisualStrip(0);
      });
      document.getElementById('rh-subdiv').addEventListener('change', (e) => {
        this.subdiv = e.target.value;
        this.renderVisualStrip(0);
      });
      document.getElementById('rh-feel').addEventListener('click', () => {
        this.feel = this.feel === 'swing' ? 'straight' : 'swing';
        this.syncControlsUI();
        this.renderVisualStrip(0);
      });
      document.getElementById('rh-click-toggle').addEventListener('click', () => {
        this.clickSound = !this.clickSound;
        this.syncControlsUI();
      });

      // Exercise Controls
      document.getElementById('rh-exercise-select').addEventListener('change', (e) => {
        this.exerciseId = e.target.value;
        this.syncControlsUI();
        this.buildExerciseTargets();
        this.renderBeatDots(-1);
        this.renderVisualStrip(0);
        if (this.running) {
          this.paused = false;
          this._restartClockFromBar(0, true);
          this.syncControlsUI();
        }
      });

      document.getElementById('rh-hand-any').addEventListener('click', () => this.setHandMode('any'));
      document.getElementById('rh-hand-split').addEventListener('click', () => this.setHandMode('split'));

      // Custom Timing Tolerance (Presets + Custom ms input 15..200)
      const setTolerance = (ms) => {
        const clamped = Math.max(15, Math.min(200, Math.round(Number(ms) || 35)));
        this.toleranceMs = clamped;
        if (global.AppState) {
          global.AppState.rhythmToleranceMs = clamped;
          global.AppState.save();
        }
        this.syncControlsUI();
        this.renderGauge();
      };
      document.querySelectorAll('[data-rh-tol]').forEach(btn => {
        btn.addEventListener('click', () => setTolerance(btn.getAttribute('data-rh-tol')));
      });
      document.getElementById('rh-tol-custom').addEventListener('change', (e) => setTolerance(e.target.value));
      document.getElementById('rh-tol-custom').addEventListener('input', (e) => {
        const v = Number(e.target.value);
        if (v >= 15 && v <= 200) setTolerance(v);
      });

      // Audio Offset Calibration (-100..+100ms)
      const setOffset = (ms) => {
        const clamped = Math.max(-100, Math.min(100, Math.round(Number(ms) || 0)));
        this.offsetMs = clamped;
        if (global.AppState) {
          global.AppState.rhythmOffsetMs = clamped;
          global.AppState.save();
        }
        this.syncControlsUI();
      };
      document.getElementById('rh-offset-slider').addEventListener('input', (e) => setOffset(e.target.value));
      document.getElementById('rh-offset-reset').addEventListener('click', () => setOffset(0));

      // On-Screen Touch Pads (pointerdown for zero-latency tap on iPad Pro)
      const bindPad = (id, hand) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          el.classList.add('pad-pressed');
          setTimeout(() => el.classList.remove('pad-pressed'), 120);
          global.PianoAudio.unlock();
          this.registerHit(performance.now(), hand, 'pad');
        });
      };
      bindPad('rh-pad-any', 'any');
      bindPad('rh-pad-lh', 'lh');
      bindPad('rh-pad-rh', 'rh');

      // Desktop keyboard shortcuts (Space = Any, F = LH, J = RH) when Rhythm tab is active
      document.addEventListener('keydown', (e) => {
        if (e.repeat) return;
        if (!global.MidiInput || !global.MidiInput.isTabActive('tab-rhythm')) return;
        const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
        if (tag === 'input' || tag === 'select' || tag === 'textarea') return;
        if (e.code === 'Space') {
          e.preventDefault();
          this.registerHit(performance.now(), 'any', 'key');
        } else if (e.key === 'f' || e.key === 'F') {
          this.registerHit(performance.now(), 'lh', 'key');
        } else if (e.key === 'j' || e.key === 'J') {
          this.registerHit(performance.now(), 'rh', 'key');
        }
      });

      const midiBtn = document.getElementById('rh-midi-btn');
      if (midiBtn && global.MidiInput) {
        midiBtn.addEventListener('click', () => global.MidiInput.toggle());
      }
    },

    setMode(nextMode) {
      const m = nextMode === 'exercise' ? 'exercise' : 'free';
      if (this.mode === m) return;
      this.stop();
      this.mode = m;
      this.lastDeltaMs = null;
      this.lastGrade = null;
      this.buildExerciseTargets();
      this.syncControlsUI();
      this.renderBeatDots(-1);
      this.renderGauge();
      this.renderVisualStrip(0);
    },

    setHandMode(nextHand) {
      this.handMode = nextHand === 'split' ? 'split' : 'any';
      this.buildExerciseTargets();
      this.syncControlsUI();
      this.renderVisualStrip(0);
      if (this.running && !this.paused) {
        this._restartClockFromBar(0, true);
      }
    },

    syncControlsUI() {
      const isEx = this.mode === 'exercise';
      document.getElementById('rh-mode-free').classList.toggle('active-pill', !isEx);
      document.getElementById('rh-mode-exercise').classList.toggle('active-pill', isEx);

      document.getElementById('rh-free-controls').style.display = isEx ? 'none' : 'flex';
      document.getElementById('rh-exercise-controls').style.display = isEx ? 'flex' : 'none';

      // Tap Pads visibility
      const showSplitPads = isEx && this.handMode === 'split';
      document.getElementById('rh-pad-any').style.display = showSplitPads ? 'none' : 'flex';
      document.getElementById('rh-pad-split-wrap').style.display = showSplitPads ? 'grid' : 'none';

      // BPM UI
      document.getElementById('rh-bpm-slider').value = String(this.bpm);
      document.getElementById('rh-bpm-num').value = String(this.bpm);

      // Feel & Click UI
      const feelBtn = document.getElementById('rh-feel');
      if (feelBtn) {
        feelBtn.classList.toggle('active-pill', this.feel === 'swing');
        feelBtn.textContent = this.feel === 'swing' ? 'Feel: Swing (Jazz)' : 'Feel: Straight';
      }
      const clickBtn = document.getElementById('rh-click-toggle');
      if (clickBtn) {
        clickBtn.classList.toggle('active-pill', !this.clickSound);
        clickBtn.textContent = this.clickSound ? '🔊 Click: ON' : '🔇 Click: Silent (Visual)';
      }

      // Exercise Hand Mode & Description
      document.getElementById('rh-hand-any').classList.toggle('active-pill', this.handMode === 'any');
      document.getElementById('rh-hand-split').classList.toggle('active-pill', this.handMode === 'split');
      const descEl = document.getElementById('rh-exercise-desc');
      if (descEl) {
        if (isEx) {
          const ex = this.getActiveExercise();
          descEl.style.display = '';
          descEl.textContent = `${ex.desc} (${ex.feel === 'swing' ? 'Swing feel' : 'Straight feel'} · ${ex.bars} bar${ex.bars > 1 ? 's' : ''})`;
        } else {
          descEl.style.display = 'none';
        }
      }

      // Tolerance Presets & Custom Input
      document.getElementById('rh-tol-custom').value = String(this.toleranceMs);
      document.querySelectorAll('[data-rh-tol]').forEach(btn => {
        const v = Number(btn.getAttribute('data-rh-tol'));
        btn.classList.toggle('active-pill', v === this.toleranceMs);
      });

      // Audio Offset UI
      document.getElementById('rh-offset-slider').value = String(this.offsetMs);
      const offSign = this.offsetMs > 0 ? '+' : '';
      document.getElementById('rh-offset-val').textContent = `${offSign}${this.offsetMs}ms`;

      // Start / Stop & Pause / Resume Buttons
      const startBtn = document.getElementById('rh-start-stop');
      const pauseBtn = document.getElementById('rh-pause-resume');
      if (this.running) {
        startBtn.textContent = '■ Stop';
        startBtn.classList.remove('btn-green');
        startBtn.classList.add('btn-danger');
        pauseBtn.style.display = '';
        if (this.paused) {
          pauseBtn.textContent = '▶ Resume (Count-In)';
          pauseBtn.classList.remove('btn-amber');
          pauseBtn.classList.add('btn-green');
        } else {
          pauseBtn.textContent = '⏸ Pause';
          pauseBtn.classList.add('btn-amber');
          pauseBtn.classList.remove('btn-green');
        }
      } else {
        startBtn.textContent = isEx ? '▶ Start Exercise' : '▶ Start Metronome';
        startBtn.classList.remove('btn-danger');
        startBtn.classList.add('btn-green');
        pauseBtn.style.display = 'none';
      }

      // Sync MIDI indicator button inside Rhythm tab
      const midiBtn = document.getElementById('rh-midi-btn');
      if (midiBtn && global.MidiInput) {
        const conn = global.MidiInput.isConnected();
        const names = global.MidiInput.getDeviceNames();
        midiBtn.textContent = conn
          ? (names.length ? `🎹 MIDI: ${names[0].slice(0, 14)}` : '🎹 MIDI: Waiting...')
          : '🎹 MIDI: OFF';
        midiBtn.classList.toggle('btn-green', conn);
      }
    },

    buildExerciseTargets() {
      const ex = this.getActiveExercise();
      const targets = [];
      let idSeq = 1;
      if (this.handMode === 'split') {
        ex.lh.forEach(lb => {
          targets.push({ id: idSeq++, hand: 'lh', logicalBeat: lb, actualBeat: applyFeel(lb, ex.feel), status: 'pending', deltaMs: null });
        });
        ex.rh.forEach(lb => {
          targets.push({ id: idSeq++, hand: 'rh', logicalBeat: lb, actualBeat: applyFeel(lb, ex.feel), status: 'pending', deltaMs: null });
        });
      } else {
        ex.any.forEach(lb => {
          targets.push({ id: idSeq++, hand: 'any', logicalBeat: lb, actualBeat: applyFeel(lb, ex.feel), status: 'pending', deltaMs: null });
        });
      }
      this.exerciseTargets = targets;
      this.exerciseWrongHits = [];
    },

    _resetTargetsFromBar(barIndex) {
      const bpb = this.getBeatsPerBar();
      const minBeat = barIndex * bpb;
      this.exerciseTargets.forEach(t => {
        if (t.logicalBeat >= minBeat - 0.001) {
          t.status = 'pending';
          t.deltaMs = null;
        }
      });
      this.exerciseWrongHits = this.exerciseWrongHits.filter(w => w.actualBeat < minBeat);
    },

    _restartClockFromBar(startBarIdx, withCountIn) {
      if (this.rafId) cancelAnimationFrame(this.rafId);
      const bpb = this.getBeatsPerBar();
      const beatMs = this.getBeatMs();
      const now = performance.now();

      this.cycleIndex = 0;
      this.lastClickBeatIdx = -1;

      if (withCountIn) {
        this.countingIn = true;
        this.countInBeats = bpb;
        this.countInStart = now;
        // Origin of bar 0 is shifted so that when count-in finishes, playhead is at startBarIdx * bpb
        this.originTime = now + (bpb * beatMs) - (startBarIdx * bpb * beatMs);
        this.setBanner(`Count-in (${bpb} beats) — get ready on bar ${startBarIdx + 1}...`, 'warn');
      } else {
        this.countingIn = false;
        this.originTime = now - (startBarIdx * bpb * beatMs);
        this.setBanner('Listening — play along with the beat on your MIDI keyboard or tap pad!', '');
      }

      this._loop();
    },

    start() {
      global.PianoAudio.unlock();
      this.running = true;
      this.paused = false;
      this.pausedBarIndex = 0;
      this.freeHistory = [];
      this.lastDeltaMs = null;
      this.lastGrade = null;
      this.buildExerciseTargets();
      this.syncControlsUI();
      this._restartClockFromBar(0, this.mode === 'exercise');
    },

    pause() {
      if (!this.running || this.paused) return;
      this.paused = true;
      if (this.rafId) cancelAnimationFrame(this.rafId);
      this.rafId = null;

      // Remember which measure we were in so Resume restarts cleanly from that measure with ZERO penalty
      const bpb = this.getBeatsPerBar();
      if (this.countingIn) {
        // Keep current pausedBarIndex
      } else {
        const elapsedBeats = Math.max(0, (performance.now() - this.originTime) / this.getBeatMs());
        if (this.mode === 'exercise') {
          const ex = this.getActiveExercise();
          const totalBeats = ex.bars * bpb;
          const beatInCycle = elapsedBeats % totalBeats;
          this.pausedBarIndex = Math.floor(beatInCycle / bpb);
        } else {
          this.pausedBarIndex = 0;
        }
      }

      this.syncControlsUI();
      this.setBanner(
        this.mode === 'exercise'
          ? `⏸ Paused at Bar ${this.pausedBarIndex + 1} (no penalty) — rest and tap ▶ Resume when ready.`
          : '⏸ Paused — tap ▶ Resume when ready.',
        'warn'
      );
    },

    resume() {
      if (!this.running || !this.paused) return;
      global.PianoAudio.unlock();
      this.paused = false;
      if (this.mode === 'exercise') {
        this._resetTargetsFromBar(this.pausedBarIndex);
      }
      this.syncControlsUI();
      this._restartClockFromBar(this.mode === 'exercise' ? this.pausedBarIndex : 0, this.mode === 'exercise');
    },

    stop() {
      this.running = false;
      this.paused = false;
      this.countingIn = false;
      if (this.rafId) cancelAnimationFrame(this.rafId);
      this.rafId = null;
      this.syncControlsUI();
      this.renderBeatDots(-1);
      this.setBanner(
        this.mode === 'exercise'
          ? 'Stopped. Choose an exercise and tap ▶ Start Exercise.'
          : 'Stopped. Set your BPM and tap ▶ Start Metronome.',
        ''
      );
    },

    resetStats() {
      this.stats = { onBeat: 0, earlyLate: 0, offBeat: 0, missed: 0, streak: 0, bestStreak: 0, deltas: [] };
      this.freeHistory = [];
      this.lastDeltaMs = null;
      this.lastGrade = null;
      this.updateStatsUI();
      this.renderGauge();
      this.renderVisualStrip(0);
    },

    setBanner(msg, cls) {
      const el = document.getElementById('rh-feedback');
      if (!el) return;
      el.textContent = msg;
      el.className = 'feedback-banner' + (cls ? ' ' + cls : '');
    },

    _loop() {
      if (!this.running || this.paused) return;
      const now = performance.now();
      const beatMs = this.getBeatMs();
      const bpb = this.getBeatsPerBar();

      // Handle 1-bar count-in
      if (this.countingIn) {
        const ciElapsed = (now - this.countInStart) / beatMs;
        const ciBeat = Math.floor(ciElapsed);
        if (ciBeat >= this.countInBeats) {
          this.countingIn = false;
          this.lastClickBeatIdx = -1;
          this.setBanner('Go! Follow the moving playhead.', 'ok');
        } else {
          if (ciBeat !== this.lastClickBeatIdx) {
            this.lastClickBeatIdx = ciBeat;
            if (this.clickSound) global.PianoAudio.playClick(ciBeat === 0);
            this.renderBeatDots(ciBeat, true);
            this.setBanner(`Count-in: ${ciBeat + 1} of ${this.countInBeats}...`, 'warn');
          }
          this.renderVisualStrip(this.pausedBarIndex * bpb);
          this.rafId = requestAnimationFrame(() => this._loop());
          return;
        }
      }

      const elapsedBeats = Math.max(0, (now - this.originTime) / beatMs);

      if (this.mode === 'free') {
        const totalBeatIdx = Math.floor(elapsedBeats);
        const beatInBar = totalBeatIdx % bpb;
        if (totalBeatIdx !== this.lastClickBeatIdx) {
          this.lastClickBeatIdx = totalBeatIdx;
          if (this.clickSound) global.PianoAudio.playClick(beatInBar === 0);
          this.renderBeatDots(beatInBar, false);
        }
        const bar2Pos = elapsedBeats % (bpb * 2);
        // Prune history older than 2 bars
        const twoBarMs = bpb * 2 * beatMs;
        this.freeHistory = this.freeHistory.filter(h => (now - h.time) <= twoBarMs);
        this.renderVisualStrip(bar2Pos);
      } else {
        // Guided Exercise Mode
        const ex = this.getActiveExercise();
        const totalBeats = ex.bars * bpb;
        const newCycle = Math.floor(elapsedBeats / totalBeats);
        if (newCycle > this.cycleIndex) {
          // Finalize any leftover pending notes at end of previous cycle before resetting
          this._checkMissedNotes(totalBeats + 10);
          this.cycleIndex = newCycle;
          this.buildExerciseTargets();
        }

        const beatInCycle = elapsedBeats % totalBeats;
        const currentBar = Math.floor(beatInCycle / bpb);
        const totalBeatIdx = Math.floor(elapsedBeats);
        const beatInBar = totalBeatIdx % bpb;

        if (totalBeatIdx !== this.lastClickBeatIdx) {
          this.lastClickBeatIdx = totalBeatIdx;
          const isGapBar = ex.gapBars && ex.gapBars.includes(currentBar);
          if (this.clickSound && !isGapBar) {
            global.PianoAudio.playClick(beatInBar === 0);
          }
          this.renderBeatDots(beatInBar, false, isGapBar);
        }

        this._checkMissedNotes(beatInCycle);
        this.renderVisualStrip(beatInCycle);
      }

      this.rafId = requestAnimationFrame(() => this._loop());
    },

    _checkMissedNotes(currentBeatInCycle) {
      if (!this.running || this.paused || this.countingIn) return;
      const beatMs = this.getBeatMs();
      const lateWindowBeats = Math.min(this.toleranceMs * 2, beatMs * 0.45) / beatMs;
      let changed = false;

      this.exerciseTargets.forEach(t => {
        if (t.status === 'pending' && currentBeatInCycle > (t.actualBeat + lateWindowBeats)) {
          t.status = 'miss';
          this.stats.missed++;
          this.stats.streak = 0;
          changed = true;
        }
      });

      if (changed) {
        this.updateStatsUI();
      }
    },

    handleMidiEvent(evt) {
      if (evt.type === 'statechange') {
        this.syncControlsUI();
        return;
      }
      if (!global.MidiInput || !global.MidiInput.isTabActive('tab-rhythm')) return;
      if (evt.type !== 'noteon') return;

      const hand = (this.mode === 'exercise' && this.handMode === 'split')
        ? (evt.note < 60 ? 'lh' : 'rh')
        : 'any';
      this.registerHit(performance.now(), hand, 'midi');
    },

    registerHit(rawNow, hand, source) {
      if (!this.running || this.paused || this.countingIn) return;

      // Smart 45ms piano chord-roll grouping per hand channel
      const chan = (this.mode === 'exercise' && this.handMode === 'split') ? hand : 'any';
      if ((rawNow - (this.lastHitAt[chan] || 0)) < 45) {
        return;
      }
      this.lastHitAt[chan] = rawNow;

      const adjNow = rawNow - this.offsetMs;
      const beatMs = this.getBeatMs();
      const bpb = this.getBeatsPerBar();
      const tol = this.toleranceMs;
      const warnWindow = Math.min(tol * 2, beatMs * 0.45);

      if (this.mode === 'free') {
        const elapsedBeats = (adjNow - this.originTime) / beatMs;
        if (elapsedBeats < -0.5) return;

        // Find nearest grid point in current/adjacent beat
        const offsets = getGridOffsets(this.subdiv, this.feel);
        const baseBeat = Math.floor(elapsedBeats);
        let bestDeltaBeats = Infinity;

        for (let b = baseBeat - 1; b <= baseBeat + 1; b++) {
          for (let i = 0; i < offsets.length; i++) {
            const gBeat = b + offsets[i];
            const d = elapsedBeats - gBeat;
            if (Math.abs(d) < Math.abs(bestDeltaBeats)) {
              bestDeltaBeats = d;
            }
          }
        }

        const deltaMs = Math.round(bestDeltaBeats * beatMs);
        const absMs = Math.abs(deltaMs);
        let grade = 'err';
        if (absMs <= tol) {
          grade = 'ok';
          this.stats.onBeat++;
          this.stats.streak++;
          if (this.stats.streak > this.stats.bestStreak) this.stats.bestStreak = this.stats.streak;
        } else if (absMs <= warnWindow) {
          grade = 'warn';
          this.stats.earlyLate++;
          this.stats.streak = 0;
        } else {
          grade = 'err';
          this.stats.offBeat++;
          this.stats.streak = 0;
        }

        this._recordDelta(deltaMs);
        this.lastDeltaMs = deltaMs;
        this.lastGrade = grade;

        const bar2Pos = ((elapsedBeats % (bpb * 2)) + (bpb * 2)) % (bpb * 2);
        this.freeHistory.push({ barBeat: bar2Pos, deltaMs, grade, time: rawNow });

        this.renderGauge();
        this.updateStatsUI();
        return;
      }

      // Guided Exercise Grading
      const ex = this.getActiveExercise();
      const totalBeats = ex.bars * bpb;
      const elapsedBeats = (adjNow - this.originTime) / beatMs;
      if (elapsedBeats < -0.5) return;
      const beatInCycle = ((elapsedBeats % totalBeats) + totalBeats) % totalBeats;

      let bestTarget = null;
      let bestDeltaMs = Infinity;

      this.exerciseTargets.forEach(t => {
        if (t.status !== 'pending') return;
        if (this.handMode === 'split' && t.hand !== hand) return;

        // Circular distance across loop wraparound
        let diffBeats = beatInCycle - t.actualBeat;
        if (diffBeats > totalBeats / 2) diffBeats -= totalBeats;
        if (diffBeats < -totalBeats / 2) diffBeats += totalBeats;

        const dMs = diffBeats * beatMs;
        if (Math.abs(dMs) < Math.abs(bestDeltaMs)) {
          bestDeltaMs = dMs;
          bestTarget = t;
        }
      });

      if (bestTarget && Math.abs(bestDeltaMs) <= warnWindow) {
        const deltaMs = Math.round(bestDeltaMs);
        const absMs = Math.abs(deltaMs);
        if (absMs <= tol) {
          bestTarget.status = 'ok';
          bestTarget.deltaMs = deltaMs;
          this.stats.onBeat++;
          this.stats.streak++;
          if (this.stats.streak > this.stats.bestStreak) this.stats.bestStreak = this.stats.streak;
          this.lastGrade = 'ok';
        } else {
          bestTarget.status = 'warn';
          bestTarget.deltaMs = deltaMs;
          this.stats.earlyLate++;
          this.stats.streak = 0;
          this.lastGrade = 'warn';
        }
        this._recordDelta(deltaMs);
        this.lastDeltaMs = deltaMs;
      } else {
        // Extra hit / played on a rest
        this.stats.offBeat++;
        this.stats.streak = 0;
        this.lastGrade = 'err';
        this.lastDeltaMs = bestTarget ? Math.max(-250, Math.min(250, Math.round(bestDeltaMs))) : 0;
        this.exerciseWrongHits.push({ actualBeat: beatInCycle, hand: chan });
      }

      this.renderGauge();
      this.updateStatsUI();
    },

    _recordDelta(deltaMs) {
      this.stats.deltas.push(deltaMs);
      if (this.stats.deltas.length > 40) this.stats.deltas.shift();
    },

    renderBeatDots(activeIdx, isCountIn, isGapBar) {
      const wrap = document.getElementById('rh-beat-dots');
      if (!wrap) return;
      const bpb = this.getBeatsPerBar();
      let html = '';
      for (let i = 0; i < bpb; i++) {
        const isActive = i === activeIdx;
        let cls = 'rh-dot';
        if (isActive) {
          if (isCountIn) cls += ' countin';
          else if (isGapBar) cls += ' gap';
          else cls += (i === 0 ? ' accent' : ' active');
        }
        html += `<div class="${cls}">${i + 1}</div>`;
      }
      if (isGapBar) {
        html += `<span class="badge" style="color:#fbbf24;">🔇 Silent Gap Bar</span>`;
      }
      wrap.innerHTML = html;
    },

    renderGauge() {
      const readout = document.getElementById('rh-gauge-readout');
      const needle = document.getElementById('rh-gauge-needle');
      const zone = document.getElementById('rh-gauge-pocket');
      if (!readout || !needle || !zone) return;

      // Scale gauge range to ±maxRangeMs (at least 120ms, or 2.2x tolerance)
      const maxRange = Math.max(120, Math.round(this.toleranceMs * 2.2));
      const pocketPct = Math.min(92, (this.toleranceMs / maxRange) * 100);
      zone.style.width = `${pocketPct.toFixed(1)}%`;

      if (this.lastDeltaMs === null || this.lastGrade === null) {
        needle.style.left = '50%';
        needle.style.opacity = '0.35';
        needle.style.background = '#94a3b8';
        readout.className = 'rh-gauge-readout';
        readout.textContent = `On-Beat Window: ±${this.toleranceMs}ms`;
        return;
      }

      const clamped = Math.max(-maxRange, Math.min(maxRange, this.lastDeltaMs));
      const pct = 50 + (clamped / maxRange) * 48;
      needle.style.left = `${pct.toFixed(1)}%`;
      needle.style.opacity = '1';

      const sign = this.lastDeltaMs > 0 ? '+' : '';
      if (this.lastGrade === 'ok') {
        needle.style.background = '#22c55e';
        readout.className = 'rh-gauge-readout ok';
        readout.textContent = `✔ ON BEAT (${sign}${this.lastDeltaMs}ms)`;
      } else if (this.lastGrade === 'warn') {
        needle.style.background = '#f59e0b';
        readout.className = 'rh-gauge-readout warn';
        readout.textContent = this.lastDeltaMs < 0
          ? `◀ ${Math.abs(this.lastDeltaMs)}ms EARLY`
          : `▶ ${this.lastDeltaMs}ms LATE`;
      } else {
        needle.style.background = '#ef4444';
        readout.className = 'rh-gauge-readout err';
        readout.textContent = this.mode === 'exercise'
          ? '✕ OFF BEAT / REST HIT'
          : (this.lastDeltaMs < 0 ? `✕ ${Math.abs(this.lastDeltaMs)}ms TOO EARLY` : `✕ ${this.lastDeltaMs}ms TOO LATE`);
      }
    },

    renderVisualStrip(playheadBeat) {
      const box = document.getElementById('rh-strip-svg');
      if (!box) return;

      const W = 720;
      const leftX = 56;
      const rightX = W - 20;
      const usableW = rightX - leftX;
      const bpb = this.getBeatsPerBar();

      if (this.mode === 'free') {
        const H = 134;
        const totalBeats = bpb * 2;
        const xForBeat = (b) => leftX + (b / totalBeats) * usableW;
        const midY = 66;
        const offsets = getGridOffsets(this.subdiv, this.feel);

        let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" style="height:auto;display:block;">`;
        s += `<rect x="${leftX}" y="22" width="${usableW}" height="84" rx="8" fill="#0f172a" stroke="#334155" stroke-width="1.2"/>`;
        s += `<line x1="${leftX}" y1="${midY}" x2="${rightX}" y2="${midY}" stroke="#334155" stroke-width="1.2"/>`;
        s += `<text x="28" y="${midY + 4}" text-anchor="middle" font-size="11" font-weight="800" fill="#94a3b8">2 BARS</text>`;

        // Beat & subdivision gridlines
        for (let b = 0; b < totalBeats; b++) {
          const isBar = (b % bpb) === 0;
          const bx = xForBeat(b);
          s += `<line x1="${bx}" y1="22" x2="${bx}" y2="106" stroke="${isBar ? '#38bdf8' : '#475569'}" stroke-width="${isBar ? '2' : '1.2'}"/>`;
          s += `<text x="${bx + 4}" y="122" font-size="11" font-weight="700" fill="${isBar ? '#38bdf8' : '#94a3b8'}">${(b % bpb) + 1}</text>`;

          offsets.forEach((off, idx) => {
            if (idx === 0) return;
            const sx = xForBeat(b + off);
            s += `<line x1="${sx}" y1="30" x2="${sx}" y2="98" stroke="#334155" stroke-width="1" stroke-dasharray="3 3"/>`;
          });
        }

        // Plot recent hits
        this.freeHistory.forEach(h => {
          const hx = xForBeat(h.barBeat);
          const col = h.grade === 'ok' ? '#22c55e' : (h.grade === 'warn' ? '#f59e0b' : '#ef4444');
          s += `<circle cx="${hx}" cy="${midY}" r="7.5" fill="${col}" stroke="#0f172a" stroke-width="1.5"/>`;
        });

        // Playhead
        if (this.running) {
          const px = xForBeat(playheadBeat);
          s += `<line x1="${px}" y1="16" x2="${px}" y2="110" stroke="#f8fafc" stroke-width="2.5"/>`;
        }

        s += '</svg>';
        box.innerHTML = s;
        return;
      }

      // Guided Exercise Visual Notation Strip
      const ex = this.getActiveExercise();
      const totalBeats = ex.bars * bpb;
      const isSplit = this.handMode === 'split';
      const H = isSplit ? 196 : 140;
      const xForBeat = (b) => leftX + (b / totalBeats) * usableW;
      const rhY = isSplit ? 62 : 70;
      const lhY = 136;

      let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" style="height:auto;display:block;">`;
      s += `<rect x="${leftX}" y="18" width="${usableW}" height="${isSplit ? 148 : 92}" rx="8" fill="#0f172a" stroke="#334155" stroke-width="1.2"/>`;

      // Highlight silent gap bars if any
      if (ex.gapBars && ex.gapBars.length) {
        ex.gapBars.forEach(gb => {
          const gx = xForBeat(gb * bpb);
          const gw = (bpb / totalBeats) * usableW;
          s += `<rect x="${gx}" y="18" width="${gw}" height="${isSplit ? 148 : 92}" fill="rgba(245,158,11,0.10)"/>`;
          s += `<text x="${gx + gw / 2}" y="33" text-anchor="middle" font-size="10.5" font-weight="800" fill="#fbbf24">SILENT BAR</text>`;
        });
      }

      // Track baselines & labels
      if (isSplit) {
        s += `<line x1="${leftX}" y1="${rhY}" x2="${rightX}" y2="${rhY}" stroke="#475569" stroke-width="1.4"/>`;
        s += `<line x1="${leftX}" y1="${lhY}" x2="${rightX}" y2="${lhY}" stroke="#475569" stroke-width="1.4"/>`;
        s += `<text x="28" y="${rhY + 4}" text-anchor="middle" font-size="11.5" font-weight="800" fill="#38bdf8">RH</text>`;
        s += `<text x="28" y="${lhY + 4}" text-anchor="middle" font-size="11.5" font-weight="800" fill="#fbbf24">LH</text>`;
      } else {
        s += `<line x1="${leftX}" y1="${rhY}" x2="${rightX}" y2="${rhY}" stroke="#475569" stroke-width="1.4"/>`;
        s += `<text x="28" y="${rhY + 4}" text-anchor="middle" font-size="11" font-weight="800" fill="#38bdf8">BEAT</text>`;
      }

      // Beat & half-beat gridlines + count labels
      const labelY = isSplit ? 182 : 126;
      for (let b = 0; b < totalBeats; b++) {
        const isBar = (b % bpb) === 0;
        const bx = xForBeat(b);
        s += `<line x1="${bx}" y1="18" x2="${bx}" y2="${isSplit ? 166 : 110}" stroke="${isBar ? '#38bdf8' : '#334155'}" stroke-width="${isBar ? '2' : '1.1'}"/>`;
        s += `<text x="${bx + 3}" y="${labelY}" font-size="11" font-weight="800" fill="${isBar ? '#38bdf8' : '#94a3b8'}">${(b % bpb) + 1}</text>`;

        // Upbeat "&" dashed guide
        const andBeat = applyFeel(b + 0.5, ex.feel);
        const ax = xForBeat(andBeat);
        s += `<line x1="${ax}" y1="26" x2="${ax}" y2="${isSplit ? 158 : 102}" stroke="#1e293b" stroke-width="1" stroke-dasharray="3 3"/>`;
        if (totalBeats <= 8) {
          s += `<text x="${ax}" y="${labelY}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#64748b">&amp;</text>`;
        }
      }

      // Draw Target Rhythm Notes (noteheads + stems)
      this.exerciseTargets.forEach(t => {
        const nx = xForBeat(t.actualBeat);
        const ny = (isSplit && t.hand === 'lh') ? lhY : rhY;
        const isOffbeat = Math.abs((t.logicalBeat % 1) - 0.5) < 0.05;

        let fill = (isSplit && t.hand === 'lh') ? '#fbbf24' : '#38bdf8';
        if (t.status === 'ok') fill = '#22c55e';
        else if (t.status === 'warn') fill = '#f59e0b';
        else if (t.status === 'miss') fill = '#ef4444';

        // Stem (up for RH/Any, down for LH)
        if (isSplit && t.hand === 'lh') {
          s += `<line x1="${nx - 7}" y1="${ny}" x2="${nx - 7}" y2="${ny + 24}" stroke="${fill}" stroke-width="2"/>`;
          if (isOffbeat) {
            s += `<path d="M${nx - 7} ${ny + 24} Q${nx + 2} ${ny + 18} ${nx + 3} ${ny + 11}" fill="none" stroke="${fill}" stroke-width="2"/>`;
          }
        } else {
          s += `<line x1="${nx + 7}" y1="${ny}" x2="${nx + 7}" y2="${ny - 24}" stroke="${fill}" stroke-width="2"/>`;
          if (isOffbeat) {
            s += `<path d="M${nx + 7} ${ny - 24} Q${nx + 16} ${ny - 18} ${nx + 17} ${ny - 11}" fill="none" stroke="${fill}" stroke-width="2"/>`;
          }
        }

        s += `<ellipse cx="${nx}" cy="${ny}" rx="8.5" ry="6" transform="rotate(-18 ${nx} ${ny})" fill="${fill}" stroke="#0f172a" stroke-width="1.4"/>`;
      });

      // Draw off-beat / rest-hit markers
      this.exerciseWrongHits.forEach(w => {
        const wx = xForBeat(w.actualBeat);
        const wy = (isSplit && w.hand === 'lh') ? lhY : rhY;
        s += `<text x="${wx}" y="${wy + 5}" text-anchor="middle" font-size="15" font-weight="900" fill="#ef4444">✕</text>`;
      });

      // Moving Playhead
      if (this.running) {
        const px = xForBeat(playheadBeat);
        s += `<line x1="${px}" y1="12" x2="${px}" y2="${isSplit ? 170 : 114}" stroke="#f8fafc" stroke-width="2.6"/>`;
      }

      s += '</svg>';
      box.innerHTML = s;
    },

    updateStatsUI() {
      const total = this.stats.onBeat + this.stats.earlyLate + this.stats.offBeat + this.stats.missed;
      const pct = total ? Math.round((this.stats.onBeat / total) * 100) : 0;

      const onEl = document.getElementById('rh-stat-onbeat');
      const driftEl = document.getElementById('rh-stat-drift');
      const strEl = document.getElementById('rh-stat-streak');
      const missEl = document.getElementById('rh-stat-missed');

      if (onEl) onEl.textContent = total ? `${pct}% (${this.stats.onBeat}/${total})` : '—';
      if (strEl) strEl.textContent = `${this.stats.streak} (Best ${this.stats.bestStreak})`;
      if (missEl) missEl.textContent = String(this.stats.offBeat + this.stats.missed);

      if (driftEl) {
        if (!this.stats.deltas.length) {
          driftEl.textContent = '—';
        } else {
          const avg = Math.round(this.stats.deltas.reduce((a, b) => a + b, 0) / this.stats.deltas.length);
          if (Math.abs(avg) <= 5) driftEl.textContent = `Locked In (${avg >= 0 ? '+' : ''}${avg}ms)`;
          else if (avg < 0) driftEl.textContent = `Tending ${Math.abs(avg)}ms Early`;
          else driftEl.textContent = `Tending ${avg}ms Late`;
        }
      }
    }
  };

  global.RhythmModule = RhythmModule;
})(window);
