/**
 * 画面制御（イベント登録・画面切替・各画面の描画）
 *
 * 処理の流れ：
 *   initialize()（ファイル末尾）→ bindEvents() でイベント登録 → navigate() で画面表示
 *   → changeLocation() → fetchRestaurants() で店舗取得 → renderResults()
 *
 * - 画面はハッシュ（#guide・#results など）で切り替える。画面名は PAGES を参照。
 * - 状態は state にまとめて保持する。店舗データは端末に保存せず、24時間で破棄する。
 * - エラーは run() で捕捉し、ERROR_MESSAGES の文言とエラーコードを表示する。
 * 依存モジュールの読み込み順は index.html を参照。
 */
(function (GM) {
  "use strict";

  const C = GM.Config;
  const S = GM.Storage;
  const A = GM.Api;
  const Q = GM.Search;
  const M = GM.Map;
  const UI = GM.UI;

  const { el, icon } = UI;

  const $ = (id) => document.getElementById(id);

  /* ====================================
       00. 定数
    ==================================== */

  // 画面ID（SCR）とページ名
  const HOME_TITLE = document.title;

  const PAGES = Object.freeze({
    results: "検索結果",
    favorites: "お気に入り",
    locations: "登録地点の管理",
    presets: "検索条件のプリセット",
    settings: "設定",
    data: "データ管理",
    status: "お知らせ・システムステータス",
    help: "ヘルプ・FAQ",
    guide: "使い方ガイド",
    compare: "店舗比較",
    stats: "集計・分析",
    pwa: "ホーム画面に追加・オフライン",
    privacy: "プライバシーポリシー",
    licenses: "外部サービス・ライセンス",
    about: "このアプリについて",
  });

  const SOURCE_META = Object.freeze({
    address: { icon: "house", label: "住所" },
    geocoding: { icon: "house", label: "住所" },
    station: { icon: "train-subway", label: "駅名" },
    gps: { icon: "location-crosshairs", label: "現在地" },
    map: { icon: "map-location-dot", label: "地図" },
    manual: { icon: "keyboard", label: "緯度・経度" },
  });

  const QUICK_GENRE_LIMIT = 8;

  const FEATURE_ICONS = Object.freeze({
    lunch: "utensils",
    card: "credit-card",
    parking: "square-parking",
    nonSmoking: "ban-smoking",
    smoking: "smoking",
    barrierFree: "wheelchair",
    privateRoom: "door-closed",
    wifi: "wifi",
    child: "children",
    freeFood: "bowl-food",
    softDrinkPlan: "glass-water",
    tatami: "border-all", horigotatsu: "chair", pet: "paw", english: "language", openAir: "sun",
  });

  const ERROR_MESSAGES = Object.freeze({
    ERR_EXPIRED: "店舗情報の保持期限が過ぎました。店舗一覧を更新してください。",
    ERR_NETWORK:
      "サーバーに接続できませんでした。通信状況を確認して再試行してください。解消しない場合はシステムステータスをご確認ください。",
    ERR_OFFLINE: "オフラインです。インターネット接続を確認してください。",
    ERR_TIMEOUT: "通信がタイムアウトしました。時間をおいて再試行してください。",
    ERR_RATE_LIMIT:
      "利用回数の上限に達したため、取得を一時停止しました。時間をおいて再試行してください。",
    ERR_BUSY: "現在アクセスが集中しています。しばらくしてから再試行してください。",
    ERR_TEMPORARY: "サーバーで一時的な障害が発生しています。時間をおいて再試行してください。",
    ERR_API: "店舗情報サービスから正しい応答を取得できませんでした。",
    ERR_CONFIG: "サーバーの接続設定が完了していないため、現在は利用できません。",
    ERR_PARTIAL: "店舗情報の一部のみ取得しました。取得済みの範囲で表示しています。",
    ERR_INPUT: "入力内容を確認してください。",
    ERR_LOCATION: "地点を取得できませんでした。別の登録方法をお試しください。",
    ERR_COORD_RANGE: "緯度は-90〜90、経度は-180〜180の数値で入力してください。",
    ERR_COORD_AREA: "日本国内の地点を指定してください（対象地域外です）。",
    ERR_GPS_DENIED:
      "位置情報の利用が許可されていません。住所・駅名・地図・緯度経度から登録してください。",
    ERR_GPS_UNAVAILABLE:
      "現在地を取得できませんでした。住所・駅名・地図などから登録してください。",
    ERR_GPS_TIMEOUT:
      "現在地の取得がタイムアウトしました。再試行するか、別の方法で登録してください。",
    ERR_GPS_UNSUPPORTED:
      "この端末・ブラウザでは現在地を取得できません。別の方法で登録してください。",
    ERR_STORAGE: "保存データを処理できませんでした。",
    ERR_STORAGE_FULL:
      "端末の保存容量が不足しています。不要なプリセットや地点を削除するか、バックアップ後にデータを整理してください。",
    ERR_STORAGE_UNAVAILABLE:
      "ブラウザの設定により端末にデータを保存できません。保存を許可するか、通常のウィンドウでご利用ください。",
    ERR_STORAGE_VERSION:
      "このアプリより新しい形式のデータのため読み込めません。アプリを最新版に更新してください。",
    ERR_BACKUP_FORMAT:
      "バックアップファイルの形式が正しくありません。既存データは変更していません。",
    ERR_BACKUP_SIZE: "ファイルサイズが大きすぎます（5MBまで）。",
    ERR_MAINTENANCE: "現在メンテナンス中のため利用できません。",
    ERR_DISABLED: "この機能は現在利用できません。",
    ERR_MAP: "地図を表示できません。一覧表示や座標入力をご利用ください。",
    ERR_SHARE: "共有できませんでした。リンクをコピーしてご利用ください。",
  });

  const RETRYABLE_ERRORS = Object.freeze([
    "ERR_NETWORK",
    "ERR_TIMEOUT",
    "ERR_BUSY",
    "ERR_TEMPORARY",
    "ERR_API",
    "ERR_PARTIAL",
    "ERR_OFFLINE",
  ]);

  // 自動更新を止めるエラー（API-06／ERR_RATE_LIMIT）
  const PAUSE_ERRORS = Object.freeze([
    "ERR_RATE_LIMIT",
    "ERR_MAINTENANCE",
    "ERR_DISABLED",
    "ERR_CONFIG",
  ]);


  /* ====================================
       01. 状態
    ==================================== */

  const state = {
    page: "results",
    view: "list",

    shops: [],
    result: null,
    filtered: [],
    filters: S.defaultFilters(),
    visibleCount: C.DISPLAY_COUNT,

    locationKey: null,

    loading: false,
    progress: null,
    loadError: null,
    controller: null,
    generation: 0,
    lastAttempt: 0,
    refreshPaused: false,

    sessionFavorites: new Map(),
    favoriteResult: null,
    favoriteGenre: null,
    favoriteController: null,
    favoriteGeneration: 0,
    favoriteLoading: false,

    serverStatus: null,
    serverFavoritesEnabled: false,

    editingLocationId: null,
    selectedCandidate: null,
    autoName: "",
    locationMethod: "address",
    locationGeneration: 0,
    locationController: null,

    draft: null,

    currentShop: null,
    sharedShop: null,
    shareTrigger: null,
    shopFavoriteChanged: false,

    editingPreset: null,
    locationOverviewKey: null,

    previewShopId: null,
  };

  const discovery = GM.createDiscovery(state, {
    run, go, hideMapPreview, shopImage, openShop, distanceText, changeLocation, renderResults,
    valid: hasValidData, editor: openLocationEditor, clearError, applyAppearance, renderSettings,
    checkStatus: () => run(() => checkSystemStatus({ silent: true })),
  });

  const themeMedia = matchMedia("(prefers-color-scheme: dark)");
  const wideMedia = matchMedia("(min-width: 1024px) and (min-height: 540px)");
  const phoneMedia = matchMedia("(max-width: 639.98px)");

  /* ====================================
       02. 共通処理
    ==================================== */

  function errorCode(error) {
    return /^ERR_[A-Z_]+$/.test(error?.message) ? error.message : "ERR_UNKNOWN";
  }

  // エラーコード・識別番号を案内し、内部情報は表示しない
  function errorText(error) {
    const code = errorCode(error);

    const message =
      ERROR_MESSAGES[code] || "処理に失敗しました。時間をおいて再試行してください。";

    const ids = [`エラーコード：${code}`];

    if (error?.requestId) {
      ids.push(`識別番号：${error.requestId}`);
    }

    return `${message}（${ids.join("／")}）`;
  }

  function makeError(code, requestId) {
    const error = new Error(code);

    if (requestId) error.requestId = requestId;

    return error;
  }

  function showError(message, options = {}) {
    $("app-error-text").textContent = message;

    const actions = $("app-error-actions");

    actions.replaceChildren();

    if (options.retry) {
      actions.append(
        el(
          "button",
          {
            className: "gm-btn gm-btn-outline gm-btn-sm",
            attrs: { type: "button" },
            on: {
              click: () => {
                clearError();
                run(options.retry);
              },
            },
          },
          icon("rotate"),
          options.retryLabel || "再試行",
        ),
      );
    }

    if (options.action) {
      actions.append(options.action);
    }

    actions.hidden = !actions.childElementCount;

    $("app-error").hidden = false;
  }

  function clearError() {
    $("app-error").hidden = true;
    $("app-error-text").textContent = "";
    $("app-error-actions").replaceChildren();
  }

  function setFieldMessage(id, message, isError = false) {
    const node = $(id);

    node.textContent = message;
    node.classList.toggle("gm-error-text", isError);
    node.classList.toggle("gm-help", !isError);
  }

  async function run(handler) {
    try {
      return await handler();
    } catch (error) {
      if (error?.name === "AbortError") return;

      if (errorCode(error) === "ERR_UNKNOWN") {
        console.error(error);
      }


      const message = errorText(error);

      if (UI.isOpen("location-modal")) {
        setFieldMessage("location-message", message, true);
      } else if (UI.isOpen("shop-modal")) {
        $("shop-message").textContent = message;
      } else {
        showError(message);
        UI.toast(ERROR_MESSAGES[errorCode(error)] || "処理に失敗しました。", "danger");
      }
    }
  }

  function locationKey(location) {
    return location ? `${location.id}:${location.lat}:${location.lng}` : null;
  }

  function persistentFavoritesEnabled() {
    return C.FAVORITES_ENABLED && state.serverFavoritesEnabled;
  }

  function pruneSessionFavorites() {
    let changed = false;
    for (const [id, entry] of state.sessionFavorites) {
      if (Date.now() - entry.fetchedAt >= C.DATA_TTL_MS) {
        state.sessionFavorites.delete(id);
        changed = true;
      }
    }
    return changed;
  }

  function favoriteIds() {
    pruneSessionFavorites();
    const saved = persistentFavoritesEnabled() ? S.getFavoriteIds() : [];
    return [...new Set([...saved, ...state.sessionFavorites.keys()])];
  }

  function toggleShopFavorite(shop) {
    const temporary = state.sessionFavorites.delete(shop.id);
    if (persistentFavoritesEnabled() && (!temporary || S.getFavoriteIds().includes(shop.id))) {
      return S.toggleFavorite(shop.id);
    }
    if (temporary) return false;

    const fetchedAt = Date.parse(state.result?.fetchedAt);
    if (!Number.isFinite(fetchedAt) || Date.now() - fetchedAt >= C.DATA_TTL_MS) {
      throw new Error("ERR_EXPIRED");
    }
    state.sessionFavorites.set(shop.id, { shop, fetchedAt });
    return true;
  }

  function pad(value) {
    return String(value).padStart(2, "0");
  }

  // JST、YYYY/MM/DD HH:mm:ss（API-05）
  function formatDate(value) {
    const time = Date.parse(value);

    if (!Number.isFinite(time)) return "未取得";

    const parts = Object.fromEntries(
      new Intl.DateTimeFormat("ja-JP", {
        timeZone: "Asia/Tokyo",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23",
      })
        .formatToParts(new Date(time))
        .map((part) => [part.type, part.value]),
    );

    return `${parts.year}/${pad(parts.month)}/${pad(parts.day)} ${pad(parts.hour)}:${pad(parts.minute)}:${pad(parts.second)}`;
  }

  function dataAge() {
    const time = Date.parse(state.result?.fetchedAt);

    return Number.isFinite(time) ? Date.now() - time : Infinity;
  }

  function hasValidData() {
    return Boolean(state.result) && (S.isDemo() || dataAge() < C.DATA_TTL_MS);
  }

  function hasFreshData() {
    return Boolean(state.result) && dataAge() < C.REUSE_TTL_MS;
  }

  function cloneFilters(filters) {
    return {
      ...filters,
      budgets: filters.budgets.map((b) => ({ ...b })),
      genreNames: filters.genreNames === null ? null : [...filters.genreNames],
      conditions: [...filters.conditions],
    };
  }

  function afterModalHidden(id) {
    return new Promise((resolve) => {
      const node = $(id);

      if (!node.classList.contains("show")) {
        resolve();
        return;
      }

      node.addEventListener("hidden.bs.modal", () => resolve(), { once: true });

      UI.hideModal(id);
    });
  }

  /* ====================================
       03. 外部URL・画像（SEC-03）
    ==================================== */

  function safeUrl(value, domains) {
    try {
      const url = new URL(value);

      const allowed = domains.some(
        (domain) => url.hostname === domain || url.hostname.endsWith("." + domain),
      );

      if (url.protocol !== "https:" || !allowed || url.username || url.password || url.port) {
        return null;
      }

      return url.href;
    } catch {
      return null;
    }
  }

  function shopUrl(shop) {
    return S.isDemo() || !navigator.onLine ? null : safeUrl(shop?.url, C.SHOP_URL_DOMAINS);
  }

  // 店舗座標のみを渡す（SH-02／PRV-03）
  function googleMapsUrl(shop) {
    if (!Number.isFinite(shop.lat) || !Number.isFinite(shop.lng)) return null;

    return (
      "https://www.google.com/maps/search/?api=1&query=" +
      encodeURIComponent(`${shop.lat},${shop.lng}`)
    );
  }

  // 画像：大→中→小→代替画像（画像欠損）
  function shopImage(shop, variant = "card") {
    const wrapper = el("figure", { className: `gm-shop-photo gm-shop-photo-${variant}` });

    const image = el("img", {
      attrs: {
        alt: variant === "card" ? "" : `${shop.name || "店舗"}の写真`,
        loading: variant === "card" ? "lazy" : "eager",
        decoding: "async",
        referrerpolicy: "no-referrer",
      },
    });

    if (S.isDemo()) {
      image.src = shop.demoImage || "./assets/images/no-image-shop.png";
      wrapper.append(image);
      return wrapper;
    }
    const sources = (shop.photos || [])
      .map((url) => safeUrl(url, C.IMAGE_DOMAINS))
      .filter(Boolean);

    let index = 0;

    function next() {
      if (!S.isDemo() && index < sources.length) {
        image.src = sources[index++];
        return;
      }

      image.removeEventListener("error", next);
      image.src = "./assets/images/no-image-shop.png";
      wrapper.classList.add("is-placeholder");

      if (variant !== "card") image.alt = "店舗画像はありません";

      credit.hidden = true;
    }

    const credit = el("figcaption", { text: "画像提供：ホットペッパー グルメ" });

    image.addEventListener("error", next);

    next();

    wrapper.append(image, credit);

    return wrapper;
  }

  function externalLink(label, href, iconName, className = "gm-btn gm-btn-outline") {
    return el(
      "a",
      {
        className,
        attrs: {
          href,
          target: "_blank",
          rel: "noopener noreferrer",
        },
      },
      icon(iconName),
      label,
      UI.srOnly("（新しいタブで開く）"),
    );
  }

  /* ====================================
       04. 画面切替（ハッシュルーティング）
    ==================================== */

  // URLの「#」以降を画面名として返す。
  // 「#%E0」のような不正なエンコードは decodeURIComponent が例外を投げ、
  // 起動処理（店舗取得）が止まるため、ホームとして扱う。
  function currentHash() {
    try {
      return decodeURIComponent(location.hash.slice(1)) || "results";
    } catch {
      return "results";
    }
  }

  function updateNav() {
    document.querySelectorAll("[data-nav]").forEach((node) => {
      const target = node.dataset.nav;

      if (target === "favorites") node.hidden = !persistentFavoritesEnabled();
      const active = target === state.page ||
        (target === "results" && ["guide", "compare", "stats"].includes(state.page)) ||
        (target === "settings" && ["data", "help", "pwa", "privacy", "licenses", "status", "about"].includes(state.page));

      if (active) {
        node.setAttribute("aria-current", "page");
      } else {
        node.removeAttribute("aria-current");
      }
    });
  }

  function navigate(target, options = {}) {
    const dataSections = { restore: "restore-title", reset: "reset-title" };
    const dataSection = Object.hasOwn(dataSections, target) ? dataSections[target] : null;
    let page = dataSection ? "data" : target;

    if (page === "map") {
      state.view = "map";
      page = "results";
    } else if (page === "results" || page === "list") {
      state.view = "list";
      page = "results";
    }

    if (S.isDemo() && ["data", "status"].includes(page)) page = "settings";
    if (page === "favorites" && !persistentFavoritesEnabled()) page = "results";

    if (!Object.hasOwn(PAGES, page)) {
      page = "results";
      state.view = "list";
    }

    const changed = state.page !== page;

    state.page = page;
    document.body.classList.toggle("is-guide", page === "guide");
    if (changed) GM.Insights.clear();
    if (changed && page !== "favorites") closeShare(false);
    if (changed && page !== "locations") {
      M.hideLocationOverview();
      state.locationOverviewKey = null;
    }

    document.querySelectorAll(".gm-page").forEach((section) => {
      section.hidden = section.id !== `page-${page}`;
    });
    if (changed) scrollPageTop();

    // 店舗検索（トップ）は検索エンジン・共有向けの題名を保つ
    document.title = page === "results" ? HOME_TITLE : `${PAGES[page]} | グルメマップ`;

    updateNav();

    UI.hideOffcanvas("filter-sheet");

    if (page !== "results") {
      M.hideRestaurants();
    }

    switch (page) {
      case "compare":
      case "stats":
      case "results":
        syncFilterControls();
        renderResults();
        break;
      case "locations":
        renderLocations();
        break;
      case "favorites":
        run(loadFavorites);
        break;
      case "presets":
        if (changed) state.editingPreset = null;
        renderPresets();
        break;
      case "settings":
        renderSettings();
        break;
      case "data":
        renderData();
        break;
      case "status":
        renderStatus();
        if (!state.serverStatus) run(() => checkSystemStatus());
        break;
      case "about":
        renderAbout();
        break;
      default:
        break;
    }

    if (options.focus !== false && changed) {
      const heading = document.querySelector(`#page-${page} h1`);

      if (heading) {
        heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
      }

      UI.announce(`${PAGES[page]}を表示しました`);
    }
    if (dataSection && page === "data") focusSection($(dataSection));
  }

  function go(page) {
    const hash = "#" + page;

    if (location.hash !== hash) {
      location.hash = hash;
    } else {
      navigate(page);
    }
  }

  /* ====================================
       06. 地点の表示（SCR-02／SCR-07）
    ==================================== */

  function sourceMeta(source) {
    return SOURCE_META[source] || SOURCE_META.manual;
  }

  function renderHeaderLocations() {
    const data = S.load();
    const active = discovery.current();
    $("temp-banner").hidden = !discovery.isTemporary();
    $("quick-save-preset").disabled = !active || discovery.isTemporary();

    $("header-location-label").textContent = active?.label || "未選択";

    const menu = $("header-location-menu");

    menu.replaceChildren();

    for (const item of data.locations) {
      const isActive = item.id === active?.id;

      menu.append(
        el(
          "li",
          {},
          el(
            "button",
            {
              className: "dropdown-item",
              attrs: {
                type: "button",
                "aria-current": isActive ? "true" : null,
              },
              on: { click: () => run(() => selectLocation(item.id)) },
            },
            icon(isActive ? "check" : sourceMeta(item.source).icon, "solid", "gm-dropdown-icon"),
            item.label,
          ),
        ),
      );
    }

    if (data.locations.length) {
      menu.append(el("li", {}, el("hr", { className: "dropdown-divider" })));
    }

    menu.append(
      el(
        "li",
        {},
        el(
          "button",
          {
            className: "dropdown-item",
            attrs: { type: "button" },
            on: { click: () => run(() => openLocationEditor()) },
          },
          icon("plus", "solid", "gm-dropdown-icon"),
          "新しい地点を登録",
        ),
      ),
      el(
        "li",
        {},
        el(
          "a",
          { className: "dropdown-item", attrs: { href: "#locations" } },
          icon("list", "solid", "gm-dropdown-icon"),
          "登録地点の管理",
        ),
      ),
    );
  }

  function renderLocations() {
    const data = S.load();
    const list = $("location-list");

    list.replaceChildren();
    const current = discovery.current();
    const canShowMap = Boolean(current) && M.isAvailable();
    $("location-overview").hidden = !canShowMap;
    if (canShowMap) {
      $("selected-place-name").replaceChildren(icon("location-dot"), current.label);
      const key = locationKey(current);
      M.showLocationOverview(current, state.locationOverviewKey !== key);
      state.locationOverviewKey = key;
    }

    if (!data.locations.length) {
      list.append(
        el(
          "li",
          { className: "gm-state" },
          el("span", { className: "gm-state-icon" }, icon("location-dot")),
          el("p", { className: "gm-state-title", text: "登録地点はありません" }),
          el("p", { className: "gm-help", text: "「新しい地点を登録」から最初の地点を追加できます。" }),
        ),
      );

      return;
    }

    for (const item of data.locations) {
      const isActive = item.id === current?.id;
      const meta = sourceMeta(item.source);

      list.append(
        el(
          "li",
          { className: "gm-list-card" + (isActive ? " is-active" : "") },
          el("span", { className: "gm-location-thumb", attrs: { "aria-hidden": "true" } },
            icon("location-dot"), icon(meta.icon, "solid", "gm-location-thumb-source"),
          ),
          el(
            "div",
            { className: "tw-min-w-0 tw-flex-1" },
            el(
              "h2",
              { className: "gm-list-title tw-flex tw-items-center tw-gap-2" },
              item.label,
              isActive ? el("span", { className: "gm-badge gm-badge-soft", text: "使用中" }) : null,
            ),
            item.address ? el("p", { className: "gm-list-sub" }, icon("location-dot"), item.address) : null,
            el("p", { className: "gm-list-sub" }, icon("location-crosshairs"), `緯度 ${item.lat}、経度 ${item.lng}`),
            item.attribution ? el("p", { className: "gm-help tw-m-0", text: item.attribution }) : null,
          ),
          el(
            "div",
            { className: "gm-list-actions" },
            actionButton(isActive ? "店舗を探す" : "この地点を使う", () => selectLocation(item.id, { showResults: true }),
              `gm-btn gm-btn-sm gm-location-use ${isActive ? "gm-btn-primary" : "gm-btn-soft"}`,
              isActive ? "magnifying-glass" : "location-dot"),
            actionButton("編集", (event) => openLocationEditor(item, event.currentTarget), "gm-btn gm-btn-outline gm-btn-sm", "pen"),
            actionButton("削除", () => deleteLocation(item), "gm-btn gm-btn-outline gm-btn-sm", "trash-can"),
          ),
        ),
      );
    }
  }

  function renderLocationViews() {
    renderHeaderLocations();

    if (state.page === "locations") renderLocations();
    if (state.page === "presets") renderPresets();
  }

  async function selectLocation(id, options = {}) {

    S.selectLocation(id);
    discovery.clearTemporary();

    renderLocationViews();

    const current = discovery.current();

    UI.toast(`「${current.label}」を選択しました`, "info");

    if (options.showResults) go("results");

    await changeLocation();
  }

  /* ====================================
       07. 地点切替（API-03：古い応答は破棄）
    ==================================== */

  async function changeLocation() {
    const current = discovery.current();
    const key = locationKey(current);
    const changed = key !== state.locationKey;

    state.favoriteController?.abort();
    state.favoriteGeneration++;
    state.favoriteResult = null;
    state.favoriteLoading = false;

    if (changed) {
      discovery.reset();
      M.hideRestaurants();
      clearError();
      state.editingPreset = null;
      state.controller?.abort();
      state.generation++;

      state.loading = false;
      state.progress = null;
      state.loadError = null;
      state.shops = [];
      state.result = null;
      state.locationKey = key;
      state.refreshPaused = false;
      if (!discovery.isTemporary()) state.filters = current ? S.getFilters(current.id) : S.defaultFilters();
      state.visibleCount = C.DISPLAY_COUNT;
      resetListScroll();

      updateRefreshButtons();
    }

    renderLocationViews();
    syncFilterControls();

    if (!current) {
      M.hideRestaurants();
      renderResults();
      return;
    }

    if (changed) {
      await fetchRestaurants();
    } else {
      renderResults();
    }
  }

  /* ====================================
       08. 地点の登録・編集（LOC-01〜08）
    ==================================== */

  function methodForSource(source) {
    return (
      {
        address: "address",
        geocoding: "address",
        station: "station",
        gps: "gps",
        map: "map",
        manual: "coords",
      }[source] || "address"
    );
  }

  function setLocationMethod(method) {
    if (state.locationMethod !== method) {
      state.locationGeneration++;
      state.locationController?.abort();
      $("search-address").disabled = false;
    }
    state.locationMethod = method;

    const radio = document.querySelector(`input[name="location-method"][value="${method}"]`);

    if (radio) radio.checked = true;

    const isSearch = method === "address" || method === "station";

    $("panel-search").hidden = !isSearch;
    $("panel-gps").hidden = method !== "gps";
    $("panel-map").hidden = method !== "map";
    $("panel-coords").hidden = method !== "coords";

    if (isSearch) {
      $("address-query-label").textContent = method === "station" ? "駅名を入力" : "住所を入力";
      $("address-query").placeholder = S.isDemo()
        ? (method === "station" ? "例：ひなた駅" : "例：ひなた町")
        : method === "station" ? "例：東京駅、梅田" : "例：東京都千代田区丸の内1-9-1";
      $("location-candidates").replaceChildren();
      $("candidate-title").hidden = true;
    }

    updateLocationMap(true);
  }

  function readCoordinates() {
    return {
      lat: $("latitude").valueAsNumber,
      lng: $("longitude").valueAsNumber,
    };
  }

  function showCoordError(code) {
    const node = $("coord-error");

    node.hidden = !code;
    node.textContent = code ? ERROR_MESSAGES[code] : "";

    $("latitude").toggleAttribute("aria-invalid", Boolean(code));
    $("longitude").toggleAttribute("aria-invalid", Boolean(code));
  }

  function onPickerSelect(candidate) {
    fillLocation(candidate, { recenter: false });
  }

  function updateLocationMap(recenter = true) {
    const { lat, lng } = readCoordinates();

    const valid = S.validCoordinates(lat, lng);

    const show = state.locationMethod === "map" || valid;

    const wrap = $("location-map-wrap");

    if (!show) {
      wrap.hidden = true;
      M.hideLocationPicker();
      return;
    }

    if (!M.isAvailable()) {
      wrap.hidden = true;

      if (state.locationMethod === "map") {
        setFieldMessage("location-message", ERROR_MESSAGES.ERR_MAP, true);
      }

      return;
    }

    wrap.hidden = false;

    // 表示中のモーダル内でのみ地図を生成（タイルは閲覧時のみ取得）
    if (!UI.isOpen("location-modal")) return;

    const center = valid
      ? { lat, lng }
      : discovery.current() || C.DEFAULT_CENTER;

    try {
      M.showLocationPicker(center, onPickerSelect);

      if (valid) M.setPickerPosition(lat, lng, recenter);
    } catch {
      wrap.hidden = true;
      setFieldMessage("location-message", ERROR_MESSAGES.ERR_MAP, true);
    }
  }

  function openLocationEditor(item = null, trigger, temporary = false, promote = false) {
    state.temporaryEditor = temporary;
    $("temp-register").hidden = !temporary;
    $("location-name").closest(".gm-editor-name").hidden = temporary;
    $("location-name").required = !temporary;
    const back = temporary ? "検索に戻る" : "地点管理に戻る";
    $("location-back").querySelector("span").textContent = back;
    $("location-back").setAttribute("aria-label", back);
    $("preview-coords").disabled = !M.isAvailable();

    state.locationController?.abort();
    state.locationGeneration++;

    state.editingLocationId = promote ? null : item?.id || null;

    state.selectedCandidate = item
      ? {
          label: item.label,
          lat: item.lat,
          lng: item.lng,
          address: item.address,
          source: item.source,
          attribution: item.attribution,
        }
      : null;

    state.autoName = "";

    $("location-title").textContent = item ? "登録地点を編集" : "新しい地点を登録";
    $("save-location").replaceChildren(icon(item ? "check" : "location-dot"), item ? "保存する" : "登録する");
    if (temporary) {
      $("location-title").textContent = "一時検索";
      $("save-location").replaceChildren(icon("magnifying-glass"), "保存せず検索する");
    } else if (promote) {
      $("location-title").textContent = "地点として登録";
      $("save-location").replaceChildren(icon("plus"), "登録する");
    }
    $("search-address").disabled = false;
    $("candidate-title").hidden = true;
    $("location-name").value = item?.label || "";
    $("latitude").value = item?.lat ?? "";
    $("longitude").value = item?.lng ?? "";
    $("address-query").value = "";
    $("location-address").textContent = item
      ? [item.address, item.attribution].filter(Boolean).join(" ／ ")
      : "";
    $("location-candidates").replaceChildren();
    $("location-name-error").hidden = true;
    $("location-name").removeAttribute("aria-invalid");

    setFieldMessage(
      "location-message",
      temporary ? "再読み込みで破棄されます。登録地点・プリセットは変更しません。" : item && !promote ? "名称のみの変更では店舗情報を再取得しません。位置を変更すると再取得します。" : "",
    );

    showCoordError(null);

    M.hideLocationPicker();

    setLocationMethod(item ? methodForSource(item.source) : S.isDemo() ? "map" : "address");

    UI.showModal("location-modal", { trigger });
  }

  function fillLocation(candidate, options = {}) {
    const lat = Math.round(candidate.lat * 1e6) / 1e6;
    const lng = Math.round(candidate.lng * 1e6) / 1e6;

    state.selectedCandidate = { ...candidate, lat, lng };

    const name = $("location-name");

    // 未入力、または前回自動入力した名称のみ上書き
    if (candidate.label && (!name.value.trim() || name.value === state.autoName)) {
      name.value = candidate.label;
      state.autoName = candidate.label;
    }

    $("latitude").value = lat;
    $("longitude").value = lng;

    showCoordError(null);

    $("location-address").textContent = [candidate.address, candidate.attribution]
      .filter(Boolean)
      .join(" ／ ");

    setFieldMessage(
      "location-message",
      "位置を地図で確認し、地点名を付けて保存してください。",
    );

    updateLocationMap(options.recenter !== false);
  }

  async function searchAddress() {
    const mode = state.locationMethod === "station" ? "station" : "address";

    const query = $("address-query").value.trim();

    if (query.length < 2) {
      setFieldMessage("location-message", "2文字以上で入力してください。", true);
      $("address-query").focus();
      return;
    }

    state.locationController?.abort();

    const generation = ++state.locationGeneration;

    state.locationController = new AbortController();

    const list = $("location-candidates");

    list.replaceChildren();
    $("candidate-title").hidden = true;

    setFieldMessage("location-message", "地点候補を検索しています。");

    $("search-address").disabled = true;

    try {
      const result = S.isDemo() ? { candidates: GM.Demo.initialData().locations.filter(
        (p) => (p.label + p.address).includes(query)) } : await A.geocode(query, mode, {
        signal: state.locationController.signal,
      });

      if (generation !== state.locationGeneration || !UI.isOpen("location-modal")) return;

      const candidates = Array.isArray(result?.candidates) ? result.candidates : [];

      for (const candidate of candidates) {
        if (!S.validCoordinates(candidate.lat, candidate.lng)) continue;

        const item = el(
          "button",
          {
            className: "gm-candidate",
            attrs: { type: "button", "aria-pressed": "false" },
            on: {
              click: () => {
                list.querySelectorAll(".gm-candidate").forEach((node) => {
                  node.setAttribute("aria-pressed", "false");
                });

                item.setAttribute("aria-pressed", "true");

                fillLocation({
                  ...candidate,
                  source: mode,
                });
              },
            },
          },
          icon(mode === "station" ? "train-subway" : "location-dot", "solid", "gm-candidate-icon"),
          el(
            "span",
            { className: "tw-min-w-0 tw-flex-1 tw-text-left" },
            el("span", { className: "gm-list-title", text: candidate.label || candidate.address }),
            el("span", { className: "gm-list-sub", text: candidate.address || "" }),
            el("span", {
              className: "gm-list-sub",
              text: `緯度 ${candidate.lat.toFixed(6)} / 経度 ${candidate.lng.toFixed(6)}`,
            }),
          ),
        );

        list.append(el("li", {}, item));
      }

      $("candidate-title").hidden = !list.childElementCount;
      if (list.childElementCount) {
        setFieldMessage(
          "location-message",
          `${list.childElementCount}件の候補が見つかりました。所在地を確認して選択してください。`,
        );
      } else {
        setFieldMessage(
          "location-message",
          mode === "station"
            ? "該当する駅が見つかりません。住所入力や地図からの選択もお試しください。"
            : "候補が見つかりません。表記を変えるか、地図・緯度経度から登録してください。",
          true,
        );
      }
    } finally {
      if (generation === state.locationGeneration) {
        $("search-address").disabled = false;
      }
    }
  }

  async function useGps() {
    const generation = ++state.locationGeneration;

    setFieldMessage("location-message", "現在地を取得しています。");

    $("use-gps").disabled = true;

    try {
      const result = await A.getCurrentPosition();

      if (generation !== state.locationGeneration || !UI.isOpen("location-modal")) return;

      if (!S.validCoordinates(result.lat, result.lng)) {
        throw new Error("ERR_COORD_AREA");
      }

      fillLocation(result);
    } finally {
      $("use-gps").disabled = false;
    }
  }

  function onCoordinateInput() {
    const { lat, lng } = readCoordinates();

    const code = S.coordinateError(lat, lng);

    showCoordError(code);

    const candidate = state.selectedCandidate;

    if (!candidate || candidate.lat !== lat || candidate.lng !== lng) {
      $("location-address").textContent = "";
    }

    if (!code) updateLocationMap(true);
  }

  async function saveLocationForm() {
    const name = $("location-name").value.trim();

    const nameError = $("location-name-error");

    if (!name && !state.temporaryEditor) {
      nameError.textContent = "地点名を入力してください。";
      nameError.hidden = false;
      $("location-name").setAttribute("aria-invalid", "true");
      $("location-name").focus();
      return;
    }

    nameError.hidden = true;
    $("location-name").removeAttribute("aria-invalid");

    const { lat, lng } = readCoordinates();

    const code = S.coordinateError(lat, lng);

    if (code) {
      showCoordError(code);
      $("latitude").focus();
      return;
    }

    const candidate = state.selectedCandidate;
    const matches = candidate && candidate.lat === lat && candidate.lng === lng;
    const editing = Boolean(state.editingLocationId);

    if (state.temporaryEditor) {
      await afterModalHidden("location-modal");
      return discovery.useTemporary({ ...(matches ? candidate : { source: "manual" }), lat, lng });
    }
    const saved = S.saveLocation({
      id: state.editingLocationId,
      label: name,
      lat,
      lng,
      address: matches ? candidate.address : "",
      source: matches ? candidate.source : "manual",
      attribution: matches ? candidate.attribution : "",
    });

    await afterModalHidden("location-modal");

    if (!editing) discovery.clearTemporary();
    UI.toast(editing ? `「${saved.label}」を更新しました` : `「${saved.label}」を登録しました`);

    renderLocationViews();

    if (!editing) {
      // 初回利用フロー：保存 → 店舗取得 → 店舗一覧
      go("results");
    }

    await changeLocation();
  }

  async function deleteLocation(item) {
    const relations = S.countLocationRelations(item.id);

    const ok = await UI.confirm({
      title: "地点を削除",
      message: `「${item.label}」を削除しますか？`,
      detail:
        "この地点の前回の検索条件" +
        (relations.presets ? `とプリセット${relations.presets}件` : "") +
        "も削除されます。この操作は取り消せません。",
      confirmLabel: "削除する",
      danger: true,
    });

    if (!ok) return;

    S.deleteLocation(item.id);

    UI.toast(`「${item.label}」を削除しました`);

    await changeLocation();

    // 最後の地点を削除した場合は初回登録状態に戻す
    if (!S.getLocations().length) {
      go("results");
      openLocationEditor();
    }
  }

  /* ====================================
       09. 店舗取得（API-01〜06）
    ==================================== */

  function updateRefreshButtons() {
    $("refresh-results").hidden = S.isDemo();
    $("refresh-results").disabled = state.loading || !navigator.onLine;
    $("refresh-results").setAttribute("aria-busy", String(state.loading));
  }

  async function fetchRestaurants(options = {}) {

    const current = discovery.current();

    if (!current) {
      openLocationEditor();
      return;
    }

    // 重複通信の抑止
    if (state.loading) {
      if (options.force) UI.toast("店舗情報を取得中です。完了までお待ちください。", "info");
      return;
    }

    if (options.reason === "auto" && state.refreshPaused) return;

    const generation = ++state.generation;
    const key = locationKey(current);

    state.controller = new AbortController();
    state.loading = true;
    state.loadError = null;
    state.progress = { received: 0, total: null };
    state.lastAttempt = Date.now();
    state.locationKey = key;

    if (options.force) state.refreshPaused = false;

    updateRefreshButtons();
    renderResults(false);

    UI.announce("店舗情報を取得しています。");

    try {
      const result = S.isDemo() ? GM.Demo.nearby(current) : await Q.fetchNearby(current, {
        force: options.force === true,
        signal: state.controller.signal,
        onProgress(progress) {
          if (generation !== state.generation) return;

          state.progress = progress;

          renderLoadingProgress();
        },
      });

      // 地点が切り替わった後の古い応答は破棄
      if (generation !== state.generation || key !== locationKey(discovery.current())) {
        return;
      }

      let keptOld = false;

      if (result.fetchedAt && (result.complete || !hasValidData() || !state.shops.length)) {
        state.shops = result.shops;
        state.result = result;
        discovery.clearDraw();
        discovery.scheduleExpiry();
        hideMapPreview();
        state.visibleCount = C.DISPLAY_COUNT;
      } else if (hasValidData()) {
        // 取得済みの有効データを維持
        keptOld = true;
      }

      if (PAUSE_ERRORS.includes(result.errorCode)) {
        state.refreshPaused = true;
      }

      if (result.errorCode === "ERR_MAINTENANCE") {
        run(() => checkSystemStatus({ silent: true }));
      }

      if (result.errorCode && result.errorCode !== "ERR_PARTIAL") {
        state.loadError = { code: result.errorCode, requestId: result.requestId };

        if (state.result) {
          showError(
            errorText(makeError(result.errorCode, result.requestId)) +
              (keptOld ? " 前回取得した店舗情報を表示しています。" : ""),
            RETRYABLE_ERRORS.includes(result.errorCode)
              ? { retry: () => fetchRestaurants({ force: true }) }
              : {},
          );
        }

        UI.announce("店舗情報を取得できませんでした。");

        if (state.page !== "results") {
          UI.toast(ERROR_MESSAGES[result.errorCode] || "店舗情報を取得できませんでした。", "danger");
        }
      } else {
        clearError();

        state.loadError =
          result.errorCode === "ERR_PARTIAL"
            ? { code: "ERR_PARTIAL", requestId: result.requestId, keptOld }
            : null;

        UI.announce(
          `店舗情報を取得しました。半径3km以内に${state.shops.length}件、条件に一致するお店は${Q.filter(state.shops, state.filters, favoriteIds()).length}件です。`,
        );
      }
    } catch (error) {
      if (error?.name === "AbortError") return;

      if (generation !== state.generation) return;

      state.loadError = { code: errorCode(error), requestId: error.requestId };

      if (state.result) showError(errorText(error));
    } finally {
      if (generation === state.generation) {
        state.loading = false;
        state.controller = null;
        state.progress = null;

        updateRefreshButtons();
        renderResults(true);
      }
    }
  }

  /* ====================================
       10. 状態表示（読み込み中・エラー・0件・部分取得）
    ==================================== */

  function stateCard({ type, title, message, actions = [], progress }) {
    const icons = {
      loading: null,
      empty: "magnifying-glass",
      error: "triangle-exclamation",
      info: "circle-info",
      location: "location-dot",
      favorite: "heart",
    };

    const node = el(
      "div",
      {
        className: `gm-state gm-state-${type}`,
        attrs: {
          role: type === "error" ? "alert" : "status",
          "aria-busy": type === "loading" ? "true" : null,
        },
      },
      type === "loading"
        ? el("span", { className: "gm-spinner", attrs: { "aria-hidden": "true" } })
        : el("span", { className: "gm-state-icon" }, icon(icons[type] || "circle-info")),
      el("p", { className: "gm-state-title", text: title }),
      message ? el("p", { className: "gm-help tw-m-0", text: message }) : null,
    );

    if (progress) node.append(progress);

    if (actions.length) {
      node.append(el("div", { className: "gm-state-actions" }, ...actions));
    }

    return node;
  }

  function actionButton(label, handler, className = "gm-btn gm-btn-outline gm-btn-sm", iconName) {
    return el(
      "button",
      {
        className,
        attrs: { type: "button" },
        on: { click: (event) => run(() => handler(event)) },
      },
      iconName ? icon(iconName) : null,
      label,
    );
  }

  function progressBar(progress) {
    const total = progress?.total;
    const received = progress?.received || 0;
    const percent = total ? Math.min(100, Math.round((received / total) * 100)) : 0;

    return el(
      "div",
      { className: "tw-w-full tw-max-w-xs tw-mx-auto" },
      el(
        "div",
        {
          className: "gm-progress",
          attrs: {
            role: "progressbar",
            "aria-label": "取得進捗",
            "aria-valuemin": "0",
            "aria-valuemax": total ? String(total) : null,
            "aria-valuenow": total ? String(received) : null,
            "aria-valuetext": total ? `${received} / ${total}件` : "件数を確認中",
          },
        },
        el("span", { className: "gm-progress-bar", attrs: { "data-percent": String(percent) } }),
      ),
      el("p", {
        className: "gm-help tw-mt-1 tw-mb-0",
        attrs: { id: "loading-progress-text" },
        text: total ? `${received} / ${total}件取得中` : "件数を確認しています",
      }),
    );
  }

  function applyProgressWidth(root) {
    root.querySelectorAll(".gm-progress-bar[data-percent]").forEach((bar) => {
      bar.style.width = `${bar.dataset.percent}%`;
    });
  }

  function renderLoadingProgress() {
    const container = $("results-state");

    const existing = container.querySelector(".gm-progress");

    if (!existing) {
      renderResults(false);
      return;
    }

    const holder = existing.parentElement;

    holder.replaceWith(progressBar(state.progress));

    applyProgressWidth(container);
  }

  function renderResultsState(current, visible) {
    const container = $("results-state");

    container.replaceChildren();

    if (!current) {
      container.append(
        stateCard({
          type: "location",
          title: "検索する地点を選んでください",
          message: "住所・駅名・現在地・緯度経度・地図から選べます。登録せずに一時検索もできます。",
          actions: [
            actionButton("一時検索", (event) => openLocationEditor(null, event.currentTarget, true), "gm-btn gm-btn-outline-primary", "magnifying-glass"),
            actionButton("地点を登録する", (event) => openLocationEditor(null, event.currentTarget), "gm-btn gm-btn-primary gm-btn-sm", "plus"),
          ],
        }),
      );
      return;
    }

    if (state.loading && !state.result) {
      container.append(
        stateCard({
          type: "loading",
          title: "店舗情報を取得中…",
          message: "お店を探しています。",
          progress: progressBar(state.progress),
        }),
      );
      container.append(el("div", { className: "gm-two", attrs: { "aria-hidden": "true" } },
        Array.from({ length: 4 }, () => el("div", { className: "gm-skeleton gm-card" }))));
      applyProgressWidth(container);
      return;
    }

    if (state.loading) {
      container.append(
        el(
          "div",
          { className: "gm-alert gm-alert-info gm-alert-compact", attrs: { role: "status" } },
          el("span", { className: "gm-spinner gm-spinner-sm", attrs: { "aria-hidden": "true" } }),
          el("div", { className: "tw-flex-1" }, el("p", { className: "tw-m-0", text: "最新の店舗情報を取得しています。" }), progressBar(state.progress)),
        ),
      );
      applyProgressWidth(container);
    }

    if (!state.result) {
      if (state.loadError) {
        const error = makeError(state.loadError.code, state.loadError.requestId);

        container.append(
          stateCard({
            type: "error",
            title: "店舗情報を取得できませんでした",
            message: errorText(error),
            actions: [
              ...(RETRYABLE_ERRORS.includes(state.loadError.code)
                ? [actionButton("再試行", () => fetchRestaurants({ force: true }), "gm-btn gm-btn-primary", "rotate")] : []),
              actionButton("デモで試す", discovery.demo, "gm-btn gm-btn-outline-primary", "flask"),
              actionButton("ヘルプを見る", () => go("help"), "gm-btn gm-btn-outline", "circle-question"),
            ],
          }),
        );
      } else if (!state.loading) {
        container.append(
          stateCard({
            type: "info",
            title: "店舗情報は未取得です",
            message: "「店舗情報を取得」を押してください。",
            actions: [actionButton("店舗情報を取得", () => fetchRestaurants({ force: true }), "gm-btn gm-btn-primary gm-btn-sm", "rotate")],
          }),
        );
      }
      return;
    }

    // 部分取得（ERR_PARTIAL：完了扱いにしない）
    if ((!state.result.complete || state.loadError?.code === "ERR_PARTIAL") && !state.loading) {
      container.append(
        el(
          "div",
          { className: "gm-alert gm-alert-warning gm-alert-compact", attrs: { role: "status" } },
          icon("circle-exclamation"),
          el(
            "div",
            { className: "tw-flex-1" },
            el("p", { className: "tw-m-0 tw-font-semibold", text: state.loadError?.keptOld ? "更新時に情報が欠けていたため前回の結果を表示しています" : "一部の情報のみ表示しています" }),
            el("p", {
              className: "tw-m-0 tw-text-sm",
              text: state.loadError?.keptOld ? "再試行するか、時間をおいて更新してください。（ERR_PARTIAL）" : `取得済み ${state.result.received}件 / 全${state.result.total ?? "不明"}件。不足している店舗は表示されていません。（ERR_PARTIAL${state.loadError?.requestId ? `／識別番号：${state.loadError.requestId}` : ""}）`,
            }),
          ),
          actionButton("再試行", () => fetchRestaurants({ force: true }), "gm-btn gm-btn-outline gm-btn-sm", "rotate"),
        ),
      );
    }

    if (!visible.length && !state.loading && state.loadError?.code !== "ERR_PARTIAL") {
      const noShops = state.shops.length === 0;

      const genreNone = Array.isArray(state.filters.genreNames) && state.filters.genreNames.length === 0;

      // SR-11：未取得店舗の存在を否定しない
      const scopeNote = state.result.limited
        ? `検索対象は近い順に取得した${C.MAX_SHOPS}件のみです。${C.MAX_SHOPS + 1}件目以降に該当するお店がある可能性があります。`
        : "";

      container.append(
        stateCard({
          type: "empty",
          title: noShops
            ? "取得できたお店がありません"
            : state.result.limited
              ? "取得済みの100件の中に該当するお店はありません"
              : "該当するお店が見つかりません",
          message: noShops
            ? "この地点から3km以内の店舗は取得できませんでした。別の地点をお試しください。"
            : (genreNone
                ? "ジャンルが1つも選択されていません。ジャンルを選択してください。"
                : "条件を変えて、再度検索してください。") + (scopeNote ? " " + scopeNote : ""),
          actions: noShops
            ? [actionButton("別の地点を選ぶ", () => go("locations"), "gm-btn gm-btn-outline-primary gm-btn-sm", "location-dot")]
            : [
                actionButton("検索条件を変更する", (event) => openFilters(event.currentTarget), "gm-btn gm-btn-outline-primary gm-btn-sm", "sliders"),
                actionButton("条件をリセット", () => resetFiltersAndApply(), "gm-btn gm-btn-ghost gm-btn-sm"),
              ],
        }),
      );
    }
  }

  /* ====================================
       11. 店舗カード（C項目）
    ==================================== */

  // PC はメイン領域、スマートフォン・タブレットはページ全体をスクロールする。
  function scrollPageTop() {
    $("main-content").scrollTop = 0;
    window.scrollTo(0, 0);
  }

  function resetListScroll() {
    const list = $("list-panel");
    if (list.hidden || state.page !== "results") return;
    const container = wideMedia.matches ? $("main-content") : window;
    const toolbar = document.querySelector(".gm-results-toolbar");
    const sticky = getComputedStyle(toolbar).position === "sticky";
    const offset = wideMedia.matches ? container.getBoundingClientRect().top + (sticky ? toolbar.offsetHeight : 0) : 0;
    const top = list.getBoundingClientRect().top - offset;
    if (top < 0) container.scrollBy(0, top - 8);
  }

  function shopLine(iconName, label, value, className = "") {
    return el(
      "p",
      { className: `gm-shop-line ${className}`.trim() },
      icon(iconName, "solid", "gm-shop-line-icon"),
      el("span", { className: "visually-hidden", text: `${label}：` }),
      el("span", { text: value || "情報なし" }),
    );
  }

  function distanceText(shop) {
    if (!Number.isFinite(shop.distanceM)) return "距離情報なし";

    return `${Q.formatDistance(shop.distanceM)}・徒歩約${shop.walkingMinutes}分（概算）`;
  }

  // 住所の全角英数字・記号（「２－２－１３」など）を表示用に半角へそろえる
  function displayAddress(address) {
    return typeof address === "string" ? address.normalize("NFKC").replace(/\s+/g, " ").trim() : "";
  }

  function heartButton(shop, onChange, showLabel = false) {
    const node = el("button", {
      className: "gm-heart-btn",
      attrs: { type: "button" },
    });

    function paint() {
      const active = favoriteIds().includes(shop.id);

      node.setAttribute("aria-pressed", String(active));
      node.setAttribute(
        "aria-label",
        active ? `「${shop.name}」をお気に入りから解除` : `「${shop.name}」をお気に入りに登録`,
      );

      node.classList.toggle("gm-heart-labeled", showLabel);
      node.replaceChildren(icon("heart", active ? "solid" : "regular"));
      if (showLabel) node.append(active ? "登録済み" : "お気に入りに追加");
    }

    node.addEventListener("click", () =>
      run(() => {
        const active = toggleShopFavorite(shop);

        paint();

        UI.toast(active ? "お気に入りに登録しました" : "お気に入りを解除しました", "info");

        onChange?.(active);
      }),
    );

    paint();

    return node;
  }

  // カードに表示する設備タグ（掲載情報で「あり」と判定できるもの）
  const CARD_FEATURES = Object.freeze([
    ["card", "credit-card"],
    ["nonSmoking", "ban-smoking"],
    ["privateRoom", "door-closed"],
    ["wifi", "wifi"],
    ["child", "child"],
    ["parking", "square-parking"],
    ["freeFood", "utensils"],
  ]);

  function featureTags(shop) {
    const tags = CARD_FEATURES
      .filter(([condition]) => Q.classify(Q.conditionValue(shop, condition), condition) === "yes")
      .slice(0, 4)
      .map(([condition, iconName]) => el("li", {}, icon(iconName), Q.CONDITIONS[condition]));

    return tags.length ? el("ul", { className: "gm-shop-features", attrs: { "aria-label": "設備・サービス" } }, ...tags) : null;
  }

  function createCard(shop, context = "results") {
    const isFavoritePage = context === "favorites";
    const name = shop.name || "店舗名なし";
    const heart = persistentFavoritesEnabled() && heartButton(shop, () => {
      if (isFavoritePage) {
        if (state.sharedShop?.id === shop.id) closeShare(false);
        renderFavorites();
        $("favorites-title").focus();
      } else if (state.filters.favoriteOnly) {
        renderResults(false);
      }
    });

    const details = actionButton("詳細を見る", (event) => openShop(shop, event.currentTarget), "gm-btn gm-btn-primary gm-btn-sm gm-detail-btn", "chevron-right");
    details.dataset.action = "details";
    details.append(UI.srOnly(`：${name}`), details.querySelector("i"));

    const body = el(
      "div",
      { className: "gm-shop-body" },
      el("div", { className: "gm-shop-head" },
        el("h2", { className: "gm-shop-name", text: name }),
        heart,
      ),
      el("div", { className: "gm-shop-tags" },
        el("span", { className: "gm-shop-genre" }, icon(genreIcon(shop.genre)), shop.genre || "ジャンル情報なし"),
        Q.classify(shop.lunch, "lunch") === "yes"
          ? el("span", { className: "gm-shop-lunch" }, icon("sun", "regular"), "ランチあり")
          : null,
      ),
      shopLine("person-walking", "距離", distanceText(shop), "gm-shop-distance"),
      shopLine("location-dot", "住所", displayAddress(shop.address), "gm-shop-address gm-clamp-1"),
      shop.catchCopy ? el("p", { className: "gm-shop-catch", text: shop.catchCopy }) : null,

    );

    // 営業時間などはカードでは要約表示（全文は詳細モーダルとツールチップで確認できる）
    const factItem = (iconName, label, value, lines) => {
      const item = infoItem(iconName, label, value);
      const valueNode = item.querySelector(".gm-info-value");

      item.classList.add(lines === 2 ? "is-clamp-2" : "is-clamp-1");
      if (value) valueNode.title = value;

      return item;
    };
    const facts = el("ul", { className: "gm-shop-facts gm-info-list" },
      factItem("moon", "ディナー予算", shop.budget || shop.budgetName, 1),
      factItem("clock", "営業時間", Q.formatOpenHours(shop.open), 2),
      shop.stationName ? factItem("train-subway", "最寄り駅", shop.stationName, 1) : null,
      factItem("calendar-xmark", "定休日", shop.close, 1),
    );
    const actions = el("div", { className: "gm-card-actions" },
      !isFavoritePage ? discovery.compareButton(shop) : shopUrl(shop)
        ? actionButton("共有", (event) => openShare(shop, event.currentTarget, true), "gm-btn gm-btn-soft gm-btn-sm", "share-nodes")
        : null,
      details,
    );
    const article = el("article", {
      className: "gm-shop-card" + (state.previewShopId === shop.id && !isFavoritePage ? " is-selected" : ""),
      dataset: { shopId: shop.id },
      attrs: { "aria-label": name },
    }, shopImage(shop, "card"), body, el("div", { className: "gm-shop-foot" }, facts, featureTags(shop), actions));

    return el("li", {}, article);
  }

  // カードの余白からも詳細を開ける。テキスト選択中はそのままにする。
  function onCardClick(event) {
    if (event.target.closest("button, a, input, select, label")) return;
    if (window.getSelection()?.isCollapsed === false) return;

    const card = event.target.closest("[data-shop-id]");

    if (!card) return;

    card.querySelector('[data-action="details"]')?.click();
  }

  /* ====================================
       12. 検索結果描画（SR-09／SR-10／MAP-01）
    ==================================== */

  function expireIfNeeded() {
    if (!S.isDemo() && state.result && dataAge() >= C.DATA_TTL_MS) {
      $("budget-options").replaceChildren();
      $("genre-options").replaceChildren();
      discovery.reset();
      state.filtered = [];
      state.draft = null;
      UI.hideOffcanvas("filter-sheet");
      state.shops = [];
      state.result = null;

      if (UI.isOpen("shop-modal")) UI.hideModal("shop-modal");

      UI.toast("店舗情報の保持期限（24時間）を過ぎたため削除しました。再取得してください。", "info");
    }
  }

  function renderActiveChips() {
    const list = $("active-chips");
    const filters = state.filters;
    const chips = [];

    if (filters.keyword) {
      chips.push({ label: `「${filters.keyword}」`, remove: () => (filters.keyword = "") });
    }

    for (const budget of filters.budgets) {
      chips.push({ label: budget.name, remove: () => {
        filters.budgets = filters.budgets.filter((b) => b.code !== budget.code);
      } });
    }
    if (filters.rangeMode === "walk" || filters.radiusM !== C.MAX_RADIUS_M) {
      chips.push({
        label: Q.rangeText(filters),
        remove: () => Object.assign(filters, { rangeMode: "distance", radiusM: C.MAX_RADIUS_M, walkMinutes: 0 }),
      });
    }

    if (filters.genreNames !== null) {
      const names = filters.genreNames;

      if (names.length === 0 || names.length > 3) {
        chips.push({
          label: names.length === 0 ? "ジャンル未選択" : `ジャンル${names.length}件`,
          remove: () => (filters.genreNames = null),
        });
      } else {
        for (const name of names) {
          chips.push({
            label: name,
            remove: () => {
              const rest = filters.genreNames.filter((genre) => genre !== name);
              filters.genreNames = rest.length ? rest : null;
            },
          });
        }
      }
    }

    for (const condition of filters.conditions) {
      chips.push({
        label: Q.CONDITIONS[condition],
        remove: () => (filters.conditions = filters.conditions.filter((key) => key !== condition)),
      });
    }

    if (filters.favoriteOnly) {
      chips.push({ label: "お気に入りのみ", remove: () => (filters.favoriteOnly = false) });
    }

    list.replaceChildren(
      ...chips.map((chip, index) =>
        el(
          "li",
          {},
          el(
            "button",
            {
              className: "gm-chip gm-chip-filter",
              attrs: { type: "button", "aria-label": `${chip.label}の条件を解除` },
              on: {
                click: () =>
                  run(() => {
                    chip.remove();
                    applyFilters();

                    const buttons = $("active-chips").querySelectorAll("button");

                    (buttons[Math.min(index, buttons.length - 1)] || $("open-filter")).focus();
                  }),
              },
            },
            chip.label,
            icon("xmark"),
          ),
        ),
      ),
    );

    $("active-bar").hidden = !chips.length;

    const badge = $("filter-count-badge");

    const count = Q.countActiveFilters(filters);

    badge.hidden = !count;
    badge.textContent = count ? String(count) : "";

    $("open-filter").setAttribute(
      "aria-label",
      count ? `詳細条件（${count}件の条件を適用中）` : "詳細条件",
    );
  }

  function renderResults(fitMap = true) {
    expireIfNeeded();

    const current = discovery.current();

    const filtered = Q.filter(state.shops, state.filters, favoriteIds());

    const visible = filtered.slice(0, state.visibleCount);

    state.filtered = filtered;

    $("page-results").classList.toggle("needs-location", !current);
    const count = $("result-count");
    if (state.result) {
      count.replaceChildren(
        el("span", { text: `${filtered.length}件` }),
        visible.length < filtered.length ? `中 ${visible.length}件を表示` : "のお店",
      );
    } else {
      count.textContent = state.loading ? "店舗情報を取得中…" : state.loadError ? "取得失敗" : "未取得";
    }
    $("page-results").classList.toggle("is-map-view", state.view === "map");
    $("map-unavailable-note").hidden = state.view !== "map" || M.isAvailable();
    $("search-map-radius").textContent = `半径${Q.formatDistance(Q.radius(state.filters))}`;
    renderQuickGenres();

    const updatedAt = state.result ? formatDate(state.result.fetchedAt) : "";
    $("last-updated").textContent = updatedAt ? `取得 ${updatedAt.slice(5, 16)} JST` : "";
    $("last-updated").hidden = S.isDemo() || !updatedAt;
    $("last-updated").title = updatedAt ? `取得日時 ${updatedAt}（日本時間）` : "";

    // 取得状況：上限到達（正常）は表示しない。部分取得（ERR_PARTIAL）のみ件数を案内する
    const status = $("acquisition-status");

    if (!state.result) {
      status.replaceChildren();
    } else if (!state.result.complete) {
      status.textContent = `部分取得：${state.result.received} / ${Math.min(state.result.total ?? C.MAX_SHOPS, C.MAX_SHOPS)}件（API総件数 ${state.result.total ?? "不明"}件）`;
    } else {
      status.textContent = state.result.received === filtered.length ? "" : "取得 " + state.result.received + "件";
    }

    status.title = "";
    status.classList.toggle("gm-notice", state.result?.complete === false);
    renderActiveChips();

    renderResultsState(current, visible);

    $("restaurant-list").replaceChildren(...visible.map((shop) => createCard(shop, "results")));

    const remaining = filtered.length - visible.length;

    $("load-more").hidden = remaining <= 0;
    $("load-more-detail").textContent = remaining > 0 ? `（${Math.min(remaining, C.DISPLAY_COUNT)}件）` : "";

    $("show-list").setAttribute("aria-pressed", String(state.view === "list"));
    $("show-map").setAttribute("aria-pressed", String(state.view === "map"));

    discovery.refreshSelection();
    renderMap(current, filtered, fitMap);
  }

  function renderMap(current, filtered, fitMap) {
    const onResults = state.page === "results";

    const showMap =
      onResults &&
      Boolean(current) &&
      M.isAvailable() &&
      (wideMedia.matches || state.view === "map");

    $("list-panel").hidden = showMap && !wideMedia.matches && state.view === "map";
    $("map-panel").hidden = !showMap;

    // スマートフォンで地図を選んだが表示できない場合も一覧で全機能を利用可能（MAP-01）
    if (onResults && state.view === "map" && !wideMedia.matches && !showMap) {
      $("list-panel").hidden = false;
    }

    if (!showMap) {
      hideMapPreview();
      M.hideRestaurants();
      return;
    }

    // 絞り込みで選択中の店舗が外れた場合はプレビューを閉じる
    if (state.previewShopId && !filtered.some((shop) => shop.id === state.previewShopId)) {
      hideMapPreview();
    }

    try {
      M.showRestaurants(current, filtered, Q.radius(state.filters), favoriteIds(), openShop, fitMap, showMapPreview);
    } catch {
      $("map-panel").hidden = true;
      $("list-panel").hidden = false;

      showError(errorText(new Error("ERR_MAP")));
    }
  }

  /* ====================================
       12-2. 地図の店舗プレビュー（デザイン③：マーカー選択で基本情報）
    ==================================== */

  function hideMapPreview() {
    state.previewShopId = null;
    $("restaurant-list").querySelector(".is-selected")?.classList.remove("is-selected");

    const node = $("map-preview");

    node.hidden = true;
    node.replaceChildren();
  }

  function showMapPreview(shop) {
    state.previewShopId = shop.id;
    $("restaurant-list").querySelectorAll(".gm-shop-card").forEach((card) => {
      card.classList.toggle("is-selected", card.dataset.shopId === shop.id);
    });

    const node = $("map-preview");

    const photo = shopImage(shop, "card").querySelector("img");

    const details = el(
      "button",
      {
        className: "gm-btn gm-btn-primary gm-btn-sm",
        attrs: { type: "button" },
        dataset: { action: "details" },
        on: { click: (event) => openShop(shop, event.currentTarget) },
      },
      "詳細",
      UI.srOnly(`：${shop.name}`),
    );

    node.replaceChildren(
      photo,
      el(
        "div",
        { className: "gm-map-preview-body" },
        el("p", { className: "gm-map-preview-name", text: shop.name || "店舗名なし" }),
        el(
          "div",
          { className: "gm-chip-row" },
          el("span", { className: "gm-chip gm-chip-genre", text: shop.genre || "ジャンル情報なし" }),
        ),
        shopLine("person-walking", "距離", distanceText(shop), "gm-shop-distance"),
      ),
      el(
        "div",
        { className: "gm-map-preview-actions" },
        persistentFavoritesEnabled() && heartButton(shop),
        details,
      ),
      el(
        "button",
        {
          className: "gm-icon-btn gm-icon-btn-sm tw-self-start",
          attrs: { type: "button", "aria-label": "店舗プレビューを閉じる" },
          on: { click: () => { hideMapPreview(); M.invalidate(); $("restaurant-map").focus(); } },
        },
        icon("xmark"),
      ),
    );

    // 店舗カードとして識別できるようにし、モーダルを閉じた後のフォーカス復帰に利用
    node.dataset.shopId = shop.id;
    node.hidden = false;
    M.invalidate();

    UI.announce(`${shop.name}、${distanceText(shop)}`);

    details.focus();
  }

  /* ====================================
       13. 店舗詳細モーダル（M項目）・共有（SH-01／SH-02）
    ==================================== */

  // value は文字列または要素（リンク・チップなど）
  function infoItem(iconName, label, value) {
    const body =
      value instanceof Node
        ? el("div", { className: "gm-info-value" }, value)
        : el("span", { className: "gm-info-value", text: value || "情報なし" });

    return el(
      "li",
      {},
      icon(iconName, "solid", "gm-info-icon"),
      el("div", { className: "tw-min-w-0" }, el("span", { className: "gm-info-label", text: label }), body),
    );
  }

  // 電話番号はホットペッパーAPIの返却項目にないため、店舗ページへ案内する
  function renderShopFavorite(shop) {
    const node = $("shop-favorite");

    const fresh = heartButton(shop, () => {
      state.shopFavoriteChanged = true;
    }, true);

    fresh.id = "shop-favorite";

    node.replaceWith(fresh);
  }

  function openShop(shop, trigger) {
    if (state.page !== "favorites" && !hasValidData()) return renderResults();
    closeShare(false);
    state.currentShop = shop;
    state.shopFavoriteChanged = false;

    $("shop-hero").replaceChildren(shopImage(shop, "hero"));
    $("shop-title").replaceChildren(icon("utensils"), shop.name || "店舗名なし");

    if (persistentFavoritesEnabled()) renderShopFavorite(shop);
    $("detail-compare").replaceChildren(discovery.compareButton(shop));
    discovery.refreshSelection(true);

    $("shop-genres").replaceChildren(
      el("li", {}, el("span", { className: "gm-chip gm-chip-genre", text: shop.genre || "ジャンル情報なし" })),
    );

    $("shop-catch").textContent = shop.catchCopy || "";
    $("shop-catch").hidden = !shop.catchCopy;

    renderShopInfo(shop);
    renderShopFeatures(shop);
    renderShopDetails(shop);
    renderShopActions(shop);

    UI.showModal("shop-modal", {
      trigger,
      fallbackFocus: () => focusShopCard(shop.id),
    });
  }

  function renderShopInfo(shop) {
    const budget = [...new Set([shop.budget, shop.budgetName].filter(Boolean))].join(" ／ ");
    const walk = shop.walkingMinutes ? "約" + shop.walkingMinutes + "分（直線距離換算）" : "";
    $("shop-info").replaceChildren(
      infoItem("location-dot", "住所", displayAddress(shop.address)),
      infoItem("ruler", "直線距離", Q.formatDistance(shop.distanceM)),
      infoItem("person-walking", "概算徒歩時間", walk),
      infoItem("moon", "ディナー予算", budget ? budget + "（掲載情報）" : ""),
    );
    $("shop-basic").replaceChildren(
      infoItem("clock", "営業時間", Q.formatOpenHours(shop.open)),
      infoItem("calendar-xmark", "定休日", shop.close),
      infoItem("train-subway", "最寄り駅", shop.stationName),
      infoItem("person-walking", "交通アクセス", shop.access),
    );
  }

  function renderShopFeatures(shop) {
    const features = [
      ["utensils", "ランチ", shop.lunch], ["credit-card", "カード", shop.card],
      ["car", "駐車場", shop.parking], ["ban-smoking", "禁煙・喫煙", shop.nonSmoking],
      ["wheelchair", "バリアフリー", shop.barrierFree], ["users", "総席数", shop.capacity],
      ["door-closed", "個室", shop.privateRoom], ["wifi", "Wi-Fi", shop.wifi],
      ["child", "お子様連れ", shop.child], ["mug-saucer", "飲料プラン", Q.classify(shop.freeDrink, "softDrinkPlan") === "yes" ? shop.freeDrink : ""],
      ["border-all", "座敷", shop.tatami], ["chair", "掘りごたつ", shop.horigotatsu],
      ["paw", "ペット同伴", shop.pet], ["language", "英語メニュー", shop.english],
      ["sun", "オープンエア", shop.openAir],
      ["layer-group", "食べ放題", shop.freeFood],
    ];
    $("shop-features").replaceChildren(...features.map(([glyph, title, value]) =>
      el("li", { className: "gm-feature" }, icon(glyph), el("strong", { text: title }),
        el("span", { text: String(value ?? "").trim() || "情報なし" })),
    ));
  }

  function renderShopDetails(shop) {
    // 店舗情報を分類ごとの表で表示（行見出し th・分類見出しは rowgroup）
    const detailGroups = [
      [
        "アクセス",
        [
          ["電話番号", shop.url ? "ホットペッパーの店舗ページでご確認ください" : "情報なし"],
          ["利用できるカード", shop.creditCards?.join("・")],
        ],
      ],
      [
        "営業・お支払い",
        [
          ["23時以降の営業", shop.midnight],
          ["予算メモ", shop.budgetMemo],
        ],
      ],
      [
        "席・設備",
        [
          ["宴会最大人数", shop.partyCapacity],
          ["貸切", shop.charter],
        ],
      ],
      [
        "サービス",
        [
          ["コース", shop.course],
        ],
      ],
      [
        "その他",
        [
          ["その他設備", shop.otherMemo],
          ["備考", shop.shopDetailMemo],
        ],
      ],
    ];

    $("shop-details").replaceChildren(
      ...detailGroups.map(([group, rows]) =>
        el(
          "tbody",
          {},
          el("tr", { className: "gm-detail-group" }, el("th", { attrs: { colspan: "2", scope: "rowgroup" }, text: group })),
          ...rows.map(([label, value]) => {
            const text = String(value ?? "").trim();

            return el(
              "tr",
              {},
              el("th", { attrs: { scope: "row" }, text: label }),
              el("td", { className: text ? "" : "gm-detail-empty", text: text || "情報なし" }),
            );
          }),
        ),
      ),
    );

    $("shop-fetched").textContent = state.result?.fetchedAt
      ? `情報取得日時：${formatDate(state.result.fetchedAt)}（営業時間・定休日は変更されている場合があります）`
      : "";
  }

  function renderShopActions(shop) {
    const url = shopUrl(shop);
    $("toggle-share").hidden = !url;
    const actions = $("shop-actions");
    actions.replaceChildren();

    if (S.isDemo() || !navigator.onLine) {
      const text = S.isDemo()
        ? "デモモード｜架空の店舗です。共有・外部リンクは利用できません。"
        : "オフラインです。接続後に店舗詳細を開き直してください。";
      actions.append(el("p", { className: "gm-notice", text }));
      return;
    }

    if (url) actions.append(externalLink("ホットペッパーで開く", url, "arrow-up-right-from-square"));
    const mapsUrl = googleMapsUrl(shop);
    if (mapsUrl) actions.append(externalLink("店舗位置をGoogleマップで開く", mapsUrl, "map"));

    const origin = discovery.current();
    const route = actionButton("徒歩経路を確認", () => {
      if (S.isDemo() || !navigator.onLine) return;
      // 詳細を開いた後に検索地点が変わった場合は、古い座標を送信しない。
      const key = locationKey(origin);
      if (key !== state.locationKey || key !== locationKey(discovery.current())) return;

      const href = GM.Insights.walkingUrl(origin, shop);
      if (href) window.open(href, "_blank", "noopener,noreferrer");
    }, "gm-btn gm-btn-primary", "person-walking");
    route.disabled = ![origin, shop].every((p) => p && S.validCoordinates(p.lat, p.lng));
    actions.append(route, el("p", {
      className: "gm-route-note",
      text: "徒歩経路を開いたときだけ、検索起点と店舗の座標をGoogle マップへ送信します。実際の経路・時間は移動先でご確認ください。",
    }));
  }

  function focusShopCard(shopId) {
    const target = [
      ...document.querySelectorAll(`[data-shop-id="${CSS.escape(shopId)}"] [data-action="details"]`),
    ].find((node) => !node.closest("[hidden]"));

    if (target) {
      target.focus();
      return true;
    }

    return false;
  }

  function setDetailInert(value) {
    for (const node of document.querySelectorAll("#shop-modal .modal-header, #shop-actions, #shop-modal .modal-body > :not(#detail-share-slot)")) {
      node.inert = value;
    }
  }

  function closeShare(restoreFocus = true) {
    setDetailInert(false);
    $("shop-share-panel").hidden = true;
    $("favorite-share-slot").parentElement.classList.remove("has-share");
    $("toggle-share").setAttribute("aria-expanded", "false");
    $("share-url").value = "";
    const trigger = state.shareTrigger;
    const shop = state.sharedShop;
    state.sharedShop = null;
    state.shareTrigger = null;
    if (restoreFocus && trigger) {
      if (trigger.isConnected) trigger.focus();
      else if (shop) focusShopCard(shop.id);
    }
  }

  function openShare(shop, trigger, inFavorites = false) {
    const url = shopUrl(shop);
    if (!url) return;

    const panel = $("shop-share-panel");
    $(inFavorites ? "favorite-share-slot" : "detail-share-slot").append(panel);
    $("favorite-share-slot").parentElement.classList.toggle("has-share", inFavorites);
    state.sharedShop = shop;
    state.shareTrigger = trigger;
    $("share-summary").replaceChildren(shopImage(shop), el("div", {},
      el("p", { className: "gm-list-title", text: shop.name || "店舗名なし" }),
      el("p", { className: "gm-list-sub" }, icon("location-dot"), shop.address || "情報なし"),
    ));
    $("share-url-field").hidden = true;
    $("shop-message").textContent = "";
    $("share-native").parentElement.hidden = !(
      typeof navigator.share === "function" &&
      (typeof navigator.canShare !== "function" || navigator.canShare({ url }))
    );
    $("toggle-share").setAttribute("aria-expanded", String(!inFavorites));
    panel.hidden = false;
    if (!inFavorites) setDetailInert(true);
    $("share-title").focus();
  }

  async function shareNative() {
    const url = shopUrl(state.sharedShop);

    if (!url) throw new Error("ERR_SHARE");

    try {
      await navigator.share({ url, title: state.sharedShop.name, text: [state.sharedShop.name, state.sharedShop.address].filter(Boolean).join(" ") });

      $("shop-message").textContent = "共有メニューを開きました。";
    } catch (error) {
      if (error?.name === "AbortError") return;

      await copyShopLink();
    }
  }

  async function copyShopLink() {
    const url = shopUrl(state.sharedShop);

    if (!url) throw new Error("ERR_SHARE");

    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      try {
        await navigator.clipboard.writeText(url);

        $("shop-message").textContent = "店舗リンクをコピーしました。";

        UI.toast("店舗リンクをコピーしました");

        return;
      } catch {
        // 手動コピーへ切替
      }
    }

    // クリップボード非対応時は手動選択
    $("share-url").value = url;
    $("share-url-field").hidden = false;
    $("share-url").focus();
    $("share-url").select();

    $("shop-message").textContent = "リンクを選択した状態にしました。コピーしてご利用ください。";
  }

  /* ====================================
       14. 絞り込み（SCR-11／SR-03〜11）
    ==================================== */

  function syncFilterControls() {
    $("keyword").value = state.filters.keyword;
    $("sort").value = state.filters.sort;

    $("search-radius").value = state.filters.rangeMode === "walk" ? "w" + state.filters.walkMinutes : state.filters.radiusM;
    $("quick-lunch").setAttribute("aria-pressed", String(state.filters.conditions.includes("lunch")));
  }

  function saveCurrentFilters() {
    const current = discovery.current();

    state.filters = S.cleanFilters(state.filters);

    discovery.clearDraw();
    if (current && !discovery.isTemporary()) {
      S.saveFilters(current.id, {
        ...state.filters,
        favoriteOnly: persistentFavoritesEnabled() && state.filters.favoriteOnly,
      });
    }

    state.visibleCount = C.DISPLAY_COUNT;
    resetListScroll();

    syncFilterControls();
  }

  function applyFilters(options = {}) {
    saveCurrentFilters();

    renderResults(options.fitMap !== false);

    if (state.result) {
      UI.announce(`条件に一致するお店は${state.filtered.length}件です。`);
    }
  }

  function resetFiltersAndApply() {
    const sort = state.filters.sort;

    state.filters = { ...S.defaultFilters(), sort };

    applyFilters();

    UI.toast("検索条件をリセットしました", "info");
  }

  function availableGenres() {
    return Q.getGenres(state.shops);
  }

  function genreIcon(genre = "") {
    if (/カフェ|喫茶|スイーツ/.test(genre)) return "mug-saucer";
    if (/カレー/.test(genre)) return "plate-wheat";
    if (/ラーメン|中華/.test(genre)) return "bowl-food";
    if (/和食|寿司/.test(genre)) return "bowl-rice";
    if (/その他/.test(genre)) return "pizza-slice";
    return "utensils";
  }

  // ジャンルの並び順：取得した店舗の多い順（条件を変えても並びが入れ替わらないよう、取得結果全体で数える）
  function orderedGenres(extra = []) {
    const total = new Map();

    for (const shop of state.shops) {
      if (shop.genre) total.set(shop.genre, (total.get(shop.genre) || 0) + 1);
    }

    for (const name of extra) if (!total.has(name)) total.set(name, 0);

    return [...total.keys()].sort((a, b) =>
      (total.get(b) - total.get(a)) || (/その他/.test(a) - /その他/.test(b)) || a.localeCompare(b, "ja"));
  }

  function countBadge(count) {
    return el("span", { className: "gm-count" }, String(count), el("span", { className: "visually-hidden", text: "件" }));
  }

  function renderQuickGenres() {
    const root = $("quick-genres");
    const focused = root.contains(document.activeElement) ? document.activeElement.dataset.genre : null;
    const all = state.filters.genreNames === null;
    const selected = state.filters.genreNames || [];
    const counts = Q.genreCounts(state.shops, state.filters, favoriteIds());
    const totalCount = Q.filter(state.shops, { ...state.filters, genreNames: null }, favoriteIds()).length;
    // 狭い画面では「すべて」と上位2件を表示し、残りは絞り込み画面にまとめる。
    // 適用中の条件は下のチップからいつでも解除できる。
    const ordered = orderedGenres(selected);
    const shown = phoneMedia.matches
      ? ordered.slice(0, 2)
      : ordered.filter((genre, index) => index < QUICK_GENRE_LIMIT || selected.includes(genre));
    const hiddenCount = ordered.length - shown.length;
    const genres = [null, ...shown];

    const more = $("quick-genres-more");

    more.hidden = hiddenCount <= 0;
    more.setAttribute("aria-label", `ほかの${hiddenCount}ジャンルを絞り込み画面で選ぶ`);
    more.replaceChildren(
      el("span", { className: "gm-more-long", text: `他${hiddenCount}ジャンル` }),
      el("span", { className: "gm-more-short", text: `+${hiddenCount}` }),
      icon("chevron-right"),
    );

    root.replaceChildren(...genres.map((genre) => {
      const active = genre === null ? all : selected.includes(genre);
      const count = genre === null ? totalCount : counts.get(genre) || 0;

      return el("button", {
        className: "gm-genre-tile" + (count === 0 && !active && state.result ? " is-empty" : ""),
        dataset: { genre: genre || "" },
        attrs: { type: "button", "aria-pressed": String(active), title: genre || "すべて" },
        on: { click: () => run(() => {
          if (genre === null) {
            state.filters.genreNames = null;
          } else {
            const next = active ? selected.filter((name) => name !== genre) : [...selected, genre];
            // すべて外した場合は「すべて」に戻す（0件表示にしない）
            state.filters.genreNames = next.length ? next : null;
          }
          applyFilters();
        }) },
      }, icon(genre === null ? "border-all" : genreIcon(genre)), el("span", { text: genre || "すべて" }), state.result ? countBadge(count) : null);
    }));
    if (focused !== null) [...root.children].find((button) => button.dataset.genre === focused)?.focus();
  }

  function updateFilterCount() {
    if (!state.draft) return;
    $("filter-scope").replaceChildren(icon("circle-info"),
      state.result ? `取得済み${state.shops.length}件から絞り込み` : "店舗情報を取得すると条件を適用できます",
    );

    const ids = favoriteIds();
    const count = state.result ? Q.filter(state.shops, state.draft, ids).length : null;
    $("filter-result-count").textContent = count === null ? "" : `${count}件`;
    $("filter-apply-label").textContent = count === null ? "条件を適用" : `${count}件を表示`;

    updateOptionCounts("genre-options", Q.genreCounts(state.shops, state.draft, ids));
    updateOptionCounts("condition-options", Q.conditionCounts(state.shops, state.draft, ids));
  }

  // 入力欄を作り直さずに件数を更新し、フォーカスを保つ。
  function updateOptionCounts(id, counts) {
    const ready = Boolean(state.result);
    for (const label of $(id).querySelectorAll("label")) {
      const input = label.querySelector("input");
      const count = counts.get(input.value) || 0;
      const selectedCondition = id === "condition-options" && input.checked;
      label.querySelector(".gm-opt-count").replaceChildren(ready ? countBadge(count) : "");
      label.classList.toggle("is-empty", ready && count === 0 && !selectedCondition);
    }
  }

  function renderGenreOptions() {
    const saved = state.draft.genreNames || [];
    const genres = availableGenres();

    $("genre-options").replaceChildren(
      ...orderedGenres(saved).map((name) => {
        const missing = !genres.includes(name);

        return el(
          "label",
          { className: "gm-toggle-chip" },
          el("input", {
            attrs: { type: "checkbox", value: name, checked: state.draft.genreNames === null || saved.includes(name) },
          }),
          el("span", { className: "gm-opt-name" }, name, missing ? el("small", { text: "（現在の結果になし）" }) : null),
          el("span", { className: "gm-opt-count" }),
        );
      }),
    );

    updateGenreNote();
  }

  function updateGenreNote() {
    const genres = availableGenres();
    const saved = state.draft.genreNames || [];
    const notes = [];

    if (!genres.length) notes.push("店舗情報の取得後にジャンルを選択できます。");

    const missing = saved.filter((name) => !genres.includes(name));

    if (missing.length && genres.length) {
      notes.push(`保存されたジャンル「${missing.join("・")}」は現在の取得結果にありません。必要に応じて選び直してください。`);
    }

    if (Array.isArray(state.draft.genreNames) && !state.draft.genreNames.length) {
      notes.push("ジャンルが1つも選ばれていないため0件になります。「すべて選択」で元に戻せます。");
    }

    $("genre-note").textContent = notes.join(" ");
    $("genre-note").hidden = !notes.length;
  }

  function renderConditionOptions() {
    $("condition-options").replaceChildren(
      ...Object.entries(Q.CONDITIONS).map(([key, label]) =>
        el(
          "label",
          { className: "gm-check" },
          el("input", {
            attrs: {
              type: "checkbox",
              value: key,
              checked: state.draft.conditions.includes(key),
            },
          }),
          icon(FEATURE_ICONS[key], "solid", "gm-check-icon"),
          el("span", { className: "gm-opt-name", text: label }),
          el("span", { className: "gm-opt-count" }),
        ),
      ),
    );
  }

  function updateRange() {
    const walk = state.draft.rangeMode === "walk";
    $("walk-options").hidden = $("walk-description").hidden = !walk;
    $("distance-options").hidden = walk;
    $("walk-description").textContent = "直線距離換算：" + Q.radius(state.draft) + "m以内（80m/分）";
  }

  function renderBudgetOptions() {
    const selected = state.draft.budgets;
    const options = new Map([...selected, ...Q.budgets(state.shops)].map((item) => [item.code, item]));
    const labels = [null, ...options.values()].map((item) => {
      const checked = item ? selected.some((budget) => budget.code === item.code) : !selected.length;
      const input = el("input", {
        attrs: { type: "checkbox", value: item?.code || "", checked },
        on: { change: () => toggleBudget(item, input.checked) },
      });
      return el("label", { className: "gm-toggle-chip" }, input, item?.name || "指定なし");
    });
    $("budget-options").replaceChildren(...labels);
  }

  function toggleBudget(item, checked) {
    const selected = state.draft.budgets;
    if (!item) state.draft.budgets = [];
    else if (checked) state.draft.budgets = [...selected, item];
    else state.draft.budgets = selected.filter((budget) => budget.code !== item.code);

    renderBudgetOptions();
    const inputs = $("budget-options").querySelectorAll("input");
    const code = item?.code || "";
    [...inputs].find((input) => input.value === code)?.focus();
  }

  function renderFilterControls() {
    $("range-" + state.draft.rangeMode).checked = true;
    $("walk-options").replaceChildren(...C.WALK_OPTIONS.flatMap((n) => [
      el("input", { className: "btn-check", attrs: { type: "radio", name: "walk-time", value: n,
        id: "walk-" + n, checked: state.draft.walkMinutes === n } }),
      el("label", { attrs: { for: "walk-" + n }, text: n ? n + "分以内" : "指定なし" }),
    ]));
    updateRange();
    renderBudgetOptions();
    $("favorite-only").closest(".gm-switch-row").hidden = !persistentFavoritesEnabled();
    $("filter-keyword").value = state.draft.keyword;
    const sortRadio = document.querySelector(`[name="filter-sort"][value="${state.draft.sort}"]`);
    if (sortRadio) sortRadio.checked = true;
    const radio = document.querySelector(`[name="filter-radius"][value="${state.draft.radiusM}"]`);
    if (radio) radio.checked = true;

    renderGenreOptions();
    renderConditionOptions();

    $("favorite-only").checked = state.draft.favoriteOnly;

    updateFilterCount();
  }

  function openFilters(trigger, section = null) {
    state.draft = cloneFilters(state.filters);

    renderFilterControls();

    // 「他◯ジャンル」から開いた場合はジャンル欄を表示する。
    // 動きを抑える設定では表示完了が同期で通知されるため、表示より先に登録する。
    if (section === "genre" || section === "budget") {
      $("filter-sheet").addEventListener("shown.bs.offcanvas", () => {
        $(section + "-options").parentElement.scrollIntoView({ block: "start" });
        $(section + "-options").querySelector("input")?.focus({ preventScroll: true });
      }, { once: true });
    }

    UI.showOffcanvas("filter-sheet", { trigger: trigger || $("open-filter") });
  }

  function readGenreSelection() {
    const inputs = [...$("genre-options").querySelectorAll("input")];

    const checked = inputs.filter((node) => node.checked).map((node) => node.value);

    const genres = availableGenres();

    // 現在の全ジャンルが選択され、取得結果にないジャンルを含まない場合は「すべて」
    const all =
      genres.length > 0 &&
      genres.every((name) => checked.includes(name)) &&
      checked.every((name) => genres.includes(name));

    state.draft.genreNames = all ? null : checked;
  }

  function submitFilters() {
    state.filters = S.cleanFilters({
      ...state.draft,
      keyword: $("filter-keyword").value.trim().slice(0, 150),
      favoriteOnly: $("favorite-only").checked,
    });
    UI.hideOffcanvas("filter-sheet");
    applyFilters();
  }

  /* ====================================
       16. お気に入り（FAV-01／FAV-02）
    ==================================== */

  async function loadFavorites() {
    state.favoriteController?.abort();
    state.favoriteLoading = false;

    const generation = ++state.favoriteGeneration;

    const list = $("favorite-list");
    const stateNode = $("favorite-state");

    list.replaceChildren();
    stateNode.replaceChildren();

    $("favorite-tabs").replaceChildren();
    $("favorite-status").textContent = "";

    const persistent = persistentFavoritesEnabled();
    $("refresh-favorites").hidden = !persistent;
    $("favorite-persistence-note").hidden = persistent;
    state.favoriteResult = null;

    if (!persistent) {
      renderFavorites();
      return;
    }

    const ids = S.getFavoriteIds();

    if (!ids.length) {
      renderFavorites();
      return;
    }
    $("favorite-count").textContent = `${favoriteIds().length}件`;

    state.favoriteController = new AbortController();
    state.favoriteLoading = true;

    stateNode.append(
      stateCard({ type: "loading", title: "通信中…", message: "保存した店舗の最新情報を取得しています。" }),
    );

    try {
      const result = await Q.fetchFavorites(discovery.current(), ids, {
        signal: state.favoriteController.signal,
      });

      if (generation !== state.favoriteGeneration || state.page !== "favorites") return;

      state.favoriteResult = result;

      renderFavorites();
    } finally {
      if (generation === state.favoriteGeneration) state.favoriteLoading = false;
    }
  }

  function renderFavorites() {
    const ids = new Set(favoriteIds());
    const result = (persistentFavoritesEnabled() && state.favoriteResult) || {
      shops: [], missingIds: [], failedIds: [],
    };
    if (state.favoriteLoading && !state.favoriteResult) return;
    const location = discovery.current();
    const byId = new Map([...state.sessionFavorites.values()].map(({ shop }) =>
      [shop.id, Q.withDistance(shop, location)],
    ));
    for (const shop of result.shops) byId.set(shop.id, shop);
    const shops = [...byId.values()].filter((shop) => ids.has(shop.id));
    if (state.sharedShop && !ids.has(state.sharedShop.id)) closeShare(false);

    const genres = Q.getGenres(shops);

    if (state.favoriteGenre && !genres.includes(state.favoriteGenre)) {
      state.favoriteGenre = null;
    }

    const tabs = [{ label: "すべて", value: null, count: shops.length }].concat(
      genres.map((genre) => ({
        label: genre,
        value: genre,
        count: shops.filter((shop) => shop.genre === genre).length,
      })),
    );

    $("favorite-tabs").replaceChildren(
      ...tabs.map((tab) =>
        el(
          "li",
          {},
          el(
            "button",
            {
              className: "gm-chip gm-chip-tab",
              attrs: { type: "button", "aria-pressed": String(state.favoriteGenre === tab.value) },
              on: {
                click: () => {
                  state.favoriteGenre = tab.value;
                  renderFavorites();
                },
              },
            },
            `${tab.label}（${tab.count}）`,
          ),
        ),
      ),
    );

    const needle = Q.normalize($("favorite-keyword").value);
    const visible = Q.sortShops(shops.filter((shop) =>
      (!state.favoriteGenre || shop.genre === state.favoriteGenre) &&
      (!needle || Q.normalize(shop.name).includes(needle) || Q.normalize(shop.nameKana).includes(needle)),
    ), $("favorite-sort").value);
    $("favorite-count").textContent = `${ids.size}件`;

    const list = $("favorite-list");

    list.replaceChildren(...visible.map((shop) => createCard(shop, "favorites")));

    const stateNode = $("favorite-state");

    stateNode.replaceChildren();

    // 掲載終了・欠損と取得失敗を区別し、解除可能にする
    const unresolved = [
      ...result.missingIds
        .filter((id) => ids.has(id) && !byId.has(id))
        .map((id) => ({ id, message: "掲載が終了したか、情報を確認できない店舗です。" })),
      ...result.failedIds
        .filter((id) => ids.has(id) && !byId.has(id))
        .map((id) => ({ id, message: "通信に失敗したため取得できませんでした。" })),
    ];

    for (const item of unresolved) {
      list.append(
        el(
          "li",
          {},
          el(
            "div",
            { className: "gm-list-card" },
            el("span", { className: "gm-list-icon" }, icon("circle-question")),
            el(
              "div",
              { className: "tw-min-w-0 tw-flex-1" },
              el("p", { className: "tw-m-0", text: item.message }),
              el("p", { className: "gm-list-sub", text: `店舗ID：${item.id}` }),
            ),
            actionButton("お気に入りから解除", async () => {
              const ok = await UI.confirm({
                title: "お気に入りを解除",
                message: "この店舗をお気に入りから解除しますか？",
                confirmLabel: "解除する",
                danger: true,
              });

              if (!ok) return;

              if (S.getFavoriteIds().includes(item.id)) S.toggleFavorite(item.id);

              renderFavorites();
            }),
          ),
        ),
      );
    }

    if (!shops.length && !unresolved.length) {
      stateNode.append(
        stateCard({
          type: "favorite",
          title: "お気に入りの店舗はありません",
          message: "店舗のハートボタンから追加できます。",
          actions: [actionButton("店舗検索", () => go("results"), "gm-btn gm-btn-outline-primary gm-btn-sm", "magnifying-glass")],
        }),
      );
    }

    if (shops.length && !visible.length) {
      stateNode.append(stateCard({ type: "info", title: "条件に一致するお気に入りがありません" }));
    }

    if (result.errorCode) {
      stateNode.append(
        stateCard({
          type: "error",
          title: "一部のお気に入りを取得できませんでした",
          message: errorText(new Error(result.errorCode)),
          actions: [actionButton("再試行", loadFavorites, "gm-btn gm-btn-outline-primary gm-btn-sm", "rotate")],
        }),
      );
    }

    $("favorite-status").textContent = result.fetchedAt
      ? `${visible.length}件表示／掲載未確認 ${result.missingIds.filter((id) => ids.has(id)).length}件` +
        `／取得失敗 ${result.failedIds.filter((id) => ids.has(id)).length}件（取得日時：${formatDate(result.fetchedAt)}）`
      : shops.length ? `${visible.length}件表示` : "";
  }

  /* ====================================
       17. プリセット（PRE-01／PRE-02）
    ==================================== */

  async function savePreset() {
    const current = discovery.current();

    if (!current) {
      openLocationEditor();
      return;
    }

    const name = await UI.prompt({
      title: "検索条件をプリセットに保存",
      label: "プリセット名",
      hint: `保存する条件：${Q.describeFilters(state.filters)}`,
      maxLength: 80,
    });

    if (!name) return;

    S.savePreset(current.id, name, state.filters);
    UI.toast(`「${name}」として保存しました`);
  }

  function showPresetForm(item = null, focus = false) {
    state.editingPreset = item;
    $("preset-name").value = item?.name || "";
    $("preset-form-title").replaceChildren(icon(item ? "pen" : "floppy-disk"), item ? "プリセットを編集" : "現在の条件を保存");
    $("preset-replace-row").hidden = !item;
    $("preset-replace").checked = false;
    $("cancel-preset-edit").hidden = !item;
    renderPresetSummary();
    if (focus) $("preset-name").focus();
  }

  function presetFilters() {
    if (state.editingPreset && !$("preset-replace").checked) return state.editingPreset.filters;
    return state.filters;
  }

  function renderPresetSummary() {
    const filters = presetFilters();
    $("preset-location-name").textContent = discovery.current()?.label || "地点未登録";
    $("preset-genres").textContent = filters.genreNames === null ? "すべて" : filters.genreNames.join("・") || "未選択";
    $("preset-radius").textContent = Q.rangeText(filters);
    $("preset-budget").textContent = filters.budgets.map((b) => b.name).join("・") || "指定なし";
    $("preset-conditions").textContent = [
      ...filters.conditions.map((key) => Q.CONDITIONS[key]),
      filters.favoriteOnly ? "お気に入りのみ" : "",
      filters.keyword ? `店名：${filters.keyword}` : "",
    ].filter(Boolean).join("・") || "指定なし";
  }

  function saveInlinePreset() {
    const current = discovery.current();
    const name = $("preset-name").value.trim();
    if (!current || discovery.isTemporary() || !name) {
      $("preset-name").setCustomValidity("プリセット名を入力してください。");
      $("preset-name").reportValidity();
      return;
    }
    S.savePreset(current.id, name, presetFilters(), state.editingPreset?.presetId);
    showPresetForm();
    renderPresets();
    UI.toast(`「${name}」を保存しました`);
  }

  function applyPreset(item) {
    state.filters = cloneFilters(item.filters);

    saveCurrentFilters();

    go("results");

    renderResults();

    // 選択肢が存在しない場合は通知・再設定を可能にする
    const genres = availableGenres();

    const missing = (state.filters.genreNames || []).filter((name) => !genres.includes(name));

    if (state.result && missing.length) {
      showError(
        `プリセットのジャンル「${missing.join("・")}」は現在の取得結果にありません。必要に応じて条件を再設定してください。`,
        {
          action: actionButton("条件を再設定", (event) => openFilters(event.currentTarget), "gm-btn gm-btn-outline gm-btn-sm", "sliders"),
        },
      );
    } else {
      UI.toast(`「${item.name}」を適用しました`, "info");
    }
  }

  function renderPresets() {
    const current = discovery.isTemporary() ? null : discovery.current();
    $("add-preset").disabled = !current;
    const list = $("preset-list");

    if (!state.editingPreset || state.editingPreset.locationId !== current?.id) showPresetForm();
    else renderPresetSummary();
    $("preset-name").disabled = !current;
    $("save-preset-inline").disabled = !current;

    list.replaceChildren();

    if (!current) {
      list.append(
        el(
          "li",
          {},
          stateCard({
            type: "location",
            title: discovery.isTemporary() ? "一時検索中です" : "地点が登録されていません",
            message: "プリセットは登録地点ごとに保存されます。登録地点に戻るか、一時検索地点を登録してください。",
          }),
        ),
      );
      $("add-preset").disabled = true;
      return;
    }

    $("add-preset").disabled = false;

    const presets = S.getPresets(current.id);

    if (!presets.length) {
      list.append(
        el(
          "li",
          {},
          stateCard({
            type: "info",
            title: "保存した検索条件はありません",
            message: "検索結果画面の「条件を保存」や、上のボタンから登録できます。",
          }),
        ),
      );
      return;
    }

    for (const item of presets) {
      const active = JSON.stringify(item.filters) === JSON.stringify(state.filters);
      list.append(el("li", { className: `gm-list-card${active ? " is-active" : ""}` },
        el("span", { className: "gm-preset-icon", attrs: { "aria-hidden": "true" } }, icon("layer-group")),
        el("div", { className: "gm-preset-info" },
          el("h2", { className: "gm-list-title" }, item.name,
            active ? el("span", { className: "gm-badge gm-badge-soft", text: "適用中" }) : null),
          el("p", { className: "gm-list-sub" }, icon("location-dot"), current.label),
          el("ul", { className: "gm-preset-chips", attrs: { "aria-label": "保存した条件" } },
            ...Q.filterParts(item.filters).map((text, index) =>
              el("li", {}, icon(index === 0 ? "location-dot" : index === 1 ? "utensils" : "check"), text)),
          ),
          el("div", { className: "gm-preset-card-actions" },
            active
              ? actionButton("適用中", () => applyPreset(item), "gm-btn gm-btn-soft gm-btn-sm gm-preset-applied", "check")
              : actionButton("適用", () => applyPreset(item), "gm-btn gm-btn-primary gm-btn-sm", "play"),
            actionButton("編集", () => showPresetForm(item, true), "gm-btn gm-btn-outline gm-btn-sm", "pen"),
            actionButton("削除", async () => {
              const ok = await UI.confirm({
                title: "プリセットの削除",
                message: `「${item.name}」を削除しますか？`,
                confirmLabel: "削除する",
                danger: true,
              });
              if (!ok) return;
              S.deletePreset(item.presetId);
              if (state.editingPreset?.presetId === item.presetId) showPresetForm();
              renderPresets();
              UI.toast("プリセットを削除しました");
            }, "gm-btn gm-btn-outline gm-btn-sm", "trash-can"),
          ),
        ),
      ));
    }
  }

  /* ====================================
       18. 外観・設定（UX-07／API-04）
    ==================================== */

  function applyAppearance() {
    const settings = S.load().appSettings;
    const root = document.documentElement;

    const theme =
      settings.theme === "system" ? (themeMedia.matches ? "dark" : "light") : settings.theme;

    root.dataset.theme = theme;
    root.setAttribute("data-bs-theme", theme);
    root.dataset.fontSize = settings.fontSize;
    root.dataset.contrast = settings.contrast ? "high" : "normal";
    root.dataset.reduceMotion = String(settings.reduceMotion);

    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", theme === "dark" ? "#1c1917" : "#9d381a");

    // 文字サイズ変更後に地図サイズを再計算
    M.invalidate();
  }

  function setRadio(name, value) {
    const node = document.querySelector(`input[name="${name}"][value="${value}"]`);

    if (node) node.checked = true;
  }

  function focusSection(heading) {
    heading.tabIndex = -1;
    heading.scrollIntoView({ block: "start" });
    heading.focus({ preventScroll: true });
  }

  function renderSettings() {
    $("settings-version").textContent = `v${C.APP_VERSION}`;
    const settings = S.load().appSettings;

    setRadio("theme", settings.theme);
    setRadio("font-size", settings.fontSize);

    $("high-contrast").checked = settings.contrast;
    $("reduce-motion").checked = settings.reduceMotion;
    $("auto-refresh").disabled = S.isDemo();
    $("auto-refresh").checked = !S.isDemo() && settings.autoRefreshEnabled;
    $("refresh-interval").value = String(settings.interval);
    $("refresh-interval").disabled = S.isDemo() || !settings.autoRefreshEnabled;
  }

  function saveSettingsForm() {
    S.updateSettings({
      theme: document.querySelector('input[name="theme"]:checked')?.value || "light",
      fontSize: document.querySelector('input[name="font-size"]:checked')?.value || "normal",
      contrast: $("high-contrast").checked,
      reduceMotion: $("reduce-motion").checked,
      autoRefreshEnabled: $("auto-refresh").checked,
      interval: Number($("refresh-interval").value),
    });

    applyAppearance();
    renderSettings();

    UI.announce(S.isDemo() ? "デモ中の表示設定を変更しました。" : "設定を保存しました。");
  }

  /* ====================================
       19. データ管理（DATA-01〜06）
    ==================================== */

  function renderData() {
    const data = S.load();

    const kb = (S.getStorageSize() / 1024).toFixed(1);

    $("storage-size").textContent =
      `使用容量：約${kb}KB（地点${data.locations.length}件・プリセット${data.presets.length}件` +
      (C.FAVORITES_ENABLED ? `・お気に入り${data.favorites.length}件` : "") +
      "）";

    $("clear-favorites").hidden = !C.FAVORITES_ENABLED && !state.sessionFavorites.size;
  }

  async function exportBackup() {
    const ok = await UI.confirm({
      title: "バックアップの作成",
      message: "バックアップファイルには登録地点の住所や座標が含まれる場合があります。",
      detail: "他人と共有しない場所に保存してください。",
      confirmLabel: "作成する",
    });

    if (!ok) return;

    S.exportBackup({
      locations: $("include-locations").checked,
      filters: $("include-filters").checked,
      settings: $("include-settings").checked,
    });

    UI.toast("バックアップを作成しました");
  }

  async function readBackup(file) {
    if (file.size > C.MAX_BACKUP_BYTES) throw new Error("ERR_BACKUP_SIZE");
    return S.parseBackup(await file.text());
  }

  async function previewBackup() {
    const input = $("backup-file");
    const file = input.files[0];
    const preview = $("backup-preview");
    preview.textContent = "";
    $("import-backup").disabled = true;
    if (!file) return;

    try {
      const data = await readBackup(file);
      // 読み込み中にファイルが変更された場合は古い結果を表示しない。
      if (file !== input.files[0]) return;
      preview.textContent = `✓ 形式確認済み　登録地点${data.locations.length}件・プリセット${data.presets.length}件`;
      $("import-backup").disabled = false;
    } catch (error) {
      if (file === input.files[0]) preview.textContent = errorText(error);
    }
  }

  async function importBackup() {
    const file = $("backup-file").files[0];

    const mode = document.querySelector('input[name="import-mode"]:checked')?.value || "merge";

    if (!file) {
      UI.toast("バックアップファイルを選択してください。", "warning");
      $("backup-file").focus();
      return;
    }

    const parsed = await readBackup(file);
    if (file !== $("backup-file").files[0]) return;

    const ok = await UI.confirm({
      title: "バックアップの復元",
      message:
        mode === "replace"
          ? "現在の利用者データをすべて上書きします。よろしいですか？"
          : "既存データを残して追加します。よろしいですか？",
      detail: `ファイルの内容：地点${parsed.locations.length}件・プリセット${parsed.presets.length}件` +
        (C.FAVORITES_ENABLED ? `・お気に入り${parsed.favorites.length}件` : "") +
        "・各種設定",
      confirmLabel: "復元する",
      danger: mode === "replace",
    });

    if (!ok) return;

    const report = S.applyBackup(parsed, mode);

    discovery.clearTemporary();
    state.locationKey = undefined;
    $("backup-preview").textContent = "";
    $("backup-file").value = "";
    $("import-backup").disabled = true;

    applyAppearance();
    renderSettings();
    renderData();

    await changeLocation();

    UI.toast(
      mode === "replace"
        ? "バックアップで上書きしました"
        : `復元しました（追加：地点${report.locations}件・プリセット${report.presets}件／重複${report.duplicates}件はスキップ）`,
    );
  }

  async function confirmAndRun(options, handler) {
    const ok = await UI.confirm({ confirmLabel: "削除する", danger: true, ...options });

    if (!ok) return;

    await handler();

    renderData();
  }

  /* ====================================
       20. システムステータス・お知らせ（SCR-19／20／26）
    ==================================== */

  const STATUS_LABELS = Object.freeze({
    online: { label: "正常に稼働中", className: "gm-status-ok" },
    degraded: { label: "一部機能に制限あり", className: "gm-status-warn" },
    maintenance: { label: "メンテナンス中", className: "gm-status-maint" },
    failure: { label: "障害", className: "gm-status-error" },
    success: { label: "正常", className: "gm-status-ok" },
    unknown: { label: "未確認", className: "gm-status-unknown" },
  });

  function statusMeta(value) {
    return STATUS_LABELS[value] || STATUS_LABELS.unknown;
  }

  function renderStatus() {
    const status = state.serverStatus;
    const badge = $("system-status-badge");
    const meta = statusMeta(status?.status);

    badge.textContent = meta.label;
    badge.className = `gm-status-badge ${meta.className}`;

    $("system-status-text").textContent = status
      ? status.message || ""
      : "GASへの接続状態は未確認です。";

    $("system-checked-at").textContent = status?.fetchedAt
      ? `最終確認：${formatDate(status.fetchedAt)}`
      : "";

    const services = Array.isArray(status?.services) ? status.services : [];

    $("service-status-list").replaceChildren(
      ...services.map((service) => {
        const serviceMeta = statusMeta(service.status);

        const details = [];

        if (Number.isFinite(service.successRate)) {
          details.push(`成功率 ${service.successRate}%`);
        }

        if (Number.isFinite(service.responseMs)) {
          details.push(`応答 ${service.responseMs}ms`);
        }

        if (service.checkedAt) {
          details.push(`確認 ${formatDate(service.checkedAt)}`);
        }

        return el(
          "li",
          {},
          el("span", { className: "tw-font-semibold", text: String(service.name || "") }),
          el("span", { className: `gm-status-badge gm-status-sm ${serviceMeta.className}`, text: serviceMeta.label }),
          el("span", { className: "gm-help tw-m-0 tw-w-full", text: details.join("／") }),
        );
      }),
    );

    const notices = Array.isArray(status?.notices) ? status.notices : [];

    $("notice-list").replaceChildren(
      ...(notices.length
        ? notices.map((notice) =>
            el(
              "li",
              {},
              el("p", { className: "gm-help tw-m-0", text: notice.publishedAt ? formatDate(notice.publishedAt).slice(0, 10) : "" }),
              el("h3", { className: "gm-list-title", text: String(notice.title || "") }),
              el("p", { className: "tw-m-0", text: String(notice.body || "") }),
            ),
          )
        : [el("li", { className: "gm-help", text: status ? "現在お知らせはありません。" : "お知らせを取得できていません。" })]),
    );
  }

  async function checkSystemStatus(options = {}) {
    if (S.isDemo() || !navigator.onLine) return;
    state.statusController?.abort();
    const controller = new AbortController();
    state.statusController = controller;
    const badge = $("system-status-badge");

    if (!options.silent) {
      badge.textContent = "確認中…";
      badge.className = "gm-status-badge gm-status-unknown";
    }

    try {
      const result = await A.getStatus({ signal: controller.signal });
      if (controller.signal.aborted) return;

      state.serverStatus = result && typeof result === "object" ? result : null;
      state.serverFavoritesEnabled = result?.favoritesEnabled === true;

      if (result?.status === "online" && state.refreshPaused) {
        state.refreshPaused = false;
      }

      const maintenance = result?.status === "maintenance" || result?.maintenance?.active === true;

      $("maintenance-banner").hidden = !maintenance;
      $("maintenance-text").textContent = maintenance
        ? String(result?.maintenance?.message || "現在メンテナンス中です。終了までお待ちください。")
        : "";

      if (!options.silent) UI.toast("システムの状態を確認しました", "info");
    } catch (error) {
      if (controller.signal.aborted) return;
      state.serverStatus = {
        status: "unknown",
        message: `GASに接続できないため状態を確認できません（${errorCode(error)}）。`,
        fetchedAt: new Date().toISOString(),
      };

      state.serverFavoritesEnabled = false;
    }

    renderStatus();
    updateNav();

    if (state.page === "results") renderResults(false);
    if (state.page === "favorites") run(loadFavorites);
  }

  function renderAbout() {

    $("app-version").textContent = C.APP_VERSION;
    $("privacy-version").textContent = C.PRIVACY_VERSION;
  }

  /* ====================================
       21. 自動更新・保持期限（API-04／PER-02）
    ==================================== */

  async function autoRefresh() {
    if (!S.isDemo() && state.result && !hasValidData()) renderResults(false);
    if (pruneSessionFavorites() && state.page === "favorites") renderFavorites();

    if (
      document.hidden ||
      !navigator.onLine ||
      S.isDemo() ||
      state.loading ||
      state.refreshPaused ||
      UI.isOpen("location-modal") ||
      !discovery.current()
    ) {
      return;
    }

    const settings = S.load().appSettings;

    if (!settings.autoRefreshEnabled) return;

    if (Date.now() - state.lastAttempt >= settings.interval * 60000) {
      const refresh = () => fetchRestaurants({ reason: "auto" });
      if (navigator.locks) {
        await navigator.locks.request("gourmet-map-refresh", { ifAvailable: true }, (lock) => {
          if (lock) return refresh();
          state.lastAttempt = Date.now();
        });
      } else await refresh();
    }
  }

  /* ====================================
       22. イベント登録
    ==================================== */

  function bindEvents() {
    bindNavigationEvents();
    bindResultEvents();
    bindFilterEvents();
    bindShopEvents();
    bindLocationEvents();
    bindPresetEvents();
    bindSettingsEvents();
    bindBackupEvents();
    bindResetEvents();
    bindWindowEvents();
  }

  // run で同期エラーと非同期エラーを共通のメッセージに変換する。
  function onClick(id, handler) {
    $(id).addEventListener("click", (event) => run(() => handler(event)));
  }

  function onSubmit(id, handler) {
    $(id).addEventListener("submit", (event) => {
      event.preventDefault();
      run(handler);
    });
  }

  function bindNavigationEvents() {
    window.addEventListener("hashchange", () => run(() => navigate(currentHash())));
    document.querySelector(".skip-link").addEventListener("click", (event) => {
      event.preventDefault();
      scrollPageTop();
      $("main-content").focus({ preventScroll: true });
    });
  }

  function showMoreResults() {
    const before = state.visibleCount;
    state.visibleCount += C.DISPLAY_COUNT;
    renderResults(false);
    UI.announce(`${Math.min(state.visibleCount, state.filtered.length)}件まで表示しました。`);

    // 追加した最初の店舗から読み進められるようにする。
    const card = $("restaurant-list").children[before];
    card?.scrollIntoView({ block: "start" });
    card?.querySelector('[data-action="details"]')?.focus();
  }

  function bindResultEvents() {
    let keywordTimer;
    $("keyword").addEventListener("input", () => {
      clearTimeout(keywordTimer);
      const key = state.locationKey;
      keywordTimer = setTimeout(() => {
        if (key !== state.locationKey) return;
        run(() => {
          state.filters.keyword = $("keyword").value.trim().slice(0, 150);
          applyFilters({ fitMap: false });
        });
      }, C.SEARCH_DEBOUNCE_MS);
    });

    onClick("refresh-results", () => fetchRestaurants({ force: true }));
    onClick("show-list", () => go("results"));
    onClick("show-map", () => go("map"));
    onClick("load-more", showMoreResults);

    $("sort").addEventListener("change", () => run(() => {
      state.filters.sort = $("sort").value;
      applyFilters({ fitMap: false });
    }));

    $("search-radius").addEventListener("change", (event) => run(() => {
      const value = event.target.value;
      state.filters.rangeMode = value.startsWith("w") ? "walk" : "distance";
      if (state.filters.rangeMode === "walk") state.filters.walkMinutes = Number(value.slice(1));
      else state.filters.radiusM = Number(value);
      applyFilters();
    }));
    onClick("open-filter", (event) => openFilters(event.currentTarget));
    onClick("open-budget", (event) => openFilters(event.currentTarget, "budget"));
    for (const id of ["open-genre-filter", "quick-genres-more"]) {
      onClick(id, (event) => openFilters(event.currentTarget, "genre"));
    }
    onClick("quick-lunch", () => {
      const conditions = state.filters.conditions;
      state.filters.conditions = conditions.includes("lunch")
        ? conditions.filter((condition) => condition !== "lunch")
        : [...conditions, "lunch"];
      applyFilters();
    });
    onClick("quick-save-preset", savePreset);
    onClick("clear-all-filters", () => {
      resetFiltersAndApply();
      $("keyword").focus();
    });

    $("favorite-keyword").addEventListener("input", renderFavorites);
    $("favorite-sort").addEventListener("change", renderFavorites);
    $("restaurant-list").addEventListener("click", onCardClick);
    $("favorite-list").addEventListener("click", onCardClick);
  }

  function bindFilterEvents() {
    onSubmit("filter-form", submitFilters);

    $("filter-keyword").addEventListener("input", () => {
      state.draft.keyword = $("filter-keyword").value.trim().slice(0, 150);
      updateFilterCount();
    });

    // 各入力欄で下書きを更新し、フォームに伝わった change で件数を一度だけ再計算する。
    $("genre-options").addEventListener("change", () => {
      readGenreSelection();
      updateGenreNote();
    });
    $("condition-options").addEventListener("change", () => {
      const checked = $("condition-options").querySelectorAll("input:checked");
      state.draft.conditions = Array.from(checked, (node) => node.value);
    });
    $("favorite-only").addEventListener("change", () => {
      state.draft.favoriteOnly = $("favorite-only").checked;
    });
    $("filter-form").addEventListener("change", (event) => {
      const { name, value } = event.target;
      if (name === "filter-radius") state.draft.radiusM = Number(value);
      if (name === "range-mode") state.draft.rangeMode = value;
      if (name === "walk-time") state.draft.walkMinutes = Number(value);
      if (name === "filter-sort") state.draft.sort = value;
      updateRange();
      updateFilterCount();
    });

    $("select-all-genres").addEventListener("click", () => {
      state.draft.genreNames = null;
      renderGenreOptions();
      updateFilterCount();
      UI.announce("すべてのジャンルを選択しました。");
    });

    $("clear-genres").addEventListener("click", () => {
      state.draft.genreNames = [];
      renderGenreOptions();
      updateFilterCount();
      UI.announce("ジャンルの選択をすべて解除しました。");
    });

    $("reset-filters").addEventListener("click", () => {
      state.draft = S.defaultFilters();
      renderFilterControls();
      UI.announce("条件をクリアしました。「条件を適用」で反映されます。");
    });
  }

  function bindShopEvents() {
    $("shop-modal").addEventListener("keydown", (event) => {
      if (event.key === "Escape" && state.sharedShop) {
        event.stopImmediatePropagation();
        event.preventDefault();
        closeShare();
      }
    }, true);
    $("shop-modal").addEventListener("shown.bs.modal", () => {
      $("shop-title").focus();
      if (window.innerWidth >= 1024 && M.isAvailable()) {
        M.showDetail(discovery.current(), state.currentShop, Q.radius(state.filters));
      }
    });

    $("shop-modal").addEventListener("hidden.bs.modal", () => {
      if ($("shop-share-panel").parentElement === $("detail-share-slot")) closeShare(false);
      M.hideDetail();
      state.currentShop = null;
      const sections = [
        "shop-catch", "shop-title", "shop-genres", "shop-info", "shop-basic",
        "shop-features", "shop-fetched", "detail-compare", "share-summary",
        "shop-hero", "shop-details", "shop-actions",
      ];
      for (const id of sections) $(id).replaceChildren();

      if (state.shopFavoriteChanged) {
        if (state.page === "results") renderResults(false);
        if (state.page === "favorites") renderFavorites();
      }

      state.shopFavoriteChanged = false;
    });

    $("toggle-share").addEventListener("click", (event) => {
      if ($("shop-share-panel").hidden) openShare(state.currentShop, event.currentTarget);
      else closeShare();
    });
    $("close-share").addEventListener("click", () => closeShare());
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && state.sharedShop && state.page === "favorites" && !UI.isOpen("shop-modal") && !UI.isOpen("confirm-modal")) {
        closeShare();
      }
    });
    onClick("share-copy", copyShopLink);
    onClick("share-native", shareNative);
  }

  function bindLocationEvents() {
    onClick("add-location", (event) => openLocationEditor(null, event.currentTarget));
    onClick("location-back", async () => {
      await afterModalHidden("location-modal");
      if (!state.temporaryEditor) go("locations");
    });

    document.querySelectorAll('input[name="location-method"]').forEach((node) => {
      node.addEventListener("change", () => run(() => setLocationMethod(node.value)));
    });

    $("location-modal").addEventListener("shown.bs.modal", () => {
      $("location-title").focus();
      updateLocationMap(true);
    });

    $("location-modal").addEventListener("hidden.bs.modal", () => {
      state.locationGeneration++;
      state.locationController?.abort();
      M.hideLocationPicker();
    });

    onClick("search-address", searchAddress);

    $("address-query").addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.isComposing) {
        event.preventDefault();
        run(searchAddress);
      }
    });

    $("temp-register").addEventListener("click", () => {
      state.temporaryEditor = false;
      $("temp-register").hidden = true;
      $("location-name").closest(".gm-editor-name").hidden = false;
      $("location-name").required = true;
      $("location-title").textContent = "地点として登録";
      $("save-location").replaceChildren(icon("plus"), "登録する");
      setFieldMessage("location-message", "地点名を確認して登録してください。");
      $("location-name").focus();
    });
    onClick("use-gps", useGps);

    // フォーカス移動時にプレビューを展開すると、押下中の保存ボタンが移動してしまう。
    $("preview-coords").addEventListener("click", onCoordinateInput);
    for (const id of ["latitude", "longitude"]) {
      $(id).addEventListener("input", () => {
        showCoordError(null);
        $("location-address").textContent = "";
        $("location-map-wrap").hidden = true;
        M.hideLocationPicker();
      });
    }

    $("location-name").addEventListener("input", () => {
      $("location-name-error").hidden = true;
      $("location-name").removeAttribute("aria-invalid");
    });

    onSubmit("location-form", saveLocationForm);
  }

  function bindPresetEvents() {
    for (const id of ["add-preset", "cancel-preset-edit"]) {
      onClick(id, () => showPresetForm(null, true));
    }
    $("preset-replace").addEventListener("change", renderPresetSummary);
    $("preset-name").addEventListener("input", (event) => event.target.setCustomValidity(""));
    onSubmit("preset-form", saveInlinePreset);
  }

  function bindSettingsEvents() {
    $("settings-form").addEventListener("change", () => run(saveSettingsForm));
    onClick("check-status", () => checkSystemStatus());
    onClick("reset-appearance", () => {
      S.resetAppearance();
      applyAppearance();
      renderSettings();
      UI.toast("表示設定を初期化しました");
    });

    const buttons = document.querySelectorAll("[data-setting-target]");
    buttons.forEach((button) => {
      button.addEventListener("click", () => {
        buttons.forEach((node) => {
          node.setAttribute("aria-pressed", String(node === button));
        });
        focusSection($(button.dataset.settingTarget));
      });
    });
  }

  function bindBackupEvents() {
    onClick("settings-export", () => go("data"));
    for (const id of ["include-locations", "include-settings"]) {
      $(id).addEventListener("change", () => {
        $("export-backup").disabled = !$("include-locations").checked && !$("include-settings").checked;
      });
    }
    $("include-locations").addEventListener("change", (e) => {
      $("include-filters").disabled = !e.target.checked;
      $("include-filters").checked = e.target.checked;
    });
    $("backup-file").addEventListener("change", previewBackup);
    onClick("export-backup", exportBackup);
    onClick("import-backup", importBackup);
  }

  function bindResetEvents() {
    function onConfirm(id, options, handler) {
      onClick(id, () => confirmAndRun(options, handler));
    }

    onConfirm("clear-filters", {
      title: "前回の検索条件を削除",
      message: "すべての地点の前回の検索条件を削除しますか？",
    }, () => {
      S.clearLastFilters();
      state.filters = S.defaultFilters();
      syncFilterControls();
      UI.toast("前回の検索条件を削除しました");
    });

    onConfirm("clear-presets", {
      title: "プリセットを削除",
      message: "すべての地点のプリセットを削除しますか？",
    }, () => {
      S.clearPresets();
      UI.toast("プリセットを削除しました");
    });

    onConfirm("clear-favorites", {
      title: "お気に入りを削除",
      message: "すべてのお気に入りを削除しますか？",
    }, () => {
      S.clearFavorites();
      state.sessionFavorites.clear();
      UI.toast("お気に入りを削除しました");
    });

    onConfirm("reset-settings", {
      title: "設定の初期化",
      message: "表示・自動更新の設定を初期値に戻しますか？",
      confirmLabel: "初期化する",
    }, () => {
      S.resetSettings();
      applyAppearance();
      renderSettings();
      UI.toast("設定を初期化しました");
    });

    onClick("settings-clear", () => $("clear-data").click());
    onConfirm("clear-data", {
      title: "すべての利用者データを削除",
      message: "登録地点・検索条件・プリセット・設定をすべて削除しますか？",
      detail: "この操作は取り消せません。必要な場合は先にバックアップを作成してください。",
    }, () => {
      state.controller?.abort();
      state.favoriteController?.abort();
      state.locationController?.abort();
      S.clear();
      location.hash = "results";
      location.reload();
    });
  }

  function bindWindowEvents() {
    // 地点編集画面の上端を、デモの案内や文字サイズで変化するヘッダーの高さに合わせる。
    if (typeof ResizeObserver === "function") {
      const header = document.querySelector(".gm-header");
      new ResizeObserver(() => {
        $("location-modal").style.setProperty("--gm-header-offset", header.offsetHeight + "px");
      }).observe(header);
    }

    $("app-error-close").addEventListener("click", () => {
      clearError();
      $("main-content").focus();
    });

    themeMedia.addEventListener("change", () => run(applyAppearance));

    phoneMedia.addEventListener("change", () => {
      if (state.page === "results") renderQuickGenres();
    });

    wideMedia.addEventListener("change", () =>
      run(() => {
        if (state.page === "results") renderResults();
        if (state.page === "locations") M.invalidate();
      }),
    );

    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) run(autoRefresh);
    });

    window.addEventListener("storage", (event) => {
      if (S.isDemo() || discovery.isTemporary() || (event.key && event.key !== C.STORAGE_KEY)) return;
      run(async () => {
        if (locationKey(discovery.current()) !== state.locationKey) await changeLocation();
        else renderLocationViews();
      });
    });

    window.addEventListener("online", () => {
      $("offline-banner").hidden = true;
      updateRefreshButtons();
      if (S.isDemo()) return;

      UI.toast("インターネット接続が回復しました", "info");

      run(async () => {
        if (!state.result && discovery.current()) {
          await fetchRestaurants();
        } else {
          await autoRefresh();
        }
      });
    });

    window.addEventListener("offline", () => {
      $("offline-banner").hidden = S.isDemo();
      updateRefreshButtons();
      if (UI.isOpen("shop-modal")) UI.hideModal("shop-modal");
    });

    setInterval(() => run(autoRefresh), 15000);
  }

  /* ====================================
       23. 初期化
    ==================================== */

  async function resetUnreadableData() {
    const ok = await UI.confirm({
      title: "保存データの初期化",
      message: "読み込めない保存データを削除して初期化しますか？",
      confirmLabel: "初期化する",
      danger: true,
    });
    if (!ok) return;

    S.clear();
    location.reload();
  }

  async function initialize() {
    if (!S.isAvailable()) {
      $("storage-banner").hidden = false;
      S.allowReadFallback();
    }

    try {
      S.load();
    } catch (error) {
      const action = actionButton("保存データを初期化", resetUnreadableData, "gm-btn gm-btn-danger gm-btn-sm");
      showError(errorText(error) + " 既存データは削除していません。", { action });
      return;
    }

    if (!navigator.onLine) {
      $("offline-banner").hidden = false;
    }

    discovery.bind();
    bindEvents();
    applyAppearance();

    const current = discovery.current();

    state.filters = current ? S.getFilters(current.id) : S.defaultFilters();

    renderLocationViews();
    syncFilterControls();
    renderSettings();

    navigate(!location.hash && !current ? "guide" : currentHash(), { focus: false });

    if (navigator.onLine && (current || state.page !== "guide") && state.page !== "status") {
      run(() => checkSystemStatus({ silent: true }));
    }

    // 起動時に取得（API-03）
    await changeLocation();
  }

  run(initialize);
})(window.GourmetMap);
