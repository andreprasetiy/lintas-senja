// Takes the game's screenshots: serves game/, opens each ?shot= scene listed in shots.json in
// headless Chrome at 1280x800, waits for window.__shotReady, and saves a JPEG under screenshots/
// (quality lowered step by step until the file is under the 256 KiB the gate allows).
//   node tools/capture.mjs [--chrome <path>] [--only <name>]

import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(name);
  return i === -1 ? fallback : args[i + 1];
};
const chromePath = opt('--chrome', process.platform === 'win32'
  ? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
  : '/usr/bin/google-chrome');
const only = opt('--only', null);
const PORT = 8091;
const DEBUG = 9333;
const W = 1280;
const H = 800;
const MAX_BYTES = 250 * 1024;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const server = spawn(process.execPath, [join(root, 'serve.ts'), '--port', String(PORT)], { stdio: 'ignore' });
const profile = mkdtempSync(join(tmpdir(), 'lintas-shots-'));
const chrome = spawn(chromePath, [
  '--headless=new', `--remote-debugging-port=${DEBUG}`, `--user-data-dir=${profile}`,
  `--window-size=${W},${H}`, '--force-device-scale-factor=1', '--hide-scrollbars',
  '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
  '--no-first-run', '--no-default-browser-check', 'about:blank',
], { stdio: 'ignore' });

async function cdpTarget() {
  for (let k = 0; k < 50; k++) {
    try {
      const res = await fetch(`http://127.0.0.1:${DEBUG}/json/new?about:blank`, { method: 'PUT' });
      if (res.ok) return res.json();
    } catch { /* not up yet */ }
    await sleep(200);
  }
  throw new Error('Chrome did not start');
}

function connect(url) {
  const ws = new WebSocket(url);
  let id = 0;
  const waiting = new Map();
  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && waiting.has(msg.id)) {
      const { resolve, reject } = waiting.get(msg.id);
      waiting.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
    }
  };
  const ready = new Promise((r) => { ws.onopen = r; });
  return {
    ready,
    send(method, params = {}) {
      const myId = ++id;
      ws.send(JSON.stringify({ id: myId, method, params }));
      return new Promise((resolve, reject) => waiting.set(myId, { resolve, reject }));
    },
    close: () => ws.close(),
  };
}

try {
  const shots = JSON.parse(readFileSync(join(root, 'shots.json'), 'utf8'));
  mkdirSync(join(root, 'screenshots'), { recursive: true });
  await sleep(500);
  for (const shot of shots) {
    if (only && !shot.name.includes(only)) continue;
    const target = await cdpTarget();
    const cdp = connect(target.webSocketDebuggerUrl);
    await cdp.ready;
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
    await cdp.send('Page.enable');
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${PORT}/${shot.query}` });
    let ok = false;
    for (let k = 0; k < 600 && !ok; k++) {
      await sleep(200);
      const r = await cdp.send('Runtime.evaluate', { expression: 'window.__shotReady === true' });
      ok = r.result.value === true;
    }
    if (!ok) throw new Error(`${shot.name}: scene never signalled ready`);
    await sleep(300);
    let quality = 92;
    let data;
    do {
      const r = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality, clip: { x: 0, y: 0, width: W, height: H, scale: 1 } });
      data = Buffer.from(r.data, 'base64');
      quality -= 4;
    } while (data.length > MAX_BYTES && quality > 30);
    writeFileSync(join(root, 'screenshots', shot.name), data);
    console.log(`${shot.name}: ${data.length} bytes at quality ${quality + 4}`);
    cdp.close();
  }
} finally {
  chrome.kill();
  server.kill();
}
