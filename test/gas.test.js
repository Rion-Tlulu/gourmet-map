/**
 * GAS（サーバー側）の結合テスト：外部APIは模擬応答を使用し、実APIへ負荷をかけない
 * 実行：node --test test/
 */
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const { loadGas } = require("./helpers.js");

const PROPS = {
  HOTPEPPER_API_KEY: "test-hotpepper-key",
  GEOAPIFY_API_KEY: "test-geoapify-key",
  SPREADSHEET_ID: "dummy",
};

function hotpepperPage(start, total, count) {
  const shops = [];

  for (let i = 0; i < count; i++) {
    const n = start + i;

    shops.push({
      id: `J${String(n).padStart(9, "0")}`,
      name: `店舗${n}`,
      name_kana: `テンポ${n}`,
      genre: { name: "居酒屋" },
      catch: "キャッチ",
      address: "東京都千代田区",
      lat: "35.6812",
      lng: "139.7671",
      open: "11:00～23:00",
      close: "日",
      budget: { average: "3000円" },
      station_name: "東京",
      access: "徒歩1分",
      lunch: "あり",
      card: "利用可",
      credit_card: [
        { code: "c01", name: "VISA" },
        { code: "c02", name: "JCB" },
        { code: "c01", name: "VISA" },
        { code: "c03", name: "" },
      ],
      budget_memo: "お通し代300円",
      party_capacity: 30,
      course: "あり",
      charter: "貸切可",
      tatami: "なし",
      horigotatsu: "なし",
      midnight: "営業している",
      english: "なし",
      pet: "不可",
      other_memo: "プロジェクターあり",
      shop_detail_memo: "メモ",
      coupon_urls: { pc: "https://www.hotpepper.jp/strJ000000001/map/", sp: "https://evil.example.com/" },
      parking: "なし",
      non_smoking: "全面禁煙",
      barrier_free: "なし",
      capacity: 40,
      private_room: "あり",
      wifi: "あり",
      child: "お子様連れ歓迎",
      free_drink: "あり",
      free_food: "なし",
      urls: { pc: "https://www.hotpepper.jp/strJ000000001/" },
      photo: { pc: { l: "https://imgfp.hotp.jp/a.jpg", m: "https://imgfp.hotp.jp/b.jpg", s: "javascript:alert(1)" } },
      secret_field: "除外されるべき項目",
    });
  }

  return {
    results: {
      results_available: total,
      results_returned: String(count),
      results_start: start,
      shop: shops,
    },
  };
}

function post(gas, body) {
  const output = gas.doPost({ postData: { contents: JSON.stringify(body) } });

  return JSON.parse(output.text);
}

test("許可されていない操作は拒否（SYS-01）", () => {
  const { gas } = loadGas({ properties: PROPS });

  const result = post(gas, { action: "admin" });

  assert.equal(result.ok, false);
  assert.equal(result.errorCode, "ERR_INPUT");
  assert.match(result.requestId, /^[0-9a-f]{12}$/);
});

test("座標・ページ位置を検証（SEC-02）", () => {
  const { gas, fetched } = loadGas({ properties: PROPS });

  assert.equal(post(gas, { action: "search", lat: 51.5, lng: -0.1, start: 1 }).errorCode, "ERR_INPUT");
  assert.equal(post(gas, { action: "search", lat: "35", lng: 139, start: 1 }).errorCode, "ERR_INPUT");
  assert.equal(post(gas, { action: "search", lat: 35.6, lng: 139.7, start: 2 }).errorCode, "ERR_INPUT");
  assert.equal(fetched.length, 0);
});

