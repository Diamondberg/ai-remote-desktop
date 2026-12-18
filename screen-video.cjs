const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');

const os = require('node:os');
const target = process.argv[2];
const port = process.argv[3] || '22';
const key = process.argv[4];
const hosts = process.argv[5] || path.join(os.homedir(), '.ssh', 'known_hosts');
if (!target || !/^[^@\s]+@[\w.:-]+$/.test(target) || !/^\d+$/.test(port) || !key) {
  console.error('Usage: node screen-video.cjs USER@HOST PORT KEY_FILE [KNOWN_HOSTS_FILE]');
  process.exit(1);
}
const relay = Buffer.from(
  "& (Join-Path $env:LOCALAPPDATA 'RaiderScreenStream\\screen-stream.ps1')", 'utf16le',
).toString('base64');
const args = [
  '-T', '-p', port, '-i', key,
  '-o', 'IdentitiesOnly=yes', '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=5',
  '-o', 'StrictHostKeyChecking=yes', '-o', 'UserKnownHostsFile=' + hosts,
  '--', target,
  'powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy RemoteSigned -EncodedCommand ' + relay,
];
const page = `<!doctype html><html lang="ru"><meta charset="utf-8">
<title>Прямой эфир Raider</title><meta name="viewport" content="width=device-width">
<style>
body{margin:0;background:#15171a;color:#fff;font:15px system-ui}
header{display:flex;align-items:center;gap:16px;padding:12px 16px}
button{padding:6px 12px} video{display:block;width:100%;height:calc(100vh - 58px);object-fit:contain}
</style><header><strong>Raider</strong><span id="status" role="status">Подключаюсь…</span>
<button id="toggle">Пауза</button></header><video id="screen" autoplay muted playsinline></video>
<script>
const status = document.getElementById('status');
const video = document.getElementById('screen');
const toggle = document.getElementById('toggle');
const codec = 'video/mp4; codecs="avc1.42c01f"';
let controller;
let objectUrl;
let timer;
function stop() {
  clearTimeout(timer);
  if (controller) controller.abort();
  controller = undefined;
  video.removeAttribute('src');
  video.load();
  if (objectUrl) URL.revokeObjectURL(objectUrl);
}
function update(buffer, operation, signal) {
  return new Promise((resolve, reject) => {
    const done = () => { cleanup(); resolve(); };
    const failed = () => { cleanup(); reject(Error('Video buffer unavailable')); };
    const cleanup = () => {
      buffer.removeEventListener('updateend', done);
      buffer.removeEventListener('error', failed);
      signal.removeEventListener('abort', failed);
    };
    buffer.addEventListener('updateend', done);
    buffer.addEventListener('error', failed);
    signal.addEventListener('abort', failed);
    try { operation(); } catch (error) { cleanup(); reject(error); }
  });
}
async function start() {
  stop();
  status.textContent = 'Подключаюсь…';
  if (!window.MediaSource || !MediaSource.isTypeSupported(codec)) {
    status.textContent = 'Этот браузер не поддерживает H.264';
    return;
  }
  toggle.textContent = 'Пауза';
  controller = new AbortController();
  const { signal } = controller;
  const media = new MediaSource();
  objectUrl = URL.createObjectURL(media);
  const opened = new Promise(resolve => media.addEventListener('sourceopen', resolve, {once:true}));
  video.src = objectUrl;
  try {
    await opened;
    if (signal.aborted) return;
    const buffer = media.addSourceBuffer(codec);
    const response = await fetch('/stream', {signal, cache:'no-store'});
    if (!response.ok) throw Error('Stream unavailable');
    const reader = response.body.getReader();
    let live = false;
    while (!signal.aborted) {
      const {done, value} = await reader.read();
      if (done) throw Error('Stream ended');
      await update(buffer, () => buffer.appendBuffer(value), signal);
      if (buffer.buffered.length) {
        const first = buffer.buffered.start(0);
        const end = buffer.buffered.end(buffer.buffered.length - 1);
        if (!live && end - first >= 0.45) {
          video.currentTime = first;
          video.play().catch(() => {});
          status.textContent = 'В эфире · 720p · 30 кадров/с';
          live = true;
        } else if (live && end - video.currentTime > 2.5) {
          video.currentTime = end - 0.7;
        }
        if (video.currentTime - first > 16) {
          await update(buffer, () => buffer.remove(first, video.currentTime - 5), signal);
        }
      }
    }
  } catch {
    if (!signal.aborted) {
      status.textContent = 'Поток прервался. Переподключаюсь…';
      timer = setTimeout(start, 2000);
    }
  }
}
toggle.onclick = () => {
  if (controller) {
    stop();
    toggle.textContent = 'Продолжить';
    status.textContent = 'На паузе';
  } else {
    start();
  }
};
window.addEventListener('pagehide', stop);
start();
</script></html>`;

let active;
http.createServer((request, response) => {
  if (request.headers.host !== '127.0.0.1:8791' || request.method !== 'GET'
      || request.headers['sec-fetch-site'] === 'cross-site') {
    response.writeHead(403).end();
    return;
  }
  response.setHeader('Cache-Control', 'no-store');
  if (request.url === '/') {
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(page);
    return;
  }
  if (request.url !== '/stream') {
    response.writeHead(404).end();
    return;
  }
  if (active) {
    response.writeHead(503).end('A viewer is already connected');
    return;
  }
  const ssh = spawn('ssh', args, { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
  active = ssh;
  ssh.stdin.on('error', () => {});
  const heartbeat = setInterval(() => {
    if (!ssh.stdin.destroyed) ssh.stdin.write('1');
  }, 1000);
  const deadline = setTimeout(() => ssh.kill(), 14000);
  ssh.stderr.on('data', data => console.error(data.toString().trim()));
  ssh.stdout.once('data', data => {
    clearTimeout(deadline);
    if (response.destroyed) return;
    response.writeHead(200, { 'Content-Type': 'video/mp4' });
    response.write(data);
    ssh.stdout.pipe(response);
  });
  ssh.on('error', error => console.error(error.message));
  ssh.on('close', () => {
    clearInterval(heartbeat);
    clearTimeout(deadline);
    if (active === ssh) active = undefined;
    if (!response.headersSent && !response.destroyed) response.writeHead(503);
    response.end();
  });
  response.on('close', () => ssh.kill());
}).listen(8791, '127.0.0.1');
