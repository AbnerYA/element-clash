/* 搶標實驗：統計 AI 搶標（vs>=0）次數、用幾張、搶完後有沒有真的拿到卡
   用法：node probe_bid.js <局數> <種子> */
var R = require('./rules.js'), AI = require('./ai.js');
var N = +process.argv[2] || 200, S = +process.argv[3] || 7000000;
var st = { bids: 0, outbids: 0, byN: {}, outWon: 0, outLost: 0, firstWon: 0, firstLost: 0, victimLearn: 0 };
for (var g = 0; g < N; g++) {
  var seed = S + g, G = R.newGame(seed, {});
  var ag = [0, 1, 2, 3].map(function (i) { return AI.make(Object.assign({ seed: seed * 4 + i }, AI.PERSONAS[i])); });
  var live = {}; /* slot -> {p, out} */
  R.runSync(G, ag, function (e) {
    if (e.ev === 'rbid') {
      st.bids++;
      if (e.over != null) { st.outbids++; var k = e.n + '張搶' + e.lost + '張'; st.byN[k] = (st.byN[k] || 0) + 1; if (live[e.slot]) { live[e.slot].out ? st.outLost++ : st.firstLost++; } }
      live[e.slot] = { p: e.p, out: e.over != null };
    }
    if (e.ev === 'rwin' || e.ev === 'rclaim') { var l = live[e.slot]; if (l) { l.out ? st.outWon++ : st.firstWon++; delete live[e.slot]; } }
  });
}
console.log(JSON.stringify(st));