test("検索：range=5・count=100・datum=world、項目は許可リストで返却", () => {
  const { gas, fetched } = loadGas({
    properties: PROPS,
    fetch: () => ({ status: 200, body: JSON.stringify(hotpepperPage(1, 150, 100)) }),
  });

  const result = post(gas, { action: "search", lat: 35.6812, lng: 139.7671, start: 1 });

  assert.equal(result.ok, true);
  assert.equal(result.data.total, 150);
  assert.equal(result.data.returned, 100);
  assert.equal(result.data.limitReached, true);
  // complete は単回取得の成否（SYS-03）
  assert.equal(result.data.complete, true);
  assert.equal(result.complete, true);
  assert.equal(result.total, 150);
  assert.equal(result.limitReached, true);
  assert.equal(result.data.shops.length, 100);

  const shop = result.data.shops[0];

  assert.equal(shop.genre, "居酒屋");
  assert.equal(shop.budget, "3000円");
  assert.equal(shop.nonSmoking, "全面禁煙");
  assert.equal(Object.hasOwn(shop, "secret_field"), false);
  assert.deepEqual(shop.photos, ["https://imgfp.hotp.jp/a.jpg", "https://imgfp.hotp.jp/b.jpg"]);
  // 利用できるカードの種類（重複・空は除外）
  assert.deepEqual(shop.creditCards, ["VISA", "JCB"]);
  assert.equal(shop.card, "利用可");
  assert.equal(shop.budgetMemo, "お通し代300円");
  assert.equal(shop.partyCapacity, "30");
  assert.equal(shop.charter, "貸切可");
  assert.equal(shop.midnight, "営業している");
  // クーポンURLはホットペッパーのドメインのみ（sp が不正なら pc を採用）
  assert.equal(shop.couponUrl, "https://www.hotpepper.jp/strJ000000001/map/");
  // 電話番号はAPIの返却項目にないため持たない
  assert.equal(Object.hasOwn(shop, "tel"), false);

  assert.match(fetched[0], /range=5/);
  assert.match(fetched[0], /count=100/);
  assert.match(fetched[0], /datum=world/);
  assert.match(fetched[0], /format=json/);
  assert.equal(new URL(fetched[0]).searchParams.has("type"), false);
  assert.equal(new URL(fetched[0]).searchParams.has("order"), false);

  // APIキーは応答に含まれない
  assert.doesNotMatch(JSON.stringify(result), /test-hotpepper-key/);
});

test("キャッシュは分割保存され、元の取得時刻を維持（PER-01／API-05）", () => {
  const { gas, fetched } = loadGas({
    properties: PROPS,
    fetch: () => ({ status: 200, body: JSON.stringify(hotpepperPage(1, 100, 100)) }),
  });

  const first = post(gas, { action: "search", lat: 35.6812, lng: 139.7671, start: 1 });
  const second = post(gas, { action: "search", lat: 35.6812, lng: 139.7671, start: 1 });

  assert.equal(fetched.length, 1);
  assert.equal(second.data.cached, true);
  assert.equal(second.data.fetchedAt, first.data.fetchedAt);
  assert.equal(second.data.complete, true);
});

test("キャッシュの欠落時は再取得", () => {
  const { gas, fetched, cache } = loadGas({
    properties: PROPS,
    fetch: () => ({ status: 200, body: JSON.stringify(hotpepperPage(1, 100, 100)) }),
  });

  post(gas, { action: "search", lat: 35.6812, lng: 139.7671, start: 1 });

  // 分割された一部を削除
  const chunkKey = [...cache.keys()].find((key) => /^hp:.*:1$/.test(key));

  assert.ok(chunkKey, "複数チャンクに分割されている");

  cache.delete(chunkKey);

  post(gas, { action: "search", lat: 35.6812, lng: 139.7671, start: 1 });

  assert.equal(fetched.length, 2);
});

test("座標はキャッシュキーに平文で残さない", () => {
  const { gas, cache } = loadGas({
    properties: PROPS,
    fetch: () => ({ status: 200, body: JSON.stringify(hotpepperPage(1, 1, 1)) }),
  });

  post(gas, { action: "search", lat: 35.6812, lng: 139.7671, start: 1 });

  assert.ok([...cache.keys()].every((key) => !key.includes("35.68")));
});

