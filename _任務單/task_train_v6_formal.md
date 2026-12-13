# 任務單：AI 正式規則重新訓練（v6）

派工：~~Claude Code → Codex（訓練）~~ 12/11 Aben 指示改由 Claude Code 自己執行，未派 Codex｜2026-12-11

## 背景

現用 AI 參數 `best_genome_v5.json` 與 `test_result_v5.txt` 是在**舊規則**（有炎座、單側隊長）下跑的。現行正式規則＝V4＋原測試模式 1＋2（雙側隊長、出戰兌換聖物、起始暗牌隊長、無炎座、鬥火不限次、起始分 3/4/5/6）。

`CONFIG` 預設已是正式規則（`TEST_MODE:true`、`TEST_MODE2:true`、`SNATCH_MODE:false`），所以 `R.newGame(seed,{})` 開出來的就是正式規則局。**不要開搶標模式。**

工作目錄：`AI訓練交接\v5_train\`（以下路徑皆相對於此）。`rules.js`／`bots.js`／`ai.js` 已於 12/11 12:23 由 `sync.js` 從主檔抽出（主檔 SHA 開頭 `2598538362db`）。

## 只准讀

- `rules.js`、`ai.js`、`bots.js`、`sync_info.json`
- `evolve.js`、`sim.js`、`diagnose_v5.js`
- `best_genome_v5.json`、`evolve_log.txt`
- 不准讀主檔 `index-v4交叉分數版.html`、`sfx_data.js`、任何圖片。

## 只准改／新增

- 新增 `evolve_v6.js`：複製 `evolve.js`，只改輸出檔名 → `best_genome_v6.json`、`evolve_log_v6.txt`。其他邏輯不動。
- 新增 `diagnose_v6.js`：複製 `diagnose_v5.js`，只把讀取的參數檔改成可用第 3 個參數指定（預設 `best_genome_v6.json`）。
- 新增輸出：`best_genome_v6.json`、`evolve_log_v6.txt`、`test_result_v6_baseline.txt`、`test_result_v6.txt`、`sim_v6_vs_ingame.txt`、根目錄 `..\..\報告_AI訓練_v6_codex.md`。
- **不准改或覆蓋**：`rules.js`、`ai.js`、`bots.js`、`evolve.js`、`sim.js`、`diagnose_v5.js`、`best_genome_v5.json`、`evolve_log.txt`、任何 `test_result_v5*.txt`、主檔。

## 步驟

1. 記錄 `rules.js`、`ai.js` 的 SHA256（寫進報告）。
2. 基準：`node diagnose_v6.js 1000 82000 best_genome_v5.json > test_result_v6_baseline.txt`（舊參數在正式規則下的表現）。
3. 演化：`node evolve_v6.js 12 16 160 300000`（12 代、族群 16、每體 160 局，約 40～60 分鐘）。
4. 體檢：`node diagnose_v6.js 1000 82000 best_genome_v6.json > test_result_v6.txt`。
5. 對打：`node sim.js 1000 500000 best_genome_v6.json > sim_v6_vs_ingame.txt`（新參數輪流坐 1 席，打 3 席遊戲內現用 AI；基準 25%）。
6. 每一步都檢查：稽核錯誤 0、超時 0%。有錯誤就停下來寫進報告，不要自己改規則或 AI 程式。

## 驗收方式

`報告_AI訓練_v6_codex.md`（放專案根目錄）需包含：

- 規則檔 SHA256、各步驟實際指令與耗時。
- 基準 vs 新參數的對照表：座位勝率、平均回合、勝者與其他人分差、錯誤數、超時率（取自 diagnose 輸出）。
- 演化每代最佳／驗收勝率（取自 `evolve_log_v6.txt`），最終 `best_genome_v6.json` 的驗收勝率。
- 對打勝率（第 5 步 `heroWinPct`），高於 25% 才算有進步。
- 與 v5 參數相比改變最大的 5 個參數。
- 實際耗用的輸入、快取、輸出 token 與配額百分比（若可得）。
