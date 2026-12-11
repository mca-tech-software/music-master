/* Guitar Fretboard Voicing Engine, Fingerings & Capo Calculator (Standard Tuning EADGBE) */
(function (global) {
  'use strict';

  // Standard 6-string guitar tuning: Low E2 (6th) to High E4 (1st)
  const STANDARD_TUNING = [40, 45, 50, 55, 59, 64];
  const STRING_NAMES = ['E', 'A', 'D', 'G', 'B', 'e'];
  const NUM_FRETS = 14;

  // Best guitarist-friendly Capo fret presets for each of the 12 keys
  const CAPO_KEY_PRESETS = [
    { pc: 0,  capo: 0, shapeKey: 'C', label: 'Key of C — Open (No Capo)' },
    { pc: 1,  capo: 1, shapeKey: 'C', label: 'Key of D♭ — Capo 1 (C shapes)' },
    { pc: 2,  capo: 2, shapeKey: 'C', label: 'Key of D — Capo 2 (C shapes)' },
    { pc: 3,  capo: 3, shapeKey: 'C', label: 'Key of E♭ — Capo 3 (C shapes)' },
    { pc: 4,  capo: 2, shapeKey: 'D', label: 'Key of E — Capo 2 (D shapes)' },
    { pc: 5,  capo: 3, shapeKey: 'D', label: 'Key of F — Capo 3 (D shapes)' },
    { pc: 6,  capo: 2, shapeKey: 'E', label: 'Key of F♯ — Capo 2 (E shapes)' },
    { pc: 7,  capo: 0, shapeKey: 'G', label: 'Key of G — Open (No Capo)' },
    { pc: 8,  capo: 1, shapeKey: 'G', label: 'Key of A♭ — Capo 1 (G shapes)' },
    { pc: 9,  capo: 2, shapeKey: 'G', label: 'Key of A — Capo 2 (G shapes)' },
    { pc: 10, capo: 3, shapeKey: 'G', label: 'Key of B♭ — Capo 3 (G shapes)' },
    { pc: 11, capo: 4, shapeKey: 'G', label: 'Key of B — Capo 4 (G shapes)' }
  ];

  // Curated textbook open-position guitar shapes (frets relative to nut/capo, -1 = muted)
  // Order: [6th(E), 5th(A), 4th(D), 3rd(G), 2nd(B), 1st(e)]
  // Optional fingers array: 0 = open/muted, 1 = Index, 2 = Middle, 3 = Ring, 4 = Pinky
  const OPEN_SHAPES = {
    // C (0)
    '0:maj':   [{ f: [-1, 3, 2, 0, 1, 0], g: [0, 3, 2, 0, 1, 0] }],
    '0:maj7':  [{ f: [-1, 3, 2, 0, 0, 0], g: [0, 3, 2, 0, 0, 0] }],
    '0:7':     [{ f: [-1, 3, 2, 3, 1, 0], g: [0, 3, 2, 4, 1, 0] }],
    '0:add9':  [{ f: [-1, 3, 2, 0, 3, 0], g: [0, 2, 1, 0, 3, 0] }, { f: [-1, 3, 2, 0, 3, 3], g: [0, 2, 1, 0, 3, 4] }],
    '0:6':     [{ f: [-1, 3, 2, 2, 1, 0], g: [0, 4, 2, 3, 1, 0] }],
    '0:sus2':  [{ f: [-1, 3, 0, 0, 1, 3], g: [0, 3, 0, 0, 1, 4] }],
    '0:sus4':  [{ f: [-1, 3, 3, 0, 1, 1], g: [0, 3, 4, 0, 1, 1] }],
    '0:maj9':  [{ f: [-1, 3, 2, 4, 3, 0], g: [0, 2, 1, 4, 3, 0] }],
    '0:9':     [{ f: [-1, 3, 2, 3, 3, 3], g: [0, 2, 1, 3, 3, 3] }],
    '0:m9':    [{ f: [-1, 3, 1, 3, 3, 3], g: [0, 2, 1, 3, 3, 3] }],
    '0:m7b5':  [{ f: [-1, 3, 4, 3, 4, -1], g: [0, 1, 3, 2, 4, 0] }],
    '0:dim7':  [{ f: [-1, 3, 4, 2, 4, -1], g: [0, 2, 3, 1, 4, 0] }],
    // D (2)
    '2:maj':   [{ f: [-1, -1, 0, 2, 3, 2], g: [0, 0, 0, 1, 3, 2] }],
    '2:min':   [{ f: [-1, -1, 0, 2, 3, 1], g: [0, 0, 0, 2, 3, 1] }],
    '2:7':     [{ f: [-1, -1, 0, 2, 1, 2], g: [0, 0, 0, 2, 1, 3] }],
    '2:maj7':  [{ f: [-1, -1, 0, 2, 2, 2], g: [0, 0, 0, 1, 1, 1] }],
    '2:m7':    [{ f: [-1, -1, 0, 2, 1, 1], g: [0, 0, 0, 2, 1, 1] }],
    '2:sus2':  [{ f: [-1, -1, 0, 2, 3, 0], g: [0, 0, 0, 1, 3, 0] }],
    '2:sus4':  [{ f: [-1, -1, 0, 2, 3, 3], g: [0, 0, 0, 1, 3, 4] }],
    '2:7sus4': [{ f: [-1, -1, 0, 2, 1, 3], g: [0, 0, 0, 2, 1, 4] }],
    '2:6':     [{ f: [-1, -1, 0, 2, 0, 2], g: [0, 0, 0, 1, 0, 2] }],
    '2:m6':    [{ f: [-1, -1, 0, 2, 0, 1], g: [0, 0, 0, 2, 0, 1] }],
    '2:add9':  [{ f: [-1, -1, 0, 2, 3, 0], g: [0, 0, 0, 1, 3, 0] }],
    '2:m9':    [{ f: [-1, 5, 3, 5, 5, -1], g: [0, 2, 1, 3, 4, 0] }],
    '2:9':     [{ f: [-1, 5, 4, 5, 5, -1], g: [0, 2, 1, 3, 4, 0] }],
    '2:dim7':  [{ f: [-1, -1, 0, 1, 0, 1], g: [0, 0, 0, 1, 0, 2] }],
    '2:m7b5':  [{ f: [-1, -1, 0, 1, 1, 1], g: [0, 0, 0, 1, 1, 1] }],
    // E (4)
    '4:maj':   [{ f: [0, 2, 2, 1, 0, 0], g: [0, 2, 3, 1, 0, 0] }],
    '4:min':   [{ f: [0, 2, 2, 0, 0, 0], g: [0, 2, 3, 0, 0, 0] }],
    '4:7':     [{ f: [0, 2, 0, 1, 0, 0], g: [0, 2, 0, 1, 0, 0] }, { f: [0, 2, 2, 1, 3, 0], g: [0, 2, 3, 1, 4, 0] }],
    '4:maj7':  [{ f: [0, 2, 1, 1, 0, 0], g: [0, 3, 1, 2, 0, 0] }],
    '4:m7':    [{ f: [0, 2, 0, 0, 0, 0], g: [0, 2, 0, 0, 0, 0] }, { f: [0, 2, 2, 0, 3, 0], g: [0, 1, 2, 0, 4, 0] }],
    '4:sus4':  [{ f: [0, 2, 2, 2, 0, 0], g: [0, 1, 2, 3, 0, 0] }],
    '4:7sus4': [{ f: [0, 2, 0, 2, 0, 0], g: [0, 2, 0, 3, 0, 0] }],
    '4:6':     [{ f: [0, 2, 2, 1, 2, 0], g: [0, 2, 3, 1, 4, 0] }],
    '4:m6':    [{ f: [0, 2, 2, 0, 2, 0], g: [0, 1, 2, 0, 3, 0] }],
    '4:add9':  [{ f: [0, 2, 4, 1, 0, 0], g: [0, 2, 4, 1, 0, 0] }],
    '4:m9':    [{ f: [0, 2, 0, 0, 0, 2], g: [0, 1, 0, 0, 0, 2] }],
    '4:9':     [{ f: [0, 2, 0, 1, 0, 2], g: [0, 2, 0, 1, 0, 3] }],
    '4:maj9':  [{ f: [0, 2, 1, 1, 0, 2], g: [0, 2, 1, 1, 0, 3] }],
    '4:m7b5':  [{ f: [0, 1, 0, 0, 3, 0], g: [0, 1, 0, 0, 3, 0] }],
    '4:dim7':  [{ f: [0, 1, 2, 0, 2, 0], g: [0, 1, 2, 0, 3, 0] }],
    // F (5)
    '5:maj':   [{ f: [1, 3, 3, 2, 1, 1], g: [1, 3, 4, 2, 1, 1] }, { f: [-1, -1, 3, 2, 1, 1], g: [0, 0, 3, 2, 1, 1] }],
    '5:maj7':  [{ f: [-1, -1, 3, 2, 1, 0], g: [0, 0, 3, 2, 1, 0] }, { f: [1, -1, 2, 2, 1, 0], g: [1, 0, 3, 4, 2, 0] }],
    '5:min':   [{ f: [1, 3, 3, 1, 1, 1], g: [1, 3, 4, 1, 1, 1] }],
    '5:7':     [{ f: [1, 3, 1, 2, 1, 1], g: [1, 3, 1, 2, 1, 1] }],
    '5:m7':    [{ f: [1, 3, 1, 1, 1, 1], g: [1, 3, 1, 1, 1, 1] }],
    '5:6':     [{ f: [-1, -1, 3, 2, 3, 1], g: [0, 0, 3, 2, 4, 1] }],
    // G (7)
    '7:maj':   [{ f: [3, 2, 0, 0, 0, 3], g: [2, 1, 0, 0, 0, 3] }, { f: [3, 2, 0, 0, 3, 3], g: [2, 1, 0, 0, 3, 4] }],
    '7:7':     [{ f: [3, 2, 0, 0, 0, 1], g: [3, 2, 0, 0, 0, 1] }],
    '7:maj7':  [{ f: [3, 2, 0, 0, 0, 2], g: [3, 1, 0, 0, 0, 2] }],
    '7:6':     [{ f: [3, 2, 0, 0, 0, 0], g: [2, 1, 0, 0, 0, 0] }],
    '7:add9':  [{ f: [3, 0, 0, 0, 0, 3], g: [2, 0, 0, 0, 0, 3] }, { f: [3, 2, 0, 2, 0, 3], g: [2, 1, 0, 3, 0, 4] }],
    '7:sus4':  [{ f: [3, 3, 0, 0, 1, 3], g: [2, 3, 0, 0, 1, 4] }],
    '7:13':    [{ f: [3, -1, 3, 4, 5, -1], g: [1, 0, 2, 3, 4, 0] }],
    '7:min':   [{ f: [3, 5, 5, 3, 3, 3], g: [1, 3, 4, 1, 1, 1] }],
    '7:m7':    [{ f: [3, 5, 3, 3, 3, 3], g: [1, 3, 1, 1, 1, 1] }],
    // A (9)
    '9:maj':   [{ f: [-1, 0, 2, 2, 2, 0], g: [0, 0, 1, 2, 3, 0] }],
    '9:min':   [{ f: [-1, 0, 2, 2, 1, 0], g: [0, 0, 2, 3, 1, 0] }],
    '9:7':     [{ f: [-1, 0, 2, 0, 2, 0], g: [0, 0, 2, 0, 3, 0] }],
    '9:maj7':  [{ f: [-1, 0, 2, 1, 2, 0], g: [0, 0, 2, 1, 3, 0] }],
    '9:m7':    [{ f: [-1, 0, 2, 0, 1, 0], g: [0, 0, 2, 0, 1, 0] }],
    '9:sus2':  [{ f: [-1, 0, 2, 2, 0, 0], g: [0, 0, 1, 2, 0, 0] }],
    '9:sus4':  [{ f: [-1, 0, 2, 2, 3, 0], g: [0, 0, 1, 2, 3, 0] }],
    '9:7sus4': [{ f: [-1, 0, 2, 0, 3, 0], g: [0, 0, 1, 0, 3, 0] }],
    '9:6':     [{ f: [-1, 0, 2, 2, 2, 2], g: [0, 0, 1, 1, 1, 1] }],
    '9:m6':    [{ f: [-1, 0, 2, 2, 1, 2], g: [0, 0, 2, 3, 1, 4] }],
    '9:add9':  [{ f: [-1, 0, 2, 4, 2, 0], g: [0, 0, 1, 4, 2, 0] }],
    '9:m9':    [{ f: [-1, 0, 2, 4, 1, 3], g: [0, 0, 2, 4, 1, 3] }],
    '9:9':     [{ f: [-1, 0, 2, 4, 2, 3], g: [0, 0, 1, 4, 2, 3] }],
    '9:7b9':   [{ f: [-1, 0, 2, 3, 2, 3], g: [0, 0, 1, 3, 2, 4] }],
    '9:m7b5':  [{ f: [-1, 0, 1, 0, 1, 0], g: [0, 0, 1, 0, 2, 0] }],
    '9:dim7':  [{ f: [-1, 0, 1, 2, 1, 2], g: [0, 0, 1, 3, 2, 4] }],
    // B (11)
    '11:7':    [{ f: [-1, 2, 1, 2, 0, 2], g: [0, 2, 1, 3, 0, 4] }],
    '11:min':  [{ f: [-1, 2, 4, 4, 3, 2], g: [0, 1, 3, 4, 2, 1] }],
    '11:m7':   [{ f: [-1, 2, 0, 2, 0, 2], g: [0, 1, 0, 2, 0, 3] }, { f: [-1, 2, 4, 2, 3, 2], g: [0, 1, 3, 1, 2, 1] }],
    '11:m7b5': [{ f: [-1, 2, 3, 2, 3, -1], g: [0, 1, 3, 2, 4, 0] }],
    '11:maj':  [{ f: [-1, 2, 4, 4, 4, 2], g: [0, 1, 2, 3, 4, 1] }],
    // Bb (10)
    '10:maj':  [{ f: [-1, 1, 3, 3, 3, 1], g: [0, 1, 2, 3, 4, 1] }],
    '10:maj7': [{ f: [-1, 1, 3, 2, 3, 1], g: [0, 1, 3, 2, 4, 1] }],
    '10:7':    [{ f: [-1, 1, 3, 1, 3, 1], g: [0, 1, 3, 1, 4, 1] }],
    '10:min':  [{ f: [-1, 1, 3, 3, 2, 1], g: [0, 1, 3, 4, 2, 1] }],
    '10:m7':   [{ f: [-1, 1, 3, 1, 2, 1], g: [0, 1, 3, 1, 2, 1] }],
    '10:9sus4':[{ f: [-1, 1, 1, 1, 1, 1], g: [0, 1, 1, 1, 1, 1] }]
  };

  function getEffOpen(capo) {
    const c = Math.max(0, Math.min(10, Number(capo) || 0));
    return STANDARD_TUNING.map(m => m + c);
  }

  function detectBarre(absFrets, capo) {
    const fretted = absFrets.filter(f => f > capo);
    if (fretted.length < 2) return null;
    const minF = Math.min(...fretted);
    const idxs = [];
    for (let s = 0; s < 6; s++) {
      if (absFrets[s] === minF) idxs.push(s);
    }
    if (idxs.length < 2) return null;
    const fromStr = idxs[0];
    const toStr = idxs[idxs.length - 1];
    // Cannot barre across an open string at capo
    for (let s = fromStr; s <= toStr; s++) {
      if (absFrets[s] === capo) return null;
    }
    const otherFrets = absFrets.filter(f => f > minF).length;
    // Trigger barre when >= 4 fretted notes total, OR 3+ strings on minF (e.g. Dmaj7, A6, Bb9sus4)
    if (fretted.length < 4 && idxs.length < 3) return null;
    if (otherFrets > 3) return null;
    return { fret: minF, fromStr, toStr };
  }

  function assignFingers(absFrets, capo, barre, customFingers) {
    if (Array.isArray(customFingers) && customFingers.length === 6) {
      return customFingers.slice();
    }
    const fingers = [0, 0, 0, 0, 0, 0];
    const remaining = [];

    for (let s = 0; s < 6; s++) {
      const f = absFrets[s];
      if (f <= capo) continue;
      if (barre && f === barre.fret && s >= barre.fromStr && s <= barre.toStr) {
        fingers[s] = 1;
      } else {
        remaining.push({ s, f });
      }
    }

    // Sort remaining fretted notes by fret ascending, then low string to high string
    remaining.sort((a, b) => (a.f - b.f) || (a.s - b.s));

    let nextFinger = barre ? 2 : 1;
    // If no barre and all notes are within 3 frets above capo, map frets ergonomically
    if (!barre && remaining.length > 0 && remaining.length <= 4) {
      const minF = remaining[0].f;
      const maxF = remaining[remaining.length - 1].f;
      const span = maxF - minF;
      if (span <= 3 && remaining.length <= 3) {
        // Assign 1..4 respecting fret offset when natural
        let fNum = 1;
        remaining.forEach((item, idx) => {
          if (idx > 0 && item.f > remaining[idx - 1].f) {
            const ideal = Math.min(4, 1 + (item.f - minF));
            fNum = Math.max(fNum + 1, ideal);
          } else if (idx > 0) {
            fNum = Math.min(4, fNum + 1);
          }
          fingers[item.s] = Math.min(4, fNum);
        });
        return fingers;
      }
    }

    remaining.forEach(item => {
      fingers[item.s] = Math.min(4, nextFinger);
      nextFinger++;
    });
    return fingers;
  }

  function voicingToObj(absFrets, capo, label, customFingers) {
    const midis = [];
    let bassStr = -1;
    for (let s = 0; s < 6; s++) {
      if (absFrets[s] >= 0) {
        const m = STANDARD_TUNING[s] + absFrets[s];
        midis.push(m);
        if (bassStr === -1) bassStr = s;
      }
    }
    const barre = detectBarre(absFrets, capo);
    const fingers = assignFingers(absFrets, capo, barre, customFingers);
    return {
      frets: absFrets.slice(),
      fingers,
      midis,
      bassStr,
      barre,
      label: label || ''
    };
  }

  function isPlayable(relFrets) {
    const fretted = relFrets.filter(f => f > 0);
    if (!fretted.length) return true;
    const minF = Math.min(...fretted);
    const maxF = Math.max(...fretted);
    if (maxF - minF > 3) return false;
    if (fretted.length <= 4) return true;
    const onMin = fretted.filter(f => f === minF).length;
    const aboveMin = fretted.length - onMin;
    if (aboveMin > 3) return false;
    const minIdxs = [];
    for (let s = 0; s < 6; s++) if (relFrets[s] === minF) minIdxs.push(s);
    for (let s = minIdxs[0]; s <= minIdxs[minIdxs.length - 1]; s++) {
      if (relFrets[s] === 0) return false;
    }
    return true;
  }

  function findVoicings(midiList, bassInput, capo, useSymbols) {
    const c = Math.max(0, Math.min(10, Number(capo) || 0));
    const uniqueMidi = Array.from(new Set(midiList || [])).sort((a, b) => a - b);
    if (!uniqueMidi.length) return [];

    let bassMidi = uniqueMidi[0];
    if (Array.isArray(bassInput) && bassInput.length) {
      bassMidi = Math.min(...bassInput);
    } else if (typeof bassInput === 'number') {
      bassMidi = bassInput;
    }
    const bassPc = ((bassMidi % 12) + 12) % 12;
    const targetPcs = Array.from(new Set(uniqueMidi.map(m => ((m % 12) + 12) % 12)));
    const targetSet = new Set(targetPcs);

    let identified = null;
    if (global.Theory && uniqueMidi.length >= 3) {
      const matches = global.Theory.identifyChord(uniqueMidi, useSymbols);
      if (matches && matches.length) identified = matches[0];
    }

    const candidates = [];
    const seenKeys = new Set();
    const maxRel = Math.min(12, NUM_FRETS - c);

    const addCandidate = (relFrets, scoreBonus, tag, customFingers) => {
      if (relFrets.some(f => f > maxRel)) return;
      const absFrets = relFrets.map(f => (f < 0 ? -1 : f + c));
      const key = absFrets.join(',');
      if (seenKeys.has(key)) return;
      if (!isPlayable(relFrets)) return;

      const soundingPcs = new Set();
      let lowestPc = -1;
      let soundingCount = 0;
      let openCount = 0;
      let minF = 99, maxF = 0;
      let firstStr = -1, lastStr = -1;

      for (let s = 0; s < 6; s++) {
        if (absFrets[s] >= 0) {
          const m = STANDARD_TUNING[s] + absFrets[s];
          const pc = m % 12;
          if (!targetSet.has(pc)) return;
          soundingPcs.add(pc);
          if (lowestPc === -1) { lowestPc = pc; firstStr = s; }
          lastStr = s;
          soundingCount++;
          if (relFrets[s] === 0) openCount++;
          else {
            if (relFrets[s] < minF) minF = relFrets[s];
            if (relFrets[s] > maxF) maxF = relFrets[s];
          }
        }
      }

      if (soundingCount < Math.min(3, targetPcs.length)) return;
      let internalMutes = 0;
      for (let s = firstStr; s <= lastStr; s++) {
        if (absFrets[s] < 0) internalMutes++;
      }
      if (internalMutes > 1) return;

      const covered = soundingPcs.size;
      const minNeeded = targetPcs.length <= 4 ? targetPcs.length : Math.min(4, targetPcs.length);
      if (covered < minNeeded) return;

      let score = scoreBonus || 0;
      score += covered * 35;
      if (covered === targetPcs.length) score += 25;
      if (lowestPc === bassPc) score += 55;
      else score -= 40;
      score += soundingCount * 6;
      score += openCount * 8;
      score -= internalMutes * 14;
      const span = minF === 99 ? 0 : (maxF - minF);
      score -= span * 4;
      const pos = minF === 99 ? 0 : minF;
      score -= pos * 2.5;

      seenKeys.add(key);
      candidates.push({
        score,
        voicing: voicingToObj(absFrets, c, tag || (pos <= 1 ? 'Open / 1st Pos' : `Fret ${pos + c}`), customFingers)
      });
    };

    // 1. Check curated textbook open shapes (transposed by -capo)
    if (identified && (identified.bassPc === null || identified.bassPc === undefined || identified.bassPc === identified.rootPc)) {
      const relRoot = ((identified.rootPc - c) % 12 + 12) % 12;
      const lookupKey = `${relRoot}:${identified.chordId}`;
      const shapes = OPEN_SHAPES[lookupKey];
      if (shapes) {
        shapes.forEach((sh, idx) => {
          addCandidate(sh.f, 140 - idx * 10, c > 0 ? 'Capo Open Shape' : 'Open Position', sh.g);
        });
      }
    }

    // 2. Algorithmic 4-fret window search across the neck
    const effOpen = getEffOpen(c);
    const allowedByStr = [];
    for (let s = 0; s < 6; s++) {
      const list = [];
      for (let rf = 0; rf <= maxRel; rf++) {
        if (targetSet.has((effOpen[s] + rf) % 12)) list.push(rf);
      }
      allowedByStr.push(list);
    }

    const rootPcForOmit = identified ? identified.rootPc : bassPc;
    const fifthPc = (rootPcForOmit + 7) % 12;
    const essentialPcs = targetPcs.filter(pc => {
      if (targetPcs.length <= 4) return true;
      return pc !== fifthPc || pc === bassPc;
    });

    for (let winStart = 1; winStart <= Math.min(9, maxRel - 2); winStart++) {
      const winEnd = Math.min(maxRel, winStart + 3);
      const strOpts = [];
      for (let s = 0; s < 6; s++) {
        const opts = [-1];
        for (const rf of allowedByStr[s]) {
          if ((winStart === 1 && rf === 0) || (rf >= winStart && rf <= winEnd)) opts.push(rf);
        }
        strOpts.push(opts);
      }

      const cur = [-1, -1, -1, -1, -1, -1];
      let bestInWindow = null;

      const dfs = (s, hasBass, internalMutes, started) => {
        if (internalMutes > 1) return;
        if (s === 6) {
          if (!hasBass) return;
          const pcs = new Set();
          let count = 0;
          for (let i = 0; i < 6; i++) {
            if (cur[i] >= 0) {
              pcs.add((effOpen[i] + cur[i]) % 12);
              count++;
            }
          }
          if (count < Math.min(3, targetPcs.length)) return;
          let missingEss = 0;
          for (const ep of essentialPcs) if (!pcs.has(ep)) missingEss++;
          if (missingEss > (targetPcs.length >= 5 ? 1 : 0)) return;
          if (!isPlayable(cur)) return;

          let sc = pcs.size * 35 + count * 6 - internalMutes * 16 - missingEss * 25;
          for (let i = 0; i < 6; i++) if (cur[i] === 0) sc += 7;
          if (!bestInWindow || sc > bestInWindow.sc) {
            bestInWindow = { sc, frets: cur.slice() };
          }
          return;
        }

        const opts = strOpts[s];
        for (let k = 0; k < opts.length; k++) {
          const rf = opts[k];
          if (rf < 0) {
            cur[s] = -1;
            dfs(s + 1, hasBass, internalMutes, started);
          } else {
            const pc = (effOpen[s] + rf) % 12;
            if (!started) {
              if (pc !== bassPc) continue;
              cur[s] = rf;
              dfs(s + 1, true, 0, true);
            } else {
              let addMute = 0;
              for (let p = s - 1; p >= 0 && cur[p] < 0; p--) addMute++;
              if (internalMutes + addMute > 1) continue;
              cur[s] = rf;
              dfs(s + 1, hasBass, internalMutes + addMute, true);
            }
          }
        }
      };

      dfs(0, false, 0, false);
      if (bestInWindow) {
        const posLabel = winStart === 1 ? (c > 0 ? `Capo ${c} Pos` : '1st Position') : `Fret ${winStart + c} Pos`;
        addCandidate(bestInWindow.frets, 0, posLabel, null);
      }
    }

    candidates.sort((a, b) => b.score - a.score);

    const picked = [];
    const usedPos = new Set();
    for (const item of candidates) {
      if (picked.length >= 4) break;
      const fretted = item.voicing.frets.filter(f => f > c);
      const minAbs = fretted.length ? Math.min(...fretted) : c;
      const posKey = Math.floor(minAbs / 2);
      if (picked.length === 0 || !usedPos.has(posKey) || picked.length < 2) {
        picked.push(item.voicing);
        usedPos.add(posKey);
      }
    }

    return picked;
  }

  function getCapoShapeName(midiList, capo, useSymbols) {
    const c = Math.max(0, Math.min(10, Number(capo) || 0));
    if (!c || !midiList || midiList.length < 3 || !global.Theory) return null;
    const matches = global.Theory.identifyChord(midiList, useSymbols);
    if (!matches || !matches.length) return null;
    const top = matches[0];
    const relRoot = ((top.rootPc - c) % 12 + 12) % 12;
    const relBass = (top.bassPc !== null && top.bassPc !== undefined)
      ? ((top.bassPc - c) % 12 + 12) % 12
      : null;
    return {
      sounding: top.name,
      shape: global.Theory.formatChordName(relRoot, top.chordId, relBass, useSymbols)
    };
  }

  function exactNotePositions(midiList, bassSet, capo) {
    const c = Math.max(0, Math.min(10, Number(capo) || 0));
    const effOpen = getEffOpen(c);
    const positions = [];
    const usedStrings = new Set();

    const sorted = Array.from(new Set(midiList || [])).sort((a, b) => a - b);
    sorted.forEach(midi => {
      let best = null;
      for (let s = 0; s < 6; s++) {
        const fret = midi - STANDARD_TUNING[s];
        if (fret >= c && fret <= NUM_FRETS) {
          const penalty = (usedStrings.has(s) ? 20 : 0) + (fret - c);
          if (!best || penalty < best.penalty) {
            best = { str: s, fret, midi, isBass: bassSet.has(midi), penalty };
          }
        }
      }
      if (!best) {
        let folded = midi;
        const minPlayable = effOpen[0];
        const maxPlayable = STANDARD_TUNING[5] + NUM_FRETS;
        while (folded < minPlayable) folded += 12;
        while (folded > maxPlayable) folded -= 12;
        for (let s = 0; s < 6; s++) {
          const fret = folded - STANDARD_TUNING[s];
          if (fret >= c && fret <= NUM_FRETS) {
            const penalty = (usedStrings.has(s) ? 20 : 0) + (fret - c);
            if (!best || penalty < best.penalty) {
              best = { str: s, fret, midi: folded, isBass: bassSet.has(midi), penalty };
            }
          }
        }
      }
      if (best) {
        usedStrings.add(best.str);
        positions.push(best);
      }
    });
    return positions;
  }

  global.GuitarEngine = {
    STANDARD_TUNING,
    STRING_NAMES,
    NUM_FRETS,
    CAPO_KEY_PRESETS,
    getEffOpen,
    findVoicings,
    getCapoShapeName,
    exactNotePositions
  };
})(window);
