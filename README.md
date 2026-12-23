# 指板日課｜吉他指板音名記憶訓練

純 HTML、CSS、JavaScript 的繁體中文吉他指板訓練 PWA。沒有後端、資料庫、外部 API、CDN、追蹤程式或執行時套件依賴；可免費部署於 GitHub Pages。

正式網站：[指板日課](https://alsine912.github.io/fretboard-trainer/)。

## 開始使用

1. 開啟網站，在「練習設定」選擇音名模式、練習弦與格位。手機的設定預設收合，在練習區下方。
2. 觀察圓點，按音名作答。每題只接受一次回答。
3. 看完正確音名，再按「下一題」，不會自動跳走。
4. 「重新開始」只重設本次統計，會保留累積紀錄與設定。
5. 「練習統計」提供整體正確率、平均反應、78 格表現、答錯位置與最近 30 題。所有作答都保存在本機；最近 30 題僅是畫面顯示筆數限制。

### 指板方向與音名

- 標準調弦由第 6 弦到第 1 弦為 **E2、A2、D3、G3、B3、E4**；第 1 弦是最細弦。
- 電腦：第 1 弦在上、第 6 弦在下；格位向右增加。
- 手機（視窗寬度 ≤760px）：直向指板，第 6 弦在左、第 1 弦在右；格位向下增加。
- 空弦圓點在上弦枕外；第 n 格的圓點位於第 n−1 與第 n 根格線之間。
- 指板只顯示弦號、格號、定位鑲點與本題圓點，不顯示其他音名。設定區的 E／A／D／G／B／E 是調弦提示。
- 自然音模式只有 C、D、E、F、G、A、B。完整十二音模式將 C♯／D♭ 等同音異名合併為同一個按鈕，皆視為正確。
- 每格升高一個半音。C=0 時，音名 = `(空弦 MIDI 音高 + 格數) % 12`；第 12 格比空弦高一個八度，音名相同。B→C、E→F 都只差一格。
- 允許只選一格、一條弦；若自然音模式下沒有符合位置，會顯示提示，不會卡住。多個候選位置時避免連續出相同位置。

### 計時與錯題加強

- 每題使用 `performance.now()` 計算反應時間；按下答案即停止，閱讀回饋的時間不計入。
- 切到背景、查看統計或開啟安裝說明時暫停，回到題目才繼續計時。
- 關閉計時後，作答仍影響正確率，但反應時間存為 `null`，不會被當成 0 秒拉低平均值。
- 改變設定會直接重新出題並重新計時，不記錄尚未回答的題目。
- 加強模式仍遵守目前選定的弦、格位與音名模式，以累積紀錄加權：

  `權重 = 1 + 錯誤率 × 6 + min(4, max(0, 平均秒數 − 3) / 2)`

  沒紀錄的位置權重為 1；未計時位置沒有速度加權。所有位置保有出題機會。候選位置很少時，避免立即重複會限制加權的效果。

## 和弦組成音訓練（v1.1.0）

主選單新增獨立的「和弦訓練」，原本的指板音名測驗與統計完整保留。

1. 在「和弦練習設定」勾選 Maj7、m7、7、m7♭5、dim7，可複選且至少保留一種。
2. 每題隨機產生根音與和弦種類。十二種根音的音高機率相同，升降同音拼寫會隨機出現。
3. 從十二個半音按鈕選出四個音，順序不限。再次點選可取消；選滿四個音後才能「確認答案」。
4. 確認前不顯示組成音與公式；確認後顯示正確拼寫、音程公式，並用文字與顏色分別標示「選對」「選錯」「漏選」。四個音全部正確才算一題答對。
5. 按「下一題」才換題。按「重新開始」只重設本次和弦統計，不會刪除累積紀錄。
6. 「和弦統計」顯示累積正確率、反應時間、各種類表現、最近 30 題錯題與最近 30 題完整作答。所有逐題紀錄仍持續保存，畫面僅限制顯示最近 30 題。

| 種類 | 音程公式 | 以 C 為根音 |
| --- | --- | --- |
| Maj7 | 1 · 3 · 5 · 7 | C、E、G、B |
| m7 | 1 · ♭3 · 5 · ♭7 | C、E♭、G、B♭ |
| 7 | 1 · 3 · 5 · ♭7 | C、E、G、B♭ |
| m7♭5 | 1 · ♭3 · ♭5 · ♭7 | C、E♭、G♭、B♭ |
| dim7 | 1 · ♭3 · ♭5 · ♭♭7 | C、E♭、G♭、B♭♭ |

答案按鈕以音高判斷，例如 Cdim7 的 B♭♭ 等音於 A，所以選 A 正確；結果仍保留 B♭♭ 的七度拼寫，而不改成六度。F♯maj7 的 E♯ 也會註明等音 F。升降同音按鈕（例如 C♯／D♭）表示同一個半音，不是兩個選項。

和弦計時獨立開關，未計時答案不納入平均反應時間。切到指板模式、統計頁、背景或安裝說明時會暫停。和弦紀錄使用獨立的 localStorage 鍵 `chord-practice:v1`，不讀寫原有的 `fretboard-practice:v1`，不需遷移或清除指板紀錄。

### 新增其他和弦的方式

`chords.js` 的 `CHORD_TYPES` 是可擴充的資料結構。每個音程同時保存 `degree`（字母級數）與 `semitones`（相對根音的半音數），例如大七和弦的七度為 `{ degree: 7, semitones: 11 }`，減七則為 `{ degree: 7, semitones: 9 }`，因此可正確區分等音與音名拼寫。

未來可加入三和弦的 `{ degree: 3, semitones: 4 }`、sus4 的 `{ degree: 4, semitones: 5 }`、add9／9 的 `{ degree: 9, semitones: 14 }`、11 的 `{ degree: 11, semitones: 17 }`、13 的 `{ degree: 13, semitones: 21 }`。根音轉調、拼寫、公式、音高集合評分都可沿用；新增種類時請一併更新對應文案、版本及測試。

`chord-app.js` 只處理和弦介面與儲存；`app.js` 以主選單的頁面事件協調兩個模式的計時。沒有改寫原指板的出題或統計演算法。

## 本機預覽（Windows）

請透過 HTTP 伺服器預覽；直接雙擊 `index.html` 的 `file://` 網址無法正常使用 ES Modules 與 Service Worker。

若已有 Python，在專案資料夾開啟 PowerShell：

```powershell
python -m http.server 8080 --bind 127.0.0.1
```

接著用 Chrome 開啟 `http://127.0.0.1:8080/`。停止伺服器按 `Ctrl+C`。

本機執行不需要 npm 安裝。若已有 Node.js，也可以執行 `npm start`（使用 Python、埠號 4173）。iPhone 不能連到電腦的 `127.0.0.1`；請用部署後的 HTTPS 網址測試手機與 PWA。

## 免費部署到 GitHub Pages

以一般 GitHub 免費帳號的**公開 repository** 為例：

1. 登入 GitHub，建立一個公開 repository，例如 `fretboard-trainer`。
2. 解壓本專案，將 **`fretboard-trainer` 資料夾裡的內容** 放進 repository 根目錄。根目錄必須直接看得到 `index.html`，不要再多包一層資料夾。務必保留 `icons/` 與 `.nojekyll`。
3. 可以用 GitHub 網頁的 **Add file → Upload files** 上傳；也可用 GitHub Desktop 或 Git。`tests/` 與 `package.json` 可一起上傳，不需要執行建置。
4. 前往 repository 的 **Settings → Pages**。
5. 在 **Build and deployment → Source** 選 **Deploy from a branch**。
6. Branch 選 **main**，資料夾選 **/(root)**，按 **Save**。若使用其他分支名稱，就選該分支。
7. 等待部署完成；可在 **Actions** 查看 Pages 部署工作是否成功。
8. 開啟 Pages 顯示的正式網址，通常是 `https://你的帳號.github.io/fretboard-trainer/`。
9. 等待頁首顯示「**離線可用**」，再測試安裝與離線重新開啟。

所有資源、Manifest 的 `start_url`、`scope` 與 Service Worker 都使用相對路徑，支援 `username.github.io/repository/` 子目錄；不用修改帳號或 repository 名稱到程式碼中。沒有後端金鑰或環境變數需要設定。

若出現 404，先確認 Pages 選定分支與目錄中直接有 `index.html`，且部署工作已成功；網址大小寫必須符合 repository 名稱。一般專案網址要包含 repository 路徑。

官方說明：[建立 GitHub Pages 網站](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site)、[設定發佈來源](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)。

## iPhone 加入主畫面

1. 用 **Safari** 開啟正式的 HTTPS 網址。
2. 等待「離線可用」。
3. 點 Safari「分享」；部分版本需先展開「更多」。
4. 選「加入主畫面」。如果看到「作為網頁 App 打開／Open as Web App」，保持開啟。
5. 按「加入」，再從新圖示開啟一次，確認顯示「離線可用」。
6. 開啟飛航模式，完全關閉 App 再從主畫面開啟，應仍可出題、作答與查看統計。

不同 iOS 版本的選單文字可能略有不同。Safari 分頁與主畫面 App 的儲存空間可能分開；安裝後請固定從主畫面練習，紀錄不會自動搬移或同步。

官方說明：[將 Safari 網站變成 iPhone App](https://support.apple.com/guide/iphone/open-as-web-app-iphea86e5236/ios)。

## Windows Chrome 安裝

開啟正式網址，等「離線可用」後，點網址列的安裝圖示或 Chrome 選單內的安裝選項；也可點本程式「安裝 App」查看說明。瀏覽器有提供安裝事件時，說明視窗會顯示「安裝指板日課」按鈕。沒有安裝圖示也能在一般分頁使用。

## 離線快取與版本更新

- Service Worker 只在 HTTPS 或受信任的 localhost 上啟用。
- 首次需連網載入。`install` 事件一次快取 HTML、CSS、JS、Manifest 與全部圖示；成功啟用後才顯示「離線可用」。不使用外部字型、圖片或 API。
- App shell 使用 cache-first，確保同一版本的 HTML／JS 一致；本機紀錄另外放在 localStorage，不在快取裡。
- 更新程式時，**同時修改 `sw.js` 頂端的 `VERSION`**（例如 `v1.0.1` 改成 `v1.0.2`），並上傳所有變更的檔案。
- 使用者連網開啟後，背景下載新版本；為避免作答途中混用程式，會等待舊分頁／App 全部關閉，再於下次開啟啟用。必要時先連網開啟一次、關掉所有此站分頁與主畫面 App，再開啟。
- 啟用新版本只刪除本應用作用範圍內的舊快取，不會刪除 localStorage 作答紀錄或其他網站快取。

技術參考：[MDN：使用 Service Worker](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API/Using_Service_Workers)。

## 紀錄保存與限制

localStorage 鍵為 `fretboard-practice:v1`，資料包含版本、設定與逐題的弦、格、回答、反應時間、作答日期。每次答題與調整設定都立即寫入。重新載入後累積統計保留，「本次」統計重新起算。

資料只存在該裝置與該瀏覽器的網站儲存空間，不跨裝置、不同瀏覽器、Safari 與主畫面 App 同步；變更網址或網域也可能使用不同儲存空間。清除網站資料、私密瀏覽結束或系統回收網站資料可能造成紀錄消失。若瀏覽器拒絕存取或空間不足，會顯示提示；此時新增紀錄只保留在目前頁面，不會假裝已保存。請避免多個分頁同時作答，以免覆寫彼此的本機紀錄。

## 專案檔案

```text
fretboard-trainer/
├─ index.html                # 繁體中文畫面、設定與統計
├─ styles.css                # 響應式介面
├─ music.js                  # 音名、題庫、統計與加權演算法
├─ app.js                    # SVG、作答、計時、本機儲存
├─ chords.js                 # 和弦資料、音程拼寫、評分與統計
├─ chord-app.js              # 獨立和弦訓練介面與本機紀錄
├─ sw.js                     # 離線快取與版本更新
├─ manifest.webmanifest      # PWA 安裝設定
├─ icons/                    # SVG、192/512 PNG、maskable、Apple 圖示
├─ .nojekyll                 # GitHub Pages 靜態發佈
├─ package.json              # 可選的測試與預覽指令
├─ tests/                    # 無第三方套件的 Node.js 測試
├─ TESTING.md                # 驗證結果與實機檢查步驟
└─ README.md
```

## 執行自動測試

使用支援 `node:test` 的 Node.js（建議 Node.js 22 或更新版本），不需安裝套件：

```powershell
node --test tests/*.test.js
```

或執行 `npm test`。目前共 28 項測試，包含原指板的 6 × 13 獨立音名表與 11,466 組題庫設定，以及新增和弦的 85 組獨立拼寫參照與 42,075 組四音答案。離線測試同時核對新模組的快取。
