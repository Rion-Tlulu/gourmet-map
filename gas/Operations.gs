/**
 * APIの日次集計と診断。管理者が Apps Script エディタから実行する。
 * 公開Webアプリの操作一覧には含めない。
 */

const API_USAGE_SHEET = "01_API利用管理";
// 旧名。残っていれば API_USAGE_SHEET に名前を変えて使う（集計履歴を引き継ぐ）
const LEGACY_API_USAGE_SHEETS = ["05_API利用管理"];
const API_USAGE_HEADERS = [
  "集計日", "API名", "呼出数", "成功数", "失敗数", "制限到達", "日次上限", "最終通信日時", "状態",
];

// URL全体が貼り付けられた場合も /d/〜/ の部分からIDを取り出す
function spreadsheetId_() {
  const raw = requireProperty_("SPREADSHEET_ID");

  const match = /\/d\/([A-Za-z0-9_-]{20,})/.exec(raw);

  return match ? match[1] : raw;
}

// 1回の実行（リクエスト・トリガー）の中では開いたスプレッドシートを再利用する。
// 状態確認やヘルスチェックは複数のシートを読むため、毎回 openById すると遅くなる。
// GAS は実行ごとにグローバル変数を初期化するので、別の実行に持ち越されることはない。
let spreadsheetInstance_ = null;

function spreadsheet_() {
  if (!spreadsheetInstance_) {
    spreadsheetInstance_ = SpreadsheetApp.openById(spreadsheetId_());
  }

  return spreadsheetInstance_;
}

/* ========================================
   02. 管理用スプレッドシートの自動作成
   ※ 管理者の実行・トリガー専用。公開リクエスト（doGet/doPost）からは呼ばない
     （匿名アクセスでファイルを作成させないため。公開側は spreadsheet_() で読むだけ）
======================================== */

const SPREADSHEET_NAME = "グルメマップ管理";

function openSpreadsheetOrNull_(id) {
  try {
    return SpreadsheetApp.openById(id);
  } catch (error) {
    return null;
  }
}

/**
 * 管理用スプレッドシートを用意し、SPREADSHEET_ID を最新の状態にする
 *
 * - SPREADSHEET_ID が未設定 → 新規作成して SPREADSHEET_ID に保存
 * - 設定済みで開ける → そのまま使う
 * - 設定済みで開けない（削除・権限なし等）→ replaceUnopenable が true の場合のみ新規作成し、
 *   元の値は SPREADSHEET_ID_PREVIOUS に退避する。false の場合は ERR_CONFIG
 *   （定期トリガーで一時的な障害のたびにファイルが増えないようにするため）
 *
 * 同時実行で二重に作成しないよう、呼び出し側でスクリプトロックを取得しておくこと。
 *
 * @param {boolean} replaceUnopenable 開けない場合に作り直すか
 * @return {GoogleAppsScript.Spreadsheet.Spreadsheet}
 */
function ensureSpreadsheet_(replaceUnopenable) {
  const props = properties_();

  const current = String(props.getProperty("SPREADSHEET_ID") || "").trim();

  if (current) {
    const existing = openSpreadsheetOrNull_(spreadsheetId_());

    if (existing) {
      spreadsheetInstance_ = existing;
      return existing;
    }

    if (!replaceUnopenable) throw new Error("ERR_CONFIG");
  }

  const ss = SpreadsheetApp.create(SPREADSHEET_NAME);

  ss.setSpreadsheetTimeZone("Asia/Tokyo");

  // 既定の空シート（シート1）を API利用管理 として使う
  ss.getSheets()[0].setName(API_USAGE_SHEET);

  const values = { SPREADSHEET_ID: ss.getId() };

  if (current) values.SPREADSHEET_ID_PREVIOUS = current;

  props.setProperties(values);

  spreadsheetInstance_ = ss;

  console.log("管理用スプレッドシート「" + SPREADSHEET_NAME + "」を作成し、SPREADSHEET_ID に設定しました：" + ss.getUrl());

  return ss;
}

/**
 * 「01_API利用管理」シートを用意する
 * 旧名のシートがあれば名前を変えて使い、どちらも無ければ作成する
 *
 * @param {GoogleAppsScript.Spreadsheet.Spreadsheet} ss
 * @param {boolean} forceFormat 既存シートでも見出し・書式を整え直すか
 * @return {GoogleAppsScript.Spreadsheet.Sheet}
 */
