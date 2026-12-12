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
    piano: null,

    init() {
      this.deckIdx = (global.AppState && typeof global.AppState.activeDeckIdx === 'number')
        ? Math.min(global.AppState.activeDeckIdx, Math.max(0, global.AppState.decks.length - 1))
        : 0;
      this.piano = new global.PianoKeyboard(document.getElementById('dk-piano'));
      this.populateAddControls();
      this.bindControls();
      this.render();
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
        global.AppState.save();
        this.render();
      });

      document.getElementById('dk-new').addEventListener('click', () => {
        const name = prompt('New Deck / Song Name:', 'My Song');
        if (!name || !name.trim()) return;
        global.AppState.decks.push({ name: name.trim(), cards: [] });
        this.deckIdx = global.AppState.decks.length - 1;
        this.cardIdx = 0;
        global.AppState.save();
        this.render();
      });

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

    addCardToActiveDeck(card) {
      const deck = global.AppState.decks[this.deckIdx];
      deck.cards.push(card);
      this.cardIdx = deck.cards.length - 1;
      global.AppState.save();
      this.render();
    },

    _cardDisplay(c) {
      const name = c.customLabel || global.Theory.formatChordName(c.rootPc, c.chordId, c.bassPc, global.AppState.useSymbols);
      const midi = c.customMidi ? c.customMidi : global.Theory.buildChordMidi(c.rootPc, c.chordId, 4, c.bassPc, 3);
      const bass = c.customBass ? c.customBass : ((c.bassPc !== null && c.bassPc !== undefined) ? midi[0] : null);
      return { name, midi, bass };
    },

    step(delta) {
      const cards = global.AppState.decks[this.deckIdx].cards;
      if (!cards.length) return;
      this.cardIdx = (this.cardIdx + delta + cards.length) % cards.length;
      this.render(this.autoStep);
    },

    startSong() {
      const cards = global.AppState.decks[this.deckIdx].cards;
      if (!cards.length) return;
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

    render(shouldPlay) {
      const sel = document.getElementById('dk-select');
      sel.innerHTML = '';
      global.AppState.decks.forEach((d, i) => {
        const opt = document.createElement('option');
        opt.value = i;
        opt.textContent = `${d.name} (${d.cards.length} chords)`;
        sel.appendChild(opt);
      });
      sel.value = this.deckIdx;

      global.AppState.activeDeckIdx = this.deckIdx;
      const deck = global.AppState.decks[this.deckIdx];
      try {
        if (global.FlashcardsModule && typeof global.FlashcardsModule.syncActiveDeckLabel === 'function') {
          global.FlashcardsModule.syncActiveDeckLabel();
        }
      } catch (e) {}
      try {
        if (global.DeckFlashcardsModule && global.DeckFlashcardsModule.initialized && typeof global.DeckFlashcardsModule.syncDecks === 'function') {
          global.DeckFlashcardsModule.syncDecks(false);
        }
      } catch (e) {}
      const strip = document.getElementById('dk-seq-strip');
      strip.innerHTML = '';

      deck.cards.forEach((c, i) => {
        const { name } = this._cardDisplay(c);
        const div = document.createElement('div');
        div.className = 'seq-card' + (i === this.cardIdx ? ' active' : '');
        div.innerHTML = `
          <div class="seq-card-name">${i + 1}. ${name}</div>
          <div class="small muted">${c.beats || 4} beats</div>
        `;
        div.addEventListener('click', () => {
          this.cardIdx = i;
          this.render(this.autoStep);
        });

        const acts = document.createElement('div');
        acts.className = 'seq-card-actions';

        const mkMini = (txt, fn) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'mini-btn';
          b.textContent = txt;
          b.addEventListener('click', (e) => { e.stopPropagation(); fn(); });
          return b;
        };

        acts.append(
          mkMini('◀', () => {
            if (i > 0) {
              [deck.cards[i - 1], deck.cards[i]] = [deck.cards[i], deck.cards[i - 1]];
              this.cardIdx = i - 1;
              global.AppState.save();
              this.render();
            }
          }),
          mkMini('▶', () => {
            if (i + 1 < deck.cards.length) {
              [deck.cards[i + 1], deck.cards[i]] = [deck.cards[i], deck.cards[i + 1]];
              this.cardIdx = i + 1;
              global.AppState.save();
              this.render();
            }
          }),
          mkMini(`${c.beats || 4}b`, () => {
            const cycle = [2, 4, 6, 8];
            c.beats = cycle[(cycle.indexOf(c.beats || 4) + 1) % cycle.length];
            global.AppState.save();
            this.render();
          }),
          mkMini('✕', () => {
            deck.cards.splice(i, 1);
            this.cardIdx = Math.max(0, Math.min(this.cardIdx, deck.cards.length - 1));
            global.AppState.save();
            this.render();
          })
        );

        div.appendChild(acts);
        strip.appendChild(div);
      });

      const titleEl = document.getElementById('dk-now-title');
      const subEl = document.getElementById('dk-now-sub');

      if (!deck.cards.length) {
        titleEl.textContent = 'Deck is empty';
        subEl.textContent = 'Use Add Chord below, or send chords from Flashcards (Reverse Finder), Chord Builder, or Jazz Builder.';
        if (this.piano) this.piano.setNotes([], null, false);
        return;
      }

      this.cardIdx = Math.min(this.cardIdx, deck.cards.length - 1);
      const cur = deck.cards[this.cardIdx];
      const { name, midi, bass } = this._cardDisplay(cur);
      const preferFlat = global.Theory.FLAT_KEY_PCS.has(cur.rootPc);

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
