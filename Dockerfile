FROM diygod/rsshub:latest

USER root

COPY patch-source-links.mjs /app/cookiecloud/patch-source-links.mjs

RUN mkdir -p /app/cookiecloud \
    && curl -fsSL https://github.com/sgpublic/rsshub-cookiecloud/archive/refs/heads/master.tar.gz \
       | tar -xz --strip-components=1 -C /app/cookiecloud \
    && (node -e "import('crypto-js').catch(() => process.exit(1))" \
       || (cd /app/cookiecloud && npm init -y && npm install --omit=dev crypto-js)) \
    && node -e ' \
      const fs = require("fs"); \
      const idxPath = "/app/cookiecloud/index.js"; \
      let idx = fs.readFileSync(idxPath, "utf8"); \
      const anchor = "routes.cookiecloud = route;"; \
      if (!idx.includes(anchor)) throw new Error("anchor not found in cookiecloud index.js"); \
      idx = "import { patchSourceLinks } from \"./patch-source-links.mjs\";\n" + idx.replace(anchor, anchor + "\n        patchSourceLinks(routes);"); \
      const syncAnchor = "setTimeout(async () => await createCookieCloudSyncJob(false), 10);"; \
      if (!idx.includes(syncAnchor)) throw new Error("syncAnchor not found in cookiecloud index.js"); \
      idx = idx.replace(syncAnchor, "await Promise.race([createCookieCloudSyncJob(false), new Promise((r) => setTimeout(r, 8000))]);"); \
      fs.writeFileSync(idxPath, idx); \
      const ccPath = "/app/cookiecloud/libs/cookie-cloud.js"; \
      let cc = fs.readFileSync(ccPath, "utf8"); \
      const fetchAnchor = "const ret = await fetch(url);"; \
      if (!cc.includes(fetchAnchor)) throw new Error("fetchAnchor not found in cookie-cloud.js"); \
      cc = cc.replace(fetchAnchor, "const ret = await fetch(url, { signal: AbortSignal.timeout(8000) });"); \
      fs.writeFileSync(ccPath, cc); \
    ' \
    && node --input-type=module -e ' \
      import { findSetConfigFunc } from "/app/cookiecloud/libs/set-config.js"; \
      const ok = await findSetConfigFunc(); \
      if (!ok) throw new Error("failed to pre-patch config-*.mjs at build time"); \
    ' \
    && chmod -R a+rX /app/cookiecloud

WORKDIR /app

CMD ["node", "/app/cookiecloud/index.js"]
