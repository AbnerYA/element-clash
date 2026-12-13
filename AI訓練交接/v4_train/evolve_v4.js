/* =========================================================
   元素爭霸 V4 交叉分數版 多核心 AI 族群聯賽演化腳本
   用法：node evolve_v4.js [代數=20] [族群大小=16] [每代局數=192]
   輸出：每代進化進度、基因漂移分析、200局獨立驗收 vs 舊版 V4 AI、best_genome_v4.json
   ========================================================= */
var WT = require('worker_threads'), os = require('os'), fs = require('fs'), path = require('path');

var GENES = {
  CARD:          [0.5, 2.4, 1.2, false],
  SET_BONUS:     [0.5, 4.5, 2.2, false],
  ARMY_W:        [0.5, 2.4, 1.0, false],
  PUSH:          [1.5, 8.0, 4.0, false],
  INNER_BONUS:   [0.0, 12.0, 5.0, false],
  TECH_W:        [0.4, 2.6, 1.2, false],
  MARKER_W:      [0.3, 1.9, 1.0, false],
  EXTRA_TAC_W:   [0.0, 1.3, 0.5, false],
  POT_MIN:       [2,   7,   4,   true],
  POT_W:         [0.3, 2.2, 0.8, false],
  PAY_HI:        [0.0, 2.8, 1.5, false],
  PAY4_PEN:      [0.0, 3.5, 1.0, false],
  BID_RISK:      [0.1, 1.5, 0.5, false],
  GANG_W:        [1.0, 3.8, 2.0, false],
  LEAD_GAP:      [8,   25,  15,  true],
  TP_VAL:        [0.8, 4.0, 2.0, false],
  TP_SPEND_W:    [0.0, 3.0, 0.8, false],
  OUTBID_COMP_W: [0.1, 1.5, 0.65, false],
  TAC_UP_W:      [0.3, 2.6, 1.5, false],
  /* V4 專屬基因 */
  GOAL_W:        [0.7, 1.6, 1.05, false],
  CASH_W:        [0.0, 1.2, 0.35, false],
  RELIC_W:       [0.6, 2.0, 1.15, false],
  ERA_W:         [0.0, 1.4, 0.35, false]
};
var GKEYS = Object.keys(GENES);

if (!WT.isMainThread) {
  var R = require('./rules.js');
  var AI = require('./ai_v4.js');
  var OLD = require('./ai_v4_old.js');
  var task = WT.workerData;

  if (task.mode === 'val') {
    var win = 0, dep = 0, depO = 0, cpMe = 0, cpO = 0, scMe = 0, scO = 0, relMe = 0, relO = 0, rd = 0;
    for (var g = task.start; g < task.start + task.count; g++) {
      var seat = g % 4, G = R.newGame(task.seed0 + g, {});
      var ag = [0, 1, 2, 3].map(function (i) {
        return i === seat
          ? AI.make(Object.assign({ seed: g * 4 + i + 1 }, task.genome))
          : OLD.make({ seed: g * 4 + i + 1 });
      });
      R.runSync(G, ag, function (y) {
        if (y.ev === 'deploy') { if (y.p === seat) dep++; else depO++; }
        if (y.ev === 'relic') { if (y.p === seat) relMe++; else relO++; }
      });
      if (G.winner === seat) win++;
      cpMe += R.crossProg(G.players[seat], G);
      scMe += R.total(G.players[seat], G);
      for (var j = 0; j < 4; j++) if (j !== seat) {
        cpO += R.crossProg(G.players[j], G);
        scO += R.total(G.players[j], G);
      }
      rd += G.round;
    }
    WT.parentPort.postMessage({ win: win, dep: dep, depO: depO, cpMe: cpMe, cpO: cpO, scMe: scMe, scO: scO, relMe: relMe, relO: relO, rd: rd, n: task.count });
    process.exit(0);
  }

  var stats = {};
  task.matches.forEach(function (m) {
    var G = R.newGame(m.seed, {});
    var ag = m.seats.map(function (s, idx) {
      if (s.type === 'old') return OLD.make({ seed: m.seed * 4 + idx + 1 });
      return AI.make(Object.assign({ seed: m.seed * 4 + idx + 1 }, s.genome));
    });
    var dep = [0, 0, 0, 0], rel = [0, 0, 0, 0];
    R.runSync(G, ag, function (y) {
      if (y.ev === 'deploy') dep[y.p]++;
      if (y.ev === 'relic') rel[y.p]++;
    });
    m.seats.forEach(function (s, idx) {
      if (s.type !== 'pop') return;
      var st = stats[s.id] || (stats[s.id] = { g: 0, w: 0, cp: 0, dep: 0, rel: 0 });
      st.g++; if (G.winner === idx) st.w++;
      st.cp += R.crossProg(G.players[idx], G);
      st.dep += dep[idx];
      st.rel += rel[idx];
    });
  });
  WT.parentPort.postMessage(stats);
  process.exit(0);
}

