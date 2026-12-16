# 運用・保守・引き継ぎ資料

グルメマップを後任の担当者が運用・保守・修正できるようにするための資料です。
概要・開発手順は [README.md](../README.md) を参照してください。
仕様の基準は「グルメマップ 要件定義書 v1.0.1」と、対応するPC・スマートフォンの24画面デザインです。資料原本は公開ファイルと分けて管理します。

> 2026/12/15 に v1.0.1 のローカル実装を反映しました。GAS・スプレッドシート・GitHub の実際の設定画面は確認できていないため、「要確認」と書いた項目は引き継ぎ時に実環境で確認してください。

---

## 1. システム全体像

```mermaid
flowchart LR
  U[利用者のブラウザ<br>GitHub Pages の画面<br>LocalStorage に地点・設定を保存] -- POST JSON --> G[Google Apps Script<br>Webアプリ（匿名で公開）]
  G -- APIキー付きで代理呼出 --> H[ホットペッパー<br>グルメサーチAPI]
  G -- APIキー付きで代理呼出 --> Geo[Geoapify<br>住所・駅名検索]
  G -- 設定・集計値の読み書き --> P[(Script Properties)]
  T[GAS トリガー<br>15分ごと recordApiUsage] -- API利用集計の書込 --> S[(管理用スプレッドシート<br>01_API利用管理 の1シートのみ<br>非公開)]
  U -- 地図タイル --> O[OpenStreetMap]
```

| 構成要素 | 役割 | 置き場所 |
| --- | --- | --- |
| 画面（フロントエンド） | 地点登録・検索・絞り込み・地図・共有・設定。店舗の絞り込みはすべてブラウザ内で行う | このリポジトリ（GitHub Pages で公開） |
| GAS（`gas/Code.gs`） | 公開API。入力検証・レート制限・日次予算・キャッシュ・外部API代理呼出。**スプレッドシートは読み書きしない** | Apps Script プロジェクト（ソースはこのリポジトリの `gas/`） |
| GAS（`gas/Operations.gs`） | 管理者・トリガー専用。管理用スプレッドシートの自動作成・API利用集計・診断 | 同上 |
| Script Properties | APIキー・スプレッドシートID・各種上限値・停止フラグ・お知らせ・当日の利用集計値 | Apps Script の「プロジェクトの設定」 |
| 管理用スプレッドシート | APIごとの日次利用量（「01_API利用管理」の1シートのみ） | Google ドライブ（非公開） |

**重要な設計方針**

- APIキーはブラウザに渡さず、GAS の Script Properties だけに保存する（GitHub Pages のファイルは誰でも読めるため）。
- 利用者の地点・検索条件はスプレッドシートに保存しない（端末の LocalStorage のみ）。ログにも座標・住所・検索語を残さない。
- 店舗検索は「登録地点から近い順に最大100件を1回だけ取得」し、絞り込み・並び替えは取得済みの100件の中で行う（追加の通信をしない）。
- 公開 GAS には認証がないため、不正利用対策はすべてサーバー側（GAS）で行う。画面側の制御は信用しない。
- 停止・お知らせ・機能の有効化などの設定は Script Properties だけで行う。管理用スプレッドシートは API利用集計の記録専用で、公開処理からは開かない。

### 1.1 ファイル構成

```text
gourmet-map/
├─ index.html              共通ヘッダー・メイン領域・モバイルナビ
├─ css/app.css             Tailwind で生成した CSS（直接編集しない）
├─ tailwind/               CSS の元（input.css・tailwind.config.js）
├─ js/
│  ├─ boot.js              最初に読み込む。テーマ・文字サイズを先に適用（ちらつき防止）
│  ├─ config.js            定数（GAS_URL・保存キー・距離・保持期限・許可ドメインなど）
│  ├─ storage.js           LocalStorage の読み書き・検証・移行・バックアップ
│  ├─ api.js               GAS との通信（タイムアウト・再試行・エラー分類）
│  ├─ search.js            店舗取得・絞り込み・並び替え・設備条件の判定
│  ├─ map.js               Leaflet による地図（店舗地図・地点選択地図）
│  ├─ ui.js                画面部品（el() で安全に DOM を作る）
│  ├─ demo.js              架空の24店舗・地点・プリセット
│  ├─ discovery.js         店舗一覧・地図・比較・抽選・集計画面
│  ├─ shop.js              店舗詳細・設備・サービス・地図・共有画面
│  ├─ locations.js         地点の選択・検索・登録・編集・削除
│  ├─ filters.js           検索条件・プリセット
│  ├─ settings.js          表示・自動更新・データ管理・サポート
│  ├─ insights.js          比較・集計・抽選・徒歩経路
│  ├─ pwa.js               インストールと更新案内
│  └─ app.js               画面遷移・取得制御・UIイベント
├─ sw.js                   起動に必要なファイルのキャッシュと更新
├─ gas/
│  ├─ Code.gs              公開Webアプリ（doGet／doPost）
│  ├─ Operations.gs        管理者・トリガー用（スプレッドシート作成・集計・診断）
│  └─ appsscript.json      公開設定・OAuth スコープ
├─ assets/images/          画像（ホーム・初回案内・画像なし時・favicon）
├─ docs/HANDOVER.md        本書
├─ assets/vendor/          固定版ライブラリとライセンス
├─ .github/workflows/ci.yml  CI（構文チェック・CSS 差分・Gitleaks）
└─ README.md
```