test("日次予算に達したら ERR_RATE_LIMIT（SEC-05）", () => {
  const { gas } = loadGas({
    properties: { ...PROPS, DAILY_API_LIMIT: "1" },
    fetch: () => ({ status: 200, body: JSON.stringify(hotpepperPage(1, 300, 100)) }),
  });

  assert.equal(post(gas, { action: "search", lat: 35.6812, lng: 139.7671 }).ok, true);
  assert.equal(post(gas, { action: "search", lat: 35.6, lng: 139.7 }).errorCode, "ERR_RATE_LIMIT");
});

test("停止フラグで全機能を停止", () => {
  const { gas } = loadGas({ properties: { ...PROPS, SERVICE_STOPPED: "true" } });

  assert.equal(post(gas, { action: "search", lat: 35.6812, lng: 139.7671, start: 1 }).errorCode, "ERR_MAINTENANCE");
});

test("提供元のエラー・障害を分類", () => {
  const { gas } = loadGas({
    properties: PROPS,
    fetch: () => ({ status: 200, body: JSON.stringify({ results: { error: [{ code: 2000 }] } }) }),
  });

  assert.equal(post(gas, { action: "search", lat: 35.6812, lng: 139.7671, start: 1 }).errorCode, "ERR_CONFIG");

  const down = loadGas({ properties: PROPS, fetch: () => ({ status: 503, body: "" }) });

  assert.equal(post(down.gas, { action: "search", lat: 35.6812, lng: 139.7671, start: 1 }).errorCode, "ERR_TEMPORARY");
});

test("住所検索：日本国内に限定し、駅名は「駅」を補完", () => {
  const { gas, fetched } = loadGas({
    properties: PROPS,
    fetch: () => ({
      status: 200,
      body: JSON.stringify({
        results: [
          { name: "東京駅", formatted: "東京駅, 千代田区, 東京都", lat: 35.681, lon: 139.767 },
          { name: "海外", formatted: "London", lat: 51.5, lon: -0.1 },
        ],
      }),
    }),
  });

  const result = post(gas, { action: "geocode", query: "東京", mode: "station" });

  assert.equal(result.ok, true);
  assert.equal(result.data.candidates.length, 1);
  assert.equal(result.data.candidates[0].source, "station");
  assert.match(decodeURIComponent(fetched[0]), /text=東京駅/);
  assert.match(fetched[0], /countrycode%3Ajp/);
});

test("お気に入りは既定で無効、IDは20件まで（FAV-02）", () => {
  const { gas } = loadGas({ properties: PROPS });

  assert.equal(post(gas, { action: "favorites", ids: ["J000000001"] }).errorCode, "ERR_DISABLED");
});

test("GETは状態確認のみ（監視用）", () => {
  const { gas } = loadGas({ properties: PROPS });

  const result = JSON.parse(gas.doGet().text);

  assert.equal(result.ok, true);
  assert.equal(result.data.service, "Gourmet Map API");
  assert.equal(result.data.favoritesEnabled, false);
});

/* =================================
   旧版の Script Properties との互換
================================== */

test("旧版：API_ENABLED=false でメンテナンス扱い", () => {
  const { gas } = loadGas({ properties: { ...PROPS, API_ENABLED: "false" } });

  assert.equal(post(gas, { action: "search", lat: 35.6812, lng: 139.7671, start: 1 }).errorCode, "ERR_MAINTENANCE");
  assert.equal(JSON.parse(gas.doGet().text).data.status, "maintenance");
});

test("旧版：API_ENABLED=true・FAVORITES_ENABLED・PUBLIC_NOTICE を反映", () => {
  const { gas } = loadGas({
    properties: { ...PROPS, API_ENABLED: "true", FAVORITES_ENABLED: "true", PUBLIC_NOTICE: "メンテナンス予定のお知らせ" },
  });

  const status = JSON.parse(gas.doGet().text).data;

  assert.equal(status.status, "online");
  assert.equal(status.favoritesEnabled, true);
  assert.equal(status.notices[0].body, "メンテナンス予定のお知らせ");
});

