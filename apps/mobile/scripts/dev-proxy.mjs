// Answer 3351: the emulator's https dev origin. https://10.0.2.2:8443 (the emulator's name for this laptop's
// 127.0.0.1) serves /api/* from the API and the rest from the web app, so the app sees one https origin as in
// production. Listens on loopback only. Usage: node apps/mobile/scripts/dev-proxy.mjs <webPort> <apiPort> [port] [hostHttpPort]
// hostHttpPort: the same routing over plain http on localhost, for desk checks on this laptop (page-fit guard).
import { createServer } from 'node:https';
import { createServer as createPlainServer, request } from 'node:http';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const [webPort, apiPort, port = '8443', hostHttpPort] = process.argv.slice(2);
if (!webPort || !apiPort) throw new Error('usage: dev-proxy.mjs <webPort> <apiPort> [port]');
const dev = (f) => readFileSync(fileURLToPath(new URL(`../dev/${f}`, import.meta.url)));

const route = (req, res) => {
  const to = req.url.startsWith('/api/') ? Number(apiPort) : Number(webPort);
  const up = request({ host: '127.0.0.1', port: to, path: req.url, method: req.method, headers: { ...req.headers, 'x-forwarded-proto': req.socket.encrypted ? 'https' : 'http' } }, (r) => {
    res.writeHead(r.statusCode ?? 502, r.headers);
    r.pipe(res);
  });
  up.on('error', (e) => { res.writeHead(502, { 'content-type': 'text/plain' }); res.end(`dev proxy: ${e.message}`); });
  req.pipe(up);
};
createServer({ key: dev('server.key'), cert: dev('server.pem') }, route).listen(Number(port), '127.0.0.1', () => console.log(`dev origin https://10.0.2.2:${port} -> web :${webPort}, api :${apiPort}`));
if (hostHttpPort) createPlainServer(route).listen(Number(hostHttpPort), '127.0.0.1', () => console.log(`host origin http://localhost:${hostHttpPort}`));