画面のスクリプトは `index.html` で **boot → config → storage → api → search → map → ui → app** の順に読み込みます。すべて `window.GourmetMap` の下に機能をまとめています。

### 1.2 現状（2026/11/30 時点）

| 区分 | 内容 |
| --- | --- |
| 利用できる機能 | ガイド・デモ・一時検索・店舗比較・抽選・分析、地点の登録・編集・削除（住所・駅名・現在地・地図・緯度経度）、近い順100件の店舗取得、絞り込み・並び替え、店舗詳細・共有、地図表示、プリセット、設定（テーマ・文字サイズなど）、データのバックアップ・復元、お知らせ・システムステータス |
| 無効にしている機能 | お気に入り（画面の `FAVORITES_ENABLED: false`、GAS の Script Properties `FAVORITES_ENABLED` 未設定）。規約確認後に有効化する（FAV-01） |
| 管理用スプレッドシート | 「01_API利用管理」の1シートのみ。無い場合は `setupOperations` または `recordApiUsage` が自動作成し、`SPREADSHEET_ID` に反映する（7章） |
| 廃止したもの | シート「03_お知らせ」「04_メンテナンス」「06_エラーログ」「07_稼働記録」「08_利用統計」「09_機能管理」などの読み書き。これらが残っていても GAS は読まない（不要なら手動で削除してよい） |
| 動作確認 | CI で構文・CSS 差分・秘密情報の混入を確認。画面の動作は6章を参照 |
| 未確認 | 12章「未確認」の行を参照 |

## 2. 主要機能と関連ファイル

| 機能 | 画面側 | GAS側 | 要件ID |
| --- | --- | --- | --- |
| 任意の使い方ガイド・架空デモ | `index.html`、`js/demo.js`、`js/discovery.js` | なし | EX-01 |
| 比較・抽選・集計・徒歩経路 | `js/insights.js` | なし | EX-03〜05・08 |
| 予算・概算徒歩・設備 | `js/search.js`、`js/storage.js` | `mapShop_` | EX-02・06・10 |
| 一時検索・地図再検索 | `js/discovery.js`、`js/map.js` | 通常検索と共用 | EX-07・09 |
| オフライン起動・更新 | `sw.js`、`js/pwa.js` | なし | EX-11 |
| 地点の登録・編集・削除 | `js/locations.js`、`js/storage.js`（08章）、`js/map.js`（地点選択地図） | `geocode_`（住所・駅名） | LOC-01〜08 |
| 店舗の取得・更新 | `js/app.js` の `search`、`js/search.js` の `fetchNearby`、`js/api.js` | `searchShops_`・`fetchJson_` | API-01〜06 |
| 絞り込み・並び替え | `js/search.js` の `filter`・`classify`、`js/filters.js` | なし | SR-01〜11 |
| 店舗詳細・設備・サービス・地図・共有 | `js/shop.js` の `shopView`、`js/map.js` の `showDetail` | `mapShop_`（返却項目の許可リスト） | 6章・SH-01〜02 |
| 地図 | `js/map.js` | なし | MAP-01〜04 |
| お気に入り（無効） | `js/search.js` の `fetchFavorites` | `searchFavorites_` | FAV-01〜02 |
| プリセット | `js/filters.js`、`js/storage.js`（10章） | なし | PRE-01〜02 |
| 設定・データ管理 | `js/settings.js`、`js/storage.js`、`js/boot.js` | なし | UX-07・DATA-01〜06 |
| お知らせ・ステータス | `js/settings.js`・`js/app.js` | `getStatus_`・`publicNotices_`（`PUBLIC_NOTICE`）・`readServiceStatus_` | MON-05 |
| 停止・メンテナンス | `index.html` の `#maintenance-banner` | `ensureServiceAvailable_`・`stopReason_`（`SERVICE_STOPPED`・`API_ENABLED`）・`diagnose` | MON-06 |
| API利用集計・診断 | システムステータス | `reserveExternalCall_`（Code.gs）、`recordApiUsage`・`diagnose`（Operations.gs） | 要件定義書 6章 |

