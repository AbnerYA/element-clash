/* =========================================================
   元素爭霸（V2）規則 A/B 對照腳本（多核心）
   用法：node test_rules_ab.js [局數=200] [起始種子=70000]
   - 不修改 rules.js / ai.js / index-v2.html；規則 B 只在這支腳本內實作。
   - 讀取同資料夾 best_genome.json（存在才用），4 個座位都用同一組基因的 AI。
   - A、B 兩組使用「完全相同的種子」（牌序、先後手、AI 隨機種子都一樣），差異只來自規則。

   [A] 現行規則基準（newGame(seed, {})）

   [B] 新實驗規則
     (1) 塔血量 外 8/8、內 15/10、主堡 20/15
         ‧ rules.js 在 FRONT:true（戰線拔河，現行）下，血量欄位是 CONFIG.FRONT_HP：
           FRONT_HP[段] = [防守方血量, 進攻方血量]，段 0＝外塔、1＝內塔、2＝主堡。
           現行 [[10,10],[20,15],[25,20]]  →  B：[[8,8],[15,10],[20,15]]
           （外塔雙方都用 [0][0]＝8；[0][1] 程式沒讀，但仍設 8 保持一致）
         ‧ CONFIG.TOWER（outer/mid/inner 的 hp）只在 FRONT:false 的舊塔模式使用，
           現行規則不讀，所以 B 不改它。
         ‧ 以 newGame 的 cfg 覆寫即可（不需 patch）。
     (2) 水 5★【洪流】印牌量 2 → 1
         ‧ 洪流＝回合結束 drawPick(G,p,C.FLOOD_END_PICK) 從貿易軌拿牌，
           B：FLOOD_END_PICK:1（同樣用 cfg 覆寫，不需 patch）。
     (3) 武力分開打：最效益打爆當前層即停
         ‧ 現行 scoringPass：同一條線所有軍隊的武力片先「加總」，減一次防禦，
           打一次塔；整條線的武力片全部 a.n-- 消耗，超出的傷害白白浪費。
         ‧ rules.js 沒有對應 CONFIG 開關，必須改 scoringPass（內部函式，無法從外面替換）。
           做法：在 worker 內讀 rules.js 原始碼文字 → 只把 scoringPass 的「每條線結算」那段
           換成分開打版本 → 以 require.cache 載入這份記憶體內的修改版（檔案本身不動），
           ai.js / bots.js 的 require('./rules.js') 也會拿到同一份。僅在 B 組的 worker 啟用。
         ‧ 出手選擇（最效益）：該線現有軍隊裡，找一個子集，使其「總武力減一次該線總防禦」
           後的傷害 ≥ 當前層剩餘血量，且總武力最小；同武力再比支數最少；再相同則留下較強
           的軍隊不用（例如 2+7 與 4+5 都能打出 9，選 4+5，留下 7）。選中的軍隊才出手、
           消耗武力片；沒選中的不出手、武力片保留。若全部加起來都打不爆該層，則全數出手
           （與舊規則同一條線全打、全耗片）。打爆後即停，不把溢出帶進下一層（與原
           frontHit(..., chain=false) 相同）；打爆那一擊本身超出的傷害沿用原規則
           （外/內塔溢出作廢；主堡溢出扣對手分）。子集內部由弱到強出手，讓防禦先被弱的
           吸收，不影響總傷害。
         ‧ 未改動：火隕/突襲等非軍隊傷害；主堡守軍(keep)得分；地 4★ 非預設模式 stone/stone2
           （預設 EARTH4_MODE='low' 的「地脈」仍照原規則，以該線總實傷判斷）。
   ========================================================= */
var WT = require('worker_threads'), os = require('os'), path = require('path');

/* 最效益子集：傷害 = max(0, 子集總武力 − 該線總防禦一次) ≥ need（當前層血量）。
   先比總武力最小，再比支數最少，再比留下較強的不用（軍隊先按武力由強到弱排，選較小的 bitmask）。
   打不爆或 need 無效時回傳全部。回傳的出手順序改為由弱到強。 */
