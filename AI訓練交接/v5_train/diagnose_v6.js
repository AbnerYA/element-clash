/* =========================================================
   元素爭霸 V4 交叉分數版 多核心完整規則與數據體檢腳本
   用法：node diagnose_v4.js [局數=500] [起始種子=82000]
   對標 diagnose.js（500 局體檢全指標）並補強 V4 交叉分數、聖物卡、三梯次價格曲線
   ========================================================= */
var WT = require('worker_threads'), os = require('os'), fs = require('fs'), path = require('path');

if (!WT.isMainThread) {
  var R = require('./rules.js'), AI = require('./ai.js');
  var cfg = WT.workerData, out = [];
  var bestGenome = cfg.genome || {};
  for (var g = cfg.start; g < cfg.start + cfg.count; g++) {
    var G = R.newGame(cfg.seed0 + g, {});
    var ag = [0, 1, 2, 3].map(function (i) { return AI.make(Object.assign({ seed: g * 4 + i + 1 }, bestGenome)); });
    var snap6 = null, snap8 = null, maxPotSeen = 0, potsClaimed = [];
    var star5Rd = [{}, {}, {}, {}];
    var lastRound = 0, roundSnaps = {}, priceSnaps = {}, relicLog = [];
    function evalInitHand(hand) {
      var hasDual = hand.some(function (c) { return R.elsOf(c).length > 1; });
      var sharedEls = [];
      if (hand.length === 2) {
        var e0 = R.elsOf(hand[0]), e1 = R.elsOf(hand[1]);
        sharedEls = e0.filter(function (el) { return e1.indexOf(el) >= 0; });
      } else {
        var cnt = {};
        hand.forEach(function (c) {
          R.elsOf(c).forEach(function (el) { cnt[el] = (cnt[el] || 0) + 1; });
        });
        R.ELS.forEach(function (el) { if ((cnt[el] || 0) >= 2) sharedEls.push(el); });
      }
      return { sharedEls: sharedEls, isSame: sharedEls.length > 0, hasDual: hasDual };
    }
    var initHand = G.players.some(function (p) { return p.hand.length > 0; })
      ? G.players.map(function (p) { return evalInitHand(p.hand); })
      : null;
    function takeSnap(G0) {
      return {
        prog: G0.players.map(function (p) { return R.crossProg(p, G0); }),
        scores: G0.players.map(function (p) { return R.total(p, G0); }),
        goals: G0.players.map(function (p) { return p.winGoal; }),
        tech: G0.players.map(function (p) {
          return { wind: p.tech.wind, earth: p.tech.earth, water: p.tech.water, fire: p.tech.fire };
        }),
        tacLv: G0.players.map(function (p) {
          return p.tactics.map(function (t) { return t.lv; });
        })
      };
    }
    var slotTrack = (G.publicTactics || []).map(function (id, k) {
      return { id: (id && !R.isRelic(id)) ? id : null, peak: (id && !R.isRelic(id) && G.tacPot) ? (G.tacPot[k] || 0) : 0 };
    });
    var tacPotStat = { appear: {}, peakSum: {}, peakMax: {}, borrow: {}, claimSum: {}, claimCnt: {} };
    function flushSlot(sl) {
      if (!sl || !sl.id || R.isRelic(sl.id)) return;
      var id = sl.id;
      tacPotStat.appear[id] = (tacPotStat.appear[id] || 0) + 1;
      tacPotStat.peakSum[id] = (tacPotStat.peakSum[id] || 0) + sl.peak;
      if (sl.peak > (tacPotStat.peakMax[id] || 0)) tacPotStat.peakMax[id] = sl.peak;
    }
    var st = {
      take: [{}, {}, {}, {}], highPay: 0, take3: 0,
      deploy: [0, 0, 0, 0], bids: [0, 0, 0, 0], outbid: [0, 0, 0, 0],
      keepAfter5: [0, 0, 0, 0], laneAfter5: [0, 0, 0, 0],
      rcWon: [[], [], [], []], fpush: 0, fback: 0, fdead: 0,
      tacUp: 0, tacLearn: 0, tacSwap: 0, relicBuy: 0
    };
    R.runSync(G, ag, function (y) {
      if (y.ev === 'setupDone' && !initHand) {
        initHand = G.players.map(function (p) { return evalInitHand(p.hand); });
      }
      if (y.ev === 'turn') {
        if (lastRound > 0 && y.round > lastRound && !roundSnaps[lastRound]) {
          roundSnaps[lastRound] = takeSnap(G);
        }
        lastRound = y.round;
        if (y.round === 6 && !snap6) snap6 = G.players.map(function (p) { return R.crossProg(p, G); });
        if (y.round === 8 && !snap8) snap8 = G.players.map(function (p) { return R.crossProg(p, G); });
        if (y.p === G.order[0] && (y.round === 2 || y.round === 5 || y.round === 8 || y.round === 10) && !priceSnaps[y.round]) {
          priceSnaps[y.round] = R.ELS.map(function (e) { return R.trackPrice(G, e); });
        }
        /* 回合結束補牌後更新 slotTrack 偵測新登場戰術 */
        for (var tk0 = 0; tk0 < slotTrack.length; tk0++) {
          var c0 = (G.publicTactics && G.publicTactics[tk0]) || null;
          var t0 = (c0 && !R.isRelic(c0)) ? c0 : null;
          if (slotTrack[tk0].id !== t0) {
            flushSlot(slotTrack[tk0]);
            slotTrack[tk0] = { id: t0, peak: (t0 && G.tacPot) ? (G.tacPot[tk0] || 0) : 0 };
          }
        }
      }
      if (y.ev === 'end') {
        if (!roundSnaps[G.round]) roundSnaps[G.round] = takeSnap(G);
      }
      if (y.ev === 'trackTake') {
        st.take[y.p][y.n] = (st.take[y.p][y.n] || 0) + 1;
        if (y.n === 3) { st.take3++; if (y.pay >= 4) st.highPay++; }
      }
      if (y.ev === 'deploy') {
        st.deploy[y.p]++;
        if (G.players[y.p].tech.fire >= R.STAR_AT[4]) {
          if (y.lane === 'keep') st.keepAfter5[y.p]++;
          else st.laneAfter5[y.p]++;
        }
      }
      if (y.ev === 'rbid') { st.bids[y.p]++; if (y.over != null) st.outbid[y.over]++; }
      if (y.ev === 'rwin') st.rcWon[y.p].push(y.id);
      if (y.ev === 'borrow') {
        if (y.pot > maxPotSeen) maxPotSeen = y.pot;
        if (y.from < 0 && y.id && !R.isRelic(y.id)) {
          tacPotStat.borrow[y.id] = (tacPotStat.borrow[y.id] || 0) + 1;
          for (var sk = 0; sk < slotTrack.length; sk++) {
            if (slotTrack[sk].id === y.id) {
              if (y.pot > slotTrack[sk].peak) slotTrack[sk].peak = y.pot;
              break;
            }
          }
        }
      }
      if (y.ev === 'tacPot') {
        potsClaimed.push(y.n);
        if (y.id) {
          tacPotStat.claimSum[y.id] = (tacPotStat.claimSum[y.id] || 0) + y.n;
          tacPotStat.claimCnt[y.id] = (tacPotStat.claimCnt[y.id] || 0) + 1;
        }
      }
      if (y.ev === 'tactic') {
        if (y.type === 'up') st.tacUp++;
        else if (y.type === 'learn') st.tacLearn++;
        else if (y.type === 'swap') st.tacSwap++;
      }
      if (y.ev === 'tactic' && (y.type === 'learn' || y.type === 'swap')) {
        for (var tk2 = 0; tk2 < slotTrack.length; tk2++) {
          var curId = (G.publicTactics && G.publicTactics[tk2]) || null;
          var curT = (curId && !R.isRelic(curId)) ? curId : null;
          if (slotTrack[tk2].id !== curT) {
            flushSlot(slotTrack[tk2]);
            slotTrack[tk2] = { id: curT, peak: (curT && G.tacPot) ? (G.tacPot[tk2] || 0) : 0 };
          }
        }
      }
      if (y.ev === 'relic') {
        st.relicBuy++;
        var rd = R.RELICS[y.id];
        relicLog.push({
          p: y.p, id: y.id, pay: y.pay, sold: y.sold, sellVal: y.sellVal,
          disc: Math.max(0, rd.scoreCost - y.pay - y.sellVal), round: G.round
        });
      }
      if (y.ev === 'fpush') { st.fpush++; if (y.from < 0) st.fback++; }
      if (y.ev === 'fdead') st.fdead++;
      if (y.ev === 'research' && y.to >= 5 && !star5Rd[y.p][y.el]) star5Rd[y.p][y.el] = G.round;
    });
    slotTrack.forEach(flushSlot);
    var midRd = Math.max(1, Math.round(G.round * 0.5));
    var midSnap = roundSnaps[midRd] || roundSnaps[G.round] || takeSnap(G);
    var scores = G.players.map(function (p) { return R.total(p, G); });
    var progs = G.players.map(function (p) { return R.crossProg(p, G); });
    var goals = G.players.map(function (p) { return p.winGoal; });
    out.push({
      round: G.round, timeout: !!G.timeout, winner: G.winner, order: G.order,
      scores: scores, progs: progs, goals: goals,
      snap6: snap6, snap8: snap8, midRd: midRd, midSnap: midSnap, audit: R.audit(G).length,
      src: G.stats.src, goalSrc: G.stats.goalSrc || [{}, {}, {}, {}],
      tech: G.players.map(function (p) { return p.tech; }),
      tac: G.players.map(function (p) { return p.tactics; }),
      relics: G.players.map(function (p) { return p.relics || []; }),
      cups: G.players.map(function (p) { return p.cups; }),
      spEnd: G.players.map(function (p) { return p.sp || 0; }),
      spGain: G.players.map(function (p, i) { return (G.stats.src[i] && G.stats.src[i].spGain) || 0; }),
      maxPotSeen: maxPotSeen, potsClaimed: potsClaimed, tacPotStat: tacPotStat,
      relicLog: relicLog, priceSnaps: priceSnaps, st: st, star5Rd: star5Rd,
      initHand: initHand || G.players.map(function () { return { sharedEls: [], isSame: false, hasDual: false }; })
    });
  }
  WT.parentPort.postMessage(out);
  process.exit(0);
}

