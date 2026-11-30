/**
 * テスト用ヘルパー（Node.js 標準機能のみ使用。npm 不要）
 * ブラウザ用スクリプトを vm で読み込み、LocalStorage 等を模擬する。
 */
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.join(__dirname, "..");

function createLocalStorage() {
  const store = new Map();

  return {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
    clear: () => store.clear(),
    get length() {
      return store.size;
    },
    _store: store,
  };
}

/**
 * フロントエンドのスクリプトを読み込んだ window を返す
 */
function loadApp(files = ["config", "storage", "search", "api"], overrides = {}) {
  const localStorage = createLocalStorage();

  const window = {
    localStorage,
    navigator: { onLine: true },
    ...overrides,
  };

  const context = vm.createContext({
    window,
    localStorage,
    navigator: window.navigator,
    crypto: globalThis.crypto,
    structuredClone: globalThis.structuredClone,
    Intl,
    URL,
    Blob: globalThis.Blob,
    DOMException: globalThis.DOMException,
    AbortController,
    setTimeout,
    clearTimeout,
    console,
    fetch: overrides.fetch || (() => Promise.reject(new TypeError("offline"))),
  });

  for (const name of files) {
    const file = path.join(ROOT, "js", `${name}.js`);

    vm.runInContext(fs.readFileSync(file, "utf8"), context, { filename: file });
  }

  return { GM: window.GourmetMap, window, localStorage, context };
}

/**
 * 模擬シート（値は2次元配列で保持。1行目はヘッダー）
 * GAS の Sheet のうち、本プロジェクトで使用するメソッドのみを実装する。
 */
function createSheet(rows = []) {
  const data = rows.map((row) => [...row]);

  const range = (row, column, numRows = 1, numColumns = 1) => ({
    getValues: () =>
      Array.from({ length: numRows }, (_, r) =>
        Array.from({ length: numColumns }, (_, c) => data[row - 1 + r]?.[column - 1 + c] ?? ""),
      ),
    setValues: (values) => {
      values.forEach((values2, r) => {
        data[row - 1 + r] = data[row - 1 + r] || [];
        values2.forEach((value, c) => {
          data[row - 1 + r][column - 1 + c] = value;
        });
      });
    },
    setNumberFormat: () => undefined,
    setBackground() { return this; },
    setFontColor() { return this; },
    setFontWeight() { return this; },
  });

  return {
    data,
    getLastRow: () => data.length,
    getRange: range,
    getDataRange: () => range(1, 1, data.length, Math.max(0, ...data.map((row) => row.length))),
    setFrozenRows: () => undefined,
    autoResizeColumns: () => undefined,
  };
}

/**
 * GASスクリプトを模擬サービス上で読み込む
 *
 * mocks.properties  Script Properties の初期値
 * mocks.fetch       UrlFetchApp.fetch の模擬応答（url → { status, body }）
 * mocks.sheets      管理用スプレッドシートの模擬データ（シート名 → 2次元配列）。
 *                   省略時は openById が失敗する（シートに接続できない状態）
 */
