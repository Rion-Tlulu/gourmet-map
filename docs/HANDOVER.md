# 運用・保守・引き継ぎ資料

グルメマップを後任の担当者が運用・保守・修正できるようにするための資料です。
概要・開発手順・Script Properties の一覧は [README.md](../README.md)、セキュリティ方針は [SECURITY.md](../SECURITY.md) を参照してください。
仕様の正本は要件定義書 v1.0.0（Word・PDF。リポジトリ外で管理）です。本書中の「LOC-01」などは要件定義書の要件IDです。

> 本書は 2026/11/29 時点のソースコードから作成しました。GAS・スプレッドシート・GitHub の実際の設定画面は確認できていないため、「要確認」と書いた項目は引き継ぎ時に実環境で確認してください。

---

## 1. システム全体像

```mermaid
flowchart LR
  U[利用者のブラウザ<br>GitHub Pages の画面<br>LocalStorage に地点・設定を保存] -- POST JSON --> G[Google Apps Script<br>Webアプリ（匿名で公開）]
  G -- APIキー付きで代理呼出 --> H[ホットペッパー<br>グルメサーチAPI]
  G -- APIキー付きで代理呼出 --> Geo[Geoapify<br>住所・駅名検索]
  G -- 設定・お知らせの読取／ログの書込 --> S[(管理用スプレッドシート<br>非公開)]
  T[GAS トリガー<br>15分ごと・毎日3時] --> S
  U -- 地図タイル --> O[OpenStreetMap]
```

| 構成要素 | 役割 | 置き場所 |
| --- | --- | --- |
| 画面（フロントエンド） | 地点登録・検索・絞り込み・地図・共有・設定。店舗の絞り込みはすべてブラウザ内で行う | このリポジトリ（GitHub Pages で公開） |
| GAS（`gas/Code.gs`） | 公開API。入力検証・レート制限・日次予算・キャッシュ・外部API代理呼出 | Apps Script プロジェクト（ソースはこのリポジトリの `gas/`） |
| GAS（`gas/Operations.gs`） | 管理者・トリガー専用。API利用集計・診断 | 同上 |
| 管理用スプレッドシート | APIごとの日次利用量 | Google ドライブ（非公開） |
| Script Properties | APIキー・スプレッドシートID・各種上限値・停止フラグ・集計値 | Apps Script の「プロジェクトの設定」 |

**重要な設計方針**

- APIキーはブラウザに渡さず、GAS の Script Properties だけに保存する（GitHub Pages のファイルは誰でも読めるため）。
- 利用者の地点・検索条件はスプレッドシートに保存しない（端末の LocalStorage のみ）。ログにも座標・住所・検索語を残さない。
- 店舗検索は「登録地点から近い順に最大100件を1回だけ取得」し、絞り込み・並び替えは取得済みの100件の中で行う（追加の通信をしない）。
- 公開 GAS には認証がないため、不正利用対策はすべてサーバー側（GAS）で行う。画面側の制御は信用しない。

## 2. 主要機能と関連ファイル

| 機能 | 画面側 | GAS側 | 要件ID |
| --- | --- | --- | --- |
| 規約同意・初回案内 | `js/app.js`（05章）、`index.html` の `#consent-modal` | なし | LEGAL-01 |
| 地点の登録・編集・削除 | `js/app.js`（06〜08章）、`js/storage.js`（08章）、`js/map.js`（地点選択地図） | `geocode_`（住所・駅名） | LOC-01〜08 |
| 店舗の取得・更新 | `js/app.js` の `fetchRestaurants`、`js/search.js` の `fetchNearby`、`js/api.js` | `searchShops_`・`fetchJson_` | API-01〜06 |
| 絞り込み・並び替え | `js/search.js` の `filter`・`classify`、`js/app.js`（14章） | なし | SR-01〜11 |
| 店舗詳細・共有 | `js/app.js` の `openShop`（13章） | `mapShop_`（返却項目の許可リスト） | 6章・SH-01〜02 |
| 地図 | `js/map.js` | なし | MAP-01〜04 |
| お気に入り（無効） | `js/app.js`（16章）、`js/search.js` の `fetchFavorites` | `searchFavorites_` | FAV-01〜02 |
| プリセット | `js/app.js`（17章）、`js/storage.js`（10章） | なし | PRE-01〜02 |
| 設定・データ管理 | `js/app.js`（18〜19章）、`js/storage.js`、`js/boot.js` | なし | UX-07・DATA-01〜06 |
| お知らせ・ステータス | `js/app.js`（20章） | `getStatus_`・`readNotices_`・`readServiceStatus_` | MON-05 |
| 停止・メンテナンス | `index.html` の `#maintenance-banner` | `ensureServiceAvailable_`・`stopReason_`・`diagnose` | MON-06 |
| API利用集計・診断 | システムステータス | `recordApiUsage`・`diagnose`（Operations.gs） | 要件定義書 6章 |