function findOrCreateUsageSheet_(ss) {
  const current = ss.getSheetByName(API_USAGE_SHEET);

  if (current) return current;

  for (let i = 0; i < LEGACY_API_USAGE_SHEETS.length; i++) {
    const legacy = ss.getSheetByName(LEGACY_API_USAGE_SHEETS[i]);

    if (legacy) return legacy.setName(API_USAGE_SHEET);
  }

  return ss.insertSheet(API_USAGE_SHEET);
}

function ensureUsageSheet_(ss, forceFormat) {
  const sheet = findOrCreateUsageSheet_(ss);

  if (!forceFormat && sheet.getLastRow() > 0) return sheet;

  const headers = API_USAGE_HEADERS;
  sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  sheet.setFrozenRows(1);
  sheet.getRange(1, 1, 1, headers.length)
    .setBackground("#9D381A")
    .setFontColor("#FFFFFF")
    .setFontWeight("bold");
  sheet.autoResizeColumns(1, headers.length);

  return sheet;
}

/* ========================================
   03. 初期セットアップ（管理者が実行。繰り返し実行しても既存の行は保持）
======================================== */

function setupOperations() {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    // 手動実行では、開けない SPREADSHEET_ID も作り直す
    const ss = ensureSpreadsheet_(true);

    ss.setSpreadsheetTimeZone("Asia/Tokyo");

    ensureUsageSheet_(ss, true);

    SpreadsheetApp.flush();

    return ss.getUrl();
  } finally {
    lock.releaseLock();
  }
}

function writeSafeError_(requestId, action, errorCode) {
  // 入力ミスや利用制限は件数が多くなりやすいため記録しない
  if (errorCode === "ERR_INPUT" || errorCode === "ERR_RATE_LIMIT") return;

  const allowedActions = ["status", "search", "geocode", "favorites", "unknown"];

  const safeAction = allowedActions.indexOf(action) >= 0 ? action : "unknown";

  const safeCode = /^ERR_[A-Z_]+$/.test(errorCode) ? errorCode : "ERR_API";

  const safeId = /^[0-9a-f]{1,32}$/.test(requestId) ? requestId : "unknown";

  console.warn(JSON.stringify({ requestId: safeId, action: safeAction, errorCode: safeCode }));
}

function upsertUsageRow_(sheet, usage, api, defaultLimit) {
  const limit = usage.limit || defaultLimit;
  const values = [
    usage.date,
    api,
    usage.count,
    usage.success,
    usage.failure,
    usage.limitHit > 0 || usage.count >= limit ? "到達" : "",
    limit,
    usage.lastAt ? new Date(usage.lastAt) : "",
    usage.limitHit > 0 ? "上限到達" : usage.lastStatus || "",
  ];
  const rows = sheet.getDataRange().getValues();
  const index = rows.findIndex(function (row, i) {
    return i > 0 && String(row[0]) === usage.date && row[1] === api;
  });
  const number = index >= 0 ? index + 1 : sheet.getLastRow() + 1;

  if (index < 0) sheet.getRange(number, 1).setNumberFormat("@");
  sheet.getRange(number, 1, 1, values.length).setValues([values]);
}

