/* ============================================================
 * FoodMap Mock 数据层（对应 Spec §9 数据模型）
 * 全部数据保存在内存中，页面刷新后重置为初始状态。
 * ============================================================ */
(function () {
  'use strict';

  var DAY = 24 * 3600 * 1000;
  function daysAgo(n) { return Date.now() - n * DAY; }

  /* ---------- 城市 / 商圈（含坐标，用于 Haversine 距离分） ---------- */
  var CITY = { id: 1, name: '杭州市' };
  var CITIES = [CITY];
  var DISTRICTS = [
    { id: 'wenhui', name: '文汇路商圈', lng: 119.915, lat: 30.296 },
    { id: 'daxue', name: '大学城商圈', lng: 119.945, lat: 30.312 },
    { id: 'binjiang', name: '滨江商圈', lng: 120.212, lat: 30.208 },
    { id: 'laocheng', name: '老城区商圈', lng: 120.155, lat: 30.274 },
    { id: 'gaoxin', name: '高新区商圈', lng: 120.128, lat: 30.186 }
  ];

  /* ---------- 分类与标签 ---------- */
  var CATEGORIES = [
    { id: 'chuancai', name: '川菜', emoji: '🌶️' },
    { id: 'huoguo', name: '火锅', emoji: '🍲' },
    { id: 'xiangcai', name: '湘菜', emoji: '🥘' },
    { id: 'yuecai', name: '粤菜', emoji: '🦐' },
    { id: 'riliao', name: '日料', emoji: '🍣' },
    { id: 'shaokao', name: '烧烤', emoji: '🍢' },
    { id: 'tianpin', name: '甜品', emoji: '🍰' },
    { id: 'kafei', name: '咖啡', emoji: '☕' },
    { id: 'kuaican', name: '快餐', emoji: '🍔' },
    { id: 'xiaochi', name: '小吃', emoji: '🥟' }
  ];
  var TAGS = {
    taste: ['辣', '微辣', '清淡', '鲜', '甜', '咸香', '酸'],
    scene: ['早餐', '午餐', '晚餐', '夜宵', '聚餐', '约会', '一人食'],
    facility: ['可停车', '有包厢', '露天位', 'WiFi', '宝宝椅'],
    avoid: ['花生过敏', '海鲜过敏', '素食', '无麸质']
  };

  /* ---------- 用户（4 个口味簇 + 商家 + 管理员） ---------- */
  // role: user / merchant / admin；status: active / disabled
  var USERS = [
    { id: 'admin', username: 'admin', password: '123456', nickname: '平台管理员', avatar: '🛡️', role: 'admin', status: 'active' },
    { id: 'm1', username: 'merchant1', password: '123456', nickname: '巷里川味馆老板', avatar: '👨‍🍳', role: 'merchant', status: 'active', merchantId: 'mk1' },
    { id: 'm2', username: 'merchant2', password: '123456', nickname: '鮨一日料老板', avatar: '👩‍🍳', role: 'merchant', status: 'active', merchantId: 'mk2' }
  ];
  var CLUSTERS = [
    { name: '重辣党', cuisines: ['chuancai', 'huoguo', 'xiangcai'], tastes: ['辣'], price: [60, 120] },
    { name: '清淡粤鲜', cuisines: ['yuecai', 'riliao'], tastes: ['清淡', '鲜'], price: [90, 200] },
    { name: '甜品咖啡', cuisines: ['tianpin', 'kafei'], tastes: ['甜'], price: [30, 80] },
    { name: '低价快餐', cuisines: ['kuaican', 'xiaochi'], tastes: ['咸香'], price: [15, 45] }
  ];
  // 每个口味簇各 1 个演示账号
  var DEMO_USERS = [
    { id: 'u1', username: 'user1', nickname: '辣味小雯', avatar: '😀', cluster: '重辣党', district: 'daxue' },
    { id: 'u4', username: 'user2', nickname: '清蒸阿岚', avatar: '🥳', cluster: '清淡粤鲜', district: 'gaoxin' },
    { id: 'u7', username: 'user3', nickname: '甜品喵喵', avatar: '🦊', cluster: '甜品咖啡', district: 'binjiang' },
    { id: 'u10', username: 'user4', nickname: '干饭小赵', avatar: '🐯', cluster: '低价快餐', district: 'wenhui' }
  ];
  DEMO_USERS.forEach(function (du) {
    var c = CLUSTERS.find(function (x) { return x.name === du.cluster; });
    USERS.push({
      id: du.id, username: du.username, password: '123456',
      nickname: du.nickname, avatar: du.avatar, role: 'user', status: 'active',
      cluster: du.cluster,
      profile: {
        cityId: 1, districts: [du.district],
        priceMin: c.price[0], priceMax: c.price[1],
        cuisines: c.cuisines.slice(), tastes: c.tastes.slice(), avoids: []
      }
    });
  });

  /* ---------- 商家主体 ---------- */
  var MERCHANTS = [
    { id: 'mk1', userId: 'm1', name: '巷里餐饮管理', auditStatus: 'approved' },
    { id: 'mk2', userId: 'm2', name: '鮨一餐饮', auditStatus: 'approved' }
  ];

  /* ---------- 餐厅 ---------- */
  // status: open / closed / pending（待审核）
  var RESTAURANTS = [
    { id: 'r1', merchantId: 'mk1', name: '巷里川味馆', category: 'chuancai', district: 'wenhui', address: '文汇路 112 号', lng: 119.9162, lat: 30.2971, avgPrice: 86, phone: '0571-88001122', hours: '10:30-21:30', tags: ['辣', '聚餐', '可停车'], hue: 12, status: 'open', createdAt: daysAgo(210), featured: true },
    { id: 'r2', merchantId: 'mk1', name: '蜀香老火锅', category: 'huoguo', district: 'daxue', address: '学府街 88 号', lng: 119.9461, lat: 30.313, avgPrice: 118, phone: '0571-88003344', hours: '11:00-23:00', tags: ['辣', '夜宵', '聚餐', '有包厢'], hue: 25, status: 'open', createdAt: daysAgo(320), featured: true },
    { id: 'r3', merchantId: 'mk1', name: '湘江人家', category: 'xiangcai', district: 'laocheng', address: '解放路 45 号', lng: 120.156, lat: 30.275, avgPrice: 72, phone: '0571-88005566', hours: '10:00-21:00', tags: ['辣', '午餐', '晚餐'], hue: 5, status: 'open', createdAt: daysAgo(160) },
    { id: 'r4', merchantId: 'mk2', name: '鮨一·寿司割烹', category: 'riliao', district: 'binjiang', address: '江陵路 601 号', lng: 120.213, lat: 30.209, avgPrice: 168, phone: '0571-88007788', hours: '11:30-14:00,17:30-21:30', tags: ['鲜', '清淡', '约会'], hue: 210, status: 'open', createdAt: daysAgo(400), featured: true },
    { id: 'r5', merchantId: 'mk2', name: '潮记粤菜酒楼', category: 'yuecai', district: 'binjiang', address: '江南大道 230 号', lng: 120.21, lat: 30.207, avgPrice: 135, phone: '0571-88009900', hours: '09:00-21:00', tags: ['清淡', '鲜', '聚餐', '有包厢', '宝宝椅'], hue: 160, status: 'open', createdAt: daysAgo(500), featured: true },
    { id: 'r6', merchantId: null, name: '老城烧烤铺', category: 'shaokao', district: 'laocheng', address: '河坊街 19 号', lng: 120.157, lat: 30.273, avgPrice: 65, phone: '0571-88112233', hours: '17:00-02:00', tags: ['夜宵', '聚餐', '露天位'], hue: 35, status: 'open', createdAt: daysAgo(280) },
    { id: 'r7', merchantId: null, name: '甜野甜品研究所', category: 'tianpin', district: 'wenhui', address: '文汇路 300 号', lng: 119.917, lat: 30.295, avgPrice: 42, phone: '0571-88114455', hours: '10:00-22:00', tags: ['甜', '约会', 'WiFi'], hue: 300, status: 'open', createdAt: daysAgo(120), featured: true },
    { id: 'r8', merchantId: null, name: '山丘咖啡', category: 'kafei', district: 'gaoxin', address: '网商路 599 号', lng: 120.129, lat: 30.187, avgPrice: 36, phone: '0571-88116677', hours: '08:00-20:00', tags: ['甜', '一人食', 'WiFi', '早餐'], hue: 45, status: 'open', createdAt: daysAgo(90) },
    { id: 'r9', merchantId: null, name: '快客便当', category: 'kuaican', district: 'gaoxin', address: '物联网街 27 号', lng: 120.127, lat: 30.185, avgPrice: 22, phone: '0571-88118899', hours: '09:30-20:30', tags: ['午餐', '一人食'], hue: 55, status: 'open', createdAt: daysAgo(600) },
    { id: 'r10', merchantId: null, name: '阿婆小吃', category: 'xiaochi', district: 'laocheng', address: '中山中路 8 号', lng: 120.154, lat: 30.276, avgPrice: 18, phone: '0571-88110011', hours: '06:00-19:00', tags: ['早餐', '一人食'], hue: 90, status: 'open', createdAt: daysAgo(700) },
    { id: 'r11', merchantId: null, name: '麻辣英雄香锅', category: 'chuancai', district: 'daxue', address: '学林街 16 号', lng: 119.947, lat: 30.311, avgPrice: 58, phone: '0571-88112200', hours: '10:30-22:00', tags: ['辣', '聚餐'], hue: 0, status: 'open', createdAt: daysAgo(45) },
    { id: 'r12', merchantId: null, name: '深夜食堂·居酒屋', category: 'riliao', district: 'laocheng', address: '惠民路 33 号', lng: 120.153, lat: 30.272, avgPrice: 98, phone: '0571-88113300', hours: '18:00-01:00', tags: ['夜宵', '一人食', '约会'], hue: 230, status: 'open', createdAt: daysAgo(260) },
    { id: 'r13', merchantId: null, name: '已停业的面馆', category: 'xiaochi', district: 'wenhui', address: '文汇路 1 号', lng: 119.9155, lat: 30.2965, avgPrice: 20, phone: '0571-00000000', hours: '已停业', tags: ['早餐'], hue: 200, status: 'closed', createdAt: daysAgo(800) },
    { id: 'r14', merchantId: null, name: '江南粤味馆', category: 'yuecai', district: 'gaoxin', address: '滨盛路 9 号', lng: 120.13, lat: 30.188, avgPrice: 110, phone: '0571-00001111', hours: '10:00-21:00', tags: ['清淡'], hue: 180, status: 'pending', createdAt: daysAgo(2) }
  ];

  // 基准评分（贝叶斯加权评分的先验，对应餐厅过往口碑）
  var BASE_RATINGS = { r1: 4.7, r2: 4.8, r3: 4.5, r4: 4.9, r5: 4.7, r6: 4.5, r7: 4.7, r8: 4.6, r9: 4.2, r10: 4.6, r11: 4.4, r12: 4.5, r13: 4.0, r14: null };
  RESTAURANTS.forEach(function (r) { r.baseRating = BASE_RATINGS[r.id]; });

  /* ---------- 菜品 ---------- */
  // status: on / off
  var DISHES = [
    { id: 'd1', restaurantId: 'r1', name: '水煮鱼', price: 78, desc: '鲜活黑鱼现杀，麻辣鲜香', tags: ['辣', '招牌'], rating: 4.8, status: 'on', recommend: 98, hue: 12 },
    { id: 'd2', restaurantId: 'r1', name: '麻婆豆腐', price: 26, desc: '祖传豆瓣酱，下饭神器', tags: ['辣'], rating: 4.6, status: 'on', recommend: 92, hue: 15 },
    { id: 'd3', restaurantId: 'r1', name: '夫妻肺片', price: 38, desc: '红油透亮，麻辣脆嫩', tags: ['辣'], rating: 4.5, status: 'on', recommend: 88, hue: 8 },
    { id: 'd4', restaurantId: 'r2', name: '牛油红锅', price: 68, desc: '重庆直供牛油底料', tags: ['辣', '招牌'], rating: 4.9, status: 'on', recommend: 99, hue: 25 },
    { id: 'd5', restaurantId: 'r2', name: '鲜毛肚', price: 58, desc: '每日凌晨直采', tags: ['鲜'], rating: 4.7, status: 'on', recommend: 95, hue: 30 },
    { id: 'd6', restaurantId: 'r2', name: '冰粉', price: 12, desc: '解辣必备', tags: ['甜'], rating: 4.4, status: 'on', recommend: 80, hue: 340 },
    { id: 'd7', restaurantId: 'r3', name: '剁椒鱼头', price: 68, desc: '洞庭剁椒，鲜辣过瘾', tags: ['辣', '鲜'], rating: 4.6, status: 'on', recommend: 90, hue: 5 },
    { id: 'd8', restaurantId: 'r3', name: '小炒黄牛肉', price: 52, desc: '猛火快炒，锅气十足', tags: ['辣'], rating: 4.5, status: 'on', recommend: 87, hue: 20 },
    { id: 'd9', restaurantId: 'r4', name: '刺身拼盘', price: 168, desc: '三文鱼、甜虾、北极贝', tags: ['鲜', '招牌'], rating: 4.9, status: 'on', recommend: 97, hue: 200 },
    { id: 'd10', restaurantId: 'r4', name: '鳗鱼饭', price: 88, desc: '关西风烤鳗，酱汁浓郁', tags: ['鲜', '甜'], rating: 4.7, status: 'on', recommend: 93, hue: 35 },
    { id: 'd11', restaurantId: 'r4', name: '茶碗蒸', price: 22, desc: '高汤蒸蛋，滑嫩鲜美', tags: ['清淡', '鲜'], rating: 4.5, status: 'on', recommend: 85, hue: 50 },
    { id: 'd12', restaurantId: 'r5', name: '虾饺皇', price: 36, desc: '整只鲜虾，皮薄馅大', tags: ['鲜', '招牌'], rating: 4.8, status: 'on', recommend: 96, hue: 160 },
    { id: 'd13', restaurantId: 'r5', name: '烧鹅例牌', price: 98, desc: '荔枝木炭烤，皮脆肉嫩', tags: ['咸香'], rating: 4.7, status: 'on', recommend: 94, hue: 25 },
    { id: 'd14', restaurantId: 'r5', name: '老火靓汤', price: 48, desc: '每日现煲四小时', tags: ['清淡', '鲜'], rating: 4.6, status: 'on', recommend: 89, hue: 40 },
    { id: 'd15', restaurantId: 'r6', name: '烤羊肉串（5串）', price: 30, desc: '孜然辣椒面，炭火现烤', tags: ['辣', '夜宵'], rating: 4.5, status: 'on', recommend: 91, hue: 35 },
    { id: 'd16', restaurantId: 'r6', name: '烤茄子', price: 16, desc: '蒜蓉粉丝，软糯入味', tags: ['咸香'], rating: 4.3, status: 'on', recommend: 82, hue: 280 },
    { id: 'd17', restaurantId: 'r7', name: '杨枝甘露', price: 26, desc: '台农芒果+西柚粒', tags: ['甜', '招牌'], rating: 4.8, status: 'on', recommend: 95, hue: 45 },
    { id: 'd18', restaurantId: 'r7', name: '提拉米苏', price: 32, desc: '马斯卡彭现做', tags: ['甜'], rating: 4.6, status: 'on', recommend: 90, hue: 30 },
    { id: 'd19', restaurantId: 'r8', name: 'dirty 咖啡', price: 28, desc: '冰博客+浓缩，大口喝', tags: ['招牌'], rating: 4.7, status: 'on', recommend: 93, hue: 45 },
    { id: 'd20', restaurantId: 'r8', name: '巴斯克蛋糕', price: 34, desc: '流心焦香', tags: ['甜'], rating: 4.6, status: 'on', recommend: 91, hue: 35 },
    { id: 'd21', restaurantId: 'r9', name: '卤肉饭套餐', price: 22, desc: '台式卤肉+时蔬+例汤', tags: ['咸香'], rating: 4.2, status: 'on', recommend: 85, hue: 30 },
    { id: 'd22', restaurantId: 'r9', name: '鸡腿便当', price: 25, desc: '香煎大鸡腿', tags: ['咸香'], rating: 4.1, status: 'on', recommend: 80, hue: 40 },
    { id: 'd23', restaurantId: 'r10', name: '鲜肉小笼', price: 12, desc: '现包现蒸，汤汁饱满', tags: ['鲜'], rating: 4.6, status: 'on', recommend: 94, hue: 90 },
    { id: 'd24', restaurantId: 'r10', name: '葱油拌面', price: 9, desc: '老杭州味道', tags: ['咸香'], rating: 4.5, status: 'on', recommend: 90, hue: 80 },
    { id: 'd25', restaurantId: 'r11', name: '招牌麻辣香锅', price: 58, desc: '自选荤素，秘制酱料', tags: ['辣', '招牌'], rating: 4.4, status: 'on', recommend: 89, hue: 0 },
    { id: 'd26', restaurantId: 'r12', name: '烤鳗鱼串', price: 32, desc: '备长炭慢烤', tags: ['鲜', '甜'], rating: 4.5, status: 'on', recommend: 87, hue: 220 },
    { id: 'd27', restaurantId: 'r12', name: '梅子酒', price: 38, desc: '自酿一年', tags: ['甜', '酸'], rating: 4.4, status: 'on', recommend: 83, hue: 320 },
    { id: 'd28', restaurantId: 'r1', name: '回锅肉', price: 42, desc: '灯盏窝肉片，蒜苗爆香', tags: ['辣', '咸香'], rating: 4.5, status: 'on', recommend: 86, hue: 18 },
    { id: 'd29', restaurantId: 'r7', name: '已下架的蛋糕', price: 99, desc: '测试用下架菜品', tags: ['甜'], rating: 4.0, status: 'off', recommend: 10, hue: 300 }
  ];

  /* ---------- 点评 ---------- */
  // auditStatus: approved / pending / rejected / offline(下架)
  var REVIEW_TEXTS = {
    5: ['味道惊艳，绝对会再来！环境和服务也都在线，强烈推荐招牌菜。', '带家人来的，老人小孩都吃得很开心，份量足，性价比高。', '朋友推荐的店，没有踩雷，每一道菜都很用心，已经列入常去清单。'],
    4: ['整体不错，招牌菜确实好吃，就是高峰期要排队，建议早点去。', '口味在线，服务稍有延迟但态度很好，会回购。', '环境干净，上菜速度快，适合工作日午餐。'],
    3: ['中规中矩，没有特别惊艳但也不难吃，路过可以一试。', '口味偏淡/偏重（个人感受），服务还行。'],
    2: ['这次体验不太好，菜品偏咸，等位时间也长，希望改进。']
  };
  var REVIEWS = [];
  var reviewSeq = 0;
  function seedReview(userId, rid, dishId, rating, days, extra) {
    reviewSeq++;
    var pool = REVIEW_TEXTS[rating] || REVIEW_TEXTS[4];
    var r = {
      id: 'rv' + reviewSeq, userId: userId, restaurantId: rid, dishId: dishId || null,
      rating: rating, content: pool[reviewSeq % pool.length],
      perCapita: null, partySize: null, mealTime: null,
      images: reviewSeq % 3 === 0 ? Math.min(1 + (reviewSeq % 4), 9) : 0,
      auditStatus: 'approved', likeCount: (reviewSeq * 7) % 23,
      createdAt: daysAgo(days), reply: null
    };
    if (extra) Object.assign(r, extra);
    REVIEWS.push(r);
    return r;
  }

  // 每个簇的用户在自家口味餐厅留下高分点评（驱动 ItemCF/UserCF）
  var clusterRestaurants = {
    '重辣党': ['r1', 'r2', 'r3', 'r11'],
    '清淡粤鲜': ['r4', 'r5', 'r12'],
    '甜品咖啡': ['r7', 'r8'],
    '低价快餐': ['r9', 'r10']
  };
  var clusterUsers = {
    '重辣党': ['u1'],
    '清淡粤鲜': ['u4'],
    '甜品咖啡': ['u7'],
    '低价快餐': ['u10']
  };
  Object.keys(clusterUsers).forEach(function (cname) {
    var users = clusterUsers[cname], rests = clusterRestaurants[cname];
    users.forEach(function (uid, ui) {
      rests.forEach(function (rid, ri) {
        if ((ui + ri) % 2 === 0) {
          seedReview(uid, rid, null, 4 + ((ui + ri) % 2), 5 + ((ui * 3 + ri * 11) % 55), {
            perCapita: 40 + ((ui * 17 + ri * 31) % 90),
            partySize: 1 + ((ui + ri) % 4),
            mealTime: ['午餐', '晚餐', '夜宵'][(ui + ri) % 3]
          });
        }
      });
      // 少量跨簇低分噪声
      var cross = cname === '重辣党' ? 'r7' : 'r1';
      if (ui % 3 === 0) seedReview(uid, cross, null, 3, 30 + ui, null);
    });
  });
  // 指定菜品点评
  seedReview('u1', 'r1', 'd1', 5, 12, { content: '水煮鱼麻辣鲜香，鱼片嫩到入口即化，辣度很正！', partySize: 3, mealTime: '晚餐', perCapita: 90 });
  seedReview('u4', 'r4', 'd9', 5, 15, { content: '刺身非常新鲜，甜虾入口回甘，值这个价。', partySize: 2, mealTime: '晚餐', perCapita: 180 });
  seedReview('u7', 'r7', 'd17', 5, 8, { content: '杨枝甘露芒果超足，甜度刚好，下午茶首选。', partySize: 2, mealTime: '下午茶', perCapita: 45 });
  // 待审核点评（管理端演示）
  seedReview('u4', 'r5', null, 4, 0.2, { auditStatus: 'pending', content: '虾饺皇确实名不虚传，但周末人太多了，排队一小时。' });
  seedReview('u10', 'r2', null, 5, 0.5, { auditStatus: 'pending', content: '第一次吃这么正宗的重庆火锅，毛肚脆嫩，冰粉解辣，完美！' });

  /* ---------- 攻略 ---------- */
  var GUIDES = [
    { id: 'g1', userId: 'u1', title: '杭州川菜地图：从巷里到麻辣英雄', content: '作为一个无辣不欢的人，我把杭州值得吃的川菜馆刷了个遍。\n\n首推巷里川味馆的水煮鱼，鱼片现杀现做，辣而不燥；麻辣英雄香锅适合一群人来，自选食材人均六十吃到扶墙。\n\n避雷提示：高峰期务必提前取号。', coverEmoji: '🌶️', hue: 12, tags: ['辣', '聚餐'], restaurantIds: ['r1', 'r11', 'r3'], viewCount: 1286, likeCount: 96, auditStatus: 'approved', createdAt: daysAgo(21) },
    { id: 'g2', userId: 'u4', title: '滨江日料慢食记', content: '在滨江工作三年，日料店吃了个遍。鮨一的刺身拼盘是我心中的白月光，鳗鱼饭也稳定在线。\n\n一个人吃饭的时候推荐深夜食堂，烤串配梅子酒，治愈一整天。', coverEmoji: '🍣', hue: 210, tags: ['鲜', '一人食', '约会'], restaurantIds: ['r4', 'r12'], viewCount: 986, likeCount: 74, auditStatus: 'approved', createdAt: daysAgo(35) },
    { id: 'g3', userId: 'u7', title: '甜品控的周末两公里', content: '文汇路这两家甜品店承包了我的周末。\n\n甜野的杨枝甘露用料实在，提拉米苏每天限量；隔壁山丘咖啡的 dirty 配巴斯克，是绝配。', coverEmoji: '🍰', hue: 300, tags: ['甜', '约会'], restaurantIds: ['r7', 'r8'], viewCount: 1502, likeCount: 128, auditStatus: 'approved', createdAt: daysAgo(14) },
    { id: 'g4', userId: 'u10', title: '打工人的 25 元午餐指南', content: '预算有限也要吃好！快客便当的卤肉饭套餐和阿婆小吃的小笼+拌面组合，是我无限回购的两套方案。\n\n附：错峰吃饭时间表。', coverEmoji: '🍱', hue: 55, tags: ['一人食', '午餐'], restaurantIds: ['r9', 'r10'], viewCount: 2103, likeCount: 187, auditStatus: 'approved', createdAt: daysAgo(42) },
    { id: 'g5', userId: 'u4', title: '粤菜入门：从虾饺到老火汤', content: '很多人觉得粤菜清淡没味道，那是没点对菜。\n\n潮记的虾饺皇、烧鹅、老火靓汤三件套，带你重新认识粤菜。', coverEmoji: '🦐', hue: 160, tags: ['清淡', '鲜', '聚餐'], restaurantIds: ['r5'], viewCount: 764, likeCount: 52, auditStatus: 'approved', createdAt: daysAgo(60) },
    { id: 'g6', userId: 'u1', title: '火锅涮烫时间表（建议收藏）', content: '毛肚七上八下 15 秒，鸭肠 10 秒，黄喉 2 分钟……\n\n在蜀香老火锅实测了这份时间表，附红锅蘸料黄金配比。', coverEmoji: '🍲', hue: 25, tags: ['辣', '聚餐', '夜宵'], restaurantIds: ['r2'], viewCount: 1876, likeCount: 203, auditStatus: 'approved', createdAt: daysAgo(28) },
    { id: 'g7', userId: 'u7', title: '咖啡馆办公实测：插座与网速大比拼', content: '带着电脑测了 5 家咖啡馆，山丘咖啡综合得分最高：插座密度 ★★★★☆、网速 ★★★★★、巴斯克蛋糕加分。', coverEmoji: '☕', hue: 45, tags: ['一人食', 'WiFi'], restaurantIds: ['r8'], viewCount: 932, likeCount: 66, auditStatus: 'approved', createdAt: daysAgo(10) },
    { id: 'g8', userId: 'u10', title: '老城区夜宵一条龙', content: '晚上十点后的老城区才是天堂：老城烧烤铺的羊肉串、深夜食堂的烤鳗鱼串，最后用一碗阿婆小吃的拌面收尾。', coverEmoji: '🍢', hue: 35, tags: ['夜宵'], restaurantIds: ['r6', 'r12', 'r10'], viewCount: 1211, likeCount: 88, auditStatus: 'approved', createdAt: daysAgo(50) },
    { id: 'g9', userId: 'u4', title: '约会餐厅怎么选不踩雷', content: '环境、口味、价格三角平衡实测。预算 200 选鮨一，预算 100 选深夜食堂，预算 50 选甜野。', coverEmoji: '💑', hue: 340, tags: ['约会'], restaurantIds: ['r4', 'r12', 'r7'], viewCount: 1688, likeCount: 145, auditStatus: 'approved', createdAt: daysAgo(18) },
    { id: 'g10', userId: 'u10', title: '早餐中国·杭州篇', content: '六点的阿婆小吃，一笼小笼包一碗咸豆浆，是这座城市最早的烟火气。', coverEmoji: '🥟', hue: 90, tags: ['早餐'], restaurantIds: ['r10'], viewCount: 856, likeCount: 71, auditStatus: 'approved', createdAt: daysAgo(66) },
    { id: 'g11', userId: 'u1', title: '待审核：湘菜馆探店实录', content: '湘江人家的剁椒鱼头确实不错，详细测评待补充……', coverEmoji: '🥘', hue: 5, tags: ['辣'], restaurantIds: ['r3'], viewCount: 0, likeCount: 0, auditStatus: 'pending', createdAt: daysAgo(0.3) }
  ];

  /* ---------- 优惠活动（§5.4 四种类型全覆盖） ---------- */
  var PROMOTIONS = [
    { id: 'p1', restaurantId: 'r1', type: 'FULL_REDUCTION', title: '满 100 减 20', threshold: 100, discountValue: 20, stock: 200, claimed: 87, startAt: daysAgo(10), endAt: daysAgo(-20), perUserLimit: 1, status: 'on' },
    { id: 'p2', restaurantId: 'r2', type: 'DISCOUNT', title: '工作日午餐 8 折', threshold: 0, discountValue: 0.8, stock: 500, claimed: 213, startAt: daysAgo(15), endAt: daysAgo(-30), perUserLimit: 2, status: 'on' },
    { id: 'p3', restaurantId: 'r4', type: 'VOUCHER', title: '50 元代金券（满 200 可用）', threshold: 200, discountValue: 50, stock: 100, claimed: 46, startAt: daysAgo(5), endAt: daysAgo(-15), perUserLimit: 1, status: 'on' },
    { id: 'p4', restaurantId: 'r7', type: 'GIFT', title: '到店打卡送杨枝甘露', threshold: 0, discountValue: '杨枝甘露一份', stock: 80, claimed: 31, startAt: daysAgo(7), endAt: daysAgo(-14), perUserLimit: 1, status: 'on' },
    { id: 'p5', restaurantId: 'r5', type: 'FULL_REDUCTION', title: '满 200 减 40（茶市专享）', threshold: 200, discountValue: 40, stock: 150, claimed: 22, startAt: daysAgo(3), endAt: daysAgo(-25), perUserLimit: 1, status: 'on' },
    { id: 'p6', restaurantId: 'r6', type: 'GIFT', title: '夜宵时段送烤茄子', threshold: 0, discountValue: '烤茄子一份', stock: 60, claimed: 58, startAt: daysAgo(20), endAt: daysAgo(-5), perUserLimit: 1, status: 'on' },
    { id: 'p7', restaurantId: 'r9', type: 'VOUCHER', title: '5 元无门槛券', threshold: 0, discountValue: 5, stock: 300, claimed: 300, startAt: daysAgo(12), endAt: daysAgo(-10), perUserLimit: 2, status: 'on' },
    { id: 'p8', restaurantId: 'r8', type: 'DISCOUNT', title: '美式咖啡第二杯半价', threshold: 0, discountValue: 0.75, stock: 100, claimed: 12, startAt: daysAgo(-3), endAt: daysAgo(-30), perUserLimit: 1, status: 'on' },
    { id: 'p9', restaurantId: 'r3', type: 'FULL_REDUCTION', title: '【已过期】满 80 减 15', threshold: 80, discountValue: 15, stock: 100, claimed: 76, startAt: daysAgo(40), endAt: daysAgo(5), perUserLimit: 1, status: 'on' },
    { id: 'p10', restaurantId: 'r11', type: 'GIFT', title: '【未开始】开业送冰粉', threshold: 0, discountValue: '红糖冰粉一份', stock: 120, claimed: 0, startAt: daysAgo(-2), endAt: daysAgo(-30), perUserLimit: 1, status: 'on' },
    { id: 'p11', restaurantId: 'r12', type: 'VOUCHER', title: '【已下架】30 元代金券', threshold: 100, discountValue: 30, stock: 50, claimed: 10, startAt: daysAgo(9), endAt: daysAgo(-20), perUserLimit: 1, status: 'off' },
    { id: 'p12', restaurantId: 'r2', type: 'FULL_REDUCTION', title: '满 150 减 30（夜宵场）', threshold: 150, discountValue: 30, stock: 180, claimed: 95, startAt: daysAgo(8), endAt: daysAgo(-18), perUserLimit: 1, status: 'on' }
  ];

  /* ---------- 平台公告（由平台管理员统一发布） ---------- */
  var ANNOUNCEMENTS = [
    { id: 'a1', type: 'new_store', title: '新店开张｜江南粤味馆入驻 FoodMap', summary: '地道广府风味来到大学城，开业期间到店打卡可领取限定小食。', content: '江南粤味馆现已正式入驻 FoodMap。主打现点现蒸的广式点心与每日慢煲老火汤，开业首周到店完成打卡，即有机会领取限定小食。', link: '#/restaurants/r14', status: 'published', pinned: true, publishAt: daysAgo(0.5), expireAt: daysAgo(-20), createdAt: daysAgo(1), updatedAt: daysAgo(0.5) },
    { id: 'a2', type: 'new_product', title: '本周上新｜蜀香老火锅推出夏日冰粉', summary: '红糖醪糟冰粉清凉上线，搭配红锅更解辣。', content: '蜀香老火锅夏日新品红糖醪糟冰粉现已上线。手工冰粉搭配红糖、醪糟与花生碎，适合在麻辣红锅之后清爽解辣。', link: '#/restaurants/r2', status: 'published', pinned: false, publishAt: daysAgo(1.5), expireAt: daysAgo(-14), createdAt: daysAgo(2), updatedAt: daysAgo(1.5) },
    { id: 'a3', type: 'service', title: '本周榜单｜人气餐厅与高分菜品已更新', summary: '热门、性价比和新锐榜单同步更新，发现更多附近好店。', content: '本周榜单已更新，打开餐厅列表即可按菜系、商圈、评分和价格筛选，找到适合你的下一站。', link: '#/restaurants', status: 'published', pinned: false, publishAt: daysAgo(3), expireAt: daysAgo(-10), createdAt: daysAgo(4), updatedAt: daysAgo(3) },
    { id: 'a4', type: 'event', title: '城市寻味季｜完成 3 次探店打卡点亮勋章', summary: '发现城市好味道，记录你的真实到店体验。', content: '城市寻味季正式开启。活动期间在不同餐厅完成 3 次真实探店打卡，即可点亮个人主页限定勋章。', link: '#/restaurants', status: 'published', pinned: false, publishAt: daysAgo(5), expireAt: daysAgo(-25), createdAt: daysAgo(6), updatedAt: daysAgo(5) },
    { id: 'a5', type: 'service', title: '服务通知｜点评图片上传功能维护', summary: '维护期间文字点评和评分功能不受影响。', content: '点评图片上传功能计划于本周四 02:00 至 04:00 维护，期间文字点评、评分和收藏功能可正常使用。', link: '', status: 'draft', pinned: false, publishAt: null, expireAt: null, createdAt: daysAgo(0.2), updatedAt: daysAgo(0.2) }
  ];

  /* ---------- 用户行为种子（驱动协同过滤） ---------- */
  // action: view/search_click/like/favorite/claim/checkin/review/rating/dislike
  var BEHAVIORS = []; // { userId, itemType, itemId, action, rating?, at }
  function behave(uid, type, iid, action, days, rating) {
    BEHAVIORS.push({ userId: uid, itemType: type, itemId: iid, action: action, rating: rating || null, at: daysAgo(days) });
  }

  // 依据种子点评生成 review/rating 行为
  REVIEWS.forEach(function (rv) {
    if (rv.auditStatus !== 'approved') return;
    var days = (Date.now() - rv.createdAt) / DAY;
    behave(rv.userId, 'restaurant', rv.restaurantId, 'review', days);
    behave(rv.userId, 'restaurant', rv.restaurantId, 'rating', days, rv.rating);
    if (rv.dishId) {
      behave(rv.userId, 'dish', rv.dishId, 'review', days);
      behave(rv.userId, 'dish', rv.dishId, 'rating', days, rv.rating);
    }
  });

  // 收藏/打卡/浏览/点赞：簇内偏好 + 少量噪声
  var favPlan = {
    u1: ['r1', 'r2', 'r3'],
    u4: ['r4', 'r5'],
    u7: ['r7', 'r8'],
    u10: ['r9', 'r10']
  };
  Object.keys(favPlan).forEach(function (uid) {
    favPlan[uid].forEach(function (rid, idx) {
      behave(uid, 'restaurant', rid, 'favorite', 3 + idx * 2);
      behave(uid, 'restaurant', rid, 'checkin', 2 + idx * 3);
    });
  });
  // 浏览行为（弱信号，铺相似度）
  var viewPlan = {
    u1: ['r11', 'r6', 'r1', 'r2'],
    u4: ['r12', 'r5'],
    u7: ['r8'],
    u10: ['r10']
  };
  Object.keys(viewPlan).forEach(function (uid) {
    viewPlan[uid].forEach(function (rid, idx) {
      behave(uid, 'restaurant', rid, 'view', 1 + idx);
    });
  });
  // 菜品收藏（驱动菜品 ItemCF）
  var dishFav = {
    u1: ['d1', 'd4'],
    u4: ['d9', 'd12'],
    u7: ['d17', 'd18'],
    u10: ['d21', 'd23']
  };
  Object.keys(dishFav).forEach(function (uid) {
    dishFav[uid].forEach(function (did, idx) {
      behave(uid, 'dish', did, 'favorite', 2 + idx * 2);
      behave(uid, 'dish', did, 'view', 1 + idx);
    });
  });
  // 优惠领取行为
  behave('u1', 'promotion', 'p1', 'claim', 6);
  behave('u1', 'promotion', 'p12', 'claim', 5);
  behave('u4', 'promotion', 'p3', 'claim', 4);
  behave('u7', 'promotion', 'p4', 'claim', 3);
  behave('u10', 'promotion', 'p7', 'claim', 10);

  /* ---------- 初始用户状态（interaction 表对应：当前有效状态） ---------- */
  var USER_STATE = {}; // userId -> { favorites:{restaurant:[],dish:[],guide:[]}, likes:{review:[],guide:[]}, dislikes:[], checkins:[], claims:{promotionId:count}, usedClaims:[] }
  function blankUserState() {
    return { favorites: { restaurant: [], dish: [], guide: [] }, likes: { review: [], guide: [] }, dislikes: [], checkins: [], claims: {}, usedClaims: [], history: [] };
  }
  USERS.forEach(function (u) { USER_STATE[u.id] = blankUserState(); });
  Object.keys(favPlan).forEach(function (uid) {
    USER_STATE[uid].favorites.restaurant = favPlan[uid].slice();
    USER_STATE[uid].checkins = favPlan[uid].slice(0, 2);
  });
  Object.keys(dishFav).forEach(function (uid) {
    USER_STATE[uid].favorites.dish = dishFav[uid].slice();
  });
  USER_STATE.u1.favorites.guide = ['g4', 'g6'];
  USER_STATE.u7.favorites.guide = ['g1'];
  USER_STATE.u1.likes.guide = ['g6'];
  USER_STATE.u4.likes.guide = ['g2'];
  USER_STATE.u10.likes.review = ['rv1'];
  USER_STATE.u1.claims = { p1: 1, p12: 1 };
  USER_STATE.u4.claims = { p3: 1 };
  USER_STATE.u7.claims = { p4: 1 };
  USER_STATE.u10.claims = { p7: 1 };

  /* ---------- 商家入驻申请（FR-B07） ---------- */
  var MERCHANT_APPS = [
    { id: 'ma1', userId: 'u7', name: '鲜味坊餐饮', phone: '13800001111', category: 'yuecai', license: '91330100MA27XX2A1B', status: 'pending', createdAt: daysAgo(1) }
  ];

  /* ---------- 审核记录 ---------- */
  var AUDIT_LOGS = [];

  // 导出到全局
  window.DB = {
    CITY: CITY, CITIES: CITIES, DISTRICTS: DISTRICTS, CATEGORIES: CATEGORIES, TAGS: TAGS,
    USERS: USERS, MERCHANTS: MERCHANTS, RESTAURANTS: RESTAURANTS, DISHES: DISHES,
    REVIEWS: REVIEWS, GUIDES: GUIDES, PROMOTIONS: PROMOTIONS, ANNOUNCEMENTS: ANNOUNCEMENTS,
    BEHAVIORS: BEHAVIORS, USER_STATE: USER_STATE,
    MERCHANT_APPS: MERCHANT_APPS, AUDIT_LOGS: AUDIT_LOGS,
    CLUSTERS: CLUSTERS,
    _seq: { review: reviewSeq, dish: DISHES.length, restaurant: RESTAURANTS.length, guide: GUIDES.length, promotion: PROMOTIONS.length, announcement: ANNOUNCEMENTS.length, user: 10, merchantApp: 1, merchant: 2 }
  };
})();
