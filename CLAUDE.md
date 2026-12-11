# FLASH PASS（だいきの受験勉強アプリ。リポジトリ名は kouryaku）

## 話し方・進め方
- ユーザーは「だいき」と呼ぶ。日本語で短く簡単に。
- だいきは iPhone と **Windows** PC。VOICEVOX は入っていて使ったことがある。聞き直さない。
- 推測で原因を決めつけない。わからないことは「わからない」と言う。
- `otoshimono` フォルダは別プロジェクト。絶対に触らない。
- 容量節約：大きいファイルは必要な所だけ読む。画像は何度も読まない。大きい作業の前は一言聞く。
- 長くなったら返事の最後に「/compact をおすすめ」か「新しいセッションをおすすめ」と添える。
- 区切りごとにこのファイルの「いまの状態」を更新する。

## 守ること
- `minecraft/private/` の中（pwa_key.txt、ターゲット1900・古文・政経のデータ、音声、audio_words.json、偉人画像）はコミットしない・ネットに上げない。
- Supabase の service_role / secret キーは使わない・貼らない。サインアップを止めない。
- 健康データは公開リポジトリに書かない。コミットにモデル名を書かない。PR は頼まれた時だけ。
- 作業ブランチ：`claude/site-handoff`。

## ビルドと公開
- 詳しい機能一覧と仕組み：`site/NEXT.md`
- アーティファクト版：`python3 site/build.py`（約2分。バックグラウンドで）→ `minecraft/private/site_out/index.html` を Artifact https://claude.ai/artifact/UndiPqqYjQRPYinaVgjxNs に公開。
- アプリ版（PWA）：`KR_VER=$(date +%s) python3 site/build_pwa.py --migrate <作業用フォルダ>` → `minecraft/private/pwa_out` を gh-pages ブランチにコピーして push。URL：https://roytaroo.github.io/kouryaku/
- gh-pages には別サイト「まよナビ」（`mayonavi/`）も入っている。デプロイ前に `git fetch` して origin/gh-pages に合わせ、`mayonavi/` は触らない。sw.js の mayonavi 除外行は消さない。
- JS の順番は `site/build.py` の一覧。最後の方：missions, autotime, listen, extras, main。
- 聞き流し音声：`minecraft/private/audio_pack.bin`（だいきの PC で `site/tools/make_audio_win.py` で作成。英語 Piper、日本語 VOICEVOX きりたん）。build_pwa.py が暗号化して `audio-<hash>.enc` にする。

## 合格後のアイデア
- 一般公開（ターゲット等の問題データは著作権があるので差し替えが必要）。
- FLASH PASS FOR PARENTS：親が設定、勉強時間をお小遣いと交換。お金はアプリで動かさず、親の承認だけにする案。

## 試験日程
- 共通テスト 1/16、明治 2/4、法政 2/5、東洋一般 2/8。2/15 までに 1,100 時間が目標。