var MAX_GEN = +process.argv[2] || 20;
var POP_SIZE = +process.argv[3] || 16;
var GAMES_GEN = +process.argv[4] || 192;
var THREADS = Math.min(Math.max(1, os.cpus().length - 2), 14);

var seedRng = (function (s) {
  var a = s >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    var t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
})(20261205);

function clamp(k, v) {
  var b = GENES[k];
  v = Math.max(b[0], Math.min(b[1], v));
  return b[3] ? Math.round(v) : Math.round(v * 100) / 100;
}
function baseGenome() {
  var g = {}; GKEYS.forEach(function (k) { g[k] = GENES[k][2]; }); return g;
}
function mutate(src, scale) {
  var g = {};
  GKEYS.forEach(function (k) {
    var span = GENES[k][1] - GENES[k][0];
    var delta = (seedRng() + seedRng() - 1) * span * scale;
    g[k] = clamp(k, src[k] + (seedRng() < 0.65 ? delta : 0));
  });
  return g;
}
function crossover(a, b) {
  var g = {};
  GKEYS.forEach(function (k) {
    var v = seedRng() < 0.5 ? a[k] : b[k];
    if (seedRng() < 0.35) v = (a[k] + b[k]) / 2;
    g[k] = clamp(k, v);
  });
  return g;
}
function dist(a, b) {
  var s = 0;
  GKEYS.forEach(function (k) { var d = (a[k] - b[k]) / (GENES[k][1] - GENES[k][0]); s += d * d; });
  return Math.sqrt(s / GKEYS.length);
}
function topDiversity(agg, k) {
  var m = Math.min(k || 6, agg.length), sum = 0, cnt = 0;
  for (var a = 0; a < m; a++) {
    for (var b = a + 1; b < m; b++) {
      sum += dist(agg[a].genome, agg[b].genome);
      cnt++;
    }
  }
  return cnt ? sum / cnt : 0;
}
function randomGenome() {
  var g = {};
  GKEYS.forEach(function (k) {
    var b = GENES[k];
    g[k] = clamp(k, b[0] + seedRng() * (b[1] - b[0]));
  });
  return g;
}
function makeVariant(overrides) {
  var g = baseGenome();
  Object.keys(overrides).forEach(function (k) {
    if (GENES[k]) g[k] = clamp(k, overrides[k]);
  });
  return g;
}

function initPopulation(popSize) {
  var list = [
    baseGenome(),
    makeVariant({ CARD: 2.2, SET_BONUS: 3.29, ARMY_W: 0.63, PUSH: 3.63, INNER_BONUS: 6.8, TECH_W: 1.78, MARKER_W: 1.32, EXTRA_TAC_W: 0.77, POT_MIN: 5, POT_W: 0.66, PAY_HI: 2.5, PAY4_PEN: 1.43, BID_RISK: 0.72, GANG_W: 1.41, LEAD_GAP: 15, TP_VAL: 1.56, TP_SPEND_W: 0.4, OUTBID_COMP_W: 0.67, TAC_UP_W: 2.14, GOAL_W: 1.1, CASH_W: 0.35, RELIC_W: 1.2, ERA_W: 0.4 }), // V3 冠軍起點 + V4 基因
    makeVariant({ RELIC_W: 1.75, GOAL_W: 1.35, CASH_W: 0.75, MARKER_W: 1.4, TP_SPEND_W: 1.6, CARD: 2.0, PAY_HI: 2.2 }), // 聖物降需求流
    makeVariant({ ARMY_W: 1.6, PUSH: 6.2, INNER_BONUS: 9.0, GOAL_W: 1.3, PAY4_PEN: 2.2 }),        // 強推破塔流
    makeVariant({ TECH_W: 2.1, MARKER_W: 1.6, ERA_W: 1.0, CARD: 2.0, SET_BONUS: 2.8 })            // 時代研發流
  ];
  while (list.length < popSize) {
    if (seedRng() < 0.70) list.push(randomGenome());
    else list.push(mutate(baseGenome(), 0.65));
  }
  return list.slice(0, popSize);
}