function pickLeastForceToBreak(arms, pwOf, def, need) {
  var n = arms.length, i, allF = 0;
  if (!n) return [];
  if (!(need > 0)) return arms.slice();
  var ranked = arms.slice().sort(function (a, b) { return (pwOf(b) - pwOf(a)) || (a.id - b.id); });
  for (i = 0; i < n; i++) allF += pwOf(ranked[i]);
  if (Math.max(0, allF - def) < need) return arms.slice();
  if (n > 16) return arms.slice();
  var bestF = 1e9, bestC = 99, bestM = 0, found = false;
  for (var mask = 1; mask < (1 << n); mask++) {
    var f = 0, c = 0;
    for (var b = 0; b < n; b++) if (mask >> b & 1) { f += pwOf(ranked[b]); c++; }
    if (Math.max(0, f - def) < need) continue;
    if (!found || f < bestF || (f === bestF && (c < bestC || (c === bestC && mask < bestM)))) {
      found = true; bestF = f; bestC = c; bestM = mask;
    }
  }
  var pick = [];
  if (found) { for (i = 0; i < n; i++) if (bestM >> i & 1) pick.push(ranked[i]); }
  else pick = arms.slice();
  pick.sort(function (a, b) { return (pwOf(a) - pwOf(b)) || (a.id - b.id); });
  return pick;
}

var CFG_A = {};
var CFG_B = { FRONT_HP: [[8, 8], [15, 10], [20, 15]], FLOOD_END_PICK: 1 };

/* ---------- B 規則：只替換 scoringPass 的每條線結算 ---------- */
function loadPatchedRules() {
  var fs = require('fs'), Module = require('module');
  var fn = require.resolve('../engine/rules.js');
  var src = fs.readFileSync(fn, 'utf8');
  var fi = src.indexOf('function* scoringPass(');
  var s0 = src.indexOf('var lane=lanes[li], foe=opp(lane,i), sum=0, used=[];', fi);
  var kp = src.indexOf("if(onlyLane===undefined||onlyLane==='keep')", s0);
  if (fi < 0 || s0 < 0 || kp < 0) throw new Error('test_rules_ab: 找不到 scoringPass 結算段落，rules.js 版本可能不同，B 組無法啟用');
  var s1 = src.lastIndexOf('}', kp);   /* for 迴圈的結尾大括號 */
  /* 把 pickLeastForceToBreak 一併注入 rules 作用域，供下面的結算段落呼叫 */
  src = src.slice(0, fi) + pickLeastForceToBreak.toString() + '\n' + src.slice(fi);
  s0 = src.indexOf('var lane=lanes[li], foe=opp(lane,i), sum=0, used=[];', src.indexOf('function* scoringPass('));
  kp = src.indexOf("if(onlyLane===undefined||onlyLane==='keep')", s0);
  s1 = src.lastIndexOf('}', kp);
  var body = [
    "var lane=lanes[li], foe=opp(lane,i), sum=0, used=[], dealtAll=0;",
    "var arms=lane.sides[i].armies.filter(function(a){return a.n>0&&(!onlyArmy||a.id===onlyArmy)});",
    "if(!arms.length)continue;",
    "var pw0=function(a){return powerOf(G,p,a,cupArmy)};",
    "var defTot=defenseOf(G,lane,foe); if(has(p,'wind',2))defTot=Math.max(0,defTot-G.C.WIND2_IGNORE);",
    "var wasLive=G.C.FRONT?lane.front.dead<0:towerAlive(G.players[foe].towers[i]);",
    "var need=-1;",
    "if(G.C.FRONT){need=lane.front.dead>=0?-1:lane.front.hp[foe];if(need===0)need=1;}",
    "else{var tw=G.players[foe].towers[i];for(var tk in G.C.TOWER){if(tw[tk]>0){need=tw[tk];break;}}}",
    "var pick=pickLeastForceToBreak(arms,pw0,defTot,need);",
    "var defRem=defTot;",
    "for(var xi=0;xi<pick.length;xi++){",
    "  var xa=pick[xi],pw=pw0(xa);xa.n--;used.push(xa.id);sum+=pw;",
    "  var ab=Math.min(defRem,pw);defRem-=ab;var dmg=pw-ab;",
    "  G.stats.strikes++;",
    "  yield {ev:'strike',p:i,lane:lane.key,def:foe,power:pw,shield:ab,dmg:dmg,armies:[xa.id],split:true};",
    "  var posB=lane.front.pos,deadB=lane.front.dead;",
    "  var dealt=yield* hitTowers(G,p,foe,lane,dmg,'army'); if(G.over)return;",
    "  dealtAll+=dealt;",
    "  if(G.C.FRONT&&(lane.front.pos!==posB||lane.front.dead!==deadB))break;   /* 該層打爆即停，不帶進下一層 */",
    "}",
    "var fq=G.players[foe];",
    "if(has(fq,'earth',4)&&G.C.EARTH4_MODE==='quake'&&dealtAll>0&&!fq.flags.earth4Used){var vic=null;lane.sides[i].armies.forEach(function(a){if(!vic&&a.n>0)vic=a});if(vic){fq.flags.earth4Used=true;vic.n--;yield {ev:'skill',p:foe,sk:'震地'}}}",
    "if(has(fq,'earth',4)&&!fq.flags.earth4Used&&((G.C.EARTH4_MODE==='draw'&&dealtAll>=G.C.EARTH4_MIN_DMG)||(G.C.EARTH4_MODE==='low'&&wasLive&&dealtAll<=G.C.EARTH4_MAX_DMG))){",
    "  fq.flags.earth4Used=true;yield* drawPick(G,fq,1,'earth4Pick');yield {ev:'skill',p:foe,sk:'地脈'};yield* capHand(G,fq)}",
    ""
  ].join('\n');
  var patched = src.slice(0, s0) + body + src.slice(s1);
  var m = new Module(fn, null);
  m.filename = fn; m.paths = Module._nodeModulePaths(path.dirname(fn));
  m._compile(patched, fn);
  m.loaded = true;
  require.cache[fn] = m;   /* 之後 ai.js / bots.js 的 require('./rules.js') 會拿到這份 */
  return m.exports;
}

