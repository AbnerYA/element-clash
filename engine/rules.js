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
  STOCK:4, RECRUIT:5, CUP:3, MAX_ROUNDS:60,
  START_SCORE:[2,2,3,5], DRAFT_FILL:[3,3,4,5],
  ARMY:{wind:{p:2,n:5},earth:{p:3,n:3},water:{p:4,n:2},fire:{p:6,n:1}},
  COUNTER_SELF:true,   // 克制時：自己的軍隊 +1 片（false＝舊規則，對方 −1 片）
  TOWER:{outer:{hp:10,rw:5},mid:{hp:15,rw:10},inner:{hp:20,rw:15}},   // 由外到內；可只留 outer＋inner 變回兩塔
  RESEARCH_COST:4, RESEARCH_NEED:2, RESEARCH_STEPS:2, TRACK_END:6, END_BONUS:6,
  SP_COUNTER:1, SP_COUNTER_MAX:4, SP_TOWER:2, SP_TOWER_MAX:2,
  TACTIC_HOLD:2, TACTIC_COST:{up:1,learn:2,swap:3}, PUBLIC_TACTICS:2,
  KEEP_MAX:99, METEOR_DMG:6, FORT_HEAL:[3,5,5], RAID_DMG:[2,3,3],
  /* 文字待確認的做法（規則草案第十節） */
  TARGET_ANY_OPPONENT:false,  // 游擊／劫掠／徵召的「目標對手」＝出戰那條線對面的玩家（主堡＝左右鄰居）；true＝任何對手
  HAND_PICK_RANDOM:true,      // 棄／拿對手手牌＝隨機（手牌是蓋著的）
  AMBUSH_ZONE_IS_LANE:true,   // 伏擊的「戰區」＝戰線；「任意戰區」＝你的兩條戰線
  AMBUSH_MOVE_AS_OWN_PIECE:true, // 伏擊 III 搬過來的片＝本軍多 1 片（用本軍武力）
  RAID_CHAIN_ONCE:true,       // 突襲 III 摧毀後只再發動 1 次
  MARKET_LOCK_ALL:true,       // 後勤 III 封市＝所有人（含自己）到你下回合前不能交易
  WIND4_ALL_ARMIES:true,      // 風刃：你所有軍隊每次跑分 +1（false＝只有風軍）
  EARTH4_MIN_DMG:3,
  EARTH4_MAX_DMG:3,           // 地脈（low）：一擊傷害 ≤N（含被擋光）就抽 1 張
  SPRING_ALL:true,            // 泉湧：所有屬性買 −N／賣 +N（false＝只有 💧）
  FLOOD_TRADE:1,              // 洪流：貿易階段可交易幾次
  FLOOD_END_PICK:2,           // 洪流：回合結束從招募區拿 N 張（不補）           // 地脈：一擊對塔造成 ≥N 傷害才抽 1 張
  WIND2_IGNORE:1,             // 疾風：無視幾點防禦
  SELL_DROP:2,                // 賣 1 張，該屬性價格 −N
  SPRING:2,
  EARTH6_INNER:2,             // 不朽：每座還沒倒的內塔 +N（0＝舊版：每座塔 +1）
  KEEP_BONUS:1,               // 嵐座：主堡軍隊換分時再 +N
  FLOOD_PICK:false,
  FLOOD_DISCARD:false,         // 洪流：回合開始時從棄牌堆拿 1 張（選屬性）            // 洪流：準備階段招募區有 💧 時再拿 1 張 💧                   // 泉湧：💧 買價 −N／賣價 +N
  METEOR_KILL_BONUS:2,        // 火隕摧毀塔時額外 +N 分
  FLOOD_MODE:'none',          // 洪流：full＝+1💧且可當任意賣；noany＝只有+1💧；cap6＝當任意賣只限價格≤6；sellonly＝只有當任意賣
  WIND6_MODE:'keep',          // 嵐座：keep＝主堡駐軍；gale＝所有軍隊武力再+1；twice＝每支軍隊跑分兩次
  EARTH4_MODE:'low',         // 地 4★：rock＝磐石（兩條線各 +1 防禦片）；draw＝地脈；其他為實驗 stone/stone2/hoard/heal/quake
  METEOR_ANY_TOWER:false,     // false＝火隕只能打左右鄰居朝向你的最外塔（最多 2 個選擇）
  CUP_LIMIT_PER_WAR:1,        // 每個開戰階段最多用 1 份火盃（1 片 ×2）
  HEART_ONLY_RESEARCH:false,  // 心火只在「研發行動」到達 ★ 時給（出戰、演練推進不給）
  HEART_PER_TURN:99,          // 心火每回合最多給幾份
  /* 實驗用（預設全關，不影響現行規則） */
  X_STEP_SCORE:0,    // 研發行動每前進 1 格 +N 分
  X_RES_SP:0,        // 研發行動 +N 技能點（另計上限 X_RES_SP_MAX）
  X_RES_SP_MAX:4,
  X_FIRST_STAR:0,    // 每條軌每個 ★ 第一個到達的人 +N 分
  X_TECH_POWER:false,// 該屬性軌 4★ 起軍隊武力 +1、6★ 起 +2
  X_RES_TOKEN:false, // 研發後：你該屬性的一支在場軍隊再放 1 枚新軍隊標記
  X_RES_DRAW:0,      // 研發後抽 N 張
  X_WAR_STEP:0,      // 出戰推進研發軌幾格（現行 0：出戰不推研發軌）
  X_WAR_NO_STAR:true, // 出戰推進不能踏上 ★ 格（2/4/6★ 只能用研發拿）—— 已採用
  NO_TACTICS:false,
  TACTIC_OFF:{},     // 測試用：拿掉指定戰術，例如 {raid:1}  // 測試用：關掉戰術（準備階段不能學）
  FIRST6_PRICE:true,  // 每條軌 6★ 上的得分片：第一個到達的人得「當時該屬性市價」分
  MARKET_MOVE:null,   // 例：{lowMax:5,low:{buy:2,sell:1},high:{buy:1,sell:2}}＝市價 1–5 買後 +2、賣後 −1；6–10 買後 +1、賣後 −2
  TRADE_TAX:null,     // 例：{buyAt:5,sellAt:5,n:2}＝市價 ≤5 買 +2、≥5 賣 −2
  WAR_COUNTER_UP:false, // 出戰後「克制這個屬性的屬性」市價 +1（已取消）
  BID:true,           // 研發改成競標（研發卡 15 張；行動只剩出戰；戰術點只從研發卡拿）
  BID_SHOW:4,         // 研發台翻開幾張
  FIRST_LEARN_COST:1  // 第一張戰術的學習費用
};
/* 研發卡：m＝主要效果 one(el,+2) / two(els,各+1) / any(任選 2 軌各+1)；sp 戰術點；cup 火盃；
   r＝出價規則：x2(該屬性每張算 2) half(每張算 ½) pair(每 2 張算 3) four(每組四色算 8) */