### 2.1 GAS の公開操作（`doPost` の `action`）

| action | 内容 | 外部API | 日次予算 |
| --- | --- | --- | --- |
| `status` | 稼働状態・お知らせ・外部サービスの状態（60秒キャッシュ）。`doGet` も同じ | なし | 対象外 |
| `search` | 指定座標から半径3km・近い順に最大100件（30分キャッシュ） | ホットペッパー | `DAILY_API_LIMIT` |
| `geocode` | 住所・駅名の候補（最大6件、日本国内のみ） | Geoapify | `DAILY_GEOCODE_LIMIT` |
| `favorites` | 店舗IDで最大20件を取得（既定は無効で `ERR_DISABLED`） | ホットペッパー | `DAILY_API_LIMIT` |

応答は `{ ok, data, errorCode, requestId, fetchedAt, complete }` 形式（SYS-03）。`status` の `maintenance` は応答形式の互換のため常に `null` を返します。

### 2.2 GAS の管理用関数（エディタから実行。公開しない）

| 関数 | 内容 |
| --- | --- |
| `setupOperations` | 管理用スプレッドシートと「01_API利用管理」を用意する（無ければ作成し `SPREADSHEET_ID` に反映）。戻り値はスプレッドシートのURL |
| `setupTriggers` | 15分ごとの `recordApiUsage` トリガーを作成（旧トリガー `healthCheck`・`dailyMaintenance` は削除） |
| `recordApiUsage` | Script Properties の当日・前日の利用集計を「01_API利用管理」に書き込む |
| `diagnose` | 必須設定・停止理由・スプレッドシート接続・本日の呼出数・トリガーを実行ログに出す |
| `healthCheck`・`dailyMaintenance` | 旧トリガー互換。中身は `recordApiUsage` と同じ |

## 3. 変更時に注意する業務ルール

| ルール | 実装箇所 | 変更してはいけない理由 |
| --- | --- | --- |
| 店舗検索は `start=1`・`count=100` の1回のみ | `searchShops_`（GAS）、`fetchNearby`（画面） | 日次予算（100回）の前提。2ページ目を取得すると外部APIの呼出回数が増える |
| 100件の上限到達は正常（`complete=true`・`limitReached=true`） | `searchShops_`、`fetchNearby`、`renderResultsState` | 部分取得（`ERR_PARTIAL`）と区別する仕様（付録A） |
| 日次予算は外部APIの実呼出数で数える（キャッシュは数えない。再試行・自動更新・お気に入りは数える。日付はJST） | `reserveExternalCall_` | 要件 SEC-05・MON-02 |
| 公開処理（`doGet`／`doPost`）からスプレッドシートを開かない・作らない | `Code.gs` 全体、`ensureSpreadsheet_`（Operations.gs） | 匿名アクセスでファイルを作らせない・処理を遅くしないため。 |
| 設備条件の「不明」は条件に合致させない | `classify`（search.js） | 誤った店舗を「あり」と表示しないため（SR-07） |
| 飲料プランの絞り込みは非アルコールの明示がある場合のみ | `classify` の `softDrinkPlan` | 安全上の調整（5章） |
| 店舗データは24時間で破棄し、端末に保存しない | `expireIfNeeded`（app.js）、`DATA_TTL_MS` | API規約（LEGAL-05） |
| 外部データは `textContent` で表示し、`innerHTML` を使わない | `ui.js` の `el()` | XSS対策（SEC-03） |
| 外部リンク・画像は許可ドメインかつ HTTPS のみ | `safeUrl`（app.js）、`hotpepperUrl_`・`photoList_`（GAS） | 不正なURLへの遷移防止 |
| 保存キー `gourmet-map:v1` は `js/config.js` と `js/boot.js` の2か所に記載 | — | boot.js は config.js より先に読み込むため。両方の値を照合する |
| 保存データの形式を変える場合は `SCHEMA_VERSION` を上げ、移行処理を追加 | `storage.js` の `MIGRATIONS` | 既存利用者のデータを壊さないため（DATA-05） |

