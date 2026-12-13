/* 地軌拆解：分別關掉 岩壁/地脈/不朽，看「只研發地」的勝率；並統計到達率與不朽得分 */
var R=require('./rules.js'),B=require('./bots.js');var N=+process.argv[2]||3000,BASE=process.argv[3]?JSON.parse(process.argv[3]):{};
function bot(G,y){if(y.kind!=='action')return B.greedyBot(G,y);var b=null;y.opts.forEach(function(x,k){if(x.type==='research'&&x.el==='earth'&&b==null)b=k});return b!=null?b:B.greedyBot(G,y)}
function run(label,off){var w=0,tot=0,reach={2:0,4:0,6:0},e6=0,e6r=[];
  for(var s=1;s<=N;s++){var cfg=Object.assign({},BASE,{X_OFF:off});var G=R.newGame(90000+s,cfg),seat=s%4,ag=[0,1,2,3].map(function(i){return i===seat?bot:B.greedyBot});
    var r6=null;R.runSync(G,ag,function(e){if(e.ev==='skill'&&e.unlock&&e.p===seat&&e.el==='earth'&&e.star===6)r6=G.round});
    var me=G.players[seat];if(G.winner===seat)w++;tot+=R.total(me,G);[2,4,6].forEach(function(k){if(me.tech.earth>=k)reach[k]++});
    e6+=(G.stats.src[seat].earth6||0);if(r6)e6r.push(r6)}
  console.log([label,(w/N*100).toFixed(1)+'%',(tot/N).toFixed(1),'到2★ '+(reach[2]/N*100|0)+'%','到4★ '+(reach[4]/N*100|0)+'%','到6★ '+(reach[6]/N*100|0)+'%','不朽每局 '+(e6/N).toFixed(1)+' 分','6★平均第 '+(e6r.length?(e6r.reduce((a,b)=>a+b,0)/e6r.length).toFixed(1):'-')+' 回合'].join('\t'))}
run('完整地軌',{});run('關掉 岩壁(2★)',{earth2:1});run('關掉 地脈(4★)',{earth4:1});run('關掉 不朽(6★)',{earth6:1});run('只剩 不朽',{earth2:1,earth4:1});
