"use strict";

(() => {
  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => Array.from(document.querySelectorAll(selector));
  const fmt = new Intl.NumberFormat("pt-BR");
  const LOG_LIMIT = 250;
  const LOG_MEMORY = 2000;

  const store = {
    get(key, fallback) {
      try {
        const raw = localStorage.getItem("alya." + key);
        return raw == null ? fallback : JSON.parse(raw);
      } catch (_) { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem("alya." + key, JSON.stringify(value)); return true; } catch (_) { return false; }
    },
    remove(key) { try { localStorage.removeItem("alya." + key); } catch (_) {} }
  };

  const DEFAULT_SETTINGS = {
    theme: "auto",
    accent: "lilac",
    animations: true,
    density: "comfortable",
    lang: "pt",
    notifications: { enabled: true, session: true, quest: true, errors: true, newQuest: true }
  };

  const ACCENTS = {
    lilac: { main: "#8B83E9", strong: "#7A71E0", soft: "#EDEBFB", softDark: "#2E2A4D" },
    blue: { main: "#718FEA", strong: "#5F7FD9", soft: "#E9EEFC", softDark: "#24304F" },
    rose: { main: "#D97BA6", strong: "#C46793", soft: "#FAEAF1", softDark: "#3B2530" },
    mint: { main: "#4FAE9E", strong: "#3E9486", soft: "#E7F6F2", softDark: "#1D342E" }
  };

  function loadSettings() {
    const saved = store.get("settings", {}) || {};
    const merged = Object.assign({}, DEFAULT_SETTINGS, saved);
    merged.notifications = Object.assign({}, DEFAULT_SETTINGS.notifications, saved.notifications || {});
    return merged;
  }

  const state = {
    lang: "pt",
    view: "dashboard",
    running: false,
    paused: false,
    phase: "idle",
    tally: { total: 0, done: 0, left: 0, manual: 0 },
    orbs: { account: null, current: 0, remaining: 0, projected: 0 },
    baseOrbs: 0,
    claimedAtStart: null,
    lastAccount: null,
    display: { current: 0, projected: 0 },
    progress: { quest: "", task: "", done: 0, need: 0, elapsed: 0 },
    quests: [],
    knownQuestIds: new Set(),
    activity: [],
    lines: [],
    lineSeq: 0,
    entryEls: new Map(),
    consolePaused: false,
    consoleBuffer: [],
    consoleFilter: "all",
    consoleLevel: "all",
    consoleSearch: "",
    sessions: [],
    orbsHistory: [],
    settings: DEFAULT_SETTINGS,
    notifications: [],
    unread: 0,
    lastNotif: {},
    goal: 0,
    session: null,
    historyRange: 30,
    questFilter: "all",
    questSearch: ""
  };

  function t(key, ...args) {
    const dict = (window.I18N && window.I18N[state.lang]) || {};
    const fallback = (window.I18N && window.I18N.pt) || {};
    const text = dict[key] != null ? dict[key] : fallback[key] != null ? fallback[key] : key;
    return String(text).replace(/\{(\d+)\}/g, (_, index) => (args[Number(index)] == null ? "" : String(args[Number(index)])));
  }

  function nowTime() {
    return new Date().toLocaleTimeString(state.lang === "pt" ? "pt-BR" : "en-US", { hour12: false });
  }

  function fmtDuration(seconds) {
    const total = Math.max(0, Math.round(Number(seconds) || 0));
    if (total < 60) return total + "s";
    const minutes = Math.floor(total / 60);
    const rest = total % 60;
    if (minutes < 60) return minutes + "m " + rest + "s";
    const hours = Math.floor(minutes / 60);
    return hours + "h " + (minutes % 60) + "m";
  }

  function fmtDate(ts) {
    try {
      return new Date(ts).toLocaleString(state.lang === "pt" ? "pt-BR" : "en-US", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
    } catch (_) { return "—"; }
  }

  function currentOrbs() {
    return Number(state.display.current) || 0;
  }

  function resolveTheme() {
    if (state.settings.theme === "auto") {
      return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    }
    return state.settings.theme;
  }

  function applyTheme() {
    const root = document.documentElement;
    root.dataset.theme = resolveTheme();
    root.dataset.motion = state.settings.animations ? "on" : "off";
    root.dataset.density = state.settings.density;
    const accent = ACCENTS[state.settings.accent] || ACCENTS.lilac;
    const dark = root.dataset.theme === "dark";
    root.style.setProperty("--lilac", accent.main);
    root.style.setProperty("--lilac-strong", dark ? accent.main : accent.strong);
    root.style.setProperty("--lilac-soft", dark ? accent.softDark : accent.soft);
    $$("[data-theme-choice]").forEach((button) => button.classList.toggle("active", button.dataset.themeChoice === state.settings.theme));
    $$("[data-accent]").forEach((button) => button.classList.toggle("active", button.dataset.accent === state.settings.accent));
    $$("[data-density-choice]").forEach((button) => button.classList.toggle("active", button.dataset.densityChoice === state.settings.density));
    const motion = $("#set-motion");
    if (motion) motion.checked = state.settings.animations;
    const notif = state.settings.notifications;
    for (const id of ["enabled", "session", "quest", "errors", "newQuest"]) {
      const el = $("#set-notif-" + id);
      if (el) el.checked = !!notif[id];
    }
    redrawCharts();
  }

  function saveSettings() {
    store.set("settings", state.settings);
  }

  function showView(view) {
    state.view = view;
    $$(".nav-item").forEach((button) => button.classList.toggle("active", button.dataset.view === view));
    $$(".view").forEach((section) => section.classList.toggle("active", section.id === "view-" + view));
    const content = $(".content");
    if (content) content.scrollTop = 0;
  }

  const LABELS = {
    "nav-dashboard": "nav_dashboard",
    "nav-quests": "nav_quests",
    "nav-orbs": "nav_orbs",
    "nav-history": "nav_history",
    "nav-stats": "nav_stats",
    "nav-console": "nav_console",
    "nav-settings": "nav_settings",
    "dash-title": "dash_title",
    "dash-sub": "dash_sub",
    "farming-title": "farming_title",
    "fact-quest-label": "fact_quests",
    "fact-claimed-label": "fact_claimed",
    "fact-manual-label": "fact_manual",
    "dash-quests-done-label": "stat_quests_done",
    "dash-quests-available-label": "stat_quests_available",
    "dash-quests-running-label": "stat_quests_running",
    "dash-quests-unavailable-label": "stat_quests_unavailable",
    "dash-orbs-current-label": "stat_orbs_current",
    "dash-orbs-potential-label": "stat_orbs_potential",
    "dash-orbs-gained-label": "stat_orbs_gained",
    "dash-uptime-label": "stat_uptime",
    "activity-title": "activity_title",
    "activity-empty": "activity_empty",
    "orbs-chart-title": "orbs_chart_title",
    "btn-start-label": "action_start",
    "btn-stop-label": "action_stop",
    "btn-skip-label": "action_skip",
    "btn-repair-label": "action_repair",
    "btn-diagnose-label": "action_diagnose",
    "quests-title": "quests_title",
    "quests-sub": "quests_sub",
    "orbs-page-title": "orbs_page_title",
    "orbs-page-sub": "orbs_page_sub",
    "orbs-title": "orbs_summary",
    "orbs-card-now-label": "orbs_now",
    "orbs-projected-label": "orbs_potential",
    "orbs-base-label": "orbs_base_label",
    "orbs-base-save": "action_save",
    "goal-title": "goal_title",
    "orbs-goal-save": "action_set",
    "orbs-history-chart-title": "orbs_chart_title",
    "orbs-history-title": "orbs_history_title",
    "btn-clear-orbs-history": "action_clear",
    "history-title": "history_title",
    "history-sub": "history_sub",
    "btn-clear-history": "action_clear",
    "stats-title": "stats_title",
    "stats-sub": "stats_sub",
    "stats-sessions-label": "stats_sessions",
    "stats-orbs-gained-label": "stats_orbs_gained",
    "stats-quests-done-label": "stats_quests_done",
    "stats-failures-label": "stats_failures",
    "stats-orbs-chart-title": "stats_orbs_chart",
    "stats-quests-chart-title": "stats_quests_chart",
    "stats-distribution-title": "stats_distribution",
    "console-page-title": "console_page_title",
    "console-page-sub": "console_page_sub",
    "console-title": "console_title",
    "console-pause": "action_pause",
    "console-export": "action_export",
    "btn-copy": "action_copy",
    "btn-clear": "action_clear",
    "settings-title": "settings_title",
    "settings-sub": "settings_sub",
    "set-appearance-title": "set_appearance",
    "set-theme-label": "set_theme",
    "set-accent-label": "set_accent",
    "set-density-label": "set_density",
    "set-motion-label": "set_motion",
    "set-app-title": "set_app",
    "set-lang-label": "set_language",
    "set-version-label": "set_version",
    "set-window-label": "set_window",
    "set-startup-label": "set_startup",
    "btn-open-data-label": "set_open_data",
    "set-notifications-title": "set_notifications",
    "set-data-title": "set_data",
    "notif-title": "notif_title",
    "notif-clear": "action_clear",
    "diagnose-title": "diagnose_title",
    "diagnose-sub": "diagnose_sub",
    "diagnose-run": "action_run_again",
    "diagnose-close": "action_close",
    "fin-title": "finish_title",
    "fin-ok": "action_close"
  };

  function applyLang() {
    document.documentElement.lang = state.lang === "pt" ? "pt-BR" : "en";
    for (const id of Object.keys(LABELS)) {
      const el = document.getElementById(id);
      if (el) el.textContent = t(LABELS[id]);
    }
    const placeholders = { "quest-search": "search_quests", "console-search": "search_logs" };
    for (const id of Object.keys(placeholders)) {
      const el = document.getElementById(id);
      if (el) el.placeholder = t(placeholders[id]);
    }
    const themeLabels = { light: "theme_light", dark: "theme_dark", auto: "theme_auto" };
    $$("[data-theme-choice]").forEach((button) => { button.textContent = t(themeLabels[button.dataset.themeChoice]); });
    const densityLabels = { comfortable: "density_comfortable", compact: "density_compact" };
    $$("[data-density-choice]").forEach((button) => { button.textContent = t(densityLabels[button.dataset.densityChoice]); });
    $$("#view-console .filter[data-filter]").forEach((button) => {
      const key = { all: "filter_all", ok: "console_ok", err: "console_err" }[button.dataset.filter];
      if (key) button.textContent = t(key);
    });
    $$("#quest-filters .chip").forEach((button) => {
      const key = { all: "filter_all", available: "filter_available", running: "filter_running", done: "filter_done", unavailable: "filter_unavailable", error: "filter_error" }[button.dataset.qfilter];
      if (key) button.textContent = t(key);
    });
    $$("#history-filters .filter").forEach((button) => {
      const key = { "7": "range_7", "30": "range_30", all: "range_all" }[button.dataset.range];
      if (key) button.textContent = t(key);
    });
    $("#lang-code").textContent = t("lang_label");
    const setLang = $("#set-lang");
    if (setLang) setLang.value = state.lang;
    renderStatus();
    renderTally();
    renderOrbs();
    renderGoal();
    renderQuests();
    renderHistory();
    renderStats();
    renderNotifications();
    renderOrbsHistory();
    updatePauseButton();
    updateRunPause();
  }
  const STATUS = {
    idle: ["status_idle", "hint_idle", ""],
    starting: ["status_starting", "hint_starting", "run"],
    farming: ["status_farming", "hint_farming", "run"],
    paused: ["status_paused", "hint_paused", "run"],
    stopped: ["status_stopped", "hint_stopped", ""],
    done: ["status_done", "hint_done", "ok"],
    error: ["status_error", "hint_error", "err"]
  };

  const PHASE_MAP = {
    waiting: "starting", connecting: "starting", closing: "starting", launching: "starting",
    farming: "farming", error: "error", done: "done", stopped: "stopped", paused: "paused"
  };

  function setPhase(phase) {
    state.phase = phase;
    renderStatus();
  }

  function pillKey() {
    return state.phase === "farming" ? "running"
      : state.phase === "starting" ? "connecting"
      : state.phase === "paused" ? "paused"
      : state.phase === "error" ? "error"
      : state.phase === "done" ? "done"
      : state.phase === "stopped" ? "stopped" : "idle";
  }

  function renderStatus() {
    const entry = STATUS[state.phase] || STATUS.idle;
    $("#status-text").textContent = t(entry[0]);
    $("#status-hint").textContent = t(entry[1]);
    $("#beacon").className = "beacon" + (entry[2] ? " " + entry[2] : "");
    const pill = $("#status-pill");
    pill.className = "status-pill" + (entry[2] ? " " + entry[2] : "");
    pill.textContent = t("pill_" + pillKey());
    const statePill = $("#state-pill");
    if (statePill) statePill.textContent = t("pill_" + pillKey());
  }

  function setPercent(value) {
    const percent = Math.max(0, Math.min(100, Math.round(value || 0)));
    $("#ring").style.setProperty("--p", percent + "%");
    $("#ring-text").textContent = percent + "%";
    $("#bar-fill").style.width = percent + "%";
  }

  function renderTally() {
    const tally = state.tally || {};
    $("#fact-quest").textContent = (tally.done || 0) + "/" + (tally.total || 0);
    $("#fact-claimed").textContent = String(tally.done || 0);
    $("#fact-manual").textContent = String(tally.manual || 0);
    if (!state.running) setPercent(tally.total > 0 ? ((tally.done || 0) / tally.total) * 100 : 0);
  }

  function animateNumber(el, from, to) {
    if (!el) return;
    const target = Number(to) || 0;
    const start = Number(from) || 0;
    if (start === target || document.documentElement.dataset.motion === "off") { el.textContent = fmt.format(target); return; }
    const began = performance.now();
    const duration = 550;
    const step = (now) => {
      const k = Math.min(1, (now - began) / duration);
      const eased = 1 - Math.pow(1 - k, 3);
      el.textContent = fmt.format(Math.round(start + (target - start) * eased));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  function pop(el) {
    if (!el || document.documentElement.dataset.motion === "off") return;
    el.classList.remove("pop");
    void el.offsetWidth;
    el.classList.add("pop");
  }

  function renderOrbs() {
    const orbs = state.orbs || {};
    const engineCurrent = Number(orbs.current) || 0;
    const remaining = Number(orbs.remaining) || 0;
    const account = orbs.account == null ? null : Number(orbs.account);
    const hasAccount = account !== null && Number.isFinite(account) && account >= 0;
    if (hasAccount && state.baseOrbs !== account) {
      state.baseOrbs = account;
      const input = $("#orbs-base-input");
      if (input && document.activeElement !== input) input.value = String(account);
      store.set("orbsBase", account);
    }
    const gained = state.claimedAtStart === null ? 0 : Math.max(0, engineCurrent - state.claimedAtStart);
    const current = hasAccount ? account : state.baseOrbs + gained;
    const projected = current + remaining;
    state.display = { current, projected };
    animateNumber($("#orbs-now"), Number($("#orbs-now").dataset.value) || 0, current);
    animateNumber($("#orbs-card-now"), Number($("#orbs-card-now").dataset.value) || 0, current);
    $("#orbs-now").dataset.value = current;
    $("#orbs-card-now").dataset.value = current;
    $("#orbs-projected").textContent = fmt.format(projected);
    $("#orbs-diff").textContent = "+" + fmt.format(remaining);
    $("#orbs-diff-page").textContent = fmt.format(remaining);
    $("#orbs-gained-session").textContent = fmt.format(sessionGained(current));
    $("#orbs-note").innerHTML = t("orbs_remaining", "<strong id=\"orbs-remaining\">" + fmt.format(remaining) + "</strong>");
    $("#orbs-progress-fill").style.width = (projected > 0 ? Math.min(100, (current / projected) * 100) : 0) + "%";
    const pageState = $("#orbs-page-state");
    if (pageState) pageState.textContent = fmt.format(current) + " ◆";
    const dashCurrent = $("#dash-orbs-current");
    const dashPotential = $("#dash-orbs-potential");
    const dashGained = $("#dash-orbs-gained");
    if (dashCurrent) dashCurrent.textContent = fmt.format(current);
    if (dashPotential) dashPotential.textContent = fmt.format(projected);
    if (dashGained) dashGained.textContent = fmt.format(sessionGained(current));
    renderGoal();
    pop($("#orbs-chip"));
  }

  function addOrbsHistory(value, source) {
    const amount = Number(value);
    if (!Number.isFinite(amount) || amount < 0) return;
    const last = state.orbsHistory[state.orbsHistory.length - 1];
    if (last && last.value === amount) return;
    state.orbsHistory.push({ t: Date.now(), value: amount, source: source || "discord" });
    if (state.orbsHistory.length > 300) state.orbsHistory.shift();
    store.set("orbsHistory", state.orbsHistory);
    renderOrbsHistory();
    redrawCharts();
  }

  function renderOrbsHistory() {
    const list = $("#orbs-history-list");
    if (!list) return;
    list.innerHTML = "";
    const entries = state.orbsHistory.slice(-12).reverse();
    if (!entries.length) {
      const empty = document.createElement("p");
      empty.className = "muted-line";
      empty.textContent = t("orbs_history_empty");
      list.appendChild(empty);
      return;
    }
    for (const entry of entries) {
      const row = document.createElement("div");
      row.className = "history-item";
      const main = document.createElement("div");
      main.className = "history-main";
      const strong = document.createElement("strong");
      strong.textContent = fmt.format(entry.value) + " Orbs";
      const small = document.createElement("small");
      small.textContent = fmtDate(entry.t) + " · " + t(entry.source === "manual" ? "orbs_source_manual" : "orbs_source_discord");
      main.append(strong, small);
      row.appendChild(main);
      list.appendChild(row);
    }
  }

  function renderGoal() {
    const input = $("#orbs-goal-input");
    if (!input) return;
    if (document.activeElement !== input) input.value = state.goal > 0 ? String(state.goal) : "";
    const current = currentOrbs();
    const goal = Number(state.goal) || 0;
    const percent = goal > 0 ? Math.min(100, (current / goal) * 100) : 0;
    $("#orbs-goal-bar").style.width = percent + "%";
    $("#orbs-goal-text").textContent = goal > 0 ? t("goal_text", fmt.format(current), fmt.format(goal)) : t("goal_none");
  }

  function questBucket(quest) {
    if (!quest) return "available";
    if (quest.status === "done") return "done";
    if (quest.status === "unsupported") return "unavailable";
    if (quest.status === "manual") return "error";
    if (quest.status === "claiming") return "running";
    if (state.progress.quest && quest.name === state.progress.quest) return "running";
    return "available";
  }

  const QUEST_BADGES = {
    available: "quest_available",
    running: "quest_running",
    done: "quest_done",
    claiming: "quest_claiming",
    manual: "quest_manual",
    unsupported: "quest_unsupported"
  };

  function renderQuests() {
    const list = $("#quest-list");
    if (!list) return;
    list.innerHTML = "";
    const search = state.questSearch.trim().toLowerCase();
    const items = state.quests.filter((quest) => {
      const bucket = questBucket(quest);
      if (state.questFilter !== "all" && bucket !== state.questFilter) return false;
      if (search && !String(quest.name || "").toLowerCase().includes(search)) return false;
      return true;
    });
    $("#quest-empty").classList.toggle("hidden", items.length > 0);
    for (const quest of items) {
      const bucket = questBucket(quest);
      const card = document.createElement("article");
      card.className = "quest-card";
      const top = document.createElement("div");
      top.className = "quest-top";
      const name = document.createElement("span");
      name.className = "quest-name";
      name.textContent = quest.name || "Quest";
      const badge = document.createElement("span");
      let badgeClass = bucket;
      if (bucket === "error") badgeClass = "manual";
      if (bucket === "unavailable") badgeClass = "unsupported";
      if (bucket === "running") badgeClass = quest.status === "claiming" ? "claiming" : "running";
      badge.className = "quest-badge " + badgeClass;
      let badgeKey;
      if (bucket === "error") badgeKey = "quest_manual";
      else if (bucket === "unavailable") badgeKey = "quest_unsupported";
      else if (bucket === "running") badgeKey = quest.status === "claiming" ? "quest_claiming" : "quest_running";
      else badgeKey = QUEST_BADGES[bucket] || "quest_available";
      badge.textContent = t(badgeKey);
      top.append(name, badge);
      const meta = document.createElement("div");
      meta.className = "quest-meta";
      const task = document.createElement("span");
      task.textContent = quest.task || t("quest_unknown_type");
      const reward = document.createElement("span");
      reward.textContent = fmt.format(quest.orbs || 0) + " Orbs";
      meta.append(task, reward);
      const progress = document.createElement("div");
      progress.className = "quest-progress";
      const bar = document.createElement("div");
      bar.className = "bar";
      const fill = document.createElement("div");
      fill.className = "bar-fill";
      fill.style.width = (quest.need > 0 ? Math.min(100, (quest.done / quest.need) * 100) : 0) + "%";
      bar.appendChild(fill);
      const small = document.createElement("small");
      small.textContent = Math.round(quest.done || 0) + "/" + Math.round(quest.need || 0) + "s";
      progress.append(bar, small);
      card.append(top, meta, progress);
      list.appendChild(card);
    }
    updateDashboardQuests();
  }

  function updateDashboardQuests() {
    const counts = { available: 0, running: 0, done: 0, unavailable: 0, error: 0 };
    for (const quest of state.quests) counts[questBucket(quest)] = (counts[questBucket(quest)] || 0) + 1;
    const set = (id, value) => { const el = document.getElementById(id); if (el) el.textContent = String(value); };
    set("dash-quests-done", state.tally.done || counts.done);
    set("dash-quests-available", counts.available);
    set("dash-quests-running", counts.running);
    set("dash-quests-unavailable", counts.unavailable);
  }

  function updateActivity(text, category) {
    state.activity.unshift({ text: String(text), category: category || "info", time: nowTime() });
    if (state.activity.length > 8) state.activity.pop();
    renderActivity();
  }

  function renderActivity() {
    const list = $("#activity-list");
    if (!list) return;
    list.innerHTML = "";
    if (!state.activity.length) {
      const empty = document.createElement("p");
      empty.className = "muted-line";
      empty.id = "activity-empty";
      empty.textContent = t("activity_empty");
      list.appendChild(empty);
      return;
    }
    for (const item of state.activity) {
      const row = document.createElement("div");
      row.className = "activity-item " + item.category;
      const dot = document.createElement("span");
      dot.className = "dot";
      const text = document.createElement("span");
      text.textContent = item.text;
      const when = document.createElement("span");
      when.className = "when";
      when.textContent = item.time;
      row.append(dot, text, when);
      list.appendChild(row);
    }
  }

  const CATEGORY = {
    ok: { cls: "success", icon: "✓" },
    warn: { cls: "warning", icon: "!" },
    err: { cls: "error", icon: "✕" },
    debug: { cls: "debug", icon: "›" }
  };

  function classify(level) {
    return (CATEGORY[level] || { cls: "info", icon: "•" });
  }

  function lineDetails(payload) {
    if (!payload) return "";
    const lines = [];
    for (const key of Object.keys(payload)) {
      if (key === "ev" || key === "s") continue;
      let value = payload[key];
      if (value && typeof value === "object") { try { value = JSON.stringify(value); } catch (_) { value = String(value); } }
      lines.push(key + ": " + value);
    }
    return lines.join("\n");
  }

  function domLine(entry) {
    const line = document.createElement("div");
    line.className = "line " + entry.category;
    line.dataset.id = String(entry.id);
    const cat = document.createElement("span");
    cat.className = "cat";
    cat.textContent = classify(entry.level).icon;
    const stamp = document.createElement("span");
    stamp.className = "stamp";
    stamp.textContent = entry.time;
    const msg = document.createElement("span");
    msg.className = "msg";
    msg.textContent = entry.text;
    line.append(cat, stamp, msg);
    if (entry.count > 1) {
      const count = document.createElement("span");
      count.className = "count";
      count.textContent = "×" + entry.count;
      line.appendChild(count);
    }
    if (entry.details) {
      const details = document.createElement("pre");
      details.className = "details";
      details.textContent = entry.details;
      line.appendChild(details);
      line.addEventListener("click", () => line.classList.toggle("open"));
    }
    return line;
  }

  function appendEntry(entry) {
    const log = $("#log");
    if (!log) return;
    const empty = $("#log-empty");
    if (empty) empty.classList.add("hidden");
    const el = domLine(entry);
    log.appendChild(el);
    state.entryEls.set(entry.id, el);
    while (state.entryEls.size > LOG_LIMIT) {
      const firstKey = state.entryEls.keys().next().value;
      const firstEl = state.entryEls.get(firstKey);
      if (firstEl && firstEl.parentNode) firstEl.parentNode.removeChild(firstEl);
      state.entryEls.delete(firstKey);
    }
    log.scrollTop = log.scrollHeight;
    applyFilters();
  }

  function pushLine(text, level, details) {
    const category = classify(level).cls;
    const entry = { id: ++state.lineSeq, time: nowTime(), text: String(text), level: level || "", category, details: details || "", count: 1 };
    const last = state.lines[state.lines.length - 1];
    if (last && last.text === entry.text && last.category === entry.category) {
      last.count += 1;
      last.time = entry.time;
      const el = state.entryEls.get(last.id);
      if (el && !state.consolePaused) {
        const replacement = domLine(last);
        el.parentNode.replaceChild(replacement, el);
        state.entryEls.set(last.id, replacement);
        applyFilters();
      }
    } else {
      state.lines.push(entry);
      if (state.lines.length > LOG_MEMORY) state.lines.shift();
      if (state.consolePaused) state.consoleBuffer.push(entry);
      else appendEntry(entry);
    }
    updateActivity(entry.text, category);
    const counter = $("#console-count");
    if (counter) counter.textContent = String(state.lines.length);
  }

  function lineMatches(entry) {
    if (state.consoleFilter === "ok" && entry.category !== "success") return false;
    if (state.consoleFilter === "err" && entry.category !== "error") return false;
    if (state.consoleLevel !== "all" && entry.category !== state.consoleLevel) return false;
    if (state.consoleSearch && !entry.text.toLowerCase().includes(state.consoleSearch.toLowerCase())) return false;
    return true;
  }

  function applyFilters() {
    const entries = new Map(state.lines.map((entry) => [entry.id, entry]));
    for (const [id, el] of state.entryEls) {
      const entry = entries.get(id);
      el.style.display = entry && lineMatches(entry) ? "" : "none";
    }
  }

  function logText() {
    return state.lines.map((entry) => "[" + entry.time + "] [" + entry.category.toUpperCase() + "] " + entry.text).join("\n");
  }

  async function copyLog() {
    if (window.alya) await window.alya.copyText(logText());
    toast(t("toast_copied"));
  }

  function exportLog() {
    const blob = new Blob([logText()], { type: "text/plain;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "alya-logs-" + new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-") + ".txt";
    link.click();
    URL.revokeObjectURL(link.href);
    toast(t("toast_exported"));
  }

  function clearLog() {
    state.lines = [];
    state.consoleBuffer = [];
    state.entryEls.clear();
    const log = $("#log");
    if (!log) return;
    log.innerHTML = "";
    const empty = document.createElement("div");
    empty.id = "log-empty";
    empty.className = "log-empty";
    empty.textContent = t("console_empty");
    log.appendChild(empty);
    const counter = $("#console-count");
    if (counter) counter.textContent = "0";
  }

  function updatePauseButton() {
    const button = $("#console-pause");
    if (!button) return;
    button.textContent = state.consolePaused ? t("action_resume") : t("action_pause");
    button.classList.toggle("active", state.consolePaused);
  }

  function toggleConsolePause() {
    state.consolePaused = !state.consolePaused;
    if (!state.consolePaused && state.consoleBuffer.length) {
      for (const entry of state.consoleBuffer) appendEntry(entry);
      state.consoleBuffer = [];
    }
    updatePauseButton();
  }
  function sessionGained(current) {
    if (!state.session || state.session.orbsStart == null) return 0;
    return Math.max(0, current - state.session.orbsStart);
  }

  function startSession() {
    if (state.session) return;
    state.session = { id: Date.now().toString(36), startedAt: Date.now(), orbsStart: state.lastAccount != null ? state.lastAccount : null, questsDone: 0, failures: 0, questsProcessed: 0 };
    notify("session", "session_start", t("notif_session_start_title"), t("notif_session_start_body"), "success");
  }

  function endSession() {
    const session = state.session;
    if (!session) return;
    session.endedAt = Date.now();
    session.durationMs = session.endedAt - session.startedAt;
    session.orbsEnd = currentOrbs();
    if (session.orbsStart == null) session.orbsStart = session.orbsEnd;
    session.orbsGained = Math.max(0, session.orbsEnd - session.orbsStart);
    state.session = null;
    if (session.durationMs >= 3000) {
      state.sessions.unshift(session);
      if (state.sessions.length > 100) state.sessions.pop();
      store.set("sessions", state.sessions);
    }
    renderHistory();
    renderStats();
  }

  function notify(category, key, title, body, level) {
    if (!state.settings.notifications.enabled) return;
    if (category && state.settings.notifications[category] === false) return;
    const now = Date.now();
    if (state.lastNotif[key] && now - state.lastNotif[key] < 15000) return;
    state.lastNotif[key] = now;
    state.notifications.unshift({ id: now + Math.random().toString(36).slice(2, 7), title, body, level: level || "info", at: now });
    if (state.notifications.length > 50) state.notifications.pop();
    state.unread += 1;
    store.set("notifications", state.notifications);
    renderNotifications();
  }

  function renderNotifications() {
    const list = $("#notif-list");
    if (list) {
      list.innerHTML = "";
      for (const item of state.notifications) {
        const row = document.createElement("div");
        row.className = "notif-item " + item.level;
        const dot = document.createElement("span");
        dot.className = "notif-dot";
        const body = document.createElement("div");
        body.className = "notif-body";
        const strong = document.createElement("strong");
        strong.textContent = item.title;
        const text = document.createElement("span");
        text.textContent = item.body || "";
        const when = document.createElement("small");
        when.textContent = fmtDate(item.at);
        body.append(strong, text, when);
        row.append(dot, body);
        list.appendChild(row);
      }
    }
    const empty = $("#notif-empty");
    if (empty) empty.classList.toggle("hidden", state.notifications.length > 0);
    const badge = $("#notif-badge");
    if (badge) {
      badge.textContent = String(state.unread);
      badge.classList.toggle("hidden", state.unread === 0);
    }
  }

  function filteredSessions() {
    if (state.historyRange === "all") return state.sessions;
    const cutoff = Date.now() - Number(state.historyRange) * 24 * 3600 * 1000;
    return state.sessions.filter((session) => (session.startedAt || 0) >= cutoff);
  }

  function renderHistory() {
    const list = $("#history-list");
    if (!list) return;
    list.innerHTML = "";
    const sessions = filteredSessions();
    const empty = $("#history-empty");
    if (empty) empty.classList.toggle("hidden", sessions.length > 0);
    for (const session of sessions.slice(0, 60)) {
      const row = document.createElement("div");
      row.className = "history-item";
      const main = document.createElement("div");
      main.className = "history-main";
      const strong = document.createElement("strong");
      strong.textContent = fmtDate(session.startedAt);
      const small = document.createElement("small");
      small.textContent = t("label_duration") + ": " + fmtDuration((session.durationMs || 0) / 1000);
      main.append(strong, small);
      row.appendChild(main);
      const cells = [
        { value: String(session.questsDone || 0), label: t("label_quests"), ok: true },
        { value: String(session.failures || 0), label: t("label_failures") },
        { value: fmt.format(session.orbsGained || 0), label: t("label_orbs"), ok: true },
        { value: fmt.format(session.orbsEnd || 0), label: t("label_balance") }
      ];
      for (const cell of cells) {
        const div = document.createElement("div");
        div.className = "history-cell" + (cell.ok ? " ok" : "");
        const span = document.createElement("span");
        span.textContent = cell.value;
        const label = document.createElement("small");
        label.textContent = cell.label;
        div.append(span, label);
        row.appendChild(div);
      }
      list.appendChild(row);
    }
  }

  function lineChart(values) {
    const w = 320, h = 120, pad = 10;
    if (!values || values.length < 2) return emptyChart();
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = Math.max(1, max - min);
    const points = values.map((value, index) => [
      pad + (index * (w - pad * 2)) / (values.length - 1),
      h - pad - ((value - min) / span) * (h - pad * 2)
    ]);
    const line = points.map(([x, y], index) => (index ? "L" : "M") + x.toFixed(1) + " " + y.toFixed(1)).join(" ");
    const area = line + " L" + (w - pad) + " " + (h - pad) + " L" + pad + " " + (h - pad) + " Z";
    const last = points[points.length - 1];
    return '<svg viewBox="0 0 320 120" preserveAspectRatio="none">' +
      '<line class="grid-line" x1="0" y1="' + (h - pad) + '" x2="' + w + '" y2="' + (h - pad) + '"/>' +
      '<path d="' + area + '" fill="var(--lilac)" opacity="0.12"/>' +
      '<path class="line-path" d="' + line + '"/>' +
      '<circle class="dot" cx="' + last[0].toFixed(1) + '" cy="' + last[1].toFixed(1) + '" r="3"/>' +
      "</svg>";
  }

  function barChart(values) {
    const w = 320, h = 120, pad = 10;
    if (!values || !values.length) return emptyChart();
    const max = Math.max(1, ...values);
    const gap = 6;
    const barWidth = (w - pad * 2 - gap * (values.length - 1)) / values.length;
    const bars = values.map((value, index) => {
      const height = Math.max(2, (value / max) * (h - pad * 2));
      const x = pad + index * (barWidth + gap);
      return '<rect class="bar-rect" x="' + x.toFixed(1) + '" y="' + (h - pad - height).toFixed(1) + '" width="' + barWidth.toFixed(1) + '" height="' + height.toFixed(1) + '" rx="3"><title>' + value + "</title></rect>";
    }).join("");
    return '<svg viewBox="0 0 320 120" preserveAspectRatio="none">' + bars + "</svg>";
  }

  function emptyChart() {
    return '<svg viewBox="0 0 320 120"><text x="160" y="64" text-anchor="middle" class="chart-empty">' + t("chart_empty") + "</text></svg>";
  }

  function redrawCharts() {
    const values = state.orbsHistory.map((entry) => entry.value);
    const chart = $("#orbs-chart");
    const pageChart = $("#orbs-page-chart");
    if (chart) chart.innerHTML = lineChart(values);
    if (pageChart) pageChart.innerHTML = lineChart(values);
    const tag = $("#orbs-chart-tag");
    if (tag) tag.textContent = values.length ? fmt.format(values[values.length - 1]) : "0";
  }

  function renderStats() {
    const sessions = state.sessions;
    const totalOrbs = sessions.reduce((sum, session) => sum + (session.orbsGained || 0), 0);
    const totalQuests = sessions.reduce((sum, session) => sum + (session.questsDone || 0), 0);
    const totalFailures = sessions.reduce((sum, session) => sum + (session.failures || 0), 0);
    const set = (id, value) => { const el = document.getElementById(id); if (el) el.textContent = value; };
    set("stats-sessions", String(sessions.length));
    set("stats-orbs-gained", fmt.format(totalOrbs));
    set("stats-quests-done", String(totalQuests));
    set("stats-failures", String(totalFailures));
    const recent = sessions.slice(0, 10).reverse();
    const orbsChart = $("#stats-orbs-chart");
    const questsChart = $("#stats-quests-chart");
    if (orbsChart) orbsChart.innerHTML = barChart(recent.map((session) => session.orbsGained || 0));
    if (questsChart) questsChart.innerHTML = barChart(recent.map((session) => session.questsDone || 0));
    const distribution = $("#stats-distribution");
    if (distribution) {
      distribution.innerHTML = "";
      const buckets = { available: 0, running: 0, done: 0, unavailable: 0, error: 0 };
      for (const quest of state.quests) {
        const bucket = questBucket(quest);
        buckets[bucket] = (buckets[bucket] || 0) + 1;
      }
      const total = Math.max(1, state.quests.length);
      const labels = { available: "filter_available", running: "filter_running", done: "filter_done", unavailable: "filter_unavailable", error: "filter_error" };
      for (const key of Object.keys(buckets)) {
        const row = document.createElement("div");
        row.className = "dist-row";
        const label = document.createElement("span");
        label.className = "dist-label";
        label.textContent = t(labels[key]);
        const track = document.createElement("div");
        track.className = "dist-track";
        const fill = document.createElement("div");
        fill.className = "dist-fill";
        fill.style.width = (buckets[key] / total) * 100 + "%";
        track.appendChild(fill);
        const value = document.createElement("span");
        value.className = "dist-value";
        value.textContent = String(buckets[key]);
        row.append(label, track, value);
        distribution.appendChild(row);
      }
    }
  }

  function updateRunPause() {
    const label = $("#btn-pause-label");
    if (label) label.textContent = state.paused ? t("action_resume") : t("action_pause");
    const button = $("#btn-pause");
    if (button) button.classList.toggle("active", state.paused);
  }

  function setRunning(value) {
    state.running = value;
    $("#btn-start").disabled = value;
    $("#btn-stop").disabled = !value;
    $("#btn-skip").disabled = !value;
    $("#btn-pause").disabled = !value;
    $("#btn-repair").disabled = value;
    const connDot = $("#conn-dot");
    if (connDot) connDot.classList.toggle("online", value);
    const connText = $("#conn-text");
    if (connText) connText.textContent = value ? t("conn_online") : t("conn_offline");
    if (value) {
      startSession();
      if (state.phase === "idle" || state.phase === "stopped") setPhase("starting");
    } else {
      endSession();
      state.paused = false;
      updateRunPause();
      if (state.phase === "farming" || state.phase === "paused") setPhase("stopped");
    }
  }

  function tickUptime() {
    const uptime = $("#dash-uptime");
    if (!uptime) return;
    if (state.session) uptime.textContent = fmtDuration((Date.now() - state.session.startedAt) / 1000);
    else if (state.sessions[0]) uptime.textContent = fmtDuration((state.sessions[0].durationMs || 0) / 1000);
    else uptime.textContent = "—";
  }
  const LEVELS = {
    accepted: "ok", claimed: "ok", quest_done: "ok",
    accept_failed: "err", claim_giveup: "err", captcha: "err", scan_error: "err", crashed: "err",
    modules_failed: "err", api_unusable: "err", inject_failed: "err", attach_failed: "err", no_discord: "err",
    quest_skipped: "warn", quest_later: "warn", claim_retry: "warn", unsupported: "warn", reinject_failed: "warn", quest_gaveup: "warn"
  };

  function eventArgs(payload) {
    switch (payload.ev) {
      case "progress": return [payload.quest, payload.done, payload.need];
      case "accept_failed":
      case "claim_retry":
      case "captcha":
      case "quest_skipped":
      case "quest_later":
      case "quest_gaveup": return [payload.quest, payload.why];
      case "attach_failed":
      case "inject_failed":
      case "crashed":
      case "reinject_failed":
      case "scan_error": return [payload.why];
      case "modules_failed": return [payload.missing];
      case "retrying_discord": return [payload.tries];
      case "quest_start": return [payload.quest, payload.task];
      case "unsupported": return [payload.quest];
      default: return [payload.quest].filter((value) => value != null);
    }
  }

  function renderProgress(payload) {
    if (!payload) return;
    const need = Number(payload.need) || 0;
    const done = Number(payload.done) || 0;
    setPercent(need > 0 ? (done / need) * 100 : 0);
    $("#current-quest").textContent = payload.quest || "—";
    $("#current-progress").textContent = t("progress_seconds", Math.round(done), Math.round(need));
    const elapsed = Number(payload.elapsed) || 0;
    const eta = done > 0 && elapsed > 0 && need > done ? Math.round((elapsed * (need - done)) / done) : 0;
    $("#current-eta").textContent = eta > 0 ? t("eta", fmtDuration(eta)) : "";
  }

  function onEvent(payload) {
    if (!payload || !payload.ev) return;
    const ev = payload.ev;
    if (ev === "started") setPhase(state.paused ? "paused" : "farming");
    if (ev === "stopped") setPhase("stopped");
    if (["crashed", "modules_failed", "api_unusable", "inject_failed", "attach_failed", "no_discord"].includes(ev)) setPhase("error");
    if (state.session) {
      if (ev === "quest_done") state.session.questsDone += 1;
      if (["accept_failed", "claim_giveup", "crashed", "scan_error"].includes(ev)) state.session.failures += 1;
      if (ev === "quest_done" || ev === "quest_skipped") state.session.questsProcessed += 1;
    }
    if (ev === "quest_done") notify("quest", "quest_done_" + (payload.quest || ""), t("notif_quest_done_title"), payload.quest || "", "success");
    if (["crashed", "modules_failed", "api_unusable", "attach_failed", "inject_failed"].includes(ev)) {
      notify("errors", "error_" + ev, t("notif_error_title"), t("ev_" + ev, ...eventArgs(payload)), "error");
    }
    const key = "ev_" + ev;
    const text = t(key, ...eventArgs(payload));
    pushLine(text === key ? ev : text, LEVELS[ev] || "", lineDetails(payload));
  }

  function onQuests(list) {
    if (!Array.isArray(list)) return;
    const known = state.knownQuestIds;
    const hadKnown = known.size > 0;
    let newOnes = 0;
    for (const quest of list) {
      if (quest && quest.id && !known.has(quest.id)) {
        known.add(quest.id);
        newOnes += 1;
      }
    }
    if (hadKnown && newOnes > 0) notify("newQuest", "new_quest", t("notif_new_quest_title"), t("notif_new_quest_body", newOnes), "info");
    state.quests = list;
    renderQuests();
    renderStats();
  }

  async function runDiagnostics() {
    const list = $("#diagnose-list");
    if (!list) return;
    list.innerHTML = "";
    const loading = document.createElement("p");
    loading.className = "muted-line";
    loading.textContent = t("diagnose_running");
    list.appendChild(loading);
    let checks = [];
    try {
      if (window.alya && window.alya.diagnose) checks = await window.alya.diagnose();
    } catch (_) {}
    list.innerHTML = "";
    if (!checks || !checks.length) {
      const empty = document.createElement("p");
      empty.className = "muted-line";
      empty.textContent = t("diagnose_unavailable");
      list.appendChild(empty);
      return;
    }
    for (const check of checks) {
      const item = document.createElement("div");
      item.className = "diag-item" + (check.ok ? "" : " bad");
      const icon = document.createElement("span");
      icon.className = "diag-icon";
      icon.textContent = check.ok ? "✓" : "!";
      const body = document.createElement("div");
      body.className = "diag-body";
      const strong = document.createElement("strong");
      strong.textContent = t("diag_" + check.id + "_title");
      const desc = document.createElement("span");
      desc.textContent = t("diag_" + check.id + "_desc") + (check.detail ? " (" + check.detail + ")" : "");
      body.append(strong, desc);
      if (!check.ok) {
        const fix = document.createElement("em");
        fix.textContent = t("diag_" + check.id + "_fix");
        body.appendChild(fix);
      }
      item.append(icon, body);
      list.appendChild(item);
    }
  }

  function snapshotData() {
    return { app: "Alya", savedAt: new Date().toISOString(), settings: state.settings, goal: state.goal, orbsBase: state.baseOrbs, sessions: state.sessions, orbsHistory: state.orbsHistory };
  }

  function downloadJson(data, name) {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = name;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  function applyData(data) {
    if (!data || typeof data !== "object") throw new Error("invalid");
    if (data.settings) {
      state.settings = Object.assign({}, DEFAULT_SETTINGS, data.settings);
      state.settings.notifications = Object.assign({}, DEFAULT_SETTINGS.notifications, data.settings.notifications || {});
      saveSettings();
    }
    if (Number.isFinite(Number(data.goal))) { state.goal = Number(data.goal); store.set("goal", state.goal); }
    if (Number.isFinite(Number(data.orbsBase))) { state.baseOrbs = Number(data.orbsBase); store.set("orbsBase", state.baseOrbs); }
    if (Array.isArray(data.sessions)) { state.sessions = data.sessions; store.set("sessions", state.sessions); }
    if (Array.isArray(data.orbsHistory)) { state.orbsHistory = data.orbsHistory; store.set("orbsHistory", state.orbsHistory); }
    applyTheme();
    applyLang();
    renderHistory();
    renderStats();
    renderOrbsHistory();
    redrawCharts();
  }

  function readFile(input, callback) {
    const file = input.files && input.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try { callback(JSON.parse(String(reader.result))); } catch (_) { toast(t("toast_import_failed")); }
      input.value = "";
    };
    reader.readAsText(file);
  }

  function saveBaseOrbs() {
    const value = Math.max(0, Math.floor(Number($("#orbs-base-input").value) || 0));
    state.baseOrbs = value;
    state.claimedAtStart = Number(state.orbs.current) || 0;
    store.set("orbsBase", value);
    addOrbsHistory(value, "manual");
    renderOrbs();
    toast(t("toast_saved"));
  }

  function saveGoal() {
    state.goal = Math.max(0, Math.floor(Number($("#orbs-goal-input").value) || 0));
    store.set("goal", state.goal);
    renderGoal();
    toast(t("toast_goal_saved"));
  }

  let toastTimer = null;
  function toast(text) {
    const el = $("#toast");
    if (!el) return;
    el.textContent = text;
    el.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add("hidden"), 2200);
  }
  function setLang(lang) {
    state.lang = lang === "en" ? "en" : "pt";
    state.settings.lang = state.lang;
    saveSettings();
    applyLang();
  }

  function bind() {
    $$(".nav-item").forEach((button) => button.addEventListener("click", () => showView(button.dataset.view)));
    $("#btn-settings-shortcut").addEventListener("click", () => showView("settings"));
    $("#btn-github").addEventListener("click", () => window.alya.openExternal("https://github.com/alyacombed"));
    $("#lang-btn").addEventListener("click", () => setLang(state.lang === "pt" ? "en" : "pt"));
    $("#btn-min").addEventListener("click", () => window.alya.minimize());
    $("#btn-close").addEventListener("click", () => window.alya.close());

    $("#btn-start").addEventListener("click", () => {
      setPhase("starting");
      $("#btn-start").classList.add("loading");
      window.alya.start();
      setTimeout(() => $("#btn-start").classList.remove("loading"), 6000);
    });
    $("#btn-pause").addEventListener("click", async () => {
      if (!state.running) return;
      if (state.paused) {
        await window.alya.resume();
        state.paused = false;
        setPhase("farming");
        notify("session", "session_resume", t("notif_session_resume_title"), "", "info");
      } else {
        await window.alya.pause();
        state.paused = true;
        setPhase("paused");
        notify("session", "session_pause", t("notif_session_pause_title"), "", "info");
      }
      updateRunPause();
    });
    $("#btn-stop").addEventListener("click", () => { if (window.confirm(t("confirm_stop"))) window.alya.stop(); });
    $("#btn-skip").addEventListener("click", () => window.alya.skip());
    $("#btn-repair").addEventListener("click", () => {
      setPhase("starting");
      $("#btn-repair").classList.add("loading");
      window.alya.repair();
      setTimeout(() => $("#btn-repair").classList.remove("loading"), 6000);
    });
    $("#btn-diagnose").addEventListener("click", () => { $("#diagnose").classList.remove("hidden"); runDiagnostics(); });
    $("#diagnose-close").addEventListener("click", () => $("#diagnose").classList.add("hidden"));
    $("#diagnose-run").addEventListener("click", runDiagnostics);

    $("#console-pause").addEventListener("click", toggleConsolePause);
    $("#console-export").addEventListener("click", exportLog);
    $("#btn-copy").addEventListener("click", copyLog);
    $("#btn-clear").addEventListener("click", clearLog);
    $("#console-search").addEventListener("input", (event) => { state.consoleSearch = event.target.value; applyFilters(); });
    $("#console-level").addEventListener("change", (event) => { state.consoleLevel = event.target.value; applyFilters(); });
    $$("#view-console .filter[data-filter]").forEach((button) => button.addEventListener("click", () => {
      state.consoleFilter = button.dataset.filter;
      $$("#view-console .filter[data-filter]").forEach((other) => other.classList.toggle("active", other === button));
      applyFilters();
    }));

    $("#quest-search").addEventListener("input", (event) => { state.questSearch = event.target.value; renderQuests(); });
    $("#btn-quest-refresh").addEventListener("click", () => renderQuests());
    $$("#quest-filters .chip").forEach((button) => button.addEventListener("click", () => {
      state.questFilter = button.dataset.qfilter;
      $$("#quest-filters .chip").forEach((other) => other.classList.toggle("active", other === button));
      renderQuests();
    }));

    $("#orbs-base-save").addEventListener("click", saveBaseOrbs);
    $("#orbs-base-input").addEventListener("keydown", (event) => { if (event.key === "Enter") saveBaseOrbs(); });
    $("#orbs-goal-save").addEventListener("click", saveGoal);
    $("#orbs-goal-input").addEventListener("keydown", (event) => { if (event.key === "Enter") saveGoal(); });
    $("#btn-clear-orbs-history").addEventListener("click", () => {
      if (!window.confirm(t("confirm_clear"))) return;
      state.orbsHistory = [];
      store.set("orbsHistory", []);
      renderOrbsHistory();
      redrawCharts();
    });

    $$("#history-filters .filter").forEach((button) => button.addEventListener("click", () => {
      state.historyRange = button.dataset.range === "all" ? "all" : Number(button.dataset.range);
      $$("#history-filters .filter").forEach((other) => other.classList.toggle("active", other === button));
      renderHistory();
    }));
    $("#btn-clear-history").addEventListener("click", () => {
      if (!window.confirm(t("confirm_clear"))) return;
      state.sessions = [];
      store.set("sessions", []);
      renderHistory();
      renderStats();
    });

    $("#btn-notifications").addEventListener("click", () => {
      $("#notif-drawer").classList.toggle("hidden");
      state.unread = 0;
      renderNotifications();
    });
    $("#notif-close").addEventListener("click", () => $("#notif-drawer").classList.add("hidden"));
    $("#notif-clear").addEventListener("click", () => { state.notifications = []; state.unread = 0; store.set("notifications", []); renderNotifications(); });

    $$("#theme-choices [data-theme-choice]").forEach((button) => button.addEventListener("click", () => { state.settings.theme = button.dataset.themeChoice; saveSettings(); applyTheme(); }));
    $$("#accent-choices [data-accent]").forEach((button) => button.addEventListener("click", () => { state.settings.accent = button.dataset.accent; saveSettings(); applyTheme(); }));
    $$("#density-choices [data-density-choice]").forEach((button) => button.addEventListener("click", () => { state.settings.density = button.dataset.densityChoice; saveSettings(); applyTheme(); }));
    $("#set-motion").addEventListener("change", (event) => { state.settings.animations = event.target.checked; saveSettings(); applyTheme(); });
    $("#set-lang").addEventListener("change", (event) => setLang(event.target.value));
    for (const id of ["enabled", "session", "quest", "errors", "newQuest"]) {
      const key = id === "enabled" ? "enabled" : id;
      $("#set-notif-" + id).addEventListener("change", (event) => { state.settings.notifications[key] = event.target.checked; saveSettings(); });
    }
    $("#btn-open-data").addEventListener("click", async () => { const ok = window.alya.openData ? await window.alya.openData() : false; if (!ok) toast(t("toast_open_failed")); });
    $("#btn-export-settings").addEventListener("click", () => { downloadJson({ settings: state.settings }, "alya-settings.json"); toast(t("toast_exported")); });
    $("#btn-backup").addEventListener("click", () => { downloadJson(snapshotData(), "alya-backup.json"); toast(t("toast_exported")); });
    $("#btn-import-settings").addEventListener("click", () => $("#import-file").click());
    $("#btn-restore").addEventListener("click", () => $("#restore-file").click());
    $("#import-file").addEventListener("change", (event) => readFile(event.target, (data) => { applyData(data); toast(t("toast_imported")); }));
    $("#restore-file").addEventListener("change", (event) => readFile(event.target, (data) => { applyData(data); toast(t("toast_restored")); }));
    $("#btn-reset-settings").addEventListener("click", () => {
      if (!window.confirm(t("confirm_reset"))) return;
      state.settings = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
      state.sessions = [];
      state.orbsHistory = [];
      state.notifications = [];
      state.unread = 0;
      state.goal = 0;
      state.baseOrbs = 0;
      for (const key of ["settings", "sessions", "orbsHistory", "notifications", "goal", "orbsBase"]) store.remove(key);
      applyTheme();
      applyLang();
      renderHistory();
      renderStats();
      renderNotifications();
      renderOrbsHistory();
      redrawCharts();
      toast(t("toast_reset"));
    });

    $("#fin-ok").addEventListener("click", () => $("#finish").classList.add("hidden"));
    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { if (state.settings.theme === "auto") applyTheme(); });
  }

  async function init() {
    state.settings = loadSettings();
    state.lang = state.settings.lang === "en" ? "en" : "pt";
    state.baseOrbs = Math.max(0, Math.floor(Number(store.get("orbsBase", 0)) || 0));
    state.goal = Math.max(0, Math.floor(Number(store.get("goal", 0)) || 0));
    state.sessions = store.get("sessions", []) || [];
    state.orbsHistory = store.get("orbsHistory", []) || [];
    state.notifications = store.get("notifications", []) || [];
    applyTheme();
    applyLang();
    bind();
    const baseInput = $("#orbs-base-input");
    if (baseInput) baseInput.value = String(state.baseOrbs);
    tickUptime();
    setInterval(tickUptime, 1000);
    redrawCharts();

    if (!window.alya) {
      pushLine(t("console_empty"), "debug");
      return;
    }

    window.alya.onEvent(onEvent);
    if (window.alya.onLog) window.alya.onLog((message) => pushLine(String(message), "debug"));
    if (window.alya.onSay) {
      window.alya.onSay((payload) => {
        if (!payload) return;
        const level = payload.level === "err" ? "err" : payload.level === "warn" ? "warn" : "";
        let text = t(payload.key, ...(payload.args || []));
        if (text === payload.key && payload.args && payload.args.length) text += " " + payload.args.join(" ");
        pushLine(text, level);
      });
    }
    window.alya.onTally((payload) => { if (payload) { state.tally = payload; renderTally(); } });
    window.alya.onProgress((payload) => { if (payload) { state.progress = payload; renderProgress(payload); renderQuests(); } });
    window.alya.onOrbs((payload) => {
      if (!payload) return;
      const engineCurrent = Number(payload.current) || 0;
      if (state.claimedAtStart === null) state.claimedAtStart = engineCurrent;
      if (state.session && state.session.orbsStart == null) state.session.orbsStart = payload.account != null ? Number(payload.account) : engineCurrent;
      state.orbs = payload;
      if (payload.account != null && Number(payload.account) !== state.lastAccount) {
        state.lastAccount = Number(payload.account);
        addOrbsHistory(state.lastAccount, "discord");
      }
      renderOrbs();
    });
    window.alya.onQuests(onQuests);
    window.alya.onDone((payload) => {
      setPhase("done");
      $("#fin-text").textContent = t("finish_text", (payload && payload.done) || 0, (payload && payload.manual) || 0);
      $("#fin-orbs").textContent = fmt.format(state.display.projected || 0);
      $("#finish").classList.remove("hidden");
      notify("session", "session_done", t("notif_session_done_title"), "", "success");
    });
    window.alya.onPhase((payload) => {
      const phase = typeof payload === "string" ? payload : payload && payload.phase;
      if (phase) setPhase(PHASE_MAP[phase] || phase);
    });
    window.alya.onRunning((payload) => setRunning(typeof payload === "boolean" ? payload : !!(payload && payload.running)));
    try {
      const version = await window.alya.getVersion();
      if (version) {
        $("#version").textContent = "v" + version;
        $("#set-version").textContent = "v" + version;
      }
    } catch (_) {}
  }

  init();
})();