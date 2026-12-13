/* =========================================================
   元素爭霸 正式 AI（v4 演化底座版）
   - 純感知修復：擋不住的主堡不計未來戰力、推演可看見競標搶鍋/研發
   - 14 項連續策略基因完全開放，交由 evolve.js 多核心聯賽演化最佳化
   ========================================================= */
(function(root){
var R=(typeof require!=='undefined')?require('./rules.js'):root.Rules;

var DEF={
  CARD:1.0, SP:2.5, SET_BONUS:2.0, PAIR_BONUS:0.4, ARMY_W:1.2, PUSH:4.0,
  DMG_PARTIAL:1.0,
  FUTURE_DISCOUNT:0.85,
  KEEP_DISCOUNT:0.9,
  TOKEN_UNDEF:2.5, ZONE_BASE:0.45,
  SKILL:{wind:{2:5,4:5,6:12},earth:{2:3,4:14,6:14},water:{2:6,4:6,6:10},fire:{2:2,4:14,6:20}},
  TECH_W:1.0, PROGRESS:0.4,
  TACTIC_BASE:1.0, TACTIC_LV:1.5, DEPLOY_RATE:0.55,
  LEADER_W:[[50,2.5],[40,1.5],[0,1]],
  GANG_UP:1, LEAD_GAP:15, GANG_W:2.2, TRAIL_W:0.7,
  INNER_BONUS:5.0,
  FAST_BOT:1,
  EXTRA_TAC:1, EXTRA_TAC_W:0.35, POT_MIN:3, POT_W:1.0,
  TP_VAL:2.2, TP_SPEND_W:1.0, OUTBID_COMP_W:0.65, TAC_UP_W:1.0,   /* 新版戰術點系統基因：1 點 TP 基礎估值／手握 >=2 TP 清倉急迫加成／後手搶標補償懲罰係數／1 點升階估值倍率 */
  EMPTY_BID_CAP:0, TIE_NOISE:0,   /* 可選開局分流與去制式化：EMPTY_BID_CAP（0=不限／1=僅第1回合空位限壓2張／2=全場空位限壓2張）；TIE_NOISE（>0 啟用近似平手隨機抽樣分差） */
  POT_GIFT:1.5, PAY_HI:1.0, PAY4_PEN:0.5,
  CUP_SMART:1, KEEP_DANGER:15.0,
  NOISE:0.3, OPP:1.0, BID_RISK:0.5,
  MAX_CAND:14,
  DEF_W:1.0, THREAT_W:1.0, DEF_KEEP:10,   /* 防守：被推回戰線的價值倍率／我方受威脅線上敵軍的威脅扣分倍率／被推或受威脅時競標不拆 3 張同元素組 */
  STEP:3.0, MARKER_W:0.8, BID_BACK:0.5, BID_EST:1.25, BID_SLOPE:0.35,
};

/* 新版戰術點＋競標第 20 代演化冠軍基因與 3 組差異化開局分流性格（EMPTY_BID_CAP 0/1/2 + TIE_NOISE 0.9）；網頁版 #1/#2/#3 分別套用於 3 席 AI，params 可再覆寫 */
var CHAMP={CARD:2.2,SET_BONUS:3.29,ARMY_W:0.63,PUSH:3.63,INNER_BONUS:6.8,TECH_W:1.78,MARKER_W:1.32,EXTRA_TAC_W:0.77,POT_MIN:5,POT_W:0.66,PAY_HI:2.5,PAY4_PEN:1.43,BID_RISK:0.72,GANG_W:1.41,LEAD_GAP:15,TP_VAL:1.56,TP_SPEND_W:0,OUTBID_COMP_W:0.67,TAC_UP_W:2.14,EMPTY_BID_CAP:0,TIE_NOISE:0.9};   /* #1 省錢穩健升階型（聯賽勝率 37.5%） */
var PERSONAS=[
  CHAMP,
  CHAMP,   /* 座位 1（左家）：#1 省錢穩健升階型（EMPTY_BID_CAP:0, TIE_NOISE:0.9） */
  {CARD:2,SET_BONUS:2.18,ARMY_W:0.78,PUSH:3.36,INNER_BONUS:5.01,TECH_W:1.54,MARKER_W:1.53,EXTRA_TAC_W:0.97,POT_MIN:5,POT_W:0.67,PAY_HI:2.4,PAY4_PEN:0.31,BID_RISK:0.23,GANG_W:1.73,LEAD_GAP:16,TP_VAL:1.4,TP_SPEND_W:0.41,OUTBID_COMP_W:0.16,TAC_UP_W:2.04,EMPTY_BID_CAP:1,TIE_NOISE:0.9},   /* 座位 2（上家）：#2 積極搶標快攻型（EMPTY_BID_CAP:1, TIE_NOISE:0.9） */
  {CARD:2.2,SET_BONUS:2,ARMY_W:0.84,PUSH:1.5,INNER_BONUS:7.22,TECH_W:0.98,MARKER_W:1.4,EXTRA_TAC_W:1.02,POT_MIN:6,POT_W:0.53,PAY_HI:2.11,PAY4_PEN:2.73,BID_RISK:0.18,GANG_W:1.26,LEAD_GAP:13,TP_VAL:2.84,TP_SPEND_W:0.84,OUTBID_COMP_W:0.47,TAC_UP_W:2.28,EMPTY_BID_CAP:2,TIE_NOISE:0.9}    /* 座位 3（右家）：#3 省牌出兵爆發型（EMPTY_BID_CAP:2, TIE_NOISE:0.9） */
];

function make(params){
  var P=Object.assign({},DEF,CHAMP,params||{}), rnd=R.rng((P.seed||1)*7919+13);
  var cheap=((typeof require!=='undefined')?require('./bots.js'):root.Bots).greedyBot;

  function roundsLeft(G){
    var best=0;G.players.forEach(function(p){best=Math.max(best,R.crossProg(p,G))});
    var r=(G.C.WIN-best)/4.5;return Math.max(1,Math.min(14,r));
  }
  function handVal(p){
    var cnt={wind:0,earth:0,water:0,fire:0};p.hand.forEach(function(c){R.elsOf(c).forEach(function(e){cnt[e]++})});
    var n=Math.min(p.hand.length,8),v=n*P.CARD;
    R.ELS.forEach(function(el){var c=cnt[el];if(c>=3)v+=P.SET_BONUS;else if(c===2)v+=P.PAIR_BONUS});
    return v;
  }
  function towerConv(t,D,C){
    var v=0;for(var k in C.TOWER){var hp=t[k];if(hp<=0)continue;
      if(D>=hp){v+=C.TOWER[k].rw;D-=hp}else return v+C.TOWER[k].rw*D/hp*P.DMG_PARTIAL}
    return v;
  }
  /* 防守價值：己方被推（rel<0）時，每把戰線往回推 1 步 = 擋下對方下一層塔獎勵＋對方推線收入／賣出加成
     ＋（回到 0 時）重新取得我方外塔首推 FRONT_RW[0] 的機會＋PUSH；不乘 ARMY_W，只乘 DEF_W */
  function backRw(G,l,i,rel,RL){
    var C=G.C,F=l.front,foe=R.opp(l,i),ro=-rel,v=P.PUSH,hz=Math.min(RL||6,4)*0.7,nx=ro+1;
    if(nx<=3&&!F.first[foe+':'+nx])v+=C.FRONT_RW[nx-1]||0;
    if(C.FRONT_INCOME)v+=hz;
    v+=((C.FRONT_SELL[Math.min(ro,2)]||0)-(C.FRONT_SELL[Math.min(ro-1,2)]||0))*hz*0.5;
    if(rel+1===0&&!F.first[i+':1'])v+=C.FRONT_RW[0]||0;
    return v;
  }
  function frontConv(G,l,i,D,RL,out){
    var F=l.front,foe=R.opp(l,i),v=0;if(F.dead===i)return D*P.DMG_PARTIAL;if(F.dead>=0)return 0;
    var rel=R.frontRel(l,i),hp=F.hp[foe],ib=P.INNER_BONUS*Math.min(1,(RL||6)/6);
    function add(x,back){if(back){x*=P.DEF_W;if(out)out.def+=x;else v+=x}else v+=x}
    for(var g=0;g<4&&D>0;g++){
      var back=rel<0,stepRw=back?backRw(G,l,i,rel,RL):(G.C.FRONT_RW[Math.min(rel,2)]||0)+P.PUSH+(rel===1?ib:0);
      if(D<hp){add(stepRw*D/hp*P.DMG_PARTIAL,back);return v}
      D-=hp;var nr=rel+1;
      if(back)add(stepRw,true);
      else{if(nr>0&&!F.first[i+':'+nr])v+=G.C.FRONT_RW[nr-1];v+=P.PUSH+(nr===2?ib:0)}
      rel=nr;if(rel>=3)return v;
      var st=Math.min(Math.abs(rel),2);hp=st===0?G.C.FRONT_HP[0][0]:G.C.FRONT_HP[st][rel>0?0:1]}
    return v}
  function frontPos(G,i,RL){
    var v=0;if(!G.C.FRONT)return 0;
    var k=Math.min(1,(RL||6)/6);
    R.myLanes(G,i).forEach(function(l){
      var r=R.frontRel(l,i);
      v+=Math.max(-3,Math.min(3,r))*P.PUSH*0.5;
      if(r>=2)v+=P.INNER_BONUS*k;
    });
    return v;
  }
  function hasInv3(p){return p.tactics.some(function(t){return t.id==='investigate'&&t.lv>=3})}
  function maxCounterN(armies,el){var m=0;armies.forEach(function(b){if(b.n>0&&R.BEATS[b.el]===el&&b.n>m)m=b.n});return m}
  function findArmy(G,owner,aid,laneKey){
    var p=G.players[owner],hit=null;
    if(laneKey&&G.lanes&&G.lanes[laneKey])G.lanes[laneKey].sides[owner].armies.forEach(function(a){if(a.id===aid)hit=a});
    else if(p)p.keep.forEach(function(a){if(a.id===aid)hit=a});
    return hit;
  }
  function armyVal(G,i,RL,out){
    var p=G.players[i],v=0;
    R.myLanes(G,i).forEach(function(l){
      var foe=R.opp(l,i),arm=l.sides[i].armies.filter(function(a){return a.n>0});if(!arm.length)return;
      /* 感知修復：我方主堡下回合確定被打穿時，本線軍隊將崩潰消失，未來戰力為 0 */
      if(G.C.FRONT&&l.front.dead<0&&R.frontRel(l,i)<=-2){
        if(laneDmg(G,G.players[foe],l,null,1,true)>=l.front.hp[i])return;
      }
      var def=R.defenseOf(G,l,foe);if(p.tech.fire>=R.STAR_AT[2])def=Math.max(0,def-G.C.WIND2_IGNORE);
      var fs=l.sides[foe].armies.filter(function(b){return b.n>0});
      var backLoss=hasInv3(G.players[foe])?2:1;
      var D=0,f=1;for(var t=1;t<=Math.min(RL,6);t++){var s=0;arm.forEach(function(a){
        var en=a.n;
        if(G.C.COUNTER_BACK&&a.tokens>0){
          var cMax=maxCounterN(fs,a.el);
          if(cMax>0)en=Math.max(0,en-Math.min(a.tokens,cMax,t)*backLoss);
        }
        if(en>=t)s+=R.powerOf(G,p,a,null);
      });D+=Math.max(0,s-def)*f;f*=P.FUTURE_DISCOUNT}
      v+=G.C.FRONT?frontConv(G,l,i,D,RL,out):towerConv(G.players[foe].towers[i],D,G.C);
      arm.forEach(function(a){if(a.tokens>0){
        if(!fs.length)v+=P.TOKEN_UNDEF*(1+0.6*Math.min(a.tokens-1,1));
        else if(G.C.COUNTER_BACK){
          var cMax=maxCounterN(fs,a.el);
          if(cMax>0){
            var totHits=Math.min(a.tokens,cMax),totLoss=totHits*backLoss;
            v-=a.n<=backLoss?2.5:1.0*totLoss;
            var cupHits=Math.min(totHits,Math.ceil(a.n/backLoss));
            if(G.players[foe].tech.wind>=R.STAR_AT[4])v-=G.C.CUP*cupHits;
            if(p.tech.wind>=R.STAR_AT[4])v+=G.C.CUP*cupHits;
          }
        }
      }});
      /* 主動克制卡位／封鎖威懾（Zoning）：未關閉戰線上同線同 victimEl 僅計最高一次 */
      if(G.C.COUNTER_BACK&&(!G.C.FRONT||l.front.dead<0)&&P.ZONE_BASE){
        var zoneBy={}, fq=G.players[foe];
        arm.forEach(function(a){
          var en=a.n;if(a.tokens>0&&maxCounterN(fs,a.el)>0)en=Math.max(0,en-backLoss);
          if(en<=0)return;
          var vic=R.BEATS[a.el], stay=Math.min(en,RL), vn=(G.C.ARMY[vic]||R.CONFIG.ARMY[vic]).n;
          var frag=vn===1?1.9:(vn===2?1.2:0.75);
          var ft=fq.tech[vic]||0, techMul=ft>=R.STAR_AT[4]?1.5:(ft>=R.STAR_AT[2]?1.25:1.0);
          var zv=P.ZONE_BASE*stay*frag*techMul*(hasInv3(p)?1.25:1.0);
          if(!(vic in zoneBy)||zv>zoneBy[vic])zoneBy[vic]=zv;
        });
        for(var zk in zoneBy)v+=zoneBy[zk];
      }
    });
    var olKeep=R.myLanes(G,i).filter(function(l){return !G.C.FRONT||l.front.dead<0});
    p.keep.forEach(function(a){
      var s=R.powerOf(G,p,a,null)+(G.C.KEEP_BONUS||0),ks=G.C.KEEP_STRIKES||1,en=a.n;
      if(a.tokens>0&&olKeep.length){
        var hasUnd=olKeep.some(function(l){return !l.sides[R.opp(l,i)].armies.some(function(b){return b.n>0})});
        var backLane=null;
        olKeep.forEach(function(l){if(!backLane&&l.sides[R.opp(l,i)].armies.some(function(b){return b.n>0&&R.BEATS[b.el]===a.el}))backLane=l});
        if(hasUnd){
          v+=P.TOKEN_UNDEF*(1+0.6*Math.min(a.tokens-1,1));
        }else if(G.C.COUNTER_BACK&&backLane){
          var bFoe=G.players[R.opp(backLane,i)],kLoss=hasInv3(bFoe)?2:1;
          en=Math.max(0,en-kLoss);
          if(en<=0)v-=2.5;
          if(bFoe.tech.wind>=R.STAR_AT[4])v-=G.C.CUP;
          if(p.tech.wind>=R.STAR_AT[4])v+=G.C.CUP;
        }
      }
      if(en>0){
        v+=s*Math.min(en,RL*ks)*P.KEEP_DISCOUNT;
        if(olKeep.length)v+=(1+(a.shield||0))*olKeep.length*Math.min(Math.ceil(en/ks),RL)*0.45;
      }
    });
    return v;
  }
  /* 威脅：我方「被推或受威脅」（rel≤0）的線上，敵軍下一擊可拿到的塔獎勵（frontConv 的 FRONT_RW 層）＋推線收入 */
  function threatVal(G,i,RL){var v=0;if(!G.C.FRONT)return 0;
    var myLoss=hasInv3(G.players[i])?2:1;
    R.myLanes(G,i).forEach(function(l){if(l.front.dead>=0||R.frontRel(l,i)>0)return;
      var foe=R.opp(l,i),q=G.players[foe],arm=l.sides[foe].armies.filter(function(a){return a.n>0});if(!arm.length)return;
      var def=R.defenseOf(G,l,i);if(q.tech.fire>=R.STAR_AT[2])def=Math.max(0,def-G.C.WIND2_IGNORE);
      var ms=l.sides[i].armies.filter(function(b){return b.n>0});
      var D=0,f=1;for(var t=1;t<=Math.min(RL,6);t++){var s=0;arm.forEach(function(a){
        var en=a.n;
        if(G.C.COUNTER_BACK&&a.tokens>0){
          var mMax=maxCounterN(ms,a.el);
          if(mMax>0)en=Math.max(0,en-Math.min(a.tokens,mMax,t)*myLoss);
        }
        if(en>=t)s+=R.powerOf(G,q,a,null);
      });D+=Math.max(0,s-def)*f;f*=P.FUTURE_DISCOUNT}
      v+=frontConv(G,l,foe,D,RL)+(G.C.FRONT_INCOME?Math.min(1,D/Math.max(1,l.front.hp[i]))*Math.min(RL||6,4)*0.7:0)});
    return v}
  function threatened(G,i){if(!G.C.FRONT)return false;
    return R.myLanes(G,i).some(function(l){if(l.front.dead>=0)return false;var r=R.frontRel(l,i);
      return r<=-1||(r===0&&l.sides[R.opp(l,i)].armies.some(function(a){return a.n>0}))})}
  function canWarHand(hand){var cnt={wind:0,earth:0,water:0,fire:0};hand.forEach(function(c){R.elsOf(c).forEach(function(e){cnt[e]++})});return Math.max(cnt.wind,cnt.earth,cnt.water,cnt.fire)>=3}
  function techVal(G,p,RL){
    var v=0,k=Math.min(1,RL/8),s2=R.STAR_AT[2],s4=R.STAR_AT[4],s6=R.STAR_AT[6];
    R.ELS.forEach(function(el){var h=p.tech[el];
      [2,4,6].forEach(function(s){if(h>=R.STAR_AT[s])v+=P.SKILL[el][s]*k});
      var next=h<s2?2:h<s4?4:h<s6?6:0;
      if(next){
        var prev=next===2?0:(next===4?s2:s4);
        var span=Math.max(1,R.STAR_AT[next]-prev);
        var prog=Math.max(0,(h-prev)/span);
        var nv=P.SKILL[el][next]*k+(next===6?G.C.END_BONUS+(G.first6[el]?0:R.trackPrice(G,el)):0);
        v+=nv*P.PROGRESS*prog;
      }
    });
    return v*P.TECH_W;
  }
  var TAC_TIER={investigate:1.25,raid:1.15,ambush:1.1,muster:1.05,fort:1.0,guerrilla:0.9,hold:0.85,plunder:0.8};
  function tacticVal(p,RL){var d=RL*P.DEPLOY_RATE*P.FUTURE_DISCOUNT,v=0;p.tactics.forEach(function(t){
    var tier=1+((TAC_TIER[t.id]||1)-1)*0.5;
    v+=(P.TACTIC_BASE+P.TACTIC_LV+P.TACTIC_LV*Math.max(0,t.lv-1)*P.TAC_UP_W)*d*tier;
  });return v}
  function spVal(G,p,RL){
    if(!p.sp)return 0;
    var need=0;
    if(p.tactics.length<G.C.TACTIC_HOLD)need+=(G.C.TACTIC_HOLD-p.tactics.length)*2;
    p.tactics.forEach(function(t){need+=Math.max(0,3-t.lv)});
    var k=Math.min(1,RL/4),tpU=P.TP_VAL;
    var eff=Math.min(p.sp,Math.max(1,need+1));
    var extra=Math.max(0,Math.min(p.sp,8)-eff);
    return (eff*tpU+extra*tpU*0.25)*k;
  }
  /* V4：估算場上某槽聖物卡的淨收益（降勝利需求價值 − 預估實付分數/牌價值） */
  function relicEstNet(G,p,tk){
    var tid=G.publicTactics&&G.publicTactics[tk];
    if(!R.isRelic(tid))return 0;
    var rOpts=R.relicPayOptions(G,p,tk);
    if(!rOpts.length)return 0;
    var rd=R.RELICS[tid],bestNet=-1e9;
    rOpts.forEach(function(ro){
      var cost=ro.pay+(ro.cards?ro.cards.length:0)*P.CARD*0.85;
      var net=rd.goalCut*1.08-cost;
      if(R.total(p,G)-ro.pay>=Math.max(0,(p.winGoal!=null?p.winGoal:G.C.WIN)-rd.goalCut))net+=30;
      if(net>bestNet)bestNet=net;
    });
    return Math.max(0,bestNet);
  }
  /* 手握 >=2 戰術點時主動競標清倉的急迫加成（避免囤點不花；隨 TP 數量與剩餘回合動態調整） */
  function tpSpendBonus(G,p,slot,RL){
    var tp=p.sp||0;
    if(tp<2||!P.TP_SPEND_W)return 0;
    var tk=slot<2?0:1,tid=G.publicTactics&&G.publicTactics[tk];
    var isR=R.isRelic(tid),relNet=isR?relicEstNet(G,p,tk):0;
    var hasTid=!isR&&tid&&p.tactics.some(function(t){return t.id===tid});
    var canLearn=!!(!isR&&tid&&!hasTid&&p.tactics.length<G.C.TACTIC_HOLD);
    var upSlots=0;p.tactics.forEach(function(t){upSlots+=Math.max(0,3-t.lv)});
    if(!canLearn&&!upSlots&&relNet<=0)return 0;
    var pot=(!isR&&G.tacPot&&G.tacPot[tk])||0;
    var rlFac=RL<=2?0.35:(RL<=6?1.2:1.0);
    var excess=Math.min(4,tp-1);
    var potBoost=isR?Math.min(3,relNet*0.25):(canLearn?(0.6+pot*0.25):0.35);
    return P.TP_SPEND_W*(excess*1.1+potBoost)*rlFac;
  }
  function extraWorth(G,p,slot,extraCards,RL){
    var n=extraCards?extraCards.length:0;
    var gains=n?extraCards.map(function(c){return R.sellGain(G,p,c)}).sort(function(a,b){return a-b}):[];
    function sellTop(rem){var s=0;for(var q=n-rem;q<n;q++)s+=gains[q]*0.9;return s}
    if(!P.EXTRA_TAC)return sellTop(n);
    var d=RL*P.DEPLOY_RATE*P.FUTURE_DISCOUNT;
    var upVal=P.TACTIC_LV*d*P.EXTRA_TAC_W*P.TAC_UP_W;
    var learnBase=(P.TACTIC_BASE+P.TACTIC_LV)*d*P.EXTRA_TAC_W;
    var tk=slot<2?0:1;
    var tid=G.publicTactics&&G.publicTactics[tk];
    var isR=R.isRelic(tid),relNet=isR?relicEstNet(G,p,tk):0;
    var pot=(!isR&&G.tacPot&&G.tacPot[tk])||0;
    var hasTid=!isR&&tid&&p.tactics.some(function(t){return t.id===tid});
    var canLearn=!!(!isR&&tid&&!hasTid&&p.tactics.length<G.C.TACTIC_HOLD);
    var upSlots=0;p.tactics.forEach(function(t){upSlots+=Math.max(0,3-t.lv)});
    var spRate=P.TP_VAL*Math.min(1,RL/4)*0.85;
    function bestSpend(sp){
      var b=sp*spRate,lim=Math.min(sp,upSlots);
      for(var u=1;u<=lim;u++){var v=u*upVal+(sp-u)*spRate;if(v>b)b=v}
      if(isR&&relNet>0&&sp>=1){
        var remR=sp-1,limR=Math.min(remR,upSlots),bR=remR*spRate;
        for(var uR=1;uR<=limR;uR++){var vR=uR*upVal+(remR-uR)*spRate;if(vR>bR)bR=vR}
        if(relNet+bR>b)b=relNet+bR;
      }
      if(canLearn&&sp>=2){
        var rem=sp-2,lim2=Math.min(rem,upSlots+2),b2=rem*spRate;
        for(var u2=1;u2<=lim2;u2++){var v2=u2*upVal+(rem-u2)*spRate;if(v2>b2)b2=v2}
        var lv=learnBase+pot*P.POT_W+b2;
        if(lv>b)b=lv;
      }
      return b;
    }
    var baseSP=(p.sp||0)+1,baseRef=baseSP*spRate;
    var best=sellTop(n)+Math.max(0,bestSpend(baseSP)-baseRef);
    for(var conv=1;conv<=n;conv++){
      var v=sellTop(n-conv)+bestSpend(baseSP+conv)-baseRef;
      if(v>best)best=v;
    }
    return best;
  }
  function value(G,i,RL,hide){
    var p=G.players[i];
    var kd=0;if(P.KEEP_DANGER&&G.C.FRONT)R.myLanes(G,i).forEach(function(l){if(l.front.dead>=0||R.frontRel(l,i)>-2)return;var foe=R.opp(l,i),q=G.players[foe],hp=l.front.hp[i],d=laneDmg(G,q,l,null,1,true)+laneDmg(G,q,l,null,2,true);kd+=P.KEEP_DANGER*Math.min(1,0.3+d/Math.max(1,hp))});
    var ad={def:0},av=armyVal(G,i,RL,ad)*P.ARMY_W+ad.def;
    var mk=0;if(p.marker>=0&&G.rdisp[p.marker]){var bb=G.rdisp[p.marker];mk=markerWorth(G,bb.id,RL);if(bb.bid)mk+=extraWorth(G,p,p.marker,bb.bid.extra,RL);if(hide)mk*=0.45}
    var goalCut=(G.C.WIN-(p.winGoal!=null?p.winGoal:G.C.WIN));
    return R.total(p,G)+goalCut*1.05+(hide?Math.min(p.hand.length,8)*P.CARD:handVal(p))+spVal(G,p,RL)+av+frontPos(G,i,RL)+techVal(G,p,RL)+tacticVal(p,RL)+mk-kd-(P.THREAT_W?P.THREAT_W*threatVal(G,i,RL):0);
  }
  /* 標記估值只乘 MARKER_W，並計入需求制得標立即 +1 戰術點 */
  function markerWorth(G,id,RL){var rc=R.RCARDS[id],winSp=G.C.BID_REQ?1:0;return ((rc.m==='three'?3:(rc.n||2))*P.STEP+(rc.sp+winSp)*P.TP_VAL+(rc.pt||0)+rc.cup*G.C.CUP)*P.MARKER_W*Math.min(1,RL/4)}
  /* 後手搶標補償懲罰：OUTBID_COMP_W × (對手獲 2 TP + 多出牌預估賣價)；不再扣舊版餵鍋懲罰 */
  function outbidPen(G,slot){
    var curB=G.rdisp[slot]&&G.rdisp[slot].bid;
    if(!curB)return 0;
    var foeB=G.players[curB.p];
    var nReq=curB.req?curB.req.length:2;
    var exSell=0;
    if(curB.extra&&curB.extra.length&&foeB){
      curB.extra.forEach(function(c){exSell+=R.sellGain(G,foeB,c)});
    }
    var pen=P.OUTBID_COMP_W*(nReq*P.TP_VAL+exSell);
    if(G.rdisp.some(function(b){return b&&!b.bid}))pen+=1.5;
    return pen;
  }
  function leaderInfo(G){
    var best=-1,b1=-1e9,b2=-1e9;
    for(var i=0;i<4;i++){var t=R.crossProg(G.players[i],G);if(t>b1){b2=b1;b1=t;best=i}else if(t>b2){b2=t}}
    return {lead:best,gap:b1-b2,top:b1};
  }
  function weight(G,j,gang){
    var t=R.crossProg(G.players[j],G),w=1;
    for(var x=0;x<P.LEADER_W.length;x++)if(t>=P.LEADER_W[x][0]){w=P.LEADER_W[x][1];break}
    if(gang){
      if(j===gang.lead)w=Math.max(w,P.GANG_W+Math.min(1.5,(gang.gap-P.LEAD_GAP)*0.08));
      else w=Math.min(w,P.TRAIL_W);
    }
    return w;
  }
  function score(G,me){
    if(G.over)return G.winner===me?1e4:-1e4;
    var RL=roundsLeft(G),s=value(G,me,RL);
    var li=leaderInfo(G),gang=P.GANG_UP&&me!==li.lead&&li.gap>=P.LEAD_GAP?li:null;
    for(var j=0;j<4;j++)if(j!==me){
      var w=weight(G,j,gang);
      if(!gang&&R.crossProg(G.players[me],G)>=R.crossProg(G.players[j],G)+15)w=Math.min(w,1);
      s-=w*value(G,j,RL,true)*P.OPP;
    }
    return s;
  }
  /* 調查（1/2/3 階）情境分析與代打：
     狀況 1：對手有克制我方該線軍隊，或對手手牌 >= 2
     狀況 2：對手無戰線防守，且對手手牌 < 2
     狀況 3：對手有我方可克制的軍隊，且我方武力片數來得及克制 */
  function investigateInfo(G,y){
    var p=G.players[y.p],o=y.opts,lv=y.lv||1,myLoss=(lv>=3||hasInv3(p))?2:1;
    var foeHasCounter=false,foeHandGe2=false,sit1=false,sit2=false,sit3=false;
    if(y.lane&&y.lane!=='keep'&&G.lanes&&G.lanes[y.lane]){
      var l=G.lanes[y.lane],foe=R.opp(l,p.i),fq=G.players[foe],fs=l.sides[foe].armies.filter(function(b){return b.n>0});
      foeHasCounter=fs.some(function(b){return R.BEATS[b.el]===y.el});
      foeHandGe2=fq.hand.length>=2;
      sit1=foeHasCounter||foeHandGe2;
      sit2=!fs.length&&fq.hand.length<2;
    }else{
      var olk=R.myLanes(G,p.i).filter(function(l){return !G.C.FRONT||l.front.dead<0});
      sit2=olk.some(function(l){var fo=R.opp(l,p.i);return !l.sides[fo].armies.some(function(b){return b.n>0})&&G.players[fo].hand.length<2});
      foeHasCounter=olk.some(function(l){return l.sides[R.opp(l,p.i)].armies.some(function(b){return b.n>0&&R.BEATS[b.el]===y.el})});
      foeHandGe2=olk.some(function(l){return G.players[R.opp(l,p.i)].hand.length>=2});
      sit1=!sit2&&(foeHasCounter||foeHandGe2);
    }
    var bestMove=-1,bestMoveScore=-1e9;
    if(lv>=2){
      var handCnt={wind:0,earth:0,water:0,fire:0};
      p.hand.forEach(function(c){R.elsOf(c).forEach(function(e){handCnt[e]++})});
      for(var k=0;k<o.length;k++){
        var x=o[k];if(x.act!=='move')continue;
        var ta=findArmy(G,x.owner,x.army,x.lane);if(!ta||ta.n<=0)continue;
        var sc=-1e9;
        if(x.owner!==p.i&&x.lane&&G.lanes&&G.lanes[x.lane]){
          var l2=G.lanes[x.lane];
          if((!G.C.FRONT||l2.front.dead<0)&&(l2.a===p.i||l2.b===p.i)){
            var ml=l2.sides[p.i].armies.filter(function(m){return m.n>0});
            /* 己方該線有軍隊才考慮貼敵軍，避免送對方無人防守免費抽牌 */
            if(ml.length){
              var myCN=maxCounterN(ml,ta.el),newTok=ta.tokens+1;
              if(myCN>0){
                var h0=Math.min(ta.tokens,myCN),h1=Math.min(newTok,myCN);
                var s0=Math.min(ta.n,h0*myLoss),s1=Math.min(ta.n,h1*myLoss),dStrip=s1-s0;
                if(dStrip>0){
                  sit3=true;
                  var q=G.players[x.owner],tp=R.powerOf(G,q,ta,null);
                  /* 3 級計入多扣 1 片（myLoss=2）與連扣兩回合收益（h1>=2），且優先貼至給予後新軍隊數 >= 我方武力片數之目標 */
                  sc=dStrip*tp+(ta.n<=s1?3.0:0)+(h1>=2?2.0*myLoss:0)+(newTok>=myCN?1.5:0);
                  if(p.tech.wind>=R.STAR_AT[4])sc+=G.C.CUP;
                }
              }else if(sit1){
                var needEl=R.BEATEN_BY[ta.el];
                if((handCnt[needEl]||0)>=2&&ta.n>=2)sc=1.2+(handCnt[needEl]>=3?1.5:0);
              }
            }
          }
        }else if(x.owner===p.i&&x.lane&&G.lanes&&G.lanes[x.lane]){
          var l3=G.lanes[x.lane];
          if(!G.C.FRONT||l3.front.dead<0){
            var f3=R.opp(l3,p.i),fs3=l3.sides[f3].armies.filter(function(b){return b.n>0});
            if(!fs3.length&&G.players[f3].hand.length<2&&ta.tokens===0)sc=P.TOKEN_UNDEF;
          }
        }
        if(sc>bestMoveScore){bestMoveScore=sc;bestMove=k}
      }
    }
    return {sit1:sit1,sit2:sit2,sit3:sit3,foeHasCounter:foeHasCounter,foeHandGe2:foeHandGe2,bestMove:bestMove,bestMoveScore:bestMoveScore};
  }
  function investigatePick(G,y){
    var o=y.opts,info=investigateInfo(G,y),lv=y.lv||1;
    var kKeep=0,kNone=0;
    for(var k=0;k<o.length;k++){if(o[k].act==='keep')kKeep=k;else if(o[k].act==='none')kNone=k}
    if(lv===1){
      if(info.sit2)return kKeep;
      if(info.sit1)return kNone;
      return kNone;
    }
    if(info.bestMove>=0&&(info.sit1||info.sit3)&&info.bestMoveScore>(info.sit2?P.TOKEN_UNDEF+0.5:0.5))return info.bestMove;
    if(info.sit2)return kKeep;
    if(info.sit1)return kNone;
    return kNone;
  }
  /* 推演代打：打通搶高分鍋與安全出兵視野 */
  function fastBot(G,y){
    if(!P.FAST_BOT)return cheap(G,y);
    var o=y.opts,p=G.players[y.p];
    if(y.kind==='investigate')return investigatePick(G,y);
    if(y.kind==='action'){
      var best=0,bs=-1e9,RLf=roundsLeft(G),myInv3f=hasInv3(p),myLossF=myInv3f?2:1;
      var hasKeepSkill=p.tech.fire>=R.STAR_AT[4];
      for(var k=0;k<o.length;k++){
        var x=o[k],s=0;
        if(x.type==='war'){
          s=6+R.CONFIG.ARMY[x.el].p;
          if(x.lane==='keep'){
            var ks=G.C.KEEP_STRIKES||1,enK=R.CONFIG.ARMY[x.el].n,backHit=false;
            if(G.C.COUNTER_BACK){
              var olk=R.myLanes(G,p.i).filter(function(l){return !G.C.FRONT||l.front.dead<0});
              var safeK=olk.some(function(l){return !l.sides[R.opp(l,p.i)].armies.some(function(b){return b.n>0})});
              var backL=null;
              olk.forEach(function(l){if(!backL&&l.sides[R.opp(l,p.i)].armies.some(function(b){return b.n>0&&R.BEATS[b.el]===x.el}))backL=l});
              if(backL&&!safeK){var kLossF=hasInv3(G.players[R.opp(backL,p.i)])?2:1;enK=Math.max(0,enK-kLossF);backHit=true}
            }
            if(enK<=0){s=-8;}
            else{
              var pvK=R.powerOf(G,p,{el:x.el,p:R.CONFIG.ARMY[x.el].p,n:enK},null)+(G.C.KEEP_BONUS||0);
              s=8+pvK*Math.min(enK,RLf*ks)*0.85+2.5-(backHit?1.5:0);
            }
          }else if(G.lanes&&G.lanes[x.lane]){
            var l=G.lanes[x.lane],foe=R.opp(l,p.i),fs=l.sides[foe].armies.filter(function(b){return b.n>0});
            if(G.C.FRONT&&l.front.dead<0&&R.frontRel(l,p.i)<=-2&&laneDmg(G,G.players[foe],l,null,1,true)-1>=l.front.hp[p.i]){
              s=-5; /* 擋不住的主堡不亂送牌 */
            }else{
              if(!fs.length)s+=2.5;
              else{
                var foeLossF=hasInv3(G.players[foe])?2:1;
                if(G.C.COUNTER_BACK&&fs.some(function(b){return b.tokens>0&&R.BEATS[x.el]===b.el}))s+=(fs.some(function(b){return b.tokens>0&&b.n<=myLossF&&R.BEATS[x.el]===b.el})?5:3)+(myInv3f?2:0);
                if(G.C.COUNTER_BACK&&fs.some(function(b){return R.BEATS[b.el]===x.el}))s-=R.CONFIG.ARMY[x.el].n<=foeLossF?18:4*foeLossF;
              }
              if(G.C.COUNTER_BACK&&(!G.C.FRONT||l.front.dead<0)&&!l.sides[p.i].armies.some(function(a){return a.n>0&&a.el===x.el})){
                var vic=R.BEATS[x.el],an=R.CONFIG.ARMY[x.el].n,vn=R.CONFIG.ARMY[vic].n,ft=G.players[foe].tech[vic]||0;
                var zMul=(ft>=R.STAR_AT[4]?1.5:(ft>=R.STAR_AT[2]?1.25:1.0))*(hasKeepSkill?0.7:1.0);
                s+=Math.min(an,5)*(vn===1?0.9:(vn===2?0.35:0.2))*zMul;
              }
              if(G.C.FRONT){var r=R.frontRel(l,p.i);if(r>=1)s+=2.5;else if(r<=-2)s+=4}
            }
          }
        }else if(x.type==='research')s=5+(p.tech[x.el]%2?1:0);
        if(s>bs){bs=s;best=k}
      }
      return best;
    }
    if(y.kind==='tacBorrow'){
      if(p.tactics.length>=2||(p.tactics.length===1&&p.tactics[0].lv>=2))return 0;
      var best=0,bs=p.tactics.length?2:0;
      for(var k=1;k<o.length;k++){
        var x=o[k];
        if(x.src==='pub'){
          if(y.lane==='keep'&&(x.id==='raid'||x.id==='ambush'||x.id==='guerrilla'))continue;
          var s=(x.id==='raid'||x.id==='plunder'||x.id==='muster'||x.id==='ambush'?2.5:1.5)-1-P.POT_GIFT*0.3;
          if(s>bs){bs=s;best=k}
        }
      }
      return best;
    }
    if(y.kind==='raidLane'){
      var best=0,bh=1e9;
      for(var k=0;k<o.length;k++){if(o[k].hp!=null&&o[k].hp<bh){bh=o[k].hp;best=k}}
      return best;
    }
    if(y.kind==='keepTokenLane'){
      for(var k=0;k<o.length;k++)if(o[k].kind==='undefended')return k;
      return 0;
    }
    if(y.kind==='floodPick'||y.kind==='keepPick'||y.kind==='undefended'||y.kind==='earth4Pick'||y.kind==='musterPick'||y.kind==='trackPick'){
      var best=0,bs=-1e9;
      for(var k=0;k<o.length;k++){
        var hv=o[k].card!=null?handVal({hand:p.hand.concat([o[k].card])}):0;
        if(hv>bs){bs=hv;best=k}
      }
      return best;
    }
    if(y.kind==='rextraSell'){
      var RL=roundsLeft(G),d=RL*P.DEPLOY_RATE*P.FUTURE_DISCOUNT;
      var tkS=(y.slot!=null)?(y.slot<2?0:1):-1;
      var tidS=tkS>=0&&G.publicTactics&&G.publicTactics[tkS];
      var isRS=R.isRelic(tidS);
      var potS=(!isRS&&tkS>=0&&G.tacPot)?(G.tacPot[tkS]||0):0;
      var canLearnS=!!(!isRS&&tidS&&p.tactics.length<G.C.TACTIC_HOLD&&!p.tactics.some(function(t){return t.id===tidS}));
      var upNeed=0;p.tactics.forEach(function(t){upNeed+=Math.max(0,3-t.lv)});
      var wantSP=(canLearnS?2:(isRS?1:0))+upNeed;
      var upValNow=P.TACTIC_LV*d*P.EXTRA_TAC_W*P.TAC_UP_W;
      var learnNetNow=(P.TACTIC_BASE+P.TACTIC_LV)*d*P.EXTRA_TAC_W+potS*P.POT_W;
      var tpBase=P.TP_VAL*Math.min(1,RL/4);
      var margTP;
      if(isRS&&p.sp>=1)margTP=tpBase*0.35;   /* 有聖物且已有 >=1 戰術點：優先賣成現金付聖物 */
      else if(canLearnS&&p.sp<2)margTP=Math.max(tpBase,learnNetNow*0.55);
      else if(p.sp<wantSP)margTP=Math.max(tpBase,upValNow);
      else margTP=(RL<=2||wantSP===0)?tpBase*0.25:tpBase*0.65;
      /* 依賣價由高到低挑出賣價高於 TP 邊際價值者賣出，其餘全部轉為戰術點 */
      var best=0,bg=margTP;
      for(var k=1;k<o.length;k++){
        if(o[k].gain>bg){bg=o[k].gain;best=k}
      }
      return best;
    }
    if(y.kind==='relicPay'){
      var bestR=0,bsR=-1e9;
      for(var kr=0;kr<o.length;kr++){
        var xr=o[kr];if(xr.cancel)continue;
        var restH=p.hand.filter(function(c){return (xr.cards||[]).indexOf(c)<0});
        var scR=handVal({hand:restH})-xr.pay*1.05;
        if(scR>bsR){bsR=scR;bestR=kr}
      }
      return bestR;
    }
    if(y.kind==='rextra'){
      var RL2=roundsLeft(G),d2=RL2*P.DEPLOY_RATE*P.FUTURE_DISCOUNT;
      var keepUnit=P.TP_VAL*Math.min(1,RL2/5)*0.85;
      var upVal2=P.TACTIC_LV*d2*P.EXTRA_TAC_W*P.TAC_UP_W;
      var learnBase2=(P.TACTIC_BASE+P.TACTIC_LV)*d2*P.EXTRA_TAC_W;
      var best=0,bs=0;
      for(var k=1;k<o.length;k++){
        var x=o[k],pot=(x.k!=null&&G.tacPot)?(G.tacPot[x.k]||0):0;
        var cost=x.cost||(x.type==='learn'?2:1),s=-1e9;
        if(x.type==='relic'){
          s=relicEstNet(G,p,x.k)-cost*keepUnit;
        }else if(x.type==='learn'){
          var tierL=1+((TAC_TIER[x.id]||1)-1)*0.5;
          s=learnBase2*tierL+pot*P.POT_W-cost*keepUnit;
        }else if(x.type==='up'){
          s=upVal2-cost*keepUnit;
        }else if(x.type==='swap'){
          var diffTier=(TAC_TIER[x.id]||1)-(TAC_TIER[x.mine]||1);
          s=diffTier>0.18?(diffTier*d2*P.TACTIC_LV*(x.lv||1)*0.6-cost*keepUnit):-99;
        }
        if(s>bs){bs=s;best=k}
      }
      return best;
    }
    if(y.kind==='plunderMode'){
      var q=G.players[o[0].q];
      return (q&&R.crossProg(q,G)>=G.C.WIN-15&&q.score>=4)?0:1;
    }
    if(y.kind==='bid'&&G.C.BID_REQ){
      var best=0,bs=0,RL=roundsLeft(G),capEmpty=(P.EMPTY_BID_CAP===1&&G.round===1)||P.EMPTY_BID_CAP===2;
      for(var k=1;k<o.length;k++){
        var x=o[k],tk=x.slot<2?0:1,tid=G.publicTactics&&G.publicTactics[tk],isRB=R.isRelic(tid),pot=(!isRB&&G.tacPot&&G.tacPot[tk])||0;
        if(x.ext>2)continue;
        if(capEmpty&&x.vs<0&&x.n>2)continue;
        var v=markerWorth(G,x.id,RL)+extraWorth(G,p,x.slot,x.extra,RL)+tpSpendBonus(G,p,x.slot,RL)-x.n*P.CARD*1.3-(x.pts||0);
        var hasTid=!isRB&&tid&&p.tactics.some(function(t){return t.id===tid});
        if(x.vs<0&&!isRB&&tid&&!hasTid&&pot>=2&&((p.sp||0)+1+x.ext)>=2&&p.tactics.length<G.C.TACTIC_HOLD)v+=2;
        if(x.vs>=0)v-=outbidPen(G,x.slot);
        if(v>bs){bs=v;best=k}
      }
      return best;
    }
    return cheap(G,y);
  }
  function finishTurn(st,me){
    var G=st.G,it=st.it,res=st.res,steps=0,startTurn=G.turn;
    while(!res.done&&!G.over&&steps++<400){
      var y=res.value;
      if(y.t==='ask'){if(G.turn!==startTurn)break;res=it.next(fastBot(G,y))}
      else{if(y.ev==='turn'&&y.p!==startTurn)break;res=it.next()}
    }
    return G;
  }
  function candidates(G,y){
    var o=y.opts,idx=o.map(function(_,k){return k});
    if(y.kind==='tactic'&&P.BAN_TACTIC)idx=idx.filter(function(k){var x=o[k];return !(x.id&&P.BAN_TACTIC[x.id]&&x.type!=='up')});
    if(y.kind==='action'){
      var p=G.players[y.p],bestRes={};
      idx=idx.filter(function(k){var x=o[k];if(x.type!=='research')return true;
        var rest=p.hand.filter(function(c){return x.cards.indexOf(c)<0});
        var hv=handVal({hand:rest});if(!bestRes[x.el]||hv>bestRes[x.el].v)bestRes[x.el]={k:k,v:hv};return false});
      if(!P.NO_RESEARCH)for(var el in bestRes)if(!P.ONLY_TRACK||el===P.ONLY_TRACK)idx.push(bestRes[el].k);
    }
    if(y.kind==='relicPay'){idx=idx.filter(function(k){return !o[k].cancel});if(!idx.length)idx=[0]}
    if(y.kind==='bid'){var keep=[0],bestBy={},pb=G.players[y.p];
      var canUp=pb.tactics.some(function(t){return t.lv<3});
      idx.forEach(function(k){var x=o[k];if(x.type!=='bid')return;
        if(G.C.BID_REQ){
          var tk=x.slot<2?0:1,tid=G.publicTactics&&G.publicTactics[tk],isRC=R.isRelic(tid);
          var canLearn=!!(!isRC&&tid&&pb.tactics.length<G.C.TACTIC_HOLD&&!pb.tactics.some(function(t){return t.id===tid}));
          var cap=Math.max((canLearn||canUp||isRC)?2:1,(x.vs>=0?x.vs+1:0)+1);
          if(x.ext>cap)return;
        }
        else if(x.n>x.vs+2)return;
        var key=x.slot+'|'+x.n;if(!bestBy[key]||x.val>o[bestBy[key]].val)bestBy[key]=k});
      for(var kk in bestBy)keep.push(bestBy[kk]);idx=keep}
    return idx.slice(0,P.MAX_CAND*3);
  }
  function laneDmg(G,p,l,cupId,turn,checkTok){var i=p.i,foe=R.opp(l,i),s=0,any=false;
    var fs=checkTok?l.sides[foe].armies.filter(function(b){return b.n>0}):null;
    var foeLoss=checkTok&&hasInv3(G.players[foe])?2:1;
    l.sides[i].armies.forEach(function(a){
      var en=a.n;
      if(checkTok&&G.C.COUNTER_BACK&&a.tokens>0){
        var cMax=maxCounterN(fs,a.el);
        if(cMax>0)en=Math.max(0,en-Math.min(a.tokens,cMax,turn)*foeLoss);
      }
      if(en>=turn){s+=R.powerOf(G,p,a,cupId);any=true}
    });if(!any)return 0;
    var def=R.defenseOf(G,l,foe);if(p.tech.fire>=R.STAR_AT[2])def=Math.max(0,def-(G.C.WIND2_IGNORE||0));return Math.max(0,s-def)}
  /* 雷印：規則是該軍本擊武力×2（先加技能再加倍），不額外耗片；基礎風+6／地+4／水+3／火+2，未用雷印本身值 CUP 分（現行 2 分）。
     主堡軍隊（!o.lane）：只要本擊武力 pv >= CUP + 2（淨賺 ≥2 分，如風 6→+4 淨分、地 4→+2 淨分）就用，優先武力最高者。
     戰線軍隊：已能打爆就不用。
     風（6武力/1回合，或含燎原 pv≥6）：本回合能爆，或本回合加倍也爆不了但能讓下回合爆得成，血量越高越優先。
     地（4武力/2回合，或含燎原 pv≥4）：只在本回合因加倍而打爆（d0<hp≤d1），不做兩回合鋪墊。
     水／火（pv≤3）：只在差一點打不爆且溢出≤1，且只在該軍最後 1 片時用，否則留著。 */
  function cupPick(G,y){var p=G.players[y.p],best=0,bw=1e9;
    y.opts.forEach(function(o,k){if(o.none)return;
      if(!o.lane){
        var ka=null;p.keep.forEach(function(x){if(x.id===o.army)ka=x});if(!ka)return;
        var kv=R.powerOf(G,p,ka,null);
        if(kv>=G.C.CUP+2){var kw=-kv;if(kw<bw){bw=kw;best=k}}
        return;
      }
      var l=G.lanes[o.lane];if(!l||!l.front||l.front.dead>=0)return;
      var a=null;l.sides[p.i].armies.forEach(function(x){if(x.id===o.army)a=x});if(!a)return;
      var hp=l.front.hp[R.opp(l,p.i)],d0=laneDmg(G,p,l,null,1),d1=laneDmg(G,p,l,o.army,1),d2=laneDmg(G,p,l,null,2),ok=false;
      if(d0>=hp)return;
      var pv=R.powerOf(G,p,a,null),isBurst=(o.el==='wind'||pv>=6);
      if(isBurst)ok=d1>=hp||(d0+d2<hp&&d1+d2>=hp);
      else if(o.el==='earth'||pv>=4)ok=d1>=hp;
      else ok=d1>=hp&&(d1-hp)<=1&&a.n<=1;
      if(!ok)return;var w=(d1>=hp?d1-hp:d1+d2-hp);if(isBurst)w-=3+(hp>=15?3:hp>=10?1:0);if(w<bw){bw=w;best=k}});
    return best}
  function lendPick(G,y){var me=y.p,b=y.from,tot=G.players.map(function(q){return R.crossProg(q,G)}),
    rank=tot.filter(function(v){return v>tot[b]}).length+1,lead=tot.indexOf(Math.max.apply(null,tot));
    var ok=rank>=3||(y.foe>=0&&y.foe===lead&&lead!==b);
    if(!ok&&(me+2)%4!==b){if(y.foe!==me)ok=true;else{var sh=R.myLanes(G,me).filter(function(l){return R.opp(l,me)===b})[0];if(sh&&sh.front&&R.frontRel(sh,me)>0)ok=true}}
    return ok?0:1}
  function agent(G,y){
    if(y.opts.length===1)return 0;
    if(y.kind==='cup'&&P.CUP_SMART&&G.C.FRONT)return cupPick(G,y);
    if(y.kind==='lendOK')return lendPick(G,y);
    if(P.MUST_RESEARCH&&y.kind==='action'&&P.ONLY_TRACK){var c0=candidates(G,y).filter(function(k){var x=y.opts[k];return x.type==='research'&&x.el===P.ONLY_TRACK});if(c0.length)return c0[0]}
    var me=y.p,cand=candidates(G,y),best=cand[0],bs=-1e18;
    if(y.kind==='tacBorrow'){var tt=G.players.map(function(q){return R.crossProg(q,G)}),mt=tt[me],ld=Math.max.apply(null,tt);
      cand=cand.filter(function(k){var x=y.opts[k];return x.src!=='opp'||(tt[x.q]<mt&&tt[x.q]<ld)});if(!cand.length)cand=[0];best=cand[0]}
    if(y.kind==='bid'&&!G.C.OPEN_BID){
      var G0=finishTurn(R.replay(G,[0]),me),s0=score(G0,me),RL0=roundsLeft(G0),pm=G.players[me];
      for(var q2=0;q2<cand.length;q2++){var k2=cand[q2],o2=y.opts[k2],sc;
        if(o2.type!=='bid'||!o2.vs){var st2=R.replay(G,[o2.cards?{k:k2,cards:o2.cards.slice()}:k2]);sc=score(finishTurn(st2,me),me)}
        else{var slot=G.rdisp[o2.slot],est=o2.vs*P.BID_EST,pw=Math.max(.05,Math.min(.95,.5+(o2.val-est)*P.BID_SLOPE));
          var rest=pm.hand.filter(function(c){return o2.cards.indexOf(c)<0});
          var gain=markerWorth(G,slot.id,RL0)-(handVal(pm)-handVal({hand:rest}))+weight(G,slot.bid.p,null)*markerWorth(G,slot.id,RL0)*P.OPP;
          sc=s0+pw*gain}
        sc+=(rnd()-.5)*2*P.NOISE;if(sc>bs){bs=sc;best=k2}}
      return best;
    }
    if(y.kind==='bid'&&G.C.BID_REQ&&((P.EMPTY_BID_CAP===1&&G.round===1)||P.EMPTY_BID_CAP===2)){
      var filt=cand.filter(function(k){var x=y.opts[k];return !(x&&x.type==='bid'&&x.vs<0&&x.n>2)});
      if(filt.length){cand=filt;best=cand[0]}
    }
    var invInfo=y.kind==='investigate'?investigateInfo(G,y):null;
    var invArmy=invInfo?findArmy(G,me,y.army,y.lane==='keep'?null:y.lane):null;
    var RL0=roundsLeft(G),scores=[];
    for(var q=0;q<cand.length;q++){var k=cand[q];
      var opt=y.opts[k],extra=[opt&&opt.cards?{k:k,cards:opt.cards.slice()}:k];
      var st=R.replay(G,extra);var G2=finishTurn(st,me);
      var s=score(G2,me)+(rnd()-.5)*2*P.NOISE;
      if(invInfo&&opt){
        /* 狀況 1（對手手牌 >= 2 具反制風險）：score(G2) 看不到對手尚未出兵的手牌威脅，於此補強保留新軍隊之風險扣分 */
        if(opt.act==='keep'&&invInfo.sit1&&!invInfo.foeHasCounter&&invInfo.foeHandGe2){
          s-=(invArmy&&invArmy.n<=1)?3.5:1.5;
        }
        /* 狀況 3 / 2-3 級轉移加權：鼓勵貼至給予後新軍隊數 >= 我方武力片數且能實際克制／連扣兩回合之目標 */
        if(opt.act==='move'&&k===invInfo.bestMove&&invInfo.bestMoveScore>0){
          s+=Math.min(4.0,invInfo.bestMoveScore*0.25);
        }
      }
      if(opt&&opt.src==='pub')s-=P.POT_GIFT;
      if(opt&&opt.act==='take'&&opt.pay){
        var pm2=G.players[me],ret=(pm2.spent||[]).reduce(function(a,x){return a+x.cards.length},0);
        if(P.PAY_HI)s-=P.PAY_HI*Math.max(0,opt.pay-2*(opt.n-1))*(ret?1.5:1);
        if(P.PAY4_PEN&&opt.pay>=4)s-=P.PAY4_PEN*(opt.pay-3)*(ret?1.3:1);
      }
      if(opt&&opt.type==='bid'){
        var btk=opt.slot<2?0:1,btid=G.publicTactics&&G.publicTactics[btk],bIsR=R.isRelic(btid),bpot=(!bIsR&&G.tacPot&&G.tacPot[btk])||0;
        var pmB=G.players[me],meCanPot=G.C.BID_REQ&&opt.vs<0&&!bIsR&&((pmB.sp||0)+1+(opt.ext||0))>=2&&btid&&bpot>=2&&pmB.tactics.length<G.C.TACTIC_HOLD&&!pmB.tactics.some(function(t){return t.id===btid});
        if(P.BID_RISK){
          var effN=meCanPot?Math.max(1,opt.n-opt.ext):opt.n;
          s-=P.BID_RISK*effN+(opt.pts||0)*P.BID_RISK;
        }
        /* 手握 >=2 戰術點主動競標清倉加成；後手搶標改扣 OUTBID_COMP_W 補償懲罰 */
        if(G.C.BID_REQ){
          s+=tpSpendBonus(G,pmB,opt.slot,RL0);
          if(opt.vs>=0)s-=outbidPen(G,opt.slot);
        }
      }
      if(P.DEF_KEEP&&opt&&opt.type==='bid'&&opt.cards&&threatened(G,me)){var pmh=G.players[me];if(canWarHand(pmh.hand)&&!canWarHand(pmh.hand.filter(function(c){return opt.cards.indexOf(c)<0})))s-=P.DEF_KEEP}
      scores.push({k:k,s:s});
      if(s>bs){bs=s;best=k}
    }
    if(P.TIE_NOISE>0&&scores.length>1){
      var near=scores.filter(function(x){return x.s>=bs-P.TIE_NOISE});
      if(near.length>1)return near[Math.floor(rnd()*near.length)].k;
    }
    return best;
  }
  agent.score=score;agent.value=value;agent.params=P;
  return agent;
}
var API={make:make,DEF:DEF,CHAMP:CHAMP,PERSONAS:PERSONAS};
if(typeof module!=='undefined'&&module.exports)module.exports=API;else root.AI=API;
})(this);
