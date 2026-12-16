# グルメマップ | Gourmet Map

![バージョン](https://img.shields.io/badge/バージョン-1.0.1-blue)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3.4.17-06B6D4?logo=tailwindcss&logoColor=white)
![Google Apps Script](https://img.shields.io/badge/Google_Apps_Script-4285F4?logo=googleappsscript&logoColor=white)
![GitHub Pages](https://img.shields.io/badge/GitHub_Pages-222222?logo=githubpages&logoColor=white)
[![CI](https://github.com/Rion-Tlulu/gourmet-map/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Rion-Tlulu/gourmet-map/actions/workflows/ci.yml)

<p align="center">
  <img src="assets/images/main-visual.png" alt="グルメマップ Ver.1.0.1「今日のごはん、どこにする？」おにぎりのロゴと飲食店が並ぶ街並み" width="100%">
</p>

<p align="center">
  <a href="https://rion-tlulu.github.io/gourmet-map/"><strong>グルメマップを開く</strong></a>　｜
  <a href="https://rion-tlulu.github.io/gourmet-map/#demo"><strong>架空の24店舗でデモを試す</strong></a>
</p>

## 01. システム概要

グルメマップは、駅や自宅、現在地などを起点に、近くの飲食店を探せるWebアプリです。ログインせずに、徒歩時間や予算、個室の有無などで候補を絞り、気になるお店を最大3店まで並べて比較できます。

| 項目 | 内容 |
| --- | --- |
| バージョン | v1.0.1 |
| 開発形態 | 個人開発 |
| 開発開始日 | 2026年11月25日 |
| 開発目的 | 就職活動用ポートフォリオ |
| 対象利用者 | 職場や自宅、外出先の近くで飲食店を探す方 |
| 検索範囲・取得件数 | 指定地点から半径3km以内、近い順に最大100件 |
| 公開環境 | GitHub Pages / Google Apps Script（GAS） |

> **初めての方へ**　[デモ画面](https://rion-tlulu.github.io/gourmet-map/#demo)で「デモを始める」を選ぶと、地点の登録や位置情報の許可なしで操作を試せます。デモ中の変更は「通常に戻る」で破棄されます。

## 02. 開発背景・目的

職場での昼食には「歩いて行けて、ランチがあるお店」、友人との夕食には「駅に近く、予算内で個室が使えるお店」など、同じ地域でも目的によって探す条件は変わります。

よく使う地点ごとに検索条件を保存し、次回もすぐに候補を見比べられるようにしました。外出先では、地図を動かしてその周辺を一時的に検索できます。

開発では、外部APIから取得した店舗情報と地図を連動させること、条件を変えるたびに通信せずに検索結果を更新すること、PCとスマートフォンのどちらでも目的の操作にたどり着けることを重視しました。

## 03. 画面イメージ

### PC ─ 店舗一覧と地図

<p align="center">
  <img src="docs/demo.png" alt="みどり駅周辺の店舗一覧と地図。店舗カードの番号が地図上のピンに対応しています" width="100%">
</p>

店舗カードと地図のピンに同じ番号を表示します。写真や予算を見ながら、駅からの距離やお店の位置を確認できます。

### スマートフォン ─ 店舗一覧・店舗詳細・地点管理

<p align="center">
  <a href="docs/demo-mobile.png"><img src="docs/demo-mobile.png" alt="店舗一覧。ジャンルのアイコンと絞り込み、比較、おまかせ、集計のボタン" width="31%"></a>
  <a href="docs/demo-shop-mobile.png"><img src="docs/demo-shop-mobile.png" alt="店舗詳細。洋食こはるの営業時間、定休日、最寄り駅、住所" width="31%"></a>
  <a href="docs/demo-locations-mobile.png"><img src="docs/demo-locations-mobile.png" alt="地点管理。使用中のみどり駅を残したまま、みどり公園を選んで地図を確認する画面" width="31%"></a>
</p>

店舗詳細では、店名の下から「基本情報」「設備」「サービス」「地図」「共有」を切り替えられます。地点管理では、検索に使用中の地点に「使用中」と表示します。別の地点を選んで地図を確認し、「周辺のお店を探す」で検索の起点を切り替えます。

※ 画像はすべてデモモードの表示例です。店舗・地名・地図は架空です。スマートフォンの画像は選択すると拡大できます。

## 04. 主な機能

| 目的 | 機能 | できること |
| --- | --- | --- |
| 探す | 地点の指定 | 住所・駅名・現在地・地図・緯度経度の5通りから選択 |
| 探す | 絞り込み・並び替え | 店名・読み仮名、距離または概算徒歩時間、ジャンル、ディナー予算、設備・サービスで絞り込み、距離順や店名順で表示 |
| 探す | 地図検索 | 検索範囲と店舗の位置を確認し、地図の中心から一時検索 |
| 選ぶ | 店舗比較 | 2〜3店の徒歩時間、予算、営業時間、定休日、設備などを一覧で比較 |
| 選ぶ | おまかせ | 条件に合うお店から1店を抽選。候補が複数ある場合、再抽選では直前のお店を除外 |
| 選ぶ | 集計 | ジャンル・ディナー予算・徒歩時間帯・設備とサービスの4項目を棒グラフと数値表で確認 |
| 訪れる | 店舗詳細・経路・共有 | 出発地点と店舗を地図で確認し、Google マップで徒歩経路を表示。店舗リンクのコピーや端末の共有機能にも対応 |
| 管理する | 地点・検索条件 | 登録地点の追加・編集・削除、地点別の検索条件やプリセットの保存・適用 |
| 管理する | 設定・データ管理 | 自動更新、外観、文字サイズ、JSON形式のバックアップ・復元・初期化 |
| 困ったとき | サポート | 使い方ガイド、よくある質問、お知らせ、サービスの状態を確認 |

### デモで2店を比較する

1. [デモ画面](https://rion-tlulu.github.io/gourmet-map/#demo)で「デモを始める」を選びます。
2. 一覧の「洋食こはる」と「喫茶つむぎ」で「比較する」にチェックを入れます。
3. 「比較 2」→「選んだお店を比較」の順に進み、徒歩時間やディナー予算を見比べます。

デモでは現在地の取得、実店舗の検索、外部地図への移動、店舗共有、店舗情報の自動更新を停止しています。初回読み込み後は、必要なファイルがブラウザに保存されていればオフラインでもデモを利用できます。

### 利用上の注意

- 本アプリは非商用の個人開発作品です。外部サービスとの公式な提携はありません。
- 検索対象は近い順に取得した最大100件です。範囲内の全店舗を網羅していないため、条件に合う店舗が見つからない場合は検索地点を変えてみてください。
- 営業時間や定休日は来店前に店舗へご確認ください。
- 各APIの日次上限はアプリ全体で共有する独自の設定です。上限到達時やメンテナンス中は利用できる機能が制限されます。
- お気に入り機能は外部サービスの利用条件を確認するまで無効にしています。

## 05. 使用技術

| 分類 | 使用技術 |
| --- | --- |
| フロントエンド | HTML / CSS / JavaScript（ES Modules） |
| CSSのビルド | Tailwind CSS 3.4.17 スタンドアロンCLI |
| バックエンド | Google Apps Script（V8） |
| 店舗検索・住所検索 | ホットペッパーグルメAPI / Geoapify Geocoding API |
| 地図・徒歩経路 | Leaflet 1.9.4 / Leaflet.markercluster 1.5.3 / OpenStreetMap / Google Maps URLs |
| 端末内の保存・復元 | localStorage / JSON |
| オフライン起動 | Web App Manifest / Service Worker / Cache Storage |
| 表示 | Lucideアイコン / CSS棒グラフ / システムフォント |
| API利用状況の集計 | Googleスプレッドシート / GASの時間主導型トリガー |
| 公開・バージョン管理 | Git / GitHub / GitHub Pages |
| 品質管理 | GitHub Actions / Gitleaks / Dependabot |

### システム構成

```mermaid
flowchart TD
    Pages["GitHub Pages"] -->|HTML・CSS・JavaScript| App["ブラウザ"]
    App <-->|地点・検索条件・設定| Local["localStorage"]
    App <-->|検索リクエスト・JSON応答| GAS["Google Apps Script"]
    GAS <-->|店舗検索| Shops["ホットペッパーグルメAPI"]
    GAS <-->|住所・駅名検索| Geo["Geoapify"]
    GAS -->|15分ごとに利用件数を記録| Sheet["管理用スプレッドシート"]
    OSM["OpenStreetMap"] -->|地図タイル| App
    App -->|徒歩経路を開くとき| Maps["Google マップ"]
```

### データ提供・クレジット

- [Powered by ホットペッパーグルメ Webサービス](https://webservice.recruit.co.jp/)（通常検索の店舗画像提供元はホットペッパー グルメ）
- 住所・駅名検索　[Geoapify](https://www.geoapify.com/)
- 地図　[Leaflet](https://leafletjs.com/) / © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)
- アプリアイコン・メインビジュアル・SNS共有画像　提供されたv1.0.1のデザイン（B案）を使用
- デモの料理画像　提供されたv1.0.1の画面デザインを使用
- 同梱ライブラリ・アイコンのライセンス　[assets/vendor/](assets/vendor/)

## 06. 開発で工夫した点

### 画面の見やすさと操作性

- PCでは店舗一覧と地図を横に並べ、スマートフォンでは画面下のメニューから一覧と地図を切り替えられるようにしました。
- 店舗詳細から一覧へ戻ると、開く前のスクロール位置を復元します。候補を順番に確認するときも、続きを探しやすくなります。
- 地図上では「出発」「店舗」のラベル、設備・サービスではアイコンと掲載文を併用し、色の違いだけに頼らず情報を伝えます。
- 文字サイズは標準・大・特大の3段階です。ダークモード、ハイコントラスト、動きの抑制、キーボード操作にも対応しています。

### 距離計算と検索結果の扱い

- 2地点の緯度経度からハーバーサイン公式で直線距離を求め、毎分80mで換算します。徒歩時間は最短1分とし、1分未満の端数を切り上げます。たとえば直線距離240mなら徒歩約3分です。実際の道のりは、通常モードの店舗詳細からGoogle マップで確認できます。
- ジャンルと予算はそれぞれ選択肢のいずれかに一致する店舗を、設備・サービスは選んだ条件すべてに一致する店舗を表示します。たとえば「和食・洋食」と「個室・駐車場」を選ぶと、和食または洋食で、個室と駐車場の両方があるお店が残ります。
- 一覧は20件ずつ表示し、画像を遅延読み込みします。「集計」と「おまかせ」は取得済みの全店舗に絞り込みを適用します。デモの初期状態では、一覧の表示が20件でも対象は24件です。
- 検索結果を再利用し、取得済みの店舗に対する絞り込みや並び替えをブラウザ内で処理します。画面が非表示のときやオフラインの間は自動更新を停止します。

### 位置情報・データ管理・保守性

- 現在地は利用者が取得を選び、端末で許可したときに取得します。登録地点や検索条件は利用中のブラウザに保存し、一時検索の地点は再読み込みで破棄します。
- 店舗共有の対象は店名と店舗ページのリンクです。検索地点や現在地は含みません。Google マップで徒歩経路を開く際は、出発地点と店舗の座標を送信します。
- APIキーはGASのスクリプトプロパティで管理します。公開処理と管理用処理を分け、入力値の検証、APIごとの日次上限、同時実行数の制限を設けています。
- 管理用スプレッドシートにはAPIの利用件数などを記録します。住所、検索語、GPS座標、店舗情報は記録しません。
- 店舗名などの外部データはテキストとして描画し、外部リンクのドメインを確認します。配信ページにはCSPと、同梱ライブラリの整合性を確認するSRIを設定しています。

## 07. テスト・品質管理

### 開発環境での動作確認

2026年12月16日に、ローカル環境のChromeでデモデータと模擬データを使って確認した結果です。

| 検証項目 | 確認結果 |
| --- | --- |
| 店舗一覧・比較・集計 | 20件から24件への追加表示、3店の比較、再抽選、徒歩時間帯別の集計を確認 |
| 店舗詳細 | 5つのタブの切り替え、一覧のスクロール位置、店名検索の入力内容、抽選結果の復元を確認 |
| 地点管理 | 登録・編集・地図での位置変更・削除・キャンセル、一時検索からの復帰を確認 |
| レスポンシブ表示 | 店舗詳細・地点管理などの対象画面で、幅320〜1920pxの10段階と文字サイズ3段階を組み合わせ、ページ全体の横方向のはみ出しがないことを確認 |
| 店舗共有 | 共有する店名とURL、コピー成功時の表示、コピー失敗時のリンク選択を模擬環境で確認 |
| オフライン起動 | 初回読み込み後に通信を切り、再読み込みしてデモを開始できることを確認 |
| 構文・ビルド | JavaScriptとGASの構文検査に合格。再生成したCSSとリポジトリ内のCSSが一致 |

スマートフォンの表示はChromeの画面幅を変更して確認しました。実機での操作、端末の共有画面からの送信、実際の外部APIを使った一連の検索は、今回の検証範囲に含みません。アクセシビリティはWCAG 2.2 AAを目標としており、適合性の確認は今後の課題です。

### 継続的なチェック

[GitHub ActionsのCI](.github/workflows/ci.yml)では、`main` へのプッシュとプルリクエスト時に、JavaScript・GASの構文、CSSの再生成結果、Gitleaksによる機密情報の混入をチェックします。[Dependabot](.github/dependabot.yml) はGitHub Actionsの更新を毎週確認します。

## 08. セットアップ

### デモをローカルで起動する

Git、Python 3、Webブラウザを用意します。デモにはAPIキーやGASの設定は不要です。

```bash
git clone https://github.com/Rion-Tlulu/gourmet-map.git
cd gourmet-map
python -m http.server 8000 --bind 127.0.0.1
```

[http://127.0.0.1:8000/](http://127.0.0.1:8000/) を開き、「デモを試す」→「デモを始める」を選択します。終了時はターミナルで `Ctrl+C` を押します。

### 自分の環境で通常検索を使う

Googleアカウントと、ホットペッパーグルメ・GeoapifyのAPIキーが必要です。

1. Google Apps Scriptでプロジェクトを作成し、[Code.gs](gas/Code.gs)、[Operations.gs](gas/Operations.gs)、[appsscript.json](gas/appsscript.json)を反映します。
2. 「プロジェクトの設定」から、下表の必須項目をスクリプトプロパティに登録します。
3. GASエディタで `setupOperations` を実行し、必要な権限を承認します。管理用スプレッドシートを新規作成する場合、`SPREADSHEET_ID` は空のままで実行します。
4. `setupTriggers` を実行して15分ごとの集計を設定し、`diagnose` の実行ログで設定と接続を確認します。
5. ウェブアプリとしてデプロイします。実行ユーザーは「自分」、アクセスできるユーザーは「全員」に設定します。
6. 発行された `/exec` で終わるURLを [js/config.js](js/config.js) の `GAS_URL` に設定します。

| スクリプトプロパティ | 区分 | 用途・初期設定 |
| --- | --- | --- |
| `HOTPEPPER_API_KEY` | 必須 | ホットペッパーグルメAPIキー |
| `GEOAPIFY_API_KEY` | 必須 | Geoapify APIキー |
| `SPREADSHEET_ID` | 自動設定 | 管理用スプレッドシートのID |
| `DAILY_API_LIMIT` / `DAILY_GEOCODE_LIMIT` | 任意 | 店舗検索・住所検索の日次上限。既定は各100回 |
| `CACHE_ENABLED` / `CACHE_SECONDS` | 任意 | 店舗検索のキャッシュ。既定は有効、1,800秒 |
| `SERVICE_STOPPED` / `API_ENABLED` | 任意 | 前者を `true` または後者を `false` にするとサービスを停止 |
| `FAVORITES_ENABLED` | 任意 | お気に入り機能。現行版では無効 |

> APIキーは公開されるJavaScriptやGitリポジトリに書き込まないでください。管理用スプレッドシートは非公開で運用します。

### CSSの再生成と公開

CSSを変更する場合は、[tailwind/input.css](tailwind/input.css) を編集し、Tailwind CSSスタンドアロンCLI v3.4.17で再生成します。

```bash
tailwindcss -c tailwind/tailwind.config.js -i tailwind/input.css -o css/app.css --minify
```

GitHub Pagesで公開する場合は、リポジトリの「Settings」→「Pages」で公開元に `main` ブランチの `/ (root)` を指定します。静的ファイルを変更したら [sw.js](sw.js) の `VERSION` を更新し、追加・削除したファイルを `FILES` に反映します。

GASと画面の両方を変更する場合は、先にGASを更新します。公開前の確認項目や更新・復旧の手順は[運用・保守・引き継ぎ資料](docs/HANDOVER.md)にまとめています。

## 09. 今後の開発予定

以下は今後の検証・改善候補です。

- iOS・Androidの実機で、地図の操作、店舗の共有、ホーム画面からの起動を確認する
- 地図上で複数の店舗が近接したときのマーカーの押しやすさを改善する
- 店舗画像がない場合の代替画像を軽量化し、読み込み時間への影響を測定する
- スクリーンリーダーやキーボードでの操作を検証し、読み上げ順とフォーカス移動を改善する

## 10. お問い合わせ

グルメマップに関するご質問・不具合報告・改善のご提案を受け付けるGoogleフォームは、現在準備中です。

不具合のご報告には、端末・ブラウザ、操作手順、実際の表示を添えてください。自宅の住所、現在地、APIキーなどの機密情報は入力しないでください。

**開発者**　[Rion-Tlulu](https://github.com/Rion-Tlulu)　｜　[Contributors](https://github.com/Rion-Tlulu/gourmet-map/graphs/contributors)
