<script id="ui-shell">
/* =========================================================
   UI 外殼：只負責「依狀態畫出畫面」與「點擊回報」，沒有任何遊戲規則。
   對外介面：window.UI.render(state) / setPhase(p) / setFocus(f) / openSheet(mode, opts) / closeSheet() / fx(el, name)
   之後引擎只要產生同樣格式的 state 呼叫 UI.render(state) 即可。
   ========================================================= */
(function(){
  var $=function(s,r){return (r||document).querySelector(s)}, $$=function(s,r){return (r||document).querySelectorAll(s)};
  function ic(id,cls){return '<svg class="ic'+(cls?' '+cls:'')+'"><use href="#'+id+'"/></svg>'}

  /* ---------- 靜態資料（名稱、圖示、文字） ---------- */
  var ELS=['wind','earth','water','fire'];
  var EL={wind:{n:'風',p:2,t:6,c:'ew'},earth:{n:'地',p:3,t:3,c:'ee'},water:{n:'水',p:4,t:2,c:'ea'},fire:{n:'火',p:6,t:1,c:'ef'}};
  var WATER=ic('i-water','ea');
  var RESEARCH={
    wind:{2:{nm:'疾風',fx:'跑分無視 1 防禦',full:'你的軍隊跑分時，無視對方 1 點防禦。'},
          4:{nm:'風刃',fx:'跑分武力 +1',full:'每次跑分武力 +1。'},
          6:{nm:'嵐座',fx:'可駐主堡・放入拿 1 張<br>武力換分 +1',full:'軍隊出戰可以放在主堡（不限支數，同屬性 1 支），放入時從貿易軌拿 1 張（選一條軌，拿最左邊那張）；防禦同時加在左右戰線；開戰階段時武力變成同等分數，再 +1。'}},
    earth:{2:{nm:'岩壁',fx:'空戰線防禦 1',full:'沒有軍隊的戰線，防禦 1（不算有人防守）。'},
           4:{nm:'地脈',fx:'受 ≤3 傷害拿 1 張<br>每回合 1 次',full:'敵軍攻擊你的血條、但這一擊只造成 0～3 點傷害時（包括被防禦擋光），你從貿易軌拿 1 張（每回合限 1 次）。'},
           6:{nm:'不朽',fx:'回合開始<br>內塔沒被推的線 +2'+ic('i-trophy','xt'),full:'回合開始時，前線還沒推到你內塔的每條線 +2 分。'}},
    water:{2:{nm:'擬態',fx:'出戰時 '+WATER+'＝萬能色',full:'出戰時 💧 可以當任何屬性（湊 3 張同色）。'},
           4:{nm:'泉湧',fx:'所有屬性<br>買 −1／賣 +1',full:'你貿易時，付款每張 −1；賣出每張 +1（含拿 1 張）。'},
           6:{nm:'洪流',fx:'回合結束<br>貿易軌拿 2 張',full:'回合結束時從貿易軌免費拿 2 張（每張選一條軌，拿最左邊那張）。'}},
    fire:{2:{nm:'心火',fx:'完成 3★↑ 得 2'+ic('i-chalice','xp'),full:'每完成 3★ 以上的研發得 2 份火盃（當回合先完成、後拿到心火的也算）。'},
          4:{nm:'燎原',fx:'克制或被克制<br>得'+ic('i-chalice','xp'),full:'你的軍隊克制對方或被克制時，得 1 份火盃。'},
          6:{nm:'火隕',fx:'耗 1'+ic('i-chalice','xp')+'<br>前線 −6・打穿再 +2',full:'回合結束前，可以用掉 1 份火盃，對一條戰線上對方的血條造成 6 傷害；如果因此摧毀塔，再 +2 分。'}}
  };
  var TACTICS={
    guerrilla:{n:'游擊',o:'棄牌',lv:['最高分者棄 1 張','對面棄 1 張','對面棄 2 張'],
      full:['分數最高 1 位對手棄除 1 張牌。','出戰這條線對面的玩家棄 1 張手牌。','出戰這條線對面的玩家棄 2 張手牌。']},
    plunder:{n:'劫掠',o:'盜分',lv:['盜對面 1 分','盜對面 2 分','對面 −4 或你 +4'],
      full:['盜取出戰這條線對面玩家 1 分。','盜取出戰這條線對面玩家 2 分。','二選一：出戰這條線對面的玩家扣 4 分，或你加 4 分。']},
    hold:{n:'堅守',o:'防禦',lv:['本軍 1 防禦片','本軍 2 防禦片','2 片，離場 +4 分'],
      full:['本軍得 1 枚防禦片（軍隊在場時，這條戰線防禦 +1）。','本軍得 2 枚防禦片（軍隊在場時，這條戰線防禦 +2）。','本軍得 2 枚防禦片；軍隊離場時你得 4 分，並把防禦片交給任 1 支敵人軍隊。']},
    drill:{n:'演練',o:'研發',lv:['本軍 −1 片，研發 +1','出戰屬性研發 +1','任一軌 +1，達 ★ 抽 1'],
      full:['棄除這個軍隊 1 武力片，並該屬性的研發軌 +1 格。','出戰屬性的研發軌 +1 格。','任選一條研發軌 +1 格；若因此到達 ★ 里程碑，抽 1 張牌。']},
    rally:{n:'鼓舞',o:'士氣',lv:['本軍 +1 新兵標記','本軍與另一軍各 +1','同 II，帶標記不被克制'],
      full:['這個軍隊多放 1 枚「新軍隊」標記。','這個軍隊與你另一個軍隊各多放 1 枚「新軍隊」標記。','同第 2 級，且你帶標記的軍隊不會被克制。']},
    fort:{n:'築壘',o:'修塔',lv:['血條回 3','血條回 5','回 5，全線防禦 +1 一輪'],
      full:['你一條戰線的血條回 3。','你一條戰線的血條回 5。','你一條戰線的血條回 5，且你所有戰線防禦 +1，直到下回合。']},
    raid:{n:'突襲',o:'砲擊',lv:['本線對方血條 −2','本線對方血條 −3','−3，打穿灌下一段'],
      full:['對這條戰線上對方的血條造成 2 傷害（無視防禦）。','造成 3 傷害（無視防禦）。','造成 3 傷害；打穿時剩下的傷害灌進下一段。']},
    ambush:{n:'伏擊',o:'擊退',lv:['本戰區棄敵 1 片','任一戰區棄敵 1 片','搬敵 1 片到本軍'],
      full:['棄掉這個戰區 1 武力片。','棄掉你任意戰區 1 武力片。','將你任意戰區的 1 武力片放在此軍隊上。']},
    muster:{n:'徵召',o:'拿牌',lv:['拿 1 張 ≤3 分的牌','拿 1 張牌','拿對面 1 張'],
      full:['從貿易軌免費拿 1 張格子價 3 分以內的牌（選一條軌，拿最便宜那張）。','從貿易軌免費拿 1 張牌（選一條軌，拿最便宜那張）。','隨機拿出戰這條線對面玩家 1 張手牌。']}
  };
  var ROMAN=['Ⅰ','Ⅱ','Ⅲ'];
  var SEATS=['bottom','left','top','right'];
  /* 戰線：左右兩半的座位（畫面左、畫面右） */
  var LANES={tl:['left','top'],tr:['top','right'],bl:['left','bottom'],br:['bottom','right']};
  var RULES_TEXT=[
    '<b>勝利</b>：總分（分數＋火盃×3）先到 60 分。分數同時是錢。',
    '<b>回合</b>：開戰 → 貿易 → 研發 → 出戰。',
    '<b>對面</b>：游擊、劫掠、徵召的「對面」＝你出戰那條線另一邊的玩家；出戰到主堡時，從左右鄰居選 1 位。',
    '<b>開戰</b>：先結算新軍隊標記（克制：自己這支 +1 片；無人防守：從貿易軌拿 1 張），再讓每支軍隊各用 1 片跑分，打前線上對方的血條。',
    '<b>貿易</b>：4 條屬性軌各 13 格（格子價 1・1・1・1・2・2・2・3・3・3・4・4・5），52 張牌全在軌上：第 11、12 格雙色、第 13 格四色；賣回時同軌雙色最多 2 張、四色最多 1 張。選一條軌從最左邊拿：拿 1 張＝固定得 2 分（泉湧、推線賣出加成照加）分；拿 2 張＝付第 2 張的格子價；拿 3 張＝付第 2＋3 張。',
    '<b>放回</b>：牌放回時補到該軌最高的空格。出兵的 3 張在軍隊片數用完後放回；得標時出價牌放回（都不賣錢）。手牌上限 6，超過要棄，棄的牌賣出（得放回那格的價格）。',
    '<b>雙色牌</b>：第 8～10 格是「風or水」「地or火」，出兵、出價時能當其中一種；同一軌最多放 3 張雙色牌。抽牌效果一律改成選一條軌拿最左邊那張。',
    '<b>研發</b>：研發卡分兩堆，#1～#7 先翻完才翻 #8～#15。研發台 4 張研發卡，左 2 張對應左邊的戰術、右 2 張對應右邊的戰術。明標：出價最少 2 張，出價牌公開；價值要比目前的高才搶得到，同價值可以多補分數片搶標（先比價值、再比分數，出的分數不退）；被搶的人牌不退回（放回貿易軌），可以賣出其中最高價 1 張；或改學對應戰術、升級、替換同階，改拿戰術就不賣。你的標記在回合開始得標，四選一：① 結算研發卡 ② 學對應戰術 ③ 升級 ④ 替換同階；選②～④時出價牌放回並把最高價那張賣出（得該格價格）。',
    '<b>出戰</b>：3 張同色放到左線或右線，觸發你的戰術；可以連續出戰。最多持有 2 張戰術。',
    '<b>軍隊</b>：風 2×5、地 3×3、水 4×2、火 6×1。',
    '<b>戰線拔河</b>：每條戰線＝你的主堡—內塔—外塔（和鄰居共用）—他的內塔—他的主堡，前線從外塔開始。前線所在那段，雙方各有一條血條：外塔各 10；內塔防守 20／進攻 15；主堡防守 25／進攻 20。誰先打光對方的血條，前線就往對方推一格（防守方打光＝退回一格），血條重置、傷害不灌下一段。首次推過外塔／內塔／主堡 +5／+15／+20（來回易手不再給）。',
    '<b>攻破主堡</b>：當下多出的傷害扣防守方分數；防守方這條線的軍隊崩潰；進攻方這條線剩下的軍隊移到他另一條線（同屬性就疊加片數）；這條線關閉。',
    '<b>用完的軍隊</b>：最後一片跑完後，那 3 張牌蓋在場上（不算在場），你下回合開始才放回貿易軌。',
    '<b>推線收入</b>：每回合開始，每條線推進 1／2／3 層（推過外塔／內塔／攻破主堡）各 +1／+2／+3 分。<b>推線好處</b>：佔領對方內塔（含攻破主堡），你每次賣出 +2，兩條線分開算。<b>劣勢追回</b>：內塔被佔領，你拿牌第 3 張 −2，兩條線分開算。',
    '<b>研發軌</b>：2★／3★／5★ 拿屬性技能；5★ 另 +6 分，第一個到的再拿得分片。',
    '<b>起始分</b>：1P～4P 依序 4／4／5／7。'
  ];

  /* ---------- 小元件 ---------- */
  function pl(p,me){return '<b class="pl c-'+p.seat+(me?' me':'')+'">'+p.order+'<span class="p">P</span></b>'}
  function stat(cls,icon,val,title){return '<span class="stat '+cls+'"'+(title?' title="'+title+'"':'')+'>'+ic(icon)+'<b>'+val+'</b></span>'}
  function tower(tier,hp,max,reward,flank){
    var v=Math.round(hp/max*100), d=hp<=0;
    return '<div class="tower '+tier+(d?' destroyed':'')+'" data-tier="'+tier+'" data-flank="'+flank+'" style="--v:'+(d?0:v)+'">'+
      ic('t-'+tier,'ti')+'<span class="rw">+'+reward+'</span><em class="hpn">'+Math.max(hp,0)+'</em><span class="hp"><i></i></span></div>';
  }
  function keep(p){var c='';if(p&&p.front){var fs=Object.keys(p.front).map(function(k){return p.front[k]});
      if(fs.some(function(f){return f.dead===-1}))c=' ft-ruin';else if(fs.some(function(f){return f.rel<=-2}))c=' ft-front';}
    return '<div class="tower keep'+c+'" data-tier="keep">'+ic('t-keep','ti')+'<em class="hpn">主堡</em>'+(p&&p.front?'<span class="rw">+'+((p.frontRw||[0,0,20])[2])+'</span>':'')+(c===' ft-front'?'<i class="fmark">'+ic('i-clash')+'</i>':'')+'<span class="keep-army"></span>'+(p&&p.front&&STATE?Object.keys(p.front).map(function(nb){return barAt(STATE,p.seat,nb,'keep')}).join(''):'')+'</div>'}
  function tacTag(t){var d=TACTICS[t.id];return '<span class="tac" data-tac="'+t.id+'">'+d.n+'<i>'+ROMAN[t.lv-1]+'</i></span>'}
  function tacTags(p){var h=p.tactics.map(tacTag).join('');for(var i=p.tactics.length;i<2;i++)h+='<span class="tac empty">空</span>';return '<div class="tacs">'+h+'</div>'}
  function tcard(id,lv,extra){
    var d=TACTICS[id];
    return '<button class="tcard" data-tac="'+id+'">'+(extra||'')+'<span class="tag-tac">戰術</span><span class="tn">'+d.n+'</span>'+
      d.lv.map(function(t,i){return '<span class="lv'+(lv===i+1?' on':'')+'"><i>'+ROMAN[i]+'</i>'+t+'</span>'}).join('')+'</button>';
  }
  function chip(a){
    var e=EL[a.el];
    return '<div class="chip el-'+a.el+'" data-el="'+a.el+'">'+ic('i-'+a.el,'el')+'<b>'+e.p+'</b>'+ic('i-sword','sw')+
      '<i class="stk">×'+a.n+'</i>'+(a.shield?'<span class="shd">🛡'+a.shield+'</span>':'')+(a.fresh?'<span class="nw">新'+(a.fresh>1?'×'+a.fresh:'')+'</span>':'')+'</div>';
  }

  /* ---------- 各區繪製 ---------- */
  function bySeat(s,seat){for(var i=0;i<s.players.length;i++)if(s.players[i].seat===seat)return s.players[i]}
  function renderTop(s){
    $('#round-num').textContent=s.round;
    var ord=s.players.slice().sort(function(a,b){return a.order-b.order});
    var top=Math.max.apply(null,s.players.map(function(p){return p.score}));
    $('#turn-order').innerHTML='<span class="lbl">'+ic('i-trophy')+'/'+s.winScore+'</span>'+ord.map(function(p){
      return '<span class="ord sc c-'+p.seat+(p.seat===s.turn?' now':'')+(p.score===top?' lead':'')+'">'+pl(p,p.seat===s.me)+'<b class="v">'+p.score+'</b></span>'}).join('<span class="sep">›</span>');
    $('#rank-strip').style.display='none';
  }
  var HMAX={outer:15,inner:20}, RW={outer:10,inner:25};
  function seatHead(s,p){
    return '<div class="seat-hd">'+'<span class="ptag">'+p.order+'P'+(p.seat===s.me?' 你':'')+'</span>'+
      stat('score','i-trophy',(p.raw==null?p.score:p.raw)+(p.cupPts?'<small class="cupp">('+p.cupPts+')</small>':''),'分數'+(p.cupPts?'（括號＝火盃分，'+(p.raw+p.cupPts)+' 才是總分）':'')+'；買牌只能用分數付，火盃不能付')+stat('cards','i-cards',p.hand,'手牌張數')+
      stat('cup','i-chalice',p.cups,'火盃')+(s.bidTac?'':stat('sp','i-skill',p.sp,'戰術點'))+'</div>';
  }
  function tiersOf(){var c=STATE&&STATE.towerCfg;if(c){HMAX={};RW={};Object.keys(c).forEach(function(k){HMAX[k]=c[k].hp;RW[k]=c[k].rw})}return Object.keys(HMAX)}
  /* 戰線拔河：外塔（共用）、內塔、主堡段＋1 條固定位置的血條 */
  function frontOf(p,nb,dir){
    var f=p.front[nb],rel=f.rel,rw=p.frontRw||[5,15,20];
    function st(k){   /* k：0 外塔、1 內塔、2 主堡 */
      if(k===0){if(rel>0)return 'mine';if(rel<0)return 'lost';return 'front'}
      if(rel<=-(k+1))return k===2?'ruin':'lost';if(rel===-k)return 'front';return 'safe'}
    var names=['外塔','內塔','主堡'],icons=['t-outer','t-mid','t-inner'];
    var tw=[1].map(function(k){var c=st(k);return '<div class="ft ft-'+c+(k===0?' shared':'')+'" title="'+names[k]+'">'+ic(icons[k],'ti')+'<span class="rw">+'+rw[k]+'</span>'+(c==='front'?'<i class="fmark">'+ic('i-clash')+'</i>':'')+'</div>'});
    var where=rel>0?'推進 '+names[Math.min(rel,2)]:rel===0?'外塔':names[Math.min(-rel,2)],role=rel>0?'攻':rel<0?'守':'',v=Math.round(f.hp/f.max*100);
    var bar=f.dead===1?'<div class="fbar win" data-flank="'+nb+'"><b>已攻破</b><small>每回合扣他分</small></div>':f.dead===-1?'<div class="fbar dead" data-flank="'+nb+'"><b>崩潰</b><small>不能出兵</small></div>':
      '<div class="fbar'+(rel<0?' def':rel>0?' att':'')+'" data-flank="'+nb+'" style="--v:'+v+'"><span class="fl">'+where+(role?'<i>'+role+'</i>':'')+'</span><span class="hp"><i></i></span><em>'+f.hp+'<small>/'+f.max+'</small></em></div>';
    var seq=tw;if(dir<0)seq.reverse();   /* 主堡只有一座，放在中間（兩條線共用） */
    var bb=STATE?barAt(STATE,p.seat,nb,'inner'):'';
    return '<div class="fseg'+(dir<0?' rev':'')+(bb?' hot':'')+'">'+seq.join('')+bb+'</div>';
  }
  function towersOf(p,nb,dir){
    if(p.front)return frontOf(p,nb,dir);
    var t=p.towers[nb],tiers=tiersOf();if(dir<0)tiers=tiers.slice().reverse();
    return tiers.map(function(tier){return tower(tier,t[tier]==null?0:t[tier],HMAX[tier],RW[tier],nb)}).join('');
  }
  function zone(s,seat,dirSeat){var p=bySeat(s,seat);if(!p.front)return '';var nbSeat=Object.keys(p.front).filter(function(k){return k===dirSeat})[0];
    if(!nbSeat){var ks=Object.keys(p.front);nbSeat=(dirSeat==='left'||dirSeat==='top')?ks[0]:ks[1]}
    var l=laneOf(seat,nbSeat);return l?'<div class="zone">'+sideBlock(s,l,seat)+'</div>':''}
  function renderSeat(s,seat){
    var p=bySeat(s,seat), el=$('#seat-'+seat), h=seatHead(s,p);
    if(seat==='top'||seat==='bottom'){
      h+='<div class="towers">'+towersOf(p,'left',1)+zone(s,seat,'left')+keep(p)+zone(s,seat,'right')+towersOf(p,'right',-1)+'</div>';
      if(seat==='top')h+=tacTags(p);
      else{
        var cards=p.tactics.map(function(t){return tcard(t.id,t.lv,t.lv<3?'<span class="up" data-act="upgrade" data-tac="'+t.id+'">升級 1</span>':'')}).join('');
        for(var i=p.tactics.length;i<2;i++)cards+='<div class="tcard empty">空戰術欄</div>';
        h+='<div class="my-tacs">'+cards+'</div>';
      }
    } else {
      h+='<div class="lrow">'+towersOf(p,'top',1)+zone(s,seat,'top')+'</div>'+keep(p)+'<div class="lrow">'+zone(s,seat,'bottom')+towersOf(p,'bottom',-1)+'</div>'+tacTags(p);
    }
    el.innerHTML=h;
    el.classList.toggle('active-turn',seat===s.turn);
  }
  function defenseOf(s,lane,seat){
    var side=s.lanes[lane][seat], n=side.armies.length, bonus=0;
    if(side.def!=null)return {n:n,bonus:side.def-n,tok:side.tok||0};
    if(side.crushed)bonus++;
    var p=bySeat(s,seat);
    if(!n&&p.tech.earth>=(window.Rules?Rules.STAR_AT[2]:2))bonus++;        /* 地 2★【岩壁】：空戰線防禦 1 */
    return {n:n,bonus:bonus};
  }
  function laneBars(s,lane){
    var F=s.lanes[lane].front;if(!F)return '';var seats=LANES[lane],A=seats[0],B=seats[1],fa=F[A];var NM=['外塔','內塔','主堡'];
    function bar(seat){var f=F[seat],p=bySeat(s,seat);if(f.dead)return '<div class="lf-b '+(f.dead>0?'win':'dead')+'">'+pl(p,seat===s.me)+'<b>'+(f.dead>0?'攻破':'崩潰')+'</b></div>';
      var v=Math.round(f.hp/f.max*100),role=f.rel>0?'攻':f.rel<0?'守':'';
      var me=seat===s.me,tag=me?'<span class="who me">'+ic('i-user')+'</span>':'<span class="who"><i></i></span>';
      return '<div class="lf-b c-'+seat+(me?' mine':'')+(f.rel<0?' def':f.rel>0?' att':'')+'" style="--v:'+v+'">'+tag+'<span class="hp"><i></i></span><em>'+f.hp+'</em>'+(role?'<i class="r">'+role+'</i>':'')+'</div>'}
    var dq=fa.rel>0?bySeat(s,B):bySeat(s,A),where=fa.rel===0?'外塔':(dq.seat===s.me?'你的':dq.order+'P ')+NM[Math.min(Math.abs(fa.rel),2)];
    var first=B===s.me?A:A===s.me?B:A,second=first===A?B:A;   /* 你的血條固定在下方 */
    return '<div class="lf-bars"><span class="lf-w">'+ic('i-clash')+where+'</span>'+bar(first)+bar(second)+'</div>'}
  /* 血條跟著戰線走：在外塔＝角落；推到某人內塔／主堡＝畫在那座塔旁邊 */
  function barAt(s,seat,nb,where){var l=laneOf(seat,nb);if(!l||!s.lanes[l].front)return '';var f=s.lanes[l].front[seat];if(!f||f.dead)return '';
    if(where==='inner'&&f.rel===-1)return laneBars(s,l);if(where==='keep'&&f.rel<=-2)return laneBars(s,l);return ''}
  function laneFront(s,lane){
    var F=s.lanes[lane].front;if(!F)return '';var seats=LANES[lane],A=seats[0],B=seats[1],fa=F[A],rw=(bySeat(s,A).frontRw||[5])[0];
    var oc=fa.rel>0?A:fa.rel<0?B:'';var here=fa.rel===0||F[A].dead||F[B].dead;
    return '<div class="lane-front'+(here?'':' away')+'"><div class="ft ft-'+(fa.rel===0?'front':'mine')+(oc?' c-'+oc:'')+'" title="外塔（共用）">'+ic('t-outer','ti')+'<span class="rw">+'+rw+'</span>'+(fa.rel===0?'<i class="fmark">'+ic('i-clash')+'</i>':'')+'</div>'+
      (here?laneBars(s,lane):'<span class="lf-away">'+(oc?(oc===s.me?'<span class="who me">'+ic('i-user')+'</span>你':pl(bySeat(s,oc),false))+'佔領':'')+'</span>')+'</div>';
  }
  function renderLane(s,lane){
    var h=laneFront(s,lane)+'<span class="vs">'+ic('i-clash')+'</span>';
    if(s.lanes[lane].front){var le=$('#lane-'+lane);le.classList.add('fl');le.innerHTML=laneFront(s,lane);return}
    LANES[lane].forEach(function(seat){h+=sideBlock(s,lane,seat)});
    $('#lane-'+lane).innerHTML=h;
  }
  function laneOf(a,b){var r=null;Object.keys(LANES).forEach(function(l){if(LANES[l].indexOf(a)>=0&&LANES[l].indexOf(b)>=0)r=l});return r}
  function sideBlock(s,lane,seat){var h='';
      var p=bySeat(s,seat), side=s.lanes[lane][seat], d=defenseOf(s,lane,seat), tot=d.n+d.bonus;
      h+='<div class="side c-'+seat+(side.crushed?' crushed':'')+'" data-seat="'+seat+'" data-lane="'+lane+'"><span class="own">'+pl(p,seat===s.me)+
        '<span class="dfn'+(tot?'':' zero')+'" title="防禦">'+ic('i-shield')+tot+(d.bonus?'<span class="bonus">*</span>':'')+'</span></span>'+
        (d.tok?'<span class="dtoks" title="防禦片（擊潰／磐石）">'+new Array(d.tok+1).join('<span class="dtok">'+ic('i-shield')+'</span>')+'</span>':'')+
        side.armies.map(chip).join('')+(side.spent&&side.spent.length?'<span class="spents">'+side.spent.map(function(x){return '<span class="spent" title="用完的軍隊，下回合放回貿易軌">'+(x.el?ic('i-'+x.el):'')+x.n+'</span>'}).join('')+'</span>':'')+'</div>';
      return h;
  }
  function renderTech(s){
    var h='';
    var TOP=s.trackEnd||6;$('#tech-grid').classList.toggle('top5',TOP===5);
    (TOP===5?[[5,'5★','終局',' +6'+ic('i-trophy')],[4,'4★'],[3,'3★','進階'],[2,'2★','基礎'],[1,'1★'],[0,'起始']]:[[6,'6★','終局',' +6'+ic('i-trophy')],[5,'5★'],[4,'4★','進階'],[3,'3★'],[2,'2★','基礎'],[1,'1★'],[0,'起始']]).forEach(function(r){
      h+='<div class="star-lab'+(r[2]?' mk':'')+'" style="grid-row:'+(TOP+1-r[0])+'"><b>'+r[1]+'</b>'+(r[2]?'<small>'+r[2]+(r[3]||'')+'</small>':'')+'</div>';
    });
    ELS.forEach(function(el,ci){ h+='<div class="rail el-'+el+'" style="grid-column:'+(ci+2)+'"></div>'; });
    ELS.forEach(function(el){
      for(var st=0;st<=TOP;st++){
        var here=s.players.filter(function(p){return p.tech[el]===st}).sort(function(a,b){return a.order-b.order});
        var pawns='<span class="pawns">'+here.map(function(p){return pl(p,p.seat===s.me)}).join('')+'</span>';
        var me=bySeat(s,s.me), m=TOP===5?({2:RESEARCH[el][2],3:RESEARCH[el][4],5:RESEARCH[el][6]})[st]:RESEARCH[el][st];
        if(m){
          var tier=(TOP===5?st===2:st===2)?'basic':(TOP===5?st===3:st===4)?'adv':'final', mine=me.tech[el]>=st;
          h+='<button class="tc ms '+tier+(mine?' mine':'')+' el-'+el+'" data-track="'+el+'" data-step="'+st+'" style="--step:'+st+'">'+
            '<span class="nm">'+m.nm+'</span><span class="fx">'+m.fx+'</span>'+pawns+'</button>';
        } else {
          var here2=me.tech[el]===st;
          h+='<div class="tc'+(st===0?' start':'')+(here2?' here':'')+(st<me.tech[el]?' passed':'')+' el-'+el+'" data-track="'+el+'" data-step="'+st+'" style="--step:'+st+'">'+
            (st===0?'<span class="tl">'+ic('i-'+el)+'</span>':'')+pawns+'</div>';
        }
      }
    });
    $('#tech-grid').innerHTML=h;
  }
  function renderMarket(s){
    if(s.tracks)return renderTracks(s);
    var h='<span class="plaque">貿易</span>';
    ELS.forEach(function(el){
      var m=s.market[el], pips='';
      for(var i=0;i<4;i++)pips+='<i'+(i<m.stock?'':' class="off"')+'></i>';
      h+='<div class="mkt el-'+el+'" data-el="'+el+'" style="--p:'+m.price+'"><span class="mkt-el">'+ic('i-'+el)+EL[el].n+'</span><b class="price">'+m.price+ic('i-trophy','pu')+'</b>'+
        '<span class="stock" title="庫存 '+m.stock+'/4">'+pips+'</span>'+
        '<span class="mkt-btns"><button class="btn-buy" data-act="buy" data-el="'+el+'"'+(m.stock?'':' disabled')+'>買'+(m.buy!=null?'<i class="mv up">▲'+m.mb+'</i>':'')+'</button><button class="btn-sell" data-act="sell" data-el="'+el+'">賣'+(m.sell!=null?'<i class="mv dn">▼'+m.ms+'</i>':'')+'</button></span></div>';
    });
    $('#trade-board').innerHTML=h;
  }
  var DUALS={wa:['wind','water'],ef:['earth','fire']};
  function card(el,extra){if(el==='all')return '<button class="card quad" data-el="all"'+(extra||'')+'><span class="dic">'+ic('i-wind')+ic('i-earth')+ic('i-water')+ic('i-fire')+'</span><span class="cn">四色</span></button>';var d=DUALS[el];
    if(d)return '<button class="card dual el-'+d[0]+'" data-el="'+el+'" style="--el2:var(--'+d[1]+')"'+(extra||'')+'><span class="dic">'+ic('i-'+d[0])+ic('i-'+d[1])+'</span><span class="cn">'+EL[d[0]].n+'/'+EL[d[1]].n+'</span></button>';
    return '<button class="card el-'+el+'" data-el="'+el+'"'+(extra||'')+'>'+ic('i-'+el)+'<span class="cn">'+EL[el].n+'</span></button>'}
  function mini(k){if(k==='all')return '<i class="mc quad">'+ic('i-wind')+ic('i-earth')+ic('i-water')+ic('i-fire')+'</i>';var d=DUALS[k];return d?'<i class="mc dual el-'+d[0]+'" style="--el2:var(--'+d[1]+')">'+ic('i-'+d[0])+ic('i-'+d[1])+'</i>':'<i class="mc el-'+k+'">'+ic('i-'+k)+'</i>'}
  function renderTracks(s){var T=s.tracks,PR=window.Rules.TRACK_PRICE,sel=T.sel,opt=null;
    if(sel)(T.opts||[]).forEach(function(o){if(o.el===sel.el&&o.n===sel.n)opt=o});
    var h='<span class="plaque">貿易</span>'+(opt?'<button class="trk-stop" id="trk-stop">停止・'+(opt.n===1?'得 <b>+'+opt.gain+'</b>':'付 <b>−'+opt.pay+'</b>')+(opt.spring?' <small>（泉湧 '+(opt.n===1?'+':'−')+opt.spring+'）</small>':'')+' '+ic('i-trophy')+'</button>':'')+
      '<div class="trk-grid"><span class="trk-h"></span>'+PR.map(function(p,k){return '<span class="trk-p'+(k&&PR[k-1]!==p?' cut':'')+'">'+p+'</span>'}).join('');
    ELS.forEach(function(el){var row=T.cards[el],pos=0,can=(T.opts||[]).some(function(o){return o.el===el});
      h+='<span class="trk-el el-'+el+(can?' can':'')+'" data-pick="'+el+'">'+ic('i-'+el)+'</span>'+row.map(function(c,k){var cls='';
        if(c){pos++;if(sel&&sel.el===el&&pos<=sel.n)cls=' sel';else if(can&&(sel&&sel.el===el?pos===sel.n+1:pos===1))cls=' next'}
        return '<span class="trk-c'+cls+(k&&PR[k-1]!==PR[k]?' cut':'')+'"'+(c?' data-el="'+el+'" data-pos="'+pos+'"':'')+'>'+(c?mini(c):'')+'</span>'}).join('')});
    h+='</div>';$('#trade-board').innerHTML=h;
    $('#trade-board').classList.toggle('tracks',true);$('#mid-row').classList.add('tracks')}
  function renderRecruit(s){
    var b=$('#recruit-board');if(s.tracks){b.style.display='none';return}
    $$('.card,.deck',b).forEach(function(n){n.remove()});
    var h=s.recruit.map(function(el,i){return s.recruitHidden?'<span class="card back" data-slot="'+i+'"></span>':card(el,' data-slot="'+i+'"')}).join('');
    for(var i=s.recruit.length;i<5;i++)h+='<span class="card empty"></span>';
    h+='<div class="deck" title="牌庫抽完將棄牌堆重洗">'+ic('i-facedown')+'<span>牌庫 <b>'+s.deck+'</b></span><span>棄牌 <b>'+s.discard+'</b></span></div>';
    b.insertAdjacentHTML('beforeend',h);
  }
  function renderTactics(s){
    var h='<span class="plaque">'+(s.bidTac?'開戰':'戰術')+'</span>'+(s.bidTac?'':
      s.publicTactics.map(function(id){return tcard(id,0,'<span class="cost">'+ic('i-skill')+(s.learnFirst?'<s>2</s>1':(s.learnCost||2))+'</span>')}).join(''))+
      '<div class="tac-side"><span class="ts-hd">開戰</span><div id="counter-ring" title="風剋地、地剋水、水剋火、火剋風">'+RING+'</div>'+
      '<span class="war-rule"><b>克制</b> 自己 +1 片<br><b>無人防守</b> 抽 1 張</span>'+
      (s.army?'<span class="army-tbl">'+['wind','earth','water','fire'].map(function(el){var a=s.army[el];return '<span class="el-'+el+'">'+ic('i-'+el)+'<b>'+a.p+'</b>×'+a.n+'</span>'}).join('')+'</span>':'')+'</div>';
    $('#tactic-board').innerHTML=h;$('#tactic-board').classList.toggle('bidtac',!!s.bidTac);
  }
  var RING='<svg viewBox="0 0 64 64"><defs><marker id="arr" viewBox="0 0 6 6" refX="4" refY="3" markerWidth="4.5" markerHeight="4.5" orient="auto"><path d="M0 0 6 3 0 6z" fill="#f1dca0"/></marker></defs>'+
    '<g fill="none" stroke="#f1dca0" stroke-width="1.6" marker-end="url(#arr)"><path id="arc" d="M43.3 13.1A22 22 0 0 1 50.9 20.7"/><use href="#arc" transform="rotate(90 32 32)"/><use href="#arc" transform="rotate(180 32 32)"/><use href="#arc" transform="rotate(270 32 32)"/></g>'+
    '<g fill="#11141d" stroke-width="1.2"><circle cx="32" cy="10" r="8.5" stroke="var(--wind)"/><circle cx="54" cy="32" r="8.5" stroke="var(--earth)"/><circle cx="32" cy="54" r="8.5" stroke="var(--water)"/><circle cx="10" cy="32" r="8.5" stroke="var(--fire)"/></g>'+
    '<use href="#i-wind" x="26.5" y="4.5" width="11" height="11" style="color:var(--wind)"/><use href="#i-earth" x="48.5" y="26.5" width="11" height="11" style="color:var(--earth)"/>'+
    '<use href="#i-water" x="26.5" y="48.5" width="11" height="11" style="color:var(--water)"/><use href="#i-fire" x="4.5" y="26.5" width="11" height="11" style="color:var(--fire)"/>'+
    '<text x="32" y="36" text-anchor="middle" font-size="10" font-weight="700" fill="#c9a55c" font-family="serif">剋</text></svg>';
  function renderHand(s){
    var h=s.hand.map(function(el,k){return card(el,s.handIds?' data-id="'+s.handIds[k]+'"':'')}).join('');
    for(var i=s.hand.length;i<(s.handCap||8);i++)h+='<span class="card empty"></span>';
    $('#player-hand').innerHTML=h; $('#hand-count').textContent=s.hand.length;if($('#hand-cap'))$('#hand-cap').textContent=s.handCap||8;
  }
  function renderLog(s){
    $('#log-list').innerHTML=s.log.map(function(l){
      if(l.round)return '<li class="round">'+l.round+'</li>';
      return '<li class="c-'+l.seat+'"><time>'+l.phase+'</time>'+l.html+'</li>';
    }).join('');
  }
  function renderRules(){$('#rules-list').innerHTML=RULES_TEXT.map(function(t){return '<li>'+t+'</li>'}).join('')}

  var STATE=null;
  var UI={
    render:function(s){
      STATE=s; renderTop(s); SEATS.forEach(function(seat){renderSeat(s,seat)});
      Object.keys(LANES).forEach(function(l){renderLane(s,l)});
      renderTech(s); renderMarket(s); renderRecruit(s); renderTactics(s); renderHand(s); renderLog(s);
      UI.syncHand(); UI.syncRecruit();
    },
    showView:function(id){ $$('.view').forEach(function(v){v.classList.toggle('active',v.id===id)}); if(id!=='view-game')UI.closeSheet(); },
    openSheet:function(mode,o){ var sh=$('#bottom-sheet'); if(mode){sh.dataset.mode=mode; if(FILL[mode])FILL[mode](o||{});} sh.classList.add('open'); sh.setAttribute('aria-hidden','false'); },
    closeSheet:function(){ var sh=$('#bottom-sheet'); sh.classList.remove('open'); sh.setAttribute('aria-hidden','true'); if(['attack','research'].indexOf($('#view-game').dataset.focus)>=0)UI.setFocus(); },
    setFocus:function(f){ var g=$('#view-game'); g.dataset.focus=f||g.dataset.phase; },
    setPhase:function(p){ var g=$('#view-game'); g.dataset.phase=p; g.dataset.focus=p; var seen=false;
      $$('#phase-bar .phase').forEach(function(el){ var cur=el.dataset.phase===p; if(cur){seen=true;$('#phase-hint').textContent=el.dataset.hint;}
        el.classList.toggle('current',cur); el.classList.toggle('done',!cur&&!seen); });
      $('#tech-board').classList.remove('targeting'); },
    syncHand:function(){ var n=$$('#player-hand .card.selected').length; $('#player-hand').classList.toggle('has-sel',n>0); $('#sel-count').textContent=n;
      $('#control').classList.toggle('has-selection',n>0); $$('#act-row [data-act]').forEach(function(b){b.disabled=!n}); },
    syncRecruit:function(){ var n=$$('#recruit-board .card.selected').length; $('#recruit-count').textContent=n; $('#recruit-confirm').disabled=!n; },
    fx:function(el,name){ if(!el)return; var c='fx-'+name; el.classList.remove(c); void el.offsetWidth; el.classList.add(c);
      el.addEventListener('animationend',function(){el.classList.remove(c)},{once:true}); },
    data:{EL:EL,RESEARCH:RESEARCH,TACTICS:TACTICS,LANES:LANES,ROMAN:ROMAN},
    h:{ic:ic,pl:pl,card:card,bySeat:bySeat,chip:chip,tcard:tcard},
    state:function(){return STATE}
  };

  /* ---------- 浮層內容 ---------- */
  var FILL={
    war:function(o){
      var s=STATE, me=bySeat(s,s.me), el=o.el||'water', lane=o.lane||'br';
      $('#war-el').innerHTML=ELS.map(function(e){return '<button class="pick sm el-'+e+(e===el?' selected':'')+'" data-el="'+e+'">'+ic('i-'+e)+'<b>'+EL[e].n+' '+EL[e].p+'⚔</b><span>× '+EL[e].t+' 片</span></button>'}).join('');
      var L=bySeat(s,'left'), R=bySeat(s,'right');
      $('#war-lane').innerHTML='<button class="pick sm'+(lane==='bl'?' selected':'')+'" data-lane="bl"><b>◄ 左線</b><span>進攻 '+L.order+'P</span></button>'+
        '<button class="pick sm'+(lane==='br'?' selected':'')+'" data-lane="br"><b>右線 ►</b><span>進攻 '+R.order+'P</span></button>'+
        '<button class="pick sm" data-lane="keep"'+(me.tech.wind>=(window.Rules?Rules.STAR_AT[6]:6)?'':' disabled')+'><b>主堡</b><span>需風 5★</span></button>';
      var beat={wind:'fire',earth:'wind',water:'earth',fire:'water'}[el];
      $('#war-summary').innerHTML='棄 3 張'+EL[el].n+' ➔ 放置 <b>'+EL[el].t+' 片 '+EL[el].n+EL[el].p+'⚔</b>，帶 1 枚新軍隊標記；'+EL[beat].n+'的價格 +1；'+EL[el].n+'軌研發 +1。';
      $('#war-order').innerHTML='觸發順序（點擊對調）：'+me.tactics.map(function(t,i){return '<span class="tac" data-tac="'+t.id+'"><b>'+(i+1)+'</b>'+TACTICS[t.id].n+'<i>'+ROMAN[t.lv-1]+'</i></span>'}).join('')+(me.tactics.length?'':'<span style="color:var(--mute)">尚無戰術</span>');
    },
    research:function(o){
      var el=o.el||'wind', me=bySeat(STATE,STATE.me), st=me.tech[el], to=Math.min(6,st+2), m=RESEARCH[el][to]||RESEARCH[el][to-1];
      $('#research-track').textContent=EL[el].n;
      $('#research-desc').innerHTML='棄已選的 4 張（至少 2 張'+EL[el].n+'）➔ 從 <b>'+st+'★</b> 前進到 <b>'+to+'★</b>'+(RESEARCH[el][to]?'，拿到【'+RESEARCH[el][to].nm+'】'+RESEARCH[el][to].full:'。');
    },
    target:function(o){
      var s=STATE, id=o.tac||'guerrilla', lv=o.lv||2;
      $('#target-title').textContent=TACTICS[id].n+' · 選擇目標對手';
      $('#target-desc').textContent=TACTICS[id].full[lv-1];
      $('#target-options').innerHTML=s.players.filter(function(p){return p.seat!==s.me}).map(function(p,i){
        return '<button class="pick sm c-'+p.seat+(i===0?' selected':'')+'" data-seat="'+p.seat+'">'+pl(p)+'<span>'+ic('i-trophy')+p.score+' · '+ic('i-cards')+p.hand+' 張</span></button>'}).join('');
    },
    tactic:function(o){
      var id=o.tac||STATE.publicTactics[0], d=TACTICS[id], me=bySeat(STATE,STATE.me), own=me.tactics.filter(function(t){return t.id===id})[0];
      $('#tactic-title').textContent=d.n+'（'+d.o+'）';
      $('#tactic-detail').innerHTML=d.full.map(function(t,i){return '<div class="lv"><i>'+ROMAN[i]+'</i><span>'+t+(own&&own.lv===i+1?'<small>目前</small>':'')+'</span></div>'}).join('');
      $('#tactic-desc').innerHTML=own?(own.lv<3?'升級花 1 戰術點。':'已是最高級。'):'學新戰術花 2 戰術點（第一張 1 點；最多持有 2 張）；用 3 點可轉升：把你一張未滿 3 級的戰術換成這張，等級＋1。你有 <b>'+me.sp+'</b> 點。';
    },
    discard:function(){
      $('#sheet-discard-cards').innerHTML=STATE.hand.concat(['wind','earth']).map(function(e){return card(e)}).join('');
    }
  };

  /* ---------- 點擊（預覽用；接引擎後改成回報給引擎） ---------- */
  document.addEventListener('click',function(e){
    var t=e.target, el, g=$('#view-game');
    if(el=t.closest('[data-sheet-close]')){ UI.closeSheet(); return; }
    if(el=t.closest('[data-view]')){ UI.showView(el.dataset.view); if(el.dataset.previewPhase)UI.setPhase(el.dataset.previewPhase);
      if(el.dataset.sheet){ if(el.dataset.sheet==='war')UI.setFocus('attack'); UI.openSheet(el.dataset.sheet);} return; }
    if(el=t.closest('#player-hand .card:not(.empty)')){ el.classList.toggle('selected'); UI.syncHand(); return; }
    if(el=t.closest('#bottom-sheet .card')){ el.classList.toggle('selected'); return; }
    if(el=t.closest('.pick')){ [].forEach.call(el.parentNode.children,function(p){p.classList.toggle('selected',p===el)});
      if(el.parentNode.id==='war-el'||el.parentNode.id==='war-lane'){ var se=$('#war-el .selected'), sl=$('#war-lane .selected'); FILL.war({el:se&&se.dataset.el,lane:sl&&sl.dataset.lane}); }
      return; }
    if(el=t.closest('#war-order .tac')){ var me=bySeat(STATE,STATE.me); me.tactics.reverse(); FILL.war({el:$('#war-el .selected').dataset.el,lane:$('#war-lane .selected').dataset.lane}); return; }
    if(el=t.closest('#recruit-board .card:not(.empty)')){ if(['prep','recruit','trade'].indexOf(g.dataset.phase)<0)return;
      if(el.classList.contains('selected')||$$('#recruit-board .card.selected').length<2)el.classList.toggle('selected'); UI.syncRecruit(); return; }
    if(el=t.closest('[data-act="upgrade"]')){ UI.openSheet('tactic',{tac:el.dataset.tac}); return; }
    if(el=t.closest('.tcard[data-tac],.tac[data-tac]')){ UI.openSheet('tactic',{tac:el.dataset.tac}); return; }
    if(el=t.closest('#act-row [data-act="research"]')){ var on=$('#tech-board').classList.toggle('targeting'); UI.setFocus(on?'research':'');
      $$('#tech-grid .tc').forEach(function(c){c.classList.toggle('on',on)}); return; }
    if($('#tech-board').classList.contains('targeting')&&(el=t.closest('#tech-grid .tc'))){ $('#tech-board').classList.remove('targeting');
      UI.setFocus('research'); UI.openSheet('research',{el:el.dataset.track}); return; }
    if(el=t.closest('#act-row [data-act="war"]')){ UI.setFocus('attack'); UI.openSheet('war'); return; }
    if(el=t.closest('#phase-bar .phase')){ UI.setPhase(el.dataset.phase); return; }
    if(el=t.closest('.tower:not(.destroyed):not(.keep)')){ UI.fx(el,'hit'); return; }
    if(el=t.closest('.stat.score b')){ UI.fx(el,'score'); return; }
  });

  /* 精簡模式：依 #app 實際高度（以 em 計）切換，不看螢幕比例；桌機高視窗也會正常展開 */
  function fitMode(){var a=document.getElementById('app'),fs=parseFloat(getComputedStyle(a).fontSize);a.classList.toggle('compact',a.clientHeight/fs<74)}
  fitMode(); window.addEventListener('resize',fitMode);
  window.UI=UI;
  /* =========================================================
     引導：輪到你時亮出「現在要看、要按」的地方，並用提示泡說明
     UI.guide()：依 data-phase 自動判斷；不是你的回合就顯示「等待 nP」
     ========================================================= */
  var GUIDE={
    war:{tip:'你的軍隊正在跑分',sel:function(){return myLaneSides()},at:null},
    trade:{tip:'點一條軌拿牌',sel:function(){return ['#trade-board']},at:'#trade-board'},
    prep:{tip:'從招募區拿 2 張',step:1,sel:function(){var r=['#recruit-board .card:not(.empty)'];
      var me=bySeat(STATE,STATE.me); if(me.sp>=2&&me.tactics.length<2)r.push('#tactic-board .tcard'); if(me.sp>=1)r.push('#seat-bottom .up'); return r},at:'#recruit-board'},
    recruit:{tip:'從招募區拿 2 張',step:1,sel:function(){return ['#recruit-board .card:not(.empty)']},at:'#recruit-board'},
    bid:{tip:'選手牌，點研發卡出價',sel:function(){return ['#bid-cards .rc']},at:'#bid-board'},
    tactic:{tip:'',sel:function(){return []},at:null},
    action:{tip:'選 3 張同色出戰',sel:function(){return ['#player-hand .card:not(.empty)']},at:'#player-hand'},
    research:{tip:'點要推進的研發軌',sel:function(){return []},at:'#tech-board'},
    attack:{tip:'選屬性和要進攻的戰線',sel:function(){return []},at:'#bottom-sheet'}
  };
  function myLaneSides(){var r=[];Object.keys(LANES).forEach(function(l){if(LANES[l].indexOf(STATE.me)>=0)r.push('.side[data-lane="'+l+'"][data-seat="'+STATE.me+'"]')});return r}
  function clearGuide(){$$('.guide').forEach(function(n){n.classList.remove('guide')})}
  function placeCoach(html,cls,anchorSel){
    var c=$('#coach'), g=$('#view-game'), a=anchorSel&&$(anchorSel);
    c.className=''; c.innerHTML=html; if(cls)c.classList.add(cls);
    var gr=g.getBoundingClientRect(), top;
    if(a&&anchorSel!=='#bottom-sheet'){var r=a.getBoundingClientRect();
      if(r.top-gr.top>c.offsetHeight+12){top=r.top-gr.top-c.offsetHeight-8;c.classList.add('down')}else{top=r.bottom-gr.top+8;c.classList.add('up')}}
    else top=$('#control').getBoundingClientRect().top-gr.top-c.offsetHeight-8;
    c.style.top=top+'px'; requestAnimationFrame(function(){c.classList.add('show')});
  }
  UI.guide=function(){
    if(!STATE)return; clearGuide();
    var g=$('#view-game'), mine=STATE.turn===STATE.me;
    if(!mine){var p=bySeat(STATE,STATE.turn);
      placeCoach('<span class="dot c-'+p.seat+'"></span>等待 '+p.order+'P 行動…','wait',null); return;}
    var key=g.dataset.focus in GUIDE?g.dataset.focus:g.dataset.phase, d=GUIDE[key]; if(!d){$('#coach').classList.remove('show');return}
    d.sel().forEach(function(s){$$(s).forEach(function(n){n.classList.add('guide')})});
    if(key==='action'){var n=$$('#player-hand .card.selected').length; if(n){clearGuide();
      var ok3=n===3, ok4=n===4;
      if(ok3)$('#act-row [data-act="war"]').classList.add('guide'); 
      placeCoach(ok3?'按「出戰」':'已選 '+n+' 張：出戰要 3 張同色','down','#act-row');return;}}
    if((key==='prep'||key==='recruit')&&$$('#recruit-board .card.selected').length===2){clearGuide();$('#recruit-confirm').classList.add('guide');placeCoach('按「拿取」','down','#recruit-board');return}
    placeCoach((d.step?'<span class="step">'+d.step+'</span>':'')+d.tip,'',d.at);
  };
  var _setPhase=UI.setPhase; UI.setPhase=function(p){_setPhase(p);UI.guide()};
  var _setFocus=UI.setFocus; UI.setFocus=function(f){_setFocus(f);UI.guide()};
  var _syncHand=UI.syncHand; UI.syncHand=function(){_syncHand();var ph=$('#view-game').dataset.phase;if(ph==='action')UI.guide();if(ph==='bid'&&UI.bidHint)UI.bidHint()};
  var _syncRecruit=UI.syncRecruit; UI.syncRecruit=function(){_syncRecruit();var ph=$('#view-game').dataset.phase;if(ph==='prep'||ph==='recruit'||ph==='trade')UI.guide()};
  var _closeSheet=UI.closeSheet; UI.closeSheet=function(){_closeSheet();UI.guide()};
  var _openSheet=UI.openSheet; UI.openSheet=function(m,o){_openSheet(m,o);$('#coach').classList.remove('show');clearGuide()};
  window.addEventListener('resize',function(){UI.guide()});

  /* =========================================================
     動畫：全部回傳 Promise，引擎可以 await 依序播放
     ========================================================= */
  var REDUCED=matchMedia('(prefers-reduced-motion:reduce)').matches;
  function wait(ms){return new Promise(function(r){setTimeout(r,REDUCED?0:ms)})}
  function layer(){return $('#fx-layer')}
  function center(el){var r=el.getBoundingClientRect(),g=$('#view-game').getBoundingClientRect();return {x:r.left-g.left+r.width/2,y:r.top-g.top+r.height/2,w:r.width,h:r.height}}
  function add(html,cls){var d=document.createElement('div');d.className=cls;d.innerHTML=html||'';layer().appendChild(d);return d}
  function play(el,frames,opt){if(REDUCED){el.remove();return Promise.resolve()}
    return el.animate(frames,Object.assign({duration:500,easing:'cubic-bezier(.3,.8,.3,1)',fill:'forwards'},opt)).finished.then(function(){el.remove()})}
  var A={
    banner:function(title,sub,cls){var b=add('<b>'+title+'</b>'+(sub?'<span>'+sub+'</span>':''),'banner '+(cls||''));
      return play(b,[{opacity:0,transform:'scaleY(.2)'},{opacity:1,transform:'none',offset:.15},{opacity:1,offset:.8},{opacity:0,transform:'translateY(-.6em)'}],{duration:1500})},
    float:function(target,text,kind){var c=center(target),f=add(text,'float '+(kind||'gain'));f.style.left=c.x+'px';f.style.top=c.y+'px';
      return play(f,[{transform:'translate(-50%,-50%) scale(.6)',opacity:0},{transform:'translate(-50%,-90%) scale(1.25)',opacity:1,offset:.25},{transform:'translate(-50%,-220%) scale(1)',opacity:0}],{duration:1100,easing:'ease-out'})},
    burst:function(target,el){var c=center(target),b=add('','burst el-'+el);b.style.left=c.x+'px';b.style.top=c.y+'px';
      return play(b,[{transform:'scale(.2)',opacity:1},{transform:'scale(1.6)',opacity:0}],{duration:550,easing:'ease-out'})},
    /* 飛行：把一段 HTML 從 from 元素飛到 to 元素，可帶弧度 */
    fly:function(from,to,html,cls,opt){opt=opt||{};var a=center(from),b=center(to),f=add(html,'fly '+(cls||''));
      var w=f.offsetWidth||0,h=f.offsetHeight||0,arc=opt.arc==null?-40:opt.arc,mx=(a.x+b.x)/2,my=Math.min(a.y,b.y)+arc;
      function T(x,y,s,r){return 'translate('+(x-w/2)+'px,'+(y-h/2)+'px) scale('+s+') rotate('+(r||0)+'deg)'}
      return play(f,[{transform:T(a.x,a.y,1,0)},{transform:T(mx,my,opt.mid||1.1,opt.spin||0),offset:.5},{transform:T(b.x,b.y,opt.end||.6,opt.spin?opt.spin*2:0),opacity:opt.fade?0:1}],{duration:opt.ms||600,delay:opt.delay||0})},
    /* 出戰：手牌 3 張飛到戰線 ➔ 軍隊落下 ➔ 新軍隊標記蓋上 */
    deploy:function(lane,el,count){
      var side=$('.side[data-lane="'+lane+'"][data-seat="'+STATE.me+'"]'), hand=$$('#player-hand .card.selected');
      if(!hand.length)hand=[].slice.call($$('#player-hand .card[data-el="'+el+'"]'),0,3);
      var flights=[].map.call(hand,function(c,i){var p=A.fly(c,side,card(el),'card',{ms:520,delay:i*90,arc:-60,end:.35,spin:i%2?8:-8,fade:true});c.style.visibility='hidden';return p});
      return Promise.all(flights).then(function(){
        side.insertAdjacentHTML('beforeend',chip({el:el,n:count||EL[el].t,fresh:1}));
        var ch=side.lastElementChild; UI.fx(ch,'drop'); A.burst(ch,el);
        var d=side.querySelector('.dfn'); if(d){var n=+d.textContent.replace(/\D/g,'')+1;d.lastChild.nodeType===3;d.classList.remove('zero');d.innerHTML=ic('i-shield')+n;UI.fx(d,'score')}
        hand.forEach(function(c){c.remove()}); $('#player-hand').insertAdjacentHTML('beforeend','<span class="card empty"></span><span class="card empty"></span><span class="card empty"></span>');
        UI.syncHand(); return wait(500);
      });
    },
    /* 跑分攻擊：戰線上的軍隊發出光球打向對方最外側活著的塔 */
    strike:function(lane,seat,dmg,opt){opt=opt||{};
      var side=$('.side[data-lane="'+lane+'"][data-seat="'+seat+'"]'), foe=LANES[lane][0]===seat?LANES[lane][1]:LANES[lane][0];
      var src=side.querySelector('.chip')||side, t=$('#seat-'+foe+' .tower[data-flank="'+seat+'"]:not(.destroyed)[data-tier="outer"]')||$('#seat-'+foe+' .tower[data-flank="'+seat+'"]:not(.destroyed)');
      if(!t)return Promise.resolve();
      var el=src.dataset&&src.dataset.el||'wind';
      UI.fx(src,'score');
      return A.fly(src,t,'<span class="orb el-'+el+'"></span>','',{ms:520,arc:-30,end:1.2}).then(function(){
        UI.fx(t,'hit'); A.burst(t,el); A.float(t,'−'+dmg,'dmg');
        var hp=t.querySelector('.hpn'), max=HMAX[t.dataset.tier]||20, v=Math.max(0,+hp.textContent-dmg);
        hp.textContent=v; t.style.setProperty('--v',Math.round(v/max*100));
        if(v===0){return wait(350).then(function(){t.classList.add('destroyed');UI.fx(t,'crumble');
          var sc=$('#seat-'+seat+' .stat.score b'); A.float(t,'摧毀！','word');
          return wait(300).then(function(){A.fly(t,sc,'<b class="float gain" style="position:static;transform:none">+'+(RW[t.dataset.tier]||0)+'</b>','',{ms:700,arc:-50,end:1});
            return wait(700)}).then(function(){UI.fx(sc,'score');sc.textContent=+sc.textContent+(RW[t.dataset.tier]||0);
            A.float($('#seat-'+foe+' .stat.sp'),'+2','sp');return wait(600)});});}
        return wait(500);
      });
    },
    /* 克制：兩支軍隊之間爆出「克制」，被克制方掉 1 片，雙方技能點 +1 */
    counter:function(lane,winSeat,loseSeat){
      var w=$('.side[data-lane="'+lane+'"][data-seat="'+winSeat+'"] .chip'), l=$('.side[data-lane="'+lane+'"][data-seat="'+loseSeat+'"] .chip');
      if(!w||!l)return Promise.resolve();
      A.burst(l,w.dataset.el); A.float($('#lane-'+lane),'克制！','word'); UI.fx(l,'hit');
      var stk=l.querySelector('.stk'); stk.textContent='×'+Math.max(0,+stk.textContent.slice(1)-1);
      A.float($('#seat-'+winSeat+' .stat.sp'),'+1','sp'); A.float($('#seat-'+loseSeat+' .stat.sp'),'+1','sp');
      return wait(1000);
    },
    /* 研發：標籤沿軌道一格一格往上跳；走到 ★ 時站牌亮起並跳出獲得的技能 */
    research:function(seat,el,from,to){
      var p=bySeat(STATE,seat), chain=Promise.resolve(), tag=pl(p,seat===STATE.me);
      function cell(st){return $('#tech-grid .tc[data-track="'+el+'"][data-step="'+st+'"]')}
      var start=cell(from).querySelector('.pl.c-'+seat); if(start)start.style.visibility='hidden';
      for(var st=from;st<to;st++)(function(a,b){chain=chain.then(function(){
        return A.fly(cell(a),cell(b),tag,'',{ms:280,arc:-8,mid:1.3,end:1}).then(function(){var c=cell(b);
          if(!c.classList.contains('ms')){c.classList.add('passed');UI.fx(c,'node')}})})})(st,st+1);
      return chain.then(function(){
        if(start)start.remove(); var c=cell(to); c.querySelector('.pawns').insertAdjacentHTML('beforeend',tag);
        var m=RESEARCH[el][to];
        if(m){c.classList.add('mine');UI.fx(c,'unlock');A.burst(c,el);return A.banner('獲得【'+m.nm+'】','<span class="ei el-'+el+'">'+ic('i-'+el)+'</span> '+to+'★　'+m.full).then(function(){return wait(100)})}
        return wait(300);
      });
    },
    /* 準備：招募區的牌飛進手牌 */
    recruit:function(){var sel=$$('#recruit-board .card.selected'),empty=$$('#player-hand .card.empty');
      return Promise.all([].map.call(sel,function(c,i){var to=empty[i]||$('#player-hand');var e=c.dataset.el;c.style.visibility='hidden';
        return A.fly(c,to,card(e),'card',{ms:500,delay:i*120,arc:-30,end:1}).then(function(){if(empty[i])empty[i].outerHTML=card(e)})})).then(function(){UI.syncHand()})},
    turnStart:function(){var p=bySeat(STATE,STATE.turn);
      return A.banner(STATE.turn===STATE.me?'輪到你了':p.order+'P 的回合','第 '+STATE.round+' 回合').then(function(){UI.setPhase('war')})}
  };
  UI.anim=A;

  /* 預覽：動畫示範 */
  document.addEventListener('click',function(e){var b=e.target.closest('[data-demo]');if(!b)return;
    var d=b.dataset.demo; setTimeout(function(){
      if(d==='turn'){UI.setPhase('war');A.turnStart().then(function(){return wait(1200)}).then(function(){UI.setPhase('trade')}).then(function(){return wait(1800)}).then(function(){UI.setPhase('prep')})}
      if(d==='deploy'){UI.setPhase('action');var hs=$$('#player-hand .card[data-el="water"]');[].slice.call(hs,0,3).forEach(function(c){c.classList.add('selected')});UI.syncHand();
        wait(700).then(function(){return A.deploy('br','water',2)}).then(function(){return A.counter('bl','bottom','left')})}
      if(d==='strike'){UI.setPhase('war');A.strike('br','bottom',2).then(function(){return A.strike('bl','bottom',4)}).then(function(){return A.strike('tl','left',20)})}
      if(d==='research'){UI.setPhase('action');A.research('bottom','earth',0,2).then(function(){return A.research('bottom','wind',2,4)})}
    },350);});

  renderRules();
})();
</script>

