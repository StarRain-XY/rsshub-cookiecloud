import fs from 'node:fs';
import path from 'node:path';

const ccDir = '/app/cookiecloud';

// 1. Ensure ESM mode if npm init created a package.json inside /app/cookiecloud
const pkgPath = path.join(ccDir, 'package.json');
if (fs.existsSync(pkgPath)) {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    if (pkg.type !== 'module') {
        pkg.type = 'module';
        fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2));
        console.log('[BuildPatch] set "type": "module" in /app/cookiecloud/package.json');
    }
}

// 2. Patch /app/cookiecloud/index.js: inject patchSourceLinks and await initial CookieCloud sync (8s cap)
const idxPath = path.join(ccDir, 'index.js');
let idx = fs.readFileSync(idxPath, 'utf8');
const routeAnchor = 'routes.cookiecloud = route;';
if (!idx.includes(routeAnchor)) {
    throw new Error('[BuildPatch] route anchor not found in index.js');
}
idx = 'import { patchSourceLinks } from "./patch-source-links.mjs";\n' +
    idx.replace(routeAnchor, `${routeAnchor}\n        patchSourceLinks(routes);`);

const syncAnchor = 'setTimeout(async () => await createCookieCloudSyncJob(false), 10);';
if (!idx.includes(syncAnchor)) {
    throw new Error('[BuildPatch] sync anchor not found in index.js');
}
idx = idx.replace(
    syncAnchor,
    'await Promise.race([createCookieCloudSyncJob(false), new Promise((r) => setTimeout(r, 8000))]);'
);
fs.writeFileSync(idxPath, idx);
console.log('[BuildPatch] patched index.js');

// 3. Patch /app/cookiecloud/libs/cookie-cloud.js: bound fetch timeout to 8s
const ccLibPath = path.join(ccDir, 'libs', 'cookie-cloud.js');
let ccLib = fs.readFileSync(ccLibPath, 'utf8');
const fetchAnchor = 'const ret = await fetch(url);';
if (!ccLib.includes(fetchAnchor)) {
    throw new Error('[BuildPatch] fetch anchor not found in libs/cookie-cloud.js');
}
ccLib = ccLib.replace(fetchAnchor, 'const ret = await fetch(url, { signal: AbortSignal.timeout(8000) });');
fs.writeFileSync(ccLibPath, ccLib);
console.log('[BuildPatch] patched libs/cookie-cloud.js');

// 4. Pre-export setConfig in /app/dist/config-*.mjs at build time to avoid runtime writes and layer bloat
const distDir = '/app/dist';
const configFile = fs.readdirSync(distDir).find((f) => /^config-[A-Za-z0-9_-]+\.mjs$/.test(f));
if (configFile) {
    const cfgPath = path.join(distDir, configFile);
    const raw = fs.readFileSync(cfgPath, 'utf8');
    const fnMatch = raw.match(/[A-Za-z0-9]+=\(\)/);
    const expMatch = raw.match(/export\{(.*?)\}/);
    if (fnMatch && expMatch) {
        const fnName = fnMatch[0].slice(0, -3);
        const expStr = expMatch[0];
        if (!new RegExp(`${fnName} as setConfig`).test(expStr)) {
            const inner = expStr.slice(7, -1);
            fs.writeFileSync(cfgPath, raw.replaceAll(expStr, `export{${inner},${fnName} as setConfig}`));
            console.log(`[BuildPatch] pre-exported ${fnName} as setConfig in ${configFile}`);
        }
    }
}
