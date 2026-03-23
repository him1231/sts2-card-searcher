import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Converter } from 'opencc-js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectDir = path.resolve(__dirname, '..');

const sourcePath = path.join(projectDir, 'sts2-card-image-links.json');
const outputPath = path.join(projectDir, 'public', 'data', 'sts2-card-image-links.i18n.json');

const localizedFields = [
  'name',
  'page',
  'color',
  'rarity',
  'type',
  'cost',
  'description_html',
  'description_text'
];

const toTraditional = Converter({ from: 'cn', to: 'tw' });

function enrichCard(card) {
  const i18n = {
    'zh-Hans': {},
    'zh-Hant': {}
  };

  for (const field of localizedFields) {
    const value = card[field] ?? null;
    const simplified = typeof value === 'string' ? value : value;
    const traditional = typeof value === 'string' ? toTraditional(value) : value;
    i18n['zh-Hans'][field] = simplified;
    i18n['zh-Hant'][field] = traditional;
  }

  const remoteImageUrl = card.remote_image_url ?? card.image_url;

  return {
    ...card,
    remote_image_url: remoteImageUrl,
    image_local_filename: `${card.id}.webp`,
    image_url: `cards/${card.id}.webp`,
    i18n
  };
}

const raw = fs.readFileSync(sourcePath, 'utf8');
const source = JSON.parse(raw);

const enriched = {
  ...source,
  source_language: 'zh-Hans',
  languages: ['zh-Hans', 'zh-Hant'],
  i18n_generated_at: new Date().toISOString(),
  cards: source.cards.map(enrichCard)
};

const pretty = `${JSON.stringify(enriched, null, 2)}\n`;

fs.writeFileSync(sourcePath, pretty, 'utf8');
fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, pretty, 'utf8');

console.log(`Updated ${path.relative(projectDir, sourcePath)}`);
console.log(`Copied ${path.relative(projectDir, outputPath)}`);
console.log(`Cards enriched: ${enriched.cards.length}`);