function recordApiUsage() {
  const lock = LockService.getScriptLock();
  lock.waitLock(5000);
  try {
    // SPREADSHEET_ID 未設定ならスプレッドシートを、シートが無ければシートを作成する。
    // 設定済みのIDが開けない場合は作り直さず ERR_CONFIG（setupOperations で作り直す）
    const sheet = ensureUsageSheet_(ensureSpreadsheet_(false), false);

    const props = properties_();
    const services = { hotpepper: "ホットペッパーグルメ", geoapify: "Geoapify" };
    Object.keys(services).forEach(function (service) {
      const prefix = usagePrefix_(service);
      const current = readUsage_(props, prefix);
      const key = prefix + "PREV";
      let previous;
      try {
        previous = JSON.parse(props.getProperty(key) || "null");
      } catch (error) {
        previous = null;
      }
      if (previous?.date) {
        upsertUsageRow_(sheet, previous, services[service], current.limit);
      }
      if (current.date) upsertUsageRow_(sheet, current, services[service], current.limit);
    });

    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
}

// 旧トリガーが残っている場合もAPI集計だけを行う。
function healthCheck() {
  recordApiUsage();
}

function dailyMaintenance() {
  recordApiUsage();
}

function diagnose() {
  const props = properties_();

  const lines = [];

  function present(key) {
    return props.getProperty(key) ? "設定済み" : "未設定";
  }

  CacheService.getScriptCache().removeAll(["status:v1"]);

  lines.push("【必須プロパティ】");
  ["HOTPEPPER_API_KEY", "GEOAPIFY_API_KEY", "SPREADSHEET_ID"].forEach(function (key) {
    lines.push("  " + key + "：" + present(key));
  });

  lines.push("【停止・機能フラグ】");
  ["SERVICE_STOPPED", "API_ENABLED", "FAVORITES_ENABLED", "CACHE_ENABLED", "DAILY_API_LIMIT"].forEach(function (key) {
    const value = props.getProperty(key);
    lines.push("  " + key + "：" + (value === null ? "未設定" : JSON.stringify(value)));
  });

  try {
    const ss = spreadsheet_();
    const names = ss.getSheets().map(function (sheet) {
      return sheet.getName();
    });
    const hasUsageSheet = names.indexOf(API_USAGE_SHEET) >= 0;
    lines.push("【スプレッドシート】接続：OK／" + API_USAGE_SHEET + "：" + (hasUsageSheet ? "設定済み" : "未作成"));
  } catch (error) {
    const id = props.getProperty("SPREADSHEET_ID") ? spreadsheetId_() : "";

    lines.push("【スプレッドシート】接続：失敗");
    lines.push(
      "  IDの形式：" +
        (/^[A-Za-z0-9_-]{40,50}$/.test(id)
          ? "OK（" + id.length + "文字）"
          : "要確認（" + id.length + "文字。URLの /d/ と /edit の間の文字列のみを設定）"),
    );
    lines.push("  確認：①IDの誤り ②このGASを実行しているアカウントにスプレッドシートの編集権限がない ③権限の承認が未完了（エディタで setupOperations を実行して承認）");
    lines.push("  ※ setupOperations を実行すると、未設定・開けない場合は新しいスプレッドシートを作成して SPREADSHEET_ID に反映します（元の値は SPREADSHEET_ID_PREVIOUS に退避）");
  }

  const reason = stopReason_();

  lines.push(
    "【判定】" +
      (reason
        ? "メンテナンス扱い（原因：" +
          {
            SERVICE_STOPPED: "Script Properties の SERVICE_STOPPED が有効",
            API_ENABLED: "Script Properties の API_ENABLED が無効（false 等）",
          }[reason] +
          "）"
        : "稼働中（online）"),
  );

  const hotpepper = readUsage_(props, "USAGE_");
  const geoapify = readUsage_(props, "GEO_USAGE_");
  lines.push("【本日のホットペッパーグルメAPI呼出】" + (hotpepper.date === today_() ? hotpepper.count : 0) + "／上限 " + hotpepper.limit);
  lines.push("【本日のGeoapify API呼出】" + (geoapify.date === today_() ? geoapify.count : 0) + "／上限 " + geoapify.limit);

  lines.push("【トリガー】" + ScriptApp.getProjectTriggers().map(function (trigger) {
    return trigger.getHandlerFunction();
  }).join("、"));

  lines.push("※ アプリから接続できない場合は「デプロイを管理」で「アクセスできるユーザー：全員」になっているか確認してください。");

  const report = lines.join(String.fromCharCode(10));

  console.log(report);

  return report;
}

// API利用集計の定期実行。旧トリガーも移行する。

function setupTriggers() {
  const targets = ["recordApiUsage", "healthCheck", "dailyMaintenance"];

  ScriptApp.getProjectTriggers().forEach(function (trigger) {
    if (targets.indexOf(trigger.getHandlerFunction()) >= 0) {
      ScriptApp.deleteTrigger(trigger);
    }
  });

  ScriptApp.newTrigger("recordApiUsage").timeBased().everyMinutes(15).create();
}
