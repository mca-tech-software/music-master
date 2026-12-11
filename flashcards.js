/* Mode 1: Flashcards — Visible Deselected Grids with Hide/Show, Single-Select Voicing, Stay-on-Card, Review Pile */
(function (global) {
  'use strict';

  const VOICING_OPTS = [
    { id: 'root',  label: 'Root Position' },
    { id: 'inv1',  label: '1st Inversion (3rd Bass)' },
    { id: 'inv2',  label: '2nd Inversion (5th Bass)' },
    { id: 'inv3',  label: '3rd Inversion (7th Bass)' },
    { id: 'slash', label: 'Jazz Slash (External Bass)' }
  ];

  const FlashcardsModule = {
    selectedKeys: new Set(),
    selectedTypes: new Set(),
    selectedVoicing: null, // single-select; null defaults to 'root'
    gridVisible: { keys: true, types: true, voicings: true },
    direction: 'notes_to_chord', // or 'chord_to_notes'
    useReviewOnly: false,
    deck: [],
    idx: 0,
    answerShown: false,
    userNotes: new Set(),
    piano: null,

    init() {
      this.piano = new global.PianoKeyboard(document.getElementById('fc-piano'), {
        onKeyClick: (midi) => this.onKeyTap(midi)
      });
      this.bindControls();
      this.renderFilterGrids();
      this.rebuildDeck();
      this.syncActiveDeckLabel();
    },

    bindControls() {
      document.getElementById('fc-keys-all').addEventListener('click', () => {
        for (let i = 0; i < 12; i++) this.selectedKeys.add(i);
        this.renderFilterGrids();
        this.rebuildDeck();
      });
      document.getElementById('fc-keys-clear').addEventListener('click', () => {
        this.selectedKeys.clear();
        this.renderFilterGrids();
        this.rebuildDeck();
      });
      document.getElementById('fc-keys-toggle').addEventListener('click', (e) => {
        this.gridVisible.keys = !this.gridVisible.keys;
        e.target.textContent = this.gridVisible.keys ? 'Hide Grid' : 'Show Grid';
        document.getElementById('fc-keys-grid').classList.toggle('hidden', !this.gridVisible.keys);
      });

      document.getElementById('fc-types-all').addEventListener('click', () => {
        global.Theory.CHORD_TYPES.forEach(c => this.selectedTypes.add(c.id));
        this.renderFilterGrids();
        this.rebuildDeck();
      });
      document.getElementById('fc-types-clear').addEventListener('click', () => {
        this.selectedTypes.clear();
        this.renderFilterGrids();
        this.rebuildDeck();
      });
      document.getElementById('fc-types-toggle').addEventListener('click', (e) => {
        this.gridVisible.types = !this.gridVisible.types;
        e.target.textContent = this.gridVisible.types ? 'Hide Grid' : 'Show Grid';
        document.getElementById('fc-types-grid').classList.toggle('hidden', !this.gridVisible.types);
      });

      document.getElementById('fc-voicings-clear').addEventListener('click', () => {
        this.selectedVoicing = null;
        this.renderFilterGrids();
        this.rebuildDeck();
      });
      document.getElementById('fc-voicings-toggle').addEventListener('click', (e) => {
        this.gridVisible.voicings = !this.gridVisible.voicings;
        e.target.textContent = this.gridVisible.voicings ? 'Hide Grid' : 'Show Grid';
        document.getElementById('fc-voicings-grid').classList.toggle('hidden', !this.gridVisible.voicings);
      });

      document.getElementById('fc-dir-n2c').addEventListener('click', () => {
        this.direction = 'notes_to_chord';
        this.answerShown = false;
        this.userNotes.clear();
        this.renderCard();
      });
      document.getElementById('fc-dir-c2n').addEventListener('click', () => {
        this.direction = 'chord_to_notes';
        this.answerShown = false;
        this.userNotes.clear();
        this.renderCard();
      });
      document.getElementById('fc-review-only').addEventListener('click', () => {
        this.useReviewOnly = !this.useReviewOnly;
        this.rebuildDeck();
      });

      document.getElementById('fc-play').addEventListener('click', () => this.playCurrent());
      document.getElementById('fc-mark-review').addEventListener('click', () => this.toggleReviewCurrent());
      document.getElementById('fc-add-deck').addEventListener('click', () => this.addCurrentToMyDeck());
      document.getElementById('fc-prev').addEventListener('click', () => this.step(-1));
      document.getElementById('fc-next').addEventListener('click', () => this.step(1));
      document.getElementById('fc-shuffle').addEventListener('click', () => this.shuffleDeck());
      document.getElementById('fc-toggle-ans').addEventListener('click', () => {
        this.answerShown = !this.answerShown;
        this.renderCard();
      });
      document.getElementById('fc-check').addEventListener('click', () => this.checkBuild());
      document.getElementById('fc-clear-keys').addEventListener('click', () => {
        this.userNotes.clear();
        this.setFeedback('', '');
        this.renderCard();
      });
    },

    renderFilterGrids() {
      const useSym = global.AppState.useSymbols;

      // Keys Grid
      const kGrid = document.getElementById('fc-keys-grid');
      kGrid.innerHTML = '';
      global.Theory.DISPLAY_KEYS.forEach((label, pc) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip' + (this.selectedKeys.has(pc) ? ' selected' : '');
        b.textContent = label;
        b.addEventListener('click', () => {
          if (this.selectedKeys.has(pc)) this.selectedKeys.delete(pc);
          else this.selectedKeys.add(pc);
          this.renderFilterGrids();
          this.rebuildDeck();
        });
        kGrid.appendChild(b);
      });
      document.getElementById('fc-keys-count').textContent = `${this.selectedKeys.size} / 12`;

      // Chord Types Grid (grouped)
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
        b.className = 'chip' + (this.selectedTypes.has(c.id) ? ' selected' : '');
        b.textContent = global.Theory.chipLabelForChord(c, useSym);
        b.title = c.name;
        b.addEventListener('click', () => {
          if (this.selectedTypes.has(c.id)) this.selectedTypes.delete(c.id);
          else this.selectedTypes.add(c.id);
          this.renderFilterGrids();
          this.rebuildDeck();
        });
        tGrid.appendChild(b);
      });
      document.getElementById('fc-types-count').textContent = `${this.selectedTypes.size} / ${global.Theory.CHORD_TYPES.length}`;

      // Voicings Grid (Single-Select)
      const vGrid = document.getElementById('fc-voicings-grid');
      vGrid.innerHTML = '';
      VOICING_OPTS.forEach(v => {
        const isSelected = this.selectedVoicing === v.id;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip' + (isSelected ? ' bass-selected' : '');
        b.textContent = v.label;
        b.addEventListener('click', () => {
          this.selectedVoicing = isSelected ? null : v.id;
          this.renderFilterGrids();
          this.rebuildDeck();
        });
        vGrid.appendChild(b);
      });
      const activeObj = VOICING_OPTS.find(v => v.id === this.selectedVoicing);
      document.getElementById('fc-voicings-count').textContent = activeObj ? activeObj.label : 'Default: Root';
    },

    _bassForVoicing(rootPc, chordId, vId) {
      const ivs = global.Theory.CHORD_BY_ID[chordId].intervals;
      if (vId === 'root') return null;
      if (vId === 'inv1' && ivs.length >= 2) return (rootPc + ivs[1]) % 12;
      if (vId === 'inv2' && ivs.length >= 3) return (rootPc + ivs[2]) % 12;
      if (vId === 'inv3' && ivs.length >= 4) return (rootPc + ivs[3]) % 12;
      if (vId === 'slash') {
        // Real Jazz Slash external bass (never duplicates 1st/2nd/3rd inversion):
        // - Minor-3rd chords (e.g., Fm7 -> Fm7/Bb = Bb9sus4, Dm7 -> Dm7/G = G9sus4): use 4th (+5)
        // - Sus2 chords (which already contain +2): use 4th (+5)
        // - Major / Dominant / Sus4 / Aug chords (e.g., F -> F/G = G9sus4, C -> C/D): use 2nd (+2)
        const hasMinor3 = ivs.includes(3);
        const hasSus2 = ivs.includes(2);
        const offset = (hasMinor3 || hasSus2) ? 5 : 2;
        return (rootPc + offset) % 12;
      }
      return null;
    },

    rebuildDeck() {
      const reviewBtn = document.getElementById('fc-review-only');
      reviewBtn.classList.toggle('active-pill', this.useReviewOnly);
      reviewBtn.textContent = `★ Review Pile (${global.AppState.reviewPile.length})`;

      if (this.useReviewOnly) {
        this.deck = global.AppState.reviewPile.map(c => Object.assign({}, c));
      } else {
        const keys = Array.from(this.selectedKeys);
        const types = Array.from(this.selectedTypes);
        const voicing = this.selectedVoicing || 'root';
        const list = [];
        keys.forEach(k => {
          types.forEach(t => {
            const bassPc = this._bassForVoicing(k, t, voicing);
            if (voicing !== 'root' && bassPc === null) return;
            list.push({ rootPc: k, chordId: t, bassPc });
          });
        });
        this.deck = list;
      }

      this.idx = 0;
      this.answerShown = false;
      this.userNotes.clear();
      document.getElementById('fc-deck-counter').textContent = `Filter Matches: ${this.deck.length}`;
      this.setFeedback('', '');
      this.renderCard();
    },

    setFeedback(msg, cls) {
      const el = document.getElementById('fc-feedback');
      el.textContent = msg;
      el.className = 'feedback-banner' + (cls ? ' ' + cls : '');
    },

    _cardKey(c) {
      return `${c.rootPc}|${c.chordId}|${c.bassPc === null || c.bassPc === undefined ? 'none' : c.bassPc}`;
    },

    renderCard() {
      document.getElementById('fc-dir-n2c').classList.toggle('active-pill', this.direction === 'notes_to_chord');
      document.getElementById('fc-dir-c2n').classList.toggle('active-pill', this.direction === 'chord_to_notes');
      document.getElementById('fc-check').style.display = this.direction === 'chord_to_notes' ? '' : 'none';
      document.getElementById('fc-clear-keys').style.display = this.direction === 'chord_to_notes' ? '' : 'none';

      const promptEl = document.getElementById('fc-prompt');
      const subEl = document.getElementById('fc-sub');
      const revBtn = document.getElementById('fc-mark-review');

      if (!this.deck.length) {
        if (this.useReviewOnly) {
          promptEl.textContent = 'Your Review Pile is empty';
          subEl.textContent = 'Mark any flashcard with ☆ Mark for Review to practice it here.';
        } else if (this.selectedKeys.size && this.selectedTypes.size && this.selectedVoicing === 'inv3') {
          promptEl.textContent = '3rd Inversion requires a 4-note chord';
          subEl.textContent = 'Pick a 6th, 7th, 9th, or 13th chord (or switch voicing) to generate cards.';
        } else {
          promptEl.textContent = 'Select at least 1 Key & 1 Chord Type above';
          subEl.textContent = 'All filters start deselected so you practice only what you pick.';
        }
        revBtn.textContent = '☆ Mark for Review';
        this.piano.setNotes([], null, false);
        return;
      }

      const card = this.deck[this.idx];
      const useSym = global.AppState.useSymbols;
      const name = global.Theory.formatChordName(card.rootPc, card.chordId, card.bassPc, useSym);
      const midi = global.Theory.buildChordMidi(card.rootPc, card.chordId, 4, card.bassPc, 3);
      const bassMidi = (card.bassPc !== null && card.bassPc !== undefined) ? midi[0] : null;
      const preferFlat = global.Theory.FLAT_KEY_PCS.has(card.rootPc);

      const inReview = global.AppState.reviewPile.some(r => this._cardKey(r) === this._cardKey(card));
      revBtn.textContent = inReview ? '★ In Review Pile' : '☆ Mark for Review';
      revBtn.classList.toggle('btn-amber', inReview);

      if (this.direction === 'notes_to_chord') {
        this.piano.setNotes(midi, bassMidi, preferFlat);
        if (this.answerShown) {
          promptEl.textContent = name;
          const noteNames = midi.map(m => global.Theory.midiToName(m, preferFlat)).join(' – ');
          subEl.textContent = `Card ${this.idx + 1} of ${this.deck.length}  ·  ${noteNames}  ·  Formula: ${global.Theory.getFormula(card.chordId)}`;
        } else {
          promptEl.textContent = `Identify Chord (${this.idx + 1} / ${this.deck.length})`;
          subEl.textContent = 'Look at the highlighted keys (or tap ▶ Play Chord), then click Show Answer.';
        }
      } else {
        promptEl.textContent = `Build: ${name}`;
        if (this.answerShown) {
          this.piano.setNotes(midi, bassMidi, preferFlat);
          const noteNames = midi.map(m => global.Theory.midiToName(m, preferFlat)).join(' – ');
          subEl.textContent = `Answer: ${noteNames} — tap Show/Hide Answer to hide and try again.`;
        } else {
          const userArr = Array.from(this.userNotes).sort((a, b) => a - b);
          this.piano.setNotes(userArr, userArr.length ? userArr[0] : null, preferFlat, { mode: 'exact' });
          subEl.textContent = `Card ${this.idx + 1} of ${this.deck.length}  ·  Tap keys on the piano, then click Check Answer.`;
        }
      }
    },

    onKeyTap(midi) {
      if (this.direction !== 'chord_to_notes' || !this.deck.length) return;
      if (this.userNotes.has(midi)) this.userNotes.delete(midi);
      else this.userNotes.add(midi);
      this.answerShown = false;
      this.renderCard();
    },

    checkBuild() {
      if (!this.deck.length || this.direction !== 'chord_to_notes') return;
      if (!this.userNotes.size) {
        this.setFeedback('Tap the keys for this chord first.', 'warn');
        return;
      }
      const card = this.deck[this.idx];
      const target = global.Theory.buildChordMidi(card.rootPc, card.chordId, 4, card.bassPc, 3);
      const targetPcs = new Set(target.map(m => m % 12));
      const userArr = Array.from(this.userNotes).sort((a, b) => a - b);
      const userPcs = new Set(userArr.map(m => m % 12));

      const samePcs = targetPcs.size === userPcs.size && [...targetPcs].every(p => userPcs.has(p));
      if (samePcs) {
        if (card.bassPc !== null && card.bassPc !== undefined && (userArr[0] % 12) !== card.bassPc) {
          this.setFeedback('Right chord tones, but check your lowest bass note!', 'warn');
        } else {
          this.setFeedback('Correct! Stay here to replay or click Next Card ▶ when ready.', 'ok');
          global.PianoAudio.playNotes(userArr, { duration: 1.4 });
        }
      } else {
        this.setFeedback('Not quite — adjust your keys or tap Show / Hide Answer to inspect.', 'err');
      }
    },

    playCurrent() {
      if (!this.deck.length) return;
      const c = this.deck[this.idx];
      const midi = global.Theory.buildChordMidi(c.rootPc, c.chordId, 4, c.bassPc, 3);
      global.PianoAudio.playNotes(midi, { duration: 1.4 });
    },

    step(delta) {
      if (!this.deck.length) return;
      this.idx = (this.idx + delta + this.deck.length) % this.deck.length;
      this.answerShown = false;
      this.userNotes.clear();
      this.setFeedback('', '');
      this.renderCard();
    },

    shuffleDeck() {
      if (this.deck.length < 2) return;
      for (let i = this.deck.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [this.deck[i], this.deck[j]] = [this.deck[j], this.deck[i]];
      }
      this.idx = 0;
      this.answerShown = false;
      this.userNotes.clear();
      this.setFeedback('Deck shuffled.', 'ok');
      this.renderCard();
    },

    toggleReviewCurrent() {
      if (!this.deck.length) return;
      const card = this.deck[this.idx];
      const key = this._cardKey(card);
      const existingIdx = global.AppState.reviewPile.findIndex(r => this._cardKey(r) === key);
      if (existingIdx >= 0) {
        global.AppState.reviewPile.splice(existingIdx, 1);
      } else {
        global.AppState.reviewPile.push(Object.assign({}, card));
      }
      global.AppState.save();
      document.getElementById('fc-review-only').textContent = `★ Review Pile (${global.AppState.reviewPile.length})`;
      this.renderCard();
    },

    syncActiveDeckLabel() {
      const badge = document.getElementById('fc-active-deck-badge');
      const btn = document.getElementById('fc-add-deck');
      const decks = global.AppState && global.AppState.decks;
      let dIdx = 0;
      if (global.DecksModule && typeof global.DecksModule.deckIdx === 'number') {
        dIdx = global.DecksModule.deckIdx;
      } else if (global.AppState && typeof global.AppState.activeDeckIdx === 'number') {
        dIdx = global.AppState.activeDeckIdx;
      }
      const activeDeck = (decks && decks[dIdx]) ? decks[dIdx] : null;
      if (badge && activeDeck) {
        const count = Array.isArray(activeDeck.cards) ? activeDeck.cards.length : 0;
        badge.textContent = `Target Deck: ${activeDeck.name} (${count} card${count === 1 ? '' : 's'})`;
      }
      if (btn && activeDeck) {
        btn.title = `Add current chord to "${activeDeck.name}" in 6. My Decks`;
      }
    },

    addCurrentToMyDeck() {
      if (!this.deck.length) {
        this.setFeedback('Select at least 1 Key & 1 Chord Type above first to create a chord.', 'warn');
        return;
      }
      const card = this.deck[this.idx];
      const beatsEl = document.getElementById('fc-add-beats');
      const beats = beatsEl ? (Number(beatsEl.value) || 4) : 4;
      global.DecksModule.addCardToActiveDeck({
        rootPc: card.rootPc,
        chordId: card.chordId,
        bassPc: card.bassPc === undefined ? null : card.bassPc,
        beats
      });
      const activeDeck = global.AppState.decks[global.DecksModule.deckIdx];
      const name = global.Theory.formatChordName(card.rootPc, card.chordId, card.bassPc, global.AppState.useSymbols);
      this.setFeedback(`Added ${name} (${beats} beats) to "${activeDeck.name}" (${activeDeck.cards.length} chords).`, 'ok');
    },

    refreshNotation() {
      this.renderFilterGrids();
      this.renderCard();
    }
  };

  global.FlashcardsModule = FlashcardsModule;
})(window);