/* ---------- Worker：跑一批局數（指定規則組） ---------- */
if (!WT.isMainThread) {
  var cfg = WT.workerData, R, AI;
  if (cfg.mode === 'B') R = loadPatchedRules(); else R = require('../engine/rules.js');
  AI = require('../engine/ai.js');
  var gcfg = cfg.mode === 'B' ? CFG_B : CFG_A, out = [];
  for (var g = cfg.start; g < cfg.start + cfg.count; g++) {
    var G = R.newGame(cfg.seed0 + g, JSON.parse(JSON.stringify(gcfg)));
    var ag = [0, 1, 2, 3].map(function (i) { return AI.make(Object.assign({ seed: g * 4 + i + 1 }, cfg.genome)); });
    var dep = [0, 0, 0, 0], reach = { 3: [{}, {}, {}, {}], 5: [{}, {}, {}, {}] };
    var fpush = 0, fdead = 0, strikes = 0, flood = 0;
    R.runSync(G, ag, function (y) {
      if (y.ev === 'deploy') dep[y.p]++;
      if (y.ev === 'research') {
        [3, 5].forEach(function (s) { if (y.to >= s && !reach[s][y.p][y.el]) reach[s][y.p][y.el] = G.round; });
      }
      if (y.ev === 'fpush') fpush++;
      if (y.ev === 'fdead') fdead++;
      if (y.ev === 'strike') strikes++;
      if (y.ev === 'skill' && y.sk === '洪流') flood++;
    });
    out.push({
      mode: cfg.mode, round: G.round, winner: G.winner, order: G.order,
      scores: G.players.map(function (p) { return R.total(p, G); }),
      audit: R.audit(G).length, dep: dep, reach: reach,
      tech: G.players.map(function (p) { return p.tech; }),
      fpush: fpush, fdead: fdead, strikes: strikes, flood: flood
    });
  }
  WT.parentPort.postMessage(out);
  process.exit(0);
}

/* ---------- 主執行緒 ---------- */
var fs = require('fs');
var N = +process.argv[2] || 200, seed0 = +process.argv[3] || 70000;
var bestGenome = {}, genomeInfo = '未找到 best_genome.json，使用 ai.js 預設參數';
try {
  var bgPath = __dirname + '/best_genome.json';
  if (fs.existsSync(bgPath)) {
    var bgj = JSON.parse(fs.readFileSync(bgPath, 'utf8'));
    bestGenome = bgj.genome || {};
    genomeInfo = '已載入 best_genome.json（第 ' + bgj.gen + ' 代，聯賽勝率 ' + bgj.winRate + '%）';
  }
} catch (e) { genomeInfo = 'best_genome.json 讀取失敗，使用 ai.js 預設參數：' + e.message; }

