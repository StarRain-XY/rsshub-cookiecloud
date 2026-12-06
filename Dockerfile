FROM diygod/rsshub:latest

USER root

COPY patch-source-links.mjs apply-patches.mjs /app/cookiecloud/

RUN apt-get update \
    && apt-get install -yq --no-install-recommends ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && mkdir -p /app/cookiecloud \
    && curl -fsSL https://github.com/sgpublic/rsshub-cookiecloud/archive/refs/heads/master.tar.gz \
       | tar -xz --strip-components=1 -C /app/cookiecloud \
    && (node -e "import('crypto-js').catch(() => process.exit(1))" \
       || (cd /app/cookiecloud && npm init -y && npm install --omit=dev crypto-js)) \
    && node /app/cookiecloud/apply-patches.mjs \
    && chmod -R a+rX /app/cookiecloud

WORKDIR /app

CMD ["node", "/app/cookiecloud/index.js"]
