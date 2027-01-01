/* Mode 4: Jazz Chord Builder — Open Bass Clef + Harmonic Treble Clef + Live Grand Staff SVG */
(function (global) {
  'use strict';

  const FAMILIES = [
    { id: 'maj7',  sym: 'Δ7',   txt: 'maj7',    third: 4, fifth: 7, seventh: 11 },
    { id: 'm7',    sym: 'm7',   txt: 'm7',      third: 3, fifth: 7, seventh: 10 },
    { id: '7',     sym: '7',    txt: '7',       third: 4, fifth: 7, seventh: 10 },
    { id: 'm7b5',  sym: 'ø7',   txt: 'm7♭5',    third: 3, fifth: 6, seventh: 10 },
    { id: 'dim7',  sym: '°7',   txt: 'dim7',    third: 3, fifth: 6, seventh: 9  },
    { id: '7sus4', sym: '7sus4',txt: '7sus4',   third: 5, fifth: 7, seventh: 10 },
    { id: 'mmaj7', sym: 'mΔ7',  txt: 'm(maj7)', third: 3, fifth: 7, seventh: 11 }
  ];

  const BASS_PATTERNS = [
    { id: 'shell17',   label: 'Open Shell (1–7)',     fn: f => [0, f.seventh] },
    { id: 'open10',    label: 'Open 10th (1–5–10)',   fn: f => [0, f.fifth, f.third + 12] },
    { id: 'open5',     label: 'Open 5th (1–5)',       fn: f => [0, f.fifth] },
    { id: 'root3',     label: 'Root + 3rd (1–3)',     fn: f => [0, f.third] },
    { id: 'open157',   label: 'Open 1–5–7',           fn: f => [0, f.fifth, f.seventh] },
    { id: 'rootOnly',  label: 'Root Only (1)',        fn: () => [0] },
    { id: 'rootless37',label: 'Rootless Shell (3–7)', fn: f => [f.third, f.seventh] }
  ];

  const TREBLE_TONES = [
    { id: '1',   iv: 0,  label: '1' },
    { id: 'b9',  iv: 1,  label: '♭9' },
    { id: '9',   iv: 2,  label: '9' },
    { id: '#9',  iv: 3,  label: '♯9/♭3' },
    { id: '3',   iv: 4,  label: '3' },
    { id: '11',  iv: 5,  label: '11' },
    { id: '#11', iv: 6,  label: '♯11/♭5' },
    { id: '5',   iv: 7,  label: '5' },
    { id: 'b13', iv: 8,  label: '♭13/♯5' },
    { id: '13',  iv: 9,  label: '13' },
    { id: 'b7',  iv: 10, label: '♭7' },
    { id: '7',   iv: 11, label: '7' },
    { id: '8va', iv: 12, label: '8va' }
  ];

  const TREBLE_PRESETS = [
    { id: 'smooth9', label: 'Smooth 9th',       fn: f => [f.third, f.fifth, f.seventh, 14] },
    { id: 'lush913', label: 'Lush 9/13',        fn: f => [f.third, f.seventh, 14, 21] },
    { id: 'quartal', label: 'Quartal / So What',fn: f => [f.third, f.third + 5, f.third + 10, f.third + 15] },
    { id: 'upperII', label: 'Upper Triad II',   fn: () => [2, 6, 9] },
    { id: 'upperbVI',label: 'Upper Triad ♭VI',  fn: () => [8, 12, 15] },
    { id: 'altered', label: 'Altered (♭9/♯9/♭13)', fn: f => [f.third, f.seventh, 13, 20] },
    { id: 'guide',   label: 'Guide Tones (3–7)',fn: f => [f.third, f.seventh] }
  ];

  const JAZZ_QUICK_PRESETS = [
    { label: 'Dm9',      r: 2,  fam: 'm7',    bass: 'shell17', treble: [3, 7, 10, 14] },
    { label: 'G13',      r: 7,  fam: '7',     bass: 'shell17', treble: [4, 9, 10, 14] },
    { label: 'CΔ9',      r: 0,  fam: 'maj7',  bass: 'open10',  treble: [7, 11, 14] },
    { label: 'G7alt',    r: 7,  fam: '7',     bass: 'shell17', treble: [4, 10, 13, 20] },
    { label: 'Aø7(11)',  r: 9,  fam: 'm7b5',  bass: 'open5',   treble: [3, 6, 10, 17] },
    { label: 'B♭9sus4',  r: 10, fam: '7sus4', bass: 'open5',   treble: [5, 10, 14] }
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

  const JazzModule = {
    rootPc: 2, // D
    famId: 'm7',
    bassPatternId: 'shell17',
    bassOct: 2,
    trebleIntervals: [3, 7, 10, 14], // relative semitones from root (placed in treble C4-C6)
    showStaffLabels: true,
    piano: null,
    midiDetectOn: false,
    _detectHeld: new Set(),
    _detectReleased: true,

    init() {
      this.piano = new global.PianoKeyboard(document.getElementById('jz-piano'), { lowOct: 2, highOct: 5 });

      const qWrap = document.getElementById('jz-quick-presets');
      JAZZ_QUICK_PRESETS.forEach(p => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn btn-sm';
        b.textContent = p.label;
        b.addEventListener('click', () => {
          this.rootPc = p.r;
          this.famId = p.fam;
          this.bassPatternId = p.bass;
          this.trebleIntervals = p.treble.slice();
          this.render();
          this.play('full');
        });
        qWrap.appendChild(b);
      });

      document.getElementById('jz-oct2').addEventListener('click', () => { this.bassOct = 2; this.render(); });
      document.getElementById('jz-oct3').addEventListener('click', () => { this.bassOct = 3; this.render(); });
      document.getElementById('jz-staff-labels').addEventListener('click', (e) => {
        this.showStaffLabels = !this.showStaffLabels;
        e.target.textContent = this.showStaffLabels ? 'Staff Labels: ON' : 'Staff Labels: OFF';
        this.render();
      });

      global.bindInstantTap(document.getElementById('jz-play-full'), () => this.play('full'));
      global.bindInstantTap(document.getElementById('jz-play-arp'), () => this.play('arp'));
      global.bindInstantTap(document.getElementById('jz-play-lh'), () => this.play('lh'));
      global.bindInstantTap(document.getElementById('jz-play-rh'), () => this.play('rh'));
      const jzDetectBtn = document.getElementById('jz-midi-detect');
      if (jzDetectBtn) {
        jzDetectBtn.addEventListener('click', () => {
          this.midiDetectOn = !this.midiDetectOn;
          this._detectHeld.clear();
          this._detectReleased = true;
          jzDetectBtn.classList.toggle('active-pill', this.midiDetectOn);
          jzDetectBtn.textContent = this.midiDetectOn ? '🎹 MIDI Detect: ON' : '🎹 MIDI Detect';
          const fb = document.getElementById('jz-midi-feedback');
          if (fb && global.MidiInput && global.MidiInput.isConnected()) {
            fb.style.display = 'inline-block';
            fb.className = 'midi-pill';
            fb.textContent = this.midiDetectOn ? '🎹 MIDI Detect ON — play any jazz chord or shell' : '🎹 MIDI Ready';
          }
        });
      }

      document.getElementById('jz-add-deck').addEventListener('click', () => {
        const { lh, rh, title } = this.computeVoicing();
        const sel = document.getElementById('jz-deck-select');
        const chosenIdx = sel ? (Number(sel.value) || 0) : (global.AppState.activeDeckIdx || 0);
        const beatsEl = document.getElementById('jz-add-beats');
        const beats = beatsEl ? (Number(beatsEl.value) || 4) : 4;
        const res = global.DecksModule.addCardToDeckIndex(chosenIdx, {
          rootPc: this.rootPc,
          chordId: this.famId,
          bassPc: null,
          beats,
          customMidi: [...lh, ...rh],
          customBass: lh,
          customLabel: title
        });
        const targetDeck = global.AppState.decks[chosenIdx];
        const statusEl = document.getElementById('jz-status');
        if (statusEl && targetDeck) {
          if (res && res.duplicate) {
            statusEl.textContent = `"${title}" is already in Flashcard Deck "${targetDeck.name}".`;
          } else {
            statusEl.textContent = `Added "${title}" (${beats} beats) to "${targetDeck.name}"!`;
          }
        }
      });

      this._midiMatchedLatch = false;
      if (global.MidiInput) {
        global.MidiInput.subscribe((evt) => this.handleMidiEvent(evt));
      }
      this.syncActiveDeckLabel();
      this.render();
    },

    handleMidiEvent(evt) {
      const fb = document.getElementById('jz-midi-feedback');
      if (!global.MidiInput || !global.MidiInput.isConnected()) {
        if (fb) fb.style.display = 'none';
        this._midiMatchedLatch = false;
        return;
      }
      if (!global.MidiInput.isTabActive('tab-jazz')) return;

      // Live MIDI Chord Detection Mode (supports 5th-omitted jazz shells)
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
            fb.textContent = '🎹 MIDI Detect ON — play any jazz chord or shell';
          }
          return;
        }
        const matches = global.Theory.identifyChord(sorted, global.AppState.useSymbols);
        if (matches.length) {
          const top = matches[0];
          const famMap = {
            maj: 'maj7', maj7: 'maj7', maj9: 'maj7', maj13: 'maj7', '6': 'maj7', '69': 'maj7', maj7s11: 'maj7',
            m: 'm7', m7: 'm7', m9: 'm7', m11: 'm7', m13: 'm7', m6: 'm7',
            '7': '7', '9': '7', '13': '7', '7b9': '7', '7s9': '7', '7alt': '7', '7b5': '7', '7s5': '7',
            m7b5: 'm7b5',
            dim: 'dim7', dim7: 'dim7',
            sus4: '7sus4', '7sus4': '7sus4', '9sus4': '7sus4',
            mmaj7: 'mmaj7'
          };
          this.rootPc = top.rootPc;
          this.famId = famMap[top.chordId] || 'maj7';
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

      const { lh, rh, title } = this.computeVoicing();
      const all = [...lh, ...rh];
      const preferFlat = global.Theory.FLAT_KEY_PCS.has(this.rootPc);

      if (!evt.held || evt.held.size === 0) {
        this._midiMatchedLatch = false;
        if (fb) {
          fb.style.display = 'inline-block';
          fb.className = 'midi-pill';
          fb.textContent = `🎹 MIDI Ready — play ${title}`;
        }
        return;
      }

      const res = global.MidiInput.checkChordMatch(evt.held, all, null, preferFlat);
      if (fb) fb.style.display = 'inline-block';

      if (res.matched) {
        if (!this._midiMatchedLatch) {
          this._midiMatchedLatch = true;
          global.PianoAudio.playChime();
        }
        if (fb) {
          fb.className = 'midi-pill ok';
          fb.textContent = `🎹 ✔ Matched ${title}! (${res.heldNames.join(' – ')})`;
        }
      } else {
        this._midiMatchedLatch = false;
        if (fb) {
          if (res.extraCount > 0) {
            fb.className = 'midi-pill err';
            fb.textContent = `🎹 Playing: ${res.heldNames.join(' – ')} (check voicing tones)`;
          } else {
            fb.className = 'midi-pill';
            fb.textContent = `🎹 Playing: ${res.heldNames.join(' – ')} (${res.matchedCount}/${res.totalRequired})`;
          }
        }
      }
    },

    syncActiveDeckLabel() {
      const sel = document.getElementById('jz-deck-select');
      if (sel && typeof global.populateGroupedDeckSelect === 'function') {
        global.populateGroupedDeckSelect(sel);
      }
    },

    getFamily() {
      return FAMILIES.find(f => f.id === this.famId) || FAMILIES[0];
    },

    computeVoicing() {
      const fam = this.getFamily();
      const pat = BASS_PATTERNS.find(p => p.id === this.bassPatternId) || BASS_PATTERNS[0];
      const baseBassMidi = (this.bassOct + 1) * 12 + this.rootPc;
      const lh = pat.fn(fam).map(iv => baseBassMidi + iv).filter(m => m >= 24 && m <= 76);

      const trebleRoot = 60 + this.rootPc; // C4..B4
      const rh = this.trebleIntervals.map(iv => {
        let m = trebleRoot + (iv % 12);
        if (iv >= 12) m += 12;
        while (m < 60) m += 12;
        while (m > 84) m -= 12;
        return m;
      });
      const rhUnique = Array.from(new Set(rh)).sort((a, b) => a - b);
      const lhUnique = Array.from(new Set(lh)).sort((a, b) => a - b);

      const useSym = global.AppState.useSymbols;
      const rootStr = global.Theory.DISPLAY_KEYS[this.rootPc];
      const famStr = useSym ? fam.sym : fam.txt;
      const extTags = [];
      const modSet = new Set(this.trebleIntervals.map(iv => ((iv % 12) + 12) % 12));
      if (modSet.has(1)) extTags.push('♭9');
      if (modSet.has(2)) extTags.push('9');
      if (modSet.has(3) && fam.third === 4) extTags.push('♯9');
      if (modSet.has(5) && fam.third !== 5) extTags.push('11');
      if (modSet.has(6) && fam.fifth === 7) extTags.push('♯11');
      if (modSet.has(8)) extTags.push('♭13');
      if (modSet.has(9) && fam.id !== 'dim7') extTags.push('13');

      const title = extTags.length ? `${rootStr}${famStr}(${extTags.join(',')})` : `${rootStr}${famStr}`;
      return { lh: lhUnique, rh: rhUnique, title };
    },

    play(which) {
      const { lh, rh } = this.computeVoicing();
      const all = [...lh, ...rh];
      if (which === 'lh') global.PianoAudio.playNotes(lh, { duration: 1.5, immediate: true });
      else if (which === 'rh') global.PianoAudio.playNotes(rh, { duration: 1.5, immediate: true });
      else if (which === 'arp') {
        if (this.piano && typeof this.piano.playActiveChord === 'function') this.piano.playActiveChord(all, { duration: 1.8, style: 'arp', immediate: true });
        else global.PianoAudio.playNotes(all, { duration: 1.8, style: 'arp', immediate: true });
      } else {
        if (this.piano && typeof this.piano.playActiveChord === 'function') this.piano.playActiveChord(all, { duration: 1.6, immediate: true });
        else global.PianoAudio.playNotes(all, { duration: 1.6, immediate: true });
      }
    },

    renderGrandStaff(lh, rh, preferFlat) {
      const svgEl = document.getElementById('jz-staff-svg');
      const W = 540, H = 220;
      const trebleBottomY = 92;  // E4 (step 30)
      const bassBottomY   = 186; // G2 (step 18)
      const stepPx = 5.5;        // half a staff space

      const yForTreble = (step) => trebleBottomY - (step - 30) * stepPx;
      const yForBass   = (step) => bassBottomY   - (step - 18) * stepPx;

      let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" style="max-width:540px;height:auto;display:block;margin:0 auto;">`;
      // Brace & left barline
      s += `<line x1="42" y1="${trebleBottomY - 44}" x2="42" y2="${bassBottomY}" stroke="#0f172a" stroke-width="2.5"/>`;
      s += `<line x1="${W - 22}" y1="${trebleBottomY - 44}" x2="${W - 22}" y2="${bassBottomY}" stroke="#0f172a" stroke-width="2"/>`;

      // Treble 5 lines (E4, G4, B4, D5, F5 -> steps 30, 32, 34, 36, 38)
      for (let i = 0; i < 5; i++) {
        const y = trebleBottomY - i * (stepPx * 2);
        s += `<line x1="42" y1="${y}" x2="${W - 22}" y2="${y}" stroke="#334155" stroke-width="1.2"/>`;
      }
      // Bass 5 lines (G2, B2, D3, F3, A3 -> steps 18, 20, 22, 24, 26)
      for (let i = 0; i < 5; i++) {
        const y = bassBottomY - i * (stepPx * 2);
        s += `<line x1="42" y1="${y}" x2="${W - 22}" y2="${y}" stroke="#334155" stroke-width="1.2"/>`;
      }

      // Clef glyphs
      s += `<text x="52" y="${trebleBottomY - 6}" font-size="52" fill="#0f172a" font-family="serif">𝄞</text>`;
      s += `<text x="52" y="${bassBottomY - 12}" font-size="40" fill="#0f172a" font-family="serif">𝄢</text>`;

      // Hand labels
      s += `<text x="108" y="28" font-size="11" font-weight="700" fill="#0284c7">RH Treble (Harmonic)</text>`;
      s += `<text x="108" y="132" font-size="11" font-weight="700" fill="#b45309">LH Bass (Open)</text>`;

      const drawHand = (midiList, clef, color) => {
        const baseX = 270;
        const items = midiList.map(m => Object.assign({ midi: m }, midiToStaffPos(m, preferFlat))).sort((a, b) => a.step - b.step);
        let prevStep = -999;
        let shifted = false;
        let accCol = 0;

        items.forEach((it, idx) => {
          const y = clef === 'treble' ? yForTreble(it.step) : yForBass(it.step);
          if (it.step - prevStep === 1 && !shifted) {
            shifted = true;
          } else {
            shifted = false;
          }
          const nx = baseX + (shifted ? 14 : 0);
          prevStep = it.step;

          // Ledger lines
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

          // Accidental
          if (it.acc) {
            const ax = baseX - 20 - (accCol % 2) * 14;
            accCol++;
            s += `<text x="${ax}" y="${y + 5}" font-size="16" font-weight="800" fill="${color}">${it.acc}</text>`;
          }

          // Notehead
          s += `<ellipse cx="${nx}" cy="${y}" rx="7.2" ry="5.2" transform="rotate(-18 ${nx} ${y})" fill="${color}" stroke="#0f172a" stroke-width="1.1"/>`;

          // Label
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
      const fam = this.getFamily();
      const preferFlat = global.Theory.FLAT_KEY_PCS.has(this.rootPc);

      document.getElementById('jz-oct2').classList.toggle('active-pill', this.bassOct === 2);
      document.getElementById('jz-oct3').classList.toggle('active-pill', this.bassOct === 3);

      // Root Grid
      const rGrid = document.getElementById('jz-root-grid');
      rGrid.innerHTML = '';
      global.Theory.DISPLAY_KEYS.forEach((k, pc) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip' + (this.rootPc === pc ? ' selected' : '');
        b.textContent = k;
        b.addEventListener('click', () => { this.rootPc = pc; this.render(); });
        rGrid.appendChild(b);
      });

      // Family Grid
      const fGrid = document.getElementById('jz-fam-grid');
      fGrid.innerHTML = '';
      FAMILIES.forEach(f => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip' + (this.famId === f.id ? ' selected' : '');
        b.textContent = f.id === 'm7b5' ? (useSym ? 'ø7 (m7♭5)' : 'm7♭5 (ø7)') : (useSym ? f.sym : f.txt);
        b.addEventListener('click', () => {
          this.famId = f.id;
          // Refresh treble to smooth 9th for new family
          this.trebleIntervals = [f.third, f.fifth, f.seventh, 14];
          this.render();
        });
        fGrid.appendChild(b);
      });

      // LH Bass Pattern Grid
      const bGrid = document.getElementById('jz-bass-grid');
      bGrid.innerHTML = '';
      BASS_PATTERNS.forEach(p => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip' + (this.bassPatternId === p.id ? ' bass-selected' : '');
        b.textContent = p.label;
        b.addEventListener('click', () => { this.bassPatternId = p.id; this.render(); });
        bGrid.appendChild(b);
      });

      // RH Harmonic Preset Buttons
      const tpWrap = document.getElementById('jz-treble-presets');
      tpWrap.innerHTML = '';
      TREBLE_PRESETS.forEach(tp => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn btn-sm';
        b.textContent = tp.label;
        b.addEventListener('click', () => {
          this.trebleIntervals = tp.fn(fam);
          this.render();
          this.play('full');
        });
        tpWrap.appendChild(b);
      });

      // RH Individual Tone Toggles
      const tGrid = document.getElementById('jz-treble-tones');
      tGrid.innerHTML = '';
      const activeMods = new Set(this.trebleIntervals.map(iv => (iv === 12 ? 12 : ((iv % 12) + 12) % 12)));
      TREBLE_TONES.forEach(t => {
        const isOn = activeMods.has(t.iv);
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip' + (isOn ? ' selected' : '');
        b.textContent = t.label;
        b.addEventListener('click', () => {
          if (isOn) {
            this.trebleIntervals = this.trebleIntervals.filter(iv => (iv === 12 ? 12 : ((iv % 12) + 12) % 12) !== t.iv);
          } else {
            this.trebleIntervals.push(t.iv);
          }
          this.render();
        });
        tGrid.appendChild(b);
      });

      const { lh, rh, title } = this.computeVoicing();
      document.getElementById('jz-title').textContent = title;
      document.getElementById('jz-sub').textContent =
        `LH Bass: ${lh.map(m => global.Theory.midiToName(m, preferFlat)).join(' – ')}   |   RH Treble: ${rh.map(m => global.Theory.midiToName(m, preferFlat)).join(' – ')}`;

      this.renderGrandStaff(lh, rh, preferFlat);
      this.piano.setNotes([...lh, ...rh], lh, preferFlat);
    }
  };

  global.JazzModule = JazzModule;
})(window);
