日本語読み上げ iPad Webアプリ v1.0.6（GitHub Pages導入用）

■ v1.0.6の変更
・iPad Safariが公開する日本語音声一覧を、起動時・ページ復帰時・手動操作で再取得。
・「一覧を更新」ボタンを追加。
・「選択音声を試聴」ボタンを追加。
・音声名だけでなく voiceURI／名前／言語の組み合わせで音声を識別し、選択をこのiPad内に保存。
・音声一覧の取得件数を画面に表示。
・Service Workerのキャッシュ名をv1.0.6へ更新。
・文章読み上げ、読み上げ位置ガイド、速度・声の高さ、専門用語辞書、CSV入出力を維持。

■ 重要：iPadでダウンロードした音声を選べない問題について
このWebアプリの修正だけでは解決できない、Safari側の制約が確認されています。
iPadOSの「設定」→「アクセシビリティ」→「読み上げコンテンツ」→「声」で追加・試聴できる音声でも、SafariのWeb Speech API（speechSynthesis.getVoices）がその音声を一覧に返さない場合があります。
Safariが一覧に返さない音声は、GitHub PagesのWebアプリから指定する方法がありません。「一覧を更新」を押しても表示されない場合、Webアプリ側で追加表示することはできません。

実際にiPadの追加音声を一覧表示・指定するには、WebアプリではなくiOSネイティブアプリにし、AppleのAVSpeechSynthesizer／AVSpeechSynthesisVoiceを利用する方式が必要です。Appleの開発資料では、AVSpeechSynthesisVoice.speechVoices()で端末上の利用可能な音声一覧を取得し、音声を指定して読み上げる方法が公開されています。この方式はXcodeでのiOSアプリ化が必要です。

■ GitHub Pagesの更新手順
1. ZIPを展開します。
2. フォルダーの中身（index.html、app.js、style.css、sw.js、manifest.webmanifest、iconsフォルダー）を、GitHubの chamuedy-lab / JapaneseTTS-iPad リポジトリ直下へアップロードします。
3. Commit changesで確定します。
4. GitHub PagesのActions/Deploymentsで公開完了を確認します。
5. iPadをインターネット接続状態にしてホーム画面アプリを起動し、更新を取得します。更新後にアプリを閉じて再起動してください。

■ 注意
・文章と専門用語辞書はiPad内のlocalStorageに保存されます。更新前に念のためCSVを書き出してください。
・個人用辞書CSVをGitHubリポジトリへアップロードしないでください。GitHub Pagesは公開サイトです。
・PC簡易サーバー http://192.168.2.108:8000/ は変更せず、開発・テスト用として残してください。
