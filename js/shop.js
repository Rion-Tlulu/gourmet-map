import {
  C,
  S,
  Q,
  I,
  state,
  current,
  el,
  icon,
  button,
  primary,
  h,
  note,
  para,
  photo,
  cost,
  walk,
  dist,
  safeUrl,
  external,
  credit,
} from "./ui.js";
import { genreIcon } from "./filters.js";

// 「services」は絞り込み画面のため、店舗のサービス情報には別の経路を使う。
const sections = [
  ["shop", "store", "基本情報", overview],
  ["equipment", "door-open", "設備", equipment],
  ["shopServices", "coffee", "サービス", services],
  ["route", "map", "地図", locationInfo],
  ["share", "share-2", "共有", sharing],
];
export const detailPages = sections.map(([key]) => key);

export function shopView(p, shop, compare) {
  const back =
    {
      map: "地図に戻る",
      comparison: "比較に戻る",
      keyword: "店名検索に戻る",
      random: "おまかせに戻る",
    }[state.returnTo] || "店舗一覧に戻る";
  const checked = state.selected.includes(shop.id);
  const toggle = button(
    checked ? "比較から外す" : "比較に追加",
    checked ? "square-check" : "square-plus",
    () => compare(shop.id),
    checked ? "chosen" : "",
  );
  toggle.setAttribute("aria-pressed", checked);
  const nav = el("nav.shop-sections");
  nav.setAttribute("aria-label", "店舗詳細");
  for (const [key, glyph, label] of sections) {
    const item = button(label, glyph, key);
    if (p === key) item.setAttribute("aria-current", "page");
    nav.append(item);
  }
  const [, , label, view] = sections.find(([key]) => key === p);
  const url = !S.isDemo() && safeUrl(shop.url, C.SHOP_URL_DOMAINS);
  return el(
    ".shop-view",
    el(".shop-actions", button(back, "chevron-left", state.returnTo || "results", "back"), toggle),
    el(
      ".shop-title",
      el("h1", shop.name, el("span.sr-only", "　" + label)),
      shop.genre && el(".pill", icon(genreIcon(shop.genre)), shop.genre),
    ),
    el(
      ".shop-facts",
      el(
        "span",
        icon("footprints"),
        Number.isFinite(shop.distanceM) ? "徒歩 " + walk(shop) + "（直線 " + dist(shop) + "）" : "距離不明",
      ),
      el("span", icon("japanese-yen"), "ディナー " + cost(shop)),
    ),
    el("section.shop-sheet", nav, view(shop, url)),
    credit(),
  );
}

function infoRow(glyph, label, value) {
  return el("div", el("dt", icon(glyph), label), el("dd", value || "不明"));
}

function overview(shop, url) {
  const features = ["nonSmoking", "privateRoom", "lunch", "card", "wifi", "parking", "barrierFree", "child"]
    .filter((key) => Q.classify(shop[key], key) === "yes")
    .slice(0, 4);
  return el(
    ".shop-split",
    el(
      "figure.shop-photo",
      photo(shop),
      shop.catchCopy && el("figcaption", shop.catchCopy),
      features.length > 0 &&
        el(
          ".shop-highlights",
          features.map((key) => el("span", icon("check"), Q.CONDITIONS[key])),
        ),
    ),
    el(
      ".shop-info",
      el(
        "dl",
        infoRow("clock", "営業時間", Q.formatOpenHours(shop.open)),
        infoRow("calendar-days", "定休日", shop.close),
        infoRow("train-front", "最寄り駅", shop.stationName),
        infoRow("map-pin", "住所", shop.address),
        shop.budgetMemo && infoRow("japanese-yen", "料金補足", shop.budgetMemo),
      ),
      primary(S.isDemo() ? "デモの地図を見る" : "店舗位置と徒歩経路", "map", "route"),
      url && external("ホットペッパーグルメで見る", url),
      S.isDemo() && para("架空の店舗です。デモでは外部地図と共有は使えません。"),
    ),
  );
}

// 判定は絞り込みと共通。条件付きの案内や補足文は省略しない。
function featureGroup(shop, glyph, title, fields) {
  return el(
    "section",
    h(glyph, title),
    el(
      "dl",
      fields.map(([key, label, suffix]) => {
        const raw = shop[key];
        const value = suffix && /^\d+$/.test(raw) ? raw + suffix : raw;
        const status = Q.classify(raw, key);
        const mark = status === "yes" ? "circle-check" : status === "no" ? "minus" : null;
        return el(
          "div",
          el("dt", label),
          el(
            "dd",
            el("span.feature-value." + status, icon(mark), value || "不明"),
            key === "card" && shop.creditCards?.length > 0 && el("small", shop.creditCards.join("・")),
          ),
        );
      }),
    ),
  );
}

