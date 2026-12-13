
/* =========================================================
   元素爭霸 正式 AI（V4 交叉金幣版 + 三梯次外交卡 + 聖物強化版）
   - 感知升級：
     1. 外交卡逐軌估值（不浪費溢格，精算 2★/3★/5★ 技能與首達獎勵）
     2. 三梯次時代資源曲線感知（Ⅰ火→Ⅱ水→Ⅲ地）與聖物可賣牌預留
     3. 現金稀缺緩衝（破塔不給現金分，低現金保留流動性；快交叉勝利自動收斂）
     4. 聖物卡精確淨收益（用實際手牌機會成本）與 1 SP 搶聖物競標感知
     5. fastBot 補上 rpick 智慧分配、candidates 過濾溢格無效分配
   - 連續策略基因開放給 evolve_v4.js 多核心聯賽演化最佳化
   ========================================================= */
(function(root){
var R=(typeof require!=='undefined')?require('./rules.js'):root.Rules;

var DEF={
  CARD:1.2, SP:2.5, SET_BONUS:2.2, PAIR_BONUS:0.4, ARMY_W:1.0, PUSH:4.0,
  DMG_PARTIAL:1.0,
  FUTURE_DISCOUNT:0.85,
  KEEP_DISCOUNT:0.9,
  TOKEN_UNDEF:2.5, ZONE_BASE:0.45,
  SKILL:{wind:{2:5,4:5,6:12},earth:{2:3,4:14,6:14},water:{2:6,4:6,6:10},fire:{2:2,4:14,6:20}},
  TECH_W:1.2, PROGRESS:0.4,
  TACTIC_BASE:1.0, TACTIC_LV:1.5, DEPLOY_RATE:0.55,
  LEADER_W:[[50,2.5],[40,1.5],[0,1]],
  GANG_UP:1, LEAD_GAP:15, GANG_W:2.0, TRAIL_W:0.7,
  INNER_BONUS:5.0,
  FAST_BOT:1,
  EXTRA_TAC:1, EXTRA_TAC_W:0.5, POT_MIN:4, POT_W:0.8,
  TP_VAL:2.0, TP_SPEND_W:0.8, OUTBID_COMP_W:0.65, TAC_UP_W:1.5,
  EMPTY_BID_CAP:0, TIE_NOISE:0,
  POT_GIFT:1.5, PAY_HI:1.5, PAY4_PEN:1.0,
  CUP_SMART:1, KEEP_DANGER:15.0,
  NOISE:0.3, OPP:1.0, BID_RISK:0.5,
  MAX_CAND:14,
  DEF_W:1.0, THREAT_W:1.0, DEF_KEEP:10,
  STEP:3.0, MARKER_W:1.0, BID_BACK:0.5, BID_EST:1.25, BID_SLOPE:0.35,
  /* V4 專屬基因：降聲望相對權重／現金緩衝權重／聖物價值倍率／時代曲線囤牌權重 */
  GOAL_W:1.05, CASH_W:0.35, CASH_FLOOR:6, RELIC_W:1.15, ERA_W:0.35
};

/* V4 交叉金幣版 20 代演化冠軍基因（200 局獨立驗收勝率 43.0% vs 舊版 V4 AI）與 3 組差異化性格 */
var CHAMP={CARD:1.55,SET_BONUS:1.05,ARMY_W:0.74,PUSH:4.17,INNER_BONUS:10.39,TECH_W:1.11,MARKER_W:1.72,EXTRA_TAC_W:0.59,POT_MIN:7,POT_W:1.52,PAY_HI:0.94,PAY4_PEN:2.48,BID_RISK:0.85,GANG_W:3.73,LEAD_GAP:20,TP_VAL:1.55,TP_SPEND_W:0.35,OUTBID_COMP_W:0.17,TAC_UP_W:0.59,GOAL_W:1.15,CASH_W:0.45,RELIC_W:1.97,ERA_W:0.56,EMPTY_BID_CAP:0,TIE_NOISE:0.7};
/* 2026-12-09 v5_train 新規則演化 12 代冠軍（800 局獨立驗收 32.3%，舊冠軍 27.0%）；12/11 起改用 V6，保留作對照 */
var V5={CARD:1.97,SET_BONUS:0.53,ARMY_W:1.36,PUSH:3.24,INNER_BONUS:13.72,TECH_W:1.25,MARKER_W:2.18,EXTRA_TAC_W:2.18,POT_MIN:8,POT_W:0.44,PAY_HI:1.21,PAY4_PEN:1.97,BID_RISK:0.58,GANG_W:1.89,LEAD_GAP:6,TP_VAL:1.36,TP_SPEND_W:1.18,OUTBID_COMP_W:0.09,TAC_UP_W:0.42,GOAL_W:0.82,CASH_W:0.67,RELIC_W:1.55,ERA_W:0.32,EMPTY_BID_CAP:1,TIE_NOISE:0.64};
/* 2026-12-11 正式規則（原測試模式1＋2）演化第 10 代冠軍（best_genome_v6.json；同種子 1000 局對打遊戲內 AI 28.7%，V5 為 24.7%）；座位 1~3 的 AI 皆用此參數 */
var V6={CARD:2.07,SET_BONUS:0.39,ARMY_W:1.36,PUSH:1.83,INNER_BONUS:19.92,TECH_W:0.84,MARKER_W:1.68,EXTRA_TAC_W:2.29,POT_MIN:8,POT_W:0.51,PAY_HI:0.6,PAY4_PEN:1.98,BID_RISK:0.84,GANG_W:1.31,LEAD_GAP:8,TP_VAL:1.36,TP_SPEND_W:0.72,OUTBID_COMP_W:0.11,TAC_UP_W:0.42,GOAL_W:0.64,CASH_W:0.67,RELIC_W:1.55,ERA_W:0.52,EMPTY_BID_CAP:1,TIE_NOISE:0.79};
var PERSONAS=[CHAMP,V6,V6,V6];

function make(params){
  var P=Object.assign({},DEF,CHAMP,params||{}), rnd=R.rng((P.seed||1)*7919+13);
  var cheap=((typeof require!=='undefined')?require('./bots.js'):root.Bots).greedyBot;

  function roundsLeft(G){
    var best=0;G.players.forEach(function(p){best=Math.max(best,R.crossProg(p,G))});
    var r=(G.C.WIN-best)/4.5;return Math.max(1,Math.min(14,r));
  }

  /* 時代需求權重：依戰略台 4 張卡的所需資源與下一梯次趨勢估算各屬性稀缺度 */
  function eraDemand(G){
    var d={wind:0,earth:0,water:0,fire:0};
    if(!G||!G.C.BID_REQ)return d;
    if(G.rdisp){
      G.rdisp.forEach(function(s){
        if(!s||!R.RCARDS[s.id]||!R.RCARDS[s.id].req)return;
        R.RCARDS[s.id].req.forEach(function(e){if(e!=='any')d[e]+=1});
      });
    }
    if(G.rdeck&&G.rdeck.length&&G.C.RSTAGE2){
      var nxt=G.rdeck[G.rdeck.length-1];
      if(nxt<=G.C.RSTAGE1)d.fire+=1.2;
      else if(nxt<=G.C.RSTAGE2)d.water+=1.2;
      else d.earth+=1.0;
    }
    return d;
  }

  function handVal(p,G){
    var cnt={wind:0,earth:0,water:0,fire:0};
    p.hand.forEach(function(c){R.elsOf(c).forEach(function(e){cnt[e]++})});
    var n=Math.min(p.hand.length,8),v=n*P.CARD;
    R.ELS.forEach(function(el){var c=cnt[el];if(c>=3)v+=P.SET_BONUS;else if(c===2)v+=P.PAIR_BONUS});
    if(G&&P.ERA_W){
      var dem=eraDemand(G),eb=0;
      p.hand.forEach(function(c){
        var bestD=0;R.elsOf(c).forEach(function(e){if(dem[e]>bestD)bestD=dem[e]});
        eb+=Math.min(bestD,3)*0.12;
      });
      v+=Math.min(eb,2.5)*P.ERA_W;
    }
    if(G&&p.tech&&G.publicTactics&&P.RELIC_W){
      var hasRel=G.publicTactics.some(R.isRelic);
      if(hasRel){
        var rBonus=0;
        G.publicTactics.forEach(function(tid,tk){
          if(!R.isRelic(tid))return;
          var rd=R.RELICS[tid],disc=(G.relicDisc&&G.relicDisc[tk])||0,need=Math.max(0,rd.scoreCost-disc);
          if(need<=0)return;
          var matched=0;
          p.hand.forEach(function(c){
            if(matched<2&&(R.relicCardMatches(G,p,c,rd.sell[0])||R.relicCardMatches(G,p,c,rd.sell[1]))){
              var sg=R.sellGain(G,p,c);
              if(sg>=3){rBonus+=Math.min(sg,need)*0.08;matched++}
            }
          });
        });
        v+=Math.min(rBonus,1.6)*P.RELIC_W;
      }
    }
    return v;
  }

  function towerConv(t,D,C){
    var v=0;for(var k in C.TOWER){var hp=t[k];if(hp<=0)continue;
      if(D>=hp){v+=C.TOWER[k].rw;D-=hp}else return v+C.TOWER[k].rw*D/hp*P.DMG_PARTIAL}
    return v;
  }
  function backRw(G,l,i,rel,RL){
    var C=G.C,F=l.front,foe=R.opp(l,i),ro=-rel,v=P.PUSH,hz=Math.min(RL||6,4)*0.7,nx=ro+1;
    var gw=C.V4_CROSS?P.GOAL_W:1;
    if(nx<=3&&!F.first[foe+':'+nx])v+=(C.FRONT_RW[nx-1]||0)*gw;
    if(C.FRONT_INCOME)v+=hz;
    v+=((C.FRONT_SELL[Math.min(ro,3)]||0)-(C.FRONT_SELL[Math.min(ro-1,3)]||0))*hz*0.5;
    if(rel+1===0&&!F.first[i+':1'])v+=(C.FRONT_RW[0]||0)*gw;
    return v;
  }
  function frontConv(G,l,i,D,RL,out){
    var F=l.front,foe=R.opp(l,i),v=0;if(F.dead===i)return D*P.DMG_PARTIAL;if(F.dead>=0)return 0;
    var rel=R.frontRel(l,i),hp=F.hp[foe],ib=P.INNER_BONUS*Math.min(1,(RL||6)/6),gw=G.C.V4_CROSS?P.GOAL_W:1;
    function add(x,back){if(back){x*=P.DEF_W;if(out)out.def+=x;else v+=x}else v+=x}
    for(var g=0;g<4&&D>0;g++){
      var back=rel<0,stepRw=back?backRw(G,l,i,rel,RL):(G.C.FRONT_RW[Math.min(rel,2)]||0)*gw+P.PUSH+(rel===1?ib:0);
      if(D<hp){add(stepRw*D/hp*P.DMG_PARTIAL,back);return v}
      D-=hp;var nr=rel+1;
      if(back)add(stepRw,true);
      else{if(nr>0&&!F.first[i+':'+nr])v+=G.C.FRONT_RW[nr-1]*gw;v+=P.PUSH+(nr===2?ib:0)}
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
  function hasInv3(p){return p.tactics.some(function(t){return t.id==='investigate'&&t.lv>=3&&!t.hidden})}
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

  function singleTrackVal(G,el,h,RL){
    var v=0,k=Math.min(1,RL/8),s2=R.STAR_AT[2],s4=R.STAR_AT[4],s6=R.STAR_AT[6];
    [2,4,6].forEach(function(s){if(h>=R.STAR_AT[s])v+=P.SKILL[el][s]*k});
    var next=h<s2?2:h<s4?4:h<s6?6:0;
    if(next){
      var prev=next===2?0:(next===4?s2:s4);
      var span=Math.max(1,R.STAR_AT[next]-prev);
      var prog=Math.max(0,(h-prev)/span);
      var nv=P.SKILL[el][next]*k+(next===6?G.C.END_BONUS+(G.first6[el]?0:R.trackPrice(G,el)):0);
      v+=nv*P.PROGRESS*prog;
    }
    return v*P.TECH_W;
  }
  function techVal(G,p,RL){
    var v=0;
    R.ELS.forEach(function(el){v+=singleTrackVal(G,el,p.tech[el],RL)});
    return v;
  }
  /* 計算單軌前進 steps 格的實際收益（含跨過 5★ 終局分與首達加分；溢格＝0） */
  function stepGain(G,p,el,steps,RL){
    var h0=p.tech[el],end=G.C.TRACK_END;
    if(h0>=end||steps<=0)return 0;
    var h1=Math.min(end,h0+steps);
    var dv=singleTrackVal(G,el,h1,RL)-singleTrackVal(G,el,h0,RL);
    if(h0<end&&h1>=end){
      dv+=G.C.END_BONUS;
      if(!G.first6[el])dv+=R.trackPrice(G,el);
    }
    return Math.max(dv,(h1-h0)*P.STEP*0.55);
  }

  var TAC_TIER={investigate:1.25,raid:1.15,ambush:1.1,muster:1.05,fort:1.0,guerrilla:0.9,hold:0.85,plunder:0.8};
  function tacticVal(p,RL,hide){var d=RL*P.DEPLOY_RATE*P.FUTURE_DISCOUNT,v=0;p.tactics.forEach(function(t){
    var tier=(hide&&t.hidden)?1:(1+((TAC_TIER[t.id]||1)-1)*0.5);
    v+=(P.TACTIC_BASE+P.TACTIC_LV+P.TACTIC_LV*Math.max(0,t.lv-1)*P.TAC_UP_W)*d*tier;
  });return v}

  function spVal(G,p,RL){
    if(!p.sp)return 0;
    var need=0;
    if(p.tactics.length<G.C.TACTIC_HOLD)need+=(G.C.TACTIC_HOLD-p.tactics.length)*2;
    p.tactics.forEach(function(t){need+=Math.max(0,3-t.lv)});
    /* V4：場上或牌庫仍有聖物卡時，每個可用戰略點都有 1 SP 換聖物的出路 */
    if(G.C.V4_CROSS){
      var relOn=(G.publicTactics||[]).filter(R.isRelic).length;
      var relDeck=(G.tacticDeck||[]).filter(R.isRelic).length;
      if(relOn>0)need+=Math.min(2,relOn);
      else if(relDeck>0&&(!G.tacticDeck||G.tacticDeck.length<=relDeck+2))need+=1;
    }
    var k=Math.min(1,RL/4),tpU=P.TP_VAL;
    var eff=Math.min(p.sp,Math.max(1,need+1));
    var extra=Math.max(0,Math.min(p.sp,8)-eff);
    return (eff*tpU+extra*tpU*0.25)*k;
  }

  /* V4：估算場上某槽聖物卡的精確淨收益（用實際手牌機會成本＋降聲望權重） */
  function relicEstNet(G,p,tk){
    var tid=G.publicTactics&&G.publicTactics[tk];
    if(!R.isRelic(tid))return 0;
    var rOpts=R.relicPayOptions(G,p,tk);
    if(!rOpts.length)return 0;
    var rd=R.RELICS[tid],bestNet=-1e9,baseHV=handVal(p,G),RLe=roundsLeft(G),sp0e=p.sp,spBase=spVal(G,p,RLe);
    rOpts.forEach(function(ro){
      var spCostE=0;if(ro.spSell){p.sp=sp0e-ro.spSell;spCostE=Math.max(0,spBase-spVal(G,p,RLe));p.sp=sp0e}
      var restH=ro.cards&&ro.cards.length?p.hand.filter(function(c){return ro.cards.indexOf(c)<0}):p.hand;
      var cardCost=ro.cards&&ro.cards.length?Math.max(0.5,baseHV-handVal({hand:restH,tech:p.tech,i:p.i,gift:p.gift},G)):0;
      var cashPen=ro.pay*(1+(p.score-ro.pay<P.CASH_FLOOR?P.CASH_W*0.4:0));
      var net=rd.goalCut*P.GOAL_W*P.RELIC_W-cashPen-cardCost-spCostE;
      if(R.total(p,G)-ro.pay>=Math.max(0,(p.winGoal!=null?p.winGoal:G.C.WIN)-rd.goalCut))net+=35;
      if(net>bestNet)bestNet=net;
    });
    return Math.max(0,bestNet);
  }

  /* 取得本回合外交得標時可選的公開槽位（測試模式：兩槽皆可；一般模式：限該卡下方槽位） */
  function availTacSlots(G,slot){
    if(G&&G.C&&G.C.TEST_MODE&&G.publicTactics)return G.publicTactics.map(function(_,k){return k});
    return [slot<2?0:1];
  }
  function bestSlotRelic(G,p,slots){
    var best=0;
    slots.forEach(function(tk){
      var tid=G.publicTactics&&G.publicTactics[tk];
      if(R.isRelic(tid)){var rn=relicEstNet(G,p,tk);if(rn>best)best=rn}
    });
    return best;
  }
  function bestLearnSlot(G,p,slots){
    var can=false,pot=0;
    if(p.tactics.length>=G.C.TACTIC_HOLD)return {can:false,pot:0};
    slots.forEach(function(tk){
      var tid=G.publicTactics&&G.publicTactics[tk];
      if(tid&&!R.isRelic(tid)&&!p.tactics.some(function(t){return t.id===tid})){
        can=true;
        var pt=(G.tacPot&&G.tacPot[tk])||0;
        if(pt>pot)pot=pt;
      }
    });
    return {can:can,pot:pot};
  }

  /* 手握戰略點清倉／場上聖物主動競標加成（V4 聖物只需 1 點且得標送 1 點，0 點也能搶！） */
  function tpSpendBonus(G,p,slot,RL){
    var tp=p.sp||0;
    var slots=availTacSlots(G,slot);
    var relNet=bestSlotRelic(G,p,slots);
    if(relNet>0){
      return Math.min(6,relNet*0.32)*(P.TP_SPEND_W*0.5+0.5);
    }
    if(tp<2||!P.TP_SPEND_W)return 0;
    var lr=bestLearnSlot(G,p,slots), canLearn=lr.can, pot=lr.pot;
    var upSlots=0;p.tactics.forEach(function(t){upSlots+=Math.max(0,3-t.lv)});
    if(!canLearn&&!upSlots)return 0;
    var rlFac=RL<=2?0.35:(RL<=6?1.2:1.0);
    var excess=Math.min(4,tp-1);
    var potBoost=canLearn?(0.6+pot*0.25):0.35;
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
    var slots=availTacSlots(G,slot);
    var relNet=bestSlotRelic(G,p,slots), isR=relNet>0;
    var lr=bestLearnSlot(G,p,slots), canLearn=lr.can, pot=lr.pot;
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

  /* V4：逐軌精準估算外交卡價值（不浪費已滿軌，計算 2★/3★/5★ 與任選最佳分配，支援單色+2＋任選+1） */
  function markerWorth(G,id,RL,p){
    var rc=R.RCARDS[id],winSp=G.C.BID_REQ?1:0,stepV=0;
    if(p){
      if(rc.m==='one'){
        stepV=stepGain(G,p,rc.el,rc.n,RL)+(rc.ex?stepGain(G,p,rc.ex,1,RL):0);
        if(rc.any){
          var tmpT=Object.assign({},p.tech),fakeT={tech:tmpT};
          tmpT[rc.el]=Math.min(G.C.TRACK_END,tmpT[rc.el]+rc.n);
          if(rc.ex)tmpT[rc.ex]=Math.min(G.C.TRACK_END,tmpT[rc.ex]+1);
          for(var sa=0;sa<rc.any;sa++){
            var bestEA=null,bestGA=-1;
            R.ELS.forEach(function(e){if(tmpT[e]>=G.C.TRACK_END)return;var g=stepGain(G,fakeT,e,1,RL);if(g>bestGA){bestGA=g;bestEA=e}});
            if(bestEA){stepV+=bestGA;tmpT[bestEA]++}
          }
        }
      }else if(rc.m==='two'||rc.m==='three'){
        rc.els.forEach(function(e){stepV+=stepGain(G,p,e,1,RL)});
      }else{
        var nn=rc.n||2,tmpTech=Object.assign({},p.tech),fakeP={tech:tmpTech};
        for(var s=0;s<nn;s++){
          var bestE=null,bestG=-1;
          R.ELS.forEach(function(e){if(tmpTech[e]>=G.C.TRACK_END)return;var g=stepGain(G,fakeP,e,1,RL);if(g>bestG){bestG=g;bestE=e}});
          if(bestE){stepV+=bestG;tmpTech[bestE]++}
        }
      }
    }else{
      stepV=((rc.m==='three'?3:(rc.n||2))+(rc.any||0))*P.STEP;
    }
    return (stepV+(rc.sp+winSp)*P.TP_VAL+(rc.pt||0)+rc.cup*G.C.CUP)*P.MARKER_W*Math.min(1,RL/4);
  }

  function value(G,i,RL,hide){
    var p=G.players[i];
    var kd=0;if(P.KEEP_DANGER&&G.C.FRONT)R.myLanes(G,i).forEach(function(l){if(l.front.dead>=0||R.frontRel(l,i)>-2)return;var foe=R.opp(l,i),q=G.players[foe],hp=l.front.hp[i],d=laneDmg(G,q,l,null,1,true)+laneDmg(G,q,l,null,2,true);kd+=P.KEEP_DANGER*Math.min(1,0.3+d/Math.max(1,hp))});
    var ad={def:0},av=armyVal(G,i,RL,ad)*P.ARMY_W+ad.def;
    var mk=0;if(p.marker>=0&&G.rdisp[p.marker]){var bb=G.rdisp[p.marker];mk=markerWorth(G,bb.id,RL,p);if(bb.bid)mk+=extraWorth(G,p,p.marker,bb.bid.extra,RL);if(hide)mk*=0.45}
    var goalCut=(G.C.WIN-(p.winGoal!=null?p.winGoal:G.C.WIN));
    /* V4 現金流動性緩衝：中前期保留少量可用現金，臨近交叉勝利時自動淡出 */
    var cashBuf=(G.C.V4_CROSS&&P.CASH_W&&RL>1.5)?Math.min(p.score,P.CASH_FLOOR)*P.CASH_W*Math.min(1,(RL-1)/5):0;
    return R.total(p,G)+goalCut*P.GOAL_W+cashBuf+(hide?Math.min(p.hand.length,8)*P.CARD:handVal(p,G))+spVal(G,p,RL)+av+frontPos(G,i,RL)+techVal(G,p,RL)+tacticVal(p,RL,hide)+mk-kd-(P.THREAT_W?P.THREAT_W*threatVal(G,i,RL):0);
  }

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
            if(ml.length){
              var myCN=maxCounterN(ml,ta.el),newTok=ta.tokens+1;
              if(myCN>0){
                var h0=Math.min(ta.tokens,myCN),h1=Math.min(newTok,myCN);
                var s0=Math.min(ta.n,h0*myLoss),s1=Math.min(ta.n,h1*myLoss),dStrip=s1-s0;
                if(dStrip>0){
                  sit3=true;
                  var q=G.players[x.owner],tp=R.powerOf(G,q,ta,null);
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
      if(info.foeHasCounter)return kNone;
      return kKeep;
    }
    if(info.bestMove>=0&&(info.sit1||info.sit3)&&info.bestMoveScore>(info.sit2?P.TOKEN_UNDEF+0.5:0.5))return info.bestMove;
    if(info.foeHasCounter)return kNone;
    return kKeep;
  }
  /* 過濾掉借用後「完全無效果」的浪費選項（避免付分送對手卻 0 收益，例如滿血借牧師 Ⅰ/Ⅱ） */
  function borrowUseful(G,me,y,x){
    if(!x||x.src==='own')return true;
    var id=x.id,lv=x.lv||1,isKeep=y.lane==='keep',lane=!isKeep&&G.lanes?G.lanes[y.lane]:null,foe=lane?R.opp(lane,me):-1;
    if(id==='fort'){
      if(lv>=3)return true;
      return R.myLanes(G,me).some(function(l){return l.front.dead<0&&l.front.hp[me]<R.frontMax(G,l,me)});
    }
    if(id==='guerrilla'){
      if(lv===1)return !isKeep&&foe>=0&&G.players[foe].hand.length>0;
      return G.players.some(function(q){return q.i!==me&&q.hand.length>0});
    }
    if(id==='raid'){
      if(lv===1)return !isKeep&&!!lane&&lane.front.dead<0;
      return R.myLanes(G,me).some(function(l){return l.front.dead<0});
    }
    if(id==='ambush'){
      if(lv===1)return !isKeep&&!!lane&&foe>=0&&lane.sides[foe].armies.some(function(a){return a.n>0});
      return G.players.some(function(q){return q.i!==me&&(q.keep.some(function(a){return a.n>0})||R.myLanes(G,q.i).some(function(l){return l.sides[q.i].armies.some(function(a){return a.n>0})}))});
    }
    if(id==='plunder'){
      if(lv>=3)return true;
      if(!isKeep&&foe>=0)return G.players[foe].score>0;
      return R.nb(me).some(function(n){return G.players[n].score>0});
    }
    if(id==='muster'&&lv>=3)return true;   /* 2026-12-11 III 可改選抽 1，永遠有用 */
    if(id==='investigate'&&lv===1){
      if(isKeep||!lane||foe<0)return false;
      var myA=lane.sides[me].armies,last=myA[myA.length-1];
      return !!(last&&lane.sides[foe].armies.some(function(b){return b.n>0&&R.BEATS[b.el]===last.el}));
    }
    return true;
  }

  function fastBot(G,y){
    if(!P.FAST_BOT)return cheap(G,y);
    var o=y.opts,p=G.players[y.p];
    if(y.kind==='startTactic')return startTacticPick(G,y);
    if(y.kind==='investigate')return investigatePick(G,y);
    if(y.kind==='rpick'){
      var RLr=roundsLeft(G),bestRP=0,bsRP=-1e9;
      for(var krp=0;krp<o.length;krp++){
        var cntR={wind:0,earth:0,water:0,fire:0};
        o[krp].els.forEach(function(e){cntR[e]++});
        var gv=0;
        R.ELS.forEach(function(e){if(cntR[e])gv+=stepGain(G,p,e,cntR[e],RLr)});
        if(gv>bsRP){bsRP=gv;bestRP=krp}
      }
      return bestRP;
    }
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
              s=-5;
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
        else if(x.type==='relic'){var rn=relicEstNet(G,p,x.k);s=rn>0?rn-P.TP_VAL*0.5:-9}
        if(s>bs){bs=s;best=k}
      }
      return best;
    }
    if(y.kind==='tacBorrow'){
      var used=p.flags.usedTacs||{}, ownAvail=p.tactics.filter(function(t){return !used[t.id]});
      if(ownAvail.length>=2||(ownAvail.length===1&&ownAvail[0].lv>=2))return 0;
      var best=0,bs=ownAvail.length?2:0;
      for(var k=1;k<o.length;k++){
        var x=o[k];
        if(x.src==='pub'&&borrowUseful(G,p.i,y,x)){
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
        var hv=o[k].card!=null?handVal({hand:p.hand.concat([o[k].card]),tech:p.tech,i:p.i,gift:p.gift},G):0;
        if(hv>bs){bs=hv;best=k}
      }
      return best;
    }
    if(y.kind==='rextraSell'){
      var RL=roundsLeft(G),d=RL*P.DEPLOY_RATE*P.FUTURE_DISCOUNT;
      var slotsS=(y.slot!=null)?availTacSlots(G,y.slot):[];
      var isRS=bestSlotRelic(G,p,slotsS)>0;
      var lrS=bestLearnSlot(G,p,slotsS), canLearnS=lrS.can, potS=lrS.pot;
      var upNeed=0;p.tactics.forEach(function(t){upNeed+=Math.max(0,3-t.lv)});
      var wantSP=(canLearnS?2:(isRS?1:0))+upNeed;
      var upValNow=P.TACTIC_LV*d*P.EXTRA_TAC_W*P.TAC_UP_W;
      var learnNetNow=(P.TACTIC_BASE+P.TACTIC_LV)*d*P.EXTRA_TAC_W+potS*P.POT_W;
      var tpBase=P.TP_VAL*Math.min(1,RL/4);
      var margTP;
      if(isRS&&p.sp>=1)margTP=tpBase*0.3;
      else if(canLearnS&&p.sp<2)margTP=Math.max(tpBase,learnNetNow*0.55);
      else if(p.sp<wantSP)margTP=Math.max(tpBase,upValNow);
      else margTP=(RL<=2||wantSP===0)?tpBase*0.25:tpBase*0.65;
      var best=0,bg=margTP;
      for(var k=1;k<o.length;k++){
        if(o[k].gain>bg){bg=o[k].gain;best=k}
      }
      return best;
    }
    if(y.kind==='relicPay'){
      var bestR=0,bsR=-1e9,RLr=roundsLeft(G),sp0r=p.sp;
      for(var kr=0;kr<o.length;kr++){
        var xr=o[kr];if(xr.cancel)continue;
        var restH=p.hand.filter(function(c){return (xr.cards||[]).indexOf(c)<0});
        var cashMult=1+(p.score-xr.pay<P.CASH_FLOOR?P.CASH_W*0.4:0);
        /* 賣戰略點折抵：扣掉少掉的戰略點價值 */
        p.sp=sp0r-(xr.spSell||0);var spAfter=spVal(G,p,RLr);p.sp=sp0r;
        var scR=handVal({hand:restH,tech:p.tech,i:p.i,gift:p.gift},G)-xr.pay*cashMult+spAfter;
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
      var hurt=o.findIndex(function(x){return x.mode==='hurt'}),gain=o.findIndex(function(x){return x.mode==='gain'});
      var q=hurt>=0?G.players[o[hurt].q]:null;
      return (q&&R.crossProg(q,G)>=G.C.WIN-15&&q.score>=4)?hurt:(gain>=0?gain:0);
    }
    if(y.kind==='bid'&&G.C.BID_REQ){
      var best=0,bs=0,RL=roundsLeft(G),capEmpty=(P.EMPTY_BID_CAP===1&&G.round===1)||P.EMPTY_BID_CAP===2;
      for(var k=1;k<o.length;k++){
        var x=o[k],slotsB=availTacSlots(G,x.slot),lrB=bestLearnSlot(G,p,slotsB);
        if(x.ext>2)continue;
        if(capEmpty&&x.vs<0&&x.n>2)continue;
        var v=markerWorth(G,x.id,RL,p)+extraWorth(G,p,x.slot,x.extra,RL)+tpSpendBonus(G,p,x.slot,RL)-x.n*P.CARD*1.3-(x.pts||0);
        if(x.vs<0&&lrB.can&&lrB.pot>=2&&((p.sp||0)+1+x.ext)>=2)v+=2;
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
    if(y.kind==='rpick'){
      var pr=G.players[y.p],room=R.ELS.reduce(function(a,e){return a+Math.max(0,G.C.TRACK_END-pr.tech[e])},0);
      if(room>=(y.n||2)){
        var noWaste=idx.filter(function(k){
          var cnt={};o[k].els.forEach(function(e){cnt[e]=(cnt[e]||0)+1});
          return Object.keys(cnt).every(function(e){return pr.tech[e]+cnt[e]<=G.C.TRACK_END});
        });
        if(noWaste.length)idx=noWaste;
      }
    }
    if(y.kind==='action'){
      var p=G.players[y.p],bestRes={};
      idx=idx.filter(function(k){var x=o[k];if(x.type!=='research')return true;
        var rest=p.hand.filter(function(c){return x.cards.indexOf(c)<0});
        var hv=handVal({hand:rest},G);if(!bestRes[x.el]||hv>bestRes[x.el].v)bestRes[x.el]={k:k,v:hv};return false});
      if(!P.NO_RESEARCH)for(var el in bestRes)if(!P.ONLY_TRACK||el===P.ONLY_TRACK)idx.push(bestRes[el].k);
    }
    if(y.kind==='relicPay'){idx=idx.filter(function(k){return !o[k].cancel});if(!idx.length)idx=[0]}
    if(y.kind==='bid'){var keep=[0],bestBy={},pb=G.players[y.p];
      var canUp=pb.tactics.some(function(t){return t.lv<3});
      idx.forEach(function(k){var x=o[k];if(x.type!=='bid')return;
        if(G.C.BID_REQ){
          var slotsC=availTacSlots(G,x.slot);
          var isRC=slotsC.some(function(tk){return R.isRelic(G.publicTactics&&G.publicTactics[tk])});
          var canLearn=bestLearnSlot(G,pb,slotsC).can;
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
  function startTacticPick(G,y){
    var o=y.opts,p=G.players[y.p],best=0,bs=-1e9;
    var cnt={wind:0,earth:0,water:0,fire:0};
    p.hand.forEach(function(c){R.elsOf(c).forEach(function(e){cnt[e]++})});
    var sameHand=R.ELS.some(function(e){return cnt[e]>=2});
    for(var k=0;k<o.length;k++){
      var id=o[k].id,s=(TAC_TIER[id]||1)*2.0;
      if(id==='muster')s+=0.35;
      if(sameHand&&(id==='raid'||id==='ambush'||id==='fort'))s+=0.2;
      if(!sameHand&&(id==='muster'||id==='investigate'||id==='hold'))s+=0.15;
      s+=(rnd()-.5)*0.25;
      if(s>bs){bs=s;best=k}
    }
    return best;
  }
  function agent(G,y){
    if(y.opts.length===1)return 0;
    if(y.kind==='startTactic')return startTacticPick(G,y);
    if(y.kind==='cup'&&P.CUP_SMART&&G.C.FRONT)return cupPick(G,y);
    if(y.kind==='lendOK')return 1;/* 2026-12-09 AI 一律拒絕出借戰術 */
    if(y.kind==='snatchPay'){/* 搶標模式：手牌損失最小的那張若價值低於 2 分就給牌，否則給 2 分 */
      var spP=G.players[y.p],hv0=handVal(spP,G),bk=-1,bl=1e9,pk=-1;
      y.opts.forEach(function(x,k){if(x.type==='pts'){pk=k;return}var loss=hv0-handVal({hand:spP.hand.filter(function(c){return c!==x.card})},G);if(loss<bl){bl=loss;bk=k}});
      return (bk>=0&&(pk<0||bl<2))?bk:pk}
    if(P.MUST_RESEARCH&&y.kind==='action'&&P.ONLY_TRACK){var c0=candidates(G,y).filter(function(k){var x=y.opts[k];return x.type==='research'&&x.el===P.ONLY_TRACK});if(c0.length)return c0[0]}
    var me=y.p,cand=candidates(G,y),best=cand[0],bs=-1e18;
    if(y.kind==='tacBorrow'){var tt=G.players.map(function(q){return R.crossProg(q,G)}),mt=tt[me],ld=Math.max.apply(null,tt);
      cand=cand.filter(function(k){var x=y.opts[k];if(x.src==='opp')return false;/* 2026-12-09 AI 不借對手戰術，只用自己或場上 */return borrowUseful(G,me,y,x)});if(!cand.length)cand=[0];best=cand[0]}
    if(y.kind==='bid'&&!G.C.OPEN_BID){
      var G0=finishTurn(R.replay(G,[0]),me),s0=score(G0,me),RL0=roundsLeft(G0),pm=G.players[me];
      for(var q2=0;q2<cand.length;q2++){var k2=cand[q2],o2=y.opts[k2],sc;
        if(o2.type!=='bid'||!o2.vs){var st2=R.replay(G,[o2.cards?{k:k2,cards:o2.cards.slice()}:k2]);sc=score(finishTurn(st2,me),me)}
        else{var slot=G.rdisp[o2.slot],est=o2.vs*P.BID_EST,pw=Math.max(.05,Math.min(.95,.5+(o2.val-est)*P.BID_SLOPE));
          var rest=pm.hand.filter(function(c){return o2.cards.indexOf(c)<0});
          var gain=markerWorth(G,slot.id,RL0,pm)-(handVal(pm,G)-handVal({hand:rest},G))+weight(G,slot.bid.p,null)*markerWorth(G,slot.id,RL0,G.players[slot.bid.p])*P.OPP;
          if(G.C.SNATCH_MODE){pw=1;gain-=2}   /* 搶標模式：搶標立即得標，但要付 2 分或 1 張牌 */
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
        if(opt.act==='keep'&&invInfo.sit1&&!invInfo.foeHasCounter&&invInfo.foeHandGe2){
          s-=(invArmy&&invArmy.n<=1)?3.5:1.5;
        }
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
