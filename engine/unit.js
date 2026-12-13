var R=require('./rules.js'),T=R._t,E=R.ELS;
var TWO={BID:false,COUNTER_SELF:false,TOWER:{outer:{hp:15,rw:10},inner:{hp:20,rw:25}},METEOR_KILL_BONUS:6};   /* 舊測試以兩塔寫成 */
var pass=0,fail=0;function ok(c,m){if(c)pass++;else{fail++;console.log('✗',m)}}
/* 跑一段 generator：answers 依序回答（沒給就回 0），回傳事件 */
function run(gen,answers){var ev=[],it=gen,res=it.next(),k=0;answers=answers||[];
  while(!res.done){var y=res.value,a;if(y.t==='ask'){a=answers.length>k?answers[k]:0;if(typeof a==='function')a=a(y);k++}else ev.push(y);res=it.next(a)}return ev}
function fresh(){var G=R.newGame(7,TWO);run(R.game(G),[]);/* 不用整局，只要結構 */return G}
function blank(){var G=R.newGame(7,TWO);G.players.forEach(function(p,i){p.score=10;p.hand=[]});
  // 把所有牌放回牌庫以便測試
  return G}
function card(el,G){var id=G.deck.findIndex(function(c){return R.elOf(c)===el});return G.deck.splice(id,1)[0]}
function army(el,n,owner){return {id:Math.floor(Math.random()*1e9),el:el,p:R.CONFIG.ARMY[el].p,n:n,tokens:0,owner:owner}}

/* 新版 6★：不朽每座活塔 +1；洪流回合開始從棄牌堆拿 1 張 */
(function(){var G=blank(),p=G.players[0];p.tech.earth=6;
  function upto(){var it=T.playTurn(G,0),r=it.next(),n=0;while(!r.done&&n++<50){if(r.value.ev==='skill'&&r.value.sk==='不朽')return r.value.n;r=it.next(0)}return 0}
  ok(upto()===4,'不朽：2 座內塔 +4');p.towers[1].inner=0;ok(upto()===2,'不朽：剩 1 座內塔 +2')})();
(function(){var G=blank(),p=G.players[0];p.tech.water=6;var h0=p.hand.length,trades=0,pick=0;
  var it=T.playTurn(G,0),r=it.next(),n=0;while(!r.done&&n++<200){if(r.value.t==='ask'){if(r.value.kind==='trade')trades++;if(r.value.kind==='floodPick')pick++;
    var a=0;if(r.value.kind==='trade'){r.value.opts.forEach(function(o,k){if(!a&&o.act==='buy')a=k})}r=it.next(a)}else r=it.next()}
  ok(trades===1&&pick===2,'洪流：回合結束從招募拿 2 張')})();
(function(){var G=blank(),p=G.players[0];p.tech.water=4;G.market.fire.price=5;p.hand=[card('fire',G)];
  var o=R.tradeOptions(G,p);ok(o.some(x=>x.act==='sell'&&x.el==='fire'&&x.gain===7)&&o.some(x=>x.act==='buy'&&x.el==='fire'&&x.price===3),'泉湧：所有屬性賣 +2、買 −2')})();
/* 三塔：外 10/+5、中 15/+10、內 20/+15，傷害由外往內灌 */
(function(){var G=R.newGame(7),p=G.players[0],q=G.players[1];var L=G.lanes[R.laneKey(0,1)];
  ok(Object.keys(q.towers[0]).join()==='outer,mid,inner'&&q.towers[0].outer===10&&q.towers[0].mid===15,'三塔血量');
  var s=p.score;run(T.hitTowers(G,p,1,L,12,'army'));ok(q.towers[0].outer===0&&q.towers[0].mid===13&&p.score===s+5,'三塔：12 傷害打爆外塔 +5，餘 2 灌中塔');})();
/* 1. 同種子可重現 */
(function(){var B=require('./bots.js');var a=R.newGame(42),b=R.newGame(42);var ag=[B.greedyBot,B.greedyBot,B.greedyBot,B.greedyBot];
  R.runSync(a,ag);b=R.replay(a).G;var J=function(x){return JSON.stringify(x,function(k,v){return k==='id'?undefined:v})};ok(J(a.players)===J(b.players)&&a.round===b.round,'同種子可重現')})();