## 4. 開発・修正の手順

### 4.1 準備（初回のみ）

1. Git と Node.js 22 以上をインストールする（npm は使わない）。
2. リポジトリを取得する。
3. CSSを変更する場合は、READMEの第7章に従って Tailwind スタンドアロンCLI v3.4.17 を用意する。

### 4.2 修正の流れ

1. `main` から作業用ブランチを作る。
2. 修正する（命名・コメントは既存コードに合わせる。外部データは必ず `el()` の `text` で表示する）。
3. `index.html`・`js/`・`tailwind/input.css` の `tw-` クラスを変えた場合は `css/app.css` を再生成する。
4. CI と同じ構文チェックを実行する。

   ```bash
   for file in sw.js js/*.js; do node --check "$file"; done
   cat gas/Code.gs gas/Operations.gs > /tmp/gas-check.js && node --check /tmp/gas-check.js
   ```

5. ブラウザで確認する（6章「リリース前の確認」）。
6. プルリクエストを作成し、CI（構文・CSS・Gitleaks）が成功したことを確認してから `main` に取り込む。

### 4.3 機能を追加するとき

- GAS の公開操作は `Code.gs` の `PUBLIC_ACTIONS` に操作名と関数を登録する。各関数で入力を検証し、外部APIの呼び出しには日次上限を管理する `fetchJson_` を使う。管理操作は公開しない。
- 店舗の返却項目：GAS の `mapShop_` に追加し `SHOP_SCHEMA` を1つ上げる（古いキャッシュを使わないため）。画面は `openShop` に追加する。
- 設定値（GAS）：Script Properties で追加し、`getProperty_` で読む（リクエストごとに1回まとめて読み込む仕組みのため、`props.getProperty` を直接使わない）。スプレッドシートに設定用のシートは追加しない。
- エラーコード：`ERR_` で始まる英大文字に統一し、`js/app.js` の `ERROR_MESSAGES` に利用者向けの文言を追加する。
- 保存項目：`storage.js` の `defaultData`・`validateData`（許可リスト）に追加する。

### 4.4 デバッグ方法

| 場面 | 方法 |
| --- | --- |
| 画面のエラー | 画面に表示される「エラーコード」「識別番号」を確認。ブラウザの開発者ツールのコンソール（想定外のエラーのみ出力）・ネットワークタブ |
| GAS のエラー | Apps Script の実行ログで識別番号（requestId）を検索。実行時間・エラー分類を確認 |
| 停止の原因 | Apps Script エディタで `diagnose` を実行し、実行ログを見る |
| GAS の動作 | 開発用の GAS とシートを使って確認する |

## 5. GAS・GitHub Pages の反映（デプロイ）

### 5.1 GAS

1. Apps Script エディタで `Code.gs`・`Operations.gs`・`appsscript.json`（エディタの設定で「appsscript.json をエディタで表示」を有効にする）をリポジトリの内容で置き換え、保存する。
2. 本番へ反映する前に、開発用の GAS（別プロジェクト・別シート・別キー）で動作を確認する（SEC-01）。
3. 初回、またはスプレッドシートを作り直す場合は、エディタで `setupOperations` を実行し、権限を承認する（7章）。トリガーが無い場合は `setupTriggers` も実行する。
4. 「デプロイ → デプロイを管理 → 編集（鉛筆）→ バージョン：新バージョン → デプロイ」。URL は変わらない。
5. 反映後の確認（スモークテスト）：
   - ブラウザで GAS の URL（`/exec`）を開き、`"ok":true` の JSON が表示されること（ログイン画面にならないこと）
   - アプリで店舗検索ができること
   - エディタで `diagnose` を実行し、【判定】が「稼働中（online）」であること

> 「新しいデプロイ」を作ると URL が変わります。その場合は `js/config.js` の `GAS_URL` を更新し、GitHub Pages も更新してください。
> 公開設定（実行ユーザー：自分／アクセス：全員）・OAuth スコープは要件で決まっています。変更する場合は影響を確認してください。

### 5.2 GitHub Pages

- `main` ブランチに取り込むと GitHub Pages に反映される（公開元のブランチ・フォルダは GitHub の Settings → Pages で確認。**要確認**）。
- 公開後は CSS、JavaScript、画像、同梱ライブラリが読み込めることを確認する。
- 反映後、ブラウザのキャッシュで古いファイルが表示される場合は再読み込み（Ctrl+F5 等）で確認する。

