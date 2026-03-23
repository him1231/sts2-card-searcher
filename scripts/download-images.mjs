import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectDir = path.resolve(__dirname, '..');
const sourcePath = path.join(projectDir, 'sts2-card-image-links.json');
const imageDir = path.join(projectDir, 'public', 'cards');
const listUrl = 'https://sts2-wiki.org/slay-the-spire-2-cards';
const concurrency = 8;

fs.mkdirSync(imageDir, { recursive: true });

const data = JSON.parse(fs.readFileSync(sourcePath, 'utf8'));
const cards = data.cards;

function normalizeBaseId(id) {
  return id.replace(/_upgrade$/, '');
}

function candidateSlugs(baseId) {
  const slug = baseId.replaceAll('_', '-');
  const out = [slug];

  if (baseId === 'begone') out.push('begone!');
  if (baseId === 'charge') out.push('charge!!');
  if (baseId === 'guards') out.push('guards!!!');
  if (baseId === 'decisions_decisions') out.push('decisions,-decisions');
  if (baseId === 'fight_me') out.push('fight-me!');

  if (baseId === 'defend_regent') out.push('defend-the-regent', 'defend-regent-1');
  if (baseId === 'strike_regent') out.push('strike-the-regent', 'strike-regent-1');
  if (baseId === 'defend_necrobinder') out.push('defend-necrobinder-1');
  if (baseId === 'strike_necrobinder') out.push('strike-necrobinder-1');
  if (baseId === 'defend_silent') out.push('defend-silent-1');
  if (baseId === 'strike_silent') out.push('strike-silent-1');
  if (baseId === 'defend_defect') out.push('defend-defect-1');
  if (baseId === 'strike_defect') out.push('strike-defect-1');
  if (baseId === 'defend_ironclad') out.push('defend');
  if (baseId === 'strike_ironclad') out.push('strike');

  return [...new Set(out)];
}

async function fetchText(url) {
  const response = await fetch(url, {
    headers: {
      'user-agent': 'Mozilla/5.0 (OpenClaw STS2 Card Searcher Downloader)'
    }
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status} for ${url}`);
  }

  return response.text();
}

async function fetchBuffer(url) {
  const response = await fetch(url, {
    headers: {
      'user-agent': 'Mozilla/5.0 (OpenClaw STS2 Card Searcher Downloader)'
    }
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status} for ${url}`);
  }

  return Buffer.from(await response.arrayBuffer());
}

function extractCdnImages(html) {
  return [...new Set([...html.matchAll(/https:\/\/cdn\.sts2-wiki\.org\/[^"'\s>]+\.(?:webp|png|jpg|jpeg)/g)].map((m) => m[0]))]
    .filter((url) => !url.endsWith('/icon1.png'));
}

function pickImages(urls) {
  const upgraded = urls.find((url) => url.includes('/cards-upgraded/')) ?? null;
  const normal = urls.find((url) => !url.includes('/cards-upgraded/')) ?? upgraded;
  return { normal, upgraded: upgraded ?? normal };
}

const listHtml = await fetchText(listUrl);
const slugSet = new Set(
  [...new Set([...listHtml.matchAll(/\/slay-the-spire-2-cards\/[^"']+/g)].map((m) => m[0].split('/slay-the-spire-2-cards/')[1]))]
);

const baseIds = [...new Set(cards.map((card) => normalizeBaseId(card.id)))];
const pageMap = new Map();
const unresolvedBaseIds = [];

for (const baseId of baseIds) {
  const slug = candidateSlugs(baseId).find((candidate) => slugSet.has(candidate));
  if (!slug) {
    unresolvedBaseIds.push(baseId);
    continue;
  }
  pageMap.set(baseId, slug);
}

if (unresolvedBaseIds.length) {
  console.error(`Unresolved slugs for base ids: ${JSON.stringify(unresolvedBaseIds)}`);
  process.exit(1);
}

const imageSourceMap = new Map();
const pageEntries = [...pageMap.entries()];

for (let i = 0; i < pageEntries.length; i += concurrency) {
  const slice = pageEntries.slice(i, i + concurrency);
  await Promise.all(
    slice.map(async ([baseId, slug]) => {
      const html = await fetchText(`${listUrl}/${slug}`);
      const images = pickImages(extractCdnImages(html));
      imageSourceMap.set(baseId, images);
    })
  );
  console.log(`page-scan ${Math.min(i + concurrency, pageEntries.length)}/${pageEntries.length}`);
}

const unresolvedCards = [];
let downloaded = 0;
let cached = 0;

for (let i = 0; i < cards.length; i += concurrency) {
  const slice = cards.slice(i, i + concurrency);

  await Promise.all(
    slice.map(async (card) => {
      const baseId = normalizeBaseId(card.id);
      const source = imageSourceMap.get(baseId);
      if (!source) {
        unresolvedCards.push(card.id);
        return;
      }

      const wantsUpgrade = card.id.endsWith('_upgrade') || card.upgrade === 'upgraded';
      const remoteUrl = wantsUpgrade ? (source.upgraded || source.normal) : (source.normal || source.upgraded);
      const outputPath = path.join(imageDir, `${card.id}.webp`);

      if (!remoteUrl) {
        unresolvedCards.push(card.id);
        return;
      }

      if (fs.existsSync(outputPath) && fs.statSync(outputPath).size > 0) {
        cached += 1;
        return;
      }

      const buffer = await fetchBuffer(remoteUrl);
      fs.writeFileSync(outputPath, buffer);
      downloaded += 1;
    })
  );

  console.log(`image-download ${Math.min(i + concurrency, cards.length)}/${cards.length} downloaded=${downloaded} cached=${cached}`);
}

if (unresolvedCards.length) {
  console.error(`Unresolved cards: ${JSON.stringify(unresolvedCards)}`);
  process.exit(1);
}

fs.writeFileSync(
  path.join(projectDir, 'public', 'data', 'image-source-map.json'),
  JSON.stringify(Object.fromEntries(imageSourceMap), null, 2) + '\n',
  'utf8'
);

console.log(`done downloaded=${downloaded} cached=${cached} total=${cards.length}`);