var RCARDS=[null,
 {m:'one',el:'wind',n:2,sp:1,cup:0,r:[['x2','wind'],['half','fire']]},
 {m:'one',el:'water',n:2,sp:1,cup:0,r:[['x2','water'],['half','earth']]},
 {m:'three',els:['wind','earth','water'],sp:1,cup:0,r:[['pair','wind'],['x2','earth']]},
 {m:'three',els:['earth','water','fire'],sp:1,cup:0,r:[['pair','water'],['x2','fire']]},
 {m:'any',n:2,sp:1,cup:0,r:[['pair','earth'],['four']]},
 {m:'one',el:'earth',n:2,sp:2,cup:0,r:[['x2','earth'],['half','wind']]},
 {m:'one',el:'fire',n:2,sp:1,cup:1,r:[['x2','fire'],['half','water']]},
 {m:'three',els:['fire','wind','earth'],sp:2,cup:0,r:[['pair','fire'],['x2','wind']]},
 {m:'any',n:2,sp:2,cup:0,r:[['pair','fire'],['four']]},
 {m:'three',els:['water','fire','wind'],sp:1,cup:1,r:[['pair','wind'],['x2','fire']]},
 {m:'one',el:'wind',n:3,sp:2,cup:0,r:[['x2','wind'],['half','fire']]},
 {m:'one',el:'water',n:3,sp:1,cup:1,r:[['x2','water'],['half','earth']]},
 {m:'one',el:'earth',n:3,sp:2,cup:1,r:[['x2','earth'],['half','wind']]},
 {m:'one',el:'fire',n:3,sp:2,cup:1,r:[['x2','fire'],['half','water']]},
 {m:'any',n:3,sp:2,cup:1,r:[['pair','water'],['four']]}];
/* 一組出價牌（屬性張數）在某張研發卡上值多少 */
function bidValue(id,cnt){
  var r=RCARDS[id].r,mul={wind:1,earth:1,water:1,fire:1},pairEl=null,four=false;
  r.forEach(function(x){if(x[0]==='x2')mul[x[1]]=2;else if(x[0]==='half')mul[x[1]]=.5;else if(x[0]==='pair')pairEl=x[1];else four=true});
  function base(c){var v=0;ELS.forEach(function(el){var n=c[el];if(el===pairEl){v+=Math.floor(n/2)*3+(n%2)*mul[el]}else v+=n*mul[el]});return v}
  if(!four)return base(cnt);
  var best=0,maxS=Math.min(cnt.wind,cnt.earth,cnt.water,cnt.fire);
  for(var s=0;s<=maxS;s++){var c={};ELS.forEach(function(el){c[el]=cnt[el]-s});best=Math.max(best,s*8+base(c))}
  return best;
}
function cntOf(cards){var c={wind:0,earth:0,water:0,fire:0};cards.forEach(function(x){c[elOf(x)]++});return c}

var ELS=['wind','earth','water','fire'];
var BEATS={wind:'earth',earth:'water',water:'fire',fire:'wind'};      // 風克地…
var BEATEN_BY={earth:'wind',water:'earth',fire:'water',wind:'fire'};  // 被誰克
var SEATS=['bottom','left','top','right'];                            // 順時針
var TACTIC_IDS=['guerrilla','plunder','logistics','drill','rally','fort','raid','ambush','muster'];
var TNAME={guerrilla:'游擊',plunder:'劫掠',logistics:'後勤',drill:'演練',rally:'鼓舞',fort:'築壘',raid:'突襲',ambush:'伏擊',muster:'徵召'};
var SKILL={wind:{2:'疾風',4:'風刃',6:'嵐座'},earth:{2:'岩壁',4:'地脈',6:'不朽'},water:{2:'擬態',4:'泉湧',6:'洪流'},fire:{2:'心火',4:'燎原',6:'火隕'}};

/* ---------- 亂數 ---------- */
function rng(seed){var a=seed>>>0;return function(){a=(a+0x6D2B79F5)>>>0;var t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296}}
function shuffle(arr,r){for(var i=arr.length-1;i>0;i--){var j=Math.floor(r()*(i+1)),x=arr[i];arr[i]=arr[j];arr[j]=x}return arr}

function elOf(card){return ELS[Math.floor(card/CONFIG.DECK_EACH)]}
function nb(i){return [(i+3)%4,(i+1)%4]}           // 鄰座：[左手邊, 右手邊]（以座位順時針）
function laneKey(a,b){return Math.min(a,b)+'-'+Math.max(a,b)}

/* =========================================================
   建立一局
   ========================================================= */
function newGame(seed,cfg){
  var C=Object.assign({},CONFIG,cfg||{});X_OFF=C.X_OFF||{};
  var r=rng(seed||1);
  var G={C:C,r:r,seed:seed,cfgIn:cfg||{},hist:[],first6:{},round:1,turn:0,over:false,winner:-1,log:[],stats:mkStats(),
    deck:[],discard:[],recruit:[],market:{},tacticDeck:shuffle(TACTIC_IDS.filter(function(t){return !(C.TACTIC_OFF||{})[t]}),r),publicTactics:[],
    players:[],lanes:{},marketLockBy:-1,first:0,order:[],rdeck:[],rdisp:[],rdiscard:[]};
  for(var c=0;c<4*C.DECK_EACH;c++)G.deck.push(c);
  shuffle(G.deck,r);
  ELS.forEach(function(el){
    var st=[];for(var i=G.deck.length-1;i>=0&&st.length<C.STOCK;i--)if(elOf(G.deck[i])===el){st.push(G.deck[i]);G.deck.splice(i,1)}
    G.market[el]={price:C.PRICE_START,stock:st};
  });
  for(var i=0;i<4;i++){
    var towers={};nb(i).forEach(function(n){towers[n]={};Object.keys(C.TOWER).forEach(function(k){towers[n][k]=C.TOWER[k].hp})});
    G.players.push({i:i,seat:SEATS[i],order:0,score:0,cups:0,sp:0,spCounter:0,spTower:0,hand:[],
      tech:{wind:0,earth:0,water:0,fire:0},tactics:[],towers:towers,keep:[],
      flags:{earth4Used:false,fortUntil:false}});
  }
  for(var a=0;a<4;a++){var b=(a+1)%4,k=laneKey(a,b),sides={};sides[a]={armies:[],crushed:false};sides[b]={armies:[],crushed:false};G.lanes[k]={key:k,a:a,b:b,sides:sides}}
  G.first=Math.floor(r()*4);
  for(var o=0;o<4;o++){var pi=(G.first+o)%4;G.order.push(pi);G.players[pi].order=o+1}
  for(var t=0;t<C.PUBLIC_TACTICS;t++)G.publicTactics.push(G.tacticDeck.shift());
  if(C.BID){for(var q=1;q<RCARDS.length;q++)G.rdeck.push(q);shuffle(G.rdeck,r);for(var d=0;d<C.BID_SHOW;d++)G.rdisp.push({id:G.rdeck.pop(),bid:null});G.rdisp.sort(function(a,b){return a.id-b.id})}
  G.players.forEach(function(p){p.marker=-1;p.learned=0});
  return G;
}
function mkStats(){return {deploys:{},research:0,trades:0,strikes:0,dmg:0,destroyed:0,counters:0,undefended:0,skillsTaken:[],tactUse:{},src:[{},{},{},{}]}}

