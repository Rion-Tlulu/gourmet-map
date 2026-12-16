import {
  C,
  S,
  A,
  D,
  state as s,
  actions as a,
  current,
  go,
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
  field,
  choices,
  artwork,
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
function overview(place, ...nodes) {
  s.overview = place;
  const map = el(".location-map");
  map.id = "location-overview-map";
  return panel(
    h(icons[place.source] || "map-pin", place.label),
    map,
    place.address && para(place.address),
    place.attribution && el("small", place.attribution),
    nodes,
  );
}
function use(place) {
  if (!S.validCoordinates(place.lat, place.lng)) return toast("日本国内の地点を指定してください。");
  if (s.registering) {
    s.candidate = { ...place, id: s.edit?.id };
    go(s.edit ? "edit" : "register");
  } else {
    a.resetSession({ ...place, id: "temporary" });
    go("results");
  }
}
function selectPlace(manage) {
  const list = S.getLocations();
  const selected = list.find((p) => p.id === s.place?.id) || list[0];
  const select = () => {
    if (s.temporary || selected.id !== current()?.id) {
      S.selectLocation(selected.id);
      a.resetSession();
    }
    go("results");
  };
  const temp = primary("一時検索する", "search", "temporary");
  const add = primary("地点を追加", "plus", "add");
  return page(
    manage ? "地点管理" : "検索地点を選ぶ",
    panel(
      h("map-pin", "登録地点" + (manage ? "　" + list.length + "件" : "")),
      list.length
        ? group(
            list.map((v, i) =>
              row(
                i === 1 ? "trees" : i === 2 ? "book-open" : icons[v.source] || "map-pin",
                v.label,
                () => {
                  s.place = v;
                  a.render();
                },
                (current()?.id === v.id ? "使用中　" : "") + (v.address || "登録地点"),
                v.id === selected.id,
              ),
            ),
          )
        : para("登録地点がありません。駅名や住所、現在地から探せます。"),
      manage
        ? [
            pair(
              selected &&
                button("編集する", "pencil", () => {
                  s.candidate = s.edit = selected;
                  s.registering = true;
                  go("edit");
                }),
              add,
            ),
            button("一時検索する", "search", "temporary"),
          ]
        : [temp, button("地点を管理する", "map-pinned", "locations")],
    ),
    selected
      ? overview(selected, primary(manage ? "周辺のお店を探す" : "この地点で探す", "search", select))
      : panel(
          artwork(),
          h("map-pinned", "よく使う地点を登録"),
          para("地点を登録すると、次回からすぐに周辺のお店を探せます。"),
          manage ? button("デモを試す", "play", "demo") : add,
        ),
    current() ? "results" : "guide",
    current() ? "店舗一覧に戻る" : "使い方ガイドに戻る",
  );
}
function method() {
  const address = (m) => () => {
    s.method = m;
    s.query = "";
    go("address");
  };
  return page(
    s.registering ? "地点を追加" : "一時検索",
    panel(
      h("search", "検索方法を選ぶ"),
      para(s.registering ? "登録する場所を選んでください。" : "今回だけ使う地点を選んでください。"),
      group(
        row("map-pin", "住所で探す", address("address")),
        row("train-front", "駅名で探す", address("station")),
        row(
          "locate-fixed",
          "現在地を使う",
          S.isDemo() ? null : "gps",
          S.isDemo() ? "デモでは利用できません" : "端末の位置情報を使用",
        ),
        row("crosshair", "緯度・経度を入力", "coordinates"),
        row("map", "地図から選ぶ", "picker"),
      ),
    ),
    panel(
      artwork(),
      h("map-pin", s.registering ? "地点を登録して探す" : "保存せずに探せます"),
      para(
        s.registering
          ? "登録地点と検索条件はこの端末に保存します。"
          : "ページを再読み込みすると一時地点は消えます。いつもの登録地点や検索条件は変わりません。",
      ),
      button("登録地点から選ぶ", "list", "choose"),
    ),
    s.registering ? "locations" : "choose",
    s.registering ? "地点管理に戻る" : "地点選択に戻る",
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
      s.candidate = s.candidates[0];
      if (!s.candidate) toast("候補が見つかりません。入力を変えてください。");
      a.render();
    } finally {
      search.disabled = false;
      search.replaceChildren("検索する");
    }
  };
  const search = primary("検索する", "search", find);
  query.input.onkeydown = (e) => {
    if (e.key === "Enter" && !e.isComposing) run(find);
  };
  return page(
    "住所・駅名で検索",
    panel(
      h("search", "検索の種類"),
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
      s.candidates.length > 0 && [
        h("list", "候補から選択"),
        group(
          s.candidates.map((v) =>
            row(
              icons[mode],
              v.label,
              () => {
                s.candidate = v;
                a.render();
              },
              v.address,
              v === s.candidate,
            ),
          ),
        ),
      ],
    ),
    s.candidates.length
      ? overview(
          s.candidate,
          primary(s.registering ? "この地点を使う" : "ここを検索地点にする", "map-pin", () =>
            use(s.candidate),
          ),
        )
      : panel(
          artwork(),
          note(
            S.isDemo()
              ? "デモでは「みどり駅」など、架空の地点を検索できます。"
              : "検索語をGeoapifyに送信します。",
          ),
        ),
    ...back,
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
  return page(
    "緯度・経度の入力",
    panel(
      h("crosshair", "座標を入力"),
      para("日本国内の地点を十進法の緯度・経度で指定します。"),
      lat,
      lng,
      primary("地図で確認する", "map", () => {
        s.candidate = read();
        a.render();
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
  return page(
    "地図で地点を選択",
    panel(map),
    panel(
      h("locate-fixed", "地図の中心を選択"),
      para("地図をタップするか、ピンを移動して地点を指定してください。"),
      position,
      primary("ここを検索地点にする", "map-pin", () => use(s.candidate)),
      button("緯度・経度を入力", "crosshair", "coordinates"),
      button("住所・駅名で探す", "search", "address"),
    ),
    ...back,
  );
}
function editor(edit) {
  const place = s.candidate || s.edit;
  const name = field("地点名", s.edit?.label || place.label, "例　自宅", "pencil");
  const address = field("住所・駅名", place.address || "", "", "map-pin", 500);
  const save = () => {
    const v = S.saveLocation({
      ...place,
      id: edit ? s.edit.id : undefined,
      label: name.input.value,
      address: address.input.value,
    });
    if (!edit || current()?.id === v.id) a.resetSession();
    go(edit ? "locations" : "results");
  };
  return page(
    edit ? "地点を編集" : "地点を登録",
    panel(
      h(edit ? "pencil" : "map-pin", edit ? "登録内容" : "登録する場所"),
      name,
      address,
      button("場所を変更する", "map", () => {
        s.registering = true;
        go("picker");
      }),
      edit
        ? [
            pair(button("キャンセル", "x", "locations"), primary("変更を保存", "check", save)),
            button("この地点を削除", "trash-2", "delete"),
          ]
        : [
            note("この地点を登録すると、登録した地点はいつでも変更できます。"),
            primary("地点を登録する", "plus", save),
          ],
    ),
    overview(place),
    "locations",
    "地点管理に戻る",
  );
}
export function locations(p) {
  if (p === "choose" || p === "locations") return selectPlace(p === "locations");
  if (p === "temporary" || p === "add") return method();
  const back = [s.registering ? "add" : "temporary", "検索方法に戻る"];
  if (p === "address") return address(back);
  if (p === "coordinates") return coordinatePage(back);
  if (p === "picker") return picker(back);
  if (p === "register" || p === "edit") return editor(p === "edit");
  if (p === "delete")
    return page(
      "地点の削除確認",
      message(
        "triangle-alert",
        "この地点を削除しますか？",
        para(
          "「" +
            s.edit.label +
            "」の検索条件とプリセット" +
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