test("旧版：CACHE_ENABLED=false ではキャッシュしない", () => {
  const { gas, fetched } = loadGas({
    properties: { ...PROPS, CACHE_ENABLED: "false" },
    fetch: () => ({ status: 200, body: JSON.stringify(hotpepperPage(1, 1, 1)) }),
  });

  post(gas, { action: "search", lat: 35.6812, lng: 139.7671, start: 1 });
  post(gas, { action: "search", lat: 35.6812, lng: 139.7671, start: 1 });

  assert.equal(fetched.length, 2);
});

test("2ページ目以降は要求できない（1検索1回・最大100件）", () => {
  const { gas, fetched } = loadGas({
    properties: PROPS,
    fetch: () => ({ status: 200, body: JSON.stringify(hotpepperPage(1, 300, 100)) }),
  });

  assert.equal(post(gas, { action: "search", lat: 35.6812, lng: 139.7671, start: 101 }).errorCode, "ERR_INPUT");
  assert.equal(fetched.length, 0);

  const result = post(gas, { action: "search", lat: 35.6812, lng: 139.7671 });

  assert.equal(result.data.shops.length, 100);
  assert.equal(result.data.total, 300);
  assert.match(fetched[0], /start=1(&|$)/);
});

test("提供元の応答の開始位置が要求と異なる場合は異常", () => {
  const { gas } = loadGas({
    properties: PROPS,
    fetch: () => ({ status: 200, body: JSON.stringify(hotpepperPage(101, 300, 100)) }),
  });

  assert.equal(post(gas, { action: "search", lat: 35.6812, lng: 139.7671 }).errorCode, "ERR_API");
});

/* =================================
   改定要件（2026/11/26）・設定値の解釈
================================== */

test("日次上限の初期値は100（101回目の実呼出を防止）", () => {
  const { gas, fetched } = loadGas({
    properties: PROPS,
    fetch: () => ({ status: 200, body: JSON.stringify(hotpepperPage(1, 1, 1)) }),
  });

  for (let i = 0; i < 100; i++) {
    assert.equal(post(gas, { action: "search", lat: 35 + i * 0.001, lng: 139.7 }).ok, true);
  }

  assert.equal(post(gas, { action: "search", lat: 36, lng: 139.7 }).errorCode, "ERR_RATE_LIMIT");
  assert.equal(fetched.length, 100);
});

test("フラグ値の表記ゆれ（有効・ TRUE ・空白）を解釈し、誤ってメンテナンスにしない", () => {
  const { gas } = loadGas({ properties: { ...PROPS, API_ENABLED: " TRUE ", SERVICE_STOPPED: "" } });

  assert.equal(JSON.parse(gas.doGet().text).data.status, "online");
  assert.equal(gas.parseFlag_("有効"), true);
  assert.equal(gas.parseFlag_("無効"), false);
  assert.equal(gas.parseFlag_(""), null);
  assert.equal(gas.parseFlag_("abc"), null);
});

test("停止の原因を判定できる（診断用）", () => {
  assert.equal(loadGas({ properties: { ...PROPS, API_ENABLED: "false" } }).gas.stopReason_(), "API_ENABLED");
  assert.equal(loadGas({ properties: { ...PROPS, SERVICE_STOPPED: "true" } }).gas.stopReason_(), "SERVICE_STOPPED");
  assert.equal(loadGas({ properties: PROPS }).gas.stopReason_(), null);
});

/* =================================
   総合レビュー（2026/11/29）で追加した回帰テスト
================================== */

const OPS_SHEET_ROWS = {
  "03_お知らせ": [["ID", "件名", "本文", "公開開始", "公開終了", "表示フラグ"]],
  "04_メンテナンス": [["ID", "開始日時", "終了日時", "対象", "状態", "公開案内"]],
  "06_エラーログ": [["日時", "requestId", "エラー分類", "処理名", "安全な要約"]],
  "07_稼働記録": [["確認日時", "サービス", "結果", "応答時間ms", "確認方法"]],
  "08_利用統計": [["集計日", "機能名", "件数"]],
  "09_機能管理": [["機能キー", "有効", "更新日時"]],
};