## 3. 変更時に注意する業務ルール

| ルール | 実装箇所 | 変更してはいけない理由 |
| --- | --- | --- |
| 店舗検索は `start=1`・`count=100` の1回のみ | `searchShops_`（GAS）、`fetchNearby`（画面） | 日次予算（100回）の前提。2ページ目を取得すると外部APIの呼出回数が増える |
| 100件の上限到達は正常（`complete=true`・`limitReached=true`） | `searchShops_`、`fetchNearby`、`renderResultsState` | 部分取得（`ERR_PARTIAL`）と区別する仕様（付録A） |
| 日次予算は外部APIの実呼出数で数える（キャッシュは数えない。再試行・自動更新・お気に入りは数える。日付はJST） | `reserveExternalCall_` | 要件 SEC-05・MON-02 |
| 設備条件の「不明」は条件に合致させない | `classify`（search.js） | 誤った店舗を「あり」と表示しないため（SR-07） |
| 飲料プランの絞り込みは非アルコールの明示がある場合のみ | `classify` の `softDrinkPlan` | 安全上の調整（5章） |
| 店舗データは24時間で破棄し、端末に保存しない | `expireIfNeeded`（app.js）、`DATA_TTL_MS` | API規約（LEGAL-05） |
| 外部データは `textContent` で表示し、`innerHTML` を使わない | `ui.js` の `el()` | XSS対策（SEC-03） |
| 外部リンク・画像は許可ドメインかつ HTTPS のみ | `safeUrl`（app.js）、`hotpepperUrl_`・`photoList_`（GAS） | 不正なURLへの遷移防止 |
| 保存キー `gourmet-map:v1` は `js/config.js` と `js/boot.js` の2か所に記載 | — | boot.js は config.js より先に読み込むため。テストで一致を確認 |
| 保存データの形式を変える場合は `SCHEMA_VERSION` を上げ、移行処理を追加 | `storage.js` の `MIGRATIONS` | 既存利用者のデータを壊さないため（DATA-05） |

## 4. 開発・修正の手順

### 4.1 準備（初回のみ）

1. Git と Node.js 22 以上をインストールする（npm は使わない）。
2. リポジトリを取得する。
3. CSSを変更する場合のみ、README「3.1」の手順で Tailwind スタンドアロンCLI v3.4.17 を `tools/` に置く。

### 4.2 修正の流れ

1. `main` から作業用ブランチを作る。
2. 修正する（命名・コメントは既存コードに合わせる。外部データは必ず `el()` の `text` で表示する）。
3. `index.html`・`js/`・`tailwind/input.css` の `tw-` クラスを変えた場合は `css/app.css` を再生成する。
4. テストを実行する：`node --test "test/*.test.js"`（GAS・外部APIは模擬のため、実環境には影響しない）。
5. 構文チェック（CI と同じ）：

   ```bash
   for file in js/*.js test/*.js; do node --check "$file"; done
   cat gas/Code.gs gas/Operations.gs > /tmp/gas-check.js && node --check /tmp/gas-check.js
   ```

6. ブラウザで確認する（6章「リリース前の確認」）。
7. プルリクエストを作成し、CI（テスト・CSS・Gitleaks）が成功したことを確認してから `main` に取り込む。

### 4.3 機能を追加するとき

- 新しい公開操作（GAS）：`ALLOWED_ACTIONS` と `handleRequest_` の `switch` に追加し、入力検証・日次予算（外部APIを呼ぶ場合は `fetchJson_` を使う）を必ず通す。管理操作は公開しない。テストを `test/gas.test.js` に追加する。
- 店舗の返却項目：GAS の `mapShop_` に追加し `SHOP_SCHEMA` を1つ上げる（古いキャッシュを使わないため）。画面は `openShop` に追加する。
- エラーコード：`ERR_` で始まる英大文字に統一し、`js/app.js` の `ERROR_MESSAGES` に利用者向けの文言を追加する。
- 保存項目：`storage.js` の `defaultData`・`validateData`（許可リスト）に追加する。

