#!/usr/bin/env node

const fs = require('node:fs/promises');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '..', '..');
const SEED_PATH = path.join(ROOT, 'foodmap-server', 'src', 'main', 'resources', 'seed.json');
const CATALOG_PATH = path.join(ROOT, 'foodmap-web', 'assets', 'food', 'catalog.json');
const ATTRIBUTION_PATH = path.join(ROOT, 'foodmap-web', 'assets', 'food', 'ATTRIBUTION.md');
const REPORT_PATH = path.join(ROOT, 'foodmap-server', 'target', 'dish-image-candidates.json');
const DISH_DIR = path.join(ROOT, 'foodmap-web', 'assets', 'food', 'dishes');
const USER_AGENT = 'FoodMap student project image curator/1.0';

const DISH_SEARCHES = {
  '水煮鱼': ['Shui zhu yu Sichuan boiled fish', ['水煮鱼', 'shui zhu yu', 'spicy fish', 'boiled fish']],
  '麻婆豆腐': ['Mapo tofu', ['麻婆豆腐', 'mapo tofu']],
  '夫妻肺片': ['Fuqi feipian sliced beef offal chili oil', ['夫妻肺片', 'fuqi feipian', 'beef offal']],
  '牛油红锅': ['Chongqing spicy hot pot red broth', ['火锅', 'hot pot', 'hotpot', 'red broth']],
  '鲜毛肚': ['beef tripe Chinese hot pot', ['毛肚', 'beef tripe', 'tripe hot pot']],
  '冰粉': ['Bingfen Chinese dessert jelly', ['冰粉', 'bingfen', 'ice jelly']],
  '剁椒鱼头': ['Hunan steamed fish head chopped chili', ['剁椒鱼头', 'fish head', 'chopped chili']],
  '小炒黄牛肉': ['Hunan stir fried beef chili', ['小炒黄牛肉', 'stir fried beef', 'beef chili']],
  '刺身拼盘': ['sashimi platter Japanese food', ['刺身', 'sashimi', 'raw fish platter']],
  '鳗鱼饭': ['unadon Japanese grilled eel rice', ['鳗鱼饭', 'unadon', 'eel rice', 'unagi rice']],
  '茶碗蒸': ['chawanmushi Japanese steamed egg', ['茶碗蒸', 'chawanmushi', 'steamed egg']],
  '虾饺皇': ['har gow shrimp dumpling dim sum', ['虾饺', 'har gow', 'shrimp dumpling']],
  '烧鹅例牌': ['Cantonese roast goose', ['烧鹅', 'roast goose']],
  '老火靓汤': ['Cantonese slow cooked soup', ['老火汤', 'Cantonese soup', 'Chinese soup']],
  '烤羊肉串（5串）': ['Xinjiang lamb kebab skewers', ['羊肉串', 'lamb kebab', 'lamb skewer']],
  '烤茄子': ['Chinese grilled eggplant garlic', ['烤茄子', 'grilled eggplant', 'barbecue eggplant']],
  '杨枝甘露': ['mango pomelo sago dessert', ['杨枝甘露', 'mango pomelo sago']],
  '提拉米苏': ['tiramisu dessert', ['提拉米苏', 'tiramisu']],
  'dirty 咖啡': ['dirty coffee espresso milk', ['dirty coffee', 'espresso milk']],
  '巴斯克蛋糕': ['Basque burnt cheesecake', ['巴斯克', 'Basque cheesecake', 'burnt cheesecake']],
  '卤肉饭套餐': ['Taiwanese lu rou fan braised pork rice', ['卤肉饭', 'lu rou fan', 'braised pork rice']],
  '鸡腿便当': ['chicken leg bento rice', ['鸡腿便当', 'chicken bento', 'chicken rice box']],
  '鲜肉小笼': ['xiaolongbao soup dumplings', ['小笼', 'xiaolongbao', 'soup dumpling']],
  '葱油拌面': ['Shanghai scallion oil noodles', ['葱油拌面', 'scallion oil noodle']],
  '招牌麻辣香锅': ['mala xiang guo spicy dry pot', ['麻辣香锅', 'mala xiang guo', 'spicy dry pot']],
  '烤鳗鱼串': ['Japanese grilled eel skewer unagi', ['烤鳗鱼', 'eel skewer', 'grilled eel', 'unagi']],
  '梅子酒': ['umeshu Japanese plum wine', ['梅子酒', 'umeshu', 'plum wine']],
  '回锅肉': ['twice cooked pork Sichuan', ['回锅肉', 'twice cooked pork']],
  '已下架的蛋糕': ['slice of cake dessert', ['cake', '蛋糕']],
  '藤椒鸡': ['Sichuan green pepper chicken', ['藤椒鸡', 'pepper chicken', 'Sichuan chicken']],
  '蒜泥白肉': ['Sichuan sliced pork garlic sauce', ['蒜泥白肉', 'sliced pork', 'garlic pork']],
  '酸菜鱼': ['Suan cai yu fish pickled mustard greens', ['酸菜鱼', 'suan cai yu', 'pickled mustard fish']],
  '辣子鸡': ['Laziji Sichuan chili chicken', ['辣子鸡', 'laziji', 'chili chicken']],
  '九宫格红汤锅': ['Chongqing nine grid hot pot', ['九宫格', 'Chongqing hot pot', 'nine grid hot pot']],
  '手切鲜牛肉': ['fresh sliced beef Chaoshan hot pot', ['鲜切牛肉', 'sliced beef', 'beef hot pot']],
  '吊龙伴': ['Chaoshan diaolong beef hot pot', ['吊龙', 'Chaoshan beef hot pot', 'Shantou beef hotpot']],
  '手打牛肉丸': ['Chaoshan beef balls', ['牛肉丸', 'beef ball', 'beef meatball']],
  '香辣口味虾': ['Hunan spicy crayfish', ['口味虾', 'spicy crayfish', 'crayfish']],
  '农家小炒肉': ['Hunan stir fried pork chili', ['小炒肉', 'stir fried pork', 'pork chili']],
  '擂辣椒皮蛋': ['Hunan smashed pepper century egg', ['擂辣椒皮蛋', 'century egg', 'preserved egg', 'smashed chili']],
  '酸豆角肉末': ['Chinese minced pork pickled long beans', ['酸豆角', 'pickled long bean', 'minced pork']],
  '豉油鸡': ['Cantonese soy sauce chicken', ['豉油鸡', 'soy sauce chicken']],
  '金蒜蒸扇贝': ['Chinese steamed scallops garlic', ['蒸扇贝', 'steamed scallop', 'garlic scallop']],
  '流沙包': ['lava custard bun dim sum', ['流沙包', 'custard bun', 'lava bun']],
  '艇仔粥': ['sampan congee Cantonese', ['艇仔粥', 'sampan congee', 'Cantonese congee']],
  '炙烤三文鱼寿司': ['seared salmon sushi', ['三文鱼寿司', 'salmon sushi', 'seared salmon']],
  '牛肉寿喜锅': ['beef sukiyaki', ['寿喜锅', 'sukiyaki']],
  '海鲜散寿司': ['chirashi sushi seafood bowl', ['散寿司', 'chirashi', 'seafood sushi bowl']],
  '味噌烤银鳕鱼': ['miso black cod grilled fish', ['味噌', 'black cod', 'miso cod']],
  '炭烤牛肉串': ['grilled beef skewers', ['牛肉串', 'beef skewer', 'beef kebab']],
  '锡纸花甲': ['Chinese clams garlic foil', ['花甲', 'clams', 'garlic clam']],
  '红柳羊肉串': ['Xinjiang lamb kebab red willow skewers', ['红柳', 'lamb kebab', 'lamb skewer']],
  '烤包子': ['Xinjiang samsa baked buns', ['烤包子', 'samsa', 'samosa']],
  '云朵舒芙蕾': ['Japanese souffle pancakes', ['舒芙蕾', 'souffle pancake']],
  '开心果千层': ['pistachio mille crepe cake', ['开心果千层', 'pistachio crepe', 'mille crepe']],
  '双皮奶': ['Cantonese double skin milk dessert', ['双皮奶', 'double skin milk']],
  '陈皮红豆沙': ['Chinese red bean soup dessert', ['红豆沙', 'red bean soup', 'red bean dessert']],
  '桂花拿铁': ['osmanthus latte coffee', ['桂花拿铁', 'osmanthus latte', 'latte']],
  '可颂三明治': ['croissant sandwich', ['可颂三明治', 'croissant sandwich']],
  '海盐焦糖澳白': ['salted caramel flat white coffee', ['flat white', 'caramel coffee', '澳白']],
  '柠檬磅蛋糕': ['lemon pound cake', ['柠檬磅蛋糕', 'lemon pound cake']],
  '红烧肉焖饭': ['Chinese braised pork rice bowl', ['红烧肉', 'braised pork rice']],
  '黑椒鸡排饭': ['black pepper chicken rice', ['黑椒鸡', 'black pepper chicken', 'chicken rice']],
  '照烧鸡腿便当': ['teriyaki chicken bento', ['照烧鸡', 'teriyaki chicken', 'chicken bento']],
  '番茄牛腩饭': ['tomato beef stew rice', ['番茄牛腩', 'tomato beef', 'beef stew rice']],
  '蟹粉小笼': ['crab roe xiaolongbao soup dumplings', ['蟹粉小笼', 'crab xiaolongbao', 'crab soup dumpling']],
  '虾肉馄饨': ['shrimp wonton soup', ['虾肉馄饨', 'shrimp wonton', 'prawn wonton']],
  '片儿川': ["Hangzhou Pian'erchuan noodles", ['片儿川', 'Pianerchuan', "Pian'erchuan"]],
  '虾爆鳝面': ['Hangzhou shrimp eel noodles Kuiyuan', ['虾爆鳝面', 'shrimp eel noodle', 'eel and prawn noodle']],
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function decodeHtml(value) {
  return String(value)
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function parseCandidates(html, terms) {
  const found = [];
  const seen = new Set();
  const matcher = /class="iusc"[^>]*\sm="([^"]+)"/g;
  for (const match of html.matchAll(matcher)) {
    let record;
    try {
      record = JSON.parse(decodeHtml(match[1]));
    } catch {
      continue;
    }
    if (!record.murl?.startsWith('http') || !record.purl?.startsWith('http') || seen.has(record.murl)) continue;
    if (!/\.(?:jpe?g|png|webp)(?:$|[!?_])/i.test(record.murl) && !record.turl?.startsWith('http')) continue;
    seen.add(record.murl);
    const titleText = `${record.t || ''} ${record.desc || ''} ${record.murl}`.toLowerCase();
    let score = 0;
    for (const term of terms) {
      const phrase = term.toLowerCase();
      if (titleText.includes(phrase)) score += 30;
      for (const word of phrase.split(/\s+/).filter((part) => part.length >= 4)) {
        if (titleText.includes(word)) score += 3;
      }
    }
    found.push({
      title: record.t || record.desc || 'Image search result',
      originalUrl: record.murl,
      thumbnailUrl: record.turl,
      sourceUrl: record.purl,
      score,
      rank: found.length,
    });
  }
  return found.sort((a, b) => (b.score - a.score) || (a.rank - b.rank));
}

