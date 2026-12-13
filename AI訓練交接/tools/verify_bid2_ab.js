/* =========================================================
   元素爭霸 1 vs 3 競標空位出價限制對照測試腳本（8 核心 worker_threads）
   用法：node verify_bid2_ab.js [每組局數=400] [組A起始種子=93000] [組B起始種子=94000]
   基準對手（3 席）：載入最新版 best_genome.json 之標準冠軍 AI
   對照挑戰者（1 席，精準輪換 1P/2P/3P/4P 各 N/4 局）：
     組 A：僅第 1 回合（round === 1）過濾空位（vs < 0）出價 > 2 張選項，第 2 回合起同冠軍 AI
     組 B：全場空位競標（vs < 0）皆限壓 2 張（不主動多壓牌；後手搶標維持原冠軍邏輯）
   ========================================================= */
var WT = require('worker_threads'), os = require('os'), fs = require('fs');

if (!WT.isMainThread) {
  var R = require('../engine/rules.js'), AI = require('../engine/ai.js');
  var cfg = WT.workerData;

  function makeBid2Agent(baseAgent, mode) {
    return function (G, y) {
      if (y.kind === 'bid' && G.C.BID_REQ && (mode === 'B' || (mode === 'A' && G.round === 1))) {
        var changed = false;
        /* 保留原始選項索引 k（確保 ai.js 內部 R.replay 索引完全對應 rules.js），將被禁用選項標記為 blocked */
        var mapped = y.opts.map(function (x) {
          if (x && x.type === 'bid' && x.vs < 0 && x.n > 2) {
            changed = true;
            return { type: 'blocked' };
          }
          return x;
        });
        if (changed) {
          var y2 = Object.assign({}, y, { opts: mapped });
          return baseAgent(G, y2);
        }
      }
      return baseAgent(G, y);
    };
  }

  var res = {
    n: 0, win: 0,
    seatG: [0, 0, 0, 0], seatW: [0, 0, 0, 0],
    scMe: 0, scOpp: 0,
    depMe: 0, depOpp: 0,
    bidMe: 0, bidOpp: 0,
    bidCardsMe: 0, bidCardsOpp: 0,
    outbidMe: 0, outbidOpp: 0,
    lv3Me: 0, lv3Opp: 0,
    tacMe: 0, tacOpp: 0,
    spEndMe: 0, spEndOpp: 0,
    rounds: 0, audit: 0
  };

  for (var g = cfg.start; g < cfg.start + cfg.count; g++) {
    var seed = cfg.seed0 + g;
    var G = R.newGame(seed, {});
    /* 精準均勻輪換 1P/2P/3P/4P（400 局即每順位各 100 局） */
    var ordIdx = g % 4;
    var seat = G.order[ordIdx];
    var ag = [0, 1, 2, 3].map(function (i) {
      var a = AI.make(Object.assign({ seed: seed * 4 + i + 1 }, cfg.genome));
      return i === seat ? makeBid2Agent(a, cfg.mode) : a;
    });
    R.runSync(G, ag, function (y) {
      if (y.ev === 'deploy') {
        if (y.p === seat) res.depMe++; else res.depOpp++;
      } else if (y.ev === 'rbid') {
        if (y.p === seat) { res.bidMe++; res.bidCardsMe += (y.n || 0); }
        else { res.bidOpp++; res.bidCardsOpp += (y.n || 0); }
        if (y.over != null) {
          if (y.over === seat) res.outbidMe++; else res.outbidOpp++;
        }
      }
    });
    res.n++;
    res.seatG[ordIdx]++;
    if (G.winner === seat) { res.win++; res.seatW[ordIdx]++; }
    res.scMe += R.total(G.players[seat], G);
    res.tacMe += G.players[seat].tactics.length;
    res.lv3Me += G.players[seat].tactics.filter(function (t) { return t.lv >= 3; }).length;
    res.spEndMe += (G.players[seat].sp || 0);
    for (var j = 0; j < 4; j++) {
      if (j === seat) continue;
      res.scOpp += R.total(G.players[j], G);
      res.tacOpp += G.players[j].tactics.length;
      res.lv3Opp += G.players[j].tactics.filter(function (t) { return t.lv >= 3; }).length;
      res.spEndOpp += (G.players[j].sp || 0);
    }
    res.rounds += G.round;
    res.audit += R.audit(G).length;
  }
  WT.parentPort.postMessage(res);
  process.exit(0);
}

