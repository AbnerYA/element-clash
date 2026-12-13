/* =========================================================
   元素爭霸 組 B 1,000 局獨立顯著性驗證腳本（1 vs 3 多核心）
   用法：node verify_group_b_1000.js [局數=1000] [起始種子=91000]
   基準對手（3 席）：Gen 20 冠軍原值（EXTRA_TAC_W: 0.07，無可選參數）
   挑戰者（1 席，1P/2P/3P/4P 各 250 局）：
     組 B（EXTRA_TAC_W: 0.45, TAC_RL_CAP: 8, TAC_LOW_POT_DISC: 0.55）
   ========================================================= */
var WT = require('worker_threads'), os = require('os');

if (!WT.isMainThread) {
  var R = require('../engine/rules.js'), AI = require('../engine/ai.js');
  var cfg = WT.workerData;
  var res = {
    n: 0, win: 0,
    seatG: [0, 0, 0, 0], seatW: [0, 0, 0, 0],
    scMe: 0, scOpp: 0,
    depMe: 0, depOpp: 0,
    tacMe: 0, tacOpp: 0,
    learnMe: 0, learnOpp: 0,
    potCntMe: 0, potSumMe: 0,
    potCntOpp: 0, potSumOpp: 0,
    rounds: 0, audit: 0
  };
  for (var g = cfg.start; g < cfg.start + cfg.count; g++) {
    var seed = cfg.seed0 + g;
    var G = R.newGame(seed, {});
    /* 精準均勻輪換 1P/2P/3P/4P（1000 局即每順位各 250 局） */
    var ordIdx = g % 4;
    var seat = G.order[ordIdx];
    var ag = [0, 1, 2, 3].map(function (i) {
      var gnm = i === seat ? cfg.challenger : cfg.base;
      return AI.make(Object.assign({ seed: seed * 4 + i + 1 }, gnm));
    });
    R.runSync(G, ag, function (y) {
      if (y.ev === 'deploy') {
        if (y.p === seat) res.depMe++; else res.depOpp++;
      } else if (y.ev === 'tactic' && y.type === 'learn') {
        if (y.p === seat) res.learnMe++; else res.learnOpp++;
      } else if (y.ev === 'tacPot') {
        if (y.p === seat) { res.potCntMe++; res.potSumMe += y.n; }
        else { res.potCntOpp++; res.potSumOpp += y.n; }
      }
    });
    res.n++;
    res.seatG[ordIdx]++;
    if (G.winner === seat) { res.win++; res.seatW[ordIdx]++; }
    res.scMe += R.total(G.players[seat], G);
    res.tacMe += G.players[seat].tactics.length;
    for (var j = 0; j < 4; j++) {
      if (j === seat) continue;
      res.scOpp += R.total(G.players[j], G);
      res.tacOpp += G.players[j].tactics.length;
    }
    res.rounds += G.round;
    res.audit += R.audit(G).length;
  }
  WT.parentPort.postMessage(res);
  process.exit(0);
}

/* ---------- 主執行緒 ---------- */
var N = +process.argv[2] || 1000;
var SEED0 = +process.argv[3] || 91000;
var THREADS = Math.min(Math.max(1, os.cpus().length - 1), 8, N);

var BASE = {
  CARD: 1.73, SET_BONUS: 2.63, ARMY_W: 0.86, PUSH: 5.62, INNER_BONUS: 9.79,
  TECH_W: 1.98, MARKER_W: 1.65, EXTRA_TAC_W: 0.07, POT_MIN: 3, POT_W: 1.38,
  PAY_HI: 0, PAY4_PEN: 1.08, BID_RISK: 0.32, GANG_W: 3.65, LEAD_GAP: 19
};

var CHALLENGER = Object.assign({}, BASE, {
  EXTRA_TAC_W: 0.45,
  TAC_RL_CAP: 8,
  TAC_LOW_POT_DISC: 0.55
});

function pct(a, b) { return b ? (a / b * 100).toFixed(1) + '%' : '  -  '; }
function f1(x) { return x.toFixed(1); }
function f2(x) { return x.toFixed(2); }

console.log('====================================================');
console.log('元素爭霸 組 B 獨立顯著性驗證（1 vs 3，' + N + ' 局，種子 ' + SEED0 + '..' + (SEED0 + N - 1) + '，' + THREADS + ' 核心）');
console.log('基準對手（3 席）：Gen 20 冠軍原值 EXTRA_TAC_W = 0.07（無可選參數）');
console.log('挑戰者　（1 席）：組 B（EXTRA_TAC_W: 0.45, TAC_RL_CAP: 8, TAC_LOW_POT_DISC: 0.55）');
console.log('====================================================');

var t0 = Date.now(), done = 0;
var acc = {
  n: 0, win: 0,
  seatG: [0, 0, 0, 0], seatW: [0, 0, 0, 0],
  scMe: 0, scOpp: 0,
  depMe: 0, depOpp: 0,
  tacMe: 0, tacOpp: 0,
  learnMe: 0, learnOpp: 0,
  potCntMe: 0, potSumMe: 0,
  potCntOpp: 0, potSumOpp: 0,
  rounds: 0, audit: 0
};

