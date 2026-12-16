import {
  C,
  S,
  Q,
  I,
  M,
  state as s,
  actions as a,
  go,
  current,
  matches,
  detail,
  detailButton,
  shops,
  el,
  icon,
  button,
  primary,
  group,
  row,
  h,
  panel,
  page,
  para,
  note,
  message,
  table,
  preview,
  photo,
  cost,
  walk,
  dist,
  external,
  safeUrl,
  toast,
  dateText,
} from "./ui.js";
import { genres, genreTile, sorts, rangeLabel } from "./filters.js";

const compare = (id) => {
  if (s.selected.includes(id)) s.selected = s.selected.filter((i) => i !== id);
  else if (s.selected.length === 3) return toast("比較できるのは3店までです。");
  else s.selected.push(id);
  if (s.page === "comparison" && s.selected.length < 2) go("compare");
  else a.render();
};
function card(shop, index) {
  const checked = s.selected.includes(shop.id);
  const select = button(
    "比較する",
    checked ? "square-check" : "square",
    () => compare(shop.id),
    "compare-check",
  );
  select.setAttribute("aria-pressed", checked);
  select.setAttribute("aria-label", shop.name + "を比較する");
  const line = (name, text, style = "") => el(".line." + style, icon(name), el("span", text));
  const features = [
    ["card", "カード"],
    ["nonSmoking", "禁煙席"],
    ["wifi", "Wi-Fi"],
    ["lunch", "ランチ"],
  ]
    .filter(([k]) => Q.classify(shop[k], k) === "yes")
    .slice(0, 2)
    .map(([, label]) => label);
  const img = button([photo(shop), el("b.number", index + 1)], null, () => detail(shop), "picture");
  img.setAttribute("aria-label", shop.name + "の詳細");
  return el(
    "article.shop",
    img,
    el(
      ".body",
      el(
        ".name",
        el("h2", shop.name),
        el(".pill", icon(shop.genre === "カフェ" ? "coffee" : "utensils"), shop.genre || "その他"),
      ),
      el("small.tagline", shop.catchCopy),
      line("footprints", "徒歩 " + walk(shop) + "（" + dist(shop) + "）", "walk"),
      line("map-pin", shop.address || "住所不明"),
      line("clock", (shop.open || "営業時間不明") + "　" + (shop.close || "").replace(/曜日$/, "曜休み")),
      line("japanese-yen", "ディナー予算  " + cost(shop)),
      line("train-front", [shop.stationName, features.join("・")].filter(Boolean).join("　"), "desktop"),
      el(".card-actions", select, detailButton(shop)),
    ),
  );
}
const credit = () =>
  !S.isDemo() &&
  el(
    ".credit",
    external("Powered by ホットペッパーグルメ Web サービス", "https://webservice.recruit.co.jp/"),
    "画像提供：ホットペッパーグルメ",
  );