/* ---------- 主執行緒 ---------- */
var N = +process.argv[2] || 400;
var SEED_A = +process.argv[3] || 93000;
var SEED_B = +process.argv[4] || 94000;
var THREADS = Math.min(Math.max(1, os.cpus().length - 1), 8, N);

var bgPath = __dirname + '/best_genome.json';
var bgJson = JSON.parse(fs.readFileSync(bgPath, 'utf8'));
var GENOME = bgJson.genome || {};

function pct(a, b) { return b ? (a / b * 100).toFixed(1) + '%' : '  -  '; }
function f1(x) { return x.toFixed(1); }
function f2(x) { return x.toFixed(2); }

console.log('====================================================');
console.log('元素爭霸 1 vs 3 競標出價限制對照測試（每組 ' + N + ' 局，1P~4P 各 ' + (N / 4) + ' 局，' + THREADS + ' 核心）');
console.log('基準基因：best_genome.json（第 ' + bgJson.gen + ' 代，聯賽勝率 ' + bgJson.winRate + '%，均分 ' + bgJson.avgScore + '）');
console.log('基準對手（3 席）：標準新版冠軍 AI（不限制競標出價張數）');
console.log('組 A（種子 ' + SEED_A + '..' + (SEED_A + N - 1) + '）：僅第 1 回合空位競標限壓 2 張（第 2 回合起同冠軍 AI）');
console.log('組 B（種子 ' + SEED_B + '..' + (SEED_B + N - 1) + '）：全場空位競標（vs < 0）限壓 2 張（後手搶標維持原邏輯）');
console.log('====================================================');

