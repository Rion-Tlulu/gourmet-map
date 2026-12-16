import {
  C,
  S,
  Q,
  state as s,
  actions as a,
  go,
  current,
  shops,
  matches,
  el,
  button,
  primary,
  pair,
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
  detailButton,
  choices,
  field,
  icon,
  toast,
  run,
} from "./ui.js";

export const filterPages = [
  "filters",
  "keyword",
  "genre",
  "range",
  "budget",
  "services",
  "presets",
  "editPreset",
  "newPreset",
  "deletePreset",
];
export const sorts = {
  distanceAsc: "近い順",
  distanceDesc: "遠い順",
  nameAsc: "店名の昇順",
  nameDesc: "店名の降順",
};
const genreIcons = new Map([
  ["和食", "rice-bowl"],
  ["洋食", "utensils"],
  ["カフェ", "coffee"],
  ["中華", "noodles"],
  ["イタリアン", "pizza-slice"],
]);
export function genreIcon(genre) {
  return genreIcons.get(genre?.split("・", 1)[0]) || "utensils";
}
export function genres() {
  const all = Q.getGenres(shops());
  const main = [...genreIcons.keys()];
  return [...main.filter((k) => !all.length || all.includes(k)), ...all.filter((k) => !main.includes(k))];
}
export function rangeLabel(f) {
  return f.rangeMode === "walk"
    ? "徒歩 " + (f.walkMinutes ? f.walkMinutes + "分" : "指定なし")
    : "距離  " + Q.formatDistance(f.radiusM);
}
export function genreTile(genre, active, select, edit = false) {
  const tile = button(
    genre || "すべて",
    genre ? genreIcon(genre) : edit ? "layout-grid" : "square-check",
    select,
    active ? (edit ? "chosen" : "primary") : "",
  );
  tile.setAttribute("aria-pressed", Boolean(active));
  return tile;
}
const mutate = (patch) => {
  Object.assign(s.draft, patch);
  a.render();
};
const flip = (list, v) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
const apply = () => a.apply(s.draft);
const savePage = () => {
  s.preset = null;
  s.presetName = "";
  s.editingPreset = true;
  go("newPreset");
};
const rangeText = (f) =>
  f.rangeMode === "walk" && f.walkMinutes ? "徒歩" + f.walkMinutes + "分以内（概算）" : Q.rangeText(f);
const text = (f) => [
  rangeText(f),
  f.genreNames?.join("・") ?? "すべて",
  f.budgets.map((b) => b.name).join("・") || "指定なし",
  f.conditions.map((k) => Q.CONDITIONS[k]).join("・") || "指定なし",
  sorts[f.sort],
];
const summary = (f) =>
  table(
    ["距離・徒歩時間", "ジャンル", "ディナー予算", "設備", "並び替え"].map((key, i) => [key, text(f)[i]]),
  );
