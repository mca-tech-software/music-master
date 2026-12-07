/* Mode 3: Slash Chord Builder */
(function (global) {
  'use strict';

  const PRESETS = [
    { label: 'E♭/G',  r: 3, t: 'maj', b: 7 },
    { label: 'C/E',   r: 0, t: 'maj', b: 4 },
    { label: 'F/G',   r: 5, t: 'maj', b: 7 },
    { label: 'C°/E♭', r: 0, t: 'dim', b: 3 },
    { label: 'A+/C♯', r: 9, t: 'aug', b: 1 }
  ];

  const SlashModule = {
    rootPc: 3,
    chordId: 'maj',
    bassPc: 7,
    bassOct: 3,
    piano: null,

    init() {
      this.piano = new global.PianoKeyboard(document.getElementById('sl-piano'));

      const presetWrap = document.getElementById('sl-presets');
      PRESETS.forEach(p => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn btn-sm';
        b.textContent = p.label;
        b.addEventListener('click', () => {
          this.rootPc = p.r;
          this.chordId = p.t;
          this.bassPc = p.b;
          this.render();
          this.play();
        });
        presetWrap.appendChild(b);
      });

      document.getElementById('sl-oct2').addEventListener('click', () => { this.bassOct = 2; this.render(); });
      document.getElementById('sl-oct3').addEventListener('click', () => { this.bassOct = 3; this.render(); });
      document.getElementById('sl-play').addEventListener('click', () => this.play());
      document.getElementById('sl-save-review').addEventListener('click', () => {
        const card = { rootPc: this.rootPc, chordId: this.chordId, bassPc: this.bassPc === this.rootPc ? null : this.bassPc };
        const exists = global.AppState.reviewPile.some(
          r => r.rootPc === card.rootPc && r.chordId === card.chordId && (r.bassPc ?? null) === (card.bassPc ?? null)
        );
        if (!exists) {
          global.AppState.reviewPile.push(card);
          global.AppState.save();
          global.FlashcardsModule.rebuildDeck();
          document.getElementById('sl-status').textContent = 'Saved to Review Pile!';
        } else {
          document.getElementById('sl-status').textContent = 'Already in Review Pile.';
        }
      });
      document.getElementById('sl-add-deck').addEventListener('click', () => {
        global.DecksModule.addCardToActiveDeck({
          rootPc: this.rootPc,
          chordId: this.chordId,
          bassPc: this.bassPc === this.rootPc ? null : this.bassPc,
          beats: 4
        });
        document.getElementById('sl-status').textContent = 'Added to active deck!';
      });

      this.render();
    },

    play() {
      const midi = global.Theory.buildChordMidi(this.rootPc, this.chordId, 4, this.bassPc, this.bassOct);
      global.PianoAudio.playNotes(midi, { duration: 1.5 });
    },

    render() {
      const useSym = global.AppState.useSymbols;
      const preferFlat = global.Theory.FLAT_KEY_PCS.has(this.rootPc);

      document.getElementById('sl-oct2').classList.toggle('active-pill', this.bassOct === 2);
      document.getElementById('sl-oct3').classList.toggle('active-pill', this.bassOct === 3);

      // Root chips
      const rGrid = document.getElementById('sl-root-grid');
      rGrid.innerHTML = '';
      global.Theory.DISPLAY_KEYS.forEach((k, pc) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip' + (this.rootPc === pc ? ' selected' : '');
        b.textContent = k;
        b.addEventListener('click', () => { this.rootPc = pc; this.render(); });
        rGrid.appendChild(b);
      });

      // Quality chips
      const qGrid = document.getElementById('sl-type-grid');
      qGrid.innerHTML = '';
      global.Theory.CHORD_TYPES.forEach(c => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip' + (this.chordId === c.id ? ' selected' : '');
        b.textContent = global.Theory.chipLabelForChord(c, useSym);
        b.addEventListener('click', () => { this.chordId = c.id; this.render(); });
        qGrid.appendChild(b);
      });

      // Bass chips with harmonic role
      const chordPcs = new Set(global.Theory.CHORD_BY_ID[this.chordId].intervals.map(iv => iv % 12));
      const bGrid = document.getElementById('sl-bass-grid');
      bGrid.innerHTML = '';
      global.Theory.DISPLAY_KEYS.forEach((k, pc) => {
        const rel = (pc - this.rootPc + 12) % 12;
        const role = chordPcs.has(rel) ? (global.Theory.INTERVAL_LABELS[rel] || 'Tone') : 'Ext';
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip' + (this.bassPc === pc ? ' bass-selected' : '');
        b.innerHTML = `${k}<div style="font-size:0.7rem;opacity:0.8">${role}</div>`;
        b.addEventListener('click', () => { this.bassPc = pc; this.render(); });
        bGrid.appendChild(b);
      });

      const name = global.Theory.formatChordName(this.rootPc, this.chordId, this.bassPc, useSym);
      const midi = global.Theory.buildChordMidi(this.rootPc, this.chordId, 4, this.bassPc, this.bassOct);
      const rel = (this.bassPc - this.rootPc + 12) % 12;
      const roleTxt = chordPcs.has(rel) ? (global.Theory.INTERVAL_LABELS[rel] || 'Chord Tone') : 'External Bass';

      document.getElementById('sl-title').textContent = name;
      document.getElementById('sl-sub').textContent = `Bass Role: ${roleTxt}  ·  Notes: ${midi.map(m => global.Theory.midiToName(m, preferFlat)).join(' – ')}`;
      this.piano.setNotes(midi, midi[0], preferFlat);
    }
  };

  global.SlashModule = SlashModule;
})(window);