function opsSheets(overrides = {}) {
  const sheets = {};

  for (const [name, rows] of Object.entries({ ...OPS_SHEET_ROWS, ...overrides })) {
    sheets[name] = rows.map((row) => [...row]);
  }

  return sheets;
}

test("status も全体レート制限の対象（匿名アクセスの連打で割当量を消費させない）", () => {
  const { gas } = loadGas({ properties: { ...PROPS, RATE_LIMIT_PER_MINUTE: "2" } });

  assert.equal(JSON.parse(gas.doGet().text).ok, true);
  assert.equal(JSON.parse(gas.doGet().text).ok, true);
  assert.equal(JSON.parse(gas.doGet().text).errorCode, "ERR_RATE_LIMIT");
});

test("設定値は1リクエストで1回だけまとめて読み込む（Properties の割当量対策）", () => {
  const { gas, propertyReads } = loadGas({
    properties: PROPS,
    fetch: () => ({ status: 200, body: JSON.stringify(hotpepperPage(1, 1, 1)) }),
  });

  assert.equal(post(gas, { action: "search", lat: 35.6812, lng: 139.7671 }).ok, true);

  assert.equal(propertyReads.getProperties, 1);

  for (const key of [
    "HOTPEPPER_API_KEY",
    "RATE_LIMIT_PER_MINUTE",
    "MAX_CONCURRENT",
    "DAILY_API_LIMIT",
    "SERVICE_STOPPED",
    "API_ENABLED",
    "CACHE_ENABLED",
    "CACHE_SECONDS",
  ]) {
    assert.equal(propertyReads.getProperty.get(key) || 0, 0, `${key} を個別に読んでいない`);
  }
});

test("提供元が HTTP 200 で返したエラーは失敗として集計する", () => {
  const { gas, properties, cache } = loadGas({
    properties: PROPS,
    fetch: () => ({ status: 200, body: JSON.stringify({ results: { error: [{ code: 1000 }] } }) }),
  });

  assert.equal(post(gas, { action: "search", lat: 35.6812, lng: 139.7671 }).errorCode, "ERR_TEMPORARY");
  assert.equal(properties.get("USAGE_COUNT"), "1");
  assert.equal(properties.get("USAGE_SUCCESS"), "0");
  assert.equal(properties.get("USAGE_FAILURE"), "1");
  assert.equal(cache.get("circuit-fail:hotpepper"), "1");
});

test("提供元の障害が5回続くとサーキットブレーカーが開き、外部APIを呼ばない（PER-04）", () => {
  const { gas, fetched } = loadGas({ properties: PROPS, fetch: () => ({ status: 503, body: "" }) });

  for (let i = 0; i < 5; i++) {
    assert.equal(post(gas, { action: "search", lat: 35 + i * 0.01, lng: 139.7 }).errorCode, "ERR_TEMPORARY");
  }

  assert.equal(post(gas, { action: "search", lat: 35.5, lng: 139.7 }).errorCode, "ERR_TEMPORARY");
  assert.equal(fetched.length, 5);
  assert.equal(JSON.parse(gas.doGet().text).data.status, "degraded");
});

test("不正な本文（JSONでない・配列・空・4000文字超）は ERR_INPUT", () => {
  const { gas, fetched } = loadGas({ properties: PROPS });

  const send = (contents) => JSON.parse(gas.doPost({ postData: { contents } }).text);

  assert.equal(send("{").errorCode, "ERR_INPUT");
  assert.equal(send("[]").errorCode, "ERR_INPUT");
  assert.equal(send("").errorCode, "ERR_INPUT");
  assert.equal(send(JSON.stringify({ action: "status", pad: "x".repeat(4000) })).errorCode, "ERR_INPUT");
  assert.equal(JSON.parse(gas.doPost({}).text).errorCode, "ERR_INPUT");
  assert.equal(fetched.length, 0);
});

