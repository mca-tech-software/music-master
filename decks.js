/* Mode 5: My Decks / Song Player + Local JSON Backup & Copy/Paste Modal */
(function (global) {
  'use strict';

  const DecksModule = {
    deckIdx: 0,
    cardIdx: 0,
    playing: false,
    timerId: null,
    beatTimerId: null,
    bpm: 90,
    style: 'block', // block | arp | pulse
    midiCaptureOn: false,
    midiCaptureAutoStep: false,
    midiCaptureBeats: 4,
    midiCaptureHeld: new Set(),
    midiCaptureReleased: true,
    midiCaptureHadNotes: false,
    midiCaptureUndoCount: 0,
    loop: true,
    autoStep: true,
    editingOpen: false,
    piano: null,
    _dragTimer: null,
    _dragState: null,
    _suppressClickUntil: 0,

    _getSongIndices() {
      const decks = (global.AppState && Array.isArray(global.AppState.decks)) ? global.AppState.decks : [];
      const out = [];
      decks.forEach((d, i) => {
        if (this.getDeckType(d) === 'song') out.push(i);
      });
      return out;
    },

    _ensureValidSongIdx() {
      let songIdxs = this._getSongIndices();
      if (!songIdxs.length) {
        global.AppState.decks.push({ name: 'My Song', deckType: 'song', cards: [] });
        global.AppState.save();
        songIdxs = this._getSongIndices();
      }
      if (!songIdxs.includes(this.deckIdx)) {
        this.deckIdx = songIdxs[0];
      }
      return this.deckIdx;
    },

    init() {
      this.deckIdx = (global.AppState && typeof global.AppState.activeDeckIdx === 'number')
        ? Math.min(global.AppState.activeDeckIdx, Math.max(0, global.AppState.decks.length - 1))
        : 0;
      this._ensureValidSongIdx();
      this.piano = new global.PianoKeyboard(document.getElementById('dk-piano'));
      this.populateAddControls();
      this.bindControls();
      this._midiMatchedLatch = false;
      if (global.MidiInput) {
        global.MidiInput.subscribe((evt) => this.handleMidiEvent(evt));
      }
      this.render();
    },

    _syncMidiCaptureUI() {
      const toggleBtn = document.getElementById('dk-midi-capture-toggle');
      const bar = document.getElementById('dk-midi-capture-bar');
      const autoBtn = document.getElementById('dk-capture-autostep');
      const undoBtn = document.getElementById('dk-capture-undo');
      const saveBtn = document.getElementById('dk-capture-commit');
      const previewEl = document.getElementById('dk-capture-preview');

      if (toggleBtn) {
        toggleBtn.classList.toggle('active-pill', this.midiCaptureOn);
        toggleBtn.textContent = this.midiCaptureOn ? '🎹 MIDI Capture: ON' : '🎹 MIDI Capture';
      }
      if (bar) bar.style.display = this.midiCaptureOn ? 'block' : 'none';
      if (autoBtn) {
        autoBtn.classList.toggle('active-pill', this.midiCaptureAutoStep);
        autoBtn.textContent = this.midiCaptureAutoStep ? 'Auto-Step: ON' : 'Auto-Step: OFF (Tap)';
      }
      if (undoBtn) undoBtn.disabled = this.midiCaptureUndoCount <= 0;

      const sorted = Array.from(this.midiCaptureHeld).sort((a, b) => a - b);
      if (saveBtn) saveBtn.disabled = sorted.length === 0;

      if (previewEl) {
        if (!sorted.length) {
          previewEl.textContent = 'Play any two-hand voicing on your MIDI keyboard (sustain pedal rolls supported)...';
        } else {
          const matches = global.Theory ? global.Theory.identifyChord(sorted, global.AppState.useSymbols) : [];
          const top = matches.length ? matches[0] : null;
          const preferFlat = top ? global.Theory.FLAT_KEY_PCS.has(top.rootPc) : false;
          const label = top ? top.name : (sorted.length === 1 ? global.Theory.midiToName(sorted[0], false) : 'Custom Voicing');
          const lh = sorted.filter(m => m < 60).map(m => global.Theory.midiToName(m, preferFlat));
          const rh = sorted.filter(m => m >= 60).map(m => global.Theory.midiToName(m, preferFlat));
          const handStr = [lh.length ? `LH: ${lh.join(' ')}` : '', rh.length ? `RH: ${rh.join(' ')}` : ''].filter(Boolean).join(' · ');
          previewEl.textContent = `Held: ${label}  (${handStr})`;
        }
      }
    },

    commitCapturedChord() {
      const sorted = Array.from(this.midiCaptureHeld).sort((a, b) => a - b);
      if (!sorted.length) return false;
      const matches = global.Theory ? global.Theory.identifyChord(sorted, global.AppState.useSymbols) : [];
      const top = matches.length ? matches[0] : null;
      const rootPc = top ? top.rootPc : (sorted[0] % 12);
      const chordId = top ? top.chordId : 'maj';
      const bassPc = top ? top.bassPc : null;
      const label = top ? top.name : (sorted.length === 1 ? global.Theory.midiToName(sorted[0], false) : 'Custom Voicing');
      const beats = this.midiCaptureBeats || 4;

      const card = {
        rootPc,
        chordId,
        bassPc,
        beats,
        customMidi: sorted.slice(),
        customBass: sorted[0],
        customLabel: label
      };
      this.addCardToActiveDeck(card);
      this.midiCaptureUndoCount++;
      this._setStatus(`Captured ${label} (${beats} beats · ${sorted.length} notes) into song!`);
      this._syncMidiCaptureUI();
      return true;
    },

    undoLastCapturedChord() {
      if (this.midiCaptureUndoCount <= 0) return;
      const deck = global.AppState.decks[this.deckIdx];
      if (!deck || !deck.cards.length) {
        this.midiCaptureUndoCount = 0;
        this._syncMidiCaptureUI();
        return;
      }
      deck.cards.pop();
      this.midiCaptureUndoCount = Math.max(0, this.midiCaptureUndoCount - 1);
      this.cardIdx = Math.max(0, Math.min(this.cardIdx, deck.cards.length - 1));
      global.AppState.save();
      this._setStatus('Undid last captured chord.');
      this.render();
      this._syncMidiCaptureUI();
    },

    handleMidiEvent(evt) {
      const fb = document.getElementById('dk-midi-feedback');
      if (!global.MidiInput || !global.MidiInput.isConnected()) {
        if (fb) fb.style.display = 'none';
        this._midiMatchedLatch = false;
        return;
      }
      if (!global.MidiInput.isTabActive('tab-decks')) return;

      if (this.midiCaptureOn) {
        if (evt.type === 'noteon') {
          if (this.midiCaptureReleased) {
            this.midiCaptureHeld.clear();
            this.midiCaptureReleased = false;
          }
          if (evt.held) evt.held.forEach(n => this.midiCaptureHeld.add(n));
          this.midiCaptureHadNotes = true;
          const sorted = Array.from(this.midiCaptureHeld).sort((a, b) => a - b);
          if (this.piano && sorted.length) {
            this.piano.setNotes(sorted, sorted[0], false);
          }
          this._syncMidiCaptureUI();
        } else if (evt.type === 'noteoff' || evt.type === 'sustainoff') {
          if (!evt.held || evt.held.size === 0) {
            this.midiCaptureReleased = true;
            if (this.midiCaptureAutoStep && this.midiCaptureHadNotes && this.midiCaptureHeld.size > 0) {
              this.midiCaptureHadNotes = false;
              this.commitCapturedChord();
            }
          }
          this._syncMidiCaptureUI();
        }
        return;
      }

      const deck = global.AppState.decks[this.deckIdx];
      if (!deck || !deck.cards.length) {
        if (fb) fb.style.display = 'none';
        return;
      }
      const cur = deck.cards[Math.min(this.cardIdx, deck.cards.length - 1)];
      const { name, midi } = this._cardDisplay(cur);
      const preferFlat = global.Theory.FLAT_KEY_PCS.has(cur.rootPc);
      const exactBass = (cur.bassPc !== null && cur.bassPc !== undefined && cur.bassPc !== cur.rootPc) ? cur.bassPc : null;

      if (!evt.held || evt.held.size === 0) {
        this._midiMatchedLatch = false;
        if (fb) {
          fb.style.display = 'inline-block';
          fb.className = 'midi-pill';
          fb.textContent = `🎹 MIDI Ready — play ${name}`;
        }
        return;
      }

      const res = global.MidiInput.checkChordMatch(evt.held, midi, exactBass, preferFlat);
      if (fb) fb.style.display = 'inline-block';

      if (res.matched) {
        if (!this._midiMatchedLatch) {
          this._midiMatchedLatch = true;
          global.PianoAudio.playChime();
        }
        if (fb) {
          fb.className = 'midi-pill ok';
          fb.textContent = `🎹 ✔ Matched ${name}! (${res.heldNames.join(' – ')})`;
        }
      } else {
        this._midiMatchedLatch = false;
        if (fb) {
          if (res.bassWrong) {
            fb.className = 'midi-pill warn';
            fb.textContent = `🎹 Almost! Put ${global.Theory.pcName(exactBass, preferFlat)} in the bass (${res.heldNames.join(' – ')})`;
          } else if (res.extraCount > 0) {
            fb.className = 'midi-pill err';
            fb.textContent = `🎹 Playing: ${res.heldNames.join(' – ')} (check chord tones)`;
          } else {
            fb.className = 'midi-pill';
            fb.textContent = `🎹 Playing: ${res.heldNames.join(' – ')} (${res.matchedCount}/${res.totalRequired})`;
          }
        }
      }
    },

    populateAddControls() {
      const rSel = document.getElementById('dk-add-root');
      const bSel = document.getElementById('dk-add-bass');
      rSel.innerHTML = '';
      bSel.innerHTML = '<option value="">No Slash Bass</option>';
      global.Theory.DISPLAY_KEYS.forEach((k, i) => {
        rSel.innerHTML += `<option value="${i}">${k}</option>`;
        bSel.innerHTML += `<option value="${i}">${k}</option>`;
      });
      this.refreshTypeDropdown();
    },

    refreshTypeDropdown() {
      const tSel = document.getElementById('dk-add-type');
      const prev = tSel.value || 'maj';
      tSel.innerHTML = '';
      global.Theory.CHORD_TYPES.forEach(c => {
        const lbl = global.Theory.chipLabelForChord(c, global.AppState.useSymbols);
        tSel.innerHTML += `<option value="${c.id}">${lbl} — ${c.name}</option>`;
      });
      tSel.value = prev;
    },

    bindControls() {
      document.getElementById('dk-select').addEventListener('change', (e) => {
        this.stopSong();
        this.deckIdx = Number(e.target.value) || 0;
        global.AppState.activeDeckIdx = this.deckIdx;
        this.cardIdx = 0;
        this.closeEditPanel();
        global.AppState.save();
        this.render();
      });

      document.getElementById('dk-new').addEventListener('click', () => {
        const name = prompt('New Song Name:', 'My Song');
        if (!name || !name.trim()) return;
        global.AppState.decks.push({ name: name.trim(), deckType: 'song', cards: [] });
        this.deckIdx = global.AppState.decks.length - 1;
        this.cardIdx = 0;
        this.closeEditPanel();
        this._setStatus('');
        global.AppState.save();
        this.render();
      });

      document.getElementById('dk-rename').addEventListener('click', () => {
        const d = global.AppState.decks[this.deckIdx];
        if (!d) return;
        const name = prompt('Rename Song:', d.name);
        if (!name || !name.trim()) return;
        d.name = name.trim();
        global.AppState.save();
        this.render();
      });

      document.getElementById('dk-dup').addEventListener('click', () => {
        const d = global.AppState.decks[this.deckIdx];
        if (!d) return;
        const copy = JSON.parse(JSON.stringify(d));
        copy.name = d.name + ' (Copy)';
        copy.deckType = 'song';
        global.AppState.decks.push(copy);
        this.deckIdx = global.AppState.decks.length - 1;
        global.AppState.save();
        this.render();
      });

      document.getElementById('dk-del').addEventListener('click', () => {
        const songIdxs = this._getSongIndices();
        if (songIdxs.length <= 1) return alert('Keep at least one song.');
        const d = global.AppState.decks[this.deckIdx];
        if (d && !confirm(`Delete song "${d.name}"?`)) return;
        this.stopSong();
        global.AppState.decks.splice(this.deckIdx, 1);
        this.deckIdx = 0;
        this._ensureValidSongIdx();
        this.cardIdx = 0;
        global.AppState.save();
        this.render();
      });

      document.getElementById('dk-prev').addEventListener('click', () => this.step(-1));
      document.getElementById('dk-next').addEventListener('click', () => this.step(1));
      document.getElementById('dk-play-song').addEventListener('click', () => {
        if (this.playing) this.stopSong();
        else this.startSong();
      });

      const editBtn = document.getElementById('dk-edit-btn');
      if (editBtn) {
        editBtn.addEventListener('click', () => this.toggleEditPanel());
      }
      const editSaveBtn = document.getElementById('dk-edit-save');
      if (editSaveBtn) {
        editSaveBtn.addEventListener('click', () => this.saveEditedCard());
      }
      const editCancelBtn = document.getElementById('dk-edit-cancel');
      if (editCancelBtn) {
        editCancelBtn.addEventListener('click', () => this.closeEditPanel());
      }
      const dupCardBtn = document.getElementById('dk-dup-card');
      if (dupCardBtn) {
        dupCardBtn.addEventListener('click', () => this.duplicateCardAt(this.cardIdx));
      }

      const setDeckBpm = (val) => {
        this.bpm = Math.max(40, Math.min(180, Number(val) || 90));
        document.getElementById('dk-bpm').value = String(this.bpm);
        document.getElementById('dk-bpm-val').textContent = `${this.bpm} BPM`;
      };
      document.getElementById('dk-bpm').addEventListener('input', (e) => setDeckBpm(e.target.value));
      document.getElementById('dk-bpm-down').addEventListener('click', () => setDeckBpm(this.bpm - 1));
      document.getElementById('dk-bpm-up').addEventListener('click', () => setDeckBpm(this.bpm + 1));
      document.getElementById('dk-style').addEventListener('change', (e) => {
        this.style = e.target.value;
      });
      document.getElementById('dk-loop').addEventListener('click', (e) => {
        this.loop = !this.loop;
        e.target.classList.toggle('active-pill', this.loop);
        e.target.textContent = this.loop ? 'Loop: ON' : 'Loop: OFF';
      });
      document.getElementById('dk-autostep').addEventListener('click', (e) => {
        this.autoStep = !this.autoStep;
        e.target.classList.toggle('active-pill', this.autoStep);
        e.target.textContent = this.autoStep ? 'Auto-play Step: ON' : 'Auto-play Step: OFF';
      });

      document.getElementById('dk-add-btn').addEventListener('click', () => {
        const rootPc = Number(document.getElementById('dk-add-root').value);
        const chordId = document.getElementById('dk-add-type').value;
        const bassVal = document.getElementById('dk-add-bass').value;
        const bassPc = bassVal === '' ? null : Number(bassVal);
        const beats = Number(document.getElementById('dk-add-beats').value) || 4;
        this.addCardToActiveDeck({ rootPc, chordId, bassPc: bassPc === rootPc ? null : bassPc, beats });
      });

      const capToggle = document.getElementById('dk-midi-capture-toggle');
      const capBeats = document.getElementById('dk-capture-beats');
      const capCommit = document.getElementById('dk-capture-commit');
      const capAuto = document.getElementById('dk-capture-autostep');
      const capUndo = document.getElementById('dk-capture-undo');
      const capClear = document.getElementById('dk-capture-clear');

      if (capToggle) {
        capToggle.addEventListener('click', () => {
          this.midiCaptureOn = !this.midiCaptureOn;
          this.midiCaptureHeld.clear();
          this.midiCaptureReleased = true;
          this.midiCaptureHadNotes = false;
          this._syncMidiCaptureUI();
          if (!this.midiCaptureOn) this.render(false);
        });
      }
      if (capBeats) capBeats.addEventListener('change', (e) => { this.midiCaptureBeats = Number(e.target.value) || 4; });
      if (capCommit) capCommit.addEventListener('click', () => this.commitCapturedChord());
      if (capAuto) capAuto.addEventListener('click', () => { this.midiCaptureAutoStep = !this.midiCaptureAutoStep; this._syncMidiCaptureUI(); });
      if (capUndo) capUndo.addEventListener('click', () => this.undoLastCapturedChord());
      if (capClear) {
        capClear.addEventListener('click', () => {
          this.midiCaptureHeld.clear();
          this.midiCaptureReleased = true;
          this.midiCaptureHadNotes = false;
          this._syncMidiCaptureUI();
          this.render(false);
        });
      }


    },

    _downloadJson(filename, obj) {
      const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    },

    _importJsonText(text) {
      try {
        const data = JSON.parse(text);
        let restoredSettings = false;
        let addedCount = 0;
        let skippedDupes = 0;
        const mergeDeck = (incoming) => {
          const sig = global.AppState.deckSignature(incoming);
          const existingIdx = global.AppState.decks.findIndex(d => global.AppState.deckSignature(d) === sig);
          if (existingIdx >= 0) {
            skippedDupes++;
            return existingIdx;
          }
          global.AppState.decks.push(incoming);
          addedCount++;
          return global.AppState.decks.length - 1;
        };

        if (data.deck && Array.isArray(data.deck.cards)) {
          this.deckIdx = mergeDeck(data.deck);
        } else if (Array.isArray(data.decks)) {
          const targetIdxMap = [];
          data.decks.forEach(d => {
            if (d && Array.isArray(d.cards)) targetIdxMap.push(mergeDeck(d));
          });
          if (Array.isArray(data.reviewPile)) {
            data.reviewPile.forEach(r => global.AppState.reviewPile.push(r));
          }
          if (typeof data.activeDeckIdx === 'number' && targetIdxMap[data.activeDeckIdx] !== undefined) {
            this.deckIdx = targetIdxMap[data.activeDeckIdx];
          }
        } else {
          throw new Error('Unrecognized backup format.');
        }
        if (data.settings && typeof data.settings === 'object') {
          global.AppState.applySettingsSnapshot(data.settings);
          restoredSettings = true;
        }
        global.AppState.activeDeckIdx = this.deckIdx;
        global.AppState.deduplicateState();
        this.deckIdx = global.AppState.activeDeckIdx;
        global.AppState.save();
        this.cardIdx = 0;
        this.render();
        global.FlashcardsModule.rebuildDeck();
        const dupeNote = skippedDupes > 0 ? ` (${skippedDupes} duplicate deck${skippedDupes === 1 ? '' : 's'} skipped)` : '';
        alert(restoredSettings
          ? `Imported ${addedCount} new deck${addedCount === 1 ? '' : 's'} and restored preferences${dupeNote}.`
          : `Imported ${addedCount} new deck${addedCount === 1 ? '' : 's'}${dupeNote}.`);
        return true;
      } catch (err) {
        alert('Could not import JSON: ' + err.message);
        return false;
      }
    },

    getDeckType(deck) {
      return (deck && deck.deckType === 'flashcard') ? 'flashcard' : 'song';
    },

    _cardSig(c) {
      if (!c) return '';
      if (Array.isArray(c.customMidi) && c.customMidi.length) {
        return 'custom:' + JSON.stringify(c.customMidi) + ':' + (c.customLabel || '');
      }
      const bp = (c.bassPc === null || c.bassPc === undefined) ? 'none' : c.bassPc;
      return `${c.rootPc}|${c.chordId}|${bp}`;
    },

    _setStatus(msg) {
      const el = document.getElementById('dk-status');
      if (el) el.textContent = msg || '';
    },

    duplicateCardAt(idx) {
      const deck = global.AppState.decks[this.deckIdx];
      if (!deck || !Array.isArray(deck.cards) || !deck.cards.length) return;
      if (this.getDeckType(deck) !== 'song') {
        this._setStatus('Switch to 🎵 Song mode to duplicate chords.');
        return;
      }
      this.stopSong();
      const targetIdx = Math.max(0, Math.min(Number(idx) || 0, deck.cards.length - 1));
      const copy = JSON.parse(JSON.stringify(deck.cards[targetIdx]));
      deck.cards.splice(targetIdx + 1, 0, copy);
      this.cardIdx = targetIdx + 1;
      this.closeEditPanel();
      const { name } = this._cardDisplay(copy);
      this._setStatus(`Duplicated ${name} to position #${this.cardIdx + 1}.`);
      global.AppState.save();
      this.render(this.autoStep);
    },

    addCardToDeckIndex(targetIdx, card) {
      const deck = global.AppState.decks[targetIdx];
      if (!deck) return { added: false, duplicate: false };
      if (this.getDeckType(deck) === 'flashcard') {
        const sig = this._cardSig(card);
        const existingIdx = deck.cards.findIndex(c => this._cardSig(c) === sig);
        if (existingIdx >= 0) {
          return { added: false, duplicate: true, deck };
        }
      }
      deck.cards.push(card);
      global.AppState.save();
      if (targetIdx === this.deckIdx) {
        this.cardIdx = deck.cards.length - 1;
        this.render();
      } else {
        try {
          if (global.DeckFlashcardsModule && global.DeckFlashcardsModule.initialized) global.DeckFlashcardsModule.syncDecks(false);
          if (global.RhythmModule && typeof global.RhythmModule.syncSongDecks === 'function') global.RhythmModule.syncSongDecks(false);
          if (typeof global.syncAllBuilderDeckPickers === 'function') global.syncAllBuilderDeckPickers();
        } catch (e) {}
      }
      return { added: true, duplicate: false, deck };
    },

    addCardToActiveDeck(card) {
      const deck = global.AppState.decks[this.deckIdx];
      if (!deck) return { added: false };
      if (this.getDeckType(deck) === 'flashcard') {
        const sig = this._cardSig(card);
        const existingIdx = deck.cards.findIndex(c => this._cardSig(c) === sig);
        if (existingIdx >= 0) {
          this.cardIdx = existingIdx;
          const { name } = this._cardDisplay(deck.cards[existingIdx]);
          this._setStatus(`${name} is already in this Flashcard Deck (card #${existingIdx + 1}).`);
          this.render(false);
          return { added: false, duplicate: true, existingIdx };
        }
      }
      deck.cards.push(card);
      this.cardIdx = deck.cards.length - 1;
      this._setStatus('');
      global.AppState.save();
      this.render();
      return { added: true, duplicate: false };
    },

    _cardDisplay(c) {
      const name = c.customLabel || global.Theory.formatChordName(c.rootPc, c.chordId, c.bassPc, global.AppState.useSymbols);
      const midi = c.customMidi ? c.customMidi : global.Theory.buildChordMidi(c.rootPc, c.chordId, 4, c.bassPc, 3);
      const bass = c.customBass ? c.customBass : ((c.bassPc !== null && c.bassPc !== undefined) ? midi[0] : null);
      return { name, midi, bass };
    },

    closeEditPanel() {
      this.editingOpen = false;
      const panel = document.getElementById('dk-edit-panel');
      if (panel) panel.style.display = 'none';
      const btn = document.getElementById('dk-edit-btn');
      if (btn) btn.classList.remove('active-pill');
    },

    populateEditDropdowns() {
      const rSel = document.getElementById('dk-edit-root');
      const tSel = document.getElementById('dk-edit-type');
      const bSel = document.getElementById('dk-edit-bass');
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
      const deck = global.AppState.decks[this.deckIdx];
      if (!deck || !deck.cards.length) return;
      if (this.editingOpen) {
        this.closeEditPanel();
        return;
      }
      this.stopSong();
      this.cardIdx = Math.min(this.cardIdx, deck.cards.length - 1);
      const card = deck.cards[this.cardIdx];
      const { name } = this._cardDisplay(card);

      this.populateEditDropdowns();
      document.getElementById('dk-edit-root').value = String(card.rootPc || 0);
      document.getElementById('dk-edit-type').value = card.chordId || 'maj';
      const hasBass = card.bassPc !== null && card.bassPc !== undefined && card.bassPc !== card.rootPc;
      document.getElementById('dk-edit-bass').value = hasBass ? String(card.bassPc) : '';
      document.getElementById('dk-edit-beats').value = String(card.beats || 4);

      const heading = document.getElementById('dk-edit-heading');
      if (heading) heading.textContent = `✏️ Edit Card #${this.cardIdx + 1} (${name})`;

      const customNote = document.getElementById('dk-edit-custom-note');
      if (customNote) {
        customNote.style.display = Array.isArray(card.customMidi) && card.customMidi.length ? '' : 'none';
      }

      this.editingOpen = true;
      const panel = document.getElementById('dk-edit-panel');
      if (panel) panel.style.display = 'block';
      const btn = document.getElementById('dk-edit-btn');
      if (btn) btn.classList.add('active-pill');
    },

    saveEditedCard() {
      const deck = global.AppState.decks[this.deckIdx];
      if (!deck || !deck.cards.length) return;
      this.cardIdx = Math.min(this.cardIdx, deck.cards.length - 1);

      const rootPc = Number(document.getElementById('dk-edit-root').value) || 0;
      const chordId = document.getElementById('dk-edit-type').value || 'maj';
      const bassVal = document.getElementById('dk-edit-bass').value;
      const rawBass = bassVal === '' ? null : Number(bassVal);
      const bassPc = (rawBass === rootPc) ? null : rawBass;
      const beats = Number(document.getElementById('dk-edit-beats').value) || 4;

      deck.cards[this.cardIdx] = { rootPc, chordId, bassPc, beats };
      global.AppState.save();
      this.closeEditPanel();
      this.render(this.autoStep);
    },

    step(delta) {
      const cards = global.AppState.decks[this.deckIdx].cards;
      if (!cards.length) return;
      this.cardIdx = (this.cardIdx + delta + cards.length) % cards.length;
      this.closeEditPanel();
      this.render(this.autoStep);
    },

    startSong() {
      const cards = global.AppState.decks[this.deckIdx].cards;
      if (!cards.length) return;
      this.closeEditPanel();
      this.playing = true;
      document.getElementById('dk-play-song').textContent = '■ Stop Song';
      document.getElementById('dk-play-song').classList.add('btn-danger');
      this._songTick();
    },

    stopSong() {
      this.playing = false;
      clearTimeout(this.timerId);
      clearInterval(this.beatTimerId);
      document.getElementById('dk-play-song').textContent = '▶ Play Song';
      document.getElementById('dk-play-song').classList.remove('btn-danger');
      this._renderBeatDots(0, -1);
    },

    _renderBeatDots(total, current) {
      const bar = document.getElementById('dk-beat-bar');
      bar.innerHTML = '';
      for (let i = 0; i < total; i++) {
        const d = document.createElement('div');
        d.className = 'beat-dot' + (i === current ? ' on' : '');
        bar.appendChild(d);
      }
    },

    _songTick() {
      if (!this.playing) return;
      const cards = global.AppState.decks[this.deckIdx].cards;
      if (!cards.length) return this.stopSong();
      const card = cards[this.cardIdx];
      const beats = card.beats || 4;
      const beatMs = (60 / Math.max(40, this.bpm)) * 1000;
      const totalMs = beatMs * beats;

      this.render(false);
      const { midi } = this._cardDisplay(card);
      const tickOpts = { duration: (totalMs / 1000) * 0.96, style: card.playStyle || this.style, beats };
      if (this.piano && typeof this.piano.playActiveChord === 'function') this.piano.playActiveChord(midi, tickOpts);
      else global.PianoAudio.playNotes(midi, tickOpts);

      let bIdx = 0;
      this._renderBeatDots(beats, 0);
      clearInterval(this.beatTimerId);
      this.beatTimerId = setInterval(() => {
        bIdx++;
        if (bIdx < beats) this._renderBeatDots(beats, bIdx);
      }, beatMs);

      this.timerId = setTimeout(() => {
        clearInterval(this.beatTimerId);
        if (!this.playing) return;
        if (this.cardIdx + 1 < cards.length) {
          this.cardIdx++;
          this._songTick();
        } else if (this.loop) {
          this.cardIdx = 0;
          this._songTick();
        } else {
          this.stopSong();
        }
      }, totalMs);
    },

    _attachLongPressDrag(cardEl, stripEl, deck, fromIdx) {
      cardEl.addEventListener('pointerdown', (downEvt) => {
        if (downEvt.target && downEvt.target.closest('.mini-btn')) return;
        if (downEvt.pointerType === 'mouse' && downEvt.button !== 0) return;
        if (deck.cards.length < 2) return;

        const startX = downEvt.clientX;
        const startY = downEvt.clientY;
        const pointerId = downEvt.pointerId;

        const state = {
          active: false,
          ghost: null,
          offsetX: 0,
          offsetY: 0,
          fromIdx
        };
        this._dragState = state;

        const preventTouchScroll = (te) => {
          if (state.active) te.preventDefault();
        };

        const cleanup = (commit) => {
          clearTimeout(this._dragTimer);
          this._dragTimer = null;
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onEnd);
          window.removeEventListener('pointercancel', onCancel);
          window.removeEventListener('touchmove', preventTouchScroll);
          document.body.classList.remove('is-dragging-card');

          if (state.active) {
            state.active = false;
            this._suppressClickUntil = Date.now() + 260;
            if (state.ghost && state.ghost.parentNode) {
              state.ghost.parentNode.removeChild(state.ghost);
            }
            cardEl.classList.remove('drag-placeholder');

            if (commit) {
              const toIdx = Array.from(stripEl.children).indexOf(cardEl);
              if (toIdx >= 0 && toIdx !== fromIdx && toIdx < deck.cards.length) {
                const [moved] = deck.cards.splice(fromIdx, 1);
                deck.cards.splice(toIdx, 0, moved);
                this.cardIdx = toIdx;
                global.AppState.save();
              }
            }
            this._dragState = null;
            this.render(false);
          } else {
            this._dragState = null;
          }
        };

        const startDrag = () => {
          if (this._dragState !== state) return;
          state.active = true;
          if (navigator.vibrate) {
            try { navigator.vibrate(22); } catch (e) {}
          }
          const rect = cardEl.getBoundingClientRect();
          state.offsetX = startX - rect.left;
          state.offsetY = startY - rect.top;

          const ghost = cardEl.cloneNode(true);
          ghost.classList.remove('drag-placeholder');
          ghost.classList.add('seq-card-ghost');
          ghost.style.width = rect.width + 'px';
          ghost.style.left = rect.left + 'px';
          ghost.style.top = rect.top + 'px';
          document.body.appendChild(ghost);
          state.ghost = ghost;

          cardEl.classList.add('drag-placeholder');
          document.body.classList.add('is-dragging-card');
        };

        const repositionPlaceholder = (clientX, clientY) => {
          const cards = Array.from(stripEl.children);
          let target = null;
          let bestDist = Infinity;

          for (const el of cards) {
            if (el === cardEl) continue;
            const r = el.getBoundingClientRect();
            const inX = clientX >= r.left - 8 && clientX <= r.right + 8;
            const inY = clientY >= r.top - 10 && clientY <= r.bottom + 10;
            if (inX && inY) {
              target = el;
              break;
            }
            const cx = (r.left + r.right) / 2;
            const cy = (r.top + r.bottom) / 2;
            const d = Math.hypot(clientX - cx, clientY - cy);
            if (d < bestDist) {
              bestDist = d;
              target = el;
            }
          }

          if (!target) return;
          const tr = target.getBoundingClientRect();
          const midX = (tr.left + tr.right) / 2;
          const insertAfter = clientX > midX;

          if (insertAfter) {
            if (target.nextSibling !== cardEl) {
              stripEl.insertBefore(cardEl, target.nextSibling);
            }
          } else {
            if (target !== cardEl.nextSibling) {
              stripEl.insertBefore(cardEl, target);
            }
          }
        };

        const onMove = (moveEvt) => {
          if (moveEvt.pointerId !== pointerId) return;
          if (!state.active) {
            const dist = Math.hypot(moveEvt.clientX - startX, moveEvt.clientY - startY);
            if (dist > 10) {
              cleanup(false);
            }
            return;
          }
          moveEvt.preventDefault();
          if (state.ghost) {
            state.ghost.style.left = (moveEvt.clientX - state.offsetX) + 'px';
            state.ghost.style.top = (moveEvt.clientY - state.offsetY) + 'px';
          }
          repositionPlaceholder(moveEvt.clientX, moveEvt.clientY);
        };

        const onEnd = (upEvt) => {
          if (upEvt.pointerId !== pointerId) return;
          cleanup(true);
        };

        const onCancel = (cEvt) => {
          if (cEvt.pointerId !== pointerId) return;
          cleanup(false);
        };

        this._dragTimer = setTimeout(startDrag, 320);
        window.addEventListener('pointermove', onMove, { passive: false });
        window.addEventListener('pointerup', onEnd);
        window.addEventListener('pointercancel', onCancel);
        window.addEventListener('touchmove', preventTouchScroll, { passive: false });
      });
    },

    render(shouldPlay) {
      this._ensureValidSongIdx();
      const sel = document.getElementById('dk-select');
      sel.innerHTML = '';
      global.AppState.decks.forEach((d, i) => {
        if (this.getDeckType(d) !== 'song') return;
        const opt = document.createElement('option');
        opt.value = i;
        opt.textContent = `🎵 ${d.name} (${d.cards.length} chord${d.cards.length === 1 ? '' : 's'})`;
        sel.appendChild(opt);
      });
      sel.value = String(this.deckIdx);

      global.AppState.activeDeckIdx = this.deckIdx;
      const deck = global.AppState.decks[this.deckIdx];

      const dupCardBtn = document.getElementById('dk-dup-card');
      if (dupCardBtn) {
        dupCardBtn.disabled = !deck.cards.length;
      }
      try {
        if (typeof global.syncAllBuilderDeckPickers === 'function') {
          global.syncAllBuilderDeckPickers();
        } else if (global.FlashcardsModule && typeof global.FlashcardsModule.syncActiveDeckLabel === 'function') {
          global.FlashcardsModule.syncActiveDeckLabel();
        }
      } catch (e) {}
      try {
        if (global.DeckFlashcardsModule && global.DeckFlashcardsModule.initialized && typeof global.DeckFlashcardsModule.syncDecks === 'function') {
          global.DeckFlashcardsModule.syncDecks(false);
        }
        if (global.RhythmModule && typeof global.RhythmModule.syncSongDecks === 'function') {
          global.RhythmModule.syncSongDecks(false);
        }
      } catch (e) {}
      const strip = document.getElementById('dk-seq-strip');
      strip.innerHTML = '';

      deck.cards.forEach((c, i) => {
        const { name } = this._cardDisplay(c);
        const div = document.createElement('div');
        div.className = 'seq-card' + (i === this.cardIdx ? ' active' : '');
        div.title = 'Tap to select · Hold and drag to reorder';
        div.innerHTML = `
          <div class="seq-card-top">
            <div class="seq-card-name">${i + 1}. ${name}</div>
            <span class="seq-drag-grip" aria-hidden="true">⋮⋮</span>
          </div>
          <div class="small muted">${c.beats || 4} beats</div>
        `;
        div.addEventListener('click', () => {
          if (Date.now() < this._suppressClickUntil) return;
          this.cardIdx = i;
          this.closeEditPanel();
          this.render(this.autoStep);
        });
        div.addEventListener('contextmenu', (e) => e.preventDefault());

        const acts = document.createElement('div');
        acts.className = 'seq-card-actions';

        const mkMini = (txt, fn, title) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'mini-btn';
          b.textContent = txt;
          if (title) b.title = title;
          b.addEventListener('pointerdown', (e) => e.stopPropagation());
          b.addEventListener('click', (e) => { e.stopPropagation(); fn(); });
          return b;
        };

        acts.append(
          mkMini('⧉', () => {
            this.duplicateCardAt(i);
          }, 'Duplicate this chord in the song')
        );
        const styleTag = c.playStyle === 'block' ? 'Blk' : (c.playStyle === 'arp' ? 'Arp' : 'Def');
        const styleBtn = mkMini(styleTag, () => {
          const order = [null, 'block', 'arp'];
          const curIdx = order.indexOf(c.playStyle || null);
          const nextStyle = order[(curIdx + 1) % order.length];
          if (nextStyle) c.playStyle = nextStyle;
          else delete c.playStyle;
          global.AppState.save();
          this.render();
        }, 'Per-chord playback style: Def (Song Default) / Blk (Block) / Arp (Arpeggio)');
        if (c.playStyle) styleBtn.classList.add('style-override');
        acts.append(
          styleBtn,
          mkMini(`${c.beats || 4}b`, () => {
            const cycle = [2, 4, 6, 8];
            c.beats = cycle[(cycle.indexOf(c.beats || 4) + 1) % cycle.length];
            global.AppState.save();
            this.render();
          }, 'Tap to cycle beats (2 / 4 / 6 / 8)'),
          mkMini('✕', () => {
            deck.cards.splice(i, 1);
            this.cardIdx = Math.max(0, Math.min(this.cardIdx, deck.cards.length - 1));
            global.AppState.save();
            this.render();
          }, 'Remove card from deck')
        );

        div.appendChild(acts);
        this._attachLongPressDrag(div, strip, deck, i);
        strip.appendChild(div);
      });

      const titleEl = document.getElementById('dk-now-title');
      const subEl = document.getElementById('dk-now-sub');

      const editBtn = document.getElementById('dk-edit-btn');
      if (editBtn) editBtn.disabled = !deck.cards.length;

      if (!deck.cards.length) {
        this.closeEditPanel();
        titleEl.textContent = 'Song is empty';
        subEl.textContent = 'Use Append Chord below, or send chords from Chord Builder, Jazz Builder, or Harmony.';
        if (this.piano) this.piano.setNotes([], null, false);
        return;
      }

      this.cardIdx = Math.min(this.cardIdx, deck.cards.length - 1);
      const cur = deck.cards[this.cardIdx];
      const { name, midi, bass } = this._cardDisplay(cur);
      const preferFlat = global.Theory.FLAT_KEY_PCS.has(cur.rootPc);

      this._midiMatchedLatch = false;
      titleEl.textContent = `${this.cardIdx + 1}/${deck.cards.length}:  ${name}`;
      subEl.textContent = `${cur.beats || 4} beats  ·  Notes: ${midi.map(m => global.Theory.midiToName(m, preferFlat)).join(' – ')}`;
      if (this.piano) this.piano.setNotes(midi, bass, preferFlat);

      if (shouldPlay) {
        const curOpts = { duration: 1.3, style: cur.playStyle || this.style, beats: cur.beats || 4 };
        if (this.piano && typeof this.piano.playActiveChord === 'function') this.piano.playActiveChord(midi, curOpts);
        else global.PianoAudio.playNotes(midi, curOpts);
      }
    }
  };

  global.DecksModule = DecksModule;
})(window);
