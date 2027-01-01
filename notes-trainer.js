/* Mode 3: Notes Trainer — Full C1–C7 Grand Staff Sight-Reading Trainer (Single & Multi-Note Both Hands + USB-C MIDI + Live Mic) */
(function (global) {
  'use strict';

  const NATURAL_PCS = new Set([0, 2, 4, 5, 7, 9, 11]);
  const PC_TO_STEP_SHARP = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
  const PC_TO_ACC_SHARP  = ['', '♯', '', '♯', '', '', '♯', '', '♯', '', '♯', ''];
  const PC_TO_STEP_FLAT  = [0, 1, 1, 2, 2, 3, 4, 4, 5, 5, 6, 6];
  const PC_TO_ACC_FLAT   = ['', '♭', '', '♭', '', '', '♭', '', '♭', '', '♭', ''];

  function midiToStaffPos(midi, preferFlat) {
    const oct = Math.floor(midi / 12) - 1;
    const pc = ((midi % 12) + 12) % 12;
    const stepInOct = (preferFlat ? PC_TO_STEP_FLAT : PC_TO_STEP_SHARP)[pc];
    const acc = (preferFlat ? PC_TO_ACC_FLAT : PC_TO_ACC_SHARP)[pc];
    return { step: oct * 7 + stepInOct, acc };
  }

  const MIC_SENS_THRESHOLDS = [0.028, 0.022, 0.017, 0.012, 0.008, 0.0055, 0.0038, 0.0025, 0.0016, 0.0010];

  function getMicRmsThreshold() {
    const lvl = (global.AppState && typeof global.AppState.notesMicSensitivity === 'number')
      ? Math.max(1, Math.min(10, Math.round(global.AppState.notesMicSensitivity)))
      : 5;
    return MIC_SENS_THRESHOLDS[lvl - 1];
  }

  function formatDuration(sec) {
    const s = Math.max(1, Math.min(120, Math.round(Number(sec) || 60)));
    if (s < 60) return `${s}s`;
    if (s === 60) return '1 min (60s)';
    if (s === 120) return '2 min (120s)';
    return `1m ${s - 60}s`;
  }

  function formatCountdown(secsLeft) {
    const s = Math.max(0, Math.ceil(secsLeft));
    if (s < 60) return `${s}s`;
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}:${String(rem).padStart(2, '0')}`;
  }

  function computeRms(buf) {
    let sum = 0;
    for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
    return Math.sqrt(sum / buf.length);
  }

  // YIN Pitch Detection for optional real piano / guitar Live Mic input (C1–C7: 30–2200 Hz)
  function detectPitchYin(buf, sampleRate, rms, rmsThreshold) {
    if (rms < (rmsThreshold || 0.008)) return -1;
    const half = Math.floor(buf.length / 2);
    const minLag = Math.max(12, Math.floor(sampleRate / 2200));
    const maxLag = Math.min(half - 2, Math.ceil(sampleRate / 30));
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

    let tauEstimate = -1;
    for (let tau = minLag; tau < maxLag; tau++) {
      if (yin[tau] < 0.16) {
        while (tau + 1 < maxLag && yin[tau + 1] < yin[tau]) tau++;
        tauEstimate = tau;
        break;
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
    if (freq < 30 || freq > 2200) return -1;
    return freq;
  }

  function pickRandom(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  // Pick k distinct notes from a pool within a comfortable hand span (<= maxSpan semitones)
  function pickHandNotes(pool, k, maxSpan, excludeMidis) {
    if (!pool.length || k <= 0) return [];
    const avail = pool.filter(m => !excludeMidis.has(m));
    if (!avail.length) return [];
    if (k === 1) return [pickRandom(avail)];

    for (let attempt = 0; attempt < 25; attempt++) {
      const anchor = pickRandom(avail);
      const near = avail.filter(m => m !== anchor && Math.abs(m - anchor) <= maxSpan && Math.abs(m - anchor) >= 2);
      if (near.length >= k - 1) {
        const chosen = [anchor];
        const copy = near.slice();
        while (chosen.length < k && copy.length) {
          const idx = Math.floor(Math.random() * copy.length);
          const cand = copy.splice(idx, 1)[0];
          const allSpanOk = chosen.every(c => Math.abs(c - cand) <= maxSpan);
          if (allSpanOk) chosen.push(cand);
        }
        if (chosen.length === k) return chosen.sort((a, b) => a - b);
      }
    }
    // Fallback: pick any k distinct notes
    const shuffled = avail.slice().sort(() => Math.random() - 0.5);
    return shuffled.slice(0, Math.min(k, shuffled.length)).sort((a, b) => a - b);
  }

  const NotesTrainerModule = {
    running: false,
    paused: false,
    remainingMsOnPause: null,
    pendingNextOnPause: false,
    rangeLowOct: 1,           // 1..6 (C1..C6)
    rangeHighOct: 7,          // 2..7 (C2..C7)
    noteCountMode: '1',       // '1' | '2' | '3' | '4' | 'mix'
    includeAccidentals: false,
    exactOctave: false,
    showCGuides: true,
    waitForAnswer: false,
    noteTimeSec: 60,
    currentNotes: [],         // [{ midi, clef, preferFlat, matched }]
    lastSignature: '',
    noteState: 'idle',        // 'idle' | 'active' | 'correct' | 'wrong'
    nextTimer: null,
    timeoutTimer: null,
    countdownInterval: null,
    noteDeadline: 0,
    wrongFlashTimer: null,

    // Score tracking
    rightCount: 0,
    wrongCount: 0,
    streak: 0,

    // Instrument
    piano: null,

    // Optional Live Mic state (iPadOS Chrome safe: shared PianoAudio.getContext())
    micActive: false,
    speechRec: null,
    speechSupported: false,
    inputModePref: 'auto', // 'auto' | 'notepad' | 'voice' (saved per device)
    lastVoiceAnswerAt: 0,
    lastVoiceToken: '',
    ntShowKeyboard: true,
    _midiKbdOverride: null,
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
    recentMidis: [],
    lastMicTriggerAt: 0,

    init() {
      if (global.AppState) {
        if (typeof global.AppState.notesRangeLowOct === 'number') {
          this.rangeLowOct = Math.max(1, Math.min(6, Math.round(global.AppState.notesRangeLowOct)));
        }
        if (typeof global.AppState.notesRangeHighOct === 'number') {
          this.rangeHighOct = Math.max(this.rangeLowOct + 1, Math.min(7, Math.round(global.AppState.notesRangeHighOct)));
        }
      }
      this.piano = new global.PianoKeyboard(document.getElementById('nt-piano'), {
        lowOct: 1,
        highOct: 6,
        mode: 'exact',
        onKeyClick: (midi) => this.handlePlayedMidi(midi, 'touch')
      });
      try {
        const savedPref = global.localStorage.getItem('music_master_nt_input_mode_device_v1');
        if (savedPref === 'auto' || savedPref === 'notepad' || savedPref === 'voice') {
          this.inputModePref = savedPref;
        }
      } catch (e) {}
      this.bindControls();
      if (global.MidiInput) {
        global.MidiInput.subscribe((evt) => this.handleMidiEvent(evt));
      }
      this.render();
      if (this.piano && typeof this.piano.centerOnMidi === 'function') {
        this.piano.centerOnMidi(60);
      }
    },

    bindControls() {
      document.getElementById('nt-start-stop').addEventListener('click', () => {
        if (this.running) this.stop();
        else this.start();
      });

      const pauseBtn = document.getElementById('nt-pause-resume');
      if (pauseBtn) {
        pauseBtn.addEventListener('click', () => {
          if (!this.running) return;
          if (this.paused) this.resume();
          else this.pause();
        });
      }

      document.getElementById('nt-skip').addEventListener('click', () => {
        if (!this.running) {
          this.start();
          return;
        }
        if (this.paused) {
          this.paused = false;
          this.remainingMsOnPause = null;
          this.pendingNextOnPause = false;
          this._syncPauseBtn();
        }
        this._clearTimers();
        this.spawnNextNote();
      });

      document.getElementById('nt-reset-score').addEventListener('click', () => {
        this.rightCount = 0;
        this.wrongCount = 0;
        this.streak = 0;
        this.setFeedback('Score reset. Ready when you are.', '');
        this.updateScoreUI();
      });

      const syncRangeSelects = () => {
        const lowSel = document.getElementById('nt-range-low');
        const highSel = document.getElementById('nt-range-high');
        const badge = document.getElementById('nt-range-badge');
        if (lowSel) lowSel.value = String(this.rangeLowOct);
        if (highSel) highSel.value = String(this.rangeHighOct);
        if (badge) badge.textContent = `C${this.rangeLowOct}–C${this.rangeHighOct}`;
      };
      this.syncRangeSelects = syncRangeSelects;
      syncRangeSelects();

      const applyOctaveRange = (lowVal, highVal, changedSide) => {
        let low = Math.max(1, Math.min(6, Math.round(Number(lowVal) || 1)));
        let high = Math.max(2, Math.min(7, Math.round(Number(highVal) || 7)));
        if (low >= high) {
          if (changedSide === 'low') high = Math.min(7, low + 1);
          else low = Math.max(1, high - 1);
        }
        this.rangeLowOct = low;
        this.rangeHighOct = high;
        if (global.AppState) {
          global.AppState.notesRangeLowOct = low;
          global.AppState.notesRangeHighOct = high;
          global.AppState.save();
        }
        syncRangeSelects();
        this._ensureKeyboardCoversPool();
        if (this.running) {
          if (this.paused) {
            this.paused = false;
            this.remainingMsOnPause = null;
            this.pendingNextOnPause = false;
            this._syncPauseBtn();
          }
          this._clearTimers();
          this.spawnNextNote();
        }
      };

      const lowSel = document.getElementById('nt-range-low');
      const highSel = document.getElementById('nt-range-high');
      if (lowSel) lowSel.addEventListener('change', (e) => applyOctaveRange(e.target.value, this.rangeHighOct, 'low'));
      if (highSel) highSel.addEventListener('change', (e) => applyOctaveRange(this.rangeLowOct, e.target.value, 'high'));

      const countSel = document.getElementById('nt-note-count');
      if (countSel) {
        countSel.addEventListener('change', (e) => {
          this.noteCountMode = e.target.value || '1';
          if (this.running) {
            if (this.paused) {
              this.paused = false;
              this.remainingMsOnPause = null;
              this.pendingNextOnPause = false;
              this._syncPauseBtn();
            }
            this._clearTimers();
            this.spawnNextNote();
          }
        });
      }

      document.getElementById('nt-accidentals').addEventListener('click', (e) => {
        this.includeAccidentals = !this.includeAccidentals;
        e.target.classList.toggle('active-pill', this.includeAccidentals);
        e.target.textContent = this.includeAccidentals ? 'Accidentals: ♯ / ♭ ON' : 'Accidentals: Naturals Only';
      });

      document.getElementById('nt-octave-mode').addEventListener('click', () => {
        this.exactOctave = !this.exactOctave;
        this.syncOptionButtons();
      });

      const cGuidesBtn = document.getElementById('nt-c-guides');
      if (cGuidesBtn) {
        cGuidesBtn.addEventListener('click', () => {
          this.showCGuides = !this.showCGuides;
          this.syncOptionButtons();
          this.renderStaff();
        });
      }

      const applyNoteTime = (nextSec) => {
        const val = Math.max(1, Math.min(120, Math.round(Number(nextSec) || 60)));
        this.noteTimeSec = val;
        if (this.waitForAnswer) {
          this.waitForAnswer = false;
        }
        this.syncOptionButtons();
        if (this.running && !this.paused && this.currentNotes.length) {
          this.armNoteTimeout();
        } else if (this.running && this.paused && this.currentNotes.length) {
          this.remainingMsOnPause = this.waitForAnswer ? null : (this.noteTimeSec * 1000);
        }
      };

      const stepNoteTime = (dir) => {
        const cur = this.noteTimeSec;
        if (cur === 1) {
          applyNoteTime(dir > 0 ? 15 : 1);
          return;
        }
        if (cur % 15 !== 0) {
          const nearest = Math.round(cur / 15) * 15;
          if (nearest === 0) {
            applyNoteTime(dir > 0 ? 15 : 1);
          } else {
            applyNoteTime(Math.max(15, Math.min(120, nearest)));
          }
          return;
        }
        if (dir < 0) {
          applyNoteTime(cur <= 15 ? 1 : cur - 15);
        } else {
          applyNoteTime(Math.min(120, cur + 15));
        }
      };

      const minusBtn = document.getElementById('nt-timer-minus');
      if (minusBtn) minusBtn.addEventListener('click', () => stepNoteTime(-1));
      const plusBtn = document.getElementById('nt-timer-plus');
      if (plusBtn) plusBtn.addEventListener('click', () => stepNoteTime(1));

      const speedSlider = document.getElementById('nt-speed');
      speedSlider.addEventListener('input', (e) => applyNoteTime(e.target.value));

      document.getElementById('nt-wait-btn').addEventListener('click', () => {
        this.waitForAnswer = !this.waitForAnswer;
        this.syncOptionButtons();
        if (this.running && !this.paused && this.currentNotes.length) {
          this.armNoteTimeout();
        } else if (this.running && this.paused && this.currentNotes.length) {
          this.remainingMsOnPause = this.waitForAnswer ? null : (this.noteTimeSec * 1000);
        }
      });

      document.getElementById('nt-mic-btn').addEventListener('click', () => {
        if (this.micActive) this.stopMic();
        else this.startMic();
      });

      const kbdBtn = document.getElementById('nt-kbd-toggle');
      const syncKeyboardVisibility = () => {
        const midiConn = Boolean(global.MidiInput && global.MidiInput.isConnected());
        const autoHide = !global.AppState || global.AppState.autoHideKeyboardOnMidi !== false;
        let show;
        if (this.micActive) {
          show = false;
        } else if (midiConn && autoHide) {
          show = (typeof this._midiKbdOverride === 'boolean') ? this._midiKbdOverride : false;
        } else {
          show = this.ntShowKeyboard;
        }
        const pianoEl = document.getElementById('nt-piano');
        const staffEl = document.getElementById('nt-staff-svg');
        if (pianoEl) pianoEl.style.display = show ? '' : 'none';
        if (staffEl) staffEl.classList.toggle('nt-staff-expanded', !show);
        if (kbdBtn) {
          kbdBtn.classList.toggle('active-pill', show);
          if (this.micActive) {
            kbdBtn.textContent = this._resolveInputMode() === 'voice' ? '🎹 Keyboard: Hidden (Voice)' : '🎹 Keyboard: Hidden (Pad)';
          } else if (!show && midiConn && autoHide && this._midiKbdOverride === null) {
            kbdBtn.textContent = '🎹 Keyboard: Auto-Hidden';
          } else {
            kbdBtn.textContent = show ? '🎹 Keyboard: ON' : '🎹 Keyboard: OFF';
          }
        }
      };
      this.syncKeyboardVisibility = syncKeyboardVisibility;
      syncKeyboardVisibility();

      if (kbdBtn) {
        kbdBtn.addEventListener('click', () => {
          if (this.micActive) {
            this.stopMic();
            return;
          }
          const midiConn = Boolean(global.MidiInput && global.MidiInput.isConnected());
          const autoHide = !global.AppState || global.AppState.autoHideKeyboardOnMidi !== false;
          if (midiConn && autoHide) {
            const curShow = (typeof this._midiKbdOverride === 'boolean') ? this._midiKbdOverride : false;
            this._midiKbdOverride = !curShow;
          } else {
            this.ntShowKeyboard = !this.ntShowKeyboard;
          }
          syncKeyboardVisibility();
        });
      }

      // Per-device Input Mode Selector (Auto / Note Pad / Voice Mic)
      document.querySelectorAll('[data-nt-input-mode]').forEach(btn => {
        btn.addEventListener('click', () => {
          const mode = btn.getAttribute('data-nt-input-mode');
          if (mode !== 'auto' && mode !== 'notepad' && mode !== 'voice') return;
          this.inputModePref = mode;
          try { global.localStorage.setItem('music_master_nt_input_mode_device_v1', mode); } catch (e) {}
          this._syncInputModeUI();
          if (this.micActive) {
            this.stopMic();
            this.startMic();
          }
        });
      });
      this._syncInputModeUI();

      // Optional Quick Note-Name Pad (for silent practice or quick taps when keyboard is hidden)
      let pendingAcc = 0;
      const accFlatBtn = document.getElementById('nt-vpad-flat');
      const accSharpBtn = document.getElementById('nt-vpad-sharp');
      const syncAccBtns = () => {
        if (accFlatBtn) accFlatBtn.classList.toggle('active-pill', pendingAcc === -1);
        if (accSharpBtn) accSharpBtn.classList.toggle('active-pill', pendingAcc === 1);
      };
      if (accFlatBtn) {
        accFlatBtn.addEventListener('click', () => {
          pendingAcc = (pendingAcc === -1) ? 0 : -1;
          syncAccBtns();
        });
      }
      if (accSharpBtn) {
        accSharpBtn.addEventListener('click', () => {
          pendingAcc = (pendingAcc === 1) ? 0 : 1;
          syncAccBtns();
        });
      }
      document.querySelectorAll('[data-nt-vletter]').forEach(btn => {
        const tapLetter = () => {
          const basePc = Number(btn.getAttribute('data-nt-vletter'));
          const letter = btn.textContent.trim();
          const pc = (basePc + pendingAcc + 12) % 12;
          const accSym = pendingAcc === 1 ? '♯' : (pendingAcc === -1 ? '♭' : '');
          pendingAcc = 0;
          syncAccBtns();
          this.submitSpokenNote(pc, letter + accSym);
        };
        if (typeof global.bindInstantTap === 'function') global.bindInstantTap(btn, tapLetter);
        else btn.addEventListener('click', tapLetter);
      });
    },

    syncOptionButtons() {
      const octBtn = document.getElementById('nt-octave-mode');
      if (octBtn) {
        octBtn.classList.toggle('active-pill', this.exactOctave);
        octBtn.textContent = this.exactOctave ? 'Exact Octave: ON' : 'Exact Octave: OFF';
      }

      const cGuidesBtn = document.getElementById('nt-c-guides');
      if (cGuidesBtn) {
        cGuidesBtn.classList.toggle('active-pill', this.showCGuides);
        cGuidesBtn.textContent = this.showCGuides ? 'C1–C7 Guides: ON' : 'C1–C7 Guides: OFF';
      }

      const waitBtn = document.getElementById('nt-wait-btn');
      if (waitBtn) {
        waitBtn.classList.toggle('active-pill', this.waitForAnswer);
        waitBtn.textContent = this.waitForAnswer ? 'Wait For Answer: ON' : 'Wait For Answer: OFF';
      }

      const speedSlider = document.getElementById('nt-speed');
      const speedVal = document.getElementById('nt-speed-val');
      const timerWrap = document.getElementById('nt-timer-slider-wrap');
      if (speedSlider) speedSlider.value = String(this.noteTimeSec);
      if (speedVal) {
        speedVal.textContent = this.waitForAnswer ? '∞ (Waiting)' : formatDuration(this.noteTimeSec);
      }
      if (timerWrap) {
        timerWrap.style.opacity = this.waitForAnswer ? '0.52' : '1';
      }

      if (this.waitForAnswer || !this.running || !this.currentNotes.length) {
        this._updateCountdownUI(null);
      }
    },

    _clearTimers() {
      clearTimeout(this.nextTimer);
      clearTimeout(this.timeoutTimer);
      clearInterval(this.countdownInterval);
      clearTimeout(this.wrongFlashTimer);
      this.nextTimer = null;
      this.timeoutTimer = null;
      this.countdownInterval = null;
      this.wrongFlashTimer = null;
    },

    _updateCountdownUI(remainingMs) {
      const fill = document.getElementById('nt-timer-fill');
      const badge = document.getElementById('nt-countdown-badge');
      if (!fill || !badge) return;

      if (remainingMs === null || this.waitForAnswer || !this.running || !this.currentNotes.length) {
        fill.style.width = '0%';
        badge.style.display = 'none';
        return;
      }

      const totalMs = this.noteTimeSec * 1000;
      const pct = Math.max(0, Math.min(100, (remainingMs / totalMs) * 100));
      fill.style.width = `${pct.toFixed(1)}%`;
      fill.style.background = pct < 25 ? '#ef4444' : (pct < 50 ? '#f59e0b' : 'var(--accent)');
      const secsLeft = Math.max(0, Math.ceil(remainingMs / 1000));
      badge.textContent = `⏱ ${formatCountdown(secsLeft)} left`;
      badge.style.display = 'inline-block';
    },

    getCandidatePool() {
      const minM = (this.rangeLowOct + 1) * 12;  // C1 = 24 .. C6 = 84
      const maxM = (this.rangeHighOct + 1) * 12; // C2 = 36 .. C7 = 96
      const pool = [];
      for (let m = minM; m <= maxM; m++) {
        const pc = m % 12;
        if (!this.includeAccidentals && !NATURAL_PCS.has(pc)) continue;
        pool.push(m);
      }
      return pool.length ? pool : [60];
    },

    _ensureKeyboardCoversPool() {
      if (!this.piano || typeof this.piano.ensureMidiVisible !== 'function') return;
      const pool = this.getCandidatePool();
      if (pool.length) {
        this.piano.ensureMidiVisible([pool[0], pool[pool.length - 1]], true);
      }
    },

    _syncPauseBtn() {
      const pauseBtn = document.getElementById('nt-pause-resume');
      if (!pauseBtn) return;
      if (!this.running) {
        pauseBtn.style.display = 'none';
        pauseBtn.textContent = '⏸ Pause';
        pauseBtn.classList.add('btn-amber');
        pauseBtn.classList.remove('btn-green');
        return;
      }
      pauseBtn.style.display = '';
      if (this.paused) {
        pauseBtn.textContent = '▶ Resume';
        pauseBtn.classList.remove('btn-amber');
        pauseBtn.classList.add('btn-green');
      } else {
        pauseBtn.textContent = '⏸ Pause';
        pauseBtn.classList.add('btn-amber');
        pauseBtn.classList.remove('btn-green');
      }
    },

    start() {
      this.running = true;
      this.paused = false;
      this.remainingMsOnPause = null;
      this.pendingNextOnPause = false;
      this._clearTimers();

      const btn = document.getElementById('nt-start-stop');
      btn.textContent = '■ Stop Trainer';
      btn.classList.remove('btn-green');
      btn.classList.add('btn-danger');
      this._syncPauseBtn();

      this._ensureKeyboardCoversPool();
      this.setFeedback('Watch the Grand Staff — play the matching note(s) on your MIDI keyboard or screen!', '');
      this.piano.setNotes([], null, false, { mode: 'exact' });
      this.spawnNextNote();
    },

    pause() {
      if (!this.running || this.paused) return;
      this.paused = true;
      if (this.currentNotes.length && !this.waitForAnswer && this.noteDeadline > 0) {
        this.remainingMsOnPause = Math.max(250, this.noteDeadline - performance.now());
      } else {
        this.remainingMsOnPause = null;
      }
      this.pendingNextOnPause = !this.currentNotes.length;
      this._clearTimers();
      this._syncPauseBtn();
      this.setFeedback('⏸ Paused — tap ▶ Resume to continue.', 'warn');
    },

    resume() {
      if (!this.running || !this.paused) return;
      this.paused = false;
      const rem = this.remainingMsOnPause;
      const needNext = this.pendingNextOnPause || !this.currentNotes.length;
      this.remainingMsOnPause = null;
      this.pendingNextOnPause = false;
      this._syncPauseBtn();

      if (needNext) {
        this.setFeedback('Resumed — watch the Grand Staff!', '');
        this.spawnNextNote();
      } else {
        this.setFeedback('Resumed — play the matching note(s)!', '');
        this.armNoteTimeout(rem);
      }
    },

    stop() {
      this.running = false;
      this.paused = false;
      this.remainingMsOnPause = null;
      this.pendingNextOnPause = false;
      this._clearTimers();
      this.currentNotes = [];
      this.noteState = 'idle';
      this._updateCountdownUI(null);
      this._syncPauseBtn();

      const btn = document.getElementById('nt-start-stop');
      if (btn) {
        btn.textContent = '▶ Start Trainer';
        btn.classList.remove('btn-danger');
        btn.classList.add('btn-green');
      }
      this.setFeedback('Trainer stopped. Tap ▶ Start Trainer to begin.', '');
      if (this.piano) this.piano.setNotes([], null, false, { mode: 'exact' });
      this.renderStaff();
    },

    _resolveTargetCount() {
      if (this.noteCountMode === 'mix') {
        return 1 + Math.floor(Math.random() * 4); // 1..4
      }
      return Math.max(1, Math.min(4, Number(this.noteCountMode) || 1));
    },

    spawnNextNote() {
      if (!this.running) return;
      this._clearTimers();

      const pool = this.getCandidatePool();
      const count = this._resolveTargetCount();
      const preferFlat = this.includeAccidentals ? (Math.random() < 0.5) : false;

      let chosenItems = [];
      for (let tries = 0; tries < 8; tries++) {
        chosenItems = [];
        const used = new Set();

        const minM = (this.rangeLowOct + 1) * 12;
        const maxM = (this.rangeHighOct + 1) * 12;
        const bassPool = pool.filter(m => m < 60);
        const trebPool = pool.filter(m => m >= 60);
        const isDualStaff = bassPool.length > 0 && trebPool.length > 0;

        if (count === 1) {
          const m = pickRandom(pool);
          let clef = 'treble';
          if (maxM <= 60) clef = 'bass';
          else if (minM >= 60) clef = 'treble';
          else if (m < 60) clef = 'bass';
          else if (m > 60) clef = 'treble';
          else clef = Math.random() < 0.5 ? 'treble' : 'bass';
          chosenItems.push({ midi: m, clef, preferFlat, matched: false });
        } else if (isDualStaff) {
          let nBass = 1;
          let nTreb = count - 1;
          if (count === 4) { nBass = 2; nTreb = 2; }
          else if (count === 3) {
            if (Math.random() < 0.5) { nBass = 1; nTreb = 2; }
            else { nBass = 2; nTreb = 1; }
          }
          const bNotes = pickHandNotes(bassPool, nBass, 14, used);
          bNotes.forEach(m => { used.add(m); chosenItems.push({ midi: m, clef: 'bass', preferFlat, matched: false }); });
          const tNotes = pickHandNotes(trebPool, nTreb, 14, used);
          tNotes.forEach(m => { used.add(m); chosenItems.push({ midi: m, clef: 'treble', preferFlat, matched: false }); });
        } else {
          const clef = (maxM <= 60) ? 'bass' : 'treble';
          const notes = pickHandNotes(pool, count, 14, used);
          notes.forEach(m => {
            chosenItems.push({ midi: m, clef, preferFlat, matched: false });
          });
        }

        chosenItems.sort((a, b) => a.midi - b.midi);
        const sig = chosenItems.map(x => `${x.midi}:${x.clef}`).join(',');
        if (sig !== this.lastSignature || pool.length <= count) {
          this.lastSignature = sig;
          break;
        }
      }

      this.currentNotes = chosenItems;
      this.noteState = 'active';
      if (this.piano) {
        this.piano.setNotes([], null, preferFlat, { mode: 'exact' });
        if (typeof this.piano.centerOnMidi === 'function') {
          this.piano.centerOnMidi(60);
        }
      }
      this.renderStaff();
      this.armNoteTimeout();
    },

    armNoteTimeout(customMs) {
      clearTimeout(this.timeoutTimer);
      clearInterval(this.countdownInterval);
      this.timeoutTimer = null;
      this.countdownInterval = null;

      if (!this.running || this.paused || !this.currentNotes.length || this.waitForAnswer) {
        if (!this.paused) this._updateCountdownUI(null);
        return;
      }

      const durMs = (typeof customMs === 'number' && customMs > 0) ? customMs : (this.noteTimeSec * 1000);
      this.noteDeadline = performance.now() + durMs;
      this._updateCountdownUI(durMs);

      this.countdownInterval = setInterval(() => {
        if (!this.running || this.paused || !this.currentNotes.length || this.waitForAnswer) {
          clearInterval(this.countdownInterval);
          if (!this.paused) this._updateCountdownUI(null);
          return;
        }
        const rem = Math.max(0, this.noteDeadline - performance.now());
        this._updateCountdownUI(rem);
      }, 100);

      this.timeoutTimer = setTimeout(() => {
        clearInterval(this.countdownInterval);
        this._updateCountdownUI(null);
        if (!this.running || this.paused || !this.currentNotes.length || this.waitForAnswer) return;

        const missedNames = this.currentNotes
          .map(n => global.Theory.midiToName(n.midi, n.preferFlat))
          .join(' + ');
        this.wrongCount++;
        this.streak = 0;
        global.PianoAudio.playBuzz();
        this.setFeedback(`⏱ Time's up — target was ${missedNames}`, 'err');
        this.updateScoreUI();

        this.currentNotes = [];
        this.noteState = 'idle';
        this.renderStaff();
        this.nextTimer = setTimeout(() => this.spawnNextNote(), 850);
      }, durMs);
    },

    isMatch(playedMidi, targetMidi) {
      if (!this.exactOctave) {
        return ((playedMidi % 12) + 12) % 12 === ((targetMidi % 12) + 12) % 12;
      }
      if (playedMidi === targetMidi) return true;
      const isGuitar = global.AppState && (global.AppState.instrument === 'guitar' || global.AppState.instrument === 'banjo');
      if (isGuitar && (playedMidi + 12 === targetMidi || playedMidi - 12 === targetMidi)) {
        return true;
      }
      return false;
    },

    _completeRound() {
      const names = this.currentNotes
        .map(n => this.exactOctave
          ? global.Theory.midiToName(n.midi, n.preferFlat)
          : global.Theory.pcName(n.midi % 12, n.preferFlat))
        .join(' + ');

      this._clearTimers();
      this._updateCountdownUI(null);
      this.rightCount++;
      this.streak++;
      this.noteState = 'correct';
      this.updateScoreUI();
      global.PianoAudio.playChime();
      this.setFeedback(`✔ Correct! ${names}${this.streak >= 3 ? ` · 🔥 ${this.streak} in a row!` : ''}`, 'ok');

      const preferFlat = this.currentNotes[0] ? this.currentNotes[0].preferFlat : false;
      this.currentNotes = [];
      this.renderStaff();
      if (this.piano) this.piano.setNotes([], null, preferFlat, { mode: 'exact' });

      this.nextTimer = setTimeout(() => this.spawnNextNote(), 650);
    },

    _triggerWrong(playedMidi) {
      const preferFlat = this.currentNotes[0] ? this.currentNotes[0].preferFlat : false;
      const playedName = this.exactOctave
        ? global.Theory.midiToName(playedMidi, preferFlat)
        : global.Theory.pcName(playedMidi % 12, preferFlat);

      this.wrongCount++;
      this.streak = 0;
      this.noteState = 'wrong';
      this.updateScoreUI();
      global.PianoAudio.playBuzz();
      this.setFeedback(`✕ Wrong — you played ${playedName}. Try again!`, 'err');
      this.renderStaff();

      clearTimeout(this.wrongFlashTimer);
      this.wrongFlashTimer = setTimeout(() => {
        if (this.currentNotes.length && this.noteState === 'wrong') {
          this.noteState = 'active';
          this.renderStaff();
        }
      }, 420);
    },

    // USB-C / Web MIDI Handler (supports single note & simultaneous multi-note chords!)
    handleMidiEvent(evt) {
      if (evt && evt.type === 'statechange') {
        this._midiKbdOverride = null;
        if (typeof this.syncKeyboardVisibility === 'function') this.syncKeyboardVisibility();
        return;
      }
      if (!global.MidiInput || !global.MidiInput.isTabActive('tab-notes-trainer')) return;
      if (!this.running || this.paused || !this.currentNotes.length || this.noteState === 'correct') return;

      if (evt.type === 'noteon') {
        const playedMidi = evt.note;
        const matchesAny = this.currentNotes.some(t => this.isMatch(playedMidi, t.midi));
        if (!matchesAny) {
          this._triggerWrong(playedMidi);
          return;
        }

        // Single note: instant win
        if (this.currentNotes.length === 1) {
          this.currentNotes[0].matched = true;
          this._completeRound();
          return;
        }

        // Multi-note: mark every target note currently held down (or just struck) as matched
        const heldArr = Array.from(evt.held || [playedMidi]);
        const hasWrongHeld = heldArr.some(hm => !this.currentNotes.some(t => this.isMatch(hm, t.midi)));

        this.currentNotes.forEach(t => {
          if (heldArr.some(hm => this.isMatch(hm, t.midi))) {
            t.matched = true;
          }
        });

        const matchedCnt = this.currentNotes.filter(t => t.matched).length;
        if (!hasWrongHeld && matchedCnt === this.currentNotes.length) {
          this._completeRound();
        } else {
          this.noteState = 'active';
          this.setFeedback(`🎹 ${matchedCnt} of ${this.currentNotes.length} notes matched — hold the remaining note(s)!`, '');
          this.renderStaff();
        }
      } else if (evt.type === 'noteoff' || evt.type === 'sustainoff') {
        // Keep visual staff in sync if user lifts keys before completing a multi-note chord
        if (this.currentNotes.length > 1 && this.noteState !== 'correct') {
          const heldArr = Array.from(evt.held || []);
          this.currentNotes.forEach(t => {
            t.matched = heldArr.some(hm => this.isMatch(hm, t.midi));
          });
          this.renderStaff();
        }
      }
    },

    // On-screen keyboard tap or Live Mic handler
    handlePlayedMidi(playedMidi, source) {
      if (!this.running || this.paused || !this.currentNotes.length || this.noteState === 'correct') return;

      // Find an unmatched target that matches playedMidi (or any matching target)
      let hitTarget = this.currentNotes.find(t => !t.matched && this.isMatch(playedMidi, t.midi));
      if (!hitTarget) {
        hitTarget = this.currentNotes.find(t => this.isMatch(playedMidi, t.midi));
      }

      if (!hitTarget) {
        this._triggerWrong(playedMidi);
        return;
      }

      hitTarget.matched = true;
      const matchedCnt = this.currentNotes.filter(t => t.matched).length;

      if (matchedCnt === this.currentNotes.length) {
        this._completeRound();
      } else {
        this.noteState = 'active';
        const matchedMidis = this.currentNotes.filter(t => t.matched).map(t => t.midi);
        const preferFlat = this.currentNotes[0] ? this.currentNotes[0].preferFlat : false;
        if (this.piano) {
          this.piano.setNotes(matchedMidis, null, preferFlat, { mode: 'exact' });
        }
        this.setFeedback(`✔ ${matchedCnt} of ${this.currentNotes.length} notes matched — tap the remaining note(s)!`, '');
        this.renderStaff();
      }
    },

    setFeedback(msg, cls) {
      const el = document.getElementById('nt-feedback');
      if (!el) return;
      el.textContent = msg;
      el.className = 'feedback-banner' + (cls ? ' ' + cls : '');
    },

    updateScoreUI() {
      const rightEl = document.getElementById('nt-score-right');
      const wrongEl = document.getElementById('nt-score-wrong');
      const accEl   = document.getElementById('nt-score-acc');
      const strEl   = document.getElementById('nt-score-streak');
      const total = this.rightCount + this.wrongCount;
      const acc = total ? Math.round((this.rightCount / total) * 100) : 0;
      if (rightEl) rightEl.textContent = String(this.rightCount);
      if (wrongEl) wrongEl.textContent = String(this.wrongCount);
      if (accEl)   accEl.textContent = total ? `${acc}%` : '—';
      if (strEl)   strEl.textContent = String(this.streak);
    },

    renderStaff() {
      const box = document.getElementById('nt-staff-svg');
      if (!box) return;

      const W = 540;
      const H = 310;
      const stepPx = 5.2;
      const trebleBottomY = 124; // E4 (step 30) -> F5 (38)=82.4, C7 (49)=25.2, C4 (28)=134.4
      const bassBottomY   = 224; // G2 (step 18) -> A3 (26)=182.4, C4 (28)=172.0, C1 (7)=281.2
      const leftBarX = 42;
      const rightBarX = this.showCGuides ? 474 : (W - 22);
      const nxBase = this.showCGuides ? 268 : 286;

      const yForTreble = (step) => trebleBottomY - (step - 30) * stepPx;
      const yForBass   = (step) => bassBottomY   - (step - 18) * stepPx;

      let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" style="max-width:540px;height:auto;display:block;margin:0 auto;">`;

      const topLineY = trebleBottomY - 8 * stepPx;
      s += `<line x1="${leftBarX}" y1="${topLineY}" x2="${leftBarX}" y2="${bassBottomY}" stroke="#0f172a" stroke-width="2.6"/>`;
      s += `<line x1="${rightBarX}" y1="${topLineY}" x2="${rightBarX}" y2="${bassBottomY}" stroke="#0f172a" stroke-width="2"/>`;

      for (let i = 0; i < 5; i++) {
        const y = trebleBottomY - i * (stepPx * 2);
        s += `<line x1="${leftBarX}" y1="${y}" x2="${rightBarX}" y2="${y}" stroke="#334155" stroke-width="1.3"/>`;
      }
      for (let i = 0; i < 5; i++) {
        const y = bassBottomY - i * (stepPx * 2);
        s += `<line x1="${leftBarX}" y1="${y}" x2="${rightBarX}" y2="${y}" stroke="#334155" stroke-width="1.3"/>`;
      }

      s += `<text x="52" y="${trebleBottomY - 5}" font-size="50" fill="#0f172a" font-family="serif">𝄞</text>`;
      s += `<text x="52" y="${bassBottomY - 11}" font-size="40" fill="#0f172a" font-family="serif">𝄢</text>`;

      // C1–C7 Octave Reference Indicators next to the staff & off-staff ledger zones
      if (this.showCGuides) {
        const noteYs = this.currentNotes.map(n => {
          const p = midiToStaffPos(n.midi, n.preferFlat);
          return n.clef === 'treble' ? yForTreble(p.step) : yForBass(p.step);
        });

        const singleBass = this.currentNotes.length === 1 && this.currentNotes[0].clef === 'bass';
        const singleTreb = this.currentNotes.length === 1 && this.currentNotes[0].clef === 'treble';
        const c4Y = singleBass ? yForBass(28) : (singleTreb ? yForTreble(28) : Math.round((yForTreble(28) + yForBass(28)) / 2));

        const cMarkers = [
          { label: 'C7', y: yForTreble(49), offStaff: true },
          { label: 'C6', y: yForTreble(42), offStaff: true },
          { label: 'C5', y: yForTreble(35), offStaff: false },
          { label: 'C4', y: c4Y,            offStaff: true },
          { label: 'C3', y: yForBass(21),   offStaff: false },
          { label: 'C2', y: yForBass(14),   offStaff: true },
          { label: 'C1', y: yForBass(7),    offStaff: true }
        ];

        cMarkers.forEach((m) => {
          const isNear = noteYs.some(ny => Math.abs(ny - m.y) <= (stepPx * 4.5));
          const strokeCol = isNear ? '#0284c7' : '#94a3b8';
          const pillFill  = isNear ? '#0284c7' : (m.offStaff ? '#e2e8f0' : '#f1f5f9');
          const pillStroke = isNear ? '#0369a1' : '#94a3b8';
          const textCol   = isNear ? '#ffffff' : '#334155';

          if (m.offStaff) {
            s += `<line x1="${nxBase + 26}" y1="${m.y}" x2="${rightBarX + 8}" y2="${m.y}" stroke="${strokeCol}" stroke-width="${isNear ? '1.3' : '1'}" stroke-dasharray="3 4" opacity="${isNear ? '0.85' : '0.55'}"/>`;
          } else {
            s += `<line x1="${rightBarX}" y1="${m.y}" x2="${rightBarX + 8}" y2="${m.y}" stroke="${strokeCol}" stroke-width="1.3"/>`;
          }

          s += `<rect x="${rightBarX + 9}" y="${m.y - 8.5}" width="32" height="17" rx="5" fill="${pillFill}" stroke="${pillStroke}" stroke-width="1"/>`;
          s += `<text x="${rightBarX + 25}" y="${m.y + 3.8}" text-anchor="middle" font-size="10.5" font-weight="800" fill="${textCol}">${m.label}</text>`;
        });
      }

      if (this.currentNotes.length) {
        const drawClefGroup = (clef) => {
          const items = this.currentNotes
            .filter(n => n.clef === clef)
            .map(n => Object.assign({}, n, midiToStaffPos(n.midi, n.preferFlat)))
            .sort((a, b) => a.step - b.step);
          if (!items.length) return;

          const minLine = clef === 'treble' ? 30 : 18;
          const maxLine = clef === 'treble' ? 38 : 26;
          const midLine = clef === 'treble' ? 34 : 22;

          let prevStep = -999;
          let shifted = false;
          let accCol = 0;

          items.forEach((it) => {
            const y = clef === 'treble' ? yForTreble(it.step) : yForBass(it.step);
            shifted = (it.step - prevStep === 1 && !shifted);
            const nx = nxBase + (shifted ? 15 : 0);
            prevStep = it.step;

            let color = (clef === 'bass' && this.currentNotes.length > 1) ? '#d97706' : '#0284c7';
            if (it.matched) color = '#16a34a';
            else if (this.noteState === 'wrong') color = '#dc2626';

            if (it.step < minLine) {
              for (let st = minLine - 2; st >= it.step; st -= 2) {
                const ly = clef === 'treble' ? yForTreble(st) : yForBass(st);
                s += `<line x1="${nx - 16}" y1="${ly}" x2="${nx + 16}" y2="${ly}" stroke="#0f172a" stroke-width="1.5"/>`;
              }
            } else if (it.step > maxLine) {
              for (let st = maxLine + 2; st <= it.step; st += 2) {
                const ly = clef === 'treble' ? yForTreble(st) : yForBass(st);
                s += `<line x1="${nx - 16}" y1="${ly}" x2="${nx + 16}" y2="${ly}" stroke="#0f172a" stroke-width="1.5"/>`;
              }
            }

            if (it.acc) {
              const ax = nxBase - 24 - (accCol % 2) * 15;
              accCol++;
              s += `<text x="${ax}" y="${y + 6.5}" font-size="20" font-weight="800" fill="${color}">${it.acc}</text>`;
            }

            s += `<ellipse cx="${nx}" cy="${y}" rx="8.4" ry="5.8" transform="rotate(-18 ${nx} ${y})" fill="${color}" stroke="#0f172a" stroke-width="1.2"/>`;

            // Draw stem cleanly for single note in this clef (for multi-note chords in same clef, draw shared stem)
            if (items.length === 1) {
              if (it.step >= midLine) {
                s += `<line x1="${nx - 7.5}" y1="${y + 2}" x2="${nx - 7.5}" y2="${y + 34}" stroke="#0f172a" stroke-width="1.9"/>`;
              } else {
                s += `<line x1="${nx + 7.5}" y1="${y - 2}" x2="${nx + 7.5}" y2="${y - 34}" stroke="#0f172a" stroke-width="1.9"/>`;
              }
            }
          });

          // Shared chord stem when 2+ notes appear in the same clef
          if (items.length > 1) {
            const lowY = clef === 'treble' ? yForTreble(items[0].step) : yForBass(items[0].step);
            const highY = clef === 'treble' ? yForTreble(items[items.length - 1].step) : yForBass(items[items.length - 1].step);
            const avgStep = (items[0].step + items[items.length - 1].step) / 2;
            if (avgStep >= midLine) {
              s += `<line x1="${nxBase - 7.5}" y1="${highY + 2}" x2="${nxBase - 7.5}" y2="${lowY + 32}" stroke="#0f172a" stroke-width="1.9"/>`;
            } else {
              s += `<line x1="${nxBase + 7.5}" y1="${lowY - 2}" x2="${nxBase + 7.5}" y2="${highY - 32}" stroke="#0f172a" stroke-width="1.9"/>`;
            }
          }
        };

        drawClefGroup('treble');
        drawClefGroup('bass');
      } else if (!this.running) {
        s += `<text x="${nxBase}" y="158" text-anchor="middle" font-size="13.5" font-weight="700" fill="#64748b">Blank Grand Staff (C1–C7) — Tap ▶ Start Trainer to begin</text>`;
      }

      s += '</svg>';
      box.innerHTML = s;
    },

    // Spoken Note Parser (accepts "E", "C sharp", "B flat", "D flat", "F#", "Bb", plus phonetic homophones)
    _parseSpokenNotes(rawText) {
      if (!rawText) return [];
      let s = String(rawText).toLowerCase()
        .replace(/[.,!?;:"'()]/g, ' ')
        .replace(/-/g, ' ')
        .replace(/♯/g, ' sharp ')
        .replace(/#/g, ' sharp ')
        .replace(/♭/g, ' flat ')
        .replace(/\s+/g, ' ')
        .trim();
      if (!s) return [];

      s = s.replace(/\b([a-g])b\b/g, '$1 flat');
      s = s.replace(/\b([a-g])[1-7]\b/g, '$1');

      const letterMap = {
        c: 0, see: 0, sea: 0, si: 0,
        d: 2, dee: 2, de: 2,
        e: 4, ee: 4,
        f: 5, eff: 5, ef: 5,
        g: 7, gee: 7, ji: 7,
        a: 9, ay: 9, eh: 9, hey: 9,
        b: 11, bee: 11, be: 11
      };
      const letterChar = { 0: 'C', 2: 'D', 4: 'E', 5: 'F', 7: 'G', 9: 'A', 11: 'B' };
      const words = s.split(' ');
      const results = [];

      for (let i = 0; i < words.length; i++) {
        const w = words[i];
        if (letterMap[w] === undefined) continue;
        let basePc = letterMap[w];
        let label = letterChar[basePc];
        const next = words[i + 1] || '';
        if (next === 'sharp' || next === 'sharps') {
          basePc = (basePc + 1) % 12;
          label += '♯';
          i++;
        } else if (next === 'flat' || next === 'flats') {
          basePc = (basePc + 11) % 12;
          label += '♭';
          i++;
        } else if (next === 'natural') {
          i++;
        }
        results.push({ pc: basePc, label });
      }
      return results;
    },

    _setVoiceHeard(msg) {
      const el = document.getElementById('nt-voice-heard');
      if (el) el.textContent = msg;
    },

    submitSpokenNote(pc, spokenLabel) {
      this._setVoiceHeard(`Heard: ${spokenLabel}`);
      if (!this.running) {
        this.start();
        return;
      }
      if (this.paused || !this.currentNotes.length || this.noteState === 'correct') return;

      const now = performance.now();
      if (this.lastVoiceToken === `${pc}:${spokenLabel}` && (now - this.lastVoiceAnswerAt) < 420) {
        return;
      }
      this.lastVoiceToken = `${pc}:${spokenLabel}`;
      this.lastVoiceAnswerAt = now;

      const target = this.currentNotes.find(t => !t.matched && ((t.midi % 12) + 12) % 12 === pc);
      if (!target) {
        const already = this.currentNotes.some(t => ((t.midi % 12) + 12) % 12 === pc);
        if (already) return;
        this.wrongCount++;
        this.streak = 0;
        this.noteState = 'wrong';
        this.updateScoreUI();
        global.PianoAudio.playBuzz();
        this.setFeedback(`✕ Wrong — heard ${spokenLabel}. Try again!`, 'err');
        this.renderStaff();
        clearTimeout(this.wrongFlashTimer);
        this.wrongFlashTimer = setTimeout(() => {
          if (this.currentNotes.length && this.noteState === 'wrong') {
            this.noteState = 'active';
            this.renderStaff();
          }
        }, 420);
        return;
      }

      target.matched = true;
      const matchedCnt = this.currentNotes.filter(t => t.matched).length;
      if (matchedCnt === this.currentNotes.length) {
        this._completeRound();
      } else {
        this.noteState = 'active';
        global.PianoAudio.playChime();
        this.setFeedback(`✔ Got ${spokenLabel} (${matchedCnt}/${this.currentNotes.length}) — say the next note!`, 'ok');
        this.renderStaff();
      }
    },

    _isIPadOrMidiWeb() {
      const ua = (global.navigator && global.navigator.userAgent) ? global.navigator.userAgent : '';
      const isIOS = /iPad|iPhone|iPod/i.test(ua);
      const isIPadOSDesktopUA = /Macintosh/i.test(ua) && global.navigator && global.navigator.maxTouchPoints > 1;
      const isMidiWeb = /MIDIWeb/i.test(ua);
      return isIOS || isIPadOSDesktopUA || isMidiWeb;
    },

    _hasNativeSpeechAPI() {
      return Boolean(global.SpeechRecognition || global.webkitSpeechRecognition) && !this._isIPadOrMidiWeb();
    },

    _resolveInputMode() {
      if (this.inputModePref === 'notepad') return 'notepad';
      if (this.inputModePref === 'voice') return 'voice';
      return this._hasNativeSpeechAPI() ? 'voice' : 'notepad';
    },

    _syncInputModeUI() {
      const resolved = this._resolveInputMode();
      document.querySelectorAll('[data-nt-input-mode]').forEach(btn => {
        btn.classList.toggle('active-pill', btn.getAttribute('data-nt-input-mode') === this.inputModePref);
      });
      const btn = document.getElementById('nt-mic-btn');
      if (btn) {
        if (this.micActive) {
          btn.textContent = resolved === 'voice' ? '🎤 Voice Mode: ON' : '🔤 Note Pad: ON';
          btn.classList.add('btn-danger');
        } else {
          btn.textContent = resolved === 'voice' ? '🎤 Voice Mode: OFF' : '🔤 Note Pad: OFF';
          btn.classList.remove('btn-danger');
        }
      }
    },

    // Device-Aware Input Mode (Continuous Web Speech on Android/Desktop, clean Note-Name Pad on iPadOS / MIDIWeb)
    startMic() {
      const panel = document.getElementById('nt-voice-panel');
      const statusBadge = document.getElementById('nt-voice-mode-badge');
      const resolved = this._resolveInputMode();

      this.micActive = true;
      this._syncInputModeUI();
      if (panel) panel.style.display = 'block';
      if (typeof this.syncKeyboardVisibility === 'function') this.syncKeyboardVisibility();
      if (!this.running) this.start();

      if (resolved === 'notepad') {
        this.speechSupported = false;
        if (statusBadge) statusBadge.textContent = '🔤 Note-Name Pad';
        this._setVoiceHeard('Tap any letter (or ♭ / ♯ first) — keyboard stays hidden.');
        this.setFeedback('Note-Name Pad active — tap C–B (or ♭/♯ before a letter) with no octave needed.', 'ok');
        return;
      }

      const SpeechRec = global.SpeechRecognition || global.webkitSpeechRecognition;
      if (SpeechRec) {
        try {
          const rec = new SpeechRec();
          rec.lang = 'en-US';
          rec.continuous = true;
          rec.interimResults = true;
          rec.maxAlternatives = 3;

          let lastProcessedTranscript = '';
          rec.onstart = () => {
            this.speechSupported = true;
            if (global.PianoAudio && typeof global.PianoAudio.setMicActive === 'function') {
              global.PianoAudio.setMicActive(true, 'notes-trainer');
            }
            if (statusBadge) statusBadge.textContent = '🎤 Live Voice Active';
            this._setVoiceHeard('Listening continuously… say "E", "C sharp", "B flat", etc.');
            this.setFeedback('Voice Mode active — say the note name on the staff (no octave needed).', 'ok');
          };

          rec.onresult = (event) => {
            if (!this.micActive) return;
            for (let i = event.resultIndex; i < event.results.length; i++) {
              const res = event.results[i];
              let matched = false;
              for (let a = 0; a < res.length; a++) {
                const t = (res[a].transcript || '').trim();
                if (!t) continue;
                const parsed = this._parseSpokenNotes(t);
                if (parsed.length) {
                  const sig = `${i}:${parsed.map(p => p.label).join(',')}`;
                  if (sig !== lastProcessedTranscript) {
                    lastProcessedTranscript = sig;
                    const last = parsed[parsed.length - 1];
                    this.submitSpokenNote(last.pc, last.label);
                  }
                  matched = true;
                  break;
                }
              }
              if (!matched && res[0] && res[0].transcript) {
                this._setVoiceHeard(`Heard: "${res[0].transcript.trim()}"`);
              }
            }
          };

          rec.onerror = (ev) => {
            const code = ev && ev.error ? ev.error : 'unavailable';
            if (code === 'not-allowed' || code === 'service-not-allowed' || code === 'audio-capture' || code === 'network') {
              this.speechSupported = false;
              if (statusBadge) statusBadge.textContent = '🔤 Note-Name Pad (Voice Unavailable)';
              this._setVoiceHeard('Continuous speech unavailable in this browser — use the Note-Name Pad below.');
            }
          };

          rec.onend = () => {
            if (this.micActive && this.speechSupported) {
              try { rec.start(); } catch (e) {}
            }
          };

          this.speechRec = rec;
          rec.start();
          return;
        } catch (e) {
          this.speechSupported = false;
        }
      }

      // Clean fallback to Note-Name Pad if browser lacks SpeechRecognition
      this.speechSupported = false;
      if (statusBadge) statusBadge.textContent = '🔤 Note-Name Pad';
      this._setVoiceHeard('Continuous voice not supported on this browser — use the Note-Name Pad below.');
      this.setFeedback('Note-Name Pad active — tap C–B (or ♭/♯ before a letter) with no octave needed.', 'ok');
    },

    stopMic() {
      this.micActive = false;
      this.speechSupported = false;
      if (global.PianoAudio && typeof global.PianoAudio.setMicActive === 'function') {
        global.PianoAudio.setMicActive(false, 'notes-trainer');
      }
      if (this.speechRec) {
        try { this.speechRec.onend = null; this.speechRec.stop(); } catch (e) {}
        this.speechRec = null;
      }

      this._syncInputModeUI();
      const panel = document.getElementById('nt-voice-panel');
      if (panel) panel.style.display = 'none';
      if (typeof this.syncKeyboardVisibility === 'function') this.syncKeyboardVisibility();
    },

    refreshNotation() {
      this.renderStaff();
    },

    render() {
      this.syncOptionButtons();
      this.updateScoreUI();
      this.renderStaff();
    }
  };

  global.NotesTrainerModule = NotesTrainerModule;
})(window);