### 4.4 デバッグ方法

| 場面 | 方法 |
| --- | --- |
| 画面のエラー | 画面に表示される「エラーコード」「識別番号」を確認。ブラウザの開発者ツールのコンソール（想定外のエラーのみ出力）・ネットワークタブ |
| GAS のエラー | Apps Script の実行ログで識別番号（requestId）を検索。実行時間・エラー分類を確認 |
| 停止の原因 | Apps Script エディタで `diagnose` を実行し、実行ログを見る |
| ローカルでの GAS の動作 | `test/helpers.js` の模擬環境でテストを書いて再現する |

## 5. GAS・GitHub Pages の反映（デプロイ）

### 5.1 GAS

1. Apps Script エディタで `Code.gs`・`Operations.gs`・`appsscript.json`（エディタの設定で「appsscript.json をエディタで表示」を有効にする）をリポジトリの内容で置き換え、保存する。
2. 本番へ反映する前に、開発用の GAS（別プロジェクト・別シート・別キー）で動作を確認する（SEC-01）。
3. 「デプロイ → デプロイを管理 → 編集（鉛筆）→ バージョン：新バージョン → デプロイ」。URL は変わらない。
4. 反映後の確認（スモークテスト）：
   - ブラウザで GAS の URL（`/exec`）を開き、`"ok":true` の JSON が表示されること（ログイン画面にならないこと）
   - アプリで店舗検索ができること
   - エディタで `diagnose` を実行し、【判定】が「稼働中（online）」であること

> 「新しいデプロイ」を作ると URL が変わります。その場合は `js/config.js` の `GAS_URL` と Script Properties の `WEB_APP_URL` を更新し、GitHub Pages も更新してください。
> 公開設定（実行ユーザー：自分／アクセス：全員）・OAuth スコープは要件で決まっています。変更する場合は影響を確認してください。

### 5.2 GitHub Pages

- `main` ブランチに取り込むと GitHub Pages に反映される（公開元のブランチ・フォルダは GitHub の Settings → Pages で確認。**要確認**）。
- ビルド工程はない。`.nojekyll` は Jekyll の処理を無効にするためのファイルなので削除しない。
- 反映後、ブラウザのキャッシュで古いファイルが表示される場合は再読み込み（Ctrl+F5 等）で確認する。

### 5.3 ロールバック（元に戻す）

| 対象 | 方法 |
| --- | --- |
| GAS | 「デプロイを管理 → 編集 → バージョン」で以前のバージョンを選んでデプロイ（URL は変わらない） |
| GitHub Pages | 問題のコミットを `git revert` して `main` に反映（履歴の書き換え・強制プッシュはしない） |
| 緊急停止 | Script Properties の `SERVICE_STOPPED` を `true`（全機能を停止。最大60秒で反映）。またはシート「09_機能管理」で機能別に `FALSE` |

## 6. リリース前の確認

自動テスト・CI に加えて、画面は以下を確認する（画面は自動テストの対象外）。

| 観点 | 確認内容 |
| --- | --- |
| 基本操作 | 規約同意 → 地点登録（住所・駅名・現在地・地図・緯度経度）→ 店舗一覧 → 絞り込み → 詳細 → 共有 → 地図 |
| 表示件数 | 「取得：100件（API総件数○件・上限100件に到達）」「該当○件中○件表示」が正しいこと |
| 異常時 | オフライン、GAS 停止（`SERVICE_STOPPED`）、日次上限到達で案内が表示されること |
| 表示設定 | ライト・ダーク・高コントラスト・文字サイズ特大、幅320pxで横スクロールが出ないこと |
| キーボード | Tab で全操作ができ、モーダルを閉じると元の位置に戻ること |
| ブラウザ | 正式対象（Windows：Chrome・Edge／macOS：Safari・Chrome・Edge／iOS・Android は実機） |

アクセシビリティの自動検査（axe-core）は、ローカルで `index.html` に axe-core を読み込んで実行できる（本番ファイルには含めない）。

## 7. 管理用スプレッドシート

`setupOperations` は「05_API利用管理」を作成または更新します。A列から集計日、API名、呼出数、成功数、失敗数、制限到達、日次上限、最終通信日時、状態の順です。集計の書き込みはJSTの日付とAPI名をキーに行います。既存の行と他のシートは保持します。

既存の「03_お知らせ」「04_メンテナンス」「09_機能管理」がある場合、GAS は公開案内と稼働・機能フラグを読み取ります。新規環境では Script Properties で設定できます。店舗情報、利用者の地点や検索語はシートに記録しません。

