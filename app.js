/* Main App Coordinator, Error Isolation, Settings Sync & LocalStorage Persistence */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'piano_chord_master_v5';

  function showDiagnostic(msg) {
    let bar = document.getElementById('pcm-error-bar');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'pcm-error-bar';
      bar.style.cssText = 'background:#7f1d1d;color:#fecaca;padding:10px 16px;font-size:0.86rem;font-weight:700;border-bottom:1px solid #ef4444;';
      document.body.prepend(bar);
    }
    bar.textContent = 'Diagnostic: ' + msg;
  }

  global.addEventListener('error', (e) => {
    showDiagnostic(`${e.message} (${(e.filename || '').split('/').pop()}:${e.lineno})`);
  });

  function defaultDecks() {
    return [
      {
        name: 'Smooth Jazz ii–V–I (C)',
        keySig: 'maj:0',
        cards: [
          { rootPc: 2, chordId: 'm9',   bassPc: null, beats: 4 },
          { rootPc: 7, chordId: '13',   bassPc: null, beats: 4 },
          { rootPc: 0, chordId: 'maj9', bassPc: null, beats: 4 },
          { rootPc: 9, chordId: '7b9',  bassPc: null, beats: 4 }
        ]
      },
      {
        name: 'Classic Ballad with Slash Chords',
        keySig: 'maj:0',
        cards: [
          { rootPc: 0, chordId: 'maj', bassPc: null, beats: 4 },
          { rootPc: 7, chordId: 'maj', bassPc: 11,   beats: 4 },
          { rootPc: 9, chordId: 'm7',  bassPc: null, beats: 4 },
          { rootPc: 5, chordId: 'maj', bassPc: 7,    beats: 4 }
        ]
      }
    ];
  }

  const AppState = {
    useSymbols: true,
    soundEnabled: true,
    instrument: 'piano',
    guitarCapo: 0,
    guitarCapoKey: '',
    guitarLeftHanded: false,
    guitarLabelMode: 'both',
    activeDeckIdx: 0,
    reviewPile: [],
    decks: defaultDecks(),

    deckSignature(d) {
      const name = String((d && d.name) || '').trim().toLowerCase();
      const cards = Array.isArray(d && d.cards) ? d.cards : [];
      return name + '::' + JSON.stringify(cards);
    },

    deduplicateState() {
      let changed = false;
      // Deduplicate decks (same name + same cards) while preserving activeDeckIdx
      const activeSig = this.decks[this.activeDeckIdx] ? this.deckSignature(this.decks[this.activeDeckIdx]) : null;
      const seenDecks = new Set();
      const cleanDecks = [];
      this.decks.forEach(d => {
        if (!d || typeof d !== 'object' || !Array.isArray(d.cards)) { changed = true; return; }
        const sig = this.deckSignature(d);
        if (seenDecks.has(sig)) {
          changed = true;
          return;
        }
        seenDecks.add(sig);
        cleanDecks.push(d);
      });
      if (cleanDecks.length) {
        this.decks = cleanDecks;
      }
      if (activeSig) {
        const newIdx = this.decks.findIndex(d => this.deckSignature(d) === activeSig);
        this.activeDeckIdx = newIdx >= 0 ? newIdx : 0;
      } else {
        this.activeDeckIdx = Math.max(0, Math.min(this.activeDeckIdx, this.decks.length - 1));
      }

      // Deduplicate reviewPile
      const seenRev = new Set();
      const cleanRev = [];
      (this.reviewPile || []).forEach(r => {
        const k = `${r.rootPc}|${r.chordId}|${r.bassPc === null || r.bassPc === undefined ? 'none' : r.bassPc}`;
        if (seenRev.has(k)) { changed = true; return; }
        seenRev.add(k);
        cleanRev.push(r);
      });
      this.reviewPile = cleanRev;

      if (changed) this.save();
      return changed;
    },

    load() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (typeof parsed.useSymbols === 'boolean') this.useSymbols = parsed.useSymbols;
        if (typeof parsed.soundEnabled === 'boolean') this.soundEnabled = parsed.soundEnabled;
        if (parsed.instrument === 'guitar' || parsed.instrument === 'piano') this.instrument = parsed.instrument;
        if (typeof parsed.guitarCapo === 'number') this.guitarCapo = Math.max(0, Math.min(10, parsed.guitarCapo));
        if (typeof parsed.guitarCapoKey === 'string') this.guitarCapoKey = parsed.guitarCapoKey;
        if (typeof parsed.guitarLeftHanded === 'boolean') this.guitarLeftHanded = parsed.guitarLeftHanded;
        if (typeof parsed.guitarLabelMode === 'string') this.guitarLabelMode = parsed.guitarLabelMode;
        if (Array.isArray(parsed.reviewPile)) this.reviewPile = parsed.reviewPile;
        if (Array.isArray(parsed.decks) && parsed.decks.length) this.decks = parsed.decks;
        if (typeof parsed.activeDeckIdx === 'number' && parsed.activeDeckIdx >= 0 && parsed.activeDeckIdx < this.decks.length) {
          this.activeDeckIdx = parsed.activeDeckIdx;
        } else {
          this.activeDeckIdx = 0;
        }
        this.deduplicateState();
      } catch (e) {}
    },

    save() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({
          useSymbols: this.useSymbols,
          soundEnabled: this.soundEnabled,
          instrument: this.instrument,
          guitarCapo: this.guitarCapo,
          guitarCapoKey: this.guitarCapoKey,
          guitarLeftHanded: this.guitarLeftHanded,
          guitarLabelMode: this.guitarLabelMode,
          activeDeckIdx: this.activeDeckIdx,
          reviewPile: this.reviewPile,
          decks: this.decks
        }));
      } catch (e) {}
    },

    getSettingsSnapshot() {
      return {
        paletteId: (global.ThemeManager && global.ThemeManager.currentId) ? global.ThemeManager.currentId : 'midnight',
        customBg: (global.ThemeManager && global.ThemeManager.customBg) ? global.ThemeManager.customBg : '#1e3a5f',
        useSymbols: Boolean(this.useSymbols),
        soundEnabled: Boolean(this.soundEnabled),
        instrument: this.instrument,
        guitarCapo: this.guitarCapo,
        guitarCapoKey: this.guitarCapoKey,
        guitarLeftHanded: Boolean(this.guitarLeftHanded),
        guitarLabelMode: this.guitarLabelMode
      };
    },

    applySettingsSnapshot(settings) {
      if (!settings || typeof settings !== 'object') return;

      if (typeof settings.useSymbols === 'boolean') {
        this.useSymbols = settings.useSymbols;
        if (typeof global.syncNotationUI === 'function') global.syncNotationUI();
      }

      if (typeof settings.soundEnabled === 'boolean') {
        this.soundEnabled = settings.soundEnabled;
        global.PianoAudio.setEnabled(this.soundEnabled);
        if (typeof global.syncAudioUI === 'function') global.syncAudioUI();
      }

      if (settings.instrument === 'guitar' || settings.instrument === 'piano') {
        this.instrument = settings.instrument;
      }
      if (typeof settings.guitarCapo === 'number') {
        this.guitarCapo = Math.max(0, Math.min(10, settings.guitarCapo));
      }
      if (typeof settings.guitarCapoKey === 'string') {
        this.guitarCapoKey = settings.guitarCapoKey;
      }
      if (typeof settings.guitarLeftHanded === 'boolean') {
        this.guitarLeftHanded = settings.guitarLeftHanded;
      }
      if (typeof settings.guitarLabelMode === 'string') {
        this.guitarLabelMode = settings.guitarLabelMode;
      }
      if (typeof global.syncInstrumentUI === 'function') global.syncInstrumentUI();
      if (global.PianoKeyboard && typeof global.PianoKeyboard.syncAll === 'function') {
        global.PianoKeyboard.syncAll();
      }

      if (settings.paletteId && global.ThemeManager && typeof global.ThemeManager.apply === 'function') {
        global.ThemeManager.apply(settings.paletteId, settings.customBg || null, true);
      }

      this.save();
    }
  };

  global.AppState = AppState;

  document.addEventListener('DOMContentLoaded', () => {
    AppState.load();

    // Header: Settings Modal (Sound, Notation & Color Palette)
    const settingsModal = document.getElementById('settings-modal');
    const settingsOpenBtn = document.getElementById('btn-settings');
    const settingsCloseBtn = document.getElementById('settings-close');
    if (settingsOpenBtn && settingsModal) {
      settingsOpenBtn.addEventListener('click', () => {
        if (global.ThemeManager && typeof global.ThemeManager.renderPicker === 'function') {
          global.ThemeManager.renderPicker();
        }
        settingsModal.classList.add('open');
      });
    }
    if (settingsCloseBtn && settingsModal) {
      settingsCloseBtn.addEventListener('click', () => settingsModal.classList.remove('open'));
    }
    if (settingsModal) {
      settingsModal.addEventListener('click', (e) => {
        if (e.target === settingsModal) settingsModal.classList.remove('open');
      });
    }

    // Header: Notation Toggle
    const symBtn = document.getElementById('btn-notation');
    const syncNotationUI = () => {
      symBtn.textContent = AppState.useSymbols ? 'Notation: Symbols (° ø + Δ)' : 'Notation: Text (dim aug maj)';
      try { global.DeckFlashcardsModule.renderCard(); } catch (e) {}
      try { global.FlashcardsModule.refreshNotation(); } catch (e) {}
      try { global.ReverseModule.render(); } catch (e) {}
      try { global.SlashModule.render(); } catch (e) {}
      try { global.JazzModule.render(); } catch (e) {}
      try { global.DecksModule.refreshTypeDropdown(); global.DecksModule.render(); } catch (e) {}
      try { global.HarmonyModule.render(); } catch (e) {}
      try { global.VocalModule.render(); } catch (e) {}
    };
    global.syncNotationUI = syncNotationUI;
    symBtn.textContent = AppState.useSymbols ? 'Notation: Symbols (° ø + Δ)' : 'Notation: Text (dim aug maj)';
    symBtn.addEventListener('click', () => {
      AppState.useSymbols = !AppState.useSymbols;
      AppState.save();
      syncNotationUI();
    });

    // Header: Sound ON/OFF Toggle + iPad Safari Audio Unlock
    const audioBtn = document.getElementById('btn-audio');
    const syncAudioUI = () => {
      if (AppState.soundEnabled) {
        audioBtn.textContent = '🔊 Sound: ON';
        audioBtn.classList.add('ready');
      } else {
        audioBtn.textContent = '🔇 Sound: OFF';
        audioBtn.classList.remove('ready');
      }
    };
    global.syncAudioUI = syncAudioUI;
    global.PianoAudio.setEnabled(AppState.soundEnabled);
    syncAudioUI();

    audioBtn.addEventListener('click', () => {
      AppState.soundEnabled = !AppState.soundEnabled;
      global.PianoAudio.setEnabled(AppState.soundEnabled);
      AppState.save();
      syncAudioUI();
      if (AppState.soundEnabled) {
        global.PianoAudio.playNotes([60, 64, 67], { duration: 0.65 });
      }
    });

    // Settings Modal: Instrument & Left-Handed Guitar Toggle
    const instPianoBtn = document.getElementById('btn-inst-piano');
    const instGuitarBtn = document.getElementById('btn-inst-guitar');
    const guitarLhBtn = document.getElementById('btn-guitar-lh');
    const syncInstrumentUI = () => {
      if (instPianoBtn) instPianoBtn.classList.toggle('active-pill', AppState.instrument !== 'guitar');
      if (instGuitarBtn) instGuitarBtn.classList.toggle('active-pill', AppState.instrument === 'guitar');
      if (guitarLhBtn) {
        guitarLhBtn.textContent = AppState.guitarLeftHanded ? 'Left-Handed Flip: ON' : 'Left-Handed Flip: OFF';
        guitarLhBtn.classList.toggle('active-pill', AppState.guitarLeftHanded);
      }
    };
    global.syncInstrumentUI = syncInstrumentUI;
    syncInstrumentUI();

    if (instPianoBtn) {
      instPianoBtn.addEventListener('click', () => {
        if (global.PianoKeyboard) global.PianoKeyboard.setGlobalInstrument('piano');
      });
    }
    if (instGuitarBtn) {
      instGuitarBtn.addEventListener('click', () => {
        if (global.PianoKeyboard) global.PianoKeyboard.setGlobalInstrument('guitar');
      });
    }
    if (guitarLhBtn) {
      guitarLhBtn.addEventListener('click', () => {
        if (global.PianoKeyboard) global.PianoKeyboard.setGlobalLeftHanded(!AppState.guitarLeftHanded);
      });
    }

    document.body.addEventListener('pointerdown', () => {
      if (AppState.soundEnabled) global.PianoAudio.unlock();
    }, { once: true });

    // Header: Circle of Fifths Test (opens circle.html in new window, or fallback modal)
    const cofModal = document.getElementById('cof-modal');
    const cofMount = document.getElementById('cof-modal-body');
    let cofMounted = false;

    const openCofFallback = () => {
      if (!cofMounted) {
        global.mountCircleOfFifths(cofMount);
        cofMounted = true;
      }
      cofModal.classList.add('open');
    };

    document.getElementById('btn-cof').addEventListener('click', () => {
      const win = window.open('circle.html', '_blank', 'width=1120,height=820');
      if (!win || win.closed || typeof win.closed === 'undefined') {
        openCofFallback();
      }
    });

    document.getElementById('cof-modal-close').addEventListener('click', () => {
      cofModal.classList.remove('open');
    });
    document.getElementById('cof-modal-popout').addEventListener('click', () => {
      window.open('circle.html', '_blank', 'width=1120,height=820');
    });

    // Tabs
    const tabBtns = document.querySelectorAll('.tab-btn');
    const panels = document.querySelectorAll('.tab-panel');
    tabBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        const target = btn.getAttribute('data-tab');
        tabBtns.forEach(b => b.classList.toggle('active', b === btn));
        panels.forEach(p => p.classList.toggle('active', p.id === target));
        if (target === 'tab-deck-flashcards' && global.DeckFlashcardsModule) {
          global.DeckFlashcardsModule.syncDecks(false);
        }
        if (target === 'tab-flashcards' && global.FlashcardsModule) {
          global.FlashcardsModule.syncActiveDeckLabel();
        }
        if (target !== 'tab-vocal' && global.VocalModule) {
          global.VocalModule.stopExercise();
        }
      });
    });

    // Initialize all 5 modules with isolated error boundaries (My Decks before or synced right after Flashcards)
    const modules = [
      ['My Decks', global.DecksModule],
      ['Deck Flashcards', global.DeckFlashcardsModule],
      ['Chord Builder', global.FlashcardsModule],
      ['Reverse Finder', global.ReverseModule],
      ['Slash Builder', global.SlashModule],
      ['Jazz Builder', global.JazzModule],
      ['Harmony', global.HarmonyModule],
      ['Vocal Coach', global.VocalModule]
    ];
    modules.forEach(([name, mod]) => {
      try {
        if (mod && typeof mod.init === 'function') mod.init();
      } catch (err) {
        showDiagnostic(`${name} failed to initialize: ${err.message}`);
      }
    });


    // Final sync so Flashcards badge always matches the loaded active deck
    try { global.FlashcardsModule.syncActiveDeckLabel(); } catch (e) {}

    // Service Worker Registration & Manual Update Check (Android Chrome / iOS / iPadOS)
    const updateBanner = document.getElementById('pwa-update-banner');
    const updateReloadBtn = document.getElementById('pwa-update-reload');
    const checkUpdatesBtn = document.getElementById('btn-check-updates');
    const updateStatusEl = document.getElementById('pwa-update-status');
    let swReg = null;
    let swRefreshing = false;

    const showUpdateReady = () => {
      if (updateBanner) updateBanner.style.display = 'flex';
      if (updateStatusEl) updateStatusEl.textContent = 'New version ready — tap Update Now to reload.';
    };

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').then((reg) => {
        swReg = reg;
        if (reg.waiting) showUpdateReady();
        reg.addEventListener('updatefound', () => {
          const nw = reg.installing;
          if (!nw) return;
          nw.addEventListener('statechange', () => {
            if (nw.state === 'installed' && navigator.serviceWorker.controller) {
              showUpdateReady();
            }
          });
        });
      }).catch(() => {});

      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (swRefreshing) return;
        swRefreshing = true;
        window.location.reload();
      });
    }

    if (updateReloadBtn) {
      updateReloadBtn.addEventListener('click', () => {
        if (swReg && swReg.waiting) {
          swReg.waiting.postMessage({ type: 'SKIP_WAITING' });
        } else {
          window.location.reload();
        }
      });
    }

    if (checkUpdatesBtn) {
      checkUpdatesBtn.addEventListener('click', () => {
        if (!swReg) {
          if (updateStatusEl) updateStatusEl.textContent = 'Reloading to check for latest version...';
          window.location.reload();
          return;
        }
        if (updateStatusEl) updateStatusEl.textContent = 'Checking for updates...';
        swReg.update().then(() => {
          if (swReg.waiting) {
            showUpdateReady();
          } else {
            setTimeout(() => {
              if (swReg.waiting) showUpdateReady();
              else if (updateStatusEl) updateStatusEl.textContent = 'You are on the latest version (v27).';
            }, 900);
          }
        }).catch(() => {
          if (updateStatusEl) updateStatusEl.textContent = 'Offline — using cached v27.';
        });
      });
    }
  });
})(window);
