/* ============================================================
 * FoodMap 共享组件
 * ============================================================ */
(function () {
  'use strict';

  /* Vue3 移除了全局 Vue.component：这里做一层收集，由 app.js 统一注册 */
  if (typeof Vue.component !== 'function') {
    window.FM_COMPONENTS = {};
    Vue.component = function (name, def) { window.FM_COMPONENTS[name] = def; return def; };
  }

  /* ---------- 食物图片映射：离线 Mock 也使用与编号对应的本地素材 ---------- */
  var FOOD_IMAGE_DIRS = { restaurant: 'restaurants', dish: 'dishes', guide: 'guides' };
  /* 本地素材已按名称一一对应（r1.jpg=巷里川味馆、d1.jpg=水煮鱼……），无需再错位重排。 */
  var FOOD_IMAGE_OVERRIDES = {};
  function localFoodImage(type, id) {
    var override = FOOD_IMAGE_OVERRIDES[type] && FOOD_IMAGE_OVERRIDES[type][id];
    if (override) return override;
    var dir = FOOD_IMAGE_DIRS[type];
    return dir && id ? 'assets/food/' + dir + '/' + id + '.jpg' : '';
  }
  function bindLocalFoodImages() {
    var s = window.store;
    if (!s) return;
    (s.restaurants || []).forEach(function (item) { if (!item.image) item.image = localFoodImage('restaurant', item.id); });
    (s.dishes || []).forEach(function (item) { if (!item.image) item.image = localFoodImage('dish', item.id); });
    (s.guides || []).forEach(function (item) { if (!item.coverImage) item.coverImage = localFoodImage('guide', item.id); });
  }
  window.foodMapLocalImage = localFoodImage;
  bindLocalFoodImages();

  /* 方案 A 分类入口：细线图标只负责视觉表达，不改动分类数据。 */
  var CATEGORY_ICONS = {
    chuancai: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8"></circle><path d="M12 4v16"></path></svg>',
    huoguo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h16M6 16h12l1-8H5l1 8z"></path><path d="M9 8V5m6 3V5"></path></svg>',
    xiangcai: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11h16l-2 8H6l-2-8z"></path><path d="M8 11V8a4 4 0 0 1 8 0v3"></path></svg>',
    yuecai: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 11h14l-1.5 9h-11L5 11z"></path><path d="M8 11V7a4 4 0 0 1 8 0v4"></path></svg>',
    riliao: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17h18M5 17c0-5 3-9 7-9s7 4 7 9"></path></svg>',
    shaokao: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19h16M7 19V9m5 10V5m5 14V9"></path></svg>',
    tianpin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 21h10l-1.5-9h-7L7 21z"></path><path d="M12 12V4"></path></svg>',
    kafei: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 8h11v7a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4V8z"></path><path d="M16 9h2a2 2 0 0 1 0 4h-2"></path></svg>',
    kuaican: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h16v8H4z"></path><path d="M7 9V6m5 3V5m5 4V6"></path></svg>',
    xiaochi: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="14" r="6"></circle><path d="M12 8V4"></path></svg>'
  };
  function categoryIcon(id) { return CATEGORY_ICONS[id] || CATEGORY_ICONS.chuancai; }

  /* 私有媒体通过 Bearer 读取；对象 URL 随图片、会话和组件生命周期释放。 */
  Vue.component('fm-image', {
    props: { src: String, alt: { type: String, default: '' } },
    emits: ['error'],
    data: function () { return { resolved: '', objectUrl: '', sequence: 0, failed: false }; },
    watch: { src: function () { this.load(); } },
    mounted: function () { window.addEventListener('foodmap:user-changed', this.load); this.load(); },
    beforeUnmount: function () { window.removeEventListener('foodmap:user-changed', this.load); this.sequence++; this.release(); },
    methods: {
      release: function () {
        if (this.objectUrl) URL.revokeObjectURL(this.objectUrl);
        this.objectUrl = ''; this.resolved = '';
      },
      load: async function () {
        var sequence = ++this.sequence;
        this.release(); this.failed = false;
        if (!this.src) return;
        if (this.src.indexOf('/api/uploads/') !== 0) { this.resolved = this.src; return; }
        try {
          var blob = await window.FoodMapApi.mediaBlob(this.src);
          if (sequence !== this.sequence) return;
          this.objectUrl = URL.createObjectURL(blob); this.resolved = this.objectUrl;
        } catch (e) { if (sequence === this.sequence) this.fail(); }
      },
      fail: function () { this.failed = true; this.$emit('error'); }
    },
    template: '<img v-if="resolved && !failed" :src="resolved" :alt="alt" loading="lazy" @error="fail"><span v-else class="media-placeholder" role="img" :aria-label="alt || (failed ? \'图片暂不可用\' : \'图片加载中\')">{{ failed ? "图片暂不可用" : "…" }}</span>'
  });

  Vue.component('fm-image-picker', {
    props: { modelValue: { type: Array, default: function () { return []; } }, max: { type: Number, default: 9 }, label: { type: String, default: '选择图片' }, disabled: Boolean },
    emits: ['update:modelValue', 'busy'],
    data: function () { return { busy: false, error: '', uploaded: [], disposed: false }; },
    computed: { online: function () { return window.FoodMapApi && window.FoodMapApi.online; } },
    beforeUnmount: function () { this.disposed = true; this.$emit('busy', false); },
    methods: {
      remove: function (index) {
        var urls = this.modelValue.slice(), removed = urls.splice(index, 1)[0];
        this.$emit('update:modelValue', urls);
        if (this.uploaded.indexOf(removed) >= 0) window.FoodMapApi.deleteUpload(removed).catch(function () {});
      },
      select: async function (event) {
        if (this.busy || this.disabled) return;
        var files = Array.from(event.target.files || []), urls = this.modelValue.slice();
        event.target.value = ''; this.error = '';
        if (files.length > this.max - urls.length) { this.error = '最多选择 ' + this.max + ' 张图片，请移除部分图片后重试'; return; }
        if (files.some(function (file) { return !/^image\/(jpeg|png)$/.test(file.type) || file.size > 5 * 1024 * 1024; })) {
          this.error = '请选择不超过 5 MiB 的 JPG / PNG 图片'; return;
        }
        this.busy = true; this.$emit('busy', true);
        try {
          for (var file of files) {
            var url;
            if (this.online) {
              var result = await window.FoodMapApi.upload(file); url = result.url;
              if (this.disposed) { window.FoodMapApi.deleteUpload(url).catch(function () {}); break; }
              this.uploaded.push(url);
            } else {
              url = await new Promise(function (resolve, reject) {
                var reader = new FileReader(); reader.onload = function () { resolve(reader.result); };
                reader.onerror = function () { reject(new Error('图片读取失败，请重试')); }; reader.readAsDataURL(file);
              });
              if (this.disposed) break;
            }
            urls.push(url); this.$emit('update:modelValue', urls.slice());
          }
        } catch (e) { this.error = e.message + '；已成功选择的图片保留，可重新选择失败的文件'; }
        finally { this.busy = false; this.$emit('busy', false); }
      }
    },
    template: `<div class="image-picker" :aria-busy="busy">
      <div class="image-picker-grid"><figure v-for="(url, i) in modelValue" :key="url"><fm-image :src="url" :alt="'已选择图片 ' + (i + 1)"></fm-image><button type="button" :disabled="busy || disabled" :aria-label="'移除图片 ' + (i + 1)" @click="remove(i)">×</button></figure></div>
      <label v-if="modelValue.length < max" class="btn btn-ghost image-picker-button">{{ busy ? '上传中…' : label }}<input type="file" accept="image/jpeg,image/png" :multiple="max > 1" :disabled="busy || disabled" @change="select"></label>
      <p class="image-picker-hint">JPG / PNG · 每张 ≤ 5 MiB · 最多 {{ max }} 张<span v-if="!online"> · 离线预览，刷新后不保留；启动后端可真实上传</span></p>
      <p v-if="error" class="err" role="alert">{{ error }}</p>
    </div>`
  });

  /* ---------- 封面：本地图片优先，渐变 + emoji 作为缺图兜底 ---------- */
  Vue.component('fm-cover', {
    props: { hue: { type: Number, default: 200 }, emoji: { type: String, default: '🍽️' }, image: String, alt: String, badge: String, small: Boolean },
    data: function () { return { imageFailed: false }; },
    watch: { image: function () { this.imageFailed = false; } },
    computed: {
      bg: function () {
        return 'linear-gradient(135deg, hsl(' + this.hue + ',72%,58%), hsl(' + ((this.hue + 40) % 360) + ',68%,46%))';
      },
      showImage: function () { return !!this.image && !this.imageFailed; }
    },
    template: '<div class="cover" :class="{small: small}" :style="{background: bg}" role="img" :aria-label="alt || emoji">' +
      '<fm-image v-if="showImage" :src="image" :alt="alt || emoji" @error="imageFailed = true"></fm-image>' +
      '<span v-else class="cover-emoji">{{ emoji }}</span>' +
      '<span v-if="badge" class="cover-badge">{{ badge }}</span></div>'
  });

  /* ---------- 星级 ---------- */
  Vue.component('fm-stars', {
    props: { value: { type: Number, default: 0 } },
    computed: {
      full: function () { return Math.round(this.value); }
    },
    template: '<span class="stars" :aria-label="value + \'分\'"><span v-for="i in 5" :key="i" :class="{dim: i > full}">★</span></span>'
  });

  /* ---------- 推荐理由 ---------- */
  Vue.component('fm-reason', {
    props: { reason: Object },
    template: '<span v-if="reason" class="reason" :class="reason.kind">{{ reason.text }}</span>'
  });

  /* ---------- 空状态 ---------- */
  Vue.component('fm-empty', {
    props: { text: { type: String, default: '暂无数据' }, emoji: { type: String, default: '🍃' } },
    template: '<div class="empty"><span class="em">{{ emoji }}</span>{{ text }}</div>'
  });

  /* ---------- 餐厅卡片 ---------- */
  Vue.component('restaurant-card', {
    props: { r: Object, reason: Object, score: Number },
    computed: {
      s: function () { return window.store; },
      rating: function () { return window.store.ratingOf(this.r.id); },
      dist: function () { return window.store.fmtDistance(window.store.distanceOf(this.r.id)); }
    },
    methods: {
      dislike: function (e) {
        e.preventDefault(); e.stopPropagation();
        window.store.dislike('restaurant', this.r.id);
      }
    },
    template:
      '<a class="fr-card" :href="\'#/restaurants/\' + r.id">' +
      '  <fm-cover :hue="r.hue" :emoji="s.categoryEmoji(r.category)" :image="r.image" :alt="r.name" :badge="s.categoryName(r.category)"></fm-cover>' +
      '  <div class="card-body">' +
      '    <div class="card-title">{{ r.name }}</div>' +
      '    <div class="card-meta">' +
      '      <fm-stars :value="rating || 0"></fm-stars>' +
      '      <span class="rating-num">{{ rating == null ? "暂无" : rating }}</span>' +
      '      <span>¥{{ r.avgPrice }}/人</span>' +
      '      <span>{{ s.districtName(r.district) }}</span>' +
      '      <span>{{ dist }}</span>' +
      '    </div>' +
      '    <div class="card-foot">' +
      '      <fm-reason v-if="reason" :reason="reason"></fm-reason>' +
      '      <button v-if="s.isLoggedIn()" class="btn btn-ghost btn-sm" style="margin-left:auto" title="不感兴趣" @click="dislike">不感兴趣</button>' +
      '    </div>' +
      '  </div>' +
      '</a>'
  });

  /* ---------- 菜品行 ---------- */
  Vue.component('dish-row', {
    props: { d: Object, reason: Object },
    computed: {
      s: function () { return window.store; },
      rest: function () { return window.store.restaurantById(this.d.restaurantId); }
    },
    template:
      '<a class="dish-row" :href="\'#/dishes/\' + d.id">' +
      '  <fm-cover :hue="d.hue" :emoji="s.categoryEmoji(rest ? rest.category : \'\')" :image="d.image" :alt="d.name" small></fm-cover>' +
      '  <div class="grow">' +
      '    <div class="card-title" style="font-size:15px">{{ d.name }} <span v-if="d.recommend >= 90" class="pill">招牌</span></div>' +
      '    <div class="card-meta">{{ d.desc }}</div>' +
      '    <div class="card-meta"><fm-stars :value="d.rating"></fm-stars><span>{{ d.tags.join(" · ") }}</span></div>' +
      '    <fm-reason v-if="reason" :reason="reason"></fm-reason>' +
      '  </div>' +
      '  <div class="price"><span class="cur">¥</span>{{ d.price }}</div>' +
      '</a>'
  });

  /* ---------- 菜品卡片（瀑布流用：推荐菜品角标 + 价格角标） ---------- */
  Vue.component('dish-card', {
    props: { d: Object, reason: Object },
    computed: {
      s: function () { return window.store; },
      rest: function () { return window.store.restaurantById(this.d.restaurantId); }
    },
    template:
      '<a class="fr-card dish-card" :href="\'#/dishes/\' + d.id">' +
      '  <div class="dish-cover">' +
      '    <fm-cover :hue="d.hue" :emoji="s.categoryEmoji(rest ? rest.category : \'\')" :image="d.image" :alt="d.name"></fm-cover>' +
      '    <span class="dish-tag">推荐菜品</span>' +
      '    <span class="price-tag">¥{{ d.price }}</span>' +
      '  </div>' +
      '  <div class="card-body">' +
      '    <div class="card-title">{{ d.name }}</div>' +
      '    <div class="from">来自 · {{ rest ? rest.name : "" }}<template v-if="d.recommend"> · 推荐率 {{ d.recommend }}%</template></div>' +
      '    <div class="card-foot"><fm-stars :value="d.rating"></fm-stars><fm-reason v-if="reason" :reason="reason"></fm-reason></div>' +
      '  </div>' +
      '</a>'
  });

  /* ---------- 点评项 ---------- */
  Vue.component('review-item', {
    props: { rv: Object, showRestaurant: Boolean, canReply: Boolean },
    data: function () { return { replyText: '', replying: false }; },
    computed: {
      s: function () { return window.store; },
      author: function () { return window.store.userById(this.rv.userId) || { nickname: '用户', avatar: '🙂' }; },
      liked: function () { return window.store.isLiked('review', this.rv.id); },
      rest: function () { return window.store.restaurantById(this.rv.restaurantId); },
      dish: function () { return this.rv.dishId ? window.store.dishById(this.rv.dishId) : null; },
      mediaImage: function () { return (this.dish && this.dish.image) || (this.rest && this.rest.image) || ''; },
      dateText: function () { return new Date(this.rv.createdAt).toLocaleDateString('zh-CN'); }
    },
    methods: {
      like: function () { window.store.toggleLikeReview(this.rv.id); },
      submitReply: async function () {
        if (!this.replyText.trim() || window.store.ui.pending['reply:' + this.rv.id]) return;
        var res = await window.store.replyReview(this.rv.id, this.replyText.trim());
        if (res.ok) { this.replying = false; this.replyText = ''; }
        else window.store.toast(res.msg);
      }
    },
    template:
      '<div class="review-item">' +
      '  <div class="review-head">' +
      '    <fm-avatar :user="author" class="avatar"></fm-avatar>' +
      '    <div><div class="who">{{ author.nickname }}</div><div class="when">{{ dateText }}<template v-if="showRestaurant && rest"> · {{ rest.name }}</template></div></div>' +
      '    <fm-stars :value="rv.rating" style="margin-left:auto"></fm-stars>' +
      '  </div>' +
      '  <div class="review-content">{{ rv.content }}</div>' +
      '  <div class="review-extra">' +
      '    <span v-if="dish" class="pill gray">菜品：{{ dish.name }}</span>' +
      '    <span v-if="rv.perCapita" class="pill gray">人均 ¥{{ rv.perCapita }}</span>' +
      '    <span v-if="rv.partySize" class="pill gray">{{ rv.partySize }} 人同行</span>' +
      '    <span v-if="rv.mealTime" class="pill gray">{{ rv.mealTime }}</span>' +
      '  </div>' +
      '  <div v-if="rv.imageUrls && rv.imageUrls.length" class="review-imgs">' +
      '    <fm-image v-for="(url, i) in rv.imageUrls" :key="url" class="ph" :src="url" :alt="\'点评图片 \' + (i + 1)"></fm-image>' +
      '  </div>' +
      '  <small v-else-if="rv.images" class="image-picker-hint">历史演示点评未保存原始图片</small>' +
      '  <div v-if="rv.reply" class="review-reply"><span class="from">商家回复：</span>{{ rv.reply.content }}</div>' +
      '  <div class="review-ops">' +
      '    <button class="btn btn-ghost btn-sm" :class="{liked: liked}" @click="like">{{ liked ? "已赞" : "👍 有用" }}（{{ rv.likeCount }}）</button>' +
      '    <button v-if="canReply && !rv.reply" class="btn btn-ghost btn-sm" @click="replying = !replying">回复</button>' +
      '  </div>' +
      '  <div v-if="replying" style="margin-top:10px;display:flex;gap:8px">' +
      '    <input class="input" v-model="replyText" placeholder="以商家身份礼貌回复…" @keyup.enter="submitReply">' +
      '    <button class="btn btn-primary btn-sm" :disabled="s.ui.pending[\'reply:\' + rv.id]" @click="submitReply">发送</button>' +
      '  </div>' +
      '</div>'
  });

  /* ---------- 攻略卡片 ---------- */
  Vue.component('guide-card', {
    props: { g: Object },
    computed: {
      s: function () { return window.store; },
      author: function () { return window.store.userById(this.g.userId) || { nickname: '用户' }; }
    },
    template:
      '<a class="fr-card" :href="\'#/guides/\' + g.id">' +
      '  <fm-cover :hue="g.hue" :emoji="g.coverEmoji" :image="g.coverImage" :alt="g.title"></fm-cover>' +
      '  <div class="card-body">' +
      '    <div class="card-title">{{ g.title }}</div>' +
      '    <div class="card-meta"><span>{{ author.nickname }}</span><span>👁 {{ g.viewCount }}</span><span>❤ {{ g.likeCount }}</span></div>' +
      '    <div class="card-foot"><span v-for="t in g.tags.slice(0,3)" :key="t" class="pill gray">{{ t }}</span></div>' +
      '  </div>' +
      '</a>'
  });

  /* ---------- 头像（测试头像目录优先，用户上传的 dataURL 保留） ---------- */
  var TEST_AVATAR_DIR = 'assets/test-avatars/';
  var TEST_AVATAR_BY_ID = {
    admin: 'merchant-avatar-03.jpg',
    m1: 'merchant-avatar-01.jpg',
    m2: 'merchant-avatar-02.jpg',
    u1: 'user-avatar-01.jpg',
    u4: 'user-avatar-02.jpg',
    u7: 'user-avatar-03.jpg',
    u10: 'user-avatar-01.jpg'
  };
  var TEST_USER_AVATARS = ['user-avatar-01.jpg', 'user-avatar-02.jpg', 'user-avatar-03.jpg'];
  var TEST_MERCHANT_AVATARS = ['merchant-avatar-01.jpg', 'merchant-avatar-02.jpg', 'merchant-avatar-03.jpg'];
  function testAvatarPath(user) {
    var u = user || {}, named = TEST_AVATAR_BY_ID[u.id];
    if (named) return TEST_AVATAR_DIR + named;
    var role = u.role === 'merchant' || u.role === 'admin' ? 'merchant' : 'user';
    var pool = role === 'merchant' ? TEST_MERCHANT_AVATARS : TEST_USER_AVATARS;
    var key = String(u.id || u.username || u.nickname || 'default'), hash = 0;
    for (var i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
    return TEST_AVATAR_DIR + pool[hash % pool.length];
  }
  Vue.component('fm-avatar', {
    props: { user: Object },
    computed: {
      uploadedImage: function () { var a = this.user && this.user.avatar; return typeof a === 'string' && (a.indexOf('data:image') === 0 || a.indexOf('/api/uploads/') === 0) ? a : ''; },
      imageSrc: function () { return this.uploadedImage || testAvatarPath(this.user); },
      isImg: function () { return !!this.imageSrc; },
      txt: function () { return this.uploadedImage ? '' : ((this.user && this.user.avatar) || '🙂'); }
    },
    template: '<span class="fm-avatar"><fm-image v-if="isImg" :src="imageSrc" alt="头像"></fm-image><template v-else>{{ txt }}</template></span>'
  });

  /* ---------- 弹窗基座（Esc 关闭 + 初始聚焦，键盘可达） ---------- */
  Vue.component('fm-modal', {
    props: { wide: Boolean, title: String },
    mounted: function () {
      var self = this;
      this._returnFocus = document.activeElement;
      document.body.classList.add('overlay-open');
      this._onKey = function (e) {
        if (e.key === 'Escape') { self.$emit('close'); return; }
        if (e.key !== 'Tab') return;
        var nodes = self.$el.querySelectorAll('button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])');
        if (!nodes.length) { e.preventDefault(); return; }
        var first = nodes[0], last = nodes[nodes.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      };
      document.addEventListener('keydown', this._onKey);
      var el = this.$el.querySelector('.modal');
      if (el) { el.setAttribute('tabindex', '-1'); el.focus(); }
    },
    beforeUnmount: function () {
      document.removeEventListener('keydown', this._onKey);
      if (!document.querySelectorAll('.modal-mask').length || document.querySelectorAll('.modal-mask').length === 1) document.body.classList.remove('overlay-open');
      if (this._returnFocus && document.contains(this._returnFocus)) this._returnFocus.focus();
    },
    template:
      '<div class="modal-mask" @click.self="$emit(\'close\')">' +
      '  <div class="modal modal-wrap" :class="{wide: wide}" role="dialog" :aria-label="title">' +
      '    <button class="modal-close" aria-label="关闭" @click="$emit(\'close\')">✕</button>' +
      '    <slot></slot>' +
      '  </div>' +
      '</div>'
  });

  /* ---------- 首页 Hero 轮播 ---------- */
  Vue.component('hero-carousel', {
    data: function () {
      return {
        current: 0, timer: null, paused: false, visible: !document.hidden, touchStartX: 0,
        reducedMotion: window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
        slides: [
          { title: '发现城市里的每一种好味道', desc: '从一张餐桌开始，寻找值得专程前往的美食', action: '立即探索', href: '#/restaurants', image: 'assets/food/hero/hero-salad.jpg', alt: '餐桌上摆放的彩色蔬菜沙拉' },
          { title: '把餐厅的灯光，也收藏进城市地图', desc: '根据菜系、预算和浏览偏好推荐餐厅与菜品', action: '查看推荐', target: 'home-recommendations', image: 'assets/food/hero/hero-interior.jpg', alt: '暖色灯光下的现代餐厅空间' },
          { title: '跟着本地食客去探店', desc: '一份烤乳鸽，也可以成为专程前往的理由', action: '浏览攻略', href: '#/guides', image: 'assets/food/hero/hero-roast.jpg', alt: '木盘上的烤乳鸽' }
        ]
      };
    },
    mounted: function () {
      var self = this;
      this._visibility = function () { self.visible = !document.hidden; self.restart(); };
      document.addEventListener('visibilitychange', this._visibility);
      this.restart();
    },
    beforeUnmount: function () { clearInterval(this.timer); document.removeEventListener('visibilitychange', this._visibility); },
    methods: {
      restart: function () {
        clearInterval(this.timer); this.timer = null;
        /* reduced-motion 只影响过渡和滚动方式，不阻止用户请求的自动轮换。 */
        if (this.paused || !this.visible || this.slides.length < 2) return;
        var self = this;
        this.timer = setInterval(function () { self.go(self.current + 1, false); }, 4800);
      },
      go: function (index, manual) {
        this.current = (index + this.slides.length) % this.slides.length;
        if (manual !== false) this.restart();
      },
      pause: function () { this.paused = true; this.restart(); },
      resume: function () { this.paused = false; this.restart(); },
      activate: function (slide) {
        if (slide.target) {
          var target = document.getElementById(slide.target);
          if (target) target.scrollIntoView({ behavior: this.reducedMotion ? 'auto' : 'smooth', block: 'start' });
          return;
        }
        window.location.hash = slide.href.replace(/^#/, '');
      },
      keydown: function (e) {
        if (e.key === 'ArrowLeft') { e.preventDefault(); this.go(this.current - 1); }
        if (e.key === 'ArrowRight') { e.preventDefault(); this.go(this.current + 1); }
      },
      touchStart: function (e) { this.touchStartX = e.changedTouches[0].clientX; this.pause(); },
      touchEnd: function (e) {
        var delta = e.changedTouches[0].clientX - this.touchStartX;
        if (Math.abs(delta) > 45) this.go(this.current + (delta < 0 ? 1 : -1));
        this.resume();
      },
      imageError: function (e) {
        if (e.target.dataset.fallback) { e.target.style.display = 'none'; e.target.parentElement.classList.add('image-failed'); return; }
        e.target.dataset.fallback = 'true'; e.target.src = 'assets/food/xiaochi.jpg';
      }
    },
    template: `
      <section class="hero-carousel" tabindex="0" aria-roledescription="轮播图" aria-label="FoodMap 精选内容"
        @keydown="keydown" @mouseenter="pause" @mouseleave="resume" @focusin="pause" @focusout="resume"
        @touchstart.passive="touchStart" @touchend.passive="touchEnd">
        <article v-for="(slide, i) in slides" :key="slide.title" class="hero-slide" :class="{active: i === current}" :aria-hidden="i !== current">
          <img :src="slide.image" :alt="slide.alt" :loading="i === 0 ? 'eager' : 'lazy'" @error="imageError">
          <div class="hero-shade"></div>
          <div class="hero-copy">
            <p class="hero-kicker">FoodMap 城市美食指南</p>
            <h1>{{ slide.title }}</h1>
            <p>{{ slide.desc }}</p>
            <button class="btn hero-action" :tabindex="i === current ? 0 : -1" @click="activate(slide)">{{ slide.action }} <span aria-hidden="true">→</span></button>
          </div>
        </article>
        <button class="hero-arrow prev" aria-label="上一张" @click="go(current - 1)">‹</button>
        <button class="hero-arrow next" aria-label="下一张" @click="go(current + 1)">›</button>
        <div class="hero-dots" role="group" aria-label="选择轮播内容">
          <button v-for="(slide, i) in slides" :key="i" :class="{active: i === current}" :aria-label="'第 ' + (i + 1) + ' 张：' + slide.title" :aria-current="i === current ? 'true' : null" @click="go(i)"></button>
        </div>
        <span class="sr-only" aria-live="polite">当前第 {{ current + 1 }} 张，共 {{ slides.length }} 张</span>
      </section>`
  });

  Vue.component('home-discovery', {
    data: function () { return { query: '' }; },
    computed: {
      s: function () { return window.store; },
      categoryIcon: function () { return categoryIcon; }
    },
    methods: {
      search: function () {
        var query = this.query.trim();
        if (query) window.location.hash = '#/search?q=' + encodeURIComponent(query);
      }
    },
    template: `
      <section class="home-discovery" aria-label="美食搜索与分类">
        <div class="discovery-heading"><div><h2>今天，想吃点什么？</h2><p>选一种口味，或搜一家心仪的店。</p></div></div>
        <form class="home-search" role="search" @submit.prevent="search">
          <span aria-hidden="true">⌕</span>
          <input v-model="query" aria-label="首页美食搜索" placeholder="搜餐厅、招牌菜或探店攻略">
          <button class="btn btn-primary" type="submit">搜索</button>
        </form>
        <div class="home-categories" aria-label="按菜系找餐厅">
          <a v-for="c in s.categories" :key="c.id" :href="'#/restaurants?cat=' + c.id"><span class="category-mark" aria-hidden="true" v-html="categoryIcon(c.id)"></span>{{ c.name }}</a>
        </div>
      </section>`
  });

  /* ---------- 编辑资料弹窗（头像 / 昵称 / 性别 / 城市，个人资料专属） ---------- */
  Vue.component('edit-profile-dialog', {
    data: function () {
      var m = window.store.me() || {};
      var p = m.profile || {};
      return {
        draft: {
          avatar: m.avatar || '',
          nickname: m.nickname || '',
          gender: m.gender || 'unknown',
          cityId: p.cityId || (window.store.city && window.store.city.id) || 1
        },
        err: '', saving: false, uploading: false
      };
    },
    computed: {
      s: function () { return window.store; },
      avatarUser: function () { var m = window.store.me() || {}; return { id: m.id, role: m.role, avatar: this.draft.avatar }; }
    },
    methods: {
      save: async function () {
        this.err = '';
        if (!this.draft.nickname.trim()) { this.err = '昵称不能为空'; return; }
        if (this.saving || this.uploading) return;
        this.saving = true;
        var res = await window.store.updateProfile({
          nickname: this.draft.nickname.trim(),
          avatar: this.draft.avatar,
          gender: this.draft.gender,
          profile: { cityId: this.draft.cityId }
        });
        this.saving = false;
        if (!res.ok) { this.err = res.msg || '保存失败，请稍后再试'; return; }
        window.store.toast(res.msg || '资料已更新');
        this.$emit('close');
      }
    },
    template: `
      <fm-modal title="编辑资料" @close="$emit('close')">
        <h2>编辑资料</h2><p class="modal-sub">头像、昵称、性别与所在城市</p>
        <div class="ep-ava-row">
          <fm-avatar :user="avatarUser" class="ep-ava"></fm-avatar>
          <div class="ep-ava-op">
            <b>头像</b>
            <p class="ep-tip">保存资料后生效</p>
            <fm-image-picker :model-value="[]" :max="1" label="更换头像" :disabled="saving" @update:model-value="draft.avatar = $event[0] || ''" @busy="uploading = $event"></fm-image-picker>
          </div>
        </div>
        <div class="field"><label for="ep-nick">昵称</label><input id="ep-nick" class="input" v-model="draft.nickname" maxlength="20" placeholder="给自己起个好听的名字"></div>
        <div class="field"><label for="ep-gender">性别</label><select id="ep-gender" class="select" v-model="draft.gender">
          <option value="unknown">未设置</option><option value="male">男</option><option value="female">女</option><option value="secret">保密</option>
        </select></div>
        <div class="field"><label for="ep-city">所在城市</label><select id="ep-city" class="select" v-model.number="draft.cityId">
          <option v-for="c in s.cities" :key="c.id" :value="c.id">{{ c.name }}</option>
        </select></div>
        <div v-if="err" class="dialog-error" role="alert">{{ err }}</div>
        <div class="modal-actions"><button class="btn btn-ghost" type="button" @click="$emit('close')">取消</button><button class="btn btn-primary" type="button" :disabled="saving || uploading" @click="save">{{ saving ? '保存中…' : '保存资料' }}</button></div>
      </fm-modal>`
  });

  /* ---------- 美食偏好弹窗（兴趣偏好专属，仅改 profile） ---------- */
  Vue.component('edit-prefs-dialog', {
    data: function () {
      var m = window.store.me() || {};
      var p = m.profile || {};
      return {
        draft: {
          cityId: p.cityId || 1,
          districts: (p.districts && p.districts.length ? p.districts : ['wenhui']).slice(),
          priceMin: p.priceMin != null ? p.priceMin : 30,
          priceMax: p.priceMax != null ? p.priceMax : 100,
          cuisines: (p.cuisines || []).slice(),
          tastes: (p.tastes || []).slice(),
          avoids: (p.avoids || []).slice()
        },
        err: '', saving: false
      };
    },
    computed: { s: function () { return window.store; } },
    methods: {
      toggle: function (arr, v) { var i = arr.indexOf(v); if (i >= 0) arr.splice(i, 1); else arr.push(v); },
      save: async function () {
        this.err = '';
        if (this.saving) return;
        this.saving = true;
        var res = await window.store.updateProfile({ profile: JSON.parse(JSON.stringify(this.draft)) });
        this.saving = false;
        if (!res.ok) { this.err = res.msg || '保存失败，请稍后再试'; return; }
        window.store.toast(res.msg || '偏好已更新，推荐将随之调整');
        this.$emit('close');
      }
    },
    template: `
      <fm-modal title="编辑美食偏好" @close="$emit('close')">
        <h2>编辑美食偏好</h2><p class="modal-sub">完善偏好，让推荐更贴合你的口味</p>
        <div class="ep-sec">喜欢的菜系</div>
        <div class="field"><div class="tag-picker">
          <button v-for="c in s.categories" :key="c.id" type="button" class="tag-opt" :class="{on: draft.cuisines.indexOf(c.id) >= 0}" @click="toggle(draft.cuisines, c.id)">{{ c.emoji }} {{ c.name }}</button></div></div>
        <div class="ep-sec">口味</div>
        <div class="field"><div class="tag-picker">
          <button v-for="t in s.tags.taste" :key="t" type="button" class="tag-opt" :class="{on: draft.tastes.indexOf(t) >= 0}" @click="toggle(draft.tastes, t)">{{ t }}</button></div></div>
        <div class="ep-sec">人均区间</div>
        <div class="field"><div style="display:flex;gap:10px;align-items:center">
          <input class="input" style="width:110px" type="number" v-model.number="draft.priceMin">
          <span>~</span><input class="input" style="width:110px" type="number" v-model.number="draft.priceMax"></div></div>
        <div class="ep-sec">常驻商圈</div>
        <div class="field"><select class="select" style="max-width:240px" v-model="draft.districts[0]">
          <option v-for="d in s.districts" :key="d.id" :value="d.id">{{ d.name }}</option></select></div>
        <div class="ep-sec">忌口 / 过敏原</div>
        <div class="field"><div class="tag-picker">
          <button v-for="a in s.tags.avoid" :key="a" type="button" class="tag-opt" :class="{on: draft.avoids.indexOf(a) >= 0}" @click="toggle(draft.avoids, a)">{{ a }}</button></div></div>
        <div v-if="err" class="dialog-error" role="alert">{{ err }}</div>
        <div class="modal-actions"><button class="btn btn-ghost" type="button" @click="$emit('close')">取消</button><button class="btn btn-primary" type="button" :disabled="saving" @click="save">{{ saving ? '保存中…' : '保存偏好' }}</button></div>
      </fm-modal>`
  });

  /* ---------- 账号安全弹窗（仅修改密码） ---------- */
  Vue.component('change-password-dialog', {
    data: function () {
      return {
        pwd: { currentPassword: '', newPassword: '', confirmPassword: '' },
        show: { current: false, next: false, confirm: false },
        pwdErr: '', pwdSaving: false, revoking: false
      };
    },
    computed: { s: function () { return window.store; } },
    methods: {
      logoutAll: async function () {
        if (this.revoking || this.pwdSaving) return;
        this.pwdErr = ''; this.revoking = true;
        var result = await window.store.logout(true);
        this.revoking = false;
        if (!result.ok) { this.pwdErr = result.msg; return; }
        this.$emit('close'); window.store.ui.showLogin = true;
      },
      submitPwd: async function () {
        this.pwdErr = '';
        var f = this.pwd;
        if (!f.currentPassword) { this.pwdErr = '请输入当前密码'; return; }
        if (f.newPassword.length < 6) { this.pwdErr = '新密码至少 6 位'; return; }
        if (f.newPassword === f.currentPassword) { this.pwdErr = '新密码不能与当前密码相同'; return; }
        if (f.newPassword !== f.confirmPassword) { this.pwdErr = '两次输入的新密码不一致'; return; }
        if (this.pwdSaving || this.revoking) return;
        this.pwdSaving = true;
        var res = await window.store.changePassword(f.currentPassword, f.newPassword);
        this.pwdSaving = false;
        if (!res.ok) { this.pwdErr = res.msg || '修改失败，请稍后再试'; return; }
        window.store.toast('密码修改成功，请使用新密码重新登录');
        this.$emit('close');
        window.store.ui.loginMode = 'login';
        window.store.ui.showLogin = true;
      }
    },
    template: `
      <fm-modal title="修改密码" @close="$emit('close')">
        <h2>账号安全</h2><p class="modal-sub">修改密码后，所有设备会立即退出登录。</p>
        <div class="ep-sec">账号安全 · 修改密码</div>
        <div class="field"><label for="cp-cur">当前密码</label><div class="password-input"><input id="cp-cur" class="input" :type="show.current ? 'text' : 'password'" autocomplete="current-password" v-model="pwd.currentPassword"><button type="button" :aria-label="show.current ? '隐藏当前密码' : '显示当前密码'" @click="show.current=!show.current">{{ show.current ? '隐藏' : '显示' }}</button></div></div>
        <div class="field"><label for="cp-new">新密码</label><div class="password-input"><input id="cp-new" class="input" :type="show.next ? 'text' : 'password'" autocomplete="new-password" v-model="pwd.newPassword"><button type="button" :aria-label="show.next ? '隐藏新密码' : '显示新密码'" @click="show.next=!show.next">{{ show.next ? '隐藏' : '显示' }}</button></div></div>
        <div class="field"><label for="cp-cfm">确认新密码</label><div class="password-input"><input id="cp-cfm" class="input" :type="show.confirm ? 'text' : 'password'" autocomplete="new-password" v-model="pwd.confirmPassword" @keyup.enter="submitPwd"><button type="button" :aria-label="show.confirm ? '隐藏确认密码' : '显示确认密码'" @click="show.confirm=!show.confirm">{{ show.confirm ? '隐藏' : '显示' }}</button></div></div>
        <div v-if="pwdErr" class="dialog-error" role="alert">{{ pwdErr }}</div>
        <div class="modal-actions"><button class="btn btn-ghost" type="button" @click="$emit('close')">取消</button><button class="btn btn-primary" type="button" :disabled="pwdSaving || revoking" @click="submitPwd">{{ pwdSaving ? '修改中…' : '确认修改密码' }}</button></div>
        <div class="session-security"><b>结束全部登录会话</b><p>包含当前设备；再次使用时需重新登录。</p><button class="btn btn-ghost" type="button" :disabled="pwdSaving || revoking" @click="logoutAll">{{ revoking ? '正在退出…' : '退出所有设备' }}</button></div>
      </fm-modal>`
  });

  /* ---------- 顶部导航：桌面与移动端共享 navLinks ---------- */
  Vue.component('header-navigation', {
    props: ['navLinks', 'currentFull', 'brandHref', 'avatarHref'],
    data: function () { return { moreOpen: false, userOpen: false, drawerOpen: false, scrolled: false, aboutOpen: false, annOpen: false, keyword: '' }; },
    computed: {
      s: function () { return window.store; },
      me: function () { return window.store.me(); },
      isStaff: function () { var m = this.me; return !!m && (m.role === 'merchant' || m.role === 'admin'); },
      isFront: function () { return this.navLinks && this.navLinks.some(function (x) { return x.path === '/'; }); },
      unreadAnnouncements: function () { return window.store.publishedAnnouncements().length > 0; },
      latestAnns: function () { return window.store.publishedAnnouncements().slice(0, 3); },
      drawerLinks: function () {
        if (!this.isFront) return this.navLinks || [];
        return (this.navLinks || []).concat([
          { action: 'merchant', label: '商家入驻', icon: '◇' }
        ]);
      }
    },
    watch: {
      currentFull: function () { this.closeMenus(); this.closeDrawer(); }
    },
    mounted: function () {
      var self = this;
      this._outside = function (e) { var popover = e.target.closest ? e.target.closest('.nav-popover') : null; if (!popover) self.closeMenus(); };
      this._key = function (e) { if (e.key === 'Escape') { self.closeMenus(); self.closeDrawer(); } };
      this._scroll = function () { self.scrolled = window.scrollY > 8; };
      document.addEventListener('click', this._outside);
      document.addEventListener('keydown', this._key);
      window.addEventListener('scroll', this._scroll, { passive: true }); this._scroll();
    },
    beforeUnmount: function () {
      document.removeEventListener('click', this._outside); document.removeEventListener('keydown', this._key); window.removeEventListener('scroll', this._scroll);
      document.body.classList.remove('overlay-open');
    },
    methods: {
      isActive: function (path) {
        var cur = (this.currentFull || '/').split('?')[0];
        if (path === '/') return cur === '/' || cur === '';
        if (path === '/merchant' || path === '/admin') return cur === path;
        return cur === path || cur.indexOf(path + '/') === 0;
      },
      closeMenus: function () { this.moreOpen = false; this.userOpen = false; this.annOpen = false; },
      toggleMore: function () { this.userOpen = false; this.annOpen = false; this.moreOpen = !this.moreOpen; },
      toggleUser: function () { this.moreOpen = false; this.annOpen = false; this.userOpen = !this.userOpen; },
      focusFirst: function (refName) { var self = this; this.$nextTick(function () { var box = self.$refs[refName]; var item = box && box.querySelector('[role="menuitem"]'); if (item) item.focus(); }); },
      openMoreByKeyboard: function (e) { if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.moreOpen = true; this.focusFirst('moreMenu'); } },
      openUserByKeyboard: function (e) { if (e.key === 'ArrowDown') { e.preventDefault(); this.userOpen = true; this.focusFirst('userMenu'); } },
      search: function () { var q = this.keyword.trim(); this.closeMenus(); window.location.hash = '/search?q=' + encodeURIComponent(q); },
      navigate: function (item, e) {
        if (item.action === 'merchant') { e && e.preventDefault(); this.closeDrawer(); this.closeMenus(); if (!this.s.requireLogin()) return; this.s.ui.showMerchantApply = true; return; }
        if (item.path === '/publish' && !this.s.isLoggedIn()) { e.preventDefault(); this.closeDrawer(); this.s.ui.returnTo = '/publish'; this.s.requireLogin(); return; }
        this.closeDrawer(); this.closeMenus();
      },
      closeDrawer: function () { this.drawerOpen = false; document.body.classList.remove('overlay-open'); },
      toggleDrawer: function () { this.drawerOpen = !this.drawerOpen; document.body.classList.toggle('overlay-open', this.drawerOpen); this.closeMenus(); },
      openLogin: function () { this.closeDrawer(); this.closeMenus(); this.s.ui.loginMode = 'login'; this.s.ui.returnTo = null; this.s.ui.showLogin = true; },
      logout: function () { this.closeMenus(); this.s.logout(); },
      about: function () { this.closeMenus(); this.aboutOpen = true; },
      toggleAnn: function () { var v = !this.annOpen; this.closeMenus(); this.annOpen = v; },
      annDate: function (a) { return new Date(a.publishAt || a.createdAt).toLocaleDateString('zh-CN'); },
      annTypeName: function (t) { return window.store.announcementType(t); }
    },
    template: `
      <header class="topbar" :class="{'is-scrolled': scrolled}">
        <div class="topbar-inner">
          <a class="brand" :href="brandHref" aria-label="FoodMap 首页" @click="closeDrawer">
            <span class="brand-logo" aria-hidden="true"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-7-5.5-7-11a7 7 0 0 1 14 0c0 5.5-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/></svg></span><span class="brand-name">FoodMap</span>
          </a>
          <nav class="nav-desktop" aria-label="主导航">
            <a v-for="l in navLinks" :key="l.path" :href="'#' + l.path" class="nav-link" :class="{active: isActive(l.path)}" :aria-current="isActive(l.path) ? 'page' : null" @click="navigate(l, $event)">{{ l.label }}</a>
          </nav>
          <div class="topbar-right">
            <form v-if="!isStaff" class="nav-search" @submit.prevent="search">
              <label class="sr-only" for="nav-search-input">搜索餐厅、菜品或攻略</label>
              <span class="nav-search-icon" aria-hidden="true">⌕</span>
              <input id="nav-search-input" v-model="keyword" placeholder="搜索餐厅、菜品或攻略" autocomplete="off">
              <button type="submit">搜索</button>
            </form>
            <div v-if="isFront" class="nav-popover desktop-action">
              <button class="text-icon-button" aria-haspopup="menu" :aria-expanded="moreOpen" @click="toggleMore" @keydown="openMoreByKeyboard"><span aria-hidden="true">•••</span><span>更多</span></button>
              <div v-if="moreOpen" ref="moreMenu" class="dropdown-menu more-menu" role="menu">
                <button role="menuitem" @click="navigate({action:'merchant'}, $event)"><span aria-hidden="true">◇</span><span>商家入驻</span></button>
                <button role="menuitem" @click="about"><span aria-hidden="true">ⓘ</span><span>关于 FoodMap</span></button>
              </div>
            </div>
            <div class="nav-popover bell-popover">
              <button class="icon-button bell-button" aria-label="公告中心" title="公告中心" :aria-expanded="annOpen" @click="toggleAnn"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 8-3 8h18s-3-1-3-8"/><path d="M13.7 20a2 2 0 0 1-3.4 0"/></svg><i v-if="unreadAnnouncements" class="notice-dot" aria-label="有公告"></i></button>
              <div v-if="annOpen" class="ann-panel" role="menu" aria-label="站内公告">
                <div class="ann-panel-hd"><b>站内公告</b><a href="#/announcements" @click="annOpen=false">更多公告</a></div>
                <div class="ann-pop-list">
                  <a v-for="a in latestAnns" :key="a.id" class="ann-pop-item" :href="'#/announcements?open=' + encodeURIComponent(a.id)" @click="annOpen=false">
                    <span class="announcement-type" :class="'type-' + a.type">{{ annTypeName(a.type) }}</span>
                    <span class="tx"><b>{{ a.title }}</b><small>{{ annDate(a) }}</small></span>
                  </a>
                  <div v-if="!latestAnns.length" class="ann-empty">暂无公告</div>
                </div>
              </div>
            </div>
            <div v-if="me && !isStaff" class="nav-popover account-popover">
              <button class="avatar-chip" aria-haspopup="menu" :aria-expanded="userOpen" @click="toggleUser" @keydown="openUserByKeyboard"><fm-avatar :user="me" class="avatar"></fm-avatar><span class="nickname">{{ me.nickname }}</span><span class="desktop-action chevron" aria-hidden="true">⌄</span></button>
              <div v-if="userOpen" ref="userMenu" class="dropdown-menu user-menu" role="menu">
                <a :href="avatarHref" role="menuitem" @click="closeMenus"><span aria-hidden="true">○</span><span>个人中心</span></a>
                <button role="menuitem" @click="logout"><span aria-hidden="true">↪</span><span>退出登录</span></button>
              </div>
            </div>
            <button v-else-if="isStaff" class="btn btn-primary login-button" @click="logout">退出登录</button>
            <button v-else class="btn btn-primary login-button" @click="openLogin">登录 / 注册</button>
            <button class="icon-button hamburger" :aria-expanded="drawerOpen" aria-controls="mobile-navigation" aria-label="打开导航菜单" @click="toggleDrawer"><span aria-hidden="true">☰</span></button>
          </div>
        </div>
        <transition name="fade"><div v-if="drawerOpen" class="drawer-mask" @click="closeDrawer"></div></transition>
        <transition name="slide"><aside v-if="drawerOpen" id="mobile-navigation" class="drawer" role="dialog" aria-modal="true" aria-label="移动端导航">
          <div class="drawer-head"><b>导航</b><button class="icon-button" aria-label="关闭导航菜单" @click="closeDrawer">×</button></div>
          <nav aria-label="移动端导航">
            <a v-for="l in drawerLinks" :key="l.path || l.action" :href="l.path ? '#' + l.path : '#/'" class="drawer-link" :class="{active: l.path && isActive(l.path)}" :aria-current="l.path && isActive(l.path) ? 'page' : null" @click="navigate(l, $event)"><span v-if="l.icon" aria-hidden="true">{{ l.icon }}</span>{{ l.label }}</a>
          </nav>
        </aside></transition>
        <fm-modal v-if="aboutOpen" title="关于 FoodMap" @close="aboutOpen=false"><h2>关于 FoodMap</h2><p class="modal-sub about-copy">FoodMap 帮你发现城市餐厅、真实菜品评价与本地食客攻略，让每一次用餐选择更有依据。</p><button class="btn btn-primary btn-block" @click="aboutOpen=false">知道了</button></fm-modal>
      </header>`
  });

  /* ---------- 登录 / 注册弹窗（注册含兴趣偏好首登引导，FR-U03） ---------- */
  Vue.component('login-modal', {
    props: { mode: { type: String, default: 'login' } },
    data: function () {
      return {
        tab: this.mode, err: '', loggingIn: false,
        loginForm: { username: '辣味小雯', password: '123456' },
        reg: { username: '', password: '', nickname: '', cuisines: [], tastes: [], priceMin: 30, priceMax: 100, district: 'wenhui', avoids: [] },
        demoUsers: [
          { username: 'user1', label: '辣味小雯', note: '重辣党' },
          { username: 'user2', label: '清蒸阿岚', note: '清淡粤鲜' },
          { username: 'user3', label: '甜品喵喵', note: '甜品咖啡' },
          { username: 'user4', label: '干饭小赵', note: '低价快餐' },
          { username: 'merchant1', label: '巷里川味馆店主', note: '商家工作台' },
          { username: 'admin', label: '平台管理员', note: '管理后台' }
        ]
      };
    },
    computed: {
      s: function () { return window.store; },
      priceRanges: function () { return [[15, 45], [30, 80], [50, 100], [60, 120], [90, 200]]; }
    },
    methods: {
      doLogin: async function () {
        if (this.loggingIn) return;
        this.loggingIn = true; this.err = '';
        try {
          var entered = this.loginForm.username.trim();
          var demo = this.demoUsers.find(function (item) { return item.label === entered || item.username === entered; });
          var res = await Promise.resolve(window.store.login(demo ? demo.username : entered, this.loginForm.password));
          this.err = res.ok ? '' : res.msg;
        } finally { this.loggingIn = false; }
      },
      quickLogin: function (u) {
        this.loginForm.username = u.label; this.loginForm.password = '123456';
        this.doLogin();
      },
      toggle: function (arr, v) {
        var i = arr.indexOf(v);
        if (i >= 0) arr.splice(i, 1); else arr.push(v);
      },
      doRegister: async function (skipPrefs) {
        if (this.loggingIn) return;
        this.err = '';
        if (!this.reg.username || this.reg.username.length < 3) { this.err = '用户名至少 3 个字符'; return; }
        if (!this.reg.password || this.reg.password.length < 6) { this.err = '密码至少 6 位'; return; }
        var payload = {
          username: this.reg.username.trim(), password: this.reg.password, nickname: this.reg.nickname.trim(),
          cuisines: skipPrefs ? [] : this.reg.cuisines, tastes: skipPrefs ? [] : this.reg.tastes,
          priceMin: this.reg.priceMin, priceMax: this.reg.priceMax,
          district: this.reg.district, avoids: this.reg.avoids
        };
        this.loggingIn = true;
        try {
          var res = await Promise.resolve(window.store.register(payload));
          if (!res.ok) this.err = res.msg;
        } finally { this.loggingIn = false; }
      }
    },
    template:
      '<fm-modal title="登录或注册" @close="$emit(\'close\')">' +
      '  <h2>欢迎来到 FoodMap</h2>' +
      '  <p class="modal-sub">登录后可收藏、点评、到店打卡并获得个性化推荐</p>' +
      '  <div class="auth-tabs">' +
      '    <button :class="{on: tab === \'login\'}" @click="tab = \'login\'; err = \'\'">登录</button>' +
      '    <button :class="{on: tab === \'register\'}" @click="tab = \'register\'; err = \'\'">注册新账号</button>' +
      '  </div>' +

      '  <div v-if="tab === \'login\'">' +
      '    <div class="field"><label for="lg-u">用户名</label><input id="lg-u" class="input" v-model="loginForm.username" @keyup.enter="doLogin"></div>' +
      '    <div class="field"><label for="lg-p">密码</label><input id="lg-p" class="input" type="password" v-model="loginForm.password" @keyup.enter="doLogin"></div>' +
      '    <div v-if="err" class="field err" role="alert">{{ err }}</div>' +
      '    <button class="btn btn-primary btn-block" :disabled="loggingIn" @click="doLogin">{{ loggingIn ? "登录中…" : "登 录" }}</button>' +
      '    <div class="field" style="margin-top:14px"><label>快速登录（密码均为 123456）</label>' +
      '      <div class="tag-picker">' +
      '        <button v-for="u in demoUsers" :key="u.username" class="tag-opt" @click="quickLogin(u)">{{ u.label }}</button>' +
      '      </div>' +
      '      <p class="modal-sub" style="margin:8px 0 0">食客账号按口味偏好区分；店主账号进入商家工作台，平台管理员进入管理后台。</p>' +
      '    </div>' +
      '  </div>' +

      '  <div v-else>' +
      '    <div class="field"><label for="rg-u">用户名 *</label><input id="rg-u" class="input" v-model="reg.username" placeholder="至少 3 个字符"></div>' +
      '    <div class="field"><label for="rg-p">密码 *</label><input id="rg-p" class="input" type="password" v-model="reg.password" placeholder="至少 6 位"></div>' +
      '    <div class="field"><label for="rg-n">昵称</label><input id="rg-n" class="input" v-model="reg.nickname" placeholder="不填默认为用户名"></div>' +
      '    <div class="field"><label>喜欢的菜系（可多选）</label>' +
      '      <div class="tag-picker"><button v-for="c in s.categories" :key="c.id" class="tag-opt" :class="{on: reg.cuisines.indexOf(c.id) >= 0}" @click="toggle(reg.cuisines, c.id)">{{ c.emoji }} {{ c.name }}</button></div>' +
      '    </div>' +
      '    <div class="field"><label>口味偏好</label>' +
      '      <div class="tag-picker"><button v-for="t in s.tags.taste" :key="t" class="tag-opt" :class="{on: reg.tastes.indexOf(t) >= 0}" @click="toggle(reg.tastes, t)">{{ t }}</button></div>' +
      '    </div>' +
      '    <div class="field"><label>人均价格区间</label>' +
      '      <div class="tag-picker"><button v-for="pr in priceRanges" :key="pr[0]" class="tag-opt" :class="{on: reg.priceMin === pr[0]}" @click="reg.priceMin = pr[0]; reg.priceMax = pr[1]">¥{{ pr[0] }}-{{ pr[1] }}</button></div>' +
      '    </div>' +
      '    <div class="field"><label>常驻商圈</label>' +
      '      <select class="select" v-model="reg.district"><option v-for="d in s.districts" :key="d.id" :value="d.id">{{ d.name }}</option></select>' +
      '    </div>' +
      '    <div class="field"><label>忌口 / 过敏原（可选）</label>' +
      '      <div class="tag-picker"><button v-for="a in s.tags.avoid" :key="a" class="tag-opt" :class="{on: reg.avoids.indexOf(a) >= 0}" @click="toggle(reg.avoids, a)">{{ a }}</button></div>' +
      '    </div>' +
      '    <div v-if="err" class="field err" role="alert">{{ err }}</div>' +
      '    <button class="btn btn-primary btn-block" :disabled="loggingIn" @click="doRegister(false)">注册并生成我的推荐</button>' +
      '    <button class="btn btn-ghost btn-block" :disabled="loggingIn" style="margin-top:8px" @click="doRegister(true)">跳过偏好，直接注册</button>' +
      '  </div>' +
      '</fm-modal>'
  });

  /* ---------- 商家入驻申请（FR-B07） ---------- */
  Vue.component('merchant-apply-modal', {
    data: function () {
      return { form: { name: '', phone: '', category: 'chuancai', license: '' }, err: '', done: false, submitting: false };
    },
    computed: { s: function () { return window.store; } },
    methods: {
      submit: async function () {
        if (this.submitting) return;
        this.err = '';
        if (!this.form.name.trim()) { this.err = '请填写商家名称'; return; }
        if (!/^1\d{10}$/.test(this.form.phone)) { this.err = '请填写 11 位手机号'; return; }
        if (!this.form.license.trim()) { this.err = '请填写营业执照注册号'; return; }
        this.submitting = true;
        var app = await window.store.submitMerchantApp(this.form);
        this.submitting = false;
        if (app && app.ok !== false) this.done = true;
        else this.err = app ? app.msg : '请先登录';
      }
    },
    template:
      '<fm-modal title="商家入驻申请" @close="$emit(\'close\')">' +
      '  <template v-if="!done">' +
      '    <h2>商家入驻申请</h2>' +
      '    <p class="modal-sub">提交资质并通过平台审核后，即可获得店铺维护权限</p>' +
      '    <div class="field"><label>商家名称 *</label><input class="input" v-model="form.name" placeholder="如：鲜味坊餐饮"></div>' +
      '    <div class="field"><label>联系电话 *</label><input class="input" v-model="form.phone" placeholder="11 位手机号"></div>' +
      '    <div class="field"><label>主营品类 *</label><select class="select" v-model="form.category"><option v-for="c in s.categories" :key="c.id" :value="c.id">{{ c.emoji }} {{ c.name }}</option></select></div>' +
      '    <div class="field"><label>营业执照注册号 *</label><input class="input" v-model="form.license" placeholder="统一社会信用代码"></div>' +
      '    <div v-if="err" class="field err" role="alert">{{ err }}</div>' +
      '    <button class="btn btn-primary btn-block" :disabled="submitting" @click="submit">{{ submitting ? "提交中…" : "提交申请" }}</button>' +
      '  </template>' +
      '  <template v-else>' +
      '    <h2>✅ 申请已提交</h2>' +
      '    <p class="modal-sub">平台管理员将七日内处理你的申请。审核通过后账号自动升级为商家角色。</p>' +
      '    <button class="btn btn-primary btn-block" @click="$emit(\'close\')">知道了</button>' +
      '  </template>' +
      '</fm-modal>'
  });
})();