/* =========================================================
   小工具：牌、分數、價格
   ========================================================= */
function total(p,G){return p.score+p.cups*G.C.CUP}
function addScore(G,p,d,why){
  if(!d)return;
  if(d<0){d=-Math.min(-d,p.score);if(!d)return}
  p.score+=d; var s=G.stats.src[p.i]; s[why]=(s[why]||0)+d;
  checkWin(G,p);
}
function checkWin(G,p){if(!G.over&&total(p,G)>=G.C.WIN){G.over=true;G.winner=p.i}}
function gainCup(G,p,why){p.cups++;var s=G.stats.src[p.i];s.cup=(s.cup||0)+G.C.CUP;checkWin(G,p)}
function gainSP(G,p,kind){
  if(G.C.BID)return 0;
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
function has(p,el,star){return (p.tech[el]>=star||(p.gift&&p.gift[el+star]))&&!X_OFF[el+star]}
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
  d+=p.keep.length;                                   // 嵐座：主堡每支軍隊，左右線各 +1
  if(side.crushed)d+=1;                               // 擊潰戰線
  if(has(p,'earth',4)&&G.C.EARTH4_MODE==='rock')d+=1; // 磐石：兩條線各 1 枚防禦片
  if(!side.armies.length&&has(p,'earth',2))d+=1;      // 岩壁
  if(p.flags.fortUntil)d+=1;                          // 築壘 III
  return d;
}

/* =========================================================
   打塔：傷害 → 外塔 → 內塔 → 溢出扣分；摧毀拿獎勵、抽牌、技能點、擊潰
   ========================================================= */
function* hitTowers(G,att,defI,lane,dmg,kind){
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
      draw(G,att,1);
      var g=gainSP(G,def,'tower'); if(g)yield {ev:'sp',p:defI,n:g,why:'塔被摧毀'};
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
  p.flags.earth4Used=false; p.flags.fortUntil=false; p.flags.heartN=0;
  if(G.marketLockBy===i)G.marketLockBy=-1;
  yield {ev:'turn',p:i,round:G.round};

  /* ① 回合開始：6★ 終局技能 */
  if(has(p,'water',6)&&C.FLOOD_DISCARD&&G.discard.length){var fo=[];ELS.forEach(function(e){if(G.discard.some(function(c){return elOf(c)===e}))fo.push({el:e})});
    var fe=fo[yield {t:'ask',p:i,kind:'floodDiscard',opts:fo}].el,fk=-1;G.discard.forEach(function(c,k){if(fk<0&&elOf(c)===fe)fk=k});
    var fc=G.discard.splice(fk,1)[0];p.hand.push(fc);yield {ev:'skill',p:i,sk:'洪流'};yield {ev:'take',p:i,card:fc,from:'discard'};yield* capHand(G,p)}
  if(has(p,'earth',6)){var alive=0;nb(i).forEach(function(n){var t=p.towers[n];for(var k in t)if(t[k]>0&&(!C.EARTH6_INNER||k==='inner'))alive+=C.EARTH6_INNER?C.EARTH6_INNER:1});
    if(alive){addScore(G,p,alive,'earth6');yield {ev:'skill',p:i,sk:'不朽',n:alive}} if(G.over)return}
  if(has(p,'earth',4)&&C.EARTH4_MODE==='hoard'&&p.hand.length<=3){draw(G,p,1);yield {ev:'skill',p:i,sk:'積蓄'}}
  if(has(p,'earth',4)&&C.EARTH4_MODE==='heal'){var hb=null,hl=0;nb(i).forEach(function(n){Object.keys(C.TOWER).forEach(function(tier){var tw=p.towers[n];var l=C.TOWER[tier].hp-tw[tier];if(tw[tier]>0&&l>hl){hl=l;hb={tw:tw,tier:tier}}})});
    if(hb){hb.tw[hb.tier]=Math.min(C.TOWER[hb.tier].hp,hb.tw[hb.tier]+3);yield {ev:'skill',p:i,sk:'復甦'}}}
  if(has(p,'water',6)&&C.FLOOD_MODE!=='sellonly'&&C.FLOOD_MODE!=='none'&&!(C.FLOOD_MODE==='even'&&G.round%2)&&!(C.FLOOD_MODE==='low'&&p.hand.length>4)){var w=takeElement(G,'water');if(w>=0){p.hand.push(w);yield {ev:'skill',p:i,sk:'洪流'}}}
  yield* capHand(G,p);

  /* ② 開戰階段 */
  yield {ev:'phase',p:i,ph:'war'};
  yield* warPhase(G,p); if(G.over)return;

  /* ③ 貿易階段 */
  yield {ev:'phase',p:i,ph:'trade'};
  if(C.BID){yield* recruitStep(G,p);if(G.over)return}   /* 整備：先拿 2 張，再貿易 */
  yield* tradePhase(G,p); if(G.over)return;

  /* ③½ 研發階段（競標）：先得標，再出價 1 次 */
  if(C.BID){
    yield {ev:'phase',p:i,ph:'bid'};yield* bidPhase(G,p);if(G.over)return;yield* capHand(G,p);if(G.over)return}

  /* ④ 準備階段 */
  if(!C.BID){yield {ev:'phase',p:i,ph:'prep'};yield* prepPhase(G,p); if(G.over)return}

  /* ⑤ 行動階段（競標版：有戰術點就先問要不要學／升級戰術） */
  yield {ev:'phase',p:i,ph:'action'};
  if(C.BID){yield* tacticStep(G,p);if(G.over)return}
  yield* actionPhase(G,p); if(G.over)return;
  /* 回合結束：洪流從招募區拿 1 張（不補） */
  if(has(p,'water',6)&&C.FLOOD_END_PICK){for(var fn=0;fn<C.FLOOD_END_PICK&&G.recruit.length;fn++){var fr=G.recruit.map(function(c,k){return {idx:k,card:c,el:elOf(c)}});
    var kf=yield {t:'ask',p:i,kind:'floodPick',opts:fr};var cf=G.recruit.splice(kf,1)[0];p.hand.push(cf);if(!fn)yield {ev:'skill',p:i,sk:'洪流'};yield {ev:'take',p:i,card:cf,from:'recruit'}}yield* capHand(G,p)}
  /* 回合結束前：火 6★ 火隕，決定要不要用 */
  if(has(p,'fire',6)&&p.cups>0){
    var opts=[{none:true}];G.players.forEach(function(q){if(q.i===i)return;if(!C.METEOR_ANY_TOWER&&nb(i).indexOf(q.i)<0)return;
      nb(q.i).forEach(function(n){if(!C.METEOR_ANY_TOWER&&n!==i)return;   /* 只能打鄰居朝向你的最外塔 */
        var tier=frontTier(q.towers[n]);if(tier)opts.push({def:q.i,toward:n,tier:tier,hp:q.towers[n][tier]})})});
    if(opts.length>1){var o=opts[yield {t:'ask',p:i,kind:'meteor',opts:opts}];
      if(!o.none){p.cups--;yield {ev:'skill',p:i,sk:'火隕'};yield* meteor(G,p,o)}}
    if(G.over)return;
  }
  yield* capHand(G,p);
}