async function searchDish(dish) {
  const definition = DISH_SEARCHES[dish.name];
  if (!definition) throw new Error(`Missing search definition for ${dish.id} ${dish.name}`);
  const [english, terms] = definition;
  const query = `${english} food dish photo`;
  const url = new URL('https://www.bing.com/images/search');
  url.searchParams.set('q', query);
  url.searchParams.set('setlang', 'en-US');
  url.searchParams.set('cc', 'US');
  url.searchParams.set('qft', '+filterui:photo-photo');
  const response = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (!response.ok) throw new Error(`Image search failed for ${dish.name}: ${response.status}`);
  const html = await response.text();
  return { id: dish.id, name: dish.name, query, candidates: parseCandidates(html, terms) };
}

async function searchAll(dishes) {
  const results = new Array(dishes.length);
  let nextIndex = 0;
  async function worker() {
    for (;;) {
      const index = nextIndex++;
      if (index >= dishes.length) return;
      const dish = dishes[index];
      process.stdout.write(`Searching ${index + 1}/${dishes.length}: ${dish.name}\n`);
      results[index] = await searchDish(dish);
      await sleep(150);
    }
  }
  await Promise.all(Array.from({ length: 4 }, () => worker()));
  return results;
}

async function downloadImage(image, destination) {
  const commonsFilename = image.originalUrl
    ? new URL(image.originalUrl).pathname.split('/').at(-1)
    : null;
  const commonsRedirect = commonsFilename
    ? `https://commons.wikimedia.org/wiki/Special:Redirect/file/${commonsFilename}?width=1280`
    : null;
  for (const sourceUrl of [commonsRedirect, image.originalUrl, image.thumbnailUrl].filter(Boolean)) {
    const proxy = new URL('https://wsrv.nl/');
    proxy.searchParams.set('url', sourceUrl);
    proxy.searchParams.set('w', '960');
    proxy.searchParams.set('h', '640');
    proxy.searchParams.set('fit', 'cover');
    proxy.searchParams.set('output', 'jpg');
    for (let attempt = 1; attempt <= 5; attempt += 1) {
      try {
        const response = await fetch(proxy, { headers: { 'User-Agent': USER_AGENT } });
        if (response.ok) {
          const bytes = Buffer.from(await response.arrayBuffer());
          if (bytes.length < 10_000) throw new Error('Image response too small');
          await fs.writeFile(destination, bytes);
          return;
        }
        if (response.status === 404) break;
      } catch (error) {
        if (attempt === 5) break;
      }
      await sleep(attempt * 2_000);
    }
  }
  throw new Error('Original image and thumbnail are unavailable');
}

