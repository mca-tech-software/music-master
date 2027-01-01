/* Music Master Interactive Offline User's Guide (Context-Aware + Instant Search) */
(function (global) {
  'use strict';

  const TAB_TO_SECTION = {
    'tab-decks': 'songs',
    'tab-deck-flashcards': 'flashcards',
    'tab-notes-trainer': 'notes-trainer',
    'tab-rhythm': 'rhythm',
    'tab-flashcards': 'builders',
    'tab-jazz': 'builders',
    'tab-harmony': 'harmony',
    'tab-vocal': 'vocal'
  };

  const GUIDE_SECTIONS = [
    {
      id: 'quickstart',
      title: 'Quick Start & Top Bar',
      icon: '🚀',
      intro: 'Everything in Music Master runs offline on your iPad, phone, or computer with automatic localStorage saving.',
      items: [
        { name: '☰ Navigation Drawer', desc: 'Tap the top-left menu button to switch between all 8 tabs, open Circle of Fifths, or open this User Guide.' },
        { name: 'Chord Symbol Legend (° ø + Δ)', desc: 'Quick header reference: ° = Diminished, ø = Half-Diminished (m7♭5), + = Augmented, Δ = Major 7/9.' },
        { name: '🎹 MIDI Pill', desc: 'Appears in green whenever your USB-C MIDI keyboard is connected. Tap it to jump straight to MIDI settings.' },
        { name: '❓ User Guide Button', desc: 'Opens this guide directly to the tab you are currently using. Use the Search box at the top to find any control fast.' },
        { name: '⚙️ Settings', desc: 'Contains App Updates (at the top), Sound & Master Volume, Feedback Chimes, Notation Style, Instrument Picker, USB-C MIDI, Backup & Restore (.json), and Color Palettes.' }
      ]
    },
    {
      id: 'instruments',
      title: 'Instruments & Voices',
      icon: '🎹',
      intro: 'Switch between 4 interactive instruments anytime from any tab toolbar or ⚙️ Settings. Each instrument now uses its own synthesized audio voice.',
      items: [
        { name: '🎹 Piano (C1–C7)', desc: 'Full scrollable 6-octave touch keyboard centered on Middle C (C4). Warm felt-hammer piano tone. Highlighted orange keys show bass/root notes; blue keys show upper chord tones.' },
        { name: '🎸 Guitar (Standard EADGBE)', desc: 'Interactive 6-string fretboard with curated open & barré shapes, Capo (0–10) with Transpose (default — raises pitch by +capo semitones like a real capo) or Easy Shapes mode, Left-Handed Flip, finger numbers (1–4), and voicing cycling (◀ / ▶). 🎸 Strum and 🎸 Pick Strings play the active voicing with Capo applied (tap any individual fret or open string to highlight and hear that single string).' },
        { name: '🪕 5-String Open G Banjo (g4–D3–G3–B3–D4)', desc: 'Authentic 5-string fretboard with the short 5th drone string starting at Fret 5. Automatically marks whether the open 5th drone belongs to the chord (O = active, ✕ = mute). Supports Capo/5th-string spike (Transpose or Easy Shapes), Left-Handed Flip, voicing cycling, and 🪕 Strum & 🪕 Banjo Roll playback across the 5 strings (tap any individual fret or open string to highlight and hear that single string). Non-applicable piano controls automatically hide when Banjo or Guitar is selected.' },
        { name: '🎼 16/15 Hammered Dulcimer (D3–E6)', desc: 'Interactive trapezoid soundboard in traditional 5th-interval tuning. The Treble Bridge (16 courses) is playable on both Left (+5th) and Right sides; the Bass Bridge (15 courses) is playable on the Left side. White bridge dots mark traditional root courses. Uses dual-string shimmer synthesis.' },
        { name: '🟡 Bass · 🔵 Chord · Bar = Barré', desc: 'Yellow/gold marks the lowest bass/root note, blue marks upper chord tones, and a light-blue vertical bar connects strings held flat by Finger 1 (barré). Hollow circles on the capo bar are held by the capo itself (no finger needed).' },
        { name: 'Show: Notes / Fingers / Labels', desc: 'Tap the right-side label button on the instrument toolbar to toggle note names, finger numbers, or clean unmarked view.' }
      ]
    },
    {
      id: 'midi',
      title: 'USB-C MIDI Setup',
      icon: '🔌',
      intro: 'Connect a USB-C MIDI keyboard (such as a Roland FP-90X) using MIDIWeb Browser on iPadOS or Chrome on Android/Desktop.',
      items: [
        { name: '🎹 Connect USB-C MIDI', desc: 'Open ⚙️ Settings and tap Connect USB-C MIDI. Once connected, the green 🎹 MIDI pill appears in the header.' },
        { name: 'Auto-Hide Keyboard on MIDI', desc: 'When ON (default), connecting your USB-C keyboard automatically hides the on-screen keyboard in 2. Flashcards and 3. Notes Trainer so the Grand Staff enlarges. Tap 🎹 Keyboard on the tab anytime to pop it back open.' },
        { name: 'MIDI Thru Sound', desc: 'Leave OFF when listening through your keyboard’s own speakers or headphones. Turn ON if you want Music Master’s built-in synth to sound when you press MIDI keys.' },
        { name: 'Auto-Mute Feedback on MIDI', desc: 'Automatically silences right/wrong chimes and buzzes while your MIDI keyboard is connected so they do not interrupt your playing.' },
        { name: 'Where MIDI Grades Live', desc: '2. Flashcards (live chord matching), 3. Notes Trainer (single notes & simultaneous multi-note chords), 4. Rhythm Coach (Free-Play chord detector, Guided Exercises, Hand Independence split at C4, and Song Play-Along).' }
      ]
    },
    {
      id: 'songs',
      title: '1. Songs',
      icon: '🎵',
      intro: 'Create, organize, and play through your own chord progressions and song charts.',
      items: [
        { name: 'Song Deck Picker & + New Song', desc: 'Switch between saved songs, create a new song, rename, duplicate, or delete decks.' },
        { name: '▶ Play Song / Tempo / Style', desc: 'Hear your entire chord progression in Block, Arpeggio, Strum, or Pulse style at your chosen BPM.' },
        { name: 'Long-Press Reorder & Edit', desc: 'Drag or use card arrows to reorder chords, edit any card’s voicing/beats, or tap a card to view it on the Grand Staff and active instrument.' },
        { name: 'Save from Builders', desc: 'Any chord you build in 5. Chord Builder or 6. Jazz Builder can be saved directly into the active Song or Flashcard Deck.' }
      ]
    },
    {
      id: 'flashcards',
      title: '2. Flashcards',
      icon: '🃏',
      intro: 'Drill chord recognition, inversions, and sight-reading with Bass & Treble Grand Staff notation.',
      items: [
        { name: '✨ Generate Deck', desc: 'Instantly build a sight-reading inversion or diatonic chord deck in any of the 12 keys.' },
        { name: 'Key Sig Lock', desc: 'Lock the deck to one song key signature, or leave on Auto (Per Chord) to display accidentals per card.' },
        { name: 'Flip / Shuffle / Review Pile', desc: 'Tap the card to reveal the voicing, shuffle order, or flag tough chords into your Review Pile for focused practice.' },
        { name: '🎹 Keyboard: ON / OFF', desc: 'Hides the on-screen keyboard and expands the Grand Staff for clean sight-reading (auto-hides when USB-C MIDI connects).' },
        { name: 'Reverse Chord Finder', desc: 'Switch to Reverse Finder mode to tap keys (or play MIDI notes) and identify the exact chord name, slash bass, and jazz extensions.' }
      ]
    },
    {
      id: 'notes-trainer',
      title: '3. Notes Trainer',
      icon: '🎼',
      intro: 'Sight-read single notes or 2–4 note chords across the full C1–C7 Grand Staff.',
      items: [
        { name: '▶ Start / ⏸ Pause / ⏭ Next Note', desc: 'Start timed or untimed drills; Pause freezes the countdown without penalizing your score or streak.' },
        { name: '🔤 Note Pad / 🎤 Voice Mode', desc: 'Device-aware hands-free/compact mode. On iPadOS Chrome & MIDIWeb Browser, Auto opens the instant-tap Note-Name Pad (♭, C–B, ♯) with the piano keyboard hidden. On Android/Desktop Chrome, Auto runs continuous Voice Mic. Use the Mode pills (Auto / Note Pad / Voice Mic) to override per device.' },
        { name: '🎹 Keyboard: ON / OFF', desc: 'Collapse or expand the on-screen instrument. Automatically hides when USB-C MIDI or Note Pad / Voice Mode is active.' },
        { name: '▾ Trainer Controls Shelf', desc: 'Set Octave Range (C1–C7), Notes per round (1–4 or Random), Accidentals, Exact Octave (ON requires exact octave; OFF accepts any octave), C1–C7 Staff Guides, and Note Timer (15-second steps or Wait for Answer).' }
      ]
    },
    {
      id: 'rhythm',
      title: '4. Rhythm Coach',
      icon: '🥁',
      intro: 'Lock in your internal clock, jazz swing comping, Song Play-Along, and two-hand independence.',
      items: [
        { name: 'Top Transport Bar & ▾ Controls', desc: 'Start/Pause Metronome, 🔊 Hear Demo, adjust BPM (−5/−1/number/+1/+5), view On-Beat %, LH/RH accuracy, Tendency (Early/Late ms), Streak, and tap ▾ Controls to hide or open the controls shelf (state is saved automatically).' },
        { name: 'Three Modes', desc: '🎵 Free-Play Monitor (live timing + chord detector), 🎯 Guided Exercises (Beginner, Foundations, Smooth Jazz, Internal Clock, and Hand Independence), and 🎶 Song Play-Along (play along with any saved Song deck).' },
        { name: 'Levels (🌱 Beginner / 🎹 Intermediate / 🔥 Advanced)', desc: 'One tap sets the On-Beat Window (±80ms / ±50ms / ±30ms), default BPM, and matching exercise difficulty.' },
        { name: '👐 Hand Independence & Both / LH / RH Isolator', desc: 'Tap 👐 Hand Independence to filter to 12 progressive two-hand drills across all 3 levels (auto-enables Two-Hand Split at C4). Use 👐 Both, 👈 LH Only, or 👉 RH Only to lock in one hand first, and watch the live LH and RH accuracy badges in the top bar.' },
        { name: 'Early/Late Gauge & Audio Offset', desc: 'Shows how many milliseconds early or late each hit lands. Tap ⚡ Auto-Calibrate after playing 4–8 beats to compensate for Bluetooth or device latency.' }
      ]
    },
    {
      id: 'builders',
      title: '5. Chord & 6. Jazz Builders',
      icon: '🧩',
      intro: 'Explore triad, 7th, slash, and smooth jazz voicings on the Grand Staff and any instrument.',
      items: [
        { name: 'Root, Quality & Extensions', desc: 'Select any root, triad/7th/9th/11th/13th quality, alterations (♭9, ♯9, ♯11, ♭13), and optional slash bass note.' },
        { name: 'Voicing & Inversion Controls', desc: 'Cycle inversions, drop-2/shell voicings, and rootless smooth jazz voicings while watching the Grand Staff and fretboard/dulcimer update live.' },
        { name: 'Save to Deck', desc: 'Add the current chord directly to any Song or Flashcard Deck with one tap.' }
      ]
    },
    {
      id: 'harmony',
      title: '7. Harmony',
      icon: '🎶',
      intro: 'Arrange multi-part vocal harmonies (Duets, Trios, and Barbershop/Gospel Quartets) over any chord.',
      items: [
        { name: 'Voicing Style & Parts', desc: 'Choose Duet, Trio, or Quartet arrangements and solo or mute individual voice parts (Soprano, Alto, Tenor, Bass) to hear your line clearly.' },
        { name: 'Playback & Transpose', desc: 'Play all parts together or arpeggiated to practice locking into each harmony interval.' }
      ]
    },
    {
      id: 'vocal',
      title: '8. Vocal Coach',
      icon: '🎤',
      intro: 'Real-time singing pitch analyzer, scale warmups, and passaggio/register control drills.',
      items: [
        { name: '🎤 Start Pitch Analyzer', desc: 'Uses your device microphone (YIN pitch detection) to track your sung pitch live against the target note and tuner needle.' },
        { name: 'Tempo Step Arrows & Pause', desc: 'Adjust warmup speed smoothly and pause/resume mid-drill without losing your place.' },
        { name: 'Pitch-Locking Guidance', desc: 'Visual feedback shows whether you are sharp, flat, or locked in center pitch across register transitions.' }
      ]
    },
    {
      id: 'cof',
      title: 'Circle of Fifths',
      icon: '🎯',
      intro: 'Open 🎯 Circle of Fifths from the bottom of the ☰ Navigation Drawer to explore key signatures, relative minors, and diatonic chords.',
      items: [
        { name: 'Interactive Wheel', desc: 'Tap any Major or Relative Minor key to inspect its sharps/flats, scale notes, and diatonic chords (I–ii–iii–IV–V–vi–vii°).' },
        { name: 'Peek & Quiz Mode', desc: 'Test yourself on key signatures and use Peek whenever you need a quick hint.' }
      ]
    },
    {
      id: 'settings',
      title: 'Settings, Updates & Backups',
      icon: '⚙️',
      intro: 'Manage app updates, audio volume, themes, and full-session backups from the ⚙️ button in the top-right header.',
      items: [
        { name: 'App Updates (Top of Settings)', desc: 'Tap 🔄 Check for Updates to check GitHub Pages for a newer version, or ♻️ Force Refresh Files to clear cached files without touching your saved songs or settings.' },
        { name: 'In-App Master Volume', desc: 'Adjusts app loudness directly even when iPadOS locks hardware volume buttons over USB-C.' },
        { name: '💾 Backup & Restore (.json)', desc: 'Export one full-session .json file containing all Songs, Flashcard Decks, Review Pile, and preferences—or use Copy / Paste Backup to transfer between your iPad and phone.' },
        { name: '🎨 Color Palettes', desc: 'Pick a studio or seasonal theme, or choose a custom background color (saved automatically in backups).' }
      ]
    }
  ];

  function escHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\x22/g, '&quot;');
  }

  const HelpGuideModule = {
    activeSectionId: 'quickstart',
    searchQuery: '',

    init() {
      const openBtn = document.getElementById('btn-help');
      const drawerBtn = document.getElementById('btn-drawer-help');
      const closeBtn = document.getElementById('help-close');
      const overlay = document.getElementById('help-modal');
      const searchInput = document.getElementById('help-search-input');
      const clearBtn = document.getElementById('help-search-clear');

      if (openBtn) {
        openBtn.addEventListener('click', () => this.openForCurrentTab());
      }
      if (drawerBtn) {
        drawerBtn.addEventListener('click', () => {
          const drawer = document.getElementById('nav-drawer');
          const backdrop = document.getElementById('nav-drawer-backdrop');
          if (drawer) drawer.classList.remove('open');
          if (backdrop) backdrop.classList.remove('open');
          this.openForCurrentTab();
        });
      }
      if (closeBtn) {
        closeBtn.addEventListener('click', () => this.close());
      }
      if (overlay) {
        overlay.addEventListener('click', (e) => {
          if (e.target === overlay) this.close();
        });
      }
      if (searchInput) {
        searchInput.addEventListener('input', () => {
          this.searchQuery = (searchInput.value || '').trim();
          this.render();
        });
      }
      if (clearBtn) {
        clearBtn.addEventListener('click', () => {
          this.searchQuery = '';
          if (searchInput) searchInput.value = '';
          this.render();
        });
      }
      this.render();
    },

    openForCurrentTab() {
      let curTab = (global.AppState && global.AppState.activeTab) || '';
      if (!curTab) {
        const activeBtn = document.querySelector('.tab-btn.active');
        if (activeBtn) curTab = activeBtn.getAttribute('data-tab') || '';
      }
      this.activeSectionId = TAB_TO_SECTION[curTab] || 'quickstart';
      this.searchQuery = '';
      const searchInput = document.getElementById('help-search-input');
      if (searchInput) searchInput.value = '';
      this.open();
    },

    open() {
      const overlay = document.getElementById('help-modal');
      if (!overlay) return;
      this.render();
      overlay.classList.add('open');
    },

    close() {
      const overlay = document.getElementById('help-modal');
      if (overlay) overlay.classList.remove('open');
    },

    render() {
      const pillsEl = document.getElementById('help-nav-pills');
      const bodyEl = document.getElementById('help-body');
      const countEl = document.getElementById('help-search-count');
      if (!pillsEl || !bodyEl) return;

      const q = this.searchQuery.toLowerCase();

      // Render section navigation pills
      pillsEl.innerHTML = '';
      GUIDE_SECTIONS.forEach(sec => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn btn-sm' + (!q && sec.id === this.activeSectionId ? ' active-pill' : '');
        b.textContent = `${sec.icon} ${sec.title}`;
        b.addEventListener('click', () => {
          this.activeSectionId = sec.id;
          this.searchQuery = '';
          const si = document.getElementById('help-search-input');
          if (si) si.value = '';
          this.render();
        });
        pillsEl.appendChild(b);
      });

      // Build matching sections
      let sectionsToShow = [];
      if (q) {
        GUIDE_SECTIONS.forEach(sec => {
          const secMatch = sec.title.toLowerCase().includes(q) || sec.intro.toLowerCase().includes(q);
          const matchedItems = sec.items.filter(it =>
            it.name.toLowerCase().includes(q) || it.desc.toLowerCase().includes(q)
          );
          if (secMatch || matchedItems.length) {
            sectionsToShow.push({
              ...sec,
              items: matchedItems.length ? matchedItems : sec.items
            });
          }
        });
      } else {
        const found = GUIDE_SECTIONS.find(s => s.id === this.activeSectionId) || GUIDE_SECTIONS[0];
        sectionsToShow = [found];
      }

      if (countEl) {
        if (q) {
          const totalHits = sectionsToShow.reduce((acc, s) => acc + s.items.length, 0);
          countEl.textContent = totalHits ? `${totalHits} match${totalHits === 1 ? '' : 'es'}` : 'No matches';
          countEl.style.display = 'inline-block';
        } else {
          countEl.style.display = 'none';
        }
      }

      if (!sectionsToShow.length) {
        bodyEl.innerHTML = `<div class="help-section-card"><p class="muted" style="margin:0;">No controls matched "<strong>${escHtml(this.searchQuery)}</strong>". Try searching for <em>midi</em>, <em>capo</em>, <em>banjo</em>, <em>dulcimer</em>, <em>hand independence</em>, or <em>backup</em>.</p></div>`;
        return;
      }

      bodyEl.innerHTML = sectionsToShow.map(sec => `
        <div class="help-section-card">
          <h4 class="help-sec-title">${sec.icon} ${escHtml(sec.title)}</h4>
          <p class="small muted help-sec-intro">${escHtml(sec.intro)}</p>
          <div class="help-item-list">
            ${sec.items.map(it => `
              <div class="help-item">
                <div class="help-item-name">${escHtml(it.name)}</div>
                <div class="help-item-desc">${escHtml(it.desc)}</div>
              </div>
            `).join('')}
          </div>
        </div>
      `).join('');
    }
  };

  global.HelpGuideModule = HelpGuideModule;
})(window);
