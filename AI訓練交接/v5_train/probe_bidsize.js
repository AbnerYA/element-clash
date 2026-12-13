/* 得標張數 vs 勝率：每局每位玩家算「得標時平均用幾張」，分組看該玩家贏下整局的比例（基準 25%）
   用法：node probe_bidsize.js <局數> <種子> */
var WT = require('worker_threads'), os = require('os');
if (!WT.isMainThread) {
  var R = require('./rules.js'), AI = require('./ai.js'), d = WT.workerData, rows = [];
  for (var g = d.from; g < d.to; g++) {
    var seed = d.seed + g, G = R.newGame(seed, {});
    var ag = [0, 1, 2, 3].map(function (i) { return AI.make(Object.assign({ seed: seed * 4 + i }, AI.PERSONAS[i])); });
    var w = [[], [], [], []];
    R.runSync(G, ag, function (e) { if (e.ev === 'rwin') w[e.p].push(e.n); });
    for (var i = 0; i < 4; i++) rows.push({ ns: w[i], win: G.winner === i, prog: R.crossProg(G.players[i], G) });
  }
  WT.parentPort.postMessage(rows);
} else {
  var N = +process.argv[2] || 2000, S = +process.argv[3] || 8000000, cores = os.cpus().length - 1, per = Math.ceil(N / cores), all = [], done = 0, nw = 0;
  for (var c = 0; c < cores; c++) { var f = c * per, t = Math.min(N, f + per); if (f >= t) continue; nw++;
    var w = new WT.Worker(__filename, { workerData: { from: f, to: t, seed: S } });
    w.on('message', function (r) { all = all.concat(r); }); w.on('exit', function () { if (++done === nw) rep(); }); }
  function grp(name, fn) {
    var b = {};
    all.forEach(function (r) { var k = fn(r); if (k == null) return; (b[k] = b[k] || { n: 0, w: 0, p: 0 }); b[k].n++; if (r.win) b[k].w++; b[k].p += r.prog; });
    console.log('== ' + name);
    Object.keys(b).sort().forEach(function (k) { var x = b[k]; console.log(k + '\t人次 ' + x.n + '\t勝率 ' + (100 * x.w / x.n).toFixed(1) + '%\t平均分 ' + (x.p / x.n).toFixed(1)); });
  }
  function rep() {
    var avg = function (a) { return a.reduce(function (s, x) { return s + x; }, 0) / a.length; };
    grp('依「得標平均張數」分組', function (r) { if (!r.ns.length) return '0 沒得標'; var a = avg(r.ns); return a <= 3.0 ? '1 平均≤3張' : a <= 3.5 ? '2 平均3~3.5張' : a <= 4.0 ? '3 平均3.5~4張' : '4 平均>4張'; });
    grp('依「得標次數」分組（對照用）', function (r) { var n = r.ns.length; return n >= 6 ? '6+次' : n + '次'; });
    grp('得標次數相同（3~4次）時，再比平均張數', function (r) { var n = r.ns.length; if (n < 3 || n > 4) return null; var a = avg(r.ns); return a <= 3.0 ? '1 平均≤3張' : a <= 3.5 ? '2 平均3~3.5張' : '3 平均>3.5張'; });
    var t = { 3: { n: 0 }, 4: { n: 0 } }; all.forEach(function (r) { r.ns.forEach(function (n) { if (t[n]) t[n].n++; }); });
    console.log('== 得標事件：3張 ' + t[3].n + ' 次、4張 ' + t[4].n + ' 次');
  }
}
