// Serve a app num endereço https simulado (sem rede). Para testes que recarregam a
// página: em file:// o Chromium às vezes esvazia o localStorage no reload.
const path = require('path');
const fs = require('fs');
const ROOT = path.resolve(__dirname, '..');
const URL_APP = 'https://treino.test/index.html';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
async function servir(ctx) {
  await ctx.route('https://treino.test/**', (r) => {
    const file = path.join(ROOT, path.normalize(new URL(r.request().url()).pathname));
    if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file) || path.basename(file) === 'sw.js') return r.fulfill({ status: 404, body: '' });
    return r.fulfill({ contentType: TYPES[path.extname(file)] || 'application/octet-stream', body: fs.readFileSync(file) });
  });
}
module.exports = { servir, URL_APP };
