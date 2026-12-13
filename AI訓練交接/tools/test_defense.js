/* =========================================================
   元素爭霸 新防守 AI 對照：1 席新 AI（X）vs 3 席 v4 舊 AI
   用法：node test_defense.js [局數=400] [起始種子=70000] [THREAT_W]
   - 新 AI＝../engine/ai.js（含 DEF_W／THREAT_W／DEF_KEEP）
   - 舊 AI＝../engine/ai_v4b_bak_20261128_202829.js（v4）
   - 兩者都讀取同資料夾 best_genome.json
   - 第三個參數若有給，只覆寫新 AI 的 THREAT_W
   - 每局 1 席 X、3 席舊 AI，X 的玩家座位依局號輪換（g%4）
   - 現行規則（newGame(seed, {})）；多核心
   ========================================================= */
var WT = require('worker_threads'), os = require('os');

if (!WT.isMainThread) {
  var R = require('../engine/rules.js');
  var AInew = require('../engine/ai.js');
  var AIold = require('../engine/ai_v4b_bak_20261128_202829.js');
  var cfg = WT.workerData, out = [];
  var champ = cfg.champ || {};
  var xGene = Object.assign({}, champ);
  if (cfg.threatW != null) xGene.THREAT_W = cfg.threatW;
  for (var g = cfg.start; g < cfg.start + cfg.count; g++) {
    var xi = g % 4;
    var G = R.newGame(cfg.seed0 + g, {});
    var ag = [0, 1, 2, 3].map(function (i) {
      var gene = Object.assign({ seed: g * 4 + i + 1 }, i === xi ? xGene : champ);
      return (i === xi ? AInew : AIold).make(gene);
    });
    var dep = [0, 0, 0, 0], pb = [0, 0, 0, 0], inn = [0, 0, 0, 0];
    var turnN = [0, 0, 0, 0], pending = [];
    R.runSync(G, ag, function (y) {
      if (y.ev === 'turn') turnN[y.p]++;
      if (y.ev === 'deploy') {
        dep[y.p]++;
        pending.forEach(function (q) {
          if (!q.done && q.def === y.p && y.lane === q.lane && turnN[y.p] <= q.until) q.done = 1;
        });
      }
      if (y.ev === 'fpush') {
        if (y.from === 0 && y.to === 1) pending.push({ def: y.def, lane: y.lane, until: turnN[y.def] + 2, done: 0 });
        if (y.from < 0) pb[y.att]++;
        if (y.from === 1 && y.to === 2) inn[y.att]++;
      }
    });
    var outer = [0, 0, 0, 0], outerDep = [0, 0, 0, 0];
    pending.forEach(function (q) { outer[q.def]++; if (q.done) outerDep[q.def]++; });
    out.push({
      xi: xi, round: G.round, winner: G.winner, order: G.order,
      scores: G.players.map(function (p) { return R.total(p, G); }),
      audit: R.audit(G).length, dep: dep, pb: pb, inn: inn, outer: outer, outerDep: outerDep
    });
  }
  WT.parentPort.postMessage(out);
  process.exit(0);
}

var fs = require('fs');
var N = +process.argv[2] || 400, seed0 = +process.argv[3] || 70000;
var threatArg = process.argv[4], threatW = null;
if (threatArg !== undefined && threatArg !== '') {
  threatW = +threatArg;
  if (!(threatW >= 0)) { console.error('THREAT_W 必須是 ≥0 的數字'); process.exit(1); }
}

var champ = {}, genomeInfo = '未找到 best_genome.json，雙方使用各版 ai.js 預設參數';
try {
  var bgPath = __dirname + '/best_genome.json';
  if (fs.existsSync(bgPath)) {
    var bgj = JSON.parse(fs.readFileSync(bgPath, 'utf8'));
    champ = bgj.genome || {};
    genomeInfo = '已載入 best_genome.json（第 ' + bgj.gen + ' 代，聯賽勝率 ' + bgj.winRate + '%）';
  }
} catch (e) { genomeInfo = 'best_genome.json 讀取失敗，雙方使用各版 ai.js 預設參數：' + e.message; }

var threads = Math.min(Math.max(1, os.cpus().length - 1), 8, N);
var t0 = Date.now(), all = [], done = 0;

for (var w = 0; w < threads; w++) {
  var start = Math.floor(w * N / threads), end = Math.floor((w + 1) * N / threads);
  var wk = new WT.Worker(__filename, { workerData: { start: start, count: end - start, seed0: seed0, champ: champ, threatW: threatW } });
  wk.on('message', function (chunk) {
    all = all.concat(chunk);
    if (++done === threads) report(all);
  });
  wk.on('error', function (err) { console.error(err); process.exit(1); });
}

