# Dockerfile for a Hugging Face Docker Space running Yaad.
# Paste this as the Space's Dockerfile. It pulls the code from GitHub,
# so a "Factory rebuild" in the Space settings picks up new commits.
FROM node:20
WORKDIR /app
RUN git clone --depth 1 https://github.com/pineshcode/yaad.git . \
 && npm ci --omit=dev
ENV PORT=7860 \
    YAAD_PROVIDER=mock \
    YAAD_DATA_FILE=/tmp/yaad/calls.json
EXPOSE 7860
CMD ["node", "dist/http.js"]
