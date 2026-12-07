# グルメマップ | Gourmet Map

![バージョン](https://img.shields.io/badge/Version-1.0.1-blue)
![HTML](https://img.shields.io/badge/HTML5-E34F26?logo=html5&logoColor=white)
![CSS](https://img.shields.io/badge/CSS3-1572B6?logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black)
![GAS](https://img.shields.io/badge/Google_Apps_Script-4285F4?logo=googleappsscript&logoColor=white)
![Google Sheets](https://img.shields.io/badge/Google_Sheets-34A853?logo=googlesheets&logoColor=white)
![GitHub Pages](https://img.shields.io/badge/GitHub_Pages-222222?logo=githubpages&logoColor=white)

<!-- メインビジュアル -->

<p align="center">
  <img src="docs/screenshot/main_visual.png" alt="グルメマップのメインビジュアル" width="100%">
</p>

## 01. システム概要

Google Apps Script（GAS）・Googleスプレッドシート・
GitHub Pagesを使用して個人開発した飲食店検索Webアプリです。

ホットペッパーグルメAPIを活用し、登録した地点から
半径3km以内の飲食店を近い順に最大100件取得します。

店舗情報の確認、検索条件の絞り込み、地点管理、
店舗共有などをログイン不要で利用できます。

| 項目       | 内容                           |
| ---------- | ------------------------------ |
| バージョン | v1.0.1                         |
| 開発形態   | 個人開発                       |
| 開発開始日 | 2026年11月25日                 |
| 開発目的   | 就職活動用ポートフォリオ       |
| 対象利用者 | 周辺の飲食店を探している利用者 |
| 検索範囲   | 登録地点から半径3km以内        |
| 最大取得数 | 100件                          |
| 公開環境   | GitHub Pages                   |

**公開URL**

[グルメマップWebアプリを利用する](https://rion-tlulu.github.io/gourmet-map/)

※非商用の個人開発によるポートフォリオ用Webアプリです。

## 02. 開発背景・目的

職場や自宅、よく利用する駅の周辺で、
希望する条件に合った飲食店を手軽に探せる
Webアプリを制作したいと考え、開発しました。

外部API連携や距離計算、検索処理の技術習得に加え、
UI・UX・UD・アクセシビリティを意識した画面設計と、
安全性・保守性に配慮したシステム開発を目的としています。

## 03. 画面イメージ

### 店舗検索・一覧画面

<p align="center">
  <img src="docs/screenshot/restaurant_search_list.png" alt="店舗検索・一覧画面" width="100%">
</p>

登録地点周辺の飲食店を一覧と地図で確認できます。

### 店舗詳細画面

<p align="center">
  <img src="docs/screenshot/restaurant_details.png" alt="店舗詳細画面" width="100%">
</p>

営業時間・定休日・予算・設備などの店舗情報を確認できます。

### 検索条件・絞り込み画面

<p align="center">
  <img src="docs/screenshot/search_criteria_filters.png" alt="検索条件・絞り込み画面" width="100%">
</p>

距離・ジャンル・設備などの条件を指定できます。

<details>
<summary>その他の画面イメージを見る</summary>

### 初回利用案内・規約画面

<p align="center">
  <img src="docs/screenshot/getting_started_terms_of_use.png" alt="初回利用案内・規約画面" width="100%">
</p>

### 店舗地図画面

<p align="center">
  <img src="docs/screenshot/restaurant_map.png" alt="店舗地図画面" width="100%">
</p>

### 地点管理画面

<p align="center">
  <img src="docs/screenshot/location_management.png" alt="地点管理画面" width="100%">
</p>

### 地点登録・編集画面

<p align="center">
  <img src="docs/screenshot/location_add_edit.png" alt="地点登録・編集画面" width="100%">
</p>

### 検索プリセット画面

<p align="center">
  <img src="docs/screenshot/search_presets.png" alt="検索プリセット画面" width="100%">
</p>

### お気に入り・店舗共有画面

<p align="center">
  <img src="docs/screenshot/restaurant_favorites.png" alt="お気に入り・店舗共有画面のデザイン案" width="100%">
</p>

※お気に入り機能は外部サービスの利用条件確認まで無効としています。

### 設定・ヘルプ画面

<p align="center">
  <img src="docs/screenshot/settings_help.png" alt="設定・ヘルプ画面" width="100%">
</p>

</details>

PC・タブレット・スマートフォンに対応した
レスポンシブデザインを採用しています。

※掲載画像は架空の店舗を使用した開発時の画面デザインイメージです。
実際の画面や提供機能とは一部異なる場合があります。

## 04. 主な機能

| 機能           | 内容                                        |
| -------------- | ------------------------------------------- |
| 店舗検索       | 半径3km以内の店舗を近い順に最大100件取得    |
| 店舗詳細       | 営業時間・予算・設備など25項目の店舗情報    |
| 絞り込み       | 店名・距離・ジャンル・設備条件              |
| 並び替え       | 距離順・店名順                              |
| 地図表示       | 店舗位置・検索範囲の可視化                  |
| 地点管理       | 地点の登録・編集・削除・切替                |
| 地点登録       | 住所・駅名・GPS・緯度経度・地図の5方式      |
| 店舗共有       | 店舗URLのコピー・端末による共有             |
| 検索プリセット | 検索条件の保存・編集・適用                  |
| 自動更新       | 設定した間隔での店舗情報更新                |
| 表示設定       | 外観・文字サイズ・コントラスト              |
| データ管理     | JSONバックアップ・復元・初期化              |
| ヘルプ         | FAQ・利用規約・お知らせ・システムステータス |

## 05. 使用技術

| 分類              | 使用技術                               |
| ----------------- | -------------------------------------- |
| バックエンド      | Google Apps Script（GAS）              |
| フロントエンド    | HTML / CSS / JavaScript                |
| API利用管理       | Googleスプレッドシート                 |
| CSSフレームワーク | Tailwind CSS 3.4.17 / Bootstrap        |
| 店舗情報取得      | ホットペッパーグルメAPI                |
| 位置情報取得      | Geoapify Geocoding API                 |
| 地図表示          | Leaflet / OpenStreetMap                |
| 外部地図リンク    | Google Maps URLs                       |
| データ保存        | LocalStorage / JSON                    |
| アイコン          | Font Awesome Free                      |
| フォント          | Google Fonts                           |
| ホスティング      | GitHub Pages                           |
| 品質管理          | GitHub Actions / Dependabot / Gitleaks |
| バージョン管理    | Git / GitHub                           |

### システム構成

```mermaid
flowchart TD
    A["利用者"] --> B["GitHub Pages<br/>HTML / CSS / JavaScript"]
    B <-->|JSON| C["Google Apps Script"]
    C <-->|店舗情報取得| D["ホットペッパーグルメAPI"]
    C <-->|位置情報取得| E["Geoapify Geocoding API"]
    C -->|15分ごとのAPI利用集計| F["Googleスプレッドシート"]
    B <-->|端末内データ保存| G["LocalStorage"]
```

## 06. 開発で工夫した点

### UI・UX・UD・アクセシビリティ

- アイコンとテキストを組み合わせた画面設計
- 店舗一覧と地図を組み合わせた情報表示
- 色だけに依存しない情報伝達
- 画面幅に応じたレイアウト・ナビゲーションの切替
- ダークモード・ハイコントラストへの対応
- 文字サイズ変更・アニメーション抑制への対応
- キーボード操作・フォーカス管理への配慮
- WCAG 2.2 AAを目標とした画面設計

### API連携・データ処理

- GASを経由した外部API連携
- ハーバーサイン公式による直線距離の計算
- 直線距離に基づく概算徒歩時間の算出
- 取得済みデータを利用した検索・絞り込み
- ジャンルのOR条件・詳細条件のAND条件処理
- キャッシュによる不要なAPI通信の削減
- 画像の遅延読み込み・20件ずつの段階表示
- 画面非表示中の自動更新停止

### セキュリティ・保守性

- Script PropertiesによるAPIキーの非公開管理
- サーバー側での入力値検証
- APIごとの日次利用上限・同時処理数の制限
- GASの公開処理と管理専用処理の分離
- 15分間隔でのAPI利用状況の自動集計
- XSS対策・CSP・SRI・安全な外部リンク処理
- LocalStorageによる利用者設定の端末内保存
- スプレッドシートへの個人情報・店舗情報の保存禁止
- Gitleaksによる機密情報検査
- Dependabotによる依存関係の管理

## 07. テスト・品質管理

| 検証項目                 | 結果                              | 検証日     |
| ------------------------ | --------------------------------- | ---------- |
| 自動テスト               | 57件すべて成功（旧版）            | 2026/11/26 |
| アクセシビリティ自動検査 | 32画面・状態で検出違反0件（旧版） | 2026/11/26 |
| ブラウザ簡易テスト       | 28件すべて成功                    | 2026/12/01 |
| 実データでの画面検証     | Microsoft Edge                    | 2026/12/01 |
| 店舗一覧の表示検証       | 390・768・960・1440px             | 2026/12/01 |
| 横はみ出し・JSエラー     | 上記画面幅で検出0件               | 2026/12/01 |
| CSS再生成・Manifest検証  | 実施済み                          | 2026/12/01 |

v1.0.1改修後のNode.js自動テストおよびCIの再実行、
Safari・スマートフォン実機・スクリーンリーダーによる検証、
WCAG 2.2 AAへの適合確認は今後の課題です。

## 08. セットアップ

### 必要環境

- Googleアカウント
- Google Apps Script
- Googleスプレッドシート
- ホットペッパーグルメAPIキー
- Geoapify APIキー
- Git
- Webブラウザ
- Node.js 22以上（自動テスト時）
- Tailwind CSSスタンドアロンCLI v3.4.17（CSS再生成時）

### リポジトリの取得

```bash
cd ~/Desktop
git clone https://github.com/Rion-Tlulu/gourmet-map.git
cd gourmet-map
```

### Google Apps Scriptの設定

GASプロジェクトを作成し、`Code.gs` と `Operations.gs` を配置します。

Script Propertiesに必要な設定値を登録します。

| 設定項目            | 内容・設定値                |
| ------------------- | --------------------------- |
| HOTPEPPER_API_KEY   | ホットペッパーグルメAPIキー |
| GEOAPIFY_API_KEY    | Geoapify APIキー            |
| SPREADSHEET_ID      | 管理用スプレッドシートID    |
| DAILY_API_LIMIT     | 100（既定値）               |
| DAILY_GEOCODE_LIMIT | 100（既定値）               |
| API_ENABLED         | true                        |
| SERVICE_STOPPED     | false                       |
| FAVORITES_ENABLED   | false                       |
| CACHE_ENABLED       | true                        |
| CACHE_SECONDS       | 1800                        |

### Googleスプレッドシートの設定

1. GASエディタで `setupOperations` を実行
2. API利用管理用スプレッドシートを準備
3. `setupTriggers` を実行
4. `diagnose` で設定状況を確認

管理用スプレッドシートには、
APIごとの日次利用集計のみを記録します。

### Google Apps Scriptのデプロイ

GASをWebアプリとしてデプロイします。

| 項目                   | 設定 |
| ---------------------- | ---- |
| 実行ユーザー           | 自分 |
| アクセスできるユーザー | 全員 |

発行されたWebアプリURLをフロントエンドに設定します。

### GitHub Pagesの設定

1. GitHubのリポジトリ設定を開く
2. Settings → Pagesを選択
3. 公開対象のブランチ・ディレクトリを指定
4. 公開URLにアクセス

※APIキーや管理用スプレッドシートなどの機密情報は公開しないでください。

## 09. 注意事項

- 本アプリは非商用の個人開発によるポートフォリオです。
- 外部サービスの公式・提携アプリではありません。
- 検索対象は取得済みの最大100件です。
- 徒歩時間は直線距離に基づく概算です。
- 店舗情報は最新の営業状況を保証するものではありません。
- APIの日次100回制限は本アプリ独自の設定です。
- API利用制限やメンテナンスにより利用できない場合があります。
- お気に入り機能は外部サービスの利用条件確認まで無効としています。

## 10. クレジット

本アプリでは、以下の外部サービスを利用しています。

- [Powered by ホットペッパーグルメ Webサービス](https://webservice.recruit.co.jp/)
- [Geoapify](https://www.geoapify.com/)
- [Leaflet](https://leafletjs.com/)
- [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)

画像提供：ホットペッパー グルメ（実際のAPI提供画像）

## [Contributors](https://github.com/Rion-Tlulu/gourmet-map/graphs/contributors)

<a href="https://github.com/Rion-Tlulu">
  <img src="https://github.com/Rion-Tlulu.png?size=64" width="48" style="border-radius:50%;" alt="Rion-Tlulu">
</a>

[**Rion-Tlulu**](https://github.com/Rion-Tlulu)