### 5.3 ロールバック（元に戻す）

| 対象 | 方法 |
| --- | --- |
| GAS | 「デプロイを管理 → 編集 → バージョン」で以前のバージョンを選んでデプロイ（URL は変わらない） |
| GitHub Pages | 問題のコミットを `git revert` して `main` に反映（履歴の書き換え・強制プッシュはしない） |
| 緊急停止 | Script Properties の `SERVICE_STOPPED` を `true`（全機能を停止。状態表示は最大60秒で反映） |

## 6. リリース前の確認

CI に加えて、ブラウザで以下を確認する。

| 観点 | 確認内容 |
| --- | --- |
| 基本操作 | 通常検索 → 地点登録（住所・駅名・現在地・地図・緯度経度）→ 店舗一覧 → 絞り込み → 詳細 → 共有 → 地図 |
| 表示件数 | 「取得：100件（API総件数○件・上限100件に到達）」「該当○件中○件表示」が正しいこと |
| 異常時 | オフライン、GAS 停止（`SERVICE_STOPPED`）、日次上限到達で案内が表示されること |
| 表示設定 | ライト・ダーク・高コントラスト・文字サイズ特大、幅320pxで横スクロールが出ないこと |
| キーボード | Tab で全操作ができ、モーダルを閉じると元の位置に戻ること |
| ブラウザ | 正式対象（Windows：Chrome・Edge／macOS：Safari・Chrome・Edge／iOS・Android は実機） |

アクセシビリティの自動検査（axe-core）は、ローカルで `index.html` に axe-core を読み込んで実行できる（本番ファイルには含めない）。

### v1.0.1 の操作確認

1. 新規ブラウザでガイドからデモを開き、開発者ツールで外部通信がないことを確認する。20件から24件まで追加表示し、3店を比較する。4店目の追加が拒否されること、再抽選で直前の店が除かれること、分析の表の合計が全該当数と一致することを確認する。
2. デモの地図を矢印キーで動かし、「この周辺を検索」で一時地点に変更する。登録地点へ戻り、条件が復元されることを確認する。320・390・640・768・960・1024・1200・1440pxで幅、拡大時の操作とフォーカスを確認する。
   - ブラウザの表示倍率100%、アプリの文字サイズ「標準」で、表示領域を1280×640pxにする。デモ一覧の先頭2店の「詳細を見る」と「店舗地図を開く」がスクロールせずに見えることを確認する。
   - 390×844pxで3店を比較し、店名と各項目の列がそろい、下部ナビゲーションに隠れた内容もスクロールして読めることを確認する。
   - 文字サイズを「大」「特大」に切り替え、一覧から絞り込み、集計、設定へ移動する。画面幅の変更直後に地図を離れてもエラーが出ないことを確認する。
3. 開発環境の模擬APIで通常検索を遅延させ、検索途中でデモへ切り替える。遅れて届いた結果が表示されないことを確認する。正常0件、欠損、日次制限、24時間の期限切れも別々に確認する。
4. 一時検索の座標が保存領域やバックアップに混入しないことを確認する。「地点として登録」から登録し、旧版バックアップの検証・復元、削除ダイアログのキャンセルを確認する。
5. オンラインで初回読み込み後にオフラインで再読み込みする。デモを開いてから再接続し、通常モードに戻る。Cache Storage に外部タイルやAPI応答がないことを確認する。
6. 静的ファイル更新時は `sw.js` の `VERSION` を変更し、追加・削除したファイルを `FILES` に反映する。更新を保留後、設定から「今すぐ更新」を実行し、保存済み地点・設定を維持して旧版の自アプリ用キャッシュだけが消えることを確認する。

## 7. 管理用スプレッドシート

管理用スプレッドシートは **「01_API利用管理」の1シートのみ** です。APIごとの日次利用量を記録します。店舗情報、利用者の地点や検索語は記録しません。

### 7.1 自動作成と Script Properties への反映

