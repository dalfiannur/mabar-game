FROM oven/bun:1
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production
COPY game.ts server.ts ./
COPY public ./public
ENV PORT=3000
EXPOSE 3000
# Kunci layar besar & alamat QR dicetak di log: `docker logs <container>`.
# Di balik proxy/tunnel, set PUBLIC_URL=https://domain-anda/play agar QR benar.
CMD ["bun", "server.ts"]
