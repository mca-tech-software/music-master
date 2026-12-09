/**
 * Movie Night Android — Storage & State Layer (Movies + Shows + Platforms)
 */
window.MovieStorage = (function () {
  const STORAGE_KEY = "movie_night_android_v1";
  const EXTRA_SHOW_MIGRATION_KEY = "movie_night_android_extra_show_cats_v1";
  const DEFAULT_CATEGORIES = ["Action", "Christmas Movies", "Classic", "Comedy", "Drama", "Extra", "Show"];
  const DEFAULT_PLATFORMS = ["Prime Video", "Fandango", "Hallmark+", "Apple TV", "Paramount+", "YouTube"];

  function createId(prefix) {
    return (prefix || "mv") + "_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
  }

  function getStarterMovies() {
    return [
      { id: createId("mv"), title: "Rear Window", category: "Classic", platform: "", requiresFilter: false, watched: false, watchedAt: null, isSample: true },
      { id: createId("mv"), title: "Casablanca", category: "Classic", platform: "", requiresFilter: false, watched: false, watchedAt: null, isSample: true },
      { id: createId("mv"), title: "The Princess Bride", category: "Comedy", platform: "", requiresFilter: false, watched: false, watchedAt: null, isSample: true },
      { id: createId("mv"), title: "Arsenic and Old Lace", category: "Comedy", platform: "", requiresFilter: false, watched: false, watchedAt: null, isSample: true },
      { id: createId("mv"), title: "Mission: Impossible - Dead Reckoning", category: "Action", platform: "Prime Video", requiresFilter: true, watched: false, watchedAt: null, isSample: true },
      { id: createId("mv"), title: "Top Gun: Maverick", category: "Action", platform: "Paramount+", requiresFilter: true, watched: false, watchedAt: null, isSample: true },
      { id: createId("mv"), title: "12 Angry Men", category: "Drama", platform: "", requiresFilter: false, watched: false, watchedAt: null, isSample: true },
      { id: createId("mv"), title: "Hidden Figures", category: "Drama", platform: "", requiresFilter: false, watched: false, watchedAt: null, isSample: true },
      { id: createId("mv"), title: "It's a Wonderful Life", category: "Christmas Movies", platform: "Prime Video", requiresFilter: false, watched: false, watchedAt: null, isSample: true },
      { id: createId("mv"), title: "White Christmas", category: "Christmas Movies", platform: "", requiresFilter: false, watched: false, watchedAt: null, isSample: true }
    ];
  }

  function normalizePositiveInt(val, fallback) {
    const n = parseInt(val, 10);
    return Number.isFinite(n) && n >= 1 ? n : fallback;
  }

  function normalizeState(raw) {
    const categories = Array.isArray(raw && raw.categories) && raw.categories.length
      ? Array.from(new Set(raw.categories.map((c) => String(c).trim()).filter(Boolean)))
      : [...DEFAULT_CATEGORIES];

    const platforms = Array.isArray(raw && raw.platforms) && raw.platforms.length
      ? Array.from(new Set(raw.platforms.map((p) => String(p).trim()).filter(Boolean)))
      : [...DEFAULT_PLATFORMS];

    const movies = Array.isArray(raw && raw.movies)
      ? raw.movies
          .filter((m) => m && m.title)
          .map((m) => {
            const cat = String(m.category || categories[0] || "Classic").trim();
            if (!categories.includes(cat)) categories.push(cat);
            const platform = String(m.platform || "").trim();
            if (platform && !platforms.includes(platform)) platforms.push(platform);
            return {
              id: m.id || createId("mv"),
              title: String(m.title).trim(),
              category: cat,
              platform,
              requiresFilter: Boolean(m.requiresFilter),
              watched: Boolean(m.watched),
              watchedAt: m.watched ? (m.watchedAt || new Date().toISOString()) : null,
              isSample: Boolean(m.isSample)
            };
          })
      : getStarterMovies();

    const shows = Array.isArray(raw && raw.shows)
      ? raw.shows
          .filter((s) => s && s.title)
          .map((s) => {
            const platform = String(s.platform || "").trim();
            if (platform && !platforms.includes(platform)) platforms.push(platform);
            return {
              id: s.id || createId("sh"),
              title: String(s.title).trim(),
              platform,
              season: normalizePositiveInt(s.season, 1),
              episode: normalizePositiveInt(s.episode, 1),
              updatedAt: s.updatedAt || new Date().toISOString()
            };
          })
      : [];

    return { categories, platforms, movies, shows };
  }

  function load() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (!saved) {
        const fresh = {
          categories: [...DEFAULT_CATEGORIES],
          platforms: [...DEFAULT_PLATFORMS],
          movies: getStarterMovies(),
          shows: []
        };
        try { localStorage.setItem(EXTRA_SHOW_MIGRATION_KEY, "1"); } catch (_) {}
        save(fresh);
        return fresh;
      }
      const state = normalizeState(JSON.parse(saved));
      // One-time migration to ensure "Extra" and "Show" categories exist for existing users
      if (!localStorage.getItem(EXTRA_SHOW_MIGRATION_KEY)) {
        let changed = false;
        ["Extra", "Show"].forEach((newCat) => {
          if (!state.categories.some((c) => c.toLowerCase() === newCat.toLowerCase())) {
            state.categories.push(newCat);
            changed = true;
          }
        });
        if (changed) save(state);
        try { localStorage.setItem(EXTRA_SHOW_MIGRATION_KEY, "1"); } catch (_) {}
      }
      return state;
    } catch (err) {
      console.error("Failed to load Movie Night Android data:", err);
      return {
        categories: [...DEFAULT_CATEGORIES],
        platforms: [...DEFAULT_PLATFORMS],
        movies: getStarterMovies(),
        shows: []
      };
    }
  }

  function save(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      console.error("Failed to save Movie Night Android data:", err);
    }
  }

  function exportJson(state) {
    const payload = {
      app: "Movie Night",
      platform: "Android",
      version: 6,
      exportedAt: new Date().toISOString(),
      categories: state.categories,
      platforms: state.platforms || [...DEFAULT_PLATFORMS],
      movies: state.movies,
      shows: state.shows || []
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const dateStamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `movie-night-backup-${dateStamp}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function parseJsonBackup(text) {
    const parsed = JSON.parse(text);
    if (!parsed || !Array.isArray(parsed.movies)) {
      throw new Error("Invalid backup file: missing movies list.");
    }
    return normalizeState(parsed);
  }

  return {
    DEFAULT_CATEGORIES,
    DEFAULT_PLATFORMS,
    createId,
    load,
    save,
    exportJson,
    parseJsonBackup
  };
})();
