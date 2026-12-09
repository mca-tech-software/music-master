/**
 * Movie Night Android — Multi-Format Importer (.txt, .csv, .xlsx, .xls, and Paste)
 * Skips duplicates cleanly and routes "Show" rows to the Shows tab.
 */
window.MovieImporter = (function () {
  function parseFilterValue(raw, fallback) {
    if (raw === undefined || raw === null) return fallback;
    const val = String(raw).trim().toLowerCase();
    if (!val) return fallback;
    if (["yes", "y", "true", "1", "filter", "requires filter", "required", "needs filter", "clearplay", "vidangel"].includes(val)) {
      return true;
    }
    if (["no", "n", "false", "0", "none", "no filter", "no filter needed", "clean", "not needed"].includes(val)) {
      return false;
    }
    return fallback;
  }

  function isShowCategory(cat) {
    const c = String(cat || "").trim().toLowerCase();
    return c === "show" || c === "shows" || c === "tv show" || c === "tv shows";
  }

  function splitCsvLine(line) {
    const result = [];
    let current = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === "," && !inQuotes) {
        result.push(current.trim());
        current = "";
      } else {
        current += ch;
      }
    }
    result.push(current.trim());
    return result;
  }

  function detectColumns(firstRow) {
    const lower = firstRow.map((c) => String(c || "").trim().toLowerCase());
    const titleIdx = lower.findIndex((h) => ["title", "movie", "movie title", "name", "film", "show"].includes(h));
    const catIdx = lower.findIndex((h) => ["category", "genre", "type", "folder"].includes(h));
    const filterIdx = lower.findIndex((h) =>
      ["requires filter", "filter", "needs filter", "filter required", "content filter", "filter status"].includes(h)
    );
    const platformIdx = lower.findIndex((h) =>
      ["platform", "streaming platform", "streaming", "service", "where to watch", "app", "provider"].includes(h)
    );
    const hasHeader = titleIdx !== -1 || catIdx !== -1 || filterIdx !== -1 || platformIdx !== -1;
    return {
      hasHeader,
      titleIdx: titleIdx !== -1 ? titleIdx : 0,
      catIdx: catIdx !== -1 ? catIdx : 1,
      filterIdx: filterIdx !== -1 ? filterIdx : 2,
      platformIdx: platformIdx !== -1 ? platformIdx : 3
    };
  }

  function rowsToCandidates(rows, defaultCategory, defaultFilter, defaultPlatform, existingMovieTitlesSet, existingShowTitlesSet) {
    const cleaned = rows
      .map((r) => (Array.isArray(r) ? r : [r]).map((cell) => String(cell == null ? "" : cell).trim()))
      .filter((r) => r.some((cell) => cell.length > 0));

    if (!cleaned.length) return [];

    const colMap = detectColumns(cleaned[0]);
    const startIdx = colMap.hasHeader ? 1 : 0;
    const seenMoviesInBatch = new Set();
    const seenShowsInBatch = new Set();
    const results = [];

    for (let i = startIdx; i < cleaned.length; i++) {
      const row = cleaned[i];
      const title = (row[colMap.titleIdx] || "").trim();
      if (!title) continue;

      const rawCat = (row[colMap.catIdx] || "").trim();
      const category = rawCat ? rawCat : defaultCategory;
      const isShow = isShowCategory(category);
      const requiresFilter = parseFilterValue(row[colMap.filterIdx], defaultFilter);
      const rawPlatform = (row[colMap.platformIdx] || "").trim();
      const platform = rawPlatform ? rawPlatform : (defaultPlatform || "");

      const norm = title.toLowerCase();
      let isDuplicate = false;
      if (isShow) {
        isDuplicate = (existingShowTitlesSet && existingShowTitlesSet.has(norm)) || seenShowsInBatch.has(norm);
        seenShowsInBatch.add(norm);
      } else {
        isDuplicate = (existingMovieTitlesSet && existingMovieTitlesSet.has(norm)) || seenMoviesInBatch.has(norm);
        seenMoviesInBatch.add(norm);
      }

      results.push({
        title,
        category: isShow ? "Show" : category,
        isShow,
        requiresFilter,
        platform,
        isDuplicate
      });
    }

    return results;
  }

  function parseTextOrCsv(text, defaultCategory, defaultFilter, defaultPlatform, existingMovieTitlesSet, existingShowTitlesSet) {
    const lines = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n").filter((l) => l.trim().length > 0);
    const rows = lines.map((line) => {
      if (line.includes("\t")) {
        return line.split("\t").map((c) => c.trim());
      }
      if (line.includes(",")) {
        return splitCsvLine(line);
      }
      return [line.trim()];
    });
    return rowsToCandidates(rows, defaultCategory, defaultFilter, defaultPlatform, existingMovieTitlesSet, existingShowTitlesSet);
  }

  async function parseFile(file, defaultCategory, defaultFilter, defaultPlatform, existingMovieTitlesSet, existingShowTitlesSet) {
    const name = (file.name || "").toLowerCase();
    if (name.endsWith(".xlsx") || name.endsWith(".xls")) {
      if (typeof XLSX === "undefined") {
        throw new Error("Spreadsheet reader is still loading. Please check your internet connection or use CSV/TXT.");
      }
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: "array" });
      const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(firstSheet, { header: 1, defval: "" });
      return rowsToCandidates(rows, defaultCategory, defaultFilter, defaultPlatform, existingMovieTitlesSet, existingShowTitlesSet);
    }

    const text = await file.text();
    return parseTextOrCsv(text, defaultCategory, defaultFilter, defaultPlatform, existingMovieTitlesSet, existingShowTitlesSet);
  }

  function downloadSampleCsv() {
    const csv = [
      "Title,Category,Requires Filter,Platform",
      "The Sound of Music,Classic,No,Prime Video",
      "The Bourne Identity,Action,Yes,Fandango",
      "Father of the Bride,Comedy,No,Apple TV",
      "White Christmas,Christmas Movies,No,Hallmark+",
      "Sue Thomas: F.B.Eye,Show,No,Prime Video"
    ].join("\n");
    triggerDownload(csv, "movie-night-sample.csv", "text/csv;charset=utf-8");
  }

  function downloadSampleTxt() {
    const txt = [
      "It's a Wonderful Life",
      "Roman Holiday",
      "Singin' in the Rain",
      "The Court Jester"
    ].join("\n");
    triggerDownload(txt, "movie-night-sample.txt", "text/plain;charset=utf-8");
  }

  function triggerDownload(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return {
    isShowCategory,
    parseTextOrCsv,
    parseFile,
    downloadSampleCsv,
    downloadSampleTxt
  };
})();
