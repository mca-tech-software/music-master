/* Global Web MIDI API Input Engine (USB-C / Bluetooth MIDI Keyboards) */
(function (global) {
  'use strict';

  const listeners = new Set();
  let midiAccess = null;
  let connected = false;
  let sustainDown = false;
  const physicalNotes = new Set();
  const sustainedNotes = new Set();
  let attachedInputs = new Map();

  function getHeldSet() {
    const out = new Set(physicalNotes);
    sustainedNotes.forEach(n => out.add(n));
    return out;
  }

  function getDeviceNames() {
    if (!midiAccess) return [];
    const names = [];
    for (const input of midiAccess.inputs.values()) {
      if (input.state === 'connected') {
        names.push(input.name || 'MIDI Keyboard');
      }
    }
    return names;
  }

  function isTabActive(tabId) {
    const builderModal = document.getElementById('builder-modal');
    const modalOpen = Boolean(builderModal && builderModal.classList.contains('open'));
    if (modalOpen) {
      if (tabId !== 'tab-flashcards' && tabId !== 'tab-jazz') return false;
    } else {
      if (tabId === 'tab-flashcards' || tabId === 'tab-jazz') return false;
    }
    const el = document.getElementById(tabId);
    return Boolean(el && el.classList.contains('active'));
  }

  function syncPianoLiveHighlights() {
    if (!global.PianoKeyboard || !Array.isArray(global.PianoKeyboard._instances)) return;
    const held = getHeldSet();
    global.PianoKeyboard._instances.forEach((p) => {
      if (typeof p.setMidiNotes === 'function') {
        p.setMidiNotes(held);
      }
    });
  }

  function notify(evt) {
    syncPianoLiveHighlights();
    listeners.forEach((fn) => {
      try { fn(evt); } catch (e) {}
    });
  }

  function handleMidiMessage(msg) {
    if (!connected || !msg || !msg.data || msg.data.length < 2) return;
    const status = msg.data[0];
    const cmd = status & 0xF0;
    const data1 = msg.data[1];
    const data2 = msg.data.length > 2 ? msg.data[2] : 0;

    // Note On
    if (cmd === 0x90 && data2 > 0) {
      const note = data1;
      physicalNotes.add(note);
      sustainedNotes.delete(note);
      if (global.AppState && global.AppState.midiThruAudio && global.PianoAudio) {
        global.PianoAudio.playNotes([note], { duration: 0.9 });
      }
      notify({ type: 'noteon', note, velocity: data2, held: getHeldSet() });
      return;
    }

    // Note Off (0x80 or 0x90 with velocity 0)
    if (cmd === 0x80 || (cmd === 0x90 && data2 === 0)) {
      const note = data1;
      physicalNotes.delete(note);
      if (sustainDown) {
        sustainedNotes.add(note);
      } else {
        sustainedNotes.delete(note);
      }
      notify({ type: 'noteoff', note, held: getHeldSet() });
      return;
    }

    // Control Change: Sustain Pedal (CC 64) & All Notes Off (CC 123)
    if (cmd === 0xB0) {
      if (data1 === 64) {
        const nextSustain = data2 >= 64;
        if (sustainDown && !nextSustain) {
          sustainDown = false;
          sustainedNotes.clear();
          notify({ type: 'sustainoff', held: getHeldSet() });
        } else {
          sustainDown = nextSustain;
        }
      } else if (data1 === 123 || data1 === 120) {
        physicalNotes.clear();
        sustainedNotes.clear();
        sustainDown = false;
        notify({ type: 'reset', held: getHeldSet() });
      }
    }
  }

  function attachAllInputs() {
    if (!midiAccess) return;
    attachedInputs.forEach((inp) => {
      try { inp.onmidimessage = null; } catch (e) {}
    });
    attachedInputs.clear();

    if (!connected) return;
    for (const input of midiAccess.inputs.values()) {
      if (input.state === 'connected') {
        input.onmidimessage = handleMidiMessage;
        attachedInputs.set(input.id, input);
      }
    }
  }

  function syncUI(customMsg) {
    const hdrPill = document.getElementById('header-midi-pill');
    const setBtn = document.getElementById('btn-settings-midi');
    const setStatus = document.getElementById('settings-midi-status');
    const names = getDeviceNames();
    const supported = isSupported();

    if (hdrPill) {
      if (connected) {
        hdrPill.style.display = 'inline-flex';
        hdrPill.textContent = '🎹 MIDI';
        hdrPill.title = names.length
          ? `MIDI Connected: ${names.join(', ')} — Tap to open Settings`
          : 'MIDI Active — Tap to open Settings';
      } else {
        hdrPill.style.display = 'none';
      }
    }

    if (setBtn) {
      setBtn.textContent = connected ? '🔌 Disconnect MIDI' : '🎹 Connect USB-C MIDI';
      setBtn.classList.toggle('btn-danger', connected);
      setBtn.classList.toggle('btn-green', !connected);
    }

    if (setStatus) {
      if (customMsg) {
        setStatus.textContent = customMsg;
      } else if (!supported) {
        setStatus.textContent = 'Web MIDI is not supported in this browser (iPadOS Safari/Chrome). Use Android Chrome (Galaxy S26 Ultra), Windows Chrome, or "MIDIWeb Browser" on iPadOS.';
      } else if (connected) {
        setStatus.textContent = names.length
          ? `Connected: ${names.join(', ')}`
          : 'MIDI active — plug in your USB-C keyboard (e.g., Roland FP-90X) and play any key.';
      } else {
        setStatus.textContent = 'Disconnected · Tap Connect to use a USB-C MIDI keyboard across all tabs.';
      }
    }
  }

  function isSupported() {
    return typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function';
  }

  async function connect() {
    if (!isSupported()) {
      const msg = 'Web MIDI requires Android Chrome (Galaxy S26 Ultra over USB-C), Windows/Mac Chrome, or the "MIDIWeb Browser" app on iPadOS. Standard iPadOS Safari/Chrome does not expose Web MIDI (you can still use 🎤 Live Mic).';
      syncUI(msg);
      alert(msg);
      return false;
    }

    try {
      if (!midiAccess) {
        midiAccess = await navigator.requestMIDIAccess({ sysex: false });
        midiAccess.onstatechange = () => {
          attachAllInputs();
          syncUI();
          if (global.PianoAudio && typeof global.PianoAudio.recoverIfStalled === 'function') {
            global.PianoAudio.recoverIfStalled('midi-statechange');
          }
          notify({ type: 'statechange', connected, devices: getDeviceNames(), held: getHeldSet() });
        };
      }
      connected = true;
      physicalNotes.clear();
      sustainedNotes.clear();
      sustainDown = false;
      attachAllInputs();
      syncUI();
      if (global.PianoAudio && typeof global.PianoAudio.recoverIfStalled === 'function') {
        global.PianoAudio.recoverIfStalled('midi-connect');
      }
      notify({ type: 'statechange', connected: true, devices: getDeviceNames(), held: getHeldSet() });
      return true;
    } catch (err) {
      connected = false;
      const errMsg = 'MIDI permission denied or unavailable: ' + (err && err.message ? err.message : String(err));
      syncUI(errMsg);
      alert(errMsg);
      return false;
    }
  }

  function disconnect() {
    connected = false;
    physicalNotes.clear();
    sustainedNotes.clear();
    sustainDown = false;
    attachAllInputs();
    syncUI();
    notify({ type: 'statechange', connected: false, devices: [], held: new Set() });
  }

  function toggle() {
    if (connected) {
      disconnect();
      return Promise.resolve(false);
    }
    return connect();
  }

  /**
   * Shared Chord Matcher for My Decks, Flashcards, Chord Builder, and Jazz Builder.
   * Checks whether held MIDI notes match all pitch classes of targetMidis with no wrong notes,
   * and (when exactBassPc is specified for slash chords) verifies the lowest held note matches exactBassPc.
   */
  function checkChordMatch(heldSet, targetMidis, exactBassPc, preferFlat) {
    const held = Array.from(heldSet || []).sort((a, b) => a - b);
    const heldNames = held.map(m => global.Theory ? global.Theory.midiToName(m, preferFlat) : String(m));
    if (!held.length || !Array.isArray(targetMidis) || !targetMidis.length) {
      return {
        matched: false,
        partial: false,
        bassWrong: false,
        extraCount: 0,
        matchedCount: 0,
        totalRequired: 0,
        held,
        heldNames
      };
    }

    const reqPcs = new Set(targetMidis.map(m => ((m % 12) + 12) % 12));
    const heldPcs = new Set(held.map(m => ((m % 12) + 12) % 12));

    let matchedCount = 0;
    reqPcs.forEach(pc => { if (heldPcs.has(pc)) matchedCount++; });

    let extraCount = 0;
    heldPcs.forEach(pc => { if (!reqPcs.has(pc)) extraCount++; });

    const allPresent = matchedCount === reqPcs.size;
    const noExtras = extraCount === 0;
    let bassWrong = false;
    if (allPresent && noExtras && exactBassPc !== null && exactBassPc !== undefined) {
      const lowestPc = ((held[0] % 12) + 12) % 12;
      if (lowestPc !== (((exactBassPc % 12) + 12) % 12)) {
        bassWrong = true;
      }
    }

    return {
      matched: allPresent && noExtras && !bassWrong,
      partial: matchedCount > 0 && !allPresent && noExtras,
      bassWrong,
      extraCount,
      matchedCount,
      totalRequired: reqPcs.size,
      held,
      heldNames
    };
  }

  global.MidiInput = {
    isSupported,
    isConnected: () => connected,
    connect,
    disconnect,
    toggle,
    getHeldNotes: getHeldSet,
    getDeviceNames,
    isTabActive,
    checkChordMatch,
    syncUI,
    subscribe(fn) {
      if (typeof fn === 'function') listeners.add(fn);
      return () => listeners.delete(fn);
    }
  };
})(window);