async function applyCandidates(report) {
  const used = new Set();
  const selected = report.map((entry) => {
    const image = entry.candidates.find((candidate) => !used.has(candidate.originalUrl));
    if (!image) throw new Error(`No unique candidate for ${entry.id} ${entry.name}`);
    used.add(image.originalUrl);
    return { ...entry, ...image };
  });

  const resumeFrom = process.argv.find((argument) => argument.startsWith('--resume-from='))?.split('=')[1];
  const only = new Set(
    (process.argv.find((argument) => argument.startsWith('--only='))?.split('=')[1] || '')
      .split(',')
      .filter(Boolean),
  );
  let nextIndex = resumeFrom ? Math.max(0, selected.findIndex((item) => item.id === resumeFrom)) : 0;
  async function worker() {
    for (;;) {
      const index = nextIndex++;
      if (index >= selected.length) return;
      const item = selected[index];
      if (only.size && !only.has(item.id)) continue;
      const destination = path.join(DISH_DIR, `${item.id}.jpg`);
      process.stdout.write(`Downloading ${index + 1}/${selected.length}: ${item.id} ${item.name}\n`);
      for (;;) {
        try {
          await downloadImage(item, destination);
          await sleep(1_500);
          break;
        } catch (error) {
          const replacement = item.candidates.find((candidate) => !used.has(candidate.originalUrl));
          if (!replacement) throw new Error(`No working image for ${item.id} ${item.name}: ${error.message}`);
          used.add(replacement.originalUrl);
          Object.assign(item, replacement);
        }
      }
    }
  }
  await worker();

  const current = await fs.readFile(ATTRIBUTION_PATH, 'utf8');
  const retainedLines = current.split(/\r?\n/).filter((line) => !line.startsWith('| `dishes/'));
  while (retainedLines.at(-1) === '') retainedLines.pop();
  for (const item of selected) {
    const safeTitle = item.title.replace(/\|/g, '\\|');
    retainedLines.push(`| \`dishes/${item.id}.jpg\` | [${safeTitle}](${item.sourceUrl}) | ${item.creator || 'Source site'} | ${item.license || 'See source page'} |`);
  }
  await fs.writeFile(ATTRIBUTION_PATH, `${retainedLines.join('\n')}\n`, 'utf8');
}

