/* ============================================================
 * FoodMap 推荐引擎 Mock（对应 Spec §7）
 * - 行为权重：评分居中化 (r-3)×2.0；时间衰减 exp(-days/30)
 * - UserCF：余弦相似度 + 收缩系数 n·sim/(n+50)
 * - ItemCF：物品-用户向量余弦相似度（主模型）
 * - 融合：finalScore = .55·cf + .2·画像 + .1·热度 + .1·距离 + .05·新鲜度
 * - 冷启动：{ forYou, trending } 分区结构（§7.6 / §10.3）
 * - 降级：异常时返回城市热门榜（§7.6 / 验收场景 7）
 * ============================================================ */
(function () {
  'use strict';
  var DAY = 24 * 3600 * 1000;

  var WEIGHTS = {
    view: 1, search_click: 1.5, like: 2, favorite: 3,
    claim: 3, checkin: 4, review: 4, dislike: -4
  };
  function ratingWeight(r) { return (r - 3) * 2.0; }
  function decay(at) { return Math.exp(-((Date.now() - at) / DAY) / 30); }

  function behaviorWeight(b) {
    if (b.action === 'rating') return b.rating != null ? ratingWeight(b.rating) : 0;
    return WEIGHTS[b.action] || 0;
  }

  /* ---------- 偏好矩阵：itemType -> { userId -> { itemId -> pref } } ---------- */
  function buildPrefs(itemType) {
    var matrix = {};
    window.store.behaviors.forEach(function (b) {
      if (b.itemType !== itemType) return;
      var w = behaviorWeight(b);
      if (w === 0) return;
      if (!matrix[b.userId]) matrix[b.userId] = {};
      matrix[b.userId][b.itemId] = (matrix[b.userId][b.itemId] || 0) + w * decay(b.at);
    });
    return matrix;
  }

  /* ---------- 相似度 ---------- */
  function cosine(vecA, vecB) {
    var dot = 0, na = 0, nb = 0, common = 0;
    for (var k in vecA) {
      na += vecA[k] * vecA[k];
      if (vecB[k] != null) { dot += vecA[k] * vecB[k]; common++; }
    }
    for (var k2 in vecB) nb += vecB[k2] * vecB[k2];
    if (na === 0 || nb === 0) return { sim: 0, n: 0 };
    return { sim: dot / (Math.sqrt(na) * Math.sqrt(nb)), n: common };
  }
  function shrink(sim, nCommon, C) { return (nCommon * sim) / (nCommon + (C || 50)); }

  /* ---------- UserCF：Top-K 相似用户加权 ---------- */
  function userCfScores(userId, matrix, K) {
    var mine = matrix[userId] || {};
    var sims = [];
    for (var other in matrix) {
      if (other === userId) continue;
      var c = cosine(mine, matrix[other]);
      if (c.n === 0) continue;
      var s = shrink(c.sim, c.n, 10); // 原型数据量小，C 取 10（生产建议 50，见 §7.3）
      if (s > 0.01) sims.push({ userId: other, sim: s });
    }
    sims.sort(function (a, b) { return b.sim - a.sim; });
    var top = sims.slice(0, K || 10);
    var scores = {};
    top.forEach(function (t) {
      var vec = matrix[t.userId];
      for (var iid in vec) {
        if (mine[iid] != null) continue; // 跳过已交互
        if (!scores[iid]) scores[iid] = { score: 0, from: [] };
        scores[iid].score += t.sim * vec[iid];
        scores[iid].from.push(t.userId);
      }
    });
    return { scores: scores, neighbors: top };
  }

  /* ---------- ItemCF：物品相似度 + 用户已喜欢物品加权 ---------- */
  function itemSimMatrix(matrix) {
    // 转置：itemId -> { userId -> pref }
    var byItem = {};
    for (var uid in matrix) {
      for (var iid in matrix[uid]) {
        if (!byItem[iid]) byItem[iid] = {};
        byItem[iid][uid] = matrix[uid][iid];
      }
    }
    var items = Object.keys(byItem);
    var sim = {};
    items.forEach(function (a) {
      items.forEach(function (b) {
        if (a >= b) return;
        var c = cosine(byItem[a], byItem[b]);
        if (c.n === 0) return;
        var s = shrink(c.sim, c.n, 5);
        if (s <= 0.01) return;
        if (!sim[a]) sim[a] = {};
        if (!sim[b]) sim[b] = {};
        sim[a][b] = s;
        sim[b][a] = s;
      });
    });
    return sim;
  }

  function itemCfScores(userId, matrix, sim) {
    var mine = matrix[userId] || {};
    var scores = {};
    for (var liked in mine) {
      if (mine[liked] <= 0) continue;
      var row = sim[liked] || {};
      for (var cand in row) {
        if (mine[cand] != null) continue;
        if (!scores[cand]) scores[cand] = { score: 0, from: [] };
        scores[cand].score += row[cand] * mine[liked];
        scores[cand].from.push(liked);
      }
    }
    return scores;
  }

  function minMaxNormalize(scoreMap) {
    var vals = Object.keys(scoreMap).map(function (k) { return scoreMap[k].score; });
    if (!vals.length) return {};
    var max = Math.max.apply(null, vals), min = Math.min.apply(null, vals);
    var out = {};
    Object.keys(scoreMap).forEach(function (k) {
      out[k] = max === min ? 0.5 : (scoreMap[k].score - min) / (max - min);
    });
    return out;
  }

  /* ---------- 画像匹配 ---------- */
  function profileMatch(user, item, itemType) {
    var p = user.profile || {};
    var rest = itemType === 'restaurant' ? item : window.store.restaurantById(item.restaurantId);
    if (!rest) return 0;
    var s = 0;
    if (p.cuisines && p.cuisines.indexOf(rest.category) >= 0) s += 0.5;
    var tags = itemType === 'dish' ? (item.tags || []) : (rest.tags || []);
    if (p.tastes && p.tastes.length) {
      var hit = p.tastes.filter(function (t) { return tags.indexOf(t) >= 0; }).length;
      s += 0.3 * (hit / p.tastes.length);
    }
    if (p.priceMin != null && rest.avgPrice >= p.priceMin && rest.avgPrice <= (p.priceMax || Infinity)) s += 0.2;
    return Math.min(1, s);
  }

  /* ---------- 忌口硬过滤（§7.5 过滤规则不参与软打分） ---------- */
  function violatesAvoids(user, item, itemType) {
    var p = user.profile || {};
    if (!p.avoids || !p.avoids.length) return false;
    var name = (item.name || '') + ' ' + ((item.tags || []).join(' '));
    var rest = itemType === 'restaurant' ? item : window.store.restaurantById(item.restaurantId);
    var restName = rest ? rest.name + ' ' + (rest.tags || []).join(' ') : '';
    var all = name + ' ' + restName;
    return p.avoids.some(function (a) {
      if (a === '海鲜过敏') return /海鲜|虾|刺身|蟹|贝/.test(all);
      if (a === '花生过敏') return /花生/.test(all);
      if (a === '素食') return false; // 原型不强制
      return false;
    });
  }

  /* ---------- 候选集 ---------- */
  function candidatesOf(user, itemType) {
    var store = window.store;
    var ud = store.ud() || { favorites: { restaurant: [], dish: [] }, checkins: [], dislikes: [] };
    function skip(id, type) {
      if (ud.dislikes.some(function (d) { return d.type === type && d.id === id; })) return true;
      if (ud.favorites[type === 'restaurant' ? 'restaurant' : 'dish'].indexOf(id) >= 0) return true;
      if (type === 'restaurant' && ud.checkins.indexOf(id) >= 0) return true;
      return false;
    }
    if (itemType === 'restaurant') {
      return store.openRestaurants().filter(function (r) {
        return !skip(r.id, 'restaurant') && !violatesAvoids(user, r, 'restaurant');
      });
    }
    return store.dishes.filter(function (d) {
      var rest = store.restaurantById(d.restaurantId);
      return d.status === 'on' && rest && rest.status === 'open' && !skip(d.id, 'dish') && !violatesAvoids(user, d, 'dish');
    });
  }

  /* ---------- 推荐理由（§7.7） ---------- */
  function makeReason(user, item, itemType, ctx) {
    var store = window.store;
    var rest = itemType === 'restaurant' ? item : store.restaurantById(item.restaurantId);
    var catName = store.categoryName(rest.category);
    var ud = store.ud() || { favorites: { restaurant: [], dish: [] } };
    // 1. 收藏同品类
    var favSameCat = (ud.favorites.restaurant || []).filter(function (rid) {
      var fr = store.restaurantById(rid);
      return fr && fr.category === rest.category;
    }).length;
    if (favSameCat > 0) {
      return { text: '因为你收藏过 ' + favSameCat + ' 家' + catName + '馆', kind: 'r-profile' };
    }
    // 2. 与高分评价相似（ItemCF 最强来源）
    if (ctx && ctx.itemFrom && ctx.itemFrom.length) {
      var srcId = ctx.itemFrom[0];
      var src = itemType === 'dish' ? store.dishById(srcId) : store.restaurantById(srcId);
      var srcName = src ? src.name : null;
      if (srcName) return { text: '与你喜欢的' + srcName + '相似', kind: 'r-cf' };
    }
    // 3. 口味相近用户
    if (ctx && ctx.userFrom && ctx.userFrom.length) {
      return { text: '与你口味相近的用户也喜欢', kind: 'r-cf' };
    }
    // 4. 商圈热门
    var uc = store.userCoord();
    if (rest.district && store.districtName(rest.district) === uc.name) {
      return { text: '你常去的商圈近期热门', kind: 'r-near' };
    }
    // 5. 画像匹配
    var p = user.profile || {};
    if (p.tastes && p.tastes.length) {
      var tags = (item.tags || []).concat(rest.tags || []);
      var hit = p.tastes.filter(function (t) { return tags.indexOf(t) >= 0; });
      if (hit.length || (p.cuisines || []).indexOf(rest.category) >= 0) {
        var parts = [];
        if ((p.cuisines || []).indexOf(rest.category) >= 0) parts.push(catName);
        parts = parts.concat(hit);
        return { text: '符合你选择的' + parts.join('、') + '偏好', kind: 'r-profile' };
      }
    }
    return { text: '你所在城市本周热门', kind: 'r-hot' };
  }

  /* ---------- 多样性约束（§7.7：同菜系 ≤ 50%） ---------- */
  function applyDiversity(items, limit, getCat) {
    var out = [], catCount = {}, maxPerCat = Math.max(1, Math.ceil(limit / 2));
    var rest = [];
    items.forEach(function (it) {
      var cat = getCat(it);
      catCount[cat] = catCount[cat] || 0;
      if (out.length < limit && catCount[cat] < maxPerCat) {
        out.push(it);
        catCount[cat]++;
      } else {
        rest.push(it);
      }
    });
    // 不足时按原序补齐
    for (var i = 0; i < rest.length && out.length < limit; i++) out.push(rest[i]);
    return out;
  }

  /* ---------- 混合推荐主流程 ---------- */
  function recommend(user, itemType, limit) {
    var store = window.store;
    limit = limit || 10;
    var matrix = buildPrefs(itemType);
    var sim = itemSimMatrix(matrix);
    var ucf = userCfScores(user.id, matrix, 10);
    var icf = itemCfScores(user.id, matrix, sim);
    var ucfN = minMaxNormalize(ucf.scores);
    var icfN = minMaxNormalize(icf);

    var cands = candidatesOf(user, itemType);
    var maxReviews = Math.max.apply(null, store.restaurants.map(function (r) { return store.reviewCountOf(r.id); }).concat([1]));
    var uc = store.userCoord();

    var scored = cands.map(function (item) {
      var cf = 0.6 * (icfN[item.id] || 0) + 0.4 * (ucfN[item.id] || 0);
      var profile = profileMatch(user, item, itemType);
      var rest = itemType === 'restaurant' ? item : store.restaurantById(item.restaurantId);
      var rating = itemType === 'restaurant' ? (store.ratingOf(item.id) || 3.5) : (item.rating || 3.5);
      var pop = (rating / 5) * (Math.log(2 + store.reviewCountOf(rest.id)) / Math.log(2 + maxReviews));
      var dist = Math.exp(-store.haversine(uc.lng, uc.lat, rest.lng, rest.lat) / 4000);
      var fresh = Math.exp(-((Date.now() - (rest.createdAt || Date.now())) / DAY) / 365);
      var finalScore = 0.55 * cf + 0.20 * profile + 0.10 * pop + 0.10 * dist + 0.05 * fresh;
      return {
        item: item, score: Math.round(finalScore * 100) / 100,
        reason: makeReason(user, item, itemType, {
          itemFrom: icf[item.id] ? icf[item.id].from : null,
          userFrom: ucf.scores[item.id] ? ucf.scores[item.id].from : null
        })
      };
    });
    scored.sort(function (a, b) { return b.score - a.score; });
    var diverse = applyDiversity(scored, limit, function (x) {
      var rest = itemType === 'restaurant' ? x.item : store.restaurantById(x.item.restaurantId);
      return rest.category;
    });
    return diverse;
  }

  /* ---------- 冷启动（§7.6 / §10.3：{ forYou, trending }） ---------- */
  function coldStart(user, limit) {
    var store = window.store;
    limit = limit || 6;
    var forYou = recommend(user, 'restaurant', limit).map(function (x) {
      return { item: x.item, score: x.score, reason: x.reason };
    });
    var trending = store.hotRestaurants(limit).map(function (r) {
      return { item: r, score: null, reason: { text: '你所在城市本周热门', kind: 'r-hot' } };
    });
    return { forYou: forYou, trending: trending };
  }

  /* ---------- 首页推荐流（含降级） ---------- */
  function behaviorCount(userId) {
    return window.store.behaviors.filter(function (b) { return b.userId === userId; }).length;
  }

  function getHomeFeed() {
    var store = window.store;
    try {
      if (window.__FORCE_REC_FAIL__) throw new Error('simulated recommend failure');
      var user = store.me();
      if (!user) {
        return { strategy: 'hot', restaurants: store.hotRestaurants(6), dishes: store.hotDishes(4) };
      }
      if (behaviorCount(user.id) < 3) {
        var cs = coldStart(user, 6);
        return {
          strategy: 'cold_start',
          forYou: cs.forYou, trending: cs.trending,
          dishes: recommend(user, 'dish', 4)
        };
      }
      return {
        strategy: 'personalized',
        restaurants: recommend(user, 'restaurant', 6),
        dishes: recommend(user, 'dish', 4)
      };
    } catch (e) {
      // 降级：城市热门榜（验收场景 7）
      var s2 = window.store;
      return { strategy: 'fallback', restaurants: s2.hotRestaurants(6), dishes: s2.hotDishes(4), error: String(e) };
    }
  }

  /* ---------- 相似推荐（FR-A02，复用 ItemCF） ---------- */
  function similarRestaurants(rid, limit) {
    var matrix = buildPrefs('restaurant');
    var sim = itemSimMatrix(matrix);
    var row = sim[rid] || {};
    var store = window.store;
    var list = Object.keys(row)
      .map(function (id) { return { r: store.restaurantById(id), s: row[id] }; })
      .filter(function (x) { return x.r && x.r.status === 'open' && x.r.id !== rid; })
      .sort(function (a, b) { return b.s - a.s; })
      .slice(0, limit || 4)
      .map(function (x) { return x.r; });
    // 相似度数据不足时按同品类补齐
    if (list.length < (limit || 4)) {
      var cur = store.restaurantById(rid);
      store.openRestaurants().forEach(function (r) {
        if (list.length >= (limit || 4) || !cur) return;
        if (r.id !== rid && r.category === cur.category && list.indexOf(r) < 0) list.push(r);
      });
    }
    return list;
  }

  function similarDishes(did, limit) {
    var matrix = buildPrefs('dish');
    var sim = itemSimMatrix(matrix);
    var row = sim[did] || {};
    var store = window.store;
    var list = Object.keys(row)
      .map(function (id) { return { d: store.dishById(id), s: row[id] }; })
      .filter(function (x) { return x.d && x.d.status === 'on' && x.d.id !== did; })
      .sort(function (a, b) { return b.s - a.s; })
      .slice(0, limit || 4)
      .map(function (x) { return x.d; });
    if (list.length < (limit || 4)) {
      var cur = store.dishById(did);
      var curRest = cur ? store.restaurantById(cur.restaurantId) : null;
      store.dishes.forEach(function (d) {
        if (list.length >= (limit || 4) || !cur || !curRest) return;
        var dr = store.restaurantById(d.restaurantId);
        if (d.id !== did && d.status === 'on' && dr && dr.category === curRest.category && list.indexOf(d) < 0) list.push(d);
      });
    }
    return list;
  }

  window.Rec = {
    WEIGHTS: WEIGHTS, ratingWeight: ratingWeight, decay: decay,
    buildPrefs: buildPrefs, cosine: cosine, shrink: shrink,
    userCfScores: userCfScores, itemSimMatrix: itemSimMatrix, itemCfScores: itemCfScores,
    recommend: recommend, coldStart: coldStart, getHomeFeed: getHomeFeed,
    similarRestaurants: similarRestaurants, similarDishes: similarDishes,
    behaviorCount: behaviorCount
  };
})();
