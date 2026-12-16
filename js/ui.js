// DOM に渡す店舗名や入力値は、HTML として解釈しない。
export const { Config: C, Storage: S, Search: Q, Api: A, Map: M, Insights: I, Demo: D } = window.GourmetMap;
export const state = {
  page: "",
  result: null,
  filters: S.defaultFilters(),
  limit: C.DISPLAY_COUNT,
  selected: [],
  temporary: null,
  favorites: new Set(),
  shop: null,
  status: null,
};
export const current = () => state.temporary || S.getActiveLocation();
export const shops = () => state.result?.shops || [];
export const matches = (filters = state.filters) => Q.filter(shops(), filters, state.favorites);
export const main = document.querySelector("main");
export const actions = {};
export const go = (page) => actions.go(page);
export function el(selector, ...children) {
  const [tag, ...classes] = selector.split(".");
  const node = document.createElement(tag || "div");
  node.className = classes.filter(Boolean).join(" ");
  node.append(...children.flat(Infinity).filter((c) => c != null && c !== false));
  return node;
}
export function icon(name) {
  if (!name) return null;
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  const use = document.createElementNS(ns, "use");
  use.setAttribute("href", "./assets/vendor/icons.svg#" + name);
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add("icon");
  svg.append(use);
  return svg;
}
let toastTimer;
export function toast(text) {
  const node = document.querySelector("#toast");
  node.textContent = text;
  node.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (node.hidden = true), 3600);
}
export async function run(fn) {
  try {
    await fn();
  } catch (error) {
    const code = error.message;
    if (error.name === "AbortError") return;
    if (code.startsWith("ERR_STORAGE")) return go("storageError");
    if (code.startsWith("ERR_BACKUP")) return go("fileError");
    if (!code.startsWith("ERR_")) console.error(error);
    toast(
      {
        ERR_INPUT: "入力内容を確認してください。",
        ERR_COORD_AREA: "日本国内の地点を指定してください。",
        ERR_DISABLED: "通常モードで利用できます。",
        ERR_RATE_LIMIT: "利用上限に達しました。",
        ERR_OFFLINE: "インターネット接続を確認してください。",
      }[code] || "処理できませんでした。入力や接続を確認して再度お試しください。",
    );
  }
}
export function button(text, name, action, style = "", trailing) {
  const node = el("button." + style, icon(name), text, icon(trailing));
  node.type = "button";
  node.disabled = !action;
  node.onclick = () => run(() => (typeof action === "function" ? action() : go(action)));
  return node;
}
export const primary = (text, name, action) => button(text, name, action, "primary");
export const pair = (...nodes) => el(".pair", nodes);
export const group = (...nodes) => el(".rows", nodes);
export const h = (name, text) => el("h2", icon(name), text);
export const panel = (...nodes) => el("section.panel", nodes);
export const note = (text) => el("aside.note", icon("info"), el("span", text));
export const para = (text) => el("p", text);
export const row = (name, title, action, sub, active = false) =>
  button(
    el("span", el("b", title), sub && el("small", sub)),
    name,
    action,
    "row" + (active ? ".chosen" : ""),
    active ? "circle-check" : "chevron-right",
  );
export const table = (entries) =>
  el(
    "dl",
    entries.map(([key, value]) => el("div", el("dt", key), el("dd", value || "不明"))),
  );
export function page(title, left, right, back = "results", label = "店舗一覧に戻る") {
  return el(
    ".page",
    el(".page-title", button(label, "chevron-left", back, "back"), el("h1", title)),
    el(right ? ".columns" : ".single", left, right),
  );
}
export const message = (name, title, ...nodes) => panel(el(".disc", icon(name)), el("h3", title), nodes);
export function field(label, value = "", placeholder = "", name, limit = 80) {
  const input = el("input");
  Object.assign(input, { value, placeholder, maxLength: limit });
  const node = el("label.field", label, el(".entry", icon(name), input));
  node.input = input;
  return node;
}
export function choices(options, value, select, cols = 2) {
  return el(
    ".choices.cols" + cols,
    options.map(([v, label]) => {
      const multi = Array.isArray(value);
      const active = multi ? value.includes(v) : v === value;
      const btn = button(
        el("span", label),
        multi ? (active ? "square-check" : "square") : active ? "circle-dot" : "circle",
        () => select(v),
        active ? "chosen" : "",
      );
      btn.setAttribute("aria-pressed", active);
      return btn;
    }),
  );
}
export function toggle(label, value, change) {
  const btn = button(
    [el("b", label), el("span", value ? "オン" : "オフ"), el("i")],
    null,
    () => change(!value),
    "toggle",
  );
  btn.setAttribute("role", "switch");
  btn.setAttribute("aria-checked", value);
  return btn;
}
export function image(file, alt = "") {
  return Object.assign(el("img"), { src: "./assets/images/" + file + ".png", alt });
}
export const artwork = () => el(".art", image("storefront", ""));
export function safeUrl(value, domains) {
  try {
    const url = new URL(value);
    if (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.port &&
      domains.some((d) => url.hostname === d || url.hostname.endsWith("." + d))
    )
      return url.href;
  } catch {}
  return null;
}
export function external(text, href, name = "external-link") {
  if (!href || !navigator.onLine || S.isDemo()) return button(text, name, null);
  return Object.assign(el("a.btn", icon(name), text), { href, target: "_blank", rel: "noopener noreferrer" });
}
export const credit = () =>
  !S.isDemo() &&
  el(
    ".credit",
    external("Powered by ホットペッパーグルメ Web サービス", "https://webservice.recruit.co.jp/"),
    "画像提供：ホットペッパーグルメ",
  );
export function photo(shop) {
  const img = el("img");
  const urls = S.isDemo()
    ? [shop.demoImage]
    : (shop.photos || []).map((u) => safeUrl(u, C.IMAGE_DOMAINS)).filter(Boolean);
  urls.push("./assets/images/no-image-shop.png");
  img.alt = "";
  img.referrerPolicy = "no-referrer";
  img.loading = "lazy";
  img.onerror = () => {
    if (urls.length) img.src = urls.shift();
  };
  img.src = urls.shift();
  return img;
}
export const cost = (s) => s.budget || s.budgetName || "不明";
export const walk = (s) => "約" + Q.walkingMinutes(s.distanceM) + "分";
export const dist = (s) => Q.formatDistance(s.distanceM);
export const preview = (s) =>
  el(
    ".preview",
    photo(s),
    el(
      "div",
      el("b", s.name),
      el("strong", (s.genre || "その他") + "　徒歩 " + walk(s)),
      el("span", "ディナー " + cost(s)),
    ),
  );
export const dateText = (value) =>
  value
    ? new Date(value).toLocaleString("ja-JP", {
        timeZone: "Asia/Tokyo",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "未取得";
export function appearance(settings, root = document.documentElement) {
  const { theme, contrast, fontSize, reduceMotion } = settings;
  const dark = theme === "dark" || (theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  Object.assign(root.dataset, {
    theme: dark ? "dark" : "light",
    contrast: contrast ? "high" : "normal",
    fontSize,
    reduceMotion,
  });
}
export function detail(shop, from = state.page) {
  state.shop = shop;
  state.returnTo = from;
  state.returnScroll = window.scrollY;
  go("shop");
}
export function detailButton(shop) {
  return button("詳細を見る", null, () => detail(shop), "primary", "chevron-right");
}