test("住所検索：2文字未満は外部APIを呼ばない", () => {
  const { gas, fetched } = loadGas({ properties: PROPS });

  assert.equal(post(gas, { action: "geocode", query: "a", mode: "address" }).errorCode, "ERR_INPUT");
  assert.equal(post(gas, { action: "geocode", query: "  ", mode: "address" }).errorCode, "ERR_INPUT");
  assert.equal(fetched.length, 0);
});

test("お気に入り有効時：ID形式・件数を検証し、重複を除いて1回で取得（FAV-02）", () => {
  const { gas, fetched } = loadGas({
    properties: { ...PROPS, FAVORITES_ENABLED: "true" },
    fetch: () => ({ status: 200, body: JSON.stringify(hotpepperPage(1, 1, 1)) }),
  });

  assert.equal(post(gas, { action: "favorites", ids: ["X000000001"] }).errorCode, "ERR_INPUT");
  assert.equal(post(gas, { action: "favorites", ids: [] }).errorCode, "ERR_INPUT");

  const tooMany = Array.from({ length: 21 }, (_, i) => `J${String(i).padStart(9, "0")}`);

  assert.equal(post(gas, { action: "favorites", ids: tooMany }).errorCode, "ERR_INPUT");
  assert.equal(fetched.length, 0);

  const result = post(gas, { action: "favorites", ids: ["J000000001", "J000000001", "J000000002"] });

  assert.equal(result.ok, true);
  assert.equal(result.data.shops.length, 1);
  assert.deepEqual(result.data.missingIds, ["J000000002"]);
  assert.equal(fetched.length, 1);
  assert.match(fetched[0], /id=J000000001%2CJ000000002/);
});

test("旧シート（09_機能管理・04_メンテナンス・03_お知らせ）が残っていても設定として読まない", () => {
  const { gas } = loadGas({
    properties: PROPS,
    sheets: opsSheets({
      "09_機能管理": [["機能キー", "有効", "更新日時"], ["service", "FALSE", ""], ["favorites", "有効", ""]],
      "04_メンテナンス": [
        ["ID", "開始日時", "終了日時", "対象", "状態", "公開案内"],
        ["M1", "", "", "全体", "実施中", "停止しています"],
      ],
      "03_お知らせ": [["ID", "件名", "本文", "公開開始", "公開終了", "表示フラグ"], ["N1", "件名", "本文", "", "", true]],
    }),
  });

  const status = JSON.parse(gas.doGet().text).data;

  assert.equal(status.status, "online");
  assert.equal(status.maintenance, null);
  assert.equal(status.favoritesEnabled, false);
  assert.deepEqual(status.notices, []);
  assert.equal(gas.stopReason_(), null);
  assert.equal(post(gas, { action: "favorites", ids: ["J000000001"] }).errorCode, "ERR_DISABLED");
});

test("公開処理（状態確認・検索）ではスプレッドシートを開かない", () => {
  const { gas, spreadsheetOpens } = loadGas({
    properties: PROPS,
    sheets: opsSheets(),
    fetch: () => ({ status: 200, body: JSON.stringify(hotpepperPage(1, 1, 1)) }),
  });

  assert.equal(JSON.parse(gas.doGet().text).ok, true);
  assert.equal(post(gas, { action: "search", lat: 35.6812, lng: 139.7671 }).ok, true);
  assert.equal(spreadsheetOpens.length, 0);
});

test("旧名「05_API利用管理」は「01_API利用管理」に名前を変えて集計履歴を引き継ぐ", () => {
  const history = [["集計日", "API名"], ["2026-11-01", "ホットペッパーグルメ"]];
  const env = loadGas({ properties: PROPS, sheets: { "05_API利用管理": history } });

  env.gas.recordApiUsage();

  assert.deepEqual([...env.sheets.keys()], ["01_API利用管理"]);
  assert.equal(env.sheets.get("01_API利用管理").data[1][0], "2026-11-01");
});

