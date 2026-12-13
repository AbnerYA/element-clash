/* 從主檔 index-v4交叉分數版.html 抽出 rules / bots / ai 三段，寫成 Node 可載入的檔案。
   用法：node sync.js        （每次主檔改過規則或 AI 都要重跑）
   主檔是唯一來源；本資料夾的 rules.js / bots.js / ai.js 一律是抽出來的副本，不要手改。 */
var fs = require('fs'), path = require('path'), crypto = require('crypto');
var MAIN = path.join(__dirname, '..', '..', 'index-v4交叉分數版.html');
var html = fs.readFileSync(MAIN, 'utf8');
var map = { rules: 'rules.js', bots: 'bots.js', ai: 'ai.js' };
var info = { main: MAIN, mtime: fs.statSync(MAIN).mtime.toISOString(), sha: crypto.createHash('sha256').update(html).digest('hex').slice(0, 12), files: {} };
Object.keys(map).forEach(function (id) {
  var m = html.match(new RegExp('<script id="' + id + '"[^>]*>([\\s\\S]*?)</script>'));
  if (!m) throw new Error('主檔找不到 <script id="' + id + '">');
  fs.writeFileSync(path.join(__dirname, map[id]), m[1]);
  info.files[map[id]] = m[1].length;
});
fs.writeFileSync(path.join(__dirname, 'sync_info.json'), JSON.stringify(info, null, 2));
console.log(JSON.stringify(info));
