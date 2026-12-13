# 任務 B（切片版）：v9 手牌區換皮 — 只改 hand_slice.html

先讀 `開發筆記.md`，再讀本檔與 `task_impl_B.md`（目標與驗收依該檔，但「可改的檔」以本檔為準）。

## 鐵則
- **只准修改 `hand_slice.html` 內 `BEGIN EDIT … END EDIT` 之間**（兩區：`css_ed_hand`、`js_renderHand`）。標記行不可改；READONLY 區不可改。
- **不要打開 `index-v4交叉分數版.html`、`sfx_data.js`**，也不要開任何其他 html/js（所需片段都已在切片 READONLY 區）。
- **不要打開或檢視任何圖片**；素材只用文字路徑：`assets/ui_v9/cards/card_wind.png`、`card_earth.png`、`card_water.png`、`card_fire.png`、`card_windwater.png`、`card_earthfire.png`、`card_all.png`（必要時 `frame_single/dual/quad.png`）。可讀 `assets/ui_v9/README.txt`。
- 不用 Notion、不發佈、不跑瀏覽器、不建其他檔。一次讀完切片即可，不要反覆重讀。

## 要做的事
1. `js_renderHand`：保留函式名與簽名 `function renderHand(s){…}`、`#hand-count`／`#hand-cap` 更新與 `data-id`。每張牌仍用既有 `card(el,extra)` 產生 `<button class="card …" data-el data-id>`（選牌邏輯依賴 `.card`、`data-id`、`.selected`），在其上加工：
   - 加 class `ed-hand-card` 及階級 `ed-tier-single`（wind/earth/water/fire）、`ed-tier-dual`（`wa`＝風水、`ef`＝地火）、`ed-tier-quad`（`all`）
   - 牌面 `<img class="ed-hand-card-img" src="assets/ui_v9/cards/card_*.png" alt="" draggable="false">`：單色→`card_<el>.png`；`wa`→`card_windwater.png`；`ef`→`card_earthfire.png`；`all`→`card_all.png`
   - 元素圖示槽 `.ed-hand-elem-slot`：單色 1 個、雙色 2 個（用 `ic('i-<el>')`）、四色**無**
   - 可用字串處理或 DOM 加工，但不要改 `card()` 本身、不改資料與邏輯
2. `css_ed_hand`：依 v9（READONLY `v9_css_hand`）移植，**全部限定在 `#control`／`#player-hand` 或 `ed-` class 之下**：
   - 牌 55.5×74px、img `object-fit:contain`；隱藏舊牌面（舊 svg／`.dic`／`.cn`、舊 `::before/::after` 皮膚、舊背景）只在 `#player-hand .ed-hand-card` 內
   - 分階 `::before` 底襯 inset 依 v9；元素槽 `bottom:2px; height:20px`、圖示 18×18，色：風 #63d6b4、地 #cf8a3a、水 #4fa8ef、火 #f0603f
   - `#control`、`#player-hand`、`#phase-bar` 容器**全透明**：無毛玻璃（backdrop-filter:none）、無實色／漸層底、無森林圖、無牌架 `::after`；可留 v9 細金框 `1px solid #c49b52`
   - 已選：`translateY(-2px)` ＋金光；覆蓋舊的 `scale(1.06)`（舊規則用了 `!important`，你需同等權重）。保留舊的 ✓ 標記可選
   - 8 張以內不得水平溢出 390px 寬（可用負 margin 疊放或 flex-shrink，禁止 scale）；文字 ≥9px；不要 `:root`
3. 不寫「補貨」「販售」；不碰價格、研發、貿易、戰術。

## 交付
完成後在回覆中用 5 行內說明：改了哪些 selector、各階級對應哪張圖。不要貼整段程式碼。
## 追加規則（ABEN 00:31，適用之後所有回合）
- 只讀 `hand_slice.*` 與上列小型素材文字路徑／README；**不要開主檔 HTML、其他設計稿或任何其他專案檔**
- 不自行截圖、不跑瀏覽器／headless、不重複自檢或重讀；一次改完即停，回覆簡短摘要