function mapFrame(always = false) {
  const map = el(".map");
  map.id = "restaurant-map";
  const tools = el(".map-tools");
  tools.id = "map-toolbar";
  const around = button(
    "この周辺を検索",
    "search",
    () => {
      const center = M.center();
      if (!center || !S.validCoordinates(center.lat, center.lng))
        return toast("日本国内の地点を選択してください。");
      s.candidate = { lat: center.lat, lng: center.lng, source: "map", label: "地図の中心" };
      go("around");
    },
    "around",
  );
  around.id = "around";
  if (always) around.dataset.always = "";
  around.hidden = !always;
  return el(
    ".map-frame",
    map,
    tools,
    around,
    S.isDemo() &&
      el(
        ".radius-label",
        "半径 " + Q.formatDistance(s.page === "around" ? C.MAX_RADIUS_M : Q.radius(s.filters)),
      ),
    button(current().label, "train-front", "choose", "origin"),
  );
}
export function mountMap() {
  const origin = s.page === "around" ? s.candidate : current();
  const visible = matches().slice(0, s.limit);
  if (S.isDemo() && s.page === "results") {
    const cards = [...document.querySelectorAll(".shop")];
    let previous = -1;
    function syncPins() {
      const index = Math.max(
        0,
        cards.findIndex((card) => card.getBoundingClientRect().bottom > innerHeight * 0.36),
      );
      const first = index - (index % 2);
      if (previous === first) return;
      M.showRestaurants(
        origin,
        visible.slice(first, first + 2),
        Q.radius(s.filters),
        [],
        detail,
        previous < 0,
        (shop) => detail(shop),
        first,
      );
      previous = first;
    }
    syncPins();
    window.addEventListener("scroll", syncPins, { passive: true });
    s.detachPins = () => window.removeEventListener("scroll", syncPins);
    return;
  }
  const radius = s.page === "around" ? C.MAX_RADIUS_M : Q.radius(s.filters);
  M.showRestaurants(origin, visible, radius, [...s.favorites], detail, true, (shop) => {
    s.shop = shop;
    if (s.page === "map") document.getElementById("map-shop").replaceWith(mapShop());
    else detail(shop);
  });
}
function countLabel(n) {
  return n + "件中 " + Math.min(n, s.limit) + "件表示";
}
function mapShop() {
  const shop = s.shop;
  const box = panel(
    h("map-pinned", current().label + "周辺"),
    para(countLabel(matches().length) + "　" + rangeLabel(s.filters)),
    shop
      ? [
          preview(shop),
          table([
            ["住所", shop.address],
            ["営業時間", shop.open],
            ["定休日", shop.close],
          ]),
          note("徒歩は直線距離からの概算です。"),
          detailButton(shop),
        ]
      : para("条件に合うお店がありません。"),
    button("一覧を見る", "list", "results"),
  );
  box.id = "map-shop";
  return box;
}
function empty() {
  return page(
    "検索結果が0件",
    message(
      "search-x",
      "条件に合うお店がありません",
      para(
        current().label +
          "の周辺で、" +
          (Q.describeFilters(s.filters) || "現在の条件") +
          "に合うお店は見つかりませんでした。",
      ),
      note("検索対象は半径3km以内の近い順で最大100件です。地点を変えると別の候補が見つかる場合があります。"),
      primary("条件を変更する", "sliders-horizontal", "filters"),
      shops().length
        ? button("条件をリセット", "rotate-ccw", () => a.apply(S.defaultFilters()))
        : button("検索地点を選ぶ", "map-pin", "choose"),
    ),
    null,
    shops().length ? () => a.apply(S.defaultFilters()) : "choose",
    shops().length ? "店舗一覧に戻る" : "検索地点を選ぶ",
  );
}
export function list() {
  const f = s.filters;
  const all = matches();
  const visible = all.slice(0, s.limit);
  if (!s.loading && !all.length) return empty();
  const toolbar = el(
    ".toolbar",
    button(el("span", current().label), "map-pin", "choose", "", "chevron-down"),
    button("絞り込み", "sliders-horizontal", "filters", "mobile.primary"),
    button(el("span", f.keyword || "店名で検索"), "search", "keyword", "desktop"),
    button(rangeLabel(f), "route", "range", "desktop", "chevron-down"),
    button("ジャンル", "utensils", "genre", "desktop", "chevron-down"),
    button("詳細条件", "sliders-horizontal", "filters", "desktop", "chevron-down"),
    button(sorts[f.sort], "arrow-up-down", "filters", "desktop", "chevron-down"),
  );
  const tiles = el(
    ".genres",
    [null, ...genres().slice(0, 5)].map((genre) =>
      genreTile(genre, genre ? f.genreNames?.includes(genre) : !f.genreNames, () =>
        a.apply({ ...f, genreNames: genre ? [genre] : null }),
      ),
    ),
  );
  const time = () =>
    el("small.time", "取得 " + (s.result?.received || 0) + "件　最終更新  " + dateText(s.result?.fetchedAt));
  const bar = el(
    ".result-bar",
    el(
      "div",
      el("b", s.loading ? "検索中…" : countLabel(all.length)),
      el("small", "徒歩は直線距離からの概算"),
    ),
    !s.loading && time(),
    el(
      ".tools",
      button(
        s.selected.length ? "比較 " + s.selected.length : "比較",
        "square-check",
        !s.loading && "compare",
      ),
      button("おまかせ", "shuffle", !s.loading && "random"),
      button("集計", "chart-column", !s.loading && "stats"),
    ),
  );
  const skeleton = () =>
    el(
      ".shop.ghost",
      el(".picture"),
      [60, 42, 80, 76, 47, 58].map((n) => {
        const bar = el("i");
        bar.style.width = n + "%";
        return bar;
      }),
    );
  return el(
    ".results",
    toolbar,
    s.temporary &&
      el(
        ".temporary",
        icon("clock"),
        "一時検索中",
        button("地点として登録", "plus", () => {
          s.candidate = s.temporary;
          s.edit = null;
          go("register");
        }),
        button("元に戻る", "undo-2", () => {
          a.resetSession();
          go("results");
        }),
      ),
    tiles,
    bar,
    s.result?.limited && note("半径3km以内の近い順で最大100件を検索対象にしています。"),
    s.result?.complete === false && button("一部のデータのみ表示しています", "triangle-alert", "partial"),
    s.loading
      ? el(
          ".loading",
          skeleton(),
          skeleton(),
          el(".ghost-map"),
          el(".spinner", icon("loader-circle"), "お店を探しています…"),
        )
      : el(
          ".results-layout",
          el(
            ".shops",
            visible.map(card),
            all.length > s.limit &&
              button(
                "もっと見る（残り" + (all.length - s.limit) + "件）",
                "plus",
                () => {
                  s.limit += C.DISPLAY_COUNT;
                  a.render();
                },
                "more",
              ),
          ),
          el(".desktop.map-side", mapFrame(), button("店舗地図を開く", "map", "map", "wide")),
        ),
    !s.loading && [time(), credit()],
  );
}
function shopPage(shop) {
  const checked = s.selected.includes(shop.id);
  const demo = S.isDemo();
  return page(
    demo ? "デモの店舗詳細" : "店舗詳細",
    panel(
      h("utensils", shop.name),
      el(".hero", photo(shop)),
      para(shop.catchCopy),
      table([
        ["直線距離", dist(shop)],
        ["徒歩時間", walk(shop) + "（概算）"],
        ["ディナー予算", cost(shop)],
      ]),
      primary(checked ? "比較から外す" : "比較に追加", "square-check", () => compare(shop.id)),
      !demo && button("店舗を共有", "share-2", "share"),
    ),
    panel(
      h("store", "店舗情報"),
      table([
        ["ジャンル", shop.genre],
        ["営業時間", Q.formatOpenHours(shop.open)],
        ["定休日", shop.close],
        ["最寄り駅", shop.stationName],
        ["住所", shop.address],
      ]),
      demo && note("このお店は架空の店舗です。デモでは外部地図や店舗の共有は使えません。"),
      button("設備・サービスを見る", "coffee", "equipment"),
      button(demo ? "デモの地図を見る" : "店舗位置と徒歩経路", "map", "route"),
      !demo && [external("ホットペッパーグルメで見る", safeUrl(shop.url, C.SHOP_URL_DOMAINS)), credit()],
    ),
    s.returnTo || "results",
    { map: "地図に戻る", comparison: "比較に戻る", keyword: "店名検索に戻る", random: "おまかせに戻る" }[
      s.returnTo
    ] || "店舗一覧に戻る",
  );
}
function shopSub(p, shop) {
  const back = ["shop", "店舗詳細に戻る"];
  if (p === "equipment")
    return page(
      "店舗の設備情報",
      panel(
        h("store", shop.name + "の座席と設備"),
        table([
          ["総席数", shop.capacity],
          ["禁煙・喫煙", shop.nonSmoking],
          ["個室", shop.privateRoom],
          ["座敷", shop.tatami],
          ["掘りごたつ", shop.horigotatsu],
          ["オープンエア", shop.openAir],
          ["駐車場", shop.parking],
          ["バリアフリー", shop.barrierFree],
          ["Wi-Fi", shop.wifi],
        ]),
      ),
      panel(
        h("coffee", "サービス"),
        table([
          ["ランチ", shop.lunch],
          ["カード", shop.card],
          ["子連れ", shop.child],
          ["ペット同伴", shop.pet],
          ["英語メニュー", shop.english],
          ["食べ放題", shop.freeFood],
          ["飲料プラン", shop.freeDrink],
        ]),
        note("掲載内容は変更されることがあります。詳細は店舗にご確認ください。"),
        primary("店舗詳細に戻る", "arrow-left", "shop"),
      ),
      ...back,
    );
  if (p === "route") {
    const map = el(".location-map");
    map.id = "detail-map";
    return page(
      "店舗位置と徒歩経路",
      panel(map),
      panel(
        preview(shop),
        table([
          ["出発地点", current().label],
          ["目的地", shop.name],
          ["直線距離", dist(shop)],
        ]),
        para(shop.access),
        S.isDemo()
          ? note("デモでは実際の徒歩経路は表示できません。")
          : [
              external(
                "店舗地図を開く",
                "https://www.google.com/maps/search/?api=1&query=" +
                  encodeURIComponent(shop.lat + "," + shop.lng),
              ),
              note("徒歩経路を開くと、検索地点と店舗の位置をGoogle マップに送信します。"),
              external("徒歩経路を確認", I.walkingUrl(current(), shop), "navigation"),
            ],
      ),
      ...back,
    );
  }
  const url = safeUrl(shop.url, C.SHOP_URL_DOMAINS);
  return page(
    "店舗を共有",
    panel(
      preview(shop),
      note("店舗名と店舗ページのリンクを共有します。検索地点は含まれません。"),
      primary(
        "共有する",
        "share-2",
        !S.isDemo() && url && navigator.share && (() => navigator.share({ title: shop.name, url })),
      ),
      button(
        "リンクをコピー",
        "copy",
        url &&
          (async () => {
            await navigator.clipboard.writeText(url);
            toast("リンクをコピーしました。");
          }),
      ),
      button("閉じる", "x", "shop"),
    ),
    null,
    ...back,
  );
}
export function draw() {
  s.shop = I.draw(matches(), s.lastId);
  s.lastId = s.shop?.id;
}
function random(shop) {
  return page(
    "おまかせで選ぶ",
    panel(
      h("shuffle", "今日の候補"),
      el(".hero", photo(shop)),
      el("b.count", shop.name),
      para(shop.catchCopy),
    ),
    panel(
      h("coffee", shop.genre || "その他"),
      table([
        ["直線距離", dist(shop)],
        ["徒歩時間", walk(shop) + "（概算）"],
        ["ディナー予算", cost(shop)],
        ["営業時間", shop.open],
        ["定休日", shop.close],
      ]),
      note(
        "条件に合う全" +
          matches().length +
          "件から選びました。" +
          (matches().length > 1 ? "もう一度選ぶと、別のお店が表示されます。" : ""),
      ),
      detailButton(shop),
      button("もう一度選ぶ", "shuffle", matches().length > 1 && "random"),
      button("閉じる", "x", "results"),
    ),
  );
}
function comparison(p) {
  const selected = I.select(matches(), s.selected);
  const clear = () => {
    s.selected = [];
    go("results");
  };
  if (p === "compare")
    return page(
      "比較するお店を選ぶ",
      panel(
        h("square-check", "比較するお店  " + selected.length + " / 3店"),
        !selected.length && para("一覧で「比較する」にチェックを入れてください。"),
        selected.map((shop) =>
          el(
            ".compare-item",
            preview(shop),
            button("比較から外す", "square-check", () => compare(shop.id), "chosen"),
          ),
        ),
      ),
      panel(
        h("files", "2〜3店を比較できます"),
        para("一覧または店舗詳細からも選べます。4店目を選ぶ場合は、先に1店外してください。"),
        primary("選んだお店を比較", "table-2", selected.length >= 2 && "comparison"),
        button("一覧からお店を選ぶ", "plus", "results"),
        button("すべて解除", "x", selected.length && clear),
        note("条件から外れたお店は比較から外れます。地点を変えると比較はリセットされます。"),
      ),
    );
  const rows = [
    ["ジャンル", (v) => v.genre],
    ["徒歩（概算）", walk],
    ["直線距離", dist],
    ["ディナー予算", cost],
    ["営業時間", (v) => v.open],
    ["定休日", (v) => v.close],
    ...Object.entries(Q.CONDITIONS).map(([key, label]) => [label, (v) => Q.conditionValue(v, key)]),
  ];
  const grid = el(
    ".comparison",
    el(
      ".compare-head",
      el("b", "比較項目"),
      selected.map((v) => button([photo(v), v.name], null, () => detail(v))),
    ),
    rows.map(([label, get]) =>
      el(
        ".metric",
        el("b", label),
        selected.map((v) => el("span", el("b.sr-only", v.name + "　"), get(v) || "不明")),
      ),
    ),
  );
  grid.style.setProperty("--shops", selected.length);
  const body = page(
    "お店を比較",
    el(
      ".stack",
      el(".summary", el("b", "選択中 " + selected.length + "店"), button("すべて解除", "x", clear)),
      grid,
      button("比較するお店を変更", "square-check", "compare"),
    ),
  );
  body.lastChild.className = "full";
  return body;
}
const metrics = [
  ["genres", "ジャンル別", "utensils", "表示中の件数にかかわらず、条件に合う取得済み店舗を集計しています。"],
  [
    "budgets",
    "ディナー予算別",
    "japanese-yen",
    "掲載されたディナー予算の区分です。ランチの料金とは異なります。",
  ],
  ["walks", "徒歩時間帯別", "footprints", "直線距離を毎分80mで換算した概算です。"],
  ["features", "設備・サービス", "circle-check", "同じお店が複数の項目に含まれます。"],
];
function stats() {
  const data = I.summarize(matches());
  const [key, label, name, tip] = metrics[s.metric || 0];
  const feature = key === "features";
  const rows = feature
    ? [
        [0, "ランチ"],
        [1, "カード"],
        [7, "Wi-Fi"],
        [5, "バリアフリー"],
        [6, "個室"],
        [8, "子連れ"],
      ].map(([i, l]) => [l, ...data.features[i].slice(1)])
    : data[key];
  const max = Math.max(1, ...rows.map((r) => r[1]));
  const choose = () => {
    s.metricMenu = !s.metricMenu;
    a.render();
  };
  return page(
    label + "の集計",
    panel(
      h("chart-column", "取得済み店舗の集計"),
      para(current().label + "　取得 " + (s.result?.received || 0) + "件 ／ 集計対象 " + data.count + "件"),
      feature
        ? h(name, "対応ありの店舗数")
        : el(".field", "集計する項目", button(label, name, choose, "entry.metric-picker")),
      s.metricMenu &&
        group(
          metrics.map(([, title, ic], i) =>
            row(
              ic,
              title,
              () => {
                s.metric = i;
                s.metricMenu = false;
                a.render();
              },
              null,
              key === metrics[i][0],
            ),
          ),
        ),
      el(
        ".bars",
        rows.map(([title, num]) => {
          const fill = el("i");
          fill.style.width = (100 * num) / max + "%";
          return el(".bar", el("b", title), el("b", num + "店"), el(".track", fill));
        }),
      ),
    ),
    panel(
      h("table-2", "数値表"),
      feature && para("各項目の「対応あり」と「不明」の件数です。"),
      table(
        feature
          ? rows.map(([l, n, u]) => [l, "あり " + n + "店 ／ 不明 " + u + "店"])
          : [...rows, ["合計", data.count]].map(([l, n]) => [l, n + "店"]),
      ),
      note(tip),
      button("集計項目を変更", "chart-bar", () => {
        choose();
        mainScroll();
      }),
    ),
  );
}
function mainScroll() {
  document.querySelector(".bars")?.previousElementSibling?.scrollIntoView({ block: "center" });
}
export function discovery(p) {
  if (p === "map" && s.loading) return list();
  if (p === "map") return page("店舗地図", panel(mapFrame(true)), mapShop());
  if (p === "around")
    return page(
      "地図の中心で再検索",
      panel(mapFrame()),
      panel(
        h("search", "この周辺で探しますか？"),
        para("地図の中心を一時的な検索地点にします。登録地点は変更されません。"),
        table([
          ["距離", "3km以内"],
          ["ジャンル", "すべて"],
          ["ディナー予算", "指定なし"],
        ]),
        note("地点が変わると比較とおまかせの結果はリセットされます。"),
        primary("この周辺を検索", "search", () => {
          a.resetSession(s.candidate);
          go("results");
        }),
        button("元の地点に戻る", "undo-2", "map"),
      ),
      "map",
      "地図に戻る",
    );
  if (p === "shop") return shopPage(s.shop);
  if (["equipment", "route", "share"].includes(p)) return shopSub(p, s.shop);
  if (p === "random") return random(s.shop);
  if (p === "stats") return stats();
  if (["compare", "comparison"].includes(p)) return comparison(p);
}
