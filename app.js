/* Main App Coordinator, Error Isolation, Settings Sync & LocalStorage Persistence */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'piano_chord_master_v5';

  const diagnosticEntries = [];

  function buildDiagnosticReport() {
    const verMeta = document.querySelector('meta[name="app-version"]');
    const ver = verMeta ? ('v' + verMeta.getAttribute('content')) : 'v61';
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

  function defaultStarterFlashcardDecks() {
    // Helper to build exact stacked RH inversion voicings (plus matching LH bass)
    const invCard = (rootPc, chordId, bassPc, label, midis) => ({
      rootPc,
      chordId,
      bassPc,
      beats: 4,
      customMidi: midis.slice().sort((a, b) => a - b),
      customBass: [Math.min(...midis)],
      customLabel: label
    });

    return [
      {
        name: 'Triad Inversions (Major & Minor)',
        deckType: 'flashcard',
        keySig: 'maj:0',
        cards: [
          invCard(0, 'maj', null, 'C (Root)',          [48, 60, 64, 67]),
          invCard(0, 'maj', 4,    'C/E (1st Inv)',     [52, 64, 67, 72]),
          invCard(0, 'maj', 7,    'C/G (2nd Inv)',     [55, 67, 72, 76]),
          invCard(9, 'm',   null, 'Am (Root)',         [45, 57, 60, 64]),
          invCard(9, 'm',   0,    'Am/C (1st Inv)',    [48, 60, 64, 69]),
          invCard(9, 'm',   4,    'Am/E (2nd Inv)',    [52, 64, 69, 72]),
          invCard(5, 'maj', null, 'F (Root)',          [53, 65, 69, 72]),
          invCard(5, 'maj', 9,    'F/A (1st Inv)',     [45, 57, 60, 65]),
          invCard(5, 'maj', 0,    'F/C (2nd Inv)',     [48, 60, 65, 69]),
          invCard(7, 'maj', null, 'G (Root)',          [43, 55, 59, 62]),
          invCard(7, 'maj', 11,   'G/B (1st Inv)',     [47, 59, 62, 67]),
          invCard(7, 'maj', 2,    'G/D (2nd Inv)',     [50, 62, 67, 71])
        ]
      },
      {
        name: '7th Chord Inversions (Cluster Drill)',
        deckType: 'flashcard',
        keySig: 'maj:0',
        cards: [
          invCard(0, 'maj7', null, 'CΔ7 (Root)',       [48, 60, 64, 67, 71]),
          invCard(0, 'maj7', 4,    'CΔ7/E (1st Inv)',  [52, 64, 67, 71, 72]),
          invCard(0, 'maj7', 7,    'CΔ7/G (2nd Inv)',  [43, 55, 59, 60, 64]),
          invCard(0, 'maj7', 11,   'CΔ7/B (3rd Inv)',  [47, 59, 60, 64, 67]),
          invCard(2, 'm7',   null, 'Dm7 (Root)',       [50, 62, 65, 69, 72]),
          invCard(2, 'm7',   5,    'Dm7/F (1st Inv)',  [53, 65, 69, 72, 74]),
          invCard(2, 'm7',   9,    'Dm7/A (2nd Inv)',  [45, 57, 60, 62, 65]),
          invCard(2, 'm7',   0,    'Dm7/C (3rd Inv)',  [48, 60, 62, 65, 69]),
          invCard(7, '7',    null, 'G7 (Root)',        [43, 55, 59, 62, 65]),
          invCard(7, '7',    11,   'G7/B (1st Inv)',   [47, 59, 62, 65, 67]),
          invCard(7, '7',    2,    'G7/D (2nd Inv)',   [50, 62, 65, 67, 71]),
          invCard(7, '7',    5,    'G7/F (3rd Inv)',   [53, 65, 67, 71, 74])
        ]
      },
      {
        name: 'Jazz Shells & ii–V–I Voicings',
        deckType: 'flashcard',
        keySig: 'auto',
        cards: [
          invCard(2,  'm9',   null, 'Dm9 (Shell)',     [50, 60, 64, 65, 69]),
          invCard(7,  '13',   null, 'G13 (Shell)',     [43, 53, 59, 64, 69]),
          invCard(0,  'maj9', null, 'CΔ9 (Shell)',     [48, 59, 62, 64, 67]),
          invCard(7,  'm9',   null, 'Gm9 (Shell)',     [43, 53, 58, 62, 69]),
          invCard(0,  '13',   null, 'C13 (Shell)',     [48, 58, 64, 69, 74]),
          invCard(5,  'maj9', null, 'FΔ9 (Shell)',     [41, 52, 57, 60, 67]),
          invCard(0,  'm9',   null, 'Cm9 (Shell)',     [48, 58, 62, 63, 67]),
          invCard(5,  '13',   null, 'F13 (Shell)',     [41, 51, 57, 62, 67]),
          invCard(10, 'maj9', null, 'B♭Δ9 (Shell)',    [46, 57, 60, 62, 65]),
          invCard(5,  'm9',   null, 'Fm9 (Shell)',     [41, 51, 55, 56, 60]),
          invCard(10, '13',   null, 'B♭13 (Shell)',    [46, 56, 62, 67, 72]),
          invCard(3,  'maj9', null, 'E♭Δ9 (Shell)',    [51, 62, 65, 67, 70])
        ]
      },
      {
        name: 'Common Ballad Slash Chords',
        deckType: 'flashcard',
        keySig: 'maj:0',
        cards: [
          { rootPc: 0, chordId: 'maj', bassPc: 4,  beats: 4 },
          { rootPc: 7, chordId: 'maj', bassPc: 11, beats: 4 },
          { rootPc: 5, chordId: 'maj', bassPc: 7,  beats: 4 },
          { rootPc: 9, chordId: 'm7',  bassPc: 7,  beats: 4 },
          { rootPc: 2, chordId: 'maj', bassPc: 6,  beats: 4 },
          { rootPc: 5, chordId: 'maj', bassPc: 9,  beats: 4 },
          { rootPc: 0, chordId: 'maj', bassPc: 7,  beats: 4 },
          { rootPc: 2, chordId: 'm7',  bassPc: 7,  beats: 4 }
        ]
      },
      {
        name: 'Color & Tension Chords (° ø + sus)',
        deckType: 'flashcard',
        keySig: 'auto',
        cards: [
          { rootPc: 11, chordId: 'dim7',  bassPc: null, beats: 4 },
          { rootPc: 11, chordId: 'm7b5',  bassPc: null, beats: 4 },
          { rootPc: 0,  chordId: 'aug',   bassPc: null, beats: 4 },
          { rootPc: 0,  chordId: 'sus4',  bassPc: null, beats: 4 },
          { rootPc: 6,  chordId: 'dim7',  bassPc: null, beats: 4 },
          { rootPc: 4,  chordId: 'm7b5',  bassPc: null, beats: 4 },
          { rootPc: 7,  chordId: 'aug',   bassPc: null, beats: 4 },
          { rootPc: 2,  chordId: '7sus4', bassPc: null, beats: 4 },
          { rootPc: 1,  chordId: 'dim7',  bassPc: null, beats: 4 },
          { rootPc: 9,  chordId: 'm7b5',  bassPc: null, beats: 4 }
        ]
      }
    ];
  }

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
    guitarCapoMode: 'transpose', // 'transpose' (default) | 'shapes'
    pickSpeed: 'normal', // 'normal' | 'slow' | 'practice'
    songsShowStaff: true,
    guitarLeftHanded: false,
    guitarLabelMode: 'both',
    notesMicSensitivity: 5,
    midiThruAudio: false,
    autoHideKeyboardOnMidi: true,
    notesRangeLowOct: 1,
    notesRangeHighOct: 7,
    rhythmLevel: 'intermediate',
    rhythmBpm: 76,
    rhythmToleranceMs: 50,
    rhythmOffsetMs: 0,
    rhythmSubClick: false,
    rhythmSongVoicing: 'jazz-shell',
    activeTab: 'tab-decks',
    activeFlashcardSource: '',
    flashcardsShowKeyboard: true,
    seededStarterFlashcardsV52: false,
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

    seedStarterFlashcardsIfNeeded() {
      if (this.seededStarterFlashcardsV52) return;
      const starters = defaultStarterFlashcardDecks();
      const existingNames = new Set(
        this.decks
          .filter(d => d && d.deckType === 'flashcard')
          .map(d => String(d.name || '').trim().toLowerCase())
      );
      starters.forEach(st => {
        const key = String(st.name || '').trim().toLowerCase();
        if (!existingNames.has(key)) {
          this.decks.push(st);
          existingNames.add(key);
        }
      });
      this.seededStarterFlashcardsV52 = true;
      this.save();
    },

    load() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) {
          this.seedStarterFlashcardsIfNeeded();
          return;
        }
        const parsed = JSON.parse(raw);
        if (typeof parsed.useSymbols === 'boolean') this.useSymbols = parsed.useSymbols;
        if (typeof parsed.soundEnabled === 'boolean') this.soundEnabled = parsed.soundEnabled;
        if (typeof parsed.masterVolume === 'number') {
          this.masterVolume = Math.max(0, Math.min(100, Math.round(parsed.masterVolume)));
        }
        if (typeof parsed.feedbackSounds === 'boolean') this.feedbackSounds = parsed.feedbackSounds;
        if (typeof parsed.autoMuteFeedbackOnMidi === 'boolean') this.autoMuteFeedbackOnMidi = parsed.autoMuteFeedbackOnMidi;
        if (['piano', 'guitar', 'banjo', 'dulcimer'].includes(parsed.instrument)) this.instrument = parsed.instrument;
        if (typeof parsed.guitarCapo === 'number') this.guitarCapo = Math.max(0, Math.min(10, parsed.guitarCapo));
        if (typeof parsed.guitarCapoKey === 'string') this.guitarCapoKey = parsed.guitarCapoKey;
        if (parsed.guitarCapoMode === 'transpose' || parsed.guitarCapoMode === 'shapes') this.guitarCapoMode = parsed.guitarCapoMode;
        if (['normal', 'slow', 'practice'].includes(parsed.pickSpeed)) this.pickSpeed = parsed.pickSpeed;
        if (typeof parsed.songsShowStaff === 'boolean') this.songsShowStaff = parsed.songsShowStaff;
        if (typeof parsed.guitarLeftHanded === 'boolean') this.guitarLeftHanded = parsed.guitarLeftHanded;
        if (typeof parsed.guitarLabelMode === 'string') this.guitarLabelMode = parsed.guitarLabelMode;
        if (typeof parsed.notesMicSensitivity === 'number') {
          this.notesMicSensitivity = Math.max(1, Math.min(10, Math.round(parsed.notesMicSensitivity)));
        }
        if (typeof parsed.midiThruAudio === 'boolean') {
          this.midiThruAudio = parsed.midiThruAudio;
        }
        if (typeof parsed.autoHideKeyboardOnMidi === 'boolean') {
          this.autoHideKeyboardOnMidi = parsed.autoHideKeyboardOnMidi;
        }
        if (typeof parsed.rhythmBpm === 'number') {
          this.rhythmBpm = Math.max(20, Math.min(200, Math.round(parsed.rhythmBpm)));
        }
        if (typeof parsed.rhythmToleranceMs === 'number') {
          this.rhythmToleranceMs = Math.max(15, Math.min(200, Math.round(parsed.rhythmToleranceMs)));
        }
        if (typeof parsed.notesRangeLowOct === 'number') {
          this.notesRangeLowOct = Math.max(1, Math.min(6, Math.round(parsed.notesRangeLowOct)));
        }
        if (typeof parsed.notesRangeHighOct === 'number') {
          this.notesRangeHighOct = Math.max(this.notesRangeLowOct + 1, Math.min(7, Math.round(parsed.notesRangeHighOct)));
        }
        if (parsed.rhythmLevel === 'beginner' || parsed.rhythmLevel === 'intermediate' || parsed.rhythmLevel === 'advanced') {
          this.rhythmLevel = parsed.rhythmLevel;
        }
        if (typeof parsed.rhythmOffsetMs === 'number') {
          this.rhythmOffsetMs = Math.max(-200, Math.min(200, Math.round(parsed.rhythmOffsetMs)));
        }
        if (typeof parsed.rhythmSubClick === 'boolean') {
          this.rhythmSubClick = parsed.rhythmSubClick;
        }
        if (parsed.rhythmSongVoicing === 'jazz-shell' || parsed.rhythmSongVoicing === 'easy-shell' || parsed.rhythmSongVoicing === 'full') {
          this.rhythmSongVoicing = parsed.rhythmSongVoicing;
        }
        if (Array.isArray(parsed.reviewPile)) this.reviewPile = parsed.reviewPile;
        if (Array.isArray(parsed.decks) && parsed.decks.length) this.decks = parsed.decks;
        if (typeof parsed.activeTab === 'string' && parsed.activeTab.startsWith('tab-')) {
          this.activeTab = parsed.activeTab;
        }
        if (typeof parsed.activeFlashcardSource === 'string') {
          this.activeFlashcardSource = parsed.activeFlashcardSource;
        }
        if (typeof parsed.flashcardsShowKeyboard === 'boolean') {
          this.flashcardsShowKeyboard = parsed.flashcardsShowKeyboard;
        }
        if (typeof parsed.seededStarterFlashcardsV52 === 'boolean') {
          this.seededStarterFlashcardsV52 = parsed.seededStarterFlashcardsV52;
        }
        if (typeof parsed.activeDeckIdx === 'number' && parsed.activeDeckIdx >= 0 && parsed.activeDeckIdx < this.decks.length) {
          this.activeDeckIdx = parsed.activeDeckIdx;
        } else {
          this.activeDeckIdx = 0;
        }
        this.seedStarterFlashcardsIfNeeded();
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
        guitarCapoMode: this.guitarCapoMode,
        pickSpeed: this.pickSpeed,
        songsShowStaff: this.songsShowStaff,
      pickSpeed: this.pickSpeed,
      songsShowStaff: this.songsShowStaff,
      guitarCapoMode: this.guitarCapoMode,
          guitarLeftHanded: this.guitarLeftHanded,
          guitarLabelMode: this.guitarLabelMode,
          notesMicSensitivity: this.notesMicSensitivity,
          midiThruAudio: this.midiThruAudio,
          autoHideKeyboardOnMidi: this.autoHideKeyboardOnMidi,
          notesRangeLowOct: this.notesRangeLowOct,
          notesRangeHighOct: this.notesRangeHighOct,
          rhythmLevel: this.rhythmLevel,
          notesRangeLowOct: this.notesRangeLowOct,
        notesRangeHighOct: this.notesRangeHighOct,
        rhythmLevel: this.rhythmLevel,
        rhythmBpm: this.rhythmBpm,
          rhythmToleranceMs: this.rhythmToleranceMs,
          rhythmOffsetMs: this.rhythmOffsetMs,
          rhythmSubClick: this.rhythmSubClick,
          rhythmSongVoicing: this.rhythmSongVoicing,
          activeTab: this.activeTab,
          activeFlashcardSource: this.activeFlashcardSource,
          flashcardsShowKeyboard: this.flashcardsShowKeyboard,
          seededStarterFlashcardsV52: this.seededStarterFlashcardsV52,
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
        autoHideKeyboardOnMidi: Boolean(this.autoHideKeyboardOnMidi),
        rhythmBpm: this.rhythmBpm,
        rhythmToleranceMs: this.rhythmToleranceMs,
        rhythmOffsetMs: this.rhythmOffsetMs,
        rhythmSubClick: Boolean(this.rhythmSubClick),
        rhythmSongVoicing: this.rhythmSongVoicing || 'jazz-shell',
        flashcardsShowKeyboard: Boolean(this.flashcardsShowKeyboard)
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

      if (['piano', 'guitar', 'banjo', 'dulcimer'].includes(settings.instrument)) {
        this.instrument = settings.instrument;
      }
      if (typeof settings.guitarCapo === 'number') {
        this.guitarCapo = Math.max(0, Math.min(10, settings.guitarCapo));
      }
      if (typeof settings.guitarCapoKey === 'string') {
        this.guitarCapoKey = settings.guitarCapoKey;
      }
      if (settings.guitarCapoMode === 'transpose' || settings.guitarCapoMode === 'shapes') {
        this.guitarCapoMode = settings.guitarCapoMode;
      }
      if (['normal', 'slow', 'practice'].includes(settings.pickSpeed)) {
        this.pickSpeed = settings.pickSpeed;
      }
      if (typeof settings.songsShowStaff === 'boolean') {
        this.songsShowStaff = settings.songsShowStaff;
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
      if (typeof settings.autoHideKeyboardOnMidi === 'boolean') {
        this.autoHideKeyboardOnMidi = settings.autoHideKeyboardOnMidi;
        if (typeof global.syncAutoHideKbdUI === 'function') global.syncAutoHideKbdUI();
      }
      if (typeof settings.rhythmBpm === 'number') this.rhythmBpm = Math.max(20, Math.min(200, Math.round(settings.rhythmBpm)));
      if (typeof settings.rhythmToleranceMs === 'number') this.rhythmToleranceMs = Math.max(15, Math.min(200, Math.round(settings.rhythmToleranceMs)));
      if (typeof settings.notesRangeLowOct === 'number') this.notesRangeLowOct = Math.max(1, Math.min(6, Math.round(settings.notesRangeLowOct)));
      if (typeof settings.notesRangeHighOct === 'number') this.notesRangeHighOct = Math.max(this.notesRangeLowOct + 1, Math.min(7, Math.round(settings.notesRangeHighOct)));
      if (global.NotesTrainerModule) {
        global.NotesTrainerModule.rangeLowOct = this.notesRangeLowOct;
        global.NotesTrainerModule.rangeHighOct = this.notesRangeHighOct;
        if (typeof global.NotesTrainerModule.syncRangeSelects === 'function') global.NotesTrainerModule.syncRangeSelects();
      }
      if (settings.rhythmLevel === 'beginner' || settings.rhythmLevel === 'intermediate' || settings.rhythmLevel === 'advanced') {
        this.rhythmLevel = settings.rhythmLevel;
        if (global.RhythmModule) global.RhythmModule.level = this.rhythmLevel;
      }
      if (typeof settings.rhythmOffsetMs === 'number') this.rhythmOffsetMs = Math.max(-200, Math.min(200, Math.round(settings.rhythmOffsetMs)));
      if (typeof settings.rhythmSubClick === 'boolean') this.rhythmSubClick = settings.rhythmSubClick;
      if (typeof settings.flashcardsShowKeyboard === 'boolean') {
        this.flashcardsShowKeyboard = settings.flashcardsShowKeyboard;
        if (global.DeckFlashcardsModule && typeof global.DeckFlashcardsModule.syncKeyboardVisibility === 'function') {
          global.DeckFlashcardsModule.syncKeyboardVisibility();
        }
      }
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
    },

    buildFullBackup() {
      const activePanel = document.querySelector('.tab-panel.active');
      const activeTab = (activePanel && activePanel.id) ? activePanel.id : (this.activeTab || 'tab-decks');
      const session = {
        activeTab,
        activeSongIdx: (global.DecksModule && typeof global.DecksModule.deckIdx === 'number') ? global.DecksModule.deckIdx : this.activeDeckIdx,
        activeSongCardIdx: (global.DecksModule && typeof global.DecksModule.cardIdx === 'number') ? global.DecksModule.cardIdx : 0,
        songBpm: (global.DecksModule && typeof global.DecksModule.bpm === 'number') ? global.DecksModule.bpm : 90,
        songStyle: (global.DecksModule && global.DecksModule.style) ? global.DecksModule.style : 'block',
        songLoop: (global.DecksModule && typeof global.DecksModule.loop === 'boolean') ? global.DecksModule.loop : true,
        songAutoStep: (global.DecksModule && typeof global.DecksModule.autoStep === 'boolean') ? global.DecksModule.autoStep : true,
        activeFlashcardSource: (global.DeckFlashcardsModule && global.DeckFlashcardsModule.sourceKey) ? global.DeckFlashcardsModule.sourceKey : (this.activeFlashcardSource || ''),
        activeFlashcardIdx: (global.DeckFlashcardsModule && typeof global.DeckFlashcardsModule.idx === 'number') ? global.DeckFlashcardsModule.idx : 0,
        rhythmMode: (global.RhythmModule && global.RhythmModule.mode) ? global.RhythmModule.mode : 'free',
        rhythmExerciseId: (global.RhythmModule && global.RhythmModule.exerciseId) ? global.RhythmModule.exerciseId : null,
        rhythmSongDeckIdx: (global.RhythmModule && typeof global.RhythmModule.songDeckIdx === 'number') ? global.RhythmModule.songDeckIdx : 0,
        rhythmHandMode: (global.RhythmModule && global.RhythmModule.handMode) ? global.RhythmModule.handMode : 'any',
        rhythmExGradeMode: (global.RhythmModule && global.RhythmModule.exerciseGradeMode) ? global.RhythmModule.exerciseGradeMode : 'timing',
        rhythmSongGradeMode: (global.RhythmModule && global.RhythmModule.songGradeMode) ? global.RhythmModule.songGradeMode : 'chord'
      };
      return {
        type: 'full_backup',
        backupVersion: 61,
        exportedAt: new Date().toISOString(),
        decks: this.decks,
        reviewPile: this.reviewPile,
        activeDeckIdx: session.activeSongIdx,
        settings: this.getSettingsSnapshot(),
        session
      };
    },

    downloadJson(filename, obj) {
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

    importBackupJson(text) {
      try {
        const data = JSON.parse(text);
        let restoredSettings = false;
        let restoredSession = false;
        let addedCount = 0;
        let skippedDupes = 0;
        const targetIdxMap = [];

        const mergeDeck = (incoming) => {
          const sig = this.deckSignature(incoming);
          const existingIdx = this.decks.findIndex(d => this.deckSignature(d) === sig);
          if (existingIdx >= 0) {
            skippedDupes++;
            return existingIdx;
          }
          this.decks.push(incoming);
          addedCount++;
          return this.decks.length - 1;
        };

        let nextDeckIdx = this.activeDeckIdx;
        if (data.deck && Array.isArray(data.deck.cards)) {
          nextDeckIdx = mergeDeck(data.deck);
        } else if (Array.isArray(data.decks)) {
          data.decks.forEach(d => {
            if (d && Array.isArray(d.cards)) targetIdxMap.push(mergeDeck(d));
            else targetIdxMap.push(-1);
          });
          if (Array.isArray(data.reviewPile)) {
            data.reviewPile.forEach(r => this.reviewPile.push(r));
          }
          if (typeof data.activeDeckIdx === 'number' && targetIdxMap[data.activeDeckIdx] >= 0) {
            nextDeckIdx = targetIdxMap[data.activeDeckIdx];
          }
        } else {
          throw new Error('Unrecognized backup format.');
        }

        if (data.settings && typeof data.settings === 'object') {
          this.applySettingsSnapshot(data.settings);
          restoredSettings = true;
        }

        this.activeDeckIdx = nextDeckIdx;
        this.deduplicateState();

        // Restore full session state if present (v50+)
        const sess = (data.session && typeof data.session === 'object') ? data.session : null;
        if (sess) {
          restoredSession = true;
          if (global.DecksModule) {
            if (typeof sess.activeSongIdx === 'number' && targetIdxMap[sess.activeSongIdx] >= 0) {
              global.DecksModule.deckIdx = targetIdxMap[sess.activeSongIdx];
            } else {
              global.DecksModule.deckIdx = this.activeDeckIdx;
            }
            if (typeof sess.activeSongCardIdx === 'number') {
              global.DecksModule.cardIdx = Math.max(0, sess.activeSongCardIdx);
            }
            if (typeof sess.songBpm === 'number') {
              global.DecksModule.bpm = Math.max(40, Math.min(180, Math.round(sess.songBpm)));
              const bpmSlider = document.getElementById('dk-bpm');
              const bpmVal = document.getElementById('dk-bpm-val');
              if (bpmSlider) bpmSlider.value = String(global.DecksModule.bpm);
              if (bpmVal) bpmVal.textContent = `${global.DecksModule.bpm} BPM`;
            }
            if (sess.songStyle) {
              global.DecksModule.style = sess.songStyle;
              const styleSel = document.getElementById('dk-style');
              if (styleSel) styleSel.value = sess.songStyle;
            }
            if (typeof sess.songLoop === 'boolean') {
              global.DecksModule.loop = sess.songLoop;
              const loopBtn = document.getElementById('dk-loop');
              if (loopBtn) {
                loopBtn.classList.toggle('active-pill', sess.songLoop);
                loopBtn.textContent = sess.songLoop ? 'Loop: ON' : 'Loop: OFF';
              }
            }
            if (typeof sess.songAutoStep === 'boolean') {
              global.DecksModule.autoStep = sess.songAutoStep;
              const autoBtn = document.getElementById('dk-autostep');
              if (autoBtn) {
                autoBtn.classList.toggle('active-pill', sess.songAutoStep);
                autoBtn.textContent = sess.songAutoStep ? 'Auto-play Step: ON' : 'Auto-play Step: OFF';
              }
            }
          }

          if (global.DeckFlashcardsModule) {
            let mappedFcSource = sess.activeFlashcardSource || '';
            if (mappedFcSource.startsWith('deck:')) {
              const origIdx = Number(mappedFcSource.split(':')[1]);
              if (targetIdxMap[origIdx] >= 0) mappedFcSource = `deck:${targetIdxMap[origIdx]}`;
            }
            if (mappedFcSource) {
              global.DeckFlashcardsModule.sourceKey = mappedFcSource;
              this.activeFlashcardSource = mappedFcSource;
            }
            if (typeof sess.activeFlashcardIdx === 'number') {
              global.DeckFlashcardsModule.idx = Math.max(0, sess.activeFlashcardIdx);
            }
          }

          if (global.RhythmModule) {
            if (sess.rhythmHandMode) global.RhythmModule.handMode = sess.rhythmHandMode;
            if (sess.rhythmExGradeMode) global.RhythmModule.exerciseGradeMode = sess.rhythmExGradeMode;
            if (sess.rhythmSongGradeMode) global.RhythmModule.songGradeMode = sess.rhythmSongGradeMode;
            if (sess.rhythmExerciseId) global.RhythmModule.exerciseId = sess.rhythmExerciseId;
            if (typeof sess.rhythmSongDeckIdx === 'number' && targetIdxMap[sess.rhythmSongDeckIdx] >= 0) {
              global.RhythmModule.songDeckIdx = targetIdxMap[sess.rhythmSongDeckIdx];
            }
            if (sess.rhythmMode && typeof global.RhythmModule.setMode === 'function') {
              global.RhythmModule.setMode(sess.rhythmMode);
            } else if (typeof global.RhythmModule.syncControlsUI === 'function') {
              global.RhythmModule.syncControlsUI();
            }
          }

          if (typeof sess.activeTab === 'string' && sess.activeTab.startsWith('tab-')) {
            this.activeTab = sess.activeTab;
          }
        } else if (global.DecksModule) {
          global.DecksModule.deckIdx = this.activeDeckIdx;
          global.DecksModule.cardIdx = 0;
        }

        this.save();
        if (global.DecksModule) global.DecksModule.render();
        if (global.DeckFlashcardsModule) global.DeckFlashcardsModule.syncDecks(true);
        if (global.FlashcardsModule) global.FlashcardsModule.rebuildDeck();
        if (global.RhythmModule && typeof global.RhythmModule.syncSongDecks === 'function') {
          global.RhythmModule.syncSongDecks(false);
        }
        if (restoredSession && typeof global.switchToTab === 'function' && this.activeTab) {
          global.switchToTab(this.activeTab, false);
        }

        const dupeNote = skippedDupes > 0 ? ` (${skippedDupes} duplicate item${skippedDupes === 1 ? '' : 's'} skipped)` : '';
        const extraNote = restoredSession ? ' and restored full session' : (restoredSettings ? ' and restored preferences' : '');
        alert(`Imported ${addedCount} new item${addedCount === 1 ? '' : 's'}${extraNote}${dupeNote}.`);
        return true;
      } catch (err) {
        alert('Could not import JSON: ' + err.message);
        return false;
      }
    }
  };

  global.AppState = AppState;

  global.populateGroupedDeckSelect = function (sel, preferredIdx) {
    if (!sel) return;
    const decks = (AppState && Array.isArray(AppState.decks)) ? AppState.decks : [];
    const prevVal = sel.value;
    sel.innerHTML = '';

    const songGroup = document.createElement('optgroup');
    songGroup.label = '🎵 Songs';
    const fcGroup = document.createElement('optgroup');
    fcGroup.label = '🃏 Flashcard Decks';

    let songCount = 0;
    let fcCount = 0;
    decks.forEach((d, i) => {
      const opt = document.createElement('option');
      opt.value = String(i);
      const isFc = d && d.deckType === 'flashcard';
      opt.textContent = `${isFc ? '🃏' : '🎵'} ${d.name} (${(d.cards || []).length})`;
      if (isFc) {
        fcGroup.appendChild(opt);
        fcCount++;
      } else {
        songGroup.appendChild(opt);
        songCount++;
      }
    });

    if (songCount > 0) sel.appendChild(songGroup);
    if (fcCount > 0) sel.appendChild(fcGroup);

    const validVals = Array.from(sel.options).map(o => o.value);
    if (preferredIdx !== undefined && validVals.includes(String(preferredIdx))) {
      sel.value = String(preferredIdx);
    } else if (prevVal && validVals.includes(prevVal)) {
      sel.value = prevVal;
    } else if (validVals.includes(String(AppState.activeDeckIdx))) {
      sel.value = String(AppState.activeDeckIdx);
    } else if (validVals.length) {
      sel.value = validVals[0];
    }
  };

  global.syncAllBuilderDeckPickers = function () {
    if (global.FlashcardsModule && typeof global.FlashcardsModule.syncActiveDeckLabel === 'function') {
      global.FlashcardsModule.syncActiveDeckLabel();
    }
    if (global.JazzModule && typeof global.JazzModule.syncActiveDeckLabel === 'function') {
      global.JazzModule.syncActiveDeckLabel();
    }
    if (global.HarmonyModule && typeof global.HarmonyModule.syncActiveDeckLabel === 'function') {
      global.HarmonyModule.syncActiveDeckLabel();
    }
  };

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

    // Settings Modal: Instrument & Left-Handed Toggle (Piano, Guitar, Banjo, Hammered Dulcimer)
    const instPianoBtn = document.getElementById('btn-inst-piano');
    const instGuitarBtn = document.getElementById('btn-inst-guitar');
    const instBanjoBtn = document.getElementById('btn-inst-banjo');
    const instDulcimerBtn = document.getElementById('btn-inst-dulcimer');
    const guitarLhBtn = document.getElementById('btn-guitar-lh');
    const syncInstrumentUI = () => {
      const cur = AppState.instrument || 'piano';
      const isGuitar = cur === 'guitar';
      const isBanjo = cur === 'banjo';
      const isFretted = isGuitar || isBanjo;
      const isDulcimer = cur === 'dulcimer';

      if (instPianoBtn) instPianoBtn.classList.toggle('active-pill', cur === 'piano');
      if (instGuitarBtn) instGuitarBtn.classList.toggle('active-pill', isGuitar);
      if (instBanjoBtn) instBanjoBtn.classList.toggle('active-pill', isBanjo);
      if (instDulcimerBtn) instDulcimerBtn.classList.toggle('active-pill', isDulcimer);
      if (guitarLhBtn) {
        guitarLhBtn.style.display = isFretted ? '' : 'none';
        guitarLhBtn.textContent = AppState.guitarLeftHanded ? 'Left-Handed Flip: ON' : 'Left-Handed Flip: OFF';
        guitarLhBtn.classList.toggle('active-pill', AppState.guitarLeftHanded);
      }

      // 2. Flashcards playback buttons
      const dfBlock = document.getElementById('df-play-block');
      const dfArp = document.getElementById('df-play-arp');
      if (dfBlock) dfBlock.textContent = isGuitar ? '🎸 Strum' : (isBanjo ? '🪕 Strum' : '▶ Play Chord');
      if (dfArp) dfArp.textContent = isGuitar ? '🎸 Pick Strings' : (isBanjo ? '🪕 Banjo Roll' : '▶ Arpeggio');

      // 5. Chord Builder playback buttons (hide LH/RH on Guitar & Banjo)
      const fcFull = document.getElementById('fc-play-full');
      const fcArp = document.getElementById('fc-play-arp');
      const fcLh = document.getElementById('fc-play-lh');
      const fcRh = document.getElementById('fc-play-rh');
      if (fcFull) fcFull.textContent = isGuitar ? '🎸 Strum' : (isBanjo ? '🪕 Strum' : '▶ Play Chord');
      if (fcArp) fcArp.textContent = isGuitar ? '🎸 Pick Strings' : (isBanjo ? '🪕 Banjo Roll' : '▶ Arpeggio');
      if (fcLh) {
        fcLh.style.display = isFretted ? 'none' : '';
        fcLh.textContent = isDulcimer ? 'Bass Bridge' : 'LH Bass Only';
      }
      if (fcRh) {
        fcRh.style.display = isFretted ? 'none' : '';
        fcRh.textContent = isDulcimer ? 'Treble Bridge' : 'RH Treble Only';
      }

      // 6. Jazz Builder playback buttons (hide LH/RH on Guitar & Banjo)
      const jzFull = document.getElementById('jz-play-full');
      const jzArp = document.getElementById('jz-play-arp');
      const jzLh = document.getElementById('jz-play-lh');
      const jzRh = document.getElementById('jz-play-rh');
      if (jzFull) jzFull.textContent = isGuitar ? '🎸 Strum' : (isBanjo ? '🪕 Strum' : '▶ Full Voicing');
      if (jzArp) jzArp.textContent = isGuitar ? '🎸 Pick Strings' : (isBanjo ? '🪕 Banjo Roll' : '▶ Arpeggio');
      if (jzLh) {
        jzLh.style.display = isFretted ? 'none' : '';
        jzLh.textContent = isDulcimer ? 'Bass Bridge' : 'LH Bass Only';
      }
      if (jzRh) {
        jzRh.style.display = isFretted ? 'none' : '';
        jzRh.textContent = isDulcimer ? 'Treble Bridge' : 'RH Treble Only';
      }

      // 1. Songs playback style labels
      const dkStyle = document.getElementById('dk-style');
      if (dkStyle && dkStyle.options && dkStyle.options.length >= 3) {
        dkStyle.options[0].textContent = isFretted ? 'Strum Chord' : 'Block Chord';
        dkStyle.options[1].textContent = isGuitar ? 'Pick Strings' : (isBanjo ? 'Banjo Roll' : 'Arpeggio Roll');
        dkStyle.options[2].textContent = isFretted ? 'Rhythmic Strum' : 'Rhythmic Pulse';
      }
    };
    global.syncInstrumentUI = syncInstrumentUI;
    syncInstrumentUI();

    [
      [instPianoBtn, 'piano'],
      [instGuitarBtn, 'guitar'],
      [instBanjoBtn, 'banjo'],
      [instDulcimerBtn, 'dulcimer']
    ].forEach(([btn, name]) => {
      if (btn) {
        btn.addEventListener('click', () => {
          if (global.PianoKeyboard) global.PianoKeyboard.setGlobalInstrument(name);
        });
      }
    });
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

    // Centralized USB-C / Web MIDI Controls (Settings + Header Status Pill)
    const hdrMidiPill = document.getElementById('header-midi-pill');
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

    if (hdrMidiPill) {
      hdrMidiPill.addEventListener('click', () => {
        if (settingsModal) settingsModal.classList.add('open');
      });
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

    const autoHideKbdBtn = document.getElementById('btn-settings-autohide-kbd');
    const syncAutoHideKbdUI = () => {
      if (autoHideKbdBtn) {
        const on = AppState.autoHideKeyboardOnMidi !== false;
        autoHideKbdBtn.textContent = on ? 'Auto-Hide Keyboard on MIDI: ON' : 'Auto-Hide Keyboard on MIDI: OFF';
        autoHideKbdBtn.classList.toggle('active-pill', on);
      }
      if (global.DeckFlashcardsModule && typeof global.DeckFlashcardsModule.syncKeyboardVisibility === 'function') {
        global.DeckFlashcardsModule.syncKeyboardVisibility();
      }
      if (global.NotesTrainerModule && typeof global.NotesTrainerModule.syncKeyboardVisibility === 'function') {
        global.NotesTrainerModule.syncKeyboardVisibility();
      }
    };
    global.syncAutoHideKbdUI = syncAutoHideKbdUI;
    syncAutoHideKbdUI();
    if (autoHideKbdBtn) {
      autoHideKbdBtn.addEventListener('click', () => {
        AppState.autoHideKeyboardOnMidi = !(AppState.autoHideKeyboardOnMidi !== false);
        AppState.save();
        syncAutoHideKbdUI();
      });
    }
    if (global.MidiInput) {
      global.MidiInput.syncUI();
    }

    // Centralized Full-Session Backup & Restore (Settings)
    const exportAllBtn = document.getElementById('settings-export-all');
    const importBtn = document.getElementById('settings-import-btn');
    const importFile = document.getElementById('settings-import-file');
    const copyPasteBtn = document.getElementById('settings-copypaste-btn');
    const backupModal = document.getElementById('backup-modal');
    const backupClose = document.getElementById('backup-close');
    const backupCopy = document.getElementById('backup-copy');
    const backupApply = document.getElementById('backup-apply');

    if (exportAllBtn) {
      exportAllBtn.addEventListener('click', () => {
        const stamp = new Date().toISOString().slice(0, 10);
        AppState.downloadJson(`music-master-session-${stamp}.json`, AppState.buildFullBackup());
      });
    }
    if (importBtn && importFile) {
      importBtn.addEventListener('click', () => importFile.click());
      importFile.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          AppState.importBackupJson(reader.result);
          importFile.value = '';
        };
        reader.readAsText(file);
      });
    }
    if (copyPasteBtn && backupModal) {
      copyPasteBtn.addEventListener('click', () => {
        const payload = JSON.stringify(AppState.buildFullBackup(), null, 2);
        const ta = document.getElementById('backup-textarea');
        const msg = document.getElementById('backup-msg');
        if (ta) ta.value = payload;
        if (msg) msg.textContent = '';
        backupModal.classList.add('open');
      });
    }
    if (backupClose && backupModal) {
      backupClose.addEventListener('click', () => backupModal.classList.remove('open'));
    }
    if (backupCopy) {
      backupCopy.addEventListener('click', () => {
        const ta = document.getElementById('backup-textarea');
        if (!ta) return;
        copyTextReliable(ta.value);
        const msg = document.getElementById('backup-msg');
        if (msg) msg.textContent = 'Copied JSON to clipboard!';
      });
    }
    if (backupApply && backupModal) {
      backupApply.addEventListener('click', () => {
        const ta = document.getElementById('backup-textarea');
        if (!ta) return;
        const ok = AppState.importBackupJson(ta.value);
        if (ok) backupModal.classList.remove('open');
      });
    }

    document.body.addEventListener('pointerdown', () => {
      if (AppState.soundEnabled) global.PianoAudio.unlock();
    }, { once: true });

    // Slide-out Left Navigation Drawer
    const drawerToggleBtn = document.getElementById('btn-nav-drawer');
    const drawerEl = document.getElementById('nav-drawer');
    const drawerBackdrop = document.getElementById('nav-drawer-backdrop');
    const drawerCloseBtn = document.getElementById('nav-drawer-close');
    const headerTitleEl = document.getElementById('header-section-title');

    const openNavDrawer = () => {
      if (!drawerEl || !drawerBackdrop) return;
      drawerEl.classList.add('open');
      drawerEl.setAttribute('aria-hidden', 'false');
      drawerBackdrop.classList.add('open');
      if (drawerToggleBtn) drawerToggleBtn.setAttribute('aria-expanded', 'true');
    };
    const closeNavDrawer = () => {
      if (!drawerEl || !drawerBackdrop) return;
      drawerEl.classList.remove('open');
      drawerEl.setAttribute('aria-hidden', 'true');
      drawerBackdrop.classList.remove('open');
      if (drawerToggleBtn) drawerToggleBtn.setAttribute('aria-expanded', 'false');
    };

    if (drawerToggleBtn) drawerToggleBtn.addEventListener('click', openNavDrawer);
    if (drawerCloseBtn) drawerCloseBtn.addEventListener('click', closeNavDrawer);
    if (drawerBackdrop) drawerBackdrop.addEventListener('click', closeNavDrawer);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && drawerEl && drawerEl.classList.contains('open')) {
        closeNavDrawer();
      }
    });

    // Circle of Fifths (in Drawer — opens circle.html in new window, or fallback modal)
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
      closeNavDrawer();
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

    // Tabs (Drawer Navigation + Section Title Sync)
    const tabBtns = document.querySelectorAll('.tab-btn');
    const panels = document.querySelectorAll('main > .tab-panel');

    const switchToTab = (target, persist) => {
      if (target === 'tab-flashcards' || target === 'tab-jazz') target = 'tab-decks';
      let matchedBtn = null;
      tabBtns.forEach(b => {
        const isMatch = b.getAttribute('data-tab') === target;
        b.classList.toggle('active', isMatch);
        if (isMatch) matchedBtn = b;
      });
      if (!matchedBtn) return;
      panels.forEach(p => p.classList.toggle('active', p.id === target));
      if (headerTitleEl) headerTitleEl.textContent = matchedBtn.textContent.trim();
      AppState.activeTab = target;
      if (persist !== false) AppState.save();

      if (target === 'tab-deck-flashcards' && global.DeckFlashcardsModule) {
        global.DeckFlashcardsModule.syncDecks(false);
      }
      if ((target === 'tab-flashcards' || target === 'tab-jazz' || target === 'tab-harmony') && typeof global.syncAllBuilderDeckPickers === 'function') {
        global.syncAllBuilderDeckPickers();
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
    };
    global.switchToTab = switchToTab;

    // Unified Chord & Jazz Builder Overlay (launched from 1. Songs or 2. Flashcards)
    const BuilderModal = {
      mode: 'standard', // 'standard' | 'jazz'
      targetDeckIdx: 0,

      init() {
        const modal = document.getElementById('builder-modal');
        const closeBtn = document.getElementById('builder-modal-close');
        const stdBtn = document.getElementById('builder-mode-standard');
        const jazzBtn = document.getElementById('builder-mode-jazz');
        if (closeBtn) closeBtn.addEventListener('click', () => this.close());
        if (modal) {
          modal.addEventListener('click', (e) => {
            if (e.target === modal) this.close();
          });
        }
        if (stdBtn) stdBtn.addEventListener('click', () => this.switchMode('standard'));
        if (jazzBtn) jazzBtn.addEventListener('click', () => this.switchMode('jazz'));
      },

      open(mode, deckIdx) {
        const modal = document.getElementById('builder-modal');
        if (!modal) return;
        const idx = (typeof deckIdx === 'number' && !Number.isNaN(deckIdx) && AppState.decks[deckIdx])
          ? deckIdx
          : (AppState.activeDeckIdx || 0);
        this.targetDeckIdx = idx;

        if (typeof global.syncAllBuilderDeckPickers === 'function') {
          global.syncAllBuilderDeckPickers();
        }
        const fcSel = document.getElementById('fc-deck-select');
        const jzSel = document.getElementById('jz-deck-select');
        if (fcSel) fcSel.value = String(idx);
        if (jzSel) jzSel.value = String(idx);

        const targetDeck = AppState.decks[idx];
        const targetBadge = document.getElementById('builder-target-badge');
        if (targetBadge) {
          const kind = (targetDeck && targetDeck.deckType === 'flashcard') ? 'Flashcard Deck' : 'Song';
          targetBadge.textContent = targetDeck ? `Saving to ${kind}: ${targetDeck.name}` : 'Saving to Active Deck';
        }

        const fcStatus = document.getElementById('fc-status');
        const jzStatus = document.getElementById('jz-status');
        if (fcStatus) fcStatus.textContent = '';
        if (jzStatus) jzStatus.textContent = '';

        modal.classList.add('open');
        this.switchMode(mode === 'jazz' ? 'jazz' : 'standard');
      },

      switchMode(nextMode) {
        this.mode = nextMode === 'jazz' ? 'jazz' : 'standard';
        const fcPanel = document.getElementById('tab-flashcards');
        const jzPanel = document.getElementById('tab-jazz');
        const stdBtn = document.getElementById('builder-mode-standard');
        const jazzBtn = document.getElementById('builder-mode-jazz');

        if (fcPanel) fcPanel.classList.toggle('active', this.mode === 'standard');
        if (jzPanel) jzPanel.classList.toggle('active', this.mode === 'jazz');
        if (stdBtn) stdBtn.classList.toggle('active-pill', this.mode === 'standard');
        if (jazzBtn) jazzBtn.classList.toggle('active-pill', this.mode === 'jazz');

        if (this.mode === 'standard' && global.FlashcardsModule) {
          global.FlashcardsModule.render();
          if (global.FlashcardsModule.piano) global.FlashcardsModule.piano.centerOnMidi(60);
        } else if (this.mode === 'jazz' && global.JazzModule) {
          global.JazzModule.render();
          if (global.JazzModule.piano) global.JazzModule.piano.centerOnMidi(60);
        }
      },

      close() {
        const modal = document.getElementById('builder-modal');
        if (modal) modal.classList.remove('open');
        const fcPanel = document.getElementById('tab-flashcards');
        const jzPanel = document.getElementById('tab-jazz');
        if (fcPanel) fcPanel.classList.remove('active');
        if (jzPanel) jzPanel.classList.remove('active');

        if (global.DecksModule) global.DecksModule.render(false);
        if (global.DeckFlashcardsModule && global.DeckFlashcardsModule.initialized) {
          global.DeckFlashcardsModule.syncDecks(false);
        }
      }
    };
    BuilderModal.init();
    global.BuilderModal = BuilderModal;


    tabBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        const target = btn.getAttribute('data-tab');
        closeNavDrawer();
        switchToTab(target, true);
      });
    });

    // Initialize all 5 modules with isolated error boundaries (My Decks before or synced right after Flashcards)
    const modules = [
      ['1. Songs', global.DecksModule],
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


    if (global.HelpGuideModule && typeof global.HelpGuideModule.init === 'function') {
      try { global.HelpGuideModule.init(); } catch (e) {}
    }

    // Final sync so Flashcards badge always matches the loaded active deck
    try { global.syncAllBuilderDeckPickers(); } catch (e) {}

    // Generic Collapsible Control Shelves across all tabs (v55: multi-button sync + saved Rhythm Coach shelf state)
    const syncCollapseTarget = (targetId) => {
      const panel = document.getElementById(targetId);
      if (!panel) return;
      const isCollapsed = panel.classList.contains('shelf-collapsed');
      document.querySelectorAll(`[data-collapse-target="${targetId}"]`).forEach(b => {
        const baseLabel = b.getAttribute('data-collapse-label') || b.textContent.replace(/^[▾▸]\s*/, '');
        b.setAttribute('data-collapse-label', baseLabel);
        b.textContent = `${isCollapsed ? '▸' : '▾'} ${baseLabel}`;
        b.setAttribute('aria-expanded', isCollapsed ? 'false' : 'true');
      });
    };
    try {
      const rhShelf = document.getElementById('rh-controls-shelf');
      if (rhShelf && global.localStorage.getItem('music_master_rh_shelf_collapsed_v1') === '1') {
        rhShelf.classList.add('shelf-collapsed');
      }
    } catch (e) {}
    const seenCollapseTargets = new Set();
    document.querySelectorAll('[data-collapse-target]').forEach(btn => {
      const targetId = btn.getAttribute('data-collapse-target');
      const panel = document.getElementById(targetId);
      if (!panel) return;
      if (!seenCollapseTargets.has(targetId)) {
        seenCollapseTargets.add(targetId);
        syncCollapseTarget(targetId);
      }
      btn.addEventListener('click', () => {
        panel.classList.toggle('shelf-collapsed');
        syncCollapseTarget(targetId);
        if (targetId === 'rh-controls-shelf') {
          try {
            global.localStorage.setItem(
              'music_master_rh_shelf_collapsed_v1',
              panel.classList.contains('shelf-collapsed') ? '1' : '0'
            );
          } catch (e) {}
        }
      });
    });
    if (AppState.activeTab && AppState.activeTab !== 'tab-decks') {
      try { switchToTab(AppState.activeTab, false); } catch (e) {}
    }

    // Auto-Detection for New GitHub Pages Builds + Service Worker Sync (iPadOS / iOS / Android)
    const verMeta = document.querySelector('meta[name="app-version"]');
    const LOCAL_VERSION = verMeta ? (parseInt(verMeta.getAttribute('content'), 10) || 61) : 61;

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