function* meteor(G,p,o){/* 火隕：對任意 1 座塔 6 傷害（不灌進內塔） */
  var q=G.players[o.def], t=q.towers[o.toward], d=Math.min(G.C.METEOR_DMG,t[o.tier]);
  t[o.tier]-=d; yield {ev:'hit',att:p.i,def:q.i,tier:o.tier,dmg:d,hp:t[o.tier],kind:'meteor'};
  if(t[o.tier]===0){yield {ev:'destroy',att:p.i,def:q.i,tier:o.tier};G.stats.destroyed++;
    addScore(G,p,G.C.TOWER[o.tier].rw,'tower');if(G.over)return;draw(G,p,1);
    if(G.C.METEOR_KILL_BONUS){addScore(G,p,G.C.METEOR_KILL_BONUS,'meteor');yield {ev:'skill',p:p.i,sk:'火隕'};if(G.over)return}
    var g=gainSP(G,q,'tower');if(g)yield {ev:'sp',p:q.i,n:g,why:'塔被摧毀'};
    var lk=laneKey(q.i,o.toward),lane=G.lanes[lk];
    if(!towerAlive(t)&&lane&&o.toward===p.i&&!lane.sides[p.i].crushed){lane.sides[p.i].crushed=true;yield {ev:'crush',p:p.i,lane:lk}}}
}

