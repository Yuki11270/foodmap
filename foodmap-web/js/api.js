/* FoodMap HTTP 适配：仅 file:// 使用内置演示数据；HTTP 失败可重试。 */
(function () {
  'use strict';
  var online = /^https?:$/.test(window.location.protocol);
  var connection = Vue.reactive({ status: online ? 'loading' : 'offline', message: '' });
  var epoch = 0, refreshSequence = 0;
  var collections = { USERS: 'users', MERCHANTS: 'merchants', RESTAURANTS: 'restaurants', DISHES: 'dishes', REVIEWS: 'reviews', GUIDES: 'guides', ANNOUNCEMENTS: 'announcements', BEHAVIORS: 'behaviors', MERCHANT_APPS: 'merchantApps', AUDIT_LOGS: 'auditLogs', DISTRICTS: 'districts', CATEGORIES: 'categories' };

  function storage(action, key, value) {
    try { return window.localStorage[action](key, value); }
    catch (e) { return null; }
  }
  var accessToken = online ? storage('getItem', 'foodmap.accessToken') : null;
  var refreshToken = online ? storage('getItem', 'foodmap.refreshToken') : null;

  function clearTokens() {
    accessToken = refreshToken = null;
    storage('removeItem', 'foodmap.accessToken');
    storage('removeItem', 'foodmap.refreshToken');
  }

  function clearSnapshot() {
    var source = window.store || window.DB;
    Object.keys(collections).forEach(function (key) {
      var list = source[window.store ? collections[key] : key];
      if (Array.isArray(list)) list.splice(0, list.length);
    });
    var userState = window.store ? source.userState : source.USER_STATE;
    Object.keys(userState || {}).forEach(function (key) { delete userState[key]; });
    if (window.store) {
      window.store.userId = null;
      window.store.merchantStats = { checkinCount: 0 };
      Object.keys(window.store.ui.pending).forEach(function (key) { delete window.store.ui.pending[key]; });
    }
  }

  function userChanged() {
    window.dispatchEvent(new CustomEvent('foodmap:user-changed'));
  }

  async function request(path, options) {
    options = options || {};
    var multipart = options.body instanceof FormData;
    var headers = Object.assign(multipart ? {} : { 'Content-Type': 'application/json' }, options.headers || {});
    var token = accessToken;
    if (token) headers.Authorization = 'Bearer ' + token;
    var controller = new AbortController();
    var timer;
    try {
      var timeout = new Promise(function (_, reject) {
        timer = setTimeout(function () {
          controller.abort();
          reject(new Error('请求超时，请检查网络后重试'));
        }, 12000);
      });
      var result = await Promise.race([(async function () {
        var response = await fetch('/api' + path, Object.assign({}, options, { headers: headers, signal: controller.signal }));
        if (options.binary && response.ok) return { response: response, blob: await response.blob() };
        return { response: response, raw: await response.text() };
      })(), timeout]);
      var res = result.response, raw = result.raw, body = null;
      if (result.blob) return result.blob;
      if (raw) {
        try { body = JSON.parse(raw); }
        catch (e) { throw new Error('服务器返回内容无法识别，请确认后端已启动'); }
      }
      if (!res.ok || (body && body.code !== 0)) {
        var error = new Error((body && body.message) || ('请求失败（' + res.status + '）'));
        error.status = res.status;
        if (res.status === 401 && token && token === accessToken) {
          clearTokens(); epoch++; clearSnapshot();
          connection.status = 'error'; connection.message = '登录已失效，请重新连接并登录';
          userChanged();
        }
        throw error;
      }
      return body ? body.data : null;
    } catch (e) {
      if (e.name === 'AbortError') throw new Error('请求超时，请检查网络后重试');
      if (e instanceof TypeError) throw new Error('无法连接服务器，请确认服务已启动后重试');
      throw e;
    } finally { clearTimeout(timer); }
  }

  function saveTokens(data) {
    accessToken = data.accessToken; refreshToken = data.refreshToken;
    storage('setItem', 'foodmap.accessToken', accessToken);
    storage('setItem', 'foodmap.refreshToken', refreshToken);
  }

  function hydrate(snapshot) {
    if (!snapshot || !window.store) return;
    Object.keys(collections).forEach(function (key) {
      var list = window.store[collections[key]], incoming = snapshot[key] || [];
      list.splice.apply(list, [0, list.length].concat(incoming));
    });
    Object.keys(window.store.tags).forEach(function (key) { delete window.store.tags[key]; });
    Object.assign(window.store.tags, snapshot.TAGS || { taste: [], scene: [], facility: [], avoid: [] });
    Object.keys(window.store.userState).forEach(function (key) { delete window.store.userState[key]; });
    Object.assign(window.store.userState, snapshot.USER_STATE || {});
    if (snapshot.CITY) window.store.city = snapshot.CITY;
    if (snapshot.CITIES) window.store.cities = snapshot.CITIES;
    window.store.merchantStats = snapshot.MERCHANT_STATS || { checkinCount: 0 };
    window.store.userId = snapshot.__CURRENT_USER_ID || null;
  }

  async function refresh(loading) {
    if (!online) return null;
    var requestEpoch = epoch, sequence = ++refreshSequence;
    if (loading) { connection.status = 'loading'; connection.message = ''; }
    try {
      var snapshot = await request('/public/bootstrap');
      if (requestEpoch !== epoch || sequence !== refreshSequence) return null;
      if (!snapshot || !Array.isArray(snapshot.USERS) || !Array.isArray(snapshot.RESTAURANTS)) throw new Error('初始化数据不完整，请重新连接');
      var sessionLost = accessToken && !snapshot.__CURRENT_USER_ID;
      if (sessionLost) { clearTokens(); epoch++; clearSnapshot(); }
      hydrate(snapshot);
      connection.status = 'ready'; connection.message = '';
      if (sessionLost) userChanged();
      return snapshot;
    } catch (e) {
      if (loading && requestEpoch === epoch && sequence === refreshSequence) {
        connection.status = 'error'; connection.message = e.message;
      }
      throw e;
    }
  }

  async function authenticate(path, payload) {
    var requestEpoch = epoch;
    var data = await request(path, { method: 'POST', body: JSON.stringify(payload) });
    if (requestEpoch !== epoch) throw new Error('会话已切换，请重新登录');
    saveTokens(data); epoch++; clearSnapshot();
    await refresh(true);
    if (!window.store || !window.store.me()) throw new Error('登录状态未恢复，请重新连接并登录');
    return data;
  }

  async function endSession() {
    clearTokens(); epoch++;
    if (!online) return null;
    clearSnapshot(); userChanged();
    try { var snapshot = await refresh(true); userChanged(); return snapshot; }
    catch (e) { return null; }
  }

  async function logout(all) {
    var version = epoch;
    if (online && accessToken) {
      try { await request(all ? '/auth/logout-all' : '/auth/logout', { method: 'POST' }); }
      catch (e) { if (e.status !== 401) throw e; }
    }
    if (version !== epoch && accessToken) throw new Error('会话已切换，原会话已退出');
    return endSession();
  }

  if (online) clearSnapshot();
  var ready = online ? refresh(true).catch(function () { return null; }) : Promise.resolve(null);
  window.FoodMapApi = {
    get online() { return online; },
    get sessionVersion() { return epoch; },
    connection: connection, ready: ready, request: request, hydrate: hydrate, refresh: refresh,
    retry: async function () {
      try { var snapshot = await refresh(true); userChanged(); return snapshot; }
      catch (e) { return null; }
    },
    login: function (username, password) { return authenticate('/auth/login', { username: username, password: password }); },
    register: function (payload) { return authenticate('/auth/register', payload); },
    logout: logout,
    upload: async function (file) {
      if (!online) throw new Error('请启动后端并通过 HTTP 访问后上传图片');
      var version = epoch, form = new FormData();
      form.append('file', file);
      var result = await request('/uploads', { method: 'POST', body: form });
      if (version !== epoch) throw new Error('会话已切换，请重新选择图片');
      return result;
    },
    mediaBlob: function (url) {
      if (!/^\/api\/uploads\/[a-zA-Z0-9-]+$/.test(url)) return Promise.reject(new Error('图片地址无效'));
      return request(url.slice(4), { binary: true });
    },
    deleteUpload: function (url) {
      if (!/^\/api\/uploads\/[a-zA-Z0-9-]+$/.test(url)) return Promise.resolve(null);
      return request(url.slice(4), { method: 'DELETE' });
    },
    recommendHome: function () { return request('/recommendations/home'); },
    changePassword: async function (currentPassword, newPassword) {
      var version = epoch;
      await request('/users/me/password', { method: 'PUT', body: JSON.stringify({ currentPassword: currentPassword, newPassword: newPassword }) });
      if (version !== epoch) throw new Error('密码已修改，会话已切换，请重新确认登录状态');
      await endSession();
    },
    send: function (path, method, data) {
      if (!online) return Promise.resolve(null);
      return request(path, { method: method || 'POST', body: data == null ? undefined : JSON.stringify(data) });
    }
  };
})();