function buildNextGen(agg, gen, maxGen, popSize) {
  var next = [agg[0].genome, agg[1].genome];
  var cutoff = Math.max(4, Math.floor(agg.length * 0.6));
  for (var i = 2; i < cutoff && next.length < 4; i++) {
    var cand = agg[i].genome;
    var farEnough = next.every(function (kept) { return dist(kept, cand) > 0.22; });
    if (farEnough) next.push(cand);
  }
  var wildCount = gen < Math.floor(maxGen * 0.7) ? 3 : 2;
  var breedTarget = Math.max(next.length, popSize - wildCount - 2);
  var parentPool = Math.min(agg.length, Math.max(5, Math.floor(agg.length * 0.5)));
  var scale = Math.max(0.12, 0.38 * (1 - gen / (maxGen + 4)));
  while (next.length < breedTarget) {
    var p1 = agg[Math.floor(seedRng() * parentPool)].genome;
    var p2 = agg[Math.floor(seedRng() * parentPool)].genome;
    next.push(mutate(crossover(p1, p2), scale));
  }
  while (next.length < popSize - wildCount) {
    var anchor = seedRng() < 0.5 ? agg[0].genome : next[Math.min(2, next.length - 1)];
    next.push(mutate(anchor, 0.50));
  }
  while (next.length < popSize) next.push(randomGenome());
  return next;
}

function runWorkers(tasks, cb) {
  var done = 0, res = [];
  tasks.forEach(function (t) {
    var wk = new WT.Worker(__filename, { workerData: t });
    wk.on('message', function (msg) { res.push(msg); if (++done === tasks.length) cb(res); });
    wk.on('error', function (err) { console.error(err); process.exit(1); });
  });
}

var pop = initPopulation(POP_SIZE);
var hof = [];
var tAll = Date.now();

console.log('====================================================');
console.log('元素爭霸 V4 交叉分數版多核心族群聯賽演化（' + MAX_GEN + ' 代 × 族群 ' + POP_SIZE + ' × 每代 ' + GAMES_GEN + ' 局，' + THREADS + ' 核心）');
console.log('====================================================');

function runGen(gen) {
  var t0 = Date.now(), matches = [], seedBase = 80000 + gen * 1000;
  for (var m = 0; m < GAMES_GEN; m++) {
    var seats = [];
    var primary = m % POP_SIZE;
    seats.push({ type: 'pop', id: primary, genome: pop[primary] });
    for (var s = 1; s < 4; s++) {
      var r = seedRng();
      if (r < 0.22) seats.push({ type: 'old' });
      else if (hof.length && r < 0.42) seats.push({ type: 'hof', genome: hof[Math.floor(seedRng() * hof.length)] });
      else { var pid = Math.floor(seedRng() * POP_SIZE); seats.push({ type: 'pop', id: pid, genome: pop[pid] }); }
    }
    for (var k = 3; k > 0; k--) { var j = Math.floor(seedRng() * (k + 1)), tmp = seats[k]; seats[k] = seats[j]; seats[j] = tmp; }
    matches.push({ seed: seedBase + m, seats: seats });
  }
  var tasks = [];
  for (var w = 0; w < THREADS; w++) {
    var a = Math.floor(w * matches.length / THREADS), b = Math.floor((w + 1) * matches.length / THREADS);
    if (b > a) tasks.push({ mode: 'league', matches: matches.slice(a, b) });
  }
  runWorkers(tasks, function (chunks) {
    var agg = [];
    for (var i = 0; i < POP_SIZE; i++) agg.push({ id: i, g: 0, w: 0, cp: 0, dep: 0, rel: 0, genome: pop[i] });
    chunks.forEach(function (st) {
      for (var id in st) {
        agg[id].g += st[id].g; agg[id].w += st[id].w;
        agg[id].cp += st[id].cp; agg[id].dep += st[id].dep; agg[id].rel += st[id].rel;
      }
    });
    agg.forEach(function (x) {
      x.wr = x.g ? x.w / x.g : 0;
      x.avgCP = x.g ? x.cp / x.g : 0;
      x.avgDep = x.g ? x.dep / x.g : 0;
      x.avgRel = x.g ? x.rel / x.g : 0;
      x.fit = x.wr * 100 + x.avgCP * 0.15;
    });
    agg.sort(function (a, b) { return b.fit - a.fit; });
    var top = agg[0], sec = ((Date.now() - t0) / 1000).toFixed(1), div6 = topDiversity(agg, 6).toFixed(3);
    console.log('第 ' + String(gen).padStart(2) + ' 代 (' + sec + 's) | 冠軍勝率 ' + (top.wr * 100).toFixed(1) + '% | 均進度 ' + top.avgCP.toFixed(1) + ' | 出兵 ' + top.avgDep.toFixed(1) + ' | 聖物 ' + top.avgRel.toFixed(2) + ' | 族群均勝 ' + (agg.reduce(function (a, b) { return a + b.wr; }, 0) / POP_SIZE * 100).toFixed(1) + '% | 多樣性 ' + div6);

    hof.push(Object.assign({}, top.genome));
    if (hof.length > 6) hof.shift();

    var picks = [agg[0]];
    for (var pi = 1; pi < agg.length && picks.length < 3; pi++) {
      if (picks.every(function (p) { return dist(p.genome, agg[pi].genome) > 0.16; })) picks.push(agg[pi]);
    }
    fs.writeFileSync(path.join(__dirname, 'best_genome_v4.json'), JSON.stringify({
      gen: gen,
      winRate: +(top.wr * 100).toFixed(1),
      avgCrossProg: +top.avgCP.toFixed(1),
      genome: top.genome,
      personas: picks.map(function (p) { return { winRate: +(p.wr * 100).toFixed(1), genome: p.genome }; })
    }, null, 2));

    if (gen >= MAX_GEN) return finish(agg, picks);
    pop = buildNextGen(agg, gen, MAX_GEN, POP_SIZE);
    runGen(gen + 1);
  });
}

