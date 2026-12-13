# 任務：把 v10 設計稿接回主遊戲（只改切片，主控接回）

## 目標（一句話）
把 `設計稿_v10\` 的 v10 設計層接進主檔 `index-v4交叉分數版.html`。你只改切片，主控用腳本把切片接回主檔。

## ABEN 原話（逐字）
「左右不影响 都可以
放进游戏」

## 只能讀的檔
- 本任務檔 `_任務單\task_v10_integrate.md`
- `_暫存小檔\v10_integrate\css_slice.css`（主檔 `<style>` 尾段，主檔行 1710–3510，唯讀上下文）
- `_暫存小檔\v10_integrate\body_line.html`（主檔 `<body>` 那一行）
- `_暫存小檔\v10_integrate\ed-min-type_list.txt`（v10 靜態匯出時被標成 `.ed-min-type` 的元素清單）
- `設計稿_v10\ed-v10.css`（v10 設計層）
- `設計稿_v10\交付與接回說明.txt`（v10 接回說明）

## 只能改的檔
- `_暫存小檔\v10_integrate\css_slice.css`：只在 `/*==== BEGIN EDIT v10 ====*/` 與 `/*==== END EDIT v10 ====*/` 之間新增內容。標記行本身和標記以外的內容都不要動。
- `_暫存小檔\v10_integrate\body_line.html`

## 禁止碰的檔
- 主檔 `index-v4交叉分數版.html`、`sfx_data.js`、`engine\`、`assets\`、`設計稿_v10\`、備份
- 不要讀主檔整份，不要打開 `sfx_data.js`，不要打開圖片

## 要做的事（依 `設計稿_v10\交付與接回說明.txt`）
1. 城牆素材：已由主控複製到 `assets\ed-lower-wall.webp`（99,028 B，780×325）。`ed-v10.css` 裡的 `url("ed-lower-wall.webp")` 在主檔中要改成 `url("assets/ed-lower-wall.webp")`。ABEN 已同意保留現有城牆圖（含左右方向），不要換圖。
2. 根節點類別：`設計稿_v10\ed-v10.css` 的規則都限定在 `.ed-v10`。把 `body_line.html` 的 `<body>` 加上 `class="ed-v10"`。
3. 把 `ed-v10.css` 的設計層放到主檔樣式最後（即切片的 EDIT 區內）。
4. 移除下方綠色漸層：主檔 `#view-game` 的不透明綠色漸層（切片內約主檔 2764 行）與 `#view-game::before` 的暗角，由 v10 的 `.ed-v10 #view-game` / `.ed-v10 #view-game::before` 規則覆蓋。
5. 上方對手座位 `#seat-top` 總高 54px（v10 規則）。
6. 手牌區透明：`#control`、`#phase-bar`、`#act-row`、`#player-hand` 全透明、無框（v10 規則）。
7. 動態最小字級：`.ed-min-type` 是靜態匯出時補上的類別，動態渲染（renderSeat / renderBid 等）不會有這個類別。請改用等效的精準 CSS 字級規則（最小 9px），參考 `ed-min-type_list.txt`。不要改 JS。

## 驗收條件
- 地圖環 `#battle-ring` 的位置、尺寸、背景不變：不可拉伸、不可移動地圖美術（路線會變）。
- 下方背景顯示 `assets/ed-lower-wall.webp`，`100% auto` 等比，不拉伸。
- 手牌區容器透明、無框、無外框陰影。
- 上方對手座位 54px。
- 可見文字最小 9px；不新增 `transform:scale()`；不加全域 `:root`。
- 不帶入 `ed-v10.css` 最後那條關閉動畫的規則（`animation:none` / `transition:none`），遊戲需要動畫。
- 不改規則：`TRACK_PRICE`、戰術在研發台下、不新增「補貨」「販售」。
- 不用靜態設計稿 HTML 覆蓋主檔。

## 禁止
- 自己截圖、開瀏覽器、反覆自檢重讀
- 讀範圍外檔案
- 建 Notion 卡、對外發文
- 額度約 500K token 以內

## 改完一次就停
回一段不超過 5 行的摘要：在 EDIT 區新增了什麼、body 怎麼改、最小字級用了哪些選擇器。