### 7.1 GASが自動で管理する値

- `USAGE_*` と `GEO_USAGE_*` はそれぞれホットペッパーグルメ、Geoapify の当日呼出数・集計値・直近の通信情報です。日付切替時は直前の集計を `*_PREV` に退避します。
- 店舗検索キャッシュは30分（既定）。座標はハッシュ化したキーを使用します。状態、機能フラグ、メンテナンスは60秒キャッシュします。

## 8. 日常運用・定期作業

`recordApiUsage` が15分ごとに「05_API利用管理」を更新します。`diagnose` で必須設定、停止理由、日次呼出数、登録済みトリガーを確認できます。旧トリガーからの移行は `setupTriggers` を実行します。

### 8.1 API利用制限の管理

- ホットペッパーグルメの日次上限は `DAILY_API_LIMIT`、Geoapify は `DAILY_GEOCODE_LIMIT` で設定します。既定は各100回、日付はJSTです。
- キャッシュ応答は上限に含めません。全体の受付数は `RATE_LIMIT_PER_MINUTE`（既定120回／分）、同時処理数は `MAX_CONCURRENT`（既定10）です。

### 8.2 外部ライブラリの更新

1. 新しい版のURLを `index.html` に設定する（版番号を必ず固定する）。
2. SRI（`integrity`）を再計算する：`curl -sSL <URL> | openssl dgst -sha384 -binary | openssl base64 -A`（先頭に `sha384-` を付ける）。
3. 画面の表示・操作を6章の観点で確認する。アプリ内「外部サービス・ライセンス」の版番号・README の版番号も更新する。

### 8.3 APIキーの更新

1. 提供元（リクルートWEBサービス・Geoapify）の管理画面で新しいキーを発行する。
2. Script Properties の `HOTPEPPER_API_KEY`・`GEOAPIFY_API_KEY` を書き換える（コード・GitHub には書かない）。
3. アプリで検索・住所検索ができることを確認し、古いキーを無効化する。
漏洩の疑いがある場合は [SECURITY.md](../SECURITY.md) の手順に従います。

## 9. 障害対応

| 症状 | 確認すること | 対処 |
| --- | --- | --- |
| 画面に `ERR_NETWORK` | GAS の URL をブラウザで開き JSON が出るか。デプロイの「アクセスできるユーザー」が「全員」か | 公開範囲を「全員」に戻す。`GAS_URL` が正しいデプロイを指しているか確認 |
| 画面に `ERR_MAINTENANCE`・ステータスがメンテナンス | `diagnose` の【判定】 | 表示された原因（`SERVICE_STOPPED`・`API_ENABLED`・09_機能管理・04_メンテナンス）を解消 |
| 画面に `ERR_RATE_LIMIT` | 05_API利用管理・`diagnose` の本日の呼出数 | 翌日（JST）に自動解除。急増している場合は不正利用を疑い `SERVICE_STOPPED` を検討 |
| 画面に `ERR_CONFIG` | Script Properties の APIキー・`SPREADSHEET_ID` | キーの期限切れ・入力ミスを修正 |
| 画面に `ERR_TEMPORARY` が続く | 提供元の障害情報。05_API利用管理と実行ログ | 提供元の復旧待ち（5回連続失敗で5分間呼出を止める仕組みあり） |
| 地図が出ない | OpenStreetMap・CDN の障害、ブラウザの拡張機能 | 一覧表示で全機能を利用できる（MAP-01）。案内のみ |

対応の流れ：影響確認 → 必要なら停止・お知らせ → `diagnose` で原因確認 → 修正・復旧確認 → 10_障害管理・11_リリース履歴に記録。

## 10. バックアップ・復旧

| 対象 | バックアップ | 復旧方法 |
| --- | --- | --- |
| ソースコード（画面・GAS） | GitHub（このリポジトリ） | 該当コミットから GAS に貼り付けて再デプロイ／`git revert` |
| 管理用スプレッドシート | Google スプレッドシートの変更履歴 | 変更履歴から必要な集計行を戻し、`diagnose` で接続を確認 |
| Script Properties | **自動バックアップなし**。キー名は README に記載 | 提供元の管理画面でキーを再発行し、README の表に沿って再設定 |
| 利用者の端末データ | 利用者自身が「設定 → データ管理」でJSONバックアップ | 利用者が同画面から復元 |


## 11. アカウント・権限の引き継ぎ

