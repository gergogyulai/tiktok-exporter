// ==UserScript==
// @name         TikTok Video List Exporter
// @namespace    https://github.com/gabireze/tiktok-all-liked-videos-remover
// @version      1.0.0
// @description  Export a list of your liked, favorited, or reposted TikTok videos as JSON or CSV
// @author       Based on TikTok All Liked Videos Remover by gabireze
// @match        https://www.tiktok.com/*
// @grant        none
// @run-at       document-end
// ==/UserScript==

(function () {
  "use strict";

  // ─── Constants ────────────────────────────────────────────────────────────────

  const PANEL_ID = "tiktok-export-panel";
  const PAGE_SIZE = 30;
  const BETWEEN_PAGE_DELAY_MS = 1500;

  // ─── Helpers ──────────────────────────────────────────────────────────────────

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function getTikTokContext() {
    try {
      const w = window.__$UNIVERSAL_DATA$__;
      if (!w || !w.__DEFAULT_SCOPE__) return null;
      const ctx = w.__DEFAULT_SCOPE__["webapp.app-context"];
      if (!ctx || !ctx.user) return null;
      return {
        secUid: ctx.user.secUid || null,
        csrfToken: ctx.csrfToken || null,
        userAgent: ctx.userAgent || navigator.userAgent || "",
        odinId: ctx.odinId || "",
      };
    } catch (e) {
      return null;
    }
  }

  function getCookie(name) {
    try {
      const parts = ("; " + document.cookie).split("; " + name + "=");
      if (parts.length === 2) return parts[1].split(";")[0].trim();
    } catch (_) {}
    return "";
  }

  // ─── API fetchers ─────────────────────────────────────────────────────────────

  /**
   * Builds shared query params used by all three endpoints.
   */
  function buildBaseParams(cursor, secUid) {
    return new URLSearchParams({
      aid: "1988",
      count: String(PAGE_SIZE),
      coverFormat: "2",
      cursor: String(cursor),
      secUid: secUid,
    });
  }

  /**
   * Generic paged-item fetcher.
   * @param {string} endpoint  – e.g. "/api/favorite/item_list/"
   * @param {URLSearchParams} params
   * @returns {{ hasMore: boolean, nextCursor: string|null, items: object[] }|null}
   */
  async function fetchItemPage(endpoint, params) {
    const url = `https://www.tiktok.com${endpoint}?${params.toString()}`;
    const res = await fetch(url, {
      method: "GET",
      credentials: "same-origin",
      headers: { accept: "*/*" },
    });

    const raw = await res.text();
    let json;
    try {
      json = JSON.parse(raw);
    } catch (e) {
      throw new Error(`Non-JSON response from ${endpoint}: ${raw.slice(0, 120)}`);
    }

    if (json.status_code !== 0) {
      throw new Error(`API error (${endpoint}): status_code=${json.status_code} msg=${json.status_msg || ""}`);
    }

    const itemList = json.itemList || json.item_list || [];
    const items = itemList.map((e) => ({
      id: e.id,
      author: `@${e.author?.uniqueId ?? ""}`,
      authorId: e.author?.id ?? "",
      desc: e.desc || "",
      createTime: e.createTime || null,
      url: `https://www.tiktok.com/@${e.author?.uniqueId ?? ""}/video/${e.id}`,
      stats: {
        plays: e.stats?.playCount ?? null,
        likes: e.stats?.diggCount ?? null,
        comments: e.stats?.commentCount ?? null,
        shares: e.stats?.shareCount ?? null,
      },
    }));

    return {
      hasMore: !!json.hasMore,
      nextCursor: json.cursor != null ? String(json.cursor) : null,
      items,
    };
  }

  /** Fetch one page of **liked** videos (heart reaction). */
  async function fetchLikedPage(cursor, secUid) {
    const params = buildBaseParams(cursor, secUid);
    params.set("needPinnedItemIds", "true");
    params.set("post_item_list_request_type", "0");
    return fetchItemPage("/api/favorite/item_list/", params);
  }

  /** Fetch one page of **favorited / collected** videos (bookmark icon). */
  async function fetchFavoritedPage(cursor, secUid) {
    const params = buildBaseParams(cursor, secUid);
    return fetchItemPage("/api/user/collect/item_list/", params);
  }

  /** Fetch one page of **reposted** videos. */
  async function fetchRepostedPage(cursor, secUid) {
    const params = buildBaseParams(cursor, secUid);
    return fetchItemPage("/api/repost/item_list/", params);
  }

  const FETCHERS = {
    liked: fetchLikedPage,
    favorited: fetchFavoritedPage,
    reposted: fetchRepostedPage,
  };

  // ─── Export helpers ───────────────────────────────────────────────────────────

  function buildCSV(items) {
    const headers = ["id", "author", "authorId", "desc", "createTime", "url", "plays", "likes", "comments", "shares"];
    const escape = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const rows = items.map((i) => [
      i.id, i.author, i.authorId,
      (i.desc || "").replace(/\s+/g, " "),
      i.createTime ? new Date(i.createTime * 1000).toISOString() : "",
      i.url,
      i.stats.plays, i.stats.likes, i.stats.comments, i.stats.shares,
    ].map(escape).join(","));
    return headers.join(",") + "\n" + rows.join("\n");
  }

  function downloadFile(content, filename, mime) {
    const blob = new Blob([content], { type: mime });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  function doExport(items, listType, format) {
    const ts = new Date().toISOString().slice(0, 10);
    if (format === "csv") {
      downloadFile(buildCSV(items), `tiktok-${listType}-${ts}.csv`, "text/csv;charset=utf-8");
    } else {
      downloadFile(JSON.stringify(items, null, 2), `tiktok-${listType}-${ts}.json`, "application/json;charset=utf-8");
    }
  }

  // ─── UI ───────────────────────────────────────────────────────────────────────

  function injectStyles() {
    if (document.getElementById("tep-styles")) return;
    const style = document.createElement("style");
    style.id = "tep-styles";
    style.textContent = `
      @keyframes tep-slideIn {
        from { opacity: 0; transform: translateX(24px); }
        to   { opacity: 1; transform: translateX(0); }
      }
      #${PANEL_ID} {
        position: fixed;
        top: 16px;
        right: 16px;
        width: 300px;
        max-width: calc(100vw - 32px);
        background: #0d0d0d;
        border: 1px solid #2a2a2a;
        border-left: 3px solid #00f2ea;
        border-radius: 12px;
        box-shadow: 0 12px 40px rgba(0,0,0,.55);
        z-index: 2147483647;
        font-family: system-ui, -apple-system, sans-serif;
        font-size: 13px;
        color: #f2f2f2;
        overflow: hidden;
        animation: tep-slideIn .3s ease-out;
      }
      .tep-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 11px 14px;
        background: #161616;
        border-bottom: 1px solid #2a2a2a;
        cursor: move;
        user-select: none;
      }
      .tep-title  { font-weight: 600; font-size: 13px; color: #00f2ea; letter-spacing: -.02em; }
      .tep-close  { background: none; border: none; color: #888; cursor: pointer; font-size: 20px; line-height: 1; padding: 0 2px; transition: color .2s; }
      .tep-close:hover { color: #fff; }
      .tep-body   { padding: 12px 14px; display: flex; flex-direction: column; gap: 10px; }
      .tep-row    { display: flex; flex-direction: column; gap: 4px; }
      .tep-label  { font-size: 11px; color: #888; text-transform: uppercase; letter-spacing: .06em; }
      .tep-select {
        background: #1c1c1c;
        border: 1px solid #2a2a2a;
        border-radius: 6px;
        color: #f2f2f2;
        font-size: 13px;
        padding: 7px 10px;
        width: 100%;
        cursor: pointer;
      }
      .tep-select:focus { outline: none; border-color: #00f2ea; }
      .tep-status { font-size: 12px; color: #aaa; min-height: 16px; line-height: 1.4; }
      .tep-progress { font-size: 11px; color: #666; }
      .tep-footer {
        display: flex;
        gap: 8px;
        padding: 10px 14px;
        border-top: 1px solid #2a2a2a;
      }
      .tep-btn {
        flex: 1;
        padding: 9px 10px;
        border: none;
        border-radius: 8px;
        cursor: pointer;
        font-size: 13px;
        font-weight: 500;
        transition: opacity .2s, background .2s;
      }
      .tep-btn:disabled { opacity: .4; cursor: not-allowed; }
      .tep-btn-start   { background: #ff0050; color: #fff; }
      .tep-btn-start:hover:not(:disabled)   { background: #ff1a5c; }
      .tep-btn-cancel  { background: #2a2a2a; color: #f2f2f2; }
      .tep-btn-cancel:hover:not(:disabled)  { background: #333; }
      .tep-btn-export  { background: #00f2ea; color: #0d0d0d; }
      .tep-btn-export:hover:not(:disabled)  { background: #33f5ed; }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  function makeDraggable(panel) {
    const header = panel.querySelector(".tep-header");
    if (!header) return;
    let sx = 0, sy = 0, st = 0, sl = 0;
    header.onmousedown = (e) => {
      e.preventDefault();
      const rect = panel.getBoundingClientRect();
      sx = e.clientX; sy = e.clientY;
      st = rect.top + window.scrollY;
      sl = rect.left + window.scrollX;
      panel.style.top = st + "px";
      panel.style.left = sl + "px";
      panel.style.right = "auto";
      const onMove = (ev) => {
        ev.preventDefault();
        panel.style.top  = Math.max(0, st + ev.clientY - sy) + "px";
        panel.style.left = Math.max(0, sl + ev.clientX - sx) + "px";
      };
      const onUp = () => {
        document.removeEventListener("mousemove", onMove);
        document.removeEventListener("mouseup", onUp);
      };
      document.addEventListener("mousemove", onMove);
      document.addEventListener("mouseup", onUp);
    };
  }

  function createPanel() {
    if (document.getElementById(PANEL_ID)) return document.getElementById(PANEL_ID);
    injectStyles();

    const panel = document.createElement("div");
    panel.id = PANEL_ID;
    panel.innerHTML = `
      <div class="tep-header">
        <span class="tep-title">TikTok Video Exporter</span>
        <button class="tep-close" title="Close">×</button>
      </div>
      <div class="tep-body">
        <div class="tep-row">
          <span class="tep-label">List type</span>
          <select class="tep-select" id="tep-list-type">
            <option value="liked">❤️  Liked</option>
            <option value="favorited">🔖  Favorited / Collected</option>
            <option value="reposted">🔁  Reposted</option>
          </select>
        </div>
        <div class="tep-row">
          <span class="tep-label">Export format</span>
          <select class="tep-select" id="tep-format">
            <option value="json">JSON</option>
            <option value="csv">CSV</option>
          </select>
        </div>
        <div class="tep-status" id="tep-status">Ready. Choose options and click Start.</div>
        <div class="tep-progress" id="tep-progress"></div>
      </div>
      <div class="tep-footer">
        <button class="tep-btn tep-btn-start"  id="tep-start">Start</button>
        <button class="tep-btn tep-btn-cancel" id="tep-cancel" disabled>Cancel</button>
        <button class="tep-btn tep-btn-export" id="tep-export" disabled>Download</button>
      </div>
    `;

    document.documentElement.appendChild(panel);
    makeDraggable(panel);

    panel.querySelector(".tep-close").onclick = () => panel.remove();

    return panel;
  }

  // ─── Core export loop ─────────────────────────────────────────────────────────

  let cancelRequested = false;
  let allItems = [];
  let lastListType = "liked";
  let lastFormat = "json";

  async function runExport(panel) {
    const statusEl  = panel.querySelector("#tep-status");
    const progressEl = panel.querySelector("#tep-progress");
    const startBtn  = panel.querySelector("#tep-start");
    const cancelBtn = panel.querySelector("#tep-cancel");
    const exportBtn = panel.querySelector("#tep-export");
    const listType  = panel.querySelector("#tep-list-type").value;
    const format    = panel.querySelector("#tep-format").value;

    lastListType = listType;
    lastFormat   = format;
    allItems     = [];
    cancelRequested = false;

    startBtn.disabled  = true;
    cancelBtn.disabled = false;
    exportBtn.disabled = true;

    const setStatus = (msg) => { statusEl.textContent = msg; };
    const setProgress = (msg) => { progressEl.textContent = msg; };

    cancelBtn.onclick = () => {
      cancelRequested = true;
      setStatus("Cancelling…");
    };

    exportBtn.onclick = () => doExport(allItems, lastListType, lastFormat);

    try {
      setStatus("Detecting account…");
      setProgress("");

      let ctx = getTikTokContext();
      if (!ctx || !ctx.secUid) {
        // Try a few times in case the page is still hydrating
        for (let i = 0; i < 8; i++) {
          await sleep(1200);
          ctx = getTikTokContext();
          if (ctx && ctx.secUid) break;
        }
      }

      if (!ctx || !ctx.secUid) {
        setStatus("⚠️ Could not detect your account. Make sure you are logged in to TikTok and navigate to your profile page first.");
        startBtn.disabled = false;
        cancelBtn.disabled = true;
        return;
      }

      const fetcher = FETCHERS[listType];
      if (!fetcher) throw new Error("Unknown list type: " + listType);

      setStatus(`Fetching ${listType} videos…`);

      let cursor = "0";
      let page = 0;
      let totalFetched = 0;

      while (true) {
        if (cancelRequested) {
          setStatus(`Cancelled. Fetched ${totalFetched} videos so far.`);
          break;
        }

        page++;
        setProgress(`Page ${page} · ${totalFetched} videos so far…`);

        let result;
        try {
          result = await fetcher(cursor, ctx.secUid);
        } catch (err) {
          // Some lists (reposted, favorited) may not be available or may be private
          const msg = err.message || String(err);
          if (/status_code=10202|status_code=10216|not found|private/i.test(msg)) {
            setStatus(`⚠️ This list is not accessible. It may be private or unavailable for your account. (${msg})`);
          } else {
            setStatus(`⚠️ API error: ${msg}`);
          }
          break;
        }

        if (!result || result.items.length === 0) {
          setStatus(`Done! Fetched ${totalFetched} ${listType} videos.`);
          break;
        }

        allItems = allItems.concat(result.items);
        totalFetched += result.items.length;
        setProgress(`Page ${page} · ${totalFetched} videos fetched`);

        if (!result.hasMore || !result.nextCursor) {
          setStatus(`Done! Fetched all ${totalFetched} ${listType} videos.`);
          break;
        }

        cursor = result.nextCursor;
        await sleep(BETWEEN_PAGE_DELAY_MS);
      }
    } catch (err) {
      console.error("[TikTok Exporter]", err);
      setStatus(`Error: ${err.message || String(err)}`);
    } finally {
      startBtn.disabled  = false;
      cancelBtn.disabled = true;
      if (allItems.length > 0) {
        exportBtn.disabled = false;
        exportBtn.textContent = `Download (${allItems.length})`;
      }
    }
  }

  // ─── Entry point ──────────────────────────────────────────────────────────────

  function init() {
    // Only show the panel trigger button on tiktok.com pages; avoid injecting on every page load
    if (document.getElementById(PANEL_ID)) return;

    // Add a small launcher button in the bottom-right corner
    injectStyles();

    const launcher = document.createElement("button");
    launcher.id = "tep-launcher";
    Object.assign(launcher.style, {
      position: "fixed",
      bottom: "20px",
      right: "20px",
      zIndex: "2147483646",
      background: "#00f2ea",
      color: "#0d0d0d",
      border: "none",
      borderRadius: "50px",
      padding: "10px 16px",
      fontFamily: "system-ui, -apple-system, sans-serif",
      fontSize: "13px",
      fontWeight: "600",
      cursor: "pointer",
      boxShadow: "0 4px 16px rgba(0,242,234,.35)",
      transition: "opacity .2s",
      whiteSpace: "nowrap",
    });
    launcher.textContent = "⬇ Export Videos";
    launcher.title = "TikTok Video Exporter";

    launcher.onmouseenter = () => { launcher.style.opacity = "0.85"; };
    launcher.onmouseleave = () => { launcher.style.opacity = "1"; };

    launcher.onclick = () => {
      launcher.remove();
      const panel = createPanel();
      panel.querySelector("#tep-start").onclick = () => runExport(panel);
    };

    document.documentElement.appendChild(launcher);
  }

  // Run after the page is ready
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  // Re-init on SPA navigation (TikTok is a React SPA)
  let lastUrl = location.href;
  new MutationObserver(() => {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      // Small delay to let the new page settle
      setTimeout(() => {
        if (!document.getElementById(PANEL_ID) && !document.getElementById("tep-launcher")) {
          init();
        }
      }, 1500);
    }
  }).observe(document.body || document.documentElement, { childList: true, subtree: true });

})();
