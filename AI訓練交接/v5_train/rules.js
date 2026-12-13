
/* =========================================================
   元素爭霸 v2 — 規則核心（純邏輯，不碰畫面）
   - 所有決策用 generator 交出：yield {t:'ask', p, kind, opts, ctx}，由驅動器回填選項索引
   - 所有可見事件用 yield {t:'ev', ...}，畫面可以依序播動畫；機器人對打時直接略過
   - 同種子＋同選擇 → 結果完全相同
   ========================================================= */
(function(root){
'use strict';

/* ---------- 設定表：數值與「規則文字沒寫死」的做法，集中在這裡改 ---------- */
var CONFIG={
  WIN:60, HAND_CAP:8, DECK_EACH:15, PRICE_MIN:1, PRICE_MAX:10, PRICE_START:2,
  STOCK:4, RECRUIT:5, CUP:2, MAX_ROUNDS:60,
  START_SCORE:[3,4,5,6],   /* 2026-12-09 由 2/4/6/7 改 3/4/5/6 */ DRAFT_FILL:[3,3,4,5],
  ARMY:{wind:{p:6,n:1},earth:{p:4,n:2},water:{p:3,n:3},fire:{p:2,n:5}},
  COUNTER_SELF:false,  // 舊開關（COUNTER_OFFENSE 為 false 時不生效）
  COUNTER_OFFENSE:false, // 新軍隊不再主動克制敵軍（不丟別人武力片）
  COUNTER_BACK:true,   // 新軍隊僅判定是否被對面軍隊克制：若被克制，自己這支 −1 片
  TOWER:{outer:{hp:10,rw:5},mid:{hp:15,rw:10},inner:{hp:20,rw:15}},   // 由外到內；可只留 outer＋inner 變回兩塔
  RESEARCH_COST:4, RESEARCH_NEED:2, RESEARCH_STEPS:2, TRACK_END:5, END_BONUS:6,   // 外交軌到 5★（第三個技能在 5★）
  SP_COUNTER:1, SP_COUNTER_MAX:4, SP_TOWER:2, SP_TOWER_MAX:2, SP_TOWER_BID:0, BID_TACTIC:true, OPEN_BID:true, BID_SELL:false,   // 外交＋隊長合併競標；得標時出價牌放回不賣   // BID 模式：摧毀或被摧毀，每座塔雙方各 +1 戰略點（無上限）
  TACTIC_HOLD:2, TACTIC_COST:{up:1,learn:2,swap:3}, PUBLIC_TACTICS:2,
  KEEP_MAX:99, METEOR_DMG:5, FORT_HEAL:[3,6,6], RAID_DMG:[2,2,2],
  /* 文字待確認的做法（規則草案第十節） */
  TARGET_ANY_OPPONENT:false,  // 暗影刺客／竊盜者／召喚師的「目標對手」＝出戰那條線對面的玩家（堡壘＝左右鄰居）；true＝任何對手
  HAND_PICK_RANDOM:true,      // 棄／拿對手手牌＝隨機（手牌是蓋著的）
  AMBUSH_ZONE_IS_LANE:true,   // 長征騎士的「戰區」＝戰線；「任意戰區」＝你的兩條戰線
  AMBUSH_MOVE_AS_OWN_PIECE:true, // 長征騎士 III 搬過來的片＝本軍多 1 片（用本軍武力）
  RAID_CHAIN_ONCE:true,       // 神射手 III 摧毀後只再發動 1 次
  MARKET_LOCK_ALL:true,       // 後勤 III 封市＝所有人（含自己）到你下回合前不能交易
  WIND4_ALL_ARMIES:true, WIND4_BONUS:3, // 燎原（火 5★）：你所有軍隊每次跑分 +3（false＝只有火軍）
  EARTH4_MIN_DMG:1,           // 地脈（draw）：只要一擊造成 ≥1 傷害就抽 1 張（每回合 1 次）
  EARTH4_MAX_DMG:3,           // 地脈（low 舊模式）：一擊傷害 ≤N（含被擋光）就抽 1 張
  SPRING_ALL:true,            // 泉湧：所有屬性買 −N／賣 +N（false＝只有 💧）
  FLOOD_TRADE:1,              // 洪流：傭兵貿易階段可交易幾次
  FLOOD_END_PICK:1, FLOOD_DIFF_EL:false, // 洪流：回合結束從傭兵貿易軌任意拿 1 張（各軌最左邊）
  WIND2_IGNORE:1,             // 灼熱：無視幾點防禦
  SELL_DROP:2,                // 賣 1 張，該屬性價格 −N
  SPRING:1, SPRING_BUY:1,   // 泉湧：賣 +SPRING、傭兵貿易付款每張 −SPRING_BUY
  HOLD_POINTS:4,
  EARTH6_INNER:2,             // 不朽：每條前線還沒推到你防禦塔的線 +N（0＝舊版：每座塔 +1）
  KEEP_BONUS:0, KEEP_STRIKES:2, // 炎座：堡壘軍隊不額外 +1，每回合每支跑 2 個武力片
  FLOOD_PICK:false,
  FLOOD_DISCARD:false,         // 洪流：回合開始時從棄牌堆拿 1 張（選屬性）            // 洪流：準備階段招募區有 💧 時再拿 1 張 💧                   // 泉湧：💧 買價 −N／賣價 +N
  METEOR_KILL_BONUS:0,        // 雷爆摧毀塔時不再額外加分（原 +2）
  FLOOD_MODE:'none',          // 洪流：full＝+1💧且可當任意賣；noany＝只有+1💧；cap6＝當任意賣只限價格≤6；sellonly＝只有當任意賣
  WIND6_MODE:'keep',          // 炎座：keep＝堡壘駐軍；gale＝所有軍隊武力再+1；twice＝每支軍隊跑分兩次
  EARTH4_MODE:'draw',        // 地 3★：draw＝地脈（只要受傷害 ≥EARTH4_MIN_DMG 就抽 1 張，每回合 1 次）；low＝舊版（≤3 抽）；rock＝磐石
  METEOR_ANY_TOWER:false,     // false＝雷爆只能打左右鄰居朝向你的最高地（最多 2 個選擇）
  CUP_LIMIT_PER_WAR:1,        // 每個開戰階段最多用 1 份雷印（1 片 ×2）
  HEART_ONLY_RESEARCH:false,  // 纏印只在「外交行動」到達 ★ 時給（出戰、演練推進不給）
  HEART_PER_TURN:99, HEART_CUPS:1,   // 纏印（風 2★）：每完成 3★ 以上 +1 雷印          // 纏印每回合最多給幾份
  /* 實驗用（預設全關，不影響現行規則） */
  X_STEP_SCORE:0,    // 外交行動每前進 1 格 +N 分
  X_RES_SP:0,        // 外交行動 +N 技能點（另計上限 X_RES_SP_MAX）
  X_RES_SP_MAX:4,
  X_FIRST_STAR:0,    // 每條軌每個 ★ 第一個到達的人 +N 分
  X_TECH_POWER:false,// 該屬性軌 4★ 起軍隊武力 +1、6★ 起 +2
  X_RES_TOKEN:false, // 外交後：你該屬性的一支在場軍隊再放 1 枚新軍隊標記
  X_RES_DRAW:0,      // 外交後抽 N 張
  X_WAR_STEP:0,      // 出戰推進外交軌幾格（現行 0：出戰不推外交軌）
  X_WAR_NO_STAR:true, // 出戰推進不能踏上 ★ 格（2/4/6★ 只能用外交拿）—— 已採用
  NO_TACTICS:false,
  TACTIC_OFF:{},     // 測試用：拿掉指定隊長，例如 {raid:1}  // 測試用：關掉隊長（準備階段不能學）
  FIRST6_PRICE:true,  // 每條軌 6★ 上的得分片：第一個到達的人得「當時該屬性市價」分
  MARKET_MOVE:null,   // 例：{lowMax:5,low:{buy:2,sell:1},high:{buy:1,sell:2}}＝市價 1–5 買後 +2、賣後 −1；6–10 買後 +1、賣後 −2
  TRADE_TAX:null,     // 例：{buyAt:5,sellAt:5,n:2}＝市價 ≤5 買 +2、≥5 賣 −2
  WAR_COUNTER_UP:false, // 出戰後「克制這個屬性的屬性」市價 +1（已取消）
  BID:true,           // 外交改成競標（外交卡 15 張；行動只剩出戰；戰略點只從外交卡拿）
  BID_SHOW:4,         // 戰略台翻開幾張
  FIRST_LEARN_COST:1, // 第一張隊長的學習費用
  TRACKS:true,        // 傭兵貿易軌：牌庫／招募區／市價拿掉，40 張牌全在 4 條屬性軌上（傭兵貿易階段＝拿牌＋傭兵貿易）
  HAND_CAP_TRACKS:6,  // 傭兵貿易軌版手牌上限；超過要棄，棄的牌賣回軌道（得那格格子價）
  RSTAGE1:5, RSTAGE2:10, // V4 三梯次：Ⅰ前期 #1–5、Ⅱ中期 #6–10、Ⅲ後期 #11–15
  FRONT:true,         // 戰線拔河：高地共用，前線推進／退回，血條每段重置
  FRONT_HP:[[8,8],[15,10],[20,15]],   // 各段 [防守方, 進攻方] 血量（第 0 段高地雙方都 10）：防守方較厚
  FRONT_RW:[8,15,20],                   // 首次推過高地／防禦塔／堡壘的獎勵
  FRONT_SELL:[0,0,1,2],                 // 佔領方：佔領對方防禦塔（前線到堡壘）每條線賣出 +1；攻破堡壘再 +1（累計 +2）
  FRONT_BUY:false, FRONT_BUY3:0,        // 已移除：原被佔領方拿第 3 張 −2 規則
  BID_MIN:2,
  CLAIM_PRICE:{card:2,learn:2,up:1,swap:1},   // 得標定價（張）：超過的每張賣出 1 次          // 外交出價最少 2 張
  TAC_BORROW:true,    // 2026-11-28 出戰時三選一：自己隊長／場上隊長（I 階付 1 分，金幣累積在卡上）／他人隊長（照階數付分，需對方同意）
  TAC_POT_INIT:0,     // 2026-12-01 移除隊長起始 2 分（回歸 0 起跳，由借用累積）
  STRIKE_ORDER:true,  // 2026-11-28 開戰：自己選先打哪條線，火盃在打那條線時才問
  BID_REQ:true,       // 2026-11-28 外交需求制：付所需資源＋多出資源；比多出張數
  BID_PTS:true,       // 可加金幣片：先比價值，同價值再比金幣
  SPENT_DELAY:true,
  FRONT_INCOME:false, // 已凍結為 0（原回合開始：每條線推進 1／2／3 層各 +1／+2／+3 分）
  SELL_MUL:1, TAKE1_MUL:1, TAKE1_FIX:null, TAKE1_SLOT:true, TAKE2_FREE:true,  // 傭兵貿易：拿 1 張得該格價＋泉湧＋推線賣出加成；拿 2 張免費；拿 3 張只付第 3 張格子價
  V4_CROSS:true,      // V4 交叉金幣版：破塔減聲望、開局隊長二選一＋5 張聖物洗在底部
  RELIC_SP_SELL:1,       // 12/11 Aben：換聖物時，多的戰略點每點可折抵 1 分（可多點）；0＝關閉
  RELIC_TURN_DISC:false, // 暫時取消聖物每回合自動 −1 分減免（改回 true 即可恢復）
  TACTIC_REMOVE:0,    // 開局不移除隊長（8 張全數發給 4 位玩家各 2 張選 1 張留下）
  START_TAC_DRAFT:true, // 開局抽完資源牌後，每人發 2 張隊長選 1 張留下，剩餘 4 張放隊長區與牌庫頂
  TEST_MODE:true,     // 2026-12-10 預設開（現行規則）。測試模式：① 外交後兩個隊長皆可選 ② 聖物改於出戰階段兌換（不需先外交）
  TEST_MODE2:true,    // 2026-12-10 預設開（現行規則）。測試模式2：外交 3★火「炎座」移除，改為「鬥火」（派軍隊出戰時獲得 1 戰略點，不限次數）
  SNATCH_MODE:false,  // 2026-12-11 搶標模式（測試）：搶標時立即付被搶者 2 分或任 1 張手牌，並立刻得標結算外交卡；傭兵貿易軌移除最左 1 元格（每軌 12 格）
  SNATCH_START:[3,3,3,3]   // 2026-12-11 搶標模式的起始分（Aben 指定；正式規則仍用 START_SCORE）
};
/* 外交卡：m＝主要效果 one(el,+2) / two(els,各+1) / any(任選 2 軌各+1)；sp 戰略點；cup 火盃；
   r＝出價規則：x2(該屬性每張算 2) half(每張算 ½) pair(每 2 張算 3) four(每組四色算 8) */
/* 外交卡：pt＝送分、cup＝火盃；出價規則 x2／half／combo(a＋b＝3)／four(四色＝8) */
function _one(el,n,pt,cup,ex,any){return {m:'one',el:el,n:n,ex:ex?BEATS[el]:null,any:any||0,sp:0,pt:pt,cup:cup,r:[['x2',el],['x2',BEATS[el]],['half',BEATEN_BY[el]]]}}
function _three(a,b,c,pt,cup){return {m:'three',els:['wind','earth','water','fire'],sp:0,pt:pt,cup:cup,r:[['combo',a,b],['combo',b,c]]}}
function _any(n,pt,cup){return {m:'any',n:n,sp:0,pt:pt,cup:cup,r:[['four']]}}
var BEATS={wind:'earth',earth:'water',water:'fire',fire:'wind'};      // 風克地…
var BEATEN_BY={earth:'wind',water:'earth',fire:'water',wind:'fire'};  // 被誰克
function _tri(a,b,c,pt,cup){return {m:'three',els:[a,b,c],sp:0,pt:pt,cup:cup,r:[['combo',a,b],['combo',b,c]]}}
/* 2026-12-05 V4 工作表4（紅字更新版）15 張外交卡：總計 39 外交格、4 雷印
   Ⅰ前期 #1–5（#5 改任選+2 / 雙火+2分）、Ⅱ中期 #6–10（#10 改雙火+2分）、Ⅲ後期 #11–15（#11–14 改單色+2 任選+1，#15 改雙水+2分） */
var RCARDS=[null,
 _one('wind',2,0,0),  _one('water',2,0,1), _one('earth',2,0,0), _one('fire',2,0,1),  _any(2,0,0),
 _tri('wind','earth','water',0,0), _tri('earth','water','fire',0,0), _tri('water','fire','wind',0,0), _tri('fire','wind','earth',0,0), _any(2,0,1),
 _one('earth',2,0,0,0,1), _one('fire',2,0,0,0,1),  _one('water',2,0,0,0,1), _one('wind',2,0,0,0,1),  _any(3,0,1)];
/* 2026-12-05 V4 工作表4（紅字更新版）資源成本：所需資源（顏色）＋所需金幣 */
var RREQ=[null,
 [['fire','wind'],0],  [['fire','water'],0],  [['fire','earth'],0], [['fire','fire'],0],  [['fire','fire'],2],
 [['water','earth'],0],[['water','water'],0], [['water','fire'],0], [['water','wind'],0], [['fire','fire'],2],
 [['earth','earth'],0],[['earth','fire'],0],  [['earth','water'],0],[['earth','wind'],0], [['water','water'],2]];
RCARDS.forEach(function(rc,k){if(rc){rc.req=RREQ[k][0];rc.reqPts=RREQ[k][1]}});
/* 一組出價牌（屬性張數）在某張外交卡上值多少（取最佳組合） */
var BID_FLAT=false;
function bidValue(id,cnt){
  if(BID_FLAT){var t=0;for(var k in cnt)t+=cnt[k]||0;return t}
  if(cnt.all){var bb=0;ELS.forEach(function(el){var c2=Object.assign({},cnt);c2.all--;c2[el]=(c2[el]||0)+1;bb=Math.max(bb,bidValue(id,c2))});return bb}
  var wa=cnt.wa||0,ef=cnt.ef||0;
  if(wa||ef){var bb=0;for(var a=0;a<=wa;a++)for(var b=0;b<=ef;b++)bb=Math.max(bb,bidValue0(id,{wind:cnt.wind+a,water:cnt.water+wa-a,earth:cnt.earth+b,fire:cnt.fire+ef-b}));return bb}
  return bidValue0(id,cnt);
}
function bidValue0(id,cnt){
  var r=RCARDS[id].r,mul={wind:1,earth:1,water:1,fire:1},combos=[],four=false;
  r.forEach(function(x){if(x[0]==='x2')mul[x[1]]=2;else if(x[0]==='half')mul[x[1]]=.5;else if(x[0]==='combo')combos.push([x[1],x[2]]);else four=true});
  function base(c){var v=0;ELS.forEach(function(el){v+=c[el]*mul[el]});return v}
  function withCombo(c,k){if(k>=combos.length)return base(c);var a=combos[k][0],b=combos[k][1],best=0,m=Math.min(c[a],c[b]);
    for(var s=0;s<=m;s++){var d=Object.assign({},c);d[a]-=s;d[b]-=s;best=Math.max(best,s*3+withCombo(d,k+1))}return best}
  if(!four)return withCombo(cnt,0);
  var best=0,maxS=Math.min(cnt.wind,cnt.earth,cnt.water,cnt.fire);
  for(var s=0;s<=maxS;s++){var c={};ELS.forEach(function(el){c[el]=cnt[el]-s});best=Math.max(best,s*8+base(c))}
  return best;
}
function cntOf(cards){var c={wind:0,earth:0,water:0,fire:0,wa:0,ef:0,all:0};cards.forEach(function(x){c[kindOf(x)]++});return c}

var ELS=['wind','earth','water','fire'];
var SEATS=['bottom','left','top','right'];                            // 順時針
var TACTIC_IDS=['guerrilla','plunder','hold','investigate','fort','raid','ambush','muster'];
var TNAME={guerrilla:'暗影刺客',plunder:'竊盜者',hold:'十字軍',logistics:'後勤',drill:'演練',investigate:'戰略家',fort:'牧師',raid:'神射手',ambush:'長征騎士',muster:'召喚師'};
/* V4 聖物卡（共 5 張）：洗勻放在隊長牌庫底部；所需 1 戰略點 + 9 分（減金幣片；多的戰略點每點折抵 RELIC_SP_SELL 分），可賣 0~2 張對應資源折抵金幣（超出不找零） */
var RELICS={
  relic_ww:  {id:'relic_ww',  relic:true,n:'疾風聖物',sell:['wind','wind'],  goalCut:11,spCost:1,scoreCost:9},
  relic_we:  {id:'relic_we',  relic:true,n:'嵐岩聖物',sell:['wind','earth'], goalCut:10,spCost:1,scoreCost:9},
  relic_wa:  {id:'relic_wa',  relic:true,n:'潮風聖物',sell:['wind','water'], goalCut:9, spCost:1,scoreCost:9},
  relic_ea1: {id:'relic_ea1', relic:true,n:'沃土聖物',sell:['earth','water'],goalCut:8, spCost:1,scoreCost:9},
  relic_wf:  {id:'relic_wf',  relic:true,n:'烈風聖物',sell:['wind','fire'],  goalCut:8, spCost:1,scoreCost:9}
};
var RELIC_IDS=['relic_ww','relic_we','relic_wa','relic_ea1','relic_wf'];   /* 12/11 Aben：移除與沃土重複的泉岩聖物 */
function isRelic(id){return !!(id&&RELICS[id])}
var SKILL={wind:{2:'纏印',3:'蓄雷',5:'雷爆'},earth:{2:'岩壁',3:'地脈',5:'不朽'},water:{2:'擬態',3:'泉湧',5:'洪流'},fire:{2:'灼熱',3:'炎座',5:'燎原'}};
var TOP_STAR=5,STAR_AT={2:2,4:3,6:5};   /* 技能在 2★／3★／5★（程式裡仍用 has(p,el,2/4/6) 代表基礎／進階／終局） */

/* ---------- 亂數 ---------- */
function rng(seed){var a=seed>>>0;return function(){a=(a+0x6D2B79F5)>>>0;var t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296}}
function shuffle(arr,r){for(var i=arr.length-1;i>0;i--){var j=Math.floor(r()*(i+1)),x=arr[i];arr[i]=arr[j];arr[j]=x}return arr}

function elOf(card){return card>=100?elsOf(card)[0]:ELS[Math.floor(card/CONFIG.DECK_EACH)]}
/* ---------- 傭兵貿易軌：牌號 100＋軌×10＋格；第 8～10 格是雙色牌（風or水＝wa、地or火＝ef） ---------- */
var TRACK_PRICE_BASE=[1,1,1,1,2,2,2,3,3,3,4,4,5];var TRACK_PRICE=TRACK_PRICE_BASE.slice();var TRACK_OFF=0;
/* 搶標模式：每軌移除最左 1 元格（12 格）；原地改寫陣列，讓 API／介面共用同一參照 */
function setTrackPrice(snatch){var src=snatch?TRACK_PRICE_BASE.slice(1):TRACK_PRICE_BASE;TRACK_PRICE.length=0;src.forEach(function(v){TRACK_PRICE.push(v)})}
var DUAL={wa:['wind','water'],ef:['earth','fire'],all:['wind','earth','water','fire']};
var KINDS=['wind','earth','water','fire','wa','ef','all'];
function kindOf(c){if(c<100)return ELS[Math.floor(c/CONFIG.DECK_EACH)];var N=TRACK_PRICE.length,t=Math.floor((c-100)/N),sl=(c-100)%N;if(sl<N-3)return ELS[t];if(sl===N-1)return 'all';return (t===0||t===2)?'wa':'ef'}
function elsOf(c){var k=kindOf(c);return DUAL[k]||[k]}
function canBe(c,el){return elsOf(c).indexOf(el)>=0}
function trackLow(G,el){var t=G.tracks[el];for(var sl=0;sl<TRACK_PRICE.length;sl++)if(t[sl]>=0)return sl;return -1}
function trackPrice(G,el){if(!G.tracks)return G.market[el].price;var sl=trackLow(G,el);return sl<0?0:TRACK_PRICE[sl]}
function maxTrackPrice(G){var m=0;ELS.forEach(function(el){m=Math.max(m,trackPrice(G,el))});return m}
function trackCount(G,el){return G.tracks[el].filter(function(c){return c>=0}).length}
function dualOn(G,el){return G.tracks[el].filter(function(c){return c>=0&&kindOf(c)!=='all'&&DUAL[kindOf(c)]}).length}
function allOn(G,el){return G.tracks[el].filter(function(c){return c>=0&&kindOf(c)==='all'}).length}
function topEmpty(G,el){var t=G.tracks[el];for(var sl=TRACK_PRICE.length-1;sl>=0;sl--)if(t[sl]<0)return sl;return -1}
/* 放回去哪條軌：雙色牌挑格子價高的那條（同一軌雙色牌最多 3 張） */
function returnTarget(G,c){var best=null,bp=-1;elsOf(c).forEach(function(el){var sl=topEmpty(G,el);if(sl<0)return;var kk=kindOf(c);if(kk==='all'?allOn(G,el)>=1:(DUAL[kk]&&dualOn(G,el)>=2))return;if(TRACK_PRICE[sl]>bp){bp=TRACK_PRICE[sl];best=el}});
  if(!best)elsOf(c).forEach(function(el){if(!best&&topEmpty(G,el)>=0)best=el});return best}
function sellGain(G,p,c){var el=returnTarget(G,c);return el?TRACK_PRICE[topEmpty(G,el)]*G.C.SELL_MUL+(has(p,'water',4)?G.C.SPRING:0)+frontSellBonus(G,p):0}
function returnCard(G,c){var el=returnTarget(G,c);if(!el)throw new Error('軌道沒有空位 '+c);var sl=topEmpty(G,el);G.tracks[el][sl]=c;return {el:el,slot:sl,price:TRACK_PRICE[sl]}}
function takeTrack(G,el){var sl=trackLow(G,el);var c=G.tracks[el][sl];G.tracks[el][sl]=-1;return c}
function discardCard(G,c){if(G.C.TRACKS)returnCard(G,c);else G.discard.push(c)}
/* 拿牌（無人防守、摧毀塔、隊長…）：選一條軌，從最便宜那格拿；diffEl=true 時每次必選不同軌 */
function* drawPick(G,p,n,kind,maxPrice,diffEl){
  if(!G.C.TRACKS){draw(G,p,n);if(kind==='deck')yield {ev:'take',p:p.i,from:'deck'};return}
  var used={};
  for(var k=0;k<n;k++){var o=[];ELS.forEach(function(el){if(diffEl&&used[el])return;var sl=trackLow(G,el);if(sl>=0&&(!maxPrice||TRACK_PRICE[sl]<=maxPrice))o.push({el:el,card:G.tracks[el][sl],kind:kindOf(G.tracks[el][sl])})});
    if(!o.length)return;var x=o[o.length>1?yield {t:'ask',p:p.i,kind:kind||'trackPick',opts:o,max:maxPrice,step:k+1,total:n,diffEl:!!diffEl}:0];
    used[x.el]=1;var c=takeTrack(G,x.el);p.hand.push(c);yield {ev:'take',p:p.i,card:c,from:'track',el:x.el,why:kind}}
}
function nb(i){return [(i+3)%4,(i+1)%4]}           // 鄰座：[左手邊, 右手邊]（以座位順時針）
function laneKey(a,b){return Math.min(a,b)+'-'+Math.max(a,b)}

/* =========================================================
   建立一局
   ========================================================= */
function newGame(seed,cfg){
  var C=Object.assign({},CONFIG,cfg||{});X_OFF=C.X_OFF||{};BID_FLAT=!!C.BID_FLAT;setTrackPrice(!!C.SNATCH_MODE);if(C.SNATCH_MODE&&C.SNATCH_START)C.START_SCORE=C.SNATCH_START.slice();
  var r=rng(seed||1);
  var rawTacs=shuffle(TACTIC_IDS.filter(function(t){return !(C.TACTIC_OFF||{})[t]}),r);
  var removedTacs=[];
  var useStartTac=!!(C.START_TAC_DRAFT&&!C.NO_TACTICS&&rawTacs.length>=8);
  if(!useStartTac&&C.V4_CROSS&&C.TACTIC_REMOVE>0){removedTacs=rawTacs.splice(0,Math.min(C.TACTIC_REMOVE,Math.max(0,rawTacs.length-C.PUBLIC_TACTICS)))}
  var relicPile=C.V4_CROSS?shuffle(RELIC_IDS.slice(),r):[];
  var G={C:C,r:r,seed:seed,cfgIn:cfg||{},hist:[],first6:{},round:1,turn:0,over:false,winner:-1,log:[],stats:mkStats(),
    deck:[],discard:[],recruit:[],market:{},tacticDeck:useStartTac?[]:rawTacs.concat(relicPile),startTacs:useStartTac?rawTacs:[],relicPile:useStartTac?relicPile:[],removedTactics:removedTacs,publicTactics:[],relicDisc:[],
    players:[],lanes:{},marketLockBy:-1,first:0,order:[],rdeck:[],rdisp:[],rdiscard:[]};
  for(var c=0;c<4*C.DECK_EACH;c++)G.deck.push(c);
  shuffle(G.deck,r);
  ELS.forEach(function(el){
    var st=[];for(var i=G.deck.length-1;i>=0&&st.length<C.STOCK;i--)if(elOf(G.deck[i])===el){st.push(G.deck[i]);G.deck.splice(i,1)}
    G.market[el]={price:C.PRICE_START,stock:st};
  });
  if(C.TRACKS){G.deck=[];ELS.forEach(function(el){G.market[el]={price:0,stock:[]}});G.tracks={};
    ELS.forEach(function(el,t){G.tracks[el]=[];for(var sl=0;sl<TRACK_PRICE.length;sl++)G.tracks[el].push(100+t*TRACK_PRICE.length+sl)});
    G.startPool=[];ELS.forEach(function(el){var o=TRACK_OFF;G.startPool.push(G.tracks[el][o],G.tracks[el][o+1]);G.tracks[el][o]=-1;G.tracks[el][o+1]=-1});shuffle(G.startPool,r)}
  for(var i=0;i<4;i++){
    var towers={};nb(i).forEach(function(n){towers[n]={};Object.keys(C.TOWER).forEach(function(k){towers[n][k]=C.TOWER[k].hp})});
    G.players.push({i:i,seat:SEATS[i],order:0,score:0,winGoal:C.WIN,cups:0,sp:0,spCounter:0,spTower:0,hand:[],
      tech:{wind:0,earth:0,water:0,fire:0},tactics:[],relics:[],towers:towers,keep:[],
      flags:{earth4Used:false,fire4Used:0,fortUntil:false,usedTacs:{}}});
  }
  for(var a=0;a<4;a++){var b=(a+1)%4,k=laneKey(a,b),sides={};sides[a]={armies:[],crushed:false};sides[b]={armies:[],crushed:false};G.lanes[k]={key:k,a:a,b:b,sides:sides,front:{pos:0,hp:{},first:{},dead:-1}};G.lanes[k].front.hp[a]=C.FRONT_HP[0][0];G.lanes[k].front.hp[b]=C.FRONT_HP[0][0]}
  G.first=Math.floor(r()*4);
  for(var o=0;o<4;o++){var pi=(G.first+o)%4;G.order.push(pi);G.players[pi].order=o+1}
  if(useStartTac){
    for(var t0=0;t0<C.PUBLIC_TACTICS;t0++)G.publicTactics.push(null);
    G.tacPot=G.publicTactics.map(function(){return 0});G.relicDisc=G.publicTactics.map(function(){return 0});
  }else{
    for(var t=0;t<C.PUBLIC_TACTICS;t++)G.publicTactics.push(G.tacticDeck.shift());G.tacPot=G.publicTactics.map(function(id){return id&&!isRelic(id)?(C.TAC_POT_INIT||0):0});G.relicDisc=G.publicTactics.map(function(){return 0});
  }
  if(C.BID){
    if(C.RSTAGE2){var st1=[],st2=[],st3=[];for(var q=1;q<RCARDS.length;q++)(q<=C.RSTAGE1?st1:(q<=C.RSTAGE2?st2:st3)).push(q);shuffle(st1,r);shuffle(st2,r);shuffle(st3,r);G.rdeck=st3.concat(st2,st1)}
    else{var s1=[],s2=[];for(var q2=1;q2<RCARDS.length;q2++)(q2<=C.RSTAGE1?s1:s2).push(q2);shuffle(s1,r);shuffle(s2,r);G.rdeck=s2.concat(s1)}
    /* 外交卡分三梯次：Ⅰ前期 #1–5 → Ⅱ中期 #6–10 → Ⅲ後期 #11–15（從尾端翻）；不自動排序，缺哪格補哪格 */
    for(var d=0;d<C.BID_SHOW;d++)G.rdisp.push({id:G.rdeck.pop(),bid:null})
  }
  G.players.forEach(function(p){p.marker=-1;p.learned=0});
  return G;
}
function mkStats(){return {deploys:{},research:0,trades:0,strikes:0,dmg:0,destroyed:0,counters:0,undefended:0,skillsTaken:[],tactUse:{},src:[{},{},{},{}],goalSrc:[{},{},{},{}]}}

/* =========================================================
   小工具：牌、金幣、價格
   ========================================================= */
function total(p,G){return p.score+p.cups*G.C.CUP}
function crossProg(p,G){return total(p,G)+(G.C.WIN-(p.winGoal!=null?p.winGoal:G.C.WIN))}
function addScore(G,p,d,why){
  if(!d)return;
  if(d<0){d=-Math.min(-d,p.score);if(!d)return}
  p.score+=d; var s=G.stats.src[p.i]; s[why]=(s[why]||0)+d;
  checkWin(G,p);
}
function reduceGoal(G,p,n,why){
  if(!n||n<=0)return;
  var cur=p.winGoal!=null?p.winGoal:G.C.WIN;
  var cut=Math.min(cur,n);
  p.winGoal=cur-cut;
  if(why&&G.stats.goalSrc){var gs=G.stats.goalSrc[p.i];gs[why]=(gs[why]||0)+cut}
  checkWin(G,p);
}
function checkWin(G,p){var goal=p.winGoal!=null?p.winGoal:G.C.WIN;if(!G.over&&total(p,G)>=goal){G.over=true;G.winner=p.i}}
function gainCup(G,p,why){p.cups++;var s=G.stats.src[p.i];s.cup=(s.cup||0)+G.C.CUP;checkWin(G,p)}
function gainSP(G,p,kind){
  if(G.C.BID){if(kind!=='tower')return 0;p.sp+=G.C.SP_TOWER_BID;var st=G.stats.src[p.i];st.spGain=(st.spGain||0)+G.C.SP_TOWER_BID;return G.C.SP_TOWER_BID}
  if(kind==='counter'){if(p.spCounter>=G.C.SP_COUNTER_MAX)return 0;p.spCounter++;p.sp+=G.C.SP_COUNTER;return G.C.SP_COUNTER}
  if(p.spTower>=G.C.SP_TOWER_MAX)return 0;p.spTower++;p.sp+=G.C.SP_TOWER;return G.C.SP_TOWER;
}
function drawDeck(G){if(!G.deck.length){if(!G.discard.length)return -1;G.deck=shuffle(G.discard,G.r);G.discard=[]}return G.deck.pop()}
function draw(G,p,n){var got=0;for(var i=0;i<n;i++){var c=drawDeck(G);if(c<0)break;p.hand.push(c);got++}return got}
function takeElement(G,el){/* 指定拿某屬性：先牌庫、再棄牌堆 */
  for(var i=G.deck.length-1;i>=0;i--)if(elOf(G.deck[i])===el)return G.deck.splice(i,1)[0];
  for(var j=G.discard.length-1;j>=0;j--)if(elOf(G.discard[j])===el)return G.discard.splice(j,1)[0];
  return -1;
}
function setPrice(G,el,v){G.market[el].price=Math.max(G.C.PRICE_MIN,Math.min(G.C.PRICE_MAX,v))}
function fillRecruit(G,n){while(G.recruit.length<n){var c=drawDeck(G);if(c<0)break;G.recruit.push(c)}}
function removeCards(p,ids){ids.forEach(function(id){var k=p.hand.indexOf(id);if(k<0)throw new Error('card not in hand '+id);p.hand.splice(k,1)})}
var X_OFF={};  /* 實驗用：關掉指定技能，例如 {earth2:1} */
function has(p,el,star){var need=STAR_AT[star]!=null?STAR_AT[star]:star;return (p.tech[el]>=need||(p.gift&&p.gift[el+star]))&&!X_OFF[el+star]}
function countEl(p,el){var n=0;p.hand.forEach(function(c){if(elOf(c)===el)n++});return n}
function opp(lane,i){return lane.a===i?lane.b:lane.a}
function myLanes(G,i){return nb(i).map(function(n){return G.lanes[laneKey(i,n)]})}
function armiesAll(G,i){var r=[];myLanes(G,i).forEach(function(l){l.sides[i].armies.forEach(function(a){r.push({a:a,lane:l})})});G.players[i].keep.forEach(function(a){r.push({a:a,lane:null})});return r}
/* 塔的層數由 CONFIG.TOWER 決定（由外到內）；預設 外＋內，可加 mid＝中塔 */
function towerAlive(t){for(var k in t)if(t[k]>0)return true;return false}
function frontTier(t){for(var k in t)if(t[k]>0)return k;return null}
var armyId=1;

/* 某玩家這條戰線的防禦（被攻擊時扣的值） */
function defenseOf(G,lane,i){
  var p=G.players[i], side=lane.sides[i], d=side.armies.length;
  d+=p.keep.length;                                   // 炎座：堡壘每支軍隊，左右線各 +1
  side.armies.forEach(function(a){if(a.n>0)d+=a.shield||0});p.keep.forEach(function(a){if(a.n>0)d+=a.shield||0});   // 十字軍：防禦片
  if(side.crushed)d+=1;                               // 擊潰戰線
  if(has(p,'earth',4)&&G.C.EARTH4_MODE==='rock')d+=1; // 磐石：兩條線各 1 枚防禦片
  if(!side.armies.length&&has(p,'earth',2))d+=1;      // 岩壁
  if(p.flags.fortUntil)d+=1;                          // 牧師 III
  return d;
}

/* =========================================================
   打塔：傷害 → 高地 → 防禦塔 → 溢出扣分；摧毀拿獎勵、抽牌、技能點、擊潰
   ========================================================= */
/* ---------- 戰線拔河 ----------
   pos：從 lane.a 看，+1＝推到 b 的防禦塔、+2＝b 的堡壘、+3＝b 的堡壘崩潰；負數反之。 */
function frontRel(lane,i){return lane.a===i?lane.front.pos:-lane.front.pos}   /* 從 i 看：正＝推進對方、負＝被推 */
function frontMax(G,lane,i){var r=frontRel(lane,i),st=Math.min(Math.abs(r),2);if(st===0)return G.C.FRONT_HP[0][0];return G.C.FRONT_HP[st][r>0?1:0]}
function frontReset(G,lane){lane.front.hp[lane.a]=frontMax(G,lane,lane.a);lane.front.hp[lane.b]=frontMax(G,lane,lane.b)}
function frontPush(G,lane,att){return lane.front.pos+=(lane.a===att?1:-1)}
function laneDead(lane,i){return lane.front.dead>=0&&lane.front.dead!==i}   /* i 在這條線已崩潰 */
function* frontHit(G,att,defI,lane,dmg,kind,chain){
  var C=G.C,F=lane.front,def=G.players[defI];
  if(dmg<=0)return 0;
  if(F.dead===att.i){addScore(G,def,-dmg,'overflow');yield {ev:'overflow',att:att.i,def:defI,n:dmg,lane:lane.key};return dmg}
  if(F.dead>=0)return 0;
  var d=Math.min(dmg,F.hp[defI]);F.hp[defI]-=d;G.stats.dmg+=d;
  yield {ev:'fhit',att:att.i,def:defI,lane:lane.key,dmg:d,hp:F.hp[defI],kind:kind};
  if(F.hp[defI]>0)return d;
  var before=frontRel(lane,att.i);frontPush(G,lane,att.i);var after=frontRel(lane,att.i);G.stats.destroyed++;
  var key=att.i+':'+after,rw=0;
  if(after>before&&after>0&&!F.first[key]){F.first[key]=1;rw=C.FRONT_RW[after-1]}
  yield {ev:'fpush',att:att.i,def:defI,lane:lane.key,from:before,to:after,rw:rw,goalCut:C.V4_CROSS?rw:0};
  if(rw){if(C.V4_CROSS)reduceGoal(G,att,rw,'tower');else addScore(G,att,rw,'tower');if(G.over)return d}
  if(after>=3){F.dead=att.i;var sd=lane.sides[defI];sd.armies.forEach(function(a){spendCards(G,a,lane.key)});sd.armies=[];
    var ov=dmg-d;if(ov>0){addScore(G,def,-ov,'overflow');yield {ev:'overflow',att:att.i,def:defI,n:ov,lane:lane.key}}
    /* 攻破堡壘：進攻方這條線剩下的軍隊移到另一條線（同屬性就疊加片數），這條線關閉 */
    var other=myLanes(G,att.i).filter(function(l){return l.key!==lane.key})[0],mv=[];
    lane.sides[att.i].armies.forEach(function(a){
      if(!other||other.front.dead>=0){spendCards(G,a,lane.key);return}
      var same=other.sides[att.i].armies.filter(function(b){return b.el===a.el})[0];
      if(same){same.n+=a.n;same.tokens=Math.max(same.tokens,a.tokens);same.cards=(same.cards||[]).concat(a.cards||[]);mv.push({el:a.el,n:a.n,merge:true})}
      else{other.sides[att.i].armies.push(a);mv.push({el:a.el,n:a.n})}});
    lane.sides[att.i].armies=[];
    yield {ev:'fdead',att:att.i,def:defI,lane:lane.key,moved:mv,to:other&&other.key};return d}
  frontReset(G,lane);
  if(chain&&dmg-d>0)return d+(yield* frontHit(G,att,defI,lane,dmg-d,kind,false));
  return d;
}
/* 推線好處：賣出加成、買入減免 */
function frontSellBonus(G,p){if(!G.C.FRONT)return 0;var b=0;myLanes(G,p.i).forEach(function(l){var r=frontRel(l,p.i);if(r>=3)b+=(G.C.FRONT_SELL[3]||0);else if(r===2)b+=(G.C.FRONT_SELL[2]||0);else if(r===1)b+=(G.C.FRONT_SELL[1]||0)});return b}
function frontBuyCut(G,p,nth){if(!G.C.FRONT||!G.C.FRONT_BUY)return 0;var c=0;myLanes(G,p.i).forEach(function(l){var r=frontRel(l,p.i);if(nth===3&&r<=-2)c+=G.C.FRONT_BUY3});return c}
function* hitTowers(G,att,defI,lane,dmg,kind){
  if(G.C.FRONT)return yield* frontHit(G,att,defI,lane,dmg,kind,false);
  var C=G.C, def=G.players[defI], t=def.towers[att.i], hitLive=towerAlive(t), events=[];
  if(dmg<=0||!hitLive)return 0;
  var left=dmg, dealt=0;
  Object.keys(C.TOWER).forEach(function(tier){
    if(left<=0||t[tier]<=0)return;
    var d=Math.min(left,t[tier]);t[tier]-=d;left-=d;dealt+=d;
    events.push({ev:'hit',att:att.i,def:defI,tier:tier,dmg:d,hp:t[tier],kind:kind});
    if(t[tier]===0)events.push({ev:'destroy',att:att.i,def:defI,tier:tier});
  });
  for(var k=0;k<events.length;k++){
    var e=events[k]; yield e;
    if(e.ev==='destroy'){
      G.stats.destroyed++;
      addScore(G,att,C.TOWER[e.tier].rw,'tower'); if(G.over)return dealt;
      yield* drawPick(G,att,1,'towerDraw');
      var g=gainSP(G,def,'tower'); if(g)yield {ev:'sp',p:defI,n:g,why:'塔被摧毀'};
      if(C.BID){var g0=gainSP(G,att,'tower');if(g0)yield {ev:'sp',p:att.i,n:g0,why:'摧毀塔'}}
    }
  }
  if(!towerAlive(t)&&!lane.sides[att.i].crushed){lane.sides[att.i].crushed=true;yield {ev:'crush',p:att.i,lane:lane.key}}
  if(left>0&&!towerAlive(t)){addScore(G,def,-left,'overflow');yield {ev:'overflow',att:att.i,def:defI,n:left}}
  G.stats.dmg+=dealt;
  return dealt;
}

/* =========================================================
   一個回合
   ========================================================= */
function* playTurn(G,i){
  var p=G.players[i], C=G.C;
  p.flags.earth4Used=false; p.flags.fire4Used=0; p.flags.fortUntil=false; p.flags.heartN=0;p.flags.heartPend=0; p.flags.usedTacs={};
  if(G.marketLockBy===i)G.marketLockBy=-1;
  yield {ev:'turn',p:i,round:G.round};
  /* V4：每位玩家回合開始時，場上每張聖物卡自動放置 1 個減免金幣片（−1 分，至免費止；由 RELIC_TURN_DISC 開關控制） */
  if(C.V4_CROSS&&C.RELIC_TURN_DISC&&G.publicTactics&&G.relicDisc){
    for(var rk0=0;rk0<G.publicTactics.length;rk0++){
      var rid0=G.publicTactics[rk0];
      if(isRelic(rid0)&&G.relicDisc[rk0]<RELICS[rid0].scoreCost){
        G.relicDisc[rk0]++;
        yield {ev:'relicDisc',p:i,k:rk0,id:rid0,disc:G.relicDisc[rk0]};
      }
    }
  }

  /* ① 回合開始：6★ 終局技能 */
  if(has(p,'water',6)&&C.FLOOD_DISCARD&&G.discard.length){var fo=[];ELS.forEach(function(e){if(G.discard.some(function(c){return elOf(c)===e}))fo.push({el:e})});
    var fe=fo[yield {t:'ask',p:i,kind:'floodDiscard',opts:fo}].el,fk=-1;G.discard.forEach(function(c,k){if(fk<0&&elOf(c)===fe)fk=k});
    var fc=G.discard.splice(fk,1)[0];p.hand.push(fc);yield {ev:'skill',p:i,sk:'洪流'};yield {ev:'take',p:i,card:fc,from:'discard'};yield* capHand(G,p)}
  if(C.FRONT&&C.FRONT_INCOME){var fi=0;myLanes(G,i).forEach(function(l){var r=frontRel(l,i);if(r>0)fi+=Math.min(r,3)});if(fi){addScore(G,p,fi,'front');yield {ev:'frontIncome',p:i,n:fi};if(G.over)return}}
  if(C.SPENT_DELAY&&p.spent&&p.spent.length){var rn=returnSpent(G,p);yield {ev:'spentBack',p:i,n:rn}}
  if(has(p,'earth',6)&&C.FRONT){var al2=0;myLanes(G,i).forEach(function(l){if(frontRel(l,i)>-1)al2+=C.EARTH6_INNER||1});if(al2){addScore(G,p,al2,'earth6');yield {ev:'skill',p:i,sk:'不朽',n:al2}}if(G.over)return}
  else if(has(p,'earth',6)){var alive=0;nb(i).forEach(function(n){var t=p.towers[n];for(var k in t)if(t[k]>0&&(!C.EARTH6_INNER||k==='inner'))alive+=C.EARTH6_INNER?C.EARTH6_INNER:1});
    if(alive){addScore(G,p,alive,'earth6');yield {ev:'skill',p:i,sk:'不朽',n:alive}} if(G.over)return}
  if(has(p,'earth',4)&&C.EARTH4_MODE==='hoard'&&p.hand.length<=3){yield* drawPick(G,p,1,'trackPick');yield {ev:'skill',p:i,sk:'積蓄'}}
  if(has(p,'earth',4)&&C.EARTH4_MODE==='heal'){var hb=null,hl=0;nb(i).forEach(function(n){Object.keys(C.TOWER).forEach(function(tier){var tw=p.towers[n];var l=C.TOWER[tier].hp-tw[tier];if(tw[tier]>0&&l>hl){hl=l;hb={tw:tw,tier:tier}}})});
    if(hb){hb.tw[hb.tier]=Math.min(C.TOWER[hb.tier].hp,hb.tw[hb.tier]+3);yield {ev:'skill',p:i,sk:'復甦'}}}
  if(has(p,'water',6)&&C.FLOOD_MODE!=='sellonly'&&C.FLOOD_MODE!=='none'&&!(C.FLOOD_MODE==='even'&&G.round%2)&&!(C.FLOOD_MODE==='low'&&p.hand.length>4)){var w=takeElement(G,'water');if(w>=0){p.hand.push(w);yield {ev:'skill',p:i,sk:'洪流'}}}
  yield* capHand(G,p);

  /* ② 開戰階段 */
  yield {ev:'phase',p:i,ph:'war'};
  yield* warPhase(G,p); if(G.over)return;

  /* ③ 傭兵貿易階段 */
  yield {ev:'phase',p:i,ph:'trade'};
  if(C.BID&&!C.TRACKS){yield* recruitStep(G,p);if(G.over)return}   /* 整備：先拿 2 張，再傭兵貿易 */
  yield* tradePhase(G,p); if(G.over)return;

  /* ③½ 外交階段（競標）：先得標，再出價 1 次 */
  if(C.BID){
    yield {ev:'phase',p:i,ph:'bid'};yield* bidPhase(G,p);if(G.over)return;yield* capHand(G,p);if(G.over)return}

  /* ④ 準備階段 */
  if(!C.BID){yield {ev:'phase',p:i,ph:'prep'};yield* prepPhase(G,p); if(G.over)return}

  /* ⑤ 行動階段（舊版非需求制競標才於此問戰略點；BID_REQ 改為僅於外交成功得標時透過 allocTacticsBySP 花戰略點） */
  yield {ev:'phase',p:i,ph:'action'};
  if(C.BID&&!C.BID_REQ){yield* tacticStep(G,p);if(G.over)return}
  yield* actionPhase(G,p); if(G.over)return;
  /* 回合結束：洪流從傭兵貿易軌任意拿 1 張 */
  if(has(p,'water',6)&&C.FLOOD_END_PICK&&C.TRACKS){yield* drawPick(G,p,C.FLOOD_END_PICK,'floodPick',null,!!C.FLOOD_DIFF_EL);yield {ev:'skill',p:i,sk:'洪流'};yield* capHand(G,p)}
  else if(has(p,'water',6)&&C.FLOOD_END_PICK){for(var fn=0;fn<C.FLOOD_END_PICK&&G.recruit.length;fn++){var fr=G.recruit.map(function(c,k){return {idx:k,card:c,el:elOf(c)}});
    var kf=yield {t:'ask',p:i,kind:'floodPick',opts:fr};var cf=G.recruit.splice(kf,1)[0];p.hand.push(cf);if(!fn)yield {ev:'skill',p:i,sk:'洪流'};yield {ev:'take',p:i,card:cf,from:'recruit'}}yield* capHand(G,p)}
  /* 回合結束前：風 5★ 雷爆，決定要不要用 */
  if(has(p,'wind',6)&&p.cups>0&&C.FRONT){var mo=[{none:true}];myLanes(G,i).forEach(function(l){if(l.front.dead<0)mo.push({lane:l.key,def:opp(l,i),hp:l.front.hp[opp(l,i)]})});
    if(mo.length>1){var mx=mo[yield {t:'ask',p:i,kind:'meteor',opts:mo}];if(!mx.none){p.cups--;yield {ev:'skill',p:i,sk:'雷爆'};var ml=G.lanes[mx.lane],mh=ml.front.pos;
      yield* frontHit(G,p,mx.def,ml,C.METEOR_DMG,'meteor',false);if(G.over)return;if(ml.front.pos!==mh&&C.METEOR_KILL_BONUS){addScore(G,p,C.METEOR_KILL_BONUS,'meteor');yield {ev:'skill',p:i,sk:'雷爆'};if(G.over)return}}}}
  else if(has(p,'wind',6)&&p.cups>0){
    var opts=[{none:true}];G.players.forEach(function(q){if(q.i===i)return;if(!C.METEOR_ANY_TOWER&&nb(i).indexOf(q.i)<0)return;
      nb(q.i).forEach(function(n){if(!C.METEOR_ANY_TOWER&&n!==i)return;   /* 只能打鄰居朝向你的最高地 */
        var tier=frontTier(q.towers[n]);if(tier)opts.push({def:q.i,toward:n,tier:tier,hp:q.towers[n][tier]})})});
    if(opts.length>1){var o=opts[yield {t:'ask',p:i,kind:'meteor',opts:opts}];
      if(!o.none){p.cups--;yield {ev:'skill',p:i,sk:'雷爆'};yield* meteor(G,p,o)}}
    if(G.over)return;
  }
  yield* capHand(G,p);
  if(!G.over&&refillPublicTactics(G))yield {ev:'rrefill'};
}

function* meteor(G,p,o){/* 雷爆：對任意 1 座塔 5 傷害（不灌進防禦塔） */
  var q=G.players[o.def], t=q.towers[o.toward], d=Math.min(G.C.METEOR_DMG,t[o.tier]);
  t[o.tier]-=d; yield {ev:'hit',att:p.i,def:q.i,tier:o.tier,dmg:d,hp:t[o.tier],kind:'meteor'};
  if(t[o.tier]===0){yield {ev:'destroy',att:p.i,def:q.i,tier:o.tier};G.stats.destroyed++;
    addScore(G,p,G.C.TOWER[o.tier].rw,'tower');if(G.over)return;yield* drawPick(G,p,1,'towerDraw');
    if(G.C.METEOR_KILL_BONUS){addScore(G,p,G.C.METEOR_KILL_BONUS,'meteor');yield {ev:'skill',p:p.i,sk:'雷爆'};if(G.over)return}
    var g=gainSP(G,q,'tower');if(g)yield {ev:'sp',p:q.i,n:g,why:'塔被摧毀'};
    if(G.C.BID){var g0=gainSP(G,p,'tower');if(g0)yield {ev:'sp',p:p.i,n:g0,why:'摧毀塔'}}
    var lk=laneKey(q.i,o.toward),lane=G.lanes[lk];
    if(!towerAlive(t)&&lane&&o.toward===p.i&&!lane.sides[p.i].crushed){lane.sides[p.i].crushed=true;yield {ev:'crush',p:p.i,lane:lk}}}
}

function handCap(G){return G.C.TRACKS?G.C.HAND_CAP_TRACKS:G.C.HAND_CAP}
function* capHand(G,p){
  while(p.hand.length>handCap(G)){
    var opts=p.hand.map(function(c){return {card:c,el:elOf(c),kind:kindOf(c),gain:G.C.TRACKS?sellGain(G,p,c):0}});
    var k=yield {t:'ask',p:p.i,kind:'discardDown',opts:opts};
    var c=p.hand.splice(k,1)[0];
    if(G.C.TRACKS){var g=sellGain(G,p,c),rt=returnCard(G,c);tallySell(G,p,'cap',g);addScore(G,p,g,'sell');yield {ev:'sellBack',p:p.i,card:c,el:rt.el,slot:rt.slot,gain:g,why:'hand'};if(G.over)return}
    else G.discard.push(c);
  }
}

/* ---------- 開戰階段 ---------- */
function* warPhase(G,p){
  var C=G.C, i=p.i;
  /* 第一步：新軍隊標記（每支軍隊一回合只算 1 枚） */
  var lanes=myLanes(G,i);
  for(var li=0;li<lanes.length;li++){
    var lane=lanes[li], foe=opp(lane,i), mine=lane.sides[i].armies.slice();
    for(var ai=0;ai<mine.length;ai++){
      var a=mine[ai]; if(!a.tokens||lane.sides[i].armies.indexOf(a)<0)continue;
      a.tokens--;
      yield* resolveToken(G,p,lane,a); if(G.over)return;
    }
  }
  /* 炎座（堡壘）軍隊不做新軍隊判定 */
  p.keep.forEach(function(ka){if(ka.tokens)ka.tokens=0});
  /* 第二步：跑分 */
  var all=armiesAll(G,i).filter(function(x){return x.a.n>0});
  if(!all.length)return;
  var cupArmy=null;
  if(G.C.STRIKE_ORDER&&G.C.FRONT){   /* 自訂打線順序；火盃在打那條線時才問 */
    var cupUsed=false,done={};
    while(true){var rem=myLanes(G,i).filter(function(l){return !done[l.key]&&l.sides[i].armies.some(function(a){return a.n>0})});
      if(p.keep.some(function(a){return a.n>0})&&!done.keep)rem.push({key:'keep'});
      if(!rem.length)break;
      var lk=rem.length>1?rem[yield {t:'ask',p:i,kind:'strikeOrder',opts:rem.map(function(l){return {lane:l.key}})}].key:rem[0].key;done[lk]=1;
      var ca=null;
      if(p.cups>0&&!cupUsed){var ar=lk==='keep'?p.keep.filter(function(a){return a.n>0}):G.lanes[lk].sides[i].armies.filter(function(a){return a.n>0});
        var copts=[{none:true}].concat(ar.map(function(a){return {army:a.id,el:a.el,lane:lk==='keep'?null:lk}}));
        var co=copts[yield {t:'ask',p:i,kind:'cup',opts:copts}];
        if(!co.none){ca=co.army;cupUsed=true;p.cups--;yield {ev:'cup',p:i,army:co.army}}}
      yield* scoringPass(G,p,null,ca,lk);if(G.over)return}
  }else{
  if(p.cups>0){var opts=[{none:true}].concat(all.map(function(x){return {army:x.a.id,el:x.a.el,lane:x.lane&&x.lane.key}}));
    var o=opts[yield {t:'ask',p:i,kind:'cup',opts:opts}];
    if(!o.none){cupArmy=o.army;p.cups--;yield {ev:'cup',p:i,army:o.army}}}
  yield* scoringPass(G,p,null,cupArmy); if(G.over)return;}
  if(!G.C.TEST_MODE2&&G.C.WIND6_MODE==='twice'&&has(p,'fire',4)){yield {ev:'skill',p:i,sk:'炎座'};yield* scoringPass(G,p,null,null);if(G.over)return}
  cleanArmies(G,i);yield* resolveHold(G);
}
function powerOf(G,p,a,cupArmy){var v=a.p;if(!G.C.TEST_MODE2&&G.C.WIND6_MODE==='gale'&&has(p,'fire',4))v+=1;if(G.C.X_TECH_POWER)v+=p.tech[a.el]>=6?2:p.tech[a.el]>=4?1:0;if(cupArmy===a.id)v*=2;if((G.C.WIND4_ALL_ARMIES||a.el==='fire')&&has(p,'fire',6))v+=(G.C.WIND4_BONUS!=null?G.C.WIND4_BONUS:3);return v}
function* scoringPass(G,p,onlyArmy,cupArmy,onlyLane){
  var i=p.i, lanes=myLanes(G,i);if(onlyLane!==undefined)lanes=lanes.filter(function(l){return l.key===onlyLane});
  for(var li=0;li<lanes.length;li++){
    var lane=lanes[li], foe=opp(lane,i), sum=0, used=[];
    lane.sides[i].armies.forEach(function(a){if(a.n>0&&(!onlyArmy||a.id===onlyArmy)){sum+=powerOf(G,p,a,cupArmy);a.n--;used.push(a.id)}});
    if(!used.length)continue;
    var def=defenseOf(G,lane,foe); if(has(p,'fire',2))def=Math.max(0,def-G.C.WIND2_IGNORE);   /* 火 2★ 灼熱：無視 1 防禦 */
    var dmg=Math.max(0,sum-def);
    var fq0=G.players[foe],m4=G.C.EARTH4_MODE;if(has(fq0,'earth',4)&&(m4==='stone'||m4==='stone2'))dmg=Math.max(0,dmg-(m4==='stone2'?2:1));
    G.stats.strikes++;
    yield {ev:'strike',p:i,lane:lane.key,def:foe,power:sum,shield:def,dmg:dmg,armies:used};
    var wasLive=G.C.FRONT?lane.front.dead<0:towerAlive(G.players[foe].towers[i]);
    var dealt=yield* hitTowers(G,p,foe,lane,dmg,'army'); if(G.over)return;
    var fq=G.players[foe];
    if(has(fq,'earth',4)&&G.C.EARTH4_MODE==='quake'&&dealt>0&&!fq.flags.earth4Used){var vic=null;lane.sides[i].armies.forEach(function(a){if(!vic&&a.n>0)vic=a});if(vic){fq.flags.earth4Used=true;vic.n--;yield {ev:'skill',p:foe,sk:'震地'}}}
    if(has(fq,'earth',4)&&!fq.flags.earth4Used&&((G.C.EARTH4_MODE==='draw'&&dealt>=G.C.EARTH4_MIN_DMG)||(G.C.EARTH4_MODE==='low'&&wasLive&&dealt<=G.C.EARTH4_MAX_DMG))){
      fq.flags.earth4Used=true;yield* drawPick(G,fq,1,'earth4Pick');yield {ev:'skill',p:foe,sk:'地脈'};yield* capHand(G,fq)}
  }
  if(onlyLane===undefined||onlyLane==='keep')for(var k=0;k<p.keep.length;k++){var a=p.keep[k];if(a.n>0&&(!onlyArmy||a.id===onlyArmy)){var ks=Math.min(a.n,G.C.KEEP_STRIKES||1);for(var kh=0;kh<ks;kh++){var v=powerOf(G,p,a,kh===0?cupArmy:null);a.n--;
    v+=G.C.KEEP_BONUS;addScore(G,p,v,'keep');yield {ev:'keepScore',p:i,army:a.id,n:v};if(G.over)return}}}
  yield* capHand(G,p);
}
function spendCards(G,a,laneKey){var cs=a.cards||[];a.cards=[];if(!cs.length)return;
  if(G.C.SPENT_DELAY){var o=G.players[a.owner];(o.spent=o.spent||[]).push({cards:cs,lane:laneKey||null,el:a.el})}else cs.forEach(function(c){returnCard(G,c)})}
function returnSpent(G,p){var n=0;(p.spent||[]).forEach(function(x){x.cards.forEach(function(c){returnCard(G,c);n++})});p.spent=[];return n}
function cleanArmies(G,i){   /* 軍隊武力片用完離場；傭兵貿易軌版：出兵那 3 張放回軌道（不賣錢） */
  function back(a,lk){if(a.n>0)return true;if(a.hold3){(G.holdQ=G.holdQ||[]).push({owner:a.owner,shield:a.shield||0});a.hold3=false}spendCards(G,a,lk);return false}
  myLanes(G,i).forEach(function(l){l.sides[i].armies=l.sides[i].armies.filter(function(a){return back(a,l.key)})});
  G.players[i].keep=G.players[i].keep.filter(function(a){return back(a,'keep')});
}
/* 十字軍 III：軍隊離場 → 得 4 分，防禦片交給任 1 支敵人軍隊 */
function* resolveHold(G){
  while(G.holdQ&&G.holdQ.length){var h=G.holdQ.shift(),p=G.players[h.owner];
    addScore(G,p,G.C.HOLD_POINTS,'hold');yield {ev:'holdEnd',p:p.i,n:G.C.HOLD_POINTS};if(G.over)return;
    var o=[];for(var q=0;q<4;q++)if(q!==p.i)armiesAll(G,q).forEach(function(x){if(x.a.n>0)o.push({army:x.a.id,el:x.a.el,owner:q,lane:x.lane&&x.lane.key})});
    if(!o.length||!h.shield)continue;
    var c=o[o.length>1?yield {t:'ask',p:p.i,kind:'holdGive',opts:o,n:h.shield}:0];
    armiesAll(G,c.owner).forEach(function(x){if(x.a.id===c.army)x.a.shield=(x.a.shield||0)+h.shield});
    yield {ev:'holdGive',p:p.i,to:c.owner,army:c.army,n:h.shield}}
}
function cleanAll(G){for(var i=0;i<4;i++)cleanArmies(G,i)}

/* 新軍隊標記：判定是否被對面軍隊克制（被克制則自己 −1 片，不再丟敵軍）、無人防守 */
function* resolveToken(G,p,lane,a){
  var i=p.i, foe=opp(lane,i), fside=lane.sides[foe], fq=G.players[foe];
  var target=null, foeCounter=null, foeEls=fside.armies.filter(function(b){return b.n>0}).map(function(b){return b.el});
  fside.armies.forEach(function(b){if(b.n>0){if(G.C.COUNTER_OFFENSE&&BEATS[a.el]===b.el)target=b;if(G.C.COUNTER_BACK&&BEATS[b.el]===a.el)foeCounter=b}});
  var hitFoe=!!target, hitSelf=!!foeCounter;
  var res=!foeEls.length?'undefended':(hitFoe&&hitSelf)?'both':hitFoe?'counter':hitSelf?'countered':'none';
  /* 判定事件：讓畫面先演出「新軍隊判定」再結算 */
  yield {ev:'tokenCheck',p:i,lane:lane.key,army:a.id,el:a.el,def:foe,foeEls:foeEls,
    result:res,victim:target&&target.id,selfVictim:foeCounter&&a.id,left:a.tokens};
  if(hitFoe){
    var fLoss=1+(p.tactics.some(function(t){return t.id==='investigate'&&t.lv>=3&&!t.hidden})?1:0);
    if(G.C.COUNTER_SELF)a.n++;else target.n=Math.max(0,target.n-fLoss); G.stats.counters++;   /* 主動克制（COUNTER_OFFENSE=false 時不執行） */
    yield {ev:'counter',p:i,lane:lane.key,army:a.id,victim:target.id,def:foe,loss:fLoss};
    var g1=gainSP(G,p,'counter'),g2=gainSP(G,fq,'counter');
    if(g1)yield {ev:'sp',p:i,n:g1,why:'克制'}; if(g2)yield {ev:'sp',p:foe,n:g2,why:'被克制'};
    if(has(p,'wind',4)){gainCup(G,p,'蓄雷');yield {ev:'skill',p:i,sk:'蓄雷'};if(G.over)return}
    if(has(fq,'wind',4)){gainCup(G,fq,'蓄雷');yield {ev:'skill',p:foe,sk:'蓄雷'};if(G.over)return}
  }
  if(hitSelf&&a.n>0){
    var sLoss=1+(fq.tactics.some(function(t){return t.id==='investigate'&&t.lv>=3&&!t.hidden})?1:0);
    a.n=Math.max(0,a.n-sLoss); G.stats.counters++;   /* 被克制：自己這支軍隊 −1 片（對手有戰略家 III 則多扣 1 片） */
    yield {ev:'counter',p:foe,lane:lane.key,army:foeCounter.id,victim:a.id,def:i,selfHit:true,loss:sLoss};
    var g3=gainSP(G,fq,'counter'),g4=gainSP(G,p,'counter');
    if(g3)yield {ev:'sp',p:foe,n:g3,why:'克制'}; if(g4)yield {ev:'sp',p:i,n:g4,why:'被克制'};
    if(has(fq,'wind',4)){gainCup(G,fq,'蓄雷');yield {ev:'skill',p:foe,sk:'蓄雷'};if(G.over)return}
    if(has(p,'wind',4)){gainCup(G,p,'蓄雷');yield {ev:'skill',p:i,sk:'蓄雷'};if(G.over)return}
  }
  if(hitFoe||hitSelf){
    cleanArmies(G,foe);cleanArmies(G,i);yield* resolveHold(G);if(G.over)return;
  }
  if(!fside.armies.length&&foeEls.length)yield {ev:'tokenCheck',p:i,lane:lane.key,army:a.id,el:a.el,def:foe,foeEls:[],result:'undefended',after:true};
  if(!fside.armies.length&&G.C.TRACKS){G.stats.undefended++;var hb0=p.hand.length;yield* drawPick(G,p,1,'undefended');
    if(p.hand.length>hb0)yield {ev:'undefended',p:i,lane:lane.key,card:p.hand[p.hand.length-1]};yield* capHand(G,p)}
  else if(!fside.armies.length&&G.recruit.length){
    G.stats.undefended++;
    var opts=G.recruit.map(function(c,k){return {idx:k,card:c,el:elOf(c)}});
    var k=yield {t:'ask',p:i,kind:'undefended',opts:opts};
    var c=G.recruit.splice(k,1)[0];p.hand.push(c);
    fillRecruit(G,G.C.RECRUIT);
    yield {ev:'undefended',p:i,lane:lane.key,card:c};
    yield* capHand(G,p);
  }
}
/* 堡壘軍隊的新軍隊標記：檢查兩條未關閉戰線，任一線無人防守即抽 1 張；否則若被敵軍克制則己軍 −1 片（只判定 1 次） */
function* resolveKeepToken(G,p,a){
  var i=p.i, open=myLanes(G,i).filter(function(l){return !G.C.FRONT||l.front.dead<0});
  if(!open.length)return;
  var qual=[], backQual=[];
  open.forEach(function(l){
    var foe=opp(l,i), fs=l.sides[foe].armies.filter(function(b){return b.n>0});
    if(!fs.length){qual.push({lane:l,kind:'undefended',foe:foe,selfHit:false});return}
    var tgt=null, fc=null; fs.forEach(function(b){if(G.C.COUNTER_OFFENSE&&BEATS[a.el]===b.el)tgt=b;if(G.C.COUNTER_BACK&&BEATS[b.el]===a.el)fc=b});
    if(tgt)qual.push({lane:l,kind:'counter',foe:foe,selfHit:!!fc});
    else if(fc)backQual.push({lane:l,kind:'countered',foe:foe,selfHit:true});
  });
  if(!qual.length&&backQual.length){
    yield* resolveToken(G,p,backQual[0].lane,a);
    return;
  }
  if(!qual.length){
    var l0=open[0], f0=opp(l0,i), fe0=l0.sides[f0].armies.filter(function(b){return b.n>0}).map(function(b){return b.el});
    yield {ev:'tokenCheck',p:i,lane:l0.key,army:a.id,el:a.el,def:f0,foeEls:fe0,result:'none',victim:null,left:a.tokens,keep:true};
    return;
  }
  var pick=qual[0];
  if(qual.length>1&&!(qual[0].kind==='undefended'&&qual[1].kind==='undefended')){
    var opts=qual.map(function(x){return {lane:x.lane.key,kind:x.kind,foe:x.foe,selfHit:!!x.selfHit}});
    pick=qual[yield {t:'ask',p:i,kind:'keepTokenLane',opts:opts,army:a.id,el:a.el}];
  }
  yield* resolveToken(G,p,pick.lane,a);
}

/* ---------- 傭兵貿易階段 ---------- */
function marketLocked(G,i){return G.marketLockBy>=0&&(G.C.MARKET_LOCK_ALL||G.marketLockBy!==i)}
function tradeOptions(G,p){
  if(G.C.TRACKS){var o=[];if(marketLocked(G,p.i))return o;var mx=maxTrackPrice(G),sp=has(p,'water',4)?G.C.SPRING_BUY:0;
    ELS.forEach(function(el){var sl=[];G.tracks[el].forEach(function(c,k){if(c>=0)sl.push(k)});if(!sl.length)return;
      var t1Base=G.C.TAKE1_SLOT?TRACK_PRICE[sl[0]]*G.C.TAKE1_MUL:(G.C.TAKE1_FIX!=null?G.C.TAKE1_FIX:mx*G.C.TAKE1_MUL);
      var t1Gain=t1Base+(G.C.TAKE1_SLOT||G.C.TAKE1_FIX!=null?(has(p,'water',4)?G.C.SPRING:0)+frontSellBonus(G,p):0);
      o.push({act:'take',el:el,n:1,spring:has(p,'water',4)?G.C.SPRING:0,gain:t1Gain,pay:0});
      if(sl.length>=2){
        var p2=G.C.TAKE2_FREE?0:Math.max(0,TRACK_PRICE[sl[1]]-sp-frontBuyCut(G,p,2));
        if(p.score>=p2)o.push({act:'take',el:el,n:2,pay:p2,spring:G.C.TAKE2_FREE?0:sp});
      }
      if(sl.length>=3){
        var p3=(G.C.TAKE2_FREE?0:Math.max(0,TRACK_PRICE[sl[1]]-sp-frontBuyCut(G,p,2)))+Math.max(0,TRACK_PRICE[sl[2]]-sp-frontBuyCut(G,p,3));
        if(p.score>=p3)o.push({act:'take',el:el,n:3,pay:p3,spring:G.C.TAKE2_FREE?sp:sp*2});
      }});
    return o}
  var opts=[{act:'pass'}];
  if(marketLocked(G,p.i))return opts;
  ELS.forEach(function(el){
    var m=G.market[el],price=buyPrice(G,p,el);
    if(m.stock.length&&p.score>=price)opts.push({act:'buy',el:el,price:price});
    if(countEl(p,el))opts.push({act:'sell',el:el,as:el,gain:sellPrice(G,p,el,el)});
  });
  if(has(p,'water',6)&&G.C.FLOOD_MODE!=='noany'&&G.C.FLOOD_MODE!=='none'&&countEl(p,'water'))ELS.forEach(function(as){if(as!=='water'&&!(G.C.FLOOD_MODE==='cap6'&&G.market[as].price>6))opts.push({act:'sell',el:'water',as:as,gain:sellPrice(G,p,'water',as)})});
  return opts;
}
/* 交易後市價變動：MARKET_MOVE 有設定時依「交易前市價」分段；沒設定＝買 +1、賣 −SELL_DROP */
function moveOf(G,el,kind){var M=G.C.MARKET_MOVE,v=G.market[el].price;if(!M)return kind==='buy'?1:G.C.SELL_DROP;var b=v<=M.lowMax?M.low:M.high;return b[kind]}
function buyPrice(G,p,el){var v=G.market[el].price;if(G.C.TRADE_TAX&&v<=G.C.TRADE_TAX.buyAt)v+=G.C.TRADE_TAX.n;if((G.C.SPRING_ALL||el==='water')&&has(p,'water',4))v=Math.max(0,v-G.C.SPRING);return v}
function sellPrice(G,p,el,as){var v=G.market[as].price;if(G.C.TRADE_TAX&&v>=G.C.TRADE_TAX.sellAt)v-=G.C.TRADE_TAX.n;if((G.C.SPRING_ALL||el==='water')&&has(p,'water',4))v+=G.C.SPRING;return v}
function* tradePhase(G,p){
  if(G.C.TRACKS){
    if(marketLocked(G,p.i)){yield {ev:'lockSkip',p:p.i,by:G.marketLockBy};return}
    var to=tradeOptions(G,p);if(!to.length)return;
    var x=to[yield {t:'ask',p:p.i,kind:'trade',opts:to}];G.stats.trades++;
    if(x.pay){p.score-=x.pay;var s0=G.stats.src[p.i];s0.buy=(s0.buy||0)-x.pay}
    var got=[];for(var n=0;n<x.n;n++){var c=takeTrack(G,x.el);p.hand.push(c);got.push(c)}
    yield {ev:'trackTake',p:p.i,el:x.el,n:x.n,cards:got,pay:x.pay,gain:x.gain};
    if(x.n===1){var _s=G.stats.src[p.i],_f=frontSellBonus(G,p),_w=has(p,'water',4)?G.C.SPRING:0;_s.t1front=(_s.t1front||0)+_f;_s.t1spring=(_s.t1spring||0)+_w;addScore(G,p,x.gain,'take1');if(G.over)return}
    yield* capHand(G,p);return}
  var times=has(p,'water',6)&&G.C.FLOOD_TRADE?G.C.FLOOD_TRADE:1;   /* 洪流：可交易多次 */
  if(marketLocked(G,p.i)){yield {ev:'lockSkip',p:p.i,by:G.marketLockBy};return}
  for(var t=0;t<times;t++){
    var opts=tradeOptions(G,p); if(opts.length<2)return;
    var o=opts[yield {t:'ask',p:p.i,kind:'trade',opts:opts}];
    if(o.act==='pass')return;
    G.stats.trades++;
    if(o.act==='buy')yield* doBuy(G,p,o.el,o.price);
    else yield* doSell(G,p,o.el,o.as);
    if(G.over)return;
  }
}
function* doBuy(G,p,el,price){
  var m=G.market[el],c=m.stock.pop();
  p.score-=price; var s=G.stats.src[p.i]; s.buy=(s.buy||0)-price;
  p.hand.push(c); setPrice(G,el,m.price+moveOf(G,el,'buy'));
  yield {ev:'buy',p:p.i,el:el,price:price,card:c};
  if(!m.stock.length)yield* restock(G,p,el);
  yield* capHand(G,p);
}
function* restock(G,p,el){
  var m=G.market[el];
  for(var j=G.discard.length-1;j>=0&&m.stock.length<G.C.STOCK;j--)if(elOf(G.discard[j])===el)m.stock.push(G.discard.splice(j,1)[0]);
  while(m.stock.length<G.C.STOCK&&G.deck.length){var c=G.deck.pop();if(elOf(c)===el)m.stock.push(c);else G.discard.push(c)}
  yield {ev:'restock',el:el,n:m.stock.length};
  var yes=yield {t:'ask',p:p.i,kind:'refreshRecruit',opts:[{no:true},{yes:true}]};
  if(yes===1){G.recruit.forEach(function(c){G.discard.push(c)});G.recruit=[];fillRecruit(G,G.C.RECRUIT);yield {ev:'refresh',p:p.i}}
}
function* doSell(G,p,el,as){
  var k=-1;for(var x=0;x<p.hand.length;x++)if(elOf(p.hand[x])===el){k=x;break}
  var c=p.hand.splice(k,1)[0];G.discard.push(c);
  var gain=sellPrice(G,p,el,as);addScore(G,p,gain,'sell');setPrice(G,as,G.market[as].price-moveOf(G,as,'sell'));
  yield {ev:'sell',p:p.i,el:el,as:as,gain:gain};
}

/* ---------- 準備階段 ---------- */
function learnCost(G,p){return G.C.BID&&!p.learned?G.C.FIRST_LEARN_COST:G.C.TACTIC_COST.learn}
function tacticOptions(G,p){
  var C=G.C, o=[{type:'none'}];
  p.tactics.forEach(function(t,k){if(t.lv<3&&p.sp>=C.TACTIC_COST.up)o.push({type:'up',id:t.id})});
  var lc=learnCost(G,p);if(p.tactics.length<C.TACTIC_HOLD&&p.sp>=lc)G.publicTactics.forEach(function(id){if(id)o.push({type:'learn',id:id})});
  if(p.sp>=C.TACTIC_COST.swap)p.tactics.forEach(function(t){if(t.lv<3)G.publicTactics.forEach(function(id){if(id)o.push({type:'swap',mine:t.id,id:id,lv:t.lv+1})})});
  return o;
}
function* prepPhase(G,p){yield* tacticStep(G,p);yield* recruitStep(G,p);yield* capHand(G,p)}
function* tacticStep(G,p){
  var C=G.C;
  var opts=C.NO_TACTICS?[]:tacticOptions(G,p);
  if(opts.length>1){
    var o=opts[yield {t:'ask',p:p.i,kind:'tactic',opts:opts}];
    if(o.type==='up'){p.sp-=C.TACTIC_COST.up;var t=p.tactics.filter(function(x){return x.id===o.id})[0];t.lv++;yield {ev:'tactic',p:p.i,type:'up',id:o.id,lv:t.lv}}
    if(o.type==='learn'){p.sp-=learnCost(G,p);p.learned++;G.publicTactics.splice(G.publicTactics.indexOf(o.id),1);p.tactics.push({id:o.id,lv:1});
      if(G.tacticDeck.length)G.publicTactics.push(G.tacticDeck.shift());yield {ev:'tactic',p:p.i,type:'learn',id:o.id,lv:1}}
    if(o.type==='swap'){p.sp-=C.TACTIC_COST.swap;var k=G.publicTactics.indexOf(o.id),mineK=-1;
      p.tactics.forEach(function(x,q){if(x.id===o.mine)mineK=q});
      G.publicTactics[k]=o.mine;p.tactics[mineK]={id:o.id,lv:o.lv};yield {ev:'tactic',p:p.i,type:'swap',id:o.id,from:o.mine,lv:o.lv}}
  }
}
function* recruitStep(G,p){
  var C=G.C;
  /* 從招募區拿 2 張，拿完補滿 */
  for(var n=0;n<2&&G.recruit.length;n++){
    var ro=G.recruit.map(function(c,k){return {idx:k,card:c,el:elOf(c)}});
    var k2=yield {t:'ask',p:p.i,kind:'recruit',opts:ro};
    var c=G.recruit.splice(k2,1)[0];p.hand.push(c);yield {ev:'take',p:p.i,card:c,from:'recruit'};
  }
  /* 洪流：招募區有 💧 時再拿 1 張 💧 */
  if(has(p,'water',6)&&C.FLOOD_PICK){var wo=[];G.recruit.forEach(function(c,k){if(elOf(c)==='water')wo.push({idx:k,card:c,el:'water'})});
    if(wo.length){var kw=wo[yield {t:'ask',p:p.i,kind:'floodPick',opts:wo}].idx;var cw=G.recruit.splice(kw,1)[0];p.hand.push(cw);yield {ev:'take',p:p.i,card:cw,from:'recruit'};yield {ev:'skill',p:p.i,sk:'洪流'}}}
  fillRecruit(G,C.RECRUIT);
}

/* ---------- 行動階段 ---------- */
/* 用哪些牌付「3 張同色」：真色優先、水（擬態）補 */
function payWar(p,el){
  var real=p.hand.filter(function(c){return elOf(c)===el&&!DUAL[kindOf(c)]}).concat(p.hand.filter(function(c){return DUAL[kindOf(c)]&&canBe(c,el)})), w=[];
  if(has(p,'water',2)&&el!=='water')w=p.hand.filter(function(c){return canBe(c,'water')&&real.indexOf(c)<0});
  var use=real.slice(0,3);for(var k=0;use.length<3&&k<w.length;k++)use.push(w[k]);
  return use.length===3?use:null;
}
function payResearchCombos(p,el,C){
  var real=p.hand.filter(function(c){return elOf(c)===el}), wild=[];
  var core=real.slice(0,C.RESEARCH_NEED);for(var k=0;core.length<C.RESEARCH_NEED&&k<wild.length;k++)core.push(wild[k]);
  if(core.length<C.RESEARCH_NEED)return [];
  var rest=p.hand.filter(function(c){return core.indexOf(c)<0}), need=C.RESEARCH_COST-C.RESEARCH_NEED, out=[], seen={};
  if(rest.length<need)return [];
  /* 剩下的牌依屬性組合，不重複列出（最多 10 種） */
  (function pick(start,acc){
    if(acc.length===need){var key=acc.map(elOf).sort().join(',');if(!seen[key]){seen[key]=1;out.push(core.concat(acc))}return}
    for(var x=start;x<rest.length;x++)pick(x+1,acc.concat([rest[x]]));
  })(0,[]);
  return out;
}
function canDeploy(G,p,lane,el){
  var foe=opp(lane,p.i);
  if(lane.sides[p.i].armies.some(function(a){return a.el===el}))return false;
  if(G.C.FRONT){if(lane.front.dead>=0)return false}   /* 堡壘被攻破的線關閉 */   // 戰線拔河：自己這條線崩潰就不能出兵
  else if(!towerAlive(G.players[foe].towers[p.i]))return false;   // 對方這條線的塔全毀
  return true;
}
function actionOptions(G,p){
  var C=G.C, o=[{type:'pass'}];
  ELS.forEach(function(el){
    var pay=payWar(p,el);
    if(pay){
      myLanes(G,p.i).forEach(function(l){if(canDeploy(G,p,l,el))o.push({type:'war',el:el,lane:l.key,cards:pay})});
      if(!C.TEST_MODE2&&has(p,'fire',4)&&C.WIND6_MODE==='keep'&&p.keep.length<C.KEEP_MAX&&!p.keep.some(function(a){return a.el===el}))o.push({type:'war',el:el,lane:'keep',cards:pay});
    }
    if(!C.BID&&p.tech[el]<C.TRACK_END)payResearchCombos(p,el,C).forEach(function(cards){o.push({type:'research',el:el,cards:cards})});
  });
  if(C.TEST_MODE&&G.publicTactics){
    G.publicTactics.forEach(function(tid,tk){
      if(!isRelic(tid))return;
      var rd=RELICS[tid];
      if(!rd||p.sp<rd.spCost)return;
      if(relicPayOptions(G,p,tk).length){
        var disc=(G.relicDisc&&G.relicDisc[tk])||0,need=Math.max(0,rd.scoreCost-disc);
        o.push({type:'relic',id:tid,k:tk,cost:rd.spCost,need:need,disc:disc,goalCut:rd.goalCut});
      }
    });
  }
  return o;
}
function* actionPhase(G,p){
  if(G.C.BID){   /* 出戰不限次數：有牌就能連續出戰（測試模式亦可於同階段解聖物），直到選「結束」 */
    var acted=false;
    for(var n=0;n<30;n++){var op=actionOptions(G,p);if(acted&&op.length<2)break;
      var oo=op[yield {t:'ask',p:p.i,kind:'action',opts:op,n:n}];
      if(oo.type==='war'){acted=true;yield* doWar(G,p,oo);if(G.over)return}
      else if(oo.type==='relic'){
        var rOpts=relicPayOptions(G,p,oo.k);
        if(!rOpts.length)continue;
        var askOpts=rOpts.concat([{cancel:true}]);
        var pick=askOpts[yield {t:'ask',p:p.i,kind:'relicPay',opts:askOpts,id:oo.id,k:oo.k,need:oo.need,disc:oo.disc,goalCut:oo.goalCut,slot:-1}];
        if(pick.cancel)continue;
        acted=true;
        yield* applyRelic(G,p,oo,pick);if(G.over)return;
      }
      else break;
    }
    return}
  var opts=actionOptions(G,p);
  var o=opts[yield {t:'ask',p:p.i,kind:'action',opts:opts}];
  if(o.type==='war')yield* doWar(G,p,o);
  else if(o.type==='research')yield* doResearch(G,p,o.el,o.cards);
}
function* advance(G,p,el,steps,why){
  var C=G.C,from=p.tech[el],to=Math.min(C.TRACK_END,from+steps);
  if(to===from)return 0;
  p.tech[el]=to;
  yield {ev:'research',p:p.i,el:el,from:from,to:to,why:why};
  var reached=0;
  for(var s=from+1;s<=to;s++)if(SKILL[el][s]){
    reached++;
    if(C.X_FIRST_STAR){G.firstStar=G.firstStar||{};if(!G.firstStar[el+s]){G.firstStar[el+s]=1;addScore(G,p,C.X_FIRST_STAR,'first');if(G.over)return reached}}
    var heartN=0;   // 纏印（風 2★）：每完成 3★ 以上外交 +1 雷印；當回合在取得纏印之前完成的也算
    if(s>=3){if(has(p,'wind',2))heartN=1;else p.flags.heartPend=(p.flags.heartPend||0)+1}
    if(el==='wind'&&s===STAR_AT[2]){heartN=p.flags.heartPend||0;p.flags.heartPend=0}
    G.stats.skillsTaken.push(el+s);
    var skNm=(C.TEST_MODE2&&el==='fire'&&s===3)?'鬥火':SKILL[el][s];
    yield {ev:'skill',p:p.i,sk:skNm,el:el,star:s,unlock:true};
    if(s===C.TRACK_END){addScore(G,p,C.END_BONUS,'end');if(G.over)return reached
      if(C.FIRST6_PRICE&&!G.first6[el]){var pr=trackPrice(G,el);G.first6[el]=p.i+1;addScore(G,p,pr,'first6');yield {ev:'first6',p:p.i,el:el,n:pr};if(G.over)return reached}}
    for(var hh=0;hh<heartN;hh++){for(var hc=0;hc<C.HEART_CUPS;hc++){gainCup(G,p,'纏印');if(G.over)return reached}yield {ev:'skill',p:p.i,sk:'纏印'}}
  }
  return reached;
}
function* doResearch(G,p,el,cards){
  removeCards(p,cards);cards.forEach(function(c){G.discard.push(c)});
  G.stats.research++;var C=G.C,from=p.tech[el];
  yield* advance(G,p,el,C.RESEARCH_STEPS,'research'); if(G.over)return;
  if(C.X_STEP_SCORE){addScore(G,p,(p.tech[el]-from)*C.X_STEP_SCORE,'resstep');if(G.over)return}
  if(C.X_RES_SP&&(p.spRes||0)<C.X_RES_SP_MAX){var g=Math.min(C.X_RES_SP,C.X_RES_SP_MAX-(p.spRes||0));p.spRes=(p.spRes||0)+g;p.sp+=g;yield {ev:'sp',p:p.i,n:g,why:'外交'}}
  if(C.X_RES_TOKEN){var hit=null;myLanes(G,p.i).forEach(function(l){l.sides[p.i].armies.forEach(function(a){if(!hit&&a.el===el&&a.n>0)hit=a})});if(hit){hit.tokens++;yield {ev:'rally',p:p.i,army:hit.id}}}
  if(C.X_RES_DRAW){yield* drawPick(G,p,C.X_RES_DRAW,'trackPick');yield* capHand(G,p)}
}
/* ---------- 外交階段（競標） ---------- */
function bidOptions(G,p){
  var o=[{type:'none'}];if(p.marker>=0)return o;
  var cnt=cntOf(p.hand),byEl={};KINDS.forEach(function(el){byEl[el]=p.hand.filter(function(c){return kindOf(c)===el})});
  var combos=[];
  (function rec(k,acc){if(k===KINDS.length){var n=acc.reduce(function(a,b){return a+b},0);if(n)combos.push(acc.slice());return}
    for(var x=0;x<=cnt[KINDS[k]];x++){acc.push(x);rec(k+1,acc);acc.pop()}})(0,[]);
  G.rdisp.forEach(function(s,slot){if(!s||(s.bid&&s.bid.p===p.i))return;
    combos.forEach(function(cb){var cards=[];KINDS.forEach(function(el,k){cards=cards.concat(byEl[el].slice(0,cb[k]))});
      if(cards.length<(G.C.BID_MIN||1))return;
      var v=bidValue(s.id,cntOf(cards)),cv=s.bid?bidValue(s.id,cntOf(s.bid.cards)):0,cp=s.bid?(s.bid.pts||0):0,pts=0;
      if(G.C.OPEN_BID&&s.bid){if(v>cv)pts=0;else if(G.C.BID_PTS&&v===cv&&p.score>=cp+1)pts=cp+1;else return}   /* 明標：只列搶得到的；同價值可補金幣片 */
      o.push({type:'bid',slot:slot,id:s.id,cards:cards,n:cards.length,val:v,pts:pts,vs:s.bid?s.bid.cards.length:0,cur:cv,curPts:cp})})});
  return o;
}
function refillR(G,slot){
  if(!G.rdeck.length&&G.rdiscard.length){G.rdeck=shuffle(G.rdiscard,G.r);G.rdiscard=[]}
  G.rdisp[slot]=G.rdeck.length?{id:G.rdeck.pop(),bid:null}:null;
}
/* 戰略台由弱到強（卡號小到大）從左排到右；標記跟著卡走 */
function sortR(G){
  G.rdisp.sort(function(a,b){return (a?a.id:99)-(b?b.id:99)});
  G.players.forEach(function(p){p.marker=-1});
  G.rdisp.forEach(function(s,k){if(s&&s.bid)G.players[s.bid.p].marker=k});
}
function* gainRCard(G,p,id){
  var rc=RCARDS[id];yield {ev:'rclaim',p:p.i,id:id};G.stats.research++;
  function* pickAny(nn){
    var po=[];(function rec(st,acc){if(acc.length===nn){
        if(acc.some(function(e){return p.tech[e]<G.C.TRACK_END}))po.push({els:acc.slice()});return}
      for(var q=st;q<4;q++){acc.push(ELS[q]);rec(q,acc);acc.pop()}})(0,[]);   /* 任選 +n：格數任意分配到各軌 */
    if(po.length){var pk=po[yield {t:'ask',p:p.i,kind:'rpick',opts:po,n:nn}];for(var k2=0;k2<pk.els.length;k2++){yield* advance(G,p,pk.els[k2],1,'research');if(G.over)return}}
  }
  if(rc.m==='one'){yield* advance(G,p,rc.el,rc.n,'research');if(G.over)return;if(rc.ex){yield* advance(G,p,rc.ex,1,'research');if(G.over)return}if(rc.any){yield* pickAny(rc.any);if(G.over)return}}
  else if(rc.m==='two'||rc.m==='three'){for(var k=0;k<rc.els.length;k++){yield* advance(G,p,rc.els[k],1,'research');if(G.over)return}}
  else{yield* pickAny(rc.n||2);if(G.over)return}
  if(rc.pt){addScore(G,p,rc.pt,'rcard');yield {ev:'rpt',p:p.i,n:rc.pt};if(G.over)return}
  if(rc.sp){p.sp+=rc.sp;var st=G.stats.src[p.i];st.spGain=(st.spGain||0)+rc.sp;yield {ev:'sp',p:p.i,n:rc.sp,why:'外交卡'}}
  for(var c=0;c<rc.cup;c++){gainCup(G,p,'外交卡');yield {ev:'rcup',p:p.i};if(G.over)return}
}
/* ---------- V4 聖物卡賣牌與兌換工具 ---------- */
function relicCardMatches(G,p,c,el){var k=kindOf(c);return k===el||isWildFor(G,p,c,el)}
function relicCardsFit(G,p,id,cards){
  var rd=RELICS[id];if(!rd||!cards)return false;
  if(cards.length===0)return true;
  if(cards.length>rd.sell.length)return false;
  if(cards.length===1)return relicCardMatches(G,p,cards[0],rd.sell[0])||relicCardMatches(G,p,cards[0],rd.sell[1]);
  return (relicCardMatches(G,p,cards[0],rd.sell[0])&&relicCardMatches(G,p,cards[1],rd.sell[1]))||
         (relicCardMatches(G,p,cards[0],rd.sell[1])&&relicCardMatches(G,p,cards[1],rd.sell[0]));
}
function relicSellPreview(G,p,cards){
  if(!cards||!cards.length)return 0;
  if(!G.tracks)return cards.reduce(function(a,c){return a+sellPrice(G,p,elOf(c),elOf(c))},0);
  var snap={};ELS.forEach(function(el){snap[el]=G.tracks[el].slice()});
  var left=cards.slice(),tot=0;
  while(left.length){
    var best=0,bg=-1;
    left.forEach(function(c,idx){var g=sellGain(G,p,c);if(g>bg){bg=g;best=idx}});
    var sc=left.splice(best,1)[0];
    tot+=bg;
    returnCard(G,sc);
  }
  ELS.forEach(function(el){G.tracks[el]=snap[el]});
  return tot;
}
function relicPayOptions(G,p,tk){
  var id=G.publicTactics[tk],rd=RELICS[id];if(!rd)return [];
  var disc=(G.relicDisc&&G.relicDisc[tk])||0,need=Math.max(0,rd.scoreCost-disc);
  var out=[],seen={},hand=p.hand;
  var spv=G.C.RELIC_SP_SELL||0,spExtra=spv?Math.max(0,p.sp-rd.spCost):0;
  function tryCombo(cards){
    var key=cards.map(kindOf).sort().join('|');
    if(seen[key])return;
    var sv=relicSellPreview(G,p,cards),rem=Math.max(0,need-sv);
    seen[key]=1;
    /* 多的戰略點每點折抵 RELIC_SP_SELL 分（超額不找零） */
    for(var s=0;s<=spExtra&&(s===0||(s-1)*spv<rem);s++){
      var pay=Math.max(0,rem-s*spv);
      if(p.score<pay)continue;
      out.push({cards:cards.slice(),sellVal:sv,spSell:s,pay:pay,need:need,disc:disc});
    }
  }
  tryCombo([]);
  for(var i=0;i<hand.length;i++){
    if(relicCardMatches(G,p,hand[i],rd.sell[0])||relicCardMatches(G,p,hand[i],rd.sell[1]))tryCombo([hand[i]]);
  }
  for(var i1=0;i1<hand.length;i1++){
    for(var i2=i1+1;i2<hand.length;i2++){
      if(relicCardsFit(G,p,id,[hand[i1],hand[i2]]))tryCombo([hand[i1],hand[i2]]);
    }
  }
  return out;
}
function tacChoices(G,p,tk,learn){var C=G.C,co=[];
  if(C.TEST_MODE){
    /* 測試模式：① 場上兩個隊長皆可學／替換同階；② 聖物改於出戰階段兌換，不在外交後提供 */
    var slots=(G.publicTactics||[]);
    if(learn&&p.tactics.length<C.TACTIC_HOLD){
      slots.forEach(function(tid,k){
        if(tid&&!isRelic(tid)&&!p.tactics.some(function(t){return t.id===tid}))co.push({type:'learn',id:tid,k:k});
      });
    }
    p.tactics.forEach(function(t){if(t.lv<3)co.push({type:'up',id:t.id,lv:t.lv+1})});
    slots.forEach(function(tid,k){
      if(tid&&!isRelic(tid))p.tactics.forEach(function(t){if(t.id!==tid)co.push({type:'swap',mine:t.id,id:tid,lv:t.lv,k:k})});
    });
    return co;
  }
  var tid=G.publicTactics[tk];
  if(isRelic(tid)){
    if(learn){
      var rd=RELICS[tid],rOpts=relicPayOptions(G,p,tk);
      if(rOpts.length){
        var disc=(G.relicDisc&&G.relicDisc[tk])||0,need=Math.max(0,rd.scoreCost-disc);
        co.push({type:'relic',id:tid,k:tk,cost:rd.spCost,need:need,disc:disc,goalCut:rd.goalCut});
      }
    }
    p.tactics.forEach(function(t){if(t.lv<3)co.push({type:'up',id:t.id,lv:t.lv+1})});
    return co;
  }
  if(learn&&tid&&p.tactics.length<C.TACTIC_HOLD&&!p.tactics.some(function(t){return t.id===tid}))co.push({type:'learn',id:tid,k:tk});
  p.tactics.forEach(function(t){if(t.lv<3)co.push({type:'up',id:t.id,lv:t.lv+1})});
  if(tid)p.tactics.forEach(function(t){if(t.id!==tid)co.push({type:'swap',mine:t.id,id:tid,lv:t.lv,k:tk})});
  return co}
function refillPublicTactics(G){
  var refilled=false;
  for(var k=0;k<G.publicTactics.length;k++){
    if(!G.publicTactics[k]&&G.tacticDeck.length){
      var nxt=G.tacticDeck.shift();
      G.publicTactics[k]=nxt;
      if(G.tacPot)G.tacPot[k]=isRelic(nxt)?0:(G.C.TAC_POT_INIT||0);
      if(G.relicDisc)G.relicDisc[k]=0;
      refilled=true;
    }
  }
  return refilled;
}
function* applyRelic(G,p,ch,payOpt){
  var rd=RELICS[ch.id],tk=ch.k;
  var disc=(G.relicDisc&&G.relicDisc[tk])||0,need=Math.max(0,rd.scoreCost-disc);
  var cards=(payOpt.cards||[]).slice();
  if(!relicCardsFit(G,p,ch.id,cards)||cards.some(function(c){return p.hand.indexOf(c)<0}))return false;
  var spS=G.C.RELIC_SP_SELL?Math.max(0,payOpt.spSell|0):0;
  var sv=relicSellPreview(G,p,cards),pay=Math.max(0,need-sv-spS*(G.C.RELIC_SP_SELL||0));
  if(p.score<pay||p.sp<rd.spCost+spS)return false;
  p.sp-=rd.spCost+spS;
  if(cards.length){
    removeCards(p,cards);
    var left=cards.slice(),evs=[];
    while(left.length){
      var best=0,bg=-1;
      left.forEach(function(c,idx){var g=sellGain(G,p,c);if(g>bg){bg=g;best=idx}});
      var sc=left.splice(best,1)[0],rt=returnCard(G,sc);
      evs.push({ev:'sellBack',p:p.i,card:sc,el:rt.el,slot:rt.slot,gain:bg,why:'relic'});
    }
    for(var e=0;e<evs.length;e++)yield evs[e];
  }
  if(pay>0){p.score-=pay;var sr=G.stats.src[p.i];sr.relicPay=(sr.relicPay||0)-pay}
  p.relics.push(ch.id);
  G.publicTactics[tk]=null;
  if(G.relicDisc)G.relicDisc[tk]=0;
  reduceGoal(G,p,rd.goalCut,'relic');
  yield {ev:'relic',p:p.i,id:ch.id,k:tk,pay:pay,sold:cards.length,sellVal:sv,spSell:spS,goalCut:rd.goalCut};
  if(!G.over&&refillPublicTactics(G))yield {ev:'rrefill'};   /* 12/11 Aben：招募區被拿走立即補 */
  return true;
}
function* applyTac(G,p,ch){
  if(ch.type==='learn'&&G.tacPot&&G.tacPot[ch.k]){var pot=G.tacPot[ch.k];G.tacPot[ch.k]=0;addScore(G,p,pot,'tacPot');yield {ev:'tacPot',p:p.i,n:pot,id:ch.id}}
  if(ch.type==='learn'){p.tactics.push({id:ch.id,lv:1});p.learned++;G.publicTactics[ch.k]=null;if(G.tacPot)G.tacPot[ch.k]=0;yield {ev:'tactic',p:p.i,type:'learn',id:ch.id,lv:1};if(refillPublicTactics(G))yield {ev:'rrefill'}}
  else if(ch.type==='up'){var tu=p.tactics.filter(function(x){return x.id===ch.id})[0];tu.lv++;yield {ev:'tactic',p:p.i,type:'up',id:ch.id,lv:tu.lv,hidden:!!tu.hidden}}
  else if(ch.type==='swap'){var mk=-1;p.tactics.forEach(function(x,q){if(x.id===ch.mine)mk=q});var wasH=!!(p.tactics[mk]&&p.tactics[mk].hidden);G.publicTactics[ch.k]=ch.mine;p.tactics[mk]={id:ch.id,lv:ch.lv};yield {ev:'tactic',p:p.i,type:'swap',id:ch.id,from:ch.mine,lv:ch.lv,fromHidden:wasH}}
}
/* 改選隊長時：出價牌全放回，其中最高價那張 ×2 視為賣出 */
function bestSell(G,p,cards){var b=0;cards.forEach(function(c){b=Math.max(b,sellGain(G,p,c))});return b}
/* 得標定價：外交卡／學隊長 2 張，升級／替換 1 張；超過定價的張數，每張賣出 1 次（挑最高價的賣） */
function tallySell(G,p,k,g,n){var s=G.stats.src[p.i];s['S_'+k]=(s['S_'+k]||0)+g;s['N_'+k]=(s['N_'+k]||0)+(n||1);var f=frontSellBonus(G,p)*(n||1),w=(has(p,'water',4)?G.C.SPRING:0)*(n||1);s.S_front=(s.S_front||0)+f;s.S_spring=(s.S_spring||0)+w}
function claimPrice(G,t){var P=G.C.CLAIM_PRICE||{};return P[t]!=null?P[t]:0}
function claimSells(G,t,n){return G.C.CLAIM_PRICE?Math.max(0,n-claimPrice(G,t)):(t==='card'?0:1)}
function* sellBackN(G,p,cards,k){var left=cards.slice(),evs=[],tot=0;
  for(var j=0;j<k&&left.length;j++){var best=null,bg=-1;left.forEach(function(c){var g=sellGain(G,p,c);if(g>bg){bg=g;best=c}});
    var rt=returnCard(G,best);left.splice(left.indexOf(best),1);tot+=bg;evs.push({ev:'sellBack',p:p.i,card:best,el:rt.el,slot:rt.slot,gain:bg,why:'bid'})}
  left.forEach(function(c){returnCard(G,c)});G.limbo=[];
  if(tot){tallySell(G,p,'win',tot,evs.length);addScore(G,p,tot,'sell')}for(var e=0;e<evs.length;e++)yield evs[e]}
function estSell(G,p,cards,k){return cards.map(function(c){return sellGain(G,p,c)}).sort(function(a,b){return b-a}).slice(0,k).reduce(function(a,b){return a+b},0)}
function* sellBack(G,p,cards){var best=null,bg=-1;cards.forEach(function(c){var g=sellGain(G,p,c);if(g>bg){bg=g;best=c}});
  var rt=returnCard(G,best);cards.forEach(function(c){if(c!==best)returnCard(G,c)});
  tallySell(G,p,'out',bg);addScore(G,p,bg,'sell');yield {ev:'sellBack',p:p.i,card:best,el:rt.el,slot:rt.slot,gain:bg,why:'bid'}}
function* bidPhase(G,p){
  var C=G.C;if(C.BID_REQ){yield* bidPhaseReq(G,p);return}
  /* 1. 得標 */
  if(p.marker>=0){var slot=p.marker,s=G.rdisp[slot];p.marker=-1;
    var bn=s.bid.cards.length,bcards=s.bid.cards.slice();s.bid=null;if(!C.BID_TACTIC)G.rdiscard.push(s.id);
    if(C.TRACKS&&C.BID_TACTIC){G.limbo=bcards}   /* 出價牌下面再決定：結算外交卡＝放回；改選隊長＝先賣 1 張（最高價 ×2） */
    else if(C.TRACKS&&!C.BID_SELL){bcards.forEach(function(c){returnCard(G,c)})}
    else if(C.TRACKS){var so=[],seenK={};bcards.forEach(function(c){var k=kindOf(c);if(seenK[k])return;seenK[k]=1;so.push({card:c,kind:k,gain:sellGain(G,p,c)})});
      var sx=so[so.length>1?yield {t:'ask',p:p.i,kind:'rsell',opts:so}:0];
      var g1=sellGain(G,p,sx.card),rt1=returnCard(G,sx.card);bcards.forEach(function(c){if(c!==sx.card)returnCard(G,c)});
      addScore(G,p,g1,'sell');yield {ev:'sellBack',p:p.i,card:sx.card,el:rt1.el,slot:rt1.slot,gain:g1,why:'bid'};if(G.over)return}
    else bcards.forEach(function(c){G.discard.push(c)});
    if(!C.BID_TACTIC)refillR(G,slot);   /* 合併競標：等選完才決定外交卡要不要換（改拿隊長時外交卡留在台上） */
    yield {ev:'rwin',p:p.i,slot:slot,id:s.id,n:bn};
    if(C.BID_TACTIC&&C.CLAIM_PRICE&&C.TRACKS){var tk=slot<2?0:1,co=[{type:'card',id:s.id}].concat(tacChoices(G,p,tk,true)).filter(function(x){return claimPrice(G,x.type)<=bn});
      if(!co.length)co=[{type:'card',id:s.id}];   /* 張數不夠任何定價時（舊局面），照樣結算外交卡 */
      co.forEach(function(x){x.ns=claimSells(G,x.type,bn);x.sv=estSell(G,p,bcards,x.ns)});
      var ch=co[co.length>1?yield {t:'ask',p:p.i,kind:'rclaim',opts:co,tac:G.publicTactics[tk]}:0];
      yield* sellBackN(G,p,bcards,ch.ns);if(G.over)return;
      if(ch.type==='card'){G.rdiscard.push(s.id);refillR(G,slot);yield {ev:'rrefill'};yield* gainRCard(G,p,s.id);if(G.over)return}
      else yield* applyTac(G,p,ch)}
    else if(C.BID_TACTIC){var tk=slot<2?0:1,co=[{type:'card',id:s.id}].concat(tacChoices(G,p,tk,true));
      var ch=co[co.length>1?yield {t:'ask',p:p.i,kind:'rclaim',opts:co,tac:G.publicTactics[tk],sell:C.OPEN_BID&&C.TRACKS?bestSell(G,p,bcards):0}:0];
      G.limbo=[];
      if(ch.type==='card'){if(C.TRACKS)bcards.forEach(function(c){returnCard(G,c)});G.rdiscard.push(s.id);refillR(G,slot);yield {ev:'rrefill'};yield* gainRCard(G,p,s.id);if(G.over)return}
      else{if(C.OPEN_BID&&C.TRACKS){yield* sellBack(G,p,bcards);if(G.over)return}else if(C.TRACKS)bcards.forEach(function(c){returnCard(G,c)});
        yield* applyTac(G,p,ch)}
    }
    else{if(C.TRACKS)bcards.forEach(function(c){returnCard(G,c)});yield* gainRCard(G,p,s.id);if(G.over)return}
  }
  /* 2. 競標（可選，1 次） */
  var opts=bidOptions(G,p);if(opts.length<2)return;
  var o=opts[yield {t:'ask',p:p.i,kind:'bid',opts:opts}];
  if(o.type!=='bid')return;
  var sl=G.rdisp[o.slot];removeCards(p,o.cards);var bp=Math.max(0,Math.min(p.score,o.pts||0));if(bp){p.score-=bp;var sb=G.stats.src[p.i];sb.bidPts=(sb.bidPts||0)-bp}
  if(!sl.bid){sl.bid={p:p.i,cards:o.cards.slice(),pts:bp};p.marker=o.slot;yield {ev:'rbid',p:p.i,slot:o.slot,n:o.cards.length,pts:bp};return}
  var cur=sl.bid,q=G.players[cur.p],cv=bidValue(sl.id,cntOf(cur.cards));
  if(o.val>cv||(o.val===cv&&bp>(cur.pts||0))){q.marker=-1;sl.bid={p:p.i,cards:o.cards.slice(),pts:bp};p.marker=o.slot;
    if(C.OPEN_BID&&C.TRACKS){   /* 明標：被搶的人牌不退（放回軌道）；≥3 張可學／升級／替換，≥2 張可升級／替換 */
      G.limbo=cur.cards.slice();
      yield {ev:'rbid',p:p.i,slot:o.slot,n:o.cards.length,pts:bp,over:cur.p,lost:cur.cards.length,lostPts:cur.pts||0};
      /* 被搶標：牌不退回。改拿隊長（≥3 張可學、≥2 張可升級／替換）＝牌放回不賣；不要隊長＝牌全放回並賣 1 張（最高價那張） */
      var nk=cur.cards.length,tc=[{type:'sell',gain:bestSell(G,q,cur.cards)}].concat(tacChoices(G,q,o.slot<2?0:1,true));   /* 被搶標：不分張數，都可學／升級／替換（出價本來就至少 2 張） */
      var qc=tc[tc.length>1?yield {t:'ask',p:q.i,kind:'outbidTac',opts:tc,n:nk}:0];G.limbo=[];
      if(qc.type==='sell'){yield* sellBack(G,q,cur.cards);if(G.over)return}
      else{cur.cards.forEach(function(c){returnCard(G,c)});yield* applyTac(G,q,qc)}
      return}
    q.hand=q.hand.concat(cur.cards);
    yield {ev:'rbid',p:p.i,slot:o.slot,n:o.cards.length,over:cur.p,back:cur.cards.length}}
  else{p.hand=p.hand.concat(o.cards);yield {ev:'rlose',p:p.i,slot:o.slot,n:o.cards.length,vs:cur.p}}
}

/* ---------- 外交（需求制，BID_REQ） ---------- */
/* 一張牌能不能當某顏色（用於外交需求與換聖物賣牌）：純色＝本色；雙色／四色皆可直接選其所含任一顏色；擬態水僅限出戰，不適用於此 */
function isWildFor(G,p,c,el){var k=kindOf(c);if(k===el)return false;if(DUAL[k])return DUAL[k].indexOf(el)>=0;return false}
function reqCardCost(G,p,c,el){var k=kindOf(c),tier=el==='any'?0:(k===el?0:(k==='all'?2:(DUAL[k]?1:2)));return tier*100+sellGain(G,p,c)}
/* 把一組牌拆成「所需」＋「多出」；不滿足所需回 null。雙色／四色牌皆可當所含顏色且不限張數；所需優先用純色、賣價低的牌 */
function reqSplit(G,p,id,cards){var rc=RCARDS[id],need=rc.req,n=cards.length,m=need.length;if(n<m)return null;
  var best=null,bestCost=1e18,used=[],pick=[];
  (function dfs(t,cost){if(cost>=bestCost)return;if(t===m){bestCost=cost;best=pick.slice();return}
    var el=need[t];for(var q=0;q<n;q++){if(used[q])continue;var c=cards[q];
      if(el!=='any'&&kindOf(c)!==el&&!isWildFor(G,p,c,el))continue;
      used[q]=1;pick.push(q);dfs(t+1,cost+reqCardCost(G,p,c,el));pick.pop();used[q]=0}})(0,0);
  if(!best)return null;
  return {req:best.map(function(q){return cards[q]}),extra:cards.filter(function(_,q){return best.indexOf(q)<0})}}
function reqExact(G,p,id,rs){var c=reqSplit(G,p,id,rs);return !!c&&!c.extra.length&&rs.length===RCARDS[id].req.length}
/* 搶標模式：搶標後必須付得起補償（出價後手上還剩至少 1 張牌，或還有 2 分），否則不能搶 */
function canSnatchPay(G,p,s,n,rp){if(!G.C.SNATCH_MODE||!s.bid||s.bid.p===p.i)return true;return p.hand.length-n>=1||p.score-rp>=2}
function bidOptionsReq(G,p){
  var o=[{type:'none'}];if(p.marker>=0)return o;
  G.rdisp.forEach(function(s,slot){if(!s||(s.bid&&s.bid.p===s.bid.p&&s.bid.p===p.i))return;var rc=RCARDS[s.id];if(p.score<(rc.reqPts||0))return;
    var sp=reqSplit(G,p,s.id,p.hand);if(!sp)return;
    var rest=sp.extra.slice().sort(function(a,b){return sellGain(G,p,b)-sellGain(G,p,a)});
    var kmin=s.bid?s.bid.extra.length+1:0;
    for(var k=kmin;k<=rest.length;k++){var ex=rest.slice(0,k);if(!canSnatchPay(G,p,s,sp.req.length+k,rc.reqPts||0))continue;o.push({type:'bid',slot:slot,id:s.id,cards:sp.req.concat(ex),req:sp.req,extra:ex,n:sp.req.length+k,ext:k,vs:s.bid?s.bid.extra.length:-1,pts:rc.reqPts||0})}});
  return o}
/* 得標多出資源：玩家自選賣掉哪些牌（依市價給分並放回傭兵貿易軌），未賣掉的全部各換 1 點戰略點（並放回傭兵貿易軌） */
function* allocExtraRes(G,p,cards,slot){
  var left=cards?cards.slice():[];
  if(!left.length){G.limbo=[];return}
  G.limbo=left;
  while(left.length){
    var co=[{type:'sp',n:left.length}];
    left.forEach(function(c,q){co.push({type:'sell',idx:q,card:c,kind:kindOf(c),gain:sellGain(G,p,c)})});
    var ch=co[yield {t:'ask',p:p.i,kind:'rextraSell',opts:co,cards:left.slice(),slot:slot}];
    if(ch.type==='sp'){
      var cnt=left.length;
      left.forEach(function(c){returnCard(G,c)});
      left.length=0;G.limbo=[];
      p.sp+=cnt;var stE=G.stats.src[p.i];stE.spGain=(stE.spGain||0)+cnt;
      yield {ev:'sp',p:p.i,n:cnt,why:'多出資源換點'};
      return;
    }
    var sc=left.splice(ch.idx,1)[0],g=sellGain(G,p,sc),rt=returnCard(G,sc);
    tallySell(G,p,'win',g,1);addScore(G,p,g,'sell');
    yield {ev:'sellBack',p:p.i,card:sc,el:rt.el,slot:rt.slot,gain:g,why:'bid'};
    if(G.over)return;
  }
  G.limbo=[];
}
/* 外交成功（得標）後：用持有戰略點兌換下方隊長或聖物（2 點學隊長／1 點升級／1 點替換同階／1 點+金幣換聖物，12/11 起學走或換走立即補牌） */
function* allocTacticsBySP(G,p,tk,slot){
  while(p.sp>0){
    var co=[{type:'done',sp:p.sp}];
    tacChoices(G,p,tk,true).forEach(function(x){
      x.cost=x.type==='learn'?2:1;
      if(x.cost<=p.sp)co.push(x);
    });
    if(co.length===1)break;
    var ch=co[yield {t:'ask',p:p.i,kind:'rextra',opts:co,sp:p.sp,tk:tk,slot:slot,why:'win'}];
    if(ch.type==='done')break;
    if(ch.type==='relic'){
      var rOpts=relicPayOptions(G,p,ch.k);
      if(!rOpts.length)continue;
      var askOpts=rOpts.concat([{cancel:true}]);
      var pick=askOpts[yield {t:'ask',p:p.i,kind:'relicPay',opts:askOpts,id:ch.id,k:ch.k,need:ch.need,disc:ch.disc,goalCut:ch.goalCut,slot:slot}];
      if(pick.cancel)continue;
      yield* applyRelic(G,p,ch,pick);
      if(G.over)return;
      continue;
    }
    p.sp-=ch.cost;
    yield* applyTac(G,p,ch);
    if(G.over)return;
  }
}
/* 得標結算（持續領標到下次外交階段；搶標模式下搶標當下立即結算） */
function* resolveRWin(G,p){
  var slot=p.marker,s=G.rdisp[slot],b=s.bid;p.marker=-1;s.bid=null;var tk=slot<2?0:1;
    b.req.forEach(function(c){returnCard(G,c)});
    G.limbo=b.extra.slice();
    yield {ev:'rwin',p:p.i,slot:slot,id:s.id,n:b.cards.length};
    /* 得標當下立即獲得 1 點戰略點 */
    p.sp+=1;var stW=G.stats.src[p.i];stW.spGain=(stW.spGain||0)+1;
    yield {ev:'sp',p:p.i,n:1,why:'得標'};
    yield* gainRCard(G,p,s.id);if(G.over)return;   /* 外交先跑，卡留在台上 */
    yield* allocExtraRes(G,p,b.extra,slot);if(G.over)return;
    yield* allocTacticsBySP(G,p,tk,slot);if(G.over)return;
    G.rdiscard.push(s.id);refillR(G,slot);yield {ev:'rrefill'}}
/* 搶標模式：搶標者立即選擇付給被搶者 2 分或任 1 張手牌 */
function* snatchPay(G,p,q,slot){
  var co=[];if(p.score>=2||!p.hand.length)co.push({type:'pts',n:2});
  p.hand.forEach(function(c){co.push({type:'card',card:c,kind:kindOf(c)})});
  if(!co.length)return;
  var ch=co.length===1?co[0]:co[yield {t:'ask',p:p.i,kind:'snatchPay',opts:co,to:q.i,slot:slot}];
  if(ch.type==='pts'){var n=Math.min(2,p.score);addScore(G,p,-n,'snatch');addScore(G,q,n,'snatch');yield {ev:'snatchPay',p:p.i,to:q.i,pts:n};return}
  removeCards(p,[ch.card]);q.hand.push(ch.card);yield {ev:'snatchPay',p:p.i,to:q.i,card:ch.card,kind:ch.kind}}
function* bidPhaseReq(G,p){
  if(p.marker>=0){yield* resolveRWin(G,p);if(G.over)return}
  var opts=bidOptionsReq(G,p);if(opts.length<2){if(p.marker<0)yield {ev:'bidSkip',p:p.i};return}
  var o=opts[yield {t:'ask',p:p.i,kind:'bid',opts:opts}];
  if(o.type!=='bid')return;
  var sl=G.rdisp[o.slot],sp=reqSplit(G,p,sl.id,o.cards);   /* 玩家可能自己選牌：重新拆 */
  if(o.reqSel&&sp){var rs=o.reqSel.filter(function(c){return o.cards.indexOf(c)>=0}),chk=reqSplit(G,p,sl.id,rs);   /* 玩家自己指定哪些當所需 */
    if(chk&&!chk.extra.length&&rs.length===RCARDS[sl.id].req.length)sp={req:rs,extra:o.cards.filter(function(c){return rs.indexOf(c)<0})}}
  if(!sp||(sl.bid&&sp.extra.length<=sl.bid.extra.length)||!canSnatchPay(G,p,sl,o.cards.length,RCARDS[sl.id].reqPts||0)||o.cards.some(function(c){return p.hand.indexOf(c)<0})){yield {ev:'rlose',p:p.i,slot:o.slot,n:o.cards.length,vs:sl.bid?sl.bid.p:-1};return}
  removeCards(p,o.cards);var rp=RCARDS[sl.id].reqPts||0;if(rp){p.score-=rp;var sb=G.stats.src[p.i];sb.bidPts=(sb.bidPts||0)-rp}
  var cur=sl.bid;sl.bid={p:p.i,cards:o.cards.slice(),req:sp.req,extra:sp.extra,pts:rp};p.marker=o.slot;
  if(!cur){yield {ev:'rbid',p:p.i,slot:o.slot,n:o.cards.length,ext:sp.extra.length};return}
  var q=G.players[cur.p];q.marker=-1;
  yield {ev:'rbid',p:p.i,slot:o.slot,n:o.cards.length,ext:sp.extra.length,over:cur.p,lost:cur.cards.length};
  /* 被搶標：1) 所需資源先換戰略點（每張 +1 點）並丟回傭兵貿易區；2) 多出資源再依丟回當下市價依序賣出給分 */
  var reqN=cur.req?cur.req.length:0;
  if(reqN){
    cur.req.forEach(function(c){returnCard(G,c)});
    q.sp+=reqN;var stO=G.stats.src[q.i];stO.spGain=(stO.spGain||0)+reqN;
    yield {ev:'sp',p:q.i,n:reqN,why:'被搶標'};
  }
  var exC=cur.extra?cur.extra.slice():[];
  if(exC.length){
    var tot=0,evs=[];
    while(exC.length){
      var best=0,bg=-1;
      exC.forEach(function(c,idx){var g=sellGain(G,q,c);if(g>bg){bg=g;best=idx}});
      var sc2=exC.splice(best,1)[0],rt2=returnCard(G,sc2);
      tot+=bg;evs.push({ev:'sellBack',p:q.i,card:sc2,el:rt2.el,slot:rt2.slot,gain:bg,why:'out'});
    }
    if(tot){tallySell(G,q,'out',tot,evs.length);addScore(G,q,tot,'sell')}
    for(var e=0;e<evs.length;e++)yield evs[e];
  }
  /* 搶標模式：付被搶者 2 分或 1 張牌，並視為外交成功，立即結算（不再等下一輪） */
  if(G.C.SNATCH_MODE&&!G.over){
    yield* snatchPay(G,p,q,o.slot);if(G.over)return;
    yield* resolveRWin(G,p);
  }}
function* doWar(G,p,o){
  var C=G.C,i=p.i;
  removeCards(p,o.cards);if(!C.TRACKS)o.cards.forEach(function(c){G.discard.push(c)});
  var a={id:armyId++,el:o.el,p:C.ARMY[o.el].p,n:C.ARMY[o.el].n,tokens:o.lane==='keep'?0:1,owner:i,cards:C.TRACKS?o.cards.slice():[]};
  var lane=null;
  if(o.lane==='keep'){p.keep.push(a)}
  else{lane=G.lanes[o.lane];lane.sides[i].armies.push(a)}
  G.stats.deploys[o.el]=(G.stats.deploys[o.el]||0)+1;
  yield {ev:'deploy',p:i,el:o.el,lane:o.lane,army:a.id};
  /* 測試模式2：鬥火（火 3★）派軍隊出戰時獲得 1 戰略點（不限次數） */
  if(C.TEST_MODE2&&has(p,'fire',4)){
    p.flags.fire4Used=(p.flags.fire4Used||0)+1;
    p.sp+=1;
    yield {ev:'skill',p:i,sk:'鬥火',sp:1};
  }
  /* 炎座：放進堡壘時，從招募區拿 1 張（不補，下家選擇變少） */
  if(o.lane==='keep'&&C.TRACKS){yield* drawPick(G,p,1,'keepPick')}
  else if(o.lane==='keep'&&G.recruit.length){var ro=G.recruit.map(function(c,k){return {idx:k,card:c,el:elOf(c)}});
    var kk=yield {t:'ask',p:i,kind:'keepPick',opts:ro};var ck=G.recruit.splice(kk,1)[0];p.hand.push(ck);yield {ev:'take',p:i,card:ck,from:'recruit'}}
  /* 隊長：全部觸發，順序自己決定；每張隊長同一回合限用一次；TAC_BORROW：三選一（自己／場上 I 階付 1 分／他人照階數付分，需對方同意） */
  if(!p.flags.usedTacs)p.flags.usedTacs={};
  var usedTacs=p.flags.usedTacs;
  var tacs=p.tactics.filter(function(t){return !usedTacs[t.id]});
  if(C.TAC_BORROW&&C.FRONT){var refused={},foe=lane?opp(lane,i):-1,lkey=lane?lane.key:'keep';
    while(true){var bo=[{src:'own'}];
      G.publicTactics.forEach(function(id,k){if(id&&!isRelic(id)&&!usedTacs[id]&&p.score>=1)bo.push({src:'pub',k:k,id:id,lv:1,cost:1,pot:G.tacPot[k]})});
      G.players.forEach(function(q){if(q.i===i)return;q.tactics.forEach(function(t){var key=q.i+':'+t.id;if(!t.hidden&&!usedTacs[t.id]&&!refused[key]&&p.score>=t.lv)bo.push({src:'opp',q:q.i,id:t.id,lv:t.lv,cost:t.lv,key:key})})});
      if(bo.length===1)break;
      var bc=bo[yield {t:'ask',p:i,kind:'tacBorrow',opts:bo,lane:lkey,foe:foe}];
      if(bc.src==='own')break;
      if(bc.src==='opp'){var q=G.players[bc.q];var ans=[{ok:true},{ok:false}][yield {t:'ask',p:q.i,kind:'lendOK',opts:[{ok:true},{ok:false}],from:i,id:bc.id,lv:bc.lv,cost:bc.cost,lane:lkey,foe:foe}];
        if(!ans.ok){refused[bc.key]=1;yield {ev:'lendNo',p:q.i,from:i,id:bc.id};continue}
        addScore(G,p,-bc.cost,'borrow');addScore(G,q,bc.cost,'lend');yield {ev:'borrow',p:i,from:q.i,id:bc.id,lv:bc.lv,cost:bc.cost};if(G.over)return}
      else{addScore(G,p,-1,'borrow');G.tacPot[bc.k]+=1;yield {ev:'borrow',p:i,from:-1,id:bc.id,lv:1,cost:1,pot:G.tacPot[bc.k]}}
      tacs=[{id:bc.id,lv:bc.lv}];break}}
  /* 12/11 Aben：兩張自己隊長且至少一張仍蓋著時，可只發動其中一張；沒用到的維持原狀（蓋著的繼續蓋著、同回合之後仍可用） */
  if(tacs.length===2){var tOpts=[[0,1],[1,0]];if(tacs[0].hidden||tacs[1].hidden)tOpts.push([0],[1]);
    var ord=yield {t:'ask',p:i,kind:'tacticOrder',opts:tOpts};var tSel=tOpts[ord]||tOpts[0];tacs=tSel.map(function(z){return tacs[z]})}
  for(var k=0;k<tacs.length;k++){
    var tkObj=tacs[k];
    var deadKeep=!lane&&(tkObj.id==='investigate'||(tkObj.lv===1&&(tkObj.id==='guerrilla'||tkObj.id==='raid'||tkObj.id==='ambush')));
    var wasHidden=!!tkObj.hidden&&!deadKeep;
    if(wasHidden)tkObj.hidden=false;
    if(!deadKeep)usedTacs[tkObj.id]=1;
    G.stats.tactUse[tkObj.id]=(G.stats.tactUse[tkObj.id]||0)+1;
    yield {ev:'tacticFire',p:i,id:tkObj.id,lv:tkObj.lv,revealed:wasHidden,deadKeep:deadKeep};
    yield* fireTactic(G,p,tkObj,a,lane); if(G.over)return;
  }
  cleanAll(G);yield* resolveHold(G);if(G.over)return;
  /* 克制這個屬性的那個屬性漲價 1 */
  if(C.WAR_COUNTER_UP){var up=BEATEN_BY[o.el];setPrice(G,up,G.market[up].price+1);yield {ev:'price',el:up,price:G.market[up].price}}
  /* 該軌外交 +1 */
  if(C.X_WAR_STEP&&!(C.X_WAR_NO_STAR&&SKILL[o.el][p.tech[o.el]+1]))yield* advance(G,p,o.el,C.X_WAR_STEP,'war');
}

/* =========================================================
   隊長效果
   ========================================================= */
function targetOpts(G,p,lane){
  var ids=[];
  if(G.C.TARGET_ANY_OPPONENT){for(var q=0;q<4;q++)if(q!==p.i)ids.push(q)}
  else if(!lane)ids=nb(p.i).slice();
  else ids.push(opp(lane,p.i));
  return ids.map(function(q){return {p:q}});
}
function randomCards(G,q,n){var out=[];for(var k=0;k<n&&q.hand.length;k++){var x=Math.floor(G.r()*q.hand.length);out.push(q.hand.splice(x,1)[0])}return out}
function* fireTactic(G,p,t,army,lane){
  var C=G.C,i=p.i,lv=t.lv,o,q;
  switch(t.id){
  case 'guerrilla':
    if(lv===1){if(!lane)break;o=targetOpts(G,p,lane).filter(function(x){return G.players[x.p].hand.length>0})}
    else{o=[];for(var x=0;x<4;x++)if(x!==i&&G.players[x].hand.length>0)o.push({p:x})}
    if(!o.length){yield {ev:'noTarget',p:i,tac:t.id};break}
    if(lv===3){   /* 2026-12-11 暗影刺客 III：任選 2 位對手，各隨機棄 1 張（有手牌的對手不足 2 位時全部） */
      var gPool=o.slice(),gPick=[];
      while(gPick.length<2&&gPool.length){var gk=(gPool.length>2-gPick.length)?yield {t:'ask',p:i,kind:'target',tac:t.id,opts:gPool,step:gPick.length+1,total:2}:0;gPick.push(gPool.splice(gk,1)[0].p)}
      for(var gq=0;gq<gPick.length;gq++){var gv=G.players[gPick[gq]],gl=randomCards(G,gv,1);gl.forEach(function(c){discardCard(G,c)});yield {ev:'discard',p:gv.i,by:i,n:gl.length}}
      break}
    q=G.players[o[o.length>1?yield {t:'ask',p:i,kind:'target',tac:t.id,opts:o}:0].p];
    var lost=randomCards(G,q,1);lost.forEach(function(c){discardCard(G,c)});
    yield {ev:'discard',p:q.i,by:i,n:lost.length};break;
  case 'plunder':
    if(lv<3){o=targetOpts(G,p,lane);q=G.players[o[o.length>1?yield {t:'ask',p:i,kind:'target',tac:t.id,opts:o}:0].p];
      var n=Math.min(lv,q.score);q.score-=n;addScore(G,p,n,'plunder');yield {ev:'steal',p:i,from:q.i,n:n}}
    else{ /* III：堡壘沒有對面戰線，只能自己加分；一般戰線可二選一。 */
      o=lane?[{mode:'hurt',q:opp(lane,i)},{mode:'gain'}]:[{mode:'gain'}];
      var md=o[yield {t:'ask',p:i,kind:'plunderMode',opts:o}];
      if(md.mode==='hurt'){q=G.players[md.q];var h=Math.min(4,q.score);q.score-=h;yield {ev:'plunderHit',p:i,from:q.i,n:h}}
      else{addScore(G,p,4,'plunder');yield {ev:'plunderGain',p:i,n:4}}}
    break;
  case 'logistics':
    if(C.TRACKS){o=[];ELS.forEach(function(el){var pr=trackPrice(G,el);if(pr)o.push({act:'sell',el:el,gain:pr});if(lv>=2&&trackLow(G,el)>=0)o.push({act:'buy',el:el})});
      if(o.length){var ct=o[yield {t:'ask',p:i,kind:'logistics',opts:o}];
        if(ct.act==='sell'){addScore(G,p,ct.gain,'logistics');yield {ev:'sell',p:i,el:ct.el,as:ct.el,gain:ct.gain,free:true}}
        else{var c0=takeTrack(G,ct.el);p.hand.push(c0);yield {ev:'take',p:i,card:c0,from:'track',el:ct.el,why:'logistics'};yield* capHand(G,p)}}
      if(lv===3){G.marketLockBy=i;yield {ev:'lock',p:i}}
      break}
    o=[];ELS.forEach(function(el){o.push({act:'sell',el:el,gain:G.market[el].price});if(lv>=2&&G.market[el].stock.length)o.push({act:'buy',el:el})});
    var ch=o[yield {t:'ask',p:i,kind:'logistics',opts:o}];
    if(ch.act==='sell'){addScore(G,p,ch.gain,'logistics');setPrice(G,ch.el,G.market[ch.el].price-1);yield {ev:'sell',p:i,el:ch.el,as:ch.el,gain:ch.gain,free:true}}
    else{var mk=G.market[ch.el],c=mk.stock.pop();p.hand.push(c);setPrice(G,ch.el,mk.price+1);yield {ev:'buy',p:i,el:ch.el,price:0,card:c,free:true};
      if(!mk.stock.length)yield* restock(G,p,ch.el);yield* capHand(G,p)}
    if(lv===3){G.marketLockBy=i;yield {ev:'lock',p:i}}
    break;
  case 'hold':
    army.shield=(army.shield||0)+(lv>=2?2:1);if(lv===3)army.hold3=true;
    yield {ev:'hold',p:i,army:army.id,n:army.shield};break;
  case 'drill':
    if(lv===1){if(army.n>0){army.n--;yield {ev:'drillCost',p:i,army:army.id}}yield* advance(G,p,army.el,1,'drill')}
    else if(lv===2)yield* advance(G,p,army.el,1,'drill');
    else{o=ELS.filter(function(el){return p.tech[el]<C.TRACK_END}).map(function(el){return {el:el}});
      if(o.length){var tr=o[yield {t:'ask',p:i,kind:'drillTrack',opts:o}].el;var got=yield* advance(G,p,tr,1,'drill');if(got){yield* drawPick(G,p,1,'trackPick');yield* capHand(G,p)}}}
    break;
  case 'investigate': {
    /* 戰略家：1 級本軍出戰可選不放「新軍隊」；2 級可將「新軍隊」轉移至其他存活戰線軍隊或不放；3 級同 2 級且對方被我方克制時多扣 1 武力片 */
    if(!lane)break;
    var io=[{act:'keep'},{act:'none'}];
    if(lv>=2){
      for(var iq=0;iq<4;iq++)armiesAll(G,iq).forEach(function(x){
        if(x.lane&&x.a!==army&&x.a.n>0)io.push({act:'move',owner:iq,army:x.a.id,el:x.a.el,lane:x.lane.key});
      });
    }
    var ic=io[yield {t:'ask',p:i,kind:'investigate',lv:lv,army:army.id,el:army.el,lane:lane?lane.key:'keep',opts:io}];
    if(ic.act==='none'){
      if(army.tokens>0)army.tokens--;
      yield {ev:'investigate',p:i,act:'none',army:army.id,lv:lv};
    }else if(ic.act==='move'){
      if(army.tokens>0)army.tokens--;
      armiesAll(G,ic.owner).forEach(function(x){if(x.a.id===ic.army)x.a.tokens++});
      yield {ev:'investigate',p:i,act:'move',army:army.id,to:ic.army,toOwner:ic.owner,lv:lv};
    }else{
      yield {ev:'investigate',p:i,act:'keep',army:army.id,lv:lv};
    }
    break;
  }
  case 'fort':
    if(C.FRONT){o=[];myLanes(G,i).forEach(function(l){if(l.front.dead<0&&l.front.hp[i]<frontMax(G,l,i))o.push({lane:l.key,toward:opp(l,i),hp:l.front.hp[i]})});
      if(o.length){var fo2=o[yield {t:'ask',p:i,kind:'fort',opts:o}],fl=G.lanes[fo2.lane];fl.front.hp[i]=Math.min(frontMax(G,fl,i),fl.front.hp[i]+C.FORT_HEAL[lv-1]);yield {ev:'fheal',p:i,lane:fl.key,hp:fl.front.hp[i]}}
      if(lv===3)p.flags.fortUntil=true;break}
    o=[];nb(i).forEach(function(n){Object.keys(C.TOWER).forEach(function(tier){var tw=p.towers[n];if(tw[tier]>0&&tw[tier]<C.TOWER[tier].hp)o.push({toward:n,tier:tier})})});
    if(o.length){var f=o[yield {t:'ask',p:i,kind:'fort',opts:o}],tw2=p.towers[f.toward];
      tw2[f.tier]=Math.min(C.TOWER[f.tier].hp,tw2[f.tier]+C.FORT_HEAL[lv-1]);yield {ev:'heal',p:i,toward:f.toward,tier:f.tier,hp:tw2[f.tier]}}
    if(lv===3)p.flags.fortUntil=true;
    break;
  case 'raid':
    if(lv===1&&!lane)break;
    var times=lv===3&&C.RAID_CHAIN_ONCE?2:1;
    if(C.FRONT){
      for(var r0=0;r0<times;r0++){
        var rl=null;
        if(lv===1){rl=lane.front.dead<0?lane:null}
        else{
          var ro2=myLanes(G,i).filter(function(l){return l.front.dead<0}).map(function(l){return {lane:l.key,def:opp(l,i),hp:l.front.hp[opp(l,i)]}});
          if(ro2.length)rl=G.lanes[ro2[ro2.length>1?yield {t:'ask',p:i,kind:'raidLane',opts:ro2}:0].lane];
        }
        if(!rl)break;
        var rfoe=opp(rl,i), rbefore=rl.front.pos;
        yield* frontHit(G,p,rfoe,rl,C.RAID_DMG[lv-1],'raid',false); if(G.over)return;
        if(lv<3||rl.front.pos===rbefore)break;
      }
      break;
    }
    for(var r=0;r<times;r++){
      var rl2=null;
      if(lv===1){rl2=lane}
      else{
        var ro3=myLanes(G,i).filter(function(l){return towerAlive(G.players[opp(l,i)].towers[i])}).map(function(l){return {lane:l.key,def:opp(l,i)}});
        if(ro3.length)rl2=G.lanes[ro3[ro3.length>1?yield {t:'ask',p:i,kind:'raidLane',opts:ro3}:0].lane];
      }
      if(!rl2)break;
      var foe=opp(rl2,i), tt=G.players[foe].towers[i], tier2=frontTier(tt); if(!tier2)break;
      var before=tt[tier2], d=Math.min(C.RAID_DMG[lv-1],before);
      tt[tier2]-=d; yield {ev:'hit',att:i,def:foe,tier:tier2,dmg:d,hp:tt[tier2],kind:'raid'};
      if(tt[tier2]>0)break;
      yield {ev:'destroy',att:i,def:foe,tier:tier2}; G.stats.destroyed++; addScore(G,p,C.TOWER[tier2].rw,'tower'); if(G.over)return; yield* drawPick(G,p,1,'towerDraw');
      var g=gainSP(G,G.players[foe],'tower'); if(g)yield {ev:'sp',p:foe,n:g,why:'塔被摧毀'};
      if(C.BID){var g0=gainSP(G,p,'tower'); if(g0)yield {ev:'sp',p:i,n:g0,why:'摧毀塔'}}
      if(!towerAlive(tt)&&!rl2.sides[i].crushed){rl2.sides[i].crushed=true; yield {ev:'crush',p:i,lane:rl2.key}}
      if(lv<3)break;
    }
    break;
  case 'ambush':
    if(lv===1&&!lane)break;
    var zones=lv===1?[lane]:myLanes(G,i);
    o=[];zones.forEach(function(l){l.sides[opp(l,i)].armies.forEach(function(b){if(b.n>0)o.push({army:b.id,el:b.el,lane:l.key,owner:opp(l,i)})})});
    if(o.length){var am=o[yield {t:'ask',p:i,kind:'ambush',opts:o}];
      zones.forEach(function(l){l.sides[am.owner]&&l.sides[am.owner].armies.forEach(function(b){if(b.id===am.army)b.n--})});
      if(lv===3)army.n++;
      yield {ev:'ambush',p:i,victim:am.army,owner:am.owner,moved:lv===3};cleanAll(G);yield* resolveHold(G)}
    break;
  case 'muster':
    if(lv===1&&G.C.TRACKS){yield* drawPick(G,p,1,'musterPick',2)}   /* 召喚師 I：拿 1 張 2 分以內的牌 */
    else if(lv===1){yield* drawPick(G,p,1,'deck')}
    else if(lv===2&&G.C.TRACKS){yield* drawPick(G,p,1,'musterPick')}
    else if(lv===2){if(G.recruit.length){var ro=G.recruit.map(function(c,k){return {idx:k,card:c,el:elOf(c)}});
      var k3=yield {t:'ask',p:i,kind:'musterPick',opts:ro};var c3=G.recruit.splice(k3,1)[0];p.hand.push(c3);yield {ev:'take',p:i,card:c3,from:'recruit'}}}
    else{   /* 2026-12-11 召喚師 III：二選一——隨機拿對面 1 張手牌，或抽 1（傭兵貿易軌免費拿 1 張） */
      o=lane?targetOpts(G,p,lane).filter(function(x){return G.players[x.p].hand.length>0}):[];   /* 沒手牌的對手不能選 */
      var mo=[];if(o.length)mo.push({mode:'steal',q:o[0].p});mo.push({mode:'draw'});
      var md3=mo.length>1?mo[yield {t:'ask',p:i,kind:'musterMode',opts:mo}]:mo[0];
      if(md3.mode==='draw'){yield* drawPick(G,p,1,G.C.TRACKS?'musterPick':'deck')}
      else{q=G.players[o[o.length>1?yield {t:'ask',p:i,kind:'target',tac:t.id,opts:o}:0].p];
        var st=randomCards(G,q,1);st.forEach(function(c){p.hand.push(c)});yield {ev:'stealCard',p:i,from:q.i,n:st.length}}}
    yield* capHand(G,p);break;
  }
}

/* =========================================================
   開局輪抽與整局流程
   ========================================================= */
function* setup(G){
  var C=G.C;
  if(C.TRACKS){for(var o0=0;o0<4;o0++){var p0=G.players[G.order[o0]];p0.hand.push(G.startPool.pop(),G.startPool.pop());p0.score=C.START_SCORE[o0]}
    yield {ev:'setupCards'};
    if(C.START_TAC_DRAFT&&!C.NO_TACTICS&&G.startTacs&&G.startTacs.length>=8){
      var pairs=[],unpicked=[];
      for(var o1=0;o1<4;o1++)pairs.push([G.startTacs.pop(),G.startTacs.pop()]);
      for(var o2=0;o2<4;o2++){
        var ps=G.players[G.order[o2]],pair=pairs[o2];
        var opts=[{id:pair[0]},{id:pair[1]}];
        var pk=yield {t:'ask',p:ps.i,kind:'startTactic',opts:opts};
        var keepId=pair[pk]?pair[pk]:pair[0],dropId=pair[pk]?pair[1-pk]:pair[1];
        ps.tactics.push(C.TEST_MODE?{id:keepId,lv:1,hidden:true}:{id:keepId,lv:1});ps.learned++;
        unpicked.push(dropId);
        yield {ev:'startTactic',p:ps.i,id:keepId,hidden:!!C.TEST_MODE};
      }
      shuffle(unpicked,G.r);
      G.publicTactics=[];
      for(var t=0;t<C.PUBLIC_TACTICS;t++)G.publicTactics.push(unpicked.shift());
      G.tacPot=G.publicTactics.map(function(id){return id&&!isRelic(id)?(C.TAC_POT_INIT||0):0});
      G.relicDisc=G.publicTactics.map(function(){return 0});
      G.tacticDeck=unpicked.concat(G.relicPile||[]);
      G.relicPile=[];
    }
    G.setupDone=true;yield {ev:'setupDone'};return}
  for(var o=0;o<4;o++){
    var pi=G.order[o],p=G.players[pi];
    fillRecruit(G,C.DRAFT_FILL[o]);
    for(var n=0;n<2;n++){var ro=G.recruit.map(function(c,k){return {idx:k,card:c,el:elOf(c)}});
      var k=yield {t:'ask',p:pi,kind:'draft',opts:ro};p.hand.push(G.recruit.splice(k,1)[0])}
    p.score=C.START_SCORE[o];
  }
  fillRecruit(G,C.RECRUIT);G.setupDone=true;
  yield {ev:'setupDone'};
}
/* 外層：記錄每個選擇（G.hist），讓 AI 可以從種子重播到任何一刻 */
function* game(G){
  var inner=gameInner(G),res=inner.next();
  while(!res.done){var y=res.value,a=yield y;
    if(y.t==='ask'){var o=y.opts[a];G.hist.push(o&&(o.cards||o.pts)?{k:a,cards:o.cards?o.cards.slice():null,pts:o.pts,req:o.reqSel?o.reqSel.slice():undefined}:a)}
    res=inner.next(a)}
}
function* gameInner(G){
  yield* setup(G);
  while(!G.over&&G.round<=G.C.MAX_ROUNDS){
    for(var o=0;o<4&&!G.over;o++){G.turn=G.order[o];yield* playTurn(G,G.turn)}
    if(!G.over)G.round++;
  }
  if(!G.over){G.timeout=true;var best=0;for(var i=1;i<4;i++){var ci=crossProg(G.players[i],G),cb=crossProg(G.players[best],G);if(ci>cb||(ci===cb&&total(G.players[i],G)>total(G.players[best],G)))best=i}G.winner=best}
  yield {ev:'end',winner:G.winner,timeout:!!G.timeout};
}

/* ---------- 稽核：任何時候都應該成立 ---------- */
function audit(G){
  var C=G.C,err=[],all=[];
  if(C.TRACKS){ELS.forEach(function(el){G.tracks[el].forEach(function(c){if(c>=0)all.push(c)});if(dualOn(G,el)>2)err.push('雙色超過 2 '+el);if(allOn(G,el)>1)err.push('四色超過 1 '+el)});
    G.players.forEach(function(p){all=all.concat(p.hand);p.keep.forEach(function(a){all=all.concat(a.cards||[])});(p.spent||[]).forEach(function(x){all=all.concat(x.cards)})});
    Object.keys(G.lanes).forEach(function(k){var l=G.lanes[k];[l.a,l.b].forEach(function(sd){l.sides[sd].armies.forEach(function(a){all=all.concat(a.cards||[])})})});
    (G.rdisp||[]).forEach(function(s){if(s&&s.bid)all=all.concat(s.bid.cards)});all=all.concat(G.limbo||[]);
    if(all.length!==TRACK_PRICE.length*4)err.push('牌數 '+all.length);var sn={};all.forEach(function(c){if(sn[c])err.push('重複牌 '+c);sn[c]=1});
    G.players.forEach(function(p){if(p.score<0)err.push('負分 '+p.i);if(p.winGoal<0)err.push('負聲望 '+p.i);if(p.sp<0)err.push('負技能點');if(p.tactics.length>C.TACTIC_HOLD)err.push('隊長超過 2')});
    return err}
  all=all.concat(G.deck,G.discard,G.recruit);ELS.forEach(function(el){all=all.concat(G.market[el].stock)});
  G.players.forEach(function(p){all=all.concat(p.hand)});
  (G.rdisp||[]).forEach(function(s){if(s&&s.bid)all=all.concat(s.bid.cards)});
  if(all.length!==4*C.DECK_EACH)err.push('牌數 '+all.length);
  var seen={};all.forEach(function(c){if(seen[c])err.push('重複牌 '+c);seen[c]=1});
  ELS.forEach(function(el){var m=G.market[el];if(m.price<C.PRICE_MIN||m.price>C.PRICE_MAX)err.push('價格 '+el+' '+m.price);
    if(m.stock.length>C.STOCK)err.push('庫存超過');m.stock.forEach(function(c){if(elOf(c)!==el)err.push('庫存屬性錯 '+el)})});
  if(G.recruit.length>C.RECRUIT)err.push('招募區 '+G.recruit.length);
  G.players.forEach(function(p){
    if(p.score<0)err.push('負分 '+p.i);if(p.cups<0)err.push('負雷印');if(p.sp<0)err.push('負技能點');
    if(p.spCounter>C.SP_COUNTER_MAX||p.spTower>C.SP_TOWER_MAX)err.push('技能點上限');
    if(p.tactics.length>C.TACTIC_HOLD)err.push('隊長超過 2');
    p.tactics.forEach(function(t){if(t.lv<1||t.lv>3)err.push('隊長等級')});
    ELS.forEach(function(el){if(p.tech[el]<0||p.tech[el]>C.TRACK_END)err.push('外交格')});
    if(p.keep.length>C.KEEP_MAX)err.push('堡壘超過');
    if(!C.FRONT)nb(p.i).forEach(function(n){var t=p.towers[n];for(var k in t)if(t[k]<0||t[k]>C.TOWER[k].hp)err.push('塔血')});
  });
  Object.keys(G.lanes).forEach(function(k){var l=G.lanes[k];[l.a,l.b].forEach(function(s){var els={};l.sides[s].armies.forEach(function(a){
    if(els[a.el])err.push('同線同屬性');els[a.el]=1;if(a.n<0)err.push('負片數')})})});
  var tset=G.publicTactics.filter(function(x){return x}).concat(G.tacticDeck);G.players.forEach(function(p){p.tactics.forEach(function(t){tset.push(t.id)})});
  var tn=TACTIC_IDS.filter(function(t){return !(C.TACTIC_OFF||{})[t]}).length;if(tset.length!==tn||new Set(tset).size!==tn)err.push('隊長牌數 '+tset.length);
  return err;
}

/* ---------- 驅動器：同步跑完一局（機器人用） ---------- */
function runSync(G,agents,onEv){
  var it=game(G),res=it.next(),steps=0;
  while(!res.done){
    if(++steps>2e6)throw new Error('steps');
    var y=res.value,ans;
    if(y.t==='ask'){ans=agents[y.p](G,y);if(!(ans>=0&&ans<y.opts.length))throw new Error('bad answer '+y.kind+' '+ans)}
    else if(onEv)onEv(y,G);
    res=it.next(ans);
  }
  return G;
}

var API={TOP_STAR:TOP_STAR,STAR_AT:STAR_AT,frontRel:frontRel,frontMax:frontMax,laneDead:laneDead,frontSellBonus:frontSellBonus,frontBuyCut:frontBuyCut,TRACK_PRICE:TRACK_PRICE,KINDS:KINDS,DUAL:DUAL,kindOf:kindOf,elsOf:elsOf,canBe:canBe,trackPrice:trackPrice,maxTrackPrice:maxTrackPrice,trackLow:trackLow,sellGain:sellGain,handCap:handCap,RCARDS:RCARDS,bidValue:bidValue,cntOf:cntOf,bidOptionsReq:bidOptionsReq,reqExact:reqExact,reqSplit:reqSplit,bidOptions:bidOptions,learnCost:learnCost,CONFIG:CONFIG,ELS:ELS,BEATS:BEATS,BEATEN_BY:BEATEN_BY,SEATS:SEATS,TACTIC_IDS:TACTIC_IDS,TNAME:TNAME,SKILL:SKILL,RELICS:RELICS,RELIC_IDS:RELIC_IDS,isRelic:isRelic,crossProg:crossProg,relicCardMatches:relicCardMatches,relicCardsFit:relicCardsFit,relicSellPreview:relicSellPreview,relicPayOptions:relicPayOptions,
  newGame:newGame,buyPrice:buyPrice,sellPrice:sellPrice,moveOf:moveOf,game:game,runSync:runSync,audit:audit,elOf:elOf,total:total,nb:nb,laneKey:laneKey,defenseOf:defenseOf,powerOf:powerOf,
  actionOptions:actionOptions,tradeOptions:tradeOptions,tacticOptions:tacticOptions,opp:opp,myLanes:myLanes,towerAlive:towerAlive,rng:rng,
  replay:function(G0,extra){var G=newGame(G0.seed,G0.cfgIn),it=game(G),res=it.next(),h=G0.hist.concat(extra||[]),k=0;
    while(!res.done){var y=res.value;if(y.t==='ask'){if(k>=h.length)return {G:G,it:it,res:res};var e=h[k++],a=typeof e==='object'?e.k:e;if(typeof e==='object'){if(e.cards)y.opts[a].cards=e.cards;if(e.pts!=null)y.opts[a].pts=e.pts;if(e.req)y.opts[a].reqSel=e.req}res=it.next(a)}else res=it.next()}
    return {G:G,it:it,res:res}},
  powerOf:powerOf,
  _t:{cleanArmies:cleanArmies,frontHit:frontHit,returnCard:returnCard,tradePhase:tradePhase,bidPhase:bidPhase,hitTowers:hitTowers,warPhase:warPhase,doWar:doWar,doBuy:doBuy,doSell:doSell,doResearch:doResearch,fireTactic:fireTactic,resolveToken:resolveToken,playTurn:playTurn,prepPhase:prepPhase,advance:advance}};
if(typeof module!=='undefined'&&module.exports)module.exports=API;else root.Rules=API;
})(this);
