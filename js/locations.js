import {
  M,
  S,
  A,
  D,
  state as s,
  actions as a,
  current,
  go,
  el,
  icon,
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
  field,
  choices,
  run,
  toast,
} from "./ui.js";

export const locationPages = [
  "choose",
  "locations",
  "temporary",
  "add",
  "address",
  "gps",
  "gpsError",
  "coordinates",
  "picker",
  "register",
  "edit",
  "delete",
];
const icons = {
  station: "train-front",
  address: "house",
  map: "map-pin",
  gps: "locate-fixed",
  manual: "crosshair",
};
function placePage(...args) {
  const root = page(...args);
  root.classList.add("places");
  return root;
}
function overviewMap(place) {
  s.overview = place;
  const map = el(".location-map");
  map.id = "location-overview-map";
  return el(".place-map", map, place.attribution && el("small", place.attribution));
}
function overview(place, ...nodes) {
  return panel(
    h(icons[place.source] || "map-pin", place.label),
    place.address && para(place.address),
    nodes,
    overviewMap(place),
  );
}
function previewSelection() {
  a.render();
  // 縦並びの端末では選択結果の決定ボタンまで見えるようにする。
  document.querySelector(".places .columns > :last-child .primary")?.scrollIntoView({ block: "nearest" });
}
function use(place) {
  if (!S.validCoordinates(place.lat, place.lng)) return toast("日本国内の地点を指定してください。");
  if (s.registering) {
    if (s.placeDraft && place.address && place !== s.placeDraft.place) s.placeDraft.address = place.address;
    s.candidate = { ...place, id: s.edit?.id };
    go(s.edit ? "edit" : "register");
  } else {
    a.resetSession({ ...place, id: "temporary" });
    go("results");
  }
}
function selectPlace(manage) {
  const list = S.getLocations();
  const active = current();
  const selected = list.find((p) => p.id === s.place?.id) || list[0];
  const select = () => {
    if (s.temporary || selected.id !== active?.id) {
      S.selectLocation(selected.id);
      a.resetSession();
    }
    go("results");
  };
  const edit = () => {
    s.candidate = s.edit = selected;
    s.registering = true;
    go("edit");
  };
  const add = button("地点を追加", "plus", "add", list.length ? "add-place" : "primary");
  const temp = button("一時検索する", "search", "temporary");
  if (!selected) {
    return placePage(
      manage ? "地点管理" : "検索地点を選ぶ",
      message(
        "map-pinned",
        "検索する場所を選びましょう",
        para("よく使う駅や住所を登録すると、次回からすぐに周辺のお店を探せます。"),
        add,
        temp,
        !S.isDemo() && button("デモを試す", "play", "demo"),
      ),
      null,
      active ? "results" : "guide",
      active ? "店舗一覧に戻る" : "使い方ガイドに戻る",
    );
  }
  const item = (place) => {
    const chosen = selected.id === place.id;
    const node = button(
      [
        el(".place-icon", icon(icons[place.source] || "map-pin")),
        el(
          ".place-text",
          el("span", el("b", place.label), active?.id === place.id && el("small.using", "使用中")),
          el("small", place.address || place.lat.toFixed(5) + " / " + place.lng.toFixed(5)),
        ),
        icon(chosen ? "circle-check" : "circle"),
      ],
      null,
      () => {
        s.place = place;
        previewSelection();
      },
      chosen ? "place-item.chosen" : "place-item",
    );
    node.setAttribute("aria-pressed", chosen);
    return node;
  };
  const items = el(".place-list", list.map(item));
  // 地図を更新した後も、スクロール中の一覧で選択した地点を見失わないようにする。
  const previous = document.querySelector(".place-list")?.scrollTop || 0;
  requestAnimationFrame(() => {
    if (!items.isConnected) return;
    const chosen = items.querySelector(".chosen");
    const bottom = chosen.offsetTop + chosen.offsetHeight;
    items.scrollTop = Math.min(chosen.offsetTop, Math.max(previous, bottom - items.clientHeight));
  });
  return placePage(
    manage ? "地点管理" : "検索地点を選ぶ",
    panel(
      el(
        ".place-heading",
        h("map-pinned", "登録地点"),
        el("b.place-count", list.length + "件"),
        manage ? add : button("地点管理", "settings", "locations"),
      ),
      items,
      temp,
    ),
    panel(
      el(
        ".place-heading",
        h(icons[selected.source] || "map-pin", selected.label),
        manage && button("編集する", "pencil", edit),
      ),
      selected.address && para(selected.address),
      primary(manage ? "周辺のお店を探す" : "この地点で探す", "search", select),
      overviewMap(selected),
    ),
    active ? "results" : "guide",
    active ? "店舗一覧に戻る" : "使い方ガイドに戻る",
  );
}
function address(back) {
  const mode = s.method || "address";
  const station = mode === "station";
  const query = field(
    station ? "駅名" : "住所",
    s.query || "",
    station ? "駅名を入力" : "住所を入力",
    icons[mode],
    150,
  );
  const find = async () => {
    const q = query.input.value.trim();
    if (q.length < 2) return toast("2文字以上を入力してください。");
    const marker = (s.pendingPlace = {});
    search.disabled = true;
    search.textContent = "検索中…";
    try {
      const result = S.isDemo()
        ? { candidates: D.initialData().locations.filter((p) => (p.label + p.address).includes(q)) }
        : await A.geocode(q, mode);
      if (!query.isConnected || marker !== s.pendingPlace) return;
      s.query = q;
      s.candidates = result.candidates.filter((v) => S.validCoordinates(v.lat, v.lng));
      if (s.candidates.length) s.candidate = s.candidates[0];
      else toast("候補が見つかりません。入力を変えてください。");
      a.render();
    } finally {
      search.disabled = false;
      search.replaceChildren(icon("search"), "検索する");
    }
  };
  const search = primary("検索する", "search", find);
  query.input.onkeydown = (e) => {
    if (e.key === "Enter" && !e.isComposing && !search.disabled) run(find);
  };
  query.input.oninput = () => {
    s.pendingPlace = null;
    s.query = query.input.value;
    if (!s.candidates.length) return;
    s.candidates = [];
    // 変換中の入力欄を作り直さず、前の検索語の候補と決定ボタンを取り除く。
    const container = query.closest(".columns");
    M.hideLocationOverview();
    container.querySelector(".place-candidates").remove();
    container.lastElementChild.replaceWith(otherMethods());
  };
  const title = s.page === "address" ? "住所・駅名で検索" : s.registering ? "地点を追加" : "一時検索";
  return placePage(
    title,
    panel(
      h("search", "住所・駅名で探す"),
      choices(
        [
          ["address", "住所"],
          ["station", "駅名"],
        ],
        mode,
        (v) => {
          s.method = v;
          s.query = "";
          s.candidates = [];
          a.render();
        },
      ),
      query,
      search,
      para(
        S.isDemo()
          ? "デモでは「みどり駅」などの架空の地点を検索できます。"
          : "検索語をGeoapifyに送信します。",
      ),
      s.candidates.length > 0 &&
        el(
          ".place-candidates",
          h("list", "候補から選択"),
          group(
            s.candidates.map((v) =>
              row(
                icons[v.source] || icons[mode],
                v.label,
                () => {
                  s.candidate = v;
                  previewSelection();
                },
                v.address,
                v === s.candidate,
              ),
            ),
          ),
        ),
    ),
    s.candidates.length
      ? overview(
          s.candidate,
          primary(s.registering ? "この地点を使う" : "ここを検索地点にする", "map-pin", () =>
            use(s.candidate),
          ),
        )
      : otherMethods(),
    ...back,
  );
}
function otherMethods() {
  return panel(
    h("map-pin", "ほかの方法で探す"),
    group(
      row("map", "地図から選ぶ", "picker"),
      row(
        "locate-fixed",
        "現在地を使う",
        S.isDemo() ? null : "gps",
        S.isDemo() ? "デモでは利用できません" : "端末の位置情報を使用",
      ),
      row("crosshair", "緯度・経度を入力", "coordinates"),
    ),
    note(
      s.registering
        ? S.isDemo()
          ? "デモでの変更は端末に保存されません。"
          : "地点名と場所を確認してから、この端末に登録します。"
        : "今回だけ使う地点です。再読み込みすると元の登録地点に戻ります。",
    ),
  );
}
function coords(place) {
  return table([
    ["緯度", place.lat.toFixed(6)],
    ["経度", place.lng.toFixed(6)],
  ]);
}
function coordinatePage(back) {
  const pt = s.candidate;
  const lat = field("緯度", pt.lat.toFixed(6), "例 35.000000", "crosshair");
  const lng = field("経度", pt.lng.toFixed(6), "例 135.000000", "crosshair");
  lat.input.inputMode = lng.input.inputMode = "decimal";
  const read = () => {
    const place = {
      lat: Number(lat.input.value),
      lng: Number(lng.input.value),
      source: "manual",
      label: "指定した地点",
    };
    if (!S.validCoordinates(place.lat, place.lng)) throw Error("ERR_COORD_AREA");
    return place;
  };
  return placePage(
    "緯度・経度の入力",
    panel(
      h("crosshair", "座標を入力"),
      para("日本国内の地点を十進法の緯度・経度で指定します。"),
      pair(lat, lng),
      primary("地図で確認する", "map", () => {
        s.candidate = read();
        previewSelection();
      }),
      note("地図の位置を確認してから、検索地点を決定してください。"),
    ),
    overview(
      { ...pt, label: "地点のプレビュー" },
      primary("この地点を使う", "check", () => use(read())),
    ),
    ...back,
  );
}
function picker(back) {
  const map = el(".location-map.tall");
  map.id = "location-map";
  const position = el("div", coords(s.candidate));
  s.pick = (place) => {
    s.candidate = { ...place, label: "地図で選んだ地点" };
    position.replaceChildren(coords(place));
  };
  return placePage(
    "地図で地点を選択",
    panel(h("map", "ピンの位置を確認"), map),
    panel(
      h("locate-fixed", "選択中の位置"),
      para("地図をタップするか、ピンを移動して場所を選んでください。"),
      position,
      primary(s.registering ? "この地点を使う" : "ここを検索地点にする", "map-pin", () => use(s.candidate)),
      button("緯度・経度を入力", "crosshair", "coordinates"),
      button("住所・駅名で探す", "search", "address"),
    ),
    ...back,
  );
}
function editor(edit) {
  const place = s.candidate || s.edit;
  const name = field("地点名", s.placeDraft?.label ?? s.edit?.label ?? place.label, "例　自宅", "pencil");
  const address = field(
    "住所・駅名（任意）",
    s.placeDraft?.address ?? place.address ?? "",
    "",
    "map-pin",
    500,
  );
  const remember = () => {
    s.placeDraft = { label: name.input.value, address: address.input.value, place };
  };
  const save = () => {
    if (!name.input.value.trim()) {
      name.input.focus();
      return toast("地点名を入力してください。");
    }
    const v = S.saveLocation({
      ...place,
      id: edit ? s.edit.id : undefined,
      label: name.input.value,
      address: address.input.value,
    });
    if (!edit || current()?.id === v.id) a.resetSession();
    s.place = v;
    s.placeDraft = null;
    go(edit ? "locations" : "results");
    toast(edit ? "変更を保存しました。" : "地点を登録しました。");
  };
  return placePage(
    edit ? "地点を編集" : "地点を登録",
    panel(
      h(edit ? "pencil" : "map-pin", edit ? "登録内容" : "登録する場所"),
      name,
      address,
      para("住所・駅名を入力してもピンは移動しません。検索の中心は地図で変更できます。"),
      edit
        ? [
            pair(button("キャンセル", "x", "locations"), primary("変更を保存", "check", save)),
            button(
              "この地点を削除",
              "trash-2",
              () => {
                remember();
                go("delete");
              },
              "remove-place",
            ),
          ]
        : primary("地点を登録する", "plus", save),
    ),
    panel(
      el(
        ".place-heading",
        h("map-pin", "検索の中心"),
        button("場所を変更する", "map", () => {
          remember();
          s.registering = true;
          go("picker");
        }),
      ),
      overviewMap(place),
    ),
    "locations",
    "地点管理に戻る",
  );
}
export function locations(p) {
  if (p === "choose" || p === "locations") return selectPlace(p === "locations");
  if (p === "temporary" || p === "add")
    return address(s.registering ? ["locations", "地点管理に戻る"] : ["choose", "地点選択に戻る"]);
  const back = s.placeDraft
    ? [
        () => {
          s.candidate = s.placeDraft.place;
          go(s.edit ? "edit" : "register");
        },
        "入力内容に戻る",
      ]
    : [s.registering ? "add" : "temporary", "検索方法に戻る"];
  if (p === "address") return address(back);
  if (p === "coordinates") return coordinatePage(back);
  if (p === "picker") return picker(back);
  if (p === "register" || p === "edit") return editor(p === "edit");
  if (p === "delete")
    return page(
      "地点の削除確認",
      message(
        "triangle-alert",
        "「" + s.edit.label + "」を削除しますか？",
        s.edit.address && para(s.edit.address),
        para(
          "この地点の検索条件とプリセット" +
            S.countLocationRelations(s.edit.id).presets +
            "件も削除します。この操作は取り消せません。",
        ),
        pair(
          button("キャンセル", "x", "edit"),
          primary("削除する", "trash-2", () => {
            const active = current()?.id === s.edit.id;
            S.deleteLocation(s.edit.id);
            if (active) a.resetSession();
            go("locations");
          }),
        ),
      ),
      null,
      "locations",
      "地点管理に戻る",
    );
  if (p === "gpsError")
    return page(
      "位置情報を利用できない場合",
      message(
        "map-pin",
        "現在地を取得できませんでした",
        para("端末とブラウザの位置情報の設定を確認してください。"),
        primary("もう一度試す", "refresh-cw", "gps"),
        button("住所・駅名で探す", "search", "address"),
      ),
      null,
      ...back,
    );
  return page(
    "現在地の利用",
    message(
      "locate-fixed",
      "現在地を使いますか？",
      para("周辺のお店を探すために現在地を取得します。"),
      note("端末で許可したときに一度だけ取得します。位置情報の継続追跡は行いません。"),
      primary("現在地を取得する", "locate-fixed", async () => {
        let place;
        try {
          place = await A.getCurrentPosition();
        } catch {}
        if (s.page !== "gps") return;
        if (place && S.validCoordinates(place.lat, place.lng)) use(place);
        else go("gpsError");
      }),
      button("ほかの方法で探す", "arrow-left", back[0]),
    ),
    null,
    ...back,
  );
}