function links(f, preset = false) {
  const [distance, genre, budget, services] = text(f);
  return group(
    row("footprints", "距離・徒歩時間", "range", distance),
    row("utensils", "ジャンル", "genre", genre || "未選択"),
    row("japanese-yen", "ディナー予算", "budget", budget),
    row("store", "設備・サービス", "services", services),
    !preset && row("bookmark", "保存した条件", "presets", "プリセットを選択"),
  );
}
function results(save = false) {
  const list = matches(s.draft);
  return panel(
    el(".match-count", h("search", "条件に合うお店"), el("b.count", list.length + "件")),
    list.slice(0, 2).map(preview),
    primary(list.length + "件のお店を見る", "list", apply),
    button("条件をリセット", "rotate-ccw", () => a.apply(S.defaultFilters())),
    save && button("この条件を保存", "bookmark", savePage),
  );
}
function filterHome(keyword) {
  const f = s.draft;
  const input = field(
    keyword ? "店名・読み仮名" : "店名で検索",
    f.keyword,
    "店名・読み仮名を入力",
    "search",
    150,
  );
  function right() {
    if (!keyword) return results(true);
    const list = matches(f);
    return panel(
      h("search", list.length + "件中 " + Math.min(list.length, 1) + "件表示"),
      list.length
        ? [
            el(".hero", photo(list[0])),
            h("utensils", list[0].name),
            para(list[0].catchCopy),
            detailButton(list[0]),
          ]
        : note("条件に合うお店がありません。"),
      primary("検索結果を見る", "list", apply),
    );
  }
  let result = right();
  input.input.oninput = () => {
    f.keyword = input.input.value;
    const next = right();
    result.replaceWith(next);
    result = next;
    const mobileButton = document.querySelector(".apply-mobile");
    if (mobileButton) mobileButton.replaceChildren(icon("list"), matches(f).length + "件のお店を見る");
  };
  input.input.onkeydown = (e) => {
    if (e.key === "Enter" && !e.isComposing) run(apply);
  };
  return page(
    keyword ? "店名で検索" : "絞り込みと並び替え",
    panel(
      input,
      keyword
        ? [
            h("sliders-horizontal", "検索中の条件"),
            summary(f),
            button("検索をクリア", "x", () => mutate({ keyword: "" })),
            button("ほかの条件を変更", "sliders-horizontal", "filters"),
          ]
        : [
            links(f),
            h("arrow-up-down", "並び替え"),
            choices(Object.entries(sorts), f.sort, (v) => mutate({ sort: v })),
            button(matches(f).length + "件のお店を見る", "list", apply, "primary.mobile.apply-mobile"),
          ],
    ),
    result,
  );
}
function presets(p) {
  const list = S.getPresets(current().id);
  const item = s.preset || list[0];
  const back = ["presets", "保存した条件に戻る"];
  if (s.temporary)
    return page(
      "保存した検索条件",
      panel(
        note("条件を保存するには、この地点を登録してください。"),
        primary("地点として登録", "plus", () => {
          s.candidate = s.temporary;
          go("register");
        }),
      ),
      null,
      "filters",
      "絞り込みに戻る",
    );
  if (p === "presets")
    return page(
      "保存した検索条件",
      panel(
        h("bookmark", "プリセット"),
        group(
          list.map((v) =>
            row(
              "bookmark",
              v.name,
              () => {
                s.preset = v;
                a.render();
              },
              Q.describeFilters(v.filters),
              v.presetId === item?.presetId,
            ),
          ),
        ),
        primary("現在の条件を保存", "save", savePage),
        item &&
          button("編集・削除", "pencil", () => {
            s.preset = item;
            s.draft = structuredClone(item.filters);
            s.presetName = item.name;
            s.editingPreset = true;
            go("editPreset");
          }),
      ),
      item
        ? panel(
            h("bookmark", item.name),
            summary(item.filters),
            primary("この条件を適用", "check", () => a.apply(item.filters)),
          )
        : panel(para("この地点に保存した条件はありません。")),
      "filters",
      "絞り込みに戻る",
    );
  if (p === "deletePreset")
    return page(
      "プリセットの削除確認",
      message(
        "trash-2",
        "この条件を削除しますか？",
        para(item.name),
        pair(
          button("キャンセル", "x", "editPreset"),
          primary("削除する", "trash-2", () => {
            S.deletePreset(item.presetId);
            s.preset = null;
            go("presets");
          }),
        ),
      ),
      null,
      ...back,
    );
  const edit = p === "editPreset";
  const title = field("名前", s.presetName, "例　いつものランチ", "bookmark");
  title.input.oninput = () => (s.presetName = title.input.value);
  const save = () => {
    if (!s.presetName?.trim()) return toast("名前を入力してください。");
    s.preset = S.savePreset(current().id, s.presetName, s.draft, edit ? item.presetId : null);
    s.editingPreset = false;
    go("presets");
  };
  return page(
    edit ? "保存した条件を編集" : "検索条件を保存",
    panel(
      h(edit ? "pencil" : "bookmark", "プリセット" + (edit ? "の内容" : "名")),
      title,
      edit ? links(s.draft, true) : note("この条件を登録地点「" + current().label + "」に保存します。"),
      pair(button("キャンセル", "x", "presets"), primary(edit ? "変更を保存" : "保存する", "check", save)),
    ),
    edit
      ? panel(
          h("map-pin", "適用先"),
          para(current().label + "の検索条件に使用します。"),
          matches(s.draft).slice(0, 1).map(preview),
          note("編集しても、ほかの地点のプリセットは変わりません。"),
          button("この条件を削除", "trash-2", "deletePreset"),
        )
      : panel(
          h("sliders-horizontal", "保存する条件"),
          summary(s.draft),
          button("条件を変更する", "pencil", "filters"),
        ),
    ...back,
  );
}
export function filters(p) {
  if (p === "filters" || p === "keyword") return filterHome(p === "keyword");
  if (p === "presets" || p.endsWith("Preset")) return presets(p);
  const f = s.draft;
  const back = s.editingPreset
    ? [s.preset ? "editPreset" : "newPreset", "保存する条件に戻る"]
    : ["filters", "絞り込みに戻る"];
  const done = s.editingPreset ? back[0] : apply;
  const right = () =>
    s.editingPreset ? panel(h("sliders-horizontal", "保存する条件"), summary(f)) : results();
  if (p === "genre") {
    const all = genres();
    return page(
      "ジャンルを選択",
      panel(
        h("utensils", "料理のジャンル"),
        para("選んだジャンルのいずれかに当てはまるお店を表示します。"),
        el(
          ".genres.edit",
          [null, ...all].map((g) =>
            genreTile(
              g,
              g ? f.genreNames?.includes(g) : !f.genreNames,
              () => mutate({ genreNames: g ? flip(f.genreNames || [], g) : null }),
              true,
            ),
          ),
        ),
        pair(
          button("全選択", null, () => mutate({ genreNames: null })),
          primary("すべて解除", null, () => mutate({ genreNames: [] })),
        ),
        note("ジャンルをすべて解除すると、該当するお店は0件になります。"),
        primary("ジャンルを適用", "check", done),
      ),
      right(),
      ...back,
    );
  }
  if (p === "range") {
    const walk = f.rangeMode === "walk";
    const map = el(".location-map");
    map.id = "location-overview-map";
    s.overview = current();
    s.mapRadius = Q.radius(f);
    return page(
      (walk ? "徒歩時間" : "距離") + "で絞り込む",
      panel(
        h("route", "検索の基準"),
        choices(
          [
            ["distance", "直線距離"],
            ["walk", "徒歩時間"],
          ],
          f.rangeMode,
          (rangeMode) => mutate({ rangeMode }),
        ),
        h(walk ? "footprints" : "map-pin", walk ? "徒歩時間の目安" : "地点からの距離"),
        walk
          ? choices(
              [...C.WALK_OPTIONS.slice(1), 0].map((m) => [m, m ? m + "分以内" : "指定なし"]),
              f.walkMinutes,
              (walkMinutes) => mutate({ walkMinutes }),
              3,
            )
          : choices(
              C.DISTANCE_OPTIONS.map((m) => [m, Q.formatDistance(m)]),
              f.radiusM,
              (radiusM) => mutate({ radiusM }),
              3,
            ),
        walk
          ? note("徒歩時間は直線距離を毎分80mで換算した概算です。実際の道のりとは異なります。")
          : para("徒歩時間の条件とは同時に指定できません。"),
        primary(rangeText(f) + "を適用", "check", done),
      ),
      walk
        ? panel(
            h("footprints", rangeText(f) + "の範囲"),
            el("b.count", "直線距離 " + Q.formatDistance(Q.radius(f))),
            matches(f).slice(0, 2).map(preview),
            para("指定した時間内に歩ける範囲の目安です。"),
          )
        : panel(
            h("map", "検索範囲"),
            map,
            note(current().label + "から半径" + Q.formatDistance(f.radiusM) + "以内を検索します。"),
          ),
      ...back,
    );
  }
  if (p === "budget") {
    const options = Q.budgets([
      ...shops(),
      ...f.budgets.map((b) => ({ budgetName: b.name, budgetCode: b.code })),
    ]);
    const codes = f.budgets.map((b) => b.code);
    return page(
      "ディナー予算",
      panel(
        h("japanese-yen", "ディナー予算（掲載情報）"),
        para("いずれかの区分に当てはまるお店を表示します。"),
        choices(
          options.map((b) => [b.code, b.name]),
          codes,
          (v) => mutate({ budgets: options.filter((b) => flip(codes, v).includes(b.code)) }),
        ),
        note("ランチ料金とは異なります。予算を指定した場合、予算が不明のお店は含まれません。"),
        pair(
          button("指定なし", "rotate-ccw", () => mutate({ budgets: [] })),
          primary("適用する", "check", done),
        ),
      ),
      right(),
      ...back,
    );
  }
  const select = (keys) => {
    const options = choices(
      keys.map((k) => [k, Q.CONDITIONS[k]]),
      f.conditions,
      (k) => mutate({ conditions: flip(f.conditions, k) }),
    );
    options.classList.add("services");
    return options;
  };
  return page(
    "設備・サービス",
    panel(
      h("store", "座席・店内設備"),
      para("選んだ項目をすべて満たすお店を表示します。"),
      select([
        "nonSmoking",
        "privateRoom",
        "tatami",
        "horigotatsu",
        "smoking",
        "wifi",
        "parking",
        "barrierFree",
      ]),
      h("coffee", "サービス"),
      select(["lunch", "card", "child", "pet", "freeFood", "english", "openAir", "softDrinkPlan"]),
      note("選択した条件への対応が不明なお店は含まれません。"),
      pair(
        button("指定なし", "rotate-ccw", () => mutate({ conditions: [] })),
        primary("適用する", "check", done),
      ),
    ),
    right(),
    ...back,
  );
}