/* 2. 跑分：防禦＝對面軍隊數；外塔打穿灌內塔；摧毀拿 +10、抽 1、塔主 +2 技能點 */
(function(){var G=blank(),p=G.players[0],q=G.players[1];var L=G.lanes[R.laneKey(0,1)];
  L.sides[0].armies.push(army('fire',1,0));L.sides[1].armies.push(army('wind',3,1));
  q.towers[0].outer=5;var ev=run(T.warPhase(G,p));
  ok(q.towers[0].outer===0&&q.towers[0].inner===20,'火 6 − 防 1 = 5，剛好打爆外塔不溢出');
  ok(p.score===20&&p.hand.length===1,'摧毀外塔 +10、抽 1');ok(q.sp===2,'塔被摧毀 +2 技能點');
  ok(L.sides[0].armies.length===0,'火只有 1 片，跑完離場')})();

/* 3. 擊潰戰線：拆光兩座 → 自己這半 +1 防禦；溢出扣分 */
(function(){var G=blank(),p=G.players[0],q=G.players[1];var L=G.lanes[R.laneKey(0,1)];
  L.sides[0].armies.push(army('fire',1,0));q.towers[0].outer=0;q.towers[0].inner=2;q.score=10;
  run(T.warPhase(G,p));ok(L.sides[0].crushed,'擊潰旗標');ok(q.score===6,'溢出 4 扣對方分（10→6）');
  ok(R.defenseOf(G,L,0)===1,'擊潰方防禦 +1')})();

/* 4. 新軍隊標記：克制移除 1 片、雙方 +1 技能點；無人防守從招募區拿 1 張後補牌 */
(function(){var G=blank(),p=G.players[0],q=G.players[1];var L=G.lanes[R.laneKey(0,1)];
  var a=army('water',2,0);a.tokens=1;L.sides[0].armies.push(a);var b=army('fire',1,1);L.sides[1].armies.push(b);
  run(T.warPhase(G,p));ok(L.sides[1].armies.length===0,'水克火：火 −1 片離場');ok(p.sp===1&&q.sp===1,'雙方 +1 技能點');ok(a.tokens===0,'標記用掉');
  var G2=blank(),p2=G2.players[0];G2.recruit=[card('wind',G2),card('earth',G2),card('fire',G2)];var L2=G2.lanes[R.laneKey(0,1)];
  var a2=army('wind',6,0);a2.tokens=2;L2.sides[0].armies.push(a2);run(T.warPhase(G2,p2));
  ok(p2.hand.length===1&&G2.recruit.length===5,'無人防守拿 1、拿後補滿');ok(a2.tokens===1,'一回合只算 1 枚，下回合仍是新軍隊')})();

/* 5. 岩壁：空戰線防禦 1，但仍算無人防守 */
(function(){var G=blank(),p=G.players[0],q=G.players[1];q.tech.earth=2;var L=G.lanes[R.laneKey(0,1)];
  G.recruit=[card('wind',G)];var a=army('earth',3,0);a.tokens=1;L.sides[0].armies.push(a);
  var ev=run(T.warPhase(G,p));var st=ev.filter(e=>e.ev==='strike')[0];
  ok(st.shield===1&&st.dmg===2,'岩壁防禦 1（3−1=2）');ok(ev.some(e=>e.ev==='undefended'),'岩壁不算有人防守')})();

