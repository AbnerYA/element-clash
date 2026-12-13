# 任務 B：把 v9 手牌區接入主遊戲（只改外觀，不改規則／JS 行為）

請閱讀並執行本檔。**不要開任何新 Notion、不要發佈、不要打開或檢視任何圖片檔**（含 png／jpg／webp，以及 HTML 裡的 `data:image`）。手牌素材只以文字路徑引用 `assets\ui_v9\cards\`（唯讀，不要改那些檔）。

**極重要（token／配額）：** 禁止一次讀取整份 `index-v4交叉分數版.html`。該檔約 4.0MB／8674 行，`<script id="sfx">`（約第 3536–4041 行）約 3.4MB 音效資料，整份讀入會爆配額。請用搜尋／分段讀取，只看：

- `<style>` 裡 `#control`、`#phase-bar`、`#player-hand`、`.card`、`#app.compact #player-hand` 相關規則
- `#view-game` 裡 `#control`／`#phase-bar`／`#act-row`／`#player-hand` 的 HTML（約 3448–3463 行附近）
- `ui-shell` 或 `game-driver` 裡**繪製手牌 DOM** 的函式（搜 `#player-hand`、`.card`、hand render），不要讀 `sfx`、`ai`、`qacore`、`qa-ui`、`bots`、也不要讀 `rules` 全文
- 對照檔：`設計稿_研發貿易_v9.html` 手牌區 CSS／HTML（約 1483–1793、2866–2930 行一帶，以 class 為準），以及 `assets\ui_v9\README.txt`

本任務假設任務 A 可能已改過同一主檔的研發／貿易外觀。請只動手牌／階段列相關區，避開 A 的貿易規則列與研發軌道，不要互相覆蓋。若發現衝突，只調整手牌選擇器權重，不要回滾 A。

## 目標

以 v9 為準，把主遊戲底部手牌區换成 card PNG 套圖＋依階級套框（單色／雙色／四色），底部元素圖示 1／2／無，手牌容器**全透明**（不要毛玻璃、不要實色木板或森林實心底）。選牌、出戰、張數上限等行為完全不變。

## 範圍內可改的檔

- 只准修改：`index-v4交叉分數版.html`（手牌／階段列相關 CSS，以及 render 手牌時為套圖所需的**最小** markup／class；邏輯不變）
- 只准引用（唯讀）：`assets\ui_v9\cards\card_*.png`、`assets\ui_v9\cards\frame_*.png`、`assets\ui_v9\README.txt`
- 對照（唯讀、勿改）：`設計稿_研發貿易_v9.html`

## 不要動

- 主檔以外任何檔（`engine\rules.js`、v3–v9 設計稿與備份、`_主檔_接v9前備份_*`、`_專案備份_*.zip`、`設計稿素材\` 原圖、`參考圖\`、既有 `assets\` 原檔）
- `assets\ui_v9\` 本身
- 研發區、貿易區、對戰棋盤、`#bid-board`／戰術區（交給任務 A 或維持現況）
- 本輪不要修：`judge()` 戰術判定外洩、動畫速度（`#btn-spd`）、終局圖表 60 分線、BGM ogg

## 必須保持不變的規則與行為

- 選牌、多選、出戰、手牌上限、階段切換、按鈕處理不變
- 不要新寫「補貨」「販售」文案；不要改 `TRACK_PRICE`
- 戰術仍在研發台下方（本任務不要去動）
- 手牌圖只換皮，不要改牌的元素資料或合法性檢查

## 要從 v9 移植的視覺（請用文字對 CSS，不要開圖）

1. **手牌尺寸與套圖**
   - v9：`.ed-hand-card` 為 **55.5×74px**（3:4），`.ed-hand-card-img` 為 `width/height:100%; object-fit:contain`。縮圖已按「顯示尺寸 ×2」做成 111×148，路徑：
     - `assets/ui_v9/cards/card_wind.png`
     - `assets/ui_v9/cards/card_earth.png`
     - `assets/ui_v9/cards/card_water.png`
     - `assets/ui_v9/cards/card_fire.png`
     - `assets/ui_v9/cards/card_windwater.png`
     - `assets/ui_v9/cards/card_earthfire.png`
     - `assets/ui_v9/cards/card_all.png`
   - v9 現況是整張 `card_*.png` 當牌面（圖內已含外框）。請依牌的階級套對應檔：單色→對應單元素卡，雙色→ `card_windwater.png`／`card_earthfire.png`，四色→ `card_all.png`。
2. **分階外框**
   - v9 class：`.ed-tier-single`／`.ed-tier-dual`／`.ed-tier-quad`（`::before` 深色底襯 inset 不同）。
   - `frame_single.png`、`frame_dual.png`、`frame_quad.png` 已同樣縮到 111×148，放在 `assets\ui_v9\cards\`。**v9 HTML 並未單獨引用這三張框**；優先對齊 v9 現況（整張 card PNG）。若改為「底圖＋框疊加」，必須對到同一 55.5×74 視覺，且透明區不可變黑。
3. **元素圖示 1／2／無**
   - v9：`.ed-hand-elem-slot` 疊在牌底深色空欄；單色 1 個圖示、雙色 2 個、四色不在欄內放 4 個元素（v9 四色卡為空欄／無 typ 圖示）。後寫覆蓋（約 1789–1793 行）把槽位改到 `bottom:2px`、高 20px、圖示 18×18，色值風 `#63d6b4`、地 `#cf8a3a`、水 `#4fa8ef`、火 `#f0603f`。
   - 請保持「1／2／無」這個規則，不要自創四色 4 圖示。
4. **手牌區全透明**
   - v9 後寫（約 1778–1787 行）：`.ed-bottom-hud-zone`、`.ed-hand-cards-tray` 為 `background:transparent`，不要毛玻璃、不要實色填底、不要再套森林 JPG。地圖／既有對戰底（`assets/bg_map_ring.png` 在 `#battle-ring`）從透明手牌區透出即可。
   - 可保留 v9 的細金框（`border:1px solid #c49b52`）與階段列透明處理。
5. **已選狀態**
   - v9：上浮 `translateY(-2px)` ＋金光，不要用文字 `scale()`。主檔既有 `.card:active{transform:scale(.95)}` 是舊互動，不要再把它加到文字上，也不要用 scale 去縮手牌以塞進 390×844。

主檔現況：`#player-hand` 為 8 列 grid、`.card` 比例 5/7，`#app.compact` 時手牌 `aspect-ratio:1/1.1`（約 352、426 行）。請改向 v9 的 55.5×74 與橫向排列靠攏，並在 390×844、不捲動的前提下放下手牌（v9 底部 HUD 高 128px）。新增可見文字 ≥9px。`#app` 根字級 clamp 下限是 8px，不要靠它把新手牌標籤縮到 9px 以下。

只做定向修補，禁止整檔重寫。

## 驗收

- 遊戲能載入，主控台沒有新的錯誤
- 可實際選手牌、取消選取、出戰／相關階段操作，行為與改前相同
- 390×844 截圖中，手牌區應對齊 v9：PNG 套圖、分階外框、元素圖示 1／2／無、容器全透明；不要出現木板或毛玻璃底板
- 不要引入「補貨」「販售」；不要改價格或研發／貿易規則列
- 交貨時寫短說明：改了哪些 selector、各階級對應哪張 `assets\ui_v9\cards` 圖。不要打開原素材圖。