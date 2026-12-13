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
  TOKEN_COUNTER:3.0, TOKEN_UNDEF:2.5,
  SKILL:{wind:{2:2,4:12,6:14},earth:{2:3,4:14,6:20},water:{2:6,4:6,6:15},fire:{2:10,4:6,6:12}},
  TECH_W:1.0, PROGRESS:0.4,
  TACTIC_BASE:1.0, TACTIC_LV:1.5, DEPLOY_RATE:0.55,
  LEADER_W:[[50,2.5],[40,1.5],[0,1]],
  GANG_UP:1, LEAD_GAP:15, GANG_W:2.2, TRAIL_W:0.7,
  INNER_BONUS:5.0,
  FAST_BOT:1,
  EXTRA_TAC:1, EXTRA_TAC_W:0.35, POT_MIN:3, POT_W:1.0,
  POT_GIFT:1.5, PAY_HI:1.0, PAY4_PEN:0.5,
  CUP_SMART:1, KEEP_DANGER:15.0,
  NOISE:0.3, OPP:1.0, BID_RISK:0.5,
  MAX_CAND:14,
  STEP:3.0, MARKER_W:0.8, BID_BACK:0.5, BID_EST:1.25, BID_SLOPE:0.35,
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
  function towerConv(t,D,C){
    var v=0;for(var k in C.TOWER){var hp=t[k];if(hp<=0)continue;
      if(D>=hp){v+=C.TOWER[k].rw;D-=hp}else return v+C.TOWER[k].rw*D/hp*P.DMG_PARTIAL}
    return v;
  }
  function frontConv(G,l,i,D,RL){
    var F=l.front,foe=R.opp(l,i),v=0;if(F.dead===i)return D*P.DMG_PARTIAL;if(F.dead>=0)return 0;
    var rel=R.frontRel(l,i),hp=F.hp[foe],ib=P.INNER_BONUS*Math.min(1,(RL||6)/6);
    for(var g=0;g<4&&D>0;g++){
      var stepRw=(rel>=0?(G.C.FRONT_RW[Math.min(rel,2)]||0):0)+P.PUSH+(rel===1?ib:0);
      if(D<hp)return v+stepRw*D/hp*P.DMG_PARTIAL;
      D-=hp;var nr=rel+1;if(nr>0&&!F.first[i+':'+nr])v+=G.C.FRONT_RW[nr-1];v+=P.PUSH+(nr===2?ib:0);rel=nr;if(rel>=3)return v;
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
  function armyVal(G,i,RL){
    var p=G.players[i],v=0;
    R.myLanes(G,i).forEach(function(l){
      var foe=R.opp(l,i),arm=l.sides[i].armies.filter(function(a){return a.n>0});if(!arm.length)return;
      /* 感知修復：我方主堡下回合確定被打穿時，本線軍隊將崩潰消失，未來戰力為 0 */
      if(G.C.FRONT&&l.front.dead<0&&R.frontRel(l,i)<=-2){
        if(laneDmg(G,G.players[foe],l,null,1)>=l.front.hp[i])return;
      }
      var def=R.defenseOf(G,l,foe);if(p.tech.wind>=R.STAR_AT[2])def=Math.max(0,def-G.C.WIND2_IGNORE);
      var D=0,f=1;for(var t=1;t<=Math.min(RL,6);t++){var s=0;arm.forEach(function(a){if(a.n>=t)s+=R.powerOf(G,p,a,null)});D+=Math.max(0,s-def)*f;f*=P.FUTURE_DISCOUNT}
      v+=G.C.FRONT?frontConv(G,l,i,D,RL):towerConv(G.players[foe].towers[i],D,G.C);
      var fs=l.sides[foe].armies.filter(function(b){return b.n>0});
      arm.forEach(function(a){if(a.tokens>0){if(!fs.length)v+=P.TOKEN_UNDEF;else if(fs.some(function(b){return R.BEATS[a.el]===b.el}))v+=P.TOKEN_COUNTER}});
    });
    p.keep.forEach(function(a){var s=R.powerOf(G,p,a,null);v+=s*Math.min(a.n,RL)*P.KEEP_DISCOUNT});
    return v;
  }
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
  function tacticVal(p,RL){var d=RL*P.DEPLOY_RATE*P.FUTURE_DISCOUNT,v=0;p.tactics.forEach(function(t){v+=(P.TACTIC_BASE+P.TACTIC_LV*t.lv)*d});return v}
  function extraWorth(G,p,slot,extraCards,RL){
    var n=extraCards?extraCards.length:0;
    if(!n)return 0;
    var gains=extraCards.map(function(c){return R.sellGain(G,p,c)}).sort(function(a,b){return a-b});
    function sellTop(rem){var s=0;for(var q=n-rem;q<n;q++)s+=gains[q]*0.9;return s}
    var best=sellTop(n);
    if(!P.EXTRA_TAC)return best;
    var d=RL*P.DEPLOY_RATE*P.FUTURE_DISCOUNT;
    var upVal=P.TACTIC_LV*d*P.EXTRA_TAC_W;
    var learnBase=(P.TACTIC_BASE+P.TACTIC_LV)*d*P.EXTRA_TAC_W;
    var tk=slot<2?0:1;
    var tid=G.publicTactics&&G.publicTactics[tk];
    var pot=(G.tacPot&&G.tacPot[tk])||0;
    var hasTid=tid&&p.tactics.some(function(t){return t.id===tid});
    var upSlots=0;p.tactics.forEach(function(t){upSlots+=Math.max(0,3-t.lv)});
    function bestUpAndSell(rem,slots){
      var b=sellTop(rem),lim=Math.min(rem,slots);
      for(var u=1;u<=lim;u++){var v=u*upVal+sellTop(rem-u);if(v>b)b=v}
      return b;
    }
    best=bestUpAndSell(n,upSlots);
    if(tid&&!hasTid&&pot>=P.POT_MIN){
      if(p.tactics.length<G.C.TACTIC_HOLD&&n>=2){
        var learnV=learnBase+pot*P.POT_W+bestUpAndSell(n-2,upSlots+2);
        if(learnV>best)best=learnV;
      }
      if(p.tactics.length>0&&n>=1){
        var swapV=pot*P.POT_W+bestUpAndSell(n-1,upSlots);
        if(swapV>best)best=swapV;
      }
    }
    return best;
  }
  function value(G,i,RL,hide){
    var p=G.players[i];
    var kd=0;if(P.KEEP_DANGER&&G.C.FRONT)R.myLanes(G,i).forEach(function(l){if(l.front.dead>=0||R.frontRel(l,i)>-2)return;var foe=R.opp(l,i),q=G.players[foe],hp=l.front.hp[i],d=laneDmg(G,q,l,null,1)+laneDmg(G,q,l,null,2);kd+=P.KEEP_DANGER*Math.min(1,0.3+d/Math.max(1,hp))});
    var mk=0;if(p.marker>=0&&G.rdisp[p.marker]){var bb=G.rdisp[p.marker];mk=markerWorth(G,bb.id,RL);if(bb.bid&&bb.bid.extra)mk+=extraWorth(G,p,p.marker,bb.bid.extra,RL)}
    return R.total(p,G)+(hide?Math.min(p.hand.length,8)*P.CARD:handVal(p))+Math.min(p.sp,8)*P.SP+armyVal(G,i,RL)*P.ARMY_W+frontPos(G,i,RL)+techVal(G,p,RL)+tacticVal(p,RL)+mk-kd;
  }
  function markerWorth(G,id,RL){var rc=R.RCARDS[id];return ((rc.m==='three'?3:(rc.n||2))*P.STEP*P.TECH_W+rc.sp*P.SP+(rc.pt||0)+rc.cup*G.C.CUP)*P.MARKER_W*Math.min(1,RL/4)}
  function leaderInfo(G){
    var best=-1,b1=-1e9,b2=-1e9;
    for(var i=0;i<4;i++){var t=R.total(G.players[i],G);if(t>b1){b2=b1;b1=t;best=i}else if(t>b2){b2=t}}
    return {lead:best,gap:b1-b2,top:b1};
  }
  function weight(G,j,gang){
    var t=R.total(G.players[j],G),w=1;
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
      if(!gang&&R.total(G.players[me],G)>=R.total(G.players[j],G)+15)w=Math.min(w,1);
      s-=w*value(G,j,RL,true)*P.OPP;
    }
    return s;
  }
  /* 推演代打：打通搶高分鍋與安全出兵視野 */
  function fastBot(G,y){
    if(!P.FAST_BOT)return cheap(G,y);
    var o=y.opts,p=G.players[y.p];
    if(y.kind==='action'){
      var best=0,bs=-1e9;
      for(var k=0;k<o.length;k++){
        var x=o[k],s=0;
        if(x.type==='war'){
          s=6+R.CONFIG.ARMY[x.el].p;
          if(x.lane==='keep')s+=10;
          else if(G.lanes&&G.lanes[x.lane]){
            var l=G.lanes[x.lane],foe=R.opp(l,p.i),fs=l.sides[foe].armies.filter(function(b){return b.n>0});
            if(G.C.FRONT&&l.front.dead<0&&R.frontRel(l,p.i)<=-2&&laneDmg(G,G.players[foe],l,null,1)-1>=l.front.hp[p.i]){
              s=-5; /* 擋不住的主堡不亂送牌 */
            }else{
              if(!fs.length)s+=2.5;
              else if(fs.some(function(b){return R.BEATS[x.el]===b.el}))s+=3;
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
          var s=(x.id==='raid'||x.id==='plunder'||x.id==='muster'||x.id==='ambush'?2.5:1.5)-1-P.POT_GIFT*0.3;
          if(s>bs){bs=s;best=k}
        }
      }
      return best;
    }
    if(y.kind==='rextra'){
      var best=0,bs=o[0].sv||0;
      for(var k=1;k<o.length;k++){
        var x=o[k],pot=(x.k!=null&&G.tacPot)?(G.tacPot[x.k]||0):0;
        var s=x.type==='learn'?2.5+pot:(x.type==='swap'?pot:2.0);
        if(s>bs){bs=s;best=k}
      }
      return best;
    }
    if(y.kind==='plunderMode'){
      var q=G.players[o[0].q];
      return (q&&R.total(q,G)>=G.C.WIN-15&&q.score>=4)?0:1;
    }
    if(y.kind==='bid'&&G.C.BID_REQ){
      var best=0,bs=0,RL=roundsLeft(G);
      for(var k=1;k<o.length;k++){
        var x=o[k],tk=x.slot<2?0:1,pot=(G.tacPot&&G.tacPot[tk])||0;
        if(x.ext>2)continue;
        var v=markerWorth(G,x.id,RL)+extraWorth(G,p,x.slot,x.extra,RL)-x.n*P.CARD*1.3-(x.pts||0);
        if(pot>=P.POT_MIN&&x.ext>=2)v+=2;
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
    if(y.kind==='bid'){var keep=[0],bestBy={};
      idx.forEach(function(k){var x=o[k];if(x.type!=='bid')return;
        if(G.C.BID_REQ){
          var tk=x.slot<2?0:1,pot=(G.tacPot&&G.tacPot[tk])||0;
          var cap=Math.max(pot>=P.POT_MIN?2:1,(x.vs>=0?x.vs+1:0)+1);
          if(x.ext>cap)return;
        }
        else if(x.n>x.vs+2)return;
        var key=x.slot+'|'+x.n;if(!bestBy[key]||x.val>o[bestBy[key]].val)bestBy[key]=k});
      for(var kk in bestBy)keep.push(bestBy[kk]);idx=keep}
    return idx.slice(0,P.MAX_CAND*3);
  }
  function laneDmg(G,p,l,cupId,turn){var i=p.i,foe=R.opp(l,i),s=0,any=false;
    l.sides[i].armies.forEach(function(a){if(a.n>=turn){s+=R.powerOf(G,p,a,cupId);any=true}});if(!any)return 0;
    var def=R.defenseOf(G,l,foe);if(p.tech.wind>=R.STAR_AT[2])def=Math.max(0,def-(G.C.WIND2_IGNORE||0));return Math.max(0,s-def)}
  /* 火盃：規則是該軍本擊武力×2（先加技能再加倍），不額外耗片；基礎火+6／水+4／地+3／風+2，未用火盃本身值 3 分。
     已能打爆就不用。火：本回合能爆，或本回合加倍也爆不了但能讓下回合爆得成，血量越高越優先。
     水：只在本回合因加倍而打爆（d0<hp≤d1），不做兩回合鋪墊。
     地／風：只在差一點打不爆且溢出≤1；火盃不額外耗片，但地／風效益為負，只在該軍最後 1 片時用，否則留著。 */
  function cupPick(G,y){var p=G.players[y.p],best=0,bw=1e9;
    y.opts.forEach(function(o,k){if(o.none||!o.lane)return;var l=G.lanes[o.lane];if(!l||!l.front||l.front.dead>=0)return;
      var a=null;l.sides[p.i].armies.forEach(function(x){if(x.id===o.army)a=x});if(!a)return;
      var hp=l.front.hp[R.opp(l,p.i)],d0=laneDmg(G,p,l,null,1),d1=laneDmg(G,p,l,o.army,1),d2=laneDmg(G,p,l,null,2),ok=false;
      if(d0>=hp)return;
      if(o.el==='fire')ok=d1>=hp||(d0+d2<hp&&d1+d2>=hp);
      else if(o.el==='water')ok=d1>=hp;
      else ok=d1>=hp&&(d1-hp)<=1&&a.n<=1;
      if(!ok)return;var w=(d1>=hp?d1-hp:d1+d2-hp);if(o.el==='fire')w-=3+(hp>=15?3:hp>=10?1:0);if(w<bw){bw=w;best=k}});
    return best}
  function lendPick(G,y){var me=y.p,b=y.from,tot=G.players.map(function(q){return R.total(q,G)}),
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
    if(y.kind==='tacBorrow'){var tt=G.players.map(function(q){return R.total(q,G)}),mt=tt[me],ld=Math.max.apply(null,tt);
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
    for(var q=0;q<cand.length;q++){var k=cand[q];
      var opt=y.opts[k],extra=[opt&&opt.cards?{k:k,cards:opt.cards.slice()}:k];
      var st=R.replay(G,extra);var G2=finishTurn(st,me);
      var s=score(G2,me)+(rnd()-.5)*2*P.NOISE;
      if(opt&&opt.src==='pub')s-=P.POT_GIFT;
      if(opt&&opt.act==='take'&&opt.pay){
        var pm2=G.players[me],ret=(pm2.spent||[]).reduce(function(a,x){return a+x.cards.length},0);
        if(P.PAY_HI)s-=P.PAY_HI*Math.max(0,opt.pay-2*(opt.n-1))*(ret?1.5:1);
        if(P.PAY4_PEN&&opt.pay>=4)s-=P.PAY4_PEN*(opt.pay-3)*(ret?1.3:1);
      }
      if(opt&&opt.type==='bid'&&P.BID_RISK)s-=P.BID_RISK*opt.n+(opt.pts||0)*P.BID_RISK;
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