var CORES = Math.min(Math.max(1, os.cpus().length - 1), 8);
var chunk = Math.max(1, Math.ceil(N / (CORES * 3)));
var queue = [], res = { A: [], B: [] }, t0 = Date.now(), running = 0, total = 0;
['A', 'B'].forEach(function (mode) {
  for (var s = 0; s < N; s += chunk) queue.push({ mode: mode, start: s, count: Math.min(chunk, N - s), seed0: seed0, genome: bestGenome });
});
total = queue.length;
function pump() {
  while (running < CORES && queue.length) {
    (function (task) {
      running++;
      var wk = new WT.Worker(__filename, { workerData: task });
      wk.on('message', function (c) { res[task.mode] = res[task.mode].concat(c); });
      wk.on('error', function (err) { console.error(err); process.exit(1); });
      wk.on('exit', function () { running--; total--; if (!total) report(); else pump(); });
    })(queue.shift());
  }
}
pump();

function avg(a) { return a.length ? a.reduce(function (x, y) { return x + y; }, 0) / a.length : 0; }
function f1(x) { return x.toFixed(1); }
function pct(a, b) { return b ? (a / b * 100).toFixed(1) + '%' : '  -  '; }
function pad(s, n) { return String(s).padStart(n); }

function summarize(D) {
  var n = D.length, seatWin = [0, 0, 0, 0], noWin = 0, seatSc = [[], [], [], []], winSc = [], allSc = [], dep = [];
  D.forEach(function (g) {
    if (g.winner < 0) noWin++; else { seatWin[g.order.indexOf(g.winner)]++; winSc.push(g.scores[g.winner]); }
    g.order.forEach(function (pi, idx) { seatSc[idx].push(g.scores[pi]); });
    g.scores.forEach(function (s) { allSc.push(s); });
    g.dep.forEach(function (d) { dep.push(d); });
  });
  var ex = {};
  [3, 5].forEach(function (star) {
    ex[star] = {};
    ['wind', 'earth', 'water', 'fire'].forEach(function (el) {
      var o = { c: 0, w: 0, sc: [], early: { c: 0, w: 0, sc: [] }, late: { c: 0, w: 0, sc: [] }, rd: [] };
      D.forEach(function (g) {
        for (var p = 0; p < 4; p++) {
          var r = g.reach[star][p][el];
          if (!r) continue;
          var win = p === g.winner, sc = g.scores[p];
          o.c++; if (win) o.w++; o.sc.push(sc); o.rd.push(r);
          var b = r <= 6 ? o.early : o.late; b.c++; if (win) b.w++; b.sc.push(sc);
        }
      });
      ex[star][el] = o;
    });
  });
  return {
    n: n, seatWin: seatWin, noWin: noWin, seatSc: seatSc, winSc: avg(winSc), allSc: avg(allSc), dep: avg(dep),
    round: avg(D.map(function (g) { return g.round; })),
    rMin: Math.min.apply(null, D.map(function (g) { return g.round; })), rMax: Math.max.apply(null, D.map(function (g) { return g.round; })),
    audit: D.reduce(function (a, g) { return a + g.audit; }, 0),
    fpush: avg(D.map(function (g) { return g.fpush; })), fdead: avg(D.map(function (g) { return g.fdead; })),
    strikes: avg(D.map(function (g) { return g.strikes; })), flood: avg(D.map(function (g) { return g.flood; })), ex: ex
  };
}