<script id="mock-state">
/* 預覽用假資料（網址加 ?dev 才載入）：格式＝引擎交給 UI.render 的 state */
if(/[?&]mock=1\b/.test(location.search))UI.render({
  round:6, winScore:60, me:'bottom', turn:'bottom',
  players:[
    {seat:'bottom',order:3,score:24,hand:7,cups:1,sp:1,tactics:[{id:'raid',lv:2},{id:'fort',lv:1}],
     towers:{left:{outer:7,inner:20},right:{outer:0,inner:14}},tech:{wind:2,earth:0,water:6,fire:2}},
    {seat:'left',order:4,score:17,hand:6,cups:2,sp:0,tactics:[{id:'guerrilla',lv:1}],
     towers:{top:{outer:15,inner:20},bottom:{outer:3,inner:20}},tech:{wind:1,earth:2,water:0,fire:0}},
    {seat:'top',order:1,score:21,hand:5,cups:0,sp:2,tactics:[{id:'plunder',lv:2},{id:'muster',lv:1}],
     towers:{left:{outer:9,inner:20},right:{outer:0,inner:0}},tech:{wind:4,earth:2,water:5,fire:1}},
    {seat:'right',order:2,score:15,hand:4,cups:0,sp:3,tactics:[],
     towers:{top:{outer:15,inner:17},bottom:{outer:0,inner:20}},tech:{wind:0,earth:1,water:2,fire:3}}
  ],
  lanes:{
    tl:{left:{armies:[{el:'earth',n:2}]},top:{armies:[{el:'water',n:1}]}},
    tr:{top:{armies:[]},right:{armies:[{el:'wind',n:5},{el:'fire',n:1,fresh:1}],crushed:true}},
    bl:{left:{armies:[{el:'fire',n:1}]},bottom:{armies:[{el:'water',n:2}]}},
    br:{bottom:{armies:[{el:'wind',n:4,fresh:2}]},right:{armies:[]}}
  },
  market:{wind:{price:3,stock:4},earth:{price:5,stock:2},water:{price:1,stock:3},fire:{price:4,stock:1}},
  recruit:['fire','wind','water','earth','wind'], deck:22, discard:9,
  publicTactics:['drill','rally'],
  hand:['wind','earth','water','water','water','fire','fire'],
  log:[
    {round:'第 6 回合'},
    {seat:'bottom',phase:'準備階段',html:'<b class="c-bottom">3P</b> 從招募區拿 2 張；花 1 技能點把【突襲】升到 Ⅱ。'},
    {seat:'bottom',phase:'開戰階段',html:'<b class="c-bottom">3P</b> 右線風軍新軍隊標記：對面無人防守，從招募區拿 1 張。跑分 2⚔，2P 外塔已毀，打內塔 −2。'},
    {seat:'right',phase:'行動階段',html:'<b class="c-right">2P</b> 棄 3 張火出戰右線；風的價格 +1。'},
    {seat:'top',phase:'行動階段',html:'<b class="c-top">1P</b> 研發水，前進 2 格到 5★。'},
    {round:'第 5 回合'},
    {seat:'left',phase:'開戰階段',html:'<b class="c-left">4P</b> 的地軍克制對面水軍：地軍 +1 片。'},
    {round:'開局'},
    {phase:'輪抽',html:'1P～4P 依序從招募區各拿 2 張，起始分數 2／2／3／5。'}
  ]
});
if(/[?&]mock=1\b/.test(location.search))UI.setPhase('action'); else document.querySelectorAll('.dev-tools').forEach(function(d){d.remove()});
</script>
