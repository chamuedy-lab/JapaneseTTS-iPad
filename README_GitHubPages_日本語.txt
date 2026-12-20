日本語読み上げ iPad Webアプリ v1.0.2（GitHub Pages導入用）

■ v1.0.2の変更
・GitHub Pagesのリポジトリ配下URLで動くよう、相対パスを使用。
・ホーム画面用アイコン（180/192/512px）を追加。
・iPadOSのホーム画面追加向けメタ情報を追加。
・Service Workerを更新し、初回アクセス時にアプリ本体とアイコンをキャッシュ。
・オフライン時の画面再表示はキャッシュ済みindex.htmlへフォールバック。
・既存の読み上げ、文章保存、辞書、CSV入出力機能を維持。

■ GitHub Pagesへの公開手順（初回のみPCで設定）
1. GitHubにサインインし、新しいリポジトリを作成します。
2. GitHub Freeの場合はPublicを選択します。
3. このZIPの中身（index.html、app.js、style.css、manifest.webmanifest、sw.js、iconsフォルダー等）をリポジトリ直下へアップロードします。
4. リポジトリの Settings → Pages を開きます。
5. Build and deployment で Deploy from a branch を選択します。
6. Branchを main、Folderを /(root) にして Save。
7. 公開完了後に表示される https://＜GitHubユーザー名＞.github.io/＜リポジトリ名＞/ をiPadのSafariで開きます。
8. 画面を一度最後まで読み込み、読み上げ・辞書画面が表示されることを確認します。
9. Safariの共有メニュー →「ホーム画面に追加」→「Webアプリとして開く」を有効にして追加します。
10. 一度オンラインで起動した後、機内モード等で再起動し、オフライン動作を確認します。

■ 重要な注意
・GitHub Pagesのサイトはインターネット上に公開されます。GitHub Pagesでは、リポジトリがPrivateでも公開サイト自体は公開されます。
・日本語読み上げ辞書.csvなど個人用辞書データは、GitHubリポジトリへアップロードしないでください。CSVはiPadアプリ内から読み込んでください。
・このアプリは辞書・文章・設定をブラウザのlocalStorageに保存します。SafariのWebサイトデータを消去すると消える可能性があるため、辞書は定期的にCSVへ書き出してバックアップしてください。
・Service WorkerはHTTPSまたはlocalhostで利用できます。現在の http://192.168.2.108:8000/ は読み上げ確認用として引き続き利用できますが、Service Workerによるオフライン導入には使えません。
・初回のアプリ本体のキャッシュ後、オフラインでも画面を開ける構成です。ただし音声合成はiPadOSのSpeechSynthesisと端末に用意された日本語音声に依存します。実際のオフライン読み上げ可否はiPad実機で確認してください。
・このZIPはGitHub Pages公開用の準備ファイルです。GitHubアカウントへの公開操作は、所有者本人のアカウントで行う必要があります。

■ 現在のPC簡易サーバー
既存の start_server.bat と http://192.168.2.108:8000/ は削除・変更せず、開発・テスト用として残してください。