function finish(agg, picks) {
  var best = agg[0].genome, base = baseGenome();
  console.log('\n====================================================');
  console.log('演化完成（總耗時 ' + ((Date.now() - tAll) / 1000).toFixed(1) + ' 秒），開始 200 局獨立驗收 vs 3 舊版 V4 AI...');
  console.log('====================================================');

  var N = 200, tasks = [];
  for (var w = 0; w < THREADS; w++) {
    var a = Math.floor(w * N / THREADS), b = Math.floor((w + 1) * N / THREADS);
    if (b > a) tasks.push({ mode: 'val', start: a, count: b - a, seed0: 90000, genome: best });
  }
  runWorkers(tasks, function (chunks) {
    var win = 0, dep = 0, depO = 0, cpMe = 0, cpO = 0, scMe = 0, scO = 0, relMe = 0, relO = 0, rd = 0, n = 0;
    chunks.forEach(function (c) {
      win += c.win; dep += c.dep; depO += c.depO;
      cpMe += c.cpMe; cpO += c.cpO; scMe += c.scMe; scO += c.scO;
      relMe += c.relMe; relO += c.relO; rd += c.rd; n += c.n;
    });
    console.log('【獨立驗收 200 局 (seed 90000)】');
    console.log('EVOLVED_V4 vs 3 OLD_V4 勝率 ' + (win / n * 100).toFixed(1) + '%（基準 25%）| 交叉進度 ' + (cpMe / n).toFixed(1) + ' vs ' + (cpO / n / 3).toFixed(1) + ' | 現有分 ' + (scMe / n).toFixed(1) + ' vs ' + (scO / n / 3).toFixed(1) + ' | 出兵 ' + (dep / n).toFixed(1) + ' vs ' + (depO / n / 3).toFixed(1) + ' | 聖物 ' + (relMe / n).toFixed(2) + ' vs ' + (relO / n / 3).toFixed(2) + ' | 均回合 ' + (rd / n).toFixed(1));

    console.log('\n【基因漂移回饋（初始值 → 演化最優值）】');
    GKEYS.forEach(function (k) {
      var diff = best[k] - base[k];
      var arrow = diff > 0.05 ? '▲' : diff < -0.05 ? '▼' : '＝';
      console.log(k.padEnd(14) + ' ' + String(base[k]).padStart(5) + ' → ' + String(best[k]).padStart(5) + '  ' + arrow);
    });

    console.log('\n【最佳基因 JSON（已存入 best_genome_v4.json）】');
    console.log(JSON.stringify(best));
    if (picks.length > 1) {
      console.log('\n【多樣性強基因候選（3 種不同性格 AI）】');
      picks.forEach(function (p, idx) {
        console.log('#' + (idx + 1) + ' (聯賽勝率 ' + (p.wr * 100).toFixed(1) + '%): ' + JSON.stringify(p.genome));
      });
    }
  });
}

runGen(1);
