/* Mode 6: Harmony — Barbershop & Gospel Quartet Vocal Lineup Arranger (High Tenor, Lead, Baritone, Bass) */
(function (global) {
  'use strict';

  const MAJOR_SCALE = [0, 2, 4, 5, 7, 9, 11];
  const MINOR_SCALE = [0, 2, 3, 5, 7, 8, 10];

  const DIATONIC_MAJOR = [
    { deg: 0, romTriad: 'I',    rom7: 'IΔ7',   triadId: 'maj',  sevId: 'maj7',  role: 'Tonic' },
    { deg: 1, romTriad: 'ii',   rom7: 'ii7',   triadId: 'min',  sevId: 'm7',    role: 'Supertonic' },
    { deg: 2, romTriad: 'iii',  rom7: 'iii7',  triadId: 'min',  sevId: 'm7',    role: 'Mediant' },
    { deg: 3, romTriad: 'IV',   rom7: 'IVΔ7',  triadId: 'maj',  sevId: 'maj7',  role: 'Subdominant' },
    { deg: 4, romTriad: 'V',    rom7: 'V7',    triadId: 'maj',  sevId: '7',     role: 'Dominant' },
    { deg: 5, romTriad: 'vi',   rom7: 'vi7',   triadId: 'min',  sevId: 'm7',    role: 'Submediant' },
    { deg: 6, romTriad: 'vii°', rom7: 'viiø7', triadId: 'dim',  sevId: 'm7b5',  role: 'Leading Tone' }
  ];

  // Extra signature chords appended in Gospel Quartet (Major) mode
  const GOSPEL_EXTRA_MAJOR = [
    { deg: 7, scaleDeg: 0, romTriad: 'I7',  rom7: 'I7',  triadId: '7',    sevId: '7',    role: 'Gospel Turnaround I7' },
    { deg: 8, scaleDeg: 3, romTriad: 'IV7', rom7: 'IV7', triadId: '7',    sevId: '7',    role: 'Gospel Blues IV7' },
    { deg: 9, scaleDeg: 3, romTriad: 'iv',  rom7: 'iv6', triadId: 'min',  sevId: 'm6',   role: 'Borrowed Minor iv (Amen)' },
    { deg: 10, scaleDeg: 0, romTriad: 'I6', rom7: 'I6',  triadId: '6',    sevId: '6',    role: 'Warm Gospel 6th' }
  ];

  const DIATONIC_MINOR = [
    { deg: 0, romTriad: 'i',    rom7: 'i7',    triadId: 'min',  sevId: 'm7',    role: 'Tonic' },
    { deg: 1, romTriad: 'ii°',  rom7: 'iiø7',  triadId: 'dim',  sevId: 'm7b5',  role: 'Supertonic' },
    { deg: 2, romTriad: '♭III', rom7: '♭IIIΔ7',triadId: 'maj',  sevId: 'maj7',  role: 'Mediant' },
    { deg: 3, romTriad: 'iv',   rom7: 'iv7',   triadId: 'min',  sevId: 'm7',    role: 'Subdominant' },
    { deg: 4, romTriad: 'V',    rom7: 'V7',    triadId: 'maj',  sevId: '7',     role: 'Dominant (Harmonic)' },
    { deg: 5, romTriad: '♭VI',  rom7: '♭VIΔ7', triadId: 'maj',  sevId: 'maj7',  role: 'Submediant' },
    { deg: 6, romTriad: '♭VII', rom7: '♭VII7', triadId: 'maj',  sevId: '7',     role: 'Subtonic' }
  ];

  const PROGRESSIONS = {
    major: [
      { id: 'cadence', label: 'I – IV – V – I',    degs: [0, 3, 4, 0] },
      { id: 'pop',     label: 'I – V – vi – IV',   degs: [0, 4, 5, 3] },
      { id: 'jazz251', label: 'ii – V – I – vi',   degs: [1, 4, 0, 5] },
      { id: 'fifties', label: 'I – vi – IV – V',   degs: [0, 5, 3, 4] }
    ],
    minor: [
      { id: 'mcad',    label: 'i – iv – V – i',       degs: [0, 3, 4, 0] },
      { id: 'andalus', label: 'i – ♭VII – ♭VI – V',   degs: [0, 6, 5, 4] },
      { id: 'm251',    label: 'ii° – V – i – iv',     degs: [1, 4, 0, 3] },
      { id: 'mballad', label: 'i – ♭VI – ♭III – ♭VII',degs: [0, 5, 2, 6] }
    ]
  };

  // Dedicated Gospel Quartet progressions (shown when Gospel Quartet style is selected)
  const GOSPEL_PROGRESSIONS = {
    major: [
      { id: 'gamen',   label: 'I – I7 – IV – iv – I',     degs: [0, 7, 3, 9, 0] },
      { id: 'gdrive',  label: 'I – I7 – IV – V7 – I',     degs: [0, 7, 3, 4, 0] },
      { id: 'gblues',  label: 'I – IV7 – I – V7 – I6',    degs: [0, 8, 0, 4, 10] },
      { id: 'ghymn',   label: 'I – IV – I – V7 – I',      degs: [0, 3, 0, 4, 0] }
    ],
    minor: [
      { id: 'gmcad',   label: 'i – iv – i – V7 – i',      degs: [0, 3, 0, 4, 0] },
      { id: 'gmwalk',  label: 'i – ♭VII – ♭VI – V7 – i',  degs: [0, 6, 5, 4, 0] },
      { id: 'gm251',   label: 'i – ii° – V7 – i',         degs: [0, 1, 4, 0] }
    ]
  };

  // Classic Barbershop / Gospel Vocal Parts (top-to-bottom display order)
  const SINGERS = [
    { id: 'tenor',    name: 'High Tenor', short: 'Tenor', color: '#38bdf8', rangeTxt: 'F3–C5', gospelRangeTxt: 'G3–D5', center: 66, min: 58, max: 74, gCenter: 68, gMin: 60, gMax: 76 },
    { id: 'lead',     name: 'Lead',       short: 'Lead',  color: '#a855f7', rangeTxt: 'C3–G4', gospelRangeTxt: 'D3–A4', center: 61, min: 53, max: 69, gCenter: 63, gMin: 55, gMax: 71 },
    { id: 'baritone', name: 'Baritone',   short: 'Bari',  color: '#22c55e', rangeTxt: 'A2–E4', gospelRangeTxt: 'B2–F4', center: 56, min: 48, max: 64, gCenter: 58, gMin: 50, gMax: 66 },
    { id: 'bass',     name: 'Bass',       short: 'Bass',  color: '#f59e0b', rangeTxt: 'E2–C4', gospelRangeTxt: 'C2–E3', center: 46, min: 40, max: 55, gCenter: 41, gMin: 36, gMax: 52 }
  ];

  const SINGER_BY_ID = {};
  SINGERS.forEach(s => { SINGER_BY_ID[s.id] = s; });

  const LINEUP_PRESETS = [
    { label: 'Duet: Lead + Bari',        voices: ['lead', 'baritone'] },
    { label: 'Duet: Lead + Bass',        voices: ['lead', 'bass'] },
    { label: 'Duet: Tenor + Lead',       voices: ['tenor', 'lead'] },
    { label: 'Trio: Lead + Bari + Bass', voices: ['lead', 'baritone', 'bass'] },
    { label: 'Trio: Tenor + Lead + Bari',voices: ['tenor', 'lead', 'baritone'] },
    { label: 'Trio: Tenor + Lead + Bass',voices: ['tenor', 'lead', 'bass'] },
    { label: 'Quartet (All 4)',          voices: ['tenor', 'lead', 'baritone', 'bass'] }
  ];

  const HARMONY_STYLES = [
    { id: 'barbershop', label: 'Barbershop Close (V7 Ring)' },
    { id: 'gospel',     label: 'Gospel Quartet (Deep Bass & Open)' },
    { id: 'triad',      label: 'Warm Triad Harmony' },
    { id: 'seventh',    label: 'Barbershop 7th / Jazz' }
  ];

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

  function intervalRoleLabel(midi, rootPc) {
    const rel = ((midi % 12) - rootPc + 12) % 12;
    const map = {
      0: 'Root (1)', 2: '2nd / 9th', 3: 'Minor 3rd (♭3)', 4: 'Major 3rd (3)',
      5: '4th', 6: 'Dim 5th (♭5)', 7: 'Perfect 5th (5)', 8: 'Aug 5th',
      9: 'Major 6th (6)', 10: 'Dominant ♭7', 11: 'Major 7th (7)'
    };
    return map[rel] || 'Chord Tone';
  }

  function nearestMidiForPc(pc, targetMidi, minMidi, maxMidi) {
    let best = null;
    let bestDist = 999;
    for (let oct = 1; oct <= 7; oct++) {
      const m = (oct + 1) * 12 + pc;
      if (m < minMidi || m > maxMidi) continue;
      const dist = Math.abs(m - targetMidi);
      if (dist < bestDist) {
        bestDist = dist;
        best = m;
      }
    }
    if (best !== null) return best;
    let m = Math.round((targetMidi - pc) / 12) * 12 + pc;
    while (m < minMidi) m += 12;
    while (m > maxMidi) m -= 12;
    return m;
  }

  function nextChordToneAbove(fromMidi, chordPcs, maxMidi) {
    for (let m = fromMidi + 1; m <= maxMidi; m++) {
      if (chordPcs.includes(m % 12)) return m;
    }
    return fromMidi + 3;
  }

  function nextChordToneBelow(fromMidi, chordPcs, minMidi) {
    for (let m = fromMidi - 1; m >= minMidi; m--) {
      if (chordPcs.includes(m % 12)) return m;
    }
    return fromMidi - 3;
  }

  const HarmonyModule = {
    keyPc: 0,                                  // 0..11 (C default)
    scaleMode: 'major',                        // 'major' | 'minor'
    activeSingers: new Set(['lead', 'baritone', 'bass']), // Default Trio: Lead + Bari + Bass
    styleId: 'barbershop',                     // 'barbershop' | 'gospel' | 'triad' | 'seventh'
    registerShift: 0,                          // 0 = Barbershop/Gospel Men's, 12 = Treble (+1 Oct)
    inversion: 0,                              // 0 = Root Lead, 1 = 3rd Lead, 2 = 5th Lead
    selectedDeg: 0,                            // 0..6 (or 0..10 in Gospel Major)
    showStaffLabels: true,
    progPlaying: false,
    progTimer: null,
    piano: null,

    init() {
      this.piano = new global.PianoKeyboard(document.getElementById('hm-piano'), { lowOct: 2, highOct: 5 });
      this.bindControls();
      this.syncActiveDeckLabel();
      this.render();
    },

    getEnsembleType() {
      const n = this.activeSingers.size;
      if (n <= 2) return 'duet';
      if (n === 3) return 'trio';
      return 'quartet';
    },

    setLineup(voiceList) {
      this.stopProgression();
      this.activeSingers = new Set(voiceList);
      this.render();
    },

    bindControls() {
      document.getElementById('hm-mode-maj').addEventListener('click', () => {
        this.stopProgression();
        this.scaleMode = 'major';
        this.selectedDeg = 0;
        this.render();
      });
      document.getElementById('hm-mode-min').addEventListener('click', () => {
        this.stopProgression();
        this.scaleMode = 'minor';
        this.selectedDeg = 0;
        this.render();
      });

      document.getElementById('hm-ens-duet').addEventListener('click', () => {
        this.setLineup(['lead', 'baritone']);
      });
      document.getElementById('hm-ens-trio').addEventListener('click', () => {
        this.setLineup(['lead', 'baritone', 'bass']);
      });
      document.getElementById('hm-ens-quartet').addEventListener('click', () => {
        this.setLineup(['tenor', 'lead', 'baritone', 'bass']);
      });

      document.getElementById('hm-reg-barbershop').addEventListener('click', () => {
        this.registerShift = 0;
        this.render();
      });
      document.getElementById('hm-reg-treble').addEventListener('click', () => {
        this.registerShift = 12;
        this.render();
      });

      [0, 1, 2].forEach(inv => {
        document.getElementById('hm-inv-' + inv).addEventListener('click', () => {
          this.inversion = inv;
          this.render();
        });
      });

      document.getElementById('hm-staff-labels').addEventListener('click', (e) => {
        this.showStaffLabels = !this.showStaffLabels;
        e.target.textContent = this.showStaffLabels ? 'Staff Labels: ON' : 'Staff Labels: OFF';
        this.render();
      });

      global.bindInstantTap(document.getElementById('hm-play-all'), () => this.playCurrent('block'));
      global.bindInstantTap(document.getElementById('hm-play-arp'), () => this.playCurrent('arp'));
      document.getElementById('hm-add-deck').addEventListener('click', () => this.addCurrentToDeck());
      document.getElementById('hm-stop-prog').addEventListener('click', () => this.stopProgression());
    },

    getDiatonicList() {
      const scale = this.scaleMode === 'major' ? MAJOR_SCALE : MINOR_SCALE;
      const defs = this.scaleMode === 'major' ? DIATONIC_MAJOR : DIATONIC_MINOR;

      const items = defs.map(d => {
        const rootPc = (this.keyPc + scale[d.deg]) % 12;
        // In 'barbershop' and 'gospel', V gets the dominant 7th; in 'seventh', all chords get 7ths
        const use7 = (this.styleId === 'seventh') || ((this.styleId === 'barbershop' || this.styleId === 'gospel') && d.deg === 4);
        const chordId = use7 ? d.sevId : d.triadId;
        const roman = use7 ? d.rom7 : d.romTriad;
        return {
          deg: d.deg,
          rootPc,
          chordId,
          roman,
          role: d.role,
          name: global.Theory.formatChordName(rootPc, chordId, null, global.AppState.useSymbols)
        };
      });

      if (this.styleId === 'gospel' && this.scaleMode === 'major') {
        GOSPEL_EXTRA_MAJOR.forEach(d => {
          const rootPc = (this.keyPc + scale[d.scaleDeg]) % 12;
          const chordId = d.triadId;
          items.push({
            deg: d.deg,
            rootPc,
            chordId,
            roman: d.romTriad,
            role: d.role,
            isGospelColor: true,
            name: global.Theory.formatChordName(rootPc, chordId, null, global.AppState.useSymbols)
          });
        });
      }

      return items;
    },

    _rangeFor(singerObj) {
      const isGospel = this.styleId === 'gospel';
      const shift = this.registerShift;
      return {
        center: (isGospel ? singerObj.gCenter : singerObj.center) + shift,
        min: (isGospel ? singerObj.gMin : singerObj.min) + shift,
        max: (isGospel ? singerObj.gMax : singerObj.max) + shift
      };
    },

    computeHarmonyForDegree(degIdx) {
      const list = this.getDiatonicList();
      const item = list[degIdx] || list[0];
      const chord = global.Theory.CHORD_BY_ID[item.chordId];
      const ivs = chord.intervals.slice();
      const isGospel = this.styleId === 'gospel';

      const rootPc = item.rootPc;
      const thirdPc = (rootPc + (ivs[1] !== undefined ? ivs[1] : 4)) % 12;
      const fifthPc = (rootPc + (ivs[2] !== undefined ? ivs[2] : 7)) % 12;
      const hasFourthTone = ivs.length >= 4;
      const fourthTonePc = hasFourthTone ? (rootPc + ivs[3]) % 12 : null;

      const chordPcs = hasFourthTone ? [rootPc, thirdPc, fifthPc, fourthTonePc] : [rootPc, thirdPc, fifthPc];
      const leadTargetPcs = [rootPc, thirdPc, fifthPc];
      const leadPc = leadTargetPcs[this.inversion % 3];

      const hasTenor = this.activeSingers.has('tenor');
      const hasLead  = this.activeSingers.has('lead');
      const hasBari  = this.activeSingers.has('baritone');
      const hasBass  = this.activeSingers.has('bass');

      const assigned = {};
      const usedPcs = new Set();

      // 1. BASS: deep foundation Root (drops down to C2 in Gospel Quartet mode!)
      if (hasBass) {
        const r = this._rangeFor(SINGER_BY_ID.bass);
        assigned.bass = nearestMidiForPc(rootPc, r.center, r.min, r.max);
        usedPcs.add(rootPc);
      }

      // 2. LEAD: carries the melody chord tone; in Gospel mode, sits slightly higher for open spread above Bass
      if (hasLead) {
        const r = this._rangeFor(SINGER_BY_ID.lead);
        const minGap = isGospel ? 7 : 3;
        const minL = hasBass ? Math.max(r.min, assigned.bass + minGap) : r.min;
        assigned.lead = nearestMidiForPc(leadPc, r.center, minL, r.max);
        usedPcs.add(leadPc);
      }

      // 3. HIGH TENOR: soars cleanly above Lead
      if (hasTenor) {
        const r = this._rangeFor(SINGER_BY_ID.tenor);
        if (hasLead) {
          let cand = nextChordToneAbove(assigned.lead, chordPcs, r.max + 3);
          if (cand > r.max) {
            cand = nearestMidiForPc(cand % 12, r.center, assigned.lead + 1, r.max + 2);
          }
          assigned.tenor = cand;
          usedPcs.add(cand % 12);
        } else {
          const topPc = (hasBass && leadPc === rootPc) ? thirdPc : leadPc;
          const minT = hasBass ? Math.max(r.min, assigned.bass + (isGospel ? 9 : 5)) : r.min;
          assigned.tenor = nearestMidiForPc(topPc, r.center, minT, r.max);
          usedPcs.add(topPc);
        }
      }

      // 4. BARITONE: fills the missing harmony tone
      if (hasBari) {
        const r = this._rangeFor(SINGER_BY_ID.baritone);
        const priority = hasFourthTone
          ? [fourthTonePc, thirdPc, fifthPc, rootPc]
          : [thirdPc, fifthPc, rootPc];
        let bariPc = priority.find(pc => !usedPcs.has(pc));
        if (bariPc === undefined) {
          bariPc = (hasLead && (assigned.lead % 12) === rootPc) ? fifthPc : rootPc;
        }

        if (hasLead && !hasBass && !hasTenor) {
          // Lead + Baritone Duet
          let m = nextChordToneBelow(assigned.lead, [bariPc], r.min - 2);
          if (m < r.min) {
            m = nearestMidiForPc(bariPc, r.center, r.min, assigned.lead - 1);
          }
          assigned.baritone = m;
        } else if (hasBass && hasLead) {
          if (isGospel) {
            // Gospel Quartet open spread: keep Baritone tucked warmly just below Lead, leaving open space above deep Bass
            const lowBound = Math.max(r.min, assigned.bass + 5);
            let m = nextChordToneBelow(assigned.lead, [bariPc], lowBound);
            if (m < lowBound || m >= assigned.lead) {
              m = nearestMidiForPc(bariPc, assigned.lead - 4, lowBound, r.max);
            }
            if (m === assigned.lead && m - 12 >= lowBound) m -= 12;
            assigned.baritone = m;
          } else {
            // Barbershop close weave between Bass and High Tenor/Lead
            const lowBound = Math.max(r.min, assigned.bass + 2);
            const highBound = hasTenor ? Math.min(r.max, assigned.tenor - 1) : r.max;
            const midTarget = Math.round((assigned.bass + assigned.lead) / 2) + 2;
            let m = nearestMidiForPc(bariPc, midTarget, lowBound, Math.max(lowBound + 12, highBound));
            if (m === assigned.lead && m - 12 >= lowBound) m -= 12;
            assigned.baritone = m;
          }
        } else if (hasLead && hasTenor) {
          let m = nextChordToneBelow(assigned.lead, [bariPc], r.min);
          assigned.baritone = m;
        } else if (hasBass && hasTenor) {
          const lowBound = Math.max(r.min, assigned.bass + (isGospel ? 5 : 2));
          const midTarget = isGospel ? (assigned.tenor - 5) : Math.round((assigned.bass + assigned.tenor) / 2);
          assigned.baritone = nearestMidiForPc(bariPc, midTarget, lowBound, assigned.tenor - 1);
        } else if (hasBass) {
          assigned.baritone = nearestMidiForPc(bariPc, r.center, assigned.bass + (isGospel ? 5 : 3), r.max);
        } else {
          assigned.baritone = nearestMidiForPc(bariPc, r.center, r.min, (assigned.tenor || 70) - 2);
        }
        usedPcs.add(assigned.baritone % 12);
      }

      const parts = SINGERS
        .filter(s => this.activeSingers.has(s.id) && assigned[s.id] !== undefined)
        .map(s => ({
          id: s.id,
          voice: s.name,
          short: s.short,
          color: s.color,
          midi: assigned[s.id],
          role: intervalRoleLabel(assigned[s.id], rootPc)
        }));

      return { item, parts };
    },

    playCurrent(style) {
      const { parts } = this.computeHarmonyForDegree(this.selectedDeg);
      const midis = parts.map(p => p.midi);
      global.PianoAudio.playNotes(midis, { duration: style === 'arp' ? 1.8 : 1.5, style: style || 'block', immediate: true });
    },

    playProgression(prog) {
      this.stopProgression();
      this.progPlaying = true;
      document.getElementById('hm-stop-prog').style.display = '';
      let step = 0;
      const tick = () => {
        if (!this.progPlaying) return;
        this.selectedDeg = prog.degs[step];
        this.render();
        this.playCurrent('block');
        step++;
        if (step < prog.degs.length) {
          this.progTimer = setTimeout(tick, 1350);
        } else {
          this.progTimer = setTimeout(() => this.stopProgression(), 1350);
        }
      };
      tick();
    },

    stopProgression() {
      this.progPlaying = false;
      clearTimeout(this.progTimer);
      const stopBtn = document.getElementById('hm-stop-prog');
      if (stopBtn) stopBtn.style.display = 'none';
    },

    lineupShortLabel() {
      return SINGERS.filter(s => this.activeSingers.has(s.id)).map(s => s.short).join('+');
    },

    syncActiveDeckLabel() {
      const sel = document.getElementById('hm-deck-select');
      if (sel && typeof global.populateGroupedDeckSelect === 'function') {
        global.populateGroupedDeckSelect(sel);
      }
    },

    addCurrentToDeck() {
      const { item, parts } = this.computeHarmonyForDegree(this.selectedDeg);
      const midis = parts.map(p => p.midi).sort((a, b) => a - b);
      const tag = this.styleId === 'gospel' ? `Gospel ${this.lineupShortLabel()}` : this.lineupShortLabel();
      const label = `${item.name} (${tag})`;
      const sel = document.getElementById('hm-deck-select');
      const chosenIdx = sel ? (Number(sel.value) || 0) : (global.AppState.activeDeckIdx || 0);
      const beatsEl = document.getElementById('hm-add-beats');
      const beats = beatsEl ? (Number(beatsEl.value) || 4) : 4;
      const res = global.DecksModule.addCardToDeckIndex(chosenIdx, {
        rootPc: item.rootPc,
        chordId: item.chordId,
        bassPc: null,
        beats,
        customMidi: midis,
        customBass: [midis[0]],
        customLabel: label
      });
      const targetDeck = global.AppState.decks[chosenIdx];
      const statusEl = document.getElementById('hm-status');
      if (statusEl && targetDeck) {
        if (res && res.duplicate) {
          statusEl.textContent = `"${label}" is already in Flashcard Deck "${targetDeck.name}".`;
        } else {
          statusEl.textContent = `Added "${label}" (${beats} beats) to "${targetDeck.name}"!`;
        }
      }
    },

    sendProgressionToDeck(prog) {
      const keyName = global.Theory.DISPLAY_KEYS[this.keyPc];
      const modeName = this.scaleMode === 'major' ? 'Major' : 'Minor';
      const styleTag = this.styleId === 'gospel' ? 'Gospel ' : '';
      const deckName = `${keyName} ${modeName} ${styleTag}${this.lineupShortLabel()} (${prog.label})`;
      const cards = prog.degs.map(deg => {
        const { item, parts } = this.computeHarmonyForDegree(deg);
        const midis = parts.map(p => p.midi).sort((a, b) => a - b);
        return {
          rootPc: item.rootPc,
          chordId: item.chordId,
          bassPc: null,
          beats: 4,
          customMidi: midis,
          customBass: [midis[0]],
          customLabel: `${item.name} (${item.roman})`
        };
      });
      global.AppState.decks.push({ name: deckName, deckType: 'song', cards });
      global.DecksModule.deckIdx = global.AppState.decks.length - 1;
      global.DecksModule.cardIdx = 0;
      global.AppState.activeDeckIdx = global.DecksModule.deckIdx;
      global.AppState.save();
      global.DecksModule.render();
      document.getElementById('hm-status').textContent = `Created new song "${deckName}" in 1. Songs!`;
    },

    renderGrandStaff(parts, preferFlat) {
      const svgEl = document.getElementById('hm-staff-svg');
      const W = 540, H = 232;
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

      const trebleParts = parts.filter(p => p.midi >= 60);
      const bassParts   = parts.filter(p => p.midi < 60);

      const drawClefParts = (list, clef) => {
        const baseX = 250;
        const items = list.map(p => Object.assign({}, p, midiToStaffPos(p.midi, preferFlat))).sort((a, b) => a.step - b.step);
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
            s += `<text x="${ax}" y="${y + 5}" font-size="16" font-weight="800" fill="${it.color}">${it.acc}</text>`;
          }

          s += `<ellipse cx="${nx}" cy="${y}" rx="7.5" ry="5.4" transform="rotate(-18 ${nx} ${y})" fill="${it.color}" stroke="#0f172a" stroke-width="1.1"/>`;

          if (this.showStaffLabels) {
            const lx = baseX + 40 + (idx % 2) * 92;
            s += `<text x="${lx}" y="${y + 4}" font-size="11" font-weight="700" fill="${it.color}">${global.Theory.midiToName(it.midi, preferFlat)} (${it.short})</text>`;
          }
        });
      };

      drawClefParts(trebleParts, 'treble');
      drawClefParts(bassParts, 'bass');
      s += '</svg>';
      svgEl.innerHTML = s;
    },

    render() {
      const preferFlat = global.Theory.FLAT_KEY_PCS.has(this.keyPc) ||
        (this.scaleMode === 'minor' && [0, 2, 5, 7, 10].includes(this.keyPc));
      const ens = this.getEnsembleType();
      const isGospel = this.styleId === 'gospel';

      // Clamp selectedDeg if leaving Gospel Major extra chords
      const diatonic = this.getDiatonicList();
      if (this.selectedDeg >= diatonic.length) this.selectedDeg = 0;

      // Mode, Ensemble, Register & Inversion pills
      document.getElementById('hm-mode-maj').classList.toggle('active-pill', this.scaleMode === 'major');
      document.getElementById('hm-mode-min').classList.toggle('active-pill', this.scaleMode === 'minor');
      ['duet', 'trio', 'quartet'].forEach(e => {
        document.getElementById('hm-ens-' + e).classList.toggle('active-pill', ens === e);
      });
      document.getElementById('hm-reg-barbershop').classList.toggle('active-pill', this.registerShift === 0);
      document.getElementById('hm-reg-treble').classList.toggle('active-pill', this.registerShift === 12);
      [0, 1, 2].forEach(inv => {
        document.getElementById('hm-inv-' + inv).classList.toggle('active-pill', this.inversion === inv);
      });

      // Singer Lineup Toggle Chips
      const singerGrid = document.getElementById('hm-singer-grid');
      singerGrid.innerHTML = '';
      SINGERS.forEach(sg => {
        const isOn = this.activeSingers.has(sg.id);
        const rangeLabel = isGospel ? sg.gospelRangeTxt : sg.rangeTxt;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip' + (isOn ? ' selected' : '');
        if (isOn) {
          b.style.borderColor = sg.color;
          b.style.boxShadow = `inset 0 0 0 1px ${sg.color}`;
        }
        b.innerHTML = `<div style="font-weight:800;">${sg.name}</div><div style="font-size:0.72rem;opacity:0.85;">${isOn ? '✓ Singing' : 'Tap to Add'} · ${rangeLabel}</div>`;
        b.addEventListener('click', () => {
          this.stopProgression();
          if (isOn) {
            if (this.activeSingers.size <= 2) {
              document.getElementById('hm-status').textContent = 'Select at least 2 singers to form harmony (Duet, Trio, or Quartet).';
              return;
            }
            this.activeSingers.delete(sg.id);
          } else {
            this.activeSingers.add(sg.id);
          }
          document.getElementById('hm-status').textContent = '';
          this.render();
        });
        singerGrid.appendChild(b);
      });
      const ensTitle = ens.charAt(0).toUpperCase() + ens.slice(1);
      document.getElementById('hm-lineup-badge').textContent = `${ensTitle} (${this.activeSingers.size} singers): ${this.lineupShortLabel()}`;

      // Quick Lineup Preset Buttons
      const presetBar = document.getElementById('hm-lineup-presets');
      presetBar.innerHTML = '';
      LINEUP_PRESETS.forEach(lp => {
        const isMatch = lp.voices.length === this.activeSingers.size && lp.voices.every(v => this.activeSingers.has(v));
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn btn-sm' + (isMatch ? ' active-pill' : '');
        b.textContent = lp.label;
        b.addEventListener('click', () => this.setLineup(lp.voices));
        presetBar.appendChild(b);
      });

      // 12 Keys Grid
      const kGrid = document.getElementById('hm-key-grid');
      kGrid.innerHTML = '';
      global.Theory.DISPLAY_KEYS.forEach((k, pc) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip' + (this.keyPc === pc ? ' selected' : '');
        b.textContent = k;
        b.addEventListener('click', () => {
          this.stopProgression();
          this.keyPc = pc;
          this.render();
        });
        kGrid.appendChild(b);
      });

      // Harmony Style Chips
      const sGrid = document.getElementById('hm-style-grid');
      sGrid.innerHTML = '';
      HARMONY_STYLES.forEach(opt => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip' + (this.styleId === opt.id ? ' bass-selected' : '');
        b.textContent = opt.label;
        b.addEventListener('click', () => {
          this.stopProgression();
          this.styleId = opt.id;
          this.render();
        });
        sGrid.appendChild(b);
      });

      // Diatonic + Gospel Color Chords Grid
      const cGrid = document.getElementById('hm-chord-grid');
      cGrid.innerHTML = '';
      diatonic.forEach(d => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip' + (this.selectedDeg === d.deg ? ' selected' : (d.isGospelColor ? ' bass-selected' : ''));
        b.innerHTML = `<div style="font-size:0.74rem;opacity:0.86;">${d.roman}</div><div style="font-size:0.96rem;font-weight:800;">${d.name}</div>`;
        b.title = `${d.roman} — ${d.role}`;
        b.addEventListener('click', () => {
          this.stopProgression();
          this.selectedDeg = d.deg;
          this.render();
          this.playCurrent('block');
        });
        cGrid.appendChild(b);
      });

      // Progressions Bar (switch to Gospel classics when Gospel Quartet style is active)
      const pWrap = document.getElementById('hm-prog-bar');
      pWrap.innerHTML = '';
      const activeProgs = isGospel ? GOSPEL_PROGRESSIONS[this.scaleMode] : PROGRESSIONS[this.scaleMode];
      activeProgs.forEach(prog => {
        const grp = document.createElement('div');
        grp.className = 'row-flex';
        grp.style.gap = '4px';

        const playBtn = document.createElement('button');
        playBtn.type = 'button';
        playBtn.className = 'btn btn-sm';
        playBtn.textContent = `▶ ${prog.label}`;
        playBtn.addEventListener('click', () => this.playProgression(prog));

        const saveBtn = document.createElement('button');
        saveBtn.type = 'button';
        saveBtn.className = 'btn btn-sm btn-green';
        saveBtn.textContent = '+ Deck';
        saveBtn.title = `Create a new song in 1. Songs with ${prog.label}`;
        saveBtn.addEventListener('click', () => this.sendProgressionToDeck(prog));

        grp.append(playBtn, saveBtn);
        pWrap.appendChild(grp);
      });

      // Current Harmony Voicing
      const { item, parts } = this.computeHarmonyForDegree(this.selectedDeg);
      const keyLabel = `${global.Theory.DISPLAY_KEYS[this.keyPc]} ${this.scaleMode === 'major' ? 'Major' : 'Minor'}`;
      const styleObj = HARMONY_STYLES.find(s => s.id === this.styleId) || HARMONY_STYLES[0];

      document.getElementById('hm-title').textContent = `${item.name}  (${item.roman} in ${keyLabel})`;
      document.getElementById('hm-sub').textContent = `${ensTitle} (${this.lineupShortLabel()}) · ${styleObj.label} · ${item.role}`;

      // Individual Singer Part Cards
      const partsEl = document.getElementById('hm-parts-grid');
      partsEl.innerHTML = '';
      parts.forEach(p => {
        const card = document.createElement('div');
        card.className = 'harmony-part-card';
        card.style.borderLeftColor = p.color;
        const noteStr = global.Theory.midiToName(p.midi, preferFlat);
        card.innerHTML = `
          <div class="harmony-part-voice" style="color:${p.color};">${p.voice}</div>
          <div class="harmony-part-note">${noteStr}</div>
          <div class="small muted">${p.role}</div>
        `;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn btn-sm';
        btn.style.marginTop = '6px';
        btn.textContent = '▶ Hear Part';
        btn.addEventListener('click', () => {
          global.PianoAudio.playNotes([p.midi], { duration: 1.2 });
        });
        card.appendChild(btn);
        partsEl.appendChild(card);
      });

      // Grand Staff & Keyboard
      this.renderGrandStaff(parts, preferFlat);
      const allMidi = parts.map(p => p.midi).sort((a, b) => a - b);
      this.piano.setNotes(allMidi, allMidi.length ? [allMidi[0]] : [], preferFlat);
    }
  };

  global.HarmonyModule = HarmonyModule;
})(window);
