# 《元素爭霸》專案守則（給 Claude Code）

本專案請勿公開或外傳。每次開工先讀 `進度.md` 最後十行，和 `待決策.md` 裡 Aben 已回覆的項目。

## 角色

- Claude Code 是專案負責人：規劃、主開發、整合、驗收。對 Aben 負責。
- Codex：AI 訓練、程式審查。用 `codex exec` 派工，先在 `_任務單\` 寫任務單（目標、只准讀的檔、只准改的檔、驗收方式、額度上限），交回後由 Claude Code 審核。
- Antigravity：只在需要新設計稿時派。預估輸入超過 50 萬 token，先寫進 `待決策.md` 等 Aben 同意。
- 往上只交兩份檔：`進度.md`（每完成一件事記一行：時間、做了什麼、誰做的、耗量、commit）和 `待決策.md`（要決定什麼、選項、建議、影響、緊急度 🔴／🟡／🟢）。
- Aben 在對話裡直接下的指令永遠優先於檔案。

## 要先停下來問 Aben

改動遊戲規則或數值、刪除檔案、安裝軟體、花錢或預估單次耗量超過上限、對外發佈或傳送任何專案內容。

## 規則來源

- 現行規則只以 `交接_20261128.md` §4 為準：V4＋測試模式 1＋2，沒有炎座，鬥火不限次，起始分 3／4／5／6。
- 改規則時，同一次修改（git 裝好後為同一個 commit）要一起更新交接文件。
- 主檔裡的 `TEST_MODE`／`TEST_MODE2` 旗標 12/10 起預設為 true（Aben 決定），首頁勾選框預設勾選。要清掉旗標或改回，先問 Aben。
- 模擬、訓練腳本用 `newGame(seed,{})` 開局，吃的是 `CONFIG` 預設值；12/10 之前的數據（`test_result_v5.txt`、`best_genome_v5.json`）是在關閉測試模式下跑的。
- 實體桌遊與數位版共用同一套規則；規則一改，兩邊都要標記需重新檢查。

## 檔案地圖

- **主遊戲**：`index-v4交叉分數版.html`（約 70 萬位元組、9,600 行）。內嵌介面、規則、AI、驅動器。
- **音效資料**：`sfx_data.js`（`window.__SFX_RAW`，19 個鍵）。主檔以 `<script src="sfx_data.js">` 載入。**不要讀。**
- **BGM**：`bgm\*.ogg`（另有 `stage3_march.mp3`）；配樂原檔在 `配樂\`、`四階段配樂整理\`。
- **v9 素材**：`assets\ui_v9\cards\`、`assets\ui_v9\bg\`。
- **訓練引擎**：`AI訓練交接\v5_train\`。`sync.js` 從主檔抽出 `rules`／`bots`／`ai` 三段寫成 `rules.js`／`bots.js`／`ai.js`，主檔是唯一來源，不要手改這三個檔，改完主檔重跑 `node sync.js`。`sim.js`、`evolve.js`、`diagnose_v5.js` 是模擬與演化；`best_genome_v5.json` 是現用 AI 參數。`v4_train\` 是舊版。
- **實體原型**：`實體桌遊化_示意.html`、`電子遊戲桌遊化優化查驗_報告.md`。`實體桌遊化_規劃.md` 已過時。
- **定稿設計稿**：`設計稿_研發貿易_v9.html`、`設計稿_v10\`（唯讀）。
- **任務單**：`_任務單\task_*.md`；切片：`_暫存小檔\`（見 `檔案索引.md`）。
- **舊版對照，不可混用**：`index.html`、`index-v2*`、`index-v3*`、根目錄 `engine\`。
- **不要動**：v1～v9 設計稿、`_備份\`、`_封存_20261128\`、`設計稿素材\`、`參考圖\`、所有原始圖檔。

### 主檔結構（行號會漂移，以搜尋為準）

- `<style>` 在前，後寫覆蓋前寫。v9 區塊搜 `/* v9 研發／貿易外觀 */`。
- HTML：`#app` > `#view-game`（`data-phase`／`data-focus`）；`#tech-board`、`#mid-row`（`#recruit-board`、`#trade-board`）、`#battle-ring`（`#bid-board`、`#tactic-board`）、底部 HUD `#control`（`#phase-bar`、`#act-row`、`#player-hand`）。
- Script id 順序：`sfx` → `ui-shell` → `mock-state` → `rules`（`CONFIG`、`TRACK_PRICE`、`newGame`）→ `bots` → `ai`（`V5` 參數）→ `qacore` → `game-driver`（`render`、`startGame`、`window.Game`）→ `qa-ui`（QA 測試室）。
- 牌種代碼：`wind／earth／water／fire`、`wa`＝風水、`ef`＝地火、`all`＝四色。
- 測試啟動：首頁勾 `#chk-test-mode`、`#chk-test-mode2` → `Game.start(20261207)`；`?mock=1` 才有 dev 按鈕。

## 代理守則

- **禁止整份讀主檔**，用搜尋加分段讀取。不讀 `sfx_data.js`。
- 不打開任何圖片（png／jpg／webp、`data:image`），只用路徑引用。
- 一個檔案同一時間只給一個代理改；有切片時只改切片，再由 Claude Code 接回主檔。
- 只做定向修補，不整檔重寫。
- 跑模擬或訓練時，記錄當下規則檔的雜湊值。
- 不覆蓋沒備份的 `test_result_v*.txt`。
- 不用舊的 `AI訓練交接\build.py` 重建網頁。
- 不用 Notion、不發佈、不對外傳訊。

## 介面慣例

- 新樣式用 `ed-` 前綴或限定在既有 id 下；不新增全域 `:root`。
- 可見文字至少 9px；不用 `transform:scale()` 縮小文字或版面。
- 整個畫面放進 390×844、不捲動。
- 貿易價格 `TRACK_PRICE` = 1,1,1,1,2,2,2,3,3,3,4,4,5，不可修改。
- 戰術在研發台下方；不新增「補貨」「販售」文案。

## 備份

- git 裝好前：改主檔前在 `_備份\主檔\` 做時間戳備份；改交接文件前備份到 `_封存_20261128\`。
- git 裝好後：每個完整修改一個 commit，訊息寫清楚改了什麼、誰改的。舊的 `_備份\`、`_封存_20261128\` 保留不動。

## 耗量上限

| 對象 | 單次上限 | 超過時 |
| --- | --- | --- |
| Codex 開發或訓練 | 預估 80 萬 token | 拆成更小的任務單 |
| Codex 審查 | 預估 40 萬 token | 只給 diff |
| Antigravity 設計稿 | 預估 50 萬 token | 先寫進 `待決策.md` |

- Codex 5 小時配額超過 70%、或週配額超過 80%：只做審查，不開新任務。
- 同一 Codex 執行緒超過 100 萬 token 就收尾，開新執行緒附摘要。
- 每次派工後在 `進度.md` 記實際輸入、快取、輸出 token 和配額百分比。

## 已知未修

- `judge()` 戰術判定外洩
- 動畫速度（`#btn-spd`）
- 終局圖表 60 分線
- BGM 只有 ogg（Safari 無聲）