## いまの状態（2026-12-09）
- 聞き流しモード：本番音声入り。消音モードでも鳴るように `navigator.audioSession.type="playback"` を追加済み。**実機で、消音モードで鳴るか／裏で流れ続けるかは未確認**。
- データ読み込み失敗（3回に1回）：3回リトライ＋「もう一度読み込む」ボタンを追加済み。原因は未確定（エラー文待ち）。
- 画面の文章：説明は短く、命令口調（〜しろ・稼げ）なし、AI・Muse の名前を画面に出さない（だいきの希望「AIっぽさゼロ」）。
- ミッションのポップアップ：クラウドの S.game.mis に無いものだけ出す形に直した（毎回全部出る不具合）。**実機で確認待ち**。
- 英単語の出し直し：3〜6語あと → 時間で出す形に変更（間違い→1分後、そこで即答→5分後、遅い正解→2分後）。日をまたぐ復習（Anki式）はだいきが不要と言った。
- 2026-12-09 に環境が新しくなり `minecraft/private` が無い。プログラムだけの変更は「コードだけ反映」で出せる：gh-pages の app.js を build.JS の順に連結したものに差し替え、index.html と sw.js の ver の数字を新しい数字に置換して push（data.enc と音声はそのまま）。データを作り直すときはだいきにファイルを送ってもらう。
- **スクショモード**（`site/js/shot.js`）：ヘッダーの「FLASH PASS」を1.2秒長押しでオン。保存を全部止めて、画面だけ見せる用の数字にする（共通テストだけ、6/10時間、12日連続、ノルマ3/5、60日分の記録、成績）。もう一度長押しで再読み込みして元に戻る。**スクショが終わったら shot.js を build.py の JS 一覧から消してファイルも消す**。
- コードだけ反映する道具：`python3 site/tools/deploy_code.py <gh-pagesのworktree>`（app.js・index.html・sw.js を作り直す）→ commit・push。
- 見た目の確認：`python3 site/build.py --no-words` → Playwright で minecraft/private/site_out/index.html を開く（データなしで画面は出る。shotOn() でそれっぽい数字になる）。
- **カードの塔 v3「島めぐり」**（2026-12-11）：4つの島（霧・氷・嵐・星）×10階、頂上の主をたおすと灯がともる。1回遊ぶと5小判、次の島へは初回だけ船賃50小判（`DK_PLAY_COST`・`DK_SHIP_COST`、spend id "play"・"ship1"など）。使えるカード＝最初の8種（DK_FREE）＋「灯守の道」（塔専用のパス。DK_PASS 35段、5段ごとにめずらしいカード。塔で遊ぶと経験値 DK_XP（島1勝ちで約60、35段で合計9,660、全部で150回以上かかる想定。1回5小判は変えない）、島が先ほど多い。S.game.dk.xp）＋小判で購入（道のカードは先に買うと2倍の値段 dkPrice、ショップに「道N」のマーク。最初の8種はショップに出さない）。報酬・宝箱・相棒カード（出発時に1枚）は使えるカードからだけ出る。島ごとの物語 DK_STORY（着いた時・各階・灯をともした時）。初めての話は必ず出て、読んだ話はスキップできる。道に宝箱・ふしぎな出来事（DK_EVENTS）を追加。敵の強さは DK_ISLES の h・a・bh・ba。シミュ：`node site/tools/dk_sim.js 150 [島番号0-3]`（島1は最初の8種で約4割、島2はめずらしいカードで4〜5割、島3・4は伝説カードと体力強化が必要）。挑戦中データは v:3。S.game.dk に ship・clr・st を追加。
- カードの塔 v2 のときのメモ：`deck_data.js`（カード87種・敵の型17・強敵4・塔の主3）、`deck_engine.js`（戦いのしくみ）、`deck.js`（画面・演出・入口）。系統は毒・力・守り・消す・手数・基本。値段100/250/500小判。バランス確認は `node site/tools/dk_sim.js 300`（カードなし0%、系統そろえて12〜28%制覇）。挑戦中データは v:2。15階、2択で進む（戦い・強敵・休む・祠）、最後に塔の主。戦いの報酬は「小判で買ったカード」の中からだけ出る。体力強化（最大HP+5、100×Lv小判、10段階）。敵は冒険の110体（名前は日本語の DK_MON_JA）。手札操作・演出・効果音はメガポケ（roytaroo/megapoke）から移植。挑戦中のデータは端末の localStorage `kr-dk-run`、所持カード・記録は S.game.dk、支払いは spend kind "card"。塔の中で小判は増えない。
- アイコン（2026-12-11）：元は `site/pwa/icon.png`。古い画像が残らないようにファイル名を `fp-180/192/512.png` に変えた（index.html・manifest・sw.js・gate.html）。次にアイコンを変える時も名前を変える。
- お知らせ（toast）：iPhone の通知風に上から出す（core.js の toast・ntfOut、#notifs。最大3件、上にはらうと消える。見出しは文の中身で 小判／タイマー／ミッション／レベルアップ／FLASH PASS）。
- 政経：図や表が無いと解けない34問を `learn.js` の SQZ_NOFIG で出さないようにした。
- 頼まれたら：裏で止まる場合の長い mp3 方式、偉人の写真が足りない4人（野口英世、ヘレン・ケラー、フランクリン、上杉鷹山）。
