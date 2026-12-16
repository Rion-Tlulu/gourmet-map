import {
  C,
  S,
  D,
  state as s,
  actions as a,
  go,
  current,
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
  preview,
  choices,
  toggle,
  artwork,
  toast,
  dateText,
  appearance,
  run,
  external,
} from "./ui.js";
import { hasUpdate, update, install } from "./pwa.js";
export const settingsPages = [
  "settings",
  "appearance",
  "refresh",
  "backup",
  "restore",
  "reset",
  "help",
  "privacy",
  "about",
  "licenses",
  "install",
  "news",
  "status",
];
const themes = { light: "ライト", dark: "ダーク", system: "システム連動" };
const sizes = { normal: "標準", large: "大", "extra-large": "特大" };
const interval = (n) => (n >= 60 ? n / 60 + "時間" : n + "分");
const sub = (title, left, right) => page(title, left, right, "settings", "設定に戻る");
const demoButton = () =>
  S.isDemo()
    ? primary("通常に戻る", "undo-2", () => a.switchMode(false))
    : primary("デモを試す", "play", "demo");
const statusName = () =>
  !navigator.onLine
    ? "オフライン"
    : S.isDemo()
      ? "デモモード"
      : { online: "利用可能", maintenance: "メンテナンス中", degraded: "一部利用不可" }[s.status?.status] ||
        "未確認";
