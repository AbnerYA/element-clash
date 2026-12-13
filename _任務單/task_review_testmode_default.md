# 任務單：審查「測試模式預設開」與訓練引擎同步

派工：Claude Code → Codex（審查）｜2026-12-10｜額度上限：預估 40 萬 token

## 目標

確認兩件事：主檔把測試模式 1＋2 改成預設開的修改正確，且訓練引擎已和主檔一致。

## 只准讀

- `_備份\主檔\_主檔_測試模式預設開前備份_2115.html` 和 `index-v4交叉分數版.html`：**只看兩者的 diff**，不讀整份主檔。
- `AI訓練交接\v5_train\sync.js`、`sync_info.json`、`sim.js`
- `交接_20261128.md` §1、§4

## 只准改

無。發現問題寫進審查報告，不直接改檔。

## 要檢查的項目

1. 主檔 diff 只有 3 處：`CONFIG` 的 `TEST_MODE`／`TEST_MODE2` 改 true；首頁兩個 `<input>` 加 `checked`；`initTestModeChk` 改用新鍵 `eb_v4_test_mode_d1`／`eb_v4_test_mode2_d1`，沒有紀錄時預設勾選。
2. 在 `AI訓練交接\v5_train\` 跑 `node sync.js`，抽出的 `rules.js`／`bots.js`／`ai.js` 應與現有檔案相同（git 未裝，用 `fc /b` 比對），`sync_info.json` 的 sha 應為 `166f99888fa2`。
3. `AI訓練交接\index-v4交叉分數版.html` 與主檔完全相同。
4. 跑 `node sim.js 100 1`：稽核錯誤 0、無超時。
5. 對照交接文件 §4，確認 `newGame(seed,{})` 開出的局符合：雙側隊長、出戰兌換聖物、起始隊長暗牌、無炎座、鬥火不限次、起始分 3／4／5／6。

## 驗收方式

寫一份 `審查報告_testmode_default_codex.md` 放根目錄：每項通過／不通過，不通過附證據（行號或輸出）。記下實際耗用的輸入、快取、輸出 token。
