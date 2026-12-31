/* Mode 7: Vocal Coach — Singing Exercises, Vocal Range Builder, Rhythm/Metronome, Live YIN Pitch Analyzer & Results Report */
(function (global) {
  'use strict';

  const EXERCISES = [
    {
      id: 'five_tone',
      name: '5-Tone Scale',
      desc: 'Warmup & core pitch lock (1–2–3–4–5–4–3–2–1)',
      intervals: [0, 2, 4, 5, 7, 5, 4, 2, 0]
    },
    {
      id: 'triad',
      name: 'Major Arpeggio',
      desc: 'Clean intervals & intonation (1–3–5–3–1)',
      intervals: [0, 4, 7, 4, 0]
    },
    {
      id: 'octave_bridge',
      name: 'Octave Bridge (Passaggio)',
      desc: 'Smooth register transition across chest & head voice (1–3–5–8–5–3–1)',
      intervals: [0, 4, 7, 12, 7, 4, 0]
    },
    {
      id: 'rossini',
      name: '1.5-Octave Arpeggio',
      desc: 'Extended range & breath support (1–3–5–8–9–8–5–3–1)',
      intervals: [0, 4, 7, 12, 14, 12, 7, 4, 0]
    },
    {
      id: 'fifth_glide',
      name: '5th Leap & Return',
      desc: 'Register connection & pitch accuracy (1–5–1–5–1)',
      intervals: [0, 7, 0, 7, 0]
    },
    {
      id: 'chromatic',
      name: 'Half-Step Precision',
      desc: 'Fine pitch control on semitones (1–♭2–2–♭3–3–♭3–2–♭2–1)',
      intervals: [0, 1, 2, 3, 4, 3, 2, 1, 0]
    },
    {
      id: 'sustain',
      name: 'Sustained Pitch Hold',
      desc: 'Hold a single target note steady in tune (tap any piano key to change target)',
      intervals: [0]
    }
  ];

  const RANGE_PRESETS = [
    { id: 'bass',     label: 'Bass (E2–E4)',     low: 40, high: 64 },
    { id: 'baritone', label: 'Baritone (A2–F4)', low: 45, high: 65 },
    { id: 'tenor',    label: 'Tenor (C3–A4)',    low: 48, high: 69 },
    { id: 'alto',     label: 'Alto (F3–F5)',     low: 53, high: 77 },
    { id: 'mezzo',    label: 'Mezzo (A3–A5)',    low: 57, high: 81 },
    { id: 'soprano',  label: 'Soprano (C4–C6)',  low: 60, high: 84 }
  ];

  const RHYTHM_OPTS = [
    { id: 'quarter', label: 'Quarter Notes (1 beat)',  beatsPerNote: 1.0 },
    { id: 'eighth',  label: 'Eighth Notes (½ beat)',   beatsPerNote: 0.5 },
    { id: 'half',    label: 'Half Notes (2 beats)',    beatsPerNote: 2.0 },
    { id: 'whole',   label: 'Sustained (4 beats)',     beatsPerNote: 4.0 }
  ];

  const TIME_SIGS = [
    { id: '4/4', label: '4/4', beats: 4 },
    { id: '3/4', label: '3/4', beats: 3 },
    { id: '2/4', label: '2/4', beats: 2 },
    { id: '6/8', label: '6/8', beats: 6 }
  ];

  function computeStats(buf) {
    let sum = 0;
    let peak = 0;
    for (let i = 0; i < buf.length; i++) {
      const v = buf[i];
      sum += v * v;
      const a = Math.abs(v);
      if (a > peak) peak = a;
    }
    return { rms: Math.sqrt(sum / buf.length), peak };
  }

  // YIN Pitch Detection Algorithm (Normalized CMNDF — accurate across Bass, Baritone, Tenor & Soprano)
  function detectPitchYin(buf, sampleRate, rms) {
    if (rms < 0.004) return -1;

    const half = Math.floor(buf.length / 2);
    const minLag = Math.max(16, Math.floor(sampleRate / 1100)); // ~C6
    const maxLag = Math.min(half - 2, Math.ceil(sampleRate / 65)); // ~C2
    if (maxLag <= minLag) return -1;

    const yin = new Float32Array(maxLag + 1);
    let runningSum = 0;
    yin[0] = 1;

    for (let tau = 1; tau <= maxLag; tau++) {
      let diffSum = 0;
      for (let i = 0; i < half; i += 2) {
        const d = buf[i] - buf[i + tau];
        diffSum += d * d;
      }
      runningSum += diffSum;
      yin[tau] = runningSum > 0 ? (diffSum * tau) / runningSum : 1;
    }

    const threshold = 0.18;
    let tauEstimate = -1;
    for (let tau = minLag; tau < maxLag; tau++) {
      if (yin[tau] < threshold) {
        while (tau + 1 < maxLag && yin[tau + 1] < yin[tau]) {
          tau++;
        }
        tauEstimate = tau;
        break;
      }
    }

    if (tauEstimate === -1) {
      let minVal = 0.30;
      for (let tau = minLag; tau < maxLag; tau++) {
        if (yin[tau] < minVal) {
          minVal = yin[tau];
          tauEstimate = tau;
        }
      }
    }

    if (tauEstimate === -1) return -1;

    let betterTau = tauEstimate;
    if (tauEstimate > 1 && tauEstimate < maxLag) {
      const s0 = yin[tauEstimate - 1];
      const s1 = yin[tauEstimate];
      const s2 = yin[tauEstimate + 1];
      const denom = 2 * (2 * s1 - s2 - s0);
      if (Math.abs(denom) > 1e-9) {
        betterTau = tauEstimate + (s2 - s0) / denom;
      }
    }

    const freq = sampleRate / betterTau;
    if (freq < 65 || freq > 1100) return -1;
    return freq;
  }

  function freqToMidiFloat(freq) {
    return 69 + 12 * Math.log2(freq / 440);
  }

  function medianOf(arr) {
    if (!arr.length) return 0;
    const s = arr.slice().sort((a, b) => a - b);
    return s[Math.floor(s.length / 2)];
  }

  const VocalModule = {
    keyPc: 0,
    exerciseId: 'five_tone',
    rangeLow: 45,            // A2 (Baritone default)
    rangeHigh: 65,           // F4
    bpm: 84,
    rhythmId: 'quarter',
    timeSigId: '4/4',
    metronomeOn: true,
    guidePianoOn: true,
    autoStepRange: false,    // OFF by default: 1 complete sequence in chosen key then auto-stop

    // Playback state
    playing: false,
    paused: false,
    stepTimer: null,
    beatTimer: null,
    startBaseMidi: 48,
    currentBaseMidi: 48,
    currentNoteIdx: 0,
    stepDirection: 1,        // +1 ascending, -1 descending
    reachedPeak: false,
    beatCounter: 0,
    targetMidi: 48,
    prevTargetMidi: null,

    // Per-exercise detailed tracking
    sessionActive: false,
    micUsedInSession: false,
    currentNoteTrack: null,  // { targetMidi, startTime, durationMs, samples: [{t, cents, midiFloat}], firstVoiceTime, firstOnTargetTime }
    resultsLog: [],          // array of evaluated note objects
    lastSummary: null,

    // Microphone & Analyzer state
    micActive: false,
    micStream: null,
    micCtx: null,
    micSource: null,
    analyser: null,
    scriptNode: null,
    silentGain: null,
    micBuf: null,
    pcmBuf: null,
    hasPcmFrame: false,
    byteBuf: null,
    rafId: null,
    recentFreqs: [],
    frameCount: 0,
    wakeHandler: null,

    piano: null,

    init() {
      this.piano = new global.PianoKeyboard(document.getElementById('vc-piano'), {
        lowOct: 2,
        highOct: 5,
        mode: 'exact',
        onKeyClick: (midi) => this.onPianoKeyTap(midi)
      });
      this.populateRangeSelects();
      this.computeInitialBaseMidi();
      this.bindControls();
      this.render();
    },

    populateRangeSelects() {
      const lowSel = document.getElementById('vc-range-low');
      const highSel = document.getElementById('vc-range-high');
      lowSel.innerHTML = '';
      highSel.innerHTML = '';
      for (let m = 36; m <= 84; m++) {
        const label = global.Theory.midiToName(m, false);
        lowSel.innerHTML += `<option value="${m}">${label}</option>`;
        highSel.innerHTML += `<option value="${m}">${label}</option>`;
      }
      lowSel.value = String(this.rangeLow);
      highSel.value = String(this.rangeHigh);
    },

    getExercise() {
      return EXERCISES.find(e => e.id === this.exerciseId) || EXERCISES[0];
    },

    getRhythm() {
      return RHYTHM_OPTS.find(r => r.id === this.rhythmId) || RHYTHM_OPTS[0];
    },

    getTimeSig() {
      return TIME_SIGS.find(t => t.id === this.timeSigId) || TIME_SIGS[0];
    },

    computeInitialBaseMidi() {
      let m = this.rangeLow;
      while ((m % 12) !== this.keyPc) m++;
      const ex = this.getExercise();
      const maxIv = Math.max(...ex.intervals);
      if (m + maxIv > this.rangeHigh && m - 12 >= 36) {
        m -= 12;
      }
      this.startBaseMidi = m;
      this.currentBaseMidi = m;
      this.currentNoteIdx = 0;
      this.reachedPeak = false;
      this.targetMidi = this.currentBaseMidi + ex.intervals[0];
    },

    bindControls() {
      document.getElementById('vc-range-low').addEventListener('change', (e) => {
        const v = Number(e.target.value);
        this.rangeLow = Math.min(v, this.rangeHigh - 5);
        e.target.value = String(this.rangeLow);
        this.stopExercise(false);
        this.computeInitialBaseMidi();
        this.render();
      });

      document.getElementById('vc-range-high').addEventListener('change', (e) => {
        const v = Number(e.target.value);
        this.rangeHigh = Math.max(v, this.rangeLow + 5);
        e.target.value = String(this.rangeHigh);
        this.stopExercise(false);
        this.computeInitialBaseMidi();
        this.render();
      });

      const setVocalBpm = (val) => {
        this.bpm = Math.max(40, Math.min(160, Number(val) || 84));
        document.getElementById('vc-bpm').value = String(this.bpm);
        document.getElementById('vc-bpm-val').textContent = `${this.bpm} BPM`;
      };
      document.getElementById('vc-bpm').addEventListener('input', (e) => setVocalBpm(e.target.value));
      document.getElementById('vc-bpm-down').addEventListener('click', () => setVocalBpm(this.bpm - 1));
      document.getElementById('vc-bpm-up').addEventListener('click', () => setVocalBpm(this.bpm + 1));

      document.getElementById('vc-rhythm').addEventListener('change', (e) => {
        this.rhythmId = e.target.value;
      });

      document.getElementById('vc-timesig').addEventListener('change', (e) => {
        this.timeSigId = e.target.value;
        this.renderBeatDots(this.getTimeSig().beats, -1);
      });

      document.getElementById('vc-metronome').addEventListener('click', (e) => {
        this.metronomeOn = !this.metronomeOn;
        e.target.classList.toggle('active-pill', this.metronomeOn);
        e.target.textContent = this.metronomeOn ? 'Metronome: ON' : 'Metronome: OFF';
      });

      document.getElementById('vc-guide').addEventListener('click', (e) => {
        this.guidePianoOn = !this.guidePianoOn;
        e.target.classList.toggle('active-pill', this.guidePianoOn);
        e.target.textContent = this.guidePianoOn ? 'Guide Piano: ON' : 'Guide Piano: OFF';
      });

      document.getElementById('vc-autostep').addEventListener('click', (e) => {
        this.autoStepRange = !this.autoStepRange;
        e.target.classList.toggle('active-pill', this.autoStepRange);
        e.target.textContent = this.autoStepRange ? 'Auto-Step Range: ON (Full Range)' : 'Auto-Step Range: OFF (1 Key)';
      });

      document.getElementById('vc-direction').addEventListener('click', () => {
        this.stepDirection = this.stepDirection === 1 ? -1 : 1;
        this.syncDirectionUI();
        if (document.getElementById('vc-results-card').style.display !== 'none') {
          this.syncNextKeyButton();
        }
      });

      document.getElementById('vc-start-stop').addEventListener('click', () => {
        if (this.playing) this.stopExercise(true);
        else this.startExercise(true);
      });

      document.getElementById('vc-pause-resume').addEventListener('click', () => {
        if (!this.playing) return;
        if (this.paused) this.resumeExercise();
        else this.pauseExercise();
      });

      global.bindInstantTap(document.getElementById('vc-play-ref'), () => {
        global.PianoAudio.playNotes([this.targetMidi], { duration: 1.5, immediate: true });
      });

      document.getElementById('vc-step-down').addEventListener('click', () => {
        this.shiftBase(-1);
      });

      document.getElementById('vc-step-up').addEventListener('click', () => {
        this.shiftBase(1);
      });

      document.getElementById('vc-mic-btn').addEventListener('click', () => {
        if (this.micActive) this.stopMic();
        else this.startMic();
      });

      document.getElementById('vc-results-close').addEventListener('click', () => {
        document.getElementById('vc-results-card').style.display = 'none';
      });

      document.getElementById('vc-results-retry').addEventListener('click', () => {
        this.startExercise(true);
      });

      document.getElementById('vc-results-next').addEventListener('click', () => {
        this.advanceToNextKeyAndStart();
      });

      const guideCard = document.getElementById('vc-coach-guide');
      const guideBtn = document.getElementById('vc-guide-btn');
      const guideClose = document.getElementById('vc-guide-close');
      if (guideBtn && guideCard) {
        guideBtn.addEventListener('click', () => {
          const isOpen = guideCard.style.display !== 'none';
          guideCard.style.display = isOpen ? 'none' : 'block';
          guideBtn.classList.toggle('active-pill', !isOpen);
        });
      }
      if (guideClose && guideCard) {
        guideClose.addEventListener('click', () => {
          guideCard.style.display = 'none';
          if (guideBtn) guideBtn.classList.remove('active-pill');
        });
      }
    },

    shiftBase(delta) {
      const next = Math.max(36, Math.min(84, this.currentBaseMidi + delta));
      this.startBaseMidi = next;
      this.currentBaseMidi = next;
      this.currentNoteIdx = 0;
      const ex = this.getExercise();
      this.targetMidi = this.currentBaseMidi + ex.intervals[0];
      this.render();
      global.PianoAudio.playNotes([this.targetMidi], { duration: 1.0 });
    },

    onPianoKeyTap(midi) {
      this.startBaseMidi = midi;
      this.targetMidi = midi;
      this.currentBaseMidi = midi;
      this.currentNoteIdx = 0;
      this.render();
    },

    renderBeatDots(total, activeIdx) {
      const bar = document.getElementById('vc-beat-bar');
      if (!bar) return;
      bar.innerHTML = '';
      for (let i = 0; i < total; i++) {
        const d = document.createElement('div');
        d.className = 'beat-dot' + (i === activeIdx ? ' on' : '');
        bar.appendChild(d);
      }
    },

    syncDirectionUI() {
      const dirBtn = document.getElementById('vc-direction');
      if (!dirBtn) return;
      dirBtn.textContent = this.stepDirection === 1 ? 'Direction: ▲ Ascending' : 'Direction: ▼ Descending';
    },

    _peekNextKey() {
      const ex = this.getExercise();
      const maxIv = Math.max(...ex.intervals);
      let dir = this.stepDirection;
      let nextMidi = this.currentBaseMidi + dir;

      if (dir === 1 && nextMidi + maxIv > this.rangeHigh) {
        if (this.currentBaseMidi - 1 >= this.rangeLow) {
          dir = -1;
          nextMidi = this.currentBaseMidi - 1;
        } else {
          nextMidi = this.currentBaseMidi;
        }
      } else if (dir === -1 && nextMidi < this.rangeLow) {
        if (this.currentBaseMidi + 1 + maxIv <= this.rangeHigh) {
          dir = 1;
          nextMidi = this.currentBaseMidi + 1;
        } else {
          nextMidi = this.currentBaseMidi;
        }
      }
      nextMidi = Math.max(36, Math.min(84, nextMidi));
      return { nextMidi, nextDir: dir };
    },

    syncNextKeyButton() {
      const nextBtn = document.getElementById('vc-results-next');
      if (!nextBtn) return;
      const ex = this.getExercise();
      if (ex.id === 'sustain') {
        nextBtn.style.display = 'none';
        return;
      }
      const { nextMidi, nextDir } = this._peekNextKey();
      const preferFlat = global.Theory.FLAT_KEY_PCS.has(nextMidi % 12);
      const nextName = global.Theory.midiToName(nextMidi, preferFlat);
      const arrow = nextDir === 1 ? '▲' : '▼';
      nextBtn.style.display = '';
      nextBtn.textContent = `Next (${nextName} ${arrow}) ▶`;
      nextBtn.title = `Step ${nextDir === 1 ? 'up' : 'down'} to ${nextName} and start the next sequence`;
    },

    advanceToNextKeyAndStart() {
      const { nextMidi, nextDir } = this._peekNextKey();
      this.stepDirection = nextDir;
      this.currentBaseMidi = nextMidi;
      this.startBaseMidi = nextMidi;
      this.keyPc = nextMidi % 12;
      this.syncDirectionUI();
      this.startExercise(true);
    },

    _startMetronomeTimer() {
      clearInterval(this.beatTimer);
      const beatMs = (60 / Math.max(40, this.bpm)) * 1000;
      const ts = this.getTimeSig();
      const beatTick = () => {
        if (!this.playing || this.paused) return;
        const pos = this.beatCounter % ts.beats;
        this.renderBeatDots(ts.beats, pos);
        if (this.metronomeOn && global.PianoAudio.playClick) {
          global.PianoAudio.playClick(pos === 0);
        }
        this.beatCounter++;
      };
      beatTick();
      this.beatTimer = setInterval(beatTick, beatMs);
    },

    startExercise(keepCurrentBase) {
      this.stopExercise(false);
      this.playing = true;
      this.paused = false;
      this.sessionActive = true;
      this.micUsedInSession = this.micActive;
      this.resultsLog = [];
      this.currentNoteTrack = null;
      this.prevTargetMidi = null;
      this.currentNoteIdx = 0;
      this.beatCounter = 0;
      this.reachedPeak = false;

      if (!keepCurrentBase) {
        this.computeInitialBaseMidi();
      } else {
        this.startBaseMidi = this.currentBaseMidi;
      }

      const resCard = document.getElementById('vc-results-card');
      if (resCard) resCard.style.display = 'none';

      const scoreEl = document.getElementById('vc-score-badge');
      if (scoreEl) scoreEl.textContent = 'Running sequence...';

      const btn = document.getElementById('vc-start-stop');
      btn.textContent = '■ Stop Exercise';
      btn.classList.add('btn-danger');
      btn.classList.remove('btn-green');

      const pauseBtn = document.getElementById('vc-pause-resume');
      if (pauseBtn) {
        pauseBtn.style.display = '';
        pauseBtn.textContent = '⏸ Pause';
        pauseBtn.classList.add('btn-amber');
        pauseBtn.classList.remove('btn-green');
      }

      this._startMetronomeTimer();
      this._exerciseStep();
    },

    pauseExercise() {
      if (!this.playing || this.paused) return;
      this.paused = true;
      clearTimeout(this.stepTimer);
      clearInterval(this.beatTimer);
      this.currentNoteTrack = null; // discard partial interrupted note so resume grades it cleanly

      const pauseBtn = document.getElementById('vc-pause-resume');
      if (pauseBtn) {
        pauseBtn.textContent = '▶ Resume';
        pauseBtn.classList.remove('btn-amber');
        pauseBtn.classList.add('btn-green');
      }
      const scoreEl = document.getElementById('vc-score-badge');
      if (scoreEl) {
        const done = this.resultsLog.length;
        scoreEl.textContent = done ? `Paused (${done} notes done)` : 'Paused';
      }
    },

    resumeExercise() {
      if (!this.playing || !this.paused) return;
      this.paused = false;

      const pauseBtn = document.getElementById('vc-pause-resume');
      if (pauseBtn) {
        pauseBtn.textContent = '⏸ Pause';
        pauseBtn.classList.add('btn-amber');
        pauseBtn.classList.remove('btn-green');
      }
      if (this.resultsLog.length) {
        this._updateLiveScoreBadge();
      } else {
        const scoreEl = document.getElementById('vc-score-badge');
        if (scoreEl) scoreEl.textContent = 'Running sequence...';
      }

      this._startMetronomeTimer();
      this._exerciseStep();
    },

    _finalizeCurrentNote() {
      const tr = this.currentNoteTrack;
      if (!tr) return;
      this.currentNoteTrack = null;

      const preferFlat = global.Theory.FLAT_KEY_PCS.has(this.keyPc);
      const noteName = global.Theory.midiToName(tr.targetMidi, preferFlat);

      if (!tr.samples.length) {
        this.resultsLog.push({
          noteName,
          targetMidi: tr.targetMidi,
          pitchCat: 'missed', // on | flat | sharp | off_low | off_high | missed
          medianCents: null
        });
        this._updateLiveScoreBadge();
        return;
      }

      // Trim initial 120ms reaction/transition glide after hearing the guide note if we have steady samples
      const steady = tr.samples.filter(s => (s.t - tr.startTime) >= 120);
      const evalSamples = steady.length >= 3 ? steady : tr.samples;
      const medCents = Math.round(medianOf(evalSamples.map(s => s.cents)));

      let pitchCat = 'on';
      if (Math.abs(medCents) <= 18) {
        pitchCat = 'on';
      } else if (medCents < -18 && medCents >= -45) {
        pitchCat = 'flat';
      } else if (medCents > 18 && medCents <= 45) {
        pitchCat = 'sharp';
      } else if (medCents < -45) {
        pitchCat = 'off_low';
      } else {
        pitchCat = 'off_high';
      }

      this.resultsLog.push({
        noteName,
        targetMidi: tr.targetMidi,
        pitchCat,
        medianCents: medCents
      });
      this._updateLiveScoreBadge();
    },

    _updateLiveScoreBadge() {
      const scoreEl = document.getElementById('vc-score-badge');
      if (!scoreEl || !this.resultsLog.length) return;
      const total = this.resultsLog.length;
      const onPitch = this.resultsLog.filter(r => r.pitchCat === 'on').length;
      const pct = Math.round((onPitch / total) * 100);
      scoreEl.textContent = `On Pitch: ${onPitch}/${total} (${pct}%)`;
    },

    _exerciseStep() {
      if (!this.playing || this.paused) return;
      const ex = this.getExercise();
      const rhy = this.getRhythm();
      const beatMs = (60 / Math.max(40, this.bpm)) * 1000;
      const noteMs = Math.max(220, beatMs * rhy.beatsPerNote);

      const iv = ex.intervals[this.currentNoteIdx];
      this.prevTargetMidi = this.targetMidi;
      this.targetMidi = this.currentBaseMidi + iv;

      // Start fresh pitch tracker for this note
      this.currentNoteTrack = {
        targetMidi: this.targetMidi,
        startTime: performance.now(),
        durationMs: noteMs,
        samples: []
      };

      if (this.micActive) this.micUsedInSession = true;

      this.render();

      if (this.guidePianoOn) {
        global.PianoAudio.playNotes([this.targetMidi], { duration: Math.min(2.2, (noteMs / 1000) * 0.92) });
      } else if (this.currentNoteIdx === 0) {
        const refTriad = [this.currentBaseMidi, this.currentBaseMidi + 4, this.currentBaseMidi + 7];
        global.PianoAudio.playNotes(refTriad, { duration: 0.7 });
      }

      this.stepTimer = setTimeout(() => {
        if (!this.playing || this.paused) return;
        // Finalize this note's pitch & beat score before advancing
        this._finalizeCurrentNote();

        this.currentNoteIdx++;
        if (this.currentNoteIdx >= ex.intervals.length) {
          // End of one full pattern sequence!
          if (!this.autoStepRange || ex.id === 'sustain') {
            // Single-key full sequence complete -> auto-stop & display report!
            this.stopExercise(true);
            return;
          }

          // Auto-Step Range ON: sweep to range limit in current direction, then return to startBaseMidi and stop
          this.currentNoteIdx = 0;
          const maxIv = Math.max(...ex.intervals);
          if (!this.reachedPeak) {
            const nextStep = this.currentBaseMidi + this.stepDirection;
            const inBounds = this.stepDirection === 1
              ? (nextStep + maxIv <= this.rangeHigh)
              : (nextStep >= this.rangeLow);
            if (inBounds) {
              this.currentBaseMidi = nextStep;
            } else {
              this.reachedPeak = true;
              this.stepDirection = -this.stepDirection;
              const returnStep = this.currentBaseMidi + this.stepDirection;
              if ((this.stepDirection === -1 && returnStep >= this.startBaseMidi) ||
                  (this.stepDirection === 1 && returnStep <= this.startBaseMidi)) {
                this.currentBaseMidi = returnStep;
              } else {
                this.stopExercise(true);
                return;
              }
            }
          } else {
            const nextStep = this.currentBaseMidi + this.stepDirection;
            const stillReturning = this.stepDirection === -1
              ? (nextStep >= this.startBaseMidi)
              : (nextStep <= this.startBaseMidi);
            if (stillReturning) {
              this.currentBaseMidi = nextStep;
            } else {
              this.stepDirection = -this.stepDirection; // restore original direction for next run
              this.syncDirectionUI();
              this.stopExercise(true);
              return;
            }
          }

          this.stepTimer = setTimeout(() => this._exerciseStep(), Math.min(700, beatMs));
          return;
        }
        this._exerciseStep();
      }, noteMs);
    },

    stopExercise(showReport) {
      const wasPlaying = this.playing;
      if (wasPlaying && this.currentNoteTrack && this.currentNoteTrack.samples.length) {
        this._finalizeCurrentNote();
      } else {
        this.currentNoteTrack = null;
      }

      this.playing = false;
      this.paused = false;
      clearTimeout(this.stepTimer);
      clearInterval(this.beatTimer);

      const btn = document.getElementById('vc-start-stop');
      if (btn) {
        btn.textContent = '▶ Start Exercise';
        btn.classList.remove('btn-danger');
        btn.classList.add('btn-green');
      }
      const pauseBtn = document.getElementById('vc-pause-resume');
      if (pauseBtn) {
        pauseBtn.style.display = 'none';
        pauseBtn.textContent = '⏸ Pause';
        pauseBtn.classList.add('btn-amber');
        pauseBtn.classList.remove('btn-green');
      }
      this.renderBeatDots(this.getTimeSig().beats, -1);

      if (showReport && this.sessionActive && this.resultsLog.length > 0) {
        this.sessionActive = false;
        this.renderResultsReport();
      } else {
        this.sessionActive = false;
      }
    },

    _buildCoachAdvice(log, stats) {
      if (!this.micUsedInSession) return '';
      const { onPitch, slightlyFlat, slightlySharp, offLow, offHigh, missed, total, pitchPct } = stats;
      const totalFlat = slightlyFlat + offLow;
      const totalSharp = slightlySharp + offHigh;
      const sungTotal = total - missed;

      let title = '🎯 Coach’s Tip';
      let tips = [];

      if (sungTotal === 0) {
        title = '🎯 Coach’s Tip — No Voice Captured';
        tips = [
          'Move slightly closer to your iPad mic or sing a bit fuller so the Mic Input Level bar reaches "Good Signal".',
          'Try practicing with headphones if Guide Piano is ON so the mic hears only your voice.'
        ];
      } else if (pitchPct >= 80) {
        title = '🎯 Coach’s Tip — Great Pitch Lock!';
        tips = [
          `You locked in ${pitchPct}% of the notes! Keep that relaxed airflow and steady vowel shape.`,
          'Ready to level up? Tap <strong>Next</strong> to step into the next key, or toggle <strong>Guide Piano: OFF</strong> to test your ear without piano backing.'
        ];
      } else if (totalFlat > 0 && totalSharp > 0) {
        title = '🎯 Coach’s Tip — Stopping the Flat ↔ Sharp Overshoot';
        tips = [
          `You had both low (${totalFlat}) and high (${totalSharp}) notes—very common when correcting a flat note by squeezing the throat or pushing louder, which jumps past center into sharp.`,
          '<strong>Use breath speed, not throat effort:</strong> Keep your neck and jaw loose. When the needle sits slightly flat, lift your soft palate slightly (a subtle inner smile) and send a tiny bit more steady air—don’t push harder.',
          '<strong>Practice micro-control:</strong> Switch to <em>Sustained Pitch Hold</em> on one comfortable note and slowly creep the needle from slightly flat into green using only gentle airflow.'
        ];
      } else if (totalFlat > totalSharp) {
        title = '🎯 Coach’s Tip — Bringing Flat Notes Gently Up to Center';
        tips = [
          `Most of your off-center notes leaned flat (${totalFlat} low). Flatness usually comes from low breath energy or "scooping" into the note from underneath.`,
          '<strong>Land from above:</strong> Hear the note in your head before singing and aim lightly on top of the pitch rather than sliding up to it.',
          '<strong>Brighten &amp; support:</strong> Keep a gentle lift in the back of the mouth (start of a yawn) and steady airflow from your lower ribs—avoid pushing from the throat, which causes overshooting into sharp.'
        ];
      } else if (totalSharp > totalFlat) {
        title = '🎯 Coach’s Tip — Relaxing Sharp Notes Down Into Center';
        tips = [
          `Most of your off-center notes leaned sharp (${totalSharp} high). Sharpness usually comes from extra breath pressure or jaw/throat tension.`,
          '<strong>Release tension:</strong> Drop your jaw slightly, keep your tongue relaxed behind your bottom teeth, and sing slightly softer with a warmer vowel ("aw" or "oo" shade).',
          '<strong>Slow down 5–10 BPM</strong> using the ▼ tempo arrow so you have time to hear each note settle.'
        ];
      } else {
        title = '🎯 Coach’s Tip — Building Consistency';
        tips = [
          'Slow the tempo down a few clicks with the ▼ arrow or switch Rhythm to <strong>Half Notes (2 beats)</strong> so you can watch the needle settle on every note.',
          'Tap <strong>💡 Pitch Locking Guide</strong> at the top of Vocal Coach anytime for the 3-step micro-lock drill.'
        ];
      }

      if (missed > 0 && sungTotal > 0) {
        tips.push(`<em>${missed} note${missed === 1 ? ' was' : 's were'} silent</em>—try slowing the tempo slightly or switching to Half Notes so you have time to hear the piano cue and enter cleanly.`);
      }

      return `
        <div class="coach-tip-box">
          <div class="coach-tip-title">${title}</div>
          <ul class="coach-guide-list">
            ${tips.map(t => `<li>${t}</li>`).join('')}
          </ul>
        </div>
      `;
    },

    renderResultsReport() {
      const card = document.getElementById('vc-results-card');
      const body = document.getElementById('vc-results-body');
      if (!card || !body) return;

      const log = this.resultsLog;
      const total = log.length;
      const onPitch = log.filter(r => r.pitchCat === 'on').length;
      const slightlyFlat = log.filter(r => r.pitchCat === 'flat').length;
      const slightlySharp = log.filter(r => r.pitchCat === 'sharp').length;
      const offLow = log.filter(r => r.pitchCat === 'off_low').length;
      const offHigh = log.filter(r => r.pitchCat === 'off_high').length;
      const missed = log.filter(r => r.pitchCat === 'missed').length;
      const totalOffPitch = offLow + offHigh + missed;

      const pitchPct = total ? Math.round((onPitch / total) * 100) : 0;

      const ex = this.getExercise();
      const keyName = global.Theory.DISPLAY_KEYS[this.keyPc];

      const micNotice = !this.micUsedInSession
        ? `<div class="feedback-banner warn" style="font-size:0.86rem;margin-bottom:8px;">Note: Pitch Analyzer mic was OFF during this run. Tap <strong>🎤 Start Pitch Analyzer</strong> before starting to record live pitch accuracy.</div>`
        : '';

      const chipsHtml = log.map((r, i) => {
        let cls = 'res-chip-red';
        let sym = '✕';
        let detail = '';
        if (r.pitchCat === 'on') { cls = 'res-chip-green'; sym = '✔'; detail = `${r.medianCents >= 0 ? '+' : ''}${r.medianCents}¢`; }
        else if (r.pitchCat === 'flat') { cls = 'res-chip-amber'; sym = '♭'; detail = `${r.medianCents}¢`; }
        else if (r.pitchCat === 'sharp') { cls = 'res-chip-amber'; sym = '♯'; detail = `+${r.medianCents}¢`; }
        else if (r.pitchCat === 'off_low') { cls = 'res-chip-red'; sym = '↓↓'; detail = `${r.medianCents}¢`; }
        else if (r.pitchCat === 'off_high') { cls = 'res-chip-red'; sym = '↑↑'; detail = `+${r.medianCents}¢`; }
        else { cls = 'res-chip-muted'; sym = '—'; detail = 'Silent'; }

        return `<div class="res-note-chip ${cls}" title="Note ${i + 1}: ${r.noteName} · ${detail}">
          <span style="font-weight:800;">${r.noteName}</span>
          <span>${sym}</span>
        </div>`;
      }).join('');

      body.innerHTML = `
        <div class="small muted" style="margin-bottom:8px;">
          Completed: <strong>${ex.name}</strong> in <strong>${keyName}</strong> · ${this.bpm} BPM · ${total} note${total === 1 ? '' : 's'}
        </div>
        ${micNotice}
        <div class="results-summary-grid">
          <div class="res-stat-box" style="border-top:3px solid #22c55e;">
            <div class="res-stat-val" style="color:#4ade80;">${onPitch}</div>
            <div class="res-stat-lbl">On Pitch (${pitchPct}%)</div>
          </div>
          <div class="res-stat-box" style="border-top:3px solid #f59e0b;">
            <div class="res-stat-val" style="color:#fbbf24;">${slightlyFlat}</div>
            <div class="res-stat-lbl">Slightly Below (♭)</div>
          </div>
          <div class="res-stat-box" style="border-top:3px solid #f59e0b;">
            <div class="res-stat-val" style="color:#fbbf24;">${slightlySharp}</div>
            <div class="res-stat-lbl">Slightly Above (♯)</div>
          </div>
          <div class="res-stat-box" style="border-top:3px solid #ef4444;">
            <div class="res-stat-val" style="color:#f87171;">${totalOffPitch}</div>
            <div class="res-stat-lbl">Off Pitch${missed ? ` (${missed} silent)` : ''}</div>
          </div>
        </div>
        <div class="small muted" style="margin:10px 0 4px;"><strong>Note-by-Note Breakdown</strong> (✔ On Pitch · ♭ Slightly Low · ♯ Slightly High · ↓↓/↑↑ Off Pitch · — Silent):</div>
        <div class="res-notes-strip">${chipsHtml}</div>
        ${this._buildCoachAdvice(log, { onPitch, slightlyFlat, slightlySharp, offLow, offHigh, missed, total, pitchPct })}
      `;

      this.syncNextKeyButton();
      card.style.display = 'block';
      card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    },

    async startMic() {
      const statusEl = document.getElementById('vc-mic-status');
      const diagEl = document.getElementById('vc-mic-diag');

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        statusEl.textContent = 'Microphone requires HTTPS (Netlify) or localhost in iPad Chrome/Safari.';
        statusEl.className = 'feedback-banner warn';
        return;
      }

      try {
        if (navigator.audioSession) {
          navigator.audioSession.type = 'play-and-record';
        }
      } catch (e) {}

      global.PianoAudio.unlock();
      const ctx = global.PianoAudio.getContext ? global.PianoAudio.getContext() : null;
      if (!ctx) {
        statusEl.textContent = 'Web Audio API is not supported in this browser.';
        statusEl.className = 'feedback-banner err';
        return;
      }
      this.micCtx = ctx;

      try {
        statusEl.textContent = 'Requesting microphone access...';
        statusEl.className = 'feedback-banner';

        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

        if (this.micCtx.state !== 'running') {
          await this.micCtx.resume().catch(() => {});
        }

        const src = this.micCtx.createMediaStreamSource(stream);
        this.micSource = src;

        this.analyser = this.micCtx.createAnalyser();
        this.analyser.fftSize = 4096;
        this.analyser.smoothingTimeConstant = 0.0;
        src.connect(this.analyser);

        this.pcmBuf = new Float32Array(4096);
        this.hasPcmFrame = false;
        this.silentGain = this.micCtx.createGain();
        this.silentGain.gain.setValueAtTime(0.00001, this.micCtx.currentTime);

        try {
          const sp = this.micCtx.createScriptProcessor(4096, 1, 1);
          sp.onaudioprocess = (ev) => {
            const input = ev.inputBuffer.getChannelData(0);
            this.pcmBuf.set(input);
            this.hasPcmFrame = true;
            const out = ev.outputBuffer.getChannelData(0);
            for (let i = 0; i < out.length; i++) out[i] = 0;
          };
          src.connect(sp);
          sp.connect(this.silentGain);
          this.silentGain.connect(this.micCtx.destination);
          this.scriptNode = sp;
        } catch (spErr) {
          this.analyser.connect(this.silentGain);
          this.silentGain.connect(this.micCtx.destination);
        }

        this.wakeHandler = () => {
          if (this.micActive && this.micCtx && this.micCtx.state !== 'running') {
            this.micCtx.resume().catch(() => {});
          }
        };
        document.body.addEventListener('pointerdown', this.wakeHandler);

        this.micStream = stream;
        this.micBuf = new Float32Array(this.analyser.fftSize);
        this.byteBuf = new Uint8Array(this.analyser.fftSize);
        this.micActive = true;
        if (global.PianoAudio && typeof global.PianoAudio.setMicActive === 'function') {
          global.PianoAudio.setMicActive(true, 'vocal');
        }
        if (this.playing) this.micUsedInSession = true;
        this.recentFreqs = [];
        this.frameCount = 0;

        const btn = document.getElementById('vc-mic-btn');
        btn.textContent = '🎤 Stop Pitch Analyzer';
        btn.classList.add('btn-danger');
        btn.classList.remove('btn-primary');
        statusEl.textContent = 'Mic Live — sing a note and watch the bar & colored needle move!';
        statusEl.className = 'feedback-banner ok';
        if (diagEl) diagEl.textContent = 'Connecting mic stream...';

        this._pitchLoop();
      } catch (err) {
        statusEl.textContent = 'Mic blocked or unavailable: ' + err.message + ' (Check iPad Settings → Chrome → Microphone)';
        statusEl.className = 'feedback-banner err';
      }
    },

    stopMic() {
      this.micActive = false;
      if (global.PianoAudio && typeof global.PianoAudio.setMicActive === 'function') {
        global.PianoAudio.setMicActive(false, 'vocal');
      }
      if (this.rafId) cancelAnimationFrame(this.rafId);
      if (this.wakeHandler) {
        document.body.removeEventListener('pointerdown', this.wakeHandler);
        this.wakeHandler = null;
      }
      try { if (this.scriptNode) { this.scriptNode.onaudioprocess = null; this.scriptNode.disconnect(); } } catch (e) {}
      try { if (this.analyser) this.analyser.disconnect(); } catch (e) {}
      try { if (this.silentGain) this.silentGain.disconnect(); } catch (e) {}
      try { if (this.micSource) this.micSource.disconnect(); } catch (e) {}
      if (this.micStream) {
        this.micStream.getTracks().forEach(t => t.stop());
        this.micStream = null;
      }
      this.micSource = null;
      this.analyser = null;
      this.scriptNode = null;
      this.silentGain = null;
      this.hasPcmFrame = false;

      const btn = document.getElementById('vc-mic-btn');
      if (btn) {
        btn.textContent = '🎤 Start Pitch Analyzer';
        btn.classList.remove('btn-danger');
        btn.classList.add('btn-primary');
      }
      const statusEl = document.getElementById('vc-mic-status');
      if (statusEl) {
        statusEl.textContent = 'Pitch Analyzer is off. Tap Start Pitch Analyzer to check your singing pitch live.';
        statusEl.className = 'feedback-banner';
      }
      const diagEl = document.getElementById('vc-mic-diag');
      if (diagEl) diagEl.textContent = '';
      this._updateMicLevel(0);
      this._updateMeterUI(null);
    },

    _updateMicLevel(rms) {
      const fill = document.getElementById('vc-mic-level-fill');
      const txt = document.getElementById('vc-mic-level-txt');
      if (!fill || !txt) return;
      const pct = Math.min(100, Math.round(Math.sqrt(Math.max(0, rms)) * 280));
      fill.style.width = `${pct}%`;
      if (!this.micActive) {
        txt.textContent = 'Mic Off';
      } else if (pct < 8) {
        txt.textContent = 'Quiet';
      } else if (pct < 75) {
        txt.textContent = 'Good Signal';
      } else {
        txt.textContent = 'Strong';
      }
    },

    _pitchLoop() {
      if (!this.micActive || !this.analyser || !this.micCtx) return;

      if (this.micCtx.state !== 'running') {
        this.micCtx.resume().catch(() => {});
      }

      if (typeof this.analyser.getFloatTimeDomainData === 'function') {
        this.analyser.getFloatTimeDomainData(this.micBuf);
      } else {
        this.analyser.getByteTimeDomainData(this.byteBuf);
        for (let i = 0; i < this.byteBuf.length; i++) {
          this.micBuf[i] = (this.byteBuf[i] - 128) / 128;
        }
      }

      const anaStats = computeStats(this.micBuf);
      let activeBuf = this.micBuf;
      let stats = anaStats;

      if (this.hasPcmFrame && this.pcmBuf) {
        const pcmStats = computeStats(this.pcmBuf);
        if (pcmStats.rms > anaStats.rms) {
          activeBuf = this.pcmBuf;
          stats = pcmStats;
        }
      }

      this._updateMicLevel(stats.rms);

      this.frameCount++;
      if (this.frameCount % 12 === 0) {
        const diagEl = document.getElementById('vc-mic-diag');
        if (diagEl && this.micStream) {
          const track = this.micStream.getAudioTracks()[0];
          const trackName = track ? (track.label || 'Mic') : 'None';
          const trackState = track ? (track.muted ? 'MUTED' : track.readyState) : 'none';
          diagEl.textContent = `Audio: ${this.micCtx.state} · ${this.micCtx.sampleRate} Hz · ${trackName} (${trackState}) · Peak: ${stats.peak.toFixed(3)}`;
        }
      }

      const freq = detectPitchYin(activeBuf, this.micCtx.sampleRate, stats.rms);

      if (freq > 0) {
        this.recentFreqs.push(freq);
        if (this.recentFreqs.length > 3) this.recentFreqs.shift();
        const smoothFreq = medianOf(this.recentFreqs);
        this._updateMeterUI(smoothFreq);
      } else {
        this.recentFreqs = [];
        this._updateMeterUI(null);
      }

      this.rafId = requestAnimationFrame(() => this._pitchLoop());
    },

    _updateMeterUI(freq) {
      const sungEl = document.getElementById('vc-sung-note');
      const sungBox = document.getElementById('vc-sung-box');
      const hzEl = document.getElementById('vc-sung-hz');
      const verdictEl = document.getElementById('vc-pitch-verdict');
      const needleEl = document.getElementById('vc-needle');
      if (!sungEl || !needleEl) return;

      if (!freq) {
        sungEl.textContent = '—';
        sungEl.style.color = 'var(--accent)';
        if (sungBox) {
          sungBox.style.borderColor = 'var(--border)';
          sungBox.style.boxShadow = 'none';
        }
        hzEl.textContent = this.micActive ? 'Sing a note...' : 'Mic Off';
        verdictEl.textContent = '';
        verdictEl.className = 'feedback-banner';
        verdictEl.style.color = '';
        needleEl.style.left = '50%';
        needleEl.style.background = '#94a3b8';
        return;
      }

      const preferFlat = global.Theory.FLAT_KEY_PCS.has(this.keyPc);
      const midiFloat = freqToMidiFloat(freq);
      const nearestMidi = Math.round(midiFloat);
      const sungName = global.Theory.midiToName(nearestMidi, preferFlat);

      const diffSemis = midiFloat - this.targetMidi;
      const diffCents = Math.round(diffSemis * 100);
      const clampedCents = Math.max(-75, Math.min(75, diffCents));
      const pct = 50 + (clampedCents / 75) * 50;

      // Record pitch sample into active exercise note tracker
      if (this.playing && !this.paused && this.currentNoteTrack) {
        this.currentNoteTrack.samples.push({ t: performance.now(), cents: diffCents, midiFloat });
      }

      sungEl.textContent = sungName;
      hzEl.textContent = `${freq.toFixed(1)} Hz  (${diffCents >= 0 ? '+' : ''}${diffCents}¢ vs target)`;
      needleEl.style.left = `${pct}%`;

      const absCents = Math.abs(diffCents);
      let zoneColor = '#ef4444';
      let verdictText = '';

      if (absCents <= 18) {
        zoneColor = '#22c55e';
        verdictText = '✔ On Pitch! Locked in!';
      } else if (absCents <= 35) {
        zoneColor = '#a3e635';
        verdictText = diffCents < 0 ? '▲ Very Close (tiny bit flat)' : '▼ Very Close (tiny bit sharp)';
      } else if (absCents <= 65) {
        zoneColor = '#f59e0b';
        verdictText = diffCents < 0 ? '▲ Slightly Flat — lift pitch a little' : '▼ Slightly Sharp — relax pitch a little';
      } else {
        zoneColor = '#ef4444';
        const targetName = global.Theory.midiToName(this.targetMidi, preferFlat);
        verdictText = diffCents < 0
          ? `▲ Too Low — aim up toward ${targetName}`
          : `▼ Too High — aim down toward ${targetName}`;
      }

      needleEl.style.background = zoneColor;
      sungEl.style.color = zoneColor;
      verdictEl.style.color = zoneColor;
      verdictEl.textContent = verdictText;
      if (sungBox) {
        sungBox.style.borderColor = zoneColor;
        sungBox.style.boxShadow = `0 0 0 2px ${zoneColor}33`;
      }
    },

    render() {
      const preferFlat = global.Theory.FLAT_KEY_PCS.has(this.keyPc);
      const ex = this.getExercise();

      const kGrid = document.getElementById('vc-key-grid');
      kGrid.innerHTML = '';
      global.Theory.DISPLAY_KEYS.forEach((k, pc) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip' + (this.keyPc === pc ? ' selected' : '');
        b.textContent = k;
        b.addEventListener('click', () => {
          this.stopExercise(false);
          this.keyPc = pc;
          this.computeInitialBaseMidi();
          this.render();
        });
        kGrid.appendChild(b);
      });

      const rpWrap = document.getElementById('vc-range-presets');
      rpWrap.innerHTML = '';
      RANGE_PRESETS.forEach(rp => {
        const isMatch = this.rangeLow === rp.low && this.rangeHigh === rp.high;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn btn-sm' + (isMatch ? ' active-pill' : '');
        b.textContent = rp.label;
        b.addEventListener('click', () => {
          this.stopExercise(false);
          this.rangeLow = rp.low;
          this.rangeHigh = rp.high;
          document.getElementById('vc-range-low').value = String(rp.low);
          document.getElementById('vc-range-high').value = String(rp.high);
          this.computeInitialBaseMidi();
          this.render();
        });
        rpWrap.appendChild(b);
      });

      const exGrid = document.getElementById('vc-ex-grid');
      exGrid.innerHTML = '';
      EXERCISES.forEach(item => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip' + (this.exerciseId === item.id ? ' bass-selected' : '');
        b.textContent = item.name;
        b.title = item.desc;
        b.addEventListener('click', () => {
          this.stopExercise(false);
          this.exerciseId = item.id;
          this.computeInitialBaseMidi();
          this.render();
        });
        exGrid.appendChild(b);
      });

      const targetName = global.Theory.midiToName(this.targetMidi, preferFlat);
      const targetHz = global.Theory.midiToFreq(this.targetMidi).toFixed(1);
      const lowName = global.Theory.midiToName(this.rangeLow, preferFlat);
      const highName = global.Theory.midiToName(this.rangeHigh, preferFlat);
      const baseName = global.Theory.midiToName(this.currentBaseMidi, preferFlat);

      document.getElementById('vc-target-note').textContent = targetName;
      document.getElementById('vc-target-hz').textContent = `${targetHz} Hz · Phrase Key: ${baseName}`;
      document.getElementById('vc-ex-desc').textContent = `${ex.name}: ${ex.desc} · Range: ${lowName} – ${highName}`;

      const patternMidis = Array.from(new Set(ex.intervals.map(iv => this.currentBaseMidi + iv)));
      this.syncDirectionUI();
      this.piano.setNotes(patternMidis, [this.targetMidi], preferFlat);
    }
  };

  global.VocalModule = VocalModule;
})(window);