function home() {
  const cfg = S.load().appSettings;
  return page(
    "設定",
    panel(
      h("settings", "表示と更新"),
      group(
        row(
          "palette",
          "外観と文字",
          "appearance",
          (cfg.contrast ? "ハイコントラスト" : themes[cfg.theme]) + "・" + sizes[cfg.fontSize],
        ),
        row(
          "refresh-cw",
          "自動更新",
          "refresh",
          cfg.autoRefreshEnabled ? "オン・" + interval(cfg.interval) + "ごと" : "オフ",
        ),
        row("smartphone", "ホーム画面に追加", "install"),
      ),
      h("database", "保存データ"),
      S.isDemo()
        ? note("デモの変更は保存されません。バックアップや復元には通常モードをご利用ください。")
        : group(
            row("download", "バックアップ", "backup"),
            row("upload", "データを復元", "restore"),
            row("trash-2", "保存データを初期化", "reset"),
          ),
    ),
    panel(
      h("circle-help", "サポート"),
      group(
        row("bell", "お知らせ", "news", hasUpdate() ? "新しいバージョンがあります" : "アプリの更新について"),
        row("book-open", "使い方とよくある質問", "help"),
        row("shield-check", "プライバシーポリシー", "privacy"),
        row("info", "アプリ情報・ライセンス", "about"),
        row("activity", "サービスの状態", "status", statusName()),
      ),
      demoButton(),
    ),
  );
}
function display(p) {
  const cfg = s.settings;
  const change = (key) => (value) => {
    cfg[key] = value;
    a.render();
  };
  const save = () => {
    const { theme, contrast, reduceMotion, fontSize, interval, autoRefreshEnabled } = cfg;
    const patch =
      p === "refresh" ? { interval, autoRefreshEnabled } : { theme, contrast, reduceMotion, fontSize };
    appearance(S.updateSettings(patch));
    go("settings");
    toast("設定を保存しました。");
  };
  if (p === "refresh")
    return sub(
      "自動更新",
      panel(
        toggle("自動で更新する", cfg.autoRefreshEnabled, change("autoRefreshEnabled")),
        h("clock", "更新間隔"),
        choices(
          C.REFRESH_OPTIONS.map((n) => [n, interval(n)]),
          cfg.interval,
          change("interval"),
          3,
        ),
        note("アプリを表示していない間とオフライン中は更新を停止します。"),
        primary("更新設定を保存", "check", save),
      ),
      panel(
        h("refresh-cw", "店舗情報の取得状況"),
        table([
          ["検索地点", current()?.label || "未選択"],
          ["取得件数", (s.result?.received || 0) + "件"],
          ["最終取得", dateText(s.result?.fetchedAt) + "（日本時間）"],
        ]),
        para("同じ検索結果を再利用した場合、取得日時は前回のままです。"),
        button("今すぐ更新", "refresh-cw", current() && (() => a.search(true))),
      ),
    );
  const example = D.nearby(D.initialData().locations[0]).shops[0];
  const sample = panel(
    h("eye", "表示例"),
    preview(example),
    table([
      ["営業時間", example.open],
      ["定休日", example.close],
      ["ディナー予算", example.budget],
    ]),
    button("詳細を見る", null, () => toast("文字サイズと配色の表示例です。"), "primary", "chevron-right"),
    note("見やすい文字の大きさや配色を選んでください。"),
  );
  sample.querySelector("img").src = example.demoImage;
  appearance(cfg, sample);
  return sub(
    "外観と文字",
    panel(
      h("palette", "外観"),
      choices(Object.entries(themes), cfg.theme, change("theme"), 3),
      toggle("ハイコントラスト", cfg.contrast, change("contrast")),
      h("type", "文字サイズ"),
      choices(Object.entries(sizes), cfg.fontSize, change("fontSize"), 3),
      toggle("動きを減らす", cfg.reduceMotion, change("reduceMotion")),
      primary("設定を保存", "check", save),
    ),
    sample,
  );
}
function data(p) {
  if (S.isDemo()) return sub("保存データ", panel(note("通常モードで利用できます。"), demoButton()));
  const db = S.load();
  if (p === "backup")
    return sub(
      "バックアップ",
      panel(
        h("download", "保存するデータ"),
        table([
          ["登録地点", db.locations.length + "件"],
          ["地点別の検索条件", Object.keys(db.lastFilters).length + "件"],
          ["プリセット", db.presets.length + "件"],
          ["表示・更新設定", "含む"],
        ]),
        note("位置情報を含むファイルです。保存場所や共有先にご注意ください。"),
        primary("JSONファイルを保存", "download", () => S.exportBackup()),
      ),
      panel(
        h("shield-check", "バックアップの対象外"),
        para("店舗情報や画像、検索履歴、一時検索の地点、デモの内容、比較や集計の結果は含みません。"),
        h("smartphone", "他の端末に移すには"),
        para("保存したファイルを移行先の端末で開き、「データを復元」から読み込んでください。"),
        button("データを復元", "upload", "restore"),
      ),
    );
  if (p === "reset")
    return sub(
      "保存データの初期化",
      message(
        "triangle-alert",
        "保存データを消去しますか？",
        para(
          "この端末の登録地点、検索条件、プリセット、表示・更新設定を消去します。この操作は取り消せません。",
        ),
        button("先にバックアップする", "download", "backup"),
        pair(
          button("キャンセル", "x", "settings"),
          primary("初期化する", "trash-2", () => {
            S.clear();
            a.resetSession();
            appearance(S.defaultSettings());
            go("guide");
            toast("保存データを初期化しました。");
          }),
        ),
      ),
    );
  const file = Object.assign(el("input"), { type: "file", accept: ".json,application/json", hidden: true });
  file.onchange = () =>
    run(async () => {
      const selected = file.files[0];
      if (!selected) return;
      try {
        if (selected.size > C.MAX_BACKUP_BYTES) throw Error("ERR_BACKUP_SIZE");
        const content = S.parseBackup(await selected.text());
        if (!file.isConnected) return;
        s.backup = { content, name: selected.name, mode: "merge" };
      } catch {
        if (file.isConnected) go("fileError");
        return;
      }
      a.render();
    });
  const b = s.backup;
  const add = b?.mode !== "replace";
  const incoming = b?.content.locations || [];
  const dup = incoming.filter((o) =>
    db.locations.some((v) => v.id === o.id || (v.label === o.label && v.lat === o.lat && v.lng === o.lng)),
  );
  const restore = () => {
    if (!add && !confirm("現在の保存データをバックアップの内容で上書きしますか？")) return;
    S.applyBackup(b.content, b.mode);
    s.backup = null;
    a.resetSession();
    appearance(S.load().appSettings);
    go("settings");
    toast("データを復元しました。");
  };
  return sub(
    "データの復元",
    panel(
      h("upload", "バックアップを選ぶ"),
      file,
      el(".field", "JSONファイル", el(".entry", icon("file-check"), b?.name || "未選択")),
      button(b ? "別のファイルを選択" : "ファイルを選択", "folder-open", () => file.click()),
      h("files", "復元方法"),
      choices(
        [
          ["merge", "追加"],
          ["replace", "上書き"],
        ],
        b?.mode || "merge",
        b
          ? (mode) => {
              b.mode = mode;
              a.render();
            }
          : () => toast("先にファイルを選択してください。"),
      ),
      para("追加では今のデータを残します。上書きでは現在のデータが置き換わります。"),
    ),
    panel(
      h("file-check", "復元前の確認"),
      b
        ? [
            table([
              ["形式", "確認済み"],
              ["登録地点", incoming.length + "件"],
              ["重複", dup.length + "件"],
              [add ? "追加する地点" : "復元する地点", incoming.length - (add ? dup.length : 0) + "件"],
              ["プリセット", b.content.presets.length + "件"],
            ]),
            note(
              add
                ? dup.length
                  ? "重複する「" + dup.map((v) => v.label).join("」「") + "」は現在の内容を残します。"
                  : "現在の登録地点はそのまま残ります。"
                : "現在の保存データを置き換えます。",
            ),
          ]
        : para("ファイルを選択すると、形式と追加する地点を確認できます。"),
      pair(
        button("キャンセル", "x", "settings"),
        primary(add ? "追加する" : "上書きする", add ? "plus" : "check", b && restore),
      ),
    ),
  );
}
function support(p) {
  if (p === "privacy")
    return sub(
      "プライバシーポリシー",
      panel(
        h("locate-fixed", "位置情報の取り扱い"),
        para("現在地は利用者が取得を選び、端末で許可したときに取得します。位置情報の継続追跡は行いません。"),
        h("external-link", "外部サービスへの送信"),
        para(
          "住所や駅名の検索にはGeoapify、周辺の店舗検索にはホットペッパーグルメを利用します。通常の地図表示では地図タイルの提供元に表示範囲が伝わります。",
        ),
        para("徒歩経路を開くときは、Google マップに起点と目的地の座標を送信します。"),
      ),
      panel(
        h("database", "この端末に保存する情報"),
        para(
          "登録地点、地点別の検索条件、プリセット、表示・更新設定を保存します。一時検索地点は再読み込みで消えます。",
        ),
        h("shield-check", "データ管理"),
        para("管理用シートにはAPIの利用件数などを記録します。住所や検索語、GPS座標は記録しません。"),
        button("保存データの管理", "settings", "settings"),
      ),
    );
  if (p === "about")
    return sub(
      "アプリ情報とライセンス",
      panel(
        artwork(),
        el("h3", C.APP_NAME),
        para("バージョン " + C.APP_VERSION + "　個人制作・非商用"),
        para("登録した地点や一時的に選んだ場所の周辺から、近くのお店を探せます。"),
      ),
      panel(
        h("globe", "データ提供元"),
        para("Powered by ホットペッパーグルメ Web サービス"),
        para("画像提供：ホットペッパーグルメ"),
        para("地図 © OpenStreetMap contributors　住所・駅名検索  Geoapify"),
        h("file-text", "ライセンス"),
        group(
          row("external-link", "地図・住所検索", "licenses"),
          row("external-link", "ライブラリとフォント", "licenses"),
          row("shield-check", "プライバシーポリシー", "privacy"),
        ),
      ),
    );
  if (p === "licenses")
    return sub(
      "ライセンス",
      panel(
        h("globe", "地図・住所検索"),
        external("© OpenStreetMap contributors", "https://www.openstreetmap.org/copyright"),
        external("Geoapify", "https://www.geoapify.com/"),
        external("ホットペッパーグルメ Web サービス", "https://webservice.recruit.co.jp/"),
      ),
      panel(
        h("file-text", "ライブラリとフォント"),
        external("Leaflet", "https://leafletjs.com/"),
        external("Leaflet.markercluster", "https://github.com/Leaflet/Leaflet.markercluster"),
        Object.assign(el("a.btn", "Lucide"), { href: "./assets/vendor/Lucide-LICENSE.txt" }),
        para("Noto Sans JP・端末標準フォント"),
      ),
    );
  if (p === "help") {
    const faq = [
      [
        "footprints",
        "徒歩時間の計算方法は？",
        "検索地点からの直線距離を毎分80mで換算し、1分未満の端数を切り上げます。実際の徒歩経路は店舗詳細から確認できます。",
      ],
      ["map-pin", "現在地を使えないときは？", "住所や駅名、緯度・経度、地図から地点を選べます。"],
      [
        "search",
        "お店が見つからないときは？",
        "検索条件をリセットするか、検索地点を変えてください。検索対象は半径3km以内で最大100件です。",
      ],
      ["square-check", "比較は何店までできますか？", "一覧で2〜3店を選び、「比較」を押してください。"],
      [
        "database",
        "保存データはどこにありますか？",
        "利用中のブラウザに保存されます。端末を移すときはバックアップをご利用ください。",
      ],
      ["wifi-off", "オフラインで使えますか？", "初回読み込み後は架空の店舗を使ったデモを利用できます。"],
    ];
    return sub(
      "使い方とよくある質問",
      panel(artwork(), primary("使い方ガイドを開く", "book-open", "guide"), demoButton()),
      panel(
        h("circle-help", "よくある質問"),
        group(
          faq.map(([name, q, answer], i) =>
            Object.assign(
              el(
                "details",
                el("summary", el(".row", icon(name), el("span", q), icon("chevron-right"))),
                para(answer),
              ),
              { open: i === 0, name: "faq" },
            ),
          ),
        ),
      ),
    );
  }
  if (p === "install")
    return sub(
      "ホーム画面に追加",
      message(
        "smartphone",
        "アプリをすぐに開けます",
        para("ホーム画面にアイコンを追加すると、次回からタップして起動できます。"),
        primary("ホーム画面に追加", "plus", install),
        button("今は追加しない", "x", "settings"),
      ),
      panel(
        h("wifi-off", "オフラインでも使える機能"),
        para("初回の読み込み後は、通信できない場所でもアプリを開いて架空データのデモを試せます。"),
        note("通常の店舗検索や外部リンク、実際の地図表示にはインターネット接続が必要です。"),
        para("追加方法は利用中の端末とブラウザによって異なります。"),
      ),
    );
  if (p === "news") {
    const notices = s.status?.notices || [];
    return sub(
      "お知らせと更新",
      panel(
        h("bell", "お知らせ  " + (notices.length + Number(hasUpdate())) + "件"),
        notices.map((v) => [
          v.publishedAt && para(dateText(v.publishedAt)),
          h("bell", v.title),
          para(v.body),
        ]),
        h("refresh-cw", hasUpdate() ? "新しいバージョンがあります" : "アプリの更新"),
        para("登録した地点や表示設定は更新後も残ります。"),
        note("更新時に画面を再読み込みします。一時検索や比較の内容はリセットされます。"),
        pair(
          button("あとで", "clock", "settings"),
          primary(hasUpdate() ? "今すぐ更新" : "更新を確認", "refresh-cw", update),
        ),
      ),
    );
  }
  const ok = s.status?.status === "online" && navigator.onLine;
  const services = s.status?.services || [];
  return sub(
    "サービスの状態",
    message(
      ok ? "circle-check" : "activity",
      ok ? "通常どおり利用できます" : statusName(),
      table([
        ...services.map((v) => [v.name, { success: "利用可能", failure: "利用不可" }[v.status] || "未確認"]),
        ["インターネット", navigator.onLine ? "接続中" : "オフライン"],
        ["確認日時", dateText(s.status?.fetchedAt)],
      ]),
      primary("最新の状態を確認", "refresh-cw", !S.isDemo() && navigator.onLine && a.checkStatus),
    ),
  );
}
export function settings(p) {
  if (p === "settings") return home();
  if (["appearance", "refresh"].includes(p)) return display(p);
  if (["backup", "restore", "reset"].includes(p)) return data(p);
  return support(p);
}