| 状況 | `setupOperations`（手動実行） | `recordApiUsage`（15分ごとのトリガー） |
| --- | --- | --- |
| `SPREADSHEET_ID` が未設定 | 「グルメマップ管理」を実行アカウントのマイドライブに作成し、IDを `SPREADSHEET_ID` に保存 | 同左 |
| `SPREADSHEET_ID` は設定済みだが開けない（削除・権限なし等） | 新しく作成し、元の値を `SPREADSHEET_ID_PREVIOUS` に退避 | 作り直さず `ERR_CONFIG`（一時的な障害のたびにファイルが増えないようにするため）。`setupOperations` を手動で実行する |
| 「01_API利用管理」が無い | 作成（旧名「05_API利用管理」があれば名前を変えて使い、集計履歴を引き継ぐ） | 同左 |
| すべて揃っている | 見出し・書式を整え直す（既存の行は保持） | 集計行を書き込むだけ |

- 新規作成時は既定の空シート（シート1）を「01_API利用管理」に名前変更して使うため、シートは1つだけになります。
- 作成はスクリプトロック内で行い、同時実行で二重に作成しません。
- 公開Webアプリ（`doGet`／`doPost`）からはスプレッドシートを開かず、作成もしません。
- `SPREADSHEET_ID` にはURL全体を貼り付けても、`/d/〜/` の部分からIDを取り出します。

### 7.2 「01_API利用管理」の列

A列から 集計日、API名、呼出数、成功数、失敗数、制限到達、日次上限、最終通信日時、状態 の順です。集計の書き込みは JST の日付と API名（ホットペッパーグルメ／Geoapify）をキーに行い、同じ日付・API の行は上書きします。

### 7.3 旧シートの扱い

以前の版で使っていた「03_お知らせ」「04_メンテナンス」「06_エラーログ」「07_稼働記録」「08_利用統計」「09_機能管理」などが残っていても、GAS は読み書きしません（自動では削除しません）。不要であれば手動で削除してください。代わりの設定方法は次のとおりです。

| 旧シート | 代わりの設定 |
| --- | --- |
| 03_お知らせ | Script Properties の `PUBLIC_NOTICE`（お知らせ本文。1件） |
| 04_メンテナンス・09_機能管理（service） | Script Properties の `SERVICE_STOPPED=true` |
| 09_機能管理（favorites） | Script Properties の `FAVORITES_ENABLED=true` |
| 06_エラーログ | Apps Script の実行ログ（requestId・処理名・エラー分類のみ） |

## 8. Script Properties

| キー | 必須 | 既定 | 内容 |
| --- | --- | --- | --- |
| `HOTPEPPER_API_KEY` | 必須 | — | ホットペッパーWebサービスのAPIキー |
| `GEOAPIFY_API_KEY` | 必須 | — | GeoapifyのAPIキー |
| `SPREADSHEET_ID` | 自動 | — | 管理用スプレッドシートのID（未設定なら `setupOperations` が作成して設定） |
| `SPREADSHEET_ID_PREVIOUS` | 自動 | — | 作り直した場合の元の `SPREADSHEET_ID` |
| `DAILY_API_LIMIT` | 任意 | 100 | ホットペッパーグルメAPIの日次上限（JST） |
| `DAILY_GEOCODE_LIMIT` | 任意 | 100 | Geoapify APIの日次上限（JST） |
| `RATE_LIMIT_PER_MINUTE` | 任意 | 120 | 全体の1分あたり受付数 |
| `MAX_CONCURRENT` | 任意 | 10 | 同時処理数の上限 |
| `SERVICE_STOPPED` | 任意 | 未設定 | `true` で全機能を停止 |
| `FAVORITES_ENABLED` | 任意 | 未設定 | `true` でお気に入り（GAS側）を有効化 |
| `PUBLIC_NOTICE` | 任意 | 未設定 | お知らせ本文（500文字まで） |
| `API_ENABLED` | 旧版互換 | 未設定 | `false` で全機能を停止 |
| `CACHE_ENABLED` | 旧版互換 | `true` | `false` で店舗検索キャッシュを無効化 |
| `CACHE_SECONDS` | 旧版互換 | 1800 | 店舗検索キャッシュの秒数（1〜1800） |

フラグ値は `true`／`false` のほか、`有効`／`無効`・`ON`／`OFF`・`1`／`0` も解釈します（前後の空白は無視）。

### 8.1 GASが自動で管理する値

- `USAGE_*` と `GEO_USAGE_*` はそれぞれホットペッパーグルメ、Geoapify の当日呼出数・集計値・直近の通信情報です。日付切替時は直前の集計を `*_PREV` に退避します。手で書き換えないでください。
- 店舗検索キャッシュは30分（既定）。座標はハッシュ化したキーを使用します。状態表示は60秒キャッシュします。