test("エラーは分類・識別番号のみをログに残し、旧エラーシートへは書き込まない", () => {
  const { gas, sheets, warnings } = loadGas({
    properties: PROPS,
    sheets: opsSheets(),
    fetch: () => ({ status: 503, body: "" }),
  });

  const result = post(gas, { action: "search", lat: 35.6812, lng: 139.7671 });

  assert.equal(sheets.get("06_エラーログ").data.length, 1);
  assert.deepEqual(warnings.map((entry) => JSON.parse(entry)), [
    { requestId: result.requestId, action: "search", errorCode: "ERR_TEMPORARY" },
  ]);
});

test("SPREADSHEET_ID はURL全体が設定されていてもIDを取り出す", () => {
  const id = "1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-abc";

  assert.equal(loadGas({ properties: { SPREADSHEET_ID: id } }).gas.spreadsheetId_(), id);
  assert.equal(
    loadGas({
      properties: { SPREADSHEET_ID: `https://docs.google.com/spreadsheets/d/${id}/edit#gid=0` },
    }).gas.spreadsheetId_(),
    id,
  );
  assert.throws(() => loadGas({ properties: {} }).gas.spreadsheetId_(), /ERR_CONFIG/);
});

test("運用セットアップはAPI利用管理だけを作り、繰り返し実行しても既存行を保持", () => {
  const previousLog = [["日時", "分類"], ["2000-01-01", "ERR_API"]];
  const { gas, sheets } = loadGas({ properties: PROPS, sheets: { "06_エラーログ": previousLog } });
  gas.setupOperations();
  assert.deepEqual([...sheets.keys()], ["06_エラーログ", "01_API利用管理"]);
  const usage = sheets.get("01_API利用管理");
  const headers = Array.from(usage.data[0]);
  assert.deepEqual(headers.slice(-3), ["日次上限", "最終通信日時", "状態"]);
  usage.getRange(2, 1).setValues([["2000-01-01"]]);
  gas.setupOperations();
  assert.equal(usage.data[1][0], "2000-01-01");
  assert.deepEqual(sheets.get("06_エラーログ").data, previousLog);
});

test("店舗・住所検索の日次予算を分け、APIごとの集計行を更新", () => {
  const { gas, sheets, properties } = loadGas({
    properties: { ...PROPS, DAILY_API_LIMIT: "1", DAILY_GEOCODE_LIMIT: "2" },
    sheets: {},
    fetch: (url) => ({
      status: 200,
      body: JSON.stringify(url.includes("geoapify") ? { features: [] } : hotpepperPage(1, 1, 1)),
    }),
  });
  gas.setupOperations();
  assert.equal(post(gas, { action: "geocode", mode: "station", query: "東三国駅" }).ok, true);
  assert.equal(post(gas, { action: "search", lat: 34.74, lng: 135.50 }).ok, true);
  assert.equal(post(gas, { action: "search", lat: 34.75, lng: 135.50 }).errorCode, "ERR_RATE_LIMIT");
  assert.equal(properties.get("USAGE_COUNT"), "1");
  assert.equal(properties.get("GEO_USAGE_COUNT"), "1");
  gas.recordApiUsage();
  gas.recordApiUsage();
  const rows = sheets.get("01_API利用管理").data;
  assert.equal(rows.length, 3);
  assert.deepEqual(rows[1].slice(1, 7), ["ホットペッパーグルメ", 1, 1, 0, "到達", 1]);
  assert.equal(rows[1][8], "上限到達");
  assert.deepEqual(rows[2].slice(1, 7), ["Geoapify", 1, 1, 0, "", 2]);
  assert.equal(rows[2][8], "正常");
});

/* =================================
   管理用スプレッドシートの自動作成
================================== */