function report() {
  var sec = ((Date.now() - t0) / 1000).toFixed(1);
  var A = summarize(res.A), B = summarize(res.B), n = A.n;
  var L = function (s) { console.log(s); };
  L('====================================================');
  L('元素爭霸 規則 A/B 對照報告（每組 ' + n + ' 局，相同種子 ' + seed0 + '～' + (seed0 + n - 1) + '，耗時 ' + sec + ' 秒，' + CORES + ' 核心）');
  L('====================================================');
  L('AI 參數：' + genomeInfo + '（4 個座位同一組基因）');
  L('[A] 現行規則基準');
  L('[B] 外塔 8/8、內塔 15/10、主堡 20/15（FRONT_HP=[[8,8],[15,10],[20,15]]）+ 洪流印牌 1 張（FLOOD_END_PICK=1）');
  L('    + 武力分開打：選「減一次防禦後剛好打爆當前層」的最小武力子集出手，其餘留片；打不爆則全出');
  L('※ 4 個座位都是同一個 AI，所以「勝率」以座位順位呈現，基準 25%；樣本小時 ±7% 內都算噪音。');

  L('\n【1. 整體比較】');
  L('項目                     |      A |      B');
  function row(name, a, b) { L(name.padEnd(22) + ' | ' + pad(a, 6) + ' | ' + pad(b, 6)); }
  row('稽核錯誤數', A.audit, B.audit);
  row('平均回合', f1(A.round), f1(B.round));
  row('回合 最短/最長', A.rMin + '/' + A.rMax, B.rMin + '/' + B.rMax);
  row('無人達標(逾時)局數', A.noWin, B.noWin);
  row('勝者均分', f1(A.winSc), f1(B.winSc));
  row('全體玩家均分', f1(A.allSc), f1(B.allSc));
  row('出兵次數(每人每局)', f1(A.dep), f1(B.dep));
  row('出兵次數(每局合計)', f1(A.dep * 4), f1(B.dep * 4));
  row('開火結算次數/局', f1(A.strikes), f1(B.strikes));
  row('前線推進次數/局', f1(A.fpush), f1(B.fpush));
  row('主堡崩潰次數/局', f1(A.fdead), f1(B.fdead));
  row('洪流發動次數/局', f1(A.flood), f1(B.flood));

  L('\n【2. 座位順位勝率與均分（1P＝本局先手；基準 25%）】');
  L('順位 |  A勝率 |  A均分 |  B勝率 |  B均分');
  for (var si = 0; si < 4; si++) {
    L((si + 1) + 'P   | ' + pad(pct(A.seatWin[si], n), 6) + ' | ' + pad(f1(avg(A.seatSc[si])), 6) + ' | ' + pad(pct(B.seatWin[si], n), 6) + ' | ' + pad(f1(avg(B.seatSc[si])), 6));
  }

  [3, 5].forEach(function (star) {
    L('\n【' + (star === 3 ? '3' : '5') + '★ 到達率 / 勝率 / 均分（到達率分母＝每組局數×4 名玩家，基準勝率 25%）】');
    L('屬性   |  A到達率 |  A勝率 |  A均分 |  A均回合 | B到達率 |  B勝率 |  B均分 |  B均回合');
    ['wind', 'earth', 'water', 'fire'].forEach(function (el) {
      var a = A.ex[star][el], b = B.ex[star][el];
      L(el.padEnd(6) + ' | ' + pad(pct(a.c, n * 4), 8) + ' | ' + pad(pct(a.w, a.c), 6) + ' | ' + pad(a.c ? f1(avg(a.sc)) : '-', 6) + ' | ' + pad(a.c ? f1(avg(a.rd)) : '-', 8) +
        ' | ' + pad(pct(b.c, n * 4), 7) + ' | ' + pad(pct(b.w, b.c), 6) + ' | ' + pad(b.c ? f1(avg(b.sc)) : '-', 6) + ' | ' + pad(b.c ? f1(avg(b.rd)) : '-', 8));
    });
    L('');
    L('  ' + star + '★ 早開(≤6回合) vs 晚開(≥7回合)：次數 / 佔全體 / 勝率 / 均分');
    ['wind', 'earth', 'water', 'fire'].forEach(function (el) {
      ['A', 'B'].forEach(function (k) {
        var o = (k === 'A' ? A : B).ex[star][el];
        function seg(x) { return pad(x.c, 4) + '次 ' + pad(pct(x.c, n * 4), 6) + ' ' + pad(pct(x.w, x.c), 6) + ' ' + pad(x.c ? f1(avg(x.sc)) : '-', 5); }
        L('  ' + el.padEnd(6) + k + ' | 早 ' + seg(o.early) + ' | 晚 ' + seg(o.late));
      });
    });
  });
}
