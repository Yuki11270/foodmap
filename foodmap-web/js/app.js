/* ============================================================
 * FoodMap 路由与根组件（hash 路由，无构建依赖）
 * ============================================================ */
(function () {
  'use strict';
  var Pages = window.Pages;

  /* 无权限提示页 */
  Pages.Forbidden = {
    template:
      '<fm-empty emoji="🔒" text="没有访问该页面的权限">' +
      '</fm-empty>'
  };

  /* 路由表：meta.role 为需要的角色 */
  var ROUTES = [
    { path: '/', comp: 'Home' },
    { path: '/announcements', comp: 'Announcements' },
    { path: '/restaurants', comp: 'Restaurants' },
    { path: '/restaurants/:id', comp: 'RestaurantDetail' },
    { path: '/dishes/:id', comp: 'DishDetail' },
    { path: '/guides', comp: 'Guides' },
    { path: '/guides/:id', comp: 'GuideDetail' },
    { path: '/publish', comp: 'Publish', meta: { login: true } },
    { path: '/profile', comp: 'Profile', meta: { login: true } },
    { path: '/search', comp: 'Search' },
    { path: '/merchant', comp: 'MerchantHome', meta: { role: 'merchant' } },
    { path: '/merchant/restaurant', comp: 'MerchantRestaurant', meta: { role: 'merchant' } },
    { path: '/merchant/dishes', comp: 'MerchantDishes', meta: { role: 'merchant' } },
    { path: '/merchant/reviews', comp: 'MerchantReviews', meta: { role: 'merchant' } },
    { path: '/admin', comp: 'AdminHome', meta: { role: 'admin' } },
    { path: '/admin/announcements', comp: 'AdminAnnouncements', meta: { role: 'admin' } },
    { path: '/admin/audits', comp: 'AdminAudits', meta: { role: 'admin' } },
    { path: '/admin/users', comp: 'AdminUsers', meta: { role: 'admin' } },
    { path: '/admin/tags', comp: 'AdminTags', meta: { role: 'admin' } }
  ];

  function parseHash() {
    var h = window.location.hash.replace(/^#/, '') || '/';
    var qIdx = h.indexOf('?');
    var path = qIdx >= 0 ? h.slice(0, qIdx) : h;
    var query = {};
    if (qIdx >= 0) {
      new URLSearchParams(h.slice(qIdx + 1)).forEach(function (value, key) {
        if (key) query[key] = value;
      });
    }
    return { path: path, query: query, full: h };
  }

  function matchRoute(path) {
    for (var i = 0; i < ROUTES.length; i++) {
      var r = ROUTES[i];
      var rp = r.path.split('/');
      var pp = path.split('/');
      if (rp.length !== pp.length) continue;
      var params = {}, ok = true;
      for (var j = 0; j < rp.length; j++) {
        if (rp[j].charAt(0) === ':') params[rp[j].slice(1)] = pp[j];
        else if (rp[j] !== pp[j]) { ok = false; break; }
      }
      if (ok) return { route: r, params: params };
    }
    return null;
  }

  function resolve() {
    var parsed = parseHash();
    var m = matchRoute(parsed.path);
    if (!m) return { full: parsed.full, comp: Pages.NotFound, props: {} };
    var r = m.route;
    var store = window.store;
    // 路由守卫（§11：前端守卫仅优化体验，后端 RBAC 为准 —— 原型中以后端语义模拟）
    if (r.meta && r.meta.login && !store.isLoggedIn()) {
      store.ui.returnTo = parsed.full;
      store.requireLogin();
      return { full: parsed.full, comp: Pages.Home, props: {} };
    }
    if (r.meta && r.meta.role) {
      var me = store.me();
      if (!me || me.role !== r.meta.role) {
        return { full: parsed.full, comp: Pages.Forbidden, props: {} };
      }
    }
    var props = {};
    if (m.params.id) props.id = m.params.id;
    props.query = parsed.query;
    return { full: parsed.full, comp: Pages[r.comp], props: props };
  }

  var USER_NAV = [
    { path: '/', label: '首页' },
    { path: '/restaurants', label: '找餐厅' },
    { path: '/guides', label: '美食攻略' },
    { path: '/publish', label: '发布' }
  ];
  var MERCHANT_NAV = [
    { path: '/merchant', label: '经营总览' },
    { path: '/merchant/restaurant', label: '餐厅维护' },
    { path: '/merchant/dishes', label: '菜品维护' },
    { path: '/merchant/reviews', label: '点评回复' }
  ];
  var ADMIN_NAV = [
    { path: '/admin', label: '数据看板' },
    { path: '/admin/announcements', label: '公告管理' },
    { path: '/admin/audits', label: '内容审核' },
    { path: '/admin/users', label: '用户管理' },
    { path: '/admin/tags', label: '分类标签' }
  ];

  var app = Vue.createApp({
    data: function () {
      return {
        store: window.store,
        connection: window.FoodMapApi ? window.FoodMapApi.connection : { status: 'offline', message: '' },
        route: { full: '/', comp: Pages.Home, props: {} }
      };
    },
    computed: {
      /* 商家/管理员只显示对应后台导航，与普通用户区分 */
      navLinks: function () {
        var me = this.store.me();
        if (me && me.role === 'merchant') return MERCHANT_NAV;
        if (me && me.role === 'admin') return ADMIN_NAV;
        return USER_NAV;
      },
      brandHref: function () {
        var me = this.store.me();
        if (me && me.role === 'merchant') return '#/merchant';
        if (me && me.role === 'admin') return '#/admin';
        return '#/';
      },
      avatarHref: function () {
        var me = this.store.me();
        if (me && me.role === 'merchant') return '#/merchant';
        if (me && me.role === 'admin') return '#/admin';
        return '#/profile';
      }
    },
    methods: {
      retryConnection: function () {
        if (window.FoodMapApi) window.FoodMapApi.retry();
      },
      sync: function () {
        if (this.connection.status === 'loading' || this.connection.status === 'error') return;
        this.route = resolve();
        window.scrollTo(0, 0);
      },
      isActive: function (p) {
        var cur = this.route.full.split('?')[0];
        if (p === '/') return cur === '/' || cur === '';
        // 后台首页精确匹配，避免子页同时高亮
        if (p === '/merchant' || p === '/admin') return cur === p;
        return cur === p || cur.indexOf(p + '/') === 0;
      },
      openLogin: function (mode) {
        this.store.ui.loginMode = mode || 'login';
        this.store.ui.returnTo = null;
        this.store.ui.showLogin = true;
      },
      closeLogin: function () {
        this.store.ui.showLogin = false;
        this.store.ui.returnTo = null;
      },
      logout: function () { this.store.logout(); }
    },
    created: function () {
      var self = this;
      window.addEventListener('hashchange', this.sync);
      window.addEventListener('foodmap:user-changed', this.sync);
      this.sync();
    },
    beforeUnmount: function () {
      window.removeEventListener('hashchange', this.sync);
      window.removeEventListener('foodmap:user-changed', this.sync);
    }
  });

  // 注册共享组件（components.js 收集）与全部页面组件
  Object.keys(window.FM_COMPONENTS || {}).forEach(function (name) {
    app.component(name, window.FM_COMPONENTS[name]);
  });
  Object.keys(Pages).forEach(function (name) {
    app.component(name, Pages[name]);
  });

  // Mount the shell immediately so slow requests have a visible loading state.
  app.mount('#app');
  var boot = window.FoodMapApi ? window.FoodMapApi.ready : Promise.resolve(null);
  boot.then(function (snapshot) {
    if (snapshot && window.FoodMapApi) window.FoodMapApi.hydrate(snapshot);
    window.dispatchEvent(new Event('foodmap:user-changed'));
  }).catch(function (e) {
    console.warn('FoodMap 初始化失败：', e && e.message);
  });

  // 测试钩子
  window.__app__ = {
    navigate: function (hash) { window.location.hash = hash; },
    resolve: resolve,
    store: window.store,
    Rec: window.Rec,
    DB: window.DB
  };
})();
