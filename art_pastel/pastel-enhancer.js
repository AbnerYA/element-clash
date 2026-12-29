/* ==========================================================================
   《元素爭霸》特化版 — 繪本粉彩表現與動畫增強層（Zero-Invasion Enhancer）
   職責：
   1. 替換圖片路徑（隊長、手牌、5 獨立聖物、領主頭像、6 去背地標、流火 token）
   2. 掛載右側 5 顆浮空貼紙掛件並以抽屜模式代理既有外交／他線／招募面板
   3. 補齊特化版專屬 M4 動畫（Cut-in 橫幅、3D 翻面、斬擊／閃電反擊、破塔雲煙、飛牌）
   絕不修改任何遊戲規則、狀態數值或 AI 決策。
   ========================================================================== */
(function () {
  'use strict';

  var params = new URLSearchParams(location.search);
  var useOld = params.get('theme') === 'old';
  if (!useOld) {
    document.body.classList.add('theme-pastel');
  } else {
    document.body.classList.remove('theme-pastel');
  }

  // 在首頁放一個輕巧主題切換鈕（方便隨時對照舊深色版 vs 新繪本版）
  function mountThemeToggle() {
    var home = document.getElementById('view-home');
    if (!home || document.getElementById('pastel-theme-toggle')) return;
    var btn = document.createElement('button');
    btn.id = 'pastel-theme-toggle';
    btn.type = 'button';
    btn.style.cssText = 'position:absolute;top:10px;right:10px;z-index:20;padding:4px 10px;border-radius:99px;border:1.8px solid #5A4942;background:rgba(255,251,244,.9);color:#5A4942;font:800 11px/1.2 inherit;cursor:pointer;box-shadow:0 2px 6px rgba(0,0,0,.2)';
    btn.textContent = useOld ? '✨ 切換繪本粉彩版' : '🌙 切回原深色版';
    btn.addEventListener('click', function () {
      var u = new URL(location.href);
      if (useOld) u.searchParams.delete('theme');
      else u.searchParams.set('theme', 'old');
      location.href = u.toString();
    });
    home.appendChild(btn);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountThemeToggle);
  else mountThemeToggle();

  if (useOld) return;

  var REDUCED = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var CAP_MAP = {
    '暗影刺客': 'guerrilla',
    '竊盜者': 'plunder',
    '十字軍': 'hold',
    '戰略家': 'investigate',
    '牧師': 'fort',
    '神射手': 'raid',
    '長征騎士': 'ambush',
    '召喚師': 'muster'
  };
  var RELIC_MAP = {
    relic_ww: 'art_pastel/relics/gale.webp',
    relic_we: 'art_pastel/relics/stormrock.webp',
    relic_wa: 'art_pastel/relics/tidewind.webp',
    relic_ea1: 'art_pastel/relics/loam.webp',
    relic_wf: 'art_pastel/relics/blazewind.webp'
  };
  var EL_ICON = {
    wind: 'art_pastel/ui/elem_wind.png',
    earth: 'art_pastel/ui/elem_earth.png',
    water: 'art_pastel/ui/elem_water.png',
    fire: 'art_pastel/ui/elem_fire.png'
  };
  var LM_MAP = {
    'i-edp-hill': ['art_pastel/landmarks/hill_intact.png', 'art_pastel/landmarks/hill_ruin.png'],
    'i-edp-tower': ['art_pastel/landmarks/tower_intact.png', 'art_pastel/landmarks/tower_ruin.png'],
    'i-edp-keep': ['art_pastel/landmarks/castle_intact.png', 'art_pastel/landmarks/castle_ruin.png']
  };
  var LORD_MAP = {
    bottom: 'art_pastel/lords/lord_bottom.webp',
    left: 'art_pastel/lords/lord_left.webp',
    top: 'art_pastel/lords/lord_top.webp',
    right: 'art_pastel/lords/lord_right.webp'
  };

  /* ---------- 動態階段／行動提示貼紙列 ＋ 可靠 z-index 外交彈窗 ＋ 他線即時摘要 ---------- */
  var openDrawerId = null;
  var awayAlertUntil = 0;
  var awayAlertLabel = '他線激戰';

  window.__pastelAwayAlert = function (msg) {
    awayAlertUntil = Date.now() + 4200;
    awayAlertLabel = msg || '他線破塔！';
    var b = document.querySelector('#pastel-action-prompts .ps-btn[data-ps="away"]');
    if (b) {
      var lbl = b.querySelector('.ps-lbl');
      if (lbl) lbl.textContent = awayAlertLabel;
      b.hidden = false;
      setTimeout(function () {
        if (Date.now() >= awayAlertUntil) b.hidden = true;
      }, 4300);
    }
  };

  function ensureDockAndBackdrop() {
    var vg = document.getElementById('view-game');
    if (!vg) return;

    // 遮罩放在 #view-game 內（z-index: 55），搭配父容器 .ps-has-drawer（z-index: 62），徹底解決彈窗被遮罩蓋住的問題！
    var bd = document.getElementById('pastel-drawer-backdrop');
    if (!bd) {
      bd = document.createElement('div');
      bd.id = 'pastel-drawer-backdrop';
      bd.addEventListener('click', closeAllDrawers);
      vg.appendChild(bd);
    } else if (bd.parentNode !== vg) {
      vg.appendChild(bd);
    }

    // 動態行動提示貼紙容器（預設全部 hidden，只有當下真的可操作／觸發階段提示時才自動跳出！）
    if (!document.getElementById('pastel-action-prompts')) {
      var dock = document.createElement('aside');
      dock.id = 'pastel-action-prompts';
      dock.setAttribute('aria-label', '階段行動提示');
      dock.innerHTML =
        '<button type="button" class="ps-btn" data-ps="dip" hidden><span class="ps-dot" id="ps-dot-dip"></span><img src="art_pastel/stickers/st_diplomacy.png" alt="外交"><span class="ps-lbl">選外交升星</span></button>' +
        '<button type="button" class="ps-btn" data-ps="rel" hidden><span class="ps-dot ok" id="ps-dot-rel">!</span><img src="art_pastel/stickers/st_relic.png" alt="聖物"><span class="ps-lbl">可換聖物！</span></button>' +
        '<button type="button" class="ps-btn" data-ps="rec" hidden><span class="ps-dot ok" id="ps-dot-rec"></span><img src="art_pastel/stickers/st_recruit.png" alt="招募"><span class="ps-lbl">招/升隊長</span></button>' +
        '<button type="button" class="ps-btn" data-ps="away" hidden><span class="ps-dot" id="ps-dot-away">!</span><img src="art_pastel/stickers/st_away.png" alt="他線"><span class="ps-lbl">他線破塔！</span></button>';
      dock.addEventListener('click', function (ev) {
        var b = ev.target.closest('.ps-btn');
        if (!b) return;
        var k = b.dataset.ps;
        if (k === 'dip') {
          toggleDrawer('ed-diplomacy-track');
        } else if (k === 'away') {
          closeAllDrawers();
          awayAlertUntil = 0;
          b.hidden = true;
          var aw = document.getElementById('ed-away-lines');
          if (aw) {
            aw.open = true;
            window.dispatchEvent(new Event('resize'));
          }
        } else if (k === 'rec' || k === 'rel') {
          closeAllDrawers();
          var rec = document.getElementById('ed-recruit');
          if (rec) {
            rec.open = true;
            var target = k === 'rel'
              ? (rec.querySelector('.relic-card.can-relic') || rec.querySelector('.relic-card') || rec)
              : rec;
            if (target.scrollIntoView) target.scrollIntoView({ behavior: 'smooth', block: 'center' });
            target.classList.remove('pfx-hud-pop');
            void target.offsetWidth;
            target.classList.add('pfx-hud-pop');
          }
        }
      });
      vg.appendChild(dock);
    }
  }

  function closeAllDrawers() {
    ['ed-diplomacy-track'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.classList.remove('ps-drawer-open');
    });
    var eco = document.getElementById('ed-economy');
    if (eco) eco.classList.remove('ps-has-drawer');
    var br = document.getElementById('battle-ring');
    if (br) br.classList.remove('ps-has-drawer');
    var bd = document.getElementById('pastel-drawer-backdrop');
    if (bd) bd.classList.remove('on');
    openDrawerId = null;
  }

  function toggleDrawer(id) {
    if (openDrawerId === id) {
      closeAllDrawers();
      return;
    }
    closeAllDrawers();
    var el = document.getElementById(id);
    if (!el) return;
    if (!el.querySelector('.ps-drawer-close')) {
      var cb = document.createElement('button');
      cb.type = 'button';
      cb.className = 'ps-drawer-close';
      cb.textContent = '✕';
      cb.setAttribute('aria-label', '關閉');
      cb.addEventListener('click', function (e) { e.stopPropagation(); closeAllDrawers(); });
      el.insertBefore(cb, el.firstChild);
    }
    var parentBand = el.closest('#ed-economy, #battle-ring');
    if (parentBand) parentBand.classList.add('ps-has-drawer');
    el.classList.add('ps-drawer-open');
    var bd = document.getElementById('pastel-drawer-backdrop');
    if (bd) bd.classList.add('on');
    openDrawerId = id;
  }

  /* ---------- 在戰場下方 #ed-away-lines 標題列即時呈現「對家／另外兩線」推線摘要 ＋ 外交快捷鈕 ---------- */
  function syncAwaySummaryBar(G, ME) {
    var aw = document.getElementById('ed-away-lines');
    if (!aw) return;
    var sum = aw.querySelector('summary');
    if (!sum) return;

    if (!sum.querySelector('.ps-away-summary')) {
      sum.innerHTML =
        '<img class="ps-away-ic" src="art_pastel/stickers/st_away.png" alt="">' +
        '<span>他線</span>' +
        '<span class="ps-away-summary" id="ps-away-summary">載入中…</span>' +
        '<button type="button" class="ps-dip-mini" id="ps-dip-mini"><img src="art_pastel/stickers/st_diplomacy.png" alt=""><span>外交</span><b id="ps-dip-star"></b></button>';
      var dipMini = sum.querySelector('#ps-dip-mini');
      if (dipMini) {
        dipMini.addEventListener('click', function (ev) {
          ev.preventDefault();
          ev.stopPropagation();
          toggleDrawer('ed-diplomacy-track');
        });
      }
    }

    // 對家頭像換上領主繪本圖
    var oppAvBox = document.querySelector('#ed-away-v .edb-opp');
    if (oppAvBox && !oppAvBox.querySelector('img.p-away-av')) {
      var avImg = document.createElement('img');
      avImg.className = 'p-away-av';
      avImg.src = LORD_MAP.top;
      avImg.alt = '對家';
      oppAvBox.appendChild(avImg);
    }

    // 即時填入另外 2 條戰線（不含自己的兩線）的目前拔河差距
    var sumBox = document.getElementById('ps-away-summary');
    var R = window.Rules;
    if (sumBox && G && G.lanes && G.players) {
      var pills = [];
      Object.keys(G.lanes).forEach(function (k) {
        var ln = G.lanes[k];
        if (!ln || !ln.sides) return;
        var ids = Object.keys(ln.sides).map(Number);
        if (ids.indexOf(ME) >= 0 || ids.length < 2) return;
        var a = G.players[ids[0]], b = G.players[ids[1]];
        if (!a || !b) return;
        var pos = R && typeof R.edPosition === 'function' ? R.edPosition(ln, a.i) : (ln.pos || 0);
        var txt = pos === 0
          ? (a.order + 'P↔' + b.order + 'P 均勢')
          : (pos > 0 ? (a.order + 'P→' + b.order + 'P +' + pos) : (b.order + 'P→' + a.order + 'P +' + (-pos)));
        var hot = Math.abs(pos) >= 4;
        pills.push('<span class="ps-away-pill' + (hot ? ' hot' : '') + '">' + txt + '</span>');
      });
      sumBox.innerHTML = pills.join('') || '<span class="ps-away-pill">點擊展開</span>';
    }

    // 更新外交鈕上的最高星等
    var starEl = document.getElementById('ps-dip-star');
    if (starEl && G && G.players && G.players[ME]) {
      var t = G.players[ME].tech || {};
      var mx = Math.max(t.wind || 0, t.earth || 0, t.water || 0, t.fire || 0);
      starEl.textContent = mx > 0 ? (mx + '★') : '';
    }
  }

  /* ---------- 通用 DOM 圖片與圖示即時換皮（含彈窗 #bottom-sheet 內的新圖！） ---------- */
  function swapAssetsIn(root) {
    if (!root || !root.querySelectorAll) return;

    // 1. 隊長圖替換（全頁面＋開局二選一彈窗＋詳情彈窗，0 漏網！）
    root.querySelectorAll('img[src*="設計稿素材/隊長/"]').forEach(function (img) {
      var m = img.getAttribute('src').match(/隊長\/([^.]+)\./);
      if (m && CAP_MAP[m[1]]) img.src = 'art_pastel/captains/' + CAP_MAP[m[1]] + '.webp';
    });

    // 1b. 議事彈窗裡的職業／隊長選擇卡（如「出戰：用哪個隊長？」）自動疊上柔霧職業立繪背景
    root.querySelectorAll('#bottom-sheet .pick').forEach(function (pick) {
      if (pick.querySelector('.st-pick')) return;
      var txt = pick.textContent || '';
      var matchedId = null;
      var capNames = Object.keys(CAP_MAP);
      for (var ci = 0; ci < capNames.length; ci++) {
        if (txt.indexOf(capNames[ci]) >= 0) {
          matchedId = CAP_MAP[capNames[ci]];
          break;
        }
      }
      var oldBg = pick.querySelector('img.p-pick-bg');
      if (!matchedId) {
        if (oldBg) oldBg.remove();
        delete pick.dataset.psCap;
        return;
      }
      var targetSrc = 'art_pastel/captains/' + matchedId + '.webp';
      pick.dataset.psCap = matchedId;
      if (oldBg) {
        if (oldBg.getAttribute('src') !== targetSrc) oldBg.src = targetSrc;
      } else {
        var bgImg = document.createElement('img');
        bgImg.className = 'p-pick-bg';
        bgImg.src = targetSrc;
        bgImg.alt = '';
        bgImg.setAttribute('aria-hidden', 'true');
        pick.insertBefore(bgImg, pick.firstChild);
      }
    });

    // 2. 手牌圖替換 + 左上屬性圓章
    root.querySelectorAll('img.ed-hand-card-img[src*="assets/ui_v9/cards/card_"]').forEach(function (img) {
      var m = img.getAttribute('src').match(/card_(\w+)\.png/);
      if (m) img.src = 'art_pastel/cards/card_' + m[1] + '.webp';
    });
    root.querySelectorAll('#player-hand .ed-hand-elem-icon').forEach(function (sp) {
      if (sp.querySelector('img.p-el-ic')) return;
      var cls = sp.className;
      var el = cls.indexOf('ed-hi-wind') >= 0 ? 'wind' : cls.indexOf('ed-hi-earth') >= 0 ? 'earth' : cls.indexOf('ed-hi-water') >= 0 ? 'water' : cls.indexOf('ed-hi-fire') >= 0 ? 'fire' : null;
      if (el && EL_ICON[el]) {
        sp.innerHTML = '<img class="p-el-ic" src="' + EL_ICON[el] + '" alt="' + el + '">';
      }
    });

    // 2b. 戰場軍隊片（.chip.ed-army / .chip）＋花費區（.edv-spent）＋軍隊詳情窗的舊白色屬性 SVG 統一換新版四色粉彩圓章！
    root.querySelectorAll('#battle-ring .chip > svg.ic.el, #ed-me-box .edv-spent i > svg, #bottom-sheet .ed-face-pop svg, #tech-grid .tc .sfx svg').forEach(function (svg) {
      var u = svg.querySelector('use');
      if (!u) return;
      var key = (u.getAttribute('href') || '').replace(/^#i-(?:edp-)?/, '');
      if (EL_ICON[key]) {
        var im = document.createElement('img');
        im.className = svg.classList.contains('el') ? 'p-army-el' : 'p-ei-ic';
        im.src = EL_ICON[key];
        im.alt = key;
        svg.replaceWith(im);
      }
    });

    // 3. 5 張聖物各自獨立插畫
    root.querySelectorAll('.relic-card[data-relic]').forEach(function (card) {
      var id = card.dataset.relic;
      if (RELIC_MAP[id]) card.style.backgroundImage = 'url("' + RELIC_MAP[id] + '")';
    });

    // 4. 領主頭像
    root.querySelectorAll('img[src*="art/lord_"]').forEach(function (img) {
      var m = img.getAttribute('src').match(/lord_(\w+)\./);
      if (m && LORD_MAP[m[1]]) img.src = LORD_MAP[m[1]];
    });

    // 5. 貿易軌小卡（.trk-c .mc）＋研發卡／聖物（.ei）全部換成新粉彩圓章圖示！
    root.querySelectorAll('#trade-board .trk-c .mc svg').forEach(function (svg) {
      var u = svg.querySelector('use');
      if (!u) return;
      var href = (u.getAttribute('href') || '').replace(/^#i-/, '');
      if (EL_ICON[href]) {
        var im = document.createElement('img');
        im.className = 'p-mc-ic';
        im.src = EL_ICON[href];
        im.alt = href;
        svg.replaceWith(im);
      }
    });
    root.querySelectorAll('#bid-cards .rc .ei, #bid-board .ed-rbtn .ei, .relic-card .ei, #bottom-sheet .ei').forEach(function (elSpan) {
      if (elSpan.querySelector('img.p-ei-ic')) return;
      var svg = elSpan.querySelector('svg');
      if (!svg) return;
      var u = svg.querySelector('use');
      var key = u ? (u.getAttribute('href') || '').replace(/^#i-(?:edp-)?/, '') : '';
      if (!EL_ICON[key]) {
        key = elSpan.classList.contains('el-wind') ? 'wind' : elSpan.classList.contains('el-earth') ? 'earth' : elSpan.classList.contains('el-water') ? 'water' : elSpan.classList.contains('el-fire') ? 'fire' : '';
      }
      if (EL_ICON[key]) {
        var im = document.createElement('img');
        im.className = 'p-ei-ic';
        im.src = EL_ICON[key];
        im.alt = key;
        svg.replaceWith(im);
      }
    });
  }

  // 掛上輕量 MutationObserver：開局選隊長、彈窗、貿易／研發局部重繪時瞬間換新圖，零舊圖漏網！
  var moTimer = 0;
  function attachObserver() {
    var app = document.getElementById('app');
    if (!app || app.__pastelObs) return;
    app.__pastelObs = true;
    var obs = new MutationObserver(function () {
      if (moTimer) return;
      moTimer = requestAnimationFrame(function () {
        moTimer = 0;
        swapAssetsIn(app);
      });
    });
    obs.observe(app, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', attachObserver);
  else attachObserver();

  /* ---------- Post-Render 圖片與貼紙狀態同步（純 DOM 裝飾，不改狀態） ---------- */
  window.__pastelRender = function (G, pending, SEAT, ME) {
    ensureDockAndBackdrop();
    attachObserver();
    swapAssetsIn(document.getElementById('app') || document);

    var meNode = document.querySelector('#ed-home-lines .edb-me');
    if (meNode && !meNode.querySelector('img.p-me-av')) {
      var av = document.createElement('img');
      av.className = 'p-me-av';
      av.src = LORD_MAP.bottom;
      av.alt = '1P';
      meNode.appendChild(av);
    }
    document.querySelectorAll('#ed-victory .edv-opp > span').forEach(function (sp) {
      if (sp.querySelector('img.p-opp-av')) return;
      var seat = sp.classList.contains('c-left') ? 'left' : sp.classList.contains('c-top') ? 'top' : sp.classList.contains('c-right') ? 'right' : null;
      if (seat && LORD_MAP[seat]) {
        var img = document.createElement('img');
        img.className = 'p-opp-av';
        img.src = LORD_MAP[seat];
        img.alt = '';
        sp.insertBefore(img, sp.firstChild);
      }
    });

    // 5. 戰場地標換成去背繪本小建築 PNG（#50~#55 完好／攻陷）＋戰略點標記固定壓在地標左下角！
    document.querySelectorAll('#battle-ring .edb-lm').forEach(function (btn) {
      var spTag = btn.querySelector('.edb-lab .ed-pp-sp');
      if (spTag) btn.appendChild(spTag);
      var useEl = btn.querySelector('svg > use');
      if (!useEl) return;
      var href = (useEl.getAttribute('href') || '').replace(/^#/, '');
      var pair = LM_MAP[href];
      if (!pair) return;
      var ruined = btn.classList.contains('cap') || btn.classList.contains('lost');
      var img = document.createElement('img');
      img.className = 'p-lm-img';
      img.src = ruined ? pair[1] : pair[0];
      img.alt = '';
      useEl.parentNode.replaceWith(img);
    });

    // 5b. 貿易區頂部單一緞帶標題固定為「傭兵貿易」（避免與隱藏的重複標題重疊）
    var commTitle = document.querySelector('#ed-commerce > header strong');
    if (commTitle && commTitle.textContent !== '傭兵貿易') {
      commTitle.textContent = '傭兵貿易';
    }

    // 6. 貿易軌與外交軌左側屬性換成大圓章 PNG
    document.querySelectorAll('#trade-board .trk-el, #tech-grid .tc.start .tl').forEach(function (node) {
      if (node.querySelector('img.p-el-badge')) return;
      var el = node.dataset.pick || (node.closest('.el-wind') ? 'wind' : node.closest('.el-earth') ? 'earth' : node.closest('.el-water') ? 'water' : node.closest('.el-fire') ? 'fire' : null);
      if (el && EL_ICON[el]) {
        var svg = node.querySelector('svg.ic');
        if (svg) {
          var im = document.createElement('img');
          im.className = 'p-el-badge';
          im.src = EL_ICON[el];
          im.style.cssText = 'width:18px;height:18px;object-fit:contain;display:block';
          svg.replaceWith(im);
        }
      }
    });

    // 7. 同步「其他戰線」即時摘要列 ＋ 依階段／可執行行動自動彈出對應的提示貼紙！
    syncAwaySummaryBar(G, ME);

    var tb = document.getElementById('tech-board');
    var dipTargeting = !!(tb && tb.classList.contains('targeting'));
    var myPrompt = pending && pending.y && pending.y.p === ME ? pending.y : null;
    var pKind = myPrompt ? myPrompt.kind : '';
    var isMyTurn = !!(G && (G.turn === ME || myPrompt) && !G.over);
    var sheetOpen = !!document.querySelector('#bottom-sheet.open');

    var bDip = document.querySelector('#pastel-action-prompts .ps-btn[data-ps="dip"]');
    var bRel = document.querySelector('#pastel-action-prompts .ps-btn[data-ps="rel"]');
    var bRec = document.querySelector('#pastel-action-prompts .ps-btn[data-ps="rec"]');
    var bAway = document.querySelector('#pastel-action-prompts .ps-btn[data-ps="away"]');

    if (G && G.players && G.players[ME]) {
      var me = G.players[ME];
      var canRel = !!document.querySelector('#ed-recruit-cards .relic-card.can-relic, #bid-cards .relic-card.can-relic');
      var canRec = isMyTurn && !sheetOpen && (pKind === 'action' || pKind === 'tactic' || pKind === 'rextra') && me.sp > 0;
      var showRel = isMyTurn && !sheetOpen && canRel && (pKind === 'action' || pKind === 'rextra');
      var showDip = isMyTurn && (dipTargeting || pKind === 'research' || pKind === 'rpick' || pKind === 'rextra');

      var dRec = document.getElementById('ps-dot-rec');
      if (dRec) dRec.textContent = me.sp > 0 ? ('✦' + me.sp) : '';
      if (bDip) bDip.hidden = !showDip;
      if (bRel) bRel.hidden = !showRel;
      if (bRec) bRec.hidden = !(canRec && !showRel);
      if (bAway) bAway.hidden = !(Date.now() < awayAlertUntil && !sheetOpen);
    } else {
      [bDip, bRel, bRec, bAway].forEach(function (b) { if (b) b.hidden = true; });
    }

    // 8. 防卡死保護：若引擎要求玩家選外交軌（#tech-board.targeting），自動開啟居中外交彈窗！
    if (dipTargeting && openDrawerId !== 'ed-diplomacy-track') {
      toggleDrawer('ed-diplomacy-track');
    }

    // 9. 同步演出引擎（我方回合外框發光、暮光環境餘燼、防卡暗保護）
    if (window.__pastelFxRender) window.__pastelFxRender(G, pending, SEAT, ME);
  };
})();
