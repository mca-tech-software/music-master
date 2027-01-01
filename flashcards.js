/* Mode 2: Chord Builder — Jazz-Style Layout (Grand Staff + Instrument Above, Chord & Slash Controls Below) */
(function (global) {
  'use strict';

  const QUICK_PRESETS = [
    { label: 'C',     r: 0, t: 'maj',  b: null },
    { label: 'E♭/G',  r: 3, t: 'maj',  b: 7 },
    { label: 'C/E',   r: 0, t: 'maj',  b: 4 },
    { label: 'F/G',   r: 5, t: 'maj',  b: 7 },
    { label: 'C°/E♭', r: 0, t: 'dim',  b: 3 },
    { label: 'A+/C♯', r: 9, t: 'aug',  b: 1 },
    { label: 'Dm9',   r: 2, t: 'm9',   b: null },
    { label: 'G13',   r: 7, t: '13',   b: null }
  ];

  // Staff helper: convert MIDI to diatonic step (C4 = 28)
  const PC_TO_STEP_SHARP = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
  const PC_TO_ACC_SHARP  = ['', '♯', '', '♯', '', '', '♯', '', '♯', '', '♯', ''];
  const PC_TO_STEP_FLAT  = [0, 1, 1, 2, 2, 3, 4, 4, 5, 5, 6, 6];
  const PC_TO_ACC_FLAT   = ['', '♭', '', '♭', '', '', '♭', '', '♭', '', '♭', ''];

  function midiToStaffPos(midi, preferFlat) {
    const oct = Math.floor(midi / 12) - 1;
    const pc = midi % 12;
    const stepInOct = (preferFlat ? PC_TO_STEP_FLAT : PC_TO_STEP_SHARP)[pc];
    const acc = (preferFlat ? PC_TO_ACC_FLAT : PC_TO_ACC_SHARP)[pc];
    return { step: oct * 7 + stepInOct, acc };
  }

  const FlashcardsModule = {
    rootPc: 0,          // C default (single-select 0..11)
    chordId: 'maj',     // Major default (single-select)
    bassPc: null,       // null = Root Position, or 0..11 for Slash / Inversion bass
    bassOct: 3,         // 2 or 3
    showStaffLabels: true,
    gridVisible: { types: true, bass: true },
    piano: null,
    midiDetectOn: false,
    _detectHeld: new Set(),
    _detectReleased: true,

    init() {
      this.piano = new global.PianoKeyboard(document.getElementById('fc-piano'), { lowOct: 2, highOct: 5 });
      this.bindControls();
      this._midiMatchedLatch = false;
      if (global.MidiInput) {
        global.MidiInput.subscribe((evt) => this.handleMidiEvent(evt));
      }
      this.syncActiveDeckLabel();
      this.render();
    },

    handleMidiEvent(evt) {
      const fb = document.getElementById('fc-midi-feedback');
      if (!global.MidiInput || !global.MidiInput.isConnected()) {
        if (fb) fb.style.display = 'none';
        this._midiMatchedLatch = false;
        return;
      }
      if (!global.MidiInput.isTabActive('tab-flashcards')) return;

      // Live MIDI Chord Detection Mode (includes 5th-omitted jazz shells)
      if (this.midiDetectOn) {
        if (evt.type === 'noteon') {
          if (this._detectReleased) {
            this._detectHeld.clear();
            this._detectReleased = false;
          }
          if (evt.held) evt.held.forEach(n => this._detectHeld.add(n));
        } else if (evt.type === 'noteoff' || evt.type === 'sustainoff') {
          if (!evt.held || evt.held.size === 0) {
            this._detectReleased = true;
          } else {
            this._detectHeld = new Set(evt.held);
          }
        }
        const sorted = Array.from(this._detectHeld).sort((a, b) => a - b);
        if (fb) fb.style.display = 'inline-block';
        if (!sorted.length) {
          if (fb) {
            fb.className = 'midi-pill';
            fb.textContent = '🎹 MIDI Detect ON — play any chord or jazz shell';
          }
          return;
        }
        const matches = global.Theory.identifyChord(sorted, global.AppState.useSymbols);
        if (matches.length) {
          const top = matches[0];
          this.rootPc = top.rootPc;
          this.chordId = top.chordId;
          this.bassPc = (top.bassPc !== null && top.bassPc !== undefined) ? top.bassPc : top.rootPc;
          this.render();
          if (fb) {
            fb.className = 'midi-pill ok';
            fb.textContent = `🎹 Detected: ${top.name} (${top.role})`;
          }
        } else if (fb) {
          fb.className = 'midi-pill';
          fb.textContent = `🎹 Playing: ${sorted.map(m => global.Theory.midiToName(m, false)).join(' – ')}`;
        }
        return;
      }

      const { all, effectiveBassPc } = this.computeVoicing();
      const preferFlat = global.Theory.FLAT_KEY_PCS.has(this.rootPc);
      const name = global.Theory.formatChordName(this.rootPc, this.chordId, effectiveBassPc, global.AppState.useSymbols);

      if (!evt.held || evt.held.size === 0) {
        this._midiMatchedLatch = false;
        if (fb) {
          fb.style.display = 'inline-block';
          fb.className = 'midi-pill';
          fb.textContent = `🎹 MIDI Ready — play ${name}`;
        }
        return;
      }

      const res = global.MidiInput.checkChordMatch(evt.held, all, effectiveBassPc, preferFlat);
      if (fb) fb.style.display = 'inline-block';

      if (res.matched) {
        if (!this._midiMatchedLatch) {
          this._midiMatchedLatch = true;
          global.PianoAudio.playChime();
        }
        if (fb) {
          fb.className = 'midi-pill ok';
          fb.textContent = `🎹 ✔ Matched ${name}! (${res.heldNames.join(' – ')})`;
        }
      } else {
        this._midiMatchedLatch = false;
        if (fb) {
          if (res.bassWrong) {
            fb.className = 'midi-pill warn';
            fb.textContent = `🎹 Almost! Put ${global.Theory.pcName(effectiveBassPc, preferFlat)} in the bass`;
          } else if (res.extraCount > 0) {
            fb.className = 'midi-pill err';
            fb.textContent = `🎹 Playing: ${res.heldNames.join(' – ')} (check chord tones)`;
          } else {
            fb.className = 'midi-pill';
            fb.textContent = `🎹 Playing: ${res.heldNames.join(' – ')} (${res.matchedCount}/${res.totalRequired})`;
          }
        }
      }
    },

    bindControls() {
      const presetWrap = document.getElementById('fc-quick-presets');
      if (presetWrap) {
        QUICK_PRESETS.forEach(p => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'btn btn-sm';
          b.textContent = p.label;
          b.addEventListener('click', () => {
            this.rootPc = p.r;
            this.chordId = p.t;
            this.bassPc = p.b;
            this.render();
            this.play('block');
          });
          presetWrap.appendChild(b);
        });
      }

      document.getElementById('fc-oct2').addEventListener('click', () => { this.bassOct = 2; this.render(); });
      document.getElementById('fc-oct3').addEventListener('click', () => { this.bassOct = 3; this.render(); });
      const detectBtn = document.getElementById('fc-midi-detect');
      if (detectBtn) {
        detectBtn.addEventListener('click', () => {
          this.midiDetectOn = !this.midiDetectOn;
          this._detectHeld.clear();
          this._detectReleased = true;
          detectBtn.classList.toggle('active-pill', this.midiDetectOn);
          detectBtn.textContent = this.midiDetectOn ? '🎹 MIDI Detect: ON' : '🎹 MIDI Detect';
          const fb = document.getElementById('fc-midi-feedback');
          if (fb && global.MidiInput && global.MidiInput.isConnected()) {
            fb.style.display = 'inline-block';
            fb.className = 'midi-pill';
            fb.textContent = this.midiDetectOn ? '🎹 MIDI Detect ON — play any chord or jazz shell' : '🎹 MIDI Ready';
          }
        });
      }
      document.getElementById('fc-staff-labels').addEventListener('click', (e) => {
        this.showStaffLabels = !this.showStaffLabels;
        e.target.textContent = this.showStaffLabels ? 'Staff Labels: ON' : 'Staff Labels: OFF';
        this.render();
      });

      global.bindInstantTap(document.getElementById('fc-play-full'), () => this.play('block'));
      global.bindInstantTap(document.getElementById('fc-play-arp'), () => this.play('arp'));
      global.bindInstantTap(document.getElementById('fc-play-lh'), () => this.play('lh'));
      global.bindInstantTap(document.getElementById('fc-play-rh'), () => this.play('rh'));

      const deckSel = document.getElementById('fc-deck-select');
      if (deckSel) {
        deckSel.addEventListener('change', (e) => {
          const idx = Number(e.target.value) || 0;
          const d = global.AppState && global.AppState.decks[idx];
          if (d && d.deckType !== 'flashcard' && global.DecksModule) {
            global.DecksModule.deckIdx = idx;
            global.AppState.activeDeckIdx = idx;
            global.AppState.save();
            global.DecksModule.render();
          }
        });
      }

      document.getElementById('fc-add-deck').addEventListener('click', () => this.addCurrentToMyDeck());

      document.getElementById('fc-types-toggle').addEventListener('click', (e) => {
        this.gridVisible.types = !this.gridVisible.types;
        e.target.textContent = this.gridVisible.types ? 'Hide Grid' : 'Show Grid';
        document.getElementById('fc-types-grid').classList.toggle('hidden', !this.gridVisible.types);
      });

      document.getElementById('fc-bass-reset').addEventListener('click', () => {
        this.bassPc = null;
        this.render();
      });

      document.getElementById('fc-bass-toggle').addEventListener('click', (e) => {
        this.gridVisible.bass = !this.gridVisible.bass;
        e.target.textContent = this.gridVisible.bass ? 'Hide Grid' : 'Show Grid';
        document.getElementById('fc-bass-grid').classList.toggle('hidden', !this.gridVisible.bass);
      });
    },

    computeVoicing() {
      const effectiveBassPc = (this.bassPc !== null && this.bassPc !== undefined && this.bassPc !== this.rootPc)
        ? this.bassPc
        : null;
      const rh = global.Theory.buildChordMidi(this.rootPc, this.chordId, 4, null, this.bassOct);
      const bassNotePc = effectiveBassPc !== null ? effectiveBassPc : this.rootPc;
      let lhMidi = (this.bassOct + 1) * 12 + bassNotePc;
      const lowestRh = Math.min(...rh);
      while (lhMidi >= lowestRh) lhMidi -= 12;
      const lh = [lhMidi];
      const all = Array.from(new Set([...lh, ...rh])).sort((a, b) => a - b);
      return { lh, rh, all, effectiveBassPc };
    },

    play(which) {
      const { lh, rh, all } = this.computeVoicing();
      if (which === 'lh') global.PianoAudio.playNotes(lh, { duration: 1.4, immediate: true });
      else if (which === 'rh') global.PianoAudio.playNotes(rh, { duration: 1.4, immediate: true });
      else if (which === 'arp') {
        if (this.piano && typeof this.piano.playActiveChord === 'function') this.piano.playActiveChord(all, { duration: 1.8, style: 'arp', immediate: true });
        else global.PianoAudio.playNotes(all, { duration: 1.8, style: 'arp', immediate: true });
      } else {
        if (this.piano && typeof this.piano.playActiveChord === 'function') this.piano.playActiveChord(all, { duration: 1.5, immediate: true });
        else global.PianoAudio.playNotes(all, { duration: 1.5, immediate: true });
      }
    },

    renderGrandStaff(lh, rh, preferFlat) {
      const svgEl = document.getElementById('fc-staff-svg');
      if (!svgEl) return;
      const W = 540, H = 220;
      const trebleBottomY = 92;  // E4 (step 30)
      const bassBottomY   = 186; // G2 (step 18)
      const stepPx = 5.5;

      const yForTreble = (step) => trebleBottomY - (step - 30) * stepPx;
      const yForBass   = (step) => bassBottomY   - (step - 18) * stepPx;

      let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" style="max-width:540px;height:auto;display:block;margin:0 auto;">`;
      s += `<line x1="42" y1="${trebleBottomY - 44}" x2="42" y2="${bassBottomY}" stroke="#0f172a" stroke-width="2.5"/>`;
      s += `<line x1="${W - 22}" y1="${trebleBottomY - 44}" x2="${W - 22}" y2="${bassBottomY}" stroke="#0f172a" stroke-width="2"/>`;

      for (let i = 0; i < 5; i++) {
        const yt = trebleBottomY - i * (stepPx * 2);
        const yb = bassBottomY - i * (stepPx * 2);
        s += `<line x1="42" y1="${yt}" x2="${W - 22}" y2="${yt}" stroke="#334155" stroke-width="1.2"/>`;
        s += `<line x1="42" y1="${yb}" x2="${W - 22}" y2="${yb}" stroke="#334155" stroke-width="1.2"/>`;
      }

      s += `<text x="52" y="${trebleBottomY - 6}" font-size="52" fill="#0f172a" font-family="serif">𝄞</text>`;
      s += `<text x="52" y="${bassBottomY - 12}" font-size="40" fill="#0f172a" font-family="serif">𝄢</text>`;

      s += `<text x="108" y="28" font-size="11" font-weight="700" fill="#0284c7">RH Treble (Chord)</text>`;
      s += `<text x="108" y="132" font-size="11" font-weight="700" fill="#b45309">LH Bass (${this.bassPc !== null && this.bassPc !== this.rootPc ? 'Slash Bass' : 'Root'})</text>`;

      const drawHand = (midiList, clef, color) => {
        const baseX = 270;
        const items = midiList.map(m => Object.assign({ midi: m }, midiToStaffPos(m, preferFlat))).sort((a, b) => a.step - b.step);
        let prevStep = -999;
        let shifted = false;
        let accCol = 0;

        items.forEach((it, idx) => {
          const y = clef === 'treble' ? yForTreble(it.step) : yForBass(it.step);
          shifted = (it.step - prevStep === 1 && !shifted);
          const nx = baseX + (shifted ? 14 : 0);
          prevStep = it.step;

          const minLine = clef === 'treble' ? 30 : 18;
          const maxLine = clef === 'treble' ? 38 : 26;
          if (it.step < minLine) {
            for (let st = minLine - 2; st >= it.step; st -= 2) {
              const ly = clef === 'treble' ? yForTreble(st) : yForBass(st);
              s += `<line x1="${nx - 12}" y1="${ly}" x2="${nx + 12}" y2="${ly}" stroke="#0f172a" stroke-width="1.4"/>`;
            }
          } else if (it.step > maxLine) {
            for (let st = maxLine + 2; st <= it.step; st += 2) {
              const ly = clef === 'treble' ? yForTreble(st) : yForBass(st);
              s += `<line x1="${nx - 12}" y1="${ly}" x2="${nx + 12}" y2="${ly}" stroke="#0f172a" stroke-width="1.4"/>`;
            }
          }

          if (it.acc) {
            const ax = baseX - 20 - (accCol % 2) * 14;
            accCol++;
            s += `<text x="${ax}" y="${y + 5}" font-size="16" font-weight="800" fill="${color}">${it.acc}</text>`;
          }

          s += `<ellipse cx="${nx}" cy="${y}" rx="7.2" ry="5.2" transform="rotate(-18 ${nx} ${y})" fill="${color}" stroke="#0f172a" stroke-width="1.1"/>`;

          if (this.showStaffLabels) {
            const lx = baseX + 42 + (idx % 2) * 38;
            s += `<text x="${lx}" y="${y + 4}" font-size="11" font-weight="700" fill="${color}">${global.Theory.midiToName(it.midi, preferFlat)}</text>`;
          }
        });
      };

      drawHand(rh, 'treble', '#0284c7');
      drawHand(lh, 'bass', '#d97706');

      s += '</svg>';
      svgEl.innerHTML = s;
    },

    render() {
      const useSym = global.AppState.useSymbols;
      const preferFlat = global.Theory.FLAT_KEY_PCS.has(this.rootPc);

      document.getElementById('fc-oct2').classList.toggle('active-pill', this.bassOct === 2);
      document.getElementById('fc-oct3').classList.toggle('active-pill', this.bassOct === 3);

      // 1. Key / Root Grid (Single-Select)
      const kGrid = document.getElementById('fc-keys-grid');
      kGrid.innerHTML = '';
      global.Theory.DISPLAY_KEYS.forEach((label, pc) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip' + (this.rootPc === pc ? ' selected' : '');
        b.textContent = label;
        b.addEventListener('click', () => {
          this.rootPc = pc;
          this.render();
        });
        kGrid.appendChild(b);
      });
      document.getElementById('fc-keys-count').textContent = global.Theory.DISPLAY_KEYS[this.rootPc];

      // 2. Chord Types Grid (Single-Select, grouped)
      const tGrid = document.getElementById('fc-types-grid');
      tGrid.innerHTML = '';
      let lastGroup = '';
      global.Theory.CHORD_TYPES.forEach(c => {
        if (c.group !== lastGroup) {
          const gLbl = document.createElement('div');
          gLbl.className = 'group-sublabel';
          gLbl.textContent = c.group;
          tGrid.appendChild(gLbl);
          lastGroup = c.group;
        }
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip' + (this.chordId === c.id ? ' selected' : '');
        b.textContent = global.Theory.chipLabelForChord(c, useSym);
        b.title = c.name;
        b.addEventListener('click', () => {
          this.chordId = c.id;
          this.render();
        });
        tGrid.appendChild(b);
      });
      const activeType = global.Theory.CHORD_BY_ID[this.chordId];
      document.getElementById('fc-types-count').textContent = activeType ? global.Theory.chipLabelForChord(activeType, useSym) : '';

      // 3. Slash / Bass Note Grid with Harmonic Role (Single-Select)
      const chordPcs = new Set(global.Theory.CHORD_BY_ID[this.chordId].intervals.map(iv => iv % 12));
      const bGrid = document.getElementById('fc-bass-grid');
      bGrid.innerHTML = '';

      const effectiveBassPc = (this.bassPc !== null && this.bassPc !== undefined && this.bassPc !== this.rootPc)
        ? this.bassPc
        : null;

      global.Theory.DISPLAY_KEYS.forEach((k, pc) => {
        const rel = (pc - this.rootPc + 12) % 12;
        const role = rel === 0 ? 'Root' : (chordPcs.has(rel) ? (global.Theory.INTERVAL_LABELS[rel] || 'Tone') : 'Ext');
        const isActive = effectiveBassPc === null ? (pc === this.rootPc) : (pc === effectiveBassPc);
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip' + (isActive ? ' bass-selected' : '');
        b.innerHTML = `${k}<div style="font-size:0.7rem;opacity:0.82">${role}</div>`;
        b.addEventListener('click', () => {
          this.bassPc = (pc === this.rootPc) ? null : pc;
          this.render();
        });
        bGrid.appendChild(b);
      });

      const bassBadge = document.getElementById('fc-bass-count');
      if (effectiveBassPc === null) {
        bassBadge.textContent = `Root (${global.Theory.DISPLAY_KEYS[this.rootPc]})`;
      } else {
        const rel = (effectiveBassPc - this.rootPc + 12) % 12;
        const role = chordPcs.has(rel) ? (global.Theory.INTERVAL_LABELS[rel] || 'Chord Tone') : 'External Bass';
        bassBadge.textContent = `/${global.Theory.pcName(effectiveBassPc, preferFlat)} (${role})`;
      }

      // 4. Update Stage Display, Grand Staff & Piano/Guitar
      const { lh, rh, all } = this.computeVoicing();
      const name = global.Theory.formatChordName(this.rootPc, this.chordId, effectiveBassPc, useSym);
      const formula = global.Theory.getFormula(this.chordId);
      const lhStr = lh.map(m => global.Theory.midiToName(m, preferFlat)).join(' – ');
      const rhStr = rh.map(m => global.Theory.midiToName(m, preferFlat)).join(' – ');

      document.getElementById('fc-title').textContent = name;
      document.getElementById('fc-sub').textContent =
        `LH Bass: ${lhStr}   |   RH Treble: ${rhStr}   ·   Formula: ${formula}`;

      this.renderGrandStaff(lh, rh, preferFlat);
      this.piano.setNotes(all, lh, preferFlat);
    },

    syncActiveDeckLabel() {
      const sel = document.getElementById('fc-deck-select');
      if (sel && typeof global.populateGroupedDeckSelect === 'function') {
        global.populateGroupedDeckSelect(sel);
      }
    },

    addCurrentToMyDeck() {
      const sel = document.getElementById('fc-deck-select');
      const chosenIdx = sel ? (Number(sel.value) || 0) : (global.AppState.activeDeckIdx || 0);
      const effectiveBassPc = (this.bassPc !== null && this.bassPc !== undefined && this.bassPc !== this.rootPc)
        ? this.bassPc
        : null;
      const beatsEl = document.getElementById('fc-add-beats');
      const beats = beatsEl ? (Number(beatsEl.value) || 4) : 4;

      const res = global.DecksModule.addCardToDeckIndex(chosenIdx, {
        rootPc: this.rootPc,
        chordId: this.chordId,
        bassPc: effectiveBassPc,
        beats
      });
      const targetDeck = global.AppState.decks[chosenIdx];
      const name = global.Theory.formatChordName(this.rootPc, this.chordId, effectiveBassPc, global.AppState.useSymbols);
      const statusEl = document.getElementById('fc-status');
      if (statusEl && targetDeck) {
        if (res && res.duplicate) {
          statusEl.textContent = `${name} is already in Flashcard Deck "${targetDeck.name}" (no duplicates in Flashcard Decks).`;
        } else {
          statusEl.textContent = `Added ${name} (${beats} beats) to "${targetDeck.name}" (${targetDeck.cards.length} chords)!`;
        }
      }
    },

    // Compatibility hooks for decks.js & app.js
    rebuildDeck() {
      this.syncActiveDeckLabel();
      this.render();
    },

    refreshNotation() {
      this.render();
    }
  };

  global.FlashcardsModule = FlashcardsModule;
})(window);
