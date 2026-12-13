/* =========================================================
   元素爭霸 ARMY_W 對照：1 席變體 X vs 3 席冠軍基因
   用法：node test_armyw.js [局數=200] [起始種子=80000] [X的ARMY_W=1.2]
   - 讀取同資料夾 best_genome.json 作為冠軍（現行 ARMY_W=0.6）
   - X = 冠軍基因，只把 ARMY_W 改成第三個參數
   - 每局 1 席 X、3 席冠軍，X 的玩家座位依局號輪換（g%4）
   - 現行規則（newGame(seed, {})）+ 現行 ai.js；多核心
   ========================================================= */
var WT = require('worker_threads'), os = require('os');

if (!WT.isMainThread) {
  var R = require('../engine/rules.js'), AI = require('../engine/ai.js');
  var cfg = WT.workerData, out = [];
  var champ = cfg.champ || {}, xGene = Object.assign({}, champ, { ARMY_W: cfg.armyW });
  for (var g = cfg.start; g < cfg.start + cfg.count; g++) {
    var xi = g % 4;
    var G = R.newGame(cfg.seed0 + g, {});
    var ag = [0, 1, 2, 3].map(function (i) {
      return AI.make(Object.assign({ seed: g * 4 + i + 1 }, i === xi ? xGene : champ));
    });
    var dep = [0, 0, 0, 0], strike = [0, 0, 0, 0], fpush = [0, 0, 0, 0];
    R.runSync(G, ag, function (y) {
      if (y.ev === 'deploy') dep[y.p]++;
      if (y.ev === 'strike') strike[y.p]++;
      if (y.ev === 'fpush') fpush[y.att]++;
    });
    out.push({
      xi: xi, round: G.round, winner: G.winner, order: G.order,
      scores: G.players.map(function (p) { return R.total(p, G); }),
      audit: R.audit(G).length, dep: dep, strike: strike, fpush: fpush
    });
  }
  WT.parentPort.postMessage(out);
  process.exit(0);
}

var fs = require('fs');
var N = +process.argv[2] || 200, seed0 = +process.argv[3] || 80000, armyW = +process.argv[4];
if (!(armyW > 0)) armyW = 1.2;

var champ = {}, genomeInfo = '未找到 best_genome.json，冠軍使用 ai.js 預設參數';
try {
  var bgPath = __dirname + '/best_genome.json';
  if (fs.existsSync(bgPath)) {
    var bgj = JSON.parse(fs.readFileSync(bgPath, 'utf8'));
    champ = bgj.genome || {};
    genomeInfo = '已載入 best_genome.json（第 ' + bgj.gen + ' 代，聯賽勝率 ' + bgj.winRate + '%）';
  }
} catch (e) { genomeInfo = 'best_genome.json 讀取失敗，冠軍使用 ai.js 預設參數：' + e.message; }
var champW = champ.ARMY_W != null ? champ.ARMY_W : '預設';

var threads = Math.min(Math.max(1, os.cpus().length - 1), 8, N);
var t0 = Date.now(), all = [], done = 0;

for (var w = 0; w < threads; w++) {
  var start = Math.floor(w * N / threads), end = Math.floor((w + 1) * N / threads);
  var wk = new WT.Worker(__filename, { workerData: { start: start, count: end - start, seed0: seed0, champ: champ, armyW: armyW } });
  wk.on('message', function (chunk) {
    all = all.concat(chunk);
    if (++done === threads) report(all);
  });
  wk.on('error', function (err) { console.error(err); process.exit(1); });
}

function avg(a) { return a.length ? a.reduce(function (x, y) { return x + y; }, 0) / a.length : 0; }
function f1(x) { return x.toFixed(1); }
function pct(a, b) { return b ? (a / b * 100).toFixed(1) + '%' : '  -  '; }

function report(D) {
  var n = D.length, sec = ((Date.now() - t0) / 1000).toFixed(1);
  var win = 0, noWin = 0, audit = 0, xSc = [], oSc = [], xDep = [], oDep = [], xSt = [], oSt = [], xFp = [], oFp = [], rd = [];
  var seatN = [0, 0, 0, 0], seatW = [0, 0, 0, 0], seatSc = [[], [], [], []];
  D.forEach(function (g) {
    var xi = g.xi;
    if (g.winner < 0) noWin++;
    else if (g.winner === xi) win++;
    audit += g.audit;
    rd.push(g.round);
    xSc.push(g.scores[xi]);
    xDep.push(g.dep[xi]);
    xSt.push(g.strike[xi]);
    xFp.push(g.fpush[xi]);
    for (var i = 0; i < 4; i++) if (i !== xi) {
      oSc.push(g.scores[i]); oDep.push(g.dep[i]); oSt.push(g.strike[i]); oFp.push(g.fpush[i]);
    }
    var sp = g.order.indexOf(xi);
    if (sp >= 0) { seatN[sp]++; seatSc[sp].push(g.scores[xi]); if (g.winner === xi) seatW[sp]++; }
  });
  function L(s) { console.log(s); }
  L('====================================================');
  L('元素爭霸 ARMY_W 對照報告（' + n + ' 局，種子 ' + seed0 + '～' + (seed0 + n - 1) + '，耗時 ' + sec + ' 秒，' + threads + ' 核心）');
  L('====================================================');
  L('AI 參數：' + genomeInfo);
  L('冠軍 ARMY_W=' + champW + '；X 只改 ARMY_W=' + armyW + '（每局 1 席 X、3 席冠軍，X 座位依局號 g%4 輪換）');
  L('基準勝率 25%；' + n + ' 局抽樣噪音約 ±' + (n >= 150 ? '6' : n >= 50 ? '10' : '15') + '%');

  L('\n【1. 整體】');
  L('稽核錯誤：' + audit + (noWin ? ' ｜ 無人達標 ' + noWin + ' 局' : ''));
  L('平均回合：' + f1(avg(rd)) + '（最短 ' + Math.min.apply(null, rd) + ' / 最長 ' + Math.max.apply(null, rd) + '）');
  L('X 勝率：' + pct(win, n) + '（' + win + '/' + n + '，基準 25%）');
  L('均分：X ' + f1(avg(xSc)) + ' ｜ 其他 ' + f1(avg(oSc)));
  L('出兵（每人每局）：X ' + f1(avg(xDep)) + ' ｜ 其他 ' + f1(avg(oDep)));
  L('開火（每人每局）：X ' + f1(avg(xSt)) + ' ｜ 其他 ' + f1(avg(oSt)));
  L('前線推進（每人每局，X/其他為進攻方）：X ' + f1(avg(xFp)) + ' ｜ 其他 ' + f1(avg(oFp)));

  L('\n【2. X 在各先後手的勝率（1P＝本局先手）】');
  for (var si = 0; si < 4; si++) {
    L((si + 1) + 'P：勝率 ' + pct(seatW[si], seatN[si]).padStart(6) + '（' + seatW[si] + '/' + seatN[si] + '）｜ 均分 ' + f1(avg(seatSc[si])));
  }
}