function avg(a) { return a.length ? a.reduce(function (x, y) { return x + y; }, 0) / a.length : 0; }
function f1(x) { return x.toFixed(1); }
function f2(x) { return x.toFixed(2); }
function pct(a, b) { return b ? (a / b * 100).toFixed(1) + '%' : '  -  '; }

function report(D) {
  var n = D.length, sec = ((Date.now() - t0) / 1000).toFixed(1);
  var win = 0, noWin = 0, audit = 0, xSc = [], oSc = [], xDep = [], oDep = [], rd = [];
  var xPb = 0, oPb = 0, xInn = 0, oInn = 0, innAll = 0;
  var xOuter = 0, xOuterDep = 0, oOuter = 0, oOuterDep = 0;
  var seatN = [0, 0, 0, 0], seatW = [0, 0, 0, 0], seatSc = [[], [], [], []];
  D.forEach(function (g) {
    var xi = g.xi;
    if (g.winner < 0) noWin++;
    else if (g.winner === xi) win++;
    audit += g.audit;
    rd.push(g.round);
    xSc.push(g.scores[xi]);
    xDep.push(g.dep[xi]);
    xPb += g.pb[xi]; xInn += g.inn[xi];
    xOuter += g.outer[xi]; xOuterDep += g.outerDep[xi];
    for (var i = 0; i < 4; i++) if (i !== xi) {
      oSc.push(g.scores[i]); oDep.push(g.dep[i]);
      oPb += g.pb[i]; oInn += g.inn[i];
      oOuter += g.outer[i]; oOuterDep += g.outerDep[i];
    }
    innAll += g.inn[0] + g.inn[1] + g.inn[2] + g.inn[3];
    var sp = g.order.indexOf(xi);
    if (sp >= 0) { seatN[sp]++; seatSc[sp].push(g.scores[xi]); if (g.winner === xi) seatW[sp]++; }
  });
  function L(s) { console.log(s); }
  L('====================================================');
  L('元素爭霸 新防守 AI 對照報告（' + n + ' 局，種子 ' + seed0 + '～' + (seed0 + n - 1) + '，耗時 ' + sec + ' 秒，' + threads + ' 核心）');
  L('====================================================');
  L('AI 參數：' + genomeInfo);
  L('新 AI＝engine\\ai.js（含 DEF_W／THREAT_W／DEF_KEEP）；舊 AI＝engine\\ai_v4b_bak_20261128_202829.js（v4）');
  L('兩者都載入同一份冠軍基因；每局 1 席新 AI（X）、3 席舊 AI，X 的玩家座位依局號 g%4 輪換');
  L('X 的 THREAT_W＝' + (threatW != null ? '覆寫為 ' + threatW : '預設（ai.js DEF，未覆寫）'));
  L('基準勝率 25%；' + n + ' 局抽樣噪音約 ±' + (n >= 150 ? '6' : n >= 50 ? '10' : '15') + '%');

  L('\n【1. 整體】');
  L('稽核錯誤：' + audit + (noWin ? ' ｜ 無人達標 ' + noWin + ' 局' : ''));
  L('平均回合：' + f1(avg(rd)) + '（最短 ' + Math.min.apply(null, rd) + ' / 最長 ' + Math.max.apply(null, rd) + '）');
  L('X 勝率：' + pct(win, n) + '（' + win + '/' + n + '，基準 25%）');
  L('均分：X ' + f1(avg(xSc)) + ' ｜ 其他 ' + f1(avg(oSc)));
  L('出兵（每人每局）：X ' + f2(avg(xDep)) + ' ｜ 其他 ' + f2(avg(oDep)));
  L('外塔被推過後 2 個自己回合內，在該線出兵：X ' + xOuterDep + '/' + xOuter + '（' + pct(xOuterDep, xOuter).trim() + '）｜ 其他 ' + oOuterDep + '/' + oOuter + '（' + pct(oOuterDep, oOuter).trim() + '）');
  L('反推（前線回推，合計）：X ' + xPb + ' ｜ 其他 ' + oPb + '（每人每局 X ' + f2(xPb / n) + ' ｜ 其他 ' + f2(oPb / (n * 3)) + '）');
  L('內塔被推過（合計）：' + innAll + ' 次（進攻方為 X ' + xInn + ' ／ 其他 ' + oInn + '）');

  L('\n【2. X 在各先後手的勝率（1P＝本局先手）】');
  for (var si = 0; si < 4; si++) {
    L((si + 1) + 'P：勝率 ' + pct(seatW[si], seatN[si]).padStart(6) + '（' + seatW[si] + '/' + seatN[si] + '）｜ 均分 ' + (seatN[si] ? f1(avg(seatSc[si])) : '-'));
  }
}