/* ---------- 主執行緒 ---------- */
var R = require('./rules.js');
var N = +process.argv[2] || 500, seed0 = +process.argv[3] || 82000;
var GFILE = process.argv[4] || 'best_genome_v6.json';
var bestGenome = {}, genomeInfo = '未找到 ' + GFILE + '，使用 ai.js 內建冠軍參數';
try {
  var bgPath = path.join(__dirname, GFILE);
  if (fs.existsSync(bgPath)) {
    var bgj = JSON.parse(fs.readFileSync(bgPath, 'utf8'));
    bestGenome = bgj.genome || {};
    genomeInfo = '已載入 ' + GFILE + '（第 ' + bgj.gen + ' 代，聯賽勝率 ' + bgj.verWin + '%）';
  }
} catch (e) { genomeInfo = GFILE + ' 讀取失敗：' + e.message; }

var threads = Math.min(Math.max(1, os.cpus().length - 2), 14, N);
var t0 = Date.now(), all = [], done = 0;

for (var w = 0; w < threads; w++) {
  var start = Math.floor(w * N / threads), end = Math.floor((w + 1) * N / threads);
  var wk = new WT.Worker(__filename, { workerData: { start: start, count: end - start, seed0: seed0, genome: bestGenome } });
  wk.on('message', function (chunk) {
    all = all.concat(chunk);
    if (++done === threads) report(all);
  });
  wk.on('error', function (err) { console.error(err); process.exit(1); });
}