## 9. 日常運用・定期作業

`recordApiUsage` が15分ごとに「01_API利用管理」を更新します。`diagnose` で必須設定、停止理由、日次呼出数、登録済みトリガーを確認できます。旧トリガーからの移行は `setupTriggers` を実行します。

### 9.1 API利用制限の管理

- ホットペッパーグルメの日次上限は `DAILY_API_LIMIT`、Geoapify は `DAILY_GEOCODE_LIMIT` で設定します。既定は各100回、日付はJSTです。
- キャッシュ応答は上限に含めません。全体の受付数は `RATE_LIMIT_PER_MINUTE`（既定120回／分）、同時処理数は `MAX_CONCURRENT`（既定10）です。
- 提供元の障害が5回続くと、そのAPIの呼出を5分間止めます（サーキットブレーカー。PER-04）。

### 9.2 外部ライブラリの更新

1. 新しい版のURLを `index.html` に設定する（版番号を必ず固定する）。
2. SRI（`integrity`）を再計算する：`curl -sSL <URL> | openssl dgst -sha384 -binary | openssl base64 -A`（先頭に `sha384-` を付ける）。
3. 画面の表示・操作を6章の観点で確認する。アプリ内「外部サービス・ライセンス」の版番号・README の版番号も更新する。

### 9.3 APIキーの更新

1. 提供元（リクルートWEBサービス・Geoapify）の管理画面で新しいキーを発行する。
2. Script Properties の `HOTPEPPER_API_KEY`・`GEOAPIFY_API_KEY` を書き換える（コード・GitHub には書かない）。
3. アプリで検索・住所検索ができることを確認し、古いキーを無効化する。
APIキーが漏えいした可能性がある場合は、対象のキーを失効させ、再発行したキーを Script Properties に設定します。

## 10. 障害対応

| 症状 | 確認すること | 対処 |
| --- | --- | --- |
| 画面に `ERR_NETWORK` | GAS の URL をブラウザで開き JSON が出るか。デプロイの「アクセスできるユーザー」が「全員」か | 公開範囲を「全員」に戻す。`GAS_URL` が正しいデプロイを指しているか確認 |
| 画面に `ERR_MAINTENANCE`・ステータスがメンテナンス | `diagnose` の【判定】 | 表示された原因（`SERVICE_STOPPED`・`API_ENABLED`）を解消 |
| 画面に `ERR_RATE_LIMIT` | 01_API利用管理・`diagnose` の本日の呼出数 | 翌日（JST）に自動解除。急増している場合は不正利用を疑い `SERVICE_STOPPED` を検討 |
| 画面に `ERR_CONFIG` | Script Properties の APIキー | キーの期限切れ・入力ミスを修正 |
| `recordApiUsage` が `ERR_CONFIG` で失敗 | `diagnose` の【スプレッドシート】 | IDの誤り・権限を確認。作り直す場合は `setupOperations` を実行（7.1） |
| 画面に `ERR_TEMPORARY` が続く | 提供元の障害情報。01_API利用管理と実行ログ | 提供元の復旧待ち（5回連続失敗で5分間呼出を止める仕組みあり） |
| 地図が出ない | OpenStreetMap の障害や静的ファイルの欠落、ブラウザの拡張機能 | 一覧表示で全機能を利用できる（MAP-01）。案内のみ |

対応の流れ：影響確認 → 必要なら停止（`SERVICE_STOPPED`）・お知らせ（`PUBLIC_NOTICE`）→ `diagnose` で原因確認 → 修正・復旧確認 → 記録。障害・リリースの記録先は管理用スプレッドシートには持たないため、記録先は**要確認**（GitHub の Issue など）。

## 11. バックアップ・復旧

| 対象 | バックアップ | 復旧方法 |
| --- | --- | --- |
| ソースコード（画面・GAS） | GitHub（このリポジトリ） | 該当コミットから GAS に貼り付けて再デプロイ／`git revert` |
| 管理用スプレッドシート | Google スプレッドシートの変更履歴 | 変更履歴から必要な集計行を戻し、`diagnose` で接続を確認。ファイルを失った場合は `setupOperations` で作り直す（過去の集計は戻らない） |
| Script Properties | **自動バックアップなし**。キー名は8章に記載 | 提供元の管理画面でキーを再発行し、8章の表に沿って再設定 |
| 利用者の端末データ | 利用者自身が「設定 → データ管理」でJSONバックアップ | 利用者が同画面から復元 |

