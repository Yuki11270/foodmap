/* ============================================================
 * FoodMap 用户端页面（对应 Spec §6 页面与路由）
 * ============================================================ */
(function () {
  'use strict';
  var Pages = {};

  /* ==================== 首页 ==================== */
  Pages.Home = {
    data: function () { return { remoteFeed: null, userChangedHandler: null, recommendationChangedHandler: null, recommendationTimer: null, recommendationSeq: 0 }; },
    computed: {
      s: function () { return window.store; },
      feed: function () { return this.remoteFeed || window.Rec.getHomeFeed(); },
      hotRank: function () { return window.store.hotRestaurants(5); },
      valueRank: function () {
        var s = window.store;
        return s.openRestaurants().filter(function (r) { return r.avgPrice <= 60; })
          .sort(function (a, b) { return (s.ratingOf(b.id) || 0) - (s.ratingOf(a.id) || 0); }).slice(0, 5);
      },
      newRank: function () {
        return window.store.openRestaurants().slice()
          .sort(function (a, b) { return b.createdAt - a.createdAt; }).slice(0, 5);
      },
      announcements: function () { return window.store.publishedAnnouncements().slice(0, 3); },
      guides: function () { return window.store.hotGuides(3); }
    },
    mounted: function () {
      this.userChangedHandler = this.loadRecommendations.bind(this);
      this.recommendationChangedHandler = this.scheduleRecommendations.bind(this);
      window.addEventListener('foodmap:user-changed', this.userChangedHandler);
      window.addEventListener('foodmap:recommendations-changed', this.recommendationChangedHandler);
      this.loadRecommendations();
    },
    beforeUnmount: function () {
      window.removeEventListener('foodmap:user-changed', this.userChangedHandler);
      window.removeEventListener('foodmap:recommendations-changed', this.recommendationChangedHandler);
      clearTimeout(this.recommendationTimer);
    },
    methods: {
      scheduleRecommendations: function () {
        var self = this;
        clearTimeout(this.recommendationTimer);
        this.recommendationTimer = setTimeout(function () { self.loadRecommendations(); }, 80);
      },
      loadRecommendations: function () {
        var self = this;
        var seq = ++this.recommendationSeq;
        if (window.FoodMapApi && window.FoodMapApi.online) {
          window.FoodMapApi.recommendHome().then(function (feed) {
            if (seq === self.recommendationSeq) self.remoteFeed = feed;
          }).catch(function () { if (seq === self.recommendationSeq) self.remoteFeed = null; });
        } else {
          this.remoteFeed = null;
        }
      },
      ratingOf: function (id) { return window.store.ratingOf(id); }
    },
    template:
      '<div>' +
      '  <section v-if="announcements.length" class="section announcement-section">' +
      '    <div class="section-title">最新公告 <a class="more" href="#/announcements">查看全部 →</a></div>' +
      '    <div class="announcement-list">' +
      '      <a v-for="a in announcements" :key="a.id" class="announcement-card" :href="a.link || \'#/announcements\'">' +
      '        <span class="announcement-type" :class="\'type-\' + a.type">{{ s.announcementType(a.type) }}</span>' +
      '        <span class="announcement-copy"><b><span v-if="a.pinned" class="pin-mark">置顶</span>{{ a.title }}</b><small>{{ a.summary }}</small></span>' +
      '        <span class="announcement-arrow">›</span>' +
      '      </a>' +
      '    </div>' +
      '  </section>' +
      '  <section class="section" v-if="feed.strategy === \'fallback\'">' +
      '    <div class="section-title">热门推荐 <span class="sub">推荐服务暂不可用，已为你降级为城市热门榜</span></div>' +
      '    <div class="card-grid"><restaurant-card v-for="r in feed.restaurants" :key="r.id" :r="r"></restaurant-card></div>' +
      '  </section>' +

      '  <section class="section" v-else-if="feed.strategy === \'hot\'">' +
      '    <div class="section-title">热门推荐 <span class="sub">登录后可获得个性化推荐</span></div>' +
      '    <div class="card-grid"><restaurant-card v-for="r in feed.restaurants" :key="r.id" :r="r"></restaurant-card></div>' +
      '    <div class="section-title" style="margin-top:26px">人气菜品 <span class="sub">大家都在点</span></div>' +
      '    <div class="card-grid cols-2"><dish-row v-for="d in feed.dishes" :key="d.id" :d="d"></dish-row></div>' +
      '  </section>' +

      '  <template v-else-if="feed.strategy === \'cold_start\'">' +
      '    <section class="section">' +
      '      <div class="section-title">为你定制 <span class="sub">基于你选择的兴趣标签 · 行为越多推荐越准</span></div>' +
      '      <div class="card-grid"><restaurant-card v-for="x in feed.forYou" :key="x.item.id" :r="x.item" :reason="x.reason"></restaurant-card></div>' +
      '    </section>' +
      '    <section class="section">' +
      '      <div class="section-title">热门补充 <span class="sub">你所在城市本周热门</span></div>' +
      '      <div class="card-grid"><restaurant-card v-for="x in feed.trending" :key="x.item.id" :r="x.item" :reason="x.reason"></restaurant-card></div>' +
      '    </section>' +
      '  </template>' +

      '  <template v-else>' +
      '    <section class="section">' +
      '      <div class="section-title">为你推荐 <span class="sub">根据你的口味和浏览偏好</span></div>' +
      '      <div class="card-grid"><restaurant-card v-for="x in feed.restaurants" :key="x.item.id" :r="x.item" :reason="x.reason"></restaurant-card></div>' +
      '    </section>' +
      '    <section class="section">' +
      '      <div class="section-title">猜你喜欢 <span class="sub">为你精选的美食推荐</span></div>' +
      '      <div class="card-grid cols-2"><dish-row v-for="x in feed.dishes" :key="x.item.id" :d="x.item" :reason="x.reason"></dish-row></div>' +
      '    </section>' +
      '  </template>' +

      '  <section class="section">' +
      '    <div class="section-title">榜单 <span class="sub">热门 / 性价比 / 新锐</span></div>' +
      '    <div class="rank-cols">' +
      '      <div class="rank-list"><h3>🔥 热门榜</h3>' +
      '        <a v-for="(r, i) in hotRank" :key="r.id" class="rank-item" :href="\'#/restaurants/\' + r.id"><span class="rank-no">{{ i + 1 }}</span><span class="nm">{{ r.name }}</span><span class="rating-num">{{ ratingOf(r.id) }}</span></a>' +
      '      </div>' +
      '      <div class="rank-list"><h3>💰 性价比榜</h3>' +
      '        <a v-for="(r, i) in valueRank" :key="r.id" class="rank-item" :href="\'#/restaurants/\' + r.id"><span class="rank-no">{{ i + 1 }}</span><span class="nm">{{ r.name }}</span><span class="meta">¥{{ r.avgPrice }}/人</span></a>' +
      '      </div>' +
      '      <div class="rank-list"><h3>✨ 新锐榜</h3>' +
      '        <a v-for="(r, i) in newRank" :key="r.id" class="rank-item" :href="\'#/restaurants/\' + r.id"><span class="rank-no">{{ i + 1 }}</span><span class="nm">{{ r.name }}</span><span class="meta">{{ s.categoryName(r.category) }}</span></a>' +
      '      </div>' +
      '    </div>' +
      '  </section>' +

      '  <section class="section">' +
      '    <div class="section-title">探店攻略 <a class="more" href="#/guides">全部攻略 →</a></div>' +
      '    <div class="card-grid"><guide-card v-for="g in guides" :key="g.id" :g="g"></guide-card></div>' +
      '  </section>' +
      '</div>'
  };

  /* ==================== 公告中心 ==================== */
  Pages.Announcements = {
    data: function () { return { type: '', opened: null }; },
    computed: {
      s: function () { return window.store; },
      types: function () { return ['new_store', 'new_product', 'event', 'service']; },
      list: function () {
        var self = this;
        return window.store.publishedAnnouncements().filter(function (a) { return !self.type || a.type === self.type; });
      }
    },
    methods: {
      date: function (v) { return v ? new Date(v).toLocaleDateString('zh-CN') : ''; },
      open: function (a) { this.opened = a; }
    },
    template:
      '<div class="announcement-page">' +
      '  <div class="page-head"><h1>公告中心</h1><p class="desc">查看新品、新店、探店活动和平台服务动态</p></div>' +
      '  <div class="announcement-filters"><button class="chip" :class="{on: !type}" @click="type = \'\'">全部</button><button v-for="t in types" :key="t" class="chip" :class="{on: type === t}" @click="type = t">{{ s.announcementType(t) }}</button></div>' +
      '  <div v-if="list.length" class="announcement-feed">' +
      '    <article v-for="a in list" :key="a.id" class="announcement-entry">' +
      '      <div class="announcement-entry-head"><span class="announcement-type" :class="\'type-\' + a.type">{{ s.announcementType(a.type) }}</span><span v-if="a.pinned" class="pin-mark">置顶</span><time>{{ date(a.publishAt) }}</time></div>' +
      '      <h2>{{ a.title }}</h2><p>{{ a.summary }}</p>' +
      '      <div class="announcement-entry-actions"><button class="btn btn-ghost btn-sm" @click="open(a)">查看详情</button><a v-if="a.link" class="btn btn-primary btn-sm" :href="a.link">前往查看</a></div>' +
      '    </article>' +
      '  </div><fm-empty v-else text="当前分类暂无公告"></fm-empty>' +
      '  <fm-modal v-if="opened" :title="opened.title" @close="opened = null"><div class="announcement-detail"><span class="announcement-type" :class="\'type-\' + opened.type">{{ s.announcementType(opened.type) }}</span><h2>{{ opened.title }}</h2><p>{{ opened.content }}</p><div class="announcement-entry-actions"><a v-if="opened.link" class="btn btn-primary btn-sm" :href="opened.link">前往查看</a><button class="btn btn-ghost btn-sm" @click="opened = null">关闭</button></div></div></fm-modal>' +
      '</div>'
  };

  /* ==================== 餐厅列表 ==================== */
  Pages.Restaurants = {
    props: ['query'],
    data: function () {
      return { cat: (this.query && this.query.cat) || '', district: '', price: '', rating: '', sort: 'default', openOnly: true };
    },
    computed: {
      s: function () { return window.store; },
      list: function () {
        var self = this;
        var l = window.store.restaurants.filter(function (r) {
          if (r.status === 'rejected') return false;
          if (self.openOnly && r.status !== 'open') return false;
          if (self.cat && r.category !== self.cat) return false;
          if (self.district && r.district !== self.district) return false;
          if (self.price) {
            var seg = self.price.split('-');
            if (r.avgPrice < +seg[0] || r.avgPrice > +seg[1]) return false;
          }
          if (self.rating && (window.store.ratingOf(r.id) || 0) < +self.rating) return false;
          return true;
        });
        var s = window.store;
        if (this.sort === 'rating') l.sort(function (a, b) { return (s.ratingOf(b.id) || 0) - (s.ratingOf(a.id) || 0); });
        else if (this.sort === 'priceAsc') l.sort(function (a, b) { return a.avgPrice - b.avgPrice; });
        else if (this.sort === 'priceDesc') l.sort(function (a, b) { return b.avgPrice - a.avgPrice; });
        else if (this.sort === 'distance') l.sort(function (a, b) { return s.distanceOf(a.id) - s.distanceOf(b.id); });
        return l;
      }
    },
    methods: {
      setIf: function (key, v) { this[key] = this[key] === v ? '' : v; }
    },
    template:
      '<div>' +
      '  <div class="page-head"><h1>餐厅列表</h1><p class="desc">按菜系、商圈、价格、评分组合筛选，支持距离排序</p></div>' +
      '  <div class="filter-bar">' +
      '    <div class="filter-row"><span class="lbl">菜系</span>' +
      '      <button v-for="c in s.categories" :key="c.id" class="chip" :class="{on: cat === c.id}" @click="setIf(\'cat\', c.id)">{{ c.emoji }} {{ c.name }}</button>' +
      '    </div>' +
      '    <div class="filter-row"><span class="lbl">商圈</span>' +
      '      <button v-for="d in s.districts" :key="d.id" class="chip" :class="{on: district === d.id}" @click="setIf(\'district\', d.id)">{{ d.name }}</button>' +
      '    </div>' +
      '    <div class="filter-row"><span class="lbl">价格</span>' +
      '      <button v-for="seg in [\'0-30\',\'30-60\',\'60-100\',\'100-200\']" :key="seg" class="chip" :class="{on: price === seg}" @click="setIf(\'price\', seg)">¥{{ seg.replace(\'-\', \'~\') }}</button>' +
      '      <span class="lbl" style="width:auto;margin-left:10px">评分</span>' +
      '      <button class="chip" :class="{on: rating === \'4.5\'}" @click="setIf(\'rating\', \'4.5\')">4.5+</button>' +
      '      <button class="chip" :class="{on: rating === \'4\'}" @click="setIf(\'rating\', \'4\')">4.0+</button>' +
      '    </div>' +
      '    <div class="filter-row"><span class="lbl">排序</span>' +
      '      <button v-for="o in [{k:\'default\',t:\'综合\'},{k:\'rating\',t:\'评分最高\'},{k:\'priceAsc\',t:\'价格最低\'},{k:\'priceDesc\',t:\'价格最高\'},{k:\'distance\',t:\'距离最近\'}]" :key="o.k" class="chip" :class="{on: sort === o.k}" @click="sort = o.k">{{ o.t }}</button>' +
      '      <label style="margin-left:auto;font-size:13px;color:var(--ink-3)"><input type="checkbox" v-model="openOnly"> 只看营业中</label>' +
      '    </div>' +
      '  </div>' +
      '  <div v-if="list.length" class="card-grid"><restaurant-card v-for="r in list" :key="r.id" :r="r"></restaurant-card></div>' +
      '  <fm-empty v-else text="没有符合条件的餐厅，换个筛选条件试试"></fm-empty>' +
      '</div>'
  };

  /* ==================== 餐厅详情 ==================== */
  Pages.RestaurantDetail = {
    props: ['id'],
    data: function () { return { tab: 'dishes' }; },
    computed: {
      s: function () { return window.store; },
      r: function () { return window.store.restaurantById(this.id); },
      rating: function () { return window.store.ratingOf(this.id); },
      reviewCount: function () { return window.store.reviewCountOf(this.id); },
      dishes: function () { return window.store.dishesOf(this.id); },
      reviews: function () {
        return window.store.approvedReviewsOf(this.id).slice().sort(function (a, b) { return b.createdAt - a.createdAt; });
      },
      guides: function () { return window.store.approvedGuidesOf(this.id); },
      similar: function () { return window.Rec.similarRestaurants(this.id, 3); },
      faved: function () { return window.store.isFav('restaurant', this.id); },
      checkedIn: function () { return window.store.hasCheckedIn(this.id); },
      dist: function () { return window.store.fmtDistance(window.store.distanceOf(this.id)); }
    },
    mounted: function () { if (this.r) window.store.recordView('restaurant', this.id, this.r.name); },
    methods: {
      fav: function () { window.store.toggleFavorite('restaurant', this.id); },
      checkin: function () { window.store.checkin(this.id); },
      dislike: function () { if (window.store.dislike('restaurant', this.id)) window.location.hash = '#/restaurants'; }
    },
    template:
      '<div v-if="r">' +
      '  <div class="detail-hero">' +
      '    <fm-cover :hue="r.hue" :emoji="s.categoryEmoji(r.category)" :image="r.image" :alt="r.name" :badge="s.categoryName(r.category)"></fm-cover>' +
      '    <div class="detail-info">' +
      '      <h1>{{ r.name }} <span v-if="r.status === \'closed\'" class="pill red">已停业</span></h1>' +
      '      <div class="card-meta" style="font-size:14px">' +
      '        <fm-stars :value="rating || 0"></fm-stars><span class="rating-num" style="font-size:16px">{{ rating == null ? "暂无评分" : rating }}</span>' +
      '        <span>（{{ reviewCount }} 条点评）</span><span class="price">¥{{ r.avgPrice }}/人</span><span>{{ dist }}</span>' +
      '      </div>' +
      '      <div class="kv"><span class="k">地址</span>{{ r.address }}（{{ s.districtName(r.district) }}）</div>' +
      '      <div class="kv"><span class="k">营业时间</span>{{ r.hours }}</div>' +
      '      <div class="kv"><span class="k">电话</span>{{ r.phone }}</div>' +
      '      <div class="kv"><span class="k">特色</span><span><span v-for="t in r.tags" :key="t" class="pill gray" style="margin-right:6px">{{ t }}</span></span></div>' +
      '      <div class="detail-actions">' +
      '        <button class="btn" :class="faved ? \'btn-danger\' : \'btn-primary\'" @click="fav">{{ faved ? "已收藏" : "⭐ 收藏" }}</button>' +
      '        <button class="btn btn-ghost" :disabled="checkedIn" @click="checkin">{{ checkedIn ? "✓ 已打卡" : "📍 到店打卡" }}</button>' +
      '        <a class="btn btn-ghost" :href="\'#/publish?type=review&restaurant=\' + r.id">✍️ 写点评</a>' +
      '        <button class="btn btn-ghost" @click="dislike">不感兴趣</button>' +
      '      </div>' +
      '    </div>' +
      '  </div>' +
      '  <div class="tabs">' +
      '    <button v-for="t in [{k:\'dishes\',t:\'菜品（\' + dishes.length + \'）\'},{k:\'reviews\',t:\'点评（\' + reviewCount + \'）\'},{k:\'guides\',t:\'攻略（\' + guides.length + \'）\'}]" :key="t.k" :class="{on: tab === t.k}" @click="tab = t.k">{{ t.t }}</button>' +
      '  </div>' +
      '  <div v-if="tab === \'dishes\'">' +
      '    <dish-row v-for="d in dishes" :key="d.id" :d="d"></dish-row>' +
      '    <fm-empty v-if="!dishes.length" text="商家还没有上架菜品"></fm-empty>' +
      '  </div>' +
      '  <div v-else-if="tab === \'reviews\'">' +
      '    <review-item v-for="rv in reviews" :key="rv.id" :rv="rv"></review-item>' +
      '    <fm-empty v-if="!reviews.length" text="还没有点评，来写第一条吧"></fm-empty>' +
      '  </div>' +
      '  <div v-else-if="tab === \'guides\'">' +
      '    <div class="card-grid"><guide-card v-for="g in guides" :key="g.id" :g="g"></guide-card></div>' +
      '    <fm-empty v-if="!guides.length" text="暂无相关攻略"></fm-empty>' +
      '  </div>' +
      '  <section class="section">' +
      '    <div class="section-title">相似餐厅 <span class="sub">口味与品类相近的选择</span></div>' +
      '    <div class="card-grid"><restaurant-card v-for="x in similar" :key="x.id" :r="x"></restaurant-card></div>' +
      '  </section>' +
      '</div>' +
      '<fm-empty v-else text="餐厅不存在或已下线" emoji="😢"></fm-empty>'
  };

  /* ==================== 菜品详情 ==================== */
  Pages.DishDetail = {
    props: ['id'],
    computed: {
      s: function () { return window.store; },
      d: function () { return window.store.dishById(this.id); },
      rest: function () { return this.d ? window.store.restaurantById(this.d.restaurantId) : null; },
      reviews: function () { return window.store.approvedReviewsOfDish(this.id); },
      similar: function () { return window.Rec.similarDishes(this.id, 4); },
      faved: function () { return window.store.isFav('dish', this.id); }
    },
    mounted: function () { if (this.d) window.store.recordView('dish', this.id, this.d.name); },
    methods: {
      fav: function () { window.store.toggleFavorite('dish', this.id); },
      dislike: function () { if (window.store.dislike('dish', this.id)) window.history.back(); }
    },
    template:
      '<div v-if="d">' +
      '  <div class="detail-hero">' +
      '    <fm-cover :hue="d.hue" :emoji="s.categoryEmoji(rest ? rest.category : \'\')" :image="d.image" :alt="d.name" :badge="rest ? s.categoryName(rest.category) : \'\'"></fm-cover>' +
      '    <div class="detail-info">' +
      '      <h1>{{ d.name }} <span v-if="d.recommend >= 90" class="pill">招牌推荐</span></h1>' +
      '      <div class="card-meta" style="font-size:14px"><fm-stars :value="d.rating"></fm-stars><span class="rating-num">{{ d.rating }}</span><span>推荐度 {{ d.recommend }}%</span></div>' +
      '      <div class="kv"><span class="k">价格</span><span class="price" style="font-size:20px">¥{{ d.price }}</span></div>' +
      '      <div class="kv"><span class="k">所属餐厅</span><a :href="\'#/restaurants/\' + d.restaurantId" style="color:var(--brand)">{{ rest ? rest.name : \'\' }}</a></div>' +
      '      <div class="kv"><span class="k">口味</span><span><span v-for="t in d.tags" :key="t" class="pill gray" style="margin-right:6px">{{ t }}</span></span></div>' +
      '      <div class="kv"><span class="k">介绍</span>{{ d.desc }}</div>' +
      '      <div class="detail-actions">' +
      '        <button class="btn" :class="faved ? \'btn-danger\' : \'btn-primary\'" @click="fav">{{ faved ? "已收藏" : "⭐ 收藏菜品" }}</button>' +
      '        <button class="btn btn-ghost" @click="dislike">不感兴趣</button>' +
      '      </div>' +
      '    </div>' +
      '  </div>' +
      '  <section class="section">' +
      '    <div class="section-title">相关点评 <span class="sub">{{ reviews.length }} 条</span></div>' +
      '    <review-item v-for="rv in reviews" :key="rv.id" :rv="rv" show-restaurant></review-item>' +
      '    <fm-empty v-if="!reviews.length" text="暂无菜品点评"></fm-empty>' +
      '  </section>' +
      '  <section class="section">' +
      '    <div class="section-title">相似菜品 <span class="sub">更多口味相近的菜品</span></div>' +
      '    <div class="card-grid cols-2"><dish-row v-for="x in similar" :key="x.id" :d="x"></dish-row></div>' +
      '  </section>' +
      '</div>' +
      '<fm-empty v-else text="菜品不存在或已下架" emoji="😢"></fm-empty>'
  };

  /* ==================== 攻略列表 ==================== */
  Pages.Guides = {
    data: function () { return { sort: 'hot', tag: '' }; },
    computed: {
      s: function () { return window.store; },
      allTags: function () {
        var set = {};
        window.store.guides.forEach(function (g) { if (g.auditStatus === 'approved') g.tags.forEach(function (t) { set[t] = 1; }); });
        return Object.keys(set);
      },
      list: function () {
        var self = this;
        var l = window.store.guides.filter(function (g) {
          return g.auditStatus === 'approved' && (!self.tag || g.tags.indexOf(self.tag) >= 0);
        });
        if (this.sort === 'time') l.sort(function (a, b) { return b.createdAt - a.createdAt; });
        else l.sort(function (a, b) { return (b.likeCount * 3 + b.viewCount) - (a.likeCount * 3 + a.viewCount); });
        return l;
      }
    },
    methods: { setTag: function (t) { this.tag = this.tag === t ? '' : t; } },
    template:
      '<div>' +
      '  <div class="page-head"><h1>探店攻略</h1><p class="desc">真实用户的探店记录与经验分享</p></div>' +
      '  <div class="filter-bar"><div class="filter-row"><span class="lbl">排序</span>' +
      '    <button class="chip" :class="{on: sort === \'hot\'}" @click="sort = \'hot\'">按热度</button>' +
      '    <button class="chip" :class="{on: sort === \'time\'}" @click="sort = \'time\'">按最新</button>' +
      '    <span class="lbl" style="width:auto;margin-left:10px">标签</span>' +
      '    <button v-for="t in allTags" :key="t" class="chip" :class="{on: tag === t}" @click="setTag(t)">{{ t }}</button>' +
      '  </div></div>' +
      '  <div class="card-grid"><guide-card v-for="g in list" :key="g.id" :g="g"></guide-card></div>' +
      '  <fm-empty v-if="!list.length" text="暂无攻略"></fm-empty>' +
      '</div>'
  };

  /* ==================== 攻略详情 ==================== */
  Pages.GuideDetail = {
    props: ['id'],
    computed: {
      s: function () { return window.store; },
      g: function () { return window.store.guideById(this.id); },
      author: function () { return this.g ? window.store.userById(this.g.userId) : null; },
      rests: function () {
        return this.g ? this.g.restaurantIds.map(function (rid) { return window.store.restaurantById(rid); }).filter(Boolean) : [];
      },
      liked: function () { return window.store.isLiked('guide', this.id); },
      faved: function () { return window.store.isFav('guide', this.id); },
      paragraphs: function () { return this.g ? this.g.content.split('\n').filter(function (x) { return x.trim(); }) : []; }
    },
    mounted: function () {
      if (this.g && this.g.auditStatus === 'approved') {
        this.g.viewCount++;
        window.store.recordView('guide', this.id, this.g.title);
      }
    },
    methods: {
      like: function () { window.store.toggleLikeGuide(this.id); },
      fav: function () { window.store.toggleFavorite('guide', this.id); }
    },
    template:
      '<div v-if="g && g.auditStatus === \'approved\'">' +
      '  <div class="guide-content">' +
      '    <h1>{{ g.title }}</h1>' +
      '    <div class="card-meta" style="margin-bottom:16px"><span>{{ author ? author.avatar + " " + author.nickname : \'\' }}</span><span>{{ new Date(g.createdAt).toLocaleDateString("zh-CN") }}</span><span>👁 {{ g.viewCount }}</span><span v-for="t in g.tags" :key="t" class="pill gray">{{ t }}</span></div>' +
      '    <fm-cover :hue="g.hue" :emoji="g.coverEmoji" :image="g.coverImage" :alt="g.title" style="border-radius:var(--radius);margin-bottom:18px"></fm-cover>' +
      '    <p v-for="(p, i) in paragraphs" :key="i" style="margin-bottom:12px">{{ p }}</p>' +
      '    <div style="display:flex;gap:10px;margin-top:20px">' +
      '      <button class="btn" :class="liked ? \'btn-danger\' : \'btn-ghost\'" @click="like">{{ liked ? "❤ 已赞" : "👍 点赞" }}（{{ g.likeCount }}）</button>' +
      '      <button class="btn" :class="faved ? \'btn-danger\' : \'btn-ghost\'" @click="fav">{{ faved ? "★ 已收藏" : "⭐ 收藏" }}</button>' +
      '    </div>' +
      '  </div>' +
      '  <section class="section">' +
      '    <div class="section-title">攻略提到的餐厅</div>' +
      '    <div class="card-grid"><restaurant-card v-for="r in rests" :key="r.id" :r="r"></restaurant-card></div>' +
      '  </section>' +
      '</div>' +
      '<fm-empty v-else text="攻略不存在或未通过审核" emoji="😢"></fm-empty>'
  };

  /* ==================== 优惠中心 ==================== */
  Pages.Promotions = {
    data: function () { return { filter: 'all' }; },
    computed: {
      s: function () { return window.store; },
      list: function () {
        var self = this;
        return window.store.promotions.filter(function (p) {
          var st = window.store.promoStatus(p);
          if (self.filter === 'all') return st !== '已下架';
          return st === self.filter;
        });
      }
    },
    template:
      '<div>' +
      '  <div class="page-head"><h1>优惠中心</h1><p class="desc">满减 / 折扣 / 代金券 / 赠品，每类优惠按规则限领</p></div>' +
      '  <div class="filter-bar"><div class="filter-row"><span class="lbl">状态</span>' +
      '    <button v-for="f in [{k:\'all\',t:\'全部\'},{k:\'进行中\',t:\'进行中\'},{k:\'未开始\',t:\'未开始\'},{k:\'已领完\',t:\'已领完\'},{k:\'已过期\',t:\'已过期\'}]" :key="f.k" class="chip" :class="{on: filter === f.k}" @click="filter = f.k">{{ f.t }}</button>' +
      '  </div></div>' +
      '  <div class="card-grid cols-2"><coupon-ticket v-for="p in list" :key="p.id" :p="p"></coupon-ticket></div>' +
      '  <fm-empty v-if="!list.length" text="该状态下暂无优惠"></fm-empty>' +
      '</div>'
  };

  /* ==================== 发布中心 ==================== */
  Pages.Publish = {
    props: ['query'],
    data: function () {
      return {
        tab: (this.query && this.query.type) || 'review',
        rv: { restaurantId: (this.query && this.query.restaurant) || '', dishId: '', rating: 5, content: '', perCapita: '', partySize: '', mealTime: '', images: 0 },
        gd: { title: '', content: '', tags: [], restaurantIds: [], coverEmoji: '📝' },
        err: ''
      };
    },
    computed: {
      s: function () { return window.store; },
      openRests: function () { return window.store.openRestaurants(); },
      dishesOfSelected: function () {
        return this.rv.restaurantId ? window.store.dishesOf(this.rv.restaurantId) : [];
      },
      contentLen: function () { return this.rv.content.trim().length; }
    },
    mounted: function () { window.store.requireLogin(); },
    methods: {
      toggle: function (arr, v) { var i = arr.indexOf(v); if (i >= 0) arr.splice(i, 1); else arr.push(v); },
      submitReview: function () {
        this.err = '';
        if (!this.rv.restaurantId) { this.err = '请选择餐厅'; return; }
        if (this.contentLen < 10 || this.contentLen > 1000) { this.err = '正文需 10～1000 字（当前 ' + this.contentLen + ' 字）'; return; }
        window.store.publishReview({
          restaurantId: this.rv.restaurantId, dishId: this.rv.dishId || null, rating: this.rv.rating,
          content: this.rv.content.trim(), perCapita: this.rv.perCapita ? +this.rv.perCapita : null,
          partySize: this.rv.partySize ? +this.rv.partySize : null, mealTime: this.rv.mealTime || null,
          images: +this.rv.images || 0
        });
        this.rv.content = '';
        window.location.hash = '#/restaurants/' + this.rv.restaurantId;
      },
      submitGuide: function () {
        this.err = '';
        if (this.gd.title.trim().length < 4) { this.err = '标题至少 4 个字'; return; }
        if (this.gd.content.trim().length < 30) { this.err = '正文至少 30 个字'; return; }
        window.store.publishGuide(this.gd);
        window.location.hash = '#/guides';
      }
    },
    template:
      '<div>' +
      '  <div class="page-head"><h1>发布中心</h1><p class="desc">分享真实体验，内容审核通过后公开展示</p></div>' +
      '  <div class="tabs">' +
      '    <button :class="{on: tab === \'review\'}" @click="tab = \'review\'">✍️ 写点评</button>' +
      '    <button :class="{on: tab === \'guide\'}" @click="tab = \'guide\'">📖 发攻略</button>' +
      '  </div>' +

      '  <div v-if="tab === \'review\'" class="fr-card" style="padding:20px;max-width:680px">' +
      '    <div class="field"><label>选择餐厅 *</label>' +
      '      <select class="select" v-model="rv.restaurantId"><option value="" disabled>请选择</option>' +
      '        <option v-for="r in openRests" :key="r.id" :value="r.id">{{ r.name }}（{{ s.categoryName(r.category) }}）</option>' +
      '      </select></div>' +
      '    <div class="field" v-if="dishesOfSelected.length"><label>关联菜品（可选）</label>' +
      '      <select class="select" v-model="rv.dishId"><option value="">不关联</option>' +
      '        <option v-for="d in dishesOfSelected" :key="d.id" :value="d.id">{{ d.name }}</option>' +
      '      </select></div>' +
      '    <div class="field"><label>评分 *</label>' +
      '      <div class="tag-picker">' +
      '        <button v-for="i in 5" :key="i" class="tag-opt" :class="{on: rv.rating === i}" @click="rv.rating = i">{{ i }} 星</button>' +
      '      </div></div>' +
      '    <div class="field"><label>正文 *（10～1000 字，当前 {{ contentLen }} 字）</label>' +
      '      <textarea class="textarea" v-model="rv.content" placeholder="味道、环境、服务、性价比…说说你的真实体验"></textarea></div>' +
      '    <div class="field"><label>消费信息（可选）</label>' +
      '      <div style="display:flex;gap:10px;flex-wrap:wrap">' +
      '        <input class="input" style="width:130px" type="number" min="0" v-model="rv.perCapita" placeholder="人均 ¥">' +
      '        <input class="input" style="width:130px" type="number" min="1" v-model="rv.partySize" placeholder="几人同行">' +
      '        <select class="select" style="width:130px" v-model="rv.mealTime"><option value="">用餐时段</option><option>早餐</option><option>午餐</option><option>下午茶</option><option>晚餐</option><option>夜宵</option></select>' +
      '      </div></div>' +
      '    <div class="field"><label>图片（模拟，最多 9 张）</label>' +
      '      <select class="select" style="width:160px" v-model="rv.images"><option v-for="i in 10" :key="i-1" :value="i-1">{{ i-1 }} 张</option></select></div>' +
      '    <div v-if="err" class="field err" role="alert">{{ err }}</div>' +
      '    <button class="btn btn-primary" @click="submitReview">提交点评</button>' +
      '  </div>' +

      '  <div v-else class="fr-card" style="padding:20px;max-width:680px">' +
      '    <div class="field"><label>标题 *（至少 4 字）</label>' +
      '      <input class="input" v-model="gd.title" placeholder="如：杭州川菜地图"></div>' +
      '    <div class="field"><label>正文 *（至少 30 字）</label>' +
      '      <textarea class="textarea" style="min-height:160px" v-model="gd.content" placeholder="记录你的探店路线、点单攻略、避雷提示…"></textarea></div>' +
      '    <div class="field"><label>标签</label>' +
      '      <div class="tag-picker"><button v-for="t in s.tags.scene.concat(s.tags.taste)" :key="t" class="tag-opt" :class="{on: gd.tags.indexOf(t) >= 0}" @click="toggle(gd.tags, t)">{{ t }}</button></div></div>' +
      '    <div class="field"><label>关联餐厅</label>' +
      '      <div class="tag-picker"><button v-for="r in openRests" :key="r.id" class="tag-opt" :class="{on: gd.restaurantIds.indexOf(r.id) >= 0}" @click="toggle(gd.restaurantIds, r.id)">{{ r.name }}</button></div></div>' +
      '    <div class="field"><label>封面</label>' +
      '      <div class="tag-picker"><button v-for="e in [\'📝\',\'🌶️\',\'🍣\',\'🍰\',\'🍲\',\'☕\',\'🍢\',\'🥟\']" :key="e" class="tag-opt" :class="{on: gd.coverEmoji === e}" @click="gd.coverEmoji = e">{{ e }}</button></div></div>' +
      '    <div v-if="err" class="field err" role="alert">{{ err }}</div>' +
      '    <button class="btn btn-primary" @click="submitGuide">提交攻略</button>' +
      '  </div>' +
      '</div>'
  };

  /* ==================== 个人中心 ==================== */
  Pages.Profile = {
    data: function () {
      return { tab: 'fav', favTab: 'restaurant', editingPrefs: false, prefDraft: null, nickDraft: '', editingNick: false, editingReview: null, reviewDraft: {}, passwordForm: { currentPassword: '', newPassword: '', confirmPassword: '' }, securityError: '' };
    },
    computed: {
      s: function () { return window.store; },
      me: function () { return window.store.me(); },
      ud: function () { return window.store.ud(); },
      myReviews: function () {
        var m = window.store.me();
        return m ? window.store.reviews.filter(function (r) { return r.userId === m.id; }) : [];
      },
      checkins: function () { var ud=this.ud; if(!ud) return []; return (ud.checkins || []).map(function(id){ return window.store.restaurantById(id); }).filter(Boolean); },
      favRestaurants: function () {
        var ud = this.ud; if (!ud) return [];
        return ud.favorites.restaurant.map(function (id) { return window.store.restaurantById(id); }).filter(Boolean);
      },
      favDishes: function () {
        var ud = this.ud; if (!ud) return [];
        return ud.favorites.dish.map(function (id) { return window.store.dishById(id); }).filter(Boolean);
      },
      favGuides: function () {
        var ud = this.ud; if (!ud) return [];
        return ud.favorites.guide.map(function (id) { return window.store.guideById(id); }).filter(Boolean);
      },
      history: function () { var ud = this.ud; return ud ? ud.history : []; },
      pendingApp: function () {
        var m = window.store.me();
        return m ? window.store.merchantApps.find(function (a) { return a.userId === m.id && a.status === 'pending'; }) : null;
      }
    },
    mounted: function () { if (!window.store.requireLogin()) window.location.hash = '#/'; },
    methods: {
      startEditPrefs: function () {
        var p = this.me.profile;
        this.prefDraft = JSON.parse(JSON.stringify(p));
        this.editingPrefs = true;
      },
      savePrefs: async function () {
        var profile = JSON.parse(JSON.stringify(this.prefDraft));
        var res = await window.store.updateProfile({ profile: profile });
        if (!res.ok) { window.store.toast(res.msg || '保存失败，请稍后再试'); return; }
        this.editingPrefs = false;
        window.store.toast('偏好已更新，推荐将随之调整');
      },
      toggle: function (arr, v) { var i = arr.indexOf(v); if (i >= 0) arr.splice(i, 1); else arr.push(v); },
      saveNick: async function () {
        var nickname = this.nickDraft.trim();
        if (!nickname) return;
        var res = await window.store.updateProfile({ nickname: nickname });
        if (!res.ok) { window.store.toast(res.msg || '保存失败，请稍后再试'); return; }
        this.editingNick = false;
      },
      applyMerchant: function () {
        if (!window.store.requireLogin()) return;
        window.store.ui.showMerchantApply = true;
      },
      statusPill: function (st) {
        return { approved: '已通过', pending: '审核中', rejected: '已拒绝', offline: '已下架' }[st] || st;
      },
      statusCls: function (st) {
        return { approved: 'green', pending: 'blue', rejected: 'red', offline: 'gray' }[st] || 'gray';
      },
      startReviewEdit: function(rv){ this.editingReview=rv; this.reviewDraft={rating:rv.rating,content:rv.content,perCapita:rv.perCapita,partySize:rv.partySize,mealTime:rv.mealTime,dishId:rv.dishId}; },
      saveReviewEdit: async function(){ if(!this.reviewDraft.content.trim()){window.store.toast('请填写点评内容');return;} var res=await window.store.updateReview(this.editingReview.id,this.reviewDraft); if(!res.ok){window.store.toast(res.msg);return;} this.editingReview=null; window.store.toast('点评已更新，等待重新审核'); },
      removeReview: async function(rv){ if(!window.confirm('确定删除这条点评吗？删除后无法恢复。'))return; var res=await window.store.deleteReview(rv.id); window.store.toast(res.ok?'点评已删除':res.msg); },
      submitPassword: async function(){ this.securityError=''; var f=this.passwordForm; if(f.newPassword.length<6){this.securityError='新密码至少 6 位';return;} if(f.newPassword!==f.confirmPassword){this.securityError='两次输入的新密码不一致';return;} var res=await window.store.changePassword(f.currentPassword,f.newPassword); if(!res.ok){this.securityError=res.msg;return;} window.store.toast('密码修改成功，请使用新密码重新登录'); }
    },
    template:
      '<div v-if="me">' +
      '  <div class="fr-card" style="padding:20px;display:flex;gap:16px;align-items:center;flex-wrap:wrap">' +
      '    <span style="font-size:46px">{{ me.avatar }}</span>' +
      '    <div style="flex:1;min-width:200px">' +
      '      <div style="font-size:19px;font-weight:800">{{ me.nickname }} <span class="pill blue">{{ {user:\'注册用户\',merchant:\'商家\',admin:\'管理员\'}[me.role] }}</span></div>' +
      '      <div class="card-meta">@{{ me.username }}<template v-if="me.cluster"> · {{ me.cluster }}口味簇</template></div>' +
      '    </div>' +
      '    <button class="btn btn-ghost btn-sm" @click="editingNick = true; nickDraft = me.nickname">修改昵称</button>' +
      '    <button v-if="me.role === \'user\' && !pendingApp" class="btn btn-primary btn-sm" @click="applyMerchant">申请商家入驻</button>' +
      '    <span v-if="pendingApp" class="pill blue">入驻申请审核中</span>' +
      '    <a v-if="me.role === \'merchant\'" class="btn btn-primary btn-sm" href="#/merchant">进入商家后台</a>' +
      '  </div>' +

      '  <div class="fr-card" style="padding:18px;margin-top:14px"><h3 style="margin-bottom:12px">账号安全</h3><div class="security-form">' +
      '    <div class="field"><label>当前密码</label><input class="input" type="password" autocomplete="current-password" v-model="passwordForm.currentPassword"></div>' +
      '    <div class="field"><label>新密码</label><input class="input" type="password" autocomplete="new-password" v-model="passwordForm.newPassword"></div>' +
      '    <div class="field"><label>确认新密码</label><input class="input" type="password" autocomplete="new-password" v-model="passwordForm.confirmPassword"></div>' +
      '    <div v-if="securityError" class="field err">{{ securityError }}</div><button class="btn btn-primary btn-sm" @click="submitPassword">修改密码</button>' +
      '  </div></div>' +

      '  <div v-if="editingNick" class="fr-card" style="padding:16px;margin-top:12px;display:flex;gap:10px">' +
      '    <input class="input" v-model="nickDraft" style="max-width:240px">' +
      '    <button class="btn btn-primary btn-sm" @click="saveNick">保存</button>' +
      '    <button class="btn btn-ghost btn-sm" @click="editingNick = false">取消</button>' +
      '  </div>' +

      '  <div class="fr-card" style="padding:18px;margin-top:14px">' +
      '    <div style="display:flex;align-items:center;margin-bottom:10px"><b>兴趣偏好</b>' +
      '      <button v-if="!editingPrefs && me.profile" class="btn btn-ghost btn-sm" style="margin-left:auto" @click="startEditPrefs">编辑</button></div>' +
      '    <div v-if="me.profile && !editingPrefs" class="card-meta" style="font-size:14px">' +
      '      <span>菜系：{{ (me.profile.cuisines || []).map(function(c){ return s.categoryName(c); }).join(\'、\') || \'未设置\' }}</span>' +
      '      <span>口味：{{ (me.profile.tastes || []).join(\'、\') || \'未设置\' }}</span>' +
      '      <span>人均：¥{{ me.profile.priceMin }}-{{ me.profile.priceMax }}</span>' +
      '      <span>商圈：{{ s.districtName((me.profile.districts || [])[0]) }}</span>' +
      '      <span>忌口：{{ (me.profile.avoids || []).join(\'、\') || \'无\' }}</span>' +
      '    </div>' +
      '    <fm-empty v-if="!me.profile && !editingPrefs" text="未设置偏好，注册时跳过或点击编辑补全" emoji="🎯"></fm-empty>' +
      '    <div v-if="editingPrefs">' +
      '      <div class="field"><label>喜欢的菜系</label><div class="tag-picker">' +
      '        <button v-for="c in s.categories" :key="c.id" class="tag-opt" :class="{on: prefDraft.cuisines.indexOf(c.id) >= 0}" @click="toggle(prefDraft.cuisines, c.id)">{{ c.emoji }} {{ c.name }}</button></div></div>' +
      '      <div class="field"><label>口味</label><div class="tag-picker">' +
      '        <button v-for="t in s.tags.taste" :key="t" class="tag-opt" :class="{on: prefDraft.tastes.indexOf(t) >= 0}" @click="toggle(prefDraft.tastes, t)">{{ t }}</button></div></div>' +
      '      <div class="field"><label>人均区间</label><div style="display:flex;gap:10px;align-items:center">' +
      '        <input class="input" style="width:110px" type="number" v-model.number="prefDraft.priceMin">' +
      '        <span>~</span><input class="input" style="width:110px" type="number" v-model.number="prefDraft.priceMax"></div></div>' +
      '      <div class="field"><label>常驻商圈</label><select class="select" style="max-width:240px" v-model="prefDraft.districts[0]">' +
      '        <option v-for="d in s.districts" :key="d.id" :value="d.id">{{ d.name }}</option></select></div>' +
      '      <div class="field"><label>忌口 / 过敏原</label><div class="tag-picker">' +
      '        <button v-for="a in s.tags.avoid" :key="a" class="tag-opt" :class="{on: prefDraft.avoids.indexOf(a) >= 0}" @click="toggle(prefDraft.avoids, a)">{{ a }}</button></div></div>' +
      '      <button class="btn btn-primary btn-sm" @click="savePrefs">保存偏好</button>' +
      '      <button class="btn btn-ghost btn-sm" @click="editingPrefs = false">取消</button>' +
      '    </div>' +
      '  </div>' +

      '  <div class="tabs">' +
      '    <button v-for="t in [{k:\'fav\',t:\'收藏\'},{k:\'history\',t:\'浏览历史\'},{k:\'checkins\',t:\'我的打卡（\' + checkins.length + \'）\'},{k:\'reviews\',t:\'我的点评（\' + myReviews.length + \'）\'}]" :key="t.k" :class="{on: tab === t.k}" @click="tab = t.k">{{ t.t }}</button>' +
      '  </div>' +

      '  <div v-if="tab === \'fav\'">' +
      '    <div class="filter-row" style="margin-bottom:12px">' +
      '      <button v-for="f in [{k:\'restaurant\',t:\'餐厅（\' + favRestaurants.length + \'）\'},{k:\'dish\',t:\'菜品（\' + favDishes.length + \'）\'},{k:\'guide\',t:\'攻略（\' + favGuides.length + \'）\'}]" :key="f.k" class="chip" :class="{on: favTab === f.k}" @click="favTab = f.k">{{ f.t }}</button>' +
      '    </div>' +
      '    <div v-if="favTab === \'restaurant\'" class="card-grid"><restaurant-card v-for="r in favRestaurants" :key="r.id" :r="r"></restaurant-card></div>' +
      '    <div v-else-if="favTab === \'dish\'" class="card-grid cols-2"><dish-row v-for="d in favDishes" :key="d.id" :d="d"></dish-row></div>' +
      '    <div v-else class="card-grid"><guide-card v-for="g in favGuides" :key="g.id" :g="g"></guide-card></div>' +
      '    <fm-empty v-if="(favTab === \'restaurant\' && !favRestaurants.length) || (favTab === \'dish\' && !favDishes.length) || (favTab === \'guide\' && !favGuides.length)" text="还没有收藏，去逛逛吧"></fm-empty>' +
      '  </div>' +

      '  <div v-else-if="tab === \'history\'">' +
      '    <div v-if="history.length" class="tbl-wrap"><table class="tbl"><thead><tr><th>类型</th><th>名称</th><th>时间</th></tr></thead><tbody>' +
      '      <tr v-for="(h, i) in history" :key="i"><td>{{ {restaurant:\'餐厅\',dish:\'菜品\',guide:\'攻略\'}[h.type] }}</td>' +
      '      <td><a :href="\'#/\' + (h.type === \'restaurant\' ? \'restaurants/\' : h.type === \'dish\' ? \'dishes/\' : \'guides/\') + h.id" style="color:var(--brand)">{{ h.title }}</a></td>' +
      '      <td>{{ new Date(h.at).toLocaleString(\'zh-CN\') }}</td></tr>' +
      '    </tbody></table></div>' +
      '    <fm-empty v-else text="暂无浏览记录"></fm-empty>' +
      '  </div>' +

      '  <div v-else-if="tab === \'checkins\'">' +
      '    <div v-if="checkins.length" class="card-grid"><a v-for="r in checkins" :key="r.id" class="fr-card checkin-card" :href="\'#/restaurants/\' + r.id"><div class="checkin-icon">📍</div><div><b>{{ r.name }}</b><div class="card-meta">{{ r.address }}</div><span class="pill green">已打卡</span></div></a></div>' +
      '    <fm-empty v-else text="还没有打卡记录，去餐厅详情页完成第一次打卡吧" emoji="📍"></fm-empty>' +
      '  </div>' +
      '  <div v-else-if="tab === \'reviews\'">' +
      '    <div v-for="rv in myReviews" :key="rv.id" class="review-item">' +
      '      <div class="review-head"><span class="pill" :class="statusCls(rv.auditStatus)">{{ statusPill(rv.auditStatus) }}</span>' +
      '      <fm-stars :value="rv.rating"></fm-stars><span class="when" style="color:var(--ink-3);font-size:12px">{{ new Date(rv.createdAt).toLocaleDateString(\'zh-CN\') }}</span></div>' +
      '      <div class="review-content">{{ rv.content }}</div>' +
      '      <div class="card-meta" style="margin-top:6px"><a :href="\'#/restaurants/\' + rv.restaurantId" style="color:var(--brand)">{{ s.restaurantById(rv.restaurantId) ? s.restaurantById(rv.restaurantId).name : \'\' }}</a><span>👍 {{ rv.likeCount }}</span></div>' +
      '      <div style="display:flex;gap:8px;margin-top:10px"><button class="btn btn-ghost btn-sm" @click="startReviewEdit(rv)">编辑</button><button class="btn btn-danger btn-sm" @click="removeReview(rv)">删除</button></div>' +
      '    </div>' +
      '    <fm-empty v-if="!myReviews.length" text="还没有发布过点评"></fm-empty>' +
      '  </div>' +

      '  <fm-modal v-if="editingReview" title="编辑点评" @close="editingReview=null"><h2 style="margin-bottom:14px">编辑点评</h2><div class="field"><label>评分</label><select class="select" v-model.number="reviewDraft.rating"><option v-for="n in 5" :value="n">{{ n }} 星</option></select></div><div class="field"><label>点评内容</label><textarea class="textarea" rows="5" v-model="reviewDraft.content"></textarea></div><button class="btn btn-primary" @click="saveReviewEdit">保存并重新审核</button></fm-modal>' +
      '</div>'
  };

  /* ==================== 搜索结果 ==================== */
  Pages.Search = {
    props: ['query'],
    computed: {
      s: function () { return window.store; },
      kw: function () { return (this.query && this.query.q) || ''; },
      result: function () { return window.store.search(this.kw); }
    },
    template:
      '<div>' +
      '  <div class="page-head"><h1>搜索「{{ kw }}」</h1>' +
      '    <p class="desc">餐厅 {{ result.restaurants.length }} · 菜品 {{ result.dishes.length }} · 攻略 {{ result.guides.length }}</p></div>' +
      '  <section class="section" style="margin-top:0" v-if="result.restaurants.length">' +
      '    <div class="section-title">餐厅</div>' +
      '    <div class="card-grid"><restaurant-card v-for="r in result.restaurants" :key="r.id" :r="r"></restaurant-card></div>' +
      '  </section>' +
      '  <section class="section" v-if="result.dishes.length">' +
      '    <div class="section-title">菜品</div>' +
      '    <div class="card-grid cols-2"><dish-row v-for="d in result.dishes" :key="d.id" :d="d"></dish-row></div>' +
      '  </section>' +
      '  <section class="section" v-if="result.guides.length">' +
      '    <div class="section-title">攻略</div>' +
      '    <div class="card-grid"><guide-card v-for="g in result.guides" :key="g.id" :g="g"></guide-card></div>' +
      '  </section>' +
      '  <fm-empty v-if="!result.restaurants.length && !result.dishes.length && !result.guides.length" text="没有找到相关内容，换个关键词试试"></fm-empty>' +
      '</div>'
  };

  /* ==================== 404 ==================== */
  Pages.NotFound = {
    template: '<fm-empty text="页面不存在" emoji="🧭"></fm-empty>'
  };

  window.Pages = Pages;
})();
