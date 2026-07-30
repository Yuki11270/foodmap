#!/usr/bin/env node

const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const SEED_PATH = path.join(ROOT, 'foodmap-server', 'src', 'main', 'resources', 'seed.json');
const ASSET_ROOT = path.join(ROOT, 'foodmap-web', 'assets', 'food');
const CATALOG_PATH = path.join(ASSET_ROOT, 'catalog.json');
const ATTRIBUTION_PATH = path.join(ASSET_ROOT, 'ATTRIBUTION.md');
const USER_AGENT = 'FoodMap student project image curator/1.0';
const MCPORTER = process.env.MCPORTER || 'mcporter';

const SEARCHES = {
  chuancai: ['Sichuan cuisine', 'Sichuan food', 'mapo tofu', 'kung pao chicken'],
  huoguo: ['Chinese hot pot', 'Sichuan hot pot', 'hotpot food', 'shabu shabu'],
  xiangcai: ['Hunan cuisine', 'Hunan food', 'Chinese spicy dishes', 'steamed fish chili'],
  yuecai: ['Cantonese cuisine', 'dim sum', 'Cantonese food', 'Hong Kong food'],
  riliao: ['Japanese cuisine', 'sushi platter', 'Japanese food', 'ramen bowl'],
  shaokao: ['barbecue skewers food', 'grilled skewers', 'Chinese barbecue', 'yakitori'],
  tianpin: ['dessert cake', 'pudding dessert', 'Chinese dessert', 'pastry dessert'],
  kafei: ['coffee latte', 'cafe coffee', 'espresso drink', 'coffee and pastry'],
  kuaican: ['rice meal', 'bento meal', 'rice bowl food', 'lunch plate food'],
  xiaochi: ['Chinese dumplings', 'Chinese noodles', 'Chinese snack food', 'wonton food'],
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function sortByNumericId(a, b) {
  return Number(a.id.slice(1)) - Number(b.id.slice(1));
}

async function searchCommons(query) {
  const fullQuery = `site:commons.wikimedia.org/wiki/Category ${query} food photographs Wikimedia Commons`;
  const command = `& '${MCPORTER}' call exa.web_search_exa query='${fullQuery}' numResults=10`;
  const output = execFileSync('powershell.exe', ['-NoProfile', '-Command', command], {
    encoding: 'utf8',
    maxBuffer: 20 * 1024 * 1024,
  });
  const titles = new Set();
  for (const rawLine of output.split(/\r?\n/)) {
    const line = rawLine.trim().replace(/^\.{3}\s*/, '');
    const match = line.match(/^(.+\.(?:jpe?g|png|webp))(?:\s+\d[\d,]*\s*[×x]|$)/i);
    if (!match || match[1].startsWith('Title:') || match[1].length > 240) continue;
    titles.add(match[1]);
  }
  return [...titles].map((title) => {
    const normalizedTitle = title.replace(/ /g, '_');
    const hash = crypto.createHash('md5').update(normalizedTitle).digest('hex');
    const fileName = encodeURIComponent(normalizedTitle);
    return {
      title,
      originalUrl: `https://upload.wikimedia.org/wikipedia/commons/${hash[0]}/${hash.slice(0, 2)}/${fileName}`,
      sourceUrl: `https://commons.wikimedia.org/wiki/File:${fileName}`,
      creator: 'Wikimedia Commons contributor',
      license: 'See source page',
    };
  });
}

async function buildPool(category, required, globallyUsed) {
  const pool = [];
  const seen = new Set();
  for (const query of SEARCHES[category]) {
    process.stdout.write(`Searching ${category}: ${query}\n`);
    const results = await searchCommons(query);
    for (const image of results) {
      if (seen.has(image.originalUrl) || globallyUsed.has(image.originalUrl)) continue;
      seen.add(image.originalUrl);
      pool.push(image);
    }
    if (pool.length >= required * 2) break;
    await sleep(250);
  }
  if (pool.length < required) {
    throw new Error(`Only found ${pool.length}/${required} usable images for ${category}`);
  }
  return pool;
}

async function downloadImage(image, destination) {
  const proxy = new URL('https://wsrv.nl/');
  proxy.searchParams.set('url', image.originalUrl);
  proxy.searchParams.set('w', '960');
  proxy.searchParams.set('h', '640');
  proxy.searchParams.set('fit', 'cover');
  proxy.searchParams.set('output', 'jpg');
  proxy.searchParams.set('q', '82');

  for (let attempt = 1; attempt <= 4; attempt += 1) {
    try {
      const response = await fetch(proxy, { headers: { 'User-Agent': USER_AGENT } });
      if (response.ok) {
        const bytes = Buffer.from(await response.arrayBuffer());
        if (bytes.length < 10_000) throw new Error(`Image response too small: ${image.originalUrl}`);
        await fs.writeFile(destination, bytes);
        return;
      }
      if (response.status === 404) throw new Error(`404 downloading ${image.originalUrl}`);
      if (attempt === 4) throw new Error(`${response.status} downloading ${image.originalUrl}`);
    } catch (error) {
      if (attempt === 4) throw error;
    }
    await sleep(attempt * 1000);
  }
}

function collectItems(seed, catalog) {
  const restaurants = [...seed.RESTAURANTS, ...catalog.restaurants.map(({ dishes, ...r }) => r)]
    .sort(sortByNumericId);
  const dishes = [
    ...seed.DISHES,
    ...catalog.restaurants.flatMap((r) => r.dishes.map((dish) => ({ ...dish, restaurantId: r.id }))),
  ].sort(sortByNumericId);
  const restaurantById = new Map(restaurants.map((r) => [r.id, r]));

  return [
    ...restaurants.map((item) => ({ type: 'restaurants', id: item.id, category: item.category })),
    ...dishes.map((item) => ({
      type: 'dishes',
      id: item.id,
      category: restaurantById.get(item.restaurantId)?.category,
    })),
    ...seed.GUIDES.sort(sortByNumericId).map((item) => ({
      type: 'guides',
      id: item.id,
      category: restaurantById.get(item.restaurantIds[0])?.category,
    })),
  ];
}

function attributionDocument(records) {
  const lines = [
    '# Food image attribution',
    '',
    'The application stores local, cropped copies of the following photographs from Wikimedia Commons. Follow each source link for the author, full license terms, and file history.',
    '',
    '| Local file | Source | Creator | License |',
    '| --- | --- | --- | --- |',
  ];
  for (const record of records) {
    const safeTitle = record.title.replace(/\|/g, '\\|');
    const safeCreator = record.creator.replace(/\|/g, '\\|');
    lines.push(`| \`${record.localPath}\` | [${safeTitle}](${record.sourceUrl}) | ${safeCreator} | ${record.license} |`);
  }
  return `${lines.join('\n')}\n`;
}

async function main() {
  const [seed, catalog] = await Promise.all([
    fs.readFile(SEED_PATH, 'utf8').then(JSON.parse),
    fs.readFile(CATALOG_PATH, 'utf8').then(JSON.parse),
  ]);
  const items = collectItems(seed, catalog);
  const invalid = items.filter((item) => !SEARCHES[item.category]);
  if (invalid.length) throw new Error(`Missing category for: ${invalid.map((item) => item.id).join(', ')}`);

  const byCategory = Object.groupBy(items, (item) => item.category);
  const globallyUsed = new Set();
  const assignments = [];
  const fallbackPools = {};
  for (const category of Object.keys(SEARCHES)) {
    const categoryItems = byCategory[category] || [];
    const pool = await buildPool(category, categoryItems.length, globallyUsed);
    categoryItems.forEach((item, index) => {
      const image = pool[index];
      globallyUsed.add(image.originalUrl);
      assignments.push({ ...item, ...image });
    });
    fallbackPools[category] = pool.slice(categoryItems.length);
  }

  await Promise.all(['restaurants', 'dishes', 'guides'].map((type) =>
    fs.mkdir(path.join(ASSET_ROOT, type), { recursive: true })));
  let nextIndex = 0;
  async function downloadWorker() {
    for (;;) {
      const index = nextIndex;
      nextIndex += 1;
      if (index >= assignments.length) return;
      const item = assignments[index];
      const destination = path.join(ASSET_ROOT, item.type, `${item.id}.jpg`);
      process.stdout.write(`Downloading ${index + 1}/${assignments.length}: ${item.type}/${item.id}.jpg\n`);
      for (;;) {
        try {
          await downloadImage(item, destination);
          break;
        } catch (error) {
          const replacement = fallbackPools[item.category].find((image) => !globallyUsed.has(image.originalUrl));
          if (!replacement) throw error;
          globallyUsed.add(replacement.originalUrl);
          Object.assign(item, replacement);
          process.stdout.write(`Replacing unavailable source for ${item.type}/${item.id}.jpg\n`);
        }
      }
      item.localPath = `${item.type}/${item.id}.jpg`;
      await sleep(150);
    }
  }
  await Promise.all(Array.from({ length: 4 }, () => downloadWorker()));

  const itemImages = { restaurants: {}, dishes: {}, guides: {} };
  for (const item of assignments) {
    itemImages[item.type][item.id] = `assets/food/${item.localPath}`;
  }
  catalog.itemImages = itemImages;
  await fs.writeFile(CATALOG_PATH, `${JSON.stringify(catalog, null, 2)}\n`, 'utf8');
  await fs.writeFile(ATTRIBUTION_PATH, attributionDocument(assignments), 'utf8');
  process.stdout.write(`Done: ${assignments.length} unique local images.\n`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
