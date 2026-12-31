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
    loop: true,
    autoStep: true,
    editingOpen: false,
    piano: null,
    _dragTimer: null,
    _dragState: null,
    _suppressClickUntil: 0,

    init() {
      this.deckIdx = (global.AppState && typeof global.AppState.activeDeckIdx === 'number')
        ? Math.min(global.AppState.activeDeckIdx, Math.max(0, global.AppState.decks.length - 1))
        : 0;
      this.piano = new global.PianoKeyboard(document.getElementById('dk-piano'));
      this.populateAddControls();
      this.bindControls();
      this._midiMatchedLatch = false;
      if (global.MidiInput) {
        global.MidiInput.subscribe((evt) => this.handleMidiEvent(evt));
      }
      this.render();
    },

    handleMidiEvent(evt) {
      const fb = document.getElementById('dk-midi-feedback');
      if (!global.MidiInput || !global.MidiInput.isConnected()) {
        if (fb) fb.style.display = 'none';
        this._midiMatchedLatch = false;
        return;
      }
      if (!global.MidiInput.isTabActive('tab-decks')) return;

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

      const createNewItem = (deckType) => {
        const isSong = deckType !== 'flashcard';
        const label = isSong ? 'New Song Name:' : 'New Flashcard Deck Name:';
        const defName = isSong ? 'My Song' : 'My Flashcard Deck';
        const name = prompt(label, defName);
        if (!name || !name.trim()) return;
        global.AppState.decks.push({ name: name.trim(), deckType: isSong ? 'song' : 'flashcard', cards: [] });
        this.deckIdx = global.AppState.decks.length - 1;
        this.cardIdx = 0;
        this.closeEditPanel();
        this._setStatus('');
        global.AppState.save();
        this.render();
      };

      document.getElementById('dk-new').addEventListener('click', () => {
        const curType = this.getDeckType(global.AppState.decks[this.deckIdx]);
        createNewItem(curType);
      });

      const typeSongBtn = document.getElementById('dk-type-song');
      const typeFcBtn = document.getElementById('dk-type-flashcard');
      if (typeSongBtn) {
        typeSongBtn.addEventListener('click', () => {
          const d = global.AppState.decks[this.deckIdx];
          if (!d) return;
          d.deckType = 'song';
          this._setStatus('Switched to Song mode — you can duplicate chords freely for song progressions.');
          global.AppState.save();
          this.render();
        });
      }
      if (typeFcBtn) {
        typeFcBtn.addEventListener('click', () => {
          const d = global.AppState.decks[this.deckIdx];
          if (!d) return;
          d.deckType = 'flashcard';
          this._setStatus('Switched to Flashcard Deck mode — keeps individual unique chords.');
          global.AppState.save();
          this.render();
        });
      }

      document.getElementById('dk-rename').addEventListener('click', () => {
        const d = global.AppState.decks[this.deckIdx];
        const name = prompt('Rename Deck:', d.name);
        if (!name || !name.trim()) return;
        d.name = name.trim();
        global.AppState.save();
        this.render();
      });

      document.getElementById('dk-dup').addEventListener('click', () => {
        const d = global.AppState.decks[this.deckIdx];
        const copy = JSON.parse(JSON.stringify(d));
        copy.name = d.name + ' (Copy)';
        global.AppState.decks.push(copy);
        this.deckIdx = global.AppState.decks.length - 1;
        global.AppState.save();
        this.render();
      });

      document.getElementById('dk-del').addEventListener('click', () => {
        if (global.AppState.decks.length <= 1) return alert('Keep at least one deck.');
        this.stopSong();
        global.AppState.decks.splice(this.deckIdx, 1);
        this.deckIdx = 0;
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

      // Local JSON Backup & Import
      document.getElementById('dk-save-json').addEventListener('click', () => {
        const deck = global.AppState.decks[this.deckIdx];
        this._downloadJson(deck.name.replace(/[^a-z0-9_-]+/gi, '_') + '.json', { type: 'single_deck', deck });
      });
      document.getElementById('dk-export-all').addEventListener('click', () => {
        const stamp = new Date().toISOString().slice(0, 10);
        this._downloadJson(`music-master-backup-${stamp}.json`, {
          type: 'full_backup',
          decks: global.AppState.decks,
          reviewPile: global.AppState.reviewPile,
          activeDeckIdx: this.deckIdx,
          settings: global.AppState.getSettingsSnapshot()
        });
      });

      const fileInput = document.getElementById('dk-import-file');
      document.getElementById('dk-import-btn').addEventListener('click', () => fileInput.click());
      fileInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          this._importJsonText(reader.result);
          fileInput.value = '';
        };
        reader.readAsText(file);
      });

      // Copy/Paste Backup Modal
      document.getElementById('dk-copypaste-btn').addEventListener('click', () => {
        const payload = JSON.stringify({
          type: 'full_backup',
          decks: global.AppState.decks,
          reviewPile: global.AppState.reviewPile,
          activeDeckIdx: this.deckIdx,
          settings: global.AppState.getSettingsSnapshot()
        }, null, 2);
        document.getElementById('backup-textarea').value = payload;
        document.getElementById('backup-modal').classList.add('open');
      });
      document.getElementById('backup-close').addEventListener('click', () => {
        document.getElementById('backup-modal').classList.remove('open');
      });
      document.getElementById('backup-copy').addEventListener('click', () => {
        const ta = document.getElementById('backup-textarea');
        ta.select();
        navigator.clipboard && navigator.clipboard.writeText(ta.value).catch(() => {});
        document.getElementById('backup-msg').textContent = 'Copied JSON to clipboard!';
      });
      document.getElementById('backup-apply').addEventListener('click', () => {
        const ok = this._importJsonText(document.getElementById('backup-textarea').value);
        if (ok) document.getElementById('backup-modal').classList.remove('open');
      });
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
      global.PianoAudio.playNotes(midi, { duration: (totalMs / 1000) * 0.96, style: this.style, beats });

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
      const sel = document.getElementById('dk-select');
      sel.innerHTML = '';
      global.AppState.decks.forEach((d, i) => {
        const opt = document.createElement('option');
        opt.value = i;
        const icon = this.getDeckType(d) === 'flashcard' ? '🃏' : '🎵';
        opt.textContent = `${icon} ${d.name} (${d.cards.length} chords)`;
        sel.appendChild(opt);
      });
      sel.value = this.deckIdx;

      global.AppState.activeDeckIdx = this.deckIdx;
      const deck = global.AppState.decks[this.deckIdx];
      const isSong = this.getDeckType(deck) === 'song';

      const typeSongBtn = document.getElementById('dk-type-song');
      const typeFcBtn = document.getElementById('dk-type-flashcard');
      if (typeSongBtn) typeSongBtn.classList.toggle('active-pill', isSong);
      if (typeFcBtn) typeFcBtn.classList.toggle('active-pill', !isSong);

      const newBtn = document.getElementById('dk-new');
      if (newBtn) newBtn.textContent = isSong ? '+ New Song' : '+ New Deck';

      const dupCardBtn = document.getElementById('dk-dup-card');
      if (dupCardBtn) {
        dupCardBtn.style.display = isSong ? '' : 'none';
        dupCardBtn.disabled = !deck.cards.length;
      }
      try {
        if (global.FlashcardsModule && typeof global.FlashcardsModule.syncActiveDeckLabel === 'function') {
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

        if (isSong) {
          acts.append(
            mkMini('⧉', () => {
              this.duplicateCardAt(i);
            }, 'Duplicate this chord in the song')
          );
        }
        acts.append(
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
        titleEl.textContent = 'Deck is empty';
        subEl.textContent = 'Use Add Chord below, or send chords from Flashcards (Reverse Finder), Chord Builder, or Jazz Builder.';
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
        global.PianoAudio.playNotes(midi, { duration: 1.3, style: this.style, beats: cur.beats || 4 });
      }
    }
  };

  global.DecksModule = DecksModule;
})(window);
