/* Mode 1: Flipping Deck Flashcards — Bass & Treble Clef with Lockable Song Key Signatures Front, Chord Symbol & Notation Back */
(function (global) {
  'use strict';

  const SHARP_ORDER = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];
  const FLAT_ORDER  = ['B', 'E', 'A', 'D', 'G', 'C', 'F'];
  const LETTER_IDX  = { C: 0, D: 1, E: 2, F: 3, G: 4, A: 5, B: 6 };

  // Standard engraved key signature octaves for Treble & Bass clefs
  const KEYSIG_OCT = {
    treble: {
      sharp: { F: 5, C: 5, G: 5, D: 5, A: 4, E: 5, B: 4 },
      flat:  { B: 4, E: 5, A: 4, D: 5, G: 4, C: 5, F: 4 }
    },
    bass: {
      sharp: { F: 3, C: 3, G: 3, D: 3, A: 2, E: 3, B: 2 },
      flat:  { B: 2, E: 3, A: 2, D: 3, G: 2, C: 3, F: 2 }
    }
  };

  // Key signatures by root pitch class (0..11) for Major & Minor keys
  const MAJOR_KEYS = [
    { label: 'C Major',  type: 'none',  count: 0 },
    { label: 'D♭ Major', type: 'flat',  count: 5 },
    { label: 'D Major',  type: 'sharp', count: 2 },
    { label: 'E♭ Major', type: 'flat',  count: 3 },
    { label: 'E Major',  type: 'sharp', count: 4 },
    { label: 'F Major',  type: 'flat',  count: 1 },
    { label: 'F♯ Major', type: 'sharp', count: 6 },
    { label: 'G Major',  type: 'sharp', count: 1 },
    { label: 'A♭ Major', type: 'flat',  count: 4 },
    { label: 'A Major',  type: 'sharp', count: 3 },
    { label: 'B♭ Major', type: 'flat',  count: 2 },
    { label: 'B Major',  type: 'sharp', count: 5 }
  ];

  const MINOR_KEYS = [
    { label: 'C Minor',  type: 'flat',  count: 3 },
    { label: 'C♯ Minor', type: 'sharp', count: 4 },
    { label: 'D Minor',  type: 'flat',  count: 1 },
    { label: 'E♭ Minor', type: 'flat',  count: 6 },
    { label: 'E Minor',  type: 'sharp', count: 1 },
    { label: 'F Minor',  type: 'flat',  count: 4 },
    { label: 'F♯ Minor', type: 'sharp', count: 3 },
    { label: 'G Minor',  type: 'flat',  count: 2 },
    { label: 'G♯ Minor', type: 'sharp', count: 5 },
    { label: 'A Minor',  type: 'none',  count: 0 },
    { label: 'B♭ Minor', type: 'flat',  count: 5 },
    { label: 'B Minor',  type: 'sharp', count: 2 }
  ];

  const MINOR_CHORD_IDS = new Set(['min', 'm6', 'madd9', 'm7', 'm7b5', 'dim', 'dim7', 'mmaj7', 'm9']);

  const PC_TO_LETTER_SHARP = ['C', 'C', 'D', 'D', 'E', 'F', 'F', 'G', 'G', 'A', 'A', 'B'];
  const PC_TO_ACC_SHARP    = ['',  '♯', '',  '♯', '',  '',  '♯', '',  '♯', '',  '♯', ''];
  const PC_TO_LETTER_FLAT  = ['C', 'D', 'D', 'E', 'E', 'F', 'G', 'G', 'A', 'A', 'B', 'B'];
  const PC_TO_ACC_FLAT     = ['',  '♭', '',  '♭', '',  '',  '♭', '',  '♭', '',  '♭', ''];

  function buildKeySigObj(base) {
    const order = base.type === 'sharp' ? SHARP_ORDER : (base.type === 'flat' ? FLAT_ORDER : []);
    const letters = order.slice(0, base.count);
    const letterSet = new Set(letters);
    const symTxt = base.count === 0 ? '0♯/♭' : `${base.count}${base.type === 'sharp' ? '♯' : '♭'}`;
    return {
      label: base.label,
      shortDesc: `${base.label} (${symTxt})`,
      type: base.type,
      count: base.count,
      letters,
      letterSet
    };
  }

  function keySigFromSpec(spec, card) {
    if (spec && spec !== 'auto') {
      const parts = String(spec).split(':');
      const mode = parts[0];
      const pc = Number(parts[1]);
      if ((mode === 'maj' || mode === 'min') && pc >= 0 && pc <= 11) {
        const base = mode === 'min' ? MINOR_KEYS[pc] : MAJOR_KEYS[pc];
        return buildKeySigObj(base);
      }
    }
    const pc = ((card.rootPc || 0) % 12 + 12) % 12;
    const isMinor = MINOR_CHORD_IDS.has(card.chordId);
    const base = isMinor ? MINOR_KEYS[pc] : MAJOR_KEYS[pc];
    return buildKeySigObj(base);
  }

  function midiToStaffPosWithKeySig(midi, ks, preferFlat) {
    const oct = Math.floor(midi / 12) - 1;
    const pc = midi % 12;
    const useFlat = ks.type === 'flat' ? true : (ks.type === 'sharp' ? false : preferFlat);
    const letter = (useFlat ? PC_TO_LETTER_FLAT : PC_TO_LETTER_SHARP)[pc];
    const rawAcc = (useFlat ? PC_TO_ACC_FLAT : PC_TO_ACC_SHARP)[pc];
    const step = oct * 7 + LETTER_IDX[letter];

    // Compare against active key signature so in-key accidentals are clean and out-of-key tones show ♯ / ♭ / ♮
    let ksAcc = '';
    if (ks.letterSet.has(letter)) {
      ksAcc = ks.type === 'sharp' ? '♯' : '♭';
    }
    let displayAcc = '';
    if (rawAcc === ksAcc) {
      displayAcc = '';
    } else if (rawAcc === '' && ksAcc !== '') {
      displayAcc = '♮';
    } else {
      displayAcc = rawAcc;
    }

    return { step, letter, acc: displayAcc };
  }

  const DeckFlashcardsModule = {
    initialized: false,
    sourceKey: 'deck:0', // 'deck:<idx>' or 'review'
    keySigSpec: 'auto',  // 'auto' | 'maj:<0..11>' | 'min:<0..11>'
    reviewKeySigSpec: 'auto',
    cards: [],
    idx: 0,
    flipped: false,
    includeBassRoot: true,
    showFrontLabels: false,
    showKeySigLabel: false,
    showCGuides: true,
    editingOpen: false,
    piano: null,

    init() {
      this.piano = new global.PianoKeyboard(document.getElementById('df-piano'), {
        lowOct: 2,
        highOct: 5
      });
      this.populateKeySigDropdown();
      this.bindControls();
      this._midiMatchedLatch = false;
      if (global.MidiInput) {
        global.MidiInput.subscribe((evt) => this.handleMidiEvent(evt));
      }
      this.initialized = true;
      this.syncDecks(true);
    },

    handleMidiEvent(evt) {
      if (evt && evt.type === 'statechange') {
        this._midiKbdOverride = null;
        if (typeof this.syncKeyboardVisibility === 'function') this.syncKeyboardVisibility();
        if (!evt.connected) {
          const fb = document.getElementById('df-midi-feedback');
          if (fb) fb.style.display = 'none';
          this._midiMatchedLatch = false;
          return;
        }
      }
      const fb = document.getElementById('df-midi-feedback');
      if (!global.MidiInput || !global.MidiInput.isConnected()) {
        if (fb) fb.style.display = 'none';
        this._midiMatchedLatch = false;
        return;
      }
      if (!global.MidiInput.isTabActive('tab-deck-flashcards')) return;

      // Study Cards — check played MIDI chord against current flashcard
      if (!this.cards.length) {
        if (fb) fb.style.display = 'none';
        return;
      }
      const card = this.cards[Math.min(this.idx, this.cards.length - 1)];
      const v = this._resolveCardVoicing(card);
      const exactBass = (card.bassPc !== null && card.bassPc !== undefined && card.bassPc !== card.rootPc) ? card.bassPc : null;

      if (!evt.held || evt.held.size === 0) {
        this._midiMatchedLatch = false;
        if (fb) {
          fb.style.display = 'inline-block';
          fb.className = 'midi-pill';
          fb.textContent = '🎹 MIDI Ready — play the chord shown on the staff';
        }
        return;
      }

      const res = global.MidiInput.checkChordMatch(evt.held, v.allNotes, exactBass, v.preferFlat);
      if (fb) fb.style.display = 'inline-block';

      if (res.matched) {
        if (!this._midiMatchedLatch) {
          this._midiMatchedLatch = true;
          global.PianoAudio.playChime();
          if (!this.flipped) {
            this.flipped = true;
            this.renderFlipState();
          }
        }
        if (fb) {
          fb.className = 'midi-pill ok';
          fb.textContent = `🎹 ✔ Correct! ${v.symbolName} (${res.heldNames.join(' – ')})`;
        }
      } else {
        this._midiMatchedLatch = false;
        if (fb) {
          if (res.bassWrong) {
            fb.className = 'midi-pill warn';
            fb.textContent = `🎹 Almost! Put ${global.Theory.pcName(exactBass, v.preferFlat)} in the bass`;
          } else if (res.extraCount > 0) {
            fb.className = 'midi-pill err';
            fb.textContent = `🎹 Playing: ${res.heldNames.join(' – ')} (mismatch)`;
          } else {
            fb.className = 'midi-pill';
            fb.textContent = `🎹 Playing: ${res.heldNames.join(' – ')} (${res.matchedCount}/${res.totalRequired})`;
          }
        }
      }
    },

    populateKeySigDropdown() {
      const sel = document.getElementById('df-keysig-select');
      if (!sel) return;
      sel.innerHTML = '';

      const autoOpt = document.createElement('option');
      autoOpt.value = 'auto';
      autoOpt.textContent = 'Auto (Per Chord)';
      sel.appendChild(autoOpt);

      const majGroup = document.createElement('optgroup');
      majGroup.label = 'Lock to Major Key';
      MAJOR_KEYS.forEach((k, pc) => {
        const symTxt = k.count === 0 ? '0' : `${k.count}${k.type === 'sharp' ? '♯' : '♭'}`;
        const opt = document.createElement('option');
        opt.value = `maj:${pc}`;
        opt.textContent = `${k.label} (${symTxt})`;
        majGroup.appendChild(opt);
      });
      sel.appendChild(majGroup);

      const minGroup = document.createElement('optgroup');
      minGroup.label = 'Lock to Minor Key';
      MINOR_KEYS.forEach((k, pc) => {
        const symTxt = k.count === 0 ? '0' : `${k.count}${k.type === 'sharp' ? '♯' : '♭'}`;
        const opt = document.createElement('option');
        opt.value = `min:${pc}`;
        opt.textContent = `${k.label} (${symTxt})`;
        minGroup.appendChild(opt);
      });
      sel.appendChild(minGroup);
    },

    _loadKeySigForCurrentSource() {
      if (this.sourceKey === 'review') {
        this.keySigSpec = this.reviewKeySigSpec || 'auto';
      } else {
        const idx = Number((this.sourceKey || 'deck:0').split(':')[1]) || 0;
        const deck = global.AppState.decks[idx];
        this.keySigSpec = (deck && deck.keySig) ? deck.keySig : 'auto';
      }
      const sel = document.getElementById('df-keysig-select');
      if (sel) sel.value = this.keySigSpec;
    },

    _saveKeySigForCurrentSource(spec) {
      this.keySigSpec = spec || 'auto';
      if (this.sourceKey === 'review') {
        this.reviewKeySigSpec = this.keySigSpec;
      } else {
        const idx = Number((this.sourceKey || 'deck:0').split(':')[1]) || 0;
        const deck = global.AppState.decks[idx];
        if (deck) {
          deck.keySig = this.keySigSpec;
          global.AppState.save();
        }
      }
    },

    bindControls() {
      document.getElementById('df-deck-select').addEventListener('change', (e) => {
        this.sourceKey = e.target.value;
        if (global.AppState) {
          global.AppState.activeFlashcardSource = this.sourceKey;
          global.AppState.save();
        }
        const isReview = this.sourceKey === 'review';
        const renameBtn = document.getElementById('df-rename-deck');
        const delBtn = document.getElementById('df-del-deck');
        if (renameBtn) renameBtn.disabled = isReview;
        if (delBtn) delBtn.disabled = isReview;
        this._loadKeySigForCurrentSource();
        this.loadCardsFromSource();
      });

      document.getElementById('df-keysig-select').addEventListener('change', (e) => {
        this._saveKeySigForCurrentSource(e.target.value);
        this.renderCard();
      });

      document.getElementById('df-voicing-mode').addEventListener('click', (e) => {
        this.includeBassRoot = !this.includeBassRoot;
        e.target.classList.toggle('active-pill', this.includeBassRoot);
        e.target.textContent = this.includeBassRoot ? 'Staff: Grand (LH + RH)' : 'Staff: Treble Only';
        this.renderCard();
      });

      const dfBuildBtn = document.getElementById('df-build-chord-btn');
      if (dfBuildBtn) {
        dfBuildBtn.addEventListener('click', () => {
          if (!global.BuilderModal) return;
          let targetIdx = 0;
          if (this.sourceKey && this.sourceKey.startsWith('deck:')) {
            targetIdx = Number(this.sourceKey.split(':')[1]) || 0;
          } else {
            const firstFc = global.AppState.decks.findIndex(d => d && d.deckType === 'flashcard');
            targetIdx = firstFc >= 0 ? firstFc : (global.AppState.activeDeckIdx || 0);
          }
          global.BuilderModal.open('standard', targetIdx);
        });
      }

      document.getElementById('df-keysig-label-toggle').addEventListener('click', (e) => {
        this.showKeySigLabel = !this.showKeySigLabel;
        e.target.classList.toggle('active-pill', this.showKeySigLabel);
        e.target.textContent = this.showKeySigLabel ? 'Key Sig Label: ON' : 'Key Sig Label: OFF';
        this.renderCard();
      });

      document.getElementById('df-front-labels').addEventListener('click', (e) => {
        this.showFrontLabels = !this.showFrontLabels;
        e.target.classList.toggle('active-pill', this.showFrontLabels);
        e.target.textContent = this.showFrontLabels ? 'Front Note Labels: ON' : 'Front Note Labels: OFF';
        this.renderCard();
      });

      const cGuidesBtn = document.getElementById('df-c-guides');
      if (cGuidesBtn) {
        cGuidesBtn.addEventListener('click', (e) => {
          this.showCGuides = !this.showCGuides;
          e.target.classList.toggle('active-pill', this.showCGuides);
          e.target.textContent = this.showCGuides ? 'C1–C7 Guides: ON' : 'C1–C7 Guides: OFF';
          this.renderCard();
        });
      }

      document.getElementById('df-flip-scene').addEventListener('click', () => {
        if (!this.cards.length) return;
        this.flipped = !this.flipped;
        this.renderFlipState();
      });

      document.getElementById('df-flip-btn').addEventListener('click', () => {
        if (!this.cards.length) return;
        this.flipped = !this.flipped;
        this.renderFlipState();
      });

      document.getElementById('df-prev').addEventListener('click', () => this.step(-1));
      document.getElementById('df-next').addEventListener('click', () => this.step(1));
      document.getElementById('df-shuffle').addEventListener('click', () => this.shuffleCards());
      document.getElementById('df-reset-order').addEventListener('click', () => this.loadCardsFromSource());

      global.bindInstantTap(document.getElementById('df-play-block'), () => {
        this.playCurrent('block');
      }, { stopPropagation: true });
      global.bindInstantTap(document.getElementById('df-play-arp'), () => {
        this.playCurrent('arp');
      }, { stopPropagation: true });

      const editBtn = document.getElementById('df-edit-btn');
      if (editBtn) {
        editBtn.addEventListener('click', () => this.toggleEditPanel());
      }
      const removeBtn = document.getElementById('df-remove-btn');
      if (removeBtn) {
        removeBtn.addEventListener('click', () => this.removeCurrentCard());
      }
      const editSaveBtn = document.getElementById('df-edit-save');
      if (editSaveBtn) {
        editSaveBtn.addEventListener('click', () => this.saveEditedCard());
      }
      const editCancelBtn = document.getElementById('df-edit-cancel');
      if (editCancelBtn) {
        editCancelBtn.addEventListener('click', () => this.closeEditPanel());
      }

      // Flashcard Deck Management (+ New Deck, Rename Deck, Delete Deck)
      const newDeckBtn = document.getElementById('df-new-deck');
      if (newDeckBtn) {
        newDeckBtn.addEventListener('click', () => {
          const name = prompt('New Flashcard Deck Name:', 'My Flashcard Deck');
          if (!name || !name.trim()) return;
          global.AppState.decks.push({ name: name.trim(), deckType: 'flashcard', cards: [] });
          const newIdx = global.AppState.decks.length - 1;
          this.sourceKey = `deck:${newIdx}`;
          global.AppState.activeFlashcardSource = this.sourceKey;
          global.AppState.save();
          this.syncDecks(true);
          if (global.FlashcardsModule && typeof global.FlashcardsModule.syncActiveDeckLabel === 'function') {
            global.FlashcardsModule.syncActiveDeckLabel();
          }
        });
      }

      const renameDeckBtn = document.getElementById('df-rename-deck');
      if (renameDeckBtn) {
        renameDeckBtn.addEventListener('click', () => {
          if (this.sourceKey === 'review') return;
          const idx = Number((this.sourceKey || '').split(':')[1]);
          const d = global.AppState.decks[idx];
          if (!d || d.deckType !== 'flashcard') return;
          const name = prompt('Rename Flashcard Deck:', d.name);
          if (!name || !name.trim()) return;
          d.name = name.trim();
          global.AppState.save();
          this.syncDecks(false);
          if (global.FlashcardsModule && typeof global.FlashcardsModule.syncActiveDeckLabel === 'function') {
            global.FlashcardsModule.syncActiveDeckLabel();
          }
        });
      }

      const delDeckBtn = document.getElementById('df-del-deck');
      if (delDeckBtn) {
        delDeckBtn.addEventListener('click', () => {
          if (this.sourceKey === 'review') return;
          const idx = Number((this.sourceKey || '').split(':')[1]);
          const d = global.AppState.decks[idx];
          if (!d || d.deckType !== 'flashcard') return;
          if (!confirm(`Delete flashcard deck "${d.name}"?`)) return;
          global.AppState.decks.splice(idx, 1);
          if (global.DecksModule && typeof global.DecksModule.deckIdx === 'number') {
            if (global.DecksModule.deckIdx > idx) global.DecksModule.deckIdx--;
            else if (global.DecksModule.deckIdx === idx) global.DecksModule.deckIdx = 0;
          }
          if (typeof global.AppState.activeDeckIdx === 'number') {
            if (global.AppState.activeDeckIdx > idx) global.AppState.activeDeckIdx--;
            else if (global.AppState.activeDeckIdx === idx) global.AppState.activeDeckIdx = 0;
          }
          this.sourceKey = '';
          global.AppState.save();
          this.syncDecks(true);
          if (global.DecksModule && typeof global.DecksModule.render === 'function') {
            global.DecksModule.render();
          }
          if (global.FlashcardsModule && typeof global.FlashcardsModule.syncActiveDeckLabel === 'function') {
            global.FlashcardsModule.syncActiveDeckLabel();
          }
        });
      }

      // Hideable Keyboard + Auto-Hide on MIDI + Larger Grand Staff Toggle (v53)
      const kbdBtn = document.getElementById('df-kbd-toggle');
      this._midiKbdOverride = null;
      const syncKeyboardVisibility = () => {
        const midiConn = Boolean(global.MidiInput && global.MidiInput.isConnected());
        const autoHide = !global.AppState || global.AppState.autoHideKeyboardOnMidi !== false;
        let show;
        if (midiConn && autoHide) {
          show = (typeof this._midiKbdOverride === 'boolean') ? this._midiKbdOverride : false;
        } else {
          show = !global.AppState || global.AppState.flashcardsShowKeyboard !== false;
        }
        const pianoEl = document.getElementById('df-piano');
        const cardsView = document.getElementById('df-cards-view');
        if (pianoEl) pianoEl.style.display = show ? '' : 'none';
        if (cardsView) cardsView.classList.toggle('df-staff-expanded', !show);
        if (kbdBtn) {
          kbdBtn.classList.toggle('active-pill', show);
          kbdBtn.textContent = show ? '🎹 Keyboard: ON' : (midiConn && autoHide && this._midiKbdOverride === null ? '🎹 Keyboard: Auto-Hidden' : '🎹 Keyboard: OFF');
        }
      };
      this.syncKeyboardVisibility = syncKeyboardVisibility;
      syncKeyboardVisibility();
      if (kbdBtn) {
        kbdBtn.addEventListener('click', () => {
          const midiConn = Boolean(global.MidiInput && global.MidiInput.isConnected());
          const autoHide = !global.AppState || global.AppState.autoHideKeyboardOnMidi !== false;
          if (midiConn && autoHide) {
            const curShow = (typeof this._midiKbdOverride === 'boolean') ? this._midiKbdOverride : false;
            this._midiKbdOverride = !curShow;
          } else if (global.AppState) {
            global.AppState.flashcardsShowKeyboard = !(global.AppState.flashcardsShowKeyboard !== false);
            global.AppState.save();
          }
          syncKeyboardVisibility();
        });
      }

      // Any-Key Flashcard Deck Generator (v52)
      const genToggle = document.getElementById('df-gen-toggle');
      const genPanel = document.getElementById('df-gen-panel');
      const genKeySel = document.getElementById('df-gen-key');
      const genTplSel = document.getElementById('df-gen-template');
      const genCreateBtn = document.getElementById('df-gen-create');
      const genCancelBtn = document.getElementById('df-gen-cancel');

      if (genKeySel && global.Theory && Array.isArray(global.Theory.DISPLAY_KEYS)) {
        genKeySel.innerHTML = '';
        global.Theory.DISPLAY_KEYS.forEach((k, i) => {
          const opt = document.createElement('option');
          opt.value = String(i);
          opt.textContent = k;
          genKeySel.appendChild(opt);
        });
      }
      if (genToggle && genPanel) {
        genToggle.addEventListener('click', () => {
          const open = genPanel.style.display === 'block';
          genPanel.style.display = open ? 'none' : 'block';
          genToggle.classList.toggle('active-pill', !open);
        });
      }
      if (genCancelBtn && genPanel) {
        genCancelBtn.addEventListener('click', () => {
          genPanel.style.display = 'none';
          if (genToggle) genToggle.classList.remove('active-pill');
        });
      }
      if (genCreateBtn && genKeySel && genTplSel) {
        genCreateBtn.addEventListener('click', () => {
          const rootPc = Number(genKeySel.value) || 0;
          const tpl = genTplSel.value || 'maj-triad-inv';
          this.generateKeyDeck(rootPc, tpl);
          if (genPanel) genPanel.style.display = 'none';
          if (genToggle) genToggle.classList.remove('active-pill');
        });
      }
    },

    generateKeyDeck(keyPc, templateId) {
      const T = global.Theory;
      const preferFlat = T.FLAT_KEY_PCS.has(keyPc);
      const keyName = T.pcName(keyPc, preferFlat);

      const buildInversionCards = (rootPc, chordId, intervals, invLabels) => {
        const useSym = global.AppState ? global.AppState.useSymbols : true;
        const baseChordName = T.formatChordName(rootPc, chordId, null, useSym);
        const rootMidi = 60 + rootPc; // C4..B4
        const baseNotes = intervals.map(iv => rootMidi + iv);
        const cards = [];
        for (let inv = 0; inv < intervals.length; inv++) {
          const rh = baseNotes.slice();
          for (let k = 0; k < inv; k++) rh[k] += 12;
          rh.sort((a, b) => a - b);
          // Keep treble staff comfortable (shift down an octave if average > G5)
          if (rh[rh.length - 1] > 81) {
            for (let i = 0; i < rh.length; i++) rh[i] -= 12;
          }
          const bassNote = rh[0] - 12;
          const bassPc = ((rh[0] % 12) + 12) % 12;
          const slashPart = inv === 0 ? '' : '/' + T.pcName(bassPc, T.FLAT_KEY_PCS.has(rootPc));
          const label = `${baseChordName}${slashPart} (${invLabels[inv]})`;
          cards.push({
            rootPc,
            chordId,
            bassPc: inv === 0 ? null : bassPc,
            beats: 4,
            customMidi: [bassNote, ...rh],
            customBass: [bassNote],
            customLabel: label
          });
        }
        return cards;
      };

      let deckName = '';
      let keySig = `maj:${keyPc}`;
      let cards = [];

      if (templateId === 'maj-triad-inv') {
        deckName = `${keyName} Major — Triad Inversions`;
        keySig = `maj:${keyPc}`;
        const degs = [
          { off: 0, id: 'maj', ivs: [0, 4, 7] },
          { off: 5, id: 'maj', ivs: [0, 4, 7] },
          { off: 7, id: 'maj', ivs: [0, 4, 7] },
          { off: 9, id: 'm',   ivs: [0, 3, 7] }
        ];
        degs.forEach(d => {
          cards.push(...buildInversionCards((keyPc + d.off) % 12, d.id, d.ivs, ['Root', '1st Inv', '2nd Inv']));
        });
      } else if (templateId === 'min-triad-inv') {
        deckName = `${keyName} Minor — Triad Inversions`;
        keySig = `min:${keyPc}`;
        const degs = [
          { off: 0, id: 'm',   ivs: [0, 3, 7] },
          { off: 5, id: 'm',   ivs: [0, 3, 7] },
          { off: 7, id: 'm',   ivs: [0, 3, 7] },
          { off: 7, id: 'maj', ivs: [0, 4, 7] }
        ];
        degs.forEach(d => {
          cards.push(...buildInversionCards((keyPc + d.off) % 12, d.id, d.ivs, ['Root', '1st Inv', '2nd Inv']));
        });
      } else if (templateId === 'seventh-inv') {
        deckName = `${keyName} Major — 7th Chord Inversions`;
        keySig = `maj:${keyPc}`;
        const degs = [
          { off: 0, id: 'maj7', ivs: [0, 4, 7, 11] },
          { off: 2, id: 'm7',   ivs: [0, 3, 7, 10] },
          { off: 7, id: '7',    ivs: [0, 4, 7, 10] }
        ];
        degs.forEach(d => {
          cards.push(...buildInversionCards((keyPc + d.off) % 12, d.id, d.ivs, ['Root', '1st Inv', '2nd Inv', '3rd Inv']));
        });
      } else if (templateId === 'diatonic-triads') {
        deckName = `${keyName} Major — Diatonic Triads (I–vii°)`;
        keySig = `maj:${keyPc}`;
        const scale = [
          { off: 0, id: 'maj' }, { off: 2, id: 'm' }, { off: 4, id: 'm' },
          { off: 5, id: 'maj' }, { off: 7, id: 'maj' }, { off: 9, id: 'm' }, { off: 11, id: 'dim' }
        ];
        cards = scale.map(s => ({ rootPc: (keyPc + s.off) % 12, chordId: s.id, bassPc: null, beats: 4 }));
      } else {
        deckName = `${keyName} Major — Diatonic 7ths (IΔ7–viiø7)`;
        keySig = `maj:${keyPc}`;
        const scale = [
          { off: 0, id: 'maj7' }, { off: 2, id: 'm7' }, { off: 4, id: 'm7' },
          { off: 5, id: 'maj7' }, { off: 7, id: '7' },  { off: 9, id: 'm7' }, { off: 11, id: 'm7b5' }
        ];
        cards = scale.map(s => ({ rootPc: (keyPc + s.off) % 12, chordId: s.id, bassPc: null, beats: 4 }));
      }

      global.AppState.decks.push({
        name: deckName,
        deckType: 'flashcard',
        keySig,
        cards
      });
      const newIdx = global.AppState.decks.length - 1;
      this.sourceKey = `deck:${newIdx}`;
      global.AppState.activeFlashcardSource = this.sourceKey;
      global.AppState.save();
      this.syncDecks(true);
      if (typeof global.syncAllBuilderDeckPickers === 'function') {
        global.syncAllBuilderDeckPickers();
      }
    },

    syncDecks(resetCards) {
      if (!this.initialized) return;
      const sel = document.getElementById('df-deck-select');
      if (!sel) return;
      const decks = (global.AppState && global.AppState.decks) ? global.AppState.decks : [];
      const reviewLen = (global.AppState && global.AppState.reviewPile) ? global.AppState.reviewPile.length : 0;

      const prevKey = this.sourceKey || (global.AppState && global.AppState.activeFlashcardSource) || '';
      sel.innerHTML = '';

      decks.forEach((d, i) => {
        if (d.deckType !== 'flashcard') return;
        const opt = document.createElement('option');
        opt.value = `deck:${i}`;
        opt.textContent = `🃏 ${d.name} (${d.cards.length} card${d.cards.length === 1 ? '' : 's'})`;
        sel.appendChild(opt);
      });

      const revOpt = document.createElement('option');
      revOpt.value = 'review';
      revOpt.textContent = `★ Review Pile (${reviewLen} card${reviewLen === 1 ? '' : 's'})`;
      sel.appendChild(revOpt);

      const validValues = Array.from(sel.options).map(o => o.value);
      if (validValues.includes(prevKey)) {
        this.sourceKey = prevKey;
      } else {
        this.sourceKey = validValues[0] || 'review';
      }
      sel.value = this.sourceKey;
      if (global.AppState) global.AppState.activeFlashcardSource = this.sourceKey;

      const isReview = this.sourceKey === 'review';
      const renameBtn = document.getElementById('df-rename-deck');
      const delBtn = document.getElementById('df-del-deck');
      if (renameBtn) renameBtn.disabled = isReview;
      if (delBtn) delBtn.disabled = isReview;

      this._loadKeySigForCurrentSource();

      if (resetCards || !this.cards.length) {
        this.loadCardsFromSource();
      } else {
        const srcList = this._getSourceCards();
        if (srcList.length !== this.cards.length) {
          this.loadCardsFromSource();
        } else {
          this.renderCard();
        }
      }
    },

    _getSourceArray() {
      if (this.sourceKey === 'review') {
        return global.AppState.reviewPile || [];
      }
      const idx = Number((this.sourceKey || 'deck:0').split(':')[1]) || 0;
      const deck = global.AppState.decks[idx];
      return (deck && Array.isArray(deck.cards)) ? deck.cards : [];
    },

    _getSourceCards() {
      return this._getSourceArray().map((c, origIdx) => Object.assign({}, c, { _origIdx: origIdx }));
    },

    closeEditPanel() {
      this.editingOpen = false;
      const panel = document.getElementById('df-edit-panel');
      if (panel) panel.style.display = 'none';
      const btn = document.getElementById('df-edit-btn');
      if (btn) btn.classList.remove('active-pill');
    },

    populateEditDropdowns() {
      const rSel = document.getElementById('df-edit-root');
      const tSel = document.getElementById('df-edit-type');
      const bSel = document.getElementById('df-edit-bass');
      if (!rSel || !tSel || !bSel) return;
      const useSym = global.AppState.useSymbols;
      rSel.innerHTML = '';
      bSel.innerHTML = '<option value="">None (Root)</option>';
      global.Theory.DISPLAY_KEYS.forEach((k, i) => {
        rSel.innerHTML += `<option value="${i}">${k}</option>`;
        bSel.innerHTML += `<option value="${i}">${k}</option>`;
      });
      tSel.innerHTML = '';
      global.Theory.CHORD_TYPES.forEach(c => {
        const lbl = global.Theory.chipLabelForChord(c, useSym);
        tSel.innerHTML += `<option value="${c.id}">${lbl} — ${c.name}</option>`;
      });
    },

    toggleEditPanel() {
      if (!this.cards.length) return;
      if (this.editingOpen) {
        this.closeEditPanel();
        return;
      }
      const card = this.cards[this.idx];
      this.populateEditDropdowns();
      document.getElementById('df-edit-root').value = String(card.rootPc || 0);
      document.getElementById('df-edit-type').value = card.chordId || 'maj';
      const hasBass = card.bassPc !== null && card.bassPc !== undefined && card.bassPc !== card.rootPc;
      document.getElementById('df-edit-bass').value = hasBass ? String(card.bassPc) : '';
      document.getElementById('df-edit-beats').value = String(card.beats || 4);
      const customNote = document.getElementById('df-edit-custom-note');
      if (customNote) {
        customNote.style.display = Array.isArray(card.customMidi) && card.customMidi.length ? '' : 'none';
      }
      this.editingOpen = true;
      const panel = document.getElementById('df-edit-panel');
      if (panel) panel.style.display = 'block';
      const btn = document.getElementById('df-edit-btn');
      if (btn) btn.classList.add('active-pill');
    },

    saveEditedCard() {
      if (!this.cards.length) return;
      const card = this.cards[this.idx];
      const srcArr = this._getSourceArray();
      const origIdx = typeof card._origIdx === 'number' ? card._origIdx : this.idx;
      if (origIdx < 0 || origIdx >= srcArr.length) return;

      const rootPc = Number(document.getElementById('df-edit-root').value) || 0;
      const chordId = document.getElementById('df-edit-type').value || 'maj';
      const bassVal = document.getElementById('df-edit-bass').value;
      const rawBass = bassVal === '' ? null : Number(bassVal);
      const bassPc = (rawBass === rootPc) ? null : rawBass;
      const beats = Number(document.getElementById('df-edit-beats').value) || 4;

      const updated = { rootPc, chordId, bassPc, beats };
      srcArr[origIdx] = updated;
      this.cards[this.idx] = Object.assign({}, updated, { _origIdx: origIdx });

      global.AppState.save();
      this.closeEditPanel();
      if (global.DecksModule && typeof global.DecksModule.render === 'function') {
        global.DecksModule.render();
      }
      this.renderCard();
    },

    removeCurrentCard() {
      if (!this.cards.length) return;
      const card = this.cards[this.idx];
      const v = this._resolveCardVoicing(card);
      const srcLabel = this.sourceKey === 'review'
        ? 'Review Pile'
        : ((global.AppState.decks[Number(this.sourceKey.split(':')[1]) || 0] || {}).name || 'this deck');
      if (!confirm(`Remove "${v.symbolName}" from ${srcLabel}?`)) return;

      const srcArr = this._getSourceArray();
      const origIdx = typeof card._origIdx === 'number' ? card._origIdx : this.idx;
      if (origIdx >= 0 && origIdx < srcArr.length) {
        srcArr.splice(origIdx, 1);
      }

      // Remove from current view & reindex remaining _origIdx values
      this.cards.splice(this.idx, 1);
      this.cards.forEach(c => {
        if (typeof c._origIdx === 'number' && c._origIdx > origIdx) c._origIdx--;
      });
      if (this.idx >= this.cards.length) {
        this.idx = Math.max(0, this.cards.length - 1);
      }
      this.flipped = false;
      this.closeEditPanel();

      global.AppState.save();
      if (global.DecksModule && typeof global.DecksModule.render === 'function') {
        global.DecksModule.render();
      }
      this.syncDecks(false);
    },

    loadCardsFromSource() {
      this.cards = this._getSourceCards();
      this.idx = 0;
      this.flipped = false;
      this._midiMatchedLatch = false;
      this.closeEditPanel();
      this.renderCard();
    },

    step(delta) {
      if (!this.cards.length) return;
      this.idx = (this.idx + delta + this.cards.length) % this.cards.length;
      this.flipped = false;
      this._midiMatchedLatch = false;
      this.closeEditPanel();
      this.renderCard();
    },

    shuffleCards() {
      if (this.cards.length < 2) return;
      for (let i = this.cards.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [this.cards[i], this.cards[j]] = [this.cards[j], this.cards[i]];
      }
      this.idx = 0;
      this.flipped = false;
      this._midiMatchedLatch = false;
      this.closeEditPanel();
      this.renderCard();
    },

    _resolveCardVoicing(card) {
      const useSym = global.AppState.useSymbols;
      const ks = keySigFromSpec(this.keySigSpec, card);
      const preferFlat = ks.type === 'flat' ? true : (ks.type === 'sharp' ? false : global.Theory.FLAT_KEY_PCS.has(card.rootPc));
      const chordObj = global.Theory.CHORD_BY_ID[card.chordId];
      const symbolName = card.customLabel || global.Theory.formatChordName(card.rootPc, card.chordId, card.bassPc, useSym);
      const fullQuality = chordObj
        ? `${global.Theory.DISPLAY_KEYS[card.rootPc]} ${chordObj.name}`
        : symbolName;
      const formula = chordObj ? global.Theory.getFormula(card.chordId) : '';

      let allMidi = [];
      let bassMidi = [];

      if (Array.isArray(card.customMidi) && card.customMidi.length) {
        allMidi = Array.from(new Set(card.customMidi)).sort((a, b) => a - b);
        bassMidi = Array.isArray(card.customBass) && card.customBass.length
          ? card.customBass.slice()
          : allMidi.filter(m => m < 60);
        if (!this.includeBassRoot) {
          const trebleOnly = allMidi.filter(m => m >= 60);
          if (trebleOnly.length) {
            allMidi = trebleOnly;
            bassMidi = [];
          }
        }
      } else {
        const hasSlash = card.bassPc !== null && card.bassPc !== undefined && card.bassPc !== card.rootPc;
        const baseNotes = global.Theory.buildChordMidi(card.rootPc, card.chordId, 4, card.bassPc, 3);
        if (hasSlash) {
          if (!this.includeBassRoot) {
            const trebleOnly = baseNotes.filter(m => m >= 60);
            allMidi = trebleOnly.length ? trebleOnly : baseNotes;
            bassMidi = [];
          } else {
            allMidi = baseNotes;
            bassMidi = [baseNotes[0]];
          }
        } else if (this.includeBassRoot) {
          const lhRoot = 48 + card.rootPc; // C3..B3
          allMidi = Array.from(new Set([lhRoot, ...baseNotes])).sort((a, b) => a - b);
          bassMidi = [lhRoot];
        } else {
          allMidi = baseNotes;
          bassMidi = [];
        }
      }

      const trebleNotes = allMidi.filter(m => m >= 60);
      const bassNotes = allMidi.filter(m => m < 60);

      return { symbolName, fullQuality, formula, preferFlat, ks, allMidi, bassMidi, trebleNotes, bassNotes };
    },

    playCurrent(style) {
      if (!this.cards.length) return;
      const v = this._resolveCardVoicing(this.cards[this.idx]);
      const opts = { duration: style === 'arp' ? 1.8 : 1.5, style: style || 'block', immediate: true };
      if (this.piano && typeof this.piano.playActiveChord === 'function') this.piano.playActiveChord(v.allMidi, opts);
      else global.PianoAudio.playNotes(v.allMidi, opts);
    },

    renderStaffSvg(v) {
      const hasTreble = v.trebleNotes.length > 0;
      const hasBass = v.bassNotes.length > 0;
      const showBoth = hasTreble && hasBass;
      const ks = v.ks;
      const guidesOn = Boolean(this.showCGuides);

      const W = 540;
      const stepPx = guidesOn ? 5.0 : 5.8;
      let H, trebleBottomY, bassBottomY;
      if (guidesOn) {
        if (showBoth) {
          H = 296;
          trebleBottomY = 118; // E4(30)=118 -> F5(38)=78, C7(49)=23, C4(28)=128
          bassBottomY   = 216; // G2(18)=216 -> A3(26)=176, C4(28)=166, C1(7)=271
        } else if (hasTreble) {
          H = 178;
          trebleBottomY = 136; // C7(49)=41, C6(42)=76, C5(35)=111, C4(28)=146
          bassBottomY   = 136;
        } else {
          H = 178;
          trebleBottomY = 82;
          bassBottomY   = 82;  // C4(28)=32, C3(21)=67, C2(14)=102, C1(7)=137
        }
      } else {
        H = showBoth ? 236 : 148;
        trebleBottomY = showBoth ? 94 : 104;
        bassBottomY   = showBoth ? 194 : 104;
      }

      const leftBarX = 36;
      const rightBarX = guidesOn ? 474 : (W - 20);

      const yForTreble = (step) => trebleBottomY - (step - 30) * stepPx;
      const yForBass   = (step) => bassBottomY   - (step - 18) * stepPx;

      let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" class="df-staff-svg" style="height:auto;display:block;margin:0 auto;">`;

      const topBarY = (hasTreble ? trebleBottomY : bassBottomY) - 4 * (stepPx * 2);
      const botBarY = hasBass ? bassBottomY : trebleBottomY;

      s += `<line x1="${leftBarX}" y1="${topBarY}" x2="${leftBarX}" y2="${botBarY}" stroke="#0f172a" stroke-width="2.6"/>`;
      s += `<line x1="${rightBarX}" y1="${topBarY}" x2="${rightBarX}" y2="${botBarY}" stroke="#0f172a" stroke-width="2"/>`;

      const drawKeySignature = (clef) => {
        if (!ks || ks.count === 0) return;
        const sym = ks.type === 'sharp' ? '♯' : '♭';
        const octMap = KEYSIG_OCT[clef][ks.type];
        const yFn = clef === 'treble' ? yForTreble : yForBass;
        const startX = 94;
        const spacing = 13.5;
        ks.letters.forEach((letName, idx) => {
          const oct = octMap[letName];
          const step = oct * 7 + LETTER_IDX[letName];
          const y = yFn(step);
          const x = startX + idx * spacing;
          const yOff = ks.type === 'sharp' ? 6.0 : 5.0;
          s += `<text x="${x}" y="${y + yOff}" font-size="${guidesOn ? 18 : 20}" font-weight="800" fill="#0f172a" font-family="serif">${sym}</text>`;
        });
      };

      if (hasTreble) {
        for (let i = 0; i < 5; i++) {
          const y = trebleBottomY - i * (stepPx * 2);
          s += `<line x1="${leftBarX}" y1="${y}" x2="${rightBarX}" y2="${y}" stroke="#334155" stroke-width="1.25"/>`;
        }
        s += `<text x="44" y="${trebleBottomY - 5}" font-size="${guidesOn ? 48 : 56}" fill="#0f172a" font-family="serif">𝄞</text>`;
        drawKeySignature('treble');
      }

      if (hasBass) {
        for (let i = 0; i < 5; i++) {
          const y = bassBottomY - i * (stepPx * 2);
          s += `<line x1="${leftBarX}" y1="${y}" x2="${rightBarX}" y2="${y}" stroke="#334155" stroke-width="1.25"/>`;
        }
        s += `<text x="44" y="${bassBottomY - 10}" font-size="${guidesOn ? 38 : 44}" fill="#0f172a" font-family="serif">𝄢</text>`;
        drawKeySignature('bass');
      }

      const chordBaseX = Math.max(guidesOn ? 255 : 275, 110 + ks.count * 13.5 + 78);

      // C1–C7 Octave Reference Indicators next to the staff & off-staff ledger zones
      if (guidesOn) {
        const noteYs = [];
        v.trebleNotes.forEach(m => {
          noteYs.push(yForTreble(midiToStaffPosWithKeySig(m, ks, v.preferFlat).step));
        });
        v.bassNotes.forEach(m => {
          noteYs.push(yForBass(midiToStaffPosWithKeySig(m, ks, v.preferFlat).step));
        });

        const cMarkers = [];
        if (hasTreble) {
          cMarkers.push(
            { label: 'C7', y: yForTreble(49), offStaff: true },
            { label: 'C6', y: yForTreble(42), offStaff: true },
            { label: 'C5', y: yForTreble(35), offStaff: false }
          );
        }
        if (showBoth) {
          cMarkers.push({ label: 'C4', y: Math.round((yForTreble(28) + yForBass(28)) / 2), offStaff: true });
        } else if (hasTreble) {
          cMarkers.push({ label: 'C4', y: yForTreble(28), offStaff: true });
        } else if (hasBass) {
          cMarkers.push({ label: 'C4', y: yForBass(28), offStaff: true });
        }
        if (hasBass) {
          cMarkers.push(
            { label: 'C3', y: yForBass(21), offStaff: false },
            { label: 'C2', y: yForBass(14), offStaff: true },
            { label: 'C1', y: yForBass(7),  offStaff: true }
          );
        }

        cMarkers.forEach((m) => {
          const isNear = noteYs.some(ny => Math.abs(ny - m.y) <= (stepPx * 4.2));
          const strokeCol = isNear ? '#0284c7' : '#94a3b8';
          const pillFill  = isNear ? '#0284c7' : (m.offStaff ? '#e2e8f0' : '#f1f5f9');
          const pillStroke = isNear ? '#0369a1' : '#94a3b8';
          const textCol   = isNear ? '#ffffff' : '#334155';

          if (m.offStaff) {
            s += `<line x1="${chordBaseX + 26}" y1="${m.y}" x2="${rightBarX + 8}" y2="${m.y}" stroke="${strokeCol}" stroke-width="${isNear ? '1.3' : '1'}" stroke-dasharray="3 4" opacity="${isNear ? '0.85' : '0.55'}"/>`;
          } else {
            s += `<line x1="${rightBarX}" y1="${m.y}" x2="${rightBarX + 8}" y2="${m.y}" stroke="${strokeCol}" stroke-width="1.3"/>`;
          }

          s += `<rect x="${rightBarX + 9}" y="${m.y - 8.5}" width="32" height="17" rx="5" fill="${pillFill}" stroke="${pillStroke}" stroke-width="1"/>`;
          s += `<text x="${rightBarX + 25}" y="${m.y + 3.8}" text-anchor="middle" font-size="10.5" font-weight="800" fill="${textCol}">${m.label}</text>`;
        });
      }

      const drawClefNotes = (midiList, clef, color) => {
        const items = midiList
          .map(m => Object.assign({ midi: m }, midiToStaffPosWithKeySig(m, ks, v.preferFlat)))
          .sort((a, b) => a.step - b.step);

        let prevStep = -999;
        let shifted = false;
        let accCol = 0;

        items.forEach((it, idx) => {
          const y = clef === 'treble' ? yForTreble(it.step) : yForBass(it.step);
          shifted = (it.step - prevStep === 1 && !shifted);
          const nx = chordBaseX + (shifted ? 14 : 0);
          prevStep = it.step;

          const minLine = clef === 'treble' ? 30 : 18;
          const maxLine = clef === 'treble' ? 38 : 26;
          if (it.step < minLine) {
            for (let st = minLine - 2; st >= it.step; st -= 2) {
              const ly = clef === 'treble' ? yForTreble(st) : yForBass(st);
              s += `<line x1="${nx - 13}" y1="${ly}" x2="${nx + 13}" y2="${ly}" stroke="#0f172a" stroke-width="1.4"/>`;
            }
          } else if (it.step > maxLine) {
            for (let st = maxLine + 2; st <= it.step; st += 2) {
              const ly = clef === 'treble' ? yForTreble(st) : yForBass(st);
              s += `<line x1="${nx - 13}" y1="${ly}" x2="${nx + 13}" y2="${ly}" stroke="#0f172a" stroke-width="1.4"/>`;
            }
          }

          if (it.acc) {
            const ax = chordBaseX - 22 - (accCol % 2) * 15;
            accCol++;
            s += `<text x="${ax}" y="${y + 5.5}" font-size="${guidesOn ? 16 : 18}" font-weight="800" fill="${color}">${it.acc}</text>`;
          }

          s += `<ellipse cx="${nx}" cy="${y}" rx="${guidesOn ? 7.4 : 8.2}" ry="${guidesOn ? 5.2 : 5.8}" transform="rotate(-18 ${nx} ${y})" fill="${color}" stroke="#0f172a" stroke-width="1.2"/>`;

          if (this.showFrontLabels) {
            const lx = chordBaseX + 36 + (idx % 2) * 38;
            s += `<text x="${lx}" y="${y + 4}" font-size="11" font-weight="700" fill="${color}">${global.Theory.midiToName(it.midi, v.preferFlat)}</text>`;
          }
        });
      };

      if (hasTreble) drawClefNotes(v.trebleNotes, 'treble', '#0284c7');
      if (hasBass) drawClefNotes(v.bassNotes, 'bass', '#d97706');

      s += '</svg>';
      return s;
    },

    renderFlipState() {
      const cardInner = document.getElementById('df-flip-card');
      const flipBtn = document.getElementById('df-flip-btn');
      if (cardInner) cardInner.classList.toggle('is-flipped', this.flipped);
      if (flipBtn) flipBtn.textContent = this.flipped ? '🔄 Show Front (Staff)' : '🔄 Flip to Answer';

      if (!this.piano) return;
      if (!this.cards.length) {
        this.piano.setNotes([], [], false);
        return;
      }
      const v = this._resolveCardVoicing(this.cards[this.idx]);
      if (this.flipped) {
        this.piano.setNotes(v.allMidi, v.bassMidi, v.preferFlat);
      } else {
        this.piano.setNotes([], [], v.preferFlat);
      }
    },

    renderCard() {
      const counterEl = document.getElementById('df-counter');
      const frontStaffEl = document.getElementById('df-front-staff');
      const frontClefHint = document.getElementById('df-front-clef-hint');
      const frontKeyBadge = document.getElementById('df-front-keysig-badge');
      const backSymbolEl = document.getElementById('df-back-symbol');
      const backNameEl = document.getElementById('df-back-name');
      const backNotesEl = document.getElementById('df-back-notes');
      const backFormulaEl = document.getElementById('df-back-formula');

      if (!this.cards.length) {
        counterEl.textContent = '0 cards';
        frontClefHint.textContent = 'Empty Deck';
        if (frontKeyBadge) frontKeyBadge.style.display = 'none';
        frontStaffEl.innerHTML = '<div style="padding:32px 12px;color:#475569;font-weight:600;">This deck has no cards yet. Tap <strong>+ New Deck</strong> above or add chords from <strong>5. Chord Builder</strong>, <strong>6. Jazz Builder</strong>, or <strong>7. Harmony</strong>.</div>';
        backSymbolEl.textContent = 'No Cards';
        backNameEl.textContent = '';
        backNotesEl.textContent = '';
        backFormulaEl.textContent = '';
        this.flipped = false;
        this.closeEditPanel();
        const eb = document.getElementById('df-edit-btn');
        const rb = document.getElementById('df-remove-btn');
        if (eb) eb.disabled = true;
        if (rb) rb.disabled = true;
        this.renderFlipState();
        return;
      }

      const eb = document.getElementById('df-edit-btn');
      const rb = document.getElementById('df-remove-btn');
      if (eb) eb.disabled = false;
      if (rb) rb.disabled = false;
      this.idx = Math.min(this.idx, this.cards.length - 1);
      const card = this.cards[this.idx];
      const v = this._resolveCardVoicing(card);

      counterEl.textContent = `Card ${this.idx + 1} of ${this.cards.length}`;

      if (v.trebleNotes.length && v.bassNotes.length) {
        frontClefHint.textContent = 'Grand Staff · Bass & Treble Clefs';
      } else if (v.trebleNotes.length) {
        frontClefHint.textContent = 'Treble Clef';
      } else {
        frontClefHint.textContent = 'Bass Clef';
      }

      if (frontKeyBadge) {
        if (this.showKeySigLabel) {
          frontKeyBadge.textContent = `Key: ${v.ks.shortDesc}`;
          frontKeyBadge.style.display = 'inline-block';
        } else {
          frontKeyBadge.style.display = 'none';
        }
      }

      frontStaffEl.innerHTML = this.renderStaffSvg(v);

      const lockTag = this.keySigSpec !== 'auto' ? ' (Locked)' : '';
      backSymbolEl.textContent = v.symbolName;
      backNameEl.textContent = `${v.fullQuality} · Key Sig: ${v.ks.shortDesc}${lockTag}` + (card.beats ? ` · ${card.beats} beats` : '');

      const bassStr = v.bassNotes.length
        ? 'Bass: ' + v.bassNotes.map(m => global.Theory.midiToName(m, v.preferFlat)).join(' – ')
        : '';
      const trebleStr = v.trebleNotes.length
        ? 'Treble: ' + v.trebleNotes.map(m => global.Theory.midiToName(m, v.preferFlat)).join(' – ')
        : '';
      backNotesEl.textContent = [bassStr, trebleStr].filter(Boolean).join('   |   ');
      backFormulaEl.textContent = v.formula ? `Formula: ${v.formula}` : '';

      this.renderFlipState();
    }
  };

  global.DeckFlashcardsModule = DeckFlashcardsModule;
})(window);
