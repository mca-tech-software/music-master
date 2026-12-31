/* Expandable Touch-Friendly C1-C7 Piano Keyboard + Interactive Guitar Fretboard (Capo, Finger #s, Left-Handed Flip) */
(function (global) {
  'use strict';

  const BLACK_PCS = new Set([1, 3, 6, 8, 10]);
  const GUITAR_LABEL_MODES = ['both', 'fingers', 'notes', 'off'];

  function getGlobalInstrument() {
    if (global.AppState && global.AppState.instrument === 'guitar') return 'guitar';
    return 'piano';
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

      PianoKeyboard._instances.push(this);
      this._buildShell();
      this.render();
    }

    static setGlobalInstrument(inst) {
      const next = inst === 'guitar' ? 'guitar' : 'piano';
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

      instGrp.append(this.btnInstPiano, this.btnInstGuitar);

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

      this.btnStrum = this._mkBtn('🎸 Strum', () => this.strumCurrent(), true);
      this.btnStrum.classList.add('btn-primary');

      this.guitarControls.append(
        keyWrap,
        fretWrap,
        this.btnLeftHanded,
        this.btnPrevVoicing,
        this.voicingBadge,
        this.btnNextVoicing,
        this.btnStrum
      );

      // Right group (Context-aware Labels toggle)
      const rightGrp = document.createElement('div');
      rightGrp.className = 'piano-toolbar-group';

      this.lblBtn = this._mkBtn('Key Labels: ON', () => {
        if (getGlobalInstrument() === 'guitar') {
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

      // Scrollable Guitar Container
      this.guitarScrollEl = document.createElement('div');
      this.guitarScrollEl.className = 'guitar-scroll';
      this.guitarScrollEl.style.display = 'none';

      this.wrap.append(this.toolbar, this.guitarInfoBar, this.scrollEl, this.guitarScrollEl);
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

    strumCurrent() {
      if (this.currentMode === 'exact') {
        const all = Array.from(new Set([...this.activeNotes, ...this.bassNotes])).sort((a, b) => a - b);
        if (all.length) global.PianoAudio.playNotes(all, { style: 'strum', duration: 1.5, immediate: true });
        return;
      }
      const v = this.voicings[this.voicingIdx];
      if (v && v.midis && v.midis.length) {
        global.PianoAudio.playNotes(v.midis, { style: 'strum', duration: 1.5, immediate: true });
      } else {
        const all = Array.from(new Set([...this.activeNotes, ...this.bassNotes])).sort((a, b) => a - b);
        if (all.length) global.PianoAudio.playNotes(all, { style: 'strum', duration: 1.5, immediate: true });
      }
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
      const inst = getGlobalInstrument();
      this.btnInstPiano.classList.toggle('active', inst === 'piano');
      this.btnInstGuitar.classList.toggle('active', inst === 'guitar');

      if (inst === 'guitar' && global.GuitarEngine) {
        this.pianoControls.style.display = 'none';
        this.scrollEl.style.display = 'none';
        this.guitarControls.style.display = 'flex';
        this.guitarScrollEl.style.display = 'block';
        this.guitarInfoBar.style.display = 'flex';
        this.lblBtn.textContent = guitarLabelButtonText(getGlobalGuitarLabelMode());
        this._renderGuitar();
      } else {
        this.pianoControls.style.display = 'flex';
        this.scrollEl.style.display = 'block';
        this.guitarControls.style.display = 'none';
        this.guitarScrollEl.style.display = 'none';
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

      this.capoFretSelect.value = String(capo);
      this.capoKeySelect.value = capoKey;
      this.btnLeftHanded.textContent = lh ? 'LH Flip: ON' : 'LH Flip: OFF';
      this.btnLeftHanded.classList.toggle('active-pill', lh);

      const allMidis = Array.from(new Set([...this.activeNotes, ...this.bassNotes])).sort((a, b) => a - b);
      const bassArr = Array.from(this.bassNotes);
      const useExact = this.currentMode === 'exact' || allMidis.length < 3;

      let activeVoicing = null;
      let exactDots = [];

      if (!useExact && allMidis.length >= 3) {
        this.voicings = GE.findVoicings(allMidis, bassArr.length ? bassArr : null, capo, useSym);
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
        const shapeInfo = (!useExact && allMidis.length >= 3) ? GE.getCapoShapeName(allMidis, capo, useSym) : null;
        if (shapeInfo) {
          infoParts.push(`<span class="capo-pill">CAPO FRET ${capo}</span> <strong>Play ${shapeInfo.shape} shape</strong> <span class="muted">→ Sounds ${shapeInfo.sounding}</span>`);
        } else {
          infoParts.push(`<span class="capo-pill">CAPO FRET ${capo}</span> <span class="muted">Open strings raised +${capo} semitone${capo > 1 ? 's' : ''}</span>`);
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
          global.PianoAudio.playNotes([openMidi], { duration: 0.7, immediate: true });
          if (this.onKeyClick) this.onKeyClick(openMidi);
        });

        if (openDot) {
          const dot = document.createElement('div');
          dot.className = 'guitar-dot open-dot ' + (openDot.isBass ? 'bass-dot' : 'note-dot');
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
            global.PianoAudio.playNotes([midi], { duration: 0.7, immediate: true });
            if (this.onKeyClick) this.onKeyClick(midi);
          });

          if (active) {
            const dot = document.createElement('div');
            dot.className = 'guitar-dot ' + (active.isBass ? 'bass-dot' : 'note-dot');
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
  }

  PianoKeyboard._instances = [];
  global.PianoKeyboard = PianoKeyboard;
})(window);