公開 GAS は「実行ユーザー：自分（デプロイしたユーザー）」で動きます。**デプロイしたアカウントが削除・停止されると、アプリ全体が止まります。** 担当者が変わる場合は、次の順で移管してください。

1. 管理用スプレッドシートのオーナー（または編集権限）を後任者へ移す。
2. Apps Script プロジェクトのオーナーを後任者へ移す（または後任者のアカウントでプロジェクトを複製）。
3. 後任者のアカウントで `setupTriggers` を実行し、トリガーを作り直す（トリガーは作成したユーザーの権限で動くため）。前任者のトリガーは削除する。
4. 後任者のアカウントでデプロイし直す。新しいデプロイの場合は URL が変わるため、`js/config.js` の `GAS_URL`・Script Properties の `WEB_APP_URL` を更新する。
5. ホットペッパー・Geoapify の APIキーを後任者のアカウントで発行し直し、Script Properties を更新する（前任者のキーは無効化）。
6. `ADMIN_EMAIL` を後任者（またはチームのアドレス）に変更する。
7. GitHub リポジトリの管理者権限を後任者に付与する。

| 管理対象 | 確認する権限 |
| --- | --- |
| GitHub リポジトリ | Admin（Pages・Actions・Secrets・脆弱性報告の設定） |
| Apps Script プロジェクト | オーナー（デプロイ・トリガー・Script Properties） |
| 管理用スプレッドシート | オーナー（共有設定は管理者のみ） |
| リクルートWEBサービス・Geoapify | APIキーを発行したアカウント |
| 通知先メール | `ADMIN_EMAIL` の受信者 |

## 12. 既知の制約・技術的負債・改善候補

| 区分 | 内容 | 推奨する対応 |
| --- | --- | --- |
| 制約 | 公開 GAS は匿名で呼べるため、第三者が日次予算を使い切ると当日の検索が止まる（利用者ごとの制限は GAS では不可） | 監視で急増を検知し停止。根本対策は認証の導入（要件外） |
| 制約 | 検索対象は近い100件のみ（全店舗を網羅しない） | 仕様（P-02） |
| 制約 | GitHub Pages では HTTP ヘッダーを設定できない（CSP は meta、`frame-ancestors` 不可） | SECURITY.md 参照 |
| 技術的負債 | `js/app.js` が約4,000行の1ファイル | 画面単位（地点・検索結果・設定など）への分割を検討。分割時は index.html の読み込み順に注意 |
| 技術的負債 | 画面（app.js・map.js・ui.js）の自動テストがない | npm を使わない方針のため、ブラウザ簡易テストの拡充か、CI 外での E2E 手順書化を検討 |
| 改善候補 | 店舗画像なし時の画像（約250KB）・ホーム画像（約170KB）の容量 | 表示サイズに合わせて縮小・WebP 化（画質の確認が必要） |
| 改善候補 | 地図のクラスタマーカーが重なるとタップ領域が24px未満になる場合がある（axe-core の target-size） | 一覧で同等の操作が可能。クラスタ半径・マーカーサイズの調整を検討 |
| 改善候補 | Leaflet 1.9.4 の既知の脆弱性（CVE-2025-69993。本アプリの使い方では該当経路なし） | 修正版の公開を確認したら更新 |
| 未確認 | 実環境の GAS 公開設定・シートの共有設定・GitHub Pages の公開元・Safari/iOS/Android 実機での動作・Lighthouse・負荷試験 | 公開前に確認し、本書に結果を追記 |

## 13. 引き継ぎチェックリスト

- [ ] README.md・本書・SECURITY.md・要件定義書を読んだ
- [ ] リポジトリを取得し、`node --test "test/*.test.js"` がすべて成功した
- [ ] ローカルで画面を起動し、6章の基本操作を確認した
- [ ] Apps Script プロジェクト・管理用スプレッドシートのオーナー権限を受け取った
- [ ] 後任者のアカウントでトリガーを作り直し、`diagnose` で `recordApiUsage` を確認した
- [ ] 後任者のアカウントでデプロイし、`GAS_URL` で匿名のステータス応答を確認した
- [ ] APIキーを後任者のアカウントで再発行し、前任者のキーを無効化した
- [ ] GitHub リポジトリの Admin 権限を受け取り、Pages・Actions の設定を確認した
- [ ] スプレッドシートが一般公開されていないことを確認した
- [ ] 開発用の GAS・シート・キーを用意した（本番と分離）
- [ ] バックアップからの復元を開発用環境で試した
