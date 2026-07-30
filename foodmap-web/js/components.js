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

  /* ---------- 封面：本地图片优先，渐变 + emoji 作为缺图兜底 ---------- */
  Vue.component('fm-cover', {
    props: { hue: { type: Number, default: 200 }, emoji: { type: String, default: '🍽️' }, image: String, alt: String, badge: String, small: Boolean },
    data: function () { return { imageFailed: false }; },
    computed: {
      bg: function () {
        return 'linear-gradient(135deg, hsl(' + this.hue + ',72%,58%), hsl(' + ((this.hue + 40) % 360) + ',68%,46%))';
      },
      showImage: function () { return !!this.image && !this.imageFailed; }
    },
    template: '<div class="cover" :class="{small: small}" :style="{background: bg}" role="img" :aria-label="alt || emoji">' +
      '<img v-if="showImage" :src="image" :alt="alt || emoji" loading="lazy" @error="imageFailed = true">' +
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
      submitReply: function () {
        var res = window.store.replyReview(this.rv.id, this.replyText.trim());
        if (res.ok) { this.replying = false; this.replyText = ''; }
        else window.store.toast(res.msg);
      }
    },
    template:
      '<div class="review-item">' +
      '  <div class="review-head">' +
      '    <span class="avatar">{{ author.avatar }}</span>' +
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
      '  <div v-if="rv.images" class="review-imgs">' +
      '    <img v-if="mediaImage" v-for="i in rv.images" :key="i" class="ph" :src="mediaImage" :alt="dish ? dish.name : (rest ? rest.name : \'点评图片\')" loading="lazy" :style="{objectPosition: ((i * 23) % 80) + \'% center\'}">' +
      '    <span v-else v-for="i in rv.images" :key="i" class="ph">🍴</span>' +
      '  </div>' +
      '  <div v-if="rv.reply" class="review-reply"><span class="from">商家回复：</span>{{ rv.reply.content }}</div>' +
      '  <div class="review-ops">' +
      '    <button class="btn btn-ghost btn-sm" :class="{liked: liked}" @click="like">{{ liked ? "已赞" : "👍 有用" }}（{{ rv.likeCount }}）</button>' +
      '    <button v-if="canReply && !rv.reply" class="btn btn-ghost btn-sm" @click="replying = !replying">回复</button>' +
      '  </div>' +
      '  <div v-if="replying" style="margin-top:10px;display:flex;gap:8px">' +
      '    <input class="input" v-model="replyText" placeholder="以商家身份礼貌回复…" @keyup.enter="submitReply">' +
      '    <button class="btn btn-primary btn-sm" @click="submitReply">发送</button>' +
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

  /* ---------- 优惠券（撕票样式） ---------- */
  Vue.component('coupon-ticket', {
    props: { p: Object },
    computed: {
      s: function () { return window.store; },
      rest: function () { return window.store.restaurantById(this.p.restaurantId); },
      status: function () { return window.store.promoStatus(this.p); },
      left: function () { return this.p.stock - this.p.claimed; },
      pct: function () { return Math.round((this.claimedRatio()) * 100); },
      cls: function () {
        return { FULL_REDUCTION: '', DISCOUNT: 'discount', VOUCHER: 'voucher', GIFT: 'gift' }[this.p.type] || '';
      },
      valText: function () {
        if (this.p.type === 'FULL_REDUCTION') return '¥' + this.p.discountValue;
        if (this.p.type === 'DISCOUNT') return (this.p.discountValue * 10) + ' 折';
        if (this.p.type === 'VOUCHER') return '¥' + this.p.discountValue;
        return '赠品';
      },
      condText: function () {
        if (this.p.type === 'GIFT') return this.p.discountValue;
        return this.p.threshold > 0 ? '满 ' + this.p.threshold + ' 可用' : '无门槛';
      },
      endText: function () { return new Date(this.p.endAt).toLocaleDateString('zh-CN') + ' 截止'; },
      claimed: function () { return window.store.claimCount(this.p.id) > 0; }
    },
    methods: {
      claimedRatio: function () { return this.p.stock ? this.p.claimed / this.p.stock : 1; },
      claim: function () { window.store.claimPromotion(this.p.id); }
    },
    template:
      '<div class="coupon-ticket" :class="cls">' +
      '  <div class="coupon-left"><div class="val">{{ valText }}</div><div class="cond">{{ condText }}</div></div>' +
      '  <div class="coupon-right">' +
      '    <div class="ttl">{{ p.title }}</div>' +
      '    <div class="meta">{{ rest ? rest.name : "" }} · {{ endText }}</div>' +
      '    <div class="ops">' +
      '      <span class="stock-bar"><i :style="{width: pct + \'%\'}"></i></span>' +
      '      <span class="meta">剩余 {{ left }}</span>' +
      '      <button v-if="status === \'进行中\'" class="btn btn-primary btn-sm" style="margin-left:auto" :disabled="claimed && s.claimCount(p.id) >= p.perUserLimit" @click="claim">{{ claimed ? "再领一张" : "领取" }}</button>' +
      '      <span v-else class="pill gray" style="margin-left:auto">{{ status }}</span>' +
      '    </div>' +
      '  </div>' +
      '</div>'
  });

  /* ---------- 弹窗基座（Esc 关闭 + 初始聚焦，键盘可达） ---------- */
  Vue.component('fm-modal', {
    props: { wide: Boolean, title: String },
    mounted: function () {
      var self = this;
      this._onKey = function (e) { if (e.key === 'Escape') self.$emit('close'); };
      document.addEventListener('keydown', this._onKey);
      var el = this.$el.querySelector('.modal');
      if (el) { el.setAttribute('tabindex', '-1'); el.focus(); }
    },
    beforeUnmount: function () { document.removeEventListener('keydown', this._onKey); },
    template:
      '<div class="modal-mask" @click.self="$emit(\'close\')">' +
      '  <div class="modal modal-wrap" :class="{wide: wide}" role="dialog" :aria-label="title">' +
      '    <button class="modal-close" aria-label="关闭" @click="$emit(\'close\')">✕</button>' +
      '    <slot></slot>' +
      '  </div>' +
      '</div>'
  });

  /* ---------- 登录 / 注册弹窗（注册含兴趣偏好首登引导，FR-U03） ---------- */
  Vue.component('login-modal', {
    props: { mode: { type: String, default: 'login' } },
    data: function () {
      return {
        tab: this.mode, err: '', loggingIn: false,
        loginForm: { username: 'user1', password: '123456' },
        reg: { username: '', password: '', nickname: '', cuisines: [], tastes: [], priceMin: 30, priceMax: 100, district: 'wenhui', avoids: [] },
        demoUsers: ['user1', 'user2', 'user3', 'user4', 'merchant1', 'admin']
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
          var res = await Promise.resolve(window.store.login(this.loginForm.username.trim(), this.loginForm.password));
          this.err = res.ok ? '' : res.msg;
        } finally { this.loggingIn = false; }
      },
      quickLogin: function (u) {
        this.loginForm.username = u; this.loginForm.password = '123456';
        this.doLogin();
      },
      toggle: function (arr, v) {
        var i = arr.indexOf(v);
        if (i >= 0) arr.splice(i, 1); else arr.push(v);
      },
      doRegister: async function (skipPrefs) {
        this.err = '';
        if (!this.reg.username || this.reg.username.length < 3) { this.err = '用户名至少 3 个字符'; return; }
        if (!this.reg.password || this.reg.password.length < 6) { this.err = '密码至少 6 位'; return; }
        var payload = {
          username: this.reg.username.trim(), password: this.reg.password, nickname: this.reg.nickname.trim(),
          cuisines: skipPrefs ? [] : this.reg.cuisines, tastes: skipPrefs ? [] : this.reg.tastes,
          priceMin: this.reg.priceMin, priceMax: this.reg.priceMax,
          district: this.reg.district, avoids: this.reg.avoids
        };
        var res = await Promise.resolve(window.store.register(payload));
        if (!res.ok) this.err = res.msg;
      }
    },
    template:
      '<fm-modal title="登录或注册" @close="$emit(\'close\')">' +
      '  <h2>欢迎来到 FoodMap</h2>' +
      '  <p class="modal-sub">登录后可收藏、点评、领取优惠并获得个性化推荐</p>' +
      '  <div class="auth-tabs">' +
      '    <button :class="{on: tab === \'login\'}" @click="tab = \'login\'; err = \'\'">登录</button>' +
      '    <button :class="{on: tab === \'register\'}" @click="tab = \'register\'; err = \'\'">注册新账号</button>' +
      '  </div>' +

      '  <div v-if="tab === \'login\'">' +
      '    <div class="field"><label for="lg-u">用户名</label><input id="lg-u" class="input" v-model="loginForm.username" @keyup.enter="doLogin"></div>' +
      '    <div class="field"><label for="lg-p">密码</label><input id="lg-p" class="input" type="password" v-model="loginForm.password" @keyup.enter="doLogin"></div>' +
      '    <div v-if="err" class="field err" role="alert">{{ err }}</div>' +
      '    <button class="btn btn-primary btn-block" :disabled="loggingIn" @click="doLogin">{{ loggingIn ? "登录中…" : "登 录" }}</button>' +
      '    <div class="field" style="margin-top:14px"><label>演示账号一键登录（密码均为 123456）</label>' +
      '      <div class="tag-picker">' +
      '        <button v-for="u in demoUsers" :key="u" class="tag-opt" @click="quickLogin(u)">{{ u }}</button>' +
      '      </div>' +
      '      <p class="modal-sub" style="margin:8px 0 0">user1=重辣党 / user2=清淡粤鲜 / user3=甜品咖啡 / user4=低价快餐；merchant1/2 与 admin 登录后直达各自后台</p>' +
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
      '    <button class="btn btn-primary btn-block" @click="doRegister(false)">注册并生成我的推荐</button>' +
      '    <button class="btn btn-ghost btn-block" style="margin-top:8px" @click="doRegister(true)">跳过偏好，直接注册</button>' +
      '  </div>' +
      '</fm-modal>'
  });

  /* ---------- 商家入驻申请（FR-B07） ---------- */
  Vue.component('merchant-apply-modal', {
    data: function () {
      return { form: { name: '', phone: '', category: 'chuancai', license: '' }, err: '', done: false };
    },
    computed: { s: function () { return window.store; } },
    methods: {
      submit: function () {
        this.err = '';
        if (!this.form.name.trim()) { this.err = '请填写商家名称'; return; }
        if (!/^1\d{10}$/.test(this.form.phone)) { this.err = '请填写 11 位手机号'; return; }
        if (!this.form.license.trim()) { this.err = '请填写营业执照注册号'; return; }
        var app = window.store.submitMerchantApp(this.form);
        if (app) this.done = true;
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
      '    <button class="btn btn-primary btn-block" @click="submit">提交申请</button>' +
      '  </template>' +
      '  <template v-else>' +
      '    <h2>✅ 申请已提交</h2>' +
      '    <p class="modal-sub">平台管理员将七日内处理你的申请。审核通过后账号自动升级为商家角色。</p>' +
      '    <button class="btn btn-primary btn-block" @click="$emit(\'close\')">知道了</button>' +
      '  </template>' +
      '</fm-modal>'
  });
})();
