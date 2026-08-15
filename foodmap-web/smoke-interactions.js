/* ============================================================
 * FoodMap 交互验收断言（对应 Spec §13.2 核心验收场景 + v1.1/v1.2 特性）
 * 运行：NODE_PATH=<jsdom所在node_modules> node smoke-interactions.js
 * ============================================================ */
'use strict';
const path = require('path');
const fs = require('fs');
const { JSDOM } = require('jsdom');

function tick(win, ms) { return new Promise(r => win.setTimeout(r, ms || 40)); }

async function main() {
  const dom = await JSDOM.fromFile(path.join(__dirname, 'index.html'), {
    runScripts: 'dangerously',
    resources: 'usable',
    pretendToBeVisual: true
  });
  const win = dom.window;
  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('页面加载超时')), 20000);
    win.addEventListener('load', () => { clearTimeout(t); resolve(); });
  });
  await tick(win, 120);

  const store = win.store, Rec = win.Rec, DB = win.DB;
  let pass = 0, fail = 0;
  function ok(name, cond, extra) {
    if (cond) { pass++; console.log(`  ✔ ${name}`); }
    else { fail++; console.log(`  ✘ ${name}${extra ? ' —— ' + extra : ''}`); }
  }
  function login(u) { const r = store.login(u, '123456'); if (!r.ok) throw new Error('登录失败 ' + u); }
  function logout() { store.logout(); }

  console.log('== §13.2-1 冷启动：新用户兴趣标签 ==');
  {
    const res = store.register({ username: 'tester_cold', password: '123456', nickname: '冷启动', cuisines: ['chuancai'], tastes: ['辣'], priceMin: 50, priceMax: 100, district: 'wenhui', avoids: [] });
    ok('注册成功', res.ok);
    const feed = Rec.getHomeFeed();
    ok('策略为 cold_start', feed.strategy === 'cold_start', feed.strategy);
    ok('返回 forYou / trending 双分区（§10.3）', Array.isArray(feed.forYou) && Array.isArray(feed.trending));
    ok('forYou 非空', feed.forYou.length > 0);
    const top = feed.forYou[0].item;
    const cat = store.categoryName(top.category);
    const match = (top.category === 'chuancai' ? 1 : 0) + (top.tags.indexOf('辣') >= 0 ? 1 : 0) + (top.avgPrice >= 50 && top.avgPrice <= 100 ? 1 : 0);
    ok('forYou 榜首匹配「川菜/辣/50~100」至少 2 项', match >= 2, `${top.name}(${cat},${top.tags.join('/')},¥${top.avgPrice})`);
    ok('forYou 附推荐理由', !!feed.forYou[0].reason && !!feed.forYou[0].reason.text);
    logout();
  }

  console.log('== §13.2-2 行为积累改变推荐 ==');
  {
    login('user1'); // 重辣党，历史上无日料交互
    const me = store.me();
    const before = Rec.recommend(me, 'restaurant', 15);
    const r5Before = before.find(x => x.item.id === 'r5'); // 日料·潮记粤菜酒楼（未交互）
    // 连续收藏 + 五星评分日料
    store.toggleFavorite('restaurant', 'r4');
    store.recordBehavior('restaurant', 'r4', 'rating', 5);
    store.recordBehavior('restaurant', 'r4', 'rating', 5);
    store.toggleFavorite('restaurant', 'r12');
    store.recordBehavior('restaurant', 'r12', 'rating', 5);
    const after = Rec.recommend(me, 'restaurant', 15);
    const r5After = after.find(x => x.item.id === 'r5');
    ok('日料行为后相似日料餐厅(r5)推荐得分提升',
      !!r5After && (!r5Before || r5After.score > r5Before.score),
      `before=${r5Before ? r5Before.score : 'N/A'} after=${r5After ? r5After.score : 'N/A'}`);
    logout();
  }

  console.log('== §13.2-3 不感兴趣即时隐藏 ==');
  {
    login('user2');
    const feed = Rec.getHomeFeed();
    const list = feed.strategy === 'personalized' ? feed.restaurants : feed.forYou;
    const victim = list[0].item.id;
    store.dislike('restaurant', victim);
    ok('状态记录 dislike', store.isDisliked('restaurant', victim));
    const feed2 = Rec.getHomeFeed();
    const list2 = feed2.strategy === 'personalized' ? feed2.restaurants : feed2.forYou;
    ok('推荐流即时移除该项', !list2.some(x => x.item.id === victim));
    const again = Rec.recommend(store.me(), 'restaurant', 10);
    ok('重新计算也不再推荐', !again.some(x => x.item.id === victim));
    logout();
  }

  console.log('== §13.2-4 重复点赞 / 限领幂等 ==');
  {
    login('user3'); // 无 p2/p3 领取记录
    const rv = store.reviews.find(r => r.auditStatus === 'approved');
    const c0 = rv.likeCount;
    store.toggleLikeReview(rv.id);
    ok('点赞 +1', rv.likeCount === c0 + 1 && store.isLiked('review', rv.id));
    store.toggleLikeReview(rv.id);
    ok('再次点击为取消（状态唯一）', rv.likeCount === c0 && !store.isLiked('review', rv.id));

    // 限领：p2 每人限 2 张（claimPromotion 为 async，需 await 取真实布尔值）
    const p2 = store.promotions.find(x => x.id === 'p2');
    const cl0 = p2.claimed;
    ok('第 1 次领取成功', await store.claimPromotion('p2'));
    ok('第 2 次领取成功', await store.claimPromotion('p2'));
    const cl2 = p2.claimed;
    ok('第 3 次被限领拦截', !(await store.claimPromotion('p2')) && p2.claimed === cl2);
    const p3 = store.promotions.find(x => x.id === 'p3');
    ok('p3 首次领取成功', await store.claimPromotion('p3'));
    const p3c = p3.claimed;
    ok('p3 超限被拒', !(await store.claimPromotion('p3')) && p3.claimed === p3c);
    ok('p2 库存扣减=2', cl2 === cl0 + 2);
    logout();
  }

  console.log('== §13.2-5 点评审核与评分联动 ==');
  {
    login('user2');
    const rid = 'r6';
    const r0 = store.ratingOf(rid);
    const rv = store.publishReview({ restaurantId: rid, rating: 5, content: '烤串烟火气十足，深夜食堂氛围拉满，会再来。', perCapita: 70, partySize: 3, mealTime: '夜宵' });
    ok('新点评默认待审核', rv.auditStatus === 'pending');
    ok('待审核不计入公开点评', !store.approvedReviewsOf(rid).some(x => x.id === rv.id));
    ok('待审核不影响评分', store.ratingOf(rid) === r0);
    ok('点评携带消费信息（per_capita/party_size/meal_time）', rv.perCapita === 70 && rv.partySize === 3 && rv.mealTime === '夜宵');
    logout();
    login('admin');
    store.audit('review', rv.id, true);
    ok('审核通过后公开可见', store.approvedReviewsOf(rid).some(x => x.id === rv.id));
    const r1 = store.ratingOf(rid);
    ok('审核通过后计入评分', r1 !== r0, `${r0} → ${r1}`);
    store.takeDownReview(rv.id);
    ok('下架后不再计入评分', store.ratingOf(rid) === r0, `${store.ratingOf(rid)} vs ${r0}`);
    logout();
  }

  console.log('== §13.2-6 停业/下架/过期过滤 ==');
  {
    login('user4');
    const recs = Rec.recommend(store.me(), 'restaurant', 20).map(x => x.item.id);
    ok('停业餐厅(r13)不进推荐', !recs.includes('r13'));
    ok('待审核餐厅(r14)不进推荐', !recs.includes('r14'));
    const dishRecs = Rec.recommend(store.me(), 'dish', 20).map(x => x.item.id);
    ok('下架菜品(d29)不进推荐', !dishRecs.includes('d29'));
    ok('过期优惠状态=已过期', store.promoStatus(store.promotions.find(p => p.id === 'p9')) === '已过期');
    ok('下架优惠状态=已下架', store.promoStatus(store.promotions.find(p => p.id === 'p11')) === '已下架');
    ok('未开始优惠状态=未开始', store.promoStatus(store.promotions.find(p => p.id === 'p10')) === '未开始');
    ok('领完优惠状态=已领完', store.promoStatus(store.promotions.find(p => p.id === 'p7')) === '已领完');
    logout();
  }

  console.log('== §13.2-7 推荐故障降级热门榜 ==');
  {
    win.__FORCE_REC_FAIL__ = true;
    const feed = Rec.getHomeFeed();
    ok('策略降级为 fallback', feed.strategy === 'fallback');
    ok('降级返回城市热门榜', feed.restaurants.length > 0);
    win.__FORCE_REC_FAIL__ = false;
  }

  console.log('== §13.2-8 越权保护 ==');
  {
    login('user1');
    win.location.hash = '#/admin'; await tick(win);
    ok('普通用户访问管理后台被拦', win.document.getElementById('app').textContent.indexOf('没有访问该页面的权限') >= 0);
    logout();
    login('merchant1');
    const other = store.reviews.find(rv => store.restaurantById(rv.restaurantId).merchantId === 'mk2');
    const res = store.replyReview(other.id, '谢谢支持');
    ok('商家不能回复其他商家点评', !res.ok);
    win.location.hash = '#/admin'; await tick(win);
    ok('商家访问管理后台被拦', win.document.getElementById('app').textContent.indexOf('没有访问该页面的权限') >= 0);
    win.location.hash = '#/merchant'; await tick(win);
    ok('商家可进入自己后台', win.document.getElementById('app').textContent.indexOf('经营总览') >= 0);
    logout();
  }

  console.log('== v1.1 商家入驻流程（FR-B07） ==');
  {
    login('user4');
    const app = store.submitMerchantApp({ name: '测试餐饮', phone: '13900002222', category: 'yuecai', license: '91330100TEST0001X' });
    ok('入驻申请进入待审核', app.status === 'pending');
    ok('审核队列出现「商家入驻」类型', store.pendingAudits().some(x => x.type === 'merchant' && x.id === app.id));
    logout();
    login('admin');
    store.audit('merchant', app.id, true);
    const u = store.users.find(x => x.username === 'user4');
    ok('审核通过升级为商家角色', u && u.role === 'merchant' && !!u.merchantId);
    logout();
  }

  console.log('== v1.1 赠品券（GIFT） ==');
  {
    login('user1'); // 无 p4 领取记录
    const p4 = store.promotions.find(x => x.id === 'p4');
    ok('赠品券类型为 GIFT', p4.type === 'GIFT');
    ok('赠品券可领取', await store.claimPromotion('p4'));
    logout();
  }

  console.log('== v1.1 登录弹窗与键盘可达（Esc 关闭） ==');
  {
    store.requireLogin();
    await tick(win);
    ok('弹窗渲染', win.document.body.textContent.indexOf('欢迎来到 FoodMap') >= 0);
    const evt = new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true });
    win.document.dispatchEvent(evt);
    await tick(win);
    ok('Esc 关闭弹窗', !store.ui.showLogin);
  }

  console.log('== v1.2 响应式与无障碍资源检查 ==');
  {
    const css = fs.readFileSync(path.join(__dirname, 'css', 'app.css'), 'utf8');
    ok('≤720px 断点（汉堡抽屉）', css.indexOf('max-width: 720px') >= 0);
    ok('≤480px 断点', css.indexOf('max-width: 480px') >= 0);
    ok('prefers-reduced-motion 降级', css.indexOf('prefers-reduced-motion') >= 0);
    ok(':focus-visible 焦点环', css.indexOf(':focus-visible') >= 0);
    ok('表格横滚容器 .tbl-wrap', css.indexOf('.tbl-wrap') >= 0);
    ok('榜单三列 .rank-cols', css.indexOf('.rank-cols') >= 0);
    const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
    const comp = fs.readFileSync(path.join(__dirname, 'js', 'components.js'), 'utf8');
    ok('汉堡按钮存在', html.indexOf('hamburger') >= 0 || comp.indexOf('hamburger') >= 0);
  }

  console.log('== 推荐算法基础（§7.2/§7.3） ==');
  {
    ok('评分居中化 5★=+4', Rec.ratingWeight(5) === 4);
    ok('评分居中化 1★=-4', Rec.ratingWeight(1) === -4);
    ok('评分居中化 3★=0', Rec.ratingWeight(3) === 0);
    ok('相似度收缩 sim_shrunk = n·sim/(n+C)', Math.abs(Rec.shrink(0.8, 10, 50) - (10 * 0.8 / 60)) < 1e-9);
    login('user2');
    const sims = Rec.similarRestaurants('r4', 4);
    ok('相似餐厅非空且不含自身', sims.length > 0 && !sims.some(r => r.id === 'r4'));
    ok('相似餐厅均为营业中', sims.every(r => r.status === 'open'));
    logout();
  }

  console.log('== 搜索 / 收藏 / 打卡 / 账号禁用 ==');
  {
    ok('搜索「水煮鱼」命中菜品', store.search('水煮鱼').dishes.length > 0);
    ok('搜索「川菜」命中餐厅', store.search('川菜').restaurants.length > 0);
    login('user3');
    ok('收藏幂等：第一次为收藏', store.toggleFavorite('restaurant', 'r6') === true);
    ok('收藏幂等：第二次为取消', store.toggleFavorite('restaurant', 'r6') === false);
    ok('首次打卡成功', store.checkin('r6'));
    ok('重复打卡被拒', !store.checkin('r6'));
    logout();
    login('admin');
    store.users.find(u => u.id === 'u1').status = 'disabled';
    ok('被禁用账号不可登录', !store.login('user1', '123456').ok);
    store.users.find(u => u.id === 'u1').status = 'active';
    logout();
  }

  const total = pass + fail;
  console.log(`\n结果：${pass}/${total} 通过`);
  if (fail) process.exit(1);
  process.exit(0);
}

main().catch(e => { console.error('交互测试运行失败：', e); process.exit(1); });
