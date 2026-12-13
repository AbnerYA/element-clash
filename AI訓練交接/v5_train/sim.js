/* 多核心對戰模擬
   用法：node sim.js <局數> <起始種子> [hero]
     不給 hero：4 席都是遊戲內 AI（座位 i 用 PERSONAS[i]，跟網頁一樣）
     hero=greedy｜random｜JSON 參數｜檔名.js（module.exports=function(AI,R,Bots,seed)->agent）
       hero 每局輪流坐 0~3 席，其他 3 席用遊戲內 AI
   輸出：勝率、平均分、勝者與其他人分差、平均回合數、每局耗時 */
var WT = require('worker_threads'), os = require('os'), path = require('path');

function makeHero(spec, AI, R, Bots, seed) {
  if (!spec) return null;
  if (spec === 'greedy') return Bots.greedyBot;
  if (spec === 'random') return Bots.randomBot;
  if (/\.js$/.test(spec)) return require(path.resolve(__dirname, spec))(AI, R, Bots, seed);
  if (/^p[0-3]$/.test(spec)) return AI.make(Object.assign({ seed: seed }, AI.PERSONAS[+spec[1]]));
  if (spec === 'champ') return AI.make(Object.assign({ seed: seed }, AI.CHAMP));
  if (/\.json$/.test(spec)) { var j = JSON.parse(require('fs').readFileSync(path.resolve(__dirname, spec), 'utf8')); return AI.make(Object.assign({ seed: seed }, j.genome || j)); }
  return AI.make(Object.assign({ seed: seed }, JSON.parse(spec)));
}

if (!WT.isMainThread) {
  var R = require('./rules.js'), Bots = require('./bots.js'), AI = require('./ai.js');
  var d = WT.workerData, out = [];
  for (var g = d.start; g < d.start + d.count; g++) {
    var seed = d.seed0 + g, heroSeat = d.hero ? g % 4 : -1;
    var G = R.newGame(seed, {});
    var ag = [0, 1, 2, 3].map(function (i) {
      if (i === heroSeat) return makeHero(d.hero, AI, R, Bots, seed * 4 + i);
      return AI.make(Object.assign({ seed: seed * 4 + i }, (AI.PERSONAS && AI.PERSONAS[i]) || {}));
    });
    var t0 = Date.now(), err = null;
    try { R.runSync(G, ag); } catch (e) { err = String(e && e.message || e); }
    out.push({
      seed: seed, heroSeat: heroSeat, err: err, ms: Date.now() - t0, round: G.round, timeout: !!G.timeout, winner: G.winner,
      prog: G.players.map(function (p) { return R.crossProg(p, G); }),
      total: G.players.map(function (p) { return R.total(p, G); }),
      score: G.players.map(function (p) { return p.score; })
    });
  }
  WT.parentPort.postMessage(out);
} else {
  var N = +process.argv[2] || 40, S = +process.argv[3] || 90000, hero = process.argv[4] || null;
  var cores = Math.max(1, Math.min(os.cpus().length - 1, N)), per = Math.ceil(N / cores), done = 0, all = [];
  var T0 = Date.now();
  for (var c = 0; c < cores; c++) {
    var st = c * per, cnt = Math.min(per, N - st); if (cnt <= 0) { done++; continue; }
    var w = new WT.Worker(__filename, { workerData: { start: st, count: cnt, seed0: S, hero: hero } });
    w.on('message', function (r) { all = all.concat(r); });
    w.on('error', function (e) { console.error(e); });
    w.on('exit', function () { if (++done === cores) report(); });
  }
  function avg(a) { return a.length ? a.reduce(function (x, y) { return x + y; }, 0) / a.length : 0; }
  function report() {
    var ok = all.filter(function (r) { return !r.err; }), errs = all.filter(function (r) { return r.err; });
    var res = { games: all.length, errors: errs.length, errSample: errs.slice(0, 3).map(function (r) { return r.seed + ':' + r.err; }),
      avgRound: +avg(ok.map(function (r) { return r.round; })).toFixed(1), timeoutPct: +(100 * avg(ok.map(function (r) { return r.timeout ? 1 : 0; }))).toFixed(1),
      msPerGame: Math.round(avg(ok.map(function (r) { return r.ms; }))), wallSec: Math.round((Date.now() - T0) / 1000) };
    var winP = ok.map(function (r) { return r.prog[r.winner]; });
    var restP = ok.map(function (r) { return avg(r.prog.filter(function (_, i) { return i !== r.winner; })); });
    res.winnerProg = +avg(winP).toFixed(1); res.othersProg = +avg(restP).toFixed(1);
    if (hero) {
      var hw = ok.filter(function (r) { return r.winner === r.heroSeat; }).length;
      res.hero = hero; res.heroWinPct = +(100 * hw / ok.length).toFixed(1);
      res.heroProg = +avg(ok.map(function (r) { return r.prog[r.heroSeat]; })).toFixed(1);
      res.aiProg = +avg(ok.map(function (r) { return avg(r.prog.filter(function (_, i) { return i !== r.heroSeat; })); })).toFixed(1);
      res.aiBestProg = +avg(ok.map(function (r) { return Math.max.apply(null, r.prog.filter(function (_, i) { return i !== r.heroSeat; })); })).toFixed(1);
    } else {
      res.seatWinPct = [0, 1, 2, 3].map(function (i) { return +(100 * ok.filter(function (r) { return r.winner === i; }).length / ok.length).toFixed(1); });
    }
    console.log(JSON.stringify(res));
  }
}
