var R=require('../engine/rules.js'), NEW=require('../engine/ai.js'), OLD=require('../engine/ai_old.js');
var name=process.argv[2], n=+process.argv[3], seed0=+process.argv[4]||40000;
var win=0, dep=0, depO=0, rd=0;
for(var g=0;g<n;g++){
  var seat=g%4, G=R.newGame(seed0+g,{});
  var ag=[0,1,2,3].map(function(i){return (i===seat?NEW:OLD).make({seed:g*4+i})});
  R.runSync(G,ag,function(y){if(y.ev==='deploy'){if(y.p===seat)dep++;else depO++}});
  if(G.winner===seat)win++; rd+=G.round;
}
console.log(name,'勝率',(win/n*100).toFixed(0)+'%（基準 25%）','出兵/局',(dep/n).toFixed(1),'對手',(depO/n/3).toFixed(1),'回合',(rd/n).toFixed(1));