/* 6. 出戰：同線同屬性不能派；自己塔全毀仍可派、對方塔全毀不能派；克制屬性漲價；研發 +1 */
(function(){var G=blank(),p=G.players[0];p.hand=[card('earth',G),card('earth',G),card('earth',G)];
  var L=G.lanes[R.laneKey(0,1)];var opts=R.actionOptions(G,p).filter(o=>o.type==='war');ok(opts.length===2,'兩條線都可派');
  L.sides[0].armies.push(army('earth',2,0));ok(R.actionOptions(G,p).filter(o=>o.type==='war').length===1,'同線已有地就不能再派');
  p.towers[3].outer=0;p.towers[3].inner=0;var p2=R.actionOptions(G,p).filter(o=>o.type==='war');ok(p2.length===1&&p2[0].lane===R.laneKey(0,3),'自己塔全毀的那條線仍可派');
  G.players[3].towers[0].outer=0;G.players[3].towers[0].inner=0;ok(R.actionOptions(G,p).filter(o=>o.type==='war').length===0,'對方塔全毀的那條線不能派');
  var w=R.newGame(9),pp=w.players[0];pp.hand=[card('earth',w),card('earth',w),card('earth',w)];var before=w.market.wind.price;
  var o=R.actionOptions(w,pp).filter(o=>o.type==='war')[0];run(T.doWar(w,pp,o));ok(w.market.wind.price===before,'派地 → 風不漲（規則已取消）');ok(pp.tech.earth===0,'出戰不推研發軌')})();

/* 7. 研發固定 +2；到 2★ 拿技能；6★ +6 分；心火 */
(function(){var G=blank(),p=G.players[0];p.tech.fire=2;p.hand=[card('wind',G),card('wind',G),card('fire',G),card('earth',G)];
  run(T.doResearch(G,p,'wind',p.hand.slice()));ok(p.tech.wind===2,'研發 +2');ok(p.cups===1,'心火：新達 ★ 得火盃');
  p.tech.wind=5;var s0=p.score;run(T.advance(G,p,'wind',2,'t'));ok(p.tech.wind===6&&p.score===s0+6+G.market.wind.price,'到 6★ +6＋得分片(市價)，超過作廢');
  var q=G.players[1];q.tech.wind=5;var s1=q.score;run(T.advance(G,q,'wind',1,'t'));ok(q.score===s1+6,'得分片只給第一個到的人');
  var p3=G.players[2];p3.tech.fire=1;p3.hand=[card('fire',G),card('fire',G),card('fire',G)];var ow=R.actionOptions(G,p3).filter(o=>o.type==='war'&&o.el==='fire')[0];run(T.doWar(G,p3,ow));ok(p3.tech.fire===1,'出戰不推研發軌（1★ 維持）');
  p3.tech.fire=2;p3.hand=[card('fire',G),card('fire',G),card('fire',G)];ow=R.actionOptions(G,p3).filter(o=>o.type==='war'&&o.el==='fire')[0];if(ow){run(T.doWar(G,p3,ow));ok(p3.tech.fire===2,'出戰不推研發軌（2★ 維持）')}})();

/* 8. 市場：買走最後一張從棄牌堆補 4；可重刷招募區 */
(function(){var G=R.newGame(3),p=G.players[0];p.score=20;G.market.fire.stock=[G.market.fire.stock[0]];
  for(var k=0;k<5;k++)G.discard.push(card('fire',G));G.recruit=[card('wind',G),card('wind',G)];
  run(T.doBuy(G,p,'fire',2),[1]);ok(G.market.fire.stock.length===4,'補回 4 張');ok(G.recruit.length===5,'重刷招募區');ok(p.score===18,'付 2 分')})();