function loadGas(mocks = {}) {
  const properties = new Map(Object.entries(mocks.properties || {}));
  const cache = new Map();

  // Properties の読み取り回数（割当量の確認用。キーごと）
  const propertyReads = { getProperty: new Map(), getProperties: 0 };

  const PropertiesService = {
    getScriptProperties: () => ({
      getProperty: (key) => {
        propertyReads.getProperty.set(key, (propertyReads.getProperty.get(key) || 0) + 1);
        return properties.has(key) ? properties.get(key) : null;
      },
      setProperty: (key, value) => properties.set(key, String(value)),
      setProperties: (values) => {
        for (const [key, value] of Object.entries(values)) properties.set(key, String(value));
      },
      deleteProperty: (key) => properties.delete(key),
      getProperties: () => {
        propertyReads.getProperties++;
        return Object.fromEntries(properties);
      },
    }),
  };

  const CacheService = {
    getScriptCache: () => ({
      get: (key) => (cache.has(key) ? cache.get(key) : null),
      put: (key, value) => cache.set(key, String(value)),
      putAll: (values) => {
        for (const [key, value] of Object.entries(values)) cache.set(key, String(value));
      },
      getAll: (keys) => Object.fromEntries(keys.filter((key) => cache.has(key)).map((key) => [key, cache.get(key)])),
      remove: (key) => cache.delete(key),
    }),
  };

  const fetched = [];

  const UrlFetchApp = {
    fetch: (url) => {
      fetched.push(url);

      const result = mocks.fetch ? mocks.fetch(url) : { status: 200, body: "{}" };

      return {
        getResponseCode: () => result.status,
        getContentText: () => result.body,
      };
    },
  };

  const LockService = {
    getScriptLock: () => ({
      tryLock: () => true,
      waitLock: () => undefined,
      releaseLock: () => undefined,
    }),
  };

  const crypto = require("node:crypto");

  const Utilities = {
    getUuid: () => crypto.randomUUID(),
    formatDate: (date) => date.toISOString().slice(0, 10),
    DigestAlgorithm: { SHA_256: "sha256" },
    computeDigest: (algorithm, text) => [...crypto.createHash("sha256").update(text).digest()].map((byte) => (byte > 127 ? byte - 256 : byte)),
  };

  const ContentService = {
    MimeType: { JSON: "json" },
    createTextOutput: (text) => ({
      text,
      setMimeType() {
        return this;
      },
    }),
  };

  // 名前付きのシート（setName で sheets の登録名も変わる）
  const namedSheet = (name, rows) => {
    const sheet = createSheet(rows);
    let current = name;

    sheet.getName = () => current;
    sheet.setName = (next) => {
      sheets.delete(current);
      current = next;
      sheets.set(next, sheet);
      return sheet;
    };

    return sheet;
  };

  // let：create で新しいスプレッドシートを作成すると差し替わる
  let sheets = null;

  if (mocks.sheets) {
    sheets = new Map();
    for (const [name, rows] of Object.entries(mocks.sheets)) sheets.set(name, namedSheet(name, rows));
  }

  const spreadsheetOpens = [];
  const createdSpreadsheets = [];
  const warnings = [];
  const logs = [];

  const spreadsheet = (id) => ({
    getId: () => id,
    getUrl: () => `https://docs.google.com/spreadsheets/d/${id}/edit`,
    getSheets: () => [...sheets.values()],
    getSheetByName: (name) => sheets.get(name) || null,
    insertSheet: (name) => {
      const sheet = namedSheet(name);
      sheets.set(name, sheet);
      return sheet;
    },
    setSpreadsheetTimeZone: () => undefined,
  });

  const SpreadsheetApp = {
    // mocks.sheets があれば任意のIDで開ける。無ければ create で作成したIDのみ開ける
    openById: (id) => {
      spreadsheetOpens.push(id);

      if (!sheets || (!mocks.sheets && !createdSpreadsheets.some((entry) => entry.id === id))) {
        throw new Error("ERR_CONFIG");
      }

      return spreadsheet(id);
    },
    create: (name) => {
      const id = `1Created${createdSpreadsheets.length + 1}`.padEnd(44, "x");

      createdSpreadsheets.push({ id, name });

      sheets = new Map();
      sheets.set("シート1", namedSheet("シート1"));

      return spreadsheet(id);
    },
    flush: () => undefined,
  };

  const context = vm.createContext({
    PropertiesService,
    CacheService,
    UrlFetchApp,
    LockService,
    Utilities,
    ContentService,
    SpreadsheetApp,
    console: { warn: (message) => warnings.push(message), log: (message) => logs.push(message) },
  });

  for (const name of ["Code.gs", "Operations.gs"]) {
    const file = path.join(ROOT, "gas", name);

    vm.runInContext(fs.readFileSync(file, "utf8"), context, { filename: file });
  }

  return {
    gas: context,
    properties,
    cache,
    fetched,
    // create で差し替わるため、常に現在のシート一覧を返す
    get sheets() {
      return sheets;
    },
    spreadsheetOpens,
    createdSpreadsheets,
    propertyReads,
    warnings,
    logs,
  };
}

module.exports = { loadApp, loadGas, createLocalStorage, createSheet };
