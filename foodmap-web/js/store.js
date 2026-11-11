/* ============================================================
 * FoodMap 响应式状态与业务动作
 * 约定：组件内数据访问一律走 store.*（保证响应式追踪）；
 *       store 上的方法直接读写响应式数据，computed 属性无需 .value。
 * ============================================================ */
(function () {
  'use strict';
  var DB = window.DB;
  var DAY = 24 * 3600 * 1000;
  var pendingWrites = {};

  function online() { return !!(window.FoodMapApi && window.FoodMapApi.online); }

  function blankUserState() {
    return { favorites: { restaurant: [], dish: [], guide: [] }, likes: { review: [], guide: [] }, dislikes: [], checkins: [], history: [] };
  }

  function notifyRecommendationsChanged(reason) {
    window.dispatchEvent(new CustomEvent('foodmap:recommendations-changed', { detail: { reason: reason || 'interaction' } }));
  }

  var store = Vue.reactive({
    /* ---------- 会话 ---------- */
    userId: null,

    /* ---------- 响应式数据（引用 DB，深度代理） ---------- */
    users: DB.USERS,
    merchants: DB.MERCHANTS,
    restaurants: DB.RESTAURANTS,
    dishes: DB.DISHES,
    reviews: DB.REVIEWS,
    guides: DB.GUIDES,
    announcements: DB.ANNOUNCEMENTS,
    behaviors: DB.BEHAVIORS,
    userState: DB.USER_STATE,
    merchantApps: DB.MERCHANT_APPS,
    auditLogs: DB.AUDIT_LOGS,
    districts: DB.DISTRICTS,
    categories: DB.CATEGORIES,
    tags: DB.TAGS,
    city: DB.CITY,
    cities: DB.CITIES,
    merchantStats: { checkinCount: 0 },

    ui: { showLogin: false, loginMode: 'login', returnTo: null, showMerchantApply: false, toast: null, pending: {} },

    /* 在线写入以服务端响应为准；相同动作在完成前复用同一请求。 */
    write: function (key, path, method, payload, message, behaviors) {
      var self = this, api = window.FoodMapApi, version = api.sessionVersion;
      var pendingId = version + ':' + key;
      if (pendingWrites[pendingId]) return pendingWrites[pendingId];
      self.ui.pending[key] = true;
      pendingWrites[pendingId] = (async function () {
        try {
          var saved = await api.send(path, method, payload);
          if (version !== api.sessionVersion) return { ok: false, msg: '会话已切换，请重新查看当前数据' };
          var syncMessage = '';
          for (var behavior of (behaviors || [])) {
            try { await api.send('/behaviors', 'POST', behavior); }
            catch (e) { syncMessage = '已保存，推荐行为同步失败，请刷新后查看'; break; }
          }
          if (version !== api.sessionVersion) return { ok: false, msg: '会话已失效，请重新登录' };
          try { await api.refresh(false); }
          catch (e) { syncMessage = '已保存，但最新数据加载失败，请刷新页面查看'; }
          if (version !== api.sessionVersion) return { ok: false, msg: '会话已切换，请重新查看当前数据' };
          if (message || syncMessage) self.toast(syncMessage || message);
          notifyRecommendationsChanged(key);
          return { ok: true, data: saved, msg: syncMessage };
        } catch (e) {
          self.toast(e.message);
          return { ok: false, msg: e.message };
        } finally {
          if (version === api.sessionVersion) delete self.ui.pending[key];
          delete pendingWrites[pendingId];
        }
      })();
      return pendingWrites[pendingId];
    },

    /* ================= 会话与账号 ================= */
    me: function () { return this.users.find(function (u) { return u.id === store.userId; }) || null; },
    isLoggedIn: function () { return !!this.me(); },
    isAdmin: function () { var m = this.me(); return !!m && m.role === 'admin'; },
    isMerchant: function () { var m = this.me(); return !!m && m.role === 'merchant'; },

    publishedAnnouncements: function () {
      var now = Date.now();
      return this.announcements.filter(function (a) {
        return a.status === 'published' && (!a.publishAt || a.publishAt <= now) && (!a.expireAt || a.expireAt > now);
      }).slice().sort(function (a, b) {
        if (!!a.pinned !== !!b.pinned) return a.pinned ? -1 : 1;
        return (b.publishAt || b.createdAt || 0) - (a.publishAt || a.createdAt || 0);
      });
    },

    announcementType: function (type) {
      return ({ new_store: '新店开张', new_product: '商品上新', event: '主题活动', service: '服务通知' })[type] || '平台公告';
    },

    finishLoginNavigation: function (user) {
      var returnTo = this.ui.returnTo;
      this.ui.returnTo = null;
      var targetHash = user.role === 'merchant' ? '#/merchant' : user.role === 'admin' ? '#/admin' : (returnTo ? '#' + returnTo : '#/');
      if (window.location.hash !== targetHash) window.location.hash = targetHash;
      window.dispatchEvent(new CustomEvent('foodmap:user-changed', { detail: { userId: user.id } }));
    },

    login: function (username, password) {
      if (window.FoodMapApi && window.FoodMapApi.online) {
        var self = this;
        return window.FoodMapApi.login(username, password).then(function (data) {
          var u = self.me() || data.user;
          self.ui.showLogin = false; self.toast('欢迎回来，' + u.nickname);
          self.finishLoginNavigation(u);
          return { ok: true, user: u };
        }).catch(function (e) { return { ok: false, msg: e.message }; });
      }
      var u = this.users.find(function (x) { return x.username === username; });
      if (!u || u.password !== password) return { ok: false, msg: '用户名或密码错误' };
      if (u.status === 'disabled') return { ok: false, msg: '账号已被禁用，请联系平台' };
      this.userId = u.id;
      this.ui.showLogin = false;
      this.toast('欢迎回来，' + u.nickname);
      this.finishLoginNavigation(u);
      return { ok: true };
    },

    register: function (payload) {
      if (window.FoodMapApi && window.FoodMapApi.online) {
        var self = this;
        return window.FoodMapApi.register(payload).then(function (data) {
          self.ui.showLogin = false; self.toast('注册成功，已为你生成冷启动推荐'); self.finishLoginNavigation(data.user); return { ok: true, user: data.user };
        }).catch(function (e) { return { ok: false, msg: e.message }; });
      }
      if (this.users.some(function (x) { return x.username === payload.username; })) {
        return { ok: false, msg: '用户名已存在' };
      }
      var id = 'u' + (++DB._seq.user);
      var user = {
        id: id, username: payload.username, password: payload.password,
        nickname: payload.nickname || payload.username, avatar: '🙂', role: 'user', status: 'active',
        gender: 'unknown', handle: 'fm_' + Math.random().toString(36).slice(2, 8),
        profile: {
          cityId: 1, districts: [payload.district || 'wenhui'],
          priceMin: payload.priceMin, priceMax: payload.priceMax,
          cuisines: (payload.cuisines || []).slice(), tastes: (payload.tastes || []).slice(),
          avoids: (payload.avoids || []).slice()
        }
      };
      this.users.push(user);
      this.userState[id] = blankUserState();
      this.userId = id;
      this.ui.showLogin = false;
      this.toast('注册成功，已为你生成冷启动推荐');
      this.finishLoginNavigation(user);
      return { ok: true, user: user };
    },

    finishLogout: function () {
      this.userId = null;
      var currentPath = (window.location.hash || '#/').split('?')[0];
      if (currentPath.indexOf('#/merchant') === 0 || currentPath.indexOf('#/admin') === 0 || currentPath === '#/profile' || currentPath === '#/publish') {
        window.location.hash = '#/';
      }
      window.dispatchEvent(new CustomEvent('foodmap:user-changed', { detail: { userId: null } }));
    },

    logout: function (all) {
      var self = this;
      if (!online()) { this.finishLogout(); this.toast('已退出登录'); return Promise.resolve({ ok: true }); }
      if (this.ui.pending.logout) return this.ui.pending.logout;
      var pending = window.FoodMapApi.logout(all).then(function () {
        self.finishLogout(); self.toast(all ? '已退出所有设备，请重新登录' : '已退出登录');
        return { ok: true };
      }).catch(function (e) { self.toast(e.message); return { ok: false, msg: e.message }; })
        .finally(function () { delete self.ui.pending.logout; });
      this.ui.pending.logout = pending;
      return pending;
    },

    updateProfile: function (patch) {
      var m = this.me();
      if (!m) return Promise.resolve({ ok: false, msg: '请先登录' });
      if (online()) return this.write('profile', '/users/me/profile', 'PUT', patch);
      if (patch.nickname != null) m.nickname = patch.nickname;
      if (patch.avatar != null) m.avatar = patch.avatar;
      if (patch.gender != null) m.gender = patch.gender;
      if (patch.profile != null) {
        if (!m.profile) m.profile = {};
        var p = patch.profile;
        for (var k in p) { if (Object.prototype.hasOwnProperty.call(p, k)) m.profile[k] = p[k]; }
      }
      if (patch.profile != null) notifyRecommendationsChanged('profile');
      return Promise.resolve({ ok: true, user: m });
    },

    requireLogin: function () {
      if (this.isLoggedIn()) return true;
      this.ui.loginMode = 'login';
      this.ui.showLogin = true;
      return false;
    },

    toast: function (msg) {
      var ui = this.ui;
      ui.toast = msg;
      clearTimeout(ui._toastTimer);
      ui._toastTimer = setTimeout(function () { ui.toast = null; }, 2200);
    },

    /* ================= 当前用户状态 ================= */
    ud: function () {
      var m = this.me();
      if (!m) return null;
      if (!this.userState[m.id]) this.userState[m.id] = blankUserState();
      return this.userState[m.id];
    },
    isFav: function (type, id) {
      var ud = this.ud();
      return !!(ud && ud.favorites[type] && ud.favorites[type].indexOf(id) >= 0);
    },
    isLiked: function (type, id) {
      var ud = this.ud();
      return !!(ud && ud.likes[type] && ud.likes[type].indexOf(id) >= 0);
    },
    isDisliked: function (type, id) {
      var ud = this.ud();
      return !!(ud && ud.dislikes.some(function (d) { return d.type === type && d.id === id; }));
    },
    hasCheckedIn: function (rid) {
      var ud = this.ud();
      return !!(ud && ud.checkins.indexOf(rid) >= 0);
    },
    /* ================= 行为记录（§7.2） ================= */
    recordBehavior: function (itemType, itemId, action, rating, notify) {
      var m = this.me();
      if (!m) return Promise.resolve(null);
      if (online()) {
        var self = this, uid = m.id;
        var behavior = { itemType: itemType, itemId: itemId, action: action, rating: rating || null };
        return window.FoodMapApi.send('/behaviors', 'POST', behavior).then(function () {
          if (self.userId !== uid) return;
          self.behaviors.push(Object.assign({ userId: uid, at: Date.now() }, behavior));
          if (notify !== false) notifyRecommendationsChanged(action);
        }).catch(function (e) { self.toast('行为记录未保存：' + e.message); });
      }
      this.behaviors.push({ userId: m.id, itemType: itemType, itemId: itemId, action: action, rating: rating || null, at: Date.now() });
      var sync = window.FoodMapApi ? window.FoodMapApi.send('/behaviors', 'POST', { itemType: itemType, itemId: itemId, action: action, rating: rating || null }) : Promise.resolve(null);
      if (notify !== false) sync.then(function () { notifyRecommendationsChanged(action); });
      return sync;
    },
    recordView: function (itemType, itemId, title) {
      var m = this.me();
      var sync = this.recordBehavior(itemType, itemId, 'view');
      if (online()) return sync;
      if (m) {
        var ud = this.ud();
        ud.history.unshift({ type: itemType, id: itemId, title: title, at: Date.now() });
        if (ud.history.length > 50) ud.history.pop();
      }
    },

    /* ================= 互动动作（幂等） ================= */
    toggleFavorite: function (type, id) {
      if (!this.requireLogin()) return false;
      if (online()) {
        var adding = !this.isFav(type, id);
        return this.write('favorite:' + type + ':' + id, '/favorites', adding ? 'POST' : 'DELETE', { type: type, id: id }, adding ? '已收藏' : '已取消收藏', adding ? [{ itemType: type, itemId: id, action: 'favorite' }] : []);
      }
      var ud = this.ud();
      var arr = ud.favorites[type];
      var idx = arr.indexOf(id);
      if (idx >= 0) {
        arr.splice(idx, 1);
        var removeSync = window.FoodMapApi ? window.FoodMapApi.send('/favorites', 'DELETE', { type: type, id: id }) : Promise.resolve(null);
        removeSync.then(function () { notifyRecommendationsChanged('favorite'); });
        this.toast('已取消收藏');
        return false;
      }
      arr.push(id);
      var favoriteSync = window.FoodMapApi ? window.FoodMapApi.send('/favorites', 'POST', { type: type, id: id }) : Promise.resolve(null);
      var favoriteBehaviorSync = this.recordBehavior(type, id, 'favorite', null, false);
      Promise.all([favoriteSync, favoriteBehaviorSync]).then(function () { notifyRecommendationsChanged('favorite'); });
      this.toast('已收藏');
      return true;
    },

    toggleLikeReview: function (reviewId) {
      if (!this.requireLogin()) return false;
      if (online()) {
        var adding = !this.isLiked('review', reviewId);
        return this.write('like:review:' + reviewId, '/reviews/' + reviewId + '/likes', adding ? 'POST' : 'DELETE', null, '', adding ? [{ itemType: 'review', itemId: reviewId, action: 'like' }] : []);
      }
      var ud = this.ud();
      var rv = this.reviews.find(function (r) { return r.id === reviewId; });
      if (!rv) return false;
      var arr = ud.likes.review;
      var idx = arr.indexOf(reviewId);
      if (idx >= 0) {
        arr.splice(idx, 1);
        rv.likeCount = Math.max(0, rv.likeCount - 1);
        if (window.FoodMapApi) window.FoodMapApi.send('/reviews/' + reviewId + '/likes', 'DELETE');
        return false;
      }
      arr.push(reviewId);
      rv.likeCount++;
      if (window.FoodMapApi) window.FoodMapApi.send('/reviews/' + reviewId + '/likes', 'POST');
      this.recordBehavior('review', reviewId, 'like');
      return true;
    },

    toggleLikeGuide: function (guideId) {
      if (!this.requireLogin()) return false;
      if (online()) {
        var adding = !this.isLiked('guide', guideId);
        return this.write('like:guide:' + guideId, '/guides/' + guideId + '/likes', adding ? 'POST' : 'DELETE', null, '', adding ? [{ itemType: 'guide', itemId: guideId, action: 'like' }] : []);
      }
      var ud = this.ud();
      var g = this.guides.find(function (x) { return x.id === guideId; });
      if (!g) return false;
      var arr = ud.likes.guide;
      var idx = arr.indexOf(guideId);
      if (idx >= 0) {
        arr.splice(idx, 1);
        g.likeCount = Math.max(0, g.likeCount - 1);
        if (window.FoodMapApi) window.FoodMapApi.send('/guides/' + guideId + '/likes', 'DELETE');
        return false;
      }
      arr.push(guideId);
      g.likeCount++;
      if (window.FoodMapApi) window.FoodMapApi.send('/guides/' + guideId + '/likes', 'POST');
      this.recordBehavior('guide', guideId, 'like');
      return true;
    },

    /* 不感兴趣（FR-A06）：即时隐藏 + 负反馈 */
    dislike: function (type, id) {
      if (!this.requireLogin()) return false;
      if (online()) return this.write('dislike:' + type + ':' + id, '/recommendations/' + type + '/' + id + '/feedback', 'POST', { action: 'dislike' }, '已减少此类推荐', [{ itemType: type, itemId: id, action: 'dislike' }]);
      var ud = this.ud();
      if (this.isDisliked(type, id)) return true;
      ud.dislikes.push({ type: type, id: id, at: Date.now() });
      // 同步移除收藏状态
      ['restaurant', 'dish'].forEach(function (t) {
        var arr = ud.favorites[t];
        var i = arr.indexOf(id);
        if (i >= 0) arr.splice(i, 1);
      });
      var dislikeBehaviorSync = this.recordBehavior(type, id, 'dislike', null, false);
      var feedbackSync = window.FoodMapApi ? window.FoodMapApi.send('/recommendations/' + type + '/' + id + '/feedback', 'POST', { action: 'dislike' }) : Promise.resolve(null);
      Promise.all([dislikeBehaviorSync, feedbackSync]).then(function () { notifyRecommendationsChanged('dislike'); });
      this.toast('已减少此类推荐');
      return true;
    },

    checkin: function (rid) {
      if (!this.requireLogin()) return false;
      if (online()) {
        if (this.hasCheckedIn(rid)) { this.toast('已打卡过该餐厅'); return Promise.resolve({ ok: true }); }
        return this.write('checkin:' + rid, '/restaurants/' + rid + '/checkins', 'POST', null, '打卡成功', [{ itemType: 'restaurant', itemId: rid, action: 'checkin' }]);
      }
      var ud = this.ud();
      if (ud.checkins.indexOf(rid) >= 0) { this.toast('已打卡过该餐厅'); return false; }
      ud.checkins.push(rid);
      var checkinSync = window.FoodMapApi ? window.FoodMapApi.send('/restaurants/' + rid + '/checkins', 'POST') : Promise.resolve(null);
      var checkinBehaviorSync = this.recordBehavior('restaurant', rid, 'checkin', null, false);
      Promise.all([checkinSync, checkinBehaviorSync]).then(function () { notifyRecommendationsChanged('checkin'); });
      this.toast('打卡成功');
      return true;
    },

    updateReview: async function (reviewId, payload) {
      if (online()) return this.write('review:' + reviewId, '/reviews/' + reviewId, 'PUT', payload);
      var rv = this.reviews.find(function (x) { return x.id === reviewId; }); if (!rv) return { ok:false,msg:'点评不存在' };
      try { var saved = window.FoodMapApi && window.FoodMapApi.online ? await window.FoodMapApi.request('/reviews/' + reviewId, { method:'PUT', body:JSON.stringify(payload) }) : Object.assign(rv,payload,{auditStatus:'pending'}); Object.assign(rv,saved); return {ok:true}; }
      catch(e){ return {ok:false,msg:e.message}; }
    },
    deleteReview: async function (reviewId) {
      if (online()) return this.write('review:' + reviewId, '/reviews/' + reviewId, 'DELETE');
      try { if(window.FoodMapApi&&window.FoodMapApi.online) await window.FoodMapApi.request('/reviews/'+reviewId,{method:'DELETE'}); var i=this.reviews.findIndex(function(x){return x.id===reviewId;}); if(i>=0)this.reviews.splice(i,1); return {ok:true}; }
      catch(e){return {ok:false,msg:e.message};}
    },
    changePassword: async function (currentPassword,newPassword) {
      try {
        if (online()) await window.FoodMapApi.changePassword(currentPassword, newPassword);
        else {
          if (!this.me() || this.me().password !== currentPassword) return { ok: false, msg: '当前密码不正确' };
          this.me().password = newPassword;
        }
        this.finishLogout(); return { ok: true };
      }
      catch(e){return {ok:false,msg:e.message};}
    },
    /* ================= 查询辅助 ================= */
    restaurantById: function (id) { return this.restaurants.find(function (r) { return r.id === id; }); },
    dishById: function (id) { return this.dishes.find(function (d) { return d.id === id; }); },
    guideById: function (id) { return this.guides.find(function (g) { return g.id === id; }); },
    userById: function (id) { return this.users.find(function (u) { return u.id === id; }); },
    /* 对外展示的用户名：优先用户自带 handle，否则由 id 确定性生成（避免暴露登录名 user1 等） */
    handleOf: function (u) {
      if (!u) return '';
      if (u.handle) return u.handle;
      var s = String(u.id || u.username || 'x'), h = 5381;
      for (var i = 0; i < s.length; i++) h = (((h << 5) + h) + s.charCodeAt(i)) >>> 0;
      return 'fm_' + h.toString(36);
    },
    categoryById: function (id) { return this.categories.find(function (c) { return c.id === id; }); },
    categoryName: function (id) { var c = this.categoryById(id); return c ? c.name : id; },
    categoryEmoji: function (id) { var c = this.categoryById(id); return c ? c.emoji : '🍽️'; },
    districtName: function (id) {
      var d = this.districts.find(function (x) { return x.id === id; });
      return d ? d.name : id;
    },
    cityById: function (id) {
      var c = this.cities.find(function (x) { return x.id === id; });
      return c || null;
    },
    dishesOf: function (rid) {
      return this.dishes.filter(function (d) { return d.restaurantId === rid && d.status === 'on'; });
    },
    approvedReviewsOf: function (rid) {
      return this.reviews.filter(function (r) { return r.restaurantId === rid && r.auditStatus === 'approved'; });
    },
    approvedReviewsOfDish: function (did) {
      return this.reviews.filter(function (r) { return r.dishId === did && r.auditStatus === 'approved'; });
    },
    approvedGuidesOf: function (rid) {
      return this.guides.filter(function (g) { return g.auditStatus === 'approved' && g.restaurantIds.indexOf(rid) >= 0; });
    },
    openRestaurants: function () {
      return this.restaurants.filter(function (r) { return r.status === 'open'; });
    },

    /* 贝叶斯加权评分：基准分先验 + 审核通过点评（§9.1 聚合约束） */
    ratingOf: function (rid) {
      var r = this.restaurantById(rid);
      if (!r) return 0;
      var rvs = this.approvedReviewsOf(rid);
      var PRIOR_W = 8;
      if (r.baseRating == null && rvs.length === 0) return null;
      var sum = (r.baseRating || 0) * PRIOR_W;
      var n = r.baseRating != null ? PRIOR_W : 0;
      rvs.forEach(function (rv) { sum += rv.rating; n++; });
      return Math.round((sum / n) * 10) / 10;
    },
    reviewCountOf: function (rid) { return this.approvedReviewsOf(rid).length; },

    /* 距离（Haversine，§7.5） */
    userCoord: function () {
      var m = this.me();
      var did = (m && m.profile && (m.profile.districts || [])[0]) || 'wenhui';
      var d = this.districts.find(function (x) { return x.id === did; }) || this.districts[0] || { lng: 120.155, lat: 30.274, name: '杭州市' };
      return { lng: d.lng, lat: d.lat, name: d.name };
    },
    haversine: function (lng1, lat1, lng2, lat2) {
      var rad = Math.PI / 180;
      var R = 6371000;
      var dLat = (lat2 - lat1) * rad, dLng = (lng2 - lng1) * rad;
      var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
      return 2 * R * Math.asin(Math.sqrt(a));
    },
    distanceOf: function (rid) {
      var r = this.restaurantById(rid);
      if (!r) return 0;
      var c = this.userCoord();
      return Math.round(this.haversine(c.lng, c.lat, r.lng, r.lat));
    },
    fmtDistance: function (m) {
      return m < 1000 ? m + 'm' : (m / 1000).toFixed(1) + 'km';
    },

    /* ================= 发布（§5.3，默认待审核） ================= */
    publishReview: function (payload) {
      if (!this.requireLogin()) return null;
      if (online()) {
        var behaviors = [{ itemType: 'restaurant', itemId: payload.restaurantId, action: 'review' }, { itemType: 'restaurant', itemId: payload.restaurantId, action: 'rating', rating: payload.rating }];
        if (payload.dishId) behaviors.push({ itemType: 'dish', itemId: payload.dishId, action: 'review' }, { itemType: 'dish', itemId: payload.dishId, action: 'rating', rating: payload.rating });
        return this.write('publish:review', '/reviews', 'POST', payload, '点评已提交，审核通过后公开展示', behaviors);
      }
      var id = 'rv' + (++DB._seq.review);
      var rv = {
        id: id, userId: this.me().id, restaurantId: payload.restaurantId, dishId: payload.dishId || null,
        rating: payload.rating, content: payload.content,
        perCapita: payload.perCapita || null, partySize: payload.partySize || null, mealTime: payload.mealTime || null,
        imageUrls: (payload.imageUrls || []).slice(), images: (payload.imageUrls || []).length, auditStatus: 'pending', likeCount: 0, createdAt: Date.now(), reply: null
      };
      this.reviews.unshift(rv);
      if (window.FoodMapApi) window.FoodMapApi.send('/reviews', 'POST', payload).then(function (saved) { if (saved) Object.assign(rv, saved); });
      this.recordBehavior('restaurant', payload.restaurantId, 'review');
      this.recordBehavior('restaurant', payload.restaurantId, 'rating', payload.rating);
      if (payload.dishId) {
        this.recordBehavior('dish', payload.dishId, 'review');
        this.recordBehavior('dish', payload.dishId, 'rating', payload.rating);
      }
      this.toast('点评已提交，审核通过后公开展示');
      return rv;
    },

    publishGuide: function (payload) {
      if (!this.requireLogin()) return null;
      if (online()) return this.write('publish:guide', '/guides', 'POST', payload, '攻略已提交，审核通过后公开展示');
      var id = 'g' + (++DB._seq.guide);
      var g = {
        id: id, userId: this.me().id, title: payload.title, content: payload.content,
        coverEmoji: payload.coverEmoji || '📝', hue: payload.hue || 200,
        imageUrls: (payload.imageUrls || []).slice(), coverImage: payload.coverImage || '',
        tags: (payload.tags || []).slice(), restaurantIds: (payload.restaurantIds || []).slice(),
        viewCount: 0, likeCount: 0, auditStatus: 'pending', createdAt: Date.now()
      };
      this.guides.unshift(g);
      if (window.FoodMapApi) window.FoodMapApi.send('/guides', 'POST', payload).then(function (saved) { if (saved) Object.assign(g, saved); });
      this.toast('攻略已提交，审核通过后公开展示');
      return g;
    },

    /* 商家回复点评（FR-C03） */
    replyReview: function (reviewId, content) {
      var m = this.me();
      if (!m || m.role !== 'merchant') return { ok: false, msg: '仅商家可回复' };
      var rv = this.reviews.find(function (r) { return r.id === reviewId; });
      if (!rv) return { ok: false, msg: '点评不存在' };
      var rest = this.restaurantById(rv.restaurantId);
      if (!rest || rest.merchantId !== m.merchantId) return { ok: false, msg: '不能回复其他商家的点评' };
      if (online()) return this.write('reply:' + reviewId, '/merchant/reviews/' + reviewId + '/replies', 'POST', { content: content }, '回复成功');
      rv.reply = { merchantId: m.merchantId, content: content, at: Date.now() };
      if (window.FoodMapApi) window.FoodMapApi.send('/merchant/reviews/' + reviewId + '/replies', 'POST', { content: content });
      this.toast('回复成功');
      return { ok: true };
    },

    /* ================= 商家入驻（FR-B07） ================= */
    submitMerchantApp: function (payload) {
      if (!this.requireLogin()) return null;
      if (online()) return this.write('merchant-application', '/merchant-applications', 'POST', payload, '入驻申请已提交，等待平台审核');
      var m = this.me();
      if (m.role === 'merchant') { this.toast('你已是商家'); return null; }
      var id = 'ma' + (++DB._seq.merchantApp);
      var app = {
        id: id, userId: m.id, name: payload.name, phone: payload.phone,
        category: payload.category, license: payload.license,
        status: 'pending', createdAt: Date.now()
      };
      this.merchantApps.push(app);
      if (window.FoodMapApi) window.FoodMapApi.send('/merchant-applications', 'POST', payload).then(function (saved) { if (saved) Object.assign(app, saved); });
      this.toast('入驻申请已提交，等待平台审核');
      return app;
    },

    /* ================= 审核（FR-B04） ================= */
    pendingAudits: function () {
      var list = [];
      var self = this;
      this.reviews.filter(function (r) { return r.auditStatus === 'pending'; }).forEach(function (r) {
        list.push({ type: 'review', typeName: '点评', id: r.id, title: '点评 · ' + (self.restaurantById(r.restaurantId) || {}).name, summary: r.content.slice(0, 60), ref: r });
      });
      this.guides.filter(function (g) { return g.auditStatus === 'pending'; }).forEach(function (g) {
        list.push({ type: 'guide', typeName: '攻略', id: g.id, title: '攻略 · ' + g.title, summary: g.content.slice(0, 60), ref: g });
      });
      this.restaurants.filter(function (r) { return r.status === 'pending'; }).forEach(function (r) {
        list.push({ type: 'restaurant', typeName: '餐厅', id: r.id, title: '餐厅 · ' + r.name, summary: r.address, ref: r });
      });
      this.dishes.filter(function (d) { return d.status === 'pending'; }).forEach(function (d) {
        list.push({ type: 'dish', typeName: '菜品', id: d.id, title: '菜品 · ' + d.name, summary: (self.restaurantById(d.restaurantId) || {}).name, ref: d });
      });
      this.merchantApps.filter(function (a) { return a.status === 'pending'; }).forEach(function (a) {
        list.push({ type: 'merchant', typeName: '商家入驻', id: a.id, title: '商家入驻 · ' + a.name, summary: a.phone + ' / ' + self.categoryName(a.category), ref: a });
      });
      return list;
    },

    audit: function (type, id, approve, reason) {
      if (!this.isAdmin()) return { ok: false, msg: '无权限' };
      if (online()) return this.write('audit:' + type + ':' + id, '/admin/audits/' + type + '/' + id, 'POST', { approve: approve, reason: reason || '' }, approve ? '已通过' : '已拒绝');
      var ok = true, msg = '';
      var self = this;
      function log(result) {
        self.auditLogs.unshift({ targetType: type, targetId: id, auditorId: self.me().id, result: result, reason: reason || '', at: Date.now() });
      }
      if (type === 'review' || type === 'guide') {
        var coll = type === 'review' ? this.reviews : this.guides;
        var item = coll.find(function (x) { return x.id === id; });
        if (!item) return { ok: false, msg: '对象不存在' };
        item.auditStatus = approve ? 'approved' : 'rejected';
      } else if (type === 'restaurant') {
        var r = this.restaurantById(id);
        if (!r) return { ok: false, msg: '对象不存在' };
        r.status = approve ? 'open' : 'rejected';
      } else if (type === 'dish') {
        var d = this.dishById(id);
        if (!d) return { ok: false, msg: '对象不存在' };
        d.status = approve ? 'on' : 'rejected';
      } else if (type === 'merchant') {
        var app = this.merchantApps.find(function (x) { return x.id === id; });
        if (!app) return { ok: false, msg: '对象不存在' };
        app.status = approve ? 'approved' : 'rejected';
        if (approve) {
          var user = this.userById(app.userId);
          var mkId = 'mk' + (++DB._seq.merchant);
          this.merchants.push({ id: mkId, userId: app.userId, name: app.name, auditStatus: 'approved' });
          user.role = 'merchant';
          user.merchantId = mkId;
        }
      } else {
        ok = false; msg = '未知审核类型';
      }
      if (ok) {
        log(approve ? 'approved' : 'rejected');
        this.toast(approve ? '已通过' : '已拒绝');
        if (window.FoodMapApi) window.FoodMapApi.send('/admin/audits/' + type + '/' + id, 'POST', { approve: approve, reason: reason || '' });
      }
      return { ok: ok, msg: msg };
    },

    /* 管理员下架已通过内容（FR-C02） */
    takeDownReview: function (reviewId) {
      if (!this.isAdmin()) return false;
      if (online()) return this.write('audit:review:' + reviewId, '/admin/audits/review/' + reviewId, 'POST', { approve: false, reason: '违规下架' }, '已下架该点评');
      var rv = this.reviews.find(function (r) { return r.id === reviewId; });
      if (!rv) return false;
      rv.auditStatus = 'offline';
      this.auditLogs.unshift({ targetType: 'review', targetId: reviewId, auditorId: this.me().id, result: 'offline', reason: '违规下架', at: Date.now() });
      this.toast('已下架该点评');
      if (window.FoodMapApi) window.FoodMapApi.send('/admin/audits/review/' + reviewId, 'POST', { approve: false, reason: '违规下架' });
      return true;
    },

    /* ================= 搜索（FR-R06） ================= */
    search: function (q) {
      var kw = (q || '').trim().toLowerCase();
      if (!kw) return { restaurants: [], dishes: [], guides: [] };
      var self = this;
      function hit() {
        var fields = Array.prototype.slice.call(arguments);
        return fields.some(function (f) { return f && String(f).toLowerCase().indexOf(kw) >= 0; });
      }
      var restaurants = this.openRestaurants().filter(function (r) {
        return hit(r.name, self.categoryName(r.category), r.tags.join(' '), r.address, self.districtName(r.district));
      });
      var dishes = this.dishes.filter(function (d) {
        if (d.status !== 'on') return false;
        var rest = self.restaurantById(d.restaurantId);
        if (!rest || rest.status !== 'open') return false;
        return hit(d.name, d.tags.join(' '), d.desc, rest.name);
      });
      var guides = this.guides.filter(function (g) {
        return g.auditStatus === 'approved' && hit(g.title, g.content, g.tags.join(' '));
      });
      return { restaurants: restaurants, dishes: dishes, guides: guides };
    },

    /* 热门榜（降级/游客用） */
    hotRestaurants: function (n) {
      var self = this;
      return this.openRestaurants()
        .map(function (r) { return { r: r, hot: (self.ratingOf(r.id) || 0) * Math.log(2 + self.reviewCountOf(r.id)) + (r.featured ? 1.5 : 0) }; })
        .sort(function (a, b) { return b.hot - a.hot; })
        .slice(0, n || 10)
        .map(function (x) { return x.r; });
    },
    hotDishes: function (n) {
      var self = this;
      return this.dishes.filter(function (d) {
        var rest = self.restaurantById(d.restaurantId);
        return d.status === 'on' && rest && rest.status === 'open';
      }).sort(function (a, b) { return b.recommend - a.recommend; }).slice(0, n || 10);
    },
    hotGuides: function (n) {
      return this.guides.filter(function (g) { return g.auditStatus === 'approved'; })
        .sort(function (a, b) { return (b.likeCount * 3 + b.viewCount) - (a.likeCount * 3 + a.viewCount); })
        .slice(0, n || 10);
    }
  });

  window.store = store;
})();
