import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const SLUG = 'echoesbelow';
const VERSION = '1.0.0';
const rootDir = process.cwd();
const distDir = path.join(rootDir, 'dist');
const target = process.argv[2] || 'all';

const configs = {
  standalone: {
    dir: 'crazygames',
    zip: `${SLUG}-crazygames.zip`,
    extraFolder: 'upload',
    head: '',
    files: {},
  },
  itch: {
    dir: 'itch',
    zip: `${SLUG}-itch.zip`,
    head: '',
    files: {},
  },
  gamepix: {
    dir: 'gamepix',
    zip: `${SLUG}-gamepix-v${VERSION}.zip`,
    head: `    <script>window.GamePixConfig = { lifecycle: 'manual' };</script>\n    <script src="https://integration.gamepix.com/sdk/v3/gamepix.sdk.js" onerror="window.__GAMEPIX_LOAD_ERROR__ = true;"></script>\n`,
    files: {},
  },
  playgama: {
    dir: 'playgama',
    zip: `${SLUG}-playgama-${VERSION}.zip`,
    head: `    <script src="https://bridge.playgama.com/v2/stable/playgama-bridge.js"></script>\n    <script>if(window.bridge&&typeof window.bridge.initialize==='function'){window.bridge.initialize().then(function(){window.__PLAYGAMA_READY__=true;}).catch(function(){});}</script>\n`,
    files: {
      'playgama-bridge-config.json': JSON.stringify({ platforms: { playgama: { gameId: '' } } }, null, 2),
    },
  },
  gamemonetize: {
    dir: 'gamemonetize',
    zip: `${SLUG}.zip`,
    head: `    <script type="text/javascript">window.__GM_EVENT_QUEUE__=[];window.SDK_OPTIONS={gameId:"${process.env.GM_GAME_ID || 'REPLACE_GM_GAME_ID'}",onEvent:function(a){if(typeof window.__GM_EVENT_BRIDGE__==="function"){window.__GM_EVENT_BRIDGE__(a);}else if(Array.isArray(window.__GM_EVENT_QUEUE__)){window.__GM_EVENT_QUEUE__.push(a);}}};(function(a,b,c){var d=a.getElementsByTagName(b)[0];if(!a.getElementById(c)){var s=a.createElement(b);s.id=c;s.src="https://api.gamemonetize.com/sdk.js";s.onerror=function(){window.__GM_LOAD_ERROR__=true;};d.parentNode.insertBefore(s,d);}})(document,"script","gamemonetize-sdk");</script>\n`,
    files: {},
  },
  y8: {
    dir: 'y8',
    zip: `${SLUG}-y8.zip`,
    head: `    <script>window.__Y8_CONFIG__={appId:"${process.env.Y8_APP_ID || 'REPLACE_Y8_APP_ID'}",gameId:"${process.env.Y8_GAME_ID || 'REPLACE_Y8_GAME_ID'}"};</script>\n    <script src="https://cdn.y8.com/minimal-sdk/2-0/y8.min.js" async></script>\n`,
    files: {},
  },
  poki: {
    dir: 'poki',
    zip: `${SLUG}-poki.zip`,
    head: `    <script src="https://game-cdn.poki.com/scripts/v2/poki-sdk.js"></script>\n`,
    files: {},
  },
};

function buildTarget(name) {
  const cfg = configs[name];
  if (!cfg) throw new Error(`Unknown target: ${name}`);
  const outDir = path.join(rootDir, 'publishing', cfg.dir);
  const stageDir = path.join(outDir, '.stage');
  const zipPath = path.join(outDir, cfg.zip);

  fs.mkdirSync(outDir, { recursive: true });
  fs.rmSync(stageDir, { recursive: true, force: true });
  fs.cpSync(distDir, stageDir, { recursive: true });

  const idx = path.join(stageDir, 'index.html');
  let html = fs.readFileSync(idx, 'utf8');
  if (cfg.head) {
    html = html.replace('<head>', `<head>\n${cfg.head}`);
    fs.writeFileSync(idx, html, 'utf8');
  }
  for (const [fname, content] of Object.entries(cfg.files)) {
    fs.writeFileSync(path.join(stageDir, fname), content, 'utf8');
  }
  if (cfg.extraFolder) {
    const dest = path.join(outDir, cfg.extraFolder);
    fs.rmSync(dest, { recursive: true, force: true });
    fs.cpSync(stageDir, dest, { recursive: true });
  }
  fs.rmSync(zipPath, { force: true });
  execSync(`cd "${stageDir}" && zip -rq "${zipPath}" . -x "*.DS_Store"`, { stdio: 'inherit' });
  fs.rmSync(stageDir, { recursive: true, force: true });
  console.log(`Built ${name}: ${zipPath}`);
}

const list = target === 'all' ? Object.keys(configs) : [target];
list.forEach(buildTarget);
