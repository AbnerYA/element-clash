/* 實驗用：可以搶標，但只准「多出資源剛好比對方多 1 張」；超過就改成同一張卡最省的搶法，沒有就不出價 */
module.exports = function (AI, R, Bots, seed) {
  var a = AI.make(Object.assign({ seed: seed }, AI.CHAMP));
  return function (G, y) {
    var k = a(G, y);
    if (y.kind !== 'bid') return k;
    var x = y.opts[k];
    if (!x || x.type !== 'bid' || x.vs < 0) return k;
    if (x.ext <= x.vs + 1) return k;
    var alt = -1;
    y.opts.forEach(function (o, i) { if (o.type === 'bid' && o.slot === x.slot && o.ext === x.vs + 1 && (alt < 0 || o.n < y.opts[alt].n)) alt = i; });
    if (alt >= 0) return alt;
    var pass = y.opts.findIndex(function (o) { return o.type !== 'bid'; });
    return pass >= 0 ? pass : k;
  };
};
