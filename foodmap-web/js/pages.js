/* ============================================================
 * FoodMap 用户端页面（对应 Spec §6 页面与路由）
 * ============================================================ */
(function () {
  'use strict';
  var Pages = {};

  /* ==================== 首页 ==================== */
  Pages.Home = {
    data: function () { return { remoteFeed: null, recommendationFailed: false, userChangedHandler: null, recommendationChangedHandler: null, recommendationTimer: null, recommendationSeq: 0 }; },
    computed: {
      s: function () { return window.store; },
      feed: function () {
        if (window.FoodMapApi && window.FoodMapApi.online) return this.remoteFeed || { strategy: this.recommendationFailed ? 'fallback' : 'loading', restaurants: window.store.hotRestaurants(6), dishes: window.store.hotDishes(4) };
        return window.Rec.getHomeFeed();
      },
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
      guides: function () { return window.store.hotGuides(3); },
      /* 推荐网格：桌面三列，餐厅/菜品交替。 */
      recGrid: function () {
        var strategy = this.feed.strategy;
        var rs = this.feed.restaurants || [], ds = this.feed.dishes || [];
        var out = [], i = 0;
        var isHot = strategy === 'hot';
        while (out.length < 6 && i < Math.max(rs.length, ds.length)) {
          if (rs[i]) out.push({ kind: 'r', item: isHot ? rs[i] : rs[i].item, reason: isHot ? null : rs[i].reason });
          if (out.length < 6 && ds[i]) out.push({ kind: 'd', item: isHot ? ds[i] : ds[i].item, reason: isHot ? null : ds[i].reason });
          i++;
        }
        return out;
      }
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
        this.remoteFeed = null; this.recommendationFailed = false;
        if (window.FoodMapApi && window.FoodMapApi.online) {
          window.FoodMapApi.recommendHome().then(function (feed) {
            if (seq === self.recommendationSeq) self.remoteFeed = feed;
          }).catch(function () { if (seq === self.recommendationSeq) self.recommendationFailed = true; });
        } else {
          this.remoteFeed = null;
        }
      },
      ratingOf: function (id) { return window.store.ratingOf(id); },
      authorName: function (uid) { var u = window.store.userById(uid); return u ? u.nickname : '用户'; },
      authorInitial: function (uid) { return this.authorName(uid).slice(0, 1); }
    },
    template:
      '<div>' +
      '  <hero-carousel></hero-carousel>' +
      '  <home-discovery></home-discovery>' +
      '  <div id="home-recommendations" class="home-recommendations-anchor">' +
      '  <section class="section" v-if="feed.strategy === \'loading\'" role="status"><div class="section-title">正在为你加载推荐…</div></section>' +
      '  <section class="section" v-else-if="feed.strategy === \'fallback\'">' +
      '    <div class="section-title">热门推荐 <span class="sub">推荐服务暂不可用，已为你降级为城市热门榜</span></div>' +
      '    <div class="waterfall"><restaurant-card v-for="r in feed.restaurants" :key="r.id" :r="r"></restaurant-card></div>' +
      '  </section>' +

      '  <section class="section" v-else-if="feed.strategy === \'hot\'">' +
      '    <div class="section-title">推荐餐厅与菜品 <span class="sub">登录后可获得个性化推荐</span></div>' +
      '    <div class="rec-grid">' +
      '      <template v-for="m in recGrid">' +
      '        <restaurant-card v-if="m.kind === \'r\'" :key="\'r-\' + m.item.id" :r="m.item" :reason="m.reason"></restaurant-card>' +
      '        <dish-card v-else :key="\'d-\' + m.item.id" :d="m.item" :reason="m.reason"></dish-card>' +
      '      </template>' +
      '    </div>' +
      '  </section>' +

      '  <template v-else-if="feed.strategy === \'cold_start\'">' +
      '    <section class="section">' +
      '      <div class="section-title">为你定制 <span class="sub">基于你选择的兴趣标签 · 行为越多推荐越准</span></div>' +
      '      <div class="waterfall"><restaurant-card v-for="x in feed.forYou" :key="x.item.id" :r="x.item" :reason="x.reason"></restaurant-card></div>' +
      '    </section>' +
      '    <section class="section">' +
      '      <div class="section-title">热门补充 <span class="sub">你所在城市本周热门</span></div>' +
      '      <div class="waterfall"><restaurant-card v-for="x in feed.trending" :key="x.item.id" :r="x.item" :reason="x.reason"></restaurant-card></div>' +
      '    </section>' +
      '  </template>' +

      '  <template v-else>' +
      '    <section class="section">' +
      '      <div class="section-title">推荐餐厅与菜品 <span class="sub">根据你的口味和浏览偏好</span></div>' +
      '      <div class="rec-grid">' +
      '        <template v-for="m in recGrid">' +
      '          <restaurant-card v-if="m.kind === \'r\'" :key="\'r-\' + m.item.id" :r="m.item" :reason="m.reason"></restaurant-card>' +
      '          <dish-card v-else :key="\'d-\' + m.item.id" :d="m.item" :reason="m.reason"></dish-card>' +
      '        </template>' +
      '      </div>' +
      '    </section>' +
      '  </template>' +
      '  </div>' +

      '  <section class="section">' +
      '    <div class="section-title">榜单 <span class="sub">热门 / 性价比 / 新锐</span></div>' +
      '    <div class="rank-cols">' +
      '      <div class="rank-list"><h3>热门榜</h3>' +
      '        <a v-for="(r, i) in hotRank" :key="r.id" class="rank-item" :href="\'#/restaurants/\' + r.id"><span class="rank-no">{{ i + 1 }}</span><span class="nm">{{ r.name }}</span><span class="rating-num">{{ ratingOf(r.id) }}</span></a>' +
      '      </div>' +
      '      <div class="rank-list"><h3>性价比榜</h3>' +
      '        <a v-for="(r, i) in valueRank" :key="r.id" class="rank-item" :href="\'#/restaurants/\' + r.id"><span class="rank-no">{{ i + 1 }}</span><span class="nm">{{ r.name }}</span><span class="meta">¥{{ r.avgPrice }}/人</span></a>' +
      '      </div>' +
      '      <div class="rank-list"><h3>新锐榜</h3>' +
      '        <a v-for="(r, i) in newRank" :key="r.id" class="rank-item" :href="\'#/restaurants/\' + r.id"><span class="rank-no">{{ i + 1 }}</span><span class="nm">{{ r.name }}</span><span class="meta">{{ s.categoryName(r.category) }}</span></a>' +
      '      </div>' +
      '    </div>' +
      '  </section>' +

      '  <section class="section">' +
      '    <div class="section-title">精选美食攻略 <a class="more" href="#/guides">更多攻略</a></div>' +
      '    <div class="zig">' +
      '      <a v-for="g in guides" :key="g.id" class="z-row" :href="\'#/guides/\' + g.id">' +
      '        <span class="z-cover"><fm-cover :hue="g.hue" :emoji="g.coverEmoji" :image="g.coverImage" :alt="g.title"></fm-cover></span>' +
      '        <span class="z-tx">' +
      '          <h3>{{ g.title }}</h3>' +
      '          <p class="ex">{{ g.content }}</p>' +
      '          <span class="ft"><span class="z-ava">{{ authorInitial(g.userId) }}</span><span>{{ authorName(g.userId) }}</span><span>{{ g.likeCount }} 人点赞</span><span v-for="t in g.tags.slice(0, 2)" :key="t" class="pill gray">{{ t }}</span></span>' +
      '        </span>' +
      '      </a>' +
      '    </div>' +
      '  </section>' +
      '</div>'
  };

  /* ==================== 公告中心 ==================== */
  Pages.Announcements = {
    props: ['query'],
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
    mounted: function () {
      var id = this.query && this.query.open;
      if (id) this.opened = this.list.find(function (a) { return a.id === id; }) || null;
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
      '<div class="restaurants-page">' +
      '  <header class="editorial-page-head">' +
      '    <div><div class="editorial-kicker">CITY TABLES / RESTAURANTS</div><h1>找餐厅</h1><p class="desc">从一间店的招牌菜，到一条街的晚餐选择。</p></div>' +
      '    <div class="editorial-page-mark"><span>餐厅列表</span><b>{{ list.length }}</b><small>OPEN TABLES</small></div>' +
      '  </header>' +
      '  <section class="restaurant-filter-panel" aria-label="餐厅筛选">' +
      '    <div class="restaurant-filter-row"><span class="restaurant-filter-label">菜系</span><div class="restaurant-filter-options">' +
      '      <button class="chip restaurant-filter-chip" :class="{on: !cat}" @click="cat = \'\'">全部</button>' +
      '      <button v-for="c in s.categories" :key="c.id" class="chip restaurant-filter-chip" :class="{on: cat === c.id}" @click="setIf(\'cat\', c.id)">{{ c.name }}</button>' +
      '    </div></div>' +
      '    <div class="restaurant-filter-row"><span class="restaurant-filter-label">商圈</span><div class="restaurant-filter-options">' +
      '      <button class="chip restaurant-filter-chip" :class="{on: !district}" @click="district = \'\'">全部</button>' +
      '      <button v-for="d in s.districts" :key="d.id" class="chip restaurant-filter-chip" :class="{on: district === d.id}" @click="setIf(\'district\', d.id)">{{ d.name }}</button>' +
      '    </div></div>' +
      '    <div class="restaurant-filter-row"><span class="restaurant-filter-label">预算</span><div class="restaurant-filter-options">' +
      '      <button class="chip restaurant-filter-chip" :class="{on: !price}" @click="price = \'\'">全部</button>' +
      '      <button v-for="seg in [\'0-30\',\'30-60\',\'60-100\',\'100-200\']" :key="seg" class="chip restaurant-filter-chip" :class="{on: price === seg}" @click="setIf(\'price\', seg)">¥{{ seg.replace(\'-\', \'~\') }}</button>' +
      '      <span class="restaurant-filter-label secondary">评分</span>' +
      '      <button class="chip restaurant-filter-chip" :class="{on: !rating}" @click="rating = \'\'">全部</button>' +
      '      <button class="chip restaurant-filter-chip" :class="{on: rating === \'4.5\'}" @click="setIf(\'rating\', \'4.5\')">4.5+</button>' +
      '      <button class="chip restaurant-filter-chip" :class="{on: rating === \'4\'}" @click="setIf(\'rating\', \'4\')">4.0+</button>' +
      '    </div></div>' +
      '    <div class="restaurant-filter-row"><span class="restaurant-filter-label">排序</span><div class="restaurant-filter-options">' +
      '      <button v-for="o in [{k:\'default\',t:\'综合\'},{k:\'rating\',t:\'评分最高\'},{k:\'priceAsc\',t:\'价格最低\'},{k:\'priceDesc\',t:\'价格最高\'},{k:\'distance\',t:\'距离最近\'}]" :key="o.k" class="chip restaurant-filter-chip" :class="{on: sort === o.k}" @click="sort = o.k">{{ o.t }}</button>' +
      '    </div><label class="restaurant-open-toggle"><input type="checkbox" v-model="openOnly"><span>只看营业中</span></label></div>' +
      '  </section>' +
      '  <div class="restaurant-results-head"><div><span class="editorial-kicker">CURATED DIRECTORY</span><h2>餐厅列表</h2></div><span class="restaurant-results-count">{{ list.length }} 家可探索</span></div>' +
      '  <div v-if="list.length" class="restaurant-results-grid"><restaurant-card v-for="r in list" :key="r.id" :r="r"></restaurant-card></div>' +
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
      dist: function () { return window.store.fmtDistance(window.store.distanceOf(this.id)); },
      gallery: function () {
        var self = this;
        var items = [];
        if (this.r) items.push({ image: this.r.image, hue: this.r.hue, emoji: this.s.categoryEmoji(this.r.category), alt: this.r.name });
        (this.dishes || []).slice(0, 2).forEach(function (d) {
          items.push({ image: d.image, hue: d.hue, emoji: self.s.categoryEmoji(self.r ? self.r.category : ''), alt: d.name });
        });
        if (items.length < 3) (this.similar || []).slice(0, 3 - items.length).forEach(function (r) {
          items.push({ image: r.image, hue: r.hue, emoji: self.s.categoryEmoji(r.category), alt: r.name });
        });
        return items;
      }
    },
    mounted: function () { if (this.r) window.store.recordView('restaurant', this.id, this.r.name); },
    methods: {
      fav: function () { window.store.toggleFavorite('restaurant', this.id); },
      checkin: function () { window.store.checkin(this.id); },
      dislike: async function () { var result = await window.store.dislike('restaurant', this.id); if (result === true || (result && result.ok)) window.location.hash = '#/restaurants'; }
    },
    template:
      '<div v-if="r" class="restaurant-detail-page">' +
      '  <div class="detail-breadcrumb"><a href="#/restaurants">找餐厅</a><span>/</span><span>{{ r.name }}</span></div>' +
      '  <section class="detail-hero">' +
      '    <div class="detail-gallery">' +
      '      <div class="detail-gallery-main"><fm-cover :hue="gallery[0] ? gallery[0].hue : r.hue" :emoji="gallery[0] ? gallery[0].emoji : s.categoryEmoji(r.category)" :image="gallery[0] ? gallery[0].image : r.image" :alt="gallery[0] ? gallery[0].alt : r.name" :badge="s.categoryName(r.category)"></fm-cover></div>' +
      '      <div class="detail-gallery-side">' +
      '        <fm-cover v-if="gallery[1]" :hue="gallery[1].hue" :emoji="gallery[1].emoji" :image="gallery[1].image" :alt="gallery[1].alt"></fm-cover>' +
      '        <fm-cover v-if="gallery[2]" :hue="gallery[2].hue" :emoji="gallery[2].emoji" :image="gallery[2].image" :alt="gallery[2].alt"></fm-cover>' +
      '      </div>' +
      '    </div>' +
      '    <div class="detail-info detail-facts">' +
      '      <div class="editorial-kicker">LOCAL TABLE · {{ s.categoryName(r.category) }}</div>' +
      '      <h1>{{ r.name }} <span v-if="r.status === \'closed\'" class="pill red">已停业</span></h1>' +
      '      <p class="detail-lead">在{{ s.districtName(r.district) }}，寻找一席值得专程前往的{{ s.categoryName(r.category) }}。</p>' +
      '      <div class="detail-rating-line">' +
      '        <fm-stars :value="rating || 0"></fm-stars><strong class="rating-num">{{ rating == null ? "暂无评分" : rating }}</strong>' +
      '        <a class="detail-review-link" href="#detail-tabs" @click.prevent="tab = \'reviews\'">{{ reviewCount }} 条点评</a><span class="detail-distance">{{ dist }}</span>' +
      '      </div>' +
      '      <div class="detail-fact-list">' +
      '        <div class="detail-fact"><span class="detail-fact-label">地址</span><span>{{ r.address }} · {{ s.districtName(r.district) }}</span></div>' +
      '        <div class="detail-fact"><span class="detail-fact-label">营业</span><span>{{ r.hours }}</span></div>' +
      '        <div class="detail-fact"><span class="detail-fact-label">人均</span><strong class="price">¥{{ r.avgPrice }}</strong><span class="detail-fact-muted">/ 人</span></div>' +
      '        <div class="detail-fact"><span class="detail-fact-label">电话</span><a :href="\'tel:\' + r.phone">{{ r.phone }}</a></div>' +
      '      </div>' +
      '      <div class="detail-tags"><span v-for="t in r.tags" :key="t" class="pill gray">{{ t }}</span></div>' +
      '      <div class="detail-actions">' +
      '        <a class="btn btn-primary" :href="\'#/publish?type=review&restaurant=\' + r.id">写点评</a>' +
      '        <button class="btn" :class="faved ? \'btn-danger\' : \'btn-ghost\'" @click="fav">{{ faved ? "已收藏" : "收藏" }}</button>' +
      '        <button class="btn btn-ghost" :disabled="checkedIn" @click="checkin">{{ checkedIn ? "已打卡" : "到店打卡" }}</button>' +
      '        <button class="btn btn-quiet" @click="dislike">不感兴趣</button>' +
      '      </div>' +
      '    </div>' +
      '  </section>' +
      '  <div id="detail-tabs" class="detail-content-layout">' +
      '    <div class="detail-main">' +
      '      <div class="tabs detail-tabs">' +
      '        <button v-for="t in [{k:\'dishes\',t:\'菜品\',n:dishes.length},{k:\'reviews\',t:\'点评\',n:reviewCount},{k:\'guides\',t:\'相关攻略\',n:guides.length}]" :key="t.k" :class="{on: tab === t.k}" @click="tab = t.k"><span>{{ t.t }}</span><small>{{ t.n }}</small></button>' +
      '      </div>' +
      '      <div v-if="tab === \'dishes\'" class="detail-tab-panel">' +
      '        <div class="detail-panel-head"><div><div class="editorial-kicker">ON THE TABLE</div><h2>值得一尝</h2></div><span>{{ dishes.length }} 道菜品</span></div>' +
      '        <div class="detail-dishes-grid"><dish-row v-for="d in dishes" :key="d.id" :d="d"></dish-row></div>' +
      '        <fm-empty v-if="!dishes.length" text="商家还没有上架菜品"></fm-empty>' +
      '      </div>' +
      '      <div v-else-if="tab === \'reviews\'" class="detail-tab-panel">' +
      '        <div class="detail-panel-head"><div><div class="editorial-kicker">FROM THE COMMUNITY</div><h2>食客点评</h2></div><span>{{ reviewCount }} 条记录</span></div>' +
      '        <review-item v-for="rv in reviews" :key="rv.id" :rv="rv"></review-item>' +
      '        <fm-empty v-if="!reviews.length" text="还没有点评，来写第一条吧"></fm-empty>' +
      '      </div>' +
      '      <div v-else-if="tab === \'guides\'" class="detail-tab-panel">' +
      '        <div class="detail-panel-head"><div><div class="editorial-kicker">EDITORS\' NOTES</div><h2>相关攻略</h2></div><span>{{ guides.length }} 篇内容</span></div>' +
      '        <div class="card-grid"><guide-card v-for="g in guides" :key="g.id" :g="g"></guide-card></div>' +
      '        <fm-empty v-if="!guides.length" text="暂无相关攻略"></fm-empty>' +
      '      </div>' +
      '    </div>' +
      '    <aside class="detail-aside">' +
      '      <section class="detail-aside-block">' +
      '        <div class="detail-aside-kicker">PLAN YOUR VISIT</div><h2>营业时间</h2>' +
      '        <div class="detail-hours"><span>今日营业</span><strong>{{ r.hours }}</strong></div>' +
      '        <div class="detail-aside-line"><span>联系电话</span><a :href="\'tel:\' + r.phone">{{ r.phone }}</a></div>' +
      '        <p>建议错峰前往，具体座位与排队情况以店内为准。</p>' +
      '      </section>' +
      '      <section v-if="similar.length" class="detail-aside-block detail-nearby">' +
      '        <div class="detail-aside-kicker">NEARBY PICKS</div><h2>附近推荐</h2>' +
      '        <a v-for="x in similar" :key="x.id" class="detail-nearby-item" :href="\'#/restaurants/\' + x.id">' +
      '          <fm-cover :hue="x.hue" :emoji="s.categoryEmoji(x.category)" :image="x.image" :alt="x.name" small></fm-cover>' +
      '          <span class="detail-nearby-copy"><strong>{{ x.name }}</strong><span><fm-stars :value="s.ratingOf(x.id) || 0"></fm-stars> {{ s.ratingOf(x.id) == null ? "暂无" : s.ratingOf(x.id) }}</span><small>¥{{ x.avgPrice }}/人 · {{ s.districtName(x.district) }}</small></span>' +
      '        </a>' +
      '      </section>' +
      '    </aside>' +
      '  </div>' +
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
      dislike: async function () { var result = await window.store.dislike('dish', this.id); if (result === true || (result && result.ok)) window.history.back(); }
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
      },
      featured: function () { return this.list[0] || null; },
      rows: function () { return this.list.slice(this.featured ? 1 : 0); }
    },
    methods: {
      setTag: function (t) { this.tag = this.tag === t ? '' : t; },
      authorName: function (uid) { var u = window.store.userById(uid); return u ? u.nickname : '用户'; },
      dateText: function (ts) { return new Date(ts).toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' }); },
      excerpt: function (g) {
        var text = (g.content || '').replace(/\s+/g, ' ').trim();
        return text.length > 108 ? text.slice(0, 108) + '...' : text;
      }
    },
    template:
      '<div class="guides-page">' +
      '  <header class="editorial-page-head">' +
      '    <div><div class="editorial-kicker">CITY NOTES / FOOD STORIES</div><h1>美食攻略</h1><p class="desc">探店攻略，写给下一次认真吃饭的人。</p></div>' +
      '    <div class="editorial-page-mark"><span>城市笔记</span><b>{{ list.length }}</b><small>APPROVED NOTES</small></div>' +
      '  </header>' +
      '  <div class="guide-filter-bar"><div class="guide-filter-intro"><span class="editorial-kicker">FILTER BY</span><b>阅读偏好</b></div><div class="guide-filter-options">' +
      '    <button class="chip guide-filter-chip" :class="{on: sort === \'hot\'}" @click="sort = \'hot\'">按热度</button>' +
      '    <button class="chip guide-filter-chip" :class="{on: sort === \'time\'}" @click="sort = \'time\'">按最新</button>' +
      '    <span class="guide-filter-divider"></span>' +
      '    <button v-for="t in allTags" :key="t" class="chip guide-filter-chip" :class="{on: tag === t}" @click="setTag(t)">{{ t }}</button>' +
      '  </div></div>' +
      '  <template v-if="featured">' +
      '    <a class="guide-featured" :href="\'#/guides/\' + featured.id">' +
      '      <div class="guide-featured-cover"><fm-cover :hue="featured.hue" :emoji="featured.coverEmoji" :image="featured.coverImage" :alt="featured.title"></fm-cover></div>' +
      '      <div class="guide-featured-copy"><span class="editorial-kicker">FEATURED NOTE</span><h2>{{ featured.title }}</h2><p class="guide-featured-excerpt">{{ excerpt(featured) }}</p>' +
      '        <div class="guide-story-meta"><fm-avatar :user="s.userById(featured.userId)" class="ava-s"></fm-avatar><span>{{ authorName(featured.userId) }}</span><time>{{ dateText(featured.createdAt) }}</time><span>{{ featured.viewCount }} 阅读</span><span>{{ featured.likeCount }} 赞</span></div>' +
      '        <div class="guide-story-tags"><span v-for="t in featured.tags" :key="t" class="pill gray">{{ t }}</span></div>' +
      '      </div>' +
      '    </a>' +
      '    <div class="guide-editorial-list">' +
      '      <a v-for="g in rows" :key="g.id" class="guide-editorial-row" :href="\'#/guides/\' + g.id">' +
      '        <div class="guide-editorial-cover"><fm-cover :hue="g.hue" :emoji="g.coverEmoji" :image="g.coverImage" :alt="g.title"></fm-cover></div>' +
      '        <div class="guide-editorial-copy"><span class="editorial-kicker">FOOD NOTE</span><h3>{{ g.title }}</h3><p>{{ excerpt(g) }}</p><div class="guide-story-meta"><fm-avatar :user="s.userById(g.userId)" class="ava-s"></fm-avatar><span>{{ authorName(g.userId) }}</span><time>{{ dateText(g.createdAt) }}</time><span>{{ g.likeCount }} 赞</span></div><div class="guide-story-tags"><span v-for="t in g.tags.slice(0, 3)" :key="t" class="pill gray">{{ t }}</span></div></div>' +
      '      </a>' +
      '    </div>' +
      '  </template>' +
      '  <fm-empty v-else text="暂无攻略"></fm-empty>' +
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
      '  <article class="guide-article">' +
      '    <div class="guide-article-kicker editorial-kicker">FOOD NOTE / CITY GUIDE</div>' +
      '    <h1>{{ g.title }}</h1>' +
      '    <div class="guide-article-meta"><fm-avatar v-if="author" :user="author" class="ava-s"></fm-avatar><span>{{ author ? author.nickname : \'\' }}</span><time>{{ new Date(g.createdAt).toLocaleDateString("zh-CN") }}</time><span>{{ g.viewCount }} 阅读</span><span v-for="t in g.tags" :key="t" class="pill gray">{{ t }}</span></div>' +
      '    <div class="guide-article-cover"><fm-cover :hue="g.hue" :emoji="g.coverEmoji" :image="g.coverImage" :alt="g.title"></fm-cover></div>' +
      '    <div class="guide-article-layout"><aside class="guide-article-aside"><span>NOTE</span><b>{{ g.likeCount }}</b><small>LIKES</small></aside><div class="guide-article-body"><p v-for="(p, i) in paragraphs" :key="i">{{ p }}</p>' +
      '      <div v-if="g.imageUrls && g.imageUrls.length" class="guide-gallery"><fm-image v-for="(url, i) in g.imageUrls" :key="url" :src="url" :alt="\'攻略图片 \' + (i + 1)"></fm-image></div>' +
      '      <div class="guide-article-actions">' +
      '        <button class="btn" :class="liked ? \'btn-danger\' : \'btn-ghost\'" @click="like">{{ liked ? "已赞" : "点赞" }}（{{ g.likeCount }}）</button>' +
      '        <button class="btn" :class="faved ? \'btn-danger\' : \'btn-ghost\'" @click="fav">{{ faved ? "已收藏" : "收藏" }}</button>' +
      '      </div></div></div>' +
      '  </article>' +
      '  <section class="section guide-related-section">' +
      '    <div class="section-title">攻略提到的餐厅</div>' +
      '    <div class="card-grid"><restaurant-card v-for="r in rests" :key="r.id" :r="r"></restaurant-card></div>' +
      '  </section>' +
      '</div>' +
      '<fm-empty v-else text="攻略不存在或未通过审核" emoji="😢"></fm-empty>'
  };

  /* ==================== 发布中心 ==================== */
  Pages.Publish = {
    props: ['query'],
    data: function () {
      return {
        tab: (this.query && this.query.type) || 'review',
        rv: { restaurantId: (this.query && this.query.restaurant) || '', dishId: '', rating: 5, content: '', perCapita: '', partySize: '', mealTime: '', imageUrls: [] },
        gd: { title: '', content: '', tags: [], restaurantIds: [], coverEmoji: '📝', imageUrls: [] },
        err: '', submitting: false, reviewUploading: false, guideUploading: false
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
      submitReview: async function () {
        if (this.submitting || this.reviewUploading) return;
        this.err = '';
        if (!this.rv.restaurantId) { this.err = '请选择餐厅'; return; }
        if (this.contentLen < 10 || this.contentLen > 1000) { this.err = '正文需 10～1000 字（当前 ' + this.contentLen + ' 字）'; return; }
        this.submitting = true;
        var result = await window.store.publishReview({
          restaurantId: this.rv.restaurantId, dishId: this.rv.dishId || null, rating: this.rv.rating,
          content: this.rv.content.trim(), perCapita: this.rv.perCapita ? +this.rv.perCapita : null,
          partySize: this.rv.partySize ? +this.rv.partySize : null, mealTime: this.rv.mealTime || null,
          imageUrls: this.rv.imageUrls.slice()
        });
        this.submitting = false;
        if (!result || result.ok === false) { this.err = result ? result.msg : '请先登录'; return; }
        this.rv.content = '';
        window.location.hash = '#/restaurants/' + this.rv.restaurantId;
      },
      submitGuide: async function () {
        if (this.submitting || this.guideUploading) return;
        this.err = '';
        if (this.gd.title.trim().length < 4) { this.err = '标题至少 4 个字'; return; }
        if (this.gd.content.trim().length < 30) { this.err = '正文至少 30 个字'; return; }
        this.submitting = true;
        var result = await window.store.publishGuide(Object.assign({}, this.gd, { coverImage: this.gd.imageUrls[0] || '' }));
        this.submitting = false;
        if (!result || result.ok === false) { this.err = result ? result.msg : '请先登录'; return; }
        window.location.hash = '#/guides';
      }
    },
    template:
      '<div class="publish-page">' +
      '  <header class="editorial-page-head publish-page-head">' +
      '    <div><div class="editorial-kicker">MAKE A NOTE / PUBLISH</div><h1>发布中心</h1><p class="desc">把一次用餐，写成下一次出发前的参考。</p></div>' +
      '    <div class="publish-page-note"><span>CONTENT JOURNAL</span><b>Share the details</b></div>' +
      '  </header>' +
      '  <div class="publish-tabs" role="tablist">' +
      '    <button :class="{on: tab === \'review\'}" @click="tab = \'review\'" role="tab"><span class="publish-tab-index">01</span><span><b>写点评</b><small>一顿饭的现场记录</small></span></button>' +
      '    <button :class="{on: tab === \'guide\'}" @click="tab = \'guide\'" role="tab"><span class="publish-tab-index">02</span><span><b>发攻略</b><small>一条路线的完整笔记</small></span></button>' +
      '  </div>' +

      '  <div v-if="tab === \'review\'" class="publish-form-shell">' +
      '    <div class="publish-form-main"><div class="publish-form-intro"><span class="editorial-kicker">REVIEW NOTE</span><h2>把这次用餐说清楚</h2><p>味道、环境和当时的心情，都是值得留下的细节。</p></div>' +
      '      <div class="field"><label>选择餐厅 *</label>' +
      '        <select class="select" v-model="rv.restaurantId"><option value="" disabled>请选择</option>' +
      '          <option v-for="r in openRests" :key="r.id" :value="r.id">{{ r.name }}（{{ s.categoryName(r.category) }}）</option>' +
      '        </select></div>' +
      '      <div class="field" v-if="dishesOfSelected.length"><label>关联菜品（可选）</label>' +
      '        <select class="select" v-model="rv.dishId"><option value="">不关联</option>' +
      '          <option v-for="d in dishesOfSelected" :key="d.id" :value="d.id">{{ d.name }}</option>' +
      '        </select></div>' +
      '      <div class="field"><label>评分 *</label><div class="tag-picker publish-rating-picker">' +
      '        <button v-for="i in 5" :key="i" class="tag-opt" :class="{on: rv.rating === i}" @click="rv.rating = i">{{ i }} 星</button>' +
      '      </div></div>' +
      '      <div class="field"><label>正文 *（10～1000 字，当前 {{ contentLen }} 字）</label>' +
      '        <textarea class="textarea" v-model="rv.content" placeholder="味道、环境、服务、性价比…说说你的真实体验"></textarea></div>' +
      '      <div class="field"><label>消费信息（可选）</label><div class="publish-inline-fields">' +
      '        <input class="input" type="number" min="0" v-model="rv.perCapita" placeholder="人均 ¥">' +
      '        <input class="input" type="number" min="1" v-model="rv.partySize" placeholder="几人同行">' +
      '        <select class="select" v-model="rv.mealTime"><option value="">用餐时段</option><option>早餐</option><option>午餐</option><option>下午茶</option><option>晚餐</option><option>夜宵</option></select>' +
      '      </div></div>' +
      '      <div class="field"><label>用餐图片（可选）</label><fm-image-picker v-model="rv.imageUrls" :disabled="submitting" @busy="reviewUploading = $event"></fm-image-picker></div>' +
      '      <div v-if="err" class="field err" role="alert">{{ err }}</div><button class="btn btn-primary" :disabled="submitting || reviewUploading" @click="submitReview">{{ submitting ? "提交中…" : "提交点评" }}</button>' +
      '    </div>' +
      '    <aside class="publish-note"><span class="publish-note-line">01 / DINING LOG</span><h3>让一顿饭，留下可参考的细节。</h3><p>真实、具体、有自己的判断，这就是一条好点评的分量。</p><div class="publish-note-rule"></div><small>FoodMap editorial desk</small></aside>' +
      '  </div>' +

      '  <div v-else class="publish-form-shell">' +
      '    <div class="publish-form-main"><div class="publish-form-intro"><span class="editorial-kicker">GUIDE NOTE</span><h2>写一条值得收藏的路线</h2><p>把店铺、顺序和经验放在一起，留给同样在寻找的人。</p></div>' +
      '      <div class="field"><label>标题 *（至少 4 字）</label><input class="input" v-model="gd.title" placeholder="如：杭州川菜地图"></div>' +
      '      <div class="field"><label>正文 *（至少 30 字）</label><textarea class="textarea publish-guide-textarea" v-model="gd.content" placeholder="记录你的探店路线、点单攻略、避雷提示…"></textarea></div>' +
      '      <div class="field"><label>标签</label><div class="tag-picker"><button v-for="t in s.tags.scene.concat(s.tags.taste)" :key="t" class="tag-opt" :class="{on: gd.tags.indexOf(t) >= 0}" @click="toggle(gd.tags, t)">{{ t }}</button></div></div>' +
      '      <div class="field"><label>关联餐厅</label><div class="tag-picker"><button v-for="r in openRests" :key="r.id" class="tag-opt" :class="{on: gd.restaurantIds.indexOf(r.id) >= 0}" @click="toggle(gd.restaurantIds, r.id)">{{ r.name }}</button></div></div>' +
      '      <div class="field"><label>封面</label><div class="tag-picker publish-cover-picker"><button v-for="e in [\'📝\',\'🌶️\',\'🍣\',\'🍰\',\'🍲\',\'☕\',\'🍢\',\'🥟\']" :key="e" class="tag-opt" :class="{on: gd.coverEmoji === e}" @click="gd.coverEmoji = e">{{ e }}</button></div></div>' +
      '      <div class="field"><label>攻略图片（第一张作为封面）</label><fm-image-picker v-model="gd.imageUrls" :disabled="submitting" @busy="guideUploading = $event"></fm-image-picker></div>' +
      '      <div v-if="err" class="field err" role="alert">{{ err }}</div><button class="btn btn-primary" :disabled="submitting || guideUploading" @click="submitGuide">{{ submitting ? "提交中…" : "提交攻略" }}</button>' +
      '    </div>' +
      '    <aside class="publish-note"><span class="publish-note-line">02 / CITY GUIDE</span><h3>从一顿饭出发，留下城市的线索。</h3><p>一条清晰的路线，一些亲自验证过的细节，足以让攻略变得有用。</p><div class="publish-note-rule"></div><small>FoodMap editorial desk</small></aside>' +
      '  </div>' +
      '</div>'
  };

  /* ==================== 个人中心 ==================== */
  Pages.Profile = {
    props: ['query'],
    data: function () {
      return { tab: 'base', favTab: 'restaurant', editingReview: null, reviewDraft: {}, reviewUploading: false, reviewSaving: false, showEditProfile: false, showEditPrefs: false, showChangePwd: false };
    },
    computed: {
      s: function () { return window.store; },
      me: function () { return window.store.me(); },
      ud: function () { return window.store.ud(); },
      roleText: function () { return { user: '注册用户', merchant: '商家', admin: '管理员' }[this.me.role] || this.me.role; },
      genderText: function () { return { unknown: '未设置', male: '男', female: '女', secret: '保密' }[this.me.gender] || '未设置'; },
      cityText: function () { var c = this.s.cityById((this.me.profile && this.me.profile.cityId) || 1); return c ? c.name : '未设置'; },
      myReviews: function () {
        var m = window.store.me();
        return m ? window.store.reviews.filter(function (r) { return r.userId === m.id; }) : [];
      },
      myGuides: function () {
        var m = window.store.me();
        return m ? window.store.guides.filter(function (g) { return g.userId === m.id; }) : [];
      },
      checkins: function () { var ud = this.ud; if (!ud) return []; return (ud.checkins || []).map(function (id) { return window.store.restaurantById(id); }).filter(Boolean); },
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
    mounted: function () {
      if (!window.store.requireLogin()) { window.location.hash = '#/'; return; }
    },
    methods: {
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
      startReviewEdit: function (rv) { this.editingReview = rv; this.reviewDraft = { rating: rv.rating, content: rv.content, perCapita: rv.perCapita, partySize: rv.partySize, mealTime: rv.mealTime, dishId: rv.dishId, imageUrls: (rv.imageUrls || []).slice() }; },
      saveReviewEdit: async function () {
        if (this.reviewUploading || this.reviewSaving) return;
        if (!this.reviewDraft.content.trim()) { window.store.toast('请填写点评内容'); return; }
        this.reviewSaving = true;
        var res = await window.store.updateReview(this.editingReview.id, this.reviewDraft);
        this.reviewSaving = false;
        if (!res.ok) { window.store.toast(res.msg); return; }
        this.editingReview = null; window.store.toast(res.msg || '点评已更新，等待重新审核');
      },
      removeReview: async function (rv) { if (!window.confirm('确定删除这条点评吗？删除后无法恢复。')) return; var res = await window.store.deleteReview(rv.id); window.store.toast(res.msg || (res.ok ? '点评已删除' : '删除失败')); }
    },
    template:
      '<div v-if="me" class="profile-layout">' +
      '  <aside class="pf-sidebar">' +
      '    <div class="pf-who">' +
      '      <fm-avatar :user="me" class="pf-avatar"></fm-avatar>' +
      '      <b>{{ me.nickname }}</b>' +
      '      <p>{{ roleText }}</p>' +
      '    </div>' +
      '    <nav class="pf-nav">' +
      '      <button v-for="n in [{k:\'base\',l:\'个人资料\'},{k:\'pref\',l:\'美食偏好\'},{k:\'fav\',l:\'我的收藏\'},{k:\'checkins\',l:\'打卡记录\'},{k:\'reviews\',l:\'我的点评\'},{k:\'guides\',l:\'我的攻略\'},{k:\'safe\',l:\'账号安全\'}]" :key="n.k" :class="{on: tab === n.k}" @click="tab = n.k">{{ n.l }}</button>' +
      '    </nav>' +
      '  </aside>' +

      '  <div class="pf-content">' +

      '    <div v-if="tab === \'base\'" class="pf-pane on">' +
      '      <div class="pf-panel">' +
      '        <h3>基本资料 <button class="pf-edit" @click="showEditProfile = true">编辑</button></h3>' +
      '        <div class="pf-form-row"><span class="pf-lb">昵称</span><input :value="me.nickname" readonly></div>' +
      '        <div class="pf-form-row"><span class="pf-lb">性别</span><input :value="genderText" readonly></div>' +
      '        <div class="pf-form-row"><span class="pf-lb">所在城市</span><input :value="cityText" readonly></div>' +
      '      </div>' +
      '    </div>' +

      '    <div v-if="tab === \'pref\'" class="pf-pane on">' +
      '      <div class="pf-panel">' +
      '        <h3>口味偏好 <button class="pf-edit" @click="showEditPrefs = true">编辑</button></h3>' +
      '        <div v-if="me.profile">' +
      '          <div class="pf-form-row"><span class="pf-lb">偏好菜系</span><input :value="(me.profile.cuisines || []).map(function(c){ return s.categoryName(c); }).join(\'、\') || \'未设置\'" readonly></div>' +
      '          <div class="pf-form-row"><span class="pf-lb">口味标签</span><input :value="(me.profile.tastes || []).join(\'、\') || \'未设置\'" readonly></div>' +
      '          <div class="pf-form-row"><span class="pf-lb">人均预算</span><input :value="\'¥\' + me.profile.priceMin + \' - ¥\' + me.profile.priceMax" readonly></div>' +
      '          <div class="pf-form-row"><span class="pf-lb">常驻商圈</span><input :value="s.districtName((me.profile.districts || [])[0]) || \'未设置\'" readonly></div>' +
      '          <div class="pf-form-row"><span class="pf-lb">忌口 / 过敏原</span><input :value="(me.profile.avoids || []).join(\'、\') || \'无\'" readonly></div>' +
      '        </div>' +
      '        <fm-empty v-else text="未设置偏好，点击「编辑」补全" emoji="🎯"></fm-empty>' +
      '      </div>' +
      '    </div>' +

      '    <div v-if="tab === \'fav\'" class="pf-pane on">' +
      '      <div class="pf-panel">' +
      '        <h3>我的收藏</h3>' +
      '        <div class="filter-row" style="margin-bottom:14px">' +
      '          <button v-for="f in [{k:\'restaurant\',t:\'餐厅（\' + favRestaurants.length + \'）\'},{k:\'dish\',t:\'菜品（\' + favDishes.length + \'）\'},{k:\'guide\',t:\'攻略（\' + favGuides.length + \'）\'}]" :key="f.k" class="chip" :class="{on: favTab === f.k}" @click="favTab = f.k">{{ f.t }}</button>' +
      '        </div>' +
      '        <div v-if="favTab === \'restaurant\'" class="card-grid"><restaurant-card v-for="r in favRestaurants" :key="r.id" :r="r"></restaurant-card></div>' +
      '        <div v-else-if="favTab === \'dish\'" class="card-grid cols-2"><dish-row v-for="d in favDishes" :key="d.id" :d="d"></dish-row></div>' +
      '        <div v-else class="card-grid"><guide-card v-for="g in favGuides" :key="g.id" :g="g"></guide-card></div>' +
      '        <fm-empty v-if="(favTab === \'restaurant\' && !favRestaurants.length) || (favTab === \'dish\' && !favDishes.length) || (favTab === \'guide\' && !favGuides.length)" text="还没有收藏，去逛逛吧"></fm-empty>' +
      '      </div>' +
      '    </div>' +

      '    <div v-if="tab === \'checkins\'" class="pf-pane on">' +
      '      <div class="pf-panel">' +
      '        <h3>打卡记录</h3>' +
      '        <div v-if="checkins.length" class="card-grid">' +
      '          <a v-for="r in checkins" :key="r.id" class="fr-card checkin-card" :href="\'#/restaurants/\' + r.id"><div class="checkin-icon">📍</div><div><b>{{ r.name }}</b><div class="card-meta">{{ r.address }}</div><span class="pill green">已打卡</span></div></a>' +
      '        </div>' +
      '        <fm-empty v-else text="还没有打卡记录，去餐厅详情页完成第一次打卡吧" emoji="📍"></fm-empty>' +
      '      </div>' +
      '    </div>' +

      '    <div v-if="tab === \'reviews\'" class="pf-pane on">' +
      '      <div class="pf-panel">' +
      '        <h3>我的点评</h3>' +
      '        <div v-for="rv in myReviews" :key="rv.id" class="review-item">' +
      '          <div class="review-head"><span class="pill" :class="statusCls(rv.auditStatus)">{{ statusPill(rv.auditStatus) }}</span>' +
      '          <fm-stars :value="rv.rating"></fm-stars><span class="when" style="color:var(--ink-3);font-size:12px">{{ new Date(rv.createdAt).toLocaleDateString(\'zh-CN\') }}</span></div>' +
      '          <div class="review-content">{{ rv.content }}</div>' +
      '          <div class="card-meta" style="margin-top:6px"><a :href="\'#/restaurants/\' + rv.restaurantId" style="color:var(--brand)">{{ s.restaurantById(rv.restaurantId) ? s.restaurantById(rv.restaurantId).name : \'\' }}</a><span>👍 {{ rv.likeCount }}</span></div>' +
      '          <div style="display:flex;gap:8px;margin-top:10px"><button class="btn btn-ghost btn-sm" @click="startReviewEdit(rv)">编辑</button><button class="btn btn-danger btn-sm" @click="removeReview(rv)">删除</button></div>' +
      '        </div>' +
      '        <fm-empty v-if="!myReviews.length" text="还没有发布过点评"></fm-empty>' +
      '      </div>' +
      '    </div>' +

      '    <div v-if="tab === \'guides\'" class="pf-pane on">' +
      '      <div class="pf-panel">' +
      '        <h3>我的攻略</h3>' +
      '        <div v-if="myGuides.length">' +
      '          <a v-for="g in myGuides" :key="g.id" class="ck-row" :href="\'#/guides/\' + g.id">' +
      '            <span class="stag" :class="g.auditStatus">{{ statusPill(g.auditStatus) }}</span>' +
      '            <span>{{ g.title }}</span>' +
      '            <time>{{ new Date(g.createdAt).toLocaleDateString(\'zh-CN\') }}</time>' +
      '          </a>' +
      '        </div>' +
      '        <fm-empty v-else text="还没有发布过攻略"></fm-empty>' +
      '      </div>' +
      '    </div>' +

      '    <div v-if="tab === \'safe\'" class="pf-pane on">' +
      '      <div class="pf-panel">' +
      '        <h3>账号安全</h3>' +
      '        <div class="pf-safe-row">' +
      '          <div class="pf-d"><b>密码与登录设备</b><p>修改密码或退出所有设备；现有会话立即失效。</p></div>' +
      '          <button class="btn btn-sm" @click="showChangePwd = true">管理账号安全</button>' +
      '        </div>' +
      '      </div>' +
      '    </div>' +

      '  </div>' +

      '  <edit-profile-dialog v-if="showEditProfile" @close="showEditProfile = false"></edit-profile-dialog>' +
      '  <edit-prefs-dialog v-if="showEditPrefs" @close="showEditPrefs = false"></edit-prefs-dialog>' +
      '  <change-password-dialog v-if="showChangePwd" @close="showChangePwd = false"></change-password-dialog>' +
      '  <fm-modal v-if="editingReview" title="编辑点评" @close="editingReview=null"><h2 style="margin-bottom:14px">编辑点评</h2><div class="field"><label>评分</label><select class="select" v-model.number="reviewDraft.rating"><option v-for="n in 5" :value="n">{{ n }} 星</option></select></div><div class="field"><label>点评内容</label><textarea class="textarea" rows="5" v-model="reviewDraft.content"></textarea></div><div class="field"><label>用餐图片</label><fm-image-picker v-model="reviewDraft.imageUrls" :disabled="reviewSaving" @busy="reviewUploading = $event"></fm-image-picker></div><button class="btn btn-primary" :disabled="reviewSaving || reviewUploading" @click="saveReviewEdit">保存并重新审核</button></fm-modal>' +
      '</div>'
  };

  /* ==================== 搜索结果 ==================== */
  Pages.Search = {
    props: ['query'],
    data: function () { return { input: '' }; },
    computed: {
      s: function () { return window.store; },
      kw: function () { return (this.query && this.query.q) || ''; },
      result: function () { return window.store.search(this.kw); }
    },
    watch: {
      kw: { immediate: true, handler: function (v) { this.input = v || ''; } }
    },
    methods: {
      doSearch: function () {
        var q = this.input.trim();
        window.location.hash = '/search?q=' + encodeURIComponent(q);
      }
    },
    template:
      '<div>' +
      '  <div class="search-hero">' +
      '    <h1>{{ kw ? \'搜索「\' + kw + \'」\' : \'搜索美食\' }}</h1>' +
      '    <p class="slogan">餐厅 {{ result.restaurants.length }} · 菜品 {{ result.dishes.length }} · 攻略 {{ result.guides.length }}</p>' +
      '    <form class="search-box" @submit.prevent="doSearch">' +
      '      <label class="sr-only" for="search-page-input">搜索餐厅、菜品或攻略</label>' +
      '      <input id="search-page-input" class="input" v-model="input" placeholder="搜索餐厅、菜品或攻略" autocomplete="off">' +
      '      <button class="btn" type="submit">搜索</button>' +
      '    </form>' +
      '  </div>' +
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
      '  <fm-empty v-if="!kw" text="输入关键词，开始搜索餐厅、菜品或攻略" emoji="🔍"></fm-empty>' +
      '  <fm-empty v-else-if="!result.restaurants.length && !result.dishes.length && !result.guides.length" text="没有找到相关内容，换个关键词试试" emoji="🍃"></fm-empty>' +
      '</div>'
  };

  /* ==================== 404 ==================== */
  Pages.NotFound = {
    template: '<fm-empty text="页面不存在" emoji="🧭"></fm-empty>'
  };

  window.Pages = Pages;
})();
