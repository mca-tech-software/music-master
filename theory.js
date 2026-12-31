/* Music Theory Engine — 12 Keys, 26 Chord Types, Slash & Jazz Voicings */
(function (global) {
  'use strict';

  const NOTE_SHARP = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
  const NOTE_FLAT  = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];
  const DISPLAY_KEYS = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
  const FLAT_KEY_PCS = new Set([1, 3, 5, 8, 10]); // Db, Eb, F, Ab, Bb

  const CHORD_TYPES = [
    // Triads & Sus
    { id: 'maj',   group: 'Triads & Sus', name: 'Major',           sym: '',       txt: 'maj',     intervals: [0, 4, 7] },
    { id: 'min',   group: 'Triads & Sus', name: 'Minor',           sym: 'm',      txt: 'm',       intervals: [0, 3, 7] },
    { id: 'dim',   group: 'Triads & Sus', name: 'Diminished',      sym: '°',      txt: 'dim',     intervals: [0, 3, 6] },
    { id: 'aug',   group: 'Triads & Sus', name: 'Augmented',       sym: '+',      txt: 'aug',     intervals: [0, 4, 8] },
    { id: 'sus2',  group: 'Triads & Sus', name: 'Suspended 2',     sym: 'sus2',   txt: 'sus2',    intervals: [0, 2, 7] },
    { id: 'sus4',  group: 'Triads & Sus', name: 'Suspended 4',     sym: 'sus4',   txt: 'sus4',    intervals: [0, 5, 7] },
    // 6ths & Add9
    { id: '6',     group: '6ths & Add9',  name: 'Major 6',         sym: '6',      txt: '6',       intervals: [0, 4, 7, 9] },
    { id: 'm6',    group: '6ths & Add9',  name: 'Minor 6',         sym: 'm6',     txt: 'm6',      intervals: [0, 3, 7, 9] },
    { id: 'add9',  group: '6ths & Add9',  name: 'Add 9',           sym: 'add9',   txt: 'add9',    intervals: [0, 4, 7, 14] },
    { id: 'madd9', group: '6ths & Add9',  name: 'Minor Add 9',     sym: 'madd9',  txt: 'madd9',   intervals: [0, 3, 7, 14] },
    // 7ths
    { id: 'maj7',  group: '7th Chords',   name: 'Major 7',         sym: 'Δ7',     txt: 'maj7',    intervals: [0, 4, 7, 11] },
    { id: '7',     group: '7th Chords',   name: 'Dominant 7',      sym: '7',      txt: '7',       intervals: [0, 4, 7, 10] },
    { id: 'm7',    group: '7th Chords',   name: 'Minor 7',         sym: 'm7',     txt: 'm7',      intervals: [0, 3, 7, 10] },
    { id: 'm7b5',  group: '7th Chords',   name: 'Half-Dim (m7♭5)', sym: 'ø7',     txt: 'm7♭5',    intervals: [0, 3, 6, 10] },
    { id: 'dim7',  group: '7th Chords',   name: 'Diminished 7',    sym: '°7',     txt: 'dim7',    intervals: [0, 3, 6, 9] },
    { id: 'mmaj7', group: '7th Chords',   name: 'Minor Major 7',   sym: 'mΔ7',    txt: 'm(maj7)', intervals: [0, 3, 7, 11] },
    { id: '7sus4', group: '7th Chords',   name: '7 Sus 4',         sym: '7sus4',  txt: '7sus4',   intervals: [0, 5, 7, 10] },
    { id: '7b5',   group: '7th Chords',   name: 'Dominant 7♭5',    sym: '7♭5',    txt: '7♭5',     intervals: [0, 4, 6, 10] },
    { id: '7#5',   group: '7th Chords',   name: 'Augmented 7',     sym: '+7',     txt: '7♯5',     intervals: [0, 4, 8, 10] },
    // 9ths & Extended
    { id: 'maj9',  group: '9ths & Ext',   name: 'Major 9',         sym: 'Δ9',     txt: 'maj9',    intervals: [0, 4, 7, 11, 14] },
    { id: '9',     group: '9ths & Ext',   name: 'Dominant 9',      sym: '9',      txt: '9',       intervals: [0, 4, 7, 10, 14] },
    { id: 'm9',    group: '9ths & Ext',   name: 'Minor 9',         sym: 'm9',     txt: 'm9',      intervals: [0, 3, 7, 10, 14] },
    { id: '7b9',   group: '9ths & Ext',   name: 'Dominant 7♭9',    sym: '7♭9',    txt: '7♭9',     intervals: [0, 4, 7, 10, 13] },
    { id: '7#9',   group: '9ths & Ext',   name: 'Dominant 7♯9',    sym: '7♯9',    txt: '7♯9',     intervals: [0, 4, 7, 10, 15] },
    { id: '9sus4', group: '9ths & Ext',   name: '9 Sus 4',         sym: '9sus4',  txt: '9sus4',   intervals: [0, 5, 7, 10, 14] },
    { id: '13',    group: '9ths & Ext',   name: 'Dominant 13',     sym: '13',     txt: '13',      intervals: [0, 4, 7, 10, 14, 21] }
  ];

  const CHORD_BY_ID = {};
  CHORD_TYPES.forEach(c => { CHORD_BY_ID[c.id] = c; });

  const INTERVAL_LABELS = {
    0: '1', 1: '♭2', 2: '2', 3: '♭3', 4: '3', 5: '4', 6: '♭5',
    7: '5', 8: '♯5', 9: '6', 10: '♭7', 11: '7', 13: '♭9', 14: '9', 15: '♯9', 17: '11', 18: '♯11', 20: '♭13', 21: '13'
  };

  function pcName(pc, preferFlat) {
    const idx = ((pc % 12) + 12) % 12;
    return (preferFlat ? NOTE_FLAT : NOTE_SHARP)[idx];
  }

  function midiToName(midi, preferFlat) {
    const oct = Math.floor(midi / 12) - 1;
    return pcName(midi % 12, preferFlat) + oct;
  }

  function midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function chipLabelForChord(chord, useSymbols) {
    if (chord.id === 'm7b5') {
      return useSymbols ? 'ø7 (m7♭5)' : 'm7♭5 (ø7)';
    }
    if (chord.id === 'maj') {
      return useSymbols ? 'Major' : 'maj';
    }
    return useSymbols ? (chord.sym || 'Major') : chord.txt;
  }

  function formatChordName(rootPc, chordId, bassPc, useSymbols) {
    const chord = CHORD_BY_ID[chordId] || CHORD_TYPES[0];
    const r = ((rootPc % 12) + 12) % 12;
    const preferFlat = FLAT_KEY_PCS.has(r);
    const rootStr = DISPLAY_KEYS[r];
    const suffix = useSymbols ? chord.sym : chord.txt;
    let out = rootStr + suffix;
    if (bassPc !== null && bassPc !== undefined && (((bassPc % 12) + 12) % 12) !== r) {
      out += '/' + pcName(bassPc, preferFlat);
    }
    return out;
  }

  function buildChordMidi(rootPc, chordId, baseOctave, bassPc, bassOctave) {
    const chord = CHORD_BY_ID[chordId] || CHORD_TYPES[0];
    const oct = baseOctave !== undefined ? baseOctave : 4;
    const bOct = bassOctave !== undefined ? bassOctave : 3;
    const r = ((rootPc % 12) + 12) % 12;
    const rootMidi = (oct + 1) * 12 + r;
    const notes = chord.intervals.map(iv => rootMidi + iv);

    if (bassPc !== null && bassPc !== undefined && (((bassPc % 12) + 12) % 12) !== r) {
      let bMidi = (bOct + 1) * 12 + (((bassPc % 12) + 12) % 12);
      const lowestUpper = Math.min(...notes);
      while (bMidi >= lowestUpper) bMidi -= 12;
      notes.unshift(bMidi);
    }
    return Array.from(new Set(notes)).sort((a, b) => a - b);
  }

  function getFormula(chordId) {
    const c = CHORD_BY_ID[chordId];
    if (!c) return '';
    return c.intervals.map(iv => INTERVAL_LABELS[iv] || String(iv)).join(' - ');
  }

  function identifyChord(midiNotes, useSymbols) {
    const uniqueMidi = Array.from(new Set(midiNotes)).sort((a, b) => a - b);
    if (uniqueMidi.length < 2) return [];

    const bassPc = uniqueMidi[0] % 12;
    const pcs = Array.from(new Set(uniqueMidi.map(n => n % 12))).sort((a, b) => a - b);
    const matches = [];

    for (let rootPc = 0; rootPc < 12; rootPc++) {
      const rel = Array.from(new Set(pcs.map(p => (p - rootPc + 12) % 12))).sort((a, b) => a - b);
      for (const chord of CHORD_TYPES) {
        const target = Array.from(new Set(chord.intervals.map(iv => iv % 12))).sort((a, b) => a - b);
        if (rel.length === target.length && rel.every((v, i) => v === target[i])) {
          const isRoot = bassPc === rootPc;
          let score = isRoot ? 100 : 82;
          if (chord.intervals.length === pcs.length) score += 10;
          const name = formatChordName(rootPc, chord.id, isRoot ? null : bassPc, useSymbols);
          const role = isRoot ? 'Root Position' : ('Inversion / Slash (Bass: ' + pcName(bassPc, FLAT_KEY_PCS.has(rootPc)) + ')');
          matches.push({ score, name, formula: getFormula(chord.id), role, rootPc, chordId: chord.id, bassPc: isRoot ? null : bassPc });
          continue;
        }
        // 5th-omitted jazz shell voicing match (e.g., 1-3-7, 1-b3-b7, 1-3-b7-9, 1-3-b7-13, 1-b3-b7-9)
        if (target.length >= 4 && target.includes(7) && !rel.includes(7)) {
          const noFifth = target.filter(v => v !== 7);
          if (rel.length === noFifth.length && rel.every((v, i) => v === noFifth[i])) {
            const isRoot = bassPc === rootPc;
            let score = isRoot ? 92 : 76;
            const name = formatChordName(rootPc, chord.id, isRoot ? null : bassPc, useSymbols);
            const role = isRoot
              ? 'Jazz Shell (5th omitted)'
              : ('Shell Inversion / Slash (Bass: ' + pcName(bassPc, FLAT_KEY_PCS.has(rootPc)) + ')');
            matches.push({ score, name, formula: getFormula(chord.id), role, rootPc, chordId: chord.id, bassPc: isRoot ? null : bassPc, shell: true });
          }
        }
      }
    }

    // Check polychord / external bass slash chord
    if (uniqueMidi.length >= 3) {
      const upperPcs = Array.from(new Set(uniqueMidi.slice(1).map(n => n % 12))).sort((a, b) => a - b);
      if (!upperPcs.includes(bassPc)) {
        for (let rootPc = 0; rootPc < 12; rootPc++) {
          const rel = Array.from(new Set(upperPcs.map(p => (p - rootPc + 12) % 12))).sort((a, b) => a - b);
          for (const chord of CHORD_TYPES) {
            const target = Array.from(new Set(chord.intervals.map(iv => iv % 12))).sort((a, b) => a - b);
            if (rel.length === target.length && rel.every((v, i) => v === target[i])) {
              const name = formatChordName(rootPc, chord.id, bassPc, useSymbols);
              const role = 'Slash Chord (External Bass: ' + pcName(bassPc, FLAT_KEY_PCS.has(rootPc)) + ')';
              matches.push({ score: 72, name, formula: getFormula(chord.id), role, rootPc, chordId: chord.id, bassPc });
            }
          }
        }
      }
    }

    matches.sort((a, b) => b.score - a.score);
    const seen = new Set();
    return matches.filter(m => {
      if (seen.has(m.name)) return false;
      seen.add(m.name);
      return true;
    });
  }

  global.Theory = {
    NOTE_SHARP,
    NOTE_FLAT,
    DISPLAY_KEYS,
    FLAT_KEY_PCS,
    CHORD_TYPES,
    CHORD_BY_ID,
    INTERVAL_LABELS,
    pcName,
    midiToName,
    midiToFreq,
    chipLabelForChord,
    formatChordName,
    buildChordMidi,
    getFormula,
    identifyChord
  };
})(window);
