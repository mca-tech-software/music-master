/* Theme & Palette Manager — Seasonal Presets + Custom Background Color (Synced across index.html & circle.html) */
(function (global) {
  'use strict';

  const THEME_STORAGE_KEY = 'piano_chord_master_theme_v1';

  const PALETTES = [
    {
      id: 'midnight',
      name: 'Midnight Studio',
      tag: 'Default',
      swatches: ['#0b1120', '#111827', '#38bdf8', '#f59e0b'],
      vars: {
        '--bg': '#0b1120',
        '--bg-gradient': 'radial-gradient(circle at top right, #172554 0%, #0b1120 62%)',
        '--surface': '#111827',
        '--surface-2': '#1e293b',
        '--surface-3': '#273449',
        '--filter-bg': 'rgba(30, 41, 59, 0.62)',
        '--border': '#334155',
        '--text': '#f1f5f9',
        '--muted': '#94a3b8',
        '--accent': '#38bdf8',
        '--accent-dark': '#0284c7',
        '--bass': '#f59e0b',
        '--bass-dark': '#d97706',
        '--green': '#22c55e',
        '--green-dark': '#16a34a'
      }
    },
    {
      id: 'christmas',
      name: 'Christmas Pine',
      tag: 'Christmas',
      swatches: ['#0b2217', '#133324', '#ef4444', '#fbbf24'],
      vars: {
        '--bg': '#0b2217',
        '--bg-gradient': 'radial-gradient(circle at top right, #1f4d36 0%, #0b2217 65%)',
        '--surface': '#112d20',
        '--surface-2': '#193d2c',
        '--surface-3': '#22523c',
        '--filter-bg': 'rgba(25, 61, 44, 0.65)',
        '--border': '#2e6b4e',
        '--text': '#f5f9f6',
        '--muted': '#a7cbb8',
        '--accent': '#f87171',
        '--accent-dark': '#b91c1c',
        '--bass': '#fbbf24',
        '--bass-dark': '#d97706',
        '--green': '#34d399',
        '--green-dark': '#15803d'
      }
    },
    {
      id: 'holiday',
      name: 'Holiday Velvet',
      tag: 'Holiday',
      swatches: ['#220c18', '#331224', '#fbbf24', '#f43f5e'],
      vars: {
        '--bg': '#220c18',
        '--bg-gradient': 'radial-gradient(circle at top left, #4a1530 0%, #220c18 65%)',
        '--surface': '#2d1121',
        '--surface-2': '#3f192f',
        '--surface-3': '#52223e',
        '--filter-bg': 'rgba(63, 25, 47, 0.65)',
        '--border': '#6d2e52',
        '--text': '#fdf2f8',
        '--muted': '#e2b6cd',
        '--accent': '#fbbf24',
        '--accent-dark': '#b45309',
        '--bass': '#fb7185',
        '--bass-dark': '#be123c',
        '--green': '#4ade80',
        '--green-dark': '#15803d'
      }
    },
    {
      id: 'harvest',
      name: 'Autumn Harvest',
      tag: 'Harvest',
      swatches: ['#1f130c', '#2e1d13', '#f97316', '#eab308'],
      vars: {
        '--bg': '#1f130c',
        '--bg-gradient': 'radial-gradient(circle at top right, #4a2815 0%, #1f130c 65%)',
        '--surface': '#2a1a11',
        '--surface-2': '#3b2417',
        '--surface-3': '#4d3020',
        '--filter-bg': 'rgba(59, 36, 23, 0.68)',
        '--border': '#6b422a',
        '--text': '#fef7ed',
        '--muted': '#d8b79e',
        '--accent': '#fb923c',
        '--accent-dark': '#c2410c',
        '--bass': '#facc15',
        '--bass-dark': '#a16207',
        '--green': '#84cc16',
        '--green-dark': '#4d7c0f'
      }
    },
    {
      id: 'summer',
      name: 'Summer Breeze',
      tag: 'Summer',
      swatches: ['#072633', '#0d3647', '#2dd4bf', '#fb923c'],
      vars: {
        '--bg': '#072633',
        '--bg-gradient': 'radial-gradient(circle at top right, #0e4f66 0%, #072633 65%)',
        '--surface': '#0b3242',
        '--surface-2': '#124559',
        '--surface-3': '#195a73',
        '--filter-bg': 'rgba(18, 69, 89, 0.65)',
        '--border': '#257391',
        '--text': '#f0fdfa',
        '--muted': '#9ad4e0',
        '--accent': '#2dd4bf',
        '--accent-dark': '#0f766e',
        '--bass': '#fb923c',
        '--bass-dark': '#c2410c',
        '--green': '#4ade80',
        '--green-dark': '#15803d'
      }
    },
    {
      id: 'spring',
      name: 'Spring Garden',
      tag: 'Spring',
      swatches: ['#10241c', '#183328', '#86efac', '#f472b6'],
      vars: {
        '--bg': '#10241c',
        '--bg-gradient': 'radial-gradient(circle at top left, #204a38 0%, #10241c 65%)',
        '--surface': '#152e24',
        '--surface-2': '#1e4032',
        '--surface-3': '#275442',
        '--filter-bg': 'rgba(30, 64, 50, 0.65)',
        '--border': '#356e57',
        '--text': '#f0fdf4',
        '--muted': '#a7d7c0',
        '--accent': '#f472b6',
        '--accent-dark': '#be185d',
        '--bass': '#facc15',
        '--bass-dark': '#ca8a04',
        '--green': '#4ade80',
        '--green-dark': '#16a34a'
      }
    },
    {
      id: 'winter',
      name: 'Winter Frost',
      tag: 'Winter',
      swatches: ['#0f1c2e', '#172942', '#7dd3fc', '#c4b5fd'],
      vars: {
        '--bg': '#0f1c2e',
        '--bg-gradient': 'radial-gradient(circle at top right, #1e3a5f 0%, #0f1c2e 65%)',
        '--surface': '#15253d',
        '--surface-2': '#1e3454',
        '--surface-3': '#28456e',
        '--filter-bg': 'rgba(30, 52, 84, 0.65)',
        '--border': '#3b5c8a',
        '--text': '#f0f9ff',
        '--muted': '#a6c6e8',
        '--accent': '#7dd3fc',
        '--accent-dark': '#0369a1',
        '--bass': '#c4b5fd',
        '--bass-dark': '#6d28d9',
        '--green': '#34d399',
        '--green-dark': '#047857'
      }
    },
    {
      id: 'jazz',
      name: 'Warm Jazz Lounge',
      tag: 'Classic',
      swatches: ['#18131a', '#241c27', '#eab308', '#c084fc'],
      vars: {
        '--bg': '#18131a',
        '--bg-gradient': 'radial-gradient(circle at top left, #34243b 0%, #18131a 65%)',
        '--surface': '#211a24',
        '--surface-2': '#2e2433',
        '--surface-3': '#3d3044',
        '--filter-bg': 'rgba(46, 36, 51, 0.68)',
        '--border': '#52415c',
        '--text': '#faf5ff',
        '--muted': '#cbbad6',
        '--accent': '#eab308',
        '--accent-dark': '#a16207',
        '--bass': '#c084fc',
        '--bass-dark': '#7e22ce',
        '--green': '#4ade80',
        '--green-dark': '#15803d'
      }
    }
  ];

  function hexToRgb(hex) {
    const clean = (hex || '#0b1120').replace('#', '');
    const full = clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean;
    const num = parseInt(full, 16);
    if (Number.isNaN(num)) return [11, 17, 32];
    return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
  }

  function rgbToHex(r, g, b) {
    const clamp = v => Math.max(0, Math.min(255, Math.round(v)));
    return '#' + [clamp(r), clamp(g), clamp(b)].map(v => v.toString(16).padStart(2, '0')).join('');
  }

  function shiftColor(hex, delta) {
    const [r, g, b] = hexToRgb(hex);
    return rgbToHex(r + delta, g + delta, b + delta);
  }

  function buildCustomVars(bgHex) {
    const [r, g, b] = hexToRgb(bgHex);
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    const isLight = lum > 0.62;

    if (isLight) {
      return {
        '--bg': bgHex,
        '--bg-gradient': `linear-gradient(180deg, ${shiftColor(bgHex, 10)} 0%, ${bgHex} 100%)`,
        '--surface': shiftColor(bgHex, -12),
        '--surface-2': shiftColor(bgHex, -24),
        '--surface-3': shiftColor(bgHex, -36),
        '--filter-bg': 'rgba(255, 255, 255, 0.55)',
        '--border': shiftColor(bgHex, -55),
        '--text': '#0f172a',
        '--muted': '#334155',
        '--accent': '#0284c7',
        '--accent-dark': '#0369a1',
        '--bass': '#d97706',
        '--bass-dark': '#b45309',
        '--green': '#16a34a',
        '--green-dark': '#15803d'
      };
    }

    return {
      '--bg': bgHex,
      '--bg-gradient': `radial-gradient(circle at top right, ${shiftColor(bgHex, 26)} 0%, ${bgHex} 65%)`,
      '--surface': shiftColor(bgHex, 12),
      '--surface-2': shiftColor(bgHex, 24),
      '--surface-3': shiftColor(bgHex, 38),
      '--filter-bg': `rgba(${Math.min(255, r + 24)}, ${Math.min(255, g + 24)}, ${Math.min(255, b + 24)}, 0.68)`,
      '--border': shiftColor(bgHex, 52),
      '--text': '#f8fafc',
      '--muted': '#cbd5e1',
      '--accent': '#38bdf8',
      '--accent-dark': '#0284c7',
      '--bass': '#f59e0b',
      '--bass-dark': '#d97706',
      '--green': '#22c55e',
      '--green-dark': '#16a34a'
    };
  }

  const ThemeManager = {
    currentId: 'midnight',
    customBg: '#1e3a5f',

    load() {
      try {
        const raw = localStorage.getItem(THEME_STORAGE_KEY);
        if (raw) {
          const saved = JSON.parse(raw);
          if (saved.currentId) this.currentId = saved.currentId;
          if (saved.customBg) this.customBg = saved.customBg;
        }
      } catch (e) {}
      this.apply(this.currentId, this.customBg, false);
    },

    save() {
      try {
        localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify({
          currentId: this.currentId,
          customBg: this.customBg
        }));
      } catch (e) {}
    },

    apply(id, customHex, shouldSave) {
      let vars;
      let label = 'Palette';
      if (id === 'custom') {
        this.currentId = 'custom';
        this.customBg = customHex || this.customBg || '#1e3a5f';
        vars = buildCustomVars(this.customBg);
        label = 'Custom';
      } else {
        const found = PALETTES.find(p => p.id === id) || PALETTES[0];
        this.currentId = found.id;
        vars = found.vars;
        label = found.tag;
      }

      const rootStyle = document.documentElement.style;
      Object.keys(vars).forEach(k => rootStyle.setProperty(k, vars[k]));

      const lbl = document.getElementById('settings-palette-label');
      if (lbl) lbl.textContent = label;

      if (shouldSave !== false) this.save();
      this.renderPicker();
    },

    renderPicker() {
      const grid = document.getElementById('palette-grid');
      if (!grid) return;
      grid.innerHTML = '';
      PALETTES.forEach(p => {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'palette-card' + (this.currentId === p.id ? ' active' : '');
        card.innerHTML = `
          <div class="palette-swatches">
            ${p.swatches.map(c => `<span class="palette-dot" style="background:${c}"></span>`).join('')}
          </div>
          <div class="palette-name">${p.name}</div>
          <div class="palette-tag">${p.tag}</div>
        `;
        card.addEventListener('click', () => this.apply(p.id, null, true));
        grid.appendChild(card);
      });

      const picker = document.getElementById('palette-custom-color');
      if (picker) picker.value = this.customBg;
    },

    initUI() {
      const colorInput = document.getElementById('palette-custom-color');
      const applyCustomBtn = document.getElementById('palette-custom-apply');
      const resetBtn = document.getElementById('palette-reset');

      if (colorInput && applyCustomBtn) {
        applyCustomBtn.addEventListener('click', () => {
          this.apply('custom', colorInput.value, true);
        });
        colorInput.addEventListener('input', () => {
          this.apply('custom', colorInput.value, true);
        });
      }
      if (resetBtn) {
        resetBtn.addEventListener('click', () => {
          this.apply('midnight', null, true);
        });
      }
      this.renderPicker();
    }
  };

  // Apply immediately if DOM is ready, or on DOMContentLoaded
  global.ThemeManager = ThemeManager;
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      ThemeManager.load();
      ThemeManager.initUI();
    });
  } else {
    ThemeManager.load();
    ThemeManager.initUI();
  }
})(window);
