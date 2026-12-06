FROM diygod/rsshub:chromium-bundled

USER root

COPY patch-source-links.mjs /app/cookiecloud/patch-source-links.mjs

RUN mkdir -p /app/cookiecloud \
    && curl -fsSL https://github.com/sgpublic/rsshub-cookiecloud/archive/refs/heads/master.tar.gz \
       | tar -xz --strip-components=1 -C /app/cookiecloud \
    && node -e "import('crypto-js').catch(() => process.exit(1))" \
       || (cd /app/cookiecloud && npm init -y && npm install --omit=dev crypto-js) \
    && node -e 'const fs = require("fs"); const p = "/app/cookiecloud/index.js"; let s = fs.readFileSync(p, "utf8"); const anchor = "routes.cookiecloud = route;"; if (!s.includes(anchor)) throw new Error("anchor not found in cookiecloud index.js"); s = "import { patchSourceLinks } from \"./patch-source-links.mjs\";\n" + s.replace(anchor, anchor + "\n        patchSourceLinks(routes);"); fs.writeFileSync(p, s);' \
    && chmod -R a+rwX /app/dist /app/cookiecloud

WORKDIR /app

CMD ["node", "/app/cookiecloud/index.js"]
