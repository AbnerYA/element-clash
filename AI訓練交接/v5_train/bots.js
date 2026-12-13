
/* 測試用機器人：random＝任意合法選擇；greedy＝簡單偏好（能出戰就出戰、能外交就外交），只是讓對局推進，不是正式 AI */
(function(root){
var R=(typeof require!=='undefined')?require('./rules.js'):root.Rules;
var brng=R.rng(987654);   /* 機器人自己的亂數，不動到對局的亂數（重播才會一致） */
function randomBot(G,y){return Math.floor(brng()*y.opts.length)}
function greedyBot(G,y){
  var o=y.opts,p=G.players[y.p],best=0,bs=-1e9;
  for(var k=0;k<o.length;k++){var x=o[k],s=brng()*0.5;
    switch(y.kind){
      case 'action': s+=x.type==='war'?6+R.CONFIG.ARMY[x.el].p+(x.lane==='keep'?10:0):x.type==='research'?5+(p.tech[x.el]%2?1:0):0;break;
      case 'trade': if(x.act==='take'){s+=x.n===1?x.gain*0.4:(p.hand.length+x.n<=6?x.n*2.2-x.pay*0.5:-5);break}
        s+=x.act==='pass'?1:x.act==='sell'?(p.hand.length>=7?x.gain:0):(p.hand.length<5?2:0);break;
      case 'tactic': s+=x.type==='none'?0:x.type==='learn'?4:x.type==='up'?3:2;break;
      case 'cup': s+=x.none?1:2;break;
      case 'wind2': s+=x.none?0:2;break;
      case 'meteor': s+=x.none?1:(x.hp<=R.CONFIG.METEOR_DMG?3+(x.tier==='inner'?1:0):(R.total(p,G)+R.CONFIG.METEOR_KILL_BONUS>=R.CONFIG.WIN?0:-5));break;
      case 'target': s+=R.total(G.players[x.p],G);break;
      case 'rsell': case 'discardDown': s+=(x.gain||0)*0.3;break;
      case 'refreshRecruit': s+=0;break;
      case 'bid': s+=x.type==='none'?1:(x.n<=x.vs+1&&x.n<=3?2+x.val*0.3-x.n*0.4:-1);break;
      default: s+=0;
    }
    if(s>bs){bs=s;best=k}}
  return best;
}
var API={randomBot:randomBot,greedyBot:greedyBot};
if(typeof module!=='undefined'&&module.exports)module.exports=API;else root.Bots=API;
})(this);

