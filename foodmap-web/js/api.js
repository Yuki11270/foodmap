/* FoodMap 后端适配层：HTTP 运行时接真实 API，file:// 离线时保持原 Mock。 */
(function () {
  'use strict';
  var online = /^https?:$/.test(window.location.protocol);
  var accessToken = online ? localStorage.getItem('foodmap.accessToken') : null;
  var refreshToken = online ? localStorage.getItem('foodmap.refreshToken') : null;

  async function request(path, options) {
    options = options || {};
    var headers = Object.assign({ 'Content-Type': 'application/json' }, options.headers || {});
    if (accessToken) headers.Authorization = 'Bearer ' + accessToken;
    var res = await fetch('/api' + path, Object.assign({}, options, { headers: headers }));
    var raw = await res.text();
    var body = null;
    if (raw) {
      try { body = JSON.parse(raw); }
      catch (e) { throw new Error('服务器返回内容无法识别'); }
    }
    if (!res.ok) throw new Error((body && body.message) || ('请求失败 ' + res.status));
    if (!body) return null;
    if (body.code !== 0) throw new Error(body.message || ('请求失败 ' + res.status));
    return body.data;
  }

  function saveTokens(data) {
    accessToken = data.accessToken; refreshToken = data.refreshToken;
    localStorage.setItem('foodmap.accessToken', accessToken);
    localStorage.setItem('foodmap.refreshToken', refreshToken);
  }

  function hydrate(snapshot) {
    if (!snapshot || !window.store) return;
    var map = { USERS: 'users', MERCHANTS: 'merchants', RESTAURANTS: 'restaurants', DISHES: 'dishes', REVIEWS: 'reviews', GUIDES: 'guides', PROMOTIONS: 'promotions', ANNOUNCEMENTS: 'announcements', BEHAVIORS: 'behaviors', MERCHANT_APPS: 'merchantApps', AUDIT_LOGS: 'auditLogs', DISTRICTS: 'districts', CATEGORIES: 'categories' };
    Object.keys(map).forEach(function (key) {
      if (Array.isArray(snapshot[key])) window.store[map[key]].splice.apply(window.store[map[key]], [0, window.store[map[key]].length].concat(snapshot[key]));
    });
    if (snapshot.TAGS) Object.keys(snapshot.TAGS).forEach(function (k) { window.store.tags[k] = snapshot.TAGS[k]; });
    if (snapshot.USER_STATE) {
      Object.keys(window.store.userState).forEach(function (k) { delete window.store.userState[k]; });
      Object.assign(window.store.userState, snapshot.USER_STATE);
    }
    if (snapshot.CITY) window.store.city = snapshot.CITY;
    if (snapshot.__CURRENT_USER_ID) window.store.userId = snapshot.__CURRENT_USER_ID;
  }

  var ready = online ? request('/public/bootstrap').then(async function (snapshot) {
    if (accessToken) {
      try { snapshot.__CURRENT_USER_ID = (await request('/users/me')).id; }
      catch (e) { accessToken = refreshToken = null; localStorage.removeItem('foodmap.accessToken'); localStorage.removeItem('foodmap.refreshToken'); }
    }
    return snapshot;
  }).catch(function (e) { online = false; console.warn('FoodMap API 不可用，使用内置演示数据：', e.message); return null; }) : Promise.resolve(null);
  window.FoodMapApi = {
    get online() { return online; }, ready: ready, request: request, hydrate: hydrate,
    login: async function (username, password) { var d = await request('/auth/login', { method: 'POST', body: JSON.stringify({ username: username, password: password }) }); saveTokens(d); return d; },
    register: async function (payload) { var d = await request('/auth/register', { method: 'POST', body: JSON.stringify(payload) }); saveTokens(d); return d; },
    logout: function () { accessToken = refreshToken = null; try { localStorage.removeItem('foodmap.accessToken'); localStorage.removeItem('foodmap.refreshToken'); } catch (e) { /* file:// 或隐私模式下 localStorage 不可用，忽略 */ } },
    recommendHome: function () { return request('/recommendations/home'); },
    changePassword: function (currentPassword, newPassword) { return request('/users/me/password', { method: 'PUT', body: JSON.stringify({ currentPassword: currentPassword, newPassword: newPassword }) }); },
    redeemCoupon: function (code) { return request('/merchant/coupons/redeem', { method: 'POST', body: JSON.stringify({ code: code }) }); },
    send: function (path, method, data) { if (!online) return Promise.resolve(null); return request(path, { method: method || 'POST', body: data == null ? undefined : JSON.stringify(data) }).catch(function (e) { if (window.store) window.store.toast('同步失败：' + e.message); return null; }); }
  };
})();