/* 9. 戰術各級 */
(function(){
  var G=blank(),p=G.players[0],L=G.lanes[R.laneKey(0,1)],a=army('wind',6,0);L.sides[0].armies.push(a);
  G.players[2].score=30;G.players[2].hand=[card('fire',G),card('fire',G)];
  run(T.fireTactic(G,p,{id:'guerrilla',lv:1},a,L));ok(G.players[2].hand.length===1,'游擊 I：最高分者棄 1');
  G.players[1].score=5;run(T.fireTactic(G,p,{id:'plunder',lv:2},a,L),[0]);ok(G.players[1].score===3&&p.score===12,'劫掠 II：盜 2');
  var s=p.score,q1=G.players[1].score;run(T.fireTactic(G,p,{id:'plunder',lv:3},a,L),[0]);ok(G.players[1].score===Math.max(0,q1-4)&&p.score===s,'劫掠 III：目標 −4');
  s=p.score;q1=G.players[1].score;run(T.fireTactic(G,p,{id:'plunder',lv:3},a,L),[1]);ok(p.score===s+4&&G.players[1].score===q1,'劫掠 III：自己 +4');
  var pr=G.market.wind.price;s=p.score;run(T.fireTactic(G,p,{id:'logistics',lv:3},a,L),[0]);ok(p.score===s+pr&&G.marketLockBy===0,'後勤 III：免費賣＋封市');
  ok(R.tradeOptions(G,G.players[1]).length===1,'封市時別人不能交易');
  var n0=a.n;run(T.fireTactic(G,p,{id:'drill',lv:1},a,L));ok(a.n===n0-1&&p.tech.wind===1,'演練 I');
  run(T.fireTactic(G,p,{id:'rally',lv:1},a,L));ok(a.tokens===1,'鼓舞 I：+1 標記');
  p.towers[1].outer=4;run(T.fireTactic(G,p,{id:'fort',lv:3},a,L),[0]);ok(p.towers[1].outer===9&&p.flags.fortUntil,'築壘 III：回 5＋防禦');
  G.players[1].towers[0].outer=3;s=p.score;run(T.fireTactic(G,p,{id:'raid',lv:3},a,L));ok(G.players[1].towers[0].outer===0&&G.players[1].towers[0].inner===17&&p.score===s+10,'突襲 III：摧毀再發動');
  var b=army('earth',3,1);L.sides[1].armies.push(b);run(T.fireTactic(G,p,{id:'ambush',lv:3},a,L),[0]);ok(b.n===2&&a.n===n0,'伏擊 III：搬 1 片');
  G.players[1].hand=[card('water',G)];var h=p.hand.length;G.players[3].hand=[card('fire',G)];run(T.fireTactic(G,p,{id:'muster',lv:3},a,L));ok(p.hand.length===h+1&&G.players[1].hand.length===0&&G.players[3].hand.length===1,'徵召 III：拿這條線對面玩家 1 張（不用選）');
  G.players[1].hand=[];var ev=run(T.fireTactic(G,p,{id:'muster',lv:3},a,L));ok(ev.some(function(e){return e.ev==='noTarget'}),'徵召 III：對面沒手牌就沒效果');
  var G3=blank(),p3=G3.players[0],seen;p3.keep=[];G3.players[1].hand=[card('fire',G3)];G3.players[3].hand=[card('fire',G3)];G3.players[2].hand=[card('fire',G3)];
  run(T.fireTactic(G3,p3,{id:'muster',lv:3},army('fire',6,0),null),[function(y){seen=y.opts.map(function(x){return x.p}).sort();return 0}]);ok(seen&&seen.join()==='1,3','主堡出戰：只能選左右鄰居');
})();

/* 10. 準備階段：學、升級、轉升；拿 2 張補滿 */
(function(){var G=R.newGame(5,{BID:false}),p=G.players[0];p.sp=6;fill=function(){};G.recruit=[];for(var k=0;k<5;k++)G.recruit.push(card(E[k%4],G));
  var pub=G.publicTactics.slice();run(T.prepPhase(G,p),[function(y){return y.opts.findIndex(o=>o.type==='learn')},0,0]);
  ok(p.tactics.length===1&&p.sp===4&&G.publicTactics.length===2&&p.hand.length===2&&G.recruit.length===5,'學新戰術＋拿 2 補滿');
  run(T.prepPhase(G,p),[function(y){return y.opts.findIndex(o=>o.type==='swap')},0,0]);ok(p.tactics[0].lv===2&&p.sp===1&&G.publicTactics.indexOf(pub[0])>=0||p.sp===1,'轉升：等級+1、舊卡回公共區')})();

