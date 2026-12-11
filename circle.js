/* Circle of Fifths Key Signature Test — Standalone Window & In-App Fallback */
(function (global) {
  'use strict';

  const SHARP_ORDER = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];
  const FLAT_ORDER  = ['B', 'E', 'A', 'D', 'G', 'C', 'F'];
  const LETTERS     = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];

  const WHEEL = [
    { maj: 'C',  min: 'Am',  type: 'none',  count: 0, pc: 0,  minPc: 9 },
    { maj: 'G',  min: 'Em',  type: 'sharp', count: 1, pc: 7,  minPc: 4 },
    { maj: 'D',  min: 'Bm',  type: 'sharp', count: 2, pc: 2,  minPc: 11 },
    { maj: 'A',  min: 'F♯m', type: 'sharp', count: 3, pc: 9,  minPc: 6 },
    { maj: 'E',  min: 'C♯m', type: 'sharp', count: 4, pc: 4,  minPc: 1 },
    {
      maj: 'B', min: 'G♯m', type: 'sharp', count: 5, pc: 11, minPc: 8,
      alt: { maj: 'C♭', min: 'A♭m', type: 'flat', count: 7, pc: 11, minPc: 8 }
    },
    {
      maj: 'F♯', min: 'D♯m', type: 'sharp', count: 6, pc: 6, minPc: 3,
      alt: { maj: 'G♭', min: 'E♭m', type: 'flat', count: 6, pc: 6, minPc: 3 }
    },
    {
      maj: 'D♭', min: 'B♭m', type: 'flat', count: 5, pc: 1, minPc: 10,
      alt: { maj: 'C♯', min: 'A♯m', type: 'sharp', count: 7, pc: 1, minPc: 10 }
    },
    { maj: 'A♭', min: 'Fm',  type: 'flat', count: 4, pc: 8,  minPc: 5 },
    { maj: 'E♭', min: 'Cm',  type: 'flat', count: 3, pc: 3,  minPc: 0 },
    { maj: 'B♭', min: 'Gm',  type: 'flat', count: 2, pc: 10, minPc: 7 },
    { maj: 'F',  min: 'Dm',  type: 'flat', count: 1, pc: 5,  minPc: 2 }
  ];

  // Treble & Bass staff clickable lines/spaces (top to bottom)
  const STAFF_SLOTS = {
    treble: [
      { letter: 'G', oct: 5, y: 24, midi: 79 },
      { letter: 'F', oct: 5, y: 34, midi: 77 },
      { letter: 'E', oct: 5, y: 44, midi: 76 },
      { letter: 'D', oct: 5, y: 54, midi: 74 },
      { letter: 'C', oct: 5, y: 64, midi: 72 },
      { letter: 'B', oct: 4, y: 74, midi: 71 },
      { letter: 'A', oct: 4, y: 84, midi: 69 },
      { letter: 'G', oct: 4, y: 94, midi: 67 },
      { letter: 'F', oct: 4, y: 104, midi: 65 },
      { letter: 'E', oct: 4, y: 114, midi: 64 },
      { letter: 'D', oct: 4, y: 124, midi: 62 }
    ],
    bass: [
      { letter: 'B', oct: 3, y: 24, midi: 59 },
      { letter: 'A', oct: 3, y: 34, midi: 57 },
      { letter: 'G', oct: 3, y: 44, midi: 55 },
      { letter: 'F', oct: 3, y: 54, midi: 53 },
      { letter: 'E', oct: 3, y: 64, midi: 52 },
      { letter: 'D', oct: 3, y: 74, midi: 50 },
      { letter: 'C', oct: 3, y: 84, midi: 48 },
      { letter: 'B', oct: 2, y: 94, midi: 47 },
      { letter: 'A', oct: 2, y: 104, midi: 45 },
      { letter: 'G', oct: 2, y: 114, midi: 43 },
      { letter: 'F', oct: 2, y: 124, midi: 41 }
    ]
  };

  function polar(cx, cy, r, deg) {
    const rad = (deg - 90) * Math.PI / 180;
    return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)];
  }

  function wedgePath(cx, cy, rIn, rOut, a1, a2) {
    const [x1, y1] = polar(cx, cy, rOut, a1);
    const [x2, y2] = polar(cx, cy, rOut, a2);
    const [x3, y3] = polar(cx, cy, rIn, a2);
    const [x4, y4] = polar(cx, cy, rIn, a1);
    return `M ${x1} ${y1} A ${rOut} ${rOut} 0 0 1 ${x2} ${y2} L ${x3} ${y3} A ${rIn} ${rIn} 0 0 0 ${x4} ${y4} Z`;
  }

  function mountCircleOfFifths(rootEl) {
    const state = {
      wedgeIdx: 0, // starts at C Major (0 sharps/flats)
      ring: 'major', // 'major' | 'minor'
      useAlt: { 5: false, 6: false, 7: false },
      clef: 'treble', // 'treble' | 'bass'
      inputMode: 'score', // 'score' | 'buttons'
      tool: 'sharp', // 'sharp' | 'flat' | 'erase'
      btnAccType: 'none', // 'none' | 'sharp' | 'flat'
      placed: [], // { slotIdx, letter, acc: 'sharp'|'flat', midi }
      selectedLetters: new Set(),
      showAnswer: false,
      peek: false,
      mastered: new Set(),
      feedback: { msg: '', cls: '' }
    };

    function currentKeyData() {
      const base = WHEEL[state.wedgeIdx];
      return (base.alt && state.useAlt[state.wedgeIdx]) ? base.alt : base;
    }

    function accidentalsFor(kd) {
      if (!kd || kd.type === 'none' || kd.count === 0) {
        return { type: 'none', count: 0, shortBadge: '0', listText: 'None (0♯ / 0♭)', letters: [] };
      }
      const sym = kd.type === 'sharp' ? '♯' : '♭';
      const order = kd.type === 'sharp' ? SHARP_ORDER : FLAT_ORDER;
      const letters = order.slice(0, kd.count);
      return {
        type: kd.type,
        count: kd.count,
        shortBadge: `${kd.count}${sym}`,
        listText: letters.map(l => l + sym).join(' '),
        letters
      };
    }

    function expectedAccidentals() {
      const kd = currentKeyData();
      if (kd.type === 'none' || kd.count === 0) return { type: 'none', letters: [] };
      const order = kd.type === 'sharp' ? SHARP_ORDER : FLAT_ORDER;
      return { type: kd.type, letters: order.slice(0, kd.count) };
    }

    function keyLabel() {
      const kd = currentKeyData();
      return state.ring === 'major' ? `${kd.maj} Major` : `${kd.min.replace('m', '')} Minor (${kd.min})`;
    }

    function clearInput() {
      state.placed = [];
      state.selectedLetters.clear();
      state.btnAccType = 'none';
      state.showAnswer = false;
      state.feedback = { msg: '', cls: '' };
    }

    function selectWedge(idx, ring) {
      state.wedgeIdx = ((idx % 12) + 12) % 12;
      if (ring) state.ring = ring;
      clearInput();
      render();
    }

    function checkAnswer() {
      const exp = expectedAccidentals();
      let userType = 'none';
      let userLetters = [];

      if (state.inputMode === 'score') {
        if (state.placed.length === 0) {
          userType = 'none';
        } else {
          const types = new Set(state.placed.map(p => p.acc));
          if (types.size > 1) {
            state.feedback = { msg: 'A standard key signature uses only sharps OR only flats—not both.', cls: 'err' };
            return render();
          }
          userType = [...types][0];
          userLetters = Array.from(new Set(state.placed.map(p => p.letter)));
        }
      } else {
        userType = state.btnAccType;
        userLetters = userType === 'none' ? [] : Array.from(state.selectedLetters);
      }

      const expSet = new Set(exp.letters);
      const usrSet = new Set(userLetters);
      const ok = userType === exp.type && expSet.size === usrSet.size && [...expSet].every(l => usrSet.has(l));

      if (ok) {
        state.mastered.add(`${state.wedgeIdx}-${state.ring}`);
        const kd = currentKeyData();
        const tonic = state.ring === 'major' ? kd.pc : kd.minPc;
        const triad = global.Theory.buildChordMidi(tonic, state.ring === 'major' ? 'maj' : 'min', 4, null, 3);
        global.PianoAudio.playNotes(triad, { duration: 1.4 });
        const summary = exp.type === 'none'
          ? '0 sharps / 0 flats'
          : `${exp.letters.length} ${exp.type === 'sharp' ? '♯' : '♭'}: ${exp.letters.join(', ')}`;
        state.feedback = { msg: `Correct! ${keyLabel()} has ${summary}.`, cls: 'ok' };
      } else {
        state.feedback = { msg: `Not quite for ${keyLabel()}. Adjust your notes or click Show Answer.`, cls: 'err' };
      }
      render();
    }

    function renderWheelSvg() {
      const cx = 212, cy = 212;
      let svg = `<svg viewBox="0 0 424 424" width="100%" style="max-width:400px;height:auto;display:block;margin:0 auto;">`;
      for (let i = 0; i < 12; i++) {
        const a1 = i * 30 - 15;
        const a2 = i * 30 + 15;
        const base = WHEEL[i];
        const kd = (base.alt && state.useAlt[i]) ? base.alt : base;
        const isMajSel = state.wedgeIdx === i && state.ring === 'major';
        const isMinSel = state.wedgeIdx === i && state.ring === 'minor';
        const majFill = isMajSel ? '#22c55e' : '#1e293b';
        const minFill = isMinSel ? '#22c55e' : '#0f172a';
        const majTxt = isMajSel ? '#052e16' : '#f1f5f9';
        const minTxt = isMinSel ? '#052e16' : '#cbd5e1';

        const pOut = wedgePath(cx, cy, 112, 174, a1, a2);
        const pIn  = wedgePath(cx, cy, 56, 112, a1, a2);
        const [mx, my] = polar(cx, cy, 144, i * 30);
        const [nx, ny] = polar(cx, cy, 85, i * 30);

        const majDone = state.mastered.has(`${i}-major`) ? '✓' : '';
        const minDone = state.mastered.has(`${i}-minor`) ? '✓' : '';

        svg += `<path data-wedge="${i}" data-ring="major" d="${pOut}" fill="${majFill}" stroke="#334155" stroke-width="1.6" style="cursor:pointer"/>`;
        svg += `<text x="${mx}" y="${my + 5}" text-anchor="middle" font-size="15" font-weight="800" fill="${majTxt}" style="pointer-events:none">${kd.maj}${majDone}</text>`;
        svg += `<path data-wedge="${i}" data-ring="minor" d="${pIn}" fill="${minFill}" stroke="#334155" stroke-width="1.6" style="cursor:pointer"/>`;
        svg += `<text x="${nx}" y="${ny + 4}" text-anchor="middle" font-size="11.5" font-weight="700" fill="${minTxt}" style="pointer-events:none">${kd.min}${minDone}</text>`;

        if (state.peek) {
          const acc = accidentalsFor(kd);
          const [px, py] = polar(cx, cy, 195, i * 30);
          const badgeFill = acc.type === 'sharp' ? '#0284c7' : (acc.type === 'flat' ? '#b45309' : '#334155');
          svg += `<circle cx="${px}" cy="${py}" r="14" fill="${badgeFill}" stroke="#e2e8f0" stroke-width="1" style="pointer-events:none"/>`;
          svg += `<text x="${px}" y="${py + 4}" text-anchor="middle" font-size="10.5" font-weight="800" fill="#fff" style="pointer-events:none">${acc.shortBadge}</text>`;
        }
      }
      const curAcc = accidentalsFor(currentKeyData());
      svg += `<circle cx="${cx}" cy="${cy}" r="54" fill="#0b1120" stroke="#334155" stroke-width="1.5"/>`;
      svg += `<text x="${cx}" y="${cy - (state.peek ? 10 : 4)}" text-anchor="middle" font-size="13" font-weight="800" fill="#22c55e">${currentKeyData()[state.ring === 'major' ? 'maj' : 'min']}</text>`;
      svg += `<text x="${cx}" y="${cy + (state.peek ? 6 : 14)}" text-anchor="middle" font-size="10" fill="#94a3b8">${state.ring.toUpperCase()}</text>`;
      if (state.peek) {
        svg += `<text x="${cx}" y="${cy + 23}" text-anchor="middle" font-size="10.5" font-weight="800" fill="#fbbf24">${curAcc.shortBadge === '0' ? '0 ♯/♭' : curAcc.shortBadge}</text>`;
      }
      svg += `</svg>`;
      return svg;
    }

    function renderPeekTable() {
      if (!state.peek) return '';
      const rows = WHEEL.map((base, idx) => {
        const kd = (base.alt && state.useAlt[idx]) ? base.alt : base;
        const acc = accidentalsFor(kd);
        const isActive = state.wedgeIdx === idx;
        let altLine = '';
        if (base.alt) {
          const other = state.useAlt[idx] ? base : base.alt;
          const oAcc = accidentalsFor(other);
          altLine = `<div class="cof-peek-alt">Enharmonic: ${other.maj} / ${other.min} · ${oAcc.shortBadge} (${oAcc.listText})</div>`;
        }
        return `
          <div class="cof-peek-row${isActive ? ' active' : ''}" data-peek-wedge="${idx}">
            <div class="cof-peek-key"><strong>${kd.maj}</strong> <span class="muted">/ ${kd.min}</span></div>
            <span class="cof-peek-count ${acc.type}">${acc.shortBadge === '0' ? '0' : acc.shortBadge}</span>
            <div class="cof-peek-notes">${acc.listText}${altLine}</div>
          </div>
        `;
      }).join('');
      return `
        <div class="cof-peek-panel">
          <div class="cof-peek-head">
            <span>👁 All Keys &amp; Accidentals (Tap any row to select)</span>
            <span class="small muted">Order: ♯ F-C-G-D-A-E-B · ♭ B-E-A-D-G-C-F</span>
          </div>
          <div class="cof-peek-list">${rows}</div>
        </div>
      `;
    }

    function renderScoreSvg() {
      const slots = STAFF_SLOTS[state.clef];
      const W = 520, H = 152;
      let svg = `<svg id="cof-staff-svg" viewBox="0 0 ${W} ${H}" width="100%" style="max-width:520px;height:auto;display:block;margin:0 auto;">`;
      // 5 staff lines: indices 1,3,5,7,9 -> y = 34, 54, 74, 94, 114
      [34, 54, 74, 94, 114].forEach(y => {
        svg += `<line x1="24" y1="${y}" x2="${W - 18}" y2="${y}" stroke="#1e293b" stroke-width="1.5"/>`;
      });
      svg += `<line x1="24" y1="34" x2="24" y2="114" stroke="#0f172a" stroke-width="2.5"/>`;
      svg += `<line x1="${W - 18}" y1="34" x2="${W - 18}" y2="114" stroke="#0f172a" stroke-width="2"/>`;
      if (state.clef === 'treble') {
        svg += `<text x="32" y="106" font-size="76" fill="#0f172a" font-family="serif">𝄞</text>`;
      } else {
        svg += `<text x="32" y="96" font-size="60" fill="#0f172a" font-family="serif">𝄢</text>`;
      }

      // Clickable transparent bands in score mode
      if (state.inputMode === 'score') {
        slots.forEach((sl, idx) => {
          svg += `<rect data-slot="${idx}" x="96" y="${sl.y - 5}" width="${W - 122}" height="10" fill="transparent" style="cursor:pointer"/>`;
        });
      }

      // Determine notes to draw
      let toDraw = [];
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
      const findKeySigSlot = (letName, accType) => {
        const targetOct = KEYSIG_OCT[state.clef][accType] && KEYSIG_OCT[state.clef][accType][letName];
        return slots.find(s => s.letter === letName && s.oct === targetOct) || slots.find(s => s.letter === letName);
      };

      if (state.showAnswer) {
        const exp = expectedAccidentals();
        exp.letters.forEach(letName => {
          const sl = findKeySigSlot(letName, exp.type);
          if (sl) toDraw.push({ y: sl.y, acc: exp.type, letter: letName, color: '#16a34a' });
        });
      } else if (state.inputMode === 'score') {
        toDraw = state.placed.map((p, i) => ({
          y: slots[p.slotIdx].y, acc: p.acc, letter: p.letter, color: '#0284c7', placedIdx: i
        }));
      } else if (state.btnAccType !== 'none') {
        const order = state.btnAccType === 'sharp' ? SHARP_ORDER : FLAT_ORDER;
        order.filter(l => state.selectedLetters.has(l)).forEach(letName => {
          const sl = findKeySigSlot(letName, state.btnAccType);
          if (sl) toDraw.push({ y: sl.y, acc: state.btnAccType, letter: letName, color: '#0284c7' });
        });
      }

      toDraw.forEach((n, idx) => {
        const x = 132 + idx * 48;
        const sym = n.acc === 'sharp' ? '♯' : '♭';
        const attr = n.placedIdx !== undefined ? `data-placed="${n.placedIdx}" style="cursor:pointer"` : '';
        svg += `<text ${attr} x="${x - 19}" y="${n.y + 7}" font-size="22" font-weight="800" fill="${n.color}">${sym}</text>`;
        svg += `<ellipse ${attr} cx="${x}" cy="${n.y}" rx="9" ry="6.5" transform="rotate(-16 ${x} ${n.y})" fill="${n.color}" stroke="#0f172a" stroke-width="1.2"/>`;
        svg += `<text x="${x}" y="144" text-anchor="middle" font-size="11" font-weight="700" fill="#334155">${n.letter}${sym}</text>`;
      });

      if (!toDraw.length && !state.showAnswer) {
        svg += `<text x="${W / 2 + 25}" y="78" text-anchor="middle" font-size="13" fill="#64748b">Empty Score — ${state.inputMode === 'score' ? 'Click any line or space to place ♯ or ♭' : 'Select None, ♯ Sharps, or ♭ Flats below'}</text>`;
      }

      svg += `</svg>`;
      return svg;
    }

    function render() {
      const kd = currentKeyData();
      const hasAlt = Boolean(WHEEL[state.wedgeIdx].alt);

      rootEl.innerHTML = `
        <div class="cof-layout">
          <div class="cof-wheel-wrap">
            <div class="row-between" style="margin-bottom:8px;">
              <strong>${state.peek ? 'Circle of Fifths (Peeking)' : 'Circle of Fifths'}</strong>
              <div class="row-flex" style="gap:6px;">
                <button type="button" class="btn btn-sm ${state.peek ? 'btn-amber' : ''}" id="cof-peek" title="Show or hide all keys and their sharps/flats">${state.peek ? '👁 Peek: ON' : '👁 Peek'}</button>
                <span class="badge">${state.mastered.size} / 24 mastered</span>
              </div>
            </div>
            <div id="cof-wheel-box">${renderWheelSvg()}</div>
            <div class="row-flex" style="justify-content:center;margin-top:10px;">
              <button type="button" class="btn btn-sm" id="cof-ccw">◀ Counter-Clockwise</button>
              <button type="button" class="btn btn-sm" id="cof-rand">🎲 Random Key</button>
              <button type="button" class="btn btn-sm" id="cof-cw">Clockwise ▶</button>
            </div>
            <div class="row-flex" style="justify-content:center;margin-top:8px;">
              <button type="button" class="btn btn-sm ${state.ring === 'major' ? 'btn-green' : ''}" id="cof-ring-maj">Major Ring</button>
              <button type="button" class="btn btn-sm ${state.ring === 'minor' ? 'btn-green' : ''}" id="cof-ring-min">Minor Ring</button>
              ${hasAlt ? `<button type="button" class="btn btn-sm btn-amber" id="cof-enharmonic">Toggle Enharmonic (${WHEEL[state.wedgeIdx].maj}/${WHEEL[state.wedgeIdx].alt.maj})</button>` : ''}
            </div>
            ${renderPeekTable()}
          </div>

          <div class="cof-score-panel">
            <div class="row-between">
              <div>
                <div class="small muted">Currently Testing</div>
                <div style="font-size:1.6rem;font-weight:800;color:#4ade80;">${keyLabel()}</div>
              </div>
              <div class="row-flex">
                <button type="button" class="btn btn-sm ${state.clef === 'treble' ? 'active-pill' : ''}" id="cof-clef-t">Treble Clef</button>
                <button type="button" class="btn btn-sm ${state.clef === 'bass' ? 'active-pill' : ''}" id="cof-clef-b">Bass Clef</button>
              </div>
            </div>

            <div class="row-flex" style="margin-top:10px;">
              <button type="button" class="btn btn-sm ${state.inputMode === 'score' ? 'active-pill' : ''}" id="cof-mode-score">Place Notes on Score</button>
              <button type="button" class="btn btn-sm ${state.inputMode === 'buttons' ? 'active-pill' : ''}" id="cof-mode-btn">Select Sharps & Flats (Buttons)</button>
            </div>

            <div class="staff-box" style="margin-top:10px;">${renderScoreSvg()}</div>

            ${state.inputMode === 'score' ? `
              <div class="row-flex" style="margin:8px 0;">
                <span class="small muted">Staff Tool:</span>
                <button type="button" class="btn btn-sm ${state.tool === 'sharp' ? 'btn-primary' : ''}" id="cof-tool-sharp">♯ Sharp</button>
                <button type="button" class="btn btn-sm ${state.tool === 'flat' ? 'btn-primary' : ''}" id="cof-tool-flat">♭ Flat</button>
                <button type="button" class="btn btn-sm ${state.tool === 'erase' ? 'btn-danger' : ''}" id="cof-tool-erase">✕ Remove</button>
                <span class="small muted">(Tip: Click a placed note to toggle ♯ ↔ ♭)</span>
              </div>
            ` : `
              <div class="row-flex" style="margin:8px 0;">
                <span class="small muted">Key Signature Type:</span>
                <button type="button" class="btn btn-sm ${state.btnAccType === 'none' ? 'btn-green' : ''}" id="cof-btn-none">None (0)</button>
                <button type="button" class="btn btn-sm ${state.btnAccType === 'sharp' ? 'btn-primary' : ''}" id="cof-btn-sharp">♯ Sharps</button>
                <button type="button" class="btn btn-sm ${state.btnAccType === 'flat' ? 'btn-primary' : ''}" id="cof-btn-flat">♭ Flats</button>
              </div>
              <div class="letter-grid">
                ${LETTERS.map(l => `
                  <button type="button" class="chip ${state.btnAccType !== 'none' && state.selectedLetters.has(l) ? 'selected' : ''}" data-letter="${l}" ${state.btnAccType === 'none' ? 'disabled style="opacity:0.45"' : ''}>
                    ${l}${state.btnAccType === 'sharp' ? '♯' : state.btnAccType === 'flat' ? '♭' : ''}
                  </button>
                `).join('')}
              </div>
            `}

            <div class="feedback-banner ${state.feedback.cls}">${state.feedback.msg}</div>

            <div class="row-flex" style="margin-top:10px;">
              <button type="button" class="btn btn-green" id="cof-check">✔ Check Answer</button>
              <button type="button" class="btn" id="cof-show-ans">${state.showAnswer ? 'Hide Answer' : 'Show Answer'}</button>
              <button type="button" class="btn" id="cof-clear">Clear Score</button>
            </div>
            ${state.showAnswer ? `<div class="small muted" style="margin-top:8px;">Relative pair: <strong>${kd.maj} Major</strong> / <strong>${kd.min}</strong></div>` : ''}
          </div>
        </div>
      `;

      // Wire events
      rootEl.querySelectorAll('[data-wedge]').forEach(el => {
        el.addEventListener('click', () => {
          selectWedge(Number(el.getAttribute('data-wedge')), el.getAttribute('data-ring'));
        });
      });

      rootEl.querySelector('#cof-peek').addEventListener('click', () => {
        state.peek = !state.peek;
        render();
      });
      rootEl.querySelectorAll('[data-peek-wedge]').forEach(el => {
        el.addEventListener('click', () => {
          selectWedge(Number(el.getAttribute('data-peek-wedge')));
        });
      });

      rootEl.querySelector('#cof-ccw').addEventListener('click', () => selectWedge(state.wedgeIdx - 1));
      rootEl.querySelector('#cof-cw').addEventListener('click', () => selectWedge(state.wedgeIdx + 1));
      rootEl.querySelector('#cof-rand').addEventListener('click', () => {
        selectWedge(Math.floor(Math.random() * 12), Math.random() < 0.5 ? 'major' : 'minor');
      });
      rootEl.querySelector('#cof-ring-maj').addEventListener('click', () => selectWedge(state.wedgeIdx, 'major'));
      rootEl.querySelector('#cof-ring-min').addEventListener('click', () => selectWedge(state.wedgeIdx, 'minor'));

      const enhBtn = rootEl.querySelector('#cof-enharmonic');
      if (enhBtn) {
        enhBtn.addEventListener('click', () => {
          state.useAlt[state.wedgeIdx] = !state.useAlt[state.wedgeIdx];
          clearInput();
          render();
        });
      }

      rootEl.querySelector('#cof-clef-t').addEventListener('click', () => { state.clef = 'treble'; state.placed = []; render(); });
      rootEl.querySelector('#cof-clef-b').addEventListener('click', () => { state.clef = 'bass'; state.placed = []; render(); });
      rootEl.querySelector('#cof-mode-score').addEventListener('click', () => { state.inputMode = 'score'; state.showAnswer = false; render(); });
      rootEl.querySelector('#cof-mode-btn').addEventListener('click', () => { state.inputMode = 'buttons'; state.showAnswer = false; render(); });

      if (state.inputMode === 'score') {
        rootEl.querySelector('#cof-tool-sharp').addEventListener('click', () => { state.tool = 'sharp'; render(); });
        rootEl.querySelector('#cof-tool-flat').addEventListener('click', () => { state.tool = 'flat'; render(); });
        rootEl.querySelector('#cof-tool-erase').addEventListener('click', () => { state.tool = 'erase'; render(); });

        rootEl.querySelectorAll('[data-placed]').forEach(el => {
          el.addEventListener('click', (e) => {
            e.stopPropagation();
            const pIdx = Number(el.getAttribute('data-placed'));
            if (state.tool === 'erase') {
              state.placed.splice(pIdx, 1);
            } else {
              const p = state.placed[pIdx];
              p.acc = p.acc === 'sharp' ? 'flat' : 'sharp';
              global.PianoAudio.playNotes([p.midi + (p.acc === 'sharp' ? 1 : -1)], { duration: 0.6 });
            }
            state.showAnswer = false;
            render();
          });
        });

        rootEl.querySelectorAll('[data-slot]').forEach(el => {
          el.addEventListener('click', () => {
            const sIdx = Number(el.getAttribute('data-slot'));
            const sl = STAFF_SLOTS[state.clef][sIdx];
            const existing = state.placed.findIndex(p => p.letter === sl.letter);
            if (state.tool === 'erase') {
              if (existing >= 0) state.placed.splice(existing, 1);
            } else {
              const midi = sl.midi + (state.tool === 'sharp' ? 1 : -1);
              global.PianoAudio.playNotes([midi], { duration: 0.6 });
              if (existing >= 0) {
                state.placed[existing] = { slotIdx: sIdx, letter: sl.letter, acc: state.tool, midi: sl.midi };
              } else {
                state.placed.push({ slotIdx: sIdx, letter: sl.letter, acc: state.tool, midi: sl.midi });
              }
            }
            state.showAnswer = false;
            render();
          });
        });
      } else {
        rootEl.querySelector('#cof-btn-none').addEventListener('click', () => { state.btnAccType = 'none'; state.selectedLetters.clear(); state.showAnswer = false; render(); });
        rootEl.querySelector('#cof-btn-sharp').addEventListener('click', () => { state.btnAccType = 'sharp'; state.showAnswer = false; render(); });
        rootEl.querySelector('#cof-btn-flat').addEventListener('click', () => { state.btnAccType = 'flat'; state.showAnswer = false; render(); });
        rootEl.querySelectorAll('[data-letter]').forEach(el => {
          el.addEventListener('click', () => {
            const l = el.getAttribute('data-letter');
            if (state.selectedLetters.has(l)) state.selectedLetters.delete(l);
            else state.selectedLetters.add(l);
            state.showAnswer = false;
            render();
          });
        });
      }

      rootEl.querySelector('#cof-check').addEventListener('click', checkAnswer);
      rootEl.querySelector('#cof-show-ans').addEventListener('click', () => { state.showAnswer = !state.showAnswer; render(); });
      rootEl.querySelector('#cof-clear').addEventListener('click', () => { clearInput(); render(); });
    }

    render();
  }

  global.mountCircleOfFifths = mountCircleOfFifths;
})(window);
