/* ============================================================
 * FoodMap 商家后台与管理后台（对应 Spec §5.6 / §6）
 * ============================================================ */
(function () {
  'use strict';
  var Pages = window.Pages;

  /* ==================== 后台布局（方案 A：左侧工作区导航 + 内容面板） ==================== */
  var WORKSPACE_NAV = {
    merchant: [
      { path: '/merchant', label: '经营总览' },
      { path: '/merchant/restaurant', label: '餐厅维护' },
      { path: '/merchant/dishes', label: '菜品维护' },
      { path: '/merchant/reviews', label: '点评回复' }
    ],
    admin: [
      { path: '/admin', label: '数据看板' },
      { path: '/admin/announcements', label: '公告管理' },
      { path: '/admin/audits', label: '内容审核' },
      { path: '/admin/users', label: '用户管理' },
      { path: '/admin/tags', label: '分类标签' }
    ]
  };

  Pages.AdminShell = {
    data: function () { return { current: window.location.hash || '#/', showEditProfile: false }; },
    computed: {
      me: function () { return window.store.me(); },
      role: function () { return this.me && (this.me.role === 'admin' || this.me.role === 'merchant') ? this.me.role : 'merchant'; },
      links: function () { return WORKSPACE_NAV[this.role] || []; },
      workspaceTitle: function () { return this.role === 'admin' ? '平台管理后台' : '商家工作台'; },
      workspaceLabel: function () { return this.role === 'admin' ? '管理后台' : '商家工作区'; },
      currentPath: function () { return (this.current || '#/').replace(/^#/, '').split('?')[0] || '/'; }
    },
    mounted: function () { this._hashChange = function () { this.current = window.location.hash || '#/'; }.bind(this); window.addEventListener('hashchange', this._hashChange); },
    beforeUnmount: function () { window.removeEventListener('hashchange', this._hashChange); },
    methods: {
      isActive: function (path) {
        if (path === '/merchant' || path === '/admin') return this.currentPath === path;
        return this.currentPath === path || this.currentPath.indexOf(path + '/') === 0;
      }
    },
    template: `
      <div class="admin-layout">
        <aside class="admin-sidebar">
          <div class="admin-sidebar-head">
            <span class="admin-kicker">FoodMap · 工作台</span>
            <div class="admin-identity">
              <fm-avatar :user="me" class="admin-avatar"></fm-avatar>
              <div><h2>{{ workspaceTitle }}</h2><p>{{ me ? me.nickname : '' }}</p></div>
            </div>
            <button v-if="role === 'merchant'" class="admin-edit-profile" type="button" @click="showEditProfile = true">编辑头像与昵称</button>
          </div>
          <nav class="admin-sidebar-nav" :aria-label="workspaceLabel">
            <div class="admin-sidebar-label">{{ workspaceLabel }}</div>
            <a v-for="item in links" :key="item.path" :href="'#' + item.path" :class="{on: isActive(item.path)}" :aria-current="isActive(item.path) ? 'page' : null">
              <span>{{ item.label }}</span><b aria-hidden="true">→</b>
            </a>
          </nav>
          <div class="admin-sidebar-foot"><span>{{ role === 'admin' ? '平台管理员' : '入驻商家' }}</span><small>登录状态正常</small></div>
        </aside>
        <section class="admin-main"><slot></slot></section>
        <edit-profile-dialog v-if="role === 'merchant' && showEditProfile" @close="showEditProfile = false"></edit-profile-dialog>
      </div>`
  };

  function merchantOf() {
    var m = window.store.me();
    return m && m.role === 'merchant' ? m : null;
  }
  function myRestaurants() {
    var m = merchantOf();
    return m ? window.store.restaurants.filter(function (r) { return r.merchantId === m.merchantId; }) : [];
  }
  function districtFromAddress(address) {
    var text = (address || '').replace(/\s+/g, '');
    if (!text) return null;
    return window.store.districts.find(function (d) {
      var name = d.name.replace(/\s+/g, '');
      var shortName = name.replace(/商圈$/, '');
      return text.indexOf(name) >= 0 || text.indexOf(shortName) >= 0;
    }) || null;
  }
  function districtForForm(form) {
    return districtFromAddress(form.address) ||
      window.store.districts.find(function (d) { return d.id === form.district; }) ||
      window.store.districts[0];
  }

  /* ==================== 商家：经营总览 ==================== */
  Pages.MerchantHome = {
    computed: {
      s: function () { return window.store; },
      me: function () { return merchantOf(); },
      rests: function () { return myRestaurants(); },
      dishCount: function () {
        var ids = this.rests.map(function (r) { return r.id; });
        return window.store.dishes.filter(function (d) { return ids.indexOf(d.restaurantId) >= 0; }).length;
      },
      publicReviewCount: function () {
        var ids = this.rests.map(function (r) { return r.id; });
        return window.store.reviews.filter(function (rv) { return ids.indexOf(rv.restaurantId) >= 0 && rv.auditStatus === 'approved'; }).length;
      },
      checkinCount: function () {
        var ids = this.rests.map(function (r) { return r.id; });
        return Object.keys(window.store.userState || {}).reduce(function (sum, uid) {
          return sum + ((window.store.userState[uid].checkins || []).filter(function (id) { return ids.indexOf(id) >= 0; }).length);
        }, 0);
      }
    },
    template:
      '<admin-shell>' +
      '  <div v-if="me" class="page-head"><h1>经营总览</h1><p class="desc">{{ me.nickname }}，这里是你的店铺数据</p></div>' +
      '  <div class="stat-grid">' +
      '    <div class="stat-card"><div class="num">{{ rests.length }}</div><div class="lbl">旗下餐厅</div></div>' +
      '    <div class="stat-card"><div class="num">{{ dishCount }}</div><div class="lbl">在售菜品</div></div>' +
      '    <div class="stat-card"><div class="num">{{ publicReviewCount }}</div><div class="lbl">公开点评</div></div>' +
      '    <div class="stat-card"><div class="num">{{ checkinCount }}</div><div class="lbl">累计打卡</div></div>' +
      '  </div>' +
      '  <div class="tbl-wrap"><table class="tbl"><thead><tr><th>餐厅</th><th>品类</th><th>评分</th><th>人均</th><th>状态</th></tr></thead><tbody>' +
      '    <tr v-for="r in rests" :key="r.id"><td><a :href="\'#/restaurants/\' + r.id" style="color:var(--brand)">{{ r.name }}</a></td>' +
      '    <td>{{ s.categoryName(r.category) }}</td><td>{{ s.ratingOf(r.id) || \'暂无\' }}</td><td>¥{{ r.avgPrice }}</td>' +
      '    <td><span class="pill" :class="r.status === \'open\' ? \'green\' : r.status === \'pending\' ? \'blue\' : \'gray\'">{{ {open:\'营业中\',pending:\'审核中\',closed:\'已停业\',rejected:\'未通过\'}[r.status] }}</span></td></tr>' +
      '  </tbody></table></div>' +
      '</admin-shell>',
    data: function () { return {}; }
  };

  /* ==================== 商家：餐厅维护 ==================== */
  Pages.MerchantRestaurant = {
    data: function () {
      return { editing: null, form: {}, err: '' };
    },
    computed: {
      s: function () { return window.store; },
      rests: function () { return myRestaurants(); }
    },
    methods: {
      startEdit: function (r) {
        this.editing = r ? r.id : 'new';
        this.form = r ? { name: r.name, category: r.category, avgPrice: r.avgPrice, district: r.district, phone: r.phone, hours: r.hours, address: r.address, tags: r.tags.slice() }
          : { name: '', category: 'chuancai', avgPrice: 50, district: ((merchantOf() || {}).profile || {}).districts ? merchantOf().profile.districts[0] : 'wenhui', phone: '', hours: '10:00-21:00', address: '', tags: [] };
        this.err = '';
      },
      save: function () {
        this.err = '';
        if (!this.form.name.trim()) { this.err = '请填写餐厅名称'; return; }
        var m = merchantOf();
        var selectedDistrict = districtForForm(this.form);
        this.form.district = selectedDistrict.id;
        if (this.editing === 'new') {
          var id = 'r' + (++window.DB._seq.restaurant);
          var created = {
            id: id, merchantId: m.merchantId, name: this.form.name.trim(), category: this.form.category,
            district: selectedDistrict.id, address: this.form.address || '待补充', lng: selectedDistrict.lng, lat: selectedDistrict.lat,
            avgPrice: +this.form.avgPrice || 50, phone: this.form.phone, hours: this.form.hours,
            tags: this.form.tags.slice(), hue: Math.floor(Math.random() * 360), status: 'pending', createdAt: Date.now(), baseRating: null
          };
          window.store.restaurants.push(created);
          if (window.FoodMapApi) window.FoodMapApi.send('/merchant/restaurants', 'POST', created).then(function (saved) { if (saved) Object.assign(created, saved); });
          window.store.toast('已提交，新餐厅需平台审核后上线');
        } else {
          var r = window.store.restaurantById(this.editing);
          if (!r || r.merchantId !== m.merchantId) { this.err = '不能修改其他商家的餐厅'; return; }
          // 关键字段修改 → 重新进入审核（FR-B01）
          var keyChanged = r.name !== this.form.name.trim() || r.category !== this.form.category || r.avgPrice !== +this.form.avgPrice || r.district !== selectedDistrict.id || r.address !== this.form.address;
          r.name = this.form.name.trim(); r.category = this.form.category; r.avgPrice = +this.form.avgPrice || r.avgPrice;
          r.district = selectedDistrict.id; r.lng = selectedDistrict.lng; r.lat = selectedDistrict.lat;
          r.phone = this.form.phone; r.hours = this.form.hours; r.address = this.form.address; r.tags = this.form.tags.slice();
          if (keyChanged && r.status === 'open') {
            r.status = 'pending';
            window.store.toast('关键信息已修改，需平台重新审核后展示');
          } else {
            window.store.toast('已保存');
          }
          if (window.FoodMapApi) window.FoodMapApi.send('/merchant/restaurants/' + r.id, 'PUT', r);
        }
        this.editing = null;
      },
      toggleStatus: function (r) {
        r.status = r.status === 'open' ? 'closed' : 'open';
        if (window.FoodMapApi) window.FoodMapApi.send('/merchant/restaurants/' + r.id, 'PUT', r);
        window.store.toast(r.status === 'open' ? '已恢复营业' : '已设置为停业');
      },
      toggleTag: function (t) {
        var i = this.form.tags.indexOf(t);
        if (i >= 0) this.form.tags.splice(i, 1); else this.form.tags.push(t);
      }
    },
    template:
      '<admin-shell>' +
      '  <div class="page-head" style="display:flex;align-items:center"><div><h1>餐厅维护</h1><p class="desc">关键信息（名称/品类/人均）修改后需重新审核</p></div>' +
      '    <button class="btn btn-primary btn-sm" style="margin-left:auto" @click="startEdit(null)">＋ 新增餐厅</button></div>' +
      '  <div class="tbl-wrap"><table class="tbl"><thead><tr><th>名称</th><th>品类</th><th>人均</th><th>状态</th><th>操作</th></tr></thead><tbody>' +
      '    <tr v-for="r in rests" :key="r.id"><td>{{ r.name }}</td><td>{{ s.categoryName(r.category) }}</td><td>¥{{ r.avgPrice }}</td>' +
      '    <td><span class="pill" :class="r.status === \'open\' ? \'green\' : r.status === \'pending\' ? \'blue\' : \'gray\'">{{ {open:\'营业中\',pending:\'审核中\',closed:\'已停业\',rejected:\'未通过\'}[r.status] }}</span></td>' +
      '    <td><button class="btn btn-ghost btn-sm" @click="startEdit(r)">编辑</button> ' +
      '    <button v-if="r.status === \'open\' || r.status === \'closed\'" class="btn btn-ghost btn-sm" @click="toggleStatus(r)">{{ r.status === \'open\' ? \'停业\' : \'恢复\' }}</button></td></tr>' +
      '  </tbody></table></div>' +
      '  <fm-modal v-if="editing" :wide="true" :title="editing === \'new\' ? \'新增餐厅\' : \'编辑餐厅\'" @close="editing = null">' +
      '    <h2 style="margin-bottom:16px">{{ editing === \'new\' ? \'新增餐厅\' : \'编辑餐厅\' }}</h2>' +
      '    <div class="field"><label>名称 *</label><input class="input" v-model="form.name"></div>' +
      '    <div class="field"><label>品类</label><select class="select" v-model="form.category"><option v-for="c in s.categories" :key="c.id" :value="c.id">{{ c.emoji }} {{ c.name }}</option></select></div>' +
      '    <div class="field"><label>人均价格（¥）</label><input class="input" type="number" min="1" v-model="form.avgPrice"></div>' +
      '    <div class="field"><label>所在商圈</label><select class="select" v-model="form.district"><option v-for="d in s.districts" :key="d.id" :value="d.id">{{ d.name }}</option></select></div>' +
      '    <div class="field"><label>详细地址</label><input class="input" v-model="form.address" placeholder="如：学府街 88 号"></div>' +
      '    <div class="field"><label>电话</label><input class="input" v-model="form.phone"></div>' +
      '    <div class="field"><label>营业时间</label><input class="input" v-model="form.hours"></div>' +
      '    <div class="field"><label>特色标签</label><div class="tag-picker">' +
      '      <button v-for="t in s.tags.taste.concat(s.tags.scene)" :key="t" class="tag-opt" :class="{on: form.tags.indexOf(t) >= 0}" @click="toggleTag(t)">{{ t }}</button></div></div>' +
      '    <div v-if="err" class="field err">{{ err }}</div>' +
      '    <button class="btn btn-primary btn-sm" @click="save">保存</button> ' +
      '    <button class="btn btn-ghost btn-sm" @click="editing = null">取消</button>' +
      '  </fm-modal>' +
      '</admin-shell>'
  };

  /* ==================== 商家：菜品维护 ==================== */
  Pages.MerchantDishes = {
    data: function () { return { editing: null, form: {}, err: '' }; },
    computed: {
      s: function () { return window.store; },
      rests: function () { return myRestaurants(); },
      dishes: function () {
        var ids = this.rests.map(function (r) { return r.id; });
        return window.store.dishes.filter(function (d) { return ids.indexOf(d.restaurantId) >= 0; });
      }
    },
    methods: {
      startEdit: function (d) {
        this.editing = d ? d.id : 'new';
        this.form = d ? { name: d.name, price: d.price, desc: d.desc, restaurantId: d.restaurantId, tags: d.tags.slice() }
          : { name: '', price: 20, desc: '', restaurantId: this.rests.length ? this.rests[0].id : '', tags: [] };
        this.err = '';
      },
      save: function () {
        this.err = '';
        if (!this.form.name.trim()) { this.err = '请填写菜品名称'; return; }
        var self = this;
        var own = this.rests.some(function (r) { return r.id === self.form.restaurantId; });
        if (!own) { this.err = '不能在其他商家的餐厅下操作菜品'; return; }
        if (this.editing === 'new') {
          var id = 'd' + (++window.DB._seq.dish);
          var created = {
            id: id, restaurantId: this.form.restaurantId, name: this.form.name.trim(), price: +this.form.price || 20,
            desc: this.form.desc, tags: this.form.tags.slice(), rating: 0, status: 'pending', recommend: 50,
            hue: Math.floor(Math.random() * 360)
          };
          window.store.dishes.push(created);
          if (window.FoodMapApi) window.FoodMapApi.send('/merchant/dishes', 'POST', created).then(function (saved) { if (saved) Object.assign(created, saved); });
          window.store.toast('菜品已提交，审核通过后上架');
        } else {
          var d = window.store.dishById(this.editing);
          if (!d || !this.rests.some(function (r) { return r.id === d.restaurantId; })) { this.err = '不能修改其他商家的菜品'; return; }
          d.name = this.form.name.trim(); d.price = +this.form.price || d.price; d.desc = this.form.desc; d.tags = this.form.tags.slice();
          if (window.FoodMapApi) window.FoodMapApi.send('/merchant/dishes/' + d.id, 'PUT', d);
          window.store.toast('已保存');
        }
        this.editing = null;
      },
      toggle: function (d) {
        d.status = d.status === 'on' ? 'off' : 'on';
        if (window.FoodMapApi) window.FoodMapApi.send('/merchant/dishes/' + d.id, 'PUT', d);
        window.store.toast(d.status === 'on' ? '已上架' : '已下架');
      },
      toggleTag: function (t) {
        var i = this.form.tags.indexOf(t);
        if (i >= 0) this.form.tags.splice(i, 1); else this.form.tags.push(t);
      }
    },
    template:
      '<admin-shell>' +
      '  <div class="page-head" style="display:flex;align-items:center"><div><h1>菜品维护</h1><p class="desc">新菜品需审核后上架；上下架即时生效</p></div>' +
      '    <button class="btn btn-primary btn-sm" style="margin-left:auto" @click="startEdit(null)" :disabled="!rests.length">＋ 新增菜品</button></div>' +
      '  <fm-empty v-if="!rests.length" text="请先创建餐厅"></fm-empty>' +
      '  <div v-else class="tbl-wrap"><table class="tbl"><thead><tr><th>菜品</th><th>所属餐厅</th><th>价格</th><th>评分</th><th>状态</th><th>操作</th></tr></thead><tbody>' +
      '    <tr v-for="d in dishes" :key="d.id"><td>{{ d.name }}</td><td>{{ s.restaurantById(d.restaurantId) ? s.restaurantById(d.restaurantId).name : \'\' }}</td>' +
      '    <td>¥{{ d.price }}</td><td>{{ d.rating || \'暂无\' }}</td>' +
      '    <td><span class="pill" :class="d.status === \'on\' ? \'green\' : d.status === \'pending\' ? \'blue\' : \'gray\'">{{ {on:\'在售\',off:\'已下架\',pending:\'审核中\',rejected:\'未通过\'}[d.status] }}</span></td>' +
      '    <td><button class="btn btn-ghost btn-sm" @click="startEdit(d)">编辑</button> ' +
      '    <button v-if="d.status === \'on\' || d.status === \'off\'" class="btn btn-ghost btn-sm" @click="toggle(d)">{{ d.status === \'on\' ? \'下架\' : \'上架\' }}</button></td></tr>' +
      '  </tbody></table></div>' +
      '  <fm-modal v-if="editing" :wide="true" :title="editing === \'new\' ? \'新增菜品\' : \'编辑菜品\'" @close="editing = null">' +
      '    <h2 style="margin-bottom:16px">{{ editing === \'new\' ? \'新增菜品\' : \'编辑菜品\' }}</h2>' +
      '    <div class="field"><label>所属餐厅</label><select class="select" v-model="form.restaurantId"><option v-for="r in rests" :key="r.id" :value="r.id">{{ r.name }}</option></select></div>' +
      '    <div class="field"><label>名称 *</label><input class="input" v-model="form.name"></div>' +
      '    <div class="field"><label>价格（¥）</label><input class="input" type="number" min="1" v-model="form.price"></div>' +
      '    <div class="field"><label>描述</label><input class="input" v-model="form.desc"></div>' +
      '    <div class="field"><label>口味标签</label><div class="tag-picker">' +
      '      <button v-for="t in s.tags.taste" :key="t" class="tag-opt" :class="{on: form.tags.indexOf(t) >= 0}" @click="toggleTag(t)">{{ t }}</button></div></div>' +
      '    <div v-if="err" class="field err">{{ err }}</div>' +
      '    <button class="btn btn-primary btn-sm" @click="save">保存</button> ' +
      '    <button class="btn btn-ghost btn-sm" @click="editing = null">取消</button>' +
      '  </fm-modal>' +
      '</admin-shell>'
  };

  /* ==================== 商家：优惠维护 ==================== */
  Pages.MerchantPromotions = {
    data: function () { return { editing: null, form: {}, err: '', redeemCode: '', redeemError: '', redeemResult: null }; },
    computed: {
      s: function () { return window.store; },
      rests: function () { return myRestaurants(); },
      promos: function () {
        var ids = this.rests.map(function (r) { return r.id; });
        return window.store.promotions.filter(function (p) { return ids.indexOf(p.restaurantId) >= 0; });
      }
    },
    methods: {
      startEdit: function () {
        this.editing = 'new';
        this.form = { restaurantId: this.rests.length ? this.rests[0].id : '', type: 'FULL_REDUCTION', title: '', threshold: 0, discountValue: 10, stock: 100, days: 30, perUserLimit: 1 };
        this.err = '';
      },
      save: function () {
        this.err = '';
        if (!this.form.title.trim()) { this.err = '请填写优惠标题'; return; }
        var self = this;
        if (!this.rests.some(function (r) { return r.id === self.form.restaurantId; })) { this.err = '不能为其他商家创建优惠'; return; }
        var id = 'p' + (++window.DB._seq.promotion);
        var created = {
          id: id, restaurantId: this.form.restaurantId, type: this.form.type, title: this.form.title.trim(),
          threshold: +this.form.threshold || 0, discountValue: this.form.type === 'GIFT' ? String(this.form.discountValue) : +this.form.discountValue,
          stock: +this.form.stock || 100, claimed: 0, startAt: Date.now(), endAt: Date.now() + (+this.form.days || 30) * 86400000,
          perUserLimit: +this.form.perUserLimit || 1, status: 'pending'
        };
        window.store.promotions.push(created);
        if (window.FoodMapApi) window.FoodMapApi.send('/merchant/promotions', 'POST', created).then(function (saved) { if (saved) Object.assign(created, saved); });
        window.store.toast('优惠已提交，审核通过后上线');
        this.editing = null;
      },
      off: function (p) {
        p.status = p.status === 'off' ? 'on' : 'off';
        if (window.FoodMapApi) window.FoodMapApi.send('/merchant/promotions/' + p.id, 'PUT', p);
        window.store.toast(p.status === 'off' ? '已下架' : '已重新上架');
      },
      redeem: async function () { this.redeemError=''; this.redeemResult=null; var code=this.redeemCode.trim(); if(!code){this.redeemError='请输入券码';return;} var res=await window.store.redeemCoupon(code); if(!res.ok){this.redeemError=res.msg;return;} this.redeemResult=res.data; this.redeemCode=''; window.store.toast('优惠券核销成功'); }
    },
    template:
      '<admin-shell>' +
      '  <div class="page-head" style="display:flex;align-items:center"><div><h1>优惠维护</h1><p class="desc">新优惠需审核后上线；状态自动按时间与库存流转</p></div>' +
      '    <button class="btn btn-primary btn-sm" style="margin-left:auto" @click="startEdit" :disabled="!rests.length">＋ 新增优惠</button></div>' +
      '  <div class="fr-card redeem-card"><h3>优惠券核销</h3><p class="card-meta">输入用户出示的券码，系统会校验归属、有效期和使用状态。</p><div class="redeem-form"><input class="input" v-model="redeemCode" placeholder="例如 FM-ABCD-EFGH-IJKL" @keyup.enter="redeem"><button class="btn btn-primary" @click="redeem">立即核销</button></div><div v-if="redeemError" class="field err">{{ redeemError }}</div><div v-if="redeemResult" class="redeem-result"><span class="pill green">核销成功</span><b>{{ redeemResult.promotionTitle }}</b><span>{{ redeemResult.restaurantName }}</span><span>持有人：{{ redeemResult.userId }}</span><span>{{ new Date(redeemResult.usedAt).toLocaleString(\'zh-CN\') }}</span></div></div>' +
      '  <div class="tbl-wrap"><table class="tbl"><thead><tr><th>优惠</th><th>类型</th><th>餐厅</th><th>领取/库存</th><th>状态</th><th>操作</th></tr></thead><tbody>' +
      '    <tr v-for="p in promos" :key="p.id"><td>{{ p.title }}</td>' +
      '    <td>{{ {FULL_REDUCTION:\'满减\',DISCOUNT:\'折扣\',VOUCHER:\'代金券\',GIFT:\'赠品\'}[p.type] }}</td>' +
      '    <td>{{ s.restaurantById(p.restaurantId) ? s.restaurantById(p.restaurantId).name : \'\' }}</td>' +
      '    <td>{{ p.claimed }}/{{ p.stock }}</td>' +
      '    <td><span class="pill" :class="s.promoStatus(p) === \'进行中\' ? \'green\' : \'gray\'">{{ p.status === \'pending\' ? \'审核中\' : s.promoStatus(p) }}</span></td>' +
      '    <td><button v-if="p.status === \'on\' || p.status === \'off\'" class="btn btn-ghost btn-sm" @click="off(p)">{{ p.status === \'off\' ? \'上架\' : \'下架\' }}</button></td></tr>' +
      '  </tbody></table></div>' +
      '  <fm-modal v-if="editing" :wide="true" title="新增优惠" @close="editing = null">' +
      '    <h2 style="margin-bottom:16px">新增优惠</h2>' +
      '    <div class="field"><label>适用餐厅</label><select class="select" v-model="form.restaurantId"><option v-for="r in rests" :key="r.id" :value="r.id">{{ r.name }}</option></select></div>' +
      '    <div class="field"><label>类型</label><select class="select" v-model="form.type">' +
      '      <option value="FULL_REDUCTION">满减</option><option value="DISCOUNT">折扣</option><option value="VOUCHER">代金券</option><option value="GIFT">赠品</option></select></div>' +
      '    <div class="field"><label>标题 *</label><input class="input" v-model="form.title" placeholder="如：满 100 减 20"></div>' +
      '    <div class="field" v-if="form.type !== \'GIFT\'"><label>使用门槛（¥，0 为无门槛）</label><input class="input" type="number" min="0" v-model="form.threshold"></div>' +
      '    <div class="field"><label>{{ form.type === \'DISCOUNT\' ? \'折扣率（如 0.8）\' : form.type === \'GIFT\' ? \'赠品内容\' : \'减免/面额（¥）\' }}</label>' +
      '      <input class="input" v-model="form.discountValue"></div>' +
      '    <div class="field"><label>库存</label><input class="input" type="number" min="1" v-model="form.stock"></div>' +
      '    <div class="field"><label>有效天数</label><input class="input" type="number" min="1" v-model="form.days"></div>' +
      '    <div v-if="err" class="field err">{{ err }}</div>' +
      '    <button class="btn btn-primary btn-sm" @click="save">提交审核</button> ' +
      '    <button class="btn btn-ghost btn-sm" @click="editing = null">取消</button>' +
      '  </fm-modal>' +
      '</admin-shell>'
  };

  /* ==================== 商家：点评回复 ==================== */
  Pages.MerchantReviews = {
    data: function () { return { draft: {}, filterUnreplied: false }; },
    computed: {
      s: function () { return window.store; },
      reviews: function () {
        var ids = myRestaurants().map(function (r) { return r.id; });
        var self = this;
        return window.store.reviews.filter(function (rv) {
          return ids.indexOf(rv.restaurantId) >= 0 && rv.auditStatus === 'approved' && (!self.filterUnreplied || !rv.reply);
        }).slice().sort(function (a, b) { return b.createdAt - a.createdAt; });
      }
    },
    template:
      '<admin-shell>' +
      '  <div class="page-head" style="display:flex;align-items:center"><div><h1>点评回复</h1><p class="desc">公开回复将展示在餐厅详情页</p></div>' +
      '    <label style="margin-left:auto;font-size:13px;color:var(--ink-3)"><input type="checkbox" v-model="filterUnreplied"> 只看未回复</label></div>' +
      '  <review-item v-for="rv in reviews" :key="rv.id" :rv="rv" show-restaurant can-reply></review-item>' +
      '  <fm-empty v-if="!reviews.length" text="暂无点评"></fm-empty>' +
      '</admin-shell>'
  };

  /* ==================== 管理员：数据看板 ==================== */
  Pages.AdminHome = {
    data: function () { return {}; },
    computed: {
      s: function () { return window.store; },
      stats: function () {
        var s = window.store;
        return [
          { num: s.users.filter(function (u) { return u.role === 'user'; }).length, lbl: '注册用户' },
          { num: s.openRestaurants().length, lbl: '在营餐厅' },
          { num: s.reviews.filter(function (r) { return r.auditStatus === 'approved'; }).length, lbl: '公开点评' },
          { num: s.behaviors.length, lbl: '用户互动' }
        ];
      },
      topRests: function () {
        var s = window.store;
        return s.hotRestaurants(6).map(function (r) {
          return { name: r.name, v: s.ratingOf(r.id) || 0, pct: ((s.ratingOf(r.id) || 0) / 5) * 100 };
        });
      },
      categoryDist: function () {
        var s = window.store;
        var map = {};
        s.openRestaurants().forEach(function (r) { map[r.category] = (map[r.category] || 0) + 1; });
        var max = Math.max.apply(null, Object.keys(map).map(function (k) { return map[k]; }).concat([1]));
        var self = this;
        return Object.keys(map).map(function (k) {
          return { name: window.store.categoryName(k), v: map[k], pct: (map[k] / max) * 100 };
        }).sort(function (a, b) { return b.v - a.v; }).slice(0, 6);
      },
      operationOverview: function () {
        var s = window.store;
        var pending = s.pendingAudits().length;
        var totalCheckins = Object.keys(s.userState || {}).reduce(function (sum, id) { return sum + ((s.userState[id].checkins || []).length); }, 0);
        var merchantApplications = s.merchantApps.filter(function (a) { return a.status === 'pending'; }).length;
        return [
          { name: '待审核内容', value: pending, note: pending ? '需要及时处理' : '当前已全部处理', tone: pending ? 'red' : 'green' },
          { name: '累计探店打卡', value: totalCheckins, note: '用户真实到店记录', tone: 'blue' },
          { name: '活跃用户', value: Object.keys(s.userState || {}).filter(function (id) { return (s.userState[id].checkins || []).length > 0; }).length, note: '至少完成过一次打卡', tone: 'green' },
          { name: '待处理入驻申请', value: merchantApplications, note: merchantApplications ? '等待资质审核' : '暂无待处理申请', tone: merchantApplications ? 'red' : 'green' }
        ];
      }
    },
    template:
      '<admin-shell>' +
      '  <div class="page-head"><h1>平台概览</h1><p class="desc">查看平台内容、用户与经营情况</p></div>' +
      '  <div class="stat-grid"><div v-for="x in stats" :key="x.lbl" class="stat-card"><div class="num">{{ x.num }}</div><div class="lbl">{{ x.lbl }}</div></div></div>' +
      '  <div class="card-grid cols-2">' +
      '    <div class="fr-card" style="padding:18px"><h3 style="margin-bottom:10px">热门餐厅排行</h3>' +
      '      <div v-for="x in topRests" :key="x.name" class="bar-row"><span class="nm">{{ x.name }}</span><span class="bar"><i :style="{width: x.pct + \'%\'}"></i></span><span class="v">{{ x.v }}</span></div></div>' +
      '    <div class="fr-card" style="padding:18px"><h3 style="margin-bottom:10px">餐厅品类分布</h3>' +
      '      <div v-for="x in categoryDist" :key="x.name" class="bar-row"><span class="nm">{{ x.name }}</span><span class="bar"><i :style="{width: x.pct + \'%\'}"></i></span><span class="v">{{ x.v }}</span></div></div>' +
      '  </div>' +
      '  <div class="fr-card" style="padding:18px;margin-top:16px"><h3 style="margin-bottom:10px">运营状态概览</h3>' +
      '    <div class="tbl-wrap" style="border:none;box-shadow:none"><table class="tbl"><thead><tr><th>项目</th><th>当前数量</th><th>状态说明</th></tr></thead><tbody>' +
      '      <tr v-for="m in operationOverview" :key="m.name"><td>{{ m.name }}</td><td><b>{{ m.value }}</b></td><td><span class="pill" :class="m.tone">{{ m.note }}</span></td></tr>' +
      '    </tbody></table></div></div>' +
      '</admin-shell>'
  };

  /* ==================== 管理员：公告管理 ==================== */
  Pages.AdminAnnouncements = {
    data: function () { return { filter: 'all', editing: null, form: {}, err: '' }; },
    computed: {
      s: function () { return window.store; },
      list: function () {
        var self = this;
        return window.store.announcements.filter(function (a) { return self.filter === 'all' || a.status === self.filter; })
          .slice().sort(function (a, b) { return (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0); });
      },
      publishedCount: function () { return window.store.announcements.filter(function (a) { return a.status === 'published'; }).length; },
      draftCount: function () { return window.store.announcements.filter(function (a) { return a.status === 'draft'; }).length; }
    },
    methods: {
      startEdit: function (a) {
        this.editing = a ? a.id : 'new';
        this.form = a ? {
          type: a.type, title: a.title, summary: a.summary, content: a.content, link: a.link || '',
          pinned: !!a.pinned, expireAt: this.toLocal(a.expireAt)
        } : { type: 'new_store', title: '', summary: '', content: '', link: '', pinned: false, expireAt: '' };
        this.err = '';
      },
      toLocal: function (value) {
        if (!value) return '';
        var d = new Date(value - new Date(value).getTimezoneOffset() * 60000);
        return d.toISOString().slice(0, 16);
      },
      formatDate: function (value) { return value ? new Date(value).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : '未发布'; },
      save: function (publish) {
        this.err = '';
        if (!this.form.title.trim() || !this.form.summary.trim() || !this.form.content.trim()) { this.err = '请完整填写标题、摘要和正文'; return; }
        if (this.form.link && this.form.link.indexOf('#/') !== 0) { this.err = '跳转目标需使用站内地址，例如 #/restaurants/r1'; return; }
        var now = Date.now();
        var payload = {
          type: this.form.type, title: this.form.title.trim(), summary: this.form.summary.trim(), content: this.form.content.trim(),
          link: this.form.link.trim(), pinned: !!this.form.pinned, status: publish ? 'published' : 'draft',
          publishAt: publish ? now : null, expireAt: this.form.expireAt ? new Date(this.form.expireAt).getTime() : null, updatedAt: now
        };
        var self = this;
        if (this.editing === 'new') {
          var created = Object.assign({ id: 'a' + (++window.DB._seq.announcement), createdAt: now }, payload);
          window.store.announcements.unshift(created);
          if (window.FoodMapApi) window.FoodMapApi.send('/admin/announcements', 'POST', payload).then(function (saved) { if (saved) Object.assign(created, saved); });
        } else {
          var current = window.store.announcements.find(function (a) { return a.id === self.editing; });
          if (current) Object.assign(current, payload);
          if (window.FoodMapApi) window.FoodMapApi.send('/admin/announcements/' + this.editing, 'PUT', payload).then(function (saved) { if (current && saved) Object.assign(current, saved); });
        }
        window.store.toast(publish ? '公告已发布' : '草稿已保存');
        this.editing = null;
      },
      setStatus: function (a, status) {
        a.status = status; a.updatedAt = Date.now();
        if (status === 'published') a.publishAt = Date.now();
        if (window.FoodMapApi) window.FoodMapApi.send('/admin/announcements/' + a.id + '/status', 'PUT', { status: status });
        window.store.toast(status === 'published' ? '公告已发布' : '公告已下架');
      },
      archive: function (a) {
        a.status = 'archived'; a.updatedAt = Date.now();
        if (window.FoodMapApi) window.FoodMapApi.send('/admin/announcements/' + a.id, 'DELETE');
        window.store.toast('公告已归档');
      }
    },
    template:
      '<admin-shell>' +
      '  <div class="page-head admin-page-head"><div><h1>公告管理</h1><p class="desc">平台统一发布新店、新品、优惠活动和服务通知</p></div><button class="btn btn-primary btn-sm" @click="startEdit(null)">新建公告</button></div>' +
      '  <div class="stat-grid announcement-stats"><div class="stat-card"><div class="num">{{ publishedCount }}</div><div class="lbl">已发布</div></div><div class="stat-card"><div class="num">{{ draftCount }}</div><div class="lbl">草稿</div></div><div class="stat-card"><div class="num">{{ s.announcements.length }}</div><div class="lbl">全部公告</div></div></div>' +
      '  <div class="tabs"><button :class="{on: filter === \'all\'}" @click="filter = \'all\'">全部</button><button :class="{on: filter === \'published\'}" @click="filter = \'published\'">已发布</button><button :class="{on: filter === \'draft\'}" @click="filter = \'draft\'">草稿</button><button :class="{on: filter === \'archived\'}" @click="filter = \'archived\'">已归档</button></div>' +
      '  <div class="tbl-wrap"><table class="tbl announcement-table"><thead><tr><th>公告</th><th>类型</th><th>状态</th><th>发布时间</th><th>操作</th></tr></thead><tbody>' +
      '    <tr v-for="a in list" :key="a.id"><td><b>{{ a.title }}</b><div class="table-sub">{{ a.summary }}</div></td><td><span class="announcement-type" :class="\'type-\' + a.type">{{ s.announcementType(a.type) }}</span></td><td><span class="pill" :class="a.status === \'published\' ? \'green\' : a.status === \'draft\' ? \'blue\' : \'gray\'">{{ {published:\'已发布\',draft:\'草稿\',archived:\'已归档\'}[a.status] }}</span></td><td>{{ formatDate(a.publishAt) }}</td>' +
      '    <td class="table-actions"><button class="btn btn-ghost btn-sm" @click="startEdit(a)">编辑</button><button v-if="a.status !== \'published\'" class="btn btn-ghost btn-sm" @click="setStatus(a, \'published\')">发布</button><button v-if="a.status === \'published\'" class="btn btn-ghost btn-sm" @click="setStatus(a, \'archived\')">下架</button><button v-if="a.status !== \'archived\'" class="btn btn-ghost btn-sm" @click="archive(a)">归档</button></td></tr>' +
      '  </tbody></table></div><fm-empty v-if="!list.length" text="暂无公告"></fm-empty>' +
      '  <fm-modal v-if="editing" :wide="true" :title="editing === \'new\' ? \'新建公告\' : \'编辑公告\'" @close="editing = null">' +
      '    <h2>{{ editing === \'new\' ? \'新建公告\' : \'编辑公告\' }}</h2><p class="modal-sub">公告面向所有用户展示，发布前请核对内容和跳转目标</p>' +
      '    <div class="field"><label>公告类型</label><select class="select" v-model="form.type"><option value="new_store">新店开张</option><option value="new_product">商品上新</option><option value="promotion">限时优惠</option><option value="event">主题活动</option><option value="service">服务通知</option></select></div>' +
      '    <div class="field"><label>标题 *</label><input class="input" v-model="form.title" maxlength="60" placeholder="一句话说明公告主题"></div>' +
      '    <div class="field"><label>摘要 *</label><input class="input" v-model="form.summary" maxlength="100" placeholder="用于首页公告列表"></div>' +
      '    <div class="field"><label>正文 *</label><textarea class="textarea" v-model="form.content" maxlength="1000" placeholder="填写公告详细内容"></textarea></div>' +
      '    <div class="field"><label>站内跳转</label><input class="input" v-model="form.link" placeholder="#/restaurants/r1"></div>' +
      '    <div class="form-grid"><div class="field"><label>到期时间</label><input class="input" type="datetime-local" v-model="form.expireAt"></div><label class="check-field"><input type="checkbox" v-model="form.pinned"> 在公告中心置顶</label></div>' +
      '    <div v-if="err" class="field err">{{ err }}</div><div class="modal-actions"><button class="btn btn-primary btn-sm" @click="save(true)">立即发布</button><button class="btn btn-ghost btn-sm" @click="save(false)">保存草稿</button><button class="btn btn-ghost btn-sm" @click="editing = null">取消</button></div>' +
      '  </fm-modal>' +
      '</admin-shell>'
  };

  /* ==================== 管理员：内容审核 ==================== */
  Pages.AdminAudits = {
    data: function () { return { tab: 'pending' }; },
    computed: {
      s: function () { return window.store; },
      pending: function () { return window.store.pendingAudits(); },
      logs: function () { return window.store.auditLogs.slice(0, 30); },
      approvedReviews: function () {
        return window.store.reviews.filter(function (r) { return r.auditStatus === 'approved'; }).slice(0, 10);
      }
    },
    methods: {
      doAudit: function (item, approve) {
        var reason = approve ? '符合平台发布要求' : '内容不符合平台发布要求';
        window.store.audit(item.type, item.id, approve, reason);
      },
      takeDown: function (rv) { window.store.takeDownReview(rv.id); },
      targetLabel: function (log) {
        var s = window.store;
        if (log.targetType === 'review') {
          var review = s.reviews.find(function (x) { return x.id === log.targetId; });
          var restaurant = review && s.restaurantById(review.restaurantId);
          return restaurant ? restaurant.name + '的点评' : '用户点评';
        }
        if (log.targetType === 'guide') {
          var guide = s.guides.find(function (x) { return x.id === log.targetId; });
          return guide ? guide.title : '探店攻略';
        }
        if (log.targetType === 'restaurant') {
          var rest = s.restaurantById(log.targetId);
          return rest ? rest.name : '餐厅资料';
        }
        if (log.targetType === 'dish') {
          var dish = s.dishById(log.targetId);
          return dish ? dish.name : '菜品资料';
        }
        if (log.targetType === 'promotion') {
          var promo = s.promotions.find(function (x) { return x.id === log.targetId; });
          return promo ? promo.title : '优惠活动';
        }
        if (log.targetType === 'merchant') {
          var app = s.merchantApps.find(function (x) { return x.id === log.targetId; });
          return app ? app.name + '入驻申请' : '商家入驻申请';
        }
        return '平台内容';
      },
      reasonLabel: function (log) {
        if (log.reason) return log.reason;
        return ['approved', 'open', 'on'].indexOf(log.result) >= 0 ? '符合平台发布要求' : '内容不符合平台发布要求';
      }
    },
    template:
      '<admin-shell>' +
      '  <div class="audit-page">' +
      '  <div class="page-head"><h1>内容审核</h1><p class="desc">集中处理用户发布内容、店铺信息、优惠活动和入驻申请</p></div>' +
      '  <div class="tabs audit-tabs">' +
      '    <button :class="{on: tab === \'pending\'}" @click="tab = \'pending\'">待审核（{{ pending.length }}）</button>' +
      '    <button :class="{on: tab === \'manage\'}" @click="tab = \'manage\'">已发布点评</button>' +
      '    <button :class="{on: tab === \'log\'}" @click="tab = \'log\'">处理记录（{{ logs.length }}）</button>' +
      '  </div>' +
      '  <div v-if="tab === \'pending\'">' +
      '    <div v-for="it in pending" :key="it.type + it.id" class="fr-card" style="padding:16px;margin-bottom:10px;display:flex;gap:12px;align-items:center;flex-wrap:wrap">' +
      '      <span class="pill" :class="it.type === \'merchant\' ? \'purple\' : \'blue\'">{{ it.typeName }}</span>' +
      '      <div style="flex:1;min-width:220px"><b>{{ it.title }}</b><div class="card-meta">{{ it.summary }}</div></div>' +
      '      <button class="btn btn-primary btn-sm" @click="doAudit(it, true)">通过</button>' +
      '      <button class="btn btn-danger btn-sm" @click="doAudit(it, false)">拒绝</button>' +
      '    </div>' +
      '    <fm-empty v-if="!pending.length" text="太棒了，没有待审核内容" emoji="✅"></fm-empty>' +
      '  </div>' +
      '  <div v-else-if="tab === \'manage\'">' +
      '    <div v-for="rv in approvedReviews" :key="rv.id" class="fr-card" style="padding:14px 16px;margin-bottom:10px;display:flex;gap:12px;align-items:center;flex-wrap:wrap">' +
      '      <fm-stars :value="rv.rating"></fm-stars>' +
      '      <div style="flex:1;min-width:220px">{{ rv.content.slice(0, 50) }}<div class="card-meta">{{ s.restaurantById(rv.restaurantId) ? s.restaurantById(rv.restaurantId).name : \'\' }}</div></div>' +
      '      <button class="btn btn-danger btn-sm" @click="takeDown(rv)">违规下架</button>' +
      '    </div>' +
      '  </div>' +
      '  <div v-else class="tbl-wrap audit-log-table"><table class="tbl"><thead><tr><th>审核内容</th><th>处理结果</th><th>处理说明</th><th>处理时间</th></tr></thead><tbody>' +
      '    <tr v-for="(l, i) in logs" :key="i"><td>{{ targetLabel(l) }}</td>' +
      '    <td><span class="pill" :class="[\'approved\', \'open\', \'on\'].indexOf(l.result) >= 0 ? \'green\' : \'red\'">{{ {approved:\'通过\',open:\'通过\',on:\'通过\',rejected:\'拒绝\',offline:\'下架\'}[l.result] }}</span></td>' +
      '    <td>{{ reasonLabel(l) }}</td><td>{{ new Date(l.at).toLocaleString(\'zh-CN\') }}</td></tr>' +
      '  </tbody></table></div>' +
      '  </fm-modal>' +
      '</admin-shell>'
  };

  /* ==================== 管理员：用户管理 ==================== */
  Pages.AdminUsers = {
    data: function () { return { kw: '' }; },
    computed: {
      s: function () { return window.store; },
      list: function () {
        var kw = this.kw.trim().toLowerCase();
        return window.store.users.filter(function (u) {
          return !kw || u.username.toLowerCase().indexOf(kw) >= 0 || u.nickname.toLowerCase().indexOf(kw) >= 0;
        });
      }
    },
    methods: {
      toggleStatus: function (u) {
        if (u.role === 'admin') { window.store.toast('不能禁用管理员'); return; }
        u.status = u.status === 'active' ? 'disabled' : 'active';
        if (window.FoodMapApi) window.FoodMapApi.send('/admin/users/' + u.id + '/status', 'PUT', { status: u.status });
        window.store.toast(u.status === 'disabled' ? '已禁用该账号' : '已恢复该账号');
      }
    },
    template:
      '<admin-shell>' +
      '  <div class="page-head"><h1>用户管理</h1><p class="desc">查看用户状态，并处理需要限制登录的账号</p></div>' +
      '  <div class="field" style="max-width:320px"><input class="input" v-model="kw" placeholder="搜索用户名 / 昵称"></div>' +
      '  <div class="tbl-wrap"><table class="tbl"><thead><tr><th>用户</th><th>角色</th><th>口味簇</th><th>状态</th><th>操作</th></tr></thead><tbody>' +
      '    <tr v-for="u in list" :key="u.id"><td><fm-avatar :user="u" class="ava-s"></fm-avatar> {{ u.nickname }}<span class="card-meta" style="margin-left:6px">@{{ s.handleOf(u) }}</span></td>' +
      '    <td><span class="pill" :class="u.role === \'admin\' ? \'purple\' : u.role === \'merchant\' ? \'blue\' : \'gray\'">{{ {user:\'用户\',merchant:\'商家\',admin:\'管理员\'}[u.role] }}</span></td>' +
      '    <td>{{ u.cluster || \'—\' }}</td>' +
      '    <td><span class="pill" :class="u.status === \'active\' ? \'green\' : \'red\'">{{ u.status === \'active\' ? \'正常\' : \'已禁用\' }}</span></td>' +
      '    <td><button v-if="u.role !== \'admin\'" class="btn btn-ghost btn-sm" @click="toggleStatus(u)">{{ u.status === \'active\' ? \'禁用\' : \'恢复\' }}</button></td></tr>' +
      '  </tbody></table></div>' +
      '</admin-shell>'
  };

  /* ==================== 管理员：分类标签 ==================== */
  Pages.AdminTags = {
    data: function () { return { newTag: '', newTagType: 'taste' }; },
    computed: {
      s: function () { return window.store; },
      tagTypes: function () {
        return [['taste', '口味'], ['scene', '场景'], ['facility', '设施'], ['avoid', '忌口']];
      }
    },
    methods: {
      addTag: function () {
        var t = this.newTag.trim();
        if (!t) return;
        if (window.store.tags[this.newTagType].indexOf(t) >= 0) { window.store.toast('标签已存在'); return; }
        window.store.tags[this.newTagType].push(t);
        if (window.FoodMapApi) window.FoodMapApi.send('/admin/tags', 'POST', { type: this.newTagType, value: t });
        this.newTag = '';
        window.store.toast('已添加标签');
      },
      removeTag: function (type, t) {
        var arr = window.store.tags[type];
        var i = arr.indexOf(t);
        if (i >= 0) arr.splice(i, 1);
        if (window.FoodMapApi) window.FoodMapApi.send('/admin/tags', 'DELETE', { type: type, value: t });
        window.store.toast('已删除标签');
      }
    },
    template:
      '<admin-shell>' +
      '  <div class="page-head"><h1>分类与标签</h1><p class="desc">管理菜系分类，以及口味、场景、设施和忌口标签</p></div>' +
      '  <div class="fr-card" style="padding:18px;margin-bottom:16px"><h3 style="margin-bottom:10px">菜系分类</h3>' +
      '    <div class="tag-picker"><span v-for="c in s.categories" :key="c.id" class="pill gray" style="font-size:13px;padding:6px 12px">{{ c.emoji }} {{ c.name }}</span></div></div>' +
      '  <div class="fr-card" style="padding:18px">' +
      '    <div style="display:flex;align-items:center;gap:10px;margin-bottom:14px"><h3>标签库</h3>' +
      '      <select class="select" style="width:120px;margin-left:auto" v-model="newTagType"><option v-for="t in tagTypes" :key="t[0]" :value="t[0]">{{ t[1] }}</option></select>' +
      '      <input class="input" style="width:160px" v-model="newTag" placeholder="新标签名" @keyup.enter="addTag">' +
      '      <button class="btn btn-primary btn-sm" @click="addTag">添加</button></div>' +
      '    <div v-for="t in tagTypes" :key="t[0]" class="field"><label>{{ t[1] }}标签</label>' +
      '      <div class="tag-picker"><span v-for="tag in s.tags[t[0]]" :key="tag" class="pill gray" style="font-size:13px;padding:6px 12px">{{ tag }} ' +
      '        <a href="javascript:;" style="color:var(--danger)" @click="removeTag(t[0], tag)">✕</a></span></div></div>' +
      '  </div>' +
      '</admin-shell>'
  };

})();
