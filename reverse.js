/* Mode 2: Reverse Chord Finder */
(function (global) {
  'use strict';

  const ReverseModule = {
    selectedNotes: new Set(),
    topMatch: null,
    piano: null,

    init() {
      this.piano = new global.PianoKeyboard(document.getElementById('rev-piano'), {
        mode: 'exact',
        onKeyClick: (midi) => {
          if (this.selectedNotes.has(midi)) this.selectedNotes.delete(midi);
          else this.selectedNotes.add(midi);
          this.render();
        }
      });

      document.getElementById('rev-play').addEventListener('click', () => {
        global.PianoAudio.playNotes(Array.from(this.selectedNotes), { duration: 1.4 });
      });
      document.getElementById('rev-clear').addEventListener('click', () => {
        this.selectedNotes.clear();
        this.render();
      });
      document.getElementById('rev-add-deck').addEventListener('click', () => {
        if (!this.topMatch) return;
        global.DecksModule.addCardToActiveDeck({
          rootPc: this.topMatch.rootPc,
          chordId: this.topMatch.chordId,
          bassPc: this.topMatch.bassPc,
          beats: 4
        });
      });

      this.render();
    },

    render() {
      const sorted = Array.from(this.selectedNotes).sort((a, b) => a - b);
      const bass = sorted.length ? sorted[0] : null;
      const matches = global.Theory.identifyChord(sorted, global.AppState.useSymbols);
      const preferFlat = matches.length ? global.Theory.FLAT_KEY_PCS.has(matches[0].rootPc) : false;

      this.piano.setNotes(sorted, bass, preferFlat);

      const titleEl = document.getElementById('rev-title');
      const detailEl = document.getElementById('rev-detail');
      const altEl = document.getElementById('rev-alts');

      if (!sorted.length) {
        this.topMatch = null;
        titleEl.textContent = 'Tap keys below to identify any chord';
        detailEl.textContent = 'Lowest key is highlighted in amber (BASS) for inversions and slash chords.';
        altEl.textContent = '';
        return;
      }

      if (!matches.length) {
        this.topMatch = null;
        titleEl.textContent = sorted.length === 1 ? global.Theory.midiToName(sorted[0], false) : 'Custom / Unlisted Voicing';
        detailEl.textContent = 'Selected notes: ' + sorted.map(m => global.Theory.midiToName(m, false)).join(' – ');
        altEl.textContent = '';
        return;
      }

      const top = matches[0];
      this.topMatch = top;
      titleEl.textContent = top.name;
      detailEl.textContent = `Formula: ${top.formula}  ·  ${top.role}  ·  Notes: ${sorted.map(m => global.Theory.midiToName(m, preferFlat)).join(' – ')}`;
      altEl.textContent = matches.length > 1
        ? 'Enharmonic / Alternate names: ' + matches.slice(1, 5).map(m => m.name).join(', ')
        : '';
    }
  };

  global.ReverseModule = ReverseModule;
})(window);
