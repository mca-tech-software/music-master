/* Expandable Touch-Friendly C1-C7 Piano Keyboard Component */
(function (global) {
  'use strict';

  const BLACK_PCS = new Set([1, 3, 6, 8, 10]);

  class PianoKeyboard {
    constructor(containerEl, opts) {
      this.container = containerEl;
      this.onKeyClick = (opts && opts.onKeyClick) || null;
      this.lowOct = (opts && opts.lowOct) || 3;
      this.highOct = (opts && opts.highOct) || 4;
      this.showLabels = true;
      this.activeNotes = new Set();
      this.bassNotes = new Set();
      this.preferFlat = false;
      this._buildShell();
      this.render();
    }

    _buildShell() {
      this.container.innerHTML = '';
      this.wrap = document.createElement('div');
      this.wrap.className = 'piano-wrap';

      const toolbar = document.createElement('div');
      toolbar.className = 'piano-toolbar';

      const leftGrp = document.createElement('div');
      leftGrp.className = 'piano-toolbar-group';

      const btnExpLow = this._mkBtn('− Lower Oct', () => this.expandLow());
      const btnTrimLow = this._mkBtn('+ Trim Low', () => this.shrinkLow());
      const btnReset = this._mkBtn('Reset (C3–B4)', () => this.resetRange());
      const btnTrimHigh = this._mkBtn('− Trim High', () => this.shrinkHigh());
      const btnExpHigh = this._mkBtn('+ Higher Oct', () => this.expandHigh());

      leftGrp.append(btnExpLow, btnTrimLow, btnReset, btnTrimHigh, btnExpHigh);

      const rightGrp = document.createElement('div');
      rightGrp.className = 'piano-toolbar-group';

      this.rangeBadge = document.createElement('span');
      this.rangeBadge.className = 'badge';

      this.lblBtn = this._mkBtn('Key Labels: ON', () => {
        this.showLabels = !this.showLabels;
        this.lblBtn.textContent = this.showLabels ? 'Key Labels: ON' : 'Key Labels: OFF';
        this.render();
      });

      rightGrp.append(this.rangeBadge, this.lblBtn);
      toolbar.append(leftGrp, rightGrp);

      this.scrollEl = document.createElement('div');
      this.scrollEl.className = 'piano-scroll';

      this.keysEl = document.createElement('div');
      this.keysEl.className = 'piano-keys';

      this.scrollEl.appendChild(this.keysEl);
      this.wrap.append(toolbar, this.scrollEl);
      this.container.appendChild(this.wrap);
    }

    _mkBtn(text, fn) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn btn-sm';
      b.textContent = text;
      b.addEventListener('click', fn);
      return b;
    }

    expandLow() { if (this.lowOct > 1) { this.lowOct--; this.render(); } }
    shrinkLow() { if (this.lowOct < this.highOct) { this.lowOct++; this.render(); } }
    expandHigh() { if (this.highOct < 6) { this.highOct++; this.render(); } }
    shrinkHigh() { if (this.highOct > this.lowOct) { this.highOct--; this.render(); } }
    resetRange() { this.lowOct = 3; this.highOct = 4; this.render(); }

    setNotes(midiList, bassInput, preferFlat) {
      this.activeNotes = new Set(midiList || []);
      if (Array.isArray(bassInput)) {
        this.bassNotes = new Set(bassInput);
      } else if (bassInput !== null && bassInput !== undefined) {
        this.bassNotes = new Set([bassInput]);
      } else {
        this.bassNotes = new Set();
      }
      this.preferFlat = Boolean(preferFlat);

      const all = [...this.activeNotes, ...this.bassNotes];
      if (all.length) {
        const minOct = Math.max(1, Math.floor(Math.min(...all) / 12) - 1);
        const maxOct = Math.min(6, Math.floor(Math.max(...all) / 12) - 1);
        if (minOct < this.lowOct) this.lowOct = minOct;
        if (maxOct > this.highOct) this.highOct = maxOct;
      }
      this.render();
    }

    render() {
      this.keysEl.innerHTML = '';
      const startMidi = (this.lowOct + 1) * 12;
      const endMidi = (this.highOct + 2) * 12; // includes top C
      this.rangeBadge.textContent = `C${this.lowOct} – C${this.highOct + 1}`;

      const whiteW = 44;
      let whiteCount = 0;
      const whiteX = {};

      // White keys
      for (let m = startMidi; m <= endMidi; m++) {
        const pc = m % 12;
        if (!BLACK_PCS.has(pc)) {
          const k = document.createElement('div');
          k.className = 'p-white';
          const isBass = this.bassNotes.has(m);
          const isNote = this.activeNotes.has(m);
          if (isBass) k.classList.add('active-bass');
          else if (isNote) k.classList.add('active-note');

          if (this.showLabels) {
            if (isBass) {
              const t = document.createElement('span');
              t.className = 'bass-tag';
              t.textContent = 'BASS';
              k.appendChild(t);
            }
            const lbl = document.createElement('span');
            lbl.textContent = global.Theory.midiToName(m, this.preferFlat);
            k.appendChild(lbl);
          }

          k.addEventListener('click', () => {
            global.PianoAudio.playNotes([m], { duration: 0.7 });
            if (this.onKeyClick) this.onKeyClick(m);
          });

          this.keysEl.appendChild(k);
          whiteX[m] = whiteCount * whiteW;
          whiteCount++;
        }
      }

      // Black keys
      for (let m = startMidi; m <= endMidi; m++) {
        const pc = m % 12;
        if (BLACK_PCS.has(pc) && whiteX[m - 1] !== undefined) {
          const k = document.createElement('div');
          k.className = 'p-black';
          k.style.left = (whiteX[m - 1] + whiteW - 14) + 'px';
          const isBass = this.bassNotes.has(m);
          const isNote = this.activeNotes.has(m);
          if (isBass) k.classList.add('active-bass');
          else if (isNote) k.classList.add('active-note');

          if (this.showLabels) {
            const lbl = document.createElement('span');
            lbl.textContent = global.Theory.pcName(pc, this.preferFlat);
            k.appendChild(lbl);
          }

          k.addEventListener('click', (e) => {
            e.stopPropagation();
            global.PianoAudio.playNotes([m], { duration: 0.7 });
            if (this.onKeyClick) this.onKeyClick(m);
          });

          this.keysEl.appendChild(k);
        }
      }
    }
  }

  global.PianoKeyboard = PianoKeyboard;
})(window);
