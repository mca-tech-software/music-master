/* Mode 4: Rhythm Coach — Free-Play Monitor, Guided Exercises & Song Play-Along (USB-C MIDI + Touch Pads) */
(function (global) {
  'use strict';

  // Grand Staff diatonic step helper (matches Chord Builder — C4 = step 28)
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


  // Playable Two-Hand Song Voicing Engine (Shell + Color / Easy Shells) — strictly LH < C4 (60), RH >= C4 (60)
  const RH_JAZZ_SHELL_INTERVALS = {
    maj:   [0, 4, 7],
    min:   [0, 3, 7],
    dim:   [0, 3, 6],
    aug:   [0, 4, 8],
    sus2:  [0, 2, 7],
    sus4:  [0, 5, 7],
    '6':   [4, 7, 9],
    m6:    [3, 7, 9],
    add9:  [4, 7, 14],
    madd9: [3, 7, 14],
    maj7:  [4, 7, 11],
    '7':   [4, 7, 10],
    m7:    [3, 7, 10],
    m7b5:  [3, 6, 10],
    dim7:  [3, 6, 9],
    mmaj7: [3, 7, 11],
    '7sus4': [5, 7, 10],
    '7b5': [4, 6, 10],
    '7#5': [4, 8, 10],
    maj9:  [4, 7, 14],
    '9':   [4, 7, 14],
    m9:    [3, 7, 14],
    '7b9': [4, 7, 13],
    '7#9': [4, 7, 15],
    '9sus4': [5, 7, 14],
    '13':  [4, 9, 14] // 3rd, 13th, 9th (drops redundant root & 5th)
  };

  const RH_EASY_SHELL_INTERVALS = {
    maj:   [4, 7],
    min:   [3, 7],
    dim:   [3, 6],
    aug:   [4, 8],
    sus2:  [2, 7],
    sus4:  [5, 7],
    '6':   [4, 9],
    m6:    [3, 9],
    add9:  [4, 14],
    madd9: [3, 14],
    maj7:  [4, 11],
    '7':   [4, 10],
    m7:    [3, 10],
    m7b5:  [3, 10],
    dim7:  [3, 9],
    mmaj7: [3, 11],
    '7sus4': [5, 10],
    '7b5': [4, 10],
    '7#5': [4, 10],
    maj9:  [4, 11],
    '9':   [4, 10],
    m9:    [3, 10],
    '7b9': [4, 10],
    '7#9': [4, 10],
    '9sus4': [5, 10],
    '13':  [4, 9] // 3rd + 13th
  };

  function placeRhCompact(rootPc, relIntervals) {
    const r = ((rootPc % 12) + 12) % 12;
    const pcs = relIntervals.map(iv => (r + iv) % 12);
    if (!pcs.length) return [60 + r];
    const rh = [];
    let cur = 60 + pcs[0];
    rh.push(cur);
    for (let i = 1; i < pcs.length; i++) {
      let cand = cur + ((pcs[i] - (cur % 12) + 12) % 12);
      if (cand === cur) cand += 12;
      rh.push(cand);
      cur = cand;
    }
    // Keep comfortably inside Treble clef (C4..G5, MIDI 60..79) and within a 1-octave hand span
    let guard = 0;
    while (guard < 6 && Math.max(...rh) > 79 && (Math.max(...rh) - 12) >= 60) {
      guard++;
      const hi = Math.max(...rh);
      rh.splice(rh.indexOf(hi), 1);
      rh.push(hi - 12);
      rh.sort((a, b) => a - b);
    }
    return Array.from(new Set(rh)).sort((a, b) => a - b);
  }

  function buildPlayableSongVoicing(rootPc, chordId, bassPc, voicingMode) {
    const r = ((Number(rootPc) || 0) % 12 + 12) % 12;
    const cid = chordId || 'maj';
    const hasSlash = (bassPc !== null && bassPc !== undefined && (((bassPc % 12) + 12) % 12) !== r);
    const effBassPc = hasSlash ? (((bassPc % 12) + 12) % 12) : r;

    if (voicingMode === 'full' && global.Theory) {
      const all = global.Theory.buildChordMidi(r, cid, 4, hasSlash ? effBassPc : null, 3);
      const lhMidis = [36 + effBassPc];
      let rhMidis = all.filter(m => m >= 60);
      if (!rhMidis.length) rhMidis = all.map(m => m < 60 ? m + 12 : m);
      return { lhMidis, rhMidis, bassPc: effBassPc };
    }

    const lhRoot = 36 + effBassPc; // C2..B2 (36..47)
    let lhMidis = [lhRoot];

    if (voicingMode !== 'easy-shell' && !hasSlash) {
      // Jazz Two-Hand Open Shell in LH: Root + 7th (or Root + 5th for triads/6ths/add9s), strictly < 60
      const chordObj = (global.Theory && global.Theory.CHORD_BY_ID && global.Theory.CHORD_BY_ID[cid]) || null;
      const ivs = chordObj ? chordObj.intervals : [0, 4, 7];
      let shellIv = 7;
      if (ivs.includes(10)) shellIv = 10;
      else if (ivs.includes(11)) shellIv = 11;
      else if (cid === 'dim7') shellIv = 9;
      else if (ivs.includes(6)) shellIv = 6;
      else if (ivs.includes(8)) shellIv = 8;

      let shellNote = lhRoot + shellIv;
      if (shellNote > 59) shellNote -= 12;
      lhMidis = Array.from(new Set([lhRoot, shellNote])).sort((a, b) => a - b);
    }

    const map = voicingMode === 'easy-shell' ? RH_EASY_SHELL_INTERVALS : RH_JAZZ_SHELL_INTERVALS;
    const rel = map[cid] || (voicingMode === 'easy-shell' ? [4, 7] : [0, 4, 7]);
    const rhMidis = placeRhCompact(r, rel);

    return { lhMidis, rhMidis, bassPc: effBassPc };
  }

  // Built-in Exercise Library (beat positions are 0-indexed within the multi-bar loop)
  const EXERCISES = [
    {
      id: 'beg-whole',
      pack: 'Beginner',
      name: 'Whole Notes (Beat 1 Only · 4/4)',
      desc: 'Play once on beat 1 of each bar and let it ring for 4 full beats. Great for locking into the pulse.',
      beatsPerBar: 4,
      bars: 2,
      feel: 'straight',
      gapBars: [],
      any: [0, 4],
      lh:  [0, 4],
      rh:  [0, 4]
    },
    {
      id: 'beg-half',
      pack: 'Beginner',
      name: 'Half Notes (Beats 1 & 3 · 4/4)',
      desc: 'Play steady half notes on beats 1 and 3. Count "1 - 2 - 3 - 4" evenly between hits.',
      beatsPerBar: 4,
      bars: 2,
      feel: 'straight',
      gapBars: [],
      any: [0, 2, 4, 6],
      lh:  [0, 2, 4, 6],
      rh:  [0, 2, 4, 6]
    },
    {
      id: 'beg-quarter-rest',
      pack: 'Beginner',
      name: 'Quarter + Rest (4/4)',
      desc: 'Play beats 1, 2, 3 and rest cleanly on beat 4 in each bar.',
      beatsPerBar: 4,
      bars: 2,
      feel: 'straight',
      gapBars: [],
      any: [0, 1, 2, 4, 5, 6],
      lh:  [0, 2, 4, 6],
      rh:  [0, 1, 2, 4, 5, 6]
    },
    {
      id: 'found-quarters',
      pack: 'Foundations',
      name: 'Quarter-Note Pulse (4/4)',
      desc: 'Steady quarter notes on beats 1, 2, 3, 4. Lock right into the center of the click.',
      beatsPerBar: 4,
      bars: 2,
      feel: 'straight',
      gapBars: [],
      any: [0, 1, 2, 3, 4, 5, 6, 7],
      lh:  [0, 2, 4, 6],
      rh:  [0, 1, 2, 3, 4, 5, 6, 7]
    },
    {
      id: 'found-eighths',
      pack: 'Foundations',
      name: '8th-Note Subdivisions (4/4 · 2 Bars)',
      desc: 'Even straight 8th notes (1 & 2 & 3 & 4 &) across a calm 2-bar view. Try enabling 🔔 & Tick for offbeat guidance.',
      beatsPerBar: 4,
      bars: 2,
      feel: 'straight',
      gapBars: [],
      any: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5],
      lh:  [0, 1, 2, 3, 4, 5, 6, 7],
      rh:  [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5]
    },
    {
      id: 'found-rests',
      pack: 'Foundations',
      name: 'Rests & Clean Space (4/4)',
      desc: 'Leave clean silence on beat 3 (bar 1) and beat 1 (bar 2). Playing on a rest counts off-beat.',
      beatsPerBar: 4,
      bars: 2,
      feel: 'straight',
      gapBars: [],
      any: [0, 1, 3, 3.5, 5, 6, 7],
      lh:  [0, 3, 5, 7],
      rh:  [0, 1, 3.5, 5, 6]
    },
    {
      id: 'jazz-charleston',
      pack: 'Smooth Jazz',
      name: 'Charleston Comping (Swing)',
      desc: 'Classic jazz comping on beat 1 and the "&" of 2 with swing feel.',
      beatsPerBar: 4,
      bars: 2,
      feel: 'swing',
      gapBars: [],
      any: [0, 1.5, 4, 5.5],
      lh:  [0, 2, 4, 6],
      rh:  [0, 1.5, 4, 5.5]
    },
    {
      id: 'jazz-anticipation',
      pack: 'Smooth Jazz',
      name: 'Beat-1 Anticipation (& of 4)',
      desc: 'Push into bar 2 early on the "&" of beat 4, then hold across beat 1 — essential smooth jazz phrasing.',
      beatsPerBar: 4,
      bars: 2,
      feel: 'swing',
      gapBars: [],
      any: [0, 1.5, 3.5, 5.5, 7],
      lh:  [0, 2, 3.5, 6],
      rh:  [0, 1.5, 3.5, 5.5, 7]
    },
    {
      id: 'jazz-swing-comp',
      pack: 'Smooth Jazz',
      name: 'Two-Hand Swing Comping',
      desc: 'LH walks steady quarter notes while RH comps syncopated jazz hits on the upbeats.',
      beatsPerBar: 4,
      bars: 2,
      feel: 'swing',
      gapBars: [],
      any: [0, 1.5, 2.5, 4, 5.5, 7.5],
      lh:  [0, 1, 2, 3, 4, 5, 6, 7],
      rh:  [0.5, 2, 3.5, 5.5, 7]
    },
    {
      id: 'jazz-bossa',
      pack: 'Smooth Jazz',
      name: 'Bossa Nova Comping (Straight)',
      desc: 'Straight 8th-note Brazilian groove: LH bass pulse on 1, 2&, 3, 4& with RH bossa clave comping.',
      beatsPerBar: 4,
      bars: 2,
      feel: 'straight',
      gapBars: [],
      any: [0, 1.5, 3, 4.5, 6],
      lh:  [0, 1.5, 2, 3.5, 4, 5.5, 6, 7.5],
      rh:  [0, 1.5, 3, 4.5, 6]
    },
    {
      id: 'clock-gap',
      pack: 'Internal Clock',
      name: 'Gap-Click (2 Bars On, 1 Bar Silent)',
      desc: 'Metronome clicks for bars 1–2, then goes silent on bar 3 while you hold steady time.',
      beatsPerBar: 4,
      bars: 3,
      feel: 'straight',
      gapBars: [2],
      any: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
      lh:  [0, 2, 4, 6, 8, 10],
      rh:  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
    },
    {
      id: 'hi-beg-hold-move',
      pack: 'Hand Independence',
      level: 'beginner',
      handIndep: true,
      name: '🌱 Hold & Move (LH Whole · RH Quarters)',
      desc: 'Beginner Hand Independence: Left Hand holds beat 1 while Right Hand plays steady quarter notes.',
      beatsPerBar: 4,
      bars: 2,
      feel: 'straight',
      gapBars: [],
      any: [0, 1, 2, 3, 4, 5, 6, 7],
      lh:  [0, 4],
      rh:  [0, 1, 2, 3, 4, 5, 6, 7]
    },
    {
      id: 'hi-beg-hold-move-swap',
      pack: 'Hand Independence',
      level: 'beginner',
      handIndep: true,
      name: '🌱 Hold & Move Swap (LH Quarters · RH Whole)',
      desc: 'Beginner Hand Independence (Swapped): Right Hand holds beat 1 while Left Hand plays steady quarter notes.',
      beatsPerBar: 4,
      bars: 2,
      feel: 'straight',
      gapBars: [],
      any: [0, 1, 2, 3, 4, 5, 6, 7],
      lh:  [0, 1, 2, 3, 4, 5, 6, 7],
      rh:  [0, 4]
    },
    {
      id: 'hi-beg-2v1',
      pack: 'Hand Independence',
      level: 'beginner',
      handIndep: true,
      name: '🌱 2-Against-1 (LH Halves · RH Quarters)',
      desc: 'Beginner Hand Independence: Left Hand plays half notes (1 & 3) while Right Hand plays steady quarters (1–2–3–4).',
      beatsPerBar: 4,
      bars: 2,
      feel: 'straight',
      gapBars: [],
      any: [0, 1, 2, 3, 4, 5, 6, 7],
      lh:  [0, 2, 4, 6],
      rh:  [0, 1, 2, 3, 4, 5, 6, 7]
    },
    {
      id: 'hi-beg-2v1-swap',
      pack: 'Hand Independence',
      level: 'beginner',
      handIndep: true,
      name: '🌱 2-Against-1 Swap (LH Quarters · RH Halves)',
      desc: 'Beginner Hand Independence (Swapped): Left Hand plays steady quarters while Right Hand plays half notes on 1 & 3.',
      beatsPerBar: 4,
      bars: 2,
      feel: 'straight',
      gapBars: [],
      any: [0, 1, 2, 3, 4, 5, 6, 7],
      lh:  [0, 1, 2, 3, 4, 5, 6, 7],
      rh:  [0, 2, 4, 6]
    },
    {
      id: 'hi-beg-alternating',
      pack: 'Hand Independence',
      level: 'beginner',
      handIndep: true,
      name: '🌱 Alternating Hands (LH 1&3 · RH 2&4)',
      desc: 'Beginner Hand Independence: Left Hand plays beats 1 & 3 while Right Hand answers cleanly on beats 2 & 4.',
      beatsPerBar: 4,
      bars: 2,
      feel: 'straight',
      gapBars: [],
      any: [0, 1, 2, 3, 4, 5, 6, 7],
      lh:  [0, 2, 4, 6],
      rh:  [1, 3, 5, 7]
    },
    {
      id: 'hi-int-steady-sync',
      pack: 'Hand Independence',
      level: 'intermediate',
      handIndep: true,
      name: '🎹 Steady Bass + Syncopated RH (Straight)',
      desc: 'Intermediate Hand Independence: Left Hand locks steady quarter notes while Right Hand plays offbeat 8th-note syncopations.',
      beatsPerBar: 4,
      bars: 2,
      feel: 'straight',
      gapBars: [],
      any: [0, 0.5, 1, 2, 3, 3.5, 4, 4.5, 5, 6, 7, 7.5],
      lh:  [0, 1, 2, 3, 4, 5, 6, 7],
      rh:  [0.5, 2, 3.5, 4.5, 6, 7.5]
    },
    {
      id: 'hi-int-half-swing',
      pack: 'Hand Independence',
      level: 'intermediate',
      handIndep: true,
      name: '🎹 Half-Note Bass + Swing 8ths (Swing)',
      desc: 'Intermediate Hand Independence: Left Hand plays calm half notes on 1 & 3 against swung Right Hand jazz comping.',
      beatsPerBar: 4,
      bars: 2,
      feel: 'swing',
      gapBars: [],
      any: [0, 1.5, 2, 2.5, 4, 5.5, 6, 6.5],
      lh:  [0, 2, 4, 6],
      rh:  [0, 1.5, 2.5, 4, 5.5, 6.5]
    },
    {
      id: 'hi-int-role-swap',
      pack: 'Hand Independence',
      level: 'intermediate',
      handIndep: true,
      name: '🎹 Role Swap (Syncopated LH · Steady RH)',
      desc: 'Intermediate Hand Independence: Flip the roles — Left Hand plays syncopated bass while Right Hand keeps a steady quarter pulse.',
      beatsPerBar: 4,
      bars: 2,
      feel: 'straight',
      gapBars: [],
      any: [0, 1, 1.5, 2, 3, 4, 5, 5.5, 6, 7],
      lh:  [0, 1.5, 3, 4, 5.5, 7],
      rh:  [0, 1, 2, 3, 4, 5, 6, 7]
    },
    {
      id: 'hi-adv-2v3',
      pack: 'Hand Independence',
      level: 'advanced',
      handIndep: true,
      name: '🔥 2-Against-3 Polyrhythm (LH Halves · RH Triplets)',
      desc: 'Advanced Hand Independence: Left Hand plays 2 even half notes per bar while Right Hand plays 3 even half-note triplets.',
      beatsPerBar: 4,
      bars: 2,
      feel: 'straight',
      gapBars: [],
      any: [0, 1.333, 2, 2.667, 4, 5.333, 6, 6.667],
      lh:  [0, 2, 4, 6],
      rh:  [0, 1.333, 2.667, 4, 5.333, 6.667]
    },
    {
      id: 'hi-adv-2v3-swap',
      pack: 'Hand Independence',
      level: 'advanced',
      handIndep: true,
      name: '🔥 2-Against-3 Swap (LH Triplets · RH Halves)',
      desc: 'Advanced Hand Independence (Swapped): Left Hand plays 3 even triplets per bar against Right Hand half notes on 1 & 3.',
      beatsPerBar: 4,
      bars: 2,
      feel: 'straight',
      gapBars: [],
      any: [0, 1.333, 2, 2.667, 4, 5.333, 6, 6.667],
      lh:  [0, 1.333, 2.667, 4, 5.333, 6.667],
      rh:  [0, 2, 4, 6]
    },
    {
      id: 'hi-adv-walking-jazz',
      pack: 'Hand Independence',
      level: 'advanced',
      handIndep: true,
      name: '🔥 Walking Bass + Jazz Comping (Swing)',
      desc: 'Advanced Hand Independence: Left Hand walks steady quarter notes while Right Hand plays Charleston & & of 4 anticipations.',
      beatsPerBar: 4,
      bars: 2,
      feel: 'swing',
      gapBars: [],
      any: [0, 1, 1.5, 2, 3, 3.5, 4, 5, 5.5, 6, 7, 7.5],
      lh:  [0, 1, 2, 3, 4, 5, 6, 7],
      rh:  [0, 1.5, 3.5, 5.5, 7.5]
    },
    {
      id: 'hi-adv-bossa-split',
      pack: 'Hand Independence',
      level: 'advanced',
      handIndep: true,
      name: '🔥 Bossa Split (LH Ostinato · RH Clave)',
      desc: 'Advanced Hand Independence: Straight 8th-note Brazilian split — LH dotted-quarter/8th bass ostinato vs. RH syncopated comping.',
      beatsPerBar: 4,
      bars: 2,
      feel: 'straight',
      gapBars: [],
      any: [0, 1.5, 2, 3, 3.5, 4, 4.5, 5.5, 6, 7.5],
      lh:  [0, 1.5, 2, 3.5, 4, 5.5, 6, 7.5],
      rh:  [0, 1.5, 3, 4.5, 6, 7.5]
    }
  ];

  // Comping patterns for Song Play-Along, adapted to any meter (4/4, 3/4, 4/8, 6/8)
  function getSongBarPattern(patternId, bpb) {
    if (patternId === 'block') {
      return { lh: [0], rh: [0] };
    }
    if (patternId === 'pulse-sync') {
      if (bpb === 3) return { lh: [0], rh: [0, 1.5, 2] };
      if (bpb === 6) return { lh: [0, 3], rh: [0, 2, 3, 5] };
      return { lh: [0, 2], rh: [0, 1.5, 3] };
    }
    if (patternId === 'charleston') {
      if (bpb === 3) return { lh: [0, 2], rh: [0, 1.5] };
      if (bpb === 6) return { lh: [0, 3], rh: [0, 2, 4] };
      return { lh: [0, 2], rh: [0, 1.5] };
    }
    if (patternId === 'bossa') {
      if (bpb === 3) return { lh: [0, 1.5, 2], rh: [0, 1.5] };
      if (bpb === 6) return { lh: [0, 2, 3, 5], rh: [0, 1.5, 3, 4.5] };
      return { lh: [0, 1.5, 2, 3.5], rh: [0, 1.5, 3] };
    }
    return { lh: [0], rh: [0] };
  }

  function applyFeel(logicalBeat, feel) {
    if (feel !== 'swing') return logicalBeat;
    const whole = Math.floor(logicalBeat);
    const frac = logicalBeat - whole;
    if (Math.abs(frac - 0.5) < 0.02) {
      return whole + (2 / 3);
    }
    return logicalBeat;
  }

  function getGridOffsets(subdiv, feel) {
    if (subdiv === 'quarter') return [0];
    if (subdiv === 'eighth') return feel === 'swing' ? [0, 2 / 3] : [0, 0.5];
    if (subdiv === 'triplet') return [0, 1 / 3, 2 / 3];
    if (subdiv === 'sixteenth') return [0, 0.25, 0.5, 0.75];
    return [0];
  }

  function beatsForTimeSig(ts) {
    if (ts === '3/4') return 3;
    if (ts === '6/8') return 6;
    return 4; // 4/4 and 4/8 both have 4 pulses per bar
  }

  const RhythmModule = {
    mode: 'free',             // 'free' | 'exercise' | 'song'
    running: false,
    paused: false,
    countingIn: false,

    // User-configurable parameters
    bpm: 72,                  // 20..200
    timeSig: '4/4',           // '4/4' | '3/4' | '4/8' | '6/8'
    subdiv: 'eighth',         // 'quarter' | 'eighth' | 'triplet' | 'sixteenth'
    feel: 'straight',         // 'straight' | 'swing'
    clickSound: true,
    subClickSound: false,     // Optional softer 8th-note offbeat (&) click
    level: 'intermediate',    // 'beginner' | 'intermediate' | 'advanced'
    toleranceMs: 50,          // 15..200ms
    offsetMs: 0,              // -200..+200ms
    tapPadsOverride: null,    // null = auto (hide on MIDI), true = force ON, false = force OFF
    demoPlaying: false,
    demoTimers: [],
    _freeChordHeld: new Set(),
    _freeChordReleased: true,

    // Guided Exercise settings (Grand Staff anchors: LH = C3 [48], RH/Any = G4 [67])
    exerciseId: 'jazz-charleston',
    handMode: 'any',
    handIndepOnly: false,
    handSolo: 'both', // 'both' | 'lh' | 'rh'          // 'any' | 'split'
    exerciseGradeNotes: false, // false = Timing Only, true = Exact Notes (C3 / G4)

    // Song Play-Along settings (connected to 1. Songs)
    songDeckIdx: 0,
    songTimeSig: '4/4',       // '4/4' | '3/4' | '4/8' | '6/8'
    songPatternId: 'pulse-sync', // 'block' | 'pulse-sync' | 'charleston' | 'bossa'
    songVoicingMode: 'jazz-shell', // 'jazz-shell' | 'easy-shell' | 'full'
    songFeel: 'straight',     // 'straight' | 'swing'
    songGradeChords: true,    // true = Timing + Chords, false = Timing Only
    songLoopStart: 0,         // 0-indexed card start
    songLoopEnd: -1,          // -1 or card index end
    songShowKeyboard: false,
    songShowStaffLabels: true,
    songPiano: null,
    songBars: [],             // [{ barIdx, cardIdx, name, lhMidis, rhMidis, bassPc, preferFlat, isFirstBarOfChord }]
    songTargets: [],          // [{ id, hand, barIdx, logicalBeat, actualBeat, status, deltaMs, chordInfo, graceTimer }]
    songWrongHits: [],
    lastHighlightedSongBar: -1,

    // Clock / Playback state
    originTime: 0,
    countInStart: 0,
    countInBeats: 4,
    lastClickBeatIdx: -1,
    lastSubClickBeatIdx: -1,
    rafId: null,
    pausedBarIndex: 0,
    cycleIndex: 0,

    tapTimes: [],
    lastHitAt: { any: 0, lh: 0, rh: 0 },

    // Live gauge & history
    lastDeltaMs: null,
    lastGrade: null,          // 'ok' | 'warn' | 'err'
    lastCustomReadout: null,
    freeHistory: [],
    exerciseTargets: [],
    exerciseWrongHits: [],

    // Session Stats
    stats: {
      onBeat: 0,
      earlyLate: 0,
      offBeat: 0,
      missed: 0,
      streak: 0,
      bestStreak: 0,
      deltas: [],
      lhOnBeat: 0,
      lhTotal: 0,
      rhOnBeat: 0,
      rhTotal: 0
    },

    init() {
      if (global.AppState) {
        if (typeof global.AppState.rhythmBpm === 'number') {
          this.bpm = Math.max(20, Math.min(200, Math.round(global.AppState.rhythmBpm)));
        }
        if (typeof global.AppState.rhythmToleranceMs === 'number') {
          this.toleranceMs = Math.max(15, Math.min(200, Math.round(global.AppState.rhythmToleranceMs)));
        }
        if (typeof global.AppState.rhythmOffsetMs === 'number') {
          this.offsetMs = Math.max(-200, Math.min(200, Math.round(global.AppState.rhythmOffsetMs)));
        }
        if (global.AppState.rhythmLevel === 'beginner' || global.AppState.rhythmLevel === 'intermediate' || global.AppState.rhythmLevel === 'advanced') {
          this.level = global.AppState.rhythmLevel;
        }
        if (typeof global.AppState.rhythmSubClick === 'boolean') {
          this.subClickSound = global.AppState.rhythmSubClick;
        }
        if (typeof global.AppState.rhythmSongVoicing === 'string') {
          this.songVoicingMode = global.AppState.rhythmSongVoicing;
        }
        this.songDeckIdx = global.AppState.activeDeckIdx || 0;
      }

      const kbdHost = document.getElementById('rh-song-piano');
      if (kbdHost && global.PianoKeyboard) {
        this.songPiano = new global.PianoKeyboard(kbdHost, { lowOct: 1, highOct: 6 });
      }

      this.populateExercises();
      this.syncSongDecks(true);
      this.bindControls();
      if (global.MidiInput) {
        global.MidiInput.subscribe((evt) => this.handleMidiEvent(evt));
      }
      this.syncControlsUI();
      this.buildExerciseTargets();
      this.buildSongTimeline();
      this.renderBeatDots(-1);
      this.renderGauge();
      this.renderSongPreview(0);
      this.renderVisualStrip(0);
      this.updateStatsUI();
    },

    getActiveExercise() {
      return EXERCISES.find(e => e.id === this.exerciseId) || EXERCISES[0];
    },

    getActiveTimeSig() {
      if (this.mode === 'song') return this.songTimeSig;
      if (this.mode === 'exercise') return '4/4';
      return this.timeSig;
    },

    getBeatsPerBar() {
      if (this.mode === 'exercise') return this.getActiveExercise().beatsPerBar;
      if (this.mode === 'song') return beatsForTimeSig(this.songTimeSig);
      return beatsForTimeSig(this.timeSig);
    },

    getActiveFeel() {
      if (this.mode === 'exercise') return this.getActiveExercise().feel;
      if (this.mode === 'song') return this.songFeel;
      return this.feel;
    },

    getBeatMs() {
      return 60000 / Math.max(20, Math.min(200, this.bpm));
    },

    populateExercises() {
      const sel = document.getElementById('rh-exercise-select');
      if (!sel) return;
      sel.innerHTML = '';
      const packs = this.handIndepOnly
        ? ['Hand Independence']
        : ['Beginner', 'Foundations', 'Smooth Jazz', 'Internal Clock', 'Hand Independence'];
      packs.forEach(pack => {
        const list = EXERCISES.filter(e => e.pack === pack);
        if (!list.length) return;
        const grp = document.createElement('optgroup');
        grp.label = pack === 'Hand Independence' ? '👐 Hand Independence (All Levels)' : pack;
        list.forEach(ex => {
          const opt = document.createElement('option');
          opt.value = ex.id;
          opt.textContent = ex.name;
          grp.appendChild(opt);
        });
        sel.appendChild(grp);
      });
      if (Array.from(sel.options).some(o => o.value === this.exerciseId)) {
        sel.value = this.exerciseId;
      } else if (sel.options.length) {
        this.exerciseId = sel.options[0].value;
        sel.value = this.exerciseId;
      }
    },

    _getFirstHandIndepForLevel(lvl) {
      const match = EXERCISES.find(e => e.handIndep && e.level === lvl);
      return match ? match.id : 'hi-beg-hold-move';
    },

    toggleHandIndependenceMode(forceState) {
      const next = (typeof forceState === 'boolean') ? forceState : !this.handIndepOnly;
      this.handIndepOnly = next;
      if (next) {
        this.mode = 'exercise';
        this.handMode = 'split';
        const curEx = this.getActiveExercise();
        if (!curEx || !curEx.handIndep) {
          this.exerciseId = this._getFirstHandIndepForLevel(this.level);
        }
      }
      this.populateExercises();
      this.buildExerciseTargets();
      this.syncControlsUI();
      this.renderBeatDots(-1);
      this.renderVisualStrip(0);
      this.updateStatsUI();
      if (this.running) {
        this.paused = false;
        this._restartClockFromBar(0, true);
      }
      this.setBanner(
        next
          ? '👐 Guided Hand Independence ON — Two-Hand Split (C4) active. Use Both / LH Only / RH Only to isolate a hand.'
          : 'Guided Hand Independence filter OFF — all Rhythm Coach exercise packs available.',
        'ok'
      );
    },

    // Syncs Song Play-Along deck picker & loop card dropdowns with AppState.decks
    syncSongDecks(resetLoop) {
      const decks = (global.AppState && Array.isArray(global.AppState.decks)) ? global.AppState.decks : [];
      if (!decks.length) return;
      if (this.songDeckIdx >= decks.length || this.songDeckIdx < 0) {
        this.songDeckIdx = 0;
      }

      const sel = document.getElementById('rh-song-deck');
      if (sel) {
        sel.innerHTML = '';
        decks.forEach((d, i) => {
          const opt = document.createElement('option');
          opt.value = String(i);
          const icon = d.deckType === 'flashcard' ? '🃏' : '🎵';
          opt.textContent = `${icon} ${d.name} (${d.cards.length} chords)`;
          sel.appendChild(opt);
        });
        sel.value = String(this.songDeckIdx);
      }

      const deck = decks[this.songDeckIdx];
      const cards = (deck && Array.isArray(deck.cards)) ? deck.cards : [];
      if (resetLoop || this.songLoopEnd < 0 || this.songLoopEnd >= cards.length) {
        this.songLoopStart = 0;
        this.songLoopEnd = Math.max(0, cards.length - 1);
      }
      if (this.songLoopStart > this.songLoopEnd) {
        this.songLoopStart = this.songLoopEnd;
      }

      const startSel = document.getElementById('rh-song-loop-start');
      const endSel = document.getElementById('rh-song-loop-end');
      if (startSel && endSel) {
        startSel.innerHTML = '';
        endSel.innerHTML = '';
        cards.forEach((c, idx) => {
          const label = this._cardDisplay(c).name;
          const o1 = document.createElement('option');
          o1.value = String(idx);
          o1.textContent = `#${idx + 1} ${label}`;
          startSel.appendChild(o1);

          const o2 = document.createElement('option');
          o2.value = String(idx);
          o2.textContent = `#${idx + 1} ${label}`;
          endSel.appendChild(o2);
        });
        if (cards.length) {
          startSel.value = String(this.songLoopStart);
          endSel.value = String(this.songLoopEnd);
        }
      }

      this.buildSongTimeline();
      if (this.mode === 'song' && !this.running) {
        this.renderSongPreview(0);
        this.renderVisualStrip(0);
      }
    },

    _cardDisplay(c) {
      if (!c) return { name: '—', lhMidis: [], rhMidis: [], bassPc: null, preferFlat: false };
      const useSym = global.AppState ? global.AppState.useSymbols : false;
      const preferFlat = global.Theory ? global.Theory.FLAT_KEY_PCS.has(c.rootPc || 0) : false;
      const name = c.customLabel || (global.Theory ? global.Theory.formatChordName(c.rootPc, c.chordId, c.bassPc, useSym) : 'Chord');

      let lhMidis = [];
      let rhMidis = [];
      let bassPc = (c.bassPc !== null && c.bassPc !== undefined && c.bassPc !== c.rootPc) ? c.bassPc : (c.rootPc || 0);

      if (Array.isArray(c.customMidi) && c.customMidi.length) {
        const cb = Array.isArray(c.customBass) ? c.customBass : (typeof c.customBass === 'number' ? [c.customBass] : []);
        const bassSet = new Set(cb);
        lhMidis = c.customMidi.filter(m => bassSet.has(m) || m < 60);
        rhMidis = c.customMidi.filter(m => !bassSet.has(m) && m >= 60);
        if (!lhMidis.length) lhMidis = [Math.min(...c.customMidi)];
        if (!rhMidis.length) rhMidis = c.customMidi.slice();
        bassPc = ((Math.min(...lhMidis) % 12) + 12) % 12;
      } else {
        const v = buildPlayableSongVoicing(c.rootPc || 0, c.chordId || 'maj', c.bassPc, this.songVoicingMode);
        lhMidis = v.lhMidis;
        rhMidis = v.rhMidis;
        bassPc = v.bassPc;
      }

      return { name, lhMidis, rhMidis, bassPc, preferFlat };
    },

    buildSongTimeline() {
      this._clearSongGraceTimers();
      this.songBars = [];
      this.songTargets = [];
      this.songWrongHits = [];
      this.lastHighlightedSongBar = -1;

      const decks = (global.AppState && Array.isArray(global.AppState.decks)) ? global.AppState.decks : [];
      const deck = decks[this.songDeckIdx];
      if (!deck || !Array.isArray(deck.cards) || !deck.cards.length) return;

      const bpb = beatsForTimeSig(this.songTimeSig);
      const pat = getSongBarPattern(this.songPatternId, bpb);
      const startC = Math.max(0, Math.min(this.songLoopStart, deck.cards.length - 1));
      const endC = Math.max(startC, Math.min(this.songLoopEnd < 0 ? deck.cards.length - 1 : this.songLoopEnd, deck.cards.length - 1));

      let barCursor = 0;
      let idSeq = 1;

      for (let ci = startC; ci <= endC; ci++) {
        const c = deck.cards[ci];
        const disp = this._cardDisplay(c);
        // Convert card beats (2, 4, 6, 8) into bars cleanly (minimum 1 bar per card)
        const cardBeats = Number(c.beats) || 4;
        const barsForCard = Math.max(1, Math.round(cardBeats / bpb));

        for (let b = 0; b < barsForCard; b++) {
          const barInfo = {
            barIdx: barCursor,
            cardIdx: ci,
            name: disp.name,
            lhMidis: disp.lhMidis,
            rhMidis: disp.rhMidis,
            bassPc: disp.bassPc,
            preferFlat: disp.preferFlat,
            isFirstBarOfChord: (b === 0)
          };
          this.songBars.push(barInfo);

          pat.lh.forEach(lb => {
            const absLogical = barCursor * bpb + lb;
            this.songTargets.push({
              id: idSeq++,
              hand: 'lh',
              barIdx: barCursor,
              logicalBeat: absLogical,
              actualBeat: applyFeel(absLogical, this.songFeel),
              status: 'pending',
              deltaMs: null,
              chordInfo: barInfo,
              graceTimer: null,
              provisionalDeltaMs: null,
              provisionalTimingOk: false
            });
          });

          pat.rh.forEach(lb => {
            const absLogical = barCursor * bpb + lb;
            this.songTargets.push({
              id: idSeq++,
              hand: 'rh',
              barIdx: barCursor,
              logicalBeat: absLogical,
              actualBeat: applyFeel(absLogical, this.songFeel),
              status: 'pending',
              deltaMs: null,
              chordInfo: barInfo,
              graceTimer: null,
              provisionalDeltaMs: null,
              provisionalTimingOk: false
            });
          });

          barCursor++;
        }
      }
    },

    _clearSongGraceTimers() {
      if (!Array.isArray(this.songTargets)) return;
      this.songTargets.forEach(t => {
        if (t.graceTimer) {
          clearTimeout(t.graceTimer);
          t.graceTimer = null;
        }
      });
    },

    bindControls() {
      // Mode Switcher (3 modes)
      document.getElementById('rh-mode-free').addEventListener('click', () => this.setMode('free'));
      document.getElementById('rh-mode-exercise').addEventListener('click', () => this.setMode('exercise'));
      document.getElementById('rh-mode-song').addEventListener('click', () => this.setMode('song'));

      // Start / Stop & Pause / Resume
      document.getElementById('rh-start-stop').addEventListener('click', () => {
        if (this.running) this.stop();
        else this.start();
      });

      document.getElementById('rh-pause-resume').addEventListener('click', () => {
        if (!this.running) return;
        if (this.paused) this.resume();
        else this.pause();
      });

      document.getElementById('rh-reset-stats').addEventListener('click', () => this.resetStats());

      // BPM Controls (20..200)
      const setBpm = (val) => {
        const next = Math.max(20, Math.min(200, Math.round(Number(val) || 72)));
        this.bpm = next;
        if (global.AppState) {
          global.AppState.rhythmBpm = next;
          global.AppState.save();
        }
        this.syncControlsUI();
        if (this.running && !this.paused) {
          this._restartClockFromBar(0, this.mode !== 'free');
        }
      };

      document.getElementById('rh-bpm-m5').addEventListener('click', () => setBpm(this.bpm - 5));
      document.getElementById('rh-bpm-m1').addEventListener('click', () => setBpm(this.bpm - 1));
      document.getElementById('rh-bpm-p1').addEventListener('click', () => setBpm(this.bpm + 1));
      document.getElementById('rh-bpm-p5').addEventListener('click', () => setBpm(this.bpm + 5));
      document.getElementById('rh-bpm-slider').addEventListener('input', (e) => setBpm(e.target.value));
      document.getElementById('rh-bpm-num').addEventListener('change', (e) => setBpm(e.target.value));

      // Tap Tempo
      document.getElementById('rh-tap-tempo').addEventListener('click', () => {
        const now = performance.now();
        if (this.tapTimes.length && (now - this.tapTimes[this.tapTimes.length - 1]) > 3200) {
          this.tapTimes = [];
        }
        this.tapTimes.push(now);
        if (this.tapTimes.length > 5) this.tapTimes.shift();
        if (this.tapTimes.length >= 2) {
          let sum = 0;
          for (let i = 1; i < this.tapTimes.length; i++) sum += (this.tapTimes[i] - this.tapTimes[i - 1]);
          const avgMs = sum / (this.tapTimes.length - 1);
          if (avgMs > 250 && avgMs < 3100) {
            setBpm(Math.round(60000 / avgMs));
          }
        }
      });

      // Click Sound & Optional 8th-Note Offbeat Tick
      document.getElementById('rh-click-toggle').addEventListener('click', () => {
        this.clickSound = !this.clickSound;
        this.syncControlsUI();
      });

      const subTickBtn = document.getElementById('rh-subclick-toggle');
      if (subTickBtn) {
        subTickBtn.addEventListener('click', () => {
          this.subClickSound = !this.subClickSound;
          if (global.AppState) {
            global.AppState.rhythmSubClick = this.subClickSound;
            global.AppState.save();
          }
          this.syncControlsUI();
        });
      }

      // Free-Play Grid Controls
      document.getElementById('rh-timesig').addEventListener('change', (e) => {
        this.timeSig = e.target.value;
        this.freeHistory = [];
        this.renderBeatDots(-1);
        this.renderVisualStrip(0);
      });
      document.getElementById('rh-subdiv').addEventListener('change', (e) => {
        this.subdiv = e.target.value;
        this.renderVisualStrip(0);
      });
      document.getElementById('rh-feel').addEventListener('click', () => {
        this.feel = this.feel === 'swing' ? 'straight' : 'swing';
        this.syncControlsUI();
        this.renderVisualStrip(0);
      });

      // Guided Hand Independence Quick Toggle
      const hiToggleBtn = document.getElementById('rh-hi-toggle');
      if (hiToggleBtn) {
        hiToggleBtn.addEventListener('click', () => this.toggleHandIndependenceMode());
      }

      // Hand-Solo Isolator (Both / LH Only / RH Only)
      document.querySelectorAll('[data-rh-solo]').forEach(btn => {
        btn.addEventListener('click', () => {
          const val = btn.getAttribute('data-rh-solo');
          if (val !== 'both' && val !== 'lh' && val !== 'rh') return;
          this.handSolo = val;
          this.buildExerciseTargets();
          this.syncControlsUI();
          this.renderVisualStrip(0);
          const lbl = val === 'lh' ? '👈 Left Hand Only' : (val === 'rh' ? '👉 Right Hand Only' : '👐 Both Hands');
          this.setBanner(`Hand Isolator set to ${lbl}.`, 'ok');
        });
      });

      // Exercise Controls
      document.getElementById('rh-exercise-select').addEventListener('change', (e) => {
        this.exerciseId = e.target.value;
        const chosen = this.getActiveExercise();
        if (chosen && chosen.handIndep && this.handMode !== 'split') {
          this.handMode = 'split';
        }
        this.syncControlsUI();
        this.buildExerciseTargets();
        this.renderBeatDots(-1);
        this.renderVisualStrip(0);
        this.updateStatsUI();
        if (this.running) {
          this.paused = false;
          this._restartClockFromBar(0, true);
          this.syncControlsUI();
        }
      });
      document.getElementById('rh-hand-any').addEventListener('click', () => this.setHandMode('any'));
      document.getElementById('rh-hand-split').addEventListener('click', () => this.setHandMode('split'));
      const exGradeBtn = document.getElementById('rh-ex-grade-mode');
      if (exGradeBtn) {
        exGradeBtn.addEventListener('click', () => {
          this.exerciseGradeNotes = !this.exerciseGradeNotes;
          this.syncControlsUI();
        });
      }
      const exLabelsBtn = document.getElementById('rh-ex-staff-labels');
      if (exLabelsBtn) {
        exLabelsBtn.addEventListener('click', () => {
          this.songShowStaffLabels = !this.songShowStaffLabels;
          this.syncControlsUI();
          if (this.mode === 'exercise' || this.mode === 'song') {
            this.renderVisualStrip(0);
          }
        });
      }

      // Song Play-Along Controls
      const rebuildSong = (restartIfRunning) => {
        this.buildSongTimeline();
        this.syncControlsUI();
        this.renderBeatDots(-1);
        this.renderSongPreview(0);
        this.renderVisualStrip(0);
        if (restartIfRunning && this.running && this.mode === 'song') {
          this.paused = false;
          this._restartClockFromBar(0, true);
          this.syncControlsUI();
        }
      };

      document.getElementById('rh-song-deck').addEventListener('change', (e) => {
        this.songDeckIdx = Number(e.target.value) || 0;
        this.syncSongDecks(true);
        rebuildSong(true);
      });

      document.getElementById('rh-song-timesig').addEventListener('change', (e) => {
        this.songTimeSig = e.target.value;
        rebuildSong(true);
      });

      document.getElementById('rh-song-pattern').addEventListener('change', (e) => {
        this.songPatternId = e.target.value;
        if (this.songPatternId === 'charleston') this.songFeel = 'swing';
        else if (this.songPatternId === 'bossa' || this.songPatternId === 'block') this.songFeel = 'straight';
        rebuildSong(true);
      });

      const voicingSel = document.getElementById('rh-song-voicing');
      if (voicingSel) {
        voicingSel.addEventListener('change', (e) => {
          this.songVoicingMode = e.target.value || 'jazz-shell';
          if (global.AppState) {
            global.AppState.rhythmSongVoicing = this.songVoicingMode;
            global.AppState.save();
          }
          rebuildSong(true);
        });
      }

      document.getElementById('rh-song-feel').addEventListener('click', () => {
        this.songFeel = this.songFeel === 'swing' ? 'straight' : 'swing';
        rebuildSong(true);
      });

      document.getElementById('rh-song-grade-mode').addEventListener('click', () => {
        this.songGradeChords = !this.songGradeChords;
        this.syncControlsUI();
      });

      document.getElementById('rh-song-loop-start').addEventListener('change', (e) => {
        this.songLoopStart = Number(e.target.value) || 0;
        if (this.songLoopEnd < this.songLoopStart) {
          this.songLoopEnd = this.songLoopStart;
          document.getElementById('rh-song-loop-end').value = String(this.songLoopEnd);
        }
        rebuildSong(true);
      });

      document.getElementById('rh-song-loop-end').addEventListener('change', (e) => {
        this.songLoopEnd = Number(e.target.value) || 0;
        if (this.songLoopStart > this.songLoopEnd) {
          this.songLoopStart = this.songLoopEnd;
          document.getElementById('rh-song-loop-start').value = String(this.songLoopStart);
        }
        rebuildSong(true);
      });

      document.getElementById('rh-song-loop-all').addEventListener('click', () => {
        this.syncSongDecks(true);
        rebuildSong(true);
      });

      document.getElementById('rh-song-kbd-toggle').addEventListener('click', () => {
        this.songShowKeyboard = !this.songShowKeyboard;
        this.syncControlsUI();
        if (this.songShowKeyboard && this.songPiano) {
          this.lastHighlightedSongBar = -1;
          this.renderSongPreview(0);
          this.songPiano.centerOnMidi(60);
        }
      });

      const songLabelsBtn = document.getElementById('rh-song-staff-labels');
      if (songLabelsBtn) {
        songLabelsBtn.addEventListener('click', () => {
          this.songShowStaffLabels = !this.songShowStaffLabels;
          this.syncControlsUI();
          if (this.mode === 'song') {
            this.renderVisualStrip(0);
          }
        });
      }

      // Custom Timing Tolerance (Presets + Custom ms input 15..200)
      const setTolerance = (ms) => {
        const clamped = Math.max(15, Math.min(200, Math.round(Number(ms) || 35)));
        this.toleranceMs = clamped;
        if (global.AppState) {
          global.AppState.rhythmToleranceMs = clamped;
          global.AppState.save();
        }
        this.syncControlsUI();
        this.renderGauge();
      };
      document.querySelectorAll('[data-rh-tol]').forEach(btn => {
        btn.addEventListener('click', () => setTolerance(btn.getAttribute('data-rh-tol')));
      });
      document.getElementById('rh-tol-custom').addEventListener('change', (e) => setTolerance(e.target.value));
      document.getElementById('rh-tol-custom').addEventListener('input', (e) => {
        const v = Number(e.target.value);
        if (v >= 15 && v <= 200) setTolerance(v);
      });

      // Audio Offset Calibration (-200..+200ms) + Editable Numeric Input + Auto-Calibrate
      const setOffset = (ms) => {
        const clamped = Math.max(-200, Math.min(200, Math.round(Number(ms) || 0)));
        this.offsetMs = clamped;
        if (global.AppState) {
          global.AppState.rhythmOffsetMs = clamped;
          global.AppState.save();
        }
        this.syncControlsUI();
      };
      this.setOffset = setOffset;
      const offSlider = document.getElementById('rh-offset-slider');
      const offNum = document.getElementById('rh-offset-num');
      const offMinus = document.getElementById('rh-offset-minus');
      const offPlus = document.getElementById('rh-offset-plus');
      const offReset = document.getElementById('rh-offset-reset');
      const offAuto = document.getElementById('rh-offset-auto');
      if (offSlider) offSlider.addEventListener('input', (e) => setOffset(e.target.value));
      if (offNum) {
        offNum.addEventListener('change', (e) => setOffset(e.target.value));
        offNum.addEventListener('input', (e) => {
          const v = Number(e.target.value);
          if (!isNaN(v) && v >= -200 && v <= 200) setOffset(v);
        });
      }
      if (offMinus) offMinus.addEventListener('click', () => setOffset(this.offsetMs - 5));
      if (offPlus) offPlus.addEventListener('click', () => setOffset(this.offsetMs + 5));
      if (offReset) offReset.addEventListener('click', () => setOffset(0));
      if (offAuto) {
        offAuto.addEventListener('click', () => {
          if (!this.stats.deltas || !this.stats.deltas.length) {
            this.setBanner('Play at least 4–8 beats first so Tendency has an average to calibrate from.', 'warn');
            return;
          }
          const avg = Math.round(this.stats.deltas.reduce((a, b) => a + b, 0) / this.stats.deltas.length);
          const nextOff = Math.max(-200, Math.min(200, this.offsetMs + avg));
          this.stats.deltas = [];
          setOffset(nextOff);
          this.updateStatsUI();
          const sign = nextOff > 0 ? '+' : '';
          this.setBanner(`⚡ Auto-Calibrated Audio Offset to ${sign}${nextOff}ms (applied ${avg >= 0 ? '+' : ''}${avg}ms tendency).`, 'ok');
        });
      }

      document.querySelectorAll('[data-rh-level]').forEach(btn => {
        btn.addEventListener('click', () => this.applyLevel(btn.getAttribute('data-rh-level')));
      });

      const demoBtn = document.getElementById('rh-hear-demo');
      if (demoBtn) {
        demoBtn.addEventListener('click', () => {
          if (this.demoPlaying) this.stopDemo();
          else this.startDemo();
        });
      }

      const padsToggleBtn = document.getElementById('rh-tap-pads-toggle');
      if (padsToggleBtn) {
        padsToggleBtn.addEventListener('click', () => {
          const currentlyVisible = this._shouldShowTapPads();
          this.tapPadsOverride = !currentlyVisible;
          this.syncControlsUI();
        });
      }

      // On-Screen Touch Pads
      const bindPad = (id, hand) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          el.classList.add('pad-pressed');
          setTimeout(() => el.classList.remove('pad-pressed'), 120);
          global.PianoAudio.unlock();
          this.registerHit(performance.now(), hand, 'pad', null, null);
        });
      };
      bindPad('rh-pad-any', 'any');
      bindPad('rh-pad-lh', 'lh');
      bindPad('rh-pad-rh', 'rh');

      // Desktop keyboard shortcuts (Space = Any, F = LH, J = RH)
      document.addEventListener('keydown', (e) => {
        if (e.repeat) return;
        if (!global.MidiInput || !global.MidiInput.isTabActive('tab-rhythm')) return;
        const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
        if (tag === 'input' || tag === 'select' || tag === 'textarea') return;
        if (e.code === 'Space') {
          e.preventDefault();
          this.registerHit(performance.now(), 'any', 'key', null, null);
        } else if (e.key === 'f' || e.key === 'F') {
          this.registerHit(performance.now(), 'lh', 'key', null, null);
        } else if (e.key === 'j' || e.key === 'J') {
          this.registerHit(performance.now(), 'rh', 'key', null, null);
        }
      });


    },

    setMode(nextMode) {
      const m = (nextMode === 'exercise' || nextMode === 'song') ? nextMode : 'free';
      if (this.mode === m) return;
      this.stop();
      this.mode = m;
      this.lastDeltaMs = null;
      this.lastGrade = null;
      this.lastCustomReadout = null;
      if (m === 'song') {
        this.syncSongDecks(false);
        this.buildSongTimeline();
      } else if (m === 'exercise') {
        this.buildExerciseTargets();
      }
      this.syncControlsUI();
      this.renderBeatDots(-1);
      this.renderGauge();
      this.renderSongPreview(0);
      this.renderVisualStrip(0);
    },

    setHandMode(nextHand) {
      this.handMode = nextHand === 'split' ? 'split' : 'any';
      this.buildExerciseTargets();
      this.syncControlsUI();
      this.renderVisualStrip(0);
      if (this.running && !this.paused) {
        this._restartClockFromBar(0, true);
      }
    },

    applyLevel(lvl) {
      const next = (lvl === 'beginner' || lvl === 'advanced') ? lvl : 'intermediate';
      this.level = next;
      const activeEx = this.getActiveExercise();
      const inHandIndep = this.handIndepOnly || (this.mode === 'exercise' && activeEx && activeEx.handIndep);
      if (next === 'beginner') {
        this.toleranceMs = 80;
        this.bpm = 72;
        this.handMode = inHandIndep ? 'split' : 'any';
        this.exerciseGradeNotes = false;
        this.songGradeChords = false;
        this.songVoicingMode = 'easy-shell';
        this.songPattern = 'block';
        if (inHandIndep) {
          this.exerciseId = this._getFirstHandIndepForLevel('beginner');
        } else {
          const begIds = ['beg-whole', 'beg-half', 'found-quarters', 'beg-quarter-rest'];
          if (!begIds.includes(this.exerciseId)) {
            this.exerciseId = 'beg-whole';
          }
        }
        const exSel = document.getElementById('rh-exercise-select');
        if (exSel) exSel.value = this.exerciseId;
        const patSel = document.getElementById('rh-song-pattern');
        if (patSel) patSel.value = 'block';
      } else if (next === 'intermediate') {
        this.toleranceMs = 50;
        this.bpm = 76;
        this.songVoicingMode = 'jazz-shell';
        if (inHandIndep) {
          this.handMode = 'split';
          this.exerciseId = this._getFirstHandIndepForLevel('intermediate');
          const exSel = document.getElementById('rh-exercise-select');
          if (exSel) exSel.value = this.exerciseId;
        }
      } else if (next === 'advanced') {
        this.toleranceMs = 30;
        this.bpm = 84;
        this.songVoicingMode = 'jazz-shell';
        if (inHandIndep) {
          this.handMode = 'split';
          this.exerciseId = this._getFirstHandIndepForLevel('advanced');
          const exSel = document.getElementById('rh-exercise-select');
          if (exSel) exSel.value = this.exerciseId;
        }
      }
      if (global.AppState) {
        global.AppState.rhythmLevel = this.level;
        global.AppState.rhythmToleranceMs = this.toleranceMs;
        global.AppState.rhythmBpm = this.bpm;
        global.AppState.rhythmSongVoicing = this.songVoicingMode;
        global.AppState.save();
      }
      if (this.mode === 'exercise') this.buildExerciseTargets();
      if (this.mode === 'song') this.buildSongTimeline();
      this.syncControlsUI();
      this.renderGauge();
      this.renderVisualStrip(0);
      const label = next === 'beginner' ? '🌱 Beginner (±80ms · 72 BPM)' : (next === 'advanced' ? '🔥 Advanced (±30ms · 84 BPM)' : '🎹 Intermediate (±50ms · 76 BPM)');
      this.setBanner(`Level set to ${label}.`, 'ok');
    },

    _shouldShowTapPads() {
      if (typeof this.tapPadsOverride === 'boolean') return this.tapPadsOverride;
      const midiConn = Boolean(global.MidiInput && global.MidiInput.isConnected());
      return !midiConn;
    },

    stopDemo() {
      this.demoPlaying = false;
      (this.demoTimers || []).forEach(id => clearTimeout(id));
      this.demoTimers = [];
      const btn = document.getElementById('rh-hear-demo');
      if (btn) {
        btn.textContent = '🔊 Hear Demo';
        btn.classList.remove('btn-danger');
      }
    },

    startDemo() {
      if (this.running) this.stop();
      this.stopDemo();
      global.PianoAudio.unlock();
      this.demoPlaying = true;
      const btn = document.getElementById('rh-hear-demo');
      if (btn) {
        btn.textContent = '■ Stop Demo';
        btn.classList.add('btn-danger');
      }
      const beatMs = (60 / Math.max(20, this.bpm)) * 1000;
      const bpb = this.getBeatsPerBar();
      const schedule = (ms, fn) => {
        const id = setTimeout(() => { if (this.demoPlaying) fn(); }, Math.max(0, Math.round(ms)));
        this.demoTimers.push(id);
      };
      if (this.mode === 'exercise') {
        const ex = this.getActiveExercise();
        const totalBeats = ex.bars * ex.beatsPerBar;
        for (let i = 0; i < ex.beatsPerBar; i++) {
          schedule(i * beatMs, () => {
            if (global.PianoAudio.playClick) global.PianoAudio.playClick(i === 0 ? 'accent' : 'beat');
            this.renderBeatDots(i);
          });
        }
        const offsetMs = ex.beatsPerBar * beatMs;
        for (let b = 0; b < totalBeats; b++) {
          schedule(offsetMs + b * beatMs, () => {
            if (global.PianoAudio.playClick) global.PianoAudio.playClick((b % ex.beatsPerBar) === 0 ? 'accent' : 'beat');
            this.renderBeatDots(b % ex.beatsPerBar);
          });
        }
        if (this.handMode === 'split') {
          if (this.handSolo !== 'rh') {
            ex.lh.forEach(lb => schedule(offsetMs + applyFeel(lb, ex.feel) * beatMs, () => global.PianoAudio.playNotes([48], { duration: 0.35 })));
          }
          if (this.handSolo !== 'lh') {
            ex.rh.forEach(lb => schedule(offsetMs + applyFeel(lb, ex.feel) * beatMs, () => global.PianoAudio.playNotes([67], { duration: 0.32 })));
          }
        } else {
          ex.any.forEach(lb => schedule(offsetMs + applyFeel(lb, ex.feel) * beatMs, () => global.PianoAudio.playNotes([67], { duration: 0.35 })));
        }
        schedule(offsetMs + totalBeats * beatMs + 180, () => { this.stopDemo(); this.renderBeatDots(-1); });
        this.setBanner(`🔊 Playing demo of "${ex.name}" at ${this.bpm} BPM...`, '');
      } else if (this.mode === 'song') {
        const barsToPlay = Math.min(2, this.songBars.length || 0);
        if (!barsToPlay) {
          this.stopDemo();
          this.setBanner('Add chords to a song first to hear a Song Play-Along demo.', 'warn');
          return;
        }
        const totalBeats = barsToPlay * bpb;
        for (let b = 0; b < totalBeats; b++) {
          schedule(b * beatMs, () => {
            if (global.PianoAudio.playClick) global.PianoAudio.playClick((b % bpb) === 0 ? 'accent' : 'beat');
            this.renderBeatDots(b % bpb);
          });
        }
        for (let barIdx = 0; barIdx < barsToPlay; barIdx++) {
          const bar = this.songBars[barIdx];
          if (!bar) continue;
          const allNotes = [...(bar.lhMidis || []), ...(bar.rhMidis || [])];
          schedule(barIdx * bpb * beatMs, () => {
            this.renderSongPreview(barIdx * bpb);
            global.PianoAudio.playNotes(allNotes, { duration: (bpb * beatMs / 1000) * 0.9, style: 'block' });
          });
        }
        schedule(totalBeats * beatMs + 220, () => { this.stopDemo(); this.renderBeatDots(-1); });
        this.setBanner(`🔊 Playing 2-bar Song Play-Along demo at ${this.bpm} BPM...`, '');
      } else {
        const totalBeats = bpb * 2;
        const offsets = getGridOffsets(this.subdiv, this.feel);
        for (let b = 0; b < totalBeats; b++) {
          schedule(b * beatMs, () => {
            if (global.PianoAudio.playClick) global.PianoAudio.playClick((b % bpb) === 0 ? 'accent' : 'beat');
            this.renderBeatDots(b % bpb);
          });
          offsets.forEach((off, idx) => {
            if (idx === 0) return;
            schedule((b + off) * beatMs, () => { if (global.PianoAudio.playClick) global.PianoAudio.playClick('sub'); });
          });
        }
        schedule(totalBeats * beatMs + 150, () => { this.stopDemo(); this.renderBeatDots(-1); });
        this.setBanner(`🔊 Playing 2-bar ${this.subdiv} groove demo at ${this.bpm} BPM...`, '');
      }
    },

    syncControlsUI() {
      const isFree = this.mode === 'free';
      const isEx = this.mode === 'exercise';
      const isSong = this.mode === 'song';

      document.getElementById('rh-mode-free').classList.toggle('active-pill', isFree);
      document.getElementById('rh-mode-exercise').classList.toggle('active-pill', isEx);
      document.getElementById('rh-mode-song').classList.toggle('active-pill', isSong);

      document.getElementById('rh-free-controls').style.display = isFree ? 'flex' : 'none';
      document.getElementById('rh-exercise-controls').style.display = isEx ? 'flex' : 'none';
      document.getElementById('rh-song-controls').style.display = isSong ? 'block' : 'none';
      document.getElementById('rh-song-preview').style.display = isSong ? 'grid' : 'none';
      document.getElementById('rh-song-piano-wrap').style.display = (isSong && this.songShowKeyboard) ? 'block' : 'none';

      // 3-Level Preset Pills
      document.querySelectorAll('[data-rh-level]').forEach(btn => {
        btn.classList.toggle('active-pill', btn.getAttribute('data-rh-level') === this.level);
      });

      // Free-Play Live Chord Readout visibility
      const freeChordEl = document.getElementById('rh-free-chord-readout');
      if (freeChordEl) freeChordEl.style.display = isFree ? 'flex' : 'none';

      // Tap Pads visibility (Auto-Hide when MIDI connected, overrideable via manual toggle)
      const showPads = this._shouldShowTapPads();
      const showSplitPads = (isEx && this.handMode === 'split') || isSong;
      const padAny = document.getElementById('rh-pad-any');
      const padSplit = document.getElementById('rh-pad-split-wrap');
      if (padAny) padAny.style.display = (showPads && !showSplitPads) ? 'flex' : 'none';
      if (padSplit) padSplit.style.display = (showPads && showSplitPads) ? 'grid' : 'none';
      const padsToggleBtn = document.getElementById('rh-tap-pads-toggle');
      if (padsToggleBtn) {
        padsToggleBtn.classList.toggle('active-pill', showPads);
        padsToggleBtn.textContent = showPads ? '👆 Tap Pads: ON' : '👆 Tap Pads: OFF';
      }

      // BPM UI
      document.getElementById('rh-bpm-slider').value = String(this.bpm);
      document.getElementById('rh-bpm-num').value = String(this.bpm);

      // Feel, Click & 8th Subdivision Tick UI
      const feelBtn = document.getElementById('rh-feel');
      if (feelBtn) {
        feelBtn.classList.toggle('active-pill', this.feel === 'swing');
        feelBtn.textContent = this.feel === 'swing' ? 'Feel: Swing (Jazz)' : 'Feel: Straight';
      }
      const clickBtn = document.getElementById('rh-click-toggle');
      if (clickBtn) {
        clickBtn.classList.toggle('active-pill', !this.clickSound);
        clickBtn.textContent = this.clickSound ? '🔊 Click: ON' : '🔇 Click: Silent (Visual)';
      }
      const subBtn = document.getElementById('rh-subclick-toggle');
      if (subBtn) {
        subBtn.classList.toggle('active-pill', this.subClickSound);
        subBtn.textContent = this.subClickSound ? '🔔 & Tick: ON' : '🔔 & Tick: OFF';
      }

      // Guided Hand Independence Quick Toggle & Hand-Solo Isolator
      const hiBtn = document.getElementById('rh-hi-toggle');
      if (hiBtn) {
        hiBtn.classList.toggle('active-pill', this.handIndepOnly);
        hiBtn.textContent = this.handIndepOnly ? '👐 Hand Independence: ON' : '👐 Hand Independence';
      }
      const soloWrap = document.getElementById('rh-hand-solo-wrap');
      if (soloWrap) {
        soloWrap.style.display = (isEx && this.handMode === 'split') ? 'inline-flex' : 'none';
      }
      document.querySelectorAll('[data-rh-solo]').forEach(btn => {
        btn.classList.toggle('active-pill', btn.getAttribute('data-rh-solo') === this.handSolo);
      });

      // Per-Hand Accuracy Badges visibility
      const showHandBadges = (isEx && this.handMode === 'split') || isSong;
      const lhBadge = document.getElementById('rh-stat-lh-wrap');
      const rhBadge = document.getElementById('rh-stat-rh-wrap');
      if (lhBadge) lhBadge.style.display = showHandBadges ? 'inline-flex' : 'none';
      if (rhBadge) rhBadge.style.display = showHandBadges ? 'inline-flex' : 'none';

      // Exercise Hand Mode & Description
      document.getElementById('rh-hand-any').classList.toggle('active-pill', this.handMode === 'any');
      document.getElementById('rh-hand-split').classList.toggle('active-pill', this.handMode === 'split');
      const exGradeBtn = document.getElementById('rh-ex-grade-mode');
      if (exGradeBtn) {
        exGradeBtn.classList.toggle('active-pill', this.exerciseGradeNotes);
        exGradeBtn.textContent = this.exerciseGradeNotes
          ? (this.handMode === 'split' ? '🎹 Grade: Exact Notes (C3 / G4)' : '🎹 Grade: Exact Note (G4)')
          : '⏱ Grade: Timing Only';
      }
      const exLabelsBtn = document.getElementById('rh-ex-staff-labels');
      if (exLabelsBtn) {
        exLabelsBtn.classList.toggle('active-pill', this.songShowStaffLabels);
        exLabelsBtn.textContent = this.songShowStaffLabels ? 'Staff Labels: ON' : 'Staff Labels: OFF';
      }
      const descEl = document.getElementById('rh-exercise-desc');
      if (descEl) {
        if (isEx) {
          const ex = this.getActiveExercise();
          descEl.style.display = '';
          descEl.textContent = `${ex.desc} (${ex.feel === 'swing' ? 'Swing feel' : 'Straight feel'} · ${ex.bars} bars)`;
        } else {
          descEl.style.display = 'none';
        }
      }

      // Song Play-Along controls sync
      const voicingSel = document.getElementById('rh-song-voicing');
      if (voicingSel) voicingSel.value = this.songVoicingMode;

      const songFeelBtn = document.getElementById('rh-song-feel');
      if (songFeelBtn) {
        songFeelBtn.classList.toggle('active-pill', this.songFeel === 'swing');
        songFeelBtn.textContent = this.songFeel === 'swing' ? 'Feel: Swing' : 'Feel: Straight';
      }
      const songGradeBtn = document.getElementById('rh-song-grade-mode');
      if (songGradeBtn) {
        songGradeBtn.classList.toggle('active-pill', this.songGradeChords);
        songGradeBtn.textContent = this.songGradeChords ? '🎹 Grade: Timing + Chords' : '⏱ Grade: Timing Only';
      }
      const songKbdBtn = document.getElementById('rh-song-kbd-toggle');
      if (songKbdBtn) {
        songKbdBtn.classList.toggle('active-pill', this.songShowKeyboard);
        songKbdBtn.textContent = this.songShowKeyboard ? '🎹 Key Guide: ON' : '🎹 Key Guide: OFF';
      }
      const songLabelsBtn = document.getElementById('rh-song-staff-labels');
      if (songLabelsBtn) {
        songLabelsBtn.classList.toggle('active-pill', this.songShowStaffLabels);
        songLabelsBtn.textContent = this.songShowStaffLabels ? 'Staff Labels: ON' : 'Staff Labels: OFF';
      }

      // Tolerance Presets & Custom Input
      document.getElementById('rh-tol-custom').value = String(this.toleranceMs);
      document.querySelectorAll('[data-rh-tol]').forEach(btn => {
        const v = Number(btn.getAttribute('data-rh-tol'));
        btn.classList.toggle('active-pill', v === this.toleranceMs);
      });

      // Audio Offset UI (-200..+200ms)
      const offSlider = document.getElementById('rh-offset-slider');
      const offNum = document.getElementById('rh-offset-num');
      if (offSlider) offSlider.value = String(this.offsetMs);
      if (offNum && document.activeElement !== offNum) offNum.value = String(this.offsetMs);

      // Start / Stop & Pause / Resume Buttons
      const startBtn = document.getElementById('rh-start-stop');
      const pauseBtn = document.getElementById('rh-pause-resume');
      if (this.running) {
        startBtn.textContent = '■ Stop';
        startBtn.classList.remove('btn-green');
        startBtn.classList.add('btn-danger');
        pauseBtn.style.display = '';
        if (this.paused) {
          pauseBtn.textContent = '▶ Resume (Count-In)';
          pauseBtn.classList.remove('btn-amber');
          pauseBtn.classList.add('btn-green');
        } else {
          pauseBtn.textContent = '⏸ Pause';
          pauseBtn.classList.add('btn-amber');
          pauseBtn.classList.remove('btn-green');
        }
      } else {
        startBtn.textContent = isSong ? '▶ Play Song Drill' : (isEx ? '▶ Start Exercise' : '▶ Start Metronome');
        startBtn.classList.remove('btn-danger');
        startBtn.classList.add('btn-green');
        pauseBtn.style.display = 'none';
      }


    },

    buildExerciseTargets() {
      const ex = this.getActiveExercise();
      const targets = [];
      let idSeq = 1;
      if (this.handMode === 'split') {
        if (this.handSolo !== 'rh') {
          ex.lh.forEach(lb => {
            targets.push({ id: idSeq++, hand: 'lh', logicalBeat: lb, actualBeat: applyFeel(lb, ex.feel), status: 'pending', deltaMs: null });
          });
        }
        if (this.handSolo !== 'lh') {
          ex.rh.forEach(lb => {
            targets.push({ id: idSeq++, hand: 'rh', logicalBeat: lb, actualBeat: applyFeel(lb, ex.feel), status: 'pending', deltaMs: null });
          });
        }
      } else {
        ex.any.forEach(lb => {
          targets.push({ id: idSeq++, hand: 'any', logicalBeat: lb, actualBeat: applyFeel(lb, ex.feel), status: 'pending', deltaMs: null });
        });
      }
      this.exerciseTargets = targets;
      this.exerciseWrongHits = [];
    },

    _resetTargetsFromBar(barIndex) {
      const bpb = this.getBeatsPerBar();
      const minBeat = barIndex * bpb;
      const list = this.mode === 'song' ? this.songTargets : this.exerciseTargets;
      list.forEach(t => {
        if (t.logicalBeat >= minBeat - 0.001) {
          if (t.graceTimer) { clearTimeout(t.graceTimer); t.graceTimer = null; }
          t.status = 'pending';
          t.deltaMs = null;
          t.provisionalDeltaMs = null;
          t.provisionalTimingOk = false;
        }
      });
      if (this.mode === 'song') {
        this.songWrongHits = this.songWrongHits.filter(w => w.actualBeat < minBeat);
      } else {
        this.exerciseWrongHits = this.exerciseWrongHits.filter(w => w.actualBeat < minBeat);
      }
    },

    _restartClockFromBar(startBarIdx, withCountIn) {
      if (this.rafId) cancelAnimationFrame(this.rafId);
      const bpb = this.getBeatsPerBar();
      const beatMs = this.getBeatMs();
      const now = performance.now();

      this.cycleIndex = 0;
      this.lastClickBeatIdx = -1;
      this.lastSubClickBeatIdx = -1;

      if (withCountIn) {
        this.countingIn = true;
        this.countInBeats = bpb;
        this.countInStart = now;
        this.originTime = now + (bpb * beatMs) - (startBarIdx * bpb * beatMs);
        this.setBanner(`Count-in (${bpb} beats) — get ready on Bar ${startBarIdx + 1}...`, 'warn');
      } else {
        this.countingIn = false;
        this.originTime = now - (startBarIdx * bpb * beatMs);
        this.setBanner('Listening — play along with the beat on your MIDI keyboard or tap pad!', '');
      }

      this._loop();
    },

    start() {
      global.PianoAudio.unlock();
      if (this.mode === 'song') {
        this.buildSongTimeline();
        if (!this.songBars.length) {
          this.setBanner('This deck has no chords yet — add chords in 1. Songs first.', 'warn');
          return;
        }
      } else if (this.mode === 'exercise') {
        this.buildExerciseTargets();
      }
      this.running = true;
      this.paused = false;
      this.pausedBarIndex = 0;
      this.freeHistory = [];
      this.lastDeltaMs = null;
      this.lastGrade = null;
      this.lastCustomReadout = null;
      this.syncControlsUI();
      this._restartClockFromBar(0, this.mode !== 'free');
    },

    pause() {
      if (!this.running || this.paused) return;
      this.paused = true;
      if (this.rafId) cancelAnimationFrame(this.rafId);
      this.rafId = null;
      this._clearSongGraceTimers();

      const bpb = this.getBeatsPerBar();
      if (!this.countingIn) {
        const elapsedBeats = Math.max(0, (performance.now() - this.originTime) / this.getBeatMs());
        if (this.mode === 'exercise') {
          const ex = this.getActiveExercise();
          const totalBeats = ex.bars * bpb;
          this.pausedBarIndex = Math.floor((elapsedBeats % totalBeats) / bpb);
        } else if (this.mode === 'song' && this.songBars.length) {
          const totalBeats = this.songBars.length * bpb;
          this.pausedBarIndex = Math.floor((elapsedBeats % totalBeats) / bpb);
        } else {
          this.pausedBarIndex = 0;
        }
      }

      this.syncControlsUI();
      this.setBanner(
        this.mode === 'free'
          ? '⏸ Paused — tap ▶ Resume when ready.'
          : `⏸ Paused at Bar ${this.pausedBarIndex + 1} (no penalty) — rest and tap ▶ Resume when ready.`,
        'warn'
      );
    },

    resume() {
      if (!this.running || !this.paused) return;
      global.PianoAudio.unlock();
      this.paused = false;
      if (this.mode !== 'free') {
        this._resetTargetsFromBar(this.pausedBarIndex);
      }
      this.syncControlsUI();
      this._restartClockFromBar(this.mode !== 'free' ? this.pausedBarIndex : 0, this.mode !== 'free');
    },

    stop() {
      this.stopDemo();
      this.running = false;
      this.paused = false;
      this.countingIn = false;
      if (this.rafId) cancelAnimationFrame(this.rafId);
      this.rafId = null;
      this._clearSongGraceTimers();
      this.syncControlsUI();
      this.renderBeatDots(-1);
      if (this.mode === 'song') {
        this.setBanner('Stopped. Pick a Song, Meter & Comping Pattern, then tap ▶ Play Song Drill.', '');
      } else if (this.mode === 'exercise') {
        this.setBanner('Stopped. Choose an exercise and tap ▶ Start Exercise.', '');
      } else {
        this.setBanner('Stopped. Set your BPM and tap ▶ Start Metronome.', '');
      }
    },

    resetStats() {
      this.stats = { onBeat: 0, earlyLate: 0, offBeat: 0, missed: 0, streak: 0, bestStreak: 0, deltas: [], lhOnBeat: 0, lhTotal: 0, rhOnBeat: 0, rhTotal: 0 };
      this.freeHistory = [];
      this.lastDeltaMs = null;
      this.lastGrade = null;
      this.lastCustomReadout = null;
      this.updateStatsUI();
      this.renderGauge();
      this.renderVisualStrip(0);
    },

    setBanner(msg, cls) {
      const el = document.getElementById('rh-feedback');
      if (!el) return;
      el.textContent = msg;
      el.className = 'feedback-banner' + (cls ? ' ' + cls : '');
    },

    _fireMainClick(beatInBar, ts) {
      if (!this.clickSound) return;
      if (beatInBar === 0) global.PianoAudio.playClick('accent');
      else if (ts === '6/8' && beatInBar === 3) global.PianoAudio.playClick('secondary');
      else global.PianoAudio.playClick(false);
    },

    _maybeFireSubClick(elapsedBeats, isGapBar) {
      if (!this.clickSound || !this.subClickSound || isGapBar) return;
      const feel = this.getActiveFeel();
      const subOffset = feel === 'swing' ? (2 / 3) : 0.5;
      const beatIdx = Math.floor(elapsedBeats);
      const frac = elapsedBeats - beatIdx;
      if (frac >= subOffset && beatIdx !== this.lastSubClickBeatIdx) {
        this.lastSubClickBeatIdx = beatIdx;
        global.PianoAudio.playClick('sub');
      }
    },

    _loop() {
      if (!this.running || this.paused) return;
      const now = performance.now();
      const beatMs = this.getBeatMs();
      const bpb = this.getBeatsPerBar();
      const ts = this.getActiveTimeSig();

      // 1-bar count-in
      if (this.countingIn) {
        const ciElapsed = (now - this.countInStart) / beatMs;
        const ciBeat = Math.floor(ciElapsed);
        if (ciBeat >= this.countInBeats) {
          this.countingIn = false;
          this.lastClickBeatIdx = -1;
          this.lastSubClickBeatIdx = -1;
          this.setBanner(this.mode === 'song' ? 'Go! Play the chords with the moving playhead.' : 'Go! Follow the moving playhead.', 'ok');
        } else {
          if (ciBeat !== this.lastClickBeatIdx) {
            this.lastClickBeatIdx = ciBeat;
            this._fireMainClick(ciBeat, ts);
            this.renderBeatDots(ciBeat, true, false);
            this.setBanner(`Count-in: ${ciBeat + 1} of ${this.countInBeats}...`, 'warn');
          }
          this._maybeFireSubClick(ciElapsed, false);
          if (this.mode === 'song') this.renderSongPreview(this.pausedBarIndex * bpb);
          this.renderVisualStrip(this.pausedBarIndex * bpb);
          this.rafId = requestAnimationFrame(() => this._loop());
          return;
        }
      }

      const elapsedBeats = Math.max(0, (now - this.originTime) / beatMs);

      if (this.mode === 'free') {
        const totalBeatIdx = Math.floor(elapsedBeats);
        const beatInBar = totalBeatIdx % bpb;
        if (totalBeatIdx !== this.lastClickBeatIdx) {
          this.lastClickBeatIdx = totalBeatIdx;
          this._fireMainClick(beatInBar, ts);
          this.renderBeatDots(beatInBar, false, false);
        }
        this._maybeFireSubClick(elapsedBeats, false);
        const bar2Pos = elapsedBeats % (bpb * 2);
        const twoBarMs = bpb * 2 * beatMs;
        this.freeHistory = this.freeHistory.filter(h => (now - h.time) <= twoBarMs);
        this.renderVisualStrip(bar2Pos);
      } else if (this.mode === 'exercise') {
        const ex = this.getActiveExercise();
        const totalBeats = ex.bars * bpb;
        const newCycle = Math.floor(elapsedBeats / totalBeats);
        if (newCycle > this.cycleIndex) {
          this._checkMissedNotes(this.exerciseTargets, totalBeats + 10);
          this.cycleIndex = newCycle;
          this.buildExerciseTargets();
        }

        const beatInCycle = elapsedBeats % totalBeats;
        const currentBar = Math.floor(beatInCycle / bpb);
        const totalBeatIdx = Math.floor(elapsedBeats);
        const beatInBar = totalBeatIdx % bpb;
        const isGapBar = Boolean(ex.gapBars && ex.gapBars.includes(currentBar));

        if (totalBeatIdx !== this.lastClickBeatIdx) {
          this.lastClickBeatIdx = totalBeatIdx;
          if (!isGapBar) this._fireMainClick(beatInBar, ts);
          this.renderBeatDots(beatInBar, false, isGapBar);
        }
        this._maybeFireSubClick(elapsedBeats, isGapBar);

        this._checkMissedNotes(this.exerciseTargets, beatInCycle);
        this.renderVisualStrip(beatInCycle);
      } else {
        // Mode 3: Song Play-Along
        const totalBars = this.songBars.length;
        if (!totalBars) {
          this.stop();
          return;
        }
        const totalBeats = totalBars * bpb;
        const newCycle = Math.floor(elapsedBeats / totalBeats);
        if (newCycle > this.cycleIndex) {
          this._checkMissedNotes(this.songTargets, totalBeats + 10);
          this.cycleIndex = newCycle;
          this.buildSongTimeline();
        }

        const beatInCycle = elapsedBeats % totalBeats;
        const totalBeatIdx = Math.floor(elapsedBeats);
        const beatInBar = totalBeatIdx % bpb;

        if (totalBeatIdx !== this.lastClickBeatIdx) {
          this.lastClickBeatIdx = totalBeatIdx;
          this._fireMainClick(beatInBar, ts);
          this.renderBeatDots(beatInBar, false, false);
        }
        this._maybeFireSubClick(elapsedBeats, false);

        this._checkMissedNotes(this.songTargets, beatInCycle);
        this.renderSongPreview(beatInCycle);
        this.renderVisualStrip(beatInCycle);
      }

      this.rafId = requestAnimationFrame(() => this._loop());
    },

    _checkMissedNotes(targetList, currentBeatInCycle) {
      if (!this.running || this.paused || this.countingIn) return;
      const beatMs = this.getBeatMs();
      const lateWindowBeats = Math.min(this.toleranceMs * 2, beatMs * 0.45) / beatMs;
      let changed = false;

      targetList.forEach(t => {
        if (t.status === 'pending' && currentBeatInCycle > (t.actualBeat + lateWindowBeats)) {
          t.status = 'miss';
          this.stats.missed++;
          this.stats.streak = 0;
          this._recordHandStat(t.hand, false);
          changed = true;
        }
      });

      if (changed) this.updateStatsUI();
    },

    _updateFreeChordReadout(notesArr) {
      const nameEl = document.getElementById('rh-free-chord-name');
      const detailEl = document.getElementById('rh-free-chord-notes');
      if (!nameEl || !detailEl) return;
      const sorted = Array.from(new Set(notesArr || [])).sort((a, b) => a - b);
      if (!sorted.length) {
        nameEl.textContent = 'Play a chord on MIDI';
        detailEl.textContent = 'Free-Play live chord detector (supports 5th-omitted jazz shells)';
        return;
      }
      const matches = global.Theory ? global.Theory.identifyChord(sorted, global.AppState ? global.AppState.useSymbols : true) : [];
      if (matches.length) {
        const top = matches[0];
        const preferFlat = global.Theory.FLAT_KEY_PCS.has(top.rootPc);
        nameEl.textContent = top.name;
        detailEl.textContent = `${top.role} · ${sorted.map(m => global.Theory.midiToName(m, preferFlat)).join(' – ')}`;
      } else if (sorted.length === 1) {
        nameEl.textContent = global.Theory.midiToName(sorted[0], false);
        detailEl.textContent = 'Single note';
      } else {
        nameEl.textContent = 'Custom Voicing';
        detailEl.textContent = sorted.map(m => global.Theory.midiToName(m, false)).join(' – ');
      }
    },

    handleMidiEvent(evt) {
      if (evt.type === 'statechange') {
        if (evt.connected) this.tapPadsOverride = null;
        this.syncControlsUI();
        return;
      }
      if (!global.MidiInput || !global.MidiInput.isTabActive('tab-rhythm')) return;

      if (this.mode === 'free') {
        if (evt.type === 'noteon') {
          if (this._freeChordReleased) {
            this._freeChordHeld.clear();
            this._freeChordReleased = false;
          }
          if (evt.held) evt.held.forEach(n => this._freeChordHeld.add(n));
          this._updateFreeChordReadout(Array.from(this._freeChordHeld));
        } else if (evt.type === 'noteoff' || evt.type === 'sustainoff') {
          if (!evt.held || evt.held.size === 0) {
            this._freeChordReleased = true;
          } else {
            this._freeChordHeld = new Set(evt.held);
            this._updateFreeChordReadout(Array.from(this._freeChordHeld));
          }
        }
      }

      if (evt.type !== 'noteon') return;
      const isSplit = (this.mode === 'exercise' && this.handMode === 'split') || this.mode === 'song';
      const hand = isSplit ? (evt.note < 60 ? 'lh' : 'rh') : 'any';
      this.registerHit(performance.now(), hand, 'midi', evt.note, evt.held);
    },

    _checkSongHandChord(hand, heldSet, chordInfo) {
      const heldArr = Array.from(heldSet || []);
      const handNotes = hand === 'lh'
        ? heldArr.filter(m => m < 60)
        : heldArr.filter(m => m >= 60);
      const targetMidis = hand === 'lh' ? chordInfo.lhMidis : chordInfo.rhMidis;
      const reqPcs = new Set(targetMidis.map(m => ((m % 12) + 12) % 12));
      const heldPcs = new Set(handNotes.map(m => ((m % 12) + 12) % 12));

      let matchedCount = 0;
      reqPcs.forEach(pc => { if (heldPcs.has(pc)) matchedCount++; });
      let extraCount = 0;
      heldPcs.forEach(pc => { if (!reqPcs.has(pc)) extraCount++; });

      return {
        allMatched: reqPcs.size > 0 && matchedCount === reqPcs.size && extraCount === 0,
        noExtras: extraCount === 0,
        matchedCount,
        totalRequired: reqPcs.size
      };
    },

    _finalizeSongTarget(t, timingOk, chordOk, deltaMs) {
      if (t.graceTimer) {
        clearTimeout(t.graceTimer);
        t.graceTimer = null;
      }
      if (t.status !== 'pending' && t.status !== 'grace') return;

      t.deltaMs = deltaMs;
      const sign = deltaMs > 0 ? '+' : '';
      if (timingOk && chordOk) {
        t.status = 'ok';
        this.stats.onBeat++;
        this._recordHandStat(t.hand, true);
        this.stats.streak++;
        if (this.stats.streak > this.stats.bestStreak) this.stats.bestStreak = this.stats.streak;
        this.lastGrade = 'ok';
        this.lastCustomReadout = `✔ ON BEAT + ${t.chordInfo.name} (${sign}${deltaMs}ms)`;
      } else {
        t.status = 'warn';
        this.stats.earlyLate++;
        this._recordHandStat(t.hand, false);
        this.stats.streak = 0;
        this.lastGrade = 'warn';
        if (timingOk && !chordOk) {
          this.lastCustomReadout = `⚠ Good Timing (${sign}${deltaMs}ms) · Check ${t.hand.toUpperCase()} notes (${t.chordInfo.name})`;
        } else if (!timingOk && chordOk) {
          this.lastCustomReadout = deltaMs < 0
            ? `◀ ${Math.abs(deltaMs)}ms EARLY · Right Chord`
            : `▶ ${deltaMs}ms LATE · Right Chord`;
        } else {
          this.lastCustomReadout = `⚠ Timing & Notes off (${t.chordInfo.name})`;
        }
      }
      this._recordDelta(deltaMs);
      this.lastDeltaMs = deltaMs;
      this.renderGauge();
      this.updateStatsUI();
    },

    registerHit(rawNow, hand, source, midiNote, heldSet) {
      if (!this.running || this.paused || this.countingIn) return;

      const isSplit = (this.mode === 'exercise' && this.handMode === 'split') || this.mode === 'song';
      const chan = isSplit ? hand : 'any';
      if (this.mode === 'exercise' && this.handMode === 'split') {
        if (this.handSolo === 'lh' && chan === 'rh') return;
        if (this.handSolo === 'rh' && chan === 'lh') return;
      }

      // In Song Play-Along + MIDI + Timing+Chords, if a target on this hand is inside its 90ms chord-completion grace window,
      // re-evaluate immediately as the remaining fingers of the chord land!
      if (this.mode === 'song' && source === 'midi' && this.songGradeChords) {
        const graceTarget = this.songTargets.find(t => t.status === 'grace' && t.hand === chan);
        if (graceTarget) {
          const check = this._checkSongHandChord(chan, heldSet, graceTarget.chordInfo);
          if (check.allMatched) {
            this._finalizeSongTarget(graceTarget, graceTarget.provisionalTimingOk, true, graceTarget.provisionalDeltaMs);
          }
          return;
        }
      }

      // Smart 45ms piano chord-roll grouping per hand channel
      if ((rawNow - (this.lastHitAt[chan] || 0)) < 45) {
        return;
      }
      this.lastHitAt[chan] = rawNow;

      const adjNow = rawNow - this.offsetMs;
      const beatMs = this.getBeatMs();
      const bpb = this.getBeatsPerBar();
      const tol = this.toleranceMs;
      const warnWindow = Math.min(tol * 2, beatMs * 0.45);
      this.lastCustomReadout = null;

      if (this.mode === 'free') {
        const elapsedBeats = (adjNow - this.originTime) / beatMs;
        if (elapsedBeats < -0.5) return;

        const offsets = getGridOffsets(this.subdiv, this.feel);
        const baseBeat = Math.floor(elapsedBeats);
        let bestDeltaBeats = Infinity;

        for (let b = baseBeat - 1; b <= baseBeat + 1; b++) {
          for (let i = 0; i < offsets.length; i++) {
            const gBeat = b + offsets[i];
            const d = elapsedBeats - gBeat;
            if (Math.abs(d) < Math.abs(bestDeltaBeats)) {
              bestDeltaBeats = d;
            }
          }
        }

        const deltaMs = Math.round(bestDeltaBeats * beatMs);
        const absMs = Math.abs(deltaMs);
        let grade = 'err';
        if (absMs <= tol) {
          grade = 'ok';
          this.stats.onBeat++;
          this.stats.streak++;
          if (this.stats.streak > this.stats.bestStreak) this.stats.bestStreak = this.stats.streak;
        } else if (absMs <= warnWindow) {
          grade = 'warn';
          this.stats.earlyLate++;
          this.stats.streak = 0;
        } else {
          grade = 'err';
          this.stats.offBeat++;
          this.stats.streak = 0;
        }

        this._recordDelta(deltaMs);
        this.lastDeltaMs = deltaMs;
        this.lastGrade = grade;

        const bar2Pos = ((elapsedBeats % (bpb * 2)) + (bpb * 2)) % (bpb * 2);
        this.freeHistory.push({ barBeat: bar2Pos, deltaMs, grade, time: rawNow });

        this.renderGauge();
        this.updateStatsUI();
        return;
      }

      // Guided Exercise OR Song Play-Along Grading
      const isSong = this.mode === 'song';
      const totalBars = isSong ? this.songBars.length : this.getActiveExercise().bars;
      const totalBeats = totalBars * bpb;
      const elapsedBeats = (adjNow - this.originTime) / beatMs;
      if (elapsedBeats < -0.5) return;
      const beatInCycle = ((elapsedBeats % totalBeats) + totalBeats) % totalBeats;

      const targetList = isSong ? this.songTargets : this.exerciseTargets;
      const wrongList = isSong ? this.songWrongHits : this.exerciseWrongHits;

      let bestTarget = null;
      let bestDeltaMs = Infinity;

      targetList.forEach(t => {
        if (t.status !== 'pending') return;
        if (isSplit && t.hand !== chan) return;

        let diffBeats = beatInCycle - t.actualBeat;
        if (diffBeats > totalBeats / 2) diffBeats -= totalBeats;
        if (diffBeats < -totalBeats / 2) diffBeats += totalBeats;

        const dMs = diffBeats * beatMs;
        if (Math.abs(dMs) < Math.abs(bestDeltaMs)) {
          bestDeltaMs = dMs;
          bestTarget = t;
        }
      });

      if (bestTarget && Math.abs(bestDeltaMs) <= warnWindow) {
        const deltaMs = Math.round(bestDeltaMs);
        const timingOk = Math.abs(deltaMs) <= tol;

        // Song Play-Along with USB-C MIDI + Chord Grading
        if (isSong && source === 'midi' && this.songGradeChords) {
          const check = this._checkSongHandChord(chan, heldSet, bestTarget.chordInfo);
          if (check.allMatched) {
            this._finalizeSongTarget(bestTarget, timingOk, true, deltaMs);
          } else {
            // Give a 90ms chord-completion grace window so all fingers of a chord can land cleanly
            bestTarget.status = 'grace';
            bestTarget.provisionalDeltaMs = deltaMs;
            bestTarget.provisionalTimingOk = timingOk;
            bestTarget.graceTimer = setTimeout(() => {
              const latestHeld = global.MidiInput ? global.MidiInput.getHeldNotes() : heldSet;
              const finalCheck = this._checkSongHandChord(chan, latestHeld, bestTarget.chordInfo);
              this._finalizeSongTarget(bestTarget, timingOk, finalCheck.allMatched, deltaMs);
            }, 90);
          }
          return;
        }

        // Guided Exercise Exact-Note Grading (when enabled over USB-C MIDI)
        if (!isSong && source === 'midi' && this.exerciseGradeNotes && typeof midiNote === 'number') {
          const expectedMidi = bestTarget.hand === 'lh' ? 48 : 67; // C3 for LH, G4 for RH / Any Key
          const expectedName = bestTarget.hand === 'lh' ? 'C3' : 'G4';
          const noteOk = (midiNote === expectedMidi);
          const sign = deltaMs > 0 ? '+' : '';
          bestTarget.deltaMs = deltaMs;
          if (timingOk && noteOk) {
            bestTarget.status = 'ok';
            this.stats.onBeat++;
            this._recordHandStat(bestTarget.hand, true);
            this.stats.streak++;
            if (this.stats.streak > this.stats.bestStreak) this.stats.bestStreak = this.stats.streak;
            this.lastGrade = 'ok';
            this.lastCustomReadout = `✔ ON BEAT + ${expectedName} (${sign}${deltaMs}ms)`;
          } else {
            bestTarget.status = 'warn';
            this.stats.earlyLate++;
            this._recordHandStat(bestTarget.hand, false);
            this.stats.streak = 0;
            this.lastGrade = 'warn';
            if (timingOk && !noteOk) {
              const playedName = global.Theory ? global.Theory.midiToName(midiNote, false) : String(midiNote);
              this.lastCustomReadout = `⚠ Good Timing (${sign}${deltaMs}ms) · Play ${expectedName} (hit ${playedName})`;
            } else if (!timingOk && noteOk) {
              this.lastCustomReadout = deltaMs < 0
                ? `◀ ${Math.abs(deltaMs)}ms EARLY · Right Note (${expectedName})`
                : `▶ ${deltaMs}ms LATE · Right Note (${expectedName})`;
            } else {
              this.lastCustomReadout = `⚠ Timing & Note off (target ${expectedName})`;
            }
          }
          this._recordDelta(deltaMs);
          this.lastDeltaMs = deltaMs;
          this.renderGauge();
          this.updateStatsUI();
          return;
        }

        // Standard Timing-Only Grading (Exercises, Tap Pads, or Song Timing-Only)
        if (timingOk) {
          bestTarget.status = 'ok';
          bestTarget.deltaMs = deltaMs;
          this.stats.onBeat++;
          this._recordHandStat(bestTarget.hand, true);
          this.stats.streak++;
          if (this.stats.streak > this.stats.bestStreak) this.stats.bestStreak = this.stats.streak;
          this.lastGrade = 'ok';
        } else {
          bestTarget.status = 'warn';
          bestTarget.deltaMs = deltaMs;
          this.stats.earlyLate++;
          this._recordHandStat(bestTarget.hand, false);
          this.stats.streak = 0;
          this.lastGrade = 'warn';
        }
        this._recordDelta(deltaMs);
        this.lastDeltaMs = deltaMs;
      } else {
        this.stats.offBeat++;
        this.stats.streak = 0;
        this.lastGrade = 'err';
        this.lastDeltaMs = bestTarget ? Math.max(-250, Math.min(250, Math.round(bestDeltaMs))) : 0;
        wrongList.push({ actualBeat: beatInCycle, hand: chan });
      }

      this.renderGauge();
      this.updateStatsUI();
    },

    _recordHandStat(hand, isOnBeat) {
      if (hand === 'lh') {
        this.stats.lhTotal = (this.stats.lhTotal || 0) + 1;
        if (isOnBeat) this.stats.lhOnBeat = (this.stats.lhOnBeat || 0) + 1;
      } else if (hand === 'rh') {
        this.stats.rhTotal = (this.stats.rhTotal || 0) + 1;
        if (isOnBeat) this.stats.rhOnBeat = (this.stats.rhOnBeat || 0) + 1;
      }
    },

    _recordDelta(deltaMs) {
      this.stats.deltas.push(deltaMs);
      if (this.stats.deltas.length > 40) this.stats.deltas.shift();
    },

    renderBeatDots(activeIdx, isCountIn, isGapBar) {
      const wrap = document.getElementById('rh-beat-dots');
      if (!wrap) return;
      const bpb = this.getBeatsPerBar();
      const ts = this.getActiveTimeSig();
      let html = '';
      for (let i = 0; i < bpb; i++) {
        const isActive = i === activeIdx;
        let cls = 'rh-dot';
        if (isActive) {
          if (isCountIn) cls += ' countin';
          else if (isGapBar) cls += ' gap';
          else if (i === 0) cls += ' accent';
          else if (ts === '6/8' && i === 3) cls += ' accent';
          else cls += ' active';
        }
        html += `<div class="${cls}">${i + 1}</div>`;
      }
      if (isGapBar) {
        html += `<span class="badge" style="color:#fbbf24;">🔇 Silent Gap Bar</span>`;
      }
      wrap.innerHTML = html;
    },

    renderSongPreview(beatInCycle) {
      if (this.mode !== 'song') return;
      const curNameEl = document.getElementById('rh-song-now-name');
      const curNotesEl = document.getElementById('rh-song-now-notes');
      const curBarEl = document.getElementById('rh-song-now-bar');
      const nextNameEl = document.getElementById('rh-song-next-name');
      const nextNotesEl = document.getElementById('rh-song-next-notes');
      const nextBoxEl = document.getElementById('rh-song-next-box');

      if (!this.songBars.length) {
        if (curNameEl) curNameEl.textContent = 'Empty Deck';
        if (curNotesEl) curNotesEl.textContent = 'Add chords in 1. Songs';
        if (curBarEl) curBarEl.textContent = '';
        if (nextNameEl) nextNameEl.textContent = '—';
        if (nextNotesEl) nextNotesEl.textContent = '';
        return;
      }

      const bpb = this.getBeatsPerBar();
      const barIdx = Math.floor(beatInCycle / bpb) % this.songBars.length;
      const beatInBar = (beatInCycle % bpb);
      const curBar = this.songBars[barIdx];

      // Find next different chord (or next bar if single-chord loop)
      let nextBar = this.songBars[(barIdx + 1) % this.songBars.length];
      let barsUntilChange = 1;
      for (let step = 1; step < this.songBars.length; step++) {
        const cand = this.songBars[(barIdx + step) % this.songBars.length];
        if (cand.cardIdx !== curBar.cardIdx) {
          nextBar = cand;
          barsUntilChange = step;
          break;
        }
      }

      const fmtNotes = (bar) => {
        if (!global.Theory) return '';
        const lhStr = bar.lhMidis.map(m => global.Theory.midiToName(m, bar.preferFlat)).join(' ');
        const rhStr = bar.rhMidis.map(m => global.Theory.midiToName(m, bar.preferFlat)).join(' ');
        return `LH: ${lhStr}  ·  RH: ${rhStr}`;
      };

      if (curNameEl) curNameEl.textContent = curBar.name;
      if (curNotesEl) curNotesEl.textContent = fmtNotes(curBar);
      if (curBarEl) curBarEl.textContent = `Bar ${barIdx + 1}/${this.songBars.length} · Beat ${Math.floor(beatInBar) + 1} of ${bpb}`;
      if (nextNameEl) nextNameEl.textContent = nextBar.name;
      if (nextNotesEl) nextNotesEl.textContent = fmtNotes(nextBar);

      // Flash "Next Up" gently during the last beat before a chord change
      const isChangeImminent = this.running && !this.paused && !this.countingIn && barsUntilChange === 1 && beatInBar >= (bpb - 1.15);
      if (nextBoxEl) nextBoxEl.classList.toggle('next-cue', isChangeImminent);

      // Update optional on-screen keyboard guide when bar changes
      if (this.songShowKeyboard && this.songPiano && barIdx !== this.lastHighlightedSongBar) {
        this.lastHighlightedSongBar = barIdx;
        this.songPiano.setNotes([...curBar.lhMidis, ...curBar.rhMidis], curBar.lhMidis, curBar.preferFlat);
      }
    },

    renderGauge() {
      const readout = document.getElementById('rh-gauge-readout');
      const needle = document.getElementById('rh-gauge-needle');
      const zone = document.getElementById('rh-gauge-pocket');
      if (!readout || !needle || !zone) return;

      const maxRange = Math.max(120, Math.round(this.toleranceMs * 2.2));
      const pocketPct = Math.min(92, (this.toleranceMs / maxRange) * 100);
      zone.style.width = `${pocketPct.toFixed(1)}%`;

      if (this.lastDeltaMs === null || this.lastGrade === null) {
        needle.style.left = '50%';
        needle.style.opacity = '0.35';
        needle.style.background = '#94a3b8';
        readout.className = 'rh-gauge-readout';
        readout.textContent = `On-Beat Window: ±${this.toleranceMs}ms`;
        return;
      }

      const clamped = Math.max(-maxRange, Math.min(maxRange, this.lastDeltaMs));
      const pct = 50 + (clamped / maxRange) * 48;
      needle.style.left = `${pct.toFixed(1)}%`;
      needle.style.opacity = '1';

      const sign = this.lastDeltaMs > 0 ? '+' : '';
      if (this.lastGrade === 'ok') {
        needle.style.background = '#22c55e';
        readout.className = 'rh-gauge-readout ok';
        readout.textContent = this.lastCustomReadout || `✔ ON BEAT (${sign}${this.lastDeltaMs}ms)`;
      } else if (this.lastGrade === 'warn') {
        needle.style.background = '#f59e0b';
        readout.className = 'rh-gauge-readout warn';
        readout.textContent = this.lastCustomReadout || (this.lastDeltaMs < 0
          ? `◀ ${Math.abs(this.lastDeltaMs)}ms EARLY`
          : `▶ ${this.lastDeltaMs}ms LATE`);
      } else {
        needle.style.background = '#ef4444';
        readout.className = 'rh-gauge-readout err';
        readout.textContent = this.lastCustomReadout || (this.mode !== 'free'
          ? '✕ OFF BEAT / REST HIT'
          : (this.lastDeltaMs < 0 ? `✕ ${Math.abs(this.lastDeltaMs)}ms TOO EARLY` : `✕ ${this.lastDeltaMs}ms TOO LATE`));
      }
    },

    renderVisualStrip(playheadBeat) {
      const box = document.getElementById('rh-strip-svg');
      if (!box) return;
      box.classList.toggle('rh-song-staff-mode', this.mode === 'song' || this.mode === 'exercise');

      const W = 720;
      const leftX = 56;
      const rightX = W - 20;
      const usableW = rightX - leftX;
      const bpb = this.getBeatsPerBar();

      if (this.mode === 'free') {
        const H = 134;
        const totalBeats = bpb * 2;
        const xForBeat = (b) => leftX + (b / totalBeats) * usableW;
        const midY = 66;
        const offsets = getGridOffsets(this.subdiv, this.feel);

        let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" style="height:auto;display:block;">`;
        s += `<rect x="${leftX}" y="22" width="${usableW}" height="84" rx="8" fill="#0f172a" stroke="#334155" stroke-width="1.2"/>`;
        s += `<line x1="${leftX}" y1="${midY}" x2="${rightX}" y2="${midY}" stroke="#334155" stroke-width="1.2"/>`;
        s += `<text x="28" y="${midY + 4}" text-anchor="middle" font-size="11" font-weight="800" fill="#94a3b8">2 BARS</text>`;

        for (let b = 0; b < totalBeats; b++) {
          const isBar = (b % bpb) === 0;
          const bx = xForBeat(b);
          s += `<line x1="${bx}" y1="22" x2="${bx}" y2="106" stroke="${isBar ? '#38bdf8' : '#475569'}" stroke-width="${isBar ? '2' : '1.2'}"/>`;
          s += `<text x="${bx + 4}" y="122" font-size="11" font-weight="700" fill="${isBar ? '#38bdf8' : '#94a3b8'}">${(b % bpb) + 1}</text>`;

          offsets.forEach((off, idx) => {
            if (idx === 0) return;
            const sx = xForBeat(b + off);
            s += `<line x1="${sx}" y1="30" x2="${sx}" y2="98" stroke="#334155" stroke-width="1" stroke-dasharray="3 3"/>`;
          });
        }

        this.freeHistory.forEach(h => {
          const hx = xForBeat(h.barBeat);
          const col = h.grade === 'ok' ? '#22c55e' : (h.grade === 'warn' ? '#f59e0b' : '#ef4444');
          s += `<circle cx="${hx}" cy="${midY}" r="7.5" fill="${col}" stroke="#0f172a" stroke-width="1.5"/>`;
        });

        if (this.running) {
          const px = xForBeat(playheadBeat);
          s += `<line x1="${px}" y1="16" x2="${px}" y2="110" stroke="#f8fafc" stroke-width="2.5"/>`;
        }

        s += '</svg>';
        box.innerHTML = s;
        return;
      }

      if (this.mode === 'song') {
        // 2-bar Grand Staff Sheet Music View for Song Play-Along (matches Chord Builder Treble + Bass Clefs)
        const totalBars = this.songBars.length;
        if (!totalBars) {
          box.innerHTML = `<div class="small muted" style="text-align:center;padding:24px;color:#475569;">No chords in selected deck. Add chords in <strong>1. Songs</strong>.</div>`;
          return;
        }

        const GW = 760;
        const GH = 258;
        const stepPx = 5.4;
        const trebleBottomY = 104; // E4 (step 30) -> F5 (step 38) = 60.8
        const bassBottomY   = 204; // G2 (step 18) -> A3 (step 26) = 160.8
        const topStaffY = trebleBottomY - 8 * stepPx; // 60.8

        const sysLeftX = 24;
        const noteAreaLeft = 98;
        const sysRightX = GW - 20;
        const noteAreaW = sysRightX - noteAreaLeft;

        const yForTreble = (step) => trebleBottomY - (step - 30) * stepPx;
        const yForBass   = (step) => bassBottomY   - (step - 18) * stepPx;

        const barsPerView = Math.min(2, totalBars);
        const curBarIdx = Math.floor(playheadBeat / bpb) % totalBars;
        const windowStartBar = Math.floor(curBarIdx / barsPerView) * barsPerView;
        const visibleBars = [];
        for (let k = 0; k < barsPerView; k++) {
          const bi = windowStartBar + k;
          if (bi < totalBars) visibleBars.push(bi);
        }

        const viewBeats = visibleBars.length * bpb;
        const windowStartBeat = windowStartBar * bpb;
        // Pad inside each measure slightly so beat 1 notes sit comfortably right of the clef / barline
        const barW = noteAreaW / visibleBars.length;
        const xForLocalBeat = (lb) => {
          const slot = Math.floor(lb / bpb);
          const inBar = lb - slot * bpb;
          const barStart = noteAreaLeft + slot * barW;
          const innerPadL = 34;
          const innerPadR = 22;
          return barStart + innerPadL + (inBar / bpb) * (barW - innerPadL - innerPadR);
        };

        let s = `<svg viewBox="0 0 ${GW} ${GH}" width="100%" style="height:auto;display:block;margin:0 auto;">`;

        // Left & right system barlines
        s += `<line x1="${sysLeftX}" y1="${topStaffY}" x2="${sysLeftX}" y2="${bassBottomY}" stroke="#0f172a" stroke-width="2.6"/>`;
        s += `<line x1="${sysRightX}" y1="${topStaffY}" x2="${sysRightX}" y2="${bassBottomY}" stroke="#0f172a" stroke-width="2.2"/>`;

        // 5-line Treble & Bass Staves
        for (let i = 0; i < 5; i++) {
          const yt = trebleBottomY - i * (stepPx * 2);
          const yb = bassBottomY - i * (stepPx * 2);
          s += `<line x1="${sysLeftX}" y1="${yt}" x2="${sysRightX}" y2="${yt}" stroke="#334155" stroke-width="1.25"/>`;
          s += `<line x1="${sysLeftX}" y1="${yb}" x2="${sysRightX}" y2="${yb}" stroke="#334155" stroke-width="1.25"/>`;
        }

        // Treble & Bass Clef glyphs
        s += `<text x="32" y="${trebleBottomY - 6}" font-size="52" fill="#0f172a" font-family="serif">𝄞</text>`;
        s += `<text x="34" y="${bassBottomY - 12}" font-size="40" fill="#0f172a" font-family="serif">𝄢</text>`;

        // Measure headers, measure barlines, beat guides & beat count numbers
        visibleBars.forEach((bi, slotIdx) => {
          const barInfo = this.songBars[bi];
          const barStartX = noteAreaLeft + slotIdx * barW;
          const isCurBar = (bi === curBarIdx);

          if (slotIdx > 0) {
            s += `<line x1="${barStartX}" y1="${topStaffY}" x2="${barStartX}" y2="${bassBottomY}" stroke="#0f172a" stroke-width="1.8"/>`;
          }

          // Active bar subtle tint behind staff
          if (this.running && isCurBar) {
            s += `<rect x="${barStartX + 1}" y="${topStaffY}" width="${barW - 2}" height="${bassBottomY - topStaffY}" fill="rgba(2,132,199,0.05)"/>`;
          }

          // Chord symbol header above Treble staff
          s += `<text x="${barStartX + 12}" y="22" font-size="14" font-weight="900" fill="${isCurBar ? '#0284c7' : '#475569'}">Bar ${bi + 1}: ${barInfo.name}</text>`;

          for (let b = 0; b < bpb; b++) {
            const lb = slotIdx * bpb + b;
            const bx = xForLocalBeat(lb);
            const isBeat1 = (b === 0);
            const isSixEightMid = (this.songTimeSig === '6/8' && b === 3);

            s += `<line x1="${bx}" y1="${topStaffY - 6}" x2="${bx}" y2="${bassBottomY + 12}" stroke="${isBeat1 ? '#cbd5e1' : (isSixEightMid ? '#cbd5e1' : '#e2e8f0')}" stroke-width="${isBeat1 ? '1.2' : '0.9'}" stroke-dasharray="3 3"/>`;
            s += `<text x="${bx}" y="${GH - 10}" text-anchor="middle" font-size="11.5" font-weight="800" fill="${isBeat1 ? '#0284c7' : '#475569'}">${b + 1}</text>`;

            const andBeat = applyFeel(lb + 0.5, this.songFeel);
            const ax = xForLocalBeat(andBeat);
            if (viewBeats <= 8) {
              s += `<text x="${ax}" y="${GH - 10}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#94a3b8">&amp;</text>`;
            }
          }
        });

        // Track which (barIdx, hand) already showed Staff Labels so repeated comping hits stay uncluttered
        const labeledBarHands = new Set();

        // Draw Stacked Chord Notes on the Grand Staff for every LH & RH target in this 2-bar window
        this.songTargets.forEach(t => {
          if (t.barIdx < windowStartBar || t.barIdx >= windowStartBar + visibleBars.length) return;
          const localActual = t.actualBeat - windowStartBeat;
          const baseX = xForLocalBeat(localActual);
          const clef = t.hand === 'lh' ? 'bass' : 'treble';
          const midiList = t.hand === 'lh' ? t.chordInfo.lhMidis : t.chordInfo.rhMidis;
          if (!midiList || !midiList.length) return;

          const preferFlat = Boolean(t.chordInfo.preferFlat);
          const isOffbeat = Math.abs((t.logicalBeat % 1) - 0.5) < 0.05;

          let color = t.hand === 'lh' ? '#d97706' : '#0284c7';
          if (t.status === 'ok') color = '#16a34a';
          else if (t.status === 'warn' || t.status === 'grace') color = '#ea580c';
          else if (t.status === 'miss') color = '#dc2626';

          const items = midiList
            .map(m => Object.assign({ midi: m }, midiToStaffPos(m, preferFlat)))
            .sort((a, b) => a.step - b.step);

          const minLine = clef === 'treble' ? 30 : 18;
          const maxLine = clef === 'treble' ? 38 : 26;
          const midLine = clef === 'treble' ? 34 : 22;

          let prevStep = -999;
          let shifted = false;
          let accCol = 0;

          const labelKey = `${t.barIdx}:${t.hand}`;
          const showLabelsHere = this.songShowStaffLabels && !labeledBarHands.has(labelKey);
          if (showLabelsHere) labeledBarHands.add(labelKey);

          items.forEach((it, idx) => {
            const y = clef === 'treble' ? yForTreble(it.step) : yForBass(it.step);
            shifted = (it.step - prevStep === 1 && !shifted);
            const nx = baseX + (shifted ? 12 : 0);
            prevStep = it.step;

            // Ledger lines above or below staff
            if (it.step < minLine) {
              for (let st = minLine - 2; st >= it.step; st -= 2) {
                const ly = clef === 'treble' ? yForTreble(st) : yForBass(st);
                s += `<line x1="${nx - 11}" y1="${ly}" x2="${nx + 11}" y2="${ly}" stroke="#0f172a" stroke-width="1.3"/>`;
              }
            } else if (it.step > maxLine) {
              for (let st = maxLine + 2; st <= it.step; st += 2) {
                const ly = clef === 'treble' ? yForTreble(st) : yForBass(st);
                s += `<line x1="${nx - 11}" y1="${ly}" x2="${nx + 11}" y2="${ly}" stroke="#0f172a" stroke-width="1.3"/>`;
              }
            }

            if (it.acc) {
              const ax = baseX - 16 - (accCol % 2) * 11;
              accCol++;
              s += `<text x="${ax}" y="${y + 4.5}" font-size="14" font-weight="800" fill="${color}">${it.acc}</text>`;
            }

            s += `<ellipse cx="${nx}" cy="${y}" rx="6.6" ry="4.7" transform="rotate(-18 ${nx} ${y})" fill="${color}" stroke="#0f172a" stroke-width="1.05"/>`;

            if (showLabelsHere && global.Theory) {
              const lx = baseX + 16 + (shifted ? 10 : 0) + (idx % 2) * 22;
              s += `<text x="${lx}" y="${y + 3.5}" font-size="9.5" font-weight="800" fill="${color}">${global.Theory.midiToName(it.midi, preferFlat)}</text>`;
            }
          });

          // Shared vertical stem (+ 8th-note flag on offbeat '&' hits)
          const lowY = clef === 'treble' ? yForTreble(items[0].step) : yForBass(items[0].step);
          const highY = clef === 'treble' ? yForTreble(items[items.length - 1].step) : yForBass(items[items.length - 1].step);
          const avgStep = (items[0].step + items[items.length - 1].step) / 2;

          if (avgStep >= midLine) {
            const sx = baseX - 6.0;
            const syEnd = lowY + 26;
            s += `<line x1="${sx}" y1="${highY + 1}" x2="${sx}" y2="${syEnd}" stroke="${color}" stroke-width="1.7"/>`;
            if (isOffbeat) {
              s += `<path d="M${sx} ${syEnd} Q${sx + 8} ${syEnd - 5} ${sx + 9} ${syEnd - 12}" fill="none" stroke="${color}" stroke-width="1.7"/>`;
            }
          } else {
            const sx = baseX + 6.0;
            const syEnd = highY - 26;
            s += `<line x1="${sx}" y1="${lowY - 1}" x2="${sx}" y2="${syEnd}" stroke="${color}" stroke-width="1.7"/>`;
            if (isOffbeat) {
              s += `<path d="M${sx} ${syEnd} Q${sx + 8} ${syEnd + 5} ${sx + 9} ${syEnd + 12}" fill="none" stroke="${color}" stroke-width="1.7"/>`;
            }
          }
        });

        // Off-beat / Rest hit markers
        this.songWrongHits.forEach(w => {
          const localB = w.actualBeat - windowStartBeat;
          if (localB < 0 || localB >= viewBeats) return;
          const wx = xForLocalBeat(localB);
          const wy = w.hand === 'lh' ? (bassBottomY - 22) : (trebleBottomY - 22);
          s += `<text x="${wx}" y="${wy + 5}" text-anchor="middle" font-size="16" font-weight="900" fill="#dc2626">✕</text>`;
        });

        // High-contrast moving playhead across both Treble & Bass staves
        if (this.running) {
          const localPlay = playheadBeat - windowStartBeat;
          if (localPlay >= 0 && localPlay <= viewBeats) {
            const px = xForLocalBeat(Math.min(localPlay, viewBeats - 0.001));
            s += `<polygon points="${px - 6},28 ${px + 6},28 ${px},37" fill="#0284c7"/>`;
            s += `<line x1="${px}" y1="36" x2="${px}" y2="${bassBottomY + 20}" stroke="#0284c7" stroke-width="2.4" opacity="0.9"/>`;
          }
        }

        s += '</svg>';
        box.innerHTML = s;
        return;
      }

      // Guided Exercise Unified Grand Staff Sheet-Music View (matches Song Play-Along)
      const ex = this.getActiveExercise();
      const totalBars = ex.bars;
      const totalBeats = totalBars * bpb;
      const isSplit = this.handMode === 'split';

      const GW = 760;
      const GH = 258;
      const stepPx = 5.4;
      const trebleBottomY = 104; // E4 (step 30) -> F5 (step 38) = 60.8
      const bassBottomY   = 204; // G2 (step 18) -> A3 (step 26) = 160.8
      const topStaffY = trebleBottomY - 8 * stepPx;

      const sysLeftX = 24;
      const noteAreaLeft = 98;
      const sysRightX = GW - 20;
      const noteAreaW = sysRightX - noteAreaLeft;

      const yForTreble = (step) => trebleBottomY - (step - 30) * stepPx;
      const yForBass   = (step) => bassBottomY   - (step - 18) * stepPx;

      const curBarIdx = Math.floor(playheadBeat / bpb) % totalBars;
      const barW = noteAreaW / totalBars;
      const xForBeat = (lb) => {
        const clamped = Math.max(0, Math.min(lb, totalBeats - 0.0001));
        const slot = Math.floor(clamped / bpb);
        const inBar = clamped - slot * bpb;
        const barStart = noteAreaLeft + slot * barW;
        const innerPadL = totalBars >= 3 ? 22 : 34;
        const innerPadR = totalBars >= 3 ? 14 : 22;
        return barStart + innerPadL + (inBar / bpb) * (barW - innerPadL - innerPadR);
      };

      let s = `<svg viewBox="0 0 ${GW} ${GH}" width="100%" style="height:auto;display:block;margin:0 auto;">`;

      // Left & right system barlines
      s += `<line x1="${sysLeftX}" y1="${topStaffY}" x2="${sysLeftX}" y2="${bassBottomY}" stroke="#0f172a" stroke-width="2.6"/>`;
      s += `<line x1="${sysRightX}" y1="${topStaffY}" x2="${sysRightX}" y2="${bassBottomY}" stroke="#0f172a" stroke-width="2.2"/>`;

      // 5-line Treble & Bass Staves
      for (let i = 0; i < 5; i++) {
        const yt = trebleBottomY - i * (stepPx * 2);
        const yb = bassBottomY - i * (stepPx * 2);
        s += `<line x1="${sysLeftX}" y1="${yt}" x2="${sysRightX}" y2="${yt}" stroke="#334155" stroke-width="1.25"/>`;
        s += `<line x1="${sysLeftX}" y1="${yb}" x2="${sysRightX}" y2="${yb}" stroke="#334155" stroke-width="1.25"/>`;
      }

      // Treble & Bass Clef glyphs
      s += `<text x="32" y="${trebleBottomY - 6}" font-size="52" fill="#0f172a" font-family="serif">𝄞</text>`;
      s += `<text x="34" y="${bassBottomY - 12}" font-size="40" fill="#0f172a" font-family="serif">𝄢</text>`;

      // Measure headers, barlines, silent gap highlight, beat gridlines & beat numbers
      for (let bi = 0; bi < totalBars; bi++) {
        const barStartX = noteAreaLeft + bi * barW;
        const isGapBar = Boolean(ex.gapBars && ex.gapBars.includes(bi));
        const isCurBar = (bi === curBarIdx);

        if (bi > 0) {
          s += `<line x1="${barStartX}" y1="${topStaffY}" x2="${barStartX}" y2="${bassBottomY}" stroke="#0f172a" stroke-width="1.8"/>`;
        }

        if (isGapBar) {
          s += `<rect x="${barStartX + 1}" y="${topStaffY}" width="${barW - 2}" height="${bassBottomY - topStaffY}" fill="rgba(245,158,11,0.12)"/>`;
          s += `<text x="${barStartX + 10}" y="22" font-size="12.5" font-weight="900" fill="#b45309">Bar ${bi + 1} · SILENT</text>`;
        } else {
          if (this.running && isCurBar) {
            s += `<rect x="${barStartX + 1}" y="${topStaffY}" width="${barW - 2}" height="${bassBottomY - topStaffY}" fill="rgba(2,132,199,0.05)"/>`;
          }
          const anchorTag = isSplit ? 'RH G4 · LH C3' : 'Anchor: G4';
          s += `<text x="${barStartX + 10}" y="22" font-size="12.5" font-weight="900" fill="${isCurBar ? '#0284c7' : '#475569'}">Bar ${bi + 1}${bi === 0 ? ' · ' + anchorTag : ''}</text>`;
        }

        for (let b = 0; b < bpb; b++) {
          const lb = bi * bpb + b;
          const bx = xForBeat(lb);
          const isBeat1 = (b === 0);

          s += `<line x1="${bx}" y1="${topStaffY - 6}" x2="${bx}" y2="${bassBottomY + 12}" stroke="${isBeat1 ? '#cbd5e1' : '#e2e8f0'}" stroke-width="${isBeat1 ? '1.2' : '0.9'}" stroke-dasharray="3 3"/>`;
          s += `<text x="${bx}" y="${GH - 10}" text-anchor="middle" font-size="11.5" font-weight="800" fill="${isBeat1 ? '#0284c7' : '#475569'}">${b + 1}</text>`;

          if (totalBeats <= 8) {
            const andBeat = applyFeel(lb + 0.5, ex.feel);
            const ax = xForBeat(andBeat);
            s += `<text x="${ax}" y="${GH - 10}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#94a3b8">&amp;</text>`;
          }
        }
      }

      // Draw Target Anchor Notes on the Grand Staff (RH/Any = G4 [step 32], LH = C3 [step 21])
      const labeledBarHands = new Set();
      this.exerciseTargets.forEach(t => {
        const nx = xForBeat(t.actualBeat);
        const isLH = (isSplit && t.hand === 'lh');
        const ny = isLH ? yForBass(21) : yForTreble(32); // C3 = step 21 (Bass), G4 = step 32 (Treble)
        const isOffbeat = Math.abs((t.logicalBeat % 1) - 0.5) < 0.05;

        let color = isLH ? '#d97706' : '#0284c7';
        if (t.status === 'ok') color = '#16a34a';
        else if (t.status === 'warn') color = '#ea580c';
        else if (t.status === 'miss') color = '#dc2626';

        // Stem (up for G4 in Treble, down for C3 in Bass)
        if (isLH) {
          const sx = nx - 6.0;
          const syEnd = ny + 26;
          s += `<line x1="${sx}" y1="${ny + 1}" x2="${sx}" y2="${syEnd}" stroke="${color}" stroke-width="1.7"/>`;
          if (isOffbeat) {
            s += `<path d="M${sx} ${syEnd} Q${sx + 8} ${syEnd - 5} ${sx + 9} ${syEnd - 12}" fill="none" stroke="${color}" stroke-width="1.7"/>`;
          }
        } else {
          const sx = nx + 6.0;
          const syEnd = ny - 26;
          s += `<line x1="${sx}" y1="${ny - 1}" x2="${sx}" y2="${syEnd}" stroke="${color}" stroke-width="1.7"/>`;
          if (isOffbeat) {
            s += `<path d="M${sx} ${syEnd} Q${sx + 8} ${syEnd + 5} ${sx + 9} ${syEnd + 12}" fill="none" stroke="${color}" stroke-width="1.7"/>`;
          }
        }

        s += `<ellipse cx="${nx}" cy="${ny}" rx="6.8" ry="4.9" transform="rotate(-18 ${nx} ${ny})" fill="${color}" stroke="#0f172a" stroke-width="1.05"/>`;

        const barIdx = Math.floor(t.logicalBeat / bpb);
        const lKey = `${barIdx}:${t.hand}`;
        if (this.songShowStaffLabels && !labeledBarHands.has(lKey)) {
          labeledBarHands.add(lKey);
          s += `<text x="${nx + 12}" y="${ny + 3.5}" font-size="9.5" font-weight="800" fill="${color}">${isLH ? 'C3' : 'G4'}</text>`;
        }
      });

      // Off-beat / Rest hit markers
      this.exerciseWrongHits.forEach(w => {
        const wx = xForBeat(w.actualBeat);
        const wy = (isSplit && w.hand === 'lh') ? yForBass(21) : yForTreble(32);
        s += `<text x="${wx}" y="${wy + 5}" text-anchor="middle" font-size="16" font-weight="900" fill="#dc2626">✕</text>`;
      });

      // High-contrast moving playhead across both Treble & Bass staves
      if (this.running) {
        const px = xForBeat(playheadBeat);
        s += `<polygon points="${px - 6},28 ${px + 6},28 ${px},37" fill="#0284c7"/>`;
        s += `<line x1="${px}" y1="36" x2="${px}" y2="${bassBottomY + 20}" stroke="#0284c7" stroke-width="2.4" opacity="0.9"/>`;
      }

      s += '</svg>';
      box.innerHTML = s;
    },

    updateStatsUI() {
      const total = this.stats.onBeat + this.stats.earlyLate + this.stats.offBeat + this.stats.missed;
      const pct = total ? Math.round((this.stats.onBeat / total) * 100) : 0;

      const onEl = document.getElementById('rh-stat-onbeat');
      const driftEl = document.getElementById('rh-stat-drift');
      const strEl = document.getElementById('rh-stat-streak');
      const missEl = document.getElementById('rh-stat-missed');

      if (onEl) onEl.textContent = total ? `${pct}% (${this.stats.onBeat}/${total})` : '—';
      if (strEl) strEl.textContent = `${this.stats.streak} (Best ${this.stats.bestStreak})`;
      if (missEl) missEl.textContent = String(this.stats.offBeat + this.stats.missed);

      const lhEl = document.getElementById('rh-stat-lh');
      const rhEl = document.getElementById('rh-stat-rh');
      if (lhEl) {
        const lt = this.stats.lhTotal || 0;
        const lo = this.stats.lhOnBeat || 0;
        lhEl.textContent = lt ? `${Math.round((lo / lt) * 100)}%` : '—';
      }
      if (rhEl) {
        const rt = this.stats.rhTotal || 0;
        const ro = this.stats.rhOnBeat || 0;
        rhEl.textContent = rt ? `${Math.round((ro / rt) * 100)}%` : '—';
      }

      if (driftEl) {
        if (!this.stats.deltas.length) {
          driftEl.textContent = '—';
        } else {
          const avg = Math.round(this.stats.deltas.reduce((a, b) => a + b, 0) / this.stats.deltas.length);
          if (Math.abs(avg) <= 5) driftEl.textContent = `Locked In (${avg >= 0 ? '+' : ''}${avg}ms)`;
          else if (avg < 0) driftEl.textContent = `Tending ${Math.abs(avg)}ms Early`;
          else driftEl.textContent = `Tending ${avg}ms Late`;
        }
      }
    }
  };

  global.RhythmModule = RhythmModule;
})(window);