function avg(a) { return a.length ? a.reduce(function (x, y) { return x + y; }, 0) / a.length : 0; }
function f1(x) { return x.toFixed(1); }
function pct(a, b) { return b ? (a / b * 100).toFixed(1) + '%' : '0.0%'; }
function pctOrDash(a, b) { return b ? (a / b * 100).toFixed(1) + '%' : '  -  '; }

function report(D) {
  var n = D.length, sec = ((Date.now() - t0) / 1000).toFixed(1);
  console.log('====================================================');
  console.log('元素爭霸 V4 交叉分數版 規則與數據體檢報告（' + n + ' 局，耗時 ' + sec + ' 秒，' + threads + ' 核心）');
  console.log('====================================================');
  console.log('AI 參數：' + genomeInfo);
  console.log('稽核錯誤：' + D.reduce(function (a, g) { return a + g.audit; }, 0) + ' | 超時局數：' + D.filter(function (g) { return g.timeout; }).length);
  console.log('平均回合：' + f1(avg(D.map(function (g) { return g.round; }))) +
    '（最短 ' + Math.min.apply(null, D.map(function (g) { return g.round; })) +
    ' / 最長 ' + Math.max.apply(null, D.map(function (g) { return g.round; })) + '）');

  /* 1. 雪球效應與名次分差（以 V4 交叉進度為主，並附總分／需求） */
  var r1 = [], r2 = [], r3 = [], r4 = [];
  var wTot = [], wGoal = [], lTot = [], lGoal = [];
  var lead6Cnt = 0, lead6Win = 0, lead8Cnt = 0, lead8Win = 0, gap6 = [], gap8 = [];
  D.forEach(function (g) {
    var s = g.progs.slice().sort(function (a, b) { return b - a; });
    r1.push(s[0]); r2.push(s[1]); r3.push(s[2]); r4.push(s[3]);
    g.scores.forEach(function (sc, i) {
      if (i === g.winner) { wTot.push(sc); wGoal.push(g.goals[i]); }
      else { lTot.push(sc); lGoal.push(g.goals[i]); }
    });
    if (g.snap6) {
      lead6Cnt++;
      var s6 = g.snap6.slice().sort(function (a, b) { return b - a; });
      gap6.push(s6[0] - s6[1]);
      if (g.snap6[g.winner] === s6[0]) lead6Win++;
    }
    if (g.snap8) {
      lead8Cnt++;
      var s8 = g.snap8.slice().sort(function (a, b) { return b - a; });
      gap8.push(s8[0] - s8[1]);
      if (g.snap8[g.winner] === s8[0]) lead8Win++;
    }
  });
  console.log('\n【1. 雪球效應與名次分差（V4 交叉進度＝總分＋已降勝利需求）】');
  console.log('最終名次均進度：第1名 ' + f1(avg(r1)) + ' / 第2名 ' + f1(avg(r2)) + ' / 第3名 ' + f1(avg(r3)) + ' / 第4名 ' + f1(avg(r4)));
  console.log('勝者 vs 敗者終局：勝者 總分 ' + f1(avg(wTot)) + ' / 需求 ' + f1(avg(wGoal)) + ' | 敗者 總分 ' + f1(avg(lTot)) + ' / 需求 ' + f1(avg(lGoal)));
  console.log('第6回合領先者奪冠率：' + pct(lead6Win, lead6Cnt) + '（當時第1與第2均差 ' + f1(avg(gap6)) + ' 分）');
  console.log('第8回合領先者奪冠率：' + pct(lead8Win, lead8Cnt) + '（當時第1與第2均差 ' + f1(avg(gap8)) + ' 分）');

  /* 1b. 中期（每局 50% 回合結束處）狀態紀錄 */
  var midRds = [], mr1 = [], mr2 = [], mr3 = [], mr4 = [], mgap = [], midLeadWin = 0;
  var mTech3 = {}, mTech5 = {};
  R.ELS.forEach(function (el) { mTech3[el] = 0; mTech5[el] = 0; });
  var mLvCnt = [0, 0, 0, 0], mHoldN = [0, 0, 0], mPlayers = 0;
  D.forEach(function (g) {
    if (!g.midSnap) return;
    midRds.push(g.midRd);
    var ms = g.midSnap.prog.slice().sort(function (a, b) { return b - a; });
    mr1.push(ms[0]); mr2.push(ms[1]); mr3.push(ms[2]); mr4.push(ms[3]);
    mgap.push(ms[0] - ms[1]);
    if (g.midSnap.prog[g.winner] === ms[0]) midLeadWin++;
    g.midSnap.tech.forEach(function (t) {
      mPlayers++;
      R.ELS.forEach(function (el) {
        if (t[el] >= 3) mTech3[el]++;
        if (t[el] >= 5) mTech5[el]++;
      });
    });
    g.midSnap.tacLv.forEach(function (arr) {
      mHoldN[Math.min(arr.length, 2)]++;
      arr.forEach(function (lv) {
        if (lv >= 1 && lv <= 3) mLvCnt[lv]++;
      });
    });
  });
  var mTacTot = mLvCnt[1] + mLvCnt[2] + mLvCnt[3];
  console.log('\n【1b. 中期狀態紀錄（每局 50% 回合結束處）】');
  console.log('中期回合點：平均第 ' + f1(avg(midRds)) + ' 回合（最短 ' + Math.min.apply(null, midRds) + ' / 最長 ' + Math.max.apply(null, midRds) + '）');
  console.log('中期名次均進度：第1名 ' + f1(avg(mr1)) + ' / 第2名 ' + f1(avg(mr2)) + ' / 第3名 ' + f1(avg(mr3)) + ' / 第4名 ' + f1(avg(mr4)) +
    '（第1與第2均差 ' + f1(avg(mgap)) + ' 分；中期領先者奪冠率 ' + pct(midLeadWin, midRds.length) + '）');
  console.log('中期四屬性研發達標率（共 ' + mPlayers + ' 人次）：');
  R.ELS.forEach(function (el) {
    console.log('  ' + el.padEnd(6) + ' | 達3★ ' + pct(mTech3[el], mPlayers).padStart(6) + '（' + String(mTech3[el]).padStart(3) + '/' + mPlayers + '）' +
      '| 達5★ ' + pct(mTech5[el], mPlayers).padStart(6) + '（' + String(mTech5[el]).padStart(3) + '/' + mPlayers + '）');
  });
  console.log('中期戰術階級持有分布（共 ' + mTacTot + ' 張，每人均 ' + (mPlayers ? (mTacTot / mPlayers).toFixed(2) : '0.00') + ' 張）：');
  [1, 2, 3].forEach(function (lv) {
    console.log('  ' + lv + '階：' + String(mLvCnt[lv]).padStart(4) + ' 張（佔比 ' + pct(mLvCnt[lv], mTacTot).padStart(6) +
      '，場均 ' + (midRds.length ? (mLvCnt[lv] / midRds.length).toFixed(2) : '0.00') + ' 張/局，每人均 ' +
      (mPlayers ? (mLvCnt[lv] / mPlayers).toFixed(2) : '0.00') + ' 張）');
  });
  console.log('中期玩家持有戰術張數：0張 ' + pct(mHoldN[0], mPlayers) + ' / 1張 ' + pct(mHoldN[1], mPlayers) + ' / 2張 ' + pct(mHoldN[2], mPlayers));

  /* 2. 座位先後手公平性 */
  var seatWin = [0, 0, 0, 0], seatProg = [[], [], [], []], seatSc = [[], [], [], []], seatGoal = [[], [], [], []];
  D.forEach(function (g) {
    seatWin[g.order.indexOf(g.winner)]++;
    g.order.forEach(function (pi, idx) {
      seatProg[idx].push(g.progs[pi]);
      seatSc[idx].push(g.scores[pi]);
      seatGoal[idx].push(g.goals[pi]);
    });
  });
  console.log('\n【2. 座位先後手（起始分 ' + R.CONFIG.START_SCORE.join('/') + '）】');
  for (var si = 0; si < 4; si++) {
    console.log((si + 1) + 'P：勝率 ' + pct(seatWin[si], n).padStart(6) + ' | 均進度 ' + f1(avg(seatProg[si])).padStart(4) + ' | 現有分 ' + f1(avg(seatSc[si])).padStart(4) + ' / 需求 ' + f1(avg(seatGoal[si])).padStart(4));
  }

  /* 2b. 開局起始手牌：同色 vs 非同色 */
  var ihTot = 0, sameC = 0, sameW = 0, sameSc = [], diffC = 0, diffW = 0, diffSc = [];
  var pureC = 0, pureW = 0, pureSc = [], dualC = 0, dualW = 0, dualSc = [];
  var sameByEl = {};
  R.ELS.forEach(function (el) { sameByEl[el] = { c: 0, w: 0, sc: [] }; });
  D.forEach(function (g) {
    if (!g.initHand) return;
    g.initHand.forEach(function (h, i) {
      ihTot++;
      var win = i === g.winner ? 1 : 0, sc = g.progs[i];
      if (h.isSame) {
        sameC++; sameW += win; sameSc.push(sc);
        if (h.hasDual) { dualC++; dualW += win; dualSc.push(sc); }
        else { pureC++; pureW += win; pureSc.push(sc); }
        (h.sharedEls || []).forEach(function (el) {
          if (sameByEl[el]) { sameByEl[el].c++; sameByEl[el].w += win; sameByEl[el].sc.push(sc); }
        });
      } else {
        diffC++; diffW += win; diffSc.push(sc);
      }
    });
  });
  var sameWr = sameC ? (sameW / sameC * 100) : 0, diffWr = diffC ? (diffW / diffC * 100) : 0;
  var wrGap = sameWr - diffWr, scGap = avg(sameSc) - avg(diffSc);
  console.log('\n【2b. 開局起始手牌：同色 vs 非同色（基準 25%）】');
  console.log('兩張同色（有共通屬性）：' + String(sameC).padStart(4) + ' 人次（佔比 ' + pct(sameC, ihTot).padStart(5) + '）| 勝率 ' + pctOrDash(sameW, sameC).padStart(6) + ' | 均進度 ' + (sameC ? f1(avg(sameSc)) : '  -  '));
  console.log('兩張非同色（無共通屬性）：' + String(diffC).padStart(4) + ' 人次（佔比 ' + pct(diffC, ihTot).padStart(5) + '）| 勝率 ' + pctOrDash(diffW, diffC).padStart(6) + ' | 均進度 ' + (diffC ? f1(avg(diffSc)) : '  -  '));
  console.log('同色 − 非同色 差距：勝率差 ' + (sameC && diffC ? ((wrGap >= 0 ? '+' : '') + wrGap.toFixed(1) + '%') : '-') + ' | 均進度差 ' + (sameC && diffC ? ((scGap >= 0 ? '+' : '') + scGap.toFixed(1) + ' 分') : '-'));
  console.log('  細項（純單色同色）：' + String(pureC).padStart(4) + ' 人次 | 勝率 ' + pctOrDash(pureW, pureC).padStart(6) + ' | 均進度 ' + (pureC ? f1(avg(pureSc)) : '  -  '));
  console.log('  細項（含雙色湊同色）：' + String(dualC).padStart(4) + ' 人次 | 勝率 ' + pctOrDash(dualW, dualC).padStart(6) + ' | 均進度 ' + (dualC ? f1(avg(dualSc)) : '  -  '));
  console.log('  細項（各共通屬性開局同色）：');
  R.ELS.forEach(function (el) {
    var b = sameByEl[el];
    console.log('    ' + el.padEnd(6) + ' | ' + String(b.c).padStart(4) + ' 人次 | 勝率 ' + pctOrDash(b.w, b.c).padStart(6) + ' | 均進度 ' + (b.c ? f1(avg(b.sc)) : '  -  '));
  });

  /* 3. 分數來源結構 & 3b. V4 勝利需求降幅來源 */
  var keys = {}, W = {}, L = {};
  D.forEach(function (g) { g.src.forEach(function (s) { Object.keys(s).forEach(function (k) { keys[k] = 1; }); }); });
  Object.keys(keys).forEach(function (k) { W[k] = []; L[k] = []; });
  var gTowW = [], gTowL = [], gRelW = [], gRelL = [];
  D.forEach(function (g) {
    g.src.forEach(function (s, i) {
      Object.keys(keys).forEach(function (k) { (i === g.winner ? W : L)[k].push(s[k] || 0); });
    });
    g.goalSrc.forEach(function (gs, i) {
      if (i === g.winner) { gTowW.push(gs.tower || 0); gRelW.push(gs.relic || 0); }
      else { gTowL.push(gs.tower || 0); gRelL.push(gs.relic || 0); }
    });
  });
  console.log('\n【3. 現有分數來源（勝者 / 其他，每局均分）】');
  Object.keys(keys).sort(function (a, b) { return Math.abs(avg(W[b])) - Math.abs(avg(W[a])); }).slice(0, 15).forEach(function (k) {
    if (Math.abs(avg(W[k])) < 0.3 && Math.abs(avg(L[k])) < 0.3) return;
    console.log(k.padEnd(11) + ' 勝者 ' + f1(avg(W[k])).padStart(6) + ' | 其他 ' + f1(avg(L[k])).padStart(6));
  });
  console.log('\n【3b. V4 勝利需求降幅來源（勝者 / 其他，起始 60）】');
  console.log('破塔降需求  勝者 ' + ('-' + f1(avg(gTowW))).padStart(6) + ' | 其他 ' + ('-' + f1(avg(gTowL))).padStart(6));
  console.log('聖物降需求  勝者 ' + ('-' + f1(avg(gRelW))).padStart(6) + ' | 其他 ' + ('-' + f1(avg(gRelL))).padStart(6));
  console.log('最終需求    勝者 ' + f1(avg(wGoal)).padStart(6) + ' | 其他 ' + f1(avg(lGoal)).padStart(6));

  /* 4. 經濟、出兵、競標、戰術點與聖物 */
  var tk = { 1: 0, 2: 0, 3: 0 }, tkW = { 1: 0, 2: 0, 3: 0 }, tkL = { 1: 0, 2: 0, 3: 0 };
  var hp = 0, t3 = 0, depW = [], depL = [], bids = [], outb = [];
  var allPots = [], maxPots = [], fp = 0, fb = 0, fd = 0;
  var spEndAll = [], spEndW = [], spEndL = [], spGainAll = [], tacUpTot = 0, tacLearnTot = 0, tacSwapTot = 0, relicBuyTot = 0;
  D.forEach(function (g) {
    g.st.take.forEach(function (o, i) {
      var dst = i === g.winner ? tkW : tkL;
      for (var k in o) { tk[k] += o[k]; dst[k] += o[k]; }
    });
    hp += g.st.highPay; t3 += g.st.take3; fp += g.st.fpush; fb += g.st.fback; fd += g.st.fdead;
    tacUpTot += g.st.tacUp || 0; tacLearnTot += g.st.tacLearn || 0; tacSwapTot += g.st.tacSwap || 0; relicBuyTot += g.st.relicBuy || 0;
    g.st.deploy.forEach(function (d, i) { (i === g.winner ? depW : depL).push(d); });
    g.st.bids.forEach(function (b) { bids.push(b); });
    g.st.outbid.forEach(function (b) { outb.push(b); });
    (g.spEnd || []).forEach(function (v, i) { spEndAll.push(v); (i === g.winner ? spEndW : spEndL).push(v); });
    (g.spGain || []).forEach(function (v) { spGainAll.push(v); });
    maxPots.push(g.maxPotSeen); allPots = allPots.concat(g.potsClaimed);
  });
  var tt = tk[1] + tk[2] + tk[3], ttW = tkW[1] + tkW[2] + tkW[3], ttL = tkL[1] + tkL[2] + tkL[3];
  console.log('\n【4. 經濟、戰線與競標健康度】');
  console.log('拿牌比例（全部）：1張 ' + pct(tk[1], tt) + ' / 2張 ' + pct(tk[2], tt) + ' / 3張 ' + pct(tk[3], tt) + '（拿3張付≥4分佔比 ' + pct(hp, t3) + '）');
  console.log('拿牌比例（勝者）：1張 ' + pct(tkW[1], ttW) + ' / 2張 ' + pct(tkW[2], ttW) + ' / 3張 ' + pct(tkW[3], ttW) + '（均 ' + f1(tkW[1] / n) + ' / ' + f1(tkW[2] / n) + ' / ' + f1(tkW[3] / n) + ' 次/局）');
  console.log('拿牌比例（敗者）：1張 ' + pct(tkL[1], ttL) + ' / 2張 ' + pct(tkL[2], ttL) + ' / 3張 ' + pct(tkL[3], ttL) + '（均 ' + f1(tkL[1] / (n * 3)) + ' / ' + f1(tkL[2] / (n * 3)) + ' / ' + f1(tkL[3] / (n * 3)) + ' 次/局）');
  console.log('出兵次數：勝者 ' + f1(avg(depW)) + ' / 其他 ' + f1(avg(depL)));
  console.log('戰線變動（每局）：推進 ' + f1(fp / n) + ' / 反推 ' + f1(fb / n) + ' / 主堡崩潰 ' + f1(fd / n));
  console.log('競標（每人每局）：出價 ' + f1(avg(bids)) + ' / 被搶標 ' + f1(avg(outb)));
  console.log('戰術點（TP）餘額（每人終局）：均 ' + avg(spEndAll).toFixed(2) + ' 點（勝者 ' + avg(spEndW).toFixed(2) + ' / 其他 ' + avg(spEndL).toFixed(2) + '；場均獲得 ' + avg(spGainAll).toFixed(2) + ' 點/人）');
  console.log('戰術點消費（每局合計）：升級 ' + (tacUpTot / n).toFixed(2) + ' 次 / 學新 ' + (tacLearnTot / n).toFixed(2) + ' 次 / 替換 ' + (tacSwapTot / n).toFixed(2) + ' 次 / 換聖物 ' + (relicBuyTot / n).toFixed(2) + ' 次');
  console.log('場上戰術鍋（tacPot）：每局最高鍋均 ' + f1(avg(maxPots)) + ' 分（全域最高 ' + Math.max.apply(null, maxPots) + ' 分）| 被學走次數/局 ' + f1(allPots.length / n) + '（均領 ' + f1(avg(allPots)) + ' 分）');

  /* 4b. V4 6 張聖物卡生態與持有勝率 */
  var relStat = {}, allRel = [];
  R.RELIC_IDS.forEach(function (rid) { relStat[rid] = { n: 0, w: 0, pay: 0, sold: 0, sellVal: 0, disc: 0, round: 0 }; });
  D.forEach(function (g) {
    g.relicLog.forEach(function (rl) {
      allRel.push(rl);
      var rs = relStat[rl.id];
      rs.n++; if (rl.p === g.winner) rs.w++;
      rs.pay += rl.pay; rs.sold += rl.sold; rs.sellVal += rl.sellVal; rs.disc += rl.disc; rs.round += rl.round;
    });
  });
  console.log('\n【4b. V4 聖物卡生態與持有勝率（場均被換 ' + (allRel.length / n).toFixed(2) + ' 張，基準 25%）】');
  R.RELIC_IDS.forEach(function (rid) {
    var rs = relStat[rid], rd = R.RELICS[rid];
    console.log(rd.n + ' (-' + String(rd.goalCut).padStart(2) + '): 換取 ' + String(rs.n).padStart(3) + ' 次 | 勝率 ' + pctOrDash(rs.w, rs.n).padStart(6) +
      ' | 實付 ' + (rs.n ? (rs.pay / rs.n).toFixed(1) : ' - ') + '分 | 賣 ' + (rs.n ? (rs.sold / rs.n).toFixed(2) : ' - ') + '張(折' + (rs.n ? (rs.sellVal / rs.n).toFixed(1) : '-') + ') | 折扣片 ' + (rs.n ? (rs.disc / rs.n).toFixed(1) : '-') + ' | 均第 ' + (rs.n ? (rs.round / rs.n).toFixed(1) : '-') + ' 回合');
  });

  /* 4c. 三梯次貿易價格曲線 */
  console.log('\n【4c. 三梯次貿易價格曲線（各回合平均底價：風 / 地 / 水 / 火）】');
  [2, 5, 8, 10].forEach(function (r) {
    var snaps = D.map(function (g) { return g.priceSnaps[r]; }).filter(Boolean);
    if (!snaps.length) return;
    var av = [0, 1, 2, 3].map(function (idx) { return avg(snaps.map(function (s) { return s[idx]; })).toFixed(2); });
    console.log('第 ' + String(r).padStart(2) + ' 回合 (n=' + String(snaps.length).padStart(3) + '): 風 ' + av[0] + ' | 地 ' + av[1] + ' | 水 ' + av[2] + ' | 火 ' + av[3]);
  });

  /* 5. 四屬性研發到達率與勝率 */
  console.log('\n【5. 四屬性研發到達率與勝率（基準 25%）】');
  R.ELS.forEach(function (el) {
    var c3 = 0, w3 = 0, c5 = 0, w5 = 0;
    D.forEach(function (g) {
      g.tech.forEach(function (t, i) {
        if (t[el] >= 3) { c3++; if (i === g.winner) w3++; }
        if (t[el] >= 5) { c5++; if (i === g.winner) w5++; }
      });
    });
    console.log(el.padEnd(6) + ' | 達3★ ' + pct(c3, n * 4).padStart(6) + '（勝率 ' + pct(w3, c3).padStart(6) + '）| 達5★ ' + pct(c5, n * 4).padStart(6) + '（勝率 ' + pct(w5, c5).padStart(6) + '）');
  });
  var f3Players = 0, kDep = 0, lDep = 0, keepScoreTot = 0, keepScoreF3 = [];
  D.forEach(function (g) {
    var gKeep = 0;
    g.tech.forEach(function (t, i) {
      var ks = (g.src[i] && g.src[i].keep) || 0;
      gKeep += ks;
      if (t.fire >= R.STAR_AT[4]) {
        f3Players++;
        kDep += (g.st.keepAfter5 && g.st.keepAfter5[i]) || 0;
        lDep += (g.st.laneAfter5 && g.st.laneAfter5[i]) || 0;
        keepScoreF3.push(ks);
      }
    });
    keepScoreTot += gKeep;
  });
  var totAfter3 = kDep + lDep;
  console.log('炎座（火 3★）實戰監測（達火3★共 ' + f3Players + ' 人次）：後續出兵 放主堡 ' + kDep + ' 次（' + pct(kDep, totAfter3) + '）vs 放戰線 ' + lDep + ' 次（' + pct(lDep, totAfter3) + '）| 主堡跑分 全場均 ' + f1(keepScoreTot / n) + ' 分/局（達火3★者均 ' + f1(avg(keepScoreF3)) + ' 分/人）');

  /* 5b. 6回合前(≤6) vs 7回合後(≥7) 達 5★ */
  console.log('\n【5b. 6回合前(≤6) vs 7回合後(≥7) 達 5★ 勝率與平均達標回合】');
  R.ELS.forEach(function (el) {
    var eC = 0, eW = 0, eS = [], lC = 0, lW = 0, lS = [], rds = [];
    D.forEach(function (g) {
      g.star5Rd.forEach(function (o, i) {
        var rd = o[el]; if (!rd) return;
        rds.push(rd);
        if (rd <= 6) { eC++; if (i === g.winner) eW++; eS.push(g.progs[i]); }
        else { lC++; if (i === g.winner) lW++; lS.push(g.progs[i]); }
      });
    });
    console.log(el.padEnd(6) + ' | ≤6回合 ' + String(eC).padStart(3) + ' 次（' + pct(eC, n * 4).padStart(6) + '）勝率 ' + pct(eW, eC).padStart(6) + ' 均進度 ' + f1(avg(eS)).padStart(5) +
      ' | ≥7回合 ' + String(lC).padStart(3) + ' 次（' + pct(lC, n * 4).padStart(6) + '）勝率 ' + pct(lW, lC).padStart(6) + ' 均進度 ' + f1(avg(lS)).padStart(5) +
      ' | 平均第 ' + (rds.length ? f1(avg(rds)) : '-') + ' 回合達5★');
  });

  /* 6. 8 張戰術牌持有勝率（含 1/2/3 階分開） */
  var tCnt = {}, tWin = {}, tLvCnt = {}, tLvWin = {};
  var lvAllCnt = [0, 0, 0, 0], lvAllWin = [0, 0, 0, 0];
  R.TACTIC_IDS.forEach(function (id) {
    tCnt[id] = 0; tWin[id] = 0;
    tLvCnt[id] = [0, 0, 0, 0]; tLvWin[id] = [0, 0, 0, 0];
  });
  D.forEach(function (g) {
    g.tac.forEach(function (arr, i) {
      var isW = i === g.winner;
      arr.forEach(function (t) {
        if (!(t.id in tCnt)) { tCnt[t.id] = 0; tWin[t.id] = 0; tLvCnt[t.id] = [0, 0, 0, 0]; tLvWin[t.id] = [0, 0, 0, 0]; }
        var lv = t.lv >= 1 && t.lv <= 3 ? t.lv : 1;
        tCnt[t.id]++; if (isW) tWin[t.id]++;
        tLvCnt[t.id][lv]++; if (isW) tLvWin[t.id][lv]++;
        lvAllCnt[lv]++; if (isW) lvAllWin[lv]++;
      });
    });
  });
  console.log('\n【6. 8 張戰術牌持有勝率（含 1/2/3 階分開，基準 25%）】');
  console.log('各階合計：' + [1, 2, 3].map(function (lv) {
    return lv + '階 持有 ' + String(lvAllCnt[lv]).padStart(4) + ' 次（勝率 ' + pctOrDash(lvAllWin[lv], lvAllCnt[lv]).padStart(6) + '）';
  }).join(' | '));
  Object.keys(tCnt).sort(function (a, b) {
    var wa = tCnt[a] ? tWin[a] / tCnt[a] : -1, wb = tCnt[b] ? tWin[b] / tCnt[b] : -1;
    return wb - wa;
  }).forEach(function (id) {
    var nm = (R.TNAME[id] || id) + '(' + id + ')';
    var lvs = [1, 2, 3].map(function (lv) {
      var c = tLvCnt[id][lv], w = tLvWin[id][lv];
      return lv + '階 ' + String(c).padStart(3) + '次(' + pctOrDash(w, c).padStart(6) + ')';
    }).join(' | ');
    console.log(nm.padEnd(16) + ' 總持有 ' + String(tCnt[id]).padStart(3) + ' 次 勝率 ' + pctOrDash(tWin[id], tCnt[id]).padStart(6) + ' | ' + lvs);
  });

  /* 6b. 8 張戰術牌各自平均堆疊分數（tacPot） */
  var pApp = {}, pSum = {}, pMax = {}, pBor = {}, pClSum = {}, pClCnt = {};
  R.TACTIC_IDS.forEach(function (id) { pApp[id] = 0; pSum[id] = 0; pMax[id] = 0; pBor[id] = 0; pClSum[id] = 0; pClCnt[id] = 0; });
  D.forEach(function (g) {
    var s = g.tacPotStat; if (!s) return;
    Object.keys(s.appear).forEach(function (id) { pApp[id] = (pApp[id] || 0) + s.appear[id]; });
    Object.keys(s.peakSum).forEach(function (id) { pSum[id] = (pSum[id] || 0) + s.peakSum[id]; });
    Object.keys(s.peakMax).forEach(function (id) { if (s.peakMax[id] > (pMax[id] || 0)) pMax[id] = s.peakMax[id]; });
    Object.keys(s.borrow).forEach(function (id) { pBor[id] = (pBor[id] || 0) + s.borrow[id]; });
    Object.keys(s.claimSum).forEach(function (id) { pClSum[id] = (pClSum[id] || 0) + s.claimSum[id]; });
    Object.keys(s.claimCnt).forEach(function (id) { pClCnt[id] = (pClCnt[id] || 0) + s.claimCnt[id]; });
  });
  console.log('\n【6b. 8 張戰術牌各自平均堆疊分數（tacPot，按平均最高堆疊分排序）】');
  R.TACTIC_IDS.slice().sort(function (a, b) {
    var va = pApp[a] ? pSum[a] / pApp[a] : -1, vb = pApp[b] ? pSum[b] / pApp[b] : -1;
    return vb - va;
  }).forEach(function (id) {
    var nm = (R.TNAME[id] || id) + '(' + id + ')';
    var app = pApp[id] || 0;
    var avgPeak = app ? (pSum[id] / app).toFixed(2) : ' - ';
    var avgBor = app ? (pBor[id] / app).toFixed(2) : ' - ';
    var clAvg = pClCnt[id] ? (pClSum[id] / pClCnt[id]).toFixed(2) : ' - ';
    console.log(nm.padEnd(16) + ' 登場 ' + String(app).padStart(3) + ' 次 | 平均堆疊 ' + String(avgPeak).padStart(5) + ' 分（最高 ' + String(pMax[id] || 0).padStart(2) + '）| 均被借 ' + String(avgBor).padStart(5) + ' 次 | 學走領鍋 ' + String(pClCnt[id]).padStart(3) + ' 次（均領 ' + String(clAvg).padStart(5) + ' 分）');
  });

  /* 7. 15 張研發卡得標勝率 */
  var rCnt = {}, rWin = {};
  D.forEach(function (g) {
    g.st.rcWon.forEach(function (arr, i) {
      var seen = {};
      arr.forEach(function (id) {
        if (seen[id]) return; seen[id] = 1;
        rCnt[id] = (rCnt[id] || 0) + 1;
        if (i === g.winner) rWin[id] = (rWin[id] || 0) + 1;
      });
    });
  });
  var EN = { wind: '風', earth: '地', water: '水', fire: '火' };
  function cardTag(id) {
    var rc = R.RCARDS[id], tier = id <= 5 ? 'Ⅰ' : (id <= 10 ? 'Ⅱ' : 'Ⅲ');
    var fx = rc.m === 'one' ? (EN[rc.el] + '+' + rc.n + (rc.any ? '任+' + rc.any : ''))
      : (rc.m === 'three' ? rc.els.map(function (e) { return EN[e]; }).join('') + '+1' : ('任+' + rc.n));
    if (rc.cup) fx += '+雷';
    var rq = rc.req.map(function (e) { return EN[e] || '?'; }).join('') + (rc.reqPts ? '+' + rc.reqPts + '分' : '');
    return tier + ' ' + fx + ' [' + rq + ']';
  }
  console.log('\n【7. 15 張研發卡得標勝率（基準 25%）】');
  for (var id = 1; id <= 15; id++) {
    var c = rCnt[id] || 0, w = rWin[id] || 0;
    console.log(('#' + id).padEnd(4) + ' 得標 ' + String(c).padStart(3) + ' 次 | 勝率 ' + pct(w, c).padStart(6) + ' | ' + cardTag(id));
  }
}
