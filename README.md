# グルメランチ | Gourmet Lunch

![バージョン](https://img.shields.io/badge/バージョン-1.0.0-blue)
![HTML](https://img.shields.io/badge/HTML5-E34F26?logo=html5&logoColor=white)
![CSS](https://img.shields.io/badge/CSS3-1572B6?logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black)
![GAS](https://img.shields.io/badge/Google_Apps_Script-4285F4?logo=googleappsscript&logoColor=white)
![Google Sheets](https://img.shields.io/badge/Google_Sheets-34A853?logo=googlesheets&logoColor=white)
![GitHub Pages](https://img.shields.io/badge/GitHub_Pages-222222?logo=githubpages&logoColor=white)
![自動テスト](https://img.shields.io/badge/自動テスト-57件すべて合格-success)

<!-- メインビジュアルを掲載 -->

<p align="center">
  <img src="docs/screenshot/main_visual.png" alt="メインビジュアル" width="100%">
</p>

## 01. システム概要

Google Apps Script（GAS）・Googleスプレッドシート・
GitHub Pagesを使用して個人開発した飲食店検索Webアプリです。

ホットペッパーグルメAPIを活用し、登録した地点から
半径3km以内の飲食店を検索できます。

店舗情報の確認から、検索条件の絞り込み、地点管理、
お気に入り登録までをログイン不要で利用できます。

| 項目       | 内容                     |
| ---------- | ------------------------ |
| バージョン | v1.0.0                   |
| 開発形態   | 個人開発                 |
| 開発開始日 | 2026年11月25日           |
| 開発目的   | 就職活動用ポートフォリオ |
| 対象利用者 | 飲食店を探している利用者 |
| 検索範囲   | 登録地点から半径3km以内  |
| 最大取得数 | 100件                    |
| 公開環境   | GitHub Pages             |

**公開URL**

<a href="https://rion-tlulu.github.io/gourmet-map/">グルメランチWebアプリを利用する（https://rion-tlulu.github.io/gourmet-map/）</a>

※非商用の個人開発によるポートフォリオ用Webアプリです。

## 02. 開発背景・目的

職場や自宅、よく利用する駅の周辺で、
希望する条件に合った飲食店を手軽に探せる
Webアプリを制作したいと考え、開発しました。

外部APIから取得した店舗情報を活用し、
距離やジャンル、設備などの条件から
飲食店を効率的に探せる仕組みを設計しました。

また、外部API連携やデータ処理の技術習得に加え、
UI・UX・UD・アクセシビリティを意識した
Webアプリ開発を目的としています。

## 03. 画面イメージ

### 店舗検索・一覧画面

<p align="center">
  <img src="docs/screenshot/shop_list.webp" alt="店舗検索・一覧画面" width="100%">
</p>

登録地点周辺の飲食店を一覧と地図で確認できます。

### 店舗詳細画面

<p align="center">
  <img src="docs/screenshot/shop_detail.webp" alt="店舗詳細画面" width="100%">
</p>

営業時間・定休日・予算・設備などの店舗情報を確認できます。

### 検索条件・絞り込み画面

<p align="center">
  <img src="docs/screenshot/search_filter.webp" alt="検索条件・絞り込み画面" width="100%">
</p>

距離・ジャンル・設備などの条件を指定して検索できます。

<details>
<summary>その他の画面イメージを見る</summary>

### 地点管理画面

<p align="center">
  <img src="docs/screenshot/location_management.webp" alt="地点管理画面" width="100%">
</p>

### 地点登録・編集画面

<p align="center">
  <img src="docs/screenshot/location_edit.webp" alt="地点登録・編集画面" width="100%">
</p>

### 検索プリセット画面

<p align="center">
  <img src="docs/screenshot/search_preset.webp" alt="検索プリセット画面" width="100%">
</p>

### 設定・ヘルプ画面

<p align="center">
  <img src="docs/screenshot/settings.webp" alt="設定・ヘルプ画面" width="100%">
</p>

</details>

PC・タブレット・スマートフォンでの利用を考慮しています。

※掲載画像は開発時の画面デザインイメージです。

## 04. 主な機能

| 機能           | 内容                             |
| -------------- | -------------------------------- |
| 店舗検索       | 半径3km以内の店舗を最大100件取得 |
| 店舗詳細       | 営業時間・予算・設備などの確認   |
| 絞り込み       | 店名・距離・ジャンル・設備条件   |
| 並び替え       | 距離順・店名順                   |
| 地図表示       | 店舗位置・検索範囲の可視化       |
| 地点管理       | 地点の登録・編集・削除・切替     |
| お気に入り     | 店舗の登録・管理                 |
| 検索プリセット | 検索条件の保存・適用             |
| 自動更新       | 設定した間隔での店舗情報更新     |
| 表示設定       | 外観・文字サイズ・コントラスト   |
| データ管理     | バックアップ・復元・初期化       |

## 05. 使用技術

| 分類           | 使用技術                    |
| -------------- | --------------------------- |
| バックエンド   | Google Apps Script（GAS）   |
| フロントエンド | HTML / CSS / JavaScript     |
| API利用管理    | Googleスプレッドシート      |
| CSS            | Tailwind CSS / Bootstrap    |
| 店舗情報取得   | ホットペッパーグルメAPI     |
| 位置情報取得   | Geoapify Geocoding API      |
| 地図表示       | Leaflet / OpenStreetMap     |
| データ保存     | LocalStorage / JSON         |
| アイコン       | Font Awesome                |
| フォント       | Google Fonts                |
| ホスティング   | GitHub Pages                |
| 品質管理       | GitHub Actions / Dependabot |
| バージョン管理 | Git / GitHub                |

## 06. 開発で工夫した点

### UI・UX・UD

- アイコンとテキストを組み合わせた画面設計
- 店舗一覧と地図を組み合わせた情報表示
- 色だけに依存しない情報伝達
- ダークモード・ハイコントラストへの対応
- 文字サイズ変更・アニメーション抑制への対応
- レスポンシブデザインへの対応
- WCAG 2.2 AAを目標とした画面設計

### API連携・データ処理

- GASを経由した外部API連携
- ハーバーサイン公式による直線距離の計算
- 直線距離に基づく概算徒歩時間の算出
- 取得済みデータを利用した検索・絞り込み
- キャッシュによる不要なAPI通信の削減
- 画像の遅延読み込み・段階的な店舗表示
- API取得上限・通信エラー時の案内表示

### セキュリティ・保守性

- Script PropertiesによるAPIキーの管理
- サーバー側での入力値検証
- APIの日次利用上限による過剰利用対策
- XSS対策・安全な外部リンク処理
- LocalStorageによる利用者設定の端末内保存
- スプレッドシートをAPI管理情報のみに限定
- 依存ライブラリのバージョン管理

## 07. テスト・品質管理

| 検証項目              | 結果                          |
| --------------------- | ----------------------------- |
| 自動テスト            | 57件すべて成功                |
| ブラウザ簡易テスト    | 28件すべて成功                |
| アクセシビリティ検査  | 32画面・状態で自動検出違反0件 |
| GAS接続確認           | 匿名JSON応答を確認            |
| API取得上限の検証     | 自動テストにて確認            |
| API日次利用上限の検証 | 自動テストにて確認            |

検証結果：2026年11月26日時点の実施報告に基づく。

スマートフォン実機、スクリーンリーダーによる検証、
WCAG 2.2 AAへの適合確認および詳細な性能測定は
今後の課題です。

## 08. セットアップ

### 必要環境

- Googleアカウント
- Google Apps Script
- Googleスプレッドシート
- ホットペッパーグルメAPIキー
- Geoapify APIキー
- Git
- Webブラウザ

### リポジトリの取得

```bash
cd ~/Desktop
git clone https://github.com/Rion-Tlulu/gourmet-map.git
cd gourmet-map
```

### Googleスプレッドシートの設定

1. Google Apps Scriptを設定
2. エディタで `setupOperations` を実行
   - `SPREADSHEET_ID` が未設定（または開けない）の場合、スプレッドシート「グルメマップ管理」とAPI利用管理用のシートを自動で作成し、`SPREADSHEET_ID` に反映します
   - 既存のスプレッドシートを使う場合は、先に `SPREADSHEET_ID` を設定してから実行します

### Google Apps Scriptの設定

Script Propertiesに必要な設定値を登録します。

| 設定項目              | 内容               |
| --------------------- | ------------------ |
| ホットペッパーAPIキー | 取得したAPIキー    |
| Geoapify APIキー      | 取得したAPIキー    |
| SPREADSHEET_ID        | スプレッドシートID |
| API_ENABLED           | true               |
| DAILY_API_LIMIT       | 100                |

※APIキーのプロパティ名は実際のソースコードに合わせてください。

GASをWebアプリとしてデプロイし、
フロントエンドに接続先URLを設定します。

### GitHub Pagesの設定

1. GitHubのリポジトリ設定を開く
2. Settings → Pagesを選択
3. 公開対象のブランチ・ディレクトリを指定
4. 公開URLにアクセス

※APIキーなどの機密情報は公開リポジトリに含めないでください。

## 09. 注意事項

- 本アプリは非商用の個人制作です。
- 検索対象は取得済みの最大100件です。
- 徒歩時間は直線距離に基づく概算です。
- 店舗情報は最新の営業状況を保証するものではありません。
- 外部APIの利用制限やメンテナンスにより利用できない場合があります。
- APIの日次100回制限は本アプリ独自の設定です。

## 10. クレジット

本アプリでは、以下の外部サービスを利用しています。

- [Powered by ホットペッパーグルメ Webサービス](https://webservice.recruit.co.jp/)
- [Geoapify](https://www.geoapify.com/)
- [Leaflet](https://leafletjs.com/)
- [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)

画像提供：ホットペッパー グルメ（API提供画像）

## [Contributors](https://github.com/Rion-Tlulu/リポジトリ名/graphs/contributors)

<a href="https://github.com/Rion-Tlulu">
  <img src="https://github.com/Rion-Tlulu.png?size=64" width="48" style="border-radius:50%"; alt="Rion-Tlulu">
</a>

[**Rion-Tlulu**](https://github.com/Rion-Tlulu)