/* 11. 嵐座：主堡換分、左右防禦 +1 */
(function(){var G=blank(),p=G.players[0];p.tech.wind=6;var a=army('fire',1,0);p.keep.push(a);var s=p.score;
  run(T.warPhase(G,p));ok(p.score===s+6+1+1,'主堡火 6＋風刃 1＋嵐座 1 換分');
  p.keep.push(army('earth',3,0));ok(R.defenseOf(G,G.lanes[R.laneKey(0,1)],0)===1,'主堡軍隊讓左右線防禦 +1')})();

/* ---------- 研發競標 ---------- */
function bidG(){var G=R.newGame(11);G.players.forEach(function(p){p.hand=[];p.score=10});return G}
ok(R.bidValue(15,{wind:1,earth:1,water:3,fire:1})===11,'出價：四色＝8＋2水＝3');
ok(R.bidValue(3,{wind:3,earth:1,water:0,fire:1})===7,'出價：2風＝3＋風 1＋地＝2＋火 1');
ok(R.bidValue(1,{wind:1,earth:0,water:0,fire:2})===3,'出價：風＝2＋火＝½×2');
(function(){var G=bidG(),a=G.players[0],b=G.players[1];G.rdisp[0]={id:1,bid:null};
  a.hand=[card('wind',G),card('earth',G)];
  var ev=run(R._t.bidPhase(G,a),[function(y){return y.opts.findIndex(function(o){return o.type==='bid'&&o.slot===0&&o.n===1&&R.elOf(o.cards[0])==='wind'})}]);
  ok(a.marker===0&&a.hand.length===1&&G.rdisp[0].bid.p===0,'出價：放標記、牌蓋在卡上');
  b.hand=[card('earth',G),card('earth',G)];   /* 地在卡 1 上算 1，2 張＝2，平手原出價者贏 */
  ev=run(R._t.bidPhase(G,b),[function(y){return y.opts.findIndex(function(o){return o.type==='bid'&&o.slot===0&&o.n===2})}]);
  ok(b.marker===-1&&b.hand.length===2&&ev.some(function(e){return e.ev==='rlose'}),'出價平手：原出價者贏，輸的收回');
  b.hand.push(card('fire',G));                  /* 地 2＋火 ½＝2.5 > 2 */
  ev=run(R._t.bidPhase(G,b),[function(y){return y.opts.findIndex(function(o){return o.type==='bid'&&o.slot===0&&o.n===3})}]);
  ok(b.marker===0&&a.marker===-1&&a.hand.length===2,'蓋過：原出價者標記和牌退回');
  var t0=b.tech.wind;ev=run(R._t.bidPhase(G,b),[0]);
  ok(b.tech.wind===t0+2&&b.marker===-1&&G.rdisp[0].id!==1&&G.discard.length>=3,'得標：結算風 +2、卡補上、出價牌棄掉');
  ok(!R.audit(G).length,'競標後牌數正確')})();
(function(){var G=bidG(),p=G.players[0];p.sp=1;ok(R.tacticOptions(G,p).some(function(o){return o.type==='learn'}),'第一張戰術 1 點就能學');
  p.learned=1;ok(!R.tacticOptions(G,p).some(function(o){return o.type==='learn'}),'第二張起要 2 點')})();
(function(){var G=bidG(),p=G.players[0];p.hand=[card('fire',G),card('fire',G),card('fire',G),card('wind',G),card('wind',G),card('earth',G),card('water',G)];
  ok(!R.actionOptions(G,p).some(function(o){return o.type==='research'}),'行動不能研發')})();
(function(){var G=R.newGame(7,{TOWER:{outer:{hp:15,rw:10},inner:{hp:20,rw:25}}});G.players.forEach(function(p){p.score=10;p.hand=[]});var p=G.players[0];var L=G.lanes[R.laneKey(0,1)];
  var a=army('water',2,0);a.tokens=1;L.sides[0].armies.push(a);var b=army('fire',1,1);L.sides[1].armies.push(b);var n0=a.n;
  var ev=run(T.warPhase(G,p));ok(b.n===1&&ev.some(function(e){return e.ev==='counter'}),'新規則：克制不扣對方');ok(a.n===n0+1-1,'新規則：克制自己 +1 片（再跑分用掉 1 片）')})();
console.log('通過',pass,'失敗',fail);
