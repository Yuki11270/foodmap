/* ============================================================
 * FoodMap 路由渲染冒烟测试
 * 运行：NODE_PATH=<jsdom所在node_modules> node smoke-test.js
 * ============================================================ */
'use strict';
const path = require('path');
const { JSDOM } = require('jsdom');

const ROUTES_GUEST = [
  ['#/', '精选美食攻略'],
  ['#/announcements', '公告中心'],
  ['#/restaurants', '餐厅列表'],
  ['#/restaurants/r1', '巷里川味馆'],
  ['#/restaurants/r4', '鮨一·寿司割烹'],
  ['#/dishes/d1', '水煮鱼'],
  ['#/guides', '探店攻略'],
  ['#/guides/g1', '杭州川菜地图'],
  ['#/search?q=%E5%B7%9D%E8%8F%9C', '搜索'],
  ['#/search?q=%', '搜索'],
  ['#/', '今天，想吃点什么？'],
  ['#/publish', '欢迎来到 FoodMap'],       // 游客 → 自动弹出登录弹窗
  ['#/profile', '精选美食攻略'],           // 游客 → 回退首页
  ['#/admin', '没有访问该页面的权限'],
  ['#/merchant', '没有访问该页面的权限'],
  ['#/promotions', '页面不存在'],
  ['#/merchant/promotions', '页面不存在'],
  ['#/not-exists', '页面不存在']
];
const ROUTES_MERCHANT = [
  ['#/merchant', '经营总览'],
  ['#/merchant/restaurant', '餐厅维护'],
  ['#/merchant/dishes', '菜品维护'],
  ['#/merchant/reviews', '点评回复']
];
const ROUTES_ADMIN = [
  ['#/admin', '数据看板'],
  ['#/admin/announcements', '公告管理'],
  ['#/admin/audits', '内容审核'],
  ['#/admin/users', '用户管理'],
  ['#/admin/tags', '分类与标签']
];

function tick(win, ms) { return new Promise(r => win.setTimeout(r, ms || 40)); }

async function main() {
  const dom = await JSDOM.fromFile(path.join(__dirname, 'index.html'), {
    runScripts: 'dangerously',
    resources: 'usable',
    beforeParse(win) { win.scrollTo = function () {}; },
    pretendToBeVisual: true
  });
  const win = dom.window;
  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('页面加载超时')), 20000);
    win.addEventListener('load', () => { clearTimeout(t); resolve(); });
  });
  await tick(win, 120);

  const app = win.document.getElementById('app');
  let pass = 0, fail = 0;
  const errors = [];

  async function check(hash, marker, who) {
    win.location.hash = hash;
    await tick(win);
    const text = app.textContent || '';
    const ok = text.indexOf(marker) >= 0;
    if (ok) { pass++; console.log(`  ✔ [${who}] ${hash} → 包含「${marker}」`); }
    else {
      fail++;
      errors.push(`[${who}] ${hash} 未包含「${marker}」`);
      console.log(`  ✘ [${who}] ${hash} → 未找到「${marker}」`);
    }
  }

  console.log('== 游客路由 ==');
  for (const [h, m] of ROUTES_GUEST) await check(h, m, 'guest');

  console.log('== 商家路由（merchant1 登录）==');
  win.store.login('merchant1', '123456');
  for (const [h, m] of ROUTES_MERCHANT) await check(h, m, 'merchant');

  console.log('== 管理员路由（admin 登录）==');
  win.store.login('admin', '123456');
  for (const [h, m] of ROUTES_ADMIN) await check(h, m, 'admin');

  // 未登录受保护接口语义：普通用户访问管理路由被拦
  console.log('== 越权拦截 ==');
  win.store.login('user1', '123456');
  await check('#/publish', '用餐图片（可选）', 'user1');
  await check('#/publish?type=guide', '攻略图片（第一张作为封面）', 'user1');
  await check('#/profile', '个人资料', 'user1');
  await check('#/admin', '没有访问该页面的权限', 'user1');
  await check('#/admin/announcements', '没有访问该页面的权限', 'user1');
  await check('#/merchant', '没有访问该页面的权限', 'user1');
  win.store.logout();

  win.location.hash = '#/search?q=a%3Db+c';
  await tick(win);
  const parsed = win.__app__.resolve().props.query;
  if (parsed.q === 'a=b c') pass++;
  else { fail++; errors.push('查询参数必须保留等号并按标准解析加号'); }

  const total = pass + fail;
  console.log(`\n结果：${pass}/${total} 通过`);
  if (fail) {
    console.log('失败明细：\n' + errors.join('\n'));
    process.exit(1);
  }
  process.exit(0);
}

main().catch(e => { console.error('冒烟测试运行失败：', e); process.exit(1); });
