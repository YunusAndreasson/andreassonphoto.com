// Photograph the websites on /code: one 1440×900 screenshot per entry in
// src/content/code/sites.json, saved to src/assets/code/<id>.jpg. An entry's
// `capture` URL, when set, is photographed instead of its `url`.
//
//   node scripts/capture-sites.mjs              # every site
//   node scripts/capture-sites.mjs zuhd-news    # just the ones named
//
// Drives headless Chromium over the DevTools protocol (Node's built-in
// WebSocket, no dependencies) rather than `chromium --screenshot`, which can't
// wait: zuhd.news draws its globe a few seconds after load. Set CHROME to use
// another binary.
import sharp from 'sharp';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const WIDTH = 1440;
const HEIGHT = 900;
const SETTLE_MS = 6000; // after the load event, for maps, fonts and fade-ins
const OUT_DIR = 'src/assets/code';

const sites = JSON.parse(await readFile('src/content/code/sites.json', 'utf8'));
const build = process.argv[2] === '--build';
const only = process.argv.slice(build ? 3 : 2);
const cache = join(OUT_DIR, 'latest');
const targets = only.length ? sites.filter((s) => only.includes(s.id)) : sites;
if (!targets.length) {
  console.error(`No site matches ${only.join(', ')}. Ids: ${sites.map((s) => s.id).join(', ')}`);
  process.exit(1);
}

try {
  await mkdir(cache, { recursive: true });
  const profile = await mkdtemp(join(tmpdir(), 'capture-sites-'));
  try {
    await captureSites(profile);
  } finally {
    await rm(profile, { recursive: true, force: true, maxRetries: 3 });
  }
} catch (error) {
  if (!build) throw error;
  console.warn(`Keeping existing screenshots: ${error.message}`);
}

// The globe can be visible long before its news layer. Check the central
// map area for the warm story markers, excluding the feed and legend.
async function hasStoryMarkers(jpeg) {
  const pixels = await sharp(jpeg)
    .extract({ left: 400, top: 100, width: 680, height: 650 })
    .raw().toBuffer();
  let warm = 0;
  for (let i = 0; i < pixels.length; i += 3) {
    if (pixels[i] > 180 && pixels[i] - pixels[i + 2] > 65) warm++;
  }
  return warm >= 100;
}

async function captureSites(profile) {
  const chrome = spawn(
    process.env.CHROME ?? 'chromium',
    [
      '--headless=new',
      '--hide-scrollbars',
      '--enable-unsafe-swiftshader', // WebGL without a GPU, for the globe
      '--remote-debugging-port=0',
      `--user-data-dir=${profile}`,
      'about:blank',
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] },
  );

  const exited = once(chrome, 'close');
  let ws;
  try {
    const wsUrl = await new Promise((resolve, reject) => {
      chrome.once('error', reject);
      setTimeout(() => reject(new Error('Chromium startup timed out')), 15000).unref();
      let log = '';
      chrome.stderr.on('data', (chunk) => {
        log += chunk;
        const match = log.match(/DevTools listening on (ws:\/\/\S+)/);
        if (match) resolve(match[1]);
      });
      chrome.on('exit', (code) => reject(new Error(`Chromium exited (${code}) before DevTools was ready:\n${log}`)));
    });

    // A minimal CDP client: numbered requests, plus one-shot waits on events.
    ws = new WebSocket(wsUrl);
    await once(ws, 'open', { signal: AbortSignal.timeout(10000) });
    let nextId = 0;
    const pending = new Map();
    const waiters = [];
    ws.addEventListener('message', ({ data }) => {
      const msg = JSON.parse(data);
      if (msg.id !== undefined) {
        if (!pending.has(msg.id)) return;
        const { resolve, reject, timer } = pending.get(msg.id);
        clearTimeout(timer);
        pending.delete(msg.id);
        msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
        return;
      }
      for (const w of waiters.filter((w) => w.method === msg.method && w.sessionId === msg.sessionId)) {
        waiters.splice(waiters.indexOf(w), 1);
        w.resolve(msg.params);
      }
    });
    const send = (method, params = {}, sessionId) =>
      new Promise((resolve, reject) => {
        const id = ++nextId;
        const timer = setTimeout(() => {
          pending.delete(id);
          reject(new Error(`${method} timed out`));
        }, method === 'Page.captureScreenshot' ? 60_000 : 30_000);
        pending.set(id, { resolve, reject, timer });
        ws.send(JSON.stringify({ id, method, params, sessionId }));
      });
    const waitForEvent = (method, sessionId, timeoutMs) =>
      new Promise((resolve) => {
        const w = { method, sessionId, resolve };
        waiters.push(w);
        setTimeout(() => {
          if (waiters.includes(w)) waiters.splice(waiters.indexOf(w), 1);
          resolve(null);
        }, timeoutMs).unref();
      });
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

    for (const site of targets) {
      if (ws.readyState !== WebSocket.OPEN) throw new Error('Chromium disconnected');
      const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
      try {
        const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
        const page = (method, params) => send(method, params, sessionId);
        await page('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: false });
        if (site.id === 'zuhd-news') {
          await page('Emulation.setEmulatedMedia', {
            features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
          });
        } else if (site.captureTheme === 'dark') {
          await page('Emulation.setEmulatedMedia', {
            features: [{ name: 'prefers-color-scheme', value: 'dark' }],
          });
        } else if (site.captureTheme === 'auto-dark') {
          await page('Emulation.setAutoDarkModeOverride', { enabled: true });
        }
        await page('Page.enable');
        const loaded = waitForEvent('Page.loadEventFired', sessionId, 30_000);
        const { errorText } = await page('Page.navigate', { url: site.capture ?? site.url });
        if (errorText) throw new Error(errorText);
        if (!await loaded) throw new Error('Page load timed out');
        const { result } = await page('Runtime.evaluate', {
          expression: "performance.getEntriesByType('navigation')[0]?.responseStatus",
        });
        if (!(result.value >= 200 && result.value < 300)) {
          throw new Error(`HTTP ${result.value ?? 'status unavailable'}`);
        }
        await sleep(site.id === 'zuhd-news' ? 15_000 : SETTLE_MS);
        const screenshot = async () => {
          const { data } = await page('Page.captureScreenshot', { format: 'jpeg', quality: 90 });
          return Buffer.from(data, 'base64');
        };
        let jpeg = await screenshot();
        if (site.id === 'zuhd-news') {
          const deadline = Date.now() + 45_000;
          while (!(await hasStoryMarkers(jpeg))) {
            if (Date.now() >= deadline) throw new Error('Globe story markers did not appear');
            await sleep(3000);
            jpeg = await screenshot();
          }
        }
        const file = `${site.id}.jpg`;
        const dest = join(build ? cache : OUT_DIR, file);
        await writeFile(dest + '.tmp', jpeg);
        await rename(dest + '.tmp', dest);
        if (!build) await rm(join(cache, file), { force: true });
        console.log(`✓ ${site.id}  ${site.capture ?? site.url}`);
      } catch (error) {
        if (!build) throw error;
        console.warn(`Keeping existing screenshot for ${site.id}: ${error.message}`);
      } finally {
        await send('Target.closeTarget', { targetId });
      }
    }
  } finally {
    ws?.close();
    chrome.kill();
    await exited;
  }
}
