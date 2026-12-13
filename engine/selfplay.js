var R=require('./rules.js'),B=require('./bots.js');
var N=+process.argv[2]||500, mode=process.argv[3]||'mix';
var errs={},rounds=[],wins=[0,0,0,0],winOrder=[0,0,0,0],timeouts=0,fail=0,src={},deploy={},tact={},skills={},destroyed=0,counters=0,undef=0;
function agents(seed){var a=[];for(var i=0;i<4;i++)a.push(mode==='random'?B.randomBot:mode==='greedy'?B.greedyBot:((seed+i)%2?B.greedyBot:B.randomBot));return a}
for(var s=1;s<=N;s++){
  var G=R.newGame(s);
  try{R.runSync(G,agents(s),function(e,G){if(e.ev){var a=R.audit(G);a.forEach(function(x){var k=x.replace(/\d+/g,'#');errs[k]=(errs[k]||0)+1})}})}
  catch(e){fail++;if(fail<4)console.log('seed',s,e.stack.split('\n').slice(0,4).join(' | '));continue}
  rounds.push(G.round);if(G.timeout)timeouts++;wins[G.winner]++;winOrder[G.players[G.winner].order-1]++;
  G.stats.src.forEach(function(o){for(var k in o)src[k]=(src[k]||0)+o[k]});
  for(var k in G.stats.deploys)deploy[k]=(deploy[k]||0)+G.stats.deploys[k];
  for(var t in G.stats.tactUse)tact[t]=(tact[t]||0)+G.stats.tactUse[t];
  G.stats.skillsTaken.forEach(function(x){skills[x]=(skills[x]||0)+1});
  destroyed+=G.stats.destroyed;counters+=G.stats.counters;undef+=G.stats.undefended;
}
var ok=N-fail;rounds.sort(function(a,b){return a-b});
console.log('模式',mode,'場數',N,'失敗',fail,'超時',timeouts);
console.log('稽核錯誤',JSON.stringify(errs));
console.log('輪數 平均',(rounds.reduce((a,b)=>a+b,0)/ok).toFixed(1),'中位',rounds[ok>>1],'最長',rounds[ok-1]);
console.log('順位勝率',winOrder.map(x=>(x/ok*100).toFixed(1)+'%').join(' '));
console.log('每局 摧毀塔',(destroyed/ok).toFixed(1),'克制',(counters/ok).toFixed(1),'無人防守',(undef/ok).toFixed(1));
console.log('分數來源(每局)',Object.keys(src).map(k=>k+':'+(src[k]/ok).toFixed(1)).join(' '));
console.log('出戰(每局)',Object.keys(deploy).map(k=>k+':'+(deploy[k]/ok).toFixed(1)).join(' '));
console.log('戰術觸發(每局)',Object.keys(tact).map(k=>R.TNAME[k]+':'+(tact[k]/ok).toFixed(2)).join(' '));
console.log('研發里程碑(每局)',Object.keys(skills).sort().map(k=>k+':'+(skills[k]/ok).toFixed(2)).join(' '));
