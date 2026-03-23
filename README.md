# STS2 Card Searcher

獨立的 Slay the Spire 2 卡牌搜尋器，使用 React + Vite，並把卡圖直接收錄到 repo 內，避免前端直接 hotlink 原站圖片。

## Scripts

```bash
npm install
npm run sync:data
npm run download:images
npm run build
npm run dev
```

## Data flow

- `sts2-card-image-links.json`：repo 內的原始卡牌資料
- `scripts/enrich-json.mjs`：補齊 `zh-Hans / zh-Hant`，並產生前端用 JSON
- `scripts/download-images.mjs`：把所有卡圖下載到 `public/cards/`
- `public/data/sts2-card-image-links.i18n.json`：前端使用的靜態資料
