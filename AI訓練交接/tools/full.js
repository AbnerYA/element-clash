var R=require('../engine/rules.js'),AI=require('../engine/ai.js');
var a=+process.argv[2],n=+process.argv[3],out=[];
for(var g=a;g<a+n;g++){var G=R.newGame(1000+g,{});var ag=[0,1,2,3].map(function(i){return AI.make({seed:g*4+i})});
 var st={take:[{},{},{},{}],deploy:[0,0,0,0],bids:[0,0,0,0],outbid:[0,0,0,0],claim:{},obt:{},towers:[0,0,0,0],dmg:[0,0,0,0]};
 R.runSync(G,ag,function(y){var p=y.p;
  if(y.ev==='trackTake')st.take[p][y.n]=(st.take[p][y.n]||0)+1;
  if(y.ev==='deploy')st.deploy[p]++;
  if(y.ev==='rbid'){st.bids[p]++;if(y.over!=null)st.outbid[y.over]++;if(y.pts)st.ptsBid=(st.ptsBid||0)+1}if(y.ev==='fdead'&&y.moved)st.moved=(st.moved||0)+y.moved.length;
  if(y.ev==='tactic')st.claim[y.type]=(st.claim[y.type]||0)+1;
  if(y.ev==='rcard'||y.ev==='rwin')st.claim[y.ev]=(st.claim[y.ev]||0)+1;
  if(y.ev==='destroy'||(y.ev==='fpush'&&y.to>y.from&&y.to>0))st.towers[y.att]++;if(y.ev==='fpush'){st.push=(st.push||0)+1;if(y.from<0)st.back=(st.back||0)+1}if(y.ev==='fdead')st.dead=(st.dead||0)+1;
 });
 out.push({round:G.round,winner:G.winner,order:G.order,score:G.players.map(function(p){return R.total(p,G)}),src:G.stats.src,cups:G.players.map(function(p){return p.cups}),tech:G.players.map(function(p){return p.tech}),tac:G.players.map(function(p){return p.tactics}),st:st,deploysEl:G.stats.deploys,tactUse:G.stats.tactUse,audit:R.audit(G).length});
}
require('fs').writeFileSync('full/r'+a+'.json',JSON.stringify(out));