for (var w = 0; w < THREADS; w++) {
  var start = Math.floor(w * N / THREADS);
  var end = Math.floor((w + 1) * N / THREADS);
  var wk = new WT.Worker(__filename, {
    workerData: { start: start, count: end - start, seed0: SEED0, base: BASE, challenger: CHALLENGER }
  });
  wk.on('message', function (c) {
    acc.n += c.n; acc.win += c.win;
    for (var s = 0; s < 4; s++) { acc.seatG[s] += c.seatG[s]; acc.seatW[s] += c.seatW[s]; }
    acc.scMe += c.scMe; acc.scOpp += c.scOpp;
    acc.depMe += c.depMe; acc.depOpp += c.depOpp;
    acc.tacMe += c.tacMe; acc.tacOpp += c.tacOpp;
    acc.learnMe += c.learnMe; acc.learnOpp += c.learnOpp;
    acc.potCntMe += c.potCntMe; acc.potSumMe += c.potSumMe;
    acc.potCntOpp += c.potCntOpp; acc.potSumOpp += c.potSumOpp;
    acc.rounds += c.rounds; acc.audit += c.audit;
    if (++done === THREADS) {
      var sec = ((Date.now() - t0) / 1000).toFixed(1);
      var wr = acc.n ? acc.win / acc.n * 100 : 0;
      var gap = wr - 25.0;
      var se = acc.n ? Math.sqrt(0.25 * 0.75 / acc.n) : 0;
      var z = se ? ((acc.win / acc.n) - 0.25) / se : 0;
      var scMe = acc.scMe / acc.n, scOpp = acc.scOpp / (acc.n * 3);
      var depMe = acc.depMe / acc.n, depOpp = acc.depOpp / (acc.n * 3);
      var tacMe = acc.tacMe / acc.n, tacOpp = acc.tacOpp / (acc.n * 3);
      var learnMe = acc.learnMe / acc.n, learnOpp = acc.learnOpp / (acc.n * 3);
      var potRateMe = acc.potCntMe / acc.n, potRateOpp = acc.potCntOpp / (acc.n * 3);
      var potAvgMe = acc.potCntMe ? acc.potSumMe / acc.potCntMe : 0;
      var potAvgOpp = acc.potCntOpp ? acc.potSumOpp / acc.potCntOpp : 0;
      var potPtMe = acc.potSumMe / acc.n, potPtOpp = acc.potSumOpp / (acc.n * 3);

      console.log('\n【驗證結果（' + acc.n + ' 局，耗時 ' + sec + ' 秒）】');
      console.log('挑戰者勝率：' + wr.toFixed(1) + '%（' + acc.win + '/' + acc.n + '，較基準 25.0% ' + (gap >= 0 ? '+' : '') + gap.toFixed(1) + '%，SE ' + (se * 100).toFixed(2) + '%，z = ' + (z >= 0 ? '+' : '') + z.toFixed(2) + '）');
      console.log('分座位勝率：1P ' + pct(acc.seatW[0], acc.seatG[0]) + ' (' + acc.seatW[0] + '/' + acc.seatG[0] + ')' +
        ' / 2P ' + pct(acc.seatW[1], acc.seatG[1]) + ' (' + acc.seatW[1] + '/' + acc.seatG[1] + ')' +
        ' / 3P ' + pct(acc.seatW[2], acc.seatG[2]) + ' (' + acc.seatW[2] + '/' + acc.seatG[2] + ')' +
        ' / 4P ' + pct(acc.seatW[3], acc.seatG[3]) + ' (' + acc.seatW[3] + '/' + acc.seatG[3] + ')');
      console.log('每局均分　：挑戰者 ' + f1(scMe) + ' vs 對手 ' + f1(scOpp) + '（差 ' + (scMe - scOpp >= 0 ? '+' : '') + f1(scMe - scOpp) + '）');
      console.log('出兵次數　：挑戰者 ' + f2(depMe) + ' vs 對手 ' + f2(depOpp) + ' 次/人/局');
      console.log('終局戰術數：挑戰者 ' + f2(tacMe) + ' vs 對手 ' + f2(tacOpp) + ' 張/人（總學新戰術 ' + f2(learnMe) + ' vs ' + f2(learnOpp) + ' 次/人/局）');
      console.log('學走領鍋　：挑戰者 ' + acc.potCntMe + ' 次（' + f2(potRateMe) + ' 次/人/局，均領 ' + f1(potAvgMe) + ' 分，均得 ' + f2(potPtMe) + ' 分/局）' +
        ' vs 對手 ' + acc.potCntOpp + ' 次（' + f2(potRateOpp) + ' 次/人/局，均領 ' + f1(potAvgOpp) + ' 分，均得 ' + f2(potPtOpp) + ' 分/局）');
      console.log('平均回合數：' + f1(acc.rounds / acc.n) + ' | 稽核錯誤：' + acc.audit);
    }
  });
  wk.on('error', function (err) { console.error(err); process.exit(1); });
}