async function main() {
  const [seed, catalog] = await Promise.all([
    fs.readFile(SEED_PATH, 'utf8').then(JSON.parse),
    fs.readFile(CATALOG_PATH, 'utf8').then(JSON.parse),
  ]);
  const dishes = [
    ...seed.DISHES,
    ...catalog.restaurants.flatMap((restaurant) => restaurant.dishes),
  ].sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1)));
  if (process.argv.includes('--browser-input')) {
    const input = dishes.map((dish) => {
      const [english, terms] = DISH_SEARCHES[dish.name];
      return { id: dish.id, name: dish.name, query: english, terms };
    });
    await fs.mkdir(path.dirname(REPORT_PATH), { recursive: true });
    await fs.writeFile(REPORT_PATH, `${JSON.stringify(input, null, 2)}\n`, 'utf8');
    process.stdout.write(`Browser input: ${input.length} dishes.\n`);
    return;
  }
  if (process.argv.includes('--apply-report')) {
    const report = JSON.parse(await fs.readFile(REPORT_PATH, 'utf8'));
    const missing = report.filter((entry) => !entry.candidates?.length);
    if (missing.length) throw new Error(`Missing candidates: ${missing.map((entry) => entry.id).join(', ')}`);
    await applyCandidates(report);
    process.stdout.write(`Done: ${report.length} dish images matched by dish name.\n`);
    return;
  }
  const report = await searchAll(dishes);
  await fs.mkdir(path.dirname(REPORT_PATH), { recursive: true });
  await fs.writeFile(REPORT_PATH, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  const missing = report.filter((entry) => entry.candidates.length === 0);
  process.stdout.write(`Candidate report: ${report.length - missing.length}/${report.length} matched.\n`);
  if (missing.length) {
    process.stdout.write(`Missing: ${missing.map((entry) => `${entry.id} ${entry.name}`).join(', ')}\n`);
    process.exitCode = 1;
    return;
  }
  if (process.argv.includes('--search-only')) return;
  await applyCandidates(report);
  process.stdout.write(`Done: ${report.length} dish images matched by dish name.\n`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
