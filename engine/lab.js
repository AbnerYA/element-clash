/* 研發效益實驗：1 個測試機器人（不同研發傾向） vs 3 個「能打就打」機器人，輪流換座位 */
var R=require('./rules.js'),B=require('./bots.js');
var N=+process.argv[2]||2000, CFG=process.argv[4]?JSON.parse(process.argv[4]):{};
function mkBot(pick){return function(G,y){
  if(y.kind!=='action')return B.greedyBot(G,y);
  var o=y.opts,p=G.players[y.p],war=[],res=[];
  o.forEach(function(x,k){if(x.type==='war')war.push(k);if(x.type==='research')res.push(k)});
  var c=pick(G,p,o,war,res);if(c!=null)return c;
  return B.greedyBot(G,y)}}
function bestRes(G,p,o,res,filter){var b=null,bs=-1;res.forEach(function(k){var x=o[k];if(filter&&!filter(x.el))return;var s=p.tech[x.el]+G.r()*.5;if(s>bs){bs=s;b=k}});return b}
var V={
  '永遠出戰（基準）':function(){return null},
  '研發 25%':function(G,p,o,w,r){return r.length&&G.r()<.25?bestRes(G,p,o,r):null},
  '研發 50%':function(G,p,o,w,r){return r.length&&G.r()<.5?bestRes(G,p,o,r):null},
  '研發 75%':function(G,p,o,w,r){return r.length&&G.r()<.75?bestRes(G,p,o,r):null},
  '能研發就研發':function(G,p,o,w,r){return r.length?bestRes(G,p,o,r):null},
  '只研發 風':function(G,p,o,w,r){return bestRes(G,p,o,r,function(e){return e==='wind'})},
  '只研發 地':function(G,p,o,w,r){return bestRes(G,p,o,r,function(e){return e==='earth'})},
  '只研發 水':function(G,p,o,w,r){return bestRes(G,p,o,r,function(e){return e==='water'})},
  '只研發 火':function(G,p,o,w,r){return bestRes(G,p,o,r,function(e){return e==='fire'})},
  '開局 4 回合研發':function(G,p,o,w,r){return r.length&&G.round<=4?bestRes(G,p,o,r):null},
  '開局 4 回合出戰後研發':function(G,p,o,w,r){return r.length&&G.round>4?bestRes(G,p,o,r):null},
};
var names=process.argv[3]?process.argv[3].split(','):Object.keys(V);
console.log('每組 '+N+' 局；基準勝率＝25%');
console.log(['策略','勝率','平均總分','平均名次','研發次','出戰次','研發得分','火盃得分','塔得分','賣牌'].join('\t'));
names.forEach(function(nm){
  var bot=mkBot(V[nm]),w=0,tot=0,rank=0,nr=0,nw=0,src={};
  for(var s=1;s<=N;s++){
    var G=R.newGame(70000+s,CFG),seat=s%4,ag=[0,1,2,3].map(function(i){return i===seat?bot:B.greedyBot});
    var resN=0,warN=0;
    R.runSync(G,ag,function(e){if(e.p===seat){if(e.ev==='research'&&e.why==='research')resN++;if(e.ev==='deploy')warN++}});
    var me=G.players[seat],t=R.total(me,G);if(G.winner===seat)w++;tot+=t;
    rank+=1+G.players.filter(function(q){return R.total(q,G)>t}).length;nr+=resN;nw+=warN;
    var so=G.stats.src[seat];for(var k in so)src[k]=(src[k]||0)+so[k];
  }
  function f(k){return ((src[k]||0)/N).toFixed(1)}
  console.log([nm,(w/N*100).toFixed(1)+'%',(tot/N).toFixed(1),(rank/N).toFixed(2),(nr/N).toFixed(1),(nw/N).toFixed(1),
    (((src.end||0)+(src.earth6||0))/N).toFixed(1),f('cup'),f('tower'),f('sell')].join('\t'));
});