## 12. アカウント・権限の引き継ぎ

公開 GAS は「実行ユーザー：自分（デプロイしたユーザー）」で動きます。**デプロイしたアカウントが削除・停止されると、アプリ全体が止まります。** 担当者が変わる場合は、次の順で移管してください。

1. 管理用スプレッドシートのオーナー（または編集権限）を後任者へ移す（移さずに `setupOperations` で後任者のアカウントに作り直してもよい）。
2. Apps Script プロジェクトのオーナーを後任者へ移す（または後任者のアカウントでプロジェクトを複製）。
3. 後任者のアカウントで `setupTriggers` を実行し、トリガーを作り直す（トリガーは作成したユーザーの権限で動くため）。前任者のトリガーは削除する。
4. 後任者のアカウントでデプロイし直す。新しいデプロイの場合は URL が変わるため、`js/config.js` の `GAS_URL` を更新する。
5. ホットペッパー・Geoapify の APIキーを後任者のアカウントで発行し直し、Script Properties を更新する（前任者のキーは無効化）。
6. GitHub リポジトリの管理者権限を後任者に付与する。

| 管理対象 | 確認する権限 |
| --- | --- |
| GitHub リポジトリ | Admin（Pages・Actions・Secrets・脆弱性報告の設定） |
| Apps Script プロジェクト | オーナー（デプロイ・トリガー・Script Properties） |
| 管理用スプレッドシート | オーナー（共有設定は管理者のみ） |
| リクルートWEBサービス・Geoapify | APIキーを発行したアカウント |

## 13. 既知の制約・技術的負債・改善候補

| 区分 | 内容 | 推奨する対応 |
| --- | --- | --- |
| 制約 | 公開 GAS は匿名で呼べるため、第三者が日次予算を使い切ると当日の検索が止まる（利用者ごとの制限は GAS では不可） | 監視で急増を検知し停止。根本対策は認証の導入（要件外） |
| 制約 | 検索対象は近い100件のみ（全店舗を網羅しない） | 仕様（P-02） |
| 制約 | GitHub Pages では HTTP ヘッダーを設定できない（CSP は meta、`frame-ancestors` 不可） | 公開時の配信設定を確認する |
| 制約 | お知らせは `PUBLIC_NOTICE` の1件のみ、予約公開・機能別の停止はできない（シート廃止に伴う） | 必要になったら Script Properties のキーを追加して対応 |
| 技術的負債 | `js/app.js` が約4,000行の1ファイル | 画面単位（地点・検索結果・設定など）への分割を検討。分割時は index.html の読み込み順に注意 |
| 改善候補 | 店舗画像なし時の画像（約250KB）の容量 | 表示サイズに合わせて縮小・WebP 化（画質の確認が必要） |
| 改善候補 | 地図のクラスタマーカーが重なるとタップ領域が24px未満になる場合がある（axe-core の target-size） | 一覧で同等の操作が可能。クラスタ半径・マーカーサイズの調整を検討 |
| 改善候補 | Leaflet 1.9.4 の既知の脆弱性（CVE-2025-69993。本アプリの使い方では該当経路なし） | 修正版の公開を確認したら更新 |
| 未確認 | 実環境の GAS 公開設定・シートの共有設定・GitHub Pages の公開元・実環境での `setupOperations` による自動作成・Safari/iOS/Android 実機での動作・Lighthouse・負荷試験 | 公開前に確認し、本書に結果を追記 |

## 14. 引き継ぎチェックリスト

- [ ] README.md・本書・要件定義書を読んだ
- [ ] リポジトリを取得し、構文チェックとブラウザでの動作確認を行った
- [ ] ローカルで画面を起動し、6章の基本操作を確認した
- [ ] Apps Script プロジェクト・管理用スプレッドシートのオーナー権限を受け取った（または `setupOperations` で作り直した）
- [ ] 後任者のアカウントでトリガーを作り直し、`diagnose` で `recordApiUsage` を確認した
- [ ] 後任者のアカウントでデプロイし、`GAS_URL` で匿名のステータス応答を確認した
- [ ] APIキーを後任者のアカウントで再発行し、前任者のキーを無効化した
- [ ] GitHub リポジトリの Admin 権限を受け取り、Pages・Actions の設定を確認した
- [ ] スプレッドシートが一般公開されていないことを確認した
- [ ] 開発用の GAS・シート・キーを用意した（本番と分離）
- [ ] バックアップからの復元を開発用環境で試した