function* capHand(G,p){
  while(p.hand.length>G.C.HAND_CAP){
    var opts=p.hand.map(function(c){return {card:c,el:elOf(c)}});
    var k=yield {t:'ask',p:p.i,kind:'discardDown',opts:opts};
    var c=p.hand.splice(k,1)[0];G.discard.push(c);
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
  /* 第二步：跑分 */
  var all=armiesAll(G,i).filter(function(x){return x.a.n>0});
  if(!all.length)return;
  var cupArmy=null;
  if(p.cups>0){var opts=[{none:true}].concat(all.map(function(x){return {army:x.a.id,el:x.a.el,lane:x.lane&&x.lane.key}}));
    var o=opts[yield {t:'ask',p:i,kind:'cup',opts:opts}];
    if(!o.none){cupArmy=o.army;p.cups--;yield {ev:'cup',p:i,army:o.army}}}
  yield* scoringPass(G,p,null,cupArmy); if(G.over)return;
  if(G.C.WIND6_MODE==='twice'&&has(p,'wind',6)){yield {ev:'skill',p:i,sk:'嵐座'};yield* scoringPass(G,p,null,null);if(G.over)return}
  cleanArmies(G,i);
}
function powerOf(G,p,a,cupArmy){var v=a.p;if(G.C.WIND6_MODE==='gale'&&has(p,'wind',6))v+=1;if(G.C.X_TECH_POWER)v+=p.tech[a.el]>=6?2:p.tech[a.el]>=4?1:0;if((G.C.WIND4_ALL_ARMIES||a.el==='wind')&&has(p,'wind',4))v+=1;if(cupArmy===a.id)v*=2;return v}
function* scoringPass(G,p,onlyArmy,cupArmy){
  var i=p.i, lanes=myLanes(G,i);
  for(var li=0;li<lanes.length;li++){
    var lane=lanes[li], foe=opp(lane,i), sum=0, used=[];
    lane.sides[i].armies.forEach(function(a){if(a.n>0&&(!onlyArmy||a.id===onlyArmy)){sum+=powerOf(G,p,a,cupArmy);a.n--;used.push(a.id)}});
    if(!used.length)continue;
    var def=defenseOf(G,lane,foe); if(has(p,'wind',2))def=Math.max(0,def-G.C.WIND2_IGNORE);   /* 風 2★ 疾風：無視 1 防禦 */
    var dmg=Math.max(0,sum-def);
    var fq0=G.players[foe],m4=G.C.EARTH4_MODE;if(has(fq0,'earth',4)&&(m4==='stone'||m4==='stone2'))dmg=Math.max(0,dmg-(m4==='stone2'?2:1));
    G.stats.strikes++;
    yield {ev:'strike',p:i,lane:lane.key,def:foe,power:sum,shield:def,dmg:dmg,armies:used};
    var wasLive=towerAlive(G.players[foe].towers[i]);
    var dealt=yield* hitTowers(G,p,foe,lane,dmg,'army'); if(G.over)return;
    var fq=G.players[foe];
    if(has(fq,'earth',4)&&G.C.EARTH4_MODE==='quake'&&dealt>0&&!fq.flags.earth4Used){var vic=null;lane.sides[i].armies.forEach(function(a){if(!vic&&a.n>0)vic=a});if(vic){fq.flags.earth4Used=true;vic.n--;yield {ev:'skill',p:foe,sk:'震地'}}}
    if(has(fq,'earth',4)&&!fq.flags.earth4Used&&((G.C.EARTH4_MODE==='draw'&&dealt>=G.C.EARTH4_MIN_DMG)||(G.C.EARTH4_MODE==='low'&&wasLive&&dealt<=G.C.EARTH4_MAX_DMG))){
      fq.flags.earth4Used=true;draw(G,fq,1);yield {ev:'skill',p:foe,sk:'地脈'};yield* capHand(G,fq)}
  }
  for(var k=0;k<p.keep.length;k++){var a=p.keep[k];if(a.n>0&&(!onlyArmy||a.id===onlyArmy)){var v=powerOf(G,p,a,cupArmy);a.n--;
    v+=G.C.KEEP_BONUS;addScore(G,p,v,'keep');yield {ev:'keepScore',p:i,army:a.id,n:v};if(G.over)return}}
  yield* capHand(G,p);
}
function cleanArmies(G,i){
  myLanes(G,i).forEach(function(l){l.sides[i].armies=l.sides[i].armies.filter(function(a){return a.n>0})});
  G.players[i].keep=G.players[i].keep.filter(function(a){return a.n>0});
}
function cleanAll(G){for(var i=0;i<4;i++)cleanArmies(G,i)}

/* 新軍隊標記：克制、無人防守 */
function* resolveToken(G,p,lane,a){
  var i=p.i, foe=opp(lane,i), fside=lane.sides[foe], fq=G.players[foe];
  var target=null, foeEls=fside.armies.filter(function(b){return b.n>0}).map(function(b){return b.el});
  fside.armies.forEach(function(b){if(BEATS[a.el]===b.el&&b.n>0)target=b});
  var immune=!!target&&fq.tactics.some(function(t){return t.id==='rally'&&t.lv>=3})&&target.tokens>0;
  /* 判定事件：讓畫面先演出「新軍隊判定」再結算 */
  yield {ev:'tokenCheck',p:i,lane:lane.key,army:a.id,el:a.el,def:foe,foeEls:foeEls,
    result:!foeEls.length?'undefended':target?(immune?'immune':'counter'):'none',victim:target&&target.id,left:a.tokens};
  if(target){
    if(!immune){
      if(G.C.COUNTER_SELF)a.n++;else target.n--; G.stats.counters++;   /* 克制：自己這支 +1 片（舊規則：對方 −1 片） */
      yield {ev:'counter',p:i,lane:lane.key,army:a.id,victim:target.id,def:foe};
      var g1=gainSP(G,p,'counter'),g2=gainSP(G,fq,'counter');
      if(g1)yield {ev:'sp',p:i,n:g1,why:'克制'}; if(g2)yield {ev:'sp',p:foe,n:g2,why:'被克制'};
      if(has(p,'fire',4)){gainCup(G,p,'燎原');yield {ev:'skill',p:i,sk:'燎原'};if(G.over)return}
      if(has(fq,'fire',4)){gainCup(G,fq,'燎原');yield {ev:'skill',p:foe,sk:'燎原'};if(G.over)return}
      cleanArmies(G,foe);
    }
  }
  if(!fside.armies.length&&foeEls.length)yield {ev:'tokenCheck',p:i,lane:lane.key,army:a.id,el:a.el,def:foe,foeEls:[],result:'undefended',after:true};
  if(!fside.armies.length&&G.recruit.length){
    G.stats.undefended++;
    var opts=G.recruit.map(function(c,k){return {idx:k,card:c,el:elOf(c)}});
    var k=yield {t:'ask',p:i,kind:'undefended',opts:opts};
    var c=G.recruit.splice(k,1)[0];p.hand.push(c);
    fillRecruit(G,G.C.RECRUIT);
    yield {ev:'undefended',p:i,lane:lane.key,card:c};
    yield* capHand(G,p);
  }
}

/* ---------- 貿易階段 ---------- */
function marketLocked(G,i){return G.marketLockBy>=0&&(G.C.MARKET_LOCK_ALL||G.marketLockBy!==i)}
function tradeOptions(G,p){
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
  var lc=learnCost(G,p);if(p.tactics.length<C.TACTIC_HOLD&&p.sp>=lc)G.publicTactics.forEach(function(id){o.push({type:'learn',id:id})});
  if(p.sp>=C.TACTIC_COST.swap)p.tactics.forEach(function(t){if(t.lv<3)G.publicTactics.forEach(function(id){o.push({type:'swap',mine:t.id,id:id,lv:t.lv+1})})});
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
  var real=p.hand.filter(function(c){return elOf(c)===el}), w=[];
  if(has(p,'water',2)&&el!=='water')w=p.hand.filter(function(c){return elOf(c)==='water'});
  var use=real.slice(0,3);for(var k=0;use.length<3&&k<w.length;k++)use.push(w[k]);
  return use.length===3?use:null;
}
function payResearchCombos(p,el,C){
  var real=p.hand.filter(function(c){return elOf(c)===el}), wild=[];
  if(has(p,'water',2)&&el!=='water')wild=p.hand.filter(function(c){return elOf(c)==='water'});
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
  if(!towerAlive(G.players[foe].towers[p.i]))return false;   // 對方這條線的塔全毀
  return true;
}
function actionOptions(G,p){
  var C=G.C, o=[{type:'pass'}];
  ELS.forEach(function(el){
    var pay=payWar(p,el);
    if(pay){
      myLanes(G,p.i).forEach(function(l){if(canDeploy(G,p,l,el))o.push({type:'war',el:el,lane:l.key,cards:pay})});
      if(has(p,'wind',6)&&C.WIND6_MODE==='keep'&&p.keep.length<C.KEEP_MAX&&!p.keep.some(function(a){return a.el===el}))o.push({type:'war',el:el,lane:'keep',cards:pay});
    }
    if(!C.BID&&p.tech[el]<C.TRACK_END)payResearchCombos(p,el,C).forEach(function(cards){o.push({type:'research',el:el,cards:cards})});
  });
  return o;
}
function* actionPhase(G,p){
  if(G.C.BID){   /* 出戰不限次數：有牌就能連續出戰，直到選「結束」 */
    for(var n=0;n<20;n++){var op=actionOptions(G,p);if(n&&op.length<2)break;
      var oo=op[yield {t:'ask',p:p.i,kind:'action',opts:op,n:n}];if(oo.type!=='war')break;
      yield* doWar(G,p,oo);if(G.over)return}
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
    var heart=has(p,'fire',2)&&!(el==='fire'&&s===2)&&(!C.HEART_ONLY_RESEARCH||why==='research')&&(p.flags.heartN||0)<C.HEART_PER_TURN;   // 心火：已有之後，新達任一 ★ 得火盃（達到心火那次不算）
    G.stats.skillsTaken.push(el+s);
    yield {ev:'skill',p:p.i,sk:SKILL[el][s],el:el,star:s,unlock:true};
    if(s===C.TRACK_END){addScore(G,p,C.END_BONUS,'end');if(G.over)return reached
      if(C.FIRST6_PRICE&&!G.first6[el]){var pr=G.market[el].price;G.first6[el]=p.i+1;addScore(G,p,pr,'first6');yield {ev:'first6',p:p.i,el:el,n:pr};if(G.over)return reached}}
    if(heart){p.flags.heartN=(p.flags.heartN||0)+1;gainCup(G,p,'心火');yield {ev:'skill',p:p.i,sk:'心火'};if(G.over)return reached}
  }
  return reached;
}
function* doResearch(G,p,el,cards){
  removeCards(p,cards);cards.forEach(function(c){G.discard.push(c)});
  G.stats.research++;var C=G.C,from=p.tech[el];
  yield* advance(G,p,el,C.RESEARCH_STEPS,'research'); if(G.over)return;
  if(C.X_STEP_SCORE){addScore(G,p,(p.tech[el]-from)*C.X_STEP_SCORE,'resstep');if(G.over)return}
  if(C.X_RES_SP&&(p.spRes||0)<C.X_RES_SP_MAX){var g=Math.min(C.X_RES_SP,C.X_RES_SP_MAX-(p.spRes||0));p.spRes=(p.spRes||0)+g;p.sp+=g;yield {ev:'sp',p:p.i,n:g,why:'研發'}}
  if(C.X_RES_TOKEN){var hit=null;myLanes(G,p.i).forEach(function(l){l.sides[p.i].armies.forEach(function(a){if(!hit&&a.el===el&&a.n>0)hit=a})});if(hit){hit.tokens++;yield {ev:'rally',p:p.i,army:hit.id}}}
  if(C.X_RES_DRAW){draw(G,p,C.X_RES_DRAW);yield* capHand(G,p)}
}
/* ---------- 研發階段（競標） ---------- */
function bidOptions(G,p){
  var o=[{type:'none'}];if(p.marker>=0)return o;
  var cnt=cntOf(p.hand),byEl={};ELS.forEach(function(el){byEl[el]=p.hand.filter(function(c){return elOf(c)===el})});
  var combos=[];
  (function rec(k,acc){if(k===4){var n=acc.reduce(function(a,b){return a+b},0);if(n)combos.push(acc.slice());return}
    for(var x=0;x<=cnt[ELS[k]];x++){acc.push(x);rec(k+1,acc);acc.pop()}})(0,[]);
  G.rdisp.forEach(function(s,slot){if(!s||(s.bid&&s.bid.p===p.i))return;
    combos.forEach(function(cb){var cards=[];ELS.forEach(function(el,k){cards=cards.concat(byEl[el].slice(0,cb[k]))});
      o.push({type:'bid',slot:slot,id:s.id,cards:cards,n:cards.length,val:bidValue(s.id,cntOf(cards)),vs:s.bid?s.bid.cards.length:0})})});
  return o;
}
function refillR(G,slot){
  if(!G.rdeck.length&&G.rdiscard.length){G.rdeck=shuffle(G.rdiscard,G.r);G.rdiscard=[]}
  G.rdisp[slot]=G.rdeck.length?{id:G.rdeck.pop(),bid:null}:null;
  sortR(G);
}
/* 研發台由弱到強（卡號小到大）從左排到右；標記跟著卡走 */
function sortR(G){
  G.rdisp.sort(function(a,b){return (a?a.id:99)-(b?b.id:99)});
  G.players.forEach(function(p){p.marker=-1});
  G.rdisp.forEach(function(s,k){if(s&&s.bid)G.players[s.bid.p].marker=k});
}
function* gainRCard(G,p,id){
  var rc=RCARDS[id];yield {ev:'rclaim',p:p.i,id:id};G.stats.research++;
  if(rc.m==='one'){yield* advance(G,p,rc.el,rc.n,'research');if(G.over)return}
  else if(rc.m==='two'||rc.m==='three'){for(var k=0;k<rc.els.length;k++){yield* advance(G,p,rc.els[k],1,'research');if(G.over)return}}
  else{var po=[],nn=rc.n||2;(function rec(st,acc){if(acc.length===nn){var c={};acc.forEach(function(e){c[e]=(c[e]||0)+1});
        if(acc.some(function(e){return p.tech[e]<G.C.TRACK_END}))po.push({els:acc.slice()});return}
      for(var q=st;q<4;q++){acc.push(ELS[q]);rec(q,acc);acc.pop()}})(0,[]);   /* 任選 +n：格數任意分配到各軌 */
    if(po.length){var pk=po[yield {t:'ask',p:p.i,kind:'rpick',opts:po,n:nn}];for(var k2=0;k2<pk.els.length;k2++){yield* advance(G,p,pk.els[k2],1,'research');if(G.over)return}}}
  if(rc.sp){p.sp+=rc.sp;var st=G.stats.src[p.i];st.spGain=(st.spGain||0)+rc.sp;yield {ev:'sp',p:p.i,n:rc.sp,why:'研發卡'}}
  for(var c=0;c<rc.cup;c++){gainCup(G,p,'研發卡');yield {ev:'rcup',p:p.i};if(G.over)return}
}
function* bidPhase(G,p){
  var C=G.C;
  /* 1. 得標 */
  if(p.marker>=0){var slot=p.marker,s=G.rdisp[slot];p.marker=-1;
    var bn=s.bid.cards.length;s.bid.cards.forEach(function(c){G.discard.push(c)});G.rdiscard.push(s.id);
    refillR(G,slot);
    yield {ev:'rwin',p:p.i,slot:slot,id:s.id,n:bn};
    yield* gainRCard(G,p,s.id);if(G.over)return;
  }
  /* 2. 競標（可選，1 次） */
  var opts=bidOptions(G,p);if(opts.length<2)return;
  var o=opts[yield {t:'ask',p:p.i,kind:'bid',opts:opts}];
  if(o.type!=='bid')return;
  var sl=G.rdisp[o.slot];removeCards(p,o.cards);
  if(!sl.bid){sl.bid={p:p.i,cards:o.cards.slice()};p.marker=o.slot;yield {ev:'rbid',p:p.i,slot:o.slot,n:o.cards.length};return}
  var cur=sl.bid,q=G.players[cur.p],cv=bidValue(sl.id,cntOf(cur.cards));
  if(o.val>cv){q.marker=-1;q.hand=q.hand.concat(cur.cards);sl.bid={p:p.i,cards:o.cards.slice()};p.marker=o.slot;
    yield {ev:'rbid',p:p.i,slot:o.slot,n:o.cards.length,over:cur.p,back:cur.cards.length}}
  else{p.hand=p.hand.concat(o.cards);yield {ev:'rlose',p:p.i,slot:o.slot,n:o.cards.length,vs:cur.p}}
}
function* doWar(G,p,o){
  var C=G.C,i=p.i;
  removeCards(p,o.cards);o.cards.forEach(function(c){G.discard.push(c)});
  var a={id:armyId++,el:o.el,p:C.ARMY[o.el].p,n:C.ARMY[o.el].n,tokens:1,owner:i};
  var lane=null;
  if(o.lane==='keep'){a.tokens=0;p.keep.push(a)}
  else{lane=G.lanes[o.lane];lane.sides[i].armies.push(a)}
  G.stats.deploys[o.el]=(G.stats.deploys[o.el]||0)+1;
  yield {ev:'deploy',p:i,el:o.el,lane:o.lane,army:a.id};
  /* 嵐座：放進主堡時，從招募區拿 1 張（不補，下家選擇變少） */
  if(o.lane==='keep'&&G.recruit.length){var ro=G.recruit.map(function(c,k){return {idx:k,card:c,el:elOf(c)}});
    var kk=yield {t:'ask',p:i,kind:'keepPick',opts:ro};var ck=G.recruit.splice(kk,1)[0];p.hand.push(ck);yield {ev:'take',p:i,card:ck,from:'recruit'}}
  /* 戰術：全部觸發，順序自己決定 */
  var tacs=p.tactics.slice();
  if(tacs.length===2){var ord=yield {t:'ask',p:i,kind:'tacticOrder',opts:[[0,1],[1,0]]};if(ord===1)tacs.reverse()}
  for(var k=0;k<tacs.length;k++){
    G.stats.tactUse[tacs[k].id]=(G.stats.tactUse[tacs[k].id]||0)+1;
    yield {ev:'tacticFire',p:i,id:tacs[k].id,lv:tacs[k].lv};
    yield* fireTactic(G,p,tacs[k],a,lane); if(G.over)return;
  }
  cleanAll(G);
  /* 克制這個屬性的那個屬性漲價 1 */
  if(C.WAR_COUNTER_UP){var up=BEATEN_BY[o.el];setPrice(G,up,G.market[up].price+1);yield {ev:'price',el:up,price:G.market[up].price}}
  /* 該軌研發 +1 */
  if(C.X_WAR_STEP&&!(C.X_WAR_NO_STAR&&SKILL[o.el][p.tech[o.el]+1]))yield* advance(G,p,o.el,C.X_WAR_STEP,'war');
}

/* =========================================================
   戰術效果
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
    if(lv===1){var best=-1,bs=-1;for(var x=0;x<4;x++)if(x!==i&&total(G.players[x],G)>bs){bs=total(G.players[x],G);best=x}q=G.players[best];}
    else{o=targetOpts(G,p,lane).filter(function(x){return G.players[x.p].hand.length>0});
      if(!o.length){yield {ev:'noTarget',p:i,tac:t.id};break}
      q=G.players[o[o.length>1?yield {t:'ask',p:i,kind:'target',tac:t.id,opts:o}:0].p]}
    var lost=randomCards(G,q,lv===3?2:1);lost.forEach(function(c){G.discard.push(c)});
    yield {ev:'discard',p:q.i,by:i,n:lost.length};break;
  case 'plunder':
    if(lv<3){o=targetOpts(G,p,lane);q=G.players[o[o.length>1?yield {t:'ask',p:i,kind:'target',tac:t.id,opts:o}:0].p];
      var n=Math.min(lv,q.score);q.score-=n;addScore(G,p,n,'plunder');yield {ev:'steal',p:i,from:q.i,n:n}}
    else{o=targetOpts(G,p,lane);q=G.players[o[o.length>1?yield {t:'ask',p:i,kind:'target',tac:t.id,opts:o}:0].p];   /* III：目標對手 −4 分，或你 +4 分 */
      var md=[{mode:'hurt',q:q.i},{mode:'gain',q:q.i}][yield {t:'ask',p:i,kind:'plunderMode',opts:[{mode:'hurt',q:q.i},{mode:'gain',q:q.i}]}];
      if(md.mode==='hurt'){var h=Math.min(4,q.score);q.score-=h;yield {ev:'plunderHit',p:i,from:q.i,n:h}}
      else{addScore(G,p,4,'plunder');yield {ev:'plunderGain',p:i,n:4}}}
    break;
  case 'logistics':
    o=[];ELS.forEach(function(el){o.push({act:'sell',el:el,gain:G.market[el].price});if(lv>=2&&G.market[el].stock.length)o.push({act:'buy',el:el})});
    var ch=o[yield {t:'ask',p:i,kind:'logistics',opts:o}];
    if(ch.act==='sell'){addScore(G,p,ch.gain,'logistics');setPrice(G,ch.el,G.market[ch.el].price-1);yield {ev:'sell',p:i,el:ch.el,as:ch.el,gain:ch.gain,free:true}}
    else{var mk=G.market[ch.el],c=mk.stock.pop();p.hand.push(c);setPrice(G,ch.el,mk.price+1);yield {ev:'buy',p:i,el:ch.el,price:0,card:c,free:true};
      if(!mk.stock.length)yield* restock(G,p,ch.el);yield* capHand(G,p)}
    if(lv===3){G.marketLockBy=i;yield {ev:'lock',p:i}}
    break;
  case 'drill':
    if(lv===1){if(army.n>0){army.n--;yield {ev:'drillCost',p:i,army:army.id}}yield* advance(G,p,army.el,1,'drill')}
    else if(lv===2)yield* advance(G,p,army.el,1,'drill');
    else{o=ELS.filter(function(el){return p.tech[el]<C.TRACK_END}).map(function(el){return {el:el}});
      if(o.length){var tr=o[yield {t:'ask',p:i,kind:'drillTrack',opts:o}].el;var got=yield* advance(G,p,tr,1,'drill');if(got){draw(G,p,1);yield* capHand(G,p)}}}
    break;
  case 'rally':
    army.tokens++;
    if(lv>=2){var others=armiesAll(G,i).filter(function(x){return x.a!==army&&x.lane}).map(function(x){return {army:x.a.id,el:x.a.el,lane:x.lane.key}});
      if(others.length){var oa=others[yield {t:'ask',p:i,kind:'rallyArmy',opts:others}];
        armiesAll(G,i).forEach(function(x){if(x.a.id===oa.army)x.a.tokens++})}}
    yield {ev:'rally',p:i};break;
  case 'fort':
    o=[];nb(i).forEach(function(n){Object.keys(C.TOWER).forEach(function(tier){var tw=p.towers[n];if(tw[tier]>0&&tw[tier]<C.TOWER[tier].hp)o.push({toward:n,tier:tier})})});
    if(o.length){var f=o[yield {t:'ask',p:i,kind:'fort',opts:o}],tw2=p.towers[f.toward];
      tw2[f.tier]=Math.min(C.TOWER[f.tier].hp,tw2[f.tier]+C.FORT_HEAL[lv-1]);yield {ev:'heal',p:i,toward:f.toward,tier:f.tier,hp:tw2[f.tier]}}
    if(lv===3)p.flags.fortUntil=true;
    break;
  case 'raid':
    if(!lane)break;
    var foe=opp(lane,i),times=lv===3&&C.RAID_CHAIN_ONCE?2:1;
    for(var r=0;r<times;r++){var tt=G.players[foe].towers[i],tier2=frontTier(tt);if(!tier2)break;
      var before=tt[tier2],d=Math.min(C.RAID_DMG[lv-1],before);
      tt[tier2]-=d;yield {ev:'hit',att:i,def:foe,tier:tier2,dmg:d,hp:tt[tier2],kind:'raid'};
      if(tt[tier2]>0)break;
      yield {ev:'destroy',att:i,def:foe,tier:tier2};G.stats.destroyed++;addScore(G,p,C.TOWER[tier2].rw,'tower');if(G.over)return;draw(G,p,1);
      var g=gainSP(G,G.players[foe],'tower');if(g)yield {ev:'sp',p:foe,n:g,why:'塔被摧毀'};
      if(!towerAlive(tt)&&!lane.sides[i].crushed){lane.sides[i].crushed=true;yield {ev:'crush',p:i,lane:lane.key}}
      if(lv<3)break;
    }
    break;
  case 'ambush':
    var zones=lv===1&&lane?[lane]:myLanes(G,i);
    o=[];zones.forEach(function(l){l.sides[opp(l,i)].armies.forEach(function(b){if(b.n>0)o.push({army:b.id,el:b.el,lane:l.key,owner:opp(l,i)})})});
    if(o.length){var am=o[yield {t:'ask',p:i,kind:'ambush',opts:o}];
      zones.forEach(function(l){l.sides[am.owner]&&l.sides[am.owner].armies.forEach(function(b){if(b.id===am.army)b.n--})});
      if(lv===3)army.n++;
      yield {ev:'ambush',p:i,victim:am.army,owner:am.owner,moved:lv===3};cleanAll(G)}
    break;
  case 'muster':
    if(lv===1){draw(G,p,1);yield {ev:'take',p:i,from:'deck'}}
    else if(lv===2){if(G.recruit.length){var ro=G.recruit.map(function(c,k){return {idx:k,card:c,el:elOf(c)}});
      var k3=yield {t:'ask',p:i,kind:'musterPick',opts:ro};var c3=G.recruit.splice(k3,1)[0];p.hand.push(c3);yield {ev:'take',p:i,card:c3,from:'recruit'}}}
    else{o=targetOpts(G,p,lane).filter(function(x){return G.players[x.p].hand.length>0});   /* 沒手牌的對手不能選 */
      if(!o.length){yield {ev:'noTarget',p:i,tac:t.id};yield* capHand(G,p);break}
      q=G.players[o[o.length>1?yield {t:'ask',p:i,kind:'target',tac:t.id,opts:o}:0].p];
      var st=randomCards(G,q,1);st.forEach(function(c){p.hand.push(c)});yield {ev:'stealCard',p:i,from:q.i,n:st.length}}
    yield* capHand(G,p);break;
  }
}

