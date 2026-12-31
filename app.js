/* Main App Coordinator, Error Isolation, Settings Sync & LocalStorage Persistence */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'piano_chord_master_v5';

  const diagnosticEntries = [];

  function buildDiagnosticReport() {
    const verMeta = document.querySelector('meta[name="app-version"]');
    const ver = verMeta ? ('v' + verMeta.getAttribute('content')) : 'v49';
    const activeTabBtn = document.querySelector('.tab-btn.active');
    const activeTab = activeTabBtn ? activeTabBtn.textContent.trim() : 'Unknown';
    const inst = (global.AppState && global.AppState.instrument) ? global.AppState.instrument : 'piano';
    const lines = [
      `Music Master Diagnostic Report (${ver})`,
      `Active Tab: ${activeTab} | Instrument: ${inst}`,
      `Time: ${new Date().toISOString()}`,
      `Device: ${navigator.userAgent}`,
      '---'
    ];
    diagnosticEntries.forEach((entry, idx) => {
      lines.push(`[${idx + 1}] ${entry.summary}`);
      if (entry.stack) lines.push(entry.stack);
    });
    return lines.join('\n');
  }

  function copyTextReliable(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      return navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
    }
    return fallbackCopy(text);
  }

  function fallbackCopy(text) {
    return new Promise((resolve, reject) => {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        ta.setSelectionRange(0, text.length);
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        if (ok) resolve();
        else reject(new Error('Copy failed'));
      } catch (err) {
        reject(err);
      }
    });
  }

  function showDiagnostic(msg, stack) {
    const summary = String(msg || 'Unknown error');
    const cleanStack = stack ? String(stack).trim().slice(0, 800) : '';
    if (!diagnosticEntries.length || diagnosticEntries[0].summary !== summary) {
      diagnosticEntries.unshift({ summary, stack: cleanStack });
      if (diagnosticEntries.length > 5) diagnosticEntries.pop();
    }

    let bar = document.getElementById('pcm-error-bar');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'pcm-error-bar';
      bar.className = 'pcm-error-bar';
      bar.innerHTML = `
        <div class="pcm-error-text" id="pcm-error-text"></div>
        <div class="pcm-error-actions">
          <button type="button" class="btn btn-sm pcm-error-copy" id="pcm-error-copy">📋 Copy Error</button>
          <button type="button" class="btn btn-sm pcm-error-close" id="pcm-error-close" aria-label="Dismiss error" title="Dismiss">✕</button>
        </div>
      `;
      document.body.prepend(bar);

      const copyBtn = bar.querySelector('#pcm-error-copy');
      copyBtn.addEventListener('click', () => {
        const report = buildDiagnosticReport();
        copyTextReliable(report).then(() => {
          copyBtn.textContent = '✔ Copied!';
          setTimeout(() => { copyBtn.textContent = '📋 Copy Error'; }, 2000);
        }).catch(() => {
          window.prompt('Copy this diagnostic report:', report);
        });
      });

      const closeBtn = bar.querySelector('#pcm-error-close');
      closeBtn.addEventListener('click', () => {
        bar.style.display = 'none';
      });
    }

    bar.style.display = 'flex';
    const txtEl = bar.querySelector('#pcm-error-text');
    if (txtEl) {
      const countTag = diagnosticEntries.length > 1 ? ` (+${diagnosticEntries.length - 1} more)` : '';
      txtEl.textContent = 'Diagnostic: ' + summary + countTag;
    }
  }

  global.addEventListener('error', (e) => {
    const file = (e.filename || '').split('/').pop();
    const loc = file ? `${file}:${e.lineno}${e.colno ? ':' + e.colno : ''}` : `line ${e.lineno || '?'}`;
    const stack = (e.error && e.error.stack) ? e.error.stack : '';
    showDiagnostic(`${e.message} (${loc})`, stack);
  });

  global.addEventListener('unhandledrejection', (e) => {
    const reason = e && e.reason;
    const msg = reason && reason.message ? reason.message : String(reason || 'Unhandled promise rejection');
    const stack = (reason && reason.stack) ? reason.stack : '';
    showDiagnostic(`Async Error: ${msg}`, stack);
  });

  function defaultDecks() {
    return [
      {
        name: 'Smooth Jazz ii–V–I (C)',
        deckType: 'song',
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
        deckType: 'song',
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
    masterVolume: 85,
    feedbackSounds: true,
    autoMuteFeedbackOnMidi: true,
    instrument: 'piano',
    guitarCapo: 0,
    guitarCapoKey: '',
    guitarLeftHanded: false,
    guitarLabelMode: 'both',
    notesMicSensitivity: 5,
    midiThruAudio: false,
    rhythmBpm: 72,
    rhythmToleranceMs: 35,
    rhythmOffsetMs: 0,
    rhythmSubClick: false,
    rhythmSongVoicing: 'jazz-shell',
    activeDeckIdx: 0,
    reviewPile: [],
    decks: defaultDecks(),

    deckSignature(d) {
      const name = String((d && d.name) || '').trim().toLowerCase();
      const dtype = (d && d.deckType === 'flashcard') ? 'flashcard' : 'song';
      const cards = Array.isArray(d && d.cards) ? d.cards : [];
      return name + '::' + dtype + '::' + JSON.stringify(cards);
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
        if (typeof parsed.masterVolume === 'number') {
          this.masterVolume = Math.max(0, Math.min(100, Math.round(parsed.masterVolume)));
        }
        if (typeof parsed.feedbackSounds === 'boolean') this.feedbackSounds = parsed.feedbackSounds;
        if (typeof parsed.autoMuteFeedbackOnMidi === 'boolean') this.autoMuteFeedbackOnMidi = parsed.autoMuteFeedbackOnMidi;
        if (parsed.instrument === 'guitar' || parsed.instrument === 'piano') this.instrument = parsed.instrument;
        if (typeof parsed.guitarCapo === 'number') this.guitarCapo = Math.max(0, Math.min(10, parsed.guitarCapo));
        if (typeof parsed.guitarCapoKey === 'string') this.guitarCapoKey = parsed.guitarCapoKey;
        if (typeof parsed.guitarLeftHanded === 'boolean') this.guitarLeftHanded = parsed.guitarLeftHanded;
        if (typeof parsed.guitarLabelMode === 'string') this.guitarLabelMode = parsed.guitarLabelMode;
        if (typeof parsed.notesMicSensitivity === 'number') {
          this.notesMicSensitivity = Math.max(1, Math.min(10, Math.round(parsed.notesMicSensitivity)));
        }
        if (typeof parsed.midiThruAudio === 'boolean') {
          this.midiThruAudio = parsed.midiThruAudio;
        }
        if (typeof parsed.rhythmBpm === 'number') {
          this.rhythmBpm = Math.max(20, Math.min(200, Math.round(parsed.rhythmBpm)));
        }
        if (typeof parsed.rhythmToleranceMs === 'number') {
          this.rhythmToleranceMs = Math.max(15, Math.min(200, Math.round(parsed.rhythmToleranceMs)));
        }
        if (typeof parsed.rhythmOffsetMs === 'number') {
          this.rhythmOffsetMs = Math.max(-100, Math.min(100, Math.round(parsed.rhythmOffsetMs)));
        }
        if (typeof parsed.rhythmSubClick === 'boolean') {
          this.rhythmSubClick = parsed.rhythmSubClick;
        }
        if (parsed.rhythmSongVoicing === 'jazz-shell' || parsed.rhythmSongVoicing === 'easy-shell' || parsed.rhythmSongVoicing === 'full') {
          this.rhythmSongVoicing = parsed.rhythmSongVoicing;
        }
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
          masterVolume: this.masterVolume,
          feedbackSounds: this.feedbackSounds,
          autoMuteFeedbackOnMidi: this.autoMuteFeedbackOnMidi,
          instrument: this.instrument,
          guitarCapo: this.guitarCapo,
          guitarCapoKey: this.guitarCapoKey,
          guitarLeftHanded: this.guitarLeftHanded,
          guitarLabelMode: this.guitarLabelMode,
          notesMicSensitivity: this.notesMicSensitivity,
          midiThruAudio: this.midiThruAudio,
          rhythmBpm: this.rhythmBpm,
          rhythmToleranceMs: this.rhythmToleranceMs,
          rhythmOffsetMs: this.rhythmOffsetMs,
          rhythmSubClick: this.rhythmSubClick,
          rhythmSongVoicing: this.rhythmSongVoicing,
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
        masterVolume: this.masterVolume,
        feedbackSounds: Boolean(this.feedbackSounds),
        autoMuteFeedbackOnMidi: Boolean(this.autoMuteFeedbackOnMidi),
        instrument: this.instrument,
        guitarCapo: this.guitarCapo,
        guitarCapoKey: this.guitarCapoKey,
        guitarLeftHanded: Boolean(this.guitarLeftHanded),
        guitarLabelMode: this.guitarLabelMode,
        notesMicSensitivity: this.notesMicSensitivity,
        midiThruAudio: Boolean(this.midiThruAudio),
        rhythmBpm: this.rhythmBpm,
        rhythmToleranceMs: this.rhythmToleranceMs,
        rhythmOffsetMs: this.rhythmOffsetMs,
        rhythmSubClick: Boolean(this.rhythmSubClick),
        rhythmSongVoicing: this.rhythmSongVoicing || 'jazz-shell'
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
      if (typeof settings.masterVolume === 'number') {
        this.masterVolume = Math.max(0, Math.min(100, Math.round(settings.masterVolume)));
        if (global.PianoAudio && global.PianoAudio.setMasterVolume) global.PianoAudio.setMasterVolume(this.masterVolume / 100);
        if (typeof global.syncAudioExtrasUI === 'function') global.syncAudioExtrasUI();
      }
      if (typeof settings.feedbackSounds === 'boolean') {
        this.feedbackSounds = settings.feedbackSounds;
        if (global.PianoAudio && global.PianoAudio.setFeedbackEnabled) global.PianoAudio.setFeedbackEnabled(this.feedbackSounds);
        if (typeof global.syncAudioExtrasUI === 'function') global.syncAudioExtrasUI();
      }
      if (typeof settings.autoMuteFeedbackOnMidi === 'boolean') {
        this.autoMuteFeedbackOnMidi = settings.autoMuteFeedbackOnMidi;
        if (global.PianoAudio && global.PianoAudio.setAutoMuteFeedbackOnMidi) global.PianoAudio.setAutoMuteFeedbackOnMidi(this.autoMuteFeedbackOnMidi);
        if (typeof global.syncAudioExtrasUI === 'function') global.syncAudioExtrasUI();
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
      if (typeof settings.notesMicSensitivity === 'number') {
        this.notesMicSensitivity = Math.max(1, Math.min(10, Math.round(settings.notesMicSensitivity)));
        if (typeof global.syncMicSensitivityUI === 'function') global.syncMicSensitivityUI();
      }
      if (typeof settings.midiThruAudio === 'boolean') {
        this.midiThruAudio = settings.midiThruAudio;
        if (typeof global.syncMidiThruUI === 'function') global.syncMidiThruUI();
      }
      if (typeof settings.rhythmBpm === 'number') this.rhythmBpm = Math.max(20, Math.min(200, Math.round(settings.rhythmBpm)));
      if (typeof settings.rhythmToleranceMs === 'number') this.rhythmToleranceMs = Math.max(15, Math.min(200, Math.round(settings.rhythmToleranceMs)));
      if (typeof settings.rhythmOffsetMs === 'number') this.rhythmOffsetMs = Math.max(-100, Math.min(100, Math.round(settings.rhythmOffsetMs)));
      if (typeof settings.rhythmSubClick === 'boolean') this.rhythmSubClick = settings.rhythmSubClick;
      if (global.RhythmModule && typeof global.RhythmModule.syncControlsUI === 'function') {
        global.RhythmModule.bpm = this.rhythmBpm;
        global.RhythmModule.toleranceMs = this.rhythmToleranceMs;
        global.RhythmModule.offsetMs = this.rhythmOffsetMs;
        global.RhythmModule.subClickSound = Boolean(this.rhythmSubClick);
        if (settings.rhythmSongVoicing) {
          this.rhythmSongVoicing = settings.rhythmSongVoicing;
          global.RhythmModule.songVoicingMode = this.rhythmSongVoicing;
        }
        global.RhythmModule.syncControlsUI();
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
    if (global.PianoAudio.setMasterVolume) global.PianoAudio.setMasterVolume(AppState.masterVolume / 100);
    if (global.PianoAudio.setFeedbackEnabled) global.PianoAudio.setFeedbackEnabled(AppState.feedbackSounds);
    if (global.PianoAudio.setAutoMuteFeedbackOnMidi) global.PianoAudio.setAutoMuteFeedbackOnMidi(AppState.autoMuteFeedbackOnMidi);
    syncAudioUI();

    const volSlider = document.getElementById('settings-master-vol');
    const volVal = document.getElementById('settings-master-vol-val');
    const fbBtn = document.getElementById('btn-feedback-sound');
    const fbAutoBtn = document.getElementById('btn-feedback-automute');

    const syncAudioExtrasUI = () => {
      if (volSlider) volSlider.value = String(AppState.masterVolume);
      if (volVal) volVal.textContent = `${AppState.masterVolume}%`;
      if (fbBtn) {
        fbBtn.textContent = AppState.feedbackSounds ? '🔔 Feedback: ON' : '🔕 Feedback: OFF';
        fbBtn.classList.toggle('active-pill', AppState.feedbackSounds);
      }
      if (fbAutoBtn) {
        fbAutoBtn.textContent = AppState.autoMuteFeedbackOnMidi ? '🎹 Auto-Mute on MIDI: ON' : '🎹 Auto-Mute on MIDI: OFF';
        fbAutoBtn.classList.toggle('active-pill', AppState.autoMuteFeedbackOnMidi);
      }
    };
    global.syncAudioExtrasUI = syncAudioExtrasUI;
    syncAudioExtrasUI();

    if (volSlider) {
      volSlider.addEventListener('input', (e) => {
        const v = Math.max(0, Math.min(100, Math.round(Number(e.target.value) || 0)));
        AppState.masterVolume = v;
        if (global.PianoAudio.setMasterVolume) global.PianoAudio.setMasterVolume(v / 100);
        AppState.save();
        syncAudioExtrasUI();
      });
    }
    if (fbBtn) {
      fbBtn.addEventListener('click', () => {
        AppState.feedbackSounds = !AppState.feedbackSounds;
        if (global.PianoAudio.setFeedbackEnabled) global.PianoAudio.setFeedbackEnabled(AppState.feedbackSounds);
        AppState.save();
        syncAudioExtrasUI();
      });
    }
    if (fbAutoBtn) {
      fbAutoBtn.addEventListener('click', () => {
        AppState.autoMuteFeedbackOnMidi = !AppState.autoMuteFeedbackOnMidi;
        if (global.PianoAudio.setAutoMuteFeedbackOnMidi) global.PianoAudio.setAutoMuteFeedbackOnMidi(AppState.autoMuteFeedbackOnMidi);
        AppState.save();
        syncAudioExtrasUI();
      });
    }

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

    // Settings Modal: Notes Trainer Mic Sensitivity (1 = Low .. 5 = Balanced .. 10 = High)
    const micSensSlider = document.getElementById('settings-mic-sens');
    const micSensVal = document.getElementById('settings-mic-sens-val');
    const micSensDesc = (v) => {
      if (v <= 2) return `${v} (Low)`;
      if (v <= 4) return `${v} (Moderate)`;
      if (v <= 6) return `${v} (Balanced)`;
      if (v <= 8) return `${v} (Sensitive)`;
      return `${v} (High)`;
    };
    const syncMicSensitivityUI = () => {
      const v = Math.max(1, Math.min(10, Math.round(AppState.notesMicSensitivity || 5)));
      if (micSensSlider) micSensSlider.value = String(v);
      if (micSensVal) micSensVal.textContent = micSensDesc(v);
    };
    global.syncMicSensitivityUI = syncMicSensitivityUI;
    syncMicSensitivityUI();

    if (micSensSlider) {
      micSensSlider.addEventListener('input', (e) => {
        AppState.notesMicSensitivity = Math.max(1, Math.min(10, Math.round(Number(e.target.value) || 5)));
        AppState.save();
        syncMicSensitivityUI();
      });
    }

    // Global USB-C / Web MIDI Controls (Header + Settings)
    const hdrMidiBtn = document.getElementById('btn-midi');
    const setMidiBtn = document.getElementById('btn-settings-midi');
    const midiThruBtn = document.getElementById('btn-settings-midi-thru');

    const syncMidiThruUI = () => {
      if (!midiThruBtn) return;
      const on = Boolean(AppState.midiThruAudio);
      midiThruBtn.textContent = on ? 'MIDI Thru Sound: ON' : 'MIDI Thru Sound: OFF';
      midiThruBtn.classList.toggle('active-pill', on);
    };
    global.syncMidiThruUI = syncMidiThruUI;
    syncMidiThruUI();

    if (hdrMidiBtn && global.MidiInput) {
      hdrMidiBtn.addEventListener('click', () => global.MidiInput.toggle());
    }
    if (setMidiBtn && global.MidiInput) {
      setMidiBtn.addEventListener('click', () => global.MidiInput.toggle());
    }
    if (midiThruBtn) {
      midiThruBtn.addEventListener('click', () => {
        AppState.midiThruAudio = !AppState.midiThruAudio;
        AppState.save();
        syncMidiThruUI();
      });
    }
    if (global.MidiInput) {
      global.MidiInput.syncUI();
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
        if (target === 'tab-notes-trainer' && global.NotesTrainerModule && global.NotesTrainerModule.piano) {
          global.NotesTrainerModule.piano.centerOnMidi(60);
        } else {
          // Ensure newly revealed tabs' C1–C7 keyboard starts centered around Middle C (C4)
          const activePanel = document.getElementById(target);
          if (activePanel && global.PianoKeyboard && Array.isArray(global.PianoKeyboard._instances)) {
            global.PianoKeyboard._instances.forEach(p => {
              if (p.container && activePanel.contains(p.container) && !p._centeredOnReveal) {
                p._centeredOnReveal = true;
                p.centerOnMidi(60);
              }
            });
          }
        }
        if (target !== 'tab-notes-trainer' && global.NotesTrainerModule) {
          global.NotesTrainerModule.stop();
          global.NotesTrainerModule.stopMic();
        }
        if (target !== 'tab-rhythm' && global.RhythmModule) {
          global.RhythmModule.stop();
        } else if (target === 'tab-rhythm' && global.RhythmModule && typeof global.RhythmModule.syncSongDecks === 'function') {
          global.RhythmModule.syncSongDecks(false);
        }
      });
    });

    // Initialize all 5 modules with isolated error boundaries (My Decks before or synced right after Flashcards)
    const modules = [
      ['My Decks', global.DecksModule],
      ['Deck Flashcards', global.DeckFlashcardsModule],
      ['Notes Trainer', global.NotesTrainerModule],
      ['Rhythm Coach', global.RhythmModule],
      ['Chord Builder', global.FlashcardsModule],
      ['Jazz Builder', global.JazzModule],
      ['Harmony', global.HarmonyModule],
      ['Vocal Coach', global.VocalModule]
    ];
    modules.forEach(([name, mod]) => {
      try {
        if (mod && typeof mod.init === 'function') mod.init();
      } catch (err) {
        showDiagnostic(`${name} failed to initialize: ${err.message}`, err && err.stack);
      }
    });


    // Final sync so Flashcards badge always matches the loaded active deck
    try { global.FlashcardsModule.syncActiveDeckLabel(); } catch (e) {}

    // Auto-Detection for New GitHub Pages Builds + Service Worker Sync (iPadOS / iOS / Android)
    const verMeta = document.querySelector('meta[name="app-version"]');
    const LOCAL_VERSION = verMeta ? (parseInt(verMeta.getAttribute('content'), 10) || 49) : 49;

    const updateBanner = document.getElementById('pwa-update-banner');
    const updateBannerText = document.getElementById('pwa-update-banner-text');
    const updateReloadBtn = document.getElementById('pwa-update-reload');
    const updateDismissBtn = document.getElementById('pwa-update-dismiss');
    const checkUpdatesBtn = document.getElementById('btn-check-updates');
    const settingsUpdateNowBtn = document.getElementById('btn-settings-update-now');
    const updateStatusEl = document.getElementById('pwa-update-status');

    let swReg = null;
    let swRefreshing = false;
    let userInitiatedUpdate = false;
    let detectedRemoteVersion = null;
    let bannerDismissedForVersion = null;
    let lastAutoCheckAt = 0;
    let checkInFlight = false;

    const formatTimeNow = () => {
      try {
        return new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
      } catch (e) {
        return '';
      }
    };

    const parseVersionFromHtml = (htmlText) => {
      if (!htmlText) return null;
      try {
        const doc = new DOMParser().parseFromString(htmlText, 'text/html');
        const m = doc.querySelector('meta[name="app-version"]');
        if (m) {
          const v = parseInt(m.getAttribute('content'), 10);
          if (!Number.isNaN(v)) return v;
        }
        const f = doc.querySelector('.app-footer');
        if (f && f.textContent) {
          const fm = f.textContent.match(/v(\d+)/i);
          if (fm) return parseInt(fm[1], 10);
        }
      } catch (e) {}
      const fallback = htmlText.match(/Music Master\s*·\s*v(\d+)/i);
      return fallback ? parseInt(fallback[1], 10) : null;
    };

    const showUpdateAvailable = (remoteVer, forceShowBanner) => {
      const targetVer = remoteVer || detectedRemoteVersion;
      if (targetVer && targetVer > LOCAL_VERSION) {
        detectedRemoteVersion = targetVer;
      }
      const label = detectedRemoteVersion
        ? `✨ New build available: Music Master v${detectedRemoteVersion} (you have v${LOCAL_VERSION})`
        : `✨ A new build of Music Master is ready (you have v${LOCAL_VERSION})`;

      if (updateBannerText) updateBannerText.textContent = label;
      if (updateBanner && (forceShowBanner || bannerDismissedForVersion !== (detectedRemoteVersion || 'sw'))) {
        updateBanner.style.display = 'flex';
      }
      if (updateStatusEl) {
        updateStatusEl.textContent = detectedRemoteVersion
          ? `Update available: v${detectedRemoteVersion} is ready (running v${LOCAL_VERSION}).`
          : `Update ready to install (running v${LOCAL_VERSION}).`;
      }
      if (settingsUpdateNowBtn) {
        settingsUpdateNowBtn.style.display = '';
        settingsUpdateNowBtn.textContent = detectedRemoteVersion ? `⬇ Update to v${detectedRemoteVersion}` : '⬇ Update Now';
      }
    };

    const applyUpdateNow = async () => {
      userInitiatedUpdate = true;
      if (updateReloadBtn) {
        updateReloadBtn.disabled = true;
        updateReloadBtn.textContent = 'Updating...';
      }
      if (settingsUpdateNowBtn) {
        settingsUpdateNowBtn.disabled = true;
        settingsUpdateNowBtn.textContent = 'Updating...';
      }
      if (updateStatusEl) updateStatusEl.textContent = 'Installing latest build...';

      // Clear cached app assets (never touches localStorage decks/settings)
      try {
        if ('caches' in global) {
          const keys = await caches.keys();
          await Promise.all(keys.map((k) => caches.delete(k)));
        }
      } catch (e) {}

      // Activate waiting service worker if present
      try {
        if (swReg) {
          await swReg.update().catch(() => {});
          if (swReg.waiting) {
            swReg.waiting.postMessage({ type: 'SKIP_WAITING' });
          }
        }
      } catch (e) {}

      // Reload cleanly with cache-busting parameter so GitHub Pages serves fresh files
      setTimeout(() => {
        try {
          const nextUrl = new URL(window.location.href);
          nextUrl.searchParams.set('updated', String(detectedRemoteVersion || Date.now()));
          window.location.replace(nextUrl.toString());
        } catch (e) {
          window.location.reload();
        }
      }, 220);
    };

    // Strip temporary ?updated= query parameter after reload so URL stays clean
    try {
      const curUrl = new URL(window.location.href);
      if (curUrl.searchParams.has('updated')) {
        curUrl.searchParams.delete('updated');
        window.history.replaceState({}, document.title, curUrl.toString());
      }
    } catch (e) {}

    const checkForGitHubUpdate = async (isManual) => {
      if (checkInFlight) return;
      const now = Date.now();
      if (!isManual && (now - lastAutoCheckAt) < 120000) return; // throttle auto-checks to once per 2 min
      lastAutoCheckAt = now;
      checkInFlight = true;

      if (isManual) {
        if (checkUpdatesBtn) {
          checkUpdatesBtn.disabled = true;
          checkUpdatesBtn.textContent = 'Checking...';
        }
        if (updateStatusEl) updateStatusEl.textContent = 'Checking GitHub for new builds...';
      }

      try {
        // 1. Trigger Service Worker update check in parallel
        if (swReg) {
          swReg.update().catch(() => {});
        }

        // 2. Fetch live index.html from GitHub Pages bypassing all caches
        const res = await fetch(`./index.html?update_check=${Date.now()}`, {
          cache: 'no-store',
          headers: { 'Cache-Control': 'no-cache' }
        });

        if (res && res.ok) {
          const html = await res.text();
          const remoteVer = parseVersionFromHtml(html);

          if (remoteVer && remoteVer > LOCAL_VERSION) {
            showUpdateAvailable(remoteVer, isManual);
          } else if (swReg && swReg.waiting) {
            showUpdateAvailable(null, isManual);
          } else if (isManual && updateStatusEl) {
            const t = formatTimeNow();
            updateStatusEl.textContent = `Up to date — running v${LOCAL_VERSION}${t ? ` (checked ${t})` : ''}.`;
          }
        } else if (isManual && updateStatusEl) {
          updateStatusEl.textContent = `Could not reach GitHub right now (running v${LOCAL_VERSION}).`;
        }
      } catch (err) {
        if (isManual && updateStatusEl) {
          updateStatusEl.textContent = `Offline — cannot check GitHub right now (running v${LOCAL_VERSION}).`;
        }
      } finally {
        checkInFlight = false;
        if (isManual && checkUpdatesBtn) {
          checkUpdatesBtn.disabled = false;
          checkUpdatesBtn.textContent = '🔄 Check for Updates';
        }
      }
    };

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').then((reg) => {
        swReg = reg;
        if (reg.waiting) showUpdateAvailable(null, false);
        reg.addEventListener('updatefound', () => {
          const nw = reg.installing;
          if (!nw) return;
          nw.addEventListener('statechange', () => {
            if (nw.state === 'installed' && navigator.serviceWorker.controller) {
              showUpdateAvailable(null, false);
            }
          });
        });
      }).catch(() => {});

      navigator.serviceWorker.addEventListener('controllerchange', () => {
        // Strictly opt-in: only reload when the user explicitly clicked Update Now
        if (!userInitiatedUpdate || swRefreshing) return;
        swRefreshing = true;
        window.location.reload();
      });
    }

    const forceRefreshBtn = document.getElementById('btn-force-refresh');
    if (updateReloadBtn) updateReloadBtn.addEventListener('click', applyUpdateNow);
    if (settingsUpdateNowBtn) settingsUpdateNowBtn.addEventListener('click', applyUpdateNow);
    if (forceRefreshBtn) forceRefreshBtn.addEventListener('click', applyUpdateNow);
    if (updateDismissBtn) {
      updateDismissBtn.addEventListener('click', () => {
        bannerDismissedForVersion = detectedRemoteVersion || 'sw';
        if (updateBanner) updateBanner.style.display = 'none';
      });
    }
    if (checkUpdatesBtn) {
      checkUpdatesBtn.addEventListener('click', () => checkForGitHubUpdate(true));
    }

    // Automatic checks: on launch (1.5s), when returning to the app, and every 15 minutes
    setTimeout(() => checkForGitHubUpdate(false), 1500);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') checkForGitHubUpdate(false);
    });
    window.addEventListener('focus', () => checkForGitHubUpdate(false));
    setInterval(() => checkForGitHubUpdate(false), 15 * 60 * 1000);
  });
})(window);
