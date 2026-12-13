/* =========================================================
   元素爭霸 正式 AI（普通難度）
   設計見「元素爭霸 AI 設計文檔」：
   - 每個選項：從種子重播到這一刻 → 套用這個選項 → 用快速策略把「自己這回合」走完
     → 局面估值：我的值 − Σ 對手權重 × 對手的值
   - 局面值＝總分＋手牌＋技能點＋軍隊未來傷害＋研發＋戰術（依剩餘回合打折）
   - 只用公開資訊與自己的手牌；不鎖路線
   ========================================================= */
(function(root){
var R=(typeof require!=='undefined')?require('./rules.js'):root.Rules;

var DEF={
  CARD:1.0, SP:2.5, SET_BONUS:2, PAIR_BONUS:0.4, ARMY_W:1.2, PUSH:4,   // 2026-11-27 1打3：CARD 1.0＋ARMY_W 1.2 勝率約 35%   // 軍隊價值加權（對打測試：2.0 勝率 44%、出兵最多）
  DMG_PARTIAL:1,          // 塔打了一半，算獎勵的幾成
  FUTURE_DISCOUNT:0.85,     // 未來收入打折
  KEEP_DISCOUNT:0.9,
  TOKEN_COUNTER:3, TOKEN_UNDEF:2.5,
  /* 技能在「還剩 8 回合」時的價值（分） */
  SKILL:{wind:{2:2,4:12,6:14},earth:{2:3,4:14,6:20},water:{2:6,4:6,6:15},fire:{2:10,4:6,6:12}},
  PROGRESS:0.4,             // 研發格朝下一個 ★ 的進度算幾成
  TACTIC_BASE:1, TACTIC_LV:1.5, DEPLOY_RATE:0.55,
  LEADER_W:[[50,2.5],[40,1.5],[0,1]],
  POT_GIFT:1.5, PAY_HI:1,   // 貿易耐心（1打3 持平 26%，依設計保留）   // 用場上戰術：錢留在卡上可能送給領先者
  CUP_SMART:1, KEEP_DANGER:15,   // 1打3：火盃邏輯 31%、32%；主堡防守單獨 26～27%（持平，依設計保留）
  NOISE:0.3, OPP:1, BID_RISK:0.5,   // 1打3：0.5 勝率 36%
  MAX_CAND:14,
  STEP:3, MARKER_W:0.8, BID_BACK:0.5, BID_EST:1.25, BID_SLOPE:0.35,
};

function make(params){
  var P=Object.assign({},DEF,params||{}), rnd=R.rng((P.seed||1)*7919+13);
  var cheap=((typeof require!=='undefined')?require('./bots.js'):root.Bots).greedyBot;

  function roundsLeft(G){
    var best=0;G.players.forEach(function(p){best=Math.max(best,R.total(p,G))});
    var r=(G.C.WIN-best)/4.5;return Math.max(1,Math.min(14,r));
  }
  function handVal(p){
    var cnt={wind:0,earth:0,water:0,fire:0};p.hand.forEach(function(c){R.elsOf(c).forEach(function(e){cnt[e]++})});
    var n=Math.min(p.hand.length,8),v=n*P.CARD;
    R.ELS.forEach(function(el){var c=cnt[el];if(c>=3)v+=P.SET_BONUS;else if(c===2)v+=P.PAIR_BONUS});
    return v;
  }
  function towerConv(t,D,C){   /* 傷害 D 由外往內打，換成分 */
    var v=0;for(var k in C.TOWER){var hp=t[k];if(hp<=0)continue;
      if(D>=hp){v+=C.TOWER[k].rw;D-=hp}else return v+C.TOWER[k].rw*D/hp*P.DMG_PARTIAL}
    return v;
  }
  function frontConv(G,l,i,D){   /* 戰線拔河：傷害 D 換成分（推過一段＝首次獎勵＋推線價值，之後打下一段） */
    var F=l.front,foe=R.opp(l,i),v=0;if(F.dead===i)return D*P.DMG_PARTIAL;if(F.dead>=0)return 0;
    var rel=R.frontRel(l,i),hp=F.hp[foe];
    for(var g=0;g<4&&D>0;g++){
      if(D<hp)return v+(rel>=0?(G.C.FRONT_RW[Math.min(rel,2)]||0)+P.PUSH:P.PUSH)*D/hp*P.DMG_PARTIAL;
      D-=hp;var nr=rel+1;if(nr>0&&!F.first[i+':'+nr])v+=G.C.FRONT_RW[nr-1];v+=P.PUSH;rel=nr;if(rel>=3)return v;
      var st=Math.min(Math.abs(rel),2);hp=st===0?G.C.FRONT_HP[0][0]:G.C.FRONT_HP[st][rel>0?0:1]}
    return v}
  function frontPos(G,i){var v=0;if(!G.C.FRONT)return 0;R.myLanes(G,i).forEach(function(l){var r=R.frontRel(l,i);v+=Math.max(-3,Math.min(3,r))*P.PUSH*0.5});return v}
  function armyVal(G,i,RL){
    var p=G.players[i],v=0;
    R.myLanes(G,i).forEach(function(l){
      var foe=R.opp(l,i),arm=l.sides[i].armies.filter(function(a){return a.n>0});if(!arm.length)return;
      var def=R.defenseOf(G,l,foe);if(p.tech.wind>=2)def=Math.max(0,def-G.C.WIND2_IGNORE);
      var D=0,f=1;for(var t=1;t<=Math.min(RL,6);t++){var s=0;arm.forEach(function(a){if(a.n>=t)s+=R.powerOf(G,p,a,null)});D+=Math.max(0,s-def)*f;f*=P.FUTURE_DISCOUNT}
      v+=G.C.FRONT?frontConv(G,l,i,D):towerConv(G.players[foe].towers[i],D,G.C);
      var fs=l.sides[foe].armies.filter(function(b){return b.n>0});
      arm.forEach(function(a){if(a.tokens>0){if(!fs.length)v+=P.TOKEN_UNDEF;else if(fs.some(function(b){return R.BEATS[a.el]===b.el}))v+=P.TOKEN_COUNTER}});
    });
    p.keep.forEach(function(a){var s=R.powerOf(G,p,a,null);v+=s*Math.min(a.n,RL)*P.KEEP_DISCOUNT});
    return v;
  }
  function techVal(G,p,RL){
    var v=0,k=Math.min(1,RL/8);
    R.ELS.forEach(function(el){var h=p.tech[el];
      [2,4,6].forEach(function(s){if(h>=R.STAR_AT[s])v+=P.SKILL[el][s]*k});
      var next=h<2?2:h<4?4:h<6?6:0;
      if(next){var prog=1-(next-h)/2;if(prog<0)prog=0;
        var nv=P.SKILL[el][next]*k+(next===6?G.C.END_BONUS+(G.first6[el]?0:R.trackPrice(G,el)):0);
        v+=nv*P.PROGRESS*prog}
    });
    return v;
  }
  function tacticVal(p,RL){var d=RL*P.DEPLOY_RATE*P.FUTURE_DISCOUNT,v=0;p.tactics.forEach(function(t){v+=(P.TACTIC_BASE+P.TACTIC_LV*t.lv)*d});return v}
  function value(G,i,RL,hide){
    var p=G.players[i];
    var kd=0;if(P.KEEP_DANGER&&G.C.FRONT)R.myLanes(G,i).forEach(function(l){if(l.front.dead>=0||R.frontRel(l,i)>-2)return;var foe=R.opp(l,i),q=G.players[foe],hp=l.front.hp[i],d=laneDmg(G,q,l,null,1)+laneDmg(G,q,l,null,2);kd+=P.KEEP_DANGER*Math.min(1,0.3+d/Math.max(1,hp))});
    var mk=0;if(p.marker>=0&&G.rdisp[p.marker]){var bb=G.rdisp[p.marker];mk=markerWorth(G,bb.id,RL);if(bb.bid&&bb.bid.extra)bb.bid.extra.forEach(function(c){mk+=R.sellGain(G,p,c)*0.9})}
    return R.total(p,G)+(hide?Math.min(p.hand.length,8)*P.CARD:handVal(p))+Math.min(p.sp,8)*P.SP+armyVal(G,i,RL)*P.ARMY_W+frontPos(G,i)+techVal(G,p,RL)+tacticVal(p,RL)+mk-kd;
  }
  function markerWorth(G,id,RL){var rc=R.RCARDS[id];return ((rc.m==='three'?3:(rc.n||2))*P.STEP+rc.sp*P.SP+(rc.pt||0)+rc.cup*G.C.CUP)*P.MARKER_W*Math.min(1,RL/4)}
  function weight(G,j){var t=R.total(G.players[j],G);for(var x=0;x<P.LEADER_W.length;x++)if(t>=P.LEADER_W[x][0])return P.LEADER_W[x][1];return 1}
  function score(G,me){
    if(G.over)return G.winner===me?1e4:-1e4;
    var RL=roundsLeft(G),s=value(G,me,RL);
    for(var j=0;j<4;j++)if(j!==me){var w=weight(G,j);if(R.total(G.players[me],G)>=R.total(G.players[j],G)+15)w=Math.min(w,1);s-=w*value(G,j,RL,true)*P.OPP}   /* 對手手牌是隱藏資訊：只算張數 */
    return s;
  }
  /* 把自己這回合走完（其他人的提問也用快速策略回答） */
  function finishTurn(st,me){
    var G=st.G,it=st.it,res=st.res,steps=0,startTurn=G.turn;
    while(!res.done&&!G.over&&steps++<400){
      var y=res.value;
      if(y.t==='ask'){if(G.turn!==startTurn)break;res=it.next(cheap(G,y))}
      else{if(y.ev==='turn'&&y.p!==startTurn)break;res=it.next()}
    }
    return G;
  }
  /* 選項太多時（研發的牌組合）先刪減 */
  function candidates(G,y){
    var o=y.opts,idx=o.map(function(_,k){return k});
    if(y.kind==='tactic'&&P.BAN_TACTIC)idx=idx.filter(function(k){var x=o[k];return !(x.id&&P.BAN_TACTIC[x.id]&&x.type!=='up')});
    if(y.kind==='action'){
      var p=G.players[y.p],bestRes={};
      idx=idx.filter(function(k){var x=o[k];if(x.type!=='research')return true;
        /* 每條軌只留「棄完剩下手牌最有價值」的那組 */
        var rest=p.hand.filter(function(c){return x.cards.indexOf(c)<0});
        var hv=handVal({hand:rest});if(!bestRes[x.el]||hv>bestRes[x.el].v)bestRes[x.el]={k:k,v:hv};return false});
      if(!P.NO_RESEARCH)for(var el in bestRes)if(!P.ONLY_TRACK||el===P.ONLY_TRACK)idx.push(bestRes[el].k);
    }
    if(y.kind==='bid'){var keep=[0],bestBy={};
      idx.forEach(function(k){var x=o[k];if(x.type!=='bid')return;if(G.C.BID_REQ){if(x.ext>Math.max(0,x.vs+1)+2)return}else if(x.n>x.vs+2)return;var key=x.slot+'|'+x.n;if(!bestBy[key]||x.val>o[bestBy[key]].val)bestBy[key]=k});
      for(var kk in bestBy)keep.push(bestBy[kk]);idx=keep}
    return idx.slice(0,P.MAX_CAND*3);
  }
  /* 一條線這回合／下回合的傷害（cupId：這支軍隊 ×2） */
  function laneDmg(G,p,l,cupId,turn){var i=p.i,foe=R.opp(l,i),s=0,any=false;
    l.sides[i].armies.forEach(function(a){if(a.n>=turn){s+=R.powerOf(G,p,a,cupId);any=true}});if(!any)return 0;
    var def=R.defenseOf(G,l,foe);if(p.tech.wind>=R.STAR_AT[2])def=Math.max(0,def-(G.C.WIND2_IGNORE||0));return Math.max(0,s-def)}
  /* 火盃：只看兩回合內；這回合用了剛好推掉塔（浪費最少）才用；火軍優先 */
  function cupPick(G,y){var p=G.players[y.p],best=0,bw=1e9;
    y.opts.forEach(function(o,k){if(o.none||!o.lane)return;var l=G.lanes[o.lane];if(!l||!l.front||l.front.dead>=0)return;
      var a=null;l.sides[p.i].armies.forEach(function(x){if(x.id===o.army)a=x});if(!a)return;
      var hp=l.front.hp[R.opp(l,p.i)],d0=laneDmg(G,p,l,null,1),d1=laneDmg(G,p,l,o.army,1),d2=laneDmg(G,p,l,null,2),ok=false;
      if(d0>=hp)return;   /* 不用也推得掉 */
      if(o.el==='fire')ok=d1>=hp||(d0+d2<hp&&d1+d2>=hp);   /* 火軍：兩回合內幫忙推掉塔就用 */
      else ok=d1>=hp&&a.n<=1;   /* 風地水：只有最後一片、差一點才補刀 */
      if(!ok)return;var w=(d1>=hp?d1-hp:d1+d2-hp)-(o.el==='fire'?3:0);if(w<bw){bw=w;best=k}});
    return best}
  /* 被借戰術：對面位——借的人落後（3、4 名）或在壓領先者才借；鄰近位——再加上沒在打我、或這條共用線我佔優勢 */
  function lendPick(G,y){var me=y.p,b=y.from,tot=G.players.map(function(q){return R.total(q,G)}),
      rank=tot.filter(function(v){return v>tot[b]}).length+1,lead=tot.indexOf(Math.max.apply(null,tot));
    var ok=rank>=3||(y.foe>=0&&y.foe===lead&&lead!==b);
    if(!ok&&(me+2)%4!==b){if(y.foe!==me)ok=true;else{var sh=R.myLanes(G,me).filter(function(l){return R.opp(l,me)===b})[0];if(sh&&sh.front&&R.frontRel(sh,me)>0)ok=true}}
    return ok?0:1}
  function agent(G,y){
    if(y.opts.length===1)return 0;
    if(y.kind==='cup'&&P.CUP_SMART&&G.C.FRONT)return cupPick(G,y);
    if(y.kind==='lendOK')return lendPick(G,y);
    /* 強制路線：能研發指定軌就研發（挑棄完剩下手牌最好的組合） */
    if(P.MUST_RESEARCH&&y.kind==='action'&&P.ONLY_TRACK){var c0=candidates(G,y).filter(function(k){var x=y.opts[k];return x.type==='research'&&x.el===P.ONLY_TRACK});if(c0.length)return c0[0]}
    var me=y.p,cand=candidates(G,y),best=cand[0],bs=-1e18;
    /* 借戰術：不付錢給領先者或比自己高分的人；場上戰術的錢會留給學走的人，加一點成本 */
    if(y.kind==='tacBorrow'){var tt=G.players.map(function(q){return R.total(q,G)}),mt=tt[me],ld=Math.max.apply(null,tt);
      cand=cand.filter(function(k){var x=y.opts[k];return x.src!=='opp'||(tt[x.q]<mt&&tt[x.q]<ld)});if(!cand.length)cand=[0];best=cand[0]}
    /* 競標：別人蓋的牌看不到，只知道張數 → 不能用重播結果（重播會知道真實輸贏），改用估計 */
    if(y.kind==='bid'&&!G.C.OPEN_BID){
      var G0=finishTurn(R.replay(G,[0]),me),s0=score(G0,me),RL0=roundsLeft(G0),pm=G.players[me];
      for(var q2=0;q2<cand.length;q2++){var k2=cand[q2],o2=y.opts[k2],sc;
        if(o2.type!=='bid'||!o2.vs){var st2=R.replay(G,[o2.cards?{k:k2,cards:o2.cards.slice()}:k2]);sc=score(finishTurn(st2,me),me)}
        else{var slot=G.rdisp[o2.slot],est=o2.vs*P.BID_EST,pw=Math.max(.05,Math.min(.95,.5+(o2.val-est)*P.BID_SLOPE));
          var rest=pm.hand.filter(function(c){return o2.cards.indexOf(c)<0});
          var gain=markerWorth(G,slot.id,RL0)-(handVal(pm)-handVal({hand:rest}))+weight(G,slot.bid.p)*markerWorth(G,slot.id,RL0)*P.OPP;
          sc=s0+pw*gain}
        sc+=(rnd()-.5)*2*P.NOISE;if(sc>bs){bs=sc;best=k2}}
      return best;
    }
    for(var q=0;q<cand.length;q++){var k=cand[q];
      var opt=y.opts[k],extra=[opt&&opt.cards?{k:k,cards:opt.cards.slice()}:k];
      var st=R.replay(G,extra);var G2=finishTurn(st,me);
      var s=score(G2,me)+(rnd()-.5)*2*P.NOISE;
      if(opt&&opt.src==='pub')s-=P.POT_GIFT;
      /* 貿易耐心：第 2、3 張超過 2 元的部分算額外成本；自己下回合有覆蓋的牌要放回（會補到便宜格）就更該等 */
      if(opt&&opt.act==='take'&&opt.pay&&P.PAY_HI){var pm2=G.players[me],ret=(pm2.spent||[]).reduce(function(a,x){return a+x.cards.length},0);
        s-=P.PAY_HI*Math.max(0,opt.pay-2*(opt.n-1))*(ret?1.5:1)}
      if(opt&&opt.type==='bid'&&P.BID_RISK)s-=P.BID_RISK*opt.n+(opt.pts||0)*P.BID_RISK;   /* 明標會被反搶：出價越多風險越大 */
      if(s>bs){bs=s;best=k}
    }
    return best;
  }
  agent.score=score;agent.value=value;agent.params=P;
  return agent;
}
var API={make:make,DEF:DEF};
if(typeof module!=='undefined'&&module.exports)module.exports=API;else root.AI=API;
})(this);
