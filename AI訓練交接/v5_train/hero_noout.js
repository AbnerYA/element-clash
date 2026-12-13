/* 實驗用：跟遊戲內 AI（冠軍參數）一樣，但「完全不搶別人已出價的卡」（選到搶標就改成不出價） */
module.exports = function (AI, R, Bots, seed) {
  var a = AI.make(Object.assign({ seed: seed }, AI.CHAMP));
  return function (G, y) {
    var k = a(G, y);
    if (y.kind === 'bid') { var x = y.opts[k]; if (x && x.type === 'bid' && x.vs >= 0) { var pass = y.opts.findIndex(function (o) { return o.type !== 'bid'; }); return pass >= 0 ? pass : k; } }
    return k;
  };
};
