FROM apify/actor-node-playwright-chrome:20-1.58.1

COPY --chown=myuser package*.json ./
RUN npm install --omit=dev --include=dev

COPY --chown=myuser tsconfig.json ./
COPY --chown=myuser .actor .actor
COPY --chown=myuser src src

RUN npm run build

CMD ["npm", "start"]
