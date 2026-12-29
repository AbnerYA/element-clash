/* 族人合作版：族人卡新美術（8 族人 × 風地水火 4 色）
 * 只在載入後覆寫圖片，不改主檔 DOM 結構與規則。
 * 套用處：抽牌區公開牌／棄牌窗（.ed-tcard）、手牌（#player-hand .ed-hand-card）、族人一覽（#info-pop）。
 * 遊民（nomad，任意色）：一張圖 nomad_all.webp，四色漸層底＋四色卡框（12/26 ABEN 補圖）。
 * 12/25 PM 派工，Claude Code。 */
(function () {
  'use strict';
  var BASE = 'art_pastel_tribe/cards/';
  var TRIBES = ['priest', 'general', 'guard', 'musician', 'ranger', 'noble', 'craftsman', 'lord'];
  var NAME2T = { '祭祀': 'priest', '將軍': 'general', '衛士': 'guard', '樂手': 'musician', '巡守': 'ranger', '貴族': 'noble', '巧匠': 'craftsman', '領主': 'lord', '遊民': 'nomad' };
  var NOMAD = BASE + 'nomad_all.webp';
  var ELS = ['wind', 'earth', 'water', 'fire'];
  var EL_ZH = { wind: '風', earth: '地', water: '水', fire: '火' };

  function src(t, el) { return BASE + t + '_' + el + '.webp'; }
  function has(t) { return TRIBES.indexOf(t) >= 0; }
  /* 該卡要用的新圖；沒有對應圖就回傳 null（維持原樣） */
  function cardSrc(t, el) { return t === 'nomad' ? NOMAD : (has(t) && el ? src(t, el) : null); }
  function elOf(node) {
    for (var i = 0; i < ELS.length; i++) if (node.classList.contains('el-' + ELS[i])) return ELS[i];
    return null;
  }
  function setImg(img, url) {
    if (img.getAttribute('src') !== url) img.setAttribute('src', url);
    img.classList.add('edtc-img');
  }

  /* 抽牌區公開牌、棄牌窗：<button class="ed-tcard ed-t-{族人} el-{屬性}"><img class="ed-tcard-art"> */
  function applyTcards(root) {
    var list = root.querySelectorAll('.ed-tcard');
    for (var i = 0; i < list.length; i++) {
      var b = list[i], m = /(?:^|\s)ed-t-(\w+)/.exec(b.className), url = cardSrc(m && m[1], elOf(b));
      if (!url) continue;
      var img = b.querySelector('img.ed-tcard-art');
      if (!img) continue;
      setImg(img, url);
      b.classList.add('edtc-on');
      b.classList.toggle('edtc-any', url === NOMAD);   /* 遊民：手牌是 .quad、公開區是 .el-all，統一用 edtc-any 上四色框 */
    }
  }

  /* 手牌：<button class="card ed-hand-card el-{屬性}" data-id> 內的 img.ed-hand-card-img */
  function tribeOfHand(b) {
    var id = +b.getAttribute('data-id'), R = window.Rules;
    if (R && R.tribeOf && R.isTribe && R.isTribe(id)) return R.tribeOf(id);
    var n = b.querySelector('.ed-htag b');
    return n ? NAME2T[(n.textContent || '').trim()] || null : null;
  }
  function applyHand(root) {
    var list = root.querySelectorAll('#player-hand .ed-hand-card[data-id]');
    for (var i = 0; i < list.length; i++) {
      var b = list[i], url = cardSrc(tribeOfHand(b), elOf(b));
      var img = b.querySelector('img.ed-hand-card-img');
      if (!img) continue;
      if (!url) {                         /* 非族人卡：不處理（主檔重繪會給回原圖） */
        b.classList.remove('edtc-on', 'edtc-any');
        continue;
      }
      setImg(img, url);
      b.classList.add('edtc-on');
      b.classList.toggle('edtc-any', url === NOMAD);   /* 遊民：手牌是 .quad、公開區是 .el-all，統一用 edtc-any 上四色框 */
    }
  }

  /* 族人一覽：每列最左邊加 2×2 四色小圖（風地／水火），不增加列高 */
  function applyHelp() {
    var title = document.getElementById('info-title'), det = document.getElementById('info-detail');
    if (!title || !det || (title.textContent || '').trim() !== '族人一覽') return;
    var rows = det.querySelectorAll('.lv');
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i], lab = r.querySelector('i');
      if (!lab || r.querySelector('.edtc-strip')) continue;
      var t = NAME2T[(lab.textContent || '').trim()];
      if (t === 'nomad') {
        r.insertAdjacentHTML('afterbegin', '<span class="edtc-strip edtc-strip-one" aria-label="卡面：任意色"><img class="edtc-mini el-all" src="' + NOMAD + '" alt="任意色" draggable="false"></span>');
        r.classList.add('edtc-row');
        continue;
      }
      if (!has(t)) continue;
      var h = '<span class="edtc-strip" aria-label="四色卡面：風、地、水、火">';
      for (var k = 0; k < ELS.length; k++) {
        h += '<img class="edtc-mini el-' + ELS[k] + '" src="' + src(t, ELS[k]) + '" alt="' + EL_ZH[ELS[k]] + '" draggable="false">';
      }
      r.insertAdjacentHTML('afterbegin', h + '</span>');
      r.classList.add('edtc-row');
    }
  }

  var busy = false, queued = false;
  function run() {
    queued = false;
    if (busy) return;
    busy = true;
    try {
      if (document.body && document.body.classList.contains('ed-tribe-on')) {
        applyTcards(document);
        applyHand(document);
        applyHelp();
      } else {
        applyTcards(document);            /* 棄牌窗等也只會在族人模式出現；保險起見照樣處理 */
      }
    } catch (e) { if (window.console) console.error('[tribe-cards]', e); }
    finally { busy = false; }
  }
  function schedule() {
    if (queued) return;
    queued = true;
    (window.requestAnimationFrame || setTimeout)(run);
  }

  function start() {
    run();
    if (window.MutationObserver) {
      new MutationObserver(function (muts) {
        for (var i = 0; i < muts.length; i++) {
          var m = muts[i];
          if (m.type === 'childList' && m.addedNodes.length) { schedule(); return; }
          if (m.type === 'attributes' && m.attributeName === 'src' && m.target.classList &&
              m.target.classList.contains('edtc-img')) { schedule(); return; }   /* 其他腳本把圖改回去時再套一次 */
        }
      }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });
    } else {
      setInterval(run, 500);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
  window.__tribeCards = { run: run, src: src };
})();
