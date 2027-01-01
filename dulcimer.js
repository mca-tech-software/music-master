/* Standard 16/15 Hammered Dulcimer Layout Engine (Traditional 5th-Interval Tuning, D3–E6) */
(function (global) {
  'use strict';

  // Standard 16/15 Hammered Dulcimer (bottom to top, course 1 = nearest player)
  // Treble Bridge (16 courses): playable on Left side (Right + 7 semitones / P5) and Right side
  const TREBLE_COURSES = [
    { course: 1,  rightMidi: 55, leftMidi: 62, marked: true  }, // G3  | D4  (marked)
    { course: 2,  rightMidi: 57, leftMidi: 64, marked: false }, // A3  | E4
    { course: 3,  rightMidi: 59, leftMidi: 66, marked: false }, // B3  | F#4
    { course: 4,  rightMidi: 61, leftMidi: 68, marked: false }, // C#4 | G#4
    { course: 5,  rightMidi: 62, leftMidi: 69, marked: true  }, // D4  | A4  (marked)
    { course: 6,  rightMidi: 64, leftMidi: 71, marked: false }, // E4  | B4
    { course: 7,  rightMidi: 66, leftMidi: 73, marked: false }, // F#4 | C#5
    { course: 8,  rightMidi: 67, leftMidi: 74, marked: true  }, // G4  | D5  (marked)
    { course: 9,  rightMidi: 69, leftMidi: 76, marked: false }, // A4  | E5
    { course: 10, rightMidi: 71, leftMidi: 78, marked: false }, // B4  | F#5
    { course: 11, rightMidi: 72, leftMidi: 79, marked: true  }, // C5  | G5  (marked)
    { course: 12, rightMidi: 74, leftMidi: 81, marked: false }, // D5  | A5
    { course: 13, rightMidi: 76, leftMidi: 83, marked: false }, // E5  | B5
    { course: 14, rightMidi: 77, leftMidi: 84, marked: true  }, // F5  | C6  (marked)
    { course: 15, rightMidi: 79, leftMidi: 86, marked: false }, // G5  | D6
    { course: 16, rightMidi: 81, leftMidi: 88, marked: false }  // A5  | E6
  ];

  // Bass Bridge (15 courses, bottom to top, played on the Left side of the Bass Bridge)
  const BASS_COURSES = [
    { course: 1,  midi: 50, marked: true  }, // D3  (marked)
    { course: 2,  midi: 52, marked: false }, // E3
    { course: 3,  midi: 54, marked: false }, // F#3
    { course: 4,  midi: 55, marked: true  }, // G3  (marked)
    { course: 5,  midi: 57, marked: false }, // A3
    { course: 6,  midi: 59, marked: false }, // B3
    { course: 7,  midi: 60, marked: true  }, // C4  (marked)
    { course: 8,  midi: 62, marked: false }, // D4
    { course: 9,  midi: 64, marked: false }, // E4
    { course: 10, midi: 65, marked: true  }, // F4  (marked)
    { course: 11, midi: 67, marked: false }, // G4
    { course: 12, midi: 69, marked: false }, // A4
    { course: 13, midi: 70, marked: true  }, // Bb4 (marked)
    { course: 14, midi: 72, marked: false }, // C5
    { course: 15, midi: 74, marked: false }  // D5
  ];

  // Build flat list of all playable strike zones
  function getAllStrikeZones() {
    const zones = [];
    TREBLE_COURSES.forEach(c => {
      zones.push({ id: `tl-${c.course}`, bridge: 'treble', side: 'left', course: c.course, midi: c.leftMidi, marked: c.marked });
      zones.push({ id: `tr-${c.course}`, bridge: 'treble', side: 'right', course: c.course, midi: c.rightMidi, marked: c.marked });
    });
    BASS_COURSES.forEach(c => {
      zones.push({ id: `bl-${c.course}`, bridge: 'bass', side: 'left', course: c.course, midi: c.midi, marked: c.marked });
    });
    return zones;
  }

  // Given active MIDI notes and optional bass notes, return a Set of zone IDs to highlight
  // Matches exact MIDI first; if a target note falls outside D3–E6 (or is an unmapped chromatic pitch), highlights nearest octave match
  function matchZones(midiList, bassSet) {
    const zones = getAllStrikeZones();
    const activeExact = new Set(midiList || []);
    const bassExact = bassSet instanceof Set ? bassSet : new Set(bassSet || []);
    const result = new Map(); // zoneId -> { isBass, exact }

    // Track which target MIDIs got an exact match
    const matchedMidis = new Set();
    zones.forEach(z => {
      if (activeExact.has(z.midi) || bassExact.has(z.midi)) {
        matchedMidis.add(z.midi);
        result.set(z.id, { isBass: bassExact.has(z.midi), exact: true });
      }
    });

    // Fallback by pitch class for any target note outside dulcimer range
    const allTargets = Array.from(new Set([...activeExact, ...bassExact]));
    allTargets.forEach(m => {
      if (matchedMidis.has(m)) return;
      const pc = ((m % 12) + 12) % 12;
      let bestZone = null;
      let bestDist = Infinity;
      zones.forEach(z => {
        if (((z.midi % 12) + 12) % 12 === pc) {
          const dist = Math.abs(z.midi - m);
          if (dist < bestDist) {
            bestDist = dist;
            bestZone = z;
          }
        }
      });
      if (bestZone && !result.has(bestZone.id)) {
        result.set(bestZone.id, { isBass: bassExact.has(m), exact: false });
      }
    });

    return result;
  }

  global.DulcimerEngine = {
    TREBLE_COURSES,
    BASS_COURSES,
    getAllStrikeZones,
    matchZones
  };
})(window);