/* =========================================================
   開局輪抽與整局流程
   ========================================================= */
function* setup(G){
  var C=G.C;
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
    if(y.t==='ask'){var o=y.opts[a];G.hist.push(o&&o.cards?{k:a,cards:o.cards.slice()}:a)}
    res=inner.next(a)}
}
function* gameInner(G){
  yield* setup(G);
  while(!G.over&&G.round<=G.C.MAX_ROUNDS){
    for(var o=0;o<4&&!G.over;o++){G.turn=G.order[o];yield* playTurn(G,G.turn)}
    if(!G.over)G.round++;
  }
  if(!G.over){G.timeout=true;var best=0;for(var i=1;i<4;i++)if(total(G.players[i],G)>total(G.players[best],G))best=i;G.winner=best}
  yield {ev:'end',winner:G.winner,timeout:!!G.timeout};
}

/* ---------- 稽核：任何時候都應該成立 ---------- */
function audit(G){
  var C=G.C,err=[],all=[];
  all=all.concat(G.deck,G.discard,G.recruit);ELS.forEach(function(el){all=all.concat(G.market[el].stock)});
  G.players.forEach(function(p){all=all.concat(p.hand)});
  (G.rdisp||[]).forEach(function(s){if(s&&s.bid)all=all.concat(s.bid.cards)});
  if(all.length!==4*C.DECK_EACH)err.push('牌數 '+all.length);
  var seen={};all.forEach(function(c){if(seen[c])err.push('重複牌 '+c);seen[c]=1});
  ELS.forEach(function(el){var m=G.market[el];if(m.price<C.PRICE_MIN||m.price>C.PRICE_MAX)err.push('價格 '+el+' '+m.price);
    if(m.stock.length>C.STOCK)err.push('庫存超過');m.stock.forEach(function(c){if(elOf(c)!==el)err.push('庫存屬性錯 '+el)})});
  if(G.recruit.length>C.RECRUIT)err.push('招募區 '+G.recruit.length);
  G.players.forEach(function(p){
    if(p.score<0)err.push('負分 '+p.i);if(p.cups<0)err.push('負火盃');if(p.sp<0)err.push('負技能點');
    if(p.spCounter>C.SP_COUNTER_MAX||p.spTower>C.SP_TOWER_MAX)err.push('技能點上限');
    if(p.tactics.length>C.TACTIC_HOLD)err.push('戰術超過 2');
    p.tactics.forEach(function(t){if(t.lv<1||t.lv>3)err.push('戰術等級')});
    ELS.forEach(function(el){if(p.tech[el]<0||p.tech[el]>C.TRACK_END)err.push('研發格')});
    if(p.keep.length>C.KEEP_MAX)err.push('主堡超過');
    nb(p.i).forEach(function(n){var t=p.towers[n];for(var k in t)if(t[k]<0||t[k]>C.TOWER[k].hp)err.push('塔血')});
  });
  Object.keys(G.lanes).forEach(function(k){var l=G.lanes[k];[l.a,l.b].forEach(function(s){var els={};l.sides[s].armies.forEach(function(a){
    if(els[a.el])err.push('同線同屬性');els[a.el]=1;if(a.n<0)err.push('負片數')})})});
  var tset=G.publicTactics.concat(G.tacticDeck);G.players.forEach(function(p){p.tactics.forEach(function(t){tset.push(t.id)})});
  var tn=TACTIC_IDS.filter(function(t){return !(C.TACTIC_OFF||{})[t]}).length;if(tset.length!==tn||new Set(tset).size!==tn)err.push('戰術牌數 '+tset.length);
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

var API={RCARDS:RCARDS,bidValue:bidValue,cntOf:cntOf,bidOptions:bidOptions,learnCost:learnCost,CONFIG:CONFIG,ELS:ELS,BEATS:BEATS,BEATEN_BY:BEATEN_BY,SEATS:SEATS,TACTIC_IDS:TACTIC_IDS,TNAME:TNAME,SKILL:SKILL,
  newGame:newGame,buyPrice:buyPrice,sellPrice:sellPrice,moveOf:moveOf,game:game,runSync:runSync,audit:audit,elOf:elOf,total:total,nb:nb,laneKey:laneKey,defenseOf:defenseOf,powerOf:powerOf,
  actionOptions:actionOptions,tradeOptions:tradeOptions,tacticOptions:tacticOptions,opp:opp,myLanes:myLanes,towerAlive:towerAlive,rng:rng,
  replay:function(G0,extra){var G=newGame(G0.seed,G0.cfgIn),it=game(G),res=it.next(),h=G0.hist.concat(extra||[]),k=0;
    while(!res.done){var y=res.value;if(y.t==='ask'){if(k>=h.length)return {G:G,it:it,res:res};var e=h[k++],a=typeof e==='object'?e.k:e;if(typeof e==='object')y.opts[a].cards=e.cards;res=it.next(a)}else res=it.next()}
    return {G:G,it:it,res:res}},
  powerOf:powerOf,
  _t:{bidPhase:bidPhase,hitTowers:hitTowers,warPhase:warPhase,doWar:doWar,doBuy:doBuy,doSell:doSell,doResearch:doResearch,fireTactic:fireTactic,resolveToken:resolveToken,playTurn:playTurn,prepPhase:prepPhase,advance:advance}};
if(typeof module!=='undefined'&&module.exports)module.exports=API;else root.Rules=API;
})(this);