test("SPREADSHEET_ID 未設定なら setupOperations でスプレッドシートを作成し、Script Properties に反映", () => {
  const env = loadGas({ properties: { HOTPEPPER_API_KEY: "k", GEOAPIFY_API_KEY: "k" } });

  const url = env.gas.setupOperations();

  assert.equal(env.createdSpreadsheets.length, 1);
  assert.equal(env.createdSpreadsheets[0].name, "グルメマップ管理");

  const id = env.properties.get("SPREADSHEET_ID");

  assert.equal(id, env.createdSpreadsheets[0].id);
  assert.equal(env.properties.has("SPREADSHEET_ID_PREVIOUS"), false);
  assert.equal(url, `https://docs.google.com/spreadsheets/d/${id}/edit`);

  // 既定の「シート1」を API利用管理 に使う（空シートを残さない）
  assert.deepEqual([...env.sheets.keys()], ["01_API利用管理"]);
  assert.equal(env.sheets.get("01_API利用管理").data[0][0], "集計日");

  // 2回目は作成済みのスプレッドシートを使う
  env.gas.setupOperations();

  assert.equal(env.createdSpreadsheets.length, 1);
  assert.equal(env.properties.get("SPREADSHEET_ID"), id);
});

test("設定済みの SPREADSHEET_ID が開けない場合、setupOperations で作り直し元の値を退避", () => {
  const env = loadGas({ properties: { ...PROPS, SPREADSHEET_ID: "deleted-id" } });

  env.gas.setupOperations();

  assert.equal(env.createdSpreadsheets.length, 1);
  assert.equal(env.properties.get("SPREADSHEET_ID"), env.createdSpreadsheets[0].id);
  assert.equal(env.properties.get("SPREADSHEET_ID_PREVIOUS"), "deleted-id");
});

test("開けるスプレッドシートが設定済みなら新規作成しない", () => {
  const env = loadGas({ properties: PROPS, sheets: {} });

  env.gas.setupOperations();

  assert.equal(env.createdSpreadsheets.length, 0);
  assert.equal(env.properties.get("SPREADSHEET_ID"), "dummy");
  assert.ok(env.sheets.has("01_API利用管理"));
});

test("recordApiUsage：シートが無ければ作成、SPREADSHEET_ID 未設定ならスプレッドシートも作成", () => {
  const noSheet = loadGas({ properties: PROPS, sheets: {} });

  noSheet.gas.recordApiUsage();

  assert.equal(noSheet.sheets.get("01_API利用管理").data[0][0], "集計日");
  assert.equal(noSheet.createdSpreadsheets.length, 0);

  const noFile = loadGas({ properties: { HOTPEPPER_API_KEY: "k" } });

  noFile.gas.recordApiUsage();

  assert.equal(noFile.createdSpreadsheets.length, 1);
  assert.equal(noFile.properties.get("SPREADSHEET_ID"), noFile.createdSpreadsheets[0].id);
  assert.ok(noFile.sheets.has("01_API利用管理"));
});

test("recordApiUsage：設定済みのIDが開けない場合は作り直さない（一時障害でファイルを増やさない）", () => {
  const env = loadGas({ properties: { ...PROPS, SPREADSHEET_ID: "unreachable-id" } });

  assert.throws(() => env.gas.recordApiUsage(), /ERR_CONFIG/);
  assert.equal(env.createdSpreadsheets.length, 0);
  assert.equal(env.properties.get("SPREADSHEET_ID"), "unreachable-id");
});

test("公開リクエストではスプレッドシートを作成しない", () => {
  const env = loadGas({ properties: { HOTPEPPER_API_KEY: "k", GEOAPIFY_API_KEY: "k" } });

  assert.equal(JSON.parse(env.gas.doGet().text).ok, true);
  assert.equal(post(env.gas, { action: "status" }).ok, true);
  assert.equal(env.createdSpreadsheets.length, 0);
  assert.equal(env.properties.has("SPREADSHEET_ID"), false);
});
