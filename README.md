# CAT TOWN（特別枠まで）

猫人生スロット ANKI で育った猫たちが働く、放置型の街づくり経営ゲーム。横スクロールのドット絵の街を猫34匹が歩き、猫が生まれた日ごとに1階ずつ伸びる180階タワーがあります。

## 置き方（GitHub Pages）

1. GitHub に `cat-town` という名前のリポジトリを作り、このフォルダの中身をそのまま入れる。
2. Settings → Pages で main ブランチを公開する。
3. `https://<既存アプリと同じアカウント>.github.io/cat-town/` で開ける。

既存アプリと同じアカウントに置くと、既存アプリと同じ Google ログインのまま Drive の cats_log.json を読めます（Google 側の設定変更は不要）。

## Google Drive

- 「データ」タブの「Googleでログイン」で、猫人生スロット ANKI と同じアカウントでログインする。
- 起動時・画面に戻ったとき・2分ごとに同期する。新しい猫は自動で街に来る。
- 街のデータ（town_state.json）は新しい方にそろう。操作できるのは1台だけで、ほかの端末は鑑賞モードになる（「この端末で操作する」で切り替え）。
- cats_log.json は読むだけ。CAT TOWN が書き込むのは town_state.json だけ。
- Claude の試遊用画面では Google にログインできないので、GitHub Pages に置いた版で使う。

## 守っていること

- 既存アプリのデータベース（cat_life_anki など）は開かない。猫のデータはファイルから読むだけ。
- 街のデータは IndexedDB の `cat-town` と、`cattown:` で始まる localStorage のキーにだけ保存する。
- Drive では town_state.json 以外のファイルに書き込まない（更新の前にファイル名を確認する）。

## ファイル

- `balance.json` … 生産量・コスト・上限などの数値（調整はここだけ）
- `src/core/` … 計算（配属・生産・コスト・オフライン）。画面に触れない純粋関数
- `src/data/` … 猫データの読み込み（読み取り専用）と街データの保存
- `src/render/` … 街の描画（Canvas 2D）。ドット猫の描き方は既存アプリから写したもの
- `src/ui/` … 画面
- `tests/` … テスト。`node tests/run.js` で実行（Node.js 18 以上）
