# One container: the built game (apps/client/dist) + the online room server.
# Build the client first on this Mac (pnpm build) so local-only art and music are included.
FROM node:22-alpine
WORKDIR /app
COPY apps/server/package.json apps/server/server.mjs apps/server/pads.mjs apps/server/quick.mjs apps/server/
RUN cd apps/server && npm install --omit=dev --no-audit --no-fund
COPY apps/client/dist apps/client/dist
ENV PORT=8080
EXPOSE 8080
CMD ["node", "apps/server/server.mjs"]
