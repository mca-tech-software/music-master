/* Expandable Touch-Friendly C1-C7 Piano Keyboard + Interactive Guitar Fretboard (Capo, Finger #s, Left-Handed Flip) */
(function (global) {
  'use strict';

  const BLACK_PCS = new Set([1, 3, 6, 8, 10]);
  const GUITAR_LABEL_MODES = ['both', 'fingers', 'notes', 'off'];
  const PICK_SPEEDS = ['normal', 'slow', 'practice'];

  const VALID_INSTRUMENTS = ['piano', 'guitar', 'banjo', 'dulcimer'];

  function getGlobalInstrument() {
    const cur = global.AppState && global.AppState.instrument;
    return VALID_INSTRUMENTS.includes(cur) ? cur : 'piano';
  }

  function getGlobalCapo() {
    if (global.AppState && typeof global.AppState.guitarCapo === 'number') {
      return Math.max(0, Math.min(10, global.AppState.guitarCapo));
    }
    return 0;
  }

  function getGlobalCapoKey() {
    if (global.AppState && typeof global.AppState.guitarCapoKey === 'string') {
      return global.AppState.guitarCapoKey;
    }
    return '';
  }

  function getGlobalCapoMode() {
    const m = global.AppState && global.AppState.guitarCapoMode;
    return m === 'shapes' ? 'shapes' : 'transpose';
  }

  function getGlobalPickSpeed() {
    const s = global.AppState && global.AppState.pickSpeed;
    return PICK_SPEEDS.includes(s) ? s : 'normal';
  }

  function pickSpeedLabel(inst, speed) {
    const prefix = inst === 'banjo' ? 'Roll' : 'Pick';
    if (speed === 'slow') return `${prefix}: Slow`;
    if (speed === 'practice') return `${prefix}: Practice`;
    return `${prefix}: Normal`;
  }

  function getGlobalLeftHanded() {
    return Boolean(global.AppState && global.AppState.guitarLeftHanded);
  }

  function getGlobalGuitarLabelMode() {
    const m = global.AppState && global.AppState.guitarLabelMode;
    return GUITAR_LABEL_MODES.includes(m) ? m : 'both';
  }

  function guitarLabelButtonText(mode) {
    if (mode === 'both') return 'Show: Notes + #';
    if (mode === 'fingers') return 'Show: Fingers (1–4)';
    if (mode === 'notes') return 'Show: Notes Only';
    return 'Show: OFF';
  }

  class PianoKeyboard {
    constructor(containerEl, opts) {
      this.container = containerEl;
      this.onKeyClick = (opts && opts.onKeyClick) || null;
      this.lowOct = 1; // Always full C1–C7 range
      this.highOct = 6;
      this._hasInitialCentered = false;
      this.defaultMode = (opts && opts.mode) || 'chord'; // 'chord' | 'exact'
      this.currentMode = this.defaultMode;
      this.showLabels = true;
      this.activeNotes = new Set();
      this.bassNotes = new Set();
      this.midiNotes = new Set();
      this.preferFlat = false;
      this.voicings = [];
      this.voicingIdx = 0;
      this._strumTimers = [];

      PianoKeyboard._instances.push(this);
      this._buildShell();
      this.render();
    }

    static setGlobalInstrument(inst) {
      const next = VALID_INSTRUMENTS.includes(inst) ? inst : 'piano';
      if (global.AppState) {
        global.AppState.instrument = next;
        global.AppState.save();
      }
      if (typeof global.syncInstrumentUI === 'function') {
        global.syncInstrumentUI();
      }
      PianoKeyboard._instances.forEach(p => p.render());
    }

    static setGlobalCapo(capo, capoKey) {
      const c = Math.max(0, Math.min(10, Number(capo) || 0));
      if (global.AppState) {
        global.AppState.guitarCapo = c;
        global.AppState.guitarCapoKey = (capoKey !== undefined && capoKey !== null) ? String(capoKey) : '';
        global.AppState.save();
      }
      PianoKeyboard._instances.forEach(p => {
        p.voicingIdx = 0;
        p.render();
      });
    }

    static setGlobalCapoMode(mode) {
      const next = mode === 'shapes' ? 'shapes' : 'transpose';
      if (global.AppState) {
        global.AppState.guitarCapoMode = next;
        global.AppState.save();
      }
      PianoKeyboard._instances.forEach(p => {
        p.voicingIdx = 0;
        p.render();
      });
    }

    static setGlobalLeftHanded(val) {
      const lh = Boolean(val);
      if (global.AppState) {
        global.AppState.guitarLeftHanded = lh;
        global.AppState.save();
      }
      if (typeof global.syncInstrumentUI === 'function') {
        global.syncInstrumentUI();
      }
      PianoKeyboard._instances.forEach(p => p.render());
    }

    static cycleGlobalGuitarLabelMode() {
      const cur = getGlobalGuitarLabelMode();
      const next = GUITAR_LABEL_MODES[(GUITAR_LABEL_MODES.indexOf(cur) + 1) % GUITAR_LABEL_MODES.length];
      if (global.AppState) {
        global.AppState.guitarLabelMode = next;
        global.AppState.save();
      }
      PianoKeyboard._instances.forEach(p => p.render());
    }

    static cycleGlobalPickSpeed() {
      const cur = getGlobalPickSpeed();
      const next = PICK_SPEEDS[(PICK_SPEEDS.indexOf(cur) + 1) % PICK_SPEEDS.length];
      if (global.AppState) {
        global.AppState.pickSpeed = next;
        global.AppState.save();
      }
      PianoKeyboard._instances.forEach(p => p.render());
    }

    static syncAll() {
      PianoKeyboard._instances.forEach(p => p.render());
    }

    _buildShell() {
      this.container.innerHTML = '';
      this.wrap = document.createElement('div');
      this.wrap.className = 'piano-wrap';

      // Top Instrument Switcher + Context Toolbar
      this.toolbar = document.createElement('div');
      this.toolbar.className = 'piano-toolbar';

      // Instrument Switcher (always visible)
      const instGrp = document.createElement('div');
      instGrp.className = 'inst-switch-group';

      this.btnInstPiano = document.createElement('button');
      this.btnInstPiano.type = 'button';
      this.btnInstPiano.className = 'inst-pill';
      this.btnInstPiano.textContent = '🎹 Piano';
      this.btnInstPiano.addEventListener('click', () => PianoKeyboard.setGlobalInstrument('piano'));

      this.btnInstGuitar = document.createElement('button');
      this.btnInstGuitar.type = 'button';
      this.btnInstGuitar.className = 'inst-pill';
      this.btnInstGuitar.textContent = '🎸 Guitar';
      this.btnInstGuitar.addEventListener('click', () => PianoKeyboard.setGlobalInstrument('guitar'));

      this.btnInstBanjo = document.createElement('button');
      this.btnInstBanjo.type = 'button';
      this.btnInstBanjo.className = 'inst-pill';
      this.btnInstBanjo.textContent = '🪕 Banjo';
      this.btnInstBanjo.addEventListener('click', () => PianoKeyboard.setGlobalInstrument('banjo'));

      this.btnInstDulcimer = document.createElement('button');
      this.btnInstDulcimer.type = 'button';
      this.btnInstDulcimer.className = 'inst-pill';
      this.btnInstDulcimer.textContent = '🎼 Dulcimer';
      this.btnInstDulcimer.addEventListener('click', () => PianoKeyboard.setGlobalInstrument('dulcimer'));

      instGrp.append(this.btnInstPiano, this.btnInstGuitar, this.btnInstBanjo, this.btnInstDulcimer);

      // Piano-only toolbar info (Always C1–C7, slide horizontally)
      this.pianoControls = document.createElement('div');
      this.pianoControls.className = 'piano-toolbar-group';

      this.rangeBadge = document.createElement('span');
      this.rangeBadge.className = 'badge';
      this.rangeBadge.textContent = 'C1 – C7 (Slide to scroll)';

      this.pianoControls.append(this.rangeBadge);

      // Guitar-only toolbar controls (Capo for Key, Manual Capo Fret, LH Flip, Voicing, Strum)
      this.guitarControls = document.createElement('div');
      this.guitarControls.className = 'piano-toolbar-group guitar-controls';

      const keyWrap = document.createElement('label');
      this.capoKeyWrap = keyWrap;
      keyWrap.className = 'guitar-ctrl-label';
      keyWrap.textContent = 'Capo Key: ';
      this.capoKeySelect = document.createElement('select');
      this.capoKeySelect.className = 'select-input select-sm';
      this.capoKeySelect.title = 'Pick a musical key to automatically clamp the capo for easy open guitar shapes';
      const optManual = document.createElement('option');
      optManual.value = '';
      optManual.textContent = 'Manual / None';
      this.capoKeySelect.appendChild(optManual);
      if (global.GuitarEngine) {
        global.GuitarEngine.CAPO_KEY_PRESETS.forEach(p => {
          const o = document.createElement('option');
          o.value = String(p.pc);
          o.textContent = p.label;
          this.capoKeySelect.appendChild(o);
        });
      }
      this.capoKeySelect.addEventListener('change', () => {
        const val = this.capoKeySelect.value;
        if (val === '') {
          PianoKeyboard.setGlobalCapo(0, '');
        } else if (global.GuitarEngine) {
          const preset = global.GuitarEngine.CAPO_KEY_PRESETS.find(p => String(p.pc) === val);
          if (preset) PianoKeyboard.setGlobalCapo(preset.capo, val);
        }
      });
      keyWrap.appendChild(this.capoKeySelect);

      const fretWrap = document.createElement('label');
      fretWrap.className = 'guitar-ctrl-label';
      fretWrap.textContent = 'Capo: ';
      this.capoFretSelect = document.createElement('select');
      this.capoFretSelect.className = 'select-input select-sm';
      this.capoFretSelect.title = 'Place the full-bar capo clamp on any fret (Off to Fret 10)';
      for (let f = 0; f <= 10; f++) {
        const o = document.createElement('option');
        o.value = String(f);
        o.textContent = f === 0 ? 'Off (Open)' : `Fret ${f}`;
        this.capoFretSelect.appendChild(o);
      }
      this.capoFretSelect.addEventListener('change', () => {
        PianoKeyboard.setGlobalCapo(Number(this.capoFretSelect.value), '');
      });
      fretWrap.appendChild(this.capoFretSelect);

      this.btnLeftHanded = this._mkBtn('LH Flip: OFF', () => {
        PianoKeyboard.setGlobalLeftHanded(!getGlobalLeftHanded());
      });
      this.btnLeftHanded.title = 'Flip fretboard horizontally for left-handed guitarists';

      this.btnPrevVoicing = this._mkBtn('◀', () => {
        if (this.voicings.length > 1) {
          this.voicingIdx = (this.voicingIdx - 1 + this.voicings.length) % this.voicings.length;
          this.render();
        }
      });
      this.voicingBadge = document.createElement('span');
      this.voicingBadge.className = 'badge';
      this.voicingBadge.textContent = 'Voicing 1/1';
      this.btnNextVoicing = this._mkBtn('▶', () => {
        if (this.voicings.length > 1) {
          this.voicingIdx = (this.voicingIdx + 1) % this.voicings.length;
          this.render();
        }
      });

      this.btnCapoMode = this._mkBtn('Capo: Transpose', () => {
        const next = getGlobalCapoMode() === 'transpose' ? 'shapes' : 'transpose';
        PianoKeyboard.setGlobalCapoMode(next);
      });
      this.btnCapoMode.title = 'Transpose raises chord pitch by +capo semitones (like a real capo). Easy Shapes keeps concert pitch fixed and finds easier open shapes.';

      this.btnPickSpeed = this._mkBtn('Pick: Normal', () => {
        PianoKeyboard.cycleGlobalPickSpeed();
      });
      this.btnPickSpeed.title = 'Adjust note-by-note speed for Pick Strings / Banjo Roll (Normal 75ms · Slow 165ms · Practice 275ms)';

      this.guitarControls.append(
        keyWrap,
        fretWrap,
        this.btnCapoMode,
        this.btnPickSpeed,
        this.btnLeftHanded,
        this.btnPrevVoicing,
        this.voicingBadge,
        this.btnNextVoicing
      );

      // Right group (Context-aware Labels toggle)
      const rightGrp = document.createElement('div');
      rightGrp.className = 'piano-toolbar-group';

      this.lblBtn = this._mkBtn('Key Labels: ON', () => {
        if (getGlobalInstrument() === 'guitar' || getGlobalInstrument() === 'banjo') {
          PianoKeyboard.cycleGlobalGuitarLabelMode();
        } else {
          this.showLabels = !this.showLabels;
          this.render();
        }
      });
      rightGrp.appendChild(this.lblBtn);

      this.toolbar.append(instGrp, this.pianoControls, this.guitarControls, rightGrp);

      // Guitar Info Banner (Capo shape translation, open tuning, finger legend)
      this.guitarInfoBar = document.createElement('div');
      this.guitarInfoBar.className = 'guitar-info-bar';
      this.guitarInfoBar.style.display = 'none';

      // Scrollable Piano Container
      this.scrollEl = document.createElement('div');
      this.scrollEl.className = 'piano-scroll';

      this.keysEl = document.createElement('div');
      this.keysEl.className = 'piano-keys';
      this.scrollEl.appendChild(this.keysEl);

      // Scrollable Guitar / Banjo Container
      this.guitarScrollEl = document.createElement('div');
      this.guitarScrollEl.className = 'guitar-scroll';
      this.guitarScrollEl.style.display = 'none';

      // Scrollable Hammered Dulcimer Container
      this.dulcimerScrollEl = document.createElement('div');
      this.dulcimerScrollEl.className = 'dulcimer-scroll';
      this.dulcimerScrollEl.style.display = 'none';

      this.wrap.append(this.toolbar, this.guitarInfoBar, this.scrollEl, this.guitarScrollEl, this.dulcimerScrollEl);
      this.container.appendChild(this.wrap);
    }

    _mkBtn(text, fn, instant) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn btn-sm';
      b.textContent = text;
      if (instant && typeof global.bindInstantTap === 'function') {
        global.bindInstantTap(b, fn);
      } else {
        b.addEventListener('click', fn);
      }
      return b;
    }

    // Full C1–C7 range is always active; keep no-op compatibility hooks
    expandLow() {}
    shrinkLow() {}
    expandHigh() {}
    shrinkHigh() {}
    resetRange() { this.centerOnMidi(60); }

    _clearStrumTimers() {
      if (Array.isArray(this._strumTimers)) {
        this._strumTimers.forEach(id => clearTimeout(id));
      }
      this._strumTimers = [];
    }

    _pulseString(sIdx, holdMs) {
      if (!this.guitarScrollEl) return;
      if (!Array.isArray(this._strumTimers)) this._strumTimers = [];
      const ms = holdMs || 380;
      const strEl = this.guitarScrollEl.querySelector(`.guitar-string[data-str-idx="${sIdx}"]`);
      const dotEl = this.guitarScrollEl.querySelector(`[data-str-dot="${sIdx}"]`);
      if (strEl) {
        strEl.classList.remove('is-strumming');
        void strEl.offsetWidth;
        strEl.classList.add('is-strumming');
        const t1 = setTimeout(() => strEl.classList.remove('is-strumming'), ms);
        this._strumTimers.push(t1);
      }
      if (dotEl) {
        dotEl.classList.remove('is-strum-dot');
        void dotEl.offsetWidth;
        dotEl.classList.add('is-strum-dot');
        const t2 = setTimeout(() => dotEl.classList.remove('is-strum-dot'), ms);
        this._strumTimers.push(t2);
      }
    }

    animateStrum(style) {
      const inst = getGlobalInstrument();
      if ((inst !== 'guitar' && inst !== 'banjo') || !this.guitarScrollEl) return;
      const board = this.guitarScrollEl.querySelector('.guitar-board');
      if (!board) return;

      this._clearStrumTimers();
      const v = this.voicings[this.voicingIdx];
      let order = [];

      if (inst === 'guitar') {
        if (v && Array.isArray(v.frets)) {
          for (let s = 0; s < 6; s++) {
            if (v.frets[s] >= 0) order.push(s);
          }
        } else {
          for (let s = 0; s < 6; s++) {
            if (this.guitarScrollEl.querySelector(`[data-str-dot="${s}"]`)) order.push(s);
          }
        }
      } else {
        // Banjo: long strings 1 (D3) -> 2 (G3) -> 3 (B3) -> 4 (D4), plus 5th drone (0) if active
        if (v && Array.isArray(v.frets)) {
          for (let s = 1; s < 5; s++) {
            if (v.frets[s] >= 0) order.push(s);
          }
          if (v.frets[0] >= 0) order.push(0);
        } else {
          [1, 2, 3, 4, 0].forEach(s => {
            if (this.guitarScrollEl.querySelector(`[data-str-dot="${s}"]`)) order.push(s);
          });
        }
      }

      if (!order.length) return;
      const stepMs = style === 'arp' ? 75 : (inst === 'banjo' ? 28 : 36);
      const totalSweepMs = Math.max(180, order.length * stepMs + 90);

      // Visual pick sweep beam across the fretboard
      const oldBeam = board.querySelector('.guitar-strum-sweep');
      if (oldBeam) oldBeam.remove();
      const beam = document.createElement('div');
      beam.className = 'guitar-strum-sweep' + (style === 'arp' ? ' is-pick' : '');
      beam.style.setProperty('--sweep-dur', `${totalSweepMs}ms`);
      board.appendChild(beam);
      this._strumTimers.push(setTimeout(() => { if (beam.parentNode) beam.remove(); }, totalSweepMs + 140));

      // Sequentially shimmer each sounded string & pulse its active dot
      order.forEach((sIdx, i) => {
        const tid = setTimeout(() => {
          this._pulseString(sIdx, style === 'arp' ? 460 : 380);
        }, i * stepMs);
        this._strumTimers.push(tid);
      });
    }

    strumCurrent(extraOpts) {
      const opts = Object.assign({ style: 'strum', duration: 1.5, immediate: true }, extraOpts || {});
      if (this.currentMode === 'exact') {
        const all = Array.from(new Set([...this.activeNotes, ...this.bassNotes])).sort((a, b) => a - b);
        if (all.length) global.PianoAudio.playNotes(all, opts);
        return;
      }
      const v = this.voicings[this.voicingIdx];
      if (v && v.midis && v.midis.length) {
        global.PianoAudio.playNotes(v.midis, opts);
      } else {
        const all = Array.from(new Set([...this.activeNotes, ...this.bassNotes])).sort((a, b) => a - b);
        const capo = getGlobalCapo();
        const shifted = (capo > 0 && getGlobalCapoMode() === 'transpose') ? all.map(m => m + capo) : all;
        if (shifted.length) global.PianoAudio.playNotes(shifted, opts);
      }
    }

    playActiveChord(fallbackMidis, extraOpts) {
      const inst = getGlobalInstrument();
      const opts = Object.assign({ duration: 1.5, immediate: true }, extraOpts || {});
      if (inst === 'guitar' || inst === 'banjo') {
        const reqStyle = opts.style || 'block';
        const fretStyle = (reqStyle === 'arp' || reqStyle === 'pulse') ? reqStyle : 'strum';
        const v = this.voicings[this.voicingIdx];
        if (v && v.midis && v.midis.length) {
          global.PianoAudio.playNotes(v.midis, Object.assign({}, opts, { style: fretStyle }));
          return;
        }
        const baseNotes = (fallbackMidis && fallbackMidis.length)
          ? fallbackMidis
          : Array.from(new Set([...this.activeNotes, ...this.bassNotes])).sort((a, b) => a - b);
        const capo = getGlobalCapo();
        const notes = (capo > 0 && getGlobalCapoMode() === 'transpose') ? baseNotes.map(m => m + capo) : baseNotes;
        if (notes.length) global.PianoAudio.playNotes(notes, Object.assign({}, opts, { style: fretStyle }));
        return;
      }
      const notes = (fallbackMidis && fallbackMidis.length)
        ? fallbackMidis
        : Array.from(new Set([...this.activeNotes, ...this.bassNotes])).sort((a, b) => a - b);
      if (notes.length) global.PianoAudio.playNotes(notes, opts);
    }

    setNotes(midiList, bassInput, preferFlat, extraOpts) {
      this.activeNotes = new Set(midiList || []);
      if (Array.isArray(bassInput)) {
        this.bassNotes = new Set(bassInput);
      } else if (bassInput !== null && bassInput !== undefined) {
        this.bassNotes = new Set([bassInput]);
      } else {
        this.bassNotes = new Set();
      }
      this.preferFlat = Boolean(preferFlat);
      this.currentMode = (extraOpts && extraOpts.mode) ? extraOpts.mode : this.defaultMode;
      this.voicingIdx = 0;

      const all = [...this.activeNotes, ...this.bassNotes];
      if (all.length) {
        this.ensureMidiVisible(all, false);
      }
      this.render();
    }

    ensureMidiVisible(midiInput, shouldRender) {
      const list = Array.isArray(midiInput) ? midiInput : [midiInput];
      const valid = list.filter(m => typeof m === 'number' && !Number.isNaN(m));
      if (!valid.length) return false;

      let changed = false;
      const minMidi = Math.min(...valid);
      const maxMidi = Math.max(...valid);

      const startMidi = (this.lowOct + 1) * 12;
      const endMidi = (this.highOct + 2) * 12; // includes top C of highOct + 1

      if (minMidi < startMidi) {
        const nextLow = Math.max(1, Math.floor(minMidi / 12) - 1);
        if (nextLow < this.lowOct) {
          this.lowOct = nextLow;
          changed = true;
        }
      }
      if (maxMidi > endMidi) {
        const nextHigh = Math.min(6, Math.floor((maxMidi - 1) / 12) - 1);
        if (nextHigh > this.highOct) {
          this.highOct = nextHigh;
          changed = true;
        }
      }

      if (changed && shouldRender !== false) {
        this.render();
      }
      return changed;
    }

    setMidiNotes(midiSet) {
      this.midiNotes = new Set(midiSet || []);
      if (getGlobalInstrument() !== 'piano' || !this.keysEl) return;
      const keys = this.keysEl.querySelectorAll('[data-midi]');
      keys.forEach((k) => {
        const m = Number(k.dataset.midi);
        k.classList.toggle('midi-live', this.midiNotes.has(m));
      });
    }

    centerOnMidi(midi) {
      if (getGlobalInstrument() !== 'piano' || !this.scrollEl || !this.keysEl) return;
      const targetMidi = (typeof midi === 'number' && !Number.isNaN(midi)) ? midi : 60;
      const doScroll = () => {
        if (!this.scrollEl || !this.keysEl) return;
        const maxScroll = this.scrollEl.scrollWidth - this.scrollEl.clientWidth;
        if (maxScroll <= 0) {
          this.scrollEl.scrollLeft = 0;
          return;
        }
        const keyEl = this.keysEl.querySelector(`[data-midi="${targetMidi}"]`);
        if (!keyEl) return;
        const keyCenter = keyEl.offsetLeft + (keyEl.offsetWidth / 2);
        const desired = Math.max(0, Math.min(maxScroll, keyCenter - (this.scrollEl.clientWidth / 2)));
        this.scrollEl.scrollLeft = desired;
      };
      requestAnimationFrame(() => requestAnimationFrame(doScroll));
    }

    render() {
      this._clearStrumTimers();
      const inst = getGlobalInstrument();
      this.btnInstPiano.classList.toggle('active', inst === 'piano');
      this.btnInstGuitar.classList.toggle('active', inst === 'guitar');
      if (this.btnInstBanjo) this.btnInstBanjo.classList.toggle('active', inst === 'banjo');
      if (this.btnInstDulcimer) this.btnInstDulcimer.classList.toggle('active', inst === 'dulcimer');

      if (inst === 'guitar' && global.GuitarEngine) {
        this.pianoControls.style.display = 'none';
        this.scrollEl.style.display = 'none';
        this.guitarControls.style.display = 'flex';
        this.guitarScrollEl.style.display = 'block';
        this.dulcimerScrollEl.style.display = 'none';
        this.guitarInfoBar.style.display = 'flex';
        if (this.capoKeyWrap) this.capoKeyWrap.style.display = '';
        this.lblBtn.textContent = guitarLabelButtonText(getGlobalGuitarLabelMode());
        this._renderGuitar();
      } else if (inst === 'banjo' && global.BanjoEngine) {
        this.pianoControls.style.display = 'none';
        this.scrollEl.style.display = 'none';
        this.guitarControls.style.display = 'flex';
        this.guitarScrollEl.style.display = 'block';
        this.dulcimerScrollEl.style.display = 'none';
        this.guitarInfoBar.style.display = 'flex';
        if (this.capoKeyWrap) this.capoKeyWrap.style.display = 'none';
        this.lblBtn.textContent = guitarLabelButtonText(getGlobalGuitarLabelMode());
        this._renderBanjo();
      } else if (inst === 'dulcimer' && global.DulcimerEngine) {
        this.pianoControls.style.display = 'flex';
        this.rangeBadge.textContent = '16/15 Hammered Dulcimer (D3–E6 · Traditional 5ths)';
        this.scrollEl.style.display = 'none';
        this.guitarControls.style.display = 'none';
        this.guitarScrollEl.style.display = 'none';
        this.dulcimerScrollEl.style.display = 'block';
        this.guitarInfoBar.style.display = 'flex';
        this.lblBtn.textContent = this.showLabels ? 'Note Labels: ON' : 'Note Labels: OFF';
        this._renderDulcimer();
      } else {
        this.pianoControls.style.display = 'flex';
        this.scrollEl.style.display = 'block';
        this.guitarControls.style.display = 'none';
        this.guitarScrollEl.style.display = 'none';
        this.dulcimerScrollEl.style.display = 'none';
        this.guitarInfoBar.style.display = 'none';
        this.lblBtn.textContent = this.showLabels ? 'Key Labels: ON' : 'Key Labels: OFF';
        this._renderPiano();
      }
    }

    _renderPiano() {
      this.keysEl.innerHTML = '';
      const startMidi = (this.lowOct + 1) * 12;
      const endMidi = (this.highOct + 2) * 12; // includes top C
      this.rangeBadge.textContent = 'C1 – C7 · Slide to scroll';

      const whiteW = 44;
      let whiteCount = 0;
      const whiteX = {};

      // White keys
      for (let m = startMidi; m <= endMidi; m++) {
        const pc = m % 12;
        if (!BLACK_PCS.has(pc)) {
          const k = document.createElement('div');
          k.className = 'p-white';
          k.dataset.midi = String(m);
          const isBass = this.bassNotes.has(m);
          const isNote = this.activeNotes.has(m);
          if (isBass) k.classList.add('active-bass');
          else if (isNote) k.classList.add('active-note');
          if (this.midiNotes.has(m)) k.classList.add('midi-live');

          if (this.showLabels) {
            if (isBass) {
              const t = document.createElement('span');
              t.className = 'bass-tag';
              t.textContent = 'BASS';
              k.appendChild(t);
            }
            const lbl = document.createElement('span');
            lbl.textContent = global.Theory.midiToName(m, this.preferFlat);
            k.appendChild(lbl);
          }

          global.bindInstantTap(k, () => {
            global.PianoAudio.playNotes([m], { duration: 0.7, immediate: true });
            if (this.onKeyClick) this.onKeyClick(m);
          });

          this.keysEl.appendChild(k);
          whiteX[m] = whiteCount * whiteW;
          whiteCount++;
        }
      }

      // Black keys
      for (let m = startMidi; m <= endMidi; m++) {
        const pc = m % 12;
        if (BLACK_PCS.has(pc) && whiteX[m - 1] !== undefined) {
          const k = document.createElement('div');
          k.className = 'p-black';
          k.dataset.midi = String(m);
          k.style.left = (whiteX[m - 1] + whiteW - 14) + 'px';
          const isBass = this.bassNotes.has(m);
          const isNote = this.activeNotes.has(m);
          if (isBass) k.classList.add('active-bass');
          else if (isNote) k.classList.add('active-note');
          if (this.midiNotes.has(m)) k.classList.add('midi-live');

          if (this.showLabels) {
            const lbl = document.createElement('span');
            lbl.textContent = global.Theory.pcName(pc, this.preferFlat);
            k.appendChild(lbl);
          }

          global.bindInstantTap(k, () => {
            global.PianoAudio.playNotes([m], { duration: 0.7, immediate: true });
            if (this.onKeyClick) this.onKeyClick(m);
          }, { stopPropagation: true });

          this.keysEl.appendChild(k);
        }
      }

      if (!this._hasInitialCentered) {
        this._hasInitialCentered = true;
        this.centerOnMidi(60);
      }
    }

    _renderGuitar() {
      const GE = global.GuitarEngine;
      const capo = getGlobalCapo();
      const capoKey = getGlobalCapoKey();
      const lh = getGlobalLeftHanded();
      const labelMode = getGlobalGuitarLabelMode();
      const useSym = global.AppState ? global.AppState.useSymbols : true;

      const capoMode = getGlobalCapoMode();
      this.capoFretSelect.value = String(capo);
      this.capoKeySelect.value = capoKey;
      if (this.btnCapoMode) {
        this.btnCapoMode.textContent = capoMode === 'transpose' ? 'Capo: Transpose' : 'Capo: Easy Shapes';
        this.btnCapoMode.classList.toggle('active-pill', capoMode === 'transpose');
      }
      if (this.btnPickSpeed) {
        const sp = getGlobalPickSpeed();
        this.btnPickSpeed.textContent = pickSpeedLabel(getGlobalInstrument(), sp);
        this.btnPickSpeed.classList.toggle('active-pill', sp !== 'normal');
      }
      this.btnLeftHanded.textContent = lh ? 'LH Flip: ON' : 'LH Flip: OFF';
      this.btnLeftHanded.classList.toggle('active-pill', lh);

      const allMidis = Array.from(new Set([...this.activeNotes, ...this.bassNotes])).sort((a, b) => a - b);
      const bassArr = Array.from(this.bassNotes);
      const useExact = this.currentMode === 'exact' || allMidis.length < 3;

      let activeVoicing = null;
      let exactDots = [];

      if (!useExact && allMidis.length >= 3) {
        if (capo > 0 && capoMode === 'transpose') {
          const baseVoicings = GE.findVoicings(allMidis, bassArr.length ? bassArr : null, 0, useSym);
          const shifted = baseVoicings
            .map(v => {
              const newFrets = v.frets.map(f => (f < 0 ? -1 : f + capo));
              if (newFrets.some(f => f > GE.NUM_FRETS)) return null;
              return {
                frets: newFrets,
                fingers: v.fingers ? v.fingers.slice() : [0, 0, 0, 0, 0, 0],
                midis: v.midis.map(m => m + capo),
                bassStr: v.bassStr,
                barre: v.barre ? Object.assign({}, v.barre, { fret: v.barre.fret + capo }) : null,
                label: v.label || ''
              };
            })
            .filter(Boolean);
          this.voicings = shifted.length ? shifted : GE.findVoicings(allMidis.map(m => m + capo), bassArr.length ? bassArr.map(m => m + capo) : null, capo, useSym);
        } else {
          this.voicings = GE.findVoicings(allMidis, bassArr.length ? bassArr : null, capo, useSym);
        }
        if (this.voicingIdx >= this.voicings.length) this.voicingIdx = 0;
        activeVoicing = this.voicings[this.voicingIdx] || null;
      } else {
        this.voicings = [];
        exactDots = GE.exactNotePositions(allMidis, this.bassNotes, capo);
      }

      // Update Voicing controls visibility
      const showVoicingCtrls = !useExact && this.voicings.length > 0;
      this.btnPrevVoicing.style.display = showVoicingCtrls ? '' : 'none';
      this.voicingBadge.style.display = showVoicingCtrls ? '' : 'none';
      this.btnNextVoicing.style.display = showVoicingCtrls ? '' : 'none';
      if (showVoicingCtrls) {
        this.voicingBadge.textContent = `Voicing ${this.voicingIdx + 1}/${this.voicings.length}`;
      }

      // Update Guitar Info Bar
      const effOpen = GE.getEffOpen(capo);
      const tuningStr = effOpen.map(m => global.Theory.pcName(m % 12, this.preferFlat)).join('–');
      const infoParts = [];
      if (capo > 0) {
        if (capoMode === 'transpose' && !useExact && allMidis.length >= 3 && global.Theory) {
          const origMatches = global.Theory.identifyChord(allMidis, useSym);
          const transMatches = global.Theory.identifyChord(allMidis.map(m => m + capo), useSym);
          const shapeNm = origMatches && origMatches.length ? origMatches[0].name : 'Chord';
          const soundNm = transMatches && transMatches.length ? transMatches[0].name : `+${capo} st`;
          infoParts.push(`<span class="capo-pill">CAPO FRET ${capo}</span> <strong>${shapeNm} shape</strong> <span class="muted">→ Sounds <strong>${soundNm}</strong> (Transpose)</span>`);
        } else {
          const shapeInfo = (!useExact && allMidis.length >= 3) ? GE.getCapoShapeName(allMidis, capo, useSym) : null;
          if (shapeInfo) {
            infoParts.push(`<span class="capo-pill">CAPO FRET ${capo}</span> <strong>Play ${shapeInfo.shape} shape</strong> <span class="muted">→ Sounds ${shapeInfo.sounding} (Easy Shapes)</span>`);
          } else {
            infoParts.push(`<span class="capo-pill">CAPO FRET ${capo}</span> <span class="muted">Open strings raised +${capo} semitone${capo > 1 ? 's' : ''}</span>`);
          }
        }
      } else {
        infoParts.push(`<span class="muted">Standard Tuning (No Capo)</span>`);
      }
      if (lh) {
        infoParts.push(`<span class="badge">Left-Handed</span>`);
      }
      if (activeVoicing && activeVoicing.label) {
        infoParts.push(`<span class="badge">${activeVoicing.label}</span>`);
      }
      infoParts.push(`<span class="small muted">Open: <strong>${tuningStr}</strong></span>`);
      if (activeVoicing && (labelMode === 'both' || labelMode === 'fingers')) {
        infoParts.push(`<span class="small muted">Fingers: <strong>1</strong>=Idx <strong>2</strong>=Mid <strong>3</strong>=Ring <strong>4</strong>=Pinky</span>`);
      }
      infoParts.push(`<span class="small muted">🟡 Bass · 🔵 Chord · Bar = Barré</span>`);
      this.guitarInfoBar.innerHTML = infoParts.join('<span class="guitar-info-sep">·</span>');

      // Geometry (supports both Right-Handed and Left-Handed horizontal mirror)
      this.guitarScrollEl.innerHTML = '';
      const numFrets = GE.NUM_FRETS;
      const fretW = 54;
      const sidePad = 48; // nut & string name margin
      const endPad = 14;
      const strGap = 30;
      const topPad = 26;
      const boardH = topPad + 5 * strGap + 22;
      const woodW = numFrets * fretW;
      const totalW = sidePad + woodW + endPad;
      const woodLeft = lh ? endPad : sidePad;
      const nutX = lh ? (woodLeft + woodW) : woodLeft;

      // Coordinate helpers for fret f (1..numFrets)
      const fretCenterX = (f) => lh
        ? (nutX - (f - 0.5) * fretW)
        : (nutX + (f - 0.5) * fretW);

      const fretWireX = (f) => lh
        ? (nutX - f * fretW)
        : (nutX + f * fretW);

      const capoBarCenterX = (c) => lh
        ? (nutX - (c - 0.35) * fretW)
        : (nutX + (c - 0.35) * fretW);

      const neck = document.createElement('div');
      neck.className = 'guitar-neck';
      neck.style.width = totalW + 'px';

      const board = document.createElement('div');
      board.className = 'guitar-board';
      board.style.height = boardH + 'px';

      // Fretboard wood surface
      const wood = document.createElement('div');
      wood.className = 'guitar-wood';
      wood.style.left = woodLeft + 'px';
      wood.style.width = woodW + 'px';
      wood.style.top = (topPad - 10) + 'px';
      wood.style.height = (5 * strGap + 20) + 'px';
      board.appendChild(wood);

      // Ivory Nut bar
      const nutBar = document.createElement('div');
      nutBar.className = 'guitar-nut';
      nutBar.style.left = (lh ? (nutX - 1) : (nutX - 5)) + 'px';
      nutBar.style.top = (topPad - 11) + 'px';
      nutBar.style.height = (5 * strGap + 22) + 'px';
      board.appendChild(nutBar);

      // Fret wires & pearloid inlay markers
      const singleInlays = new Set([3, 5, 7, 9]);
      for (let f = 1; f <= numFrets; f++) {
        const wire = document.createElement('div');
        wire.className = 'guitar-fret-wire';
        wire.style.left = fretWireX(f) + 'px';
        wire.style.top = (topPad - 10) + 'px';
        wire.style.height = (5 * strGap + 20) + 'px';
        board.appendChild(wire);

        const midX = fretCenterX(f);
        if (singleInlays.has(f)) {
          const inlay = document.createElement('div');
          inlay.className = 'guitar-inlay';
          inlay.style.left = midX + 'px';
          inlay.style.top = (topPad + 2.5 * strGap) + 'px';
          board.appendChild(inlay);
        } else if (f === 12) {
          [1.5, 3.5].forEach(row => {
            const inlay = document.createElement('div');
            inlay.className = 'guitar-inlay';
            inlay.style.left = midX + 'px';
            inlay.style.top = (topPad + row * strGap) + 'px';
            board.appendChild(inlay);
          });
        }
      }

      // 6 Horizontal Strings (visual row 0 = High e [index 5], visual row 5 = Low E [index 0])
      const thicknesses = [1.2, 1.5, 1.9, 2.3, 2.8, 3.4];
      for (let row = 0; row < 6; row++) {
        const sIdx = 5 - row;
        const y = topPad + row * strGap;

        const strLine = document.createElement('div');
        strLine.className = 'guitar-string' + (sIdx <= 2 ? ' wound' : '');
        strLine.dataset.strIdx = String(sIdx);
        strLine.style.top = (y - thicknesses[row] / 2) + 'px';
        strLine.style.left = (woodLeft - 4) + 'px';
        strLine.style.width = (woodW + 8) + 'px';
        strLine.style.height = thicknesses[row] + 'px';
        board.appendChild(strLine);

        // String name beside the nut
        const lbl = document.createElement('div');
        lbl.className = 'guitar-str-name';
        lbl.style.top = (y - 10) + 'px';
        lbl.style.left = (lh ? (nutX + 26) : 6) + 'px';
        lbl.textContent = GE.STRING_NAMES[sIdx];
        board.appendChild(lbl);
      }

      // Capo Clamp Overlay (dimmed region behind capo + full-bar clamp at capo fret)
      if (capo > 0) {
        const dimW = (capo - 1) * fretW + fretW * 0.55;
        const dim = document.createElement('div');
        dim.className = 'guitar-capo-dim';
        dim.style.left = (lh ? (nutX - dimW) : nutX) + 'px';
        dim.style.width = dimW + 'px';
        dim.style.top = (topPad - 10) + 'px';
        dim.style.height = (5 * strGap + 20) + 'px';
        board.appendChild(dim);

        const cX = capoBarCenterX(capo);
        const capoBar = document.createElement('div');
        capoBar.className = 'guitar-capo-bar';
        capoBar.style.left = (cX - 8) + 'px';
        capoBar.style.top = (topPad - 16) + 'px';
        capoBar.style.height = (5 * strGap + 32) + 'px';
        capoBar.title = `Capo clamped on Fret ${capo}`;

        const capoTag = document.createElement('div');
        capoTag.className = 'guitar-capo-tag';
        capoTag.textContent = `CAPO ${capo}`;
        capoBar.appendChild(capoTag);

        board.appendChild(capoBar);
      }

      // Barre indicator (if active chord voicing uses a finger barre)
      if (activeVoicing && activeVoicing.barre) {
        const b = activeVoicing.barre;
        const rowTop = 5 - b.toStr;
        const rowBot = 5 - b.fromStr;
        const barreEl = document.createElement('div');
        barreEl.className = 'guitar-barre';
        barreEl.style.left = (fretCenterX(b.fret) - 10) + 'px';
        barreEl.style.top = (topPad + rowTop * strGap - 10) + 'px';
        barreEl.style.height = ((rowBot - rowTop) * strGap + 20) + 'px';
        board.appendChild(barreEl);
      }

      // Build map of active dots: key `${sIdx}:${fret}` -> { midi, isBass, isOpen, finger }
      const dotMap = new Map();
      const mutedStrings = new Set();

      if (activeVoicing) {
        for (let s = 0; s < 6; s++) {
          const f = activeVoicing.frets[s];
          if (f < 0) {
            mutedStrings.add(s);
          } else {
            const midi = GE.STANDARD_TUNING[s] + f;
            dotMap.set(`${s}:${f}`, {
              midi,
              isBass: s === activeVoicing.bassStr,
              isOpen: f === capo,
              finger: activeVoicing.fingers ? activeVoicing.fingers[s] : 0
            });
          }
        }
      } else if (exactDots.length) {
        exactDots.forEach(d => {
          dotMap.set(`${d.str}:${d.fret}`, {
            midi: d.midi,
            isBass: d.isBass,
            isOpen: d.fret === capo,
            finger: 0
          });
        });
      }

      const populateDotContent = (dotEl, dotInfo) => {
        const noteStr = global.Theory.pcName(dotInfo.midi % 12, this.preferFlat);
        const fNum = dotInfo.finger || 0;

        if (dotInfo.isOpen) {
          if (labelMode === 'off') {
            dotEl.textContent = 'O';
          } else if (labelMode === 'fingers') {
            dotEl.textContent = 'O';
          } else {
            dotEl.textContent = noteStr;
          }
          return;
        }

        if (labelMode === 'off') {
          dotEl.textContent = '';
          return;
        }
        if (labelMode === 'fingers') {
          dotEl.textContent = fNum ? String(fNum) : noteStr;
          dotEl.classList.add('finger-only');
          return;
        }
        if (labelMode === 'notes') {
          dotEl.textContent = noteStr;
          return;
        }
        // 'both': Note name inside dot + crisp corner finger badge (1–4)
        dotEl.textContent = noteStr;
        if (fNum) {
          const badge = document.createElement('span');
          badge.className = 'finger-badge';
          badge.textContent = String(fNum);
          dotEl.appendChild(badge);
        }
      };

      // Render Muted X markers & Open-string / Fret interactive hitboxes
      for (let row = 0; row < 6; row++) {
        const sIdx = 5 - row;
        const y = topPad + row * strGap;

        // Muted X marker
        if (mutedStrings.has(sIdx)) {
          const xEl = document.createElement('div');
          xEl.className = 'guitar-mute-x';
          xEl.style.top = (y - 10) + 'px';
          xEl.style.left = (lh ? (nutX + 8) : 24) + 'px';
          xEl.textContent = '✕';
          xEl.title = `String ${6 - sIdx} muted`;
          board.appendChild(xEl);
        }

        // Open-string tap zone (at nut if capo=0, or right on capo bar if capo>0)
        const openMidi = GE.STANDARD_TUNING[sIdx] + capo;
        const openDot = dotMap.get(`${sIdx}:${capo}`);
        const openX = capo === 0
          ? (lh ? (nutX + 14) : (nutX - 14))
          : capoBarCenterX(capo);

        const openHit = document.createElement('div');
        openHit.className = 'guitar-hit';
        openHit.style.left = (openX - 13) + 'px';
        openHit.style.top = (y - 13) + 'px';
        openHit.style.width = '26px';
        openHit.style.height = '26px';
        openHit.title = `${global.Theory.midiToName(openMidi, this.preferFlat)} (Open${capo > 0 ? ' @ Capo ' + capo : ''})`;
        global.bindInstantTap(openHit, () => {
          this._pulseString(sIdx, 320);
          global.PianoAudio.playNotes([openMidi], { duration: 0.7, immediate: true });
          if (this.onKeyClick) this.onKeyClick(openMidi);
        });

        if (openDot) {
          const dot = document.createElement('div');
          dot.className = 'guitar-dot open-dot ' + (openDot.isBass ? 'bass-dot' : 'note-dot');
          dot.dataset.strDot = String(sIdx);
          populateDotContent(dot, openDot);
          openHit.appendChild(dot);
        }
        board.appendChild(openHit);

        // Fretted tap zones from (capo + 1) to numFrets
        for (let f = capo + 1; f <= numFrets; f++) {
          const midi = GE.STANDARD_TUNING[sIdx] + f;
          const midX = fretCenterX(f);
          const hit = document.createElement('div');
          hit.className = 'guitar-hit';
          hit.style.left = (midX - fretW / 2 + 2) + 'px';
          hit.style.top = (y - strGap / 2 + 1) + 'px';
          hit.style.width = (fretW - 4) + 'px';
          hit.style.height = (strGap - 2) + 'px';

          const active = dotMap.get(`${sIdx}:${f}`);
          const fHint = (active && active.finger) ? ` · Finger ${active.finger}` : '';
          hit.title = `${global.Theory.midiToName(midi, this.preferFlat)} (String ${6 - sIdx}, Fret ${f}${fHint})`;

          global.bindInstantTap(hit, () => {
            this._pulseString(sIdx, 320);
            global.PianoAudio.playNotes([midi], { duration: 0.7, immediate: true });
            if (this.onKeyClick) this.onKeyClick(midi);
          });

          if (active) {
            const dot = document.createElement('div');
            dot.className = 'guitar-dot ' + (active.isBass ? 'bass-dot' : 'note-dot');
            dot.dataset.strDot = String(sIdx);
            populateDotContent(dot, active);
            hit.appendChild(dot);
          }
          board.appendChild(hit);
        }
      }

      neck.appendChild(board);

      // Fret Numbers Row underneath (reversed in Left-Handed mode)
      const numRow = document.createElement('div');
      numRow.className = 'guitar-fret-nums';
      numRow.style.paddingLeft = woodLeft + 'px';
      for (let i = 1; i <= numFrets; i++) {
        const f = lh ? (numFrets - i + 1) : i;
        const cell = document.createElement('div');
        cell.className = 'guitar-fret-num' + (f === capo ? ' is-capo' : '') + (f < capo ? ' behind-capo' : '');
        cell.style.width = fretW + 'px';
        cell.textContent = f === capo ? `▲ ${f}` : String(f);
        numRow.appendChild(cell);
      }
      neck.appendChild(numRow);

      this.guitarScrollEl.appendChild(neck);

      // In Left-Handed mode, auto-scroll to the right (where the nut & open frets live)
      if (lh) {
        requestAnimationFrame(() => {
          this.guitarScrollEl.scrollLeft = this.guitarScrollEl.scrollWidth;
        });
      }
    }

    _renderBanjo() {
      const BE = global.BanjoEngine;
      const capo = getGlobalCapo();
      const capoKey = getGlobalCapoKey();
      const lh = getGlobalLeftHanded();
      const labelMode = getGlobalGuitarLabelMode();
      const useSym = global.AppState ? global.AppState.useSymbols : true;

      const capoMode = getGlobalCapoMode();
      this.capoFretSelect.value = String(capo);
      this.capoKeySelect.value = capoKey;
      if (this.btnCapoMode) {
        this.btnCapoMode.textContent = capoMode === 'transpose' ? 'Capo: Transpose' : 'Capo: Easy Shapes';
        this.btnCapoMode.classList.toggle('active-pill', capoMode === 'transpose');
      }
      if (this.btnPickSpeed) {
        const sp = getGlobalPickSpeed();
        this.btnPickSpeed.textContent = pickSpeedLabel(getGlobalInstrument(), sp);
        this.btnPickSpeed.classList.toggle('active-pill', sp !== 'normal');
      }
      this.btnLeftHanded.textContent = lh ? 'LH Flip: ON' : 'LH Flip: OFF';
      this.btnLeftHanded.classList.toggle('active-pill', lh);

      const allMidis = Array.from(new Set([...this.activeNotes, ...this.bassNotes])).sort((a, b) => a - b);
      const bassArr = Array.from(this.bassNotes);
      const useExact = this.currentMode === 'exact' || allMidis.length < 3;

      let activeVoicing = null;
      let exactDots = [];
      if (!useExact && allMidis.length >= 3) {
        if (capo > 0 && capoMode === 'transpose') {
          const baseVoicings = BE.findVoicings(allMidis, bassArr.length ? bassArr : null, 0, useSym);
          const shifted = baseVoicings
            .map(v => {
              const newFrets = v.frets.map(f => (f < 0 ? -1 : f + capo));
              if (newFrets.some((f, idx) => idx > 0 && f > BE.NUM_FRETS)) return null;
              return {
                frets: newFrets,
                fingers: v.fingers ? v.fingers.slice() : [0, 0, 0, 0, 0],
                midis: v.midis.map(m => m + capo),
                droneActive: v.droneActive,
                label: v.label || 'Open G Shape'
              };
            })
            .filter(Boolean);
          this.voicings = shifted.length ? shifted : BE.findVoicings(allMidis.map(m => m + capo), bassArr.length ? bassArr.map(m => m + capo) : null, capo, useSym);
        } else {
          this.voicings = BE.findVoicings(allMidis, bassArr.length ? bassArr : null, capo, useSym);
        }
        if (this.voicingIdx >= this.voicings.length) this.voicingIdx = 0;
        activeVoicing = this.voicings[this.voicingIdx] || null;
      } else {
        this.voicings = [];
        exactDots = BE.findExactNoteDots(allMidis, this.bassNotes, capo);
      }

      this.btnPrevVoicing.style.display = this.voicings.length > 1 ? '' : 'none';
      this.btnNextVoicing.style.display = this.voicings.length > 1 ? '' : 'none';
      this.voicingBadge.style.display = this.voicings.length > 0 ? '' : 'none';
      if (this.voicings.length > 0) {
        this.voicingBadge.textContent = `Shape ${this.voicingIdx + 1}/${this.voicings.length}`;
      }

      // Info Bar
      const droneName = global.Theory.midiToName(67 + capo, this.preferFlat);
      let capoText = ' · Open G (g4–D3–G3–B3–D4)';
      if (capo > 0) {
        if (capoMode === 'transpose' && !useExact && allMidis.length >= 3 && global.Theory) {
          const origMatches = global.Theory.identifyChord(allMidis, useSym);
          const transMatches = global.Theory.identifyChord(allMidis.map(m => m + capo), useSym);
          const shapeNm = origMatches && origMatches.length ? origMatches[0].name : 'Chord';
          const soundNm = transMatches && transMatches.length ? transMatches[0].name : `+${capo} st`;
          capoText = ` · <span class="capo-pill">CAPO ${capo}</span> <strong>${shapeNm} shape</strong> → Sounds <strong>${soundNm}</strong> (5th spike ${droneName})`;
        } else {
          capoText = ` · <span class="capo-pill">CAPO ${capo}</span> (5th spike ${droneName} · Easy Shapes)`;
        }
      }
      const shapeTxt = activeVoicing
        ? `${activeVoicing.label} · 5th Drone: ${activeVoicing.droneActive ? 'ON ✔' : 'Mute ✕'} · 🟡 Bass · 🔵 Chord`
        : (allMidis.length ? 'Exact Note Positions · 🟡 Bass · 🔵 Chord' : 'Tap any fret or open string to hear it');
      this.guitarInfoBar.innerHTML = `<span><strong>🪕 5-String Banjo</strong>${capoText}</span><span class="small muted">${shapeTxt}</span>`;

      // Build 5-string fretboard (top row = 1st string D4, bottom row = short 5th string g4 starting at fret 5)
      this.guitarScrollEl.innerHTML = '';
      const numFrets = BE.NUM_FRETS;
      const fretW = 54;
      const strGap = 28;
      const topPad = 14;
      const woodLeft = 58;
      const woodW = numFrets * fretW;
      const boardW = woodLeft + woodW + 24;
      const boardH = topPad * 2 + 4 * strGap;

      const neck = document.createElement('div');
      neck.className = 'guitar-neck';
      neck.style.width = boardW + 'px';

      const board = document.createElement('div');
      board.className = 'guitar-board';
      board.style.width = boardW + 'px';
      board.style.height = boardH + 'px';

      // Fretboard wood background
      const wood = document.createElement('div');
      wood.className = 'guitar-wood';
      wood.style.left = woodLeft + 'px';
      wood.style.width = woodW + 'px';
      wood.style.height = boardH + 'px';
      board.appendChild(wood);

      const fretLineX = (f) => lh ? (woodLeft + (numFrets - f) * fretW) : (woodLeft + f * fretW);
      const fretCenterX = (f) => lh ? (woodLeft + (numFrets - f + 0.5) * fretW) : (woodLeft + (f - 0.5) * fretW);

      // Nut & Fret wires
      const nutX = fretLineX(0);
      const nut = document.createElement('div');
      nut.className = 'guitar-nut';
      nut.style.left = (nutX - 3) + 'px';
      nut.style.height = boardH + 'px';
      board.appendChild(nut);

      for (let f = 1; f <= numFrets; f++) {
        const wire = document.createElement('div');
        wire.className = 'guitar-fret-wire';
        wire.style.left = fretLineX(f) + 'px';
        wire.style.height = boardH + 'px';
        board.appendChild(wire);
      }

      // Inlay markers (3, 5, 7, 10, 12)
      [3, 5, 7, 10, 12].forEach(f => {
        if (f > numFrets) return;
        const cx = fretCenterX(f);
        if (f === 12) {
          [topPad + strGap * 1.1, topPad + strGap * 2.9].forEach(cy => {
            const mk = document.createElement('div');
            mk.className = 'guitar-inlay';
            mk.style.left = (cx - 4) + 'px';
            mk.style.top = (cy - 4) + 'px';
            board.appendChild(mk);
          });
        } else {
          const mk = document.createElement('div');
          mk.className = 'guitar-inlay';
          mk.style.left = (cx - 4) + 'px';
          mk.style.top = (boardH / 2 - 4) + 'px';
          board.appendChild(mk);
        }
      });

      // Capo bar if capo > 0
      if (capo > 0) {
        const cx = fretCenterX(capo);
        const bar = document.createElement('div');
        bar.className = 'guitar-capo-bar';
        bar.style.left = (cx - 6) + 'px';
        bar.style.height = (boardH - strGap + 6) + 'px';
        bar.style.top = '0px';
        board.appendChild(bar);
      }

      // Build dot map keyed by `${sIdx}:${fret}`
      const dotMap = new Map();
      const openStatus = {};
      if (activeVoicing) {
        for (let s = 0; s < 5; s++) {
          const f = activeVoicing.frets[s];
          const minF = s === 0 ? (5 + capo) : capo;
          if (f < 0) {
            openStatus[s] = 'mute';
          } else if (f === minF) {
            openStatus[s] = 'open';
          } else {
            const m = s === 0 ? (67 + (f - 5)) : (BE.STANDARD_TUNING[s] + f);
            dotMap.set(`${s}:${f}`, {
              midi: m,
              finger: activeVoicing.fingers[s] || 0,
              isBass: this.bassNotes.has(m) || (s === 1)
            });
          }
        }
      } else {
        exactDots.forEach(d => {
          const minF = d.stringIdx === 0 ? (5 + capo) : capo;
          if (d.fret === minF) openStatus[d.stringIdx] = 'open';
          else dotMap.set(`${d.stringIdx}:${d.fret}`, d);
        });
      }

      const populateDot = (el, info) => {
        const nm = global.Theory.pcName(info.midi % 12, this.preferFlat);
        if (labelMode === 'off') el.textContent = '';
        else if (labelMode === 'fingers') el.textContent = info.finger ? String(info.finger) : nm;
        else if (labelMode === 'notes') el.textContent = nm;
        else el.textContent = info.finger ? `${nm}·${info.finger}` : nm;
      };

      // Visual rows: row 0 = 1st string (sIdx 4, D4), row 1 = 2nd (sIdx 3, B3), row 2 = 3rd (sIdx 2, G3), row 3 = 4th (sIdx 1, D3), row 4 = 5th short drone (sIdx 0, g4)
      const visualOrder = [4, 3, 2, 1, 0];
      visualOrder.forEach((sIdx, rowIdx) => {
        const y = topPad + rowIdx * strGap;
        const isFifth = (sIdx === 0);
        const startFret = isFifth ? 5 : 0;

        // String wire
        const strEl = document.createElement('div');
        strEl.className = 'guitar-string';
        strEl.dataset.strIdx = String(sIdx);
        strEl.style.top = (y - 1) + 'px';
        strEl.style.height = (sIdx === 1 ? 2.4 : 1.5) + 'px';
        if (isFifth) {
          const x5 = fretLineX(5);
          if (lh) {
            strEl.style.left = woodLeft + 'px';
            strEl.style.width = (x5 - woodLeft) + 'px';
          } else {
            strEl.style.left = x5 + 'px';
            strEl.style.width = (woodLeft + woodW - x5) + 'px';
          }
        } else {
          strEl.style.left = woodLeft + 'px';
          strEl.style.width = woodW + 'px';
        }
        board.appendChild(strEl);

        // Open-string / 5th-peg button
        const openMidi = isFifth ? (67 + capo) : (BE.STANDARD_TUNING[sIdx] + capo);
        const openBtn = document.createElement('div');
        openBtn.className = 'guitar-open-cell';
        if (openStatus[sIdx] === 'open') { openBtn.classList.add('is-open'); openBtn.dataset.strDot = String(sIdx); }
        if (openStatus[sIdx] === 'mute') openBtn.classList.add('is-mute');
        openBtn.style.top = (y - 12) + 'px';
        if (isFifth) {
          const pegX = fretCenterX(5);
          openBtn.style.left = (lh ? (pegX + fretW * 0.5) : (pegX - fretW * 0.9)) + 'px';
          openBtn.title = `5th Drone String (${global.Theory.midiToName(openMidi, this.preferFlat)}) — starts at Fret 5`;
        } else {
          openBtn.style.left = (lh ? (woodLeft + woodW + 4) : 6) + 'px';
          openBtn.title = `Open ${BE.STRING_NAMES[sIdx]} (${global.Theory.midiToName(openMidi, this.preferFlat)})`;
        }
        const stSym = openStatus[sIdx] === 'open' ? 'O' : (openStatus[sIdx] === 'mute' ? '✕' : BE.STRING_NAMES[sIdx]);
        openBtn.textContent = isFifth ? `5:${stSym}` : stSym;
        global.bindInstantTap(openBtn, () => {
          this._pulseString(sIdx, 320);
          global.PianoAudio.playNotes([openMidi], { duration: 0.7, immediate: true });
          if (this.onKeyClick) this.onKeyClick(openMidi);
        });
        board.appendChild(openBtn);

        // Fretted hit zones
        const firstPlayable = Math.max(startFret + 1, capo + 1);
        for (let f = firstPlayable; f <= numFrets; f++) {
          const midi = isFifth ? (67 + (f - 5)) : (BE.STANDARD_TUNING[sIdx] + f);
          const midX = fretCenterX(f);
          const hit = document.createElement('div');
          hit.className = 'guitar-hit';
          hit.style.left = (midX - fretW / 2 + 2) + 'px';
          hit.style.top = (y - strGap / 2 + 1) + 'px';
          hit.style.width = (fretW - 4) + 'px';
          hit.style.height = (strGap - 2) + 'px';
          hit.title = `${global.Theory.midiToName(midi, this.preferFlat)} (String ${5 - sIdx}, Fret ${f})`;

          global.bindInstantTap(hit, () => {
            this._pulseString(sIdx, 320);
            global.PianoAudio.playNotes([midi], { duration: 0.7, immediate: true });
            if (this.onKeyClick) this.onKeyClick(midi);
          });

          const active = dotMap.get(`${sIdx}:${f}`);
          if (active) {
            const dot = document.createElement('div');
            dot.className = 'guitar-dot ' + (active.isBass ? 'bass-dot' : 'note-dot');
            dot.dataset.strDot = String(sIdx);
            populateDot(dot, active);
            hit.appendChild(dot);
          }
          board.appendChild(hit);
        }
      });

      neck.appendChild(board);

      // Fret numbers underneath
      const numRow = document.createElement('div');
      numRow.className = 'guitar-fret-nums';
      numRow.style.paddingLeft = woodLeft + 'px';
      for (let i = 1; i <= numFrets; i++) {
        const f = lh ? (numFrets - i + 1) : i;
        const cell = document.createElement('div');
        cell.className = 'guitar-fret-num' + (f === capo ? ' is-capo' : '') + (f < capo ? ' behind-capo' : '');
        cell.style.width = fretW + 'px';
        cell.textContent = f === capo ? `▲ ${f}` : (f === 5 ? '5★' : String(f));
        numRow.appendChild(cell);
      }
      neck.appendChild(numRow);

      this.guitarScrollEl.appendChild(neck);
      if (lh) {
        requestAnimationFrame(() => {
          this.guitarScrollEl.scrollLeft = this.guitarScrollEl.scrollWidth;
        });
      }
    }

    _renderDulcimer() {
      const DE = global.DulcimerEngine;
      const allMidis = Array.from(new Set([...this.activeNotes, ...this.bassNotes])).sort((a, b) => a - b);
      const matched = DE.matchZones(allMidis, this.bassNotes);

      const activeNames = allMidis.length
        ? allMidis.map(m => global.Theory.midiToName(m, this.preferFlat)).join(' · ')
        : 'Tap any course pad on the Treble or Bass bridge to play';
      this.guitarInfoBar.innerHTML = `<span><strong>🎼 16/15 Hammered Dulcimer</strong> · Treble Bridge (L/R 5ths) &amp; Bass Bridge (L)</span><span class="small muted">${activeNames}</span>`;

      this.dulcimerScrollEl.innerHTML = '';
      const wrap = document.createElement('div');
      wrap.className = 'dulcimer-board';

      // Trapezoid layout: rows drawn top (course 16) down to bottom (course 1)
      const header = document.createElement('div');
      header.className = 'dulcimer-header';
      header.innerHTML = `
        <span class="dulcimer-col-hdr">Treble Left (+5th)</span>
        <span class="dulcimer-bridge-hdr">TREBLE</span>
        <span class="dulcimer-col-hdr">Treble Right</span>
        <span class="dulcimer-col-hdr">Bass Left</span>
        <span class="dulcimer-bridge-hdr">BASS</span>
      `;
      wrap.appendChild(header);

      const makePad = (zoneId, midi, isMarked) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'dulcimer-pad';
        if (isMarked) btn.classList.add('is-marked');
        const hit = matched.get(zoneId);
        if (hit) {
          btn.classList.add(hit.isBass ? 'active-bass' : 'active-note');
          if (!hit.exact) btn.classList.add('approx-oct');
        }
        const name = global.Theory.midiToName(midi, this.preferFlat);
        btn.textContent = this.showLabels ? name : (hit ? name : '·');
        btn.title = `${name} (MIDI ${midi})`;
        global.bindInstantTap(btn, () => {
          global.PianoAudio.playNotes([midi], { duration: 0.9, immediate: true });
          if (this.onKeyClick) this.onKeyClick(midi);
        });
        return btn;
      };

      // 16 courses, rendered top (16) to bottom (1) so lower notes sit closer to player
      for (let i = 15; i >= 0; i--) {
        const tc = DE.TREBLE_COURSES[i];
        const bc = i < DE.BASS_COURSES.length ? DE.BASS_COURSES[i] : null;
        const row = document.createElement('div');
        row.className = 'dulcimer-row';
        // Subtle trapezoid taper (narrower at top, wider toward bottom)
        const insetPct = (i / 15) * 9;
        row.style.marginLeft = insetPct.toFixed(1) + '%';
        row.style.marginRight = insetPct.toFixed(1) + '%';

        const cNum = document.createElement('span');
        cNum.className = 'dulcimer-cnum';
        cNum.textContent = String(tc.course);

        const tlPad = makePad(`tl-${tc.course}`, tc.leftMidi, tc.marked);
        const tBridge = document.createElement('span');
        tBridge.className = 'dulcimer-bridge-peg' + (tc.marked ? ' has-marker' : '');
        tBridge.title = `Treble Course ${tc.course}`;

        const trPad = makePad(`tr-${tc.course}`, tc.rightMidi, tc.marked);

        let blEl, bBridge;
        if (bc) {
          blEl = makePad(`bl-${bc.course}`, bc.midi, bc.marked);
          bBridge = document.createElement('span');
          bBridge.className = 'dulcimer-bridge-peg bass-peg' + (bc.marked ? ' has-marker' : '');
          bBridge.title = `Bass Course ${bc.course}`;
        } else {
          blEl = document.createElement('span');
          blEl.className = 'dulcimer-pad-empty';
          bBridge = document.createElement('span');
          bBridge.className = 'dulcimer-bridge-peg empty-peg';
        }

        row.append(cNum, tlPad, tBridge, trPad, blEl, bBridge);
        wrap.appendChild(row);
      }

      this.dulcimerScrollEl.appendChild(wrap);
    }

  }

  PianoKeyboard._instances = [];
  global.PianoKeyboard = PianoKeyboard;
})(window);
