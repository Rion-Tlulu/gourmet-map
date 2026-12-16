import {
  C,
  S,
  A,
  M,
  Q,
  D,
  I,
  state as s,
  actions as a,
  current,
  matches,
  main,
  el,
  button,
  primary,
  icon,
  page,
  h,
  artwork,
  panel,
  group,
  row,
  para,
  note,
  message,
  appearance,
  toast,
  run,
} from "./ui.js";
import { discovery, list, mountMap, draw, compare } from "./discovery.js";
import { detailPages, shopView } from "./shop.js";
import { filters, filterPages } from "./filters.js";
import { locations, locationPages } from "./locations.js";
import { settings, settingsPages } from "./settings.js";
import { watchUpdates } from "./pwa.js";

const header = document.querySelector("header");
const bottom = document.querySelector(".bottom");
const mobile = matchMedia("(max-width: 760px)");
const demo = S.isDemo;
let request,
  statusRequest,
  expiry,
  lastAttempt = 0;
const browsing = ["results", "map"];
const settingsArea = (p) => settingsPages.includes(p) || ["storageError", "fileError"].includes(p);
const maintain = () => s.status?.status === "maintenance" || s.status?.maintenance?.active;

function chrome(p) {
  const brand = el("a.brand", el(".logo", icon("utensils")), "グルメマップ");
  brand.href = "#results";
  brand.onclick = (event) => {
    event.preventDefault();
    go("results");
  };
  const nav = (name, label, target, active) => {
    const b = button(label, name, target, active ? "active" : "");
    if (active) b.setAttribute("aria-current", "page");
    return b;
  };
  const place = locationPages.includes(p) && !["choose", "temporary"].includes(p);
  const search = !place && !settingsArea(p);
  const map = ["map", "around"].includes(p);
  const compact = p === "guide" || maintain();
  document.body.classList.toggle("is-guide", p === "guide");
  bottom.hidden = compact;
  const mode = demo()
    ? el(
        ".mode",
        el("b", "デモ・架空データ"),
        button("通常に戻る", "undo-2", () => switchMode(false)),
      )
    : button("デモを試す", "play", "demo", "try");
  header.replaceChildren(
    el(
      ".head",
      brand,
      maintain()
        ? el("strong.end", "サービス停止中")
        : compact
          ? button("スキップ", null, "results", "plain", "chevron-right")
          : [
              mode,
              el(
                "nav.nav",
                nav("search", "お店を探す", "results", search),
                nav("map-pin", "地点管理", "locations", place),
                nav("settings", "設定", "settings", settingsArea(p)),
              ),
            ],
    ),
  );
  bottom.replaceChildren(
    nav("list", "一覧", "results", search && !map),
    nav("map", "地図", "map", map),
    nav("map-pin", "地点", "locations", place),
    nav("settings", "設定", "settings", settingsArea(p)),
  );
}
function guide() {
  const picture = el(
    "picture",
    Object.assign(el("source"), {
      media: "(max-width:760px)",
      srcset: "./assets/images/storefront-mobile.png",
    }),
    Object.assign(el("img"), { src: "./assets/images/storefront.png", alt: "" }),
  );
  return el(
    ".guide",
    picture,
    el(
      "article",
      el("h1", "近くのお店を探そう"),
      [
        ["地点を選ぶ", "駅名や住所、現在地から探せます。"],
        ["条件で絞り込む", "ジャンルや徒歩時間を選べます。"],
        ["お店を比べる", "気になるお店を最大3店まで比較できます。"],
      ].map(([title, body], i) =>
        el(".step", el("strong", i + 1), el("div", el("b", title), el("span", body))),
      ),
      el(".guide-buttons", primary("お店を探す", "search", "results"), button("デモを試す", null, "demo")),
    ),
  );
}
function demoIntro() {
  const start = (target) => () => switchMode(true, target);
  return page(
    "デモモード",
    panel(
      artwork(),
      el("h3", "架空のお店で試せます"),
      para("地点の登録は不要です。サンプルの街で、お店探しから比較までを体験できます。"),
    ),
    panel(
      h("play", "デモで試せること"),
      group(
        row("search", "条件を絞って検索", start("filters")),
        row("map", "地図で店舗を確認", start("map")),
        row("square-check", "お店を比較・抽選", start("results")),
        row("chart-column", "検索結果を集計", start("stats")),
      ),
      note("現在地や外部サービスは使用しません。通常モードの登録地点や設定はそのままです。"),
      primary("デモを始める", "play", start("results")),
      button("通常モードのまま使う", "arrow-left", "results"),
    ),
  );
}
function errorPage(code) {
  const retry = primary("再試行する", "refresh-cw", () => search(true));
  const trial = primary("デモを試す", "play", "demo");
  const errors = {
    offline: [
      "オフライン",
      "wifi-off",
      "インターネットに接続できません",
      "通常の店舗検索と地図の読み込みを一時停止しています。接続が戻ると自動更新を再開します。",
      "読み込み済みのデモでは、架空の地図や店舗を使って比較や集計を試せます。",
      primary("デモで探す", "play", "demo"),
      button("接続を確認", "refresh-cw", () =>
        navigator.onLine ? go("results") : toast("接続できません。"),
      ),
    ],
    error: [
      "店舗情報の取得エラー",
      "cloud-alert",
      "店舗情報を取得できませんでした",
      "通信が一時的に不安定になっています。接続を確認してからもう一度お試しください。",
      "登録地点や検索条件は保持されています。",
      retry,
      button("デモを試す", "play", "demo"),
    ],
    limited: [
      "本日の利用上限",
      "clock",
      "本日の店舗検索は終了しました",
      "本日の検索可能回数に達しました。明日以降、もう一度お試しください。",
      "架空の店舗を使ったデモは引き続き利用できます。",
      trial,
      button("登録地点を確認", "map-pin", "locations"),
    ],
    partial: [
      "一部データの取得失敗",
      "triangle-alert",
      "一部の情報を取得できませんでした",
      "一部のお店が表示されていません。",
      "一覧、比較、集計には取得できたお店だけが含まれます。",
      primary("再取得する", "refresh-cw", () => search(true)),
      button("取得できたお店を見る", "list", "results"),
    ],
    maintenance: [
      "メンテナンス",
      "wrench",
      "ただいまサービスを停止しています",
      s.status?.maintenance?.message ||
        "メンテナンス中のため、すべての機能を一時停止しています。時間をおいて再度アクセスしてください。",
      "",
      primary("サービスの状態を確認", "refresh-cw", checkStatus),
    ],
    storageError: [
      "保存容量の不足",
      "database",
      "この端末に保存できませんでした",
      "ブラウザの保存容量と保存の許可を確認し、不要な地点やプリセットを整理してから再度お試しください。",
      "保存済みのデータは変更されていません。",
      primary("保存データを管理", "settings", "settings"),
      button("バックアップする", "download", "backup"),
    ],
    fileError: [
      "復元ファイルのエラー",
      "file-warning",
      "ファイルを読み込めませんでした",
      "形式が正しくないか、必要な項目が不足しています。グルメマップから保存した5MB以内のJSONファイルを選んでください。",
      "この端末のデータは変更されていません。",
      primary("ファイルを選び直す", "folder-open", "restore"),
      button("設定に戻る", "arrow-left", "settings"),
    ],
  };
  const [title, name, heading, body, tip, ...buttons] = errors[code] || errors.error;
  const parent = settingsArea(code)
    ? ["settings", "設定に戻る"]
    : code === "maintenance"
      ? ["news", "お知らせ"]
      : [];
  return page(title, message(name, heading, para(body), tip && note(tip), buttons), null, ...parent);
}
function view(p) {
  if (p === "guide") return guide();
  if (p === "demo") return demoIntro();
  if (settingsPages.includes(p)) return settings(p);
  if (locationPages.includes(p)) return locations(p);
  if (filterPages.includes(p)) return filters(p);
  if (detailPages.includes(p)) return shopView(p, s.shop, compare);
  if (p === "results") return list();
  return discovery(p) || errorPage(p);
}
function cleanup() {
  s.detachPins?.();
  s.detachPins = null;
  M.hideRestaurants();
  M.hideLocationPicker();
  M.hideLocationOverview();
  M.hideDetail();
}
function render(reset = false) {
  const p = s.page;
  const focused = main.contains(document.activeElement)
    ? [...main.querySelectorAll("button")].indexOf(document.activeElement)
    : -1;
  cleanup();
  chrome(p);
  const node = view(p);
  main.replaceChildren(node);
  document.title = (node.querySelector("h1")?.textContent || "店舗一覧") + " | グルメマップ";
  if (reset) {
    main.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  } else if (focused >= 0) main.querySelectorAll("button")[focused]?.focus({ preventScroll: true });
  if (!navigator.onLine && !demo()) return;
  if (!M.isAvailable()) {
    for (const map of document.querySelectorAll(".location-map,.map-frame"))
      map.replaceChildren(note("地図を読み込めませんでした。"));
    return;
  }
  if (document.getElementById("restaurant-map") && (p !== "results" || !mobile.matches)) mountMap();
  if (document.getElementById("location-overview-map"))
    M.showLocationOverview(s.overview, true, p === "range" ? s.mapRadius : C.MAX_RADIUS_M);
  if (document.getElementById("location-map")) M.showLocationPicker(s.candidate, s.pick);
  if (document.getElementById("detail-map")) M.showDetail(current(), s.shop);
}
function go(target, replace = false) {
  let p = target;
  if (maintain() && p !== "news") p = "maintenance";
  if (detailPages.includes(p) && !s.shop) p = "results";
  if (["edit", "delete"].includes(p) && !s.edit) p = "locations";
  if (["register", "around"].includes(p) && !s.candidate) p = "choose";
  if (["editPreset", "deletePreset"].includes(p) && !s.preset) p = "presets";
  if (p === "demo" && demo()) p = "results";
  if (p === "maintenance" && !maintain()) p = "status";
  if (!current() && [...browsing, ...filterPages, "stats", "compare", "comparison", "random"].includes(p))
    p = "choose";
  if (!demo() && !navigator.onLine && ["choose", "results", "map", "around", "route"].includes(p))
    p = "offline";
  if (p === "comparison" && s.selected.length < 2) p = "compare";
  if (p === "random" && !matches().length) p = "results";
  if (["stats", "compare", ...filterPages].includes(p) && !s.result && !s.loading) p = "results";
  if (!demo() && !navigator.onLine && browsing.includes(p)) p = "offline";
  if (browsing.includes(p) && !s.result && !s.loading && current() && (demo() || navigator.onLine))
    return search(false, p, replace);
  const returning = detailPages.includes(s.page) && s.returnTo === p;
  if (p === "random" && !returning) draw();
  if (filterPages.includes(p) && !filterPages.includes(s.page) && !(returning && s.draft)) {
    s.draft = structuredClone(s.filters);
    s.preset = null;
    s.editingPreset = false;
  }
  if (p === "presets") s.editingPreset = false;
  if (p === "restore" || s.page === "restore") s.backup = null;
  if (["appearance", "refresh"].includes(p)) s.settings = S.load().appSettings;
  if (p === "choose" || p === "locations") {
    if (p !== "locations" || s.page !== "edit") s.place = current();
    s.edit = null;
    s.placeDraft = null;
  }
  if (p === "temporary" || p === "add") {
    s.edit = null;
    s.placeDraft = null;
    s.registering = p === "add";
    s.query = "";
    s.method = "address";
    s.candidates = [];
  }
  if (["address", "coordinates", "picker"].includes(p)) {
    s.candidates = [];
    s.candidate = (s.placeDraft && (s.page === "picker" ? s.candidate : s.placeDraft.place)) ||
      s.edit ||
      current() || { ...C.DEFAULT_CENTER, label: "地図の中心", source: "map" };
  }
  if (p === "map" && !returning) s.shop = matches()[0];
  if (p !== "stats") s.metricMenu = false;
  if (p === "results" && !returning) s.returnTo = null;
  s.page = p;
  if (location.hash !== "#" + p) history[replace ? "replaceState" : "pushState"](null, "", "#" + p);
  render(true);
  if (returning && s.returnScroll) window.scrollTo(0, s.returnScroll);
  if (p === "status" || (["settings", "news"].includes(p) && !s.status)) checkStatus();
}
function updateMatches() {
  s.limit = C.DISPLAY_COUNT;
  s.selected = I.select(matches(), s.selected).map((shop) => shop.id);
}
function apply(filters) {
  if (current()?.id && !s.temporary) S.saveFilters(current().id, filters);
  s.filters = structuredClone(filters);
  updateMatches();
  go("results");
}
function resetSession(place = null) {
  request?.abort();
  clearTimeout(expiry);
  lastAttempt = 0;
  Object.assign(s, {
    temporary: place,
    loading: false,
    result: null,
    selected: [],
    shop: null,
    lastId: null,
    place: null,
    edit: null,
    preset: null,
    candidate: null,
    placeDraft: null,
    paused: false,
    returnTo: null,
    limit: C.DISPLAY_COUNT,
  });
  s.filters = current()?.id && !place ? S.getFilters(current().id) : S.defaultFilters();
}
function switchMode(enabled, target = "results") {
  statusRequest?.abort();
  s.status = null;
  s.favorites.clear();
  s.query = "";
  s.candidates = [];
  s.presetName = "";
  s.draft = null;
  s.registering = false;
  const settings = enabled ? S.load().appSettings : null;
  const data = enabled ? D.initialData() : null;
  if (data)
    Object.assign(data.appSettings, settings, {
      activeLocationId: data.locations[0].id,
      autoRefreshEnabled: false,
    });
  S.setDemo(data);
  resetSession();
  appearance(S.load().appSettings);
  if (enabled) s.result = D.nearby(current());
  go(target);
  if (!enabled && navigator.onLine) checkStatus();
}
async function search(force = false, target = "results", replace = false, background = false) {
  const origin = current();
  if (!origin || (!demo() && !navigator.onLine)) return go("results");
  request?.abort();
  const controller = (request = new AbortController());
  lastAttempt = Date.now();
  s.loading = true;
  if (!background) go(target, replace);
  const result = demo()
    ? D.nearby(origin)
    : await Q.fetchNearby(origin, { force, signal: controller.signal });
  if (controller.signal.aborted) return;
  s.loading = false;
  const visible = browsing.includes(s.page);
  if (result.errorCode && !result.shops.length && result.errorCode !== "ERR_PARTIAL") {
    const problem =
      { ERR_RATE_LIMIT: "limited", ERR_MAINTENANCE: "maintenance", ERR_OFFLINE: "offline" }[
        result.errorCode
      ] || "error";
    s.paused = problem !== "error";
    if (problem === "maintenance") s.status = { status: "maintenance" };
    if (visible || problem === "maintenance") go(problem, true);
    else toast("店舗情報を取得できませんでした。");
    return;
  }
  if (!demo() && Date.now() - Date.parse(result.fetchedAt) >= C.DATA_TTL_MS) {
    if (visible) go("error", true);
    return;
  }
  s.result = result;
  s.paused = false;
  updateMatches();
  clearTimeout(expiry);
  if (!demo())
    expiry = setTimeout(expire, Math.max(0, Date.parse(result.fetchedAt) + C.DATA_TTL_MS - Date.now() + 10));
  if (!visible) {
    if (["stats", "compare", "comparison", "refresh", ...filterPages].includes(s.page)) render();
    return;
  }
  if (!result.complete) go("partial", true);
  else {
    if (s.page === "map") s.shop = matches()[0];
    render();
  }
}
function expire() {
  if (demo() || !s.result || Date.now() - Date.parse(s.result.fetchedAt) < C.DATA_TTL_MS) return;
  s.result = s.shop = null;
  s.selected = [];
  if (!settingsArea(s.page) && !locationPages.includes(s.page) && s.page !== "guide") go("error", true);
}
async function checkStatus() {
  if (demo() || !navigator.onLine) return;
  statusRequest?.abort();
  const controller = (statusRequest = new AbortController());
  try {
    const status = await A.getStatus({ signal: controller.signal });
    if (controller.signal.aborted) return;
    s.status = status;
    if (maintain()) {
      request?.abort();
      s.loading = false;
      return go("maintenance", true);
    }
    if (s.page === "maintenance") return go("results", true);
    if (status.status === "online") s.paused = false;
  } catch {
    if (controller.signal.aborted) return;
    if (!maintain()) s.status = { status: "unknown", fetchedAt: Date.now() };
    toast("サービスの状態を確認できませんでした。");
  }
  if (["settings", "status", "news"].includes(s.page)) render();
}
function refresh() {
  expire();
  if (
    document.hidden ||
    !navigator.onLine ||
    demo() ||
    s.paused ||
    s.loading ||
    !current() ||
    s.page !== "results"
  )
    return;
  const cfg = S.load().appSettings;
  if (cfg.autoRefreshEnabled && Date.now() - lastAttempt >= cfg.interval * 60000)
    run(() => search(true, "results", true, true));
}
Object.assign(a, { go, render, apply, resetSession, search, switchMode, checkStatus });
function route() {
  const key = location.hash.slice(1);
  if (key === "main" && s.page) return main.focus();
  const routes = [
    "guide",
    "demo",
    "compare",
    "comparison",
    "around",
    "stats",
    "random",
    ...browsing,
    ...locationPages,
    ...filterPages,
    ...settingsPages,
    ...detailPages,
    "error",
    "limited",
    "maintenance",
    "offline",
    "fileError",
    "storageError",
    "partial",
  ];
  const target = key === "data" ? "backup" : key === "pwa" ? "install" : key;
  return go(routes.includes(target) ? target : current() ? "results" : "guide", true);
}
function start() {
  S.allowReadFallback();
  try {
    resetSession();
  } catch {
    main.replaceChildren(
      message(
        "triangle-alert",
        "保存データを読み込めませんでした",
        para("保存形式を確認してください。初期化するとこの端末の登録地点と設定が消去されます。"),
        button("再読み込み", "refresh-cw", () => location.reload()),
        primary("初期化する", "trash-2", () => {
          if (confirm("保存データを初期化しますか？")) {
            S.clear();
            location.reload();
          }
        }),
      ),
    );
    return;
  }
  run(route);
  if (navigator.onLine && !["guide", "status", "demo", "settings", "news", "offline"].includes(s.page))
    checkStatus();
  window.addEventListener("hashchange", () => run(route));
  window.addEventListener("offline", () => {
    if (demo()) return;
    request?.abort();
    s.loading = false;
    if (browsing.includes(s.page)) go("offline", true);
    else render();
  });
  window.addEventListener("online", () => {
    if (s.page === "offline") go("results", true);
    else refresh();
  });
  mobile.addEventListener("change", () => {
    if (s.page === "results") render();
  });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () =>
    appearance(S.load().appSettings),
  );
  document.addEventListener("visibilitychange", refresh);
  setInterval(refresh, 30000);
  watchUpdates();
}
start();
