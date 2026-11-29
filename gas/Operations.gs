/**
 * APIの日次集計と診断。管理者が Apps Script エディタから実行する。
 * 公開Webアプリの操作一覧には含めない。
 */

const API_USAGE_SHEET = "05_API利用管理";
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
   02. 初期セットアップ（管理者が一度だけ実行）
======================================== */

function setupOperations() {
  const ss = spreadsheet_();

  ss.setSpreadsheetTimeZone("Asia/Tokyo");

  const headers = API_USAGE_HEADERS;
  const sheet = ss.getSheetByName(API_USAGE_SHEET) || ss.insertSheet(API_USAGE_SHEET);
  sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  sheet.setFrozenRows(1);
  sheet.getRange(1, 1, 1, headers.length)
    .setBackground("#9D381A")
    .setFontColor("#FFFFFF")
    .setFontWeight("bold");
  sheet.autoResizeColumns(1, headers.length);

  SpreadsheetApp.flush();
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
    const sheet = spreadsheet_().getSheetByName(API_USAGE_SHEET);
    if (!sheet) throw new Error("ERR_CONFIG");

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

  CacheService.getScriptCache().removeAll(["status:v1", "flags:v1", "maintenance:v1"]);

  lines.push("【必須プロパティ】");
  ["HOTPEPPER_API_KEY", "GEOAPIFY_API_KEY", "SPREADSHEET_ID"].forEach(function (key) {
    lines.push("  " + key + "：" + present(key));
  });

  lines.push("【停止・機能フラグ】");
  ["SERVICE_STOPPED", "API_ENABLED", "FAVORITES_ENABLED", "CACHE_ENABLED", "DAILY_API_LIMIT"].forEach(function (key) {
    const value = props.getProperty(key);
    lines.push("  " + key + "：" + (value === null ? "未設定" : JSON.stringify(value)));
  });

  let sheetOk = false;

  try {
    const ss = spreadsheet_();
    sheetOk = true;
    const names = ss.getSheets().map(function (sheet) {
      return sheet.getName();
    });
    const hasUsageSheet = names.indexOf(API_USAGE_SHEET) >= 0;
    lines.push("【スプレッドシート】接続：OK／05_API利用管理：" + (hasUsageSheet ? "設定済み" : "未作成"));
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
  }

  if (sheetOk) {
    lines.push("【09_機能管理の解釈結果】" + JSON.stringify(readFeatureFlags_()));
    lines.push("【04_メンテナンス】" + JSON.stringify(readMaintenance_()));
  }

  const reason = stopReason_();

  lines.push(
    "【判定】" +
      (reason
        ? "メンテナンス扱い（原因：" +
          {
            SERVICE_STOPPED: "Script Properties の SERVICE_STOPPED が有効",
            API_ENABLED: "Script Properties の API_ENABLED が無効（false 等）",
            FEATURE_FLAG_SERVICE: "シート「09_機能管理」の service が無効",
            MAINTENANCE_SHEET: "シート「04_メンテナンス」に実施中の予定がある",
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