function featureGroups(...groups) {
  return el(
    ".shop-features",
    el(".shop-split", groups),
    para("「不明」は掲載情報から確認できない項目です。詳しくは店舗にご確認ください。"),
  );
}

function equipment(shop) {
  return featureGroups(
    featureGroup(shop, "door-open", "座席・個室", [
      ["capacity", "総席数", "席"],
      ["privateRoom", "個室"],
      ["tatami", "座敷"],
      ["horigotatsu", "掘りごたつ"],
      ["openAir", "オープンエア"],
    ]),
    featureGroup(shop, "store", "店内・駐車場", [
      ["nonSmoking", "禁煙・喫煙"],
      ["wifi", "Wi-Fi"],
      ["barrierFree", "バリアフリー"],
      ["parking", "駐車場"],
    ]),
  );
}

function services(shop) {
  return featureGroups(
    featureGroup(shop, "utensils", "食事・プラン", [
      ["lunch", "ランチ"],
      ["freeFood", "食べ放題"],
      ["freeDrink", "飲料プラン"],
      ...(shop.course ? [["course", "コース"]] : []),
    ]),
    featureGroup(shop, "credit-card", "支払い・利用条件", [
      ["card", "カード"],
      ["child", "お子様連れ"],
      ["pet", "ペット同伴"],
      ["english", "英語メニュー"],
    ]),
  );
}

function locationInfo(shop) {
  const origin = current();
  const valid = origin && [origin, shop].every((v) => S.validCoordinates(v.lat, v.lng));
  const map = el(".location-map");
  map.id = "detail-map";
  const walking = valid && !S.isDemo() && I.walkingUrl(origin, shop);
  const destination =
    walking &&
    "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(shop.lat + "," + shop.lng);
  return el(
    ".shop-split.shop-location",
    valid
      ? el(".shop-map", map, el(".shop-map-caption", para("点線は直線距離です。")))
      : note("位置情報が不足しているため、地図を表示できません。"),
    el(
      ".shop-info",
      el(
        ".shop-stops",
        el("div", el("b.stop-start", "出発"), el("strong", origin?.label || "検索地点")),
        el("div", el("b.stop-end", "店舗"), el("strong", shop.name), shop.address && para(shop.address)),
      ),
      shop.access && el(".shop-access", icon("train-front"), el("span", shop.access)),
      valid && para("徒歩時間は直線距離からの概算です。"),
      S.isDemo()
        ? note("デモの地図は架空の街です。実際の徒歩経路は表示できません。")
        : walking && [
            note("徒歩経路を開くと、出発地点と店舗の位置をGoogle マップに送信します。"),
            external("徒歩経路を確認", walking, "navigation"),
            external("店舗地図を開く", destination),
          ],
    ),
  );
}

function sharing(shop, url) {
  const preview = el(
    ".share-preview",
    photo(shop),
    el("div", el("small", "共有する店舗"), el("strong", shop.name), url && el("span", new URL(url).hostname)),
  );
  if (!url)
    return el(
      ".shop-sharing",
      preview,
      note(
        S.isDemo()
          ? "デモの店舗は共有できません。通常モードでは、店舗名と店舗ページのリンクを共有できます。"
          : "この店舗のリンクが取得できないため、共有できません。",
      ),
      button("店舗詳細に戻る", "arrow-left", "shop"),
    );

  const field = Object.assign(el("input"), { value: url, readOnly: true });
  field.setAttribute("aria-label", "店舗ページのリンク");
  field.onclick = () => field.select();
  const status = el("p");
  status.setAttribute("role", "status");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      status.textContent = "リンクをコピーしました。";
    } catch {
      field.focus();
      field.select();
      status.textContent = "リンクを選択しました。端末のコピー操作をお使いください。";
    }
  };
  const share = async () => {
    try {
      await navigator.share({ title: shop.name, url });
    } catch (error) {
      if (error.name !== "AbortError")
        status.textContent = "共有できませんでした。リンクをコピーしてください。";
    }
  };
  const native = typeof navigator.share === "function";
  return el(
    ".shop-sharing",
    preview,
    note("共有するのは店舗名と店舗ページのリンクです。検索地点や現在地は含みません。"),
    el(".share-link", icon("link"), field),
    el(
      native ? ".pair" : "div.stack",
      native && primary("共有する", "share-2", share),
      button("リンクをコピー", "copy", copy, native ? "" : "primary"),
    ),
    status,
  );
}
