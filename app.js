/**
 * Movie Night Android — Main Application Controller
 */
(function () {
  let state = MovieStorage.load();

  let activeTab = "pick";
  let pickCategory = "ALL";
  let pickPlatform = "ALL";
  let pickFilterMode = "all";
  let currentPickId = null;
  let isRolling = false;
  let pendingImportItems = [];
  let modalFilterValue = false;
  let deferredInstallPrompt = null;

  const el = {
    tabBtns: document.querySelectorAll(".tab-btn"),
    tabPanels: document.querySelectorAll(".tab-panel"),
    badgeUnwatched: document.getElementById("badge-unwatched"),
    badgeWatched: document.getElementById("badge-watched"),
    badgeShows: document.getElementById("badge-shows"),
    btnInstallPwa: document.getElementById("btn-install-pwa"),

    pickCatPills: document.getElementById("pick-category-pills"),
    pickPlatformFilter: document.getElementById("pick-platform-filter"),
    pickFilterPills: document.getElementById("pick-filter-pills"),
    poolCountText: document.getElementById("pool-count-text"),
    reelIdle: document.getElementById("reel-idle"),
    reelSpinning: document.getElementById("reel-spinning"),
    reelFlashTitle: document.getElementById("reel-flash-title"),
    reelFlashMeta: document.getElementById("reel-flash-meta"),
    reelResult: document.getElementById("reel-result"),
    resultTitle: document.getElementById("result-title"),
    resultCategory: document.getElementById("result-category"),
    resultPlatform: document.getElementById("result-platform"),
    resultFilterToggle: document.getElementById("result-filter-toggle"),
    reelEmpty: document.getElementById("reel-empty"),
    btnRoll: document.getElementById("btn-roll"),
    btnRollAgain: document.getElementById("btn-roll-again"),
    btnMarkWatched: document.getElementById("btn-mark-watched"),

    sampleBanner: document.getElementById("sample-banner"),
    btnClearSamples: document.getElementById("btn-clear-samples"),
    btnOpenAdd: document.getElementById("btn-open-add"),
    btnOpenImport: document.getElementById("btn-open-import"),
    btnOpenCategories: document.getElementById("btn-open-categories"),
    librarySearch: document.getElementById("library-search"),
    libraryCatFilter: document.getElementById("library-cat-filter"),
    libraryPlatformFilter: document.getElementById("library-platform-filter"),
    libraryReqFilter: document.getElementById("library-req-filter"),
    libraryList: document.getElementById("library-list"),
    libraryEmpty: document.getElementById("library-empty"),

    watchedProgressText: document.getElementById("watched-progress-text"),
    watchedProgressBar: document.getElementById("watched-progress-bar"),
    btnOpenReset: document.getElementById("btn-open-reset"),
    watchedSearch: document.getElementById("watched-search"),
    watchedCatFilter: document.getElementById("watched-cat-filter"),
    watchedPlatformFilter: document.getElementById("watched-platform-filter"),
    watchedList: document.getElementById("watched-list"),
    watchedEmpty: document.getElementById("watched-empty"),

    formQuickAddShow: document.getElementById("form-quick-add-show"),
    quickShowName: document.getElementById("quick-show-name"),
    quickShowPlatform: document.getElementById("quick-show-platform"),
    showsPlatformFilter: document.getElementById("shows-platform-filter"),
    showsSearch: document.getElementById("shows-search"),
    showsList: document.getElementById("shows-list"),
    showsEmpty: document.getElementById("shows-empty"),

    modalShow: document.getElementById("modal-show"),
    formEditShow: document.getElementById("form-edit-show"),
    showIdInput: document.getElementById("show-id-input"),
    showTitleInput: document.getElementById("show-title-input"),
    showPlatformInput: document.getElementById("show-platform-input"),
    showSeasonInput: document.getElementById("show-season-input"),
    showEpisodeInput: document.getElementById("show-episode-input"),
    btnDeleteShow: document.getElementById("btn-delete-show"),

    modalMovie: document.getElementById("modal-movie"),
    modalMovieTitle: document.getElementById("modal-movie-title"),
    formMovie: document.getElementById("form-movie"),
    movieIdInput: document.getElementById("movie-id-input"),
    movieTitleInput: document.getElementById("movie-title-input"),
    movieCategoryInput: document.getElementById("movie-category-input"),
    moviePlatformInput: document.getElementById("movie-platform-input"),
    movieFilterSegment: document.getElementById("movie-filter-segment"),

    modalImport: document.getElementById("modal-import"),
    importTabs: document.querySelectorAll(".import-tab"),
    importPanelFile: document.getElementById("import-panel-file"),
    importPanelPaste: document.getElementById("import-panel-paste"),
    importDefaultCat: document.getElementById("import-default-category"),
    importDefaultPlatform: document.getElementById("import-default-platform"),
    importDefaultFilter: document.getElementById("import-default-filter"),
    importDropzone: document.getElementById("import-dropzone"),
    btnChooseImportFile: document.getElementById("btn-choose-import-file"),
    importFileInput: document.getElementById("import-file-input"),
    importPasteInput: document.getElementById("import-paste-input"),
    btnParsePaste: document.getElementById("btn-parse-paste"),
    btnSampleCsv: document.getElementById("btn-sample-csv"),
    btnSampleTxt: document.getElementById("btn-sample-txt"),
    importPreviewSection: document.getElementById("import-preview-section"),
    importPreviewSummary: document.getElementById("import-preview-summary"),
    importDupNote: document.getElementById("import-dup-note"),
    importPreviewBody: document.getElementById("import-preview-body"),
    btnConfirmImport: document.getElementById("btn-confirm-import"),

    modalCategories: document.getElementById("modal-categories"),
    formAddCategory: document.getElementById("form-add-category"),
    newCategoryInput: document.getElementById("new-category-input"),
    categoriesManageList: document.getElementById("categories-manage-list"),
    manageTabs: document.querySelectorAll("[data-manage-mode]"),
    managePanelCategories: document.getElementById("manage-panel-categories"),
    managePanelPlatforms: document.getElementById("manage-panel-platforms"),
    formAddPlatform: document.getElementById("form-add-platform"),
    newPlatformInput: document.getElementById("new-platform-input"),
    platformsManageList: document.getElementById("platforms-manage-list"),

    modalReset: document.getElementById("modal-reset"),
    resetScopeSelect: document.getElementById("reset-scope-select"),
    btnConfirmReset: document.getElementById("btn-confirm-reset"),

    btnBackupOpen: document.getElementById("btn-backup-open"),
    modalBackup: document.getElementById("modal-backup"),
    btnExportJson: document.getElementById("btn-export-json"),
    btnChooseBackupFile: document.getElementById("btn-choose-backup-file"),
    inputRestoreJson: document.getElementById("input-restore-json"),

    toast: document.getElementById("toast")
  };

  // Register Android PWA Service Worker (relative path)
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch((err) => {
        console.warn("Service worker registration skipped:", err);
      });
    });
  }

  // Capture Android Chrome Install App prompt
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    el.btnInstallPwa.classList.remove("hidden");
  });

  el.btnInstallPwa.addEventListener("click", async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    el.btnInstallPwa.classList.add("hidden");
  });

  window.addEventListener("appinstalled", () => {
    el.btnInstallPwa.classList.add("hidden");
    showToast("Movie Night installed!");
  });

  let toastTimer = null;
  function showToast(message) {
    el.toast.textContent = message;
    el.toast.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.add("hidden"), 2800);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function saveAndRender() {
    MovieStorage.save(state);
    renderAll();
  }

  function getFilteredRollPool() {
    return state.movies.filter((m) => {
      if (m.watched) return false;
      const catLower = String(m.category || "").trim().toLowerCase();
      if (catLower === "show" || catLower === "shows") return false;
      if (pickCategory === "ALL") {
        // Extra is excluded from the default All Categories random roll
        if (catLower === "extra") return false;
      } else if (m.category !== pickCategory) {
        return false;
      }
      if (pickPlatform !== "ALL" && (m.platform || "") !== pickPlatform) return false;
      if (pickFilterMode === "requires-filter" && !m.requiresFilter) return false;
      if (pickFilterMode === "no-filter" && m.requiresFilter) return false;
      return true;
    });
  }

  function renderAll() {
    const unwatchedCount = state.movies.filter((m) => !m.watched).length;
    const watchedCount = state.movies.filter((m) => m.watched).length;
    const showsCount = (state.shows || []).length;
    el.badgeUnwatched.textContent = unwatchedCount;
    el.badgeWatched.textContent = watchedCount;
    el.badgeShows.textContent = showsCount;

    renderCategorySelects();
    renderPickSection();
    renderLibrarySection();
    renderWatchedSection();
    renderShowsSection();
  }

  function renderCategorySelects() {
    const filterSelects = [el.libraryCatFilter, el.watchedCatFilter];
    filterSelects.forEach((sel) => {
      const prev = sel.value || "ALL";
      sel.innerHTML = `<option value="ALL">All Categories</option>` +
        state.categories.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("");
      sel.value = state.categories.includes(prev) ? prev : "ALL";
    });

    const singleSelects = [el.movieCategoryInput, el.importDefaultCat];
    singleSelects.forEach((sel) => {
      const prev = sel.value;
      sel.innerHTML = state.categories.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("");
      if (state.categories.includes(prev)) sel.value = prev;
    });

    const platforms = state.platforms || MovieStorage.DEFAULT_PLATFORMS;
    const platFilterSelects = [el.pickPlatformFilter, el.libraryPlatformFilter, el.watchedPlatformFilter, el.showsPlatformFilter];
    platFilterSelects.forEach((sel) => {
      const prev = sel === el.pickPlatformFilter ? pickPlatform : (sel.value || "ALL");
      sel.innerHTML = `<option value="ALL">All Platforms</option>` +
        platforms.map((p) => `<option value="${escapeHtml(p)}">${escapeHtml(p)}</option>`).join("");
      sel.value = (prev === "ALL" || platforms.includes(prev)) ? prev : "ALL";
      if (sel === el.pickPlatformFilter) pickPlatform = sel.value;
    });

    const platSingleSelects = [
      { sel: el.moviePlatformInput, emptyLabel: "Platform: Not Set" },
      { sel: el.showPlatformInput, emptyLabel: "Platform: Not Set" },
      { sel: el.quickShowPlatform, emptyLabel: "Streaming Platform (optional)" },
      { sel: el.importDefaultPlatform, emptyLabel: "None / Not Set" }
    ];
    platSingleSelects.forEach(({ sel, emptyLabel }) => {
      const prev = sel.value || "";
      sel.innerHTML = `<option value="">${emptyLabel}</option>` +
        platforms.map((p) => `<option value="${escapeHtml(p)}">${escapeHtml(p)}</option>`).join("");
      sel.value = platforms.includes(prev) ? prev : "";
    });
  }

  function renderPickSection() {
    if (pickCategory !== "ALL" && !state.categories.includes(pickCategory)) {
      pickCategory = "ALL";
    }

    const pickableCategories = state.categories.filter((cat) => !MovieImporter.isShowCategory(cat));
    if (pickCategory !== "ALL" && !pickableCategories.includes(pickCategory)) {
      pickCategory = "ALL";
    }

    const pillsHtml = [
      `<button class="pill ${pickCategory === "ALL" ? "active" : ""}" data-cat="ALL" type="button">All Categories</button>`,
      ...pickableCategories.map(
        (cat) => `<button class="pill ${pickCategory === cat ? "active" : ""}" data-cat="${escapeHtml(cat)}" type="button">${escapeHtml(cat)}</button>`
      )
    ].join("");
    el.pickCatPills.innerHTML = pillsHtml;

    const pool = getFilteredRollPool();
    const hasUnwatchedExtra = state.movies.some((m) => !m.watched && String(m.category || "").trim().toLowerCase() === "extra");
    const extraNote = (pickCategory === "ALL" && hasUnwatchedExtra) ? " (excludes Extra)" : "";
    const label = pool.length === 1
      ? `1 unwatched movie ready to roll${extraNote}`
      : `${pool.length} unwatched movies ready to roll${extraNote}`;
    el.poolCountText.textContent = label;
    el.btnRoll.disabled = isRolling || pool.length === 0;

    if (!isRolling) {
      if (pool.length === 0) {
        currentPickId = null;
        showReelState("empty");
      } else if (currentPickId) {
        const picked = pool.find((m) => m.id === currentPickId);
        if (picked) {
          populateResultCard(picked);
          showReelState("result");
        } else {
          currentPickId = null;
          showReelState("idle");
        }
      } else {
        showReelState("idle");
      }
    }
  }

  function showReelState(mode) {
    el.reelIdle.classList.toggle("hidden", mode !== "idle");
    el.reelSpinning.classList.toggle("hidden", mode !== "spinning");
    el.reelResult.classList.toggle("hidden", mode !== "result");
    el.reelEmpty.classList.toggle("hidden", mode !== "empty");
  }

  function populateResultCard(movie) {
    el.resultTitle.textContent = movie.title;
    el.resultCategory.textContent = movie.category;
    if (movie.platform) {
      el.resultPlatform.textContent = `📡 ${movie.platform}`;
      el.resultPlatform.classList.remove("hidden");
    } else {
      el.resultPlatform.textContent = "";
      el.resultPlatform.classList.add("hidden");
    }
    if (movie.requiresFilter) {
      el.resultFilterToggle.className = "badge badge-filter-req badge-clickable";
      el.resultFilterToggle.textContent = "🛡️ Requires Filter";
    } else {
      el.resultFilterToggle.className = "badge badge-filter-none badge-clickable";
      el.resultFilterToggle.textContent = "✓ No Filter Needed";
    }
  }

  function startRoll() {
    if (isRolling) return;
    const pool = getFilteredRollPool();
    if (!pool.length) {
      showReelState("empty");
      return;
    }

    isRolling = true;
    el.btnRoll.disabled = true;
    showReelState("spinning");

    let candidates = pool;
    if (pool.length > 1 && currentPickId) {
      candidates = pool.filter((m) => m.id !== currentPickId);
    }
    const winner = candidates[Math.floor(Math.random() * candidates.length)];

    const totalSteps = pool.length === 1 ? 6 : 16;
    let step = 0;

    function nextTick() {
      const sample = pool[Math.floor(Math.random() * pool.length)];
      el.reelFlashTitle.textContent = sample.title;
      const platPart = sample.platform ? ` • 📡 ${sample.platform}` : "";
      el.reelFlashMeta.textContent = `${sample.category}${platPart} • ${sample.requiresFilter ? "🛡️ Requires Filter" : "✓ No Filter Needed"}`;
      step++;

      if (step < totalSteps) {
        const delay = 55 + Math.pow(step / totalSteps, 2.2) * 230;
        setTimeout(nextTick, delay);
      } else {
        isRolling = false;
        currentPickId = winner.id;
        populateResultCard(winner);
        showReelState("result");
        el.btnRoll.disabled = false;
      }
    }

    nextTick();
  }

  function renderLibrarySection() {
    const hasSamples = state.movies.some((m) => m.isSample);
    el.sampleBanner.classList.toggle("hidden", !hasSamples);

    const search = el.librarySearch.value.trim().toLowerCase();
    const cat = el.libraryCatFilter.value || "ALL";
    const req = el.libraryReqFilter.value || "all";
    const plat = el.libraryPlatformFilter.value || "ALL";

    const list = state.movies
      .filter((m) => !m.watched)
      .filter((m) => (cat === "ALL" ? true : m.category === cat))
      .filter((m) => (plat === "ALL" ? true : (m.platform || "") === plat))
      .filter((m) => (req === "all" ? true : req === "requires-filter" ? m.requiresFilter : !m.requiresFilter))
      .filter((m) => (!search ? true : m.title.toLowerCase().includes(search)))
      .sort((a, b) => a.title.localeCompare(b.title));

    el.libraryEmpty.classList.toggle("hidden", list.length > 0);
    el.libraryList.innerHTML = list.map((m) => renderMovieCard(m, false)).join("");
  }

  function renderWatchedSection() {
    const total = state.movies.length;
    const watchedAll = state.movies.filter((m) => m.watched);
    const pct = total ? Math.round((watchedAll.length / total) * 100) : 0;

    el.watchedProgressText.textContent = `${watchedAll.length} of ${total} movies watched (${pct}%)`;
    el.watchedProgressBar.style.width = `${pct}%`;
    el.btnOpenReset.disabled = watchedAll.length === 0;

    const search = el.watchedSearch.value.trim().toLowerCase();
    const cat = el.watchedCatFilter.value || "ALL";
    const plat = el.watchedPlatformFilter.value || "ALL";

    const list = watchedAll
      .filter((m) => (cat === "ALL" ? true : m.category === cat))
      .filter((m) => (plat === "ALL" ? true : (m.platform || "") === plat))
      .filter((m) => (!search ? true : m.title.toLowerCase().includes(search)))
      .sort((a, b) => (b.watchedAt || "").localeCompare(a.watchedAt || ""));

    el.watchedEmpty.classList.toggle("hidden", list.length > 0);
    el.watchedList.innerHTML = list.map((m) => renderMovieCard(m, true)).join("");
  }


  /* ================= SHOWS ================= */
  function renderShowsSection() {
    const shows = Array.isArray(state.shows) ? state.shows : [];
    const search = el.showsSearch.value.trim().toLowerCase();
    const plat = el.showsPlatformFilter.value || "ALL";

    const list = shows
      .filter((s) => (plat === "ALL" ? true : (s.platform || "") === plat))
      .filter((s) => (!search ? true : s.title.toLowerCase().includes(search)))
      .sort((a, b) => a.title.localeCompare(b.title));

    el.showsEmpty.classList.toggle("hidden", list.length > 0);
    el.showsList.innerHTML = list
      .map((show) => `
        <article class="show-row">
          <div class="show-info show-info-stack">
            <div class="show-title-line">
              <h3 class="show-title">${escapeHtml(show.title)}</h3>
              <button class="show-edit-btn" data-show-action="edit" data-id="${show.id}" type="button" aria-label="Edit ${escapeHtml(show.title)}" title="Edit or delete show">✏️</button>
            </div>
            ${show.platform ? `<div class="show-platform-wrap"><span class="badge badge-platform">📡 ${escapeHtml(show.platform)}</span></div>` : ""}
          </div>
          <div class="show-counters">
            <div class="stepper-group">
              <span class="stepper-label">Season</span>
              <div class="stepper">
                <button class="stepper-btn" data-show-action="season-dec" data-id="${show.id}" type="button" ${show.season <= 1 ? "disabled" : ""} aria-label="Previous season">−</button>
                <span class="stepper-val">${show.season}</span>
                <button class="stepper-btn stepper-btn-plus" data-show-action="season-inc" data-id="${show.id}" type="button" aria-label="Next season">+</button>
              </div>
            </div>
            <div class="stepper-group">
              <span class="stepper-label">Episode</span>
              <div class="stepper">
                <button class="stepper-btn" data-show-action="ep-dec" data-id="${show.id}" type="button" ${show.episode <= 1 ? "disabled" : ""} aria-label="Previous episode">−</button>
                <span class="stepper-val">${show.episode}</span>
                <button class="stepper-btn stepper-btn-plus" data-show-action="ep-inc" data-id="${show.id}" type="button" aria-label="Next episode">+</button>
              </div>
            </div>
          </div>
        </article>
      `)
      .join("");
  }

  function openEditShowModal(id) {
    const show = (state.shows || []).find((s) => s.id === id);
    if (!show) return;
    el.showIdInput.value = show.id;
    el.showTitleInput.value = show.title;
    el.showPlatformInput.value = show.platform || "";
    el.showSeasonInput.value = show.season;
    el.showEpisodeInput.value = show.episode;
    openModal(el.modalShow);
  }

  function renderMovieCard(movie, isWatchedView) {
    const filterBadge = movie.requiresFilter
      ? `<button class="badge badge-filter-req badge-clickable" data-action="toggle-filter" data-id="${movie.id}" type="button" title="Tap to toggle filter status">🛡️ Requires Filter</button>`
      : `<button class="badge badge-filter-none badge-clickable" data-action="toggle-filter" data-id="${movie.id}" type="button" title="Tap to toggle filter status">✓ No Filter Needed</button>`;

    const actions = isWatchedView
      ? `
        <button class="btn btn-secondary" data-action="unwatch" data-id="${movie.id}" type="button">↩ Put Back in Roll</button>
        <button class="btn btn-ghost" data-action="delete" data-id="${movie.id}" type="button">🗑️</button>
      `
      : `
        <button class="btn btn-success" data-action="watch" data-id="${movie.id}" type="button">✅ Watched</button>
        <button class="btn btn-secondary" data-action="edit" data-id="${movie.id}" type="button">✏️ Edit</button>
        <button class="btn btn-ghost" data-action="delete" data-id="${movie.id}" type="button">🗑️</button>
      `;

    return `
      <article class="movie-card">
        <div>
          <h3 class="movie-card-title">${escapeHtml(movie.title)}</h3>
          <div class="movie-card-badges">
            <span class="badge badge-category">${escapeHtml(movie.category)}</span>
            ${movie.platform ? `<span class="badge badge-platform">📡 ${escapeHtml(movie.platform)}</span>` : ""}
            ${filterBadge}
          </div>
        </div>
        <div class="movie-card-actions">${actions}</div>
      </article>
    `;
  }

  function openModal(modalEl) {
    modalEl.classList.remove("hidden");
  }

  function closeModal(modalEl) {
    modalEl.classList.add("hidden");
  }

  function setModalFilterSegment(val) {
    modalFilterValue = Boolean(val);
    el.movieFilterSegment.querySelectorAll(".seg-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.value === String(modalFilterValue));
    });
  }

  function openAddModal() {
    el.modalMovieTitle.textContent = "Add Movie";
    el.movieIdInput.value = "";
    el.movieTitleInput.value = "";
    el.movieCategoryInput.value = state.categories[0] || "Classic";
    el.moviePlatformInput.value = "";
    setModalFilterSegment(false);
    openModal(el.modalMovie);
    setTimeout(() => el.movieTitleInput.focus(), 50);
  }

  function openEditModal(id) {
    const movie = state.movies.find((m) => m.id === id);
    if (!movie) return;
    el.modalMovieTitle.textContent = "Edit Movie";
    el.movieIdInput.value = movie.id;
    el.movieTitleInput.value = movie.title;
    el.movieCategoryInput.value = movie.category;
    el.moviePlatformInput.value = movie.platform || "";
    setModalFilterSegment(movie.requiresFilter);
    openModal(el.modalMovie);
  }

  function renderCategoriesModalList() {
    el.categoriesManageList.innerHTML = state.categories
      .map((cat) => {
        const count = state.movies.filter((m) => m.category === cat).length;
        const canDelete = state.categories.length > 1;
        return `
          <li class="category-item">
            <div>
              <strong>${escapeHtml(cat)}</strong>
              <span class="muted"> (${count})</span>
            </div>
            ${canDelete ? `<button class="btn btn-ghost btn-sm" data-del-cat="${escapeHtml(cat)}" type="button">Remove</button>` : ""}
          </li>
        `;
      })
      .join("");
  }


  function renderPlatformsModalList() {
    const platforms = state.platforms || MovieStorage.DEFAULT_PLATFORMS;
    el.platformsManageList.innerHTML = platforms
      .map((plat) => {
        const mCount = state.movies.filter((m) => (m.platform || "") === plat).length;
        const sCount = (state.shows || []).filter((s) => (s.platform || "") === plat).length;
        const total = mCount + sCount;
        return `
          <li class="category-item">
            <div>
              <strong>${escapeHtml(plat)}</strong>
              <span class="muted"> (${total})</span>
            </div>
            <button class="btn btn-ghost btn-sm" data-del-plat="${escapeHtml(plat)}" type="button">Remove</button>
          </li>
        `;
      })
      .join("");
  }

  function renderResetModalOptions() {
    const watched = state.movies.filter((m) => m.watched);
    const options = [`<option value="ALL">All Categories (${watched.length} watched)</option>`];
    state.categories.forEach((cat) => {
      const count = watched.filter((m) => m.category === cat).length;
      if (count > 0) {
        options.push(`<option value="${escapeHtml(cat)}">${escapeHtml(cat)} only (${count} watched)</option>`);
      }
    });
    el.resetScopeSelect.innerHTML = options.join("");
  }

  function resetImportModal() {
    pendingImportItems = [];
    el.importFileInput.value = "";
    el.importPasteInput.value = "";
    el.importPreviewSection.classList.add("hidden");
    el.importPreviewBody.innerHTML = "";
    el.btnConfirmImport.disabled = true;
    el.btnConfirmImport.textContent = "Import 0 Movies";
  }

  function getExistingTitleSet() {
    return new Set(state.movies.map((m) => m.title.trim().toLowerCase()));
  }

  function getExistingShowTitleSet() {
    return new Set((state.shows || []).map((s) => s.title.trim().toLowerCase()));
  }

  function showImportPreview(candidates) {
    pendingImportItems = candidates;
    const newItems = candidates.filter((c) => !c.isDuplicate);
    const newMoviesCount = newItems.filter((c) => !c.isShow).length;
    const newShowsCount = newItems.filter((c) => c.isShow).length;
    const dupCount = candidates.length - newItems.length;

    el.importPreviewSection.classList.remove("hidden");
    const parts = [];
    if (newMoviesCount > 0) parts.push(`${newMoviesCount} movie${newMoviesCount === 1 ? "" : "s"}`);
    if (newShowsCount > 0) parts.push(`${newShowsCount} show${newShowsCount === 1 ? "" : "s"}`);
    el.importPreviewSummary.textContent = parts.length ? `${parts.join(" + ")} ready to import` : "0 new items to import";
    el.importDupNote.textContent = dupCount > 0 ? `${dupCount} duplicate${dupCount === 1 ? "" : "s"} will be skipped` : "";

    el.importPreviewBody.innerHTML = candidates
      .slice(0, 150)
      .map((item) => {
        const filterText = item.isShow ? '<span class="muted">—</span>' : (item.requiresFilter ? "🛡️ Filter" : "✓ None");
        let statusText = `<span style="color:#4ade80">New</span>`;
        if (item.isDuplicate) {
          statusText = `<span class="muted">Duplicate (skip)</span>`;
        } else if (item.isShow) {
          statusText = `<span style="color:#f5c542">→ Shows Tab</span>`;
        }
        return `
          <tr>
            <td>${escapeHtml(item.title)}</td>
            <td>${escapeHtml(item.category)}</td>
            <td>${item.platform ? escapeHtml(item.platform) : '<span class="muted">—</span>'}</td>
            <td>${filterText}</td>
            <td>${statusText}</td>
          </tr>
        `;
      })
      .join("");

    el.btnConfirmImport.disabled = newItems.length === 0;
    el.btnConfirmImport.textContent = newItems.length === 0
      ? "Import 0 Items"
      : `Import ${parts.join(" & ")}`;
  }

  // Tabs
  el.tabBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      activeTab = btn.dataset.tab;
      el.tabBtns.forEach((b) => {
        const isActive = b.dataset.tab === activeTab;
        b.classList.toggle("active", isActive);
        b.setAttribute("aria-selected", String(isActive));
      });
      el.tabPanels.forEach((p) => p.classList.toggle("active", p.id === `tab-${activeTab}`));
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });

  // Tonight's Pick controls
  el.pickCatPills.addEventListener("click", (e) => {
    const btn = e.target.closest(".pill");
    if (!btn) return;
    pickCategory = btn.dataset.cat;
    currentPickId = null;
    renderPickSection();
  });

  el.pickFilterPills.addEventListener("click", (e) => {
    const btn = e.target.closest(".pill");
    if (!btn) return;
    pickFilterMode = btn.dataset.filterMode;
    el.pickFilterPills.querySelectorAll(".pill").forEach((p) => p.classList.toggle("active", p === btn));
    currentPickId = null;
    renderPickSection();
  });

  el.pickPlatformFilter.addEventListener("change", () => {
    pickPlatform = el.pickPlatformFilter.value || "ALL";
    currentPickId = null;
    renderPickSection();
  });

  el.btnRoll.addEventListener("click", startRoll);
  el.btnRollAgain.addEventListener("click", startRoll);

  el.btnMarkWatched.addEventListener("click", () => {
    if (!currentPickId) return;
    const movie = state.movies.find((m) => m.id === currentPickId);
    if (!movie) return;
    movie.watched = true;
    movie.watchedAt = new Date().toISOString();
    currentPickId = null;
    saveAndRender();
    showToast(`Marked "${movie.title}" as watched!`);
  });

  el.resultFilterToggle.addEventListener("click", () => {
    if (!currentPickId) return;
    const movie = state.movies.find((m) => m.id === currentPickId);
    if (!movie) return;
    movie.requiresFilter = !movie.requiresFilter;
    saveAndRender();
    showToast(movie.requiresFilter ? "Marked as Requires Filter" : "Marked as No Filter Needed");
  });

  // Library actions
  el.btnClearSamples.addEventListener("click", () => {
    state.movies = state.movies.filter((m) => !m.isSample);
    currentPickId = null;
    saveAndRender();
    showToast("Sample movies cleared.");
  });

  el.btnOpenAdd.addEventListener("click", openAddModal);

  el.btnOpenImport.addEventListener("click", () => {
    resetImportModal();
    openModal(el.modalImport);
  });

  el.btnOpenCategories.addEventListener("click", () => {
    renderCategoriesModalList();
    renderPlatformsModalList();
    openModal(el.modalCategories);
  });

  [el.librarySearch, el.libraryCatFilter, el.libraryPlatformFilter, el.libraryReqFilter].forEach((ctrl) => {
    ctrl.addEventListener("input", renderLibrarySection);
    ctrl.addEventListener("change", renderLibrarySection);
  });

  [el.watchedSearch, el.watchedCatFilter, el.watchedPlatformFilter].forEach((ctrl) => {
    ctrl.addEventListener("input", renderWatchedSection);
    ctrl.addEventListener("change", renderWatchedSection);
  });

  function handleCardClick(e) {
    const btn = e.target.closest("[data-action]");
    if (!btn) return;
    const action = btn.dataset.action;
    const id = btn.dataset.id;
    const movie = state.movies.find((m) => m.id === id);
    if (!movie) return;

    if (action === "toggle-filter") {
      movie.requiresFilter = !movie.requiresFilter;
      saveAndRender();
      showToast(`${movie.title}: ${movie.requiresFilter ? "Requires Filter" : "No Filter Needed"}`);
    } else if (action === "watch") {
      movie.watched = true;
      movie.watchedAt = new Date().toISOString();
      if (currentPickId === id) currentPickId = null;
      saveAndRender();
      showToast(`Moved "${movie.title}" to Watched List.`);
    } else if (action === "unwatch") {
      movie.watched = false;
      movie.watchedAt = null;
      saveAndRender();
      showToast(`Returned "${movie.title}" to the roll.`);
    } else if (action === "edit") {
      openEditModal(id);
    } else if (action === "delete") {
      if (confirm(`Delete "${movie.title}" from your library?`)) {
        state.movies = state.movies.filter((m) => m.id !== id);
        if (currentPickId === id) currentPickId = null;
        saveAndRender();
        showToast(`Deleted "${movie.title}".`);
      }
    }
  }

  el.libraryList.addEventListener("click", handleCardClick);
  el.watchedList.addEventListener("click", handleCardClick);

  el.movieFilterSegment.addEventListener("click", (e) => {
    const btn = e.target.closest(".seg-btn");
    if (!btn) return;
    setModalFilterSegment(btn.dataset.value === "true");
  });

  el.formMovie.addEventListener("submit", (e) => {
    e.preventDefault();
    const title = el.movieTitleInput.value.trim();
    const category = el.movieCategoryInput.value;
    const platform = el.moviePlatformInput.value || "";
    if (!title) return;

    const editId = el.movieIdInput.value;

    // If user assigns category "Show", move/add it into the Shows tab instead of Movies
    if (MovieImporter.isShowCategory(category)) {
      if (!Array.isArray(state.shows)) state.shows = [];
      if (editId) {
        state.movies = state.movies.filter((m) => m.id !== editId);
        if (currentPickId === editId) currentPickId = null;
      }
      if (!state.shows.some((s) => s.title.toLowerCase() === title.toLowerCase())) {
        state.shows.push({
          id: MovieStorage.createId("sh"),
          title,
          platform,
          season: 1,
          episode: 1,
          updatedAt: new Date().toISOString()
        });
        showToast(`Moved "${title}" to Shows tab (S1 E1).`);
      } else {
        showToast(`"${title}" is already in your Shows tab.`);
      }
      closeModal(el.modalMovie);
      saveAndRender();
      return;
    }

    if (editId) {
      const movie = state.movies.find((m) => m.id === editId);
      if (movie) {
        movie.title = title;
        movie.category = category;
        movie.platform = platform;
        movie.requiresFilter = modalFilterValue;
        movie.isSample = false;
      }
      showToast(`Updated "${title}".`);
    } else {
      if (state.movies.some((m) => m.title.trim().toLowerCase() === title.toLowerCase())) {
        showToast(`"${title}" is already in your library.`);
        return;
      }
      state.movies.push({
        id: MovieStorage.createId("mv"),
        title,
        category,
        platform,
        requiresFilter: modalFilterValue,
        watched: false,
        watchedAt: null,
        isSample: false
      });
      showToast(`Added "${title}" to ${category}.`);
    }

    closeModal(el.modalMovie);
    saveAndRender();
  });

  // Import Modal events
  el.importTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      const mode = tab.dataset.importMode;
      el.importTabs.forEach((t) => t.classList.toggle("active", t === tab));
      el.importPanelFile.classList.toggle("hidden", mode !== "file");
      el.importPanelPaste.classList.toggle("hidden", mode !== "paste");
    });
  });

  el.btnChooseImportFile.addEventListener("click", (e) => {
    e.stopPropagation();
    el.importFileInput.value = "";
    el.importFileInput.click();
  });

  el.importDropzone.addEventListener("click", (e) => {
    if (e.target.closest("button")) return;
    el.importFileInput.value = "";
    el.importFileInput.click();
  });

  el.btnChooseBackupFile.addEventListener("click", () => {
    el.inputRestoreJson.value = "";
    el.inputRestoreJson.click();
  });

  el.importFileInput.addEventListener("change", async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const defCat = el.importDefaultCat.value || state.categories[0] || "Classic";
      const defFilter = el.importDefaultFilter.value === "true";
      const defPlatform = el.importDefaultPlatform.value || "";
      const candidates = await MovieImporter.parseFile(file, defCat, defFilter, defPlatform, getExistingTitleSet(), getExistingShowTitleSet());
      showImportPreview(candidates);
    } catch (err) {
      alert(err.message || "Could not read that file.");
    }
  });

  el.btnParsePaste.addEventListener("click", () => {
    const text = el.importPasteInput.value;
    if (!text.trim()) {
      showToast("Paste at least one movie title first.");
      return;
    }
    const defCat = el.importDefaultCat.value || state.categories[0] || "Classic";
    const defFilter = el.importDefaultFilter.value === "true";
    const defPlatform = el.importDefaultPlatform.value || "";
    const candidates = MovieImporter.parseTextOrCsv(text, defCat, defFilter, defPlatform, getExistingTitleSet(), getExistingShowTitleSet());
    showImportPreview(candidates);
  });

  el.btnSampleCsv.addEventListener("click", MovieImporter.downloadSampleCsv);
  el.btnSampleTxt.addEventListener("click", MovieImporter.downloadSampleTxt);

  el.btnConfirmImport.addEventListener("click", () => {
    const toAdd = pendingImportItems.filter((c) => !c.isDuplicate);
    if (!toAdd.length) return;

    if (!Array.isArray(state.platforms)) state.platforms = [...MovieStorage.DEFAULT_PLATFORMS];
    if (!Array.isArray(state.shows)) state.shows = [];

    let addedMovies = 0;
    let addedShows = 0;

    toAdd.forEach((item) => {
      if (item.platform && !state.platforms.includes(item.platform)) {
        state.platforms.push(item.platform);
      }
      if (item.isShow) {
        state.shows.push({
          id: MovieStorage.createId("sh"),
          title: item.title,
          platform: item.platform || "",
          season: 1,
          episode: 1,
          updatedAt: new Date().toISOString()
        });
        addedShows++;
      } else {
        if (!state.categories.includes(item.category)) {
          state.categories.push(item.category);
        }
        state.movies.push({
          id: MovieStorage.createId("mv"),
          title: item.title,
          category: item.category,
          platform: item.platform || "",
          requiresFilter: item.requiresFilter,
          watched: false,
          watchedAt: null,
          isSample: false
        });
        addedMovies++;
      }
    });

    closeModal(el.modalImport);
    saveAndRender();
    const msgParts = [];
    if (addedMovies > 0) msgParts.push(`${addedMovies} movie${addedMovies === 1 ? "" : "s"}`);
    if (addedShows > 0) msgParts.push(`${addedShows} show${addedShows === 1 ? "" : "s"}`);
    showToast(`Imported ${msgParts.join(" & ")}!`);
  });

  // Categories Modal events
  el.formAddCategory.addEventListener("submit", (e) => {
    e.preventDefault();
    const name = el.newCategoryInput.value.trim();
    if (!name) return;
    if (state.categories.some((c) => c.toLowerCase() === name.toLowerCase())) {
      showToast("That category already exists.");
      return;
    }
    state.categories.push(name);
    el.newCategoryInput.value = "";
    saveAndRender();
    renderCategoriesModalList();
    showToast(`Added category "${name}".`);
  });

  el.categoriesManageList.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-del-cat]");
    if (!btn) return;
    const cat = btn.dataset.delCat;
    const fallback = state.categories.find((c) => c !== cat);
    if (!fallback) return;

    const count = state.movies.filter((m) => m.category === cat).length;
    const msg = count > 0
      ? `Remove "${cat}"? Its ${count} movie(s) will be moved to "${fallback}".`
      : `Remove category "${cat}"?`;
    if (!confirm(msg)) return;

    state.movies.forEach((m) => {
      if (m.category === cat) m.category = fallback;
    });
    state.categories = state.categories.filter((c) => c !== cat);
    saveAndRender();
    renderCategoriesModalList();
    showToast(`Removed "${cat}".`);
  });

  // Reset Watched Modal
  el.btnOpenReset.addEventListener("click", () => {
    renderResetModalOptions();
    openModal(el.modalReset);
  });

  el.btnConfirmReset.addEventListener("click", () => {
    const scope = el.resetScopeSelect.value;
    let count = 0;
    state.movies.forEach((m) => {
      if (m.watched && (scope === "ALL" || m.category === scope)) {
        m.watched = false;
        m.watchedAt = null;
        count++;
      }
    });
    closeModal(el.modalReset);
    saveAndRender();
    showToast(`Reset ${count} movie${count === 1 ? "" : "s"} back to unwatched!`);
  });

  // Backup & Restore Modal
  el.btnBackupOpen.addEventListener("click", () => openModal(el.modalBackup));
  el.btnExportJson.addEventListener("click", () => {
    MovieStorage.exportJson(state);
    showToast("Backup downloaded.");
  });

  el.inputRestoreJson.addEventListener("change", async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const restored = MovieStorage.parseJsonBackup(text);
      const showNote = restored.shows && restored.shows.length ? ` and ${restored.shows.length} shows` : "";
      if (confirm(`Restore ${restored.movies.length} movies${showNote} from backup? This replaces your current list.`)) {
        state = restored;
        currentPickId = null;
        closeModal(el.modalBackup);
        saveAndRender();
        showToast("Backup restored!");
      }
    } catch (err) {
      alert(err.message || "Invalid JSON backup file.");
    } finally {
      el.inputRestoreJson.value = "";
    }
  });

  // Modal close buttons & backdrop clicks
  document.querySelectorAll(".modal-close").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = document.getElementById(btn.dataset.close);
      if (target) closeModal(target);
    });
  });

  document.querySelectorAll(".modal-backdrop").forEach((backdrop) => {
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) closeModal(backdrop);
    });
  });


  // Shows Tab events
  el.formQuickAddShow.addEventListener("submit", (e) => {
    e.preventDefault();
    const title = el.quickShowName.value.trim();
    if (!title) return;
    if (!Array.isArray(state.shows)) state.shows = [];
    if (state.shows.some((s) => s.title.toLowerCase() === title.toLowerCase())) {
      showToast(`"${title}" is already in your shows list.`);
      return;
    }
    const platform = el.quickShowPlatform.value || "";
    state.shows.push({
      id: MovieStorage.createId("sh"),
      title,
      platform,
      season: 1,
      episode: 1,
      updatedAt: new Date().toISOString()
    });
    el.quickShowName.value = "";
    saveAndRender();
    showToast(`Added "${title}" (S1 E1).`);
  });

  el.showsSearch.addEventListener("input", renderShowsSection);
  el.showsPlatformFilter.addEventListener("change", renderShowsSection);

  el.showsList.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-show-action]");
    if (!btn) return;
    const action = btn.dataset.showAction;
    const id = btn.dataset.id;
    const show = (state.shows || []).find((s) => s.id === id);
    if (!show) return;

    if (action === "season-inc") {
      show.season += 1;
      show.episode = 1;
      show.updatedAt = new Date().toISOString();
      saveAndRender();
      showToast(`${show.title}: Season ${show.season}, Episode 1`);
    } else if (action === "season-dec") {
      if (show.season > 1) {
        show.season -= 1;
        show.updatedAt = new Date().toISOString();
        saveAndRender();
      }
    } else if (action === "ep-inc") {
      show.episode += 1;
      show.updatedAt = new Date().toISOString();
      saveAndRender();
    } else if (action === "ep-dec") {
      if (show.episode > 1) {
        show.episode -= 1;
        show.updatedAt = new Date().toISOString();
        saveAndRender();
      }
    } else if (action === "edit") {
      openEditShowModal(id);
    }
  });

  el.formEditShow.addEventListener("submit", (e) => {
    e.preventDefault();
    const id = el.showIdInput.value;
    const show = (state.shows || []).find((s) => s.id === id);
    if (!show) return;
    const title = el.showTitleInput.value.trim();
    const season = Math.max(1, parseInt(el.showSeasonInput.value, 10) || 1);
    const episode = Math.max(1, parseInt(el.showEpisodeInput.value, 10) || 1);
    if (!title) return;

    show.title = title;
    show.platform = el.showPlatformInput.value || "";
    show.season = season;
    show.episode = episode;
    show.updatedAt = new Date().toISOString();
    closeModal(el.modalShow);
    saveAndRender();
    showToast(`Updated "${title}" (S${season} E${episode}).`);
  });

  el.btnDeleteShow.addEventListener("click", () => {
    const id = el.showIdInput.value;
    const show = (state.shows || []).find((s) => s.id === id);
    if (!show) return;
    if (confirm(`Delete "${show.title}" from your shows?`)) {
      state.shows = state.shows.filter((s) => s.id !== id);
      closeModal(el.modalShow);
      saveAndRender();
      showToast(`Deleted "${show.title}".`);
    }
  });


  // Manage Categories & Platforms tab toggle
  el.manageTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      const mode = tab.dataset.manageMode;
      el.manageTabs.forEach((t) => t.classList.toggle("active", t === tab));
      el.managePanelCategories.classList.toggle("hidden", mode !== "categories");
      el.managePanelPlatforms.classList.toggle("hidden", mode !== "platforms");
    });
  });

  el.formAddPlatform.addEventListener("submit", (e) => {
    e.preventDefault();
    const name = el.newPlatformInput.value.trim();
    if (!name) return;
    if (!Array.isArray(state.platforms)) state.platforms = [...MovieStorage.DEFAULT_PLATFORMS];
    if (state.platforms.some((p) => p.toLowerCase() === name.toLowerCase())) {
      showToast("That platform already exists.");
      return;
    }
    state.platforms.push(name);
    el.newPlatformInput.value = "";
    saveAndRender();
    renderPlatformsModalList();
    showToast(`Added platform "${name}".`);
  });

  el.platformsManageList.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-del-plat]");
    if (!btn) return;
    const plat = btn.dataset.delPlat;
    const mCount = state.movies.filter((m) => (m.platform || "") === plat).length;
    const sCount = (state.shows || []).filter((s) => (s.platform || "") === plat).length;
    const total = mCount + sCount;
    const msg = total > 0
      ? `Remove "${plat}"? Its ${total} item(s) will have their platform cleared.`
      : `Remove platform "${plat}"?`;
    if (!confirm(msg)) return;

    state.movies.forEach((m) => { if (m.platform === plat) m.platform = ""; });
    (state.shows || []).forEach((s) => { if (s.platform === plat) s.platform = ""; });
    state.platforms = state.platforms.filter((p) => p !== plat);
    if (pickPlatform === plat) pickPlatform = "ALL";
    saveAndRender();
    renderPlatformsModalList();
    showToast(`Removed "${plat}".`);
  });

  renderAll();
})();
