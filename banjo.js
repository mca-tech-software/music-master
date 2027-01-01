/* 5-String Open G Banjo Voicing Engine (g4-D3-G3-B3-D4), Fingerings & Capo Calculator */
(function (global) {
  'use strict';

  // Standard 5-string Open G tuning:
  // Index 0 = 5th string (short high G4 drone, starts at fret 5)
  // Index 1 = 4th string (D3), 2 = 3rd (G3), 3 = 2nd (B3), 4 = 1st (D4)
  const STANDARD_TUNING = [67, 50, 55, 59, 62];
  const STRING_NAMES = ['g', 'D', 'G', 'B', 'D'];
  const NUM_FRETS = 14;

  // Curated Open G shapes for the 4 long strings: [4th(D3), 3rd(G3), 2nd(B3), 1st(D4)]
  // Frets are relative to nut/capo (-1 = muted). Fingers: 0=open, 1=Index, 2=Middle, 3=Ring, 4=Pinky
  const OPEN_SHAPES = {
    // G (7)
    '7:maj':   [{ f: [0, 0, 0, 0], g: [0, 0, 0, 0] }, { f: [5, 4, 3, 5], g: [3, 2, 1, 4] }],
    '7:7':     [{ f: [0, 0, 0, 3], g: [0, 0, 0, 3] }, { f: [3, 0, 0, 0], g: [3, 0, 0, 0] }],
    '7:maj7':  [{ f: [0, 0, 0, 4], g: [0, 0, 0, 4] }, { f: [4, 0, 0, 0], g: [3, 0, 0, 0] }],
    '7:min':   [{ f: [0, 3, 3, 5], g: [0, 1, 2, 4] }, { f: [5, 3, 3, 5], g: [3, 1, 1, 4] }],
    '7:m7':    [{ f: [3, 3, 3, 3], g: [1, 1, 1, 1] }],
    '7:6':     [{ f: [2, 0, 0, 0], g: [2, 0, 0, 0] }],
    '7:sus4':  [{ f: [0, 0, 1, 0], g: [0, 0, 1, 0] }],
    // C (0)
    '0:maj':   [{ f: [2, 0, 1, 2], g: [2, 0, 1, 3] }, { f: [5, 5, 5, 5], g: [1, 1, 1, 1] }],
    '0:7':     [{ f: [2, 3, 1, 2], g: [2, 4, 1, 3] }, { f: [2, 0, 1, 0], g: [2, 0, 1, 0] }],
    '0:maj7':  [{ f: [2, 0, 0, 2], g: [2, 0, 0, 3] }, { f: [5, 4, 5, 5], g: [2, 1, 3, 4] }],
    '0:min':   [{ f: [1, 0, 1, 1], g: [1, 0, 2, 3] }, { f: [5, 5, 4, 5], g: [2, 3, 1, 4] }],
    '0:m7':    [{ f: [1, 3, 1, 1], g: [1, 4, 1, 1] }],
    '0:6':     [{ f: [2, 2, 1, 2], g: [2, 3, 1, 4] }],
    // D (2)
    '2:maj':   [{ f: [0, 2, 3, 4], g: [0, 1, 2, 3] }, { f: [4, 2, 3, 4], g: [3, 1, 2, 4] }],
    '2:7':     [{ f: [0, 2, 1, 0], g: [0, 2, 1, 0] }, { f: [4, 2, 1, 0], g: [4, 2, 1, 0] }],
    '2:maj7':  [{ f: [0, 2, 2, 4], g: [0, 1, 1, 3] }],
    '2:min':   [{ f: [0, 2, 3, 3], g: [0, 1, 2, 3] }],
    '2:m7':    [{ f: [0, 2, 1, 3], g: [0, 2, 1, 3] }],
    '2:sus4':  [{ f: [0, 2, 3, 5], g: [0, 1, 2, 4] }],
    // A (9)
    '9:maj':   [{ f: [2, 2, 2, 2], g: [1, 1, 1, 1] }],
    '9:7':     [{ f: [2, 0, 2, 2], g: [1, 0, 2, 3] }, { f: [2, 2, 2, 5], g: [1, 1, 1, 4] }],
    '9:maj7':  [{ f: [2, 1, 2, 2], g: [2, 1, 3, 4] }],
    '9:min':   [{ f: [2, 2, 1, 2], g: [2, 3, 1, 4] }],
    '9:m7':    [{ f: [2, 0, 1, 2], g: [2, 0, 1, 3] }],
    // E (4)
    '4:maj':   [{ f: [2, 1, 0, 2], g: [2, 1, 0, 3] }],
    '4:7':     [{ f: [0, 1, 0, 2], g: [0, 1, 0, 2] }, { f: [2, 1, 0, 0], g: [2, 1, 0, 0] }],
    '4:min':   [{ f: [2, 0, 0, 2], g: [2, 0, 0, 3] }, { f: [2, 0, 0, 0], g: [2, 0, 0, 0] }],
    '4:m7':    [{ f: [0, 0, 0, 2], g: [0, 0, 0, 2] }, { f: [2, 0, 3, 2], g: [1, 0, 3, 2] }],
    // F (5)
    '5:maj':   [{ f: [3, 2, 1, 3], g: [3, 2, 1, 4] }],
    '5:7':     [{ f: [1, 2, 1, 3], g: [1, 2, 1, 4] }],
    '5:maj7':  [{ f: [3, 2, 1, 2], g: [4, 2, 1, 3] }],
    '5:min':   [{ f: [3, 1, 1, 3], g: [3, 1, 1, 4] }],
    '5:m7':    [{ f: [1, 1, 1, 3], g: [1, 1, 1, 3] }],
    // B (11)
    '11:maj':  [{ f: [4, 4, 4, 4], g: [1, 1, 1, 1] }],
    '11:7':    [{ f: [1, 2, 0, 1], g: [1, 3, 0, 2] }, { f: [4, 2, 4, 4], g: [2, 1, 3, 4] }],
    '11:min':  [{ f: [4, 4, 3, 4], g: [2, 3, 1, 4] }],
    '11:m7':   [{ f: [4, 2, 3, 4], g: [3, 1, 2, 4] }],
    // Bb (10)
    '10:maj':  [{ f: [3, 3, 3, 3], g: [1, 1, 1, 1] }],
    '10:7':    [{ f: [3, 1, 3, 3], g: [2, 1, 3, 4] }],
    '10:min':  [{ f: [3, 3, 2, 3], g: [2, 3, 1, 4] }],
    // Eb (3)
    '3:maj':   [{ f: [1, 3, 4, 5], g: [1, 2, 3, 4] }],
    '3:7':     [{ f: [1, 3, 2, 1], g: [1, 3, 2, 1] }],
    // Ab (8)
    '8:maj':   [{ f: [1, 1, 1, 1], g: [1, 1, 1, 1] }],
    '8:min':   [{ f: [1, 1, 0, 1], g: [1, 2, 0, 3] }],
    // Db (1)
    '1:maj':   [{ f: [3, 1, 2, 3], g: [3, 1, 2, 4] }],
    // F# (6)
    '6:maj':   [{ f: [4, 3, 2, 4], g: [3, 2, 1, 4] }],
    '6:min':   [{ f: [4, 2, 2, 4], g: [3, 1, 1, 4] }]
  };

  function inferFingers(longFrets) {
    const pos = longFrets.filter(f => f > 0);
    if (!pos.length) return [0, 0, 0, 0];
    const minF = Math.min(...pos);
    const maxF = Math.max(...pos);
    // Full barre check
    if (pos.length === 4 && minF === maxF) return [1, 1, 1, 1];
    return longFrets.map(f => {
      if (f <= 0) return 0;
      const d = f - minF;
      return Math.min(4, Math.max(1, d + 1));
    });
  }

  function buildVoicingObj(longFrets, fingers, capo, chordPcs, label) {
    const c = Math.max(0, Math.min(10, Number(capo) || 0));
    const absLong = longFrets.map(f => (f < 0 ? -1 : f + c));
    // 5th string drone: open at fret (5 + c) sounding MIDI (67 + c)
    const droneMidi = 67 + c;
    const droneFits = chordPcs.has(droneMidi % 12);
    const frets = [droneFits ? (5 + c) : -1, ...absLong];
    const fing = [0, ...(fingers || inferFingers(longFrets))];
    const midis = [];
    for (let s = 0; s < 5; s++) {
      if (frets[s] < 0) continue;
      if (s === 0) {
        midis.push(67 + (frets[0] - 5));
      } else {
        midis.push(STANDARD_TUNING[s] + frets[s]);
      }
    }
    return {
      frets,
      fingers: fing,
      midis: midis.sort((a, b) => a - b),
      droneActive: droneFits,
      label: label || 'Open G Shape'
    };
  }

  function findVoicings(midiList, bassInput, capo, useSym) {
    const c = Math.max(0, Math.min(10, Number(capo) || 0));
    const allMidis = Array.from(new Set(midiList || [])).sort((a, b) => a - b);
    if (!allMidis.length) return [];

    const chordPcs = new Set(allMidis.map(m => ((m % 12) + 12) % 12));
    const results = [];
    const seenKeys = new Set();

    const addShape = (longFrets, fingers, label) => {
      const k = longFrets.join(',');
      if (seenKeys.has(k)) return;
      seenKeys.add(k);
      results.push(buildVoicingObj(longFrets, fingers, c, chordPcs, label));
    };

    // 1. Try curated shapes using Theory.identifyChord (transposed down by capo)
    if (global.Theory && typeof global.Theory.identifyChord === 'function') {
      const matches = global.Theory.identifyChord(allMidis, useSym !== false);
      if (matches && matches.length) {
        const top = matches[0];
        const shapeRootPc = ((top.rootPc - c) % 12 + 12) % 12;
        const qual = top.quality || 'maj';
        const exact = OPEN_SHAPES[`${shapeRootPc}:${qual}`];
        if (exact) {
          exact.forEach((sh, idx) => addShape(sh.f, sh.g, idx === 0 ? 'Standard Shape' : 'Alt Position'));
        }
        // Movable Barre (G-shape) for Major / Minor
        if (qual === 'maj') {
          const barreFret = ((shapeRootPc - 7) % 12 + 12) % 12;
          if (barreFret >= 0 && barreFret <= 10) {
            addShape([barreFret, barreFret, barreFret, barreFret], barreFret === 0 ? [0, 0, 0, 0] : [1, 1, 1, 1], `Barre @ Fret ${barreFret + c}`);
          }
        } else if (qual === 'min') {
          const mFret = ((shapeRootPc - 7) % 12 + 12) % 12;
          if (mFret >= 1 && mFret <= 9) {
            addShape([mFret, mFret, mFret - 1, mFret], [2, 3, 1, 4], `Minor Barre @ Fret ${mFret + c}`);
          }
        }
      }
    }

    // 2. Algorithmic voicing search across 4 long strings for any jazz/extended chord
    if (results.length < 3) {
      const tuning4 = [50 + c, 55 + c, 59 + c, 62 + c];
      const candidates = [];
      for (let win = 0; win <= 8; win++) {
        const optsPerStr = tuning4.map(openM => {
          const arr = [];
          if (chordPcs.has(openM % 12)) arr.push(0);
          for (let f = Math.max(1, win); f <= Math.min(11, win + 3); f++) {
            if (chordPcs.has((openM + f) % 12)) arr.push(f);
          }
          if (!arr.length) arr.push(-1);
          return arr.slice(0, 3);
        });
        for (const f0 of optsPerStr[0]) {
          for (const f1 of optsPerStr[1]) {
            for (const f2 of optsPerStr[2]) {
              for (const f3 of optsPerStr[3]) {
                const lf = [f0, f1, f2, f3];
                const played = lf.filter(x => x >= 0);
                if (played.length < 3) continue;
                const pos = lf.filter(x => x > 0);
                if (pos.length && (Math.max(...pos) - Math.min(...pos)) > 4) continue;
                const pcsHit = new Set();
                lf.forEach((f, idx) => { if (f >= 0) pcsHit.add((tuning4[idx] + f) % 12); });
                const coverage = pcsHit.size;
                if (coverage < Math.min(3, chordPcs.size)) continue;
                const avgFret = pos.length ? (pos.reduce((a, b) => a + b, 0) / pos.length) : 0;
                const score = coverage * 20 + played.length * 4 - avgFret * 1.5;
                candidates.push({ lf, score });
              }
            }
          }
        }
      }
      candidates.sort((a, b) => b.score - a.score);
      for (const cand of candidates) {
        if (results.length >= 4) break;
        addShape(cand.lf, null, `Position ${results.length + 1}`);
      }
    }

    return results;
  }

  function findExactNoteDots(midiList, bassSet, capo) {
    const c = Math.max(0, Math.min(10, Number(capo) || 0));
    const dots = [];
    const targetMidis = Array.from(new Set(midiList || []));
    const bass = bassSet instanceof Set ? bassSet : new Set(bassSet || []);

    targetMidis.forEach(m => {
      let best = null;
      // Check all 5 strings for exact MIDI match first, then octave-adjusted
      for (let pass = 0; pass < 2 && !best; pass++) {
        for (let s = 0; s < 5; s++) {
          if (s === 0) {
            const minF = 5 + c;
            for (let f = minF; f <= NUM_FRETS; f++) {
              const sm = 67 + (f - 5);
              const match = pass === 0 ? (sm === m) : ((sm % 12) === (m % 12));
              if (match) {
                const score = (f - minF) + (pass * 20) + 4;
                if (!best || score < best.score) best = { stringIdx: s, fret: f, midi: sm, isBass: bass.has(m), score };
              }
            }
          } else {
            for (let f = c; f <= NUM_FRETS; f++) {
              const sm = STANDARD_TUNING[s] + f;
              const match = pass === 0 ? (sm === m) : ((sm % 12) === (m % 12));
              if (match) {
                const score = (f - c) + (pass * 20);
                if (!best || score < best.score) best = { stringIdx: s, fret: f, midi: sm, isBass: bass.has(m), score };
              }
            }
          }
        }
      }
      if (best) dots.push(best);
    });
    return dots;
  }

  global.BanjoEngine = {
    STANDARD_TUNING,
    STRING_NAMES,
    NUM_FRETS,
    findVoicings,
    findExactNoteDots
  };
})(window);