function runGroup(label, mode, seed0, cb) {
  var t0 = Date.now(), done = 0;
  var acc = {
    n: 0, win: 0,
    seatG: [0, 0, 0, 0], seatW: [0, 0, 0, 0],
    scMe: 0, scOpp: 0,
    depMe: 0, depOpp: 0,
    bidMe: 0, bidOpp: 0,
    bidCardsMe: 0, bidCardsOpp: 0,
    outbidMe: 0, outbidOpp: 0,
    lv3Me: 0, lv3Opp: 0,
    tacMe: 0, tacOpp: 0,
    spEndMe: 0, spEndOpp: 0,
    rounds: 0, audit: 0
  };
  for (var w = 0; w < THREADS; w++) {
    var start = Math.floor(w * N / THREADS);
    var end = Math.floor((w + 1) * N / THREADS);
    var wk = new WT.Worker(__filename, {
      workerData: { start: start, count: end - start, seed0: seed0, mode: mode, genome: GENOME }
    });
    wk.on('message', function (c) {
      acc.n += c.n; acc.win += c.win;
      for (var s = 0; s < 4; s++) { acc.seatG[s] += c.seatG[s]; acc.seatW[s] += c.seatW[s]; }
      acc.scMe += c.scMe; acc.scOpp += c.scOpp;
      acc.depMe += c.depMe; acc.depOpp += c.depOpp;
      acc.bidMe += c.bidMe; acc.bidOpp += c.bidOpp;
      acc.bidCardsMe += c.bidCardsMe; acc.bidCardsOpp += c.bidCardsOpp;
      acc.outbidMe += c.outbidMe; acc.outbidOpp += c.outbidOpp;
      acc.lv3Me += c.lv3Me; acc.lv3Opp += c.lv3Opp;
      acc.tacMe += c.tacMe; acc.tacOpp += c.tacOpp;
      acc.spEndMe += c.spEndMe; acc.spEndOpp += c.spEndOpp;
      acc.rounds += c.rounds; acc.audit += c.audit;
      if (++done === THREADS) {
        var sec = ((Date.now() - t0) / 1000).toFixed(1);
        var wr = acc.n ? acc.win / acc.n * 100 : 0;
        var gap = wr - 25.0;
        var se = acc.n ? Math.sqrt(0.25 * 0.75 / acc.n) : 0;
        var z = se ? ((acc.win / acc.n) - 0.25) / se : 0;
        var scMe = acc.scMe / acc.n, scOpp = acc.scOpp / (acc.n * 3);
        var depMe = acc.depMe / acc.n, depOpp = acc.depOpp / (acc.n * 3);
        var bidMe = acc.bidMe / acc.n, bidOpp = acc.bidOpp / (acc.n * 3);
        var avgCMe = acc.bidMe ? acc.bidCardsMe / acc.bidMe : 0;
        var avgCOpp = acc.bidOpp ? acc.bidCardsOpp / acc.bidOpp : 0;
        var outMe = acc.outbidMe / acc.n, outOpp = acc.outbidOpp / (acc.n * 3);
        var lv3Me = acc.lv3Me / acc.n, lv3Opp = acc.lv3Opp / (acc.n * 3);
        var tacMe = acc.tacMe / acc.n, tacOpp = acc.tacOpp / (acc.n * 3);
        var spMe = acc.spEndMe / acc.n, spOpp = acc.spEndOpp / (acc.n * 3);

        console.log('\n【' + label + '（' + acc.n + ' 局，種子 ' + seed0 + '..' + (seed0 + acc.n - 1) + '，耗時 ' + sec + ' 秒）】');
        console.log('挑戰者勝率：' + wr.toFixed(1) + '%（' + acc.win + '/' + acc.n + '，較基準 25.0% ' + (gap >= 0 ? '+' : '') + gap.toFixed(1) + '%，SE ' + (se * 100).toFixed(2) + '%，z = ' + (z >= 0 ? '+' : '') + z.toFixed(2) + '）');
        console.log('分座位勝率：1P ' + pct(acc.seatW[0], acc.seatG[0]) + ' (' + acc.seatW[0] + '/' + acc.seatG[0] + ')' +
          ' / 2P ' + pct(acc.seatW[1], acc.seatG[1]) + ' (' + acc.seatW[1] + '/' + acc.seatG[1] + ')' +
          ' / 3P ' + pct(acc.seatW[2], acc.seatG[2]) + ' (' + acc.seatW[2] + '/' + acc.seatG[2] + ')' +
          ' / 4P ' + pct(acc.seatW[3], acc.seatG[3]) + ' (' + acc.seatW[3] + '/' + acc.seatG[3] + ')');
        console.log('每局均分　：挑戰者 ' + f1(scMe) + ' vs 對手 ' + f1(scOpp) + '（差 ' + (scMe - scOpp >= 0 ? '+' : '') + f1(scMe - scOpp) + '）');
        console.log('出兵次數　：挑戰者 ' + f2(depMe) + ' vs 對手 ' + f2(depOpp) + ' 次/人/局');
        console.log('競標出價　：挑戰者 ' + f2(bidMe) + ' 次（均壓 ' + f2(avgCMe) + ' 張）vs 對手 ' + f2(bidOpp) + ' 次（均壓 ' + f2(avgCOpp) + ' 張）');
        console.log('被搶標次數：挑戰者 ' + f2(outMe) + ' vs 對手 ' + f2(outOpp) + ' 次/人/局');
        console.log('終局 3階戰術：挑戰者 ' + f2(lv3Me) + ' vs 對手 ' + f2(lv3Opp) + ' 張/人（總戰術 ' + f2(tacMe) + ' vs ' + f2(tacOpp) + ' 張；剩餘 TP ' + f2(spMe) + ' vs ' + f2(spOpp) + '）');
        console.log('平均回合數：' + f1(acc.rounds / acc.n) + ' | 稽核錯誤：' + acc.audit);

        cb({ label: label, wr: wr, gap: gap, z: z, scMe: scMe, scOpp: scOpp, depMe: depMe, bidMe: bidMe, outMe: outMe, lv3Me: lv3Me, audit: acc.audit });
      }
    });
    wk.on('error', function (err) { console.error(err); process.exit(1); });
  }
}

runGroup('組 A：僅第 1 回合空位限壓 2 張', 'A', SEED_A, function (rA) {
  runGroup('組 B：全場空位限壓 2 張', 'B', SEED_B, function (rB) {
    console.log('\n====================================================');
    console.log('【兩組對照總表（vs 25.0% 基準）】');
    [rA, rB].forEach(function (r) {
      console.log(r.label.padEnd(20) + ' | 勝率 ' + r.wr.toFixed(1) + '% (' + (r.gap >= 0 ? '+' : '') + r.gap.toFixed(1) + '%, z=' + (r.z >= 0 ? '+' : '') + r.z.toFixed(2) + ') | 均分 ' + f1(r.scMe) + ' vs ' + f1(r.scOpp) + ' | 出兵 ' + f2(r.depMe) + ' | 出價 ' + f2(r.bidMe) + '/被搶 ' + f2(r.outMe) + ' | 3階戰術 ' + f2(r.lv3Me) + ' | 稽核 ' + r.audit);
    });
    console.log('====================================================');
  });
});
