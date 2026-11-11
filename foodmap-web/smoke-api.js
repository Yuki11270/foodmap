/* HTTP 模式回归：fetch 使用受控响应，不启动服务器或写真实数据库。 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM, VirtualConsole } = require('jsdom');

const scripts = ['vendor/vue.global.prod.js', 'js/data.js', 'js/api.js', 'js/store.js', 'js/recommend.js', 'js/components.js', 'js/pages.js', 'js/admin.js', 'js/app.js'];
const tick = () => new Promise(resolve => setTimeout(resolve, 30));
let checks = 0;
function check(name, value) { assert.ok(value, name); checks++; console.log('  ✔ ' + name); }
const clone = value => JSON.parse(JSON.stringify(value));

async function fixture(options = {}) {
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '');
  const errors = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', error => errors.push(error.message));
  const dom = new JSDOM(html, { url: 'http://foodmap.test/', runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole });
  const win = dom.window;
  win.scrollTo = () => {};
  if (options.token) win.localStorage.setItem('foodmap.accessToken', options.token);
  if (options.storageDenied) Object.defineProperty(win, 'localStorage', { get() { throw new Error('Storage blocked'); } });
  const users = [
    { id: 'u1', username: 'user1', nickname: '食客', role: 'user', status: 'active', profile: { districts: ['wenhui'], cuisines: ['chuancai'], tastes: ['辣'], avoids: [], priceMin: 20, priceMax: 80, cityId: 1 } },
    { id: 'm1', username: 'merchant1', nickname: '店主', role: 'merchant', merchantId: 'mk1', profile: { districts: ['wenhui'] } },
    { id: 'admin', username: 'admin', nickname: '管理员', role: 'admin', profile: { districts: ['wenhui'] } }
  ];
  const state = {
    USERS: users, MERCHANTS: [{ id: 'mk1', userId: 'm1' }],
    RESTAURANTS: [{ id: 'r1', merchantId: 'mk1', name: '测试餐厅', status: 'open', category: 'chuancai', district: 'wenhui', tags: ['辣'], avgPrice: 50, baseRating: 4.5, createdAt: 1, lng: 120, lat: 30 }],
    DISHES: [], REVIEWS: [], GUIDES: [], ANNOUNCEMENTS: [], BEHAVIORS: [], MERCHANT_APPS: [], AUDIT_LOGS: [],
    USER_STATE: { u1: { favorites: { restaurant: [], dish: [], guide: [] }, likes: { review: [], guide: [] }, dislikes: [], checkins: [], history: [] } },
    DISTRICTS: [{ id: 'wenhui', name: '文汇路商圈', lng: 120, lat: 30 }], CATEGORIES: [{ id: 'chuancai', name: '川菜', emoji: '🌶' }],
    TAGS: { taste: ['辣'], scene: [], avoid: [], facility: [] }, CITY: { id: 1, name: '杭州市' }, CITIES: [{ id: 1, name: '杭州市' }]
  };
  let bootstrapFail = !!options.bootstrapFail, rejectSession = false;
  let failedPath = '';
  let failureStatus = 503;
  let holdPath = '', release = null;
  const calls = [];
  function snapshot(uid) {
    const data = clone(state), admin = uid === 'admin';
    data.__CURRENT_USER_ID = uid;
    data.USERS = data.USERS.map(user => admin || user.id === uid ? user : { id: user.id, nickname: user.nickname, avatar: user.avatar });
    if (!admin) {
      data.MERCHANTS = uid === 'm1' ? data.MERCHANTS : [];
      data.USER_STATE = uid && data.USER_STATE[uid] ? { [uid]: data.USER_STATE[uid] } : {};
      data.BEHAVIORS = data.BEHAVIORS.filter(b => b.userId === uid);
      data.REVIEWS = data.REVIEWS.filter(r => r.auditStatus === 'approved' || r.userId === uid);
      data.AUDIT_LOGS = [];
      data.MERCHANT_APPS = data.MERCHANT_APPS.filter(a => a.userId === uid);
      data.ANNOUNCEMENTS = data.ANNOUNCEMENTS.filter(a => a.status === 'published');
    }
    data.MERCHANT_STATS = { checkinCount: uid === 'm1' ? 7 : 0 };
    return data;
  }
  function response(data, status = 200) {
    return { ok: status < 400, status, text: async () => JSON.stringify({ code: status < 400 ? 0 : status, message: status < 400 ? 'OK' : '模拟保存失败', data: clone(data) }) };
  }
  win.fetch = async (url, request = {}) => {
    const endpoint = url.replace('/api', ''), method = request.method || 'GET';
    const uid = (request.headers.Authorization || '').replace('Bearer token-', '') || null;
    const body = request.body ? JSON.parse(request.body) : {};
    calls.push({ endpoint, method, body });
    if (endpoint === holdPath) {
      holdPath = '';
      await new Promise(resolve => { release = resolve; });
    }
    if (endpoint === failedPath) return response(null, failureStatus);
    if (endpoint === '/public/bootstrap') {
      if (bootstrapFail) throw new win.TypeError('Failed to fetch');
      return response(snapshot(rejectSession ? null : uid));
    }
    if (endpoint === '/auth/login' || endpoint === '/auth/register') {
      const user = users.find(user => user.username === body.username) || users[0];
      return response({ accessToken: 'token-' + user.id, refreshToken: 'refresh-' + user.id, user });
    }
    if (endpoint === '/recommendations/home') return response({ strategy: 'hot', restaurants: state.RESTAURANTS, dishes: [] });
    if (endpoint === '/users/me/profile') {
      const user = users.find(user => user.id === uid);
      Object.assign(user, body, { profile: Object.assign({}, user.profile, body.profile || {}) });
      return response(user);
    }
    if (endpoint === '/reviews' && method === 'POST') {
      const review = Object.assign({}, body, { id: 'rv-server', userId: uid, auditStatus: 'pending', likeCount: 0, createdAt: Date.now() });
      state.REVIEWS.push(review); return response(review);
    }
    if (endpoint === '/behaviors') { state.BEHAVIORS.push(Object.assign({ userId: uid, at: Date.now() }, body)); return response(true); }
    if (endpoint === '/favorites') {
      const favorites = state.USER_STATE[uid].favorites[body.type];
      if (method === 'POST') favorites.push(body.id); else favorites.splice(favorites.indexOf(body.id), 1);
      return response(true);
    }
    if (endpoint === '/admin/announcements') {
      const announcement = Object.assign({}, body, { id: 'a-server', createdAt: Date.now() });
      state.ANNOUNCEMENTS.push(announcement); return response(announcement);
    }
    return response(true);
  };
  for (const script of scripts) win.eval(fs.readFileSync(path.join(__dirname, script), 'utf8') + '\n//# sourceURL=' + script);
  await win.FoodMapApi.ready; await tick();
  return {
    win, state, calls, errors, close: () => dom.window.close(),
    fail: (endpoint, status = 503) => { failedPath = endpoint; failureStatus = status; },
    reconnect: () => { bootstrapFail = false; },
    disconnectBootstrap: () => { bootstrapFail = true; },
    rejectSession: () => { rejectSession = true; },
    hold: endpoint => { holdPath = endpoint; },
    release: () => { holdPath = ''; release(); }
  };
}

async function main() {
  const failed = await fixture({ bootstrapFail: true, storageDenied: true });
  try {
    check('HTTP 连接失败仍保持在线模式，不切换 Mock', failed.win.FoodMapApi.online && failed.win.FoodMapApi.connection.status === 'error');
    check('初始化失败不暴露演示用户和业务状态', failed.win.store.users.length === 0 && Object.keys(failed.win.store.userState).length === 0);
    failed.reconnect(); await failed.win.FoodMapApi.retry(); await tick();
    check('重试成功恢复连接', failed.win.FoodMapApi.connection.status === 'ready');
    check('存储被禁用仍可登录当前会话', (await failed.win.store.login('user1', '123456')).ok);
  } finally { failed.close(); }

  const restored = await fixture({ token: 'token-' + 'u1' });
  try { check('重开页面时从令牌恢复当前用户和私有状态', restored.win.store.userId === 'u1' && !!restored.win.store.userState.u1); }
  finally { restored.close(); }

  const f = await fixture();
  const { win, state } = f;
  try {
    check('游客快照不包含用户私有状态', Object.keys(win.store.userState).length === 0 && !win.store.users[0].username);
    await win.store.login('user1', '123456');
    check('登录后载入当前用户状态', win.store.userId === 'u1' && !!win.store.userState.u1);
    f.fail('/users/me/profile');
    const oldUser = JSON.stringify(win.store.me());
    const profile = await win.store.updateProfile({ nickname: '不应保存', profile: { cityId: 1 } });
    check('资料失败不改变本地昵称与偏好', !profile.ok && JSON.stringify(win.store.me()) === oldUser);
    f.fail('/favorites');
    const favorite = await win.store.toggleFavorite('restaurant', 'r1');
    check('收藏失败不改变收藏状态', !favorite.ok && !win.store.isFav('restaurant', 'r1'));
    f.fail(''); f.hold('/favorites');
    const beforeRequests = f.calls.filter(call => call.endpoint === '/favorites').length;
    const first = win.store.toggleFavorite('restaurant', 'r1');
    const duplicate = win.store.toggleFavorite('restaurant', 'r1');
    check('同一收藏动作在请求期间不会重复写入', first === duplicate && f.calls.filter(call => call.endpoint === '/favorites').length === beforeRequests + 1);
    f.release(); await first;
    check('收藏成功后同步后端状态', win.store.isFav('restaurant', 'r1'));
    const publish = Object.assign(win.Pages.Publish.data.call({ query: {} }), win.Pages.Publish.methods);
    publish.rv.restaurantId = 'r1'; publish.rv.content = '这是用于验证失败保留正文的完整点评内容。';
    Object.defineProperty(publish, 'contentLen', { get: () => publish.rv.content.trim().length });
    win.location.hash = '#/publish'; await tick();
    f.fail('/reviews');
    await publish.submitReview();
    check('点评发布失败保留正文并停留编辑页', !!publish.err && publish.rv.content.length > 10 && win.location.hash === '#/publish' && win.store.reviews.length === 0);
    f.fail(''); await publish.submitReview();
    check('点评成功使用服务端ID并进入详情页', win.store.reviews.some(review => review.id === 'rv-server') && publish.rv.content === '' && win.location.hash === '#/restaurants/r1');
    f.fail('/recommendations/restaurant/r1/feedback');
    await win.Pages.RestaurantDetail.methods.dislike.call({ id: 'r1' });
    check('推荐反馈失败保留详情页和原状态', win.location.hash === '#/restaurants/r1' && !win.store.isDisliked('restaurant', 'r1'));
    f.fail('/reviews/rv-server/likes');
    const liked = await win.store.toggleLikeReview('rv-server');
    check('点赞失败不改变点赞状态和数量', !liked.ok && !win.store.isLiked('review', 'rv-server') && win.store.reviews[0].likeCount === 0);
    f.fail('/recommendations/home');
    const home = Object.assign(win.Pages.Home.data(), win.Pages.Home.methods);
    home.loadRecommendations(); await tick();
    check('在线推荐失败明确降级热门榜', win.Pages.Home.computed.feed.call(home).strategy === 'fallback');
    f.fail(''); f.disconnectBootstrap();
    const savedWithoutRefresh = await win.store.updateProfile({ nickname: '服务端已保存' });
    check('写入后刷新失败保留页面并明确数据已保存', savedWithoutRefresh.ok && savedWithoutRefresh.msg.includes('已保存') && win.FoodMapApi.connection.status === 'ready');
    f.reconnect(); await win.FoodMapApi.refresh(false);
    check('随后刷新取得已保存资料且保留偏好', win.store.me().nickname === '服务端已保存' && win.store.me().profile.cuisines[0] === 'chuancai');
    f.fail('/users/me/profile', 401);
    await win.store.updateProfile({ nickname: '令牌失效' });
    check('会话失效清除用户与私有状态', win.store.userId === null && Object.keys(win.store.userState).length === 0);
    f.fail(''); await win.FoodMapApi.retry();
    await win.store.login('admin', '123456');
    f.fail('/admin/audits/review/rv-server');
    const audit = await win.store.audit('review', 'rv-server', true, '通过');
    check('审核失败保留待审状态与审核记录', !audit.ok && win.store.reviews[0].auditStatus === 'pending' && win.store.auditLogs.length === 0);
    const announcement = Object.assign(win.Pages.AdminAnnouncements.data(), win.Pages.AdminAnnouncements.methods);
    announcement.startEdit(null);
    Object.assign(announcement.form, { title: '测试公告', summary: '测试公告摘要', content: '测试公告正文' });
    f.fail('/admin/announcements'); await announcement.save(false);
    check('公告保存失败保留编辑表单和原列表', announcement.editing === 'new' && !!announcement.err && win.store.announcements.length === 0);
    f.fail(''); await announcement.save(false);
    check('公告保存成功以后端内容为准', announcement.editing === null && win.store.announcements[0].id === 'a-server');
    await win.store.logout();
    check('退出管理员立即清除草稿及用户私有状态', !win.store.announcements.length && !Object.keys(win.store.userState).length && win.store.users.every(user => !user.username));
    await win.store.login('merchant1', '123456');
    check('商家经营总览使用聚合打卡数', win.Pages.MerchantHome.computed.checkinCount.call({}) === 7);
    const merchant = Object.assign(win.Pages.MerchantRestaurant.data(), win.Pages.MerchantRestaurant.methods);
    merchant.startEdit(win.store.restaurants[0]); merchant.form.name = '未保存店名';
    f.fail('/merchant/restaurants/r1'); await merchant.save();
    check('商家保存失败保留表单且不篡改餐厅', merchant.editing === 'r1' && !!merchant.err && win.store.restaurants[0].name === state.RESTAURANTS[0].name);
    f.fail('');
    await win.store.login('user1', '123456');
    f.hold('/public/bootstrap');
    const pendingProfile = win.store.updateProfile({ nickname: '已保存但会话切换' });
    await tick();
    await win.store.logout();
    f.release();
    check('旧会话写入完成后不报告新会话成功', !(await pendingProfile).ok && win.store.userId === null);
    await win.store.login('user1', '123456');
    win.location.hash = '#/profile'; await tick();
    const oldVersion = win.FoodMapApi.sessionVersion;
    f.rejectSession(); await win.FoodMapApi.refresh(false); await tick();
    check('游客bootstrap使已失效会话更新并重新校验受保护路由', win.FoodMapApi.sessionVersion > oldVersion && win.store.userId === null && win.store.ui.showLogin);
    check('HTTP 页面执行未出现未处理脚本错误', f.errors.length === 0);
  } finally { f.close(); }
  console.log('\n结果：' + checks + '/' + checks + ' 通过');
}

main().catch(error => { console.error(error); process.exitCode = 1; });
