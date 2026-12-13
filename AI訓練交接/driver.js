<script id="game-driver">
/* =========================================================
   驅動器：把規則核心（Rules）接到畫面（UI）
   - 規則 generator 交出 ask → 真人等點擊、機器人直接選
   - 規則交出 ev → 播動畫 → 重畫畫面
   ========================================================= */
(function(){
  var R=window.Rules, H=UI.h, D=UI.data, $=function(s){return document.querySelector(s)}, $$=function(s){return document.querySelectorAll(s)};
  var AIS=[], SEAT=['bottom','right','top','left'], ME=0, G=null, pending=null, queued=null, running=false, speed=1;
  var LANE_UI={'0-1':'br','0-3':'bl','1-2':'tr','2-3':'tl'};
  var KN=function(k){return k==='all'?'四色':R.DUAL[k]?EI(R.DUAL[k][0])+'/'+EI(R.DUAL[k][1]):EI(k)};
  var EI=function(el){return '<span class="ei el-'+el+'">'+H.ic('i-'+el)+'</span>'},EN={wind:'風',earth:'地',water:'水',fire:'火'},TIERN={outer:'外塔',mid:'中塔',inner:'內塔'};
  function sleep(ms){return new Promise(function(r){setTimeout(r,ms/speed)})}
  function P(i){return G.players[i]}
  function nm(i){return P(i).order+'P'}

  /* ---------- 規則狀態 → 畫面狀態 ---------- */
  var TURNS=[],HIST=[];   /* 戰報：按回合分組；HIST＝每回合開始時各家總分 */
  function adapt(){
    var s={round:G.round,winScore:G.C.WIN,me:SEAT[ME],turn:SEAT[G.turn],players:[],lanes:{},market:{},recruit:[],deck:G.deck.length,discard:G.discard.length,
      towerCfg:G.C.TOWER,publicTactics:G.publicTactics.slice(),hand:[],handIds:[],log:[]};
    G.players.forEach(function(p){
      var towers={};R.nb(p.i).forEach(function(n){towers[SEAT[n]]=Object.assign({},p.towers[n])});
      var front=null;if(G.C.FRONT){front={};R.nb(p.i).forEach(function(n){var l=G.lanes[R.laneKey(p.i,n)];
        front[SEAT[n]]={rel:R.frontRel(l,p.i),hp:l.front.hp[p.i],max:R.frontMax(G,l,p.i),dead:l.front.dead<0?0:(l.front.dead===p.i?1:-1)}})}
      s.players.push({seat:SEAT[p.i],order:p.order,score:R.total(p,G),raw:p.score,cupPts:p.cups*G.C.CUP,hand:p.hand.length,cups:p.cups,sp:p.sp,
        tactics:p.tactics.map(function(t){return {id:t.id,lv:t.lv}}),towers:towers,front:front,frontRw:G.C.FRONT_RW,tech:Object.assign({},p.tech)});
    });
    Object.keys(G.lanes).forEach(function(k){var l=G.lanes[k],o={};
      if(G.C.FRONT){o.front={};[l.a,l.b].forEach(function(i){o.front[SEAT[i]]={rel:R.frontRel(l,i),hp:l.front.hp[i],max:R.frontMax(G,l,i),dead:l.front.dead<0?0:(l.front.dead===i?1:-1)}})}
      [l.a,l.b].forEach(function(i){o[SEAT[i]]={spent:(P(i).spent||[]).filter(function(x){return x.lane===l.key}).map(function(x){return {el:x.el,n:x.cards.length}}),crushed:l.sides[i].crushed,def:R.defenseOf(G,l,i),tok:(l.sides[i].crushed?1:0)+(P(i).tech.earth>=4&&G.C.EARTH4_MODE==='rock'?1:0),armies:l.sides[i].armies.map(function(a){return {el:a.el,n:a.n,fresh:a.tokens,id:a.id,shield:a.shield||0}})}});
      s.lanes[LANE_UI[k]]=o});
    R.ELS.forEach(function(el){s.market[el]={price:G.market[el].price,stock:G.market[el].stock.length,buy:R.buyPrice(G,P(ME),el),sell:R.sellPrice(G,P(ME),el,el),mb:R.moveOf(G,el,'buy'),ms:R.moveOf(G,el,'sell')}});
    s.army=G.C.ARMY;    s.recruit=G.recruit.map(R.elOf);s.recruitHidden=!(pending&&pending.y.p===ME)&&!(G.setupDone&&G.turn===ME);s.learnCost=R.learnCost(G,P(ME));s.bidTac=!!G.C.BID_TACTIC;s.trackEnd=G.C.TRACK_END;s.learnFirst=G.C.BID&&!P(ME).learned;
    var me=P(ME);s.hand=me.hand.map(R.kindOf);s.handIds=me.hand.slice();s.handCap=R.handCap(G);
    if(G.tracks){s.tracks={cards:{}};R.ELS.forEach(function(el){s.tracks.cards[el]=G.tracks[el].map(function(c){return c>=0?R.kindOf(c):null})});
      var myTrade=pending&&pending.y.p===ME&&pending.y.kind==='trade';s.tracks.opts=myTrade?pending.y.opts:[];s.tracks.sel=myTrade?TSEL:null}
    return s;
  }
  function render(){var keepSel=[].map.call($$('#player-hand .card.selected'),function(c){return c.dataset.id});
    UI.render(adapt());
    keepSel.forEach(function(id){var c=$('#player-hand .card[data-id="'+id+'"]');if(c)c.classList.add('selected')});
    UI.syncHand(); renderKeep(); renderFirst6(); renderSkip(); renderBid();
    var tb=$('#trade-board');if(tb){var lk=G.marketLockBy>=0&&G.marketLockBy!==ME;tb.classList.toggle('locked',lk);
      var xm=tb.querySelector('.lock-x');if(lk&&!xm){tb.insertAdjacentHTML('beforeend','<div class="lock-x"><span>封鎖</span></div>');xm=tb.querySelector('.lock-x')}
      if(xm){xm.style.display=lk?'':'none';if(lk)xm.querySelector('span').textContent=nm(G.marketLockBy)+' 後勤封鎖'}}
    if(pending&&pending.y.p===ME&&pending.y.kind==='tactic')setTimeout(function(){if(pending&&pending.y.kind==='tactic')markTactic(pending.y)},0);
    var pk=pending&&pending.y.p===ME&&PICKL[pending.y.kind],pq=$('#recruit-board .plaque');
    if(pq){pq.textContent=pk||(G.setupDone?'招募':'開局拿牌');pq.classList.toggle('flash',!!pk||!G.setupDone);$('#recruit-board').classList.toggle('special',!!pk&&pending.y.kind!=='draft')}}
  /* 6★ 得分片：還沒人到 → 顯示目前市價；被拿走 → 顯示拿走的人 */
  function renderFirst6(){R.ELS.forEach(function(el){var c=$('#tech-grid .tc[data-track="'+el+'"][data-step="6"]');if(!c)return;
    var t=c.querySelector('.f6');if(!t){t=document.createElement('span');t.className='f6';c.appendChild(t)}
    var w=G.first6[el];t.classList.toggle('taken',!!w);
    t.innerHTML=w?H.pl({seat:SEAT[w-1],order:P(w-1).order},w-1===ME)+'<small>已拿</small>':'<b>+'+G.market[el].price+'</b><small>先到</small>';
    t.title=w?'得分片已被拿走':'第一個到 6★ 的人得 '+G.market[el].price+' 分（＝目前'+EN[el]+'的市價）'})}
  /* 階段內的「跳過」按鈕：直接放在貿易／戰術面板上，不用去按下方的結束階段 */
  function renderSkip(){var y=pending&&pending.y;
    [['trade','#trade-board',G.tracks?null:'跳過貿易'],['bid','#bid-board','不出價'],['tactic','#tactic-board','不調整戰術']].forEach(function(x){var b=$(x[1]+' .phase-skip');
      var on=x[2]&&y&&y.p===ME&&y.kind===x[0];if(on&&!b){$(x[1]).insertAdjacentHTML('beforeend','<button class="tag-btn brass phase-skip" data-skip="'+x[0]+'">'+x[2]+' ›</button>')}else if(!on&&b)b.remove()})}
  function renderKeep(){G.players.forEach(function(p){var k=$('#seat-'+SEAT[p.i]+' .keep-army');if(k)k.innerHTML=p.keep.map(function(a){return H.chip({el:a.el,n:a.n})}).join('')})}
  function totals(){return G.players.map(function(p){return R.total(p,G)})}
  function curTurn(){if(!TURNS.length)TURNS.push({round:0,p:null,entries:[],start:totals()});return TURNS[TURNS.length-1]}
  function log(i,phase,html){curTurn().entries.push({i:i,ph:phase,html:html})}
  function newTurn(p){var t=curTurn();t.end=totals();if(!t.entries.length&&t.p==null)TURNS.pop();
    TURNS.push({round:G.round,p:p,entries:[],start:totals()});HIST.push({round:G.round,p:p,t:totals()})}

  /* 戰報純文字（複製用）：每回合每人一段，含得分變化與全部明細；屬性圖示換成文字 */
  function plain(h){return String(h).replace(/<span class="ei el-(\w+)"[^>]*>[\s\S]*?<\/span>/g,function(_,el){return EN[el]||el}).replace(/<br\s*\/?>/g,' ').replace(/<[^>]+>/g,'').replace(/&nbsp;/g,' ').replace(/\s+/g,' ').trim()}
  function logText(){var out=[];TURNS.forEach(function(t){if(t.p==null&&!t.entries.length)return;
      var end=t.end||totals(),d=t.p!=null&&t.start?end[t.p]-t.start[t.p]:null;
      out.push('【第 '+t.round+' 回合】'+(t.p!=null?nm(t.p)+(t.p===ME?'（你）':''):'')+(d!=null?'　'+(d>=0?'+':'')+d+' 分（總 '+end[t.p]+'）':''));
      t.entries.forEach(function(e){out.push('  '+(e.i!=null&&e.i!==t.p?nm(e.i)+' ':'')+'['+e.ph+'] '+plain(e.html))})});
    return out.join('\n')}
  /* ---------- 畫面上找元素 ---------- */
  function sideEl(laneKey,i){return $('.side[data-lane="'+LANE_UI[laneKey]+'"][data-seat="'+SEAT[i]+'"]')}
  function towerEl(def,toward,tier){return $('#seat-'+SEAT[def]+' .tower[data-flank="'+SEAT[toward]+'"][data-tier="'+tier+'"]')}
  function seatStat(i,cls){return $('#seat-'+SEAT[i]+' .stat.'+cls)||$('#seat-'+SEAT[i])}

  /* ---------- 事件 → 動畫 ---------- */
  var phaseName={war:'開戰',trade:'貿易',recruit:'招募',bid:'研發',prep:G0prep(),action:'出戰'};function G0prep(){return '戰術'}
  async function onEv(e){window.__lastEv=JSON.stringify(e);
    var A=UI.anim, mine=e.p===ME;
    switch(e.ev){
    case 'turn': newTurn(e.p); render(); await A.banner(e.p===ME?'輪到你了':nm(e.p)+' 的回合','第 '+e.round+' 回合');
      break;
    case 'phase': UI.setPhase(e.ph); await sleep(mine?150:350); break;
    case 'deploy':{var lk=e.lane==='keep'?null:e.lane;
      log(e.p,'出戰','出戰 '+EI(e.el)+' 到'+(lk?'戰線（攻 '+nm(R.opp(G.lanes[lk],e.p))+'）':'主堡')+'。');
      if(mine&&lk){$$('#player-hand .card').forEach(function(c){c.classList.remove('selected')});
        var from=$('#control');render();var side=sideEl(lk,e.p);var ch=side&&side.lastElementChild;
        if(ch){await A.fly(from,side,H.card(e.el),'card',{ms:450,arc:-60,end:.4,fade:true});UI.fx(ch,'drop');A.burst(ch,e.el)}}
      else{var src=$('#seat-'+SEAT[e.p]);render();var s2=lk?sideEl(lk,e.p):$('#seat-'+SEAT[e.p]+' .keep-army');var c2=s2&&s2.lastElementChild;
        if(c2){await A.fly(src,s2,H.card(e.el),'card',{ms:450,arc:-40,end:.4,fade:true});UI.fx(c2,'drop');A.burst(c2,e.el)}}
      await sleep(350);break;}
    case 'tacticFire': A.float(seatStat(e.p,'sp'),D.TACTICS[e.id].n+D.ROMAN[e.lv-1],'word');log(e.p,'出戰','觸發戰術【'+D.TACTICS[e.id].n+' '+D.ROMAN[e.lv-1]+'】。');await sleep(650);break;
    case 'strike':{var sd=sideEl(e.lane,e.p);if(sd)sd.querySelectorAll('.chip').forEach(function(c){UI.fx(c,'score')});
      log(e.p,'開戰','打 '+nm(e.def)+'：武力 '+e.power+' − 防禦 '+e.shield+' ＝ '+e.dmg+' 傷害。');await sleep(250);break;}
    case 'fhit':{var fb=$('#seat-'+SEAT[e.def]+' .fbar[data-flank="'+SEAT[e.att]+'"]');var flk=e.lane,ffrom=e.kind==='army'?sideEl(flk,e.att):$('#seat-'+SEAT[e.att]);
      if(fb&&ffrom){var fel=e.kind==='meteor'?'fire':(ffrom.querySelector('.chip')?ffrom.querySelector('.chip').dataset.el:'fire');await A.fly(ffrom,fb,'<span class="orb el-'+fel+'"></span>','',{ms:420,arc:-30,end:1.2})}
      render();fb=$('#seat-'+SEAT[e.def]+' .fbar[data-flank="'+SEAT[e.att]+'"]');if(fb){UI.fx(fb,'shake');A.float(fb,'−'+e.dmg,'dmg')}await sleep(380);break}
    case 'fpush':{var NM=['外塔','內塔','主堡'];render();var fb2=$('#seat-'+SEAT[e.def]+' .fbar[data-flank="'+SEAT[e.att]+'"]');
      var msg=e.to>e.from&&e.to>0?'推過 '+nm(e.def)+' 的'+NM[e.to-1]+(e.rw?'，首次 +'+e.rw:''):'打退 '+nm(e.def)+'，前線退回';
      log(e.att,'開戰',msg+'。');A.float(fb2||$('#view-game'),e.rw?'+'+e.rw:'推進！',e.rw?'gain':'word');if(e.rw)A.float(seatStat(e.att,'score'),'+'+e.rw,'gain');await sleep(650);break}
    case 'fdead': log(e.att,'開戰','攻破 '+nm(e.def)+' 的主堡！這條線關閉'+(e.moved&&e.moved.length?'，剩下的軍隊移到另一條線（'+e.moved.map(function(m){return EI(m.el)+m.n+'片'+(m.merge?'疊加':'')}).join('、')+'）':'')+'。');A.float($('#seat-'+SEAT[e.def])||$('#view-game'),'主堡崩潰！','word');render();await sleep(800);break;
    case 'fheal': A.float($('#seat-'+SEAT[e.p]+' .fbar')||$('#view-game'),'修復','gain');log(e.p,'出戰','築壘：血條回到 '+e.hp+'。');render();await sleep(400);break;
    case 'hit':{var t=towerEl(e.def,e.att,e.tier);if(!t)break;
      var lk2=R.laneKey(e.att,e.def),from2=e.kind==='army'?sideEl(lk2,e.att):$('#seat-'+SEAT[e.att]);
      var elc=e.kind==='meteor'?'fire':(from2&&from2.querySelector('.chip')?from2.querySelector('.chip').dataset.el:'fire');
      await A.fly(from2||t,t,'<span class="orb el-'+elc+'"></span>','',{ms:420,arc:-30,end:1.2});
      UI.fx(t,'hit');A.burst(t,elc);A.float(t,'−'+e.dmg,'dmg');render();await sleep(300);break;}
    case 'destroy':{var t2=towerEl(e.def,e.att,e.tier);if(t2){UI.fx(t2,'crumble');A.float(t2,'摧毀！','word')}
      log(e.att,'開戰','摧毀 '+nm(e.def)+' 的'+TIERN[e.tier]+' +'+G.C.TOWER[e.tier].rw+'，抽 1 張。');await sleep(500);render();
      A.float(seatStat(e.att,'score'),'+'+G.C.TOWER[e.tier].rw,'gain');await sleep(500);break;}
    case 'crush': A.float(sideEl(e.lane,e.p)||$('#view-game'),'擊潰！','word');log(e.p,'開戰','擊潰這條戰線，防禦 +1。');render();await sleep(600);break;
    case 'overflow': A.float(seatStat(e.def,'score'),'−'+e.n,'dmg');log(e.att,'開戰','溢出 '+e.n+' 扣 '+nm(e.def)+' 分。');render();await sleep(400);break;
    case 'tokenCheck': await judge(e); break;
    case 'counter':{var self=G.C.COUNTER_SELF,sv=sideEl(e.lane,self?e.p:e.def),vc=sv&&sv.querySelector('.chip');A.float(sideEl(e.lane,e.p)||$('#view-game'),self?'克制！+1 片':'克制！','word');
      if(vc){UI.fx(vc,self?'score':'hit');if(!self)A.burst(vc,'fire')}log(e.p,'開戰','克制 '+nm(e.def)+' 的軍隊，'+(self?'自己這支 +1 片':'對方 −1 片')+'。');await sleep(700);render();break;}
    case 'borrow': log(e.p,'戰術',e.from<0?'使用場上【'+D.TACTICS[e.id].n+'】I，付 1 分（卡上累積 '+e.pot+' 分）。':'借用 '+nm(e.from)+' 的【'+D.TACTICS[e.id].n+'】'+D.ROMAN[e.lv-1]+'，付 '+e.cost+' 分。');render();break;
    case 'lendNo': log(e.p,'戰術','拒絕借出【'+D.TACTICS[e.id].n+'】給 '+nm(e.from)+'。');break;
    case 'tacPot': log(e.p,'戰術','學走【'+D.TACTICS[e.id].n+'】，拿走卡上累積的 '+e.n+' 分。');render();break;
    case 'rbid':{var rb=$('#bid-cards .rc[data-slot="'+e.slot+'"]');log(e.p,'研發','出價 '+e.n+' 張'+(e.ext!=null?'（多出 '+e.ext+'）':'')+' → 研發卡 #'+G.rdisp[e.slot].id+(e.over!=null?'，搶下 '+nm(e.over)+(e.lost?' 的標（他的 '+e.lost+' 張轉成多出資源）':'（退回 '+e.back+' 張）'):'')+'。');render();
      rb=$('#bid-cards .rc[data-slot="'+e.slot+'"]');if(rb){UI.fx(rb,'score');A.float(rb,e.over!=null?'搶標！':'出價 ×'+e.n,'word')}await sleep(650);break}
    case 'rlose':{var rl=$('#bid-cards .rc[data-slot="'+e.slot+'"]');log(e.p,'研發','出價 '+e.n+' 張搶研發卡 #'+G.rdisp[e.slot].id+'，沒贏 '+nm(e.vs)+'，收回。');if(rl)A.float(rl,'沒搶到','dmg');render();await sleep(650);break}
    case 'frontIncome': A.float(seatStat(e.p,'score'),'+'+e.n,'gain');log(e.p,'回合','推線收入 +'+e.n+' 分。');render();await sleep(450);break;
    case 'spentBack': log(e.p,'回合','上回合用完的 '+e.n+' 張牌放回貿易軌。');render();await sleep(300);break;
    case 'rrefill': render();await sleep(300);break;
    case 'rwin': log(e.p,'研發','得標研發卡 #'+e.id+'（'+rdesc(e.id)+'）。');A.float(seatStat(e.p,'score'),'得標 #'+e.id,'word');render();await sleep(550);break;
    case 'rclaim': break;
    case 'rcup': A.float(seatStat(e.p,'cup'),'+火盃','gain');render();await sleep(350);break;
    case 'sp': A.float(seatStat(e.p,'sp'),'+'+e.n,'sp');if(e.why)log(e.p,'戰術點',e.why+'：戰術點 +'+e.n+'。');render();await sleep(350);break;
    case 'rpt': A.float(seatStat(e.p,'score'),'+'+e.n,'gain');log(e.p,'研發','研發卡獎勵 +'+e.n+' 分。');render();await sleep(350);break;
    case 'undefended':{log(e.p,'開戰','對面無人防守，從貿易軌拿 1 張。');var rc=$('#recruit-board .card');
      if(rc&&!mine)await A.fly(rc,$('#seat-'+SEAT[e.p]),H.card(R.elOf(e.card)),'card',{ms:450,end:.5,fade:true});render();await sleep(200);break;}
    case 'research':{log(e.p,'研發','研發軌 '+EI(e.el)+' '+e.from+'★ → '+e.to+'★。');
      await A.research(SEAT[e.p],e.el,e.from,e.to).catch(function(){});render();break;}
    case 'skill': if(e.unlock){log(e.p,'研發','獲得【'+e.sk+'】'+(e.star===6?'，+6 分':'')+'。');if(!mine){A.float(seatStat(e.p,'score'),e.sk,'word');await sleep(500)}}
      else {A.float(seatStat(e.p,'cup'),e.sk,'word');log(e.p,'技能','【'+e.sk+'】發動。');await sleep(500)} render();break;
    case 'first6':{var c6=$('#tech-grid .tc[data-track="'+e.el+'"][data-step="6"] .f6');if(c6){UI.fx(c6,'score');A.float(c6,'+'+e.n,'gain')}
      log(e.p,'研發','第一個到 '+EI(e.el)+' 5★，拿走得分片 +'+e.n+'（當時市價）。');render();await sleep(700);break;}
    case 'cup': A.float(seatStat(e.p,'cup'),'火盃 ×2','word');log(e.p,'開戰','用掉 1 份火盃，1 片武力 ×2。');render();await sleep(400);break;
    case 'keepScore': A.float(seatStat(e.p,'score'),'+'+e.n,'gain');log(e.p,'開戰','主堡換分 +'+e.n+'。');render();await sleep(350);break;
    case 'buy': A.float($('#trade-board .mkt[data-el="'+e.el+'"]'),e.free?'免費':'−'+e.price,'gain');log(e.p,'貿易',(e.free?'免費':'花 '+e.price+' 分')+'買入 '+EI(e.el)+'。');render();await sleep(400);break;
    case 'hold': log(e.p,'出戰','堅守：本軍防禦片 '+e.n+' 枚。');render();await sleep(350);break;
    case 'holdEnd': A.float(seatStat(e.p,'score'),'+'+e.n,'gain');log(e.p,'出戰','堅守軍隊離場 +'+e.n+' 分。');render();await sleep(350);break;
    case 'holdGive': log(e.p,'出戰','把 '+e.n+' 枚防禦片交給 '+nm(e.to)+' 的軍隊。');render();await sleep(350);break;
    case 'trackTake': A.float($('#trade-board .trk-el[data-pick="'+e.el+'"]'),e.n===1?'+'+e.gain:e.pay?'−'+e.pay:'免費','gain');
      log(e.p,'貿易','從 '+EI(e.el)+' 軌拿 '+e.n+' 張'+(e.n===1?'，+'+e.gain+' 分':'，付 '+(e.pay||0)+' 分')+'。');render();await sleep(450);break;
    case 'sellBack': A.float($('#trade-board .trk-el[data-pick="'+e.el+'"]'),'+'+e.gain,'gain');
      log(e.p,'貿易',(e.why==='bid'?'得標賣出 ':'手牌超過上限，賣出 ')+KN(R.kindOf(e.card))+' 放回 '+EI(e.el)+' 軌，+'+e.gain+' 分。');render();await sleep(400);break;
    case 'sell': A.float($('#trade-board .mkt[data-el="'+e.as+'"]'),'+'+e.gain,'gain');log(e.p,'貿易','賣出 '+EI(e.el)+''+(e.as!==e.el?'（當'+EI(e.as)+'）':'')+' +'+e.gain+'。');render();await sleep(400);break;
    case 'restock': log(e.p,'貿易',EI(e.el)+'庫存用完，補回 '+e.n+' 張。');render();break;
    case 'refresh': log(e.p,'貿易','重刷招募區。');render();break;
    case 'price': render();UI.fx($('#trade-board .mkt[data-el="'+e.el+'"] .price'),'score');break;
    case 'take': render();if(!mine)await sleep(200);break;
    case 'tactic': log(e.p,'戰術',{up:'升級',learn:'學會',swap:G.C.BID_TACTIC?'替換為':'轉升為'}[e.type]+'【'+D.TACTICS[e.id].n+' '+D.ROMAN[e.lv-1]+'】。');A.float(seatStat(e.p,'sp'),D.TACTICS[e.id].n,'word');render();await sleep(500);break;
    case 'noTarget': log(e.p,'出戰','【'+D.TACTICS[e.tac].n+'】沒有手上有牌的對手，沒有效果。');break;
    case 'plunderHit': A.float(seatStat(e.from,'score'),'−'+e.n,'dmg');log(e.p,'出戰','劫掠：'+nm(e.from)+' 扣 '+e.n+' 分。');render();await sleep(350);break;
    case 'plunderGain': A.float(seatStat(e.p,'score'),'+'+e.n,'gain');log(e.p,'出戰','劫掠：自己 +'+e.n+' 分。');render();await sleep(350);break;
    case 'steal': A.float(seatStat(e.from,'score'),'−'+e.n,'dmg');log(e.p,'出戰','從 '+nm(e.from)+' 盜 '+e.n+' 分。');render();await sleep(350);break;
    case 'discard': A.float(seatStat(e.p,'cards'),'−'+e.n,'dmg');log(e.by,'出戰',nm(e.p)+' 棄 '+e.n+' 張手牌。');render();await sleep(350);break;
    case 'stealCard': A.float(seatStat(e.from,'cards'),'−1','dmg');log(e.p,'出戰','拿走 '+nm(e.from)+' 1 張手牌。');render();await sleep(350);break;
    case 'heal': A.float(towerEl(e.p,e.toward,e.tier)||$('#view-game'),'修復','gain');render();await sleep(400);break;
    case 'ambush': log(e.p,'出戰','伏擊 '+nm(e.owner)+' 的軍隊 −1 片'+(e.moved?'，搬到自己軍隊':'')+'。');render();await sleep(400);break;
    case 'lockSkip': log(e.p,'貿易','市場被 '+nm(e.by)+' 封鎖，不能貿易。');render();if(e.p===ME){var tb2=$('#trade-board');if(tb2)A.float(tb2,'市場封鎖','dmg')}await sleep(700);break;
    case 'lock': log(e.p,'出戰','封鎖市場到他的下回合。');render();break;
    case 'rally': case 'drillCost': render();break;
    case 'setupDone': render();break;
    case 'end':{var cur=curTurn();cur.end=totals();render();$('#coach').classList.remove('show');
      await UI.anim.banner(G.winner===ME?'勝利！':nm(G.winner)+' 獲勝','第 '+G.round+' 回合 · 先達 '+G.C.WIN+' 分');showEnd();break;}
    default: render();
    }
  }

  /* ---------- 新軍隊判定演出：戰線發光 → 判定卡（我方屬性 ➜ 對面）→ 結果 ---------- */
  function elIc(el){return '<span class="jel el-'+el+'">'+H.ic('i-'+el)+'</span>'}
  async function judge(e){
    var lane=$('#lane-'+LANE_UI[e.lane]),side=sideEl(e.lane,e.p),chip=side&&side.querySelector('.chip[data-el="'+e.el+'"]');
    if(!lane)return;
    var RES={counter:['克制！','剋 '+EI(R.BEATS[e.el])+'：'+(G.C.COUNTER_SELF?'自己這支 +1 片':'對方那支 −1 片'),'good'],
      immune:['被擋下','對方的'+EI(R.BEATS[e.el])+'軍受鼓舞保護，不會被克制','mute'],
      undefended:['無人防守！',e.after?'對面的軍隊被打光了，從貿易軌拿 1 張':'對面沒有軍隊，從貿易軌拿 1 張','good'],
      none:['沒有克制','對面沒有 '+EI(R.BEATS[e.el])+' 軍','mute']}[e.result];
    var foe=e.result==='undefended'?'<span class="jempty">空</span>':e.foeEls.map(function(x){return '<span class="'+(x===R.BEATS[e.el]&&e.result!=='none'?'jhit':'')+'">'+elIc(x)+'</span>'}).join('');
    lane.classList.add('judging');if(chip)chip.classList.add('judging');
    var g=$('#view-game').getBoundingClientRect(),r=lane.getBoundingClientRect(),y=Math.max(g.height*.18,Math.min(g.height*.78,r.top-g.top+r.height/2));
    var d=document.createElement('div');d.className='judge '+RES[2];d.style.top=y+'px';
    d.innerHTML='<div class="jh">'+H.pl({seat:SEAT[e.p],order:P(e.p).order},e.p===ME)+' 新軍隊判定'+(e.left>0?'<small>（還剩 '+e.left+' 枚標記）</small>':'')+'</div>'+
      '<div class="jb">'+elIc(e.el)+'<span class="jarr">➜</span><span class="jfoe">'+foe+'</span></div>'+
      '<div class="jr">'+RES[0]+'</div><div class="js">'+RES[1]+'</div>';
    $('#fx-layer').appendChild(d);
    var hold=e.result==='none'||e.result==='immune'?900:1500;
    await d.animate([{opacity:0,transform:'translate(-50%,-50%) scale(.7)'},{opacity:1,transform:'translate(-50%,-50%) scale(1)',offset:.12},
      {opacity:1,transform:'translate(-50%,-50%) scale(1)',offset:.85},{opacity:0,transform:'translate(-50%,-60%) scale(.96)'}],{duration:hold/speed+400,easing:'ease-out',fill:'forwards'}).finished.catch(function(){});
    d.remove();lane.classList.remove('judging');if(chip)chip.classList.remove('judging');
    if(e.result==='none')log(e.p,'開戰','新軍隊判定：沒有可克制的軍隊。');
    else if(e.result==='immune')log(e.p,'開戰','新軍隊判定：對方受鼓舞保護，未克制。');
  }

  /* ---------- 機器人（第 4 步會換成正式 AI） ---------- */
  function bot(y){var o=y.opts,p=P(y.p),best=0,bs=-1e9;
    for(var k=0;k<o.length;k++){var x=o[k],s=Math.random()*.5;
      if(y.kind==='action')s+=x.type==='war'?6+G.C.ARMY[x.el].p+(x.lane==='keep'?10:0):x.type==='research'?5:0;
      else if(y.kind==='trade')s+=x.act==='pass'?1:x.act==='sell'?(p.hand.length>=7?x.gain:0):(p.hand.length<5?2:0);
      else if(y.kind==='tactic')s+=x.type==='none'?0:x.type==='learn'?4:x.type==='up'?3:2;
      else if(y.kind==='cup'||y.kind==='wind2')s+=x.none?0:2;
      else if(y.kind==='meteor')s+=x.none?1:(x.hp<=G.C.METEOR_DMG?3+(x.tier==='inner'?1:0):-5);
      else if(y.kind==='target')s+=R.total(P(x.p),G);
      if(s>bs){bs=s;best=k}}
    return best}

  /* ---------- 真人輸入 ---------- */
  function ask(y){return new Promise(function(res){pending={y:y,res:res};renderSkip();prompt(y)})}
  function answer(k){var p=pending;pending=null;actionChoice=null;var tbp=$('#trade-board');if(tbp){tbp.classList.remove('picking');var tpq=tbp.querySelector('.plaque');if(tpq){tpq.textContent='貿易';tpq.classList.remove('flash')}}var rb=$('#recruit-board');if(rb)rb.classList.remove('has-sel');$('#sheet-confirm').style.display='';$('#sheet-confirm').textContent='確認';$('#sheet-confirm').disabled=false;$$('.blink').forEach(function(n){n.classList.remove('blink')});$('#view-game').classList.remove('picking');renderSkip();UI.closeSheet();$('#coach').classList.remove('show');p.res(k)}
  function openSheet(m){var bs=$('#bottom-sheet');bs.dataset.mode=m;bs.classList.remove('mini');
    if(!$('#sheet-mini')){var bt=document.createElement('button');bt.id='sheet-mini';bt.className='btn ghost sm';bt.textContent='隱藏 ▾';bs.appendChild(bt);
      bt.addEventListener('click',function(ev){ev.stopPropagation();var on=bs.classList.toggle('mini');bt.textContent=on?'展開 ▴':'隱藏 ▾'})}
    $('#sheet-mini').textContent='隱藏 ▾';UI.openSheet()}
  function coach(txt,anchor){var c=$('#coach');c.className='show';c.innerHTML=txt;var a=$(anchor||'#control');c.style.top=(a.getBoundingClientRect().top-$('#view-game').getBoundingClientRect().top-c.offsetHeight-8)+'px';c.classList.add('down')}
  function guideOn(sel){$$('.guide').forEach(function(n){n.classList.remove('guide')});$$(sel).forEach(function(n){n.classList.add('guide')})}
  /* 通用選單：用 pane-target 的版面 */
  window.__choose=function(){return choose.apply(null,arguments)};
  function choose(title,desc,labels,def){
    def=def||0;
    $('#target-title').textContent=title;$('#target-desc').innerHTML=desc||'';
    $('#target-options').innerHTML=labels.map(function(l,k){return '<button class="pick sm'+(k===def?' selected':'')+'" data-k="'+k+'">'+l+'</button>'}).join('');
    openSheet('target');$('#coach').classList.remove('show');
    $('#sheet-confirm').textContent='確認';$('#sheet-confirm').disabled=false;
  }
  /* 火盃預覽：每個選項加倍後的武力與傷害變化 */
  function cupPreview(o){var me=P(ME);
    return o.map(function(x){if(x.none)return {gain:0};
      if(!x.lane){var a=me.keep.filter(function(k){return k.id===x.army})[0],v=a?R.powerOf(G,me,a,null):0;return {v:v,gain:v,keep:true,where:'主堡'}}
      var lane=G.lanes[x.lane],foe=R.opp(lane,ME),arm=lane.sides[ME].armies.filter(function(a){return a.n>0}),sum=0,v=0;
      arm.forEach(function(a){var p=R.powerOf(G,me,a,null);sum+=p;if(a.id===x.army)v=p});
      var def=Math.max(0,R.defenseOf(G,lane,foe)-(me.tech.wind>=R.STAR_AT[2]?1:0)),d0=Math.max(0,sum-def),d1=Math.max(0,sum+v-def);
      return {v:v,d0:d0,d1:d1,gain:d1-d0,where:{bl:'左線',br:'右線',tl:'左上',tr:'右上'}[LANE_UI[x.lane]]}})}
  function armyLabel(x){return '<b>'+EI(x.el)+'軍</b><span>'+(x.lane?(LANE_UI[x.lane]&&{bl:'左線',br:'右線',tl:'左上',tr:'右上'}[LANE_UI[x.lane]]):'主堡')+'</span>'}
  function prompt(y){
    var o=y.opts;
    switch(y.kind){
    case 'draft': case 'recruit': case 'undefended': case 'musterPick': case 'keepPick': case 'floodPick':
      if(G.tracks&&y.kind!=='draft'&&y.kind!=='recruit'){trackPickPrompt(y);break}
      UI.setFocus(y.kind==='draft'?'prep':(G.C.BID?'recruit':'prep'));guideOn('#recruit-board .card:not(.empty)');
      coach({draft:'開局拿牌：選 2 張',recruit:'選 2 張',undefended:'無人防守：抽 1 張',musterPick:'徵召：拿 1 張',keepPick:'嵐座：拿 1 張',floodPick:'洪流：拿 1 張'}[y.kind]);
      if(queued!=null&&(y.kind==='recruit'||y.kind==='draft')){var q=G.recruit.indexOf(queued);queued=null;if(q>=0){answer(q);break}}
      if(PICKN[y.kind]){$('#view-game').classList.add('picking');render();syncPick(Math.min(PICKN[y.kind],G.recruit.length))}
      break;
    case 'tactic': UI.setFocus('tactic');   /* 出戰前：有戰術點就問要不要調整戰術 */
      markTactic(y);break;
    case 'trade': UI.setFocus('trade'); if(G.tracks){TSEL=null;render();coach('點一條軌最左邊的牌')}else UI.guide(); break;
    case 'trackPick': case 'towerDraw': case 'undefended': case 'musterPick': case 'keepPick': case 'floodPick': case 'earth4Pick':
      trackPickPrompt(y);break;
    case '__x':
      if(!G.tracks)break;UI.setFocus('trade');$('#trade-board').classList.add('picking');
      var pq=$('#trade-board .plaque');if(pq){pq.textContent=TPL[y.kind]||'拿牌';pq.classList.add('flash')}
      o.forEach(function(x){var b=$('#trade-board .trk-el[data-pick="'+x.el+'"]');if(b)b.classList.add('guide','blink')});
      coach((TPL[y.kind]||'拿牌')+'：點一條軌，拿最便宜那張');break;
    case 'rsell': choose('得標：賣出 1 張','出價的牌全部放回軌道，其中 1 張賣出（格子價）',o.map(function(x){return '<b>'+KN(x.kind)+'</b><span>+'+x.gain+' 分</span>'}),o.reduce(function(b,x,k){return x.gain>o[b].gain?k:b},0));break;
    case 'bid': UI.setFocus('bid'); UI.guide(); break;
    case 'plunderMode': choose('劫掠 III','二選一',['<b>'+nm(o[0].q)+' −4</b><span>扣對手分數</span>','<b>自己 +4</b><span>加自己分數</span>']);break;
    case 'rpick': (function(){var me=P(ME),ok={};o.forEach(function(x){ok[x.els[0]]=ok[x.els[1]]=1});
      var NN=y.n||2;$('#target-title').textContent='研發卡：任選 +'+NN;
      $('#target-desc').innerHTML='點 '+NN+' 下分配格數，同一軌可以點多下';
      $('#target-options').innerHTML=R.ELS.map(function(el){var t=me.tech[el],full=t>=G.C.TRACK_END;
        return '<button class="pick sm rp'+(full?' off':'')+'" data-el="'+el+'" data-n="0"'+(full?' disabled':'')+'><b>'+EI(el)+' '+EN[el]+'</b><span class="rpv">'+t+' 格</span></button>'}).join('');
      $('#sheet-confirm').disabled=true;openSheet('target')})();break;
    case 'action': UI.guide();
      if(o.length===1){$('#phase-bar [data-act="skip"]').classList.add('guide','blink');coach('沒有 3 張同色，按「結束階段」')}break;
    case 'discardDown': $('#sheet-discard-cards').innerHTML=P(ME).hand.map(function(c,k){return H.card(R.kindOf(c),' data-k="'+k+'"'+(G.tracks?' data-gain="+'+o[k].gain+'"':''))}).join('');
      $('#bottom-sheet .pane-discard .sheet-desc').innerHTML='目前 '+P(ME).hand.length+' 張，上限 '+R.handCap(G)+' 張。'+(G.tracks?'點 1 張賣回軌道（格子價）。':'點 1 張棄置。');openSheet('discard');break;
    case 'cup': (function(){var cp=cupPreview(o),best=0;
      cp.forEach(function(c,k){if(k&&c.gain>(best?cp[best].gain:0))best=k});
      choose('使用火盃？','1 片武力 ×2（每個開戰階段最多 1 份）。預設選加倍後多最多的一支。',o.map(function(x,k){var c=cp[k];
        return x.none?'<b>不使用</b><span>留著 +3 分</span>':'<b>'+EI(x.el)+'軍 '+c.v+'→'+(c.v*2)+'</b><span>'+c.where+' · '+(c.keep?'+'+c.gain+' 分':'傷害 '+c.d0+'→'+c.d1)+'</span>'}),best)})();break;
    case 'floodDiscard': choose('洪流：從棄牌堆拿 1 張','選一種屬性（棄牌堆裡有的）',o.map(function(x){return '<b>'+EI(x.el)+'</b>'}));break;
    case 'tacBorrow': {var me=P(ME),own=me.tactics.map(function(t){return D.TACTICS[t.id].n+D.ROMAN[t.lv-1]}).join('、');
      choose('出戰：用哪個戰術？','三選一：自己的戰術／場上戰術（I 階，付 1 分，分數留在卡上給學走的人）／借他人戰術（照對方階數付分，對方要同意）',o.map(function(x){
        if(x.src==='own')return own?'<b>自己戰術</b><span>'+own+'</span>':'<b>跳過</b><span>不用戰術</span>';
        if(x.src==='pub')return '<b>場上【'+D.TACTICS[x.id].n+'】I</b><span>付 1 分'+(x.pot?'・卡上已有 '+x.pot+' 分':'')+'</span>';
        return '<b>借 '+nm(x.q)+'【'+D.TACTICS[x.id].n+'】'+D.ROMAN[x.lv-1]+'</b><span>付 '+x.cost+' 分給 '+nm(x.q)+'</span>'}));break}
    case 'lendOK': choose(nm(y.from)+' 想借你的戰術','【'+D.TACTICS[y.id].n+'】'+D.ROMAN[y.lv-1]+'，付你 '+y.cost+' 分'+(y.foe===ME?'（他這支軍隊是打你）':y.foe>=0?'（打 '+nm(y.foe)+'）':''),['<b>同意</b><span>收 '+y.cost+' 分</span>','<b>拒絕</b><span>他可以改借別張</span>']);break;
    case 'strikeOrder': choose('開戰：先打哪條線？','',o.map(function(x){var me=P(ME);
        if(x.lane==='keep')return '<b>主堡換分</b><span>主堡軍隊</span>';
        var l=G.lanes[x.lane],foe=R.opp(l,ME),sum=0;l.sides[ME].armies.forEach(function(a){if(a.n>0)sum+=R.powerOf(G,me,a,null)});
        var def=Math.max(0,R.defenseOf(G,l,foe)-(me.tech.wind>=R.STAR_AT[2]?1:0)),dm=Math.max(0,sum-def),hp=l.front?l.front.hp[foe]:0;
        return '<b>打 '+nm(foe)+'</b><span>傷害 '+dm+' ／ 血 '+hp+(dm>=hp?' ・推得掉':' ・差 '+(hp-dm))+'</span>'}));break;
    case 'wind2': choose('迴風：再跑分一次','選 1 支軍隊再消耗 1 片打一次',o.map(function(x){return x.none?'<b>不使用</b>':armyLabel(x)}));break;
    case 'meteor': choose('火隕：回合結束前，用掉 1 份火盃？',G.C.FRONT?'對一條戰線上對方的血條造成 6 傷害；打穿再 +2 分':'對左右鄰居朝向你的最外塔造成 6 傷害；摧毀塔再 +2 分',o.map(function(x){return x.none?'<b>不使用</b>':G.C.FRONT?'<b>打 '+nm(x.def)+'</b><span>他的血條 '+x.hp+'</span>':'<b>'+nm(x.def)+' '+TIERN[x.tier]+'</b><span>'+P(x.def).towers[x.toward][x.tier]+' HP</span>'}));break;
    case 'refreshRecruit': choose('市場補貨','你買走了最後一張，要重刷招募區嗎？',['<b>不重刷</b>','<b>重刷</b><span>5 張換新</span>']);break;
    case 'tacticOrder': choose('戰術觸發順序','兩張戰術都會觸發，選先後',o.map(function(x){var t=P(ME).tactics;return '<b>'+D.TACTICS[t[x[0]].id].n+' → '+D.TACTICS[t[x[1]].id].n+'</b>'}));break;
    case 'target': (function(){var tl=(P(ME).tactics.filter(function(t){return t.id===y.tac})[0]||{lv:1}).lv,TD=D.TACTICS[y.tac];
      choose(TD.n+' '+['Ⅰ','Ⅱ','Ⅲ'][tl-1]+'：選目標對手','<b class="tg-fx">'+((TD.full&&TD.full[tl-1])||TD.lv[tl-1])+'</b>',o.map(function(x){var q=P(x.p);return H.pl({seat:SEAT[x.p],order:q.order})+'<span>'+R.total(q,G)+' 分 · '+q.hand.length+' 張</span>'}))})();break;
    case 'rclaim': render();UI.setFocus&&UI.setFocus('bid');(function(){var wid=o[0].id,wk=-1;G.rdisp.forEach(function(x,k){if(x&&x.id===wid)wk=k});var ts=$$('#bid-cards .tac-slot');if(wk>=0&&ts[wk<2?0:1])ts[wk<2?0:1].classList.add('won');})();coach('你得標 #'+o[0].id+'：四選一');(function(){var me=P(ME),rc=R.RCARDS[o[0].id];
      choose('得標：四選一','研發卡效果、學對應戰術、升級，或替換同階',o.map(function(x){
        if(x.type==='card')return '<b>研發卡 #'+x.id+'</b><span>'+rdesc(x.id)+(x.ns!=null?(x.ns?'＋賣 '+x.ns+' 張 約 +'+x.sv+' 分':''):'')+'</span>';
        var sv=x.ns!=null?(x.ns?'＋賣 '+x.ns+' 張 約 +'+x.sv+' 分':'（不賣）'):(y.sell?'＋賣出 +'+y.sell+' 分':'');
        if(x.type==='learn')return '<b>學【'+D.TACTICS[x.id].n+'】</b><span>新戰術 Ⅰ'+sv+'</span>';
        if(x.type==='up')return '<b>升級【'+D.TACTICS[x.id].n+'】</b><span>'+D.ROMAN[x.lv-2]+' → '+D.ROMAN[x.lv-1]+sv+'</span>';
        return '<b>【'+D.TACTICS[x.mine].n+'】換成【'+D.TACTICS[x.id].n+'】</b><span>維持 '+D.ROMAN[x.lv-1]+sv+'</span>'}))})();break;
    case 'rextra': render();UI.setFocus&&UI.setFocus('bid');choose((y.why==='out'?'被搶標':'得標')+'：多出資源 '+y.n+' 張','花 2 張學新戰術、花 1 張升級或替換同階；不用的全部賣出',o.map(function(x){
        if(x.type==='done')return '<b>全部賣出</b><span>'+x.n+' 張 約 +'+x.sv+' 分</span>';
        if(x.type==='learn')return '<b>學【'+D.TACTICS[x.id].n+'】</b><span>花 2 張</span>';
        if(x.type==='up')return '<b>升級【'+D.TACTICS[x.id].n+'】</b><span>'+D.ROMAN[x.lv-2]+' → '+D.ROMAN[x.lv-1]+'・花 1 張</span>';
        return '<b>【'+D.TACTICS[x.mine].n+'】換成【'+D.TACTICS[x.id].n+'】</b><span>維持 '+D.ROMAN[x.lv-1]+'・花 1 張</span>'}),0);break;
    case 'outbidTac': choose('被搶標：選一個補償','你的 '+y.n+' 張出價牌要放回貿易軌。賣出其中最高價 1 張，或改學對應戰術、升級、替換同階（不賣）。',o.map(function(x){
        if(x.type==='sell')return '<b>賣出 1 張</b><span>+'+x.gain+' 分（最高價那張）</span>';
        if(x.type==='learn')return '<b>學【'+D.TACTICS[x.id].n+'】</b><span>新戰術 Ⅰ</span>';
        if(x.type==='up')return '<b>升級【'+D.TACTICS[x.id].n+'】</b><span>'+D.ROMAN[x.lv-2]+' → '+D.ROMAN[x.lv-1]+'</span>';
        return '<b>【'+D.TACTICS[x.mine].n+'】換成【'+D.TACTICS[x.id].n+'】</b><span>維持 '+D.ROMAN[x.lv-1]+'</span>'}),0);break;
    case 'holdGive': choose('堅守 III：防禦片交給敵人','把 '+y.n+' 枚防禦片交給任 1 支敵人軍隊',o.map(function(x){return '<b>'+nm(x.owner)+' '+EI(x.el)+'軍</b>'}));break;
    case 'logistics': choose('後勤','免費交易 1 次',o.map(function(x){return '<b>'+(x.act==='sell'?'賣 ':'買 ')+EI(x.el)+'</b><span>'+(x.act==='sell'?'+'+x.gain+' 分':'免費拿 1 張')+'</span>'}));break;
    case 'drillTrack': choose('演練：選研發軌','任一軌 +1 格',o.map(function(x){return '<b>'+EI(x.el)+'軌</b><span>'+P(ME).tech[x.el]+'★</span>'}));break;
    case 'rallyArmy': choose('鼓舞：另一支軍隊','多放 1 枚新軍隊標記',o.map(armyLabel));break;
    case 'fort': if(G.C.FRONT){choose('築壘：補哪條線的血條','',o.map(function(x){return '<b>朝 '+nm(x.toward)+' 那條線</b><span>目前 '+x.hp+'</span>'}));break}
      choose('築壘：修哪座塔','◄＝你左邊的塔，►＝你右邊的塔',o.map(function(x){var L=SEAT[x.toward]==='left';
        return '<b>'+(L?'◄ ':'')+TIERN[x.tier]+(L?'':' ►')+'</b><span>朝 '+nm(x.toward)+' · '+P(ME).towers[x.toward][x.tier]+' HP</span>'}));break;
    case 'ambush': choose('伏擊：選敵軍','',o.map(function(x){return '<b>'+nm(x.owner)+' '+EI(x.el)+'軍</b>'}));break;
    default: choose(y.kind,'',o.map(function(x,k){return '<b>選項 '+(k+1)+'</b>'}));
    }
  }

  /* 點擊（擷取階段，優先於預覽用的點擊處理） */
  document.addEventListener('click',function(e){
    var t=e.target,el,y=pending&&pending.y;
    if(t.closest('#log-copy')){var lc=t.closest('#log-copy'),fb=$('#log-feed'),txt=logText();
      function done(){lc.textContent='已複製';setTimeout(function(){lc.textContent='複製'},1400)}
      function old(){var ta=document.createElement('textarea');ta.value=txt;ta.style.position='fixed';ta.style.opacity='0';document.body.appendChild(ta);ta.select();try{document.execCommand('copy')}catch(_){}ta.remove();done()}
      if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(txt).then(done,old);else old();return}
    if(t.closest('#btn-start')){startGame();return}
    if(t.closest('#btn-again')){$('#end-overlay').remove();startGame();return}
    function stop(){e.stopImmediatePropagation();e.preventDefault()}
    if(G&&!y&&t.closest('#act-row [data-act],#recruit-board .card,#trade-board [data-act],#phase-bar [data-act],#tech-grid .tc,#tactic-board .tcard,#seat-bottom .up')){stop();return}
    if(!G||!y)return;
    /* 關掉面板但還沒做選擇：重新顯示這一步的引導 */
    if(t.closest('[data-sheet-close]'))setTimeout(function(){if(pending&&pending.y===y&&!$('#bottom-sheet').classList.contains('open'))prompt(y)},80);
    if(actionChoice==='war'&&(el=t.closest('#war-lane .pick'))){stop();[].forEach.call(el.parentNode.children,function(p){p.classList.toggle('selected',p===el)});return}
    /* 研發卡任選 2 軌：點兩條軌再確認 */
    if(y.kind==='rpick'&&(el=t.closest('#target-options .rp'))){stop();
      var tot=0;$$('#target-options .rp').forEach(function(n){tot+=+n.dataset.n});var n0=+el.dataset.n,t0=P(ME).tech[el.dataset.el];
      if(tot<(y.n||2)&&t0+n0<G.C.TRACK_END)el.dataset.n=n0+1;else el.dataset.n=0;
      $$('#target-options .rp').forEach(function(n){var k=+n.dataset.n,t=P(ME).tech[n.dataset.el];n.classList.toggle('selected',k>0);
        n.querySelector('.rpv').innerHTML=k?t+' → <em>'+(t+k)+'</em> 格 <i>+'+k+'</i>':t+' 格'});
      tot=0;$$('#target-options .rp').forEach(function(n){tot+=+n.dataset.n});$('#sheet-confirm').disabled=tot<(y.n||2);return}
    if(y.kind==='rpick'&&t.closest('#sheet-confirm')){stop();var ch=[];$$('#target-options .rp').forEach(function(n){for(var q=0;q<+n.dataset.n;q++)ch.push(n.dataset.el)});if(ch.length<(y.n||2))return;
      var kk=-1;var key=ch.slice().sort().join();y.opts.forEach(function(x,i){if(x.els.slice().sort().join()===key)kk=i});$('#sheet-confirm').disabled=false;if(kk>=0)answer(kk);return}
    /* 通用選單確認 */
    if(t.closest('#sheet-confirm')&&$('#bottom-sheet').dataset.mode==='target'&&y.kind!=='bid'){stop();var s=$('#target-options .selected');answer(s?+s.dataset.k:0);return}
    if(y.kind==='discardDown'&&(el=t.closest('#sheet-discard-cards .card'))){stop();answer(+el.dataset.k);return}
    /* 招募區：確認拿牌 */
    if(t.closest('#recruit-confirm')&&PICKN[y.kind]){stop();
      var sel=[].map.call($$('#recruit-board .card.selected'),function(c){return +c.dataset.slot});if(!sel.length)return;
      if(sel.length<Math.min(PICKN[y.kind],G.recruit.length)){coach('要選 '+PICKN[y.kind]+' 張');return}
      if(sel.length>1)queued=G.recruit[sel[1]];   /* 第二張記住牌本身，拿完第一張後位置會變 */
      $$('#recruit-board .card.selected').forEach(function(c){c.classList.remove('selected')});
      answer(sel[0]);return}
    /* 招募區 */
    if(el=t.closest('#recruit-board .card:not(.empty)')){stop();var idx=+el.dataset.slot;
      if(PICKN[y.kind]){   /* 先選、可退選，按右上「確認」才拿 */
        var max=Math.min(PICKN[y.kind],G.recruit.length);
        if(el.classList.contains('selected'))el.classList.remove('selected');
        else{if(max===1)$$('#recruit-board .card.selected').forEach(function(c){c.classList.remove('selected')});
          if($$('#recruit-board .card.selected').length<max)el.classList.add('selected')}
        syncPick(max);return}
      if(y.kind==='tactic'){coach('先決定戰術，或按「結束階段」');setTimeout(function(){if(pending&&pending.y===y)prompt(y)},1600)}return}
    /* 準備：戰術 */
    if(y.kind==='tactic'&&(el=t.closest('.tq-btn'))){stop();answer(+el.dataset.tk);return}
    if(y.kind==='tactic'&&(el=t.closest('#tactic-board .tcard,#seat-bottom .up,#seat-bottom .tcard,#seat-bottom .tac[data-tac]'))){stop();tacticSheet(el.dataset.tac);return}
    if(y.kind==='tactic'&&(el=t.closest('[data-tk]'))){stop();answer(+el.dataset.tk);return}
    /* 貿易軌 */
    if(G.tracks&&y.kind==='trade'&&t.closest('#trk-stop')){stop();var tk=-1;y.opts.forEach(function(o,i){if(TSEL&&o.el===TSEL.el&&o.n===TSEL.n)tk=i});TSEL=null;if(tk>=0)answer(tk);return}
    if(G.tracks&&y.kind==='trade'&&(el=t.closest('#trade-board .trk-c[data-el],#trade-board .trk-el'))){stop();var te=el.dataset.el||el.dataset.pick,want;
      if(!TSEL||TSEL.el!==te)want=1;else if(el.classList.contains('trk-el'))want=1;else{want=+el.dataset.pos;if(want>TSEL.n+1)want=TSEL.n+1}
      if(y.opts.some(function(o){return o.el===te&&o.n===want})){TSEL={el:te,n:want};$('#coach').classList.remove('show');render()}
      else coach(want>3?'最多拿 3 張':'分數不夠');return}
    if(G.tracks&&TPL[y.kind]&&(el=t.closest('#trade-board .trk-el'))){stop();var pk2=-1;y.opts.forEach(function(o,i){if(pk2<0&&o.el===el.dataset.pick)pk2=i});if(pk2>=0)answer(pk2);return}
    /* 貿易 */
    if(y.kind==='trade'&&(el=t.closest('#trade-board [data-act]'))){stop();var a=el.dataset.act,elx=el.dataset.el,k=-1;
      y.opts.forEach(function(o,i){if(k<0&&o.act===a&&(a==='buy'?o.el===elx:(o.as===elx&&o.el===elx)))k=i});
      if(k<0&&a==='sell')y.opts.forEach(function(o,i){if(k<0&&o.act==='sell'&&o.as===elx)k=i});
      if(k>=0)answer(k);else{var me=P(ME),mk=G.market[elx];
        if(a==='buy')coach(!mk.stock.length?EI(elx)+' 沒有庫存了':'可用分數 <b>'+me.score+'</b>，買 '+EI(elx)+' 要 <b>'+R.buyPrice(G,me,elx)+'</b> 分'+(me.cups?'（火盃不能拿來付）':''));
        else coach('手上沒有 '+EI(elx)+' 牌')}
        setTimeout(function(){if(pending&&pending.y===y)prompt(y)},1800);return}
    if((el=t.closest('.phase-skip'))&&(y.kind==='trade'||y.kind==='tactic'||y.kind==='bid')&&y.kind===el.dataset.skip){stop();answer(0);return}
    /* 研發：點研發卡出價 */
    if(y.kind==='bid'&&(el=t.closest('#bid-cards .rc'))){stop();bidSheet(+el.dataset.slot);return}
    if(y.kind==='bid'&&(t.closest('#pts-up')||t.closest('#pts-dn'))){stop();var bo=y.opts[+$('#bottom-sheet').dataset.bidk];bo.pts=Math.max(bo.ptsMin,Math.min(P(ME).score,bo.pts+(t.closest('#pts-up')?1:-1)));$('#pts-v').textContent=bo.pts;$('#pts-dn').disabled=bo.pts<=bo.ptsMin;$('#pts-up').disabled=bo.pts>=P(ME).score;return}
    if(y.kind==='bid'&&(el=t.closest('.bchip'))){stop();var bk2=+$('#bottom-sheet').dataset.bidk,ob=y.opts[bk2],c=+el.dataset.c,s2=G.rdisp[ob.slot],need=R.RCARDS[s2.id].req.length,rs=ob.reqSel.slice(),inR=rs.indexOf(c);
      if(inR>=0){/* 從所需移到多出：找一張多出的牌補進所需 */var alt=ob.cards.filter(function(x){return rs.indexOf(x)<0&&x!==c}),ok2=false;
        for(var q=0;q<alt.length&&!ok2;q++){var t2=rs.slice();t2[inR]=alt[q];if(R.reqExact(G,P(ME),s2.id,t2)){rs=t2;ok2=true}}
        if(!ok2){coach('沒有別張牌能頂替這張所需');return}}
      else{var ok3=false;for(var q2=0;q2<rs.length&&!ok3;q2++){var t3=rs.slice();t3[q2]=c;if(R.reqExact(G,P(ME),s2.id,t3)){rs=t3;ok3=true}}
        if(!ok3){coach('這張不能當所需（萬用牌最多抵 1 張）');return}}
      ob.reqSel=rs;var savedSel=ob.cards;bidSheet(ob.slot,savedSel);return}
    if(y.kind==='bid'&&t.closest('#bid-cancel')){stop();UI.closeSheet();prompt(y);return}
    if(y.kind==='bid'&&t.closest('#sheet-confirm')){stop();var bk=+$('#bottom-sheet').dataset.bidk;if(bk>0)answer(bk);return}
    /* 結束階段 */
    if(t.closest('#phase-bar [data-act="skip"]')){stop();
      if(G.tracks&&y.kind==='trade'){coach('貿易階段一定要拿牌：拿 1 張可以得分');setTimeout(function(){if(pending&&pending.y===y)prompt(y)},1500)}
      else if(y.kind==='trade'||y.kind==='tactic'||y.kind==='action'||y.kind==='bid')answer(0);
      else{coach('這裡要先做完選擇');setTimeout(function(){if(pending&&pending.y===y)prompt(y)},1200)}return}
    /* 行動：出戰／研發 */
    if(y.kind==='action'&&t.closest('#act-row [data-act="war"]')){stop();warSheet();return}
    if(y.kind!=='action'&&t.closest('#act-row [data-act="war"]')){stop();coach('現在是'+({trade:'貿易',bid:'研發',tactic:'戰術'}[y.kind]||'其他')+'階段，按「結束階段」到出戰再出兵');return}
    if(y.kind==='action'&&t.closest('#act-row [data-act="research"]')){stop();researchTarget();return}
    if(y.kind==='action'&&$('#tech-board').classList.contains('targeting')&&(el=t.closest('#tech-grid .tc.on'))){stop();researchSheet(el.dataset.track);return}
    if(y.kind==='action'&&t.closest('#sheet-confirm')){stop();confirmAction();return}
  },true);

  function selectedIds(){return [].map.call($$('#player-hand .card.selected'),function(c){return +c.dataset.id})}
  var actionChoice=null;
  function warSheet(){
    var sel=selectedIds(),me=P(ME);
    if(sel.length!==3){coach('出戰要選正好 3 張');return}
    var wild=me.tech.water>=R.STAR_AT[2];
    var cand=R.ELS.filter(function(el){return sel.every(function(c){return R.canBe(c,el)||(wild&&R.canBe(c,'water'))})});
    var opts=pending.y.opts.map(function(o,k){return {o:o,k:k}}).filter(function(x){return x.o.type==='war'&&cand.indexOf(x.o.el)>=0});
    if(!opts.length){coach('這 3 張不能出戰');return}
    UI.setFocus('attack');
    $('#bottom-sheet').dataset.mode='war';
    var labels={bl:'◄ 左線',br:'右線 ►',tl:'左線',tr:'右線'};
    var pos={bl:0,tl:0,keep:1,br:2,tr:2};
    opts.sort(function(a,b){var pa=a.o.lane==='keep'?1:pos[LANE_UI[a.o.lane]],pb=b.o.lane==='keep'?1:pos[LANE_UI[b.o.lane]];return pa-pb});
    $('#war-el').innerHTML='';$('#war-lane').innerHTML=opts.map(function(x,i){var lk=x.o.lane,foe=lk==='keep'?null:R.opp(G.lanes[lk],ME);
      return '<button class="pick sm el-'+x.o.el+(i===0?' selected':'')+'" data-k="'+x.k+'"><b>'+EI(x.o.el)+' '+G.C.ARMY[x.o.el].p+'⚔×'+G.C.ARMY[x.o.el].n+'</b><span>'+(lk==='keep'?'主堡':labels[LANE_UI[lk]]+' 進攻 '+nm(foe))+'</span></button>'}).join('');
    var beat=R.BEATEN_BY[opts[0].o.el];
    $('#war-summary').innerHTML='放下軍隊並帶 1 枚新軍隊標記；'+EI(beat)+' 的價格 +1。'+(me.tactics.length?'接著觸發你的戰術。':'');
    $('#war-order').innerHTML='';
    actionChoice='war';openSheet('war');
  }
  function researchTarget(){
    var sel=selectedIds();if(sel.length!==4){coach('研發要選正好 4 張');return}
    var ok=trackOk(sel);if(!ok.length){coach('這 4 張不能研發任何軌（要至少 2 張該軌屬性）');return}
    $('#tech-board').classList.add('targeting');UI.setFocus('research');
    $$('#tech-grid .tc').forEach(function(c){c.classList.toggle('on',ok.indexOf(c.dataset.track)>=0)});
    coach('點要推進的研發軌');
  }
  function trackOk(sel){var me=P(ME),wild=me.tech.water>=R.STAR_AT[2];
    return R.ELS.filter(function(el){if(me.tech[el]>=G.C.TRACK_END)return false;var n=sel.filter(function(c){var x=R.elOf(c);return x===el||(wild&&x==='water')}).length;return n>=G.C.RESEARCH_NEED})}
  function researchSheet(el){
    $('#tech-board').classList.remove('targeting');
    var me=P(ME),from=me.tech[el],to=Math.min(6,from+G.C.RESEARCH_STEPS),m=D.RESEARCH[el][to]||(to>from+1&&D.RESEARCH[el][from+1]);
    $('#research-track').innerHTML=EI(el);
    $('#research-desc').innerHTML='棄已選的 4 張 ➔ 從 <b>'+from+'★</b> 前進到 <b>'+to+'★</b>'+(m?'，拿到【'+m.nm+'】'+m.full:'。');
    actionChoice={research:el};openSheet('research');
  }
  function confirmAction(){
    var y=pending.y,sel=selectedIds();
    if(actionChoice&&y.kind!=='action'){actionChoice=null;UI.closeSheet();coach('現在還不是出戰階段：先結束貿易、研發');return}
    if(actionChoice==='war'){var s=$('#war-lane .selected');if(!s)return;var k=+s.dataset.k;if(!y.opts[k]||y.opts[k].type!=='war'){actionChoice=null;UI.closeSheet();return}y.opts[k].cards=sel;actionChoice=null;answer(k);return}
    if(actionChoice&&actionChoice.research){var el=actionChoice.research,k2=-1;
      y.opts.forEach(function(o,i){if(k2<0&&o.type==='research'&&o.el===el)k2=i});
      if(k2<0){coach('這條軌目前不能研發');return}
      y.opts[k2].cards=sel;actionChoice=null;answer(k2);}
  }
  function tacticSheet(id){
    var y=pending.y,me=P(ME),d=D.TACTICS[id],own=me.tactics.filter(function(t){return t.id===id})[0];
    $('#tactic-title').textContent=d.n+'（'+d.o+'）';
    $('#tactic-detail').innerHTML=d.full.map(function(t,i){return '<div class="lv"><i>'+D.ROMAN[i]+'</i><span>'+t+(own&&own.lv===i+1?'<small>目前</small>':'')+'</span></div>'}).join('');
    var btns=[];y.opts.forEach(function(o,k){
      if(o.type==='up'&&o.id===id)btns.push('<button class="btn" data-tk="'+k+'">升級（1 點）</button>');
      if(o.type==='learn'&&o.id===id)btns.push('<button class="btn" data-tk="'+k+'">學習（'+R.learnCost(G,me)+' 點）</button>');
      if(o.type==='swap'&&o.id===id)btns.push('<button class="btn ghost" data-tk="'+k+'">轉升：換掉'+D.TACTICS[o.mine].n+' → '+D.ROMAN[o.lv-1]+'（3 點）</button>');});
    $('#sheet-confirm').style.display='none';$('#tactic-desc').innerHTML='你有 <b>'+me.sp+'</b> 戰術點。'+(btns.length?'<div style="display:flex;flex-wrap:wrap;gap:.4em;margin-top:.5em">'+btns.join('')+'</div>':'目前不能對這張做調整。');
    openSheet('tactic');
  }

  var TSEL=null;
  function trackPickPrompt(y){var o=y.opts;UI.setFocus('trade');$('#trade-board').classList.add('picking');
    var pq=$('#trade-board .plaque');if(pq){pq.textContent=TPL[y.kind]||'拿牌';pq.classList.add('flash')}
    o.forEach(function(x){var b=$('#trade-board .trk-el[data-pick="'+x.el+'"]');if(b)b.classList.add('guide','blink')});
    coach((TPL[y.kind]||'拿牌')+'：點一條軌，拿最便宜那張'+(y.max?'（'+y.max+' 分以內）':''))}
  var TPL={trackPick:'拿牌',towerDraw:'摧毀塔',undefended:'無人防守',musterPick:'徵召',keepPick:'嵐座',floodPick:'洪流',earth4Pick:'地脈'};
  var PICKN={draft:2,recruit:2,undefended:1,musterPick:1,keepPick:1,floodPick:1};
  var PICKL={undefended:'無人防守',musterPick:'徵召',keepPick:'嵐座',floodPick:'洪流'};
  function syncPick(max){var n=$$('#recruit-board .card.selected').length,b=$('#recruit-confirm');$('#recruit-board').classList.toggle('has-sel',n>0);
    b.innerHTML='確認 <b id="recruit-count">'+n+'</b>/'+max;b.disabled=n<max;b.classList.toggle('guide',n>=max);
    if(n>=max)coach('按「確認」')}
  /* 戰術提示：能升級就只閃自己的戰術卡（下方），提示框指向下方；不能升級才提示學新戰術（上方） */
  function markTactic(y){var o=y.opts,ups=o.filter(function(x){return x.type==='up'}),learns=o.filter(function(x){return x.type==='learn'});
    $$('.blink').forEach(function(n){n.classList.remove('blink')});$$('.tq-btn').forEach(function(n){n.remove()});
    /* 卡片上直接放「升級 −1」「獲得 −2」按鈕 */
    o.forEach(function(x,k){if(x.type!=='up'&&x.type!=='learn')return;
      var sel=x.type==='up'?'#seat-bottom .tcard[data-tac="'+x.id+'"]':'#tactic-board .tcard[data-tac="'+x.id+'"]';
      $$(sel).forEach(function(n){n.insertAdjacentHTML('beforeend','<span class="tq-btn'+(x.type==='up'?' upg':'')+'" data-tk="'+k+'">'+(x.type==='up'?'升級':'獲得')+' <b>−'+(x.type==='up'?G.C.TACTIC_COST.up:R.learnCost(G,P(ME)))+'</b>'+H.ic('i-skill')+'</span>')})});
    if(ups.length){ups.forEach(function(x){$$('#seat-bottom .tcard[data-tac="'+x.id+'"]').forEach(function(n){n.classList.add('guide','blink')})});
      coach('可以升級戰術 ↓','#seat-bottom .my-tacs')}
    else if(learns.length){$$('#tactic-board .tcard').forEach(function(n){if(learns.some(function(x){return x.id===n.dataset.tac}))n.classList.add('guide','blink')});coach('可以學新戰術','#tactic-board')}}
  /* ---------- 研發台 ---------- */
  var RN={x2:'＝2',half:'＝½'};
  function ruleTxt(r){return r[0]==='four'?'四色＝8':r[0]==='combo'?EI(r[1])+'＋'+EI(r[2])+'＝3':r[0]==='pair'?'2'+EI(r[1])+'＝3':EI(r[1])+RN[r[0]]}
  function rulesHtml(rc){var x2=rc.r.filter(function(r){return r[0]==='x2'});if(!x2.length)return rc.r.map(function(r){return '<span>'+ruleTxt(r)+'</span>'}).join('');
    return '<span>'+x2.map(function(r){return EI(r[1])}).join('、')+'＝2</span>'+rc.r.filter(function(r){return r[0]!=='x2'}).map(function(r){return '<span>'+ruleTxt(r)+'</span>'}).join('')}
  function rulesPlain(rc){return rulesHtml(rc).replace(/<\/span><span>/g,'、').replace(/<\/?span>/g,'')}
  function mainTxt(rc){return rc.m==='one'?EI(rc.el)+'<b>+'+rc.n+'</b>'+(rc.ex?' '+EI(rc.ex)+'<b>+1</b>':''):rc.m!=='any'&&rc.els.length===4?'四色各 <b>+1</b>':rc.m!=='any'?rc.els.map(function(e){return EI(e)+'<b>+1</b>'}).join(' '):'<b>任選 +'+(rc.n||2)+'</b>'}
  function subTxt(rc){var a=[];if(rc.pt)a.push(H.ic('i-trophy')+'+'+rc.pt);if(rc.sp)a.push(H.ic('i-skill')+'+'+rc.sp);if(rc.cup)a.push(H.ic('i-chalice')+'+'+rc.cup);return a.join(' ')||'<i>—</i>'}
  function rdesc(id){var rc=R.RCARDS[id];return (rc.m==='one'?EN[rc.el]+' +'+rc.n+(rc.ex?'、'+EN[rc.ex]+' +1':''):rc.m!=='any'&&rc.els.length===4?'四色各 +1':rc.m!=='any'?rc.els.map(function(e){return EN[e]}).join('')+'各 +1':'任選 +'+(rc.n||2))+(rc.pt?'、+'+rc.pt+' 分':'')+(rc.sp?'、戰術點 +'+rc.sp:'')+(rc.cup?'、火盃 +'+rc.cup:'')}
  function reqTxt(rc){var a=[],any=0;rc.req.forEach(function(e){if(e==='any')any++;else a.push(EI(e))});for(var q=0;q<any;q++)a.push('<i class="qbox">?</i>');return a.join('')+(rc.reqPts?'<span class="rqp">+'+rc.reqPts+H.ic('i-trophy')+'</span>':'')}
  function renderBid(){var box=$('#bid-cards');if(!box||!G)return;
    if(!G.C.BID){$('#bid-board').style.display='none';return}
    box.innerHTML=G.rdisp.map(function(s,k){if(!s)return '<div class="rc empty"></div>';var rc=R.RCARDS[s.id],b=s.bid;
      var tr=rc.m==='one'?['<span>'+EI(rc.el)+'<b>+'+rc.n+'</b></span>'].concat(rc.ex?['<span>'+EI(rc.ex)+'<b>+1</b></span>']:[]):rc.m!=='any'?(rc.els.length===4?['<span>四色</span>','<span>各 <b>+1</b></span>']:rc.els.map(function(el){return '<span>'+EI(el)+'<b>+1</b></span>'})):['<span>任選</span>','<span><b>+'+(rc.n||2)+'</b></span>'];
      var rw=[];if(rc.pt)rw.push('<span>'+H.ic('i-trophy')+'分數 <b>+'+rc.pt+'</b></span>');if(rc.sp)rw.push('<span>'+H.ic('i-skill')+'戰術點 <b>+'+rc.sp+'</b></span>');if(rc.cup)rw.push('<span>'+H.ic('i-chalice')+'火盃 <b>+'+rc.cup+'</b></span>');if(!rw.length)rw.push('<span class="none">—</span>');
      var won=pending&&pending.y.p===ME&&pending.y.kind==='rclaim'&&pending.y.opts[0].id===s.id;
      return '<div class="rc'+(b&&b.p===ME?' mine':'')+(won?' won':'')+'" data-slot="'+k+'">'+(won?'<span class="won-tag">你得標</span>':'')+'<div class="rc-hd"><span class="no">#'+s.id+'</span></div>'+
        (G.C.BID_REQ?'<div class="rules req"><em>所需</em><b>'+reqTxt(rc)+'</b></div>':G.C.BID_FLAT?'<div class="rules flat"><em>出價</em><b>最少 '+(G.C.BID_MIN||1)+' 張</b><small>每張＝1</small></div>':'<div class="rules"><em>加分價</em>'+rulesHtml(rc)+'</div>')+
        '<div class="sec">研發</div><div class="tracks">'+tr.join('')+(rw[0].indexOf('none')<0?rw.join(''):'')+'</div>'+
        (b&&G.C.BID_REQ?'<div class="mk2 c-'+SEAT[b.p]+'">'+H.pl({seat:SEAT[b.p],order:P(b.p).order},b.p===ME)+'<div class="mr"><small>所需</small>'+b.req.map(function(c){return KN(R.kindOf(c))}).join('')+'</div><div class="mr ex"><small>多出</small>'+(b.extra.length?b.extra.map(function(c){return KN(R.kindOf(c))}).join(''):'—')+'<b>'+b.extra.length+'</b></div></div>':'')+
        (b&&!G.C.BID_REQ?'<span class="mk c-'+SEAT[b.p]+'">'+H.pl({seat:SEAT[b.p],order:P(b.p).order},b.p===ME)+(G.C.OPEN_BID?'<i class="mkc">'+b.cards.map(function(c){return KN(R.kindOf(c))}).join('')+'</i>＝'+R.bidValue(s.id,R.cntOf(b.cards))+(b.pts?'＋'+b.pts+'分':''):'×'+b.cards.length)+'</span>':'')+'</div>'}).join('')+
      '<div class="rdeck">'+(function(){var c1=G.rdeck.filter(function(x){return x<=G.C.RSTAGE1}).length,c2=G.rdeck.length-c1;
        return '<div class="rd-st'+(c1?' on':'')+'"><span>Ⅰ</span><small>#1–7</small><b>'+c1+'</b></div><div class="rd-st'+(!c1&&c2?' on':'')+'"><span>Ⅱ</span><small>#8–15</small><b>'+c2+'</b></div><div class="rd-dis"><span>棄</span><b>'+G.rdiscard.length+'</b></div>'})()+'</div>'+
      (G.C.BID_TACTIC?G.publicTactics.map(function(id,k){return '<div class="tac-slot s'+k+'"><span class="brk"></span>'+(id?H.tcard(id,0,''):'<div class="tcard empty"></div>')+(id&&G.tacPot&&G.C.TAC_BORROW?'<span class="tpot'+(G.tacPot[k]?' on':'')+'" title="借用累積，學走的人拿">'+G.tacPot[k]+H.ic('i-trophy')+'</span>':'')+'</div>'}).join('')+'<div class="tac-up"><div class="tu"><span class="tu-ic"><svg viewBox="0 0 24 24"><path d="M12 3 4 11h5v10h6V11h5z" fill="currentColor"/></svg></span><b>升級</b><small>你的戰術 +1 階</small></div><div class="tu"><span class="tu-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h14l-4-4M20 16H6l4 4"/></svg></span><b>替換同階</b><small>換成上方戰術</small></div></div>':'');
  }
  UI.bidHint=function(){var y=pending&&pending.y;if(!y||y.kind!=='bid')return;var n=selectedIds().length;
    if(n)coach('已選 <b>'+n+'</b> 張：點一張研發卡看出價值');}
  var BIDSLOT=-1;
  function bidSheet(slot,presel){
    var y=pending.y,sel=presel||selectedIds(),s=G.rdisp[slot];if(!s)return;
    if(P(ME).marker>=0){coach('你已經有標記在研發台上');return}
    if(s.bid&&s.bid.p===ME){coach('這張已經是你的標記');return}
    if(!sel.length){coach('先選手牌');guideOn('#player-hand .card:not(.empty)');return}
    if(G.C.BID_REQ){var rcq=R.RCARDS[s.id],sp=R.reqSplit(G,P(ME),s.id,sel);
      if(P(ME).score<(rcq.reqPts||0)){coach('這張要另付 '+rcq.reqPts+' 分，你的分數不夠');return}
      if(!sp){coach('不符合所需：'+reqTxt(rcq)+'（萬用牌最多抵 1 張）');return}
      if(s.bid&&sp.extra.length<=s.bid.extra.length){coach('多出資源要比目前的 '+s.bid.extra.length+' 張多，至少 '+(s.bid.extra.length+1)+' 張');return}
      var kq=-1;y.opts.forEach(function(o,i){if(kq<0&&o.type==='bid'&&o.slot===slot)kq=i});if(kq<0){coach('這張現在不能出價');return}
      var oq=y.opts[kq];oq.cards=sel;if(!oq.reqSel||oq.reqSel.some(function(c){return sel.indexOf(c)<0})||!R.reqExact(G,P(ME),s.id,oq.reqSel))oq.reqSel=sp.req.slice();
      sp={req:oq.reqSel,extra:sel.filter(function(c){return oq.reqSel.indexOf(c)<0})};BIDSLOT=slot;
      $('#target-title').textContent='出價：研發卡 #'+s.id;
      $('#target-desc').innerHTML='<div class="bid-sum">'+mainTxt(rcq)+' · '+subTxt(rcq)+'</div>'+
        '<div class="bid-rule">所需：'+reqTxt(rcq)+'</div>'+
        '<div class="bid-split"><div><small>所需資源（點牌移到多出）</small>'+sp.req.map(function(c){return '<button class="bchip" data-c="'+c+'">'+KN(R.kindOf(c))+'</button>'}).join('')+'</div><div class="ex"><small>多出資源（點牌移到所需）</small>'+(sp.extra.length?sp.extra.map(function(c){return '<button class="bchip" data-c="'+c+'">'+KN(R.kindOf(c))+'</button>'}).join(''):'—')+'<b>'+sp.extra.length+' 張</b></div></div>'+
        (s.bid?'<div class="bid-vs">目前 '+nm(s.bid.p)+' 多出 <b>'+s.bid.extra.length+'</b> 張</div>':'<div class="bid-vs">目前沒人出價</div>')+
        '<div class="bid-note">得標時：所需資源放回貿易軌並拿到研發；多出資源可花 2 張學新戰術、1 張升級或替換，剩下全部賣出。被搶標：全部牌都當多出資源處理後放回。'+(rcq.reqPts?'所需分數不退。':'')+'</div>'+
        '<button class="btn ghost" id="bid-cancel">取消</button>';
      $('#target-options').innerHTML='';$('#sheet-confirm').textContent='確認出價';$('#bottom-sheet').dataset.bidk=kq;openSheet('target');return}
    var cnt=R.cntOf(sel),k=-1;y.opts.forEach(function(o,i){if(k<0&&o.type==='bid'&&o.slot===slot){var c=R.cntOf(o.cards);if(R.KINDS.every(function(el){return c[el]===cnt[el]}))k=i}});
    if(sel.length<(G.C.BID_MIN||1)){coach('出價最少 '+G.C.BID_MIN+' 張');return}
    if(k<0){var cvv=s.bid?R.bidValue(s.id,R.cntOf(s.bid.cards)):0,mv=R.bidValue(s.id,R.cntOf(sel));coach(s.bid&&G.C.OPEN_BID?(mv===cvv?'同價值要補 '+((s.bid.pts||0)+1)+' 分，你的分數不夠':'價值要高過目前的 '+cvv+(s.bid.pts?'（或同價值再多補分）':'')):'這組牌不能出價');return}
    var o=y.opts[k],rc=R.RCARDS[s.id];o.cards=sel;o.ptsMin=o.ptsMin!=null?o.ptsMin:o.pts;o.pts=o.ptsMin;
    $('#target-title').textContent='出價：研發卡 #'+s.id;
    $('#target-desc').innerHTML='<div class="bid-sum">'+mainTxt(rc)+' · '+subTxt(rc)+'</div>'+
      (G.C.BID_FLAT?'<div class="bid-rule">每張牌＝1，最少 '+(G.C.BID_MIN||1)+' 張</div>':'<div class="bid-rule">加分價：'+rulesPlain(rc)+'、其他＝1</div>')+
      '<div class="bid-big">你出 <b>'+sel.length+'</b> 張<span>價值 <b class="v">'+o.val+'</b></span></div>'+
      (G.C.BID_PTS?'<div class="bid-pts"><span>加分數片</span><button class="btn ghost sm" id="pts-dn">－</button><b id="pts-v">'+o.pts+'</b><button class="btn ghost sm" id="pts-up">＋</button><i>最少 '+o.pts+'・最多 '+P(ME).score+'（不退）</i></div>':'')+
      (s.bid?(G.C.OPEN_BID?'<div class="bid-vs">目前 '+nm(s.bid.p)+' 出 '+s.bid.cards.map(function(c){return KN(R.kindOf(c))}).join('')+'＝<b>'+R.bidValue(s.id,R.cntOf(s.bid.cards))+'</b>'+(s.bid.pts?'＋'+s.bid.pts+' 分':'')+'</div>':'<div class="bid-vs">目前 '+nm(s.bid.p)+' 蓋了 <b>'+s.bid.cards.length+'</b> 張</div>'):'<div class="bid-vs">目前沒人出價</div>')+
      '<div class="bid-note">'+(s.bid?(G.C.OPEN_BID?'價值比他高就搶到（同價值要多補 1 分）；出的分數不退；他的牌不退回（放回貿易軌），他可以賣 1 張，或改學／升級／替換戰術。':'要嚴格高過才搶得到；輸了牌收回，這回合不能再出價。'):'放下就占住，下回合開始得標（除非被搶）。')+'</div>'+
      '<button class="btn ghost" id="bid-cancel">取消</button>';
      (s.bid?'<br>目前 '+nm(s.bid.p)+' 蓋了 <b>'+s.bid.cards.length+'</b> 張（看不到是什麼）。要嚴格高過才搶得到；輸了牌收回、這回合不能再出價。':'<br>沒人出價，放下就占住，下回合開始得標（除非被蓋過）。');
    $('#target-options').innerHTML='';$('#sheet-confirm').textContent='確認出價';
    $('#bottom-sheet').dataset.bidk=k;openSheet('target');
  }

  /* ---------- 主迴圈 ---------- */
  async function loop(){
    var it=R.game(G),res=it.next();
    while(!res.done){
      var y=res.value,ans;
      var T=window.__trace=window.__trace||[];T.push((y.t==='ask'?'ask:'+y.kind+':p'+y.p:'ev:'+y.ev));if(T.length>30)T.shift();
      if(y.t==='ask'){
        if(y.p===ME){render();ans=await ask(y)}
        else{await sleep(y.kind==='action'?500:250);ans=AIS[y.p](G,y)}
      } else {try{await onEv(y)}catch(err){T.push('ERR '+err.message);throw err}}
      T.push('ok');
      res=it.next(ans);
    }
  }
  function startGame(sd){
    if(running)return;running=true;TURNS=[];HIST=[];var eo=$('#end-overlay');if(eo)eo.remove();var eb=$('#end-bar');if(eb)eb.remove();
    var seed=sd||(Date.now()%1e9)|0;window.__seed=seed;G=R.newGame(seed,window.GAME_CFG);window.__G=G;window.__render=function(){render()};AIS=[0,1,2,3].map(function(i){return window.AI?AI.make({seed:seed*4+i}):function(G,y){return bot(y)}});
    UI.showView('view-game');render();
    loop().catch(function(err){console.error(err);coach('發生錯誤：'+err.message)}).then(function(){running=false});
  }
  /* =========================================================
     戰報：按回合分組的卡片（新的在上），每張卡＝一位玩家的一個回合
     參考常見數位桌遊的做法：回合標頭＋玩家顏色、重點事件加粗、
     收合的卡片用徽章摘要、可篩選「只看我／只看重點」
     ========================================================= */
  var PH_IC={'開戰':'i-clash','貿易':'i-trophy','準備':'i-recruit','行動':'i-sword','研發':'i-research','技能':'i-star'};
  var MAJOR=/^(第一個到|出戰|摧毀|擊潰|克制|獲得|研發|學會|升級|轉升|用掉 1 份火盃|從 .{1,4} 盜|溢出|對面無人防守|主堡換分|【)/;
  var logFilter='all';
  function badgesOf(t){var b=[],n={d:0,c:0};
    t.entries.forEach(function(e){var h=e.html;
      if(/^摧毀/.test(h))n.d++; if(/^克制/.test(h))n.c++;
      var m=h.match(/^出戰 <span class="ei el-(\w+)">/); if(m)b.push('<span class="bd el-'+m[1]+'">出戰 '+EI(m[1])+'</span>');
      m=h.match(/^研發 <span class="ei el-(\w+)">.*?(\d)★ → (\d)★/); if(m)b.push('<span class="bd el-'+m[1]+'">研發 '+EI(m[1])+' '+m[3]+'★</span>');
      m=h.match(/^獲得【(.+?)】/); if(m)b.push('<span class="bd gold">【'+m[1]+'】</span>');
      m=h.match(/^(學會|升級|轉升為)【(.+?)】/); if(m)b.push('<span class="bd">'+m[1]+' '+m[2]+'</span>');});
    if(n.d)b.unshift('<span class="bd red">摧毀 ×'+n.d+'</span>'); if(n.c)b.unshift('<span class="bd">克制 ×'+n.c+'</span>');
    return b.join('')}
  function renderLog(){
    var box=$('#log-feed');if(!box||!G)return;
    var list=TURNS.slice().reverse().filter(function(t){return logFilter!=='me'||t.p===ME||t.entries.some(function(e){return e.i===ME})});
    box.innerHTML=list.map(function(t,k){
      var ent=t.entries.filter(function(e){if(logFilter==='key'&&!MAJOR.test(e.html))return false;if(logFilter==='me'&&t.p!==ME&&e.i!==ME)return false;return true});
      var who=t.p==null?'<span class="lt-who">開局</span>':H.pl({seat:SEAT[t.p],order:P(t.p).order},t.p===ME)+(t.p===ME?'<span class="lt-me">你</span>':'');
      var end=t.end||totals(),dl=t.p==null?0:end[t.p]-t.start[t.p];
      var rows=ent.length?ent.map(function(e){var other=e.i!=null&&e.i!==t.p;
        return '<li class="'+(MAJOR.test(e.html)?'major':'')+'"><span class="lp">'+H.ic(PH_IC[e.ph]||'i-scroll')+'<small>'+(e.ph||'')+'</small></span><span class="lx">'+
          (other?H.pl({seat:SEAT[e.i],order:P(e.i).order},e.i===ME)+' ':'')+e.html+'</span></li>'}).join(''):'<li class="none">（沒有'+(logFilter==='key'?'重點':'')+'紀錄）</li>';
      return '<details class="lt c-'+(t.p==null?'none':SEAT[t.p])+(t===TURNS[TURNS.length-1]&&!G.over?' now':'')+'"'+(k<2||logFilter!=='all'?' open':'')+'>'+
        '<summary><span class="lt-hd">'+who+'<span class="lt-r">'+(t.round?'第 '+t.round+' 回合':'')+'</span>'+
        (t.p==null?'':'<span class="lt-d '+(dl>0?'up':dl<0?'down':'')+'">'+(dl>0?'+':'')+dl+'<small> 分</small></span>')+'</span>'+
        '<span class="lt-bd">'+badgesOf(t)+'</span></summary><ul>'+rows+'</ul></details>'}).join('')||'<p class="lt-empty">還沒有紀錄</p>';
    $$('#log-filter [data-lf]').forEach(function(b){b.classList.toggle('on',b.dataset.lf===logFilter)});
  }
  document.addEventListener('click',function(e){var b=e.target.closest('#log-filter [data-lf]');if(b){logFilter=b.dataset.lf;renderLog()}
    if(e.target.closest('[data-view="view-log"]'))setTimeout(renderLog,0);
    /* 從戰報等頁面回到遊戲：切頁時彈窗被關掉了，重新跳出目前要你決定的事 */
    if(e.target.closest('[data-view="view-game"]')&&pending&&pending.y.p===ME)setTimeout(function(){if(pending&&pending.y.p===ME){render();prompt(pending.y)}},0)});

  /* =========================================================
     終局：先播勝利橫幅，棋盤保持可看；結算面板可收起，
     收起後底部留一條「遊戲結束」列，可再開結算／看戰報／再來一局
     ========================================================= */
  var SRC_ROWS=[['起始',function(p){return G.C.START_SCORE[p.order-1]||0}],['摧毀塔','tower'],['賣牌',['sell','take1','logistics']],['堅守','hold'],['研發',['end','earth6']],
    ['主堡換分','keep'],['劫掠','plunder'],['火盃（持有）',function(p){return p.cups*G.C.CUP}],['買牌','buy']];
  function srcVal(p,def){if(typeof def==='function')return def(p);var s=G.stats.src[p.i]||{};return [].concat(def).reduce(function(a,k){return a+(s[k]||0)},0)}
  function scoreChart(){
    var pts=HIST.concat([{round:G.round,t:totals()}]),n=pts.length,W=300,Hh=120,top=Math.max(G.C.WIN,Math.max.apply(null,pts.map(function(x){return Math.max.apply(null,x.t)})));
    function X(k){return 8+k*(W-16)/Math.max(1,n-1)} function Y(v){return Hh-8-v*(Hh-20)/top}
    var lines=G.players.map(function(p){return '<polyline class="c-'+SEAT[p.i]+(p.i===ME?' me':'')+'" points="'+pts.map(function(x,k){return X(k).toFixed(1)+','+Y(x.t[p.i]).toFixed(1)}).join(' ')+'"/>'}).join('');
    var rounds='';pts.forEach(function(x,k){if(k&&x.round!==pts[k-1].round&&x.round%2===1)rounds+='<text x="'+X(k)+'" y="'+(Hh)+'">'+x.round+'</text>'});
    return '<svg class="sc-chart" viewBox="0 0 '+W+' '+(Hh+4)+'" preserveAspectRatio="none"><line class="goal" x1="8" x2="'+(W-8)+'" y1="'+Y(G.C.WIN)+'" y2="'+Y(G.C.WIN)+'"/><text class="goal" x="'+(W-10)+'" y="'+(Y(G.C.WIN)-3)+'">'+G.C.WIN+'</text>'+lines+rounds+'</svg>';
  }
  function showEnd(){
    var rk=G.players.slice().sort(function(a,b){return R.total(b,G)-R.total(a,G)});
    var rows=SRC_ROWS.map(function(r){return '<tr><th>'+r[0]+'</th>'+rk.map(function(p){var v=srcVal(p,r[1]);return '<td class="'+(v<0?'neg':'')+'">'+(v?v:'·')+'</td>'}).join('')+'</tr>'}).join('');
    var rest=rk.map(function(p){return R.total(p,G)-SRC_ROWS.reduce(function(a,r){return a+srcVal(p,r[1])},0)});
    rows+='<tr><th>被扣／被盜</th>'+rest.map(function(v){return '<td class="'+(v<0?'neg':'')+'">'+(v?v:'·')+'</td>'}).join('')+'</tr>';
    var html='<div id="end-overlay"><div class="end-card panel">'+
      '<div class="end-hd '+(G.winner===ME?'win':'')+'"><b>'+(G.winner===ME?'勝利':nm(G.winner)+' 獲勝')+'</b><span>第 '+G.round+' 回合結束'+(G.timeout?'（回合上限）':'')+'</span></div>'+
      '<ol class="end-rank">'+rk.map(function(p,i){return '<li class="c-'+SEAT[p.i]+(p.i===ME?' me':'')+'"><i>'+(i+1)+'</i>'+H.pl({seat:SEAT[p.i],order:p.order},p.i===ME)+(p.i===ME?'<span class="you">你</span>':'')+'<b>'+R.total(p,G)+'</b></li>'}).join('')+'</ol>'+
      '<h4>分數走勢</h4>'+scoreChart()+
      '<h4>得分來源</h4><table class="end-src"><tr><th></th>'+rk.map(function(p){return '<th>'+H.pl({seat:SEAT[p.i],order:p.order},p.i===ME)+'</th>'}).join('')+'</tr>'+rows+
      '<tr class="tot"><th>總分</th>'+rk.map(function(p){return '<td>'+R.total(p,G)+'</td>'}).join('')+'</tr></table>'+
      '<div class="end-btns"><button class="btn ghost" data-end="board">看棋盤</button><button class="btn ghost" data-end="log">看戰報</button><button class="btn" id="btn-again">再來一局</button></div>'+
      '</div></div>';
    $('#view-game').insertAdjacentHTML('beforeend',html);
    if(!$('#end-bar'))$('#control').insertAdjacentHTML('afterbegin','<div id="end-bar"><b>遊戲結束</b><span>'+(G.winner===ME?'你獲勝了':nm(G.winner)+' 獲勝')+'</span><button class="btn ghost" data-end="result">結算</button><button class="btn ghost" data-end="log">戰報</button><button class="btn" id="btn-again2">再來一局</button></div>');
  }
  document.addEventListener('click',function(e){var b=e.target.closest('[data-end]');
    if(e.target.closest('#btn-again2')){var o=$('#end-overlay');if(o)o.remove();startGame();return}
    if(!b)return;var o=$('#end-overlay');
    if(b.dataset.end==='board'){if(o)o.remove()}
    if(b.dataset.end==='log'){if(o)o.remove();UI.showView('view-log');renderLog()}
    if(b.dataset.end==='result'){if(!o)showEnd()}});
  window.Game={start:startGame,render:function(){render()},get G(){return G},get pending(){return pending&&{p:pending.y.p,kind:pending.y.kind,n:pending.y.opts.length}},setSpeed:function(s){speed=s}};
})();
</script>
