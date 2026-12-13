/* =========================================================
   QA 核心：跑一局並收集資料、把很多局整理成報告
   瀏覽器（Web Worker）和 Node 共用
   ========================================================= */
(function(root){
var R=(typeof require!=='undefined')?require('./rules.js'):root.Rules;
var B=(typeof require!=='undefined')?require('./bots.js'):root.Bots;
var AI=(typeof require!=='undefined')?require('./ai.js'):root.AI;
var EL=['wind','earth','water','fire'];
var EN={wind:'風',earth:'地',water:'水',fire:'火',none:'沒研發',mix:'混修'};
var SK={wind:{2:'疾風',4:'風刃',6:'嵐座'},earth:{2:'岩壁',4:'地脈',6:'不朽'},water:{2:'擬態',4:'泉湧',6:'洪流'},fire:{2:'心火',4:'燎原',6:'火隕'}};
var TN={guerrilla:'游擊',plunder:'劫掠',logistics:'後勤',drill:'演練',rally:'鼓舞',fort:'築壘',raid:'突襲',ambush:'伏擊',muster:'徵召'};
var SEATN={bottom:'下家',left:'左家',top:'上家',right:'右家'};

/* ---------- 跑一局 ----------
   opt: {cfg, seed, ai:'ai'|'greedy', forced:{seat, track}} */
function runGame(opt){
  var seed=opt.seed,G=R.newGame(seed,opt.cfg||{});
  var ag=[0,1,2,3].map(function(i){
    var forced=opt.forced&&opt.forced.seat===i;
    if(opt.ai==='greedy'&&!opt.forced)return B.greedyBot;   /* 強制類測試一律用正式 AI，否則被限制的人對上弱機器人沒有意義 */
    var tr=forced&&opt.forced.track;return AI.make({seed:seed*4+i,ONLY_TRACK:tr&&tr!=='none'&&tr!=='free'?tr:null,NO_RESEARCH:tr==='none',MUST_RESEARCH:!!(tr&&tr!=='none'&&tr!=='free'),BAN_TACTIC:forced?opt.forced.ban:null});
  });
  var P=[0,1,2,3].map(function(i){return {i:i,war:0,res:0,buy:0,sell:0,firstWar:0,first2:0,destroy:0,skills:{},tactics:[],resSteps:{wind:0,earth:0,water:0,fire:0},cupsHeart:0}});
  var army={},audit=0,tot=[],first6={},A={};
  EL.forEach(function(e){A[e]={dep:0,attacks:0,dmg:0,shield:0,blocked:0,undef:0,counter:0,tok:0}});
  R.runSync(G,ag,function(e,G){
    if(!e.ev)return;if(R.audit(G).length)audit++;
    var p=P[e.p];
    switch(e.ev){
    case 'turn':if(e.p===G.order[0])tot.push(G.players.map(function(q){return R.total(q,G)}));break;
    case 'deploy':p.war++;if(!p.firstWar)p.firstWar=G.round;army[e.army]={el:e.el,o:e.p};A[e.el].dep++;break;
    case 'research':if(e.why==='research'){p.res++;p.resSteps[e.el]+=e.to-e.from}break;
    case 'strike':{var arms=e.armies.map(function(id){return army[id]}).filter(Boolean);arms.forEach(function(a){var k=A[a.el];k.attacks++;k.shield+=e.shield/arms.length;k.blocked+=Math.min(e.shield,e.power)/arms.length;k.dmg+=e.dmg/arms.length});break}
    case 'destroy':P[e.att].destroy++;break;
    case 'skill':if(e.unlock){if(!(e.el+e.star in p.skills)){p.skills[e.el+e.star]=G.round;if(e.star===2&&!p.first2)p.first2=G.round}}else if(e.sk==='心火')p.cupsHeart++;break;
    case 'tokenCheck':{var a=army[e.army],x=a?a.el:e.el;A[x].tok++;if(e.result==='undefended')A[x].undef++;if(e.result==='counter')A[x].counter++;break}
    case 'tactic':if(e.type!=='up')p.tactics.push(e.id);break;
    case 'buy':p.buy++;break;case 'sell':p.sell++;break;
    case 'first6':first6[e.el]=e.p;break;
    }
  });
  var fin=G.players.map(function(q){return R.total(q,G)});
  var midT=tot[Math.floor(tot.length/2)]||fin,ml=midT.indexOf(Math.max.apply(null,midT));
  var game={seed:seed,round:G.round,timeout:!!G.timeout,winner:G.winner,audit:audit,midLeader:ml,mkt:EL.map(function(e){return G.market[e].price}),A:A,first6:first6};
  var recs=G.players.map(function(q){var r=P[q.i];
    r.seed=seed;r.order=q.order;r.seat=q.seat;r.win=G.winner===q.i;r.final=fin[q.i];r.rank=1+fin.filter(function(x){return x>fin[q.i]}).length;
    r.src=G.stats.src[q.i];r.round=G.round;r.forced=!!(opt.forced&&opt.forced.seat===q.i);r.start=G.C.START_SCORE[q.order-1]||0;r.reach6={};EL.forEach(function(e){if(q.tech[e]>=6)r.reach6[e]=1});return r});
  return {game:game,recs:recs};
}

/* ---------- 工具 ---------- */
function sum(a,f){var s=0;for(var i=0;i<a.length;i++)s+=f?f(a[i]):a[i];return s}
function avg(a,f){return a.length?sum(a,f)/a.length:0}
function pct(a,b){return b?(a/b*100).toFixed(1)+'% ('+a+'/'+b+')':'—'}
function p(a,b){return b?a/b*100:0}
function f1(x){return (Math.round(x*10)/10).toFixed(1)}
function mainTrack(r){var m=0,k='none';EL.forEach(function(e){if(r.resSteps[e]>m){m=r.resSteps[e];k=e}});return k}
function pureTrack(r){var nz=EL.filter(function(e){return r.resSteps[e]>0});return nz.length===1?nz[0]:nz.length?'mix':'none'}
/* 95% 誤差範圍（勝率，百分點） */
function err(n,q){q=q||.25;return n?1.96*Math.sqrt(q*(1-q)/n)*100:0}

/* ---------- 完整報告 ----------
   回傳 {flags:{r,y,g}, sections:[{id,title,light,msg,blocks:[{type:'table',head,rows,note}|{type:'text',text}]}]} */
function report(recs,games,meta){
  var N=games.length,S=[],flags={r:0,y:0,g:0};
  function sec(id,title){var s={id:id,title:title,light:null,msg:'',lights:[],blocks:[]};S.push(s);return s}
  function light(s,c,m){s.lights.push([c,m]);var rank={g:0,y:1,r:2};if(!s.light||rank[c]>rank[s.light])s.light=c;s.msg=m;flags[c]++}
  function tbl(s,head,rows,note){s.blocks.push({type:'table',head:head,rows:rows,note:note})}
  function txt(s,t){s.blocks.push({type:'text',text:t})}
  var W=recs.filter(function(r){return r.win}),L=recs.filter(function(r){return !r.win});
  /* A */
  var s=sec('A','A 稽核');var au=games.filter(function(g){return g.audit}).length,to=games.filter(function(g){return g.timeout}).length;
  light(s,au||to?'r':'g','稽核錯誤 '+au+' 局、超時 '+to+' 局。');
  /* B */
  s=sec('B','B 對局健康度');var ar=avg(games,function(g){return g.round});
  light(s,ar>=12&&ar<=18?'g':(ar>=10&&ar<=20?'y':'r'),'平均 '+f1(ar)+' 回合結束（目標 12～18）。');
  var bins={};games.forEach(function(g){var b=Math.floor((g.round-1)/2);bins[b]=(bins[b]||0)+1});
  tbl(s,['回合','局數','比例'],Object.keys(bins).sort(function(a,b){return a-b}).map(function(b){return [(b*2+1)+'–'+(b*2+2),bins[b],f1(bins[b]/N*100)+'%']}));
  var byo={1:[],2:[],3:[],4:[]};recs.forEach(function(r){byo[r.order].push(r)});
  var wr=[1,2,3,4].map(function(o){return p(sum(byo[o],function(x){return x.win}),byo[o].length)});
  var spread=Math.max.apply(null,wr)-Math.min.apply(null,wr),e=err(N);
  light(s,spread<=Math.max(8,e*1.5)?'g':(spread<=15?'y':'r'),'順位勝率最高最低差 '+f1(spread)+' 點（誤差約 ±'+f1(e)+'）。');
  tbl(s,['順位','勝率','平均名次','平均終局分','淨得分（扣起始）','首次出戰回合','首次 2★ 回合','場均摧毀塔'],[1,2,3,4].map(function(o){var g=byo[o];
    return [o+'P',pct(sum(g,function(x){return x.win}),g.length),avg(g,function(x){return x.rank}).toFixed(2),f1(avg(g,function(x){return x.final})),f1(avg(g,function(x){return x.final-x.start})),
      f1(avg(g.filter(function(x){return x.firstWar}),function(x){return x.firstWar})),f1(avg(g.filter(function(x){return x.first2}),function(x){return x.first2})),avg(g,function(x){return x.destroy}).toFixed(2)]}));
  var rev=games.filter(function(g){return g.midLeader!==g.winner}).length;
  tbl(s,['項目','數值'],[['敗方平均分',f1(avg(L,function(x){return x.final}))],['逆轉率（過半回合時領先者沒贏）',pct(rev,N)]]);
  /* B-2 */
  s=sec('B2','B-2 出戰／研發比例');
  function row(n,g){var a=sum(g,function(r){return r.war}),b=sum(g,function(r){return r.res});return [n,a,b,sum(g,function(r){return r.buy}),sum(g,function(r){return r.sell}),pct(a,a+b)]}
  tbl(s,['群組','出戰','研發','買入','賣出','出戰占比'],[row('全部',recs),row('勝者',W),row('敗者',L)]);
  var bk=[['不研發',-1,0],['研發 1～2 次',1,2],['研發 3～4 次',3,4],['研發 5 次以上',5,99]],rows=[];
  bk.forEach(function(b){var g=recs.filter(function(r){return b[1]<0?r.res===0:r.res>=b[1]&&r.res<=b[2]});rows.push([b[0],pct(sum(g,function(x){return x.win}),g.length),g.length])});
  tbl(s,['研發次數','勝率','人次'],rows,'研發的回報集中在後段；中途停下來的人通常最吃虧。');
  /* C */
  s=sec('C','C 分數來源（每人每局平均，括號＝占正向得分）');
  var KEYS=[['start','起始'],['tower','摧毀塔'],['sell','賣牌'],['cup','火盃（得到時）'],['end','6★ +6'],['first6','6★ 得分片'],['earth6','不朽'],['meteor','火隕加分'],['keep','主堡換分'],['logistics','後勤'],['plunder','劫掠'],['buy','買牌花費'],['overflow','溢出被扣']];
  function sv(g,k){return avg(g,function(r){return k==='start'?r.start:((r.src||{})[k]||0)})}
  var posW=sum(KEYS,function(k){var v=sv(W,k[0]);return v>0?v:0}),posL=sum(KEYS,function(k){var v=sv(L,k[0]);return v>0?v:0});
  var order=KEYS.slice().sort(function(a,b){var va=sv(W,a[0]),vb=sv(W,b[0]);if((va<0)!==(vb<0))return va<0?1:-1;return vb-va});
  var tshare=posW?sv(W,'tower')/posW*100:0;
  light(s,tshare<=60?'g':(tshare<=70?'y':'r'),'勝者的正向得分中，摧毀塔占 '+f1(tshare)+'%。');
  tbl(s,['來源','勝者','敗者'],order.map(function(k){var a=sv(W,k[0]),b=sv(L,k[0]);
    return [k[1],f1(a)+(a>0?'（'+Math.round(a/posW*100)+'%）':a<0?'（'+Math.round(a/posW*100)+'%）':''),f1(b)+(b>0?'（'+Math.round(b/posL*100)+'%）':b<0?'（'+Math.round(b/posL*100)+'%）':'')]}));
  /* D */
  s=sec('D','D 屬性平衡（軍隊）');
  var Ag={};EL.forEach(function(e){Ag[e]={};games.forEach(function(g){for(var k in g.A[e])Ag[e][k]=(Ag[e][k]||0)+g.A[e][k]})});
  var pe=EL.map(function(e){return Ag[e].dmg/Math.max(1,Ag[e].dep)/3});
  var ratio=Math.max.apply(null,pe)/Math.max(.01,Math.min.apply(null,pe));
  light(s,ratio<=1.5?'g':'y','每張牌換到的傷害，最高／最低＝'+ratio.toFixed(2)+' 倍。');
  tbl(s,['屬性','出戰次數','每軍攻擊次數','每軍造成傷害','每次被擋傷害','每張牌換傷害','判定：無人防守','判定：克制','終局市價'],EL.map(function(e,i){var a=Ag[e],d=Math.max(1,a.dep);
    return [EN[e],a.dep,f1(a.attacks/d),f1(a.dmg/d),(a.blocked/Math.max(1,a.attacks)).toFixed(2),pe[i].toFixed(2),pct(a.undef,a.tok),pct(a.counter,a.tok),f1(avg(games,function(g){return g.mkt[i]}))]}));
  /* E */
  s=sec('E','E 研發技能（12 個）');
  txt(s,'持有者勝率只是警示燈：走得到後段的人本來就比較順，會高估技能。要判斷技能強弱，用「技能開關測試」。');
  rows=[];var big=[];
  EL.forEach(function(e){[2,4,6].forEach(function(st){var k=e+st,h=recs.filter(function(r){return k in r.skills}),nh=recs.filter(function(r){return !(k in r.skills)});
    var d=p(sum(h,function(x){return x.win}),h.length)-p(sum(nh,function(x){return x.win}),nh.length);if(h.length>=20&&Math.abs(d)>=25)big.push(SK[e][st]);
    rows.push([EN[e]+' '+st+'★ '+SK[e][st],pct(h.length,recs.length),h.length?f1(avg(h,function(x){return x.skills[k]})):'—',pct(sum(h,function(x){return x.win}),h.length),(d>=0?'+':'')+f1(d)+' 點'+(h.length<20?' 樣本少':'')])})});
  light(s,big.length?'y':'g','持有者勝率差超過 ±25 點：'+(big.length?big.join('、'):'無')+'。');
  tbl(s,['技能','取得率','平均取得回合','持有者勝率','勝率差'],rows);
  s=sec('E2','E-2 研發縱橫對比');
  tbl(s,['到達率','2★','4★','6★','6★ 得分片被拿走'],EL.map(function(e){return [EN[e]].concat([2,4,6].map(function(st){return pct(recs.filter(function(r){return (e+st) in r.skills}).length,recs.length)})).concat([pct(games.filter(function(g){return e in g.first6}).length,N)])}));
  tbl(s,['平均到達回合','2★','4★','6★'],EL.map(function(e){return [EN[e]].concat([2,4,6].map(function(st){var h=recs.filter(function(r){return (e+st) in r.skills});return h.length?f1(avg(h,function(x){return x.skills[e+st]})):'—'}))}));
  tbl(s,['持有者勝率','2★','4★','6★'],EL.map(function(e){return [EN[e]].concat([2,4,6].map(function(st){var h=recs.filter(function(r){return (e+st) in r.skills});return pct(sum(h,function(x){return x.win}),h.length)}))}));
  /* F */
  s=sec('F','F 路線生態');
  rows=[];var mw=[];
  EL.concat(['mix','none']).forEach(function(e){var g=recs.filter(function(r){return pureTrack(r)===e});if(g.length>=30)mw.push(p(sum(g,function(x){return x.win}),g.length));
    rows.push([e==='mix'?'混修':e==='none'?'沒研發':'純'+EN[e],pct(sum(g,function(x){return x.win}),g.length),g.length?avg(g,function(x){return x.rank}).toFixed(2):'—',f1(avg(g,function(x){return x.res})),g.length])});
  light(s,(mw.length?Math.max.apply(null,mw):0)<35?'g':'y','路線勝率最高 '+f1(mw.length?Math.max.apply(null,mw):0)+'%（30 人次以上）。');
  tbl(s,['路線（實際研發過的軌）','勝率','平均名次','平均研發次數','人次'],rows,'這是 AI 自己選路線的結果，會受 AI 估值偏好影響。各線真正的強弱請用「強制路線測試」。');
  /* F-2 */
  if(recs.some(function(r){return r.tactics.length})){
    s=sec('F2','F-2 戰術');rows=[];
    Object.keys(TN).forEach(function(t){var h=recs.filter(function(r){return r.tactics.indexOf(t)>=0}),nh=recs.filter(function(r){return r.tactics.indexOf(t)<0});
      rows.push([TN[t],pct(h.length,recs.length),pct(sum(h,function(x){return x.win}),h.length),(p(sum(h,function(x){return x.win}),h.length)-p(sum(nh,function(x){return x.win}),nh.length)).toFixed(1)+' 點'])});
    tbl(s,['戰術','學過的比例','學過者勝率','勝率差'],rows);
  }
  /* G */
  s=sec('G','G 最快獲勝（可用種子重播）');
  var fast=games.slice().sort(function(a,b){return a.round-b.round}).slice(0,5);
  tbl(s,['種子','回合','勝者順位','勝者路線'],fast.map(function(g){var w=recs.filter(function(r){return r.seed===g.seed&&r.win})[0];var pt=pureTrack(w);return [g.seed,g.round,w.order+'P',pt==='mix'?'混修':pt==='none'?'沒研發':'純'+EN[pt]]}));
  return {meta:meta,flags:flags,sections:S};
}

/* ---------- 強制路線／技能開關的結果表 ---------- */
function forcedSummary(runs){   /* runs: [{label, track, off, recs}] 只看被強制的那位 */
  return runs.map(function(x){var me=x.recs.filter(function(r){return r.forced});var w=sum(me,function(r){return r.win});
    return {label:x.label,track:x.track,off:x.off,n:me.length,win:p(w,me.length),err:err(me.length),reach6:x.track&&x.track!=='none'?p(me.filter(function(r){return r.reach6[x.track]}).length,me.length):0,
      final:avg(me,function(r){return r.final}),res:avg(me,function(r){return r.res})}});
}

/* ---------- A/B 對照 ---------- */
function abCompare(a,b){
  function m(recs,games){var W=recs.filter(function(r){return r.win});
    var byo=[1,2,3,4].map(function(o){var g=recs.filter(function(r){return r.order===o});return p(sum(g,function(x){return x.win}),g.length)});
    var out={'平均回合':avg(games,function(g){return g.round}),'順位勝率差':Math.max.apply(null,byo)-Math.min.apply(null,byo),'勝者平均分':avg(W,function(r){return r.final}),
      '敗者平均分':avg(recs.filter(function(r){return !r.win}),function(r){return r.final}),'勝者打塔分':avg(W,function(r){return (r.src||{}).tower||0}),'勝者賣牌分':avg(W,function(r){return (r.src||{}).sell||0}),
      '勝者火盃分':avg(W,function(r){return (r.src||{}).cup||0}),'每人研發次數':avg(recs,function(r){return r.res}),'每人出戰次數':avg(recs,function(r){return r.war}),'沒研發者勝率':(function(){var g=recs.filter(function(r){return r.res===0});return p(sum(g,function(x){return x.win}),g.length)})()};
    EL.forEach(function(e){out[EN[e]+' 6★ 到達率']=p(recs.filter(function(r){return r.reach6[e]}).length,recs.length)});
    return out}
  var A=m(a.recs,a.games),Bm=m(b.recs,b.games);
  return Object.keys(A).map(function(k){return [k,f1(A[k]),f1(Bm[k]),(Bm[k]-A[k]>=0?'+':'')+f1(Bm[k]-A[k])]});
}

/* ---------- 轉成 Markdown（複製報告用） ---------- */
function toMarkdown(rep){
  var L=['# 元素爭霸 AI 互打報告'];if(rep.meta)L.push(rep.meta);
  L.push('','## 警示','紅 '+rep.flags.r+'、黃 '+rep.flags.y+'、綠 '+rep.flags.g);
  var ic={r:'🔴',y:'🟡',g:'🟢'};
  rep.sections.forEach(function(s){L.push('','## '+s.title);s.lights.forEach(function(l){L.push(ic[l[0]]+' '+l[1])});
    s.blocks.forEach(function(b){if(b.type==='text'){L.push(b.text);return}
      L.push('| '+b.head.join(' | ')+' |');L.push('|'+b.head.map(function(){return '---'}).join('|')+'|');b.rows.forEach(function(r){L.push('| '+r.join(' | ')+' |')});if(b.note)L.push(b.note)})});
  return L.join('\n');
}

var API={runGame:runGame,report:report,forcedSummary:forcedSummary,abCompare:abCompare,toMarkdown:toMarkdown,EL:EL,EN:EN,SK:SK,TN:TN,err:err};
if(typeof module!=='undefined'&&module.exports)module.exports=API;else root.QA=API;
})(this);
