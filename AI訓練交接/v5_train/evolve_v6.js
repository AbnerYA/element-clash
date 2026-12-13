/* 參數演化（用主檔抽出的最新規則與 AI）
   用法：node evolve.js <世代=10> <族群=16> <每個體局數=160> <種子=200000>
   適應度＝1 個候選坐 1 席（輪流換座）打 3 席遊戲內 AI（PERSONAS）的勝率；基準 25%。
   同一世代所有個體用同一批種子（公平比較）；每代換種子避免過擬合。
   結果：evolve_log.txt（每代紀錄）、best_genome_v5.json（目前最佳）。 */
var WT = require('worker_threads'), os = require('os'), fs = require('fs'), path = require('path');

if (!WT.isMainThread) {
  var R = require('./rules.js'), AI = require('./ai.js');
  WT.parentPort.on('message', function (job) {
    var wins = 0, prog = 0, n = 0;
    for (var g = job.from; g < job.to; g++) {
      var seed = job.seed0 + g, hs = g % 4;
      var G = R.newGame(seed, {});
      var ag = [0, 1, 2, 3].map(function (i) {
        return AI.make(Object.assign({ seed: seed * 4 + i }, i === hs ? job.genome : AI.PERSONAS[i]));
      });
      try { R.runSync(G, ag); } catch (e) { continue; }
      n++; if (G.winner === hs) wins++; prog += R.crossProg(G.players[hs], G);
    }
    WT.parentPort.postMessage({ id: job.id, wins: wins, prog: prog, n: n });
  });
} else {
  var GENS = +process.argv[2] || 10, POP = +process.argv[3] || 16, NG = +process.argv[4] || 160, SEED = +process.argv[5] || 200000;
  var AI = require('./ai.js');
  var KEYS = Object.keys(AI.CHAMP).filter(function (k) { return typeof AI.CHAMP[k] === 'number' && AI.CHAMP[k] > 0; });
  var LOG = path.join(__dirname, 'evolve_log_v6.txt');
  function log(s) { var t = new Date(Date.now() + 8 * 3600e3).toISOString().slice(5, 16).replace('T', ' '); fs.appendFileSync(LOG, t + ' ' + s + '\n'); console.log(t + ' ' + s); }
  var rnd = (function (s) { return function () { s = (s * 1103515245 + 12345) >>> 0; return s / 4294967296; }; })(SEED);
  function mutate(g, rate) {
    var o = Object.assign({}, g);
    KEYS.forEach(function (k) { if (rnd() < rate) { var v = o[k] * (1 + (rnd() * 2 - 1) * 0.35); o[k] = Number.isInteger(AI.CHAMP[k]) ? Math.max(1, Math.round(v)) : +v.toFixed(2); } });
    return o;
  }
  function cross(a, b) { var o = {}; Object.keys(a).forEach(function (k) { o[k] = rnd() < 0.5 ? a[k] : b[k]; }); return o; }

  var cores = Math.max(1, os.cpus().length - 1), workers = [], queue = [], pending = {}, jid = 0;
  for (var c = 0; c < cores; c++) { var w = new WT.Worker(__filename); w.busy = false; w.on('message', onMsg.bind(null, w)); workers.push(w); }
  function onMsg(w, r) { w.busy = false; var p = pending[r.id]; p.wins += r.wins; p.prog += r.prog; p.n += r.n; if (--p.left === 0) p.done(p); pump(); }
  function pump() { workers.forEach(function (w) { if (!w.busy && queue.length) { w.busy = true; w.postMessage(queue.shift()); } }); }
  function evalGenome(genome, seed0, ng) {
    return new Promise(function (res) {
      var id = jid++, chunk = 8, left = Math.ceil(ng / chunk);
      pending[id] = { wins: 0, prog: 0, n: 0, left: left, done: function (p) { res({ win: 100 * p.wins / p.n, prog: p.prog / p.n }); } };
      for (var f = 0; f < ng; f += chunk) queue.push({ id: id, from: f, to: Math.min(ng, f + chunk), seed0: seed0, genome: genome });
      pump();
    });
  }

  (async function () {
    log('=== 開始 世代' + GENS + ' 族群' + POP + ' 每體' + NG + '局 核心' + cores);
    var pop = AI.PERSONAS.slice(1).map(function (g) { return Object.assign({}, g); });
    while (pop.length < POP) pop.push(mutate(AI.PERSONAS[1 + (pop.length % 3)], 0.5));
    var best = null;
    for (var gen = 1; gen <= GENS; gen++) {
      var s0 = SEED + gen * 10000;
      var res = await Promise.all(pop.map(function (g) { return evalGenome(g, s0, NG); }));
      var ranked = pop.map(function (g, i) { return { g: g, win: res[i].win, prog: res[i].prog }; }).sort(function (a, b) { return b.win - a.win || b.prog - a.prog; });
      log('第' + gen + '代 最佳 ' + ranked[0].win.toFixed(1) + '%／平均 ' + (ranked.reduce(function (s, x) { return s + x.win; }, 0) / ranked.length).toFixed(1) + '%');
      /* 前 3 名用新種子再驗 2 倍局數，取驗收勝率最高者 */
      var top = ranked.slice(0, 3), ver = await Promise.all(top.map(function (x) { return evalGenome(x.g, SEED + 900000 + gen * 10000, NG * 2); }));
      top.forEach(function (x, i) { x.ver = ver[i].win; x.verProg = ver[i].prog; });
      top.sort(function (a, b) { return b.ver - a.ver; });
      log('  驗收 ' + top.map(function (x) { return x.ver.toFixed(1) + '%'; }).join(' / '));
      if (!best || top[0].ver > best.ver) { best = top[0]; fs.writeFileSync(path.join(__dirname, 'best_genome_v6.json'), JSON.stringify({ gen: gen, verWin: +best.ver.toFixed(1), verProg: +best.verProg.toFixed(1), genome: best.g, top3: top.map(function (x) { return { ver: +x.ver.toFixed(1), genome: x.g }; }) }, null, 2)); log('  ★ 新最佳 ' + best.ver.toFixed(1) + '%'); }
      var elite = ranked.slice(0, Math.max(2, POP >> 2)).map(function (x) { return x.g; });
      var next = elite.slice();
      while (next.length < POP) { var a = elite[Math.floor(rnd() * elite.length)], b = elite[Math.floor(rnd() * elite.length)]; next.push(mutate(cross(a, b), 0.3)); }
      pop = next;
    }
    log('=== 結束 最佳驗收 ' + best.ver.toFixed(1) + '%');
    workers.forEach(function (w) { w.terminate(); });
  })();
}
