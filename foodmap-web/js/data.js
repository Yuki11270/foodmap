/* ============================================================
 * FoodMap Mock 数据层（对应 Spec §9 数据模型）
 * 全部数据保存在内存中，页面刷新后重置为初始状态。
 * 规模对齐 Spec v1.0 §12：100 用户 / 50 餐厅 / 200+ 菜品 / 1000+ 行为。
 * r15-r50 餐厅与菜品由 build 脚本从 assets/food/catalog.json 注入
 * （见 /*__CATALOG_RESTAURANTS__* / 两个标记），与后端迁移保持一致。
 * 生成逻辑使用固定种子的确定性随机数，保证每次加载/导出结果一致。
 * ============================================================ */
(function () {
  'use strict';

  var DAY = 24 * 3600 * 1000;
  function daysAgo(n) { return Date.now() - n * DAY; }

  /* ---------- 确定性随机（mulberry32，种子固定） ---------- */
  var rngState = 20260816;
  function rnd() {
    rngState |= 0; rngState = (rngState + 0x6D2B79F5) | 0;
    var t = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function pick(arr) { return arr[Math.floor(rnd() * arr.length)]; }
  function ri(min, max) { return min + Math.floor(rnd() * (max - min + 1)); }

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

  /* ---------- 口味簇（4 簇 × 25 人 = 100 普通用户） ---------- */
  var CLUSTERS = [
    { name: '重辣党', cuisines: ['chuancai', 'huoguo', 'xiangcai'], tastes: ['辣'], price: [60, 120] },
    { name: '清淡粤鲜', cuisines: ['yuecai', 'riliao'], tastes: ['清淡', '鲜'], price: [90, 200] },
    { name: '甜品咖啡', cuisines: ['tianpin', 'kafei'], tastes: ['甜'], price: [30, 80] },
    { name: '低价快餐', cuisines: ['kuaican', 'xiaochi'], tastes: ['咸香'], price: [15, 45] }
  ];

  /* ---------- 用户（管理员 + 4 商家 + 100 普通用户 + 1 冷启动演示号） ---------- */
  // role: user / merchant / admin；status: active / disabled
  var USERS = [
    { id: 'admin', username: 'admin', password: '123456', nickname: '平台管理员', avatar: '🛡️', role: 'admin', status: 'active' },
    { id: 'm1', username: 'merchant1', password: '123456', nickname: '巷里川味馆老板', avatar: '👨‍🍳', role: 'merchant', status: 'active', merchantId: 'mk1' },
    { id: 'm2', username: 'merchant2', password: '123456', nickname: '鮨一日料老板', avatar: '👩‍🍳', role: 'merchant', status: 'active', merchantId: 'mk2' },
    { id: 'm3', username: 'merchant3', password: '123456', nickname: '老城烟火主理人', avatar: '🧑‍🍳', role: 'merchant', status: 'active', merchantId: 'mk3' },
    { id: 'm4', username: 'merchant4', password: '123456', nickname: '甜野品牌主理人', avatar: '👩‍🍳', role: 'merchant', status: 'active', merchantId: 'mk4' }
  ];

  // 每个口味簇 25 人：4 个可登录演示号（u1/u4/u7/u10）+ 96 个生成用户（food1..food96）
  var NICK_PREFIX = {
    '重辣党': ['爆辣', '无辣不欢', '花椒', '辣味', '剁椒', '麻辣'],
    '清淡粤鲜': ['清蒸', '鲜掉眉', '白灼', '粤味', '清鲜', '慢火'],
    '甜品咖啡': ['甜度', '半糖', '芝士', '奶茶', '拿铁', '戚风'],
    '低价快餐': ['干饭', '碳水', '实惠', '饱腹', '食堂', '能量']
  };
  var NICK_NAMES = ['小雯', '阿岚', '喵喵', '小赵', '老王', '阿杰', '桃子', '大米', '饭饭', '豆豆', '月月', '大树',
    '小鱼', '阿凯', '花花', '球球', '阿福', '小鹿', '麻酱', '七七', '阿蛮', '锅巴', '小满', '糯糯'];
  var CLUSTER_AVATARS = {
    '重辣党': ['🌶️', '🔥', '🐯', '😤'],
    '清淡粤鲜': ['🐟', '🥬', '🦐', '😌'],
    '甜品咖啡': ['🍰', '🧋', '☕', '🦊'],
    '低价快餐': ['🍱', '🍚', '🍔', '😄']
  };
  function range(a, b) { var out = []; for (var i = a; i <= b; i++) out.push('u' + i); return out; }
  var USER_PLAN = [
    { cluster: '重辣党', ids: ['u1', 'u2', 'u3'].concat(range(11, 32)) },
    { cluster: '清淡粤鲜', ids: ['u4', 'u5', 'u6'].concat(range(33, 54)) },
    { cluster: '甜品咖啡', ids: ['u7', 'u8', 'u9'].concat(range(55, 76)) },
    { cluster: '低价快餐', ids: ['u10'].concat(range(77, 100)) }
  ];
  // 可登录演示账号（保持与后端 migrateDemoUsernames 一致）
  var DEMO_LOGINS = { u1: 'user1', u4: 'user2', u7: 'user3', u10: 'user4' };
  var foodSeq = 0;
  USER_PLAN.forEach(function (plan) {
    var cluster = CLUSTERS.find(function (c) { return c.name === plan.cluster; });
    plan.ids.forEach(function (uid, i) {
      var isDemo = !!DEMO_LOGINS[uid];
      var jitter = ri(-10, 10);
      var avoids = [];
      if (i % 12 === 5) avoids = ['花生过敏'];
      else if (i % 17 === 9) avoids = ['海鲜过敏'];
      USERS.push({
        id: uid,
        username: isDemo ? DEMO_LOGINS[uid] : 'food' + (++foodSeq),
        password: '123456',
        nickname: isDemo
          ? ({ u1: '辣味小雯', u4: '清蒸阿岚', u7: '甜品喵喵', u10: '干饭小赵' })[uid]
          : NICK_PREFIX[plan.cluster][i % 6] + NICK_NAMES[(i * 7 + 3) % 24],
        avatar: isDemo ? ({ u1: '😀', u4: '🥳', u7: '🦊', u10: '🐯' })[uid] : CLUSTER_AVATARS[plan.cluster][i % 4],
        role: 'user', status: 'active',
        cluster: plan.cluster,
        profile: {
          cityId: 1, districts: [DISTRICTS[i % 5].id],
          priceMin: Math.max(10, cluster.price[0] + jitter),
          priceMax: cluster.price[1] + jitter,
          cuisines: cluster.cuisines.slice(), tastes: cluster.tastes.slice(), avoids: avoids
        }
      });
    });
  });
  // 冷启动演示账号：无任何行为与口味设置（首页应走 cold_start 策略）
  USERS.push({
    id: 'u101', username: 'newfood', password: '123456', nickname: '新来的干饭人', avatar: '🙋',
    role: 'user', status: 'active',
    profile: { cityId: 1, districts: [], priceMin: 0, priceMax: 500, cuisines: [], tastes: [], avoids: [] }
  });

  /* ---------- 商家主体 ---------- */
  var MERCHANTS = [
    { id: 'mk1', userId: 'm1', name: '巷里餐饮管理', auditStatus: 'approved' },
    { id: 'mk2', userId: 'm2', name: '鮨一餐饮', auditStatus: 'approved' },
    { id: 'mk3', userId: 'm3', name: '老城烟火餐饮', auditStatus: 'approved' },
    { id: 'mk4', userId: 'm4', name: '甜野品牌', auditStatus: 'approved' }
  ];

  /* ---------- 餐厅（r1-r14 种子 + r15-r50 由 catalog 注入） ---------- */
  // status: open / closed / pending（待审核）
  var SEED_RESTAURANTS = [
    { id: 'r1', merchantId: 'mk1', name: '巷里川味馆', category: 'chuancai', district: 'wenhui', address: '文汇路 112 号', lng: 119.9162, lat: 30.2971, avgPrice: 86, phone: '0571-88001122', hours: '10:30-21:30', tags: ['辣', '聚餐', '可停车'], hue: 12, status: 'open', createdAt: daysAgo(210), featured: true },
    { id: 'r2', merchantId: 'mk1', name: '蜀香老火锅', category: 'huoguo', district: 'daxue', address: '学府街 88 号', lng: 119.9461, lat: 30.313, avgPrice: 118, phone: '0571-88003344', hours: '11:00-23:00', tags: ['辣', '夜宵', '聚餐', '有包厢'], hue: 25, status: 'open', createdAt: daysAgo(320), featured: true },
    { id: 'r3', merchantId: 'mk1', name: '湘江人家', category: 'xiangcai', district: 'laocheng', address: '解放路 45 号', lng: 120.156, lat: 30.275, avgPrice: 72, phone: '0571-88005566', hours: '10:00-21:00', tags: ['辣', '午餐', '晚餐'], hue: 5, status: 'open', createdAt: daysAgo(160) },
    { id: 'r4', merchantId: 'mk2', name: '鮨一·寿司割烹', category: 'riliao', district: 'binjiang', address: '江陵路 601 号', lng: 120.213, lat: 30.209, avgPrice: 168, phone: '0571-88007788', hours: '11:30-14:00,17:30-21:30', tags: ['鲜', '清淡', '约会'], hue: 210, status: 'open', createdAt: daysAgo(400), featured: true },
    { id: 'r5', merchantId: 'mk2', name: '潮记粤菜酒楼', category: 'yuecai', district: 'binjiang', address: '江南大道 230 号', lng: 120.21, lat: 30.207, avgPrice: 135, phone: '0571-88009900', hours: '09:00-21:00', tags: ['清淡', '鲜', '聚餐', '有包厢', '宝宝椅'], hue: 160, status: 'open', createdAt: daysAgo(500), featured: true },
    { id: 'r6', merchantId: 'mk3', name: '老城烧烤铺', category: 'shaokao', district: 'laocheng', address: '河坊街 19 号', lng: 120.157, lat: 30.273, avgPrice: 65, phone: '0571-88112233', hours: '17:00-02:00', tags: ['夜宵', '聚餐', '露天位'], hue: 35, status: 'open', createdAt: daysAgo(280) },
    { id: 'r7', merchantId: 'mk4', name: '甜野甜品研究所', category: 'tianpin', district: 'wenhui', address: '文汇路 300 号', lng: 119.917, lat: 30.295, avgPrice: 42, phone: '0571-88114455', hours: '10:00-22:00', tags: ['甜', '约会', 'WiFi'], hue: 300, status: 'open', createdAt: daysAgo(120), featured: true },
    { id: 'r8', merchantId: 'mk4', name: '山丘咖啡', category: 'kafei', district: 'gaoxin', address: '网商路 599 号', lng: 120.129, lat: 30.187, avgPrice: 36, phone: '0571-88116677', hours: '08:00-20:00', tags: ['甜', '一人食', 'WiFi', '早餐'], hue: 45, status: 'open', createdAt: daysAgo(90) },
    { id: 'r9', merchantId: null, name: '快客便当', category: 'kuaican', district: 'gaoxin', address: '物联网街 27 号', lng: 120.127, lat: 30.185, avgPrice: 22, phone: '0571-88118899', hours: '09:30-20:30', tags: ['午餐', '一人食'], hue: 55, status: 'open', createdAt: daysAgo(600) },
    { id: 'r10', merchantId: null, name: '阿婆小吃', category: 'xiaochi', district: 'laocheng', address: '中山中路 8 号', lng: 120.154, lat: 30.276, avgPrice: 18, phone: '0571-88110011', hours: '06:00-19:00', tags: ['早餐', '一人食'], hue: 90, status: 'open', createdAt: daysAgo(700) },
    { id: 'r11', merchantId: 'mk3', name: '麻辣英雄香锅', category: 'chuancai', district: 'daxue', address: '学林街 16 号', lng: 119.947, lat: 30.311, avgPrice: 58, phone: '0571-88112200', hours: '10:30-22:00', tags: ['辣', '聚餐'], hue: 0, status: 'open', createdAt: daysAgo(45) },
    { id: 'r12', merchantId: null, name: '深夜食堂·居酒屋', category: 'riliao', district: 'laocheng', address: '惠民路 33 号', lng: 120.153, lat: 30.272, avgPrice: 98, phone: '0571-88113300', hours: '18:00-01:00', tags: ['夜宵', '一人食', '约会'], hue: 230, status: 'open', createdAt: daysAgo(260) },
    { id: 'r13', merchantId: null, name: '已停业的面馆', category: 'xiaochi', district: 'wenhui', address: '文汇路 1 号', lng: 119.9155, lat: 30.2965, avgPrice: 20, phone: '0571-00000000', hours: '已停业', tags: ['早餐'], hue: 200, status: 'closed', createdAt: daysAgo(800) },
    { id: 'r14', merchantId: null, name: '江南粤味馆', category: 'yuecai', district: 'gaoxin', address: '滨盛路 9 号', lng: 120.13, lat: 30.188, avgPrice: 110, phone: '0571-00001111', hours: '10:00-21:00', tags: ['清淡'], hue: 180, status: 'pending', createdAt: daysAgo(2) }
  ];
  var CATALOG_RESTAURANTS = [
    {"id":"r15","merchantId":null,"name":"锦城小馆","category":"chuancai","district":"binjiang","address":"滨和路 128 号","lng":120.209,"lat":30.211,"avgPrice":79,"phone":"0571-88210115","hours":"10:30-21:30","tags":["辣","午餐","聚餐"],"hue":8,"status":"open",createdAt: daysAgo(30),"featured":true,"baseRating":4.7},
    {"id":"r16","merchantId":null,"name":"椒香里","category":"chuancai","district":"gaoxin","address":"滨康路 66 号","lng":120.126,"lat":30.184,"avgPrice":68,"phone":"0571-88210116","hours":"11:00-22:00","tags":["辣","一人食","晚餐"],"hue":14,"status":"open",createdAt: daysAgo(45),"featured":false,"baseRating":4.6},
    {"id":"r17","merchantId":null,"name":"山城九宫格","category":"huoguo","district":"laocheng","address":"庆春路 178 号","lng":120.159,"lat":30.271,"avgPrice":126,"phone":"0571-88210117","hours":"11:00-02:00","tags":["辣","夜宵","聚餐","有包厢"],"hue":22,"status":"open",createdAt: daysAgo(60),"featured":true,"baseRating":4.8},
    {"id":"r18","merchantId":null,"name":"牛气潮汕锅","category":"huoguo","district":"binjiang","address":"阡陌路 299 号","lng":120.217,"lat":30.205,"avgPrice":138,"phone":"0571-88210118","hours":"10:30-23:30","tags":["鲜","清淡","聚餐","宝宝椅"],"hue":32,"status":"open",createdAt: daysAgo(75),"featured":false,"baseRating":4.7},
    {"id":"r19","merchantId":null,"name":"湘味里","category":"xiangcai","district":"daxue","address":"学源街 155 号","lng":119.949,"lat":30.309,"avgPrice":66,"phone":"0571-88210119","hours":"10:30-21:30","tags":["辣","午餐","聚餐"],"hue":3,"status":"open",createdAt: daysAgo(90),"featured":true,"baseRating":4.7},
    {"id":"r20","merchantId":null,"name":"炊烟小炒","category":"xiangcai","district":"wenhui","address":"文泽路 77 号","lng":119.912,"lat":30.299,"avgPrice":58,"phone":"0571-88210120","hours":"10:00-22:00","tags":["辣","一人食","晚餐"],"hue":10,"status":"open",createdAt: daysAgo(105),"featured":false,"baseRating":4.5},
    {"id":"r21","merchantId":null,"name":"粤品轩","category":"yuecai","district":"gaoxin","address":"江晖路 188 号","lng":120.132,"lat":30.182,"avgPrice":148,"phone":"0571-88210121","hours":"09:00-21:30","tags":["清淡","鲜","聚餐","有包厢"],"hue":152,"status":"open",createdAt: daysAgo(120),"featured":true,"baseRating":4.8},
    {"id":"r22","merchantId":null,"name":"西关茶楼","category":"yuecai","district":"laocheng","address":"延安路 91 号","lng":120.151,"lat":30.278,"avgPrice":96,"phone":"0571-88210122","hours":"07:00-21:00","tags":["早餐","清淡","聚餐","宝宝椅"],"hue":168,"status":"open",createdAt: daysAgo(135),"featured":false,"baseRating":4.6},
    {"id":"r23","merchantId":null,"name":"青木食堂","category":"riliao","district":"wenhui","address":"文海南路 208 号","lng":119.919,"lat":30.292,"avgPrice":112,"phone":"0571-88210123","hours":"11:30-22:30","tags":["鲜","一人食","约会"],"hue":205,"status":"open",createdAt: daysAgo(150),"featured":true,"baseRating":4.8},
    {"id":"r24","merchantId":null,"name":"海街寿司","category":"riliao","district":"gaoxin","address":"聚才路 51 号","lng":120.124,"lat":30.189,"avgPrice":89,"phone":"0571-88210124","hours":"11:00-21:30","tags":["鲜","清淡","一人食"],"hue":218,"status":"open",createdAt: daysAgo(165),"featured":false,"baseRating":4.6},
    {"id":"r25","merchantId":null,"name":"炭火江湖","category":"shaokao","district":"daxue","address":"学正街 39 号","lng":119.942,"lat":30.315,"avgPrice":72,"phone":"0571-88210125","hours":"17:00-03:00","tags":["夜宵","辣","聚餐","露天位"],"hue":28,"status":"open",createdAt: daysAgo(180),"featured":true,"baseRating":4.7},
    {"id":"r26","merchantId":null,"name":"西北串局","category":"shaokao","district":"binjiang","address":"江汉路 120 号","lng":120.207,"lat":30.204,"avgPrice":83,"phone":"0571-88210126","hours":"16:30-01:30","tags":["夜宵","聚餐","有包厢"],"hue":40,"status":"open",createdAt: daysAgo(195),"featured":false,"baseRating":4.6},
    {"id":"r27","merchantId":null,"name":"云朵甜室","category":"tianpin","district":"gaoxin","address":"长河路 88 号","lng":120.135,"lat":30.19,"avgPrice":48,"phone":"0571-88210127","hours":"10:00-22:00","tags":["甜","约会","WiFi"],"hue":295,"status":"open",createdAt: daysAgo(210),"featured":true,"baseRating":4.8},
    {"id":"r28","merchantId":null,"name":"糖水铺子","category":"tianpin","district":"laocheng","address":"中山南路 132 号","lng":120.158,"lat":30.269,"avgPrice":28,"phone":"0571-88210128","hours":"12:00-23:30","tags":["甜","夜宵","一人食"],"hue":315,"status":"open",createdAt: daysAgo(225),"featured":false,"baseRating":4.6},
    {"id":"r29","merchantId":null,"name":"拾光咖啡","category":"kafei","district":"daxue","address":"学林街 103 号","lng":119.951,"lat":30.314,"avgPrice":39,"phone":"0571-88210129","hours":"08:00-22:00","tags":["WiFi","一人食","早餐"],"hue":38,"status":"open",createdAt: daysAgo(240),"featured":true,"baseRating":4.7},
    {"id":"r30","merchantId":null,"name":"岸边咖啡","category":"kafei","district":"binjiang","address":"闻涛路 350 号","lng":120.219,"lat":30.213,"avgPrice":46,"phone":"0571-88210130","hours":"09:00-23:00","tags":["WiFi","约会","露天位"],"hue":50,"status":"open",createdAt: daysAgo(255),"featured":false,"baseRating":4.6},
    {"id":"r31","merchantId":null,"name":"米饭研究社","category":"kuaican","district":"wenhui","address":"二号大街 118 号","lng":119.921,"lat":30.301,"avgPrice":29,"phone":"0571-88210131","hours":"09:30-21:00","tags":["午餐","一人食","WiFi"],"hue":56,"status":"open",createdAt: daysAgo(270),"featured":true,"baseRating":4.6},
    {"id":"r32","merchantId":null,"name":"暖食便当","category":"kuaican","district":"gaoxin","address":"网商路 210 号","lng":120.131,"lat":30.183,"avgPrice":25,"phone":"0571-88210132","hours":"10:00-20:30","tags":["午餐","一人食","清淡"],"hue":65,"status":"open",createdAt: daysAgo(285),"featured":false,"baseRating":4.5},
    {"id":"r33","merchantId":null,"name":"巷口点心","category":"xiaochi","district":"laocheng","address":"清河坊 56 号","lng":120.152,"lat":30.268,"avgPrice":24,"phone":"0571-88210133","hours":"06:30-20:00","tags":["早餐","一人食","鲜"],"hue":82,"status":"open",createdAt: daysAgo(300),"featured":true,"baseRating":4.7},
    {"id":"r34","merchantId":null,"name":"江南面档","category":"xiaochi","district":"binjiang","address":"滨盛路 1467 号","lng":120.215,"lat":30.202,"avgPrice":26,"phone":"0571-88210134","hours":"06:00-21:30","tags":["早餐","午餐","一人食"],"hue":96,"status":"open",createdAt: daysAgo(315),"featured":false,"baseRating":4.6},
    {"id":"r35","merchantId":null,"name":"渝州辣府","category":"chuancai","district":"daxue","address":"学源街 118 号","lng":119.9481,"lat":30.3141,"avgPrice":92,"phone":"0571-88220001","hours":"10:30-22:00","tags":["辣","聚餐","可停车"],"hue":10,"status":"open",createdAt: daysAgo(330),"featured":false,"baseRating":4.7},
    {"id":"r36","merchantId":null,"name":"围炉老灶火锅","category":"huoguo","district":"wenhui","address":"文汇路 456 号","lng":119.9172,"lat":30.2945,"avgPrice":108,"phone":"0571-88220002","hours":"11:00-23:00","tags":["辣","聚餐","有包厢"],"hue":18,"status":"open",createdAt: daysAgo(345),"featured":true,"baseRating":4.8},
    {"id":"r37","merchantId":null,"name":"花椒与牛火锅","category":"huoguo","district":"daxue","address":"学林街 201 号","lng":119.9429,"lat":30.3138,"avgPrice":98,"phone":"0571-88220003","hours":"11:00-24:00","tags":["辣","夜宵","聚餐"],"hue":28,"status":"open",createdAt: daysAgo(360),"featured":false,"baseRating":4.7},
    {"id":"r38","merchantId":null,"name":"韶山冲湘菜馆","category":"xiangcai","district":"daxue","address":"学府街 12 号","lng":119.9462,"lat":30.3098,"avgPrice":62,"phone":"0571-88220004","hours":"10:30-21:30","tags":["辣","午餐","晚餐"],"hue":4,"status":"open",createdAt: daysAgo(375),"featured":false,"baseRating":4.6},
    {"id":"r39","merchantId":null,"name":"剁椒渔村","category":"xiangcai","district":"binjiang","address":"滨和路 55 号","lng":120.2139,"lat":30.2106,"avgPrice":75,"phone":"0571-88220005","hours":"10:30-21:30","tags":["辣","鲜","聚餐"],"hue":6,"status":"open",createdAt: daysAgo(390),"featured":false,"baseRating":4.7},
    {"id":"r40","merchantId":null,"name":"广府轩","category":"yuecai","district":"daxue","address":"学源街 8 号","lng":119.9432,"lat":30.3108,"avgPrice":128,"phone":"0571-88220006","hours":"09:30-21:30","tags":["清淡","鲜","聚餐","有包厢"],"hue":155,"status":"open",createdAt: daysAgo(405),"featured":true,"baseRating":4.8},
    {"id":"r41","merchantId":null,"name":"鸟满天烧鸟屋","category":"riliao","district":"binjiang","address":"江晖路 77 号","lng":120.2095,"lat":30.2094,"avgPrice":105,"phone":"0571-88220007","hours":"17:30-01:00","tags":["鲜","夜宵","约会"],"hue":225,"status":"open",createdAt: daysAgo(420),"featured":true,"baseRating":4.7},
    {"id":"r42","merchantId":null,"name":"烟火烤场","category":"shaokao","district":"wenhui","address":"文汇路 208 号","lng":119.9136,"lat":30.2979,"avgPrice":68,"phone":"0571-88220008","hours":"17:00-02:00","tags":["夜宵","辣","露天位"],"hue":33,"status":"open",createdAt: daysAgo(435),"featured":false,"baseRating":4.6},
    {"id":"r43","merchantId":null,"name":"老串门烧烤","category":"shaokao","district":"daxue","address":"学林街 99 号","lng":119.9475,"lat":30.3147,"avgPrice":58,"phone":"0571-88220009","hours":"17:30-01:30","tags":["夜宵","聚餐","可停车"],"hue":38,"status":"open",createdAt: daysAgo(450),"featured":false,"baseRating":4.5},
    {"id":"r44","merchantId":null,"name":"半糖研究所","category":"tianpin","district":"wenhui","address":"文汇路 331 号","lng":119.9166,"lat":30.2936,"avgPrice":44,"phone":"0571-88220010","hours":"10:00-22:30","tags":["甜","约会","WiFi"],"hue":305,"status":"open",createdAt: daysAgo(465),"featured":true,"baseRating":4.8},
    {"id":"r45","merchantId":null,"name":"芝士与莓","category":"tianpin","district":"gaoxin","address":"滨盛路 228 号","lng":120.1307,"lat":30.1843,"avgPrice":38,"phone":"0571-88220011","hours":"11:00-21:00","tags":["甜","约会","一人食"],"hue":315,"status":"open",createdAt: daysAgo(480),"featured":false,"baseRating":4.6},
    {"id":"r46","merchantId":null,"name":"慢邮咖啡","category":"kafei","district":"wenhui","address":"文汇路 12 号","lng":119.9124,"lat":30.2939,"avgPrice":35,"phone":"0571-88220012","hours":"08:00-20:30","tags":["WiFi","一人食","早餐"],"hue":48,"status":"open",createdAt: daysAgo(495),"featured":false,"baseRating":4.6},
    {"id":"r47","merchantId":null,"name":"旧城故事咖啡馆","category":"kafei","district":"laocheng","address":"中山中路 168 号","lng":120.1573,"lat":30.2722,"avgPrice":42,"phone":"0571-88220013","hours":"09:00-22:00","tags":["WiFi","约会","露天位"],"hue":42,"status":"open",createdAt: daysAgo(510),"featured":true,"baseRating":4.7},
    {"id":"r48","merchantId":null,"name":"格子简餐","category":"kuaican","district":"binjiang","address":"江南大道 501 号","lng":120.2103,"lat":30.2057,"avgPrice":27,"phone":"0571-88220014","hours":"10:00-20:30","tags":["午餐","一人食","WiFi"],"hue":58,"status":"open",createdAt: daysAgo(525),"featured":false,"baseRating":4.5},
    {"id":"r49","merchantId":null,"name":"学府能量碗","category":"kuaican","district":"gaoxin","address":"网商路 366 号","lng":120.1293,"lat":30.1884,"avgPrice":32,"phone":"0571-88220015","hours":"09:00-20:00","tags":["午餐","一人食","清淡"],"hue":95,"status":"open",createdAt: daysAgo(540),"featured":false,"baseRating":4.6},
    {"id":"r50","merchantId":null,"name":"吴山酥饼铺","category":"xiaochi","district":"laocheng","address":"河坊街 102 号","lng":120.1528,"lat":30.2756,"avgPrice":15,"phone":"0571-88220016","hours":"07:00-19:00","tags":["早餐","一人食","咸香"],"hue":88,"status":"open",createdAt: daysAgo(555),"featured":false,"baseRating":4.7}
  ];
  var RESTAURANTS = SEED_RESTAURANTS.concat(CATALOG_RESTAURANTS);

  // 基准评分（贝叶斯加权评分的先验，对应餐厅过往口碑）；r15-r50 自带 baseRating
  var BASE_RATINGS = { r1: 4.7, r2: 4.8, r3: 4.5, r4: 4.9, r5: 4.7, r6: 4.5, r7: 4.7, r8: 4.6, r9: 4.2, r10: 4.6, r11: 4.4, r12: 4.5, r13: 4.0, r14: null };
  RESTAURANTS.forEach(function (r) { if (BASE_RATINGS[r.id] !== undefined) r.baseRating = BASE_RATINGS[r.id]; });

  /* ---------- 菜品（种子 + 补齐 + catalog 注入，共 201 道） ---------- */
  // status: on / off
  var SEED_DISHES = [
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
    { id: 'd29', restaurantId: 'r7', name: '已下架的蛋糕', price: 99, desc: '测试用下架菜品', tags: ['甜'], rating: 4.0, status: 'off', recommend: 10, hue: 300 },
    // 老店补齐菜单（每家 4 道左右）
    { id: 'd174', restaurantId: 'r1', name: '鱼香肉丝', price: 32, desc: '酸甜咸香，鱼香味正', tags: ['咸香'], rating: 4.6, status: 'on', recommend: 89, hue: 14 },
    { id: 'd175', restaurantId: 'r2', name: '涮鸭肠', price: 26, desc: '七上八下，脆爽弹牙', tags: ['鲜'], rating: 4.6, status: 'on', recommend: 89, hue: 22 },
    { id: 'd176', restaurantId: 'r3', name: '永州血鸭', price: 58, desc: '鸭肉紧实，酱汁拌饭一绝', tags: ['辣', '咸香'], rating: 4.6, status: 'on', recommend: 90, hue: 4 },
    { id: 'd177', restaurantId: 'r3', name: '酸辣鸡杂', price: 38, desc: '泡椒酸香，鸡胗脆嫩', tags: ['酸', '辣'], rating: 4.5, status: 'on', recommend: 88, hue: 12 },
    { id: 'd178', restaurantId: 'r4', name: '玉子烧', price: 18, desc: '出汁蛋香，微甜绵软', tags: ['甜'], rating: 4.5, status: 'on', recommend: 86, hue: 48 },
    { id: 'd179', restaurantId: 'r5', name: '椒盐濑尿虾', price: 88, desc: '壳脆肉满，椒盐够香', tags: ['鲜', '咸香'], rating: 4.7, status: 'on', recommend: 91, hue: 150 },
    { id: 'd180', restaurantId: 'r6', name: '烤鸡心', price: 18, desc: '大火锁汁，弹嫩不柴', tags: ['咸香'], rating: 4.4, status: 'on', recommend: 84, hue: 32 },
    { id: 'd181', restaurantId: 'r6', name: '烤馒头片', price: 6, desc: '刷酱撒料，焦香管饱', tags: ['咸香'], rating: 4.3, status: 'on', recommend: 80, hue: 38 },
    { id: 'd182', restaurantId: 'r7', name: '芒果班戟', price: 30, desc: '现切芒果，奶油轻甜', tags: ['甜'], rating: 4.7, status: 'on', recommend: 91, hue: 45 },
    { id: 'd183', restaurantId: 'r7', name: '椰奶西米露', price: 20, desc: '椰香浓郁，冰凉顺滑', tags: ['甜'], rating: 4.5, status: 'on', recommend: 87, hue: 320 },
    { id: 'd184', restaurantId: 'r8', name: '氮气冷萃', price: 30, desc: '氮气绵密，果酸明亮', tags: ['酸'], rating: 4.6, status: 'on', recommend: 89, hue: 200 },
    { id: 'd185', restaurantId: 'r8', name: '黄油曲奇', price: 12, desc: '现烤酥脆，配咖首选', tags: ['甜'], rating: 4.4, status: 'on', recommend: 83, hue: 40 },
    { id: 'd186', restaurantId: 'r9', name: '咖喱猪排饭', price: 26, desc: '现炸猪排，咖喱浓香', tags: ['咸香'], rating: 4.4, status: 'on', recommend: 85, hue: 42 },
    { id: 'd187', restaurantId: 'r9', name: '三杯鸡饭', price: 25, desc: '米酒酱油九层塔', tags: ['咸香', '甜'], rating: 4.5, status: 'on', recommend: 87, hue: 34 },
    { id: 'd188', restaurantId: 'r10', name: '咸豆浆', price: 5, desc: '虾皮榨油条，老底子味道', tags: ['咸香'], rating: 4.5, status: 'on', recommend: 88, hue: 85 },
    { id: 'd189', restaurantId: 'r10', name: '糯米烧麦', price: 10, desc: '酱油糯米，香菇肉粒', tags: ['咸香', '鲜'], rating: 4.6, status: 'on', recommend: 90, hue: 88 },
    { id: 'd190', restaurantId: 'r11', name: '冒菜套餐', price: 39, desc: '一人食冒菜，荤素自选', tags: ['辣'], rating: 4.5, status: 'on', recommend: 87, hue: 2 },
    { id: 'd191', restaurantId: 'r11', name: '钵钵鸡', price: 32, desc: '红油冷串，芝麻香浓', tags: ['辣', '招牌'], rating: 4.6, status: 'on', recommend: 91, hue: 8 },
    { id: 'd192', restaurantId: 'r11', name: '蛋烘糕', price: 8, desc: '成都街头甜口小吃', tags: ['甜'], rating: 4.5, status: 'on', recommend: 85, hue: 40 },
    { id: 'd193', restaurantId: 'r12', name: '明太子饭团', price: 18, desc: '明太子炙烤，咸香爆浆', tags: ['咸香'], rating: 4.5, status: 'on', recommend: 87, hue: 225 },
    { id: 'd194', restaurantId: 'r12', name: '高汤萝卜', price: 16, desc: '昆布高汤炖透，清甜暖胃', tags: ['清淡'], rating: 4.4, status: 'on', recommend: 82, hue: 60 },
    { id: 'd195', restaurantId: 'r14', name: '蜜汁炖奶', price: 22, desc: '待审核餐厅的招牌甜品', tags: ['甜'], rating: 4.6, status: 'on', recommend: 88, hue: 175 },
    { id: 'd196', restaurantId: 'r14', name: '荔芋扣肉', price: 52, desc: '荔浦芋头配五花肉', tags: ['咸香'], rating: 4.7, status: 'on', recommend: 90, hue: 185 }
  ];
  var CATALOG_DISHES = [
    {"id":"d30","restaurantId":"r15","name":"藤椒鸡","price":46,"desc":"青花椒现泼，鸡肉鲜嫩清香","tags":["辣","招牌"],"rating":4.7,"status":"on","recommend":95,"hue":8},
    {"id":"d31","restaurantId":"r15","name":"蒜泥白肉","price":38,"desc":"薄切五花配秘制红油","tags":["辣","咸香"],"rating":4.5,"status":"on","recommend":89,"hue":8},
    {"id":"d134","restaurantId":"r15","name":"口水鸡","price":36,"desc":"红油料汁，麻上添香","tags":["辣"],"rating":4.6,"status":"on","recommend":90,"hue":8},
    {"id":"d135","restaurantId":"r15","name":"担担面","price":20,"desc":"芝麻酱打底，脆臊提香","tags":["辣"],"rating":4.5,"status":"on","recommend":88,"hue":8},
    {"id":"d32","restaurantId":"r16","name":"酸菜鱼","price":59,"desc":"老坛酸菜配鲜切黑鱼片","tags":["酸","鲜","招牌"],"rating":4.7,"status":"on","recommend":94,"hue":14},
    {"id":"d33","restaurantId":"r16","name":"辣子鸡","price":48,"desc":"外酥里嫩，干香不燥","tags":["辣","咸香"],"rating":4.6,"status":"on","recommend":91,"hue":14},
    {"id":"d136","restaurantId":"r16","name":"樟茶鸭","price":48,"desc":"樟木与茶叶熏制，皮色金黄","tags":["咸香"],"rating":4.6,"status":"on","recommend":89,"hue":14},
    {"id":"d137","restaurantId":"r16","name":"干煸四季豆","price":24,"desc":"煸至虎皮，肉臊咸香","tags":["辣","咸香"],"rating":4.5,"status":"on","recommend":87,"hue":14},
    {"id":"d34","restaurantId":"r17","name":"九宫格红汤锅","price":78,"desc":"醇厚牛油底料，越煮越香","tags":["辣","招牌"],"rating":4.8,"status":"on","recommend":98,"hue":22},
    {"id":"d35","restaurantId":"r17","name":"手切鲜牛肉","price":52,"desc":"每日鲜切，涮八秒即食","tags":["鲜"],"rating":4.7,"status":"on","recommend":94,"hue":22},
    {"id":"d138","restaurantId":"r17","name":"鲜鸭血","price":22,"desc":"嫩滑鸭血，久煮不老","tags":["鲜"],"rating":4.6,"status":"on","recommend":90,"hue":22},
    {"id":"d139","restaurantId":"r17","name":"双椒牛肉","price":46,"desc":"青红双椒，鲜切黄牛肉","tags":["辣"],"rating":4.6,"status":"on","recommend":91,"hue":22},
    {"id":"d36","restaurantId":"r18","name":"吊龙伴","price":58,"desc":"现切黄牛吊龙，肉香浓郁","tags":["鲜","招牌"],"rating":4.8,"status":"on","recommend":97,"hue":32},
    {"id":"d37","restaurantId":"r18","name":"手打牛肉丸","price":42,"desc":"每日手打，弹嫩爆汁","tags":["鲜","咸香"],"rating":4.6,"status":"on","recommend":92,"hue":32},
    {"id":"d140","restaurantId":"r18","name":"潮汕生腌虾","price":52,"desc":"生腌一日，咸鲜入骨","tags":["鲜"],"rating":4.7,"status":"on","recommend":92,"hue":32},
    {"id":"d141","restaurantId":"r18","name":"炸腐皮","price":18,"desc":"金黄酥脆，吸汁满分","tags":["咸香"],"rating":4.5,"status":"on","recommend":86,"hue":32},
    {"id":"d38","restaurantId":"r19","name":"香辣口味虾","price":88,"desc":"十三香入味，鲜辣回甘","tags":["辣","鲜","招牌"],"rating":4.8,"status":"on","recommend":96,"hue":3},
    {"id":"d39","restaurantId":"r19","name":"农家小炒肉","price":42,"desc":"螺丝椒猛火爆炒，锅气足","tags":["辣","咸香"],"rating":4.6,"status":"on","recommend":92,"hue":3},
    {"id":"d142","restaurantId":"r19","name":"金钱蛋","price":32,"desc":"煎蛋切片爆炒，外焦里嫩","tags":["辣"],"rating":4.5,"status":"on","recommend":88,"hue":3},
    {"id":"d143","restaurantId":"r19","name":"剁椒蒸芋头","price":26,"desc":"糯芋头铺底，剁椒提味","tags":["辣","咸香"],"rating":4.4,"status":"on","recommend":85,"hue":3},
    {"id":"d40","restaurantId":"r20","name":"擂辣椒皮蛋","price":28,"desc":"炭烤辣椒手工擂制","tags":["辣","招牌"],"rating":4.6,"status":"on","recommend":91,"hue":10},
    {"id":"d41","restaurantId":"r20","name":"酸豆角肉末","price":32,"desc":"酸爽开胃，下饭必点","tags":["酸","咸香"],"rating":4.4,"status":"on","recommend":87,"hue":10},
    {"id":"d144","restaurantId":"r20","name":"酸豆角炒肉末","price":32,"desc":"酸豆角爽脆，拌饭一绝","tags":["酸","辣"],"rating":4.6,"status":"on","recommend":89,"hue":10},
    {"id":"d145","restaurantId":"r20","name":"皮蛋煨辣椒","price":22,"desc":"虎皮椒煨透，微辣回甘","tags":["辣"],"rating":4.4,"status":"on","recommend":84,"hue":10},
    {"id":"d42","restaurantId":"r21","name":"豉油鸡","price":68,"desc":"皮滑肉嫩，豉香入骨","tags":["鲜","招牌"],"rating":4.8,"status":"on","recommend":96,"hue":152},
    {"id":"d43","restaurantId":"r21","name":"金蒜蒸扇贝","price":58,"desc":"粉丝吸满蒜香海鲜汁","tags":["鲜","清淡"],"rating":4.7,"status":"on","recommend":93,"hue":152},
    {"id":"d146","restaurantId":"r21","name":"蜜汁叉烧皇","price":72,"desc":"梅头肉蜜烤，焦糖边最香","tags":["咸香","甜"],"rating":4.8,"status":"on","recommend":95,"hue":152},
    {"id":"d147","restaurantId":"r21","name":"白切鸡","price":58,"desc":"清远走地鸡，皮爽肉滑","tags":["咸香"],"rating":4.7,"status":"on","recommend":92,"hue":152},
    {"id":"d44","restaurantId":"r22","name":"流沙包","price":24,"desc":"咸蛋黄流心，奶香绵软","tags":["甜","招牌"],"rating":4.7,"status":"on","recommend":94,"hue":168},
    {"id":"d45","restaurantId":"r22","name":"艇仔粥","price":32,"desc":"料足绵滑，胡椒提鲜","tags":["鲜","清淡"],"rating":4.5,"status":"on","recommend":90,"hue":168},
    {"id":"d148","restaurantId":"r22","name":"豉汁凤爪","price":30,"desc":"蒸到脱骨，豉香浓郁","tags":["咸香"],"rating":4.6,"status":"on","recommend":90,"hue":168},
    {"id":"d149","restaurantId":"r22","name":"马蹄糕","price":16,"desc":"马蹄粒粒，清甜弹韧","tags":["甜"],"rating":4.5,"status":"on","recommend":86,"hue":168},
    {"id":"d46","restaurantId":"r23","name":"炙烤三文鱼寿司","price":48,"desc":"轻炙锁脂，入口丰润","tags":["鲜","招牌"],"rating":4.8,"status":"on","recommend":97,"hue":205},
    {"id":"d47","restaurantId":"r23","name":"牛肉寿喜锅","price":88,"desc":"关西甜口汤底配温泉蛋","tags":["甜","鲜"],"rating":4.6,"status":"on","recommend":92,"hue":205},
    {"id":"d150","restaurantId":"r23","name":"厚蛋烧","price":26,"desc":"出汁蛋香，层层卷起","tags":["鲜","甜"],"rating":4.6,"status":"on","recommend":89,"hue":205},
    {"id":"d151","restaurantId":"r23","name":"唐扬炸鸡","price":28,"desc":"日式腌料，外壳酥轻","tags":["咸香"],"rating":4.6,"status":"on","recommend":90,"hue":205},
    {"id":"d48","restaurantId":"r24","name":"海鲜散寿司","price":78,"desc":"当日刺身铺满醋饭","tags":["鲜","招牌"],"rating":4.7,"status":"on","recommend":95,"hue":218},
    {"id":"d49","restaurantId":"r24","name":"味噌烤银鳕鱼","price":68,"desc":"低温腌制，细嫩回甜","tags":["鲜","甜"],"rating":4.6,"status":"on","recommend":91,"hue":218},
    {"id":"d152","restaurantId":"r24","name":"加州卷","price":32,"desc":"蟹柳牛油果，反卷做法","tags":["甜","咸香"],"rating":4.5,"status":"on","recommend":88,"hue":218},
    {"id":"d153","restaurantId":"r24","name":"烤鳗手握","price":48,"desc":"蒲烧酱汁，醋饭温热","tags":["甜","鲜"],"rating":4.7,"status":"on","recommend":92,"hue":218},
    {"id":"d50","restaurantId":"r25","name":"炭烤牛肉串","price":36,"desc":"肥瘦相间，炭香十足","tags":["辣","招牌"],"rating":4.7,"status":"on","recommend":95,"hue":28},
    {"id":"d51","restaurantId":"r25","name":"锡纸花甲","price":32,"desc":"蒜香汤汁浓郁，花甲肥美","tags":["鲜","夜宵"],"rating":4.6,"status":"on","recommend":91,"hue":28},
    {"id":"d154","restaurantId":"r25","name":"烤牛油串","price":25,"desc":"牛油焦香，一口爆汁","tags":["咸香"],"rating":4.7,"status":"on","recommend":92,"hue":28},
    {"id":"d155","restaurantId":"r25","name":"烤土豆片","price":12,"desc":"薄切连刀，干料双面","tags":["咸香"],"rating":4.4,"status":"on","recommend":84,"hue":28},
    {"id":"d52","restaurantId":"r26","name":"红柳羊肉串","price":42,"desc":"大块羊肉现穿现烤","tags":["咸香","招牌"],"rating":4.8,"status":"on","recommend":96,"hue":40},
    {"id":"d53","restaurantId":"r26","name":"烤包子","price":18,"desc":"酥皮包裹鲜香羊肉馅","tags":["咸香"],"rating":4.5,"status":"on","recommend":89,"hue":40},
    {"id":"d156","restaurantId":"r26","name":"红柳枝大串","price":30,"desc":"红柳穿肉，果木香气","tags":["辣","咸香"],"rating":4.7,"status":"on","recommend":93,"hue":40},
    {"id":"d157","restaurantId":"r26","name":"炭烤羊排","price":88,"desc":"整肋现烤，外焦里嫩","tags":["咸香"],"rating":4.8,"status":"on","recommend":95,"hue":40},
    {"id":"d54","restaurantId":"r27","name":"云朵舒芙蕾","price":38,"desc":"现点现烤，轻盈如云","tags":["甜","招牌"],"rating":4.8,"status":"on","recommend":97,"hue":295},
    {"id":"d55","restaurantId":"r27","name":"开心果千层","price":42,"desc":"坚果奶油浓郁不腻","tags":["甜"],"rating":4.7,"status":"on","recommend":94,"hue":295},
    {"id":"d158","restaurantId":"r27","name":"现烤舒芙蕾","price":42,"desc":"现点现烤，会呼吸的甜","tags":["甜","招牌"],"rating":4.8,"status":"on","recommend":96,"hue":295},
    {"id":"d159","restaurantId":"r27","name":"水果芭菲","price":36,"desc":"杯装分层，时令水果","tags":["甜"],"rating":4.6,"status":"on","recommend":90,"hue":295},
    {"id":"d56","restaurantId":"r28","name":"双皮奶","price":18,"desc":"水牛奶慢蒸，奶香醇厚","tags":["甜","招牌"],"rating":4.7,"status":"on","recommend":95,"hue":315},
    {"id":"d57","restaurantId":"r28","name":"陈皮红豆沙","price":16,"desc":"细腻绵沙，陈皮清香","tags":["甜","清淡"],"rating":4.5,"status":"on","recommend":90,"hue":315},
    {"id":"d160","restaurantId":"r28","name":"椰汁西米露","price":14,"desc":"椰香西米，冰凉解腻","tags":["甜"],"rating":4.6,"status":"on","recommend":88,"hue":315},
    {"id":"d161","restaurantId":"r28","name":"黑芝麻糊","price":12,"desc":"石磨芝麻，香滑浓稠","tags":["甜"],"rating":4.5,"status":"on","recommend":87,"hue":315},
    {"id":"d58","restaurantId":"r29","name":"桂花拿铁","price":32,"desc":"杭州桂花香融入双份浓缩","tags":["甜","招牌"],"rating":4.7,"status":"on","recommend":95,"hue":38},
    {"id":"d59","restaurantId":"r29","name":"可颂三明治","price":36,"desc":"现烤可颂夹烟熏火腿","tags":["早餐","咸香"],"rating":4.5,"status":"on","recommend":89,"hue":38},
    {"id":"d162","restaurantId":"r29","name":"澳白","price":24,"desc":"小杯浓郁，奶咖平衡","tags":["甜"],"rating":4.7,"status":"on","recommend":92,"hue":38},
    {"id":"d163","restaurantId":"r29","name":"原味司康","price":16,"desc":"现烤温热，配果酱","tags":["甜"],"rating":4.5,"status":"on","recommend":86,"hue":38},
    {"id":"d60","restaurantId":"r30","name":"海盐焦糖澳白","price":34,"desc":"微咸焦糖衬托坚果香气","tags":["甜","招牌"],"rating":4.7,"status":"on","recommend":94,"hue":50},
    {"id":"d61","restaurantId":"r30","name":"柠檬磅蛋糕","price":30,"desc":"清新酸甜，质地湿润","tags":["酸","甜"],"rating":4.5,"status":"on","recommend":88,"hue":50},
    {"id":"d164","restaurantId":"r30","name":"海盐气泡美式","price":30,"desc":"气泡轻盈，海盐微咸","tags":["酸"],"rating":4.6,"status":"on","recommend":89,"hue":50},
    {"id":"d165","restaurantId":"r30","name":"香草拿铁","price":26,"desc":"马达加斯加香草糖浆","tags":["甜"],"rating":4.5,"status":"on","recommend":87,"hue":50},
    {"id":"d62","restaurantId":"r31","name":"红烧肉焖饭","price":28,"desc":"肥而不腻，酱汁拌饭","tags":["咸香","招牌"],"rating":4.7,"status":"on","recommend":95,"hue":56},
    {"id":"d63","restaurantId":"r31","name":"黑椒鸡排饭","price":26,"desc":"整块鸡腿排现煎出锅","tags":["咸香"],"rating":4.5,"status":"on","recommend":90,"hue":56},
    {"id":"d166","restaurantId":"r31","name":"炸物拼盘","price":22,"desc":"鸡柳薯饼洋葱圈一次满足","tags":["咸香"],"rating":4.5,"status":"on","recommend":88,"hue":56},
    {"id":"d167","restaurantId":"r31","name":"地瓜条","price":10,"desc":"粗切带皮，外脆内糯","tags":["甜"],"rating":4.4,"status":"on","recommend":83,"hue":56},
    {"id":"d64","restaurantId":"r32","name":"照烧鸡腿便当","price":27,"desc":"去骨鸡腿配三色时蔬","tags":["咸香","招牌"],"rating":4.6,"status":"on","recommend":93,"hue":65},
    {"id":"d65","restaurantId":"r32","name":"番茄牛腩饭","price":30,"desc":"慢炖牛腩，酸甜开胃","tags":["酸","鲜"],"rating":4.5,"status":"on","recommend":91,"hue":65},
    {"id":"d168","restaurantId":"r32","name":"照烧鸡腿饭","price":24,"desc":"照烧酱汁，鸡腿煎香","tags":["咸香","甜"],"rating":4.6,"status":"on","recommend":91,"hue":65},
    {"id":"d169","restaurantId":"r32","name":"香菇滑鸡饭","price":23,"desc":"香菇焖鸡，汤汁拌饭","tags":["咸香"],"rating":4.5,"status":"on","recommend":87,"hue":65},
    {"id":"d66","restaurantId":"r33","name":"蟹粉小笼","price":32,"desc":"薄皮兜汤，蟹香鲜甜","tags":["鲜","招牌"],"rating":4.8,"status":"on","recommend":97,"hue":82},
    {"id":"d67","restaurantId":"r33","name":"虾肉馄饨","price":22,"desc":"高汤清鲜，虾仁弹嫩","tags":["鲜","清淡"],"rating":4.6,"status":"on","recommend":92,"hue":82},
    {"id":"d170","restaurantId":"r33","name":"鲜虾烧卖","price":18,"desc":"整虾露尾，皮薄馅足","tags":["鲜"],"rating":4.7,"status":"on","recommend":92,"hue":82},
    {"id":"d171","restaurantId":"r33","name":"桂花糕","price":10,"desc":"桂花糖冻，清甜弹滑","tags":["甜"],"rating":4.5,"status":"on","recommend":86,"hue":82},
    {"id":"d68","restaurantId":"r34","name":"片儿川","price":24,"desc":"雪菜笋片肉片，汤鲜面滑","tags":["鲜","招牌"],"rating":4.7,"status":"on","recommend":95,"hue":96},
    {"id":"d69","restaurantId":"r34","name":"虾爆鳝面","price":38,"desc":"河虾与鳝丝双浇头","tags":["鲜","咸香"],"rating":4.6,"status":"on","recommend":92,"hue":96},
    {"id":"d172","restaurantId":"r34","name":"葱油拌川","price":22,"desc":"葱油现熬，拌川根根分明","tags":["咸香"],"rating":4.6,"status":"on","recommend":88,"hue":96},
    {"id":"d173","restaurantId":"r34","name":"大排面","price":26,"desc":"现炸大排，汤浓面筋道","tags":["咸香","鲜"],"rating":4.7,"status":"on","recommend":91,"hue":96},
    {"id":"d70","restaurantId":"r35","name":"歌乐山辣子鸡","price":52,"desc":"干海椒里寻宝，外酥里嫩","tags":["辣","咸香"],"rating":4.6,"status":"on","recommend":91,"hue":10},
    {"id":"d71","restaurantId":"r35","name":"毛血旺","price":58,"desc":"红油翻滚，鸭血嫩滑入味","tags":["辣","招牌"],"rating":4.7,"status":"on","recommend":93,"hue":10},
    {"id":"d72","restaurantId":"r35","name":"红油抄手","price":22,"desc":"皮薄馅足，红油香而不燥","tags":["辣"],"rating":4.5,"status":"on","recommend":88,"hue":10},
    {"id":"d73","restaurantId":"r35","name":"山城小汤圆","price":16,"desc":"芝麻馅心，甜糯解辣","tags":["甜"],"rating":4.4,"status":"on","recommend":82,"hue":10},
    {"id":"d200","restaurantId":"r35","name":"万州烤鱼","price":88,"desc":"炭火烤制，麻辣鲜香一锅出","tags":["辣","招牌"],"rating":4.8,"status":"on","recommend":96,"hue":10},
    {"id":"d74","restaurantId":"r36","name":"老灶鸳鸯锅","price":72,"desc":"一半骨汤一半牛油，老灶熬制","tags":["辣","招牌"],"rating":4.7,"status":"on","recommend":96,"hue":18},
    {"id":"d75","restaurantId":"r36","name":"现炸酥肉","price":32,"desc":"现切现炸，椒盐酥脆","tags":["咸香"],"rating":4.6,"status":"on","recommend":90,"hue":18},
    {"id":"d76","restaurantId":"r36","name":"手工虾滑","price":46,"desc":"手打大颗虾粒，Q弹鲜甜","tags":["鲜"],"rating":4.7,"status":"on","recommend":93,"hue":18},
    {"id":"d77","restaurantId":"r36","name":"冰醉绿豆沙","price":14,"desc":"沙感十足，冰爽解辣","tags":["甜"],"rating":4.5,"status":"on","recommend":84,"hue":18},
    {"id":"d78","restaurantId":"r37","name":"鲜切吊龙","price":62,"desc":"当日黄牛现切，涮八秒即食","tags":["鲜","招牌"],"rating":4.8,"status":"on","recommend":97,"hue":28},
    {"id":"d79","restaurantId":"r37","name":"麻辣牛肉","price":48,"desc":"厚裹辣椒面，麻辣过瘾","tags":["辣"],"rating":4.7,"status":"on","recommend":94,"hue":28},
    {"id":"d80","restaurantId":"r37","name":"贡菜拼盘","price":26,"desc":"脆嫩贡菜，涮烫十秒","tags":["咸香"],"rating":4.4,"status":"on","recommend":85,"hue":28},
    {"id":"d81","restaurantId":"r37","name":"红糖糍粑","price":18,"desc":"外脆内糯，红糖挂壁","tags":["甜"],"rating":4.6,"status":"on","recommend":88,"hue":28},
    {"id":"d82","restaurantId":"r38","name":"火焙鱼","price":42,"desc":"小火焙干，辣椒豆豉焖香","tags":["辣","咸香"],"rating":4.5,"status":"on","recommend":86,"hue":4},
    {"id":"d83","restaurantId":"r38","name":"腊味合蒸","price":52,"desc":"柴火腊肉配香肠，蒸出油香","tags":["咸香","招牌"],"rating":4.7,"status":"on","recommend":92,"hue":4},
    {"id":"d84","restaurantId":"r38","name":"酸辣土豆丝","price":22,"desc":"刀工细切，酸辣爽脆","tags":["酸","辣"],"rating":4.4,"status":"on","recommend":86,"hue":4},
    {"id":"d85","restaurantId":"r38","name":"猪油拌粉","price":16,"desc":"猪油酱油葱花，简单到位","tags":["咸香"],"rating":4.6,"status":"on","recommend":90,"hue":4},
    {"id":"d86","restaurantId":"r39","name":"剁椒蒸鱼头王","price":78,"desc":"有机雄鱼头，双色剁椒","tags":["辣","鲜","招牌"],"rating":4.8,"status":"on","recommend":96,"hue":6},
    {"id":"d87","restaurantId":"r39","name":"香干炒肉","price":38,"desc":"柴火香干配前腿肉，锅气足","tags":["辣","咸香"],"rating":4.6,"status":"on","recommend":89,"hue":6},
    {"id":"d88","restaurantId":"r39","name":"香煎嫩豆腐","price":26,"desc":"外焦里嫩，豆香浓郁","tags":["清淡"],"rating":4.5,"status":"on","recommend":88,"hue":6},
    {"id":"d89","restaurantId":"r39","name":"紫苏黄瓜","price":18,"desc":"紫苏爆香，清脆开胃","tags":["鲜"],"rating":4.4,"status":"on","recommend":83,"hue":6},
    {"id":"d90","restaurantId":"r40","name":"脆皮乳鸽","price":68,"desc":"红烧乳鸽，皮脆肉嫩多汁","tags":["咸香","招牌"],"rating":4.8,"status":"on","recommend":97,"hue":155},
    {"id":"d91","restaurantId":"r40","name":"豉汁蒸排骨","price":42,"desc":"豆豉香浓，软骨入味","tags":["咸香"],"rating":4.6,"status":"on","recommend":91,"hue":155},
    {"id":"d92","restaurantId":"r40","name":"白灼菜心","price":22,"desc":"翠绿爽脆，蚝油提鲜","tags":["清淡"],"rating":4.5,"status":"on","recommend":87,"hue":155},
    {"id":"d93","restaurantId":"r40","name":"姜撞奶","price":18,"desc":"水牛奶现撞，姜香温润","tags":["甜"],"rating":4.6,"status":"on","recommend":89,"hue":155},
    {"id":"d197","restaurantId":"r40","name":"明炉烧腩","price":66,"desc":"芝麻脆皮，肥瘦相间","tags":["咸香"],"rating":4.7,"status":"on","recommend":93,"hue":155},
    {"id":"d94","restaurantId":"r41","name":"鸡肉葱串","price":12,"desc":"鸡腿肉夹京葱，炭火直烤","tags":["鲜","咸香"],"rating":4.6,"status":"on","recommend":92,"hue":225},
    {"id":"d95","restaurantId":"r41","name":"烤鸡软骨","price":15,"desc":"咔嚓口感，刷酱炙烤","tags":["咸香"],"rating":4.5,"status":"on","recommend":89,"hue":225},
    {"id":"d96","restaurantId":"r41","name":"亲子丼","price":48,"desc":"滑蛋盖饭，鸡腿肉鲜嫩","tags":["鲜","招牌"],"rating":4.7,"status":"on","recommend":94,"hue":225},
    {"id":"d97","restaurantId":"r41","name":"抹茶大福","price":22,"desc":"抹茶红豆，冰软不腻","tags":["甜"],"rating":4.5,"status":"on","recommend":86,"hue":225},
    {"id":"d199","restaurantId":"r41","name":"炭烤饭团","price":20,"desc":"酱油刷面，外脆内糯","tags":["咸香"],"rating":4.5,"status":"on","recommend":87,"hue":225},
    {"id":"d98","restaurantId":"r42","name":"烤五花肉串","price":26,"desc":"肥瘦相间，焦香流油","tags":["咸香","辣"],"rating":4.6,"status":"on","recommend":91,"hue":33},
    {"id":"d99","restaurantId":"r42","name":"烤鸡翅","price":22,"desc":"蜜汁微辣，外焦里嫩","tags":["辣"],"rating":4.5,"status":"on","recommend":88,"hue":33},
    {"id":"d100","restaurantId":"r42","name":"蒜蓉烤生蚝","price":48,"desc":"乳山生蚝，蒜蓉粉丝","tags":["鲜"],"rating":4.7,"status":"on","recommend":93,"hue":33},
    {"id":"d101","restaurantId":"r42","name":"烤韭菜","price":12,"desc":"头茬韭菜，干碟加持","tags":["咸香"],"rating":4.4,"status":"on","recommend":84,"hue":33},
    {"id":"d102","restaurantId":"r43","name":"羊肉小串","price":18,"desc":"内蒙羔羊肉，肥瘦二八","tags":["辣","招牌"],"rating":4.6,"status":"on","recommend":92,"hue":38},
    {"id":"d103","restaurantId":"r43","name":"烤面筋","price":8,"desc":"刷酱撒料，筋道入味","tags":["咸香"],"rating":4.4,"status":"on","recommend":83,"hue":38},
    {"id":"d104","restaurantId":"r43","name":"锡纸金针菇","price":16,"desc":"蒜蓉汤汁，一口爆汁","tags":["咸香"],"rating":4.5,"status":"on","recommend":87,"hue":38},
    {"id":"d105","restaurantId":"r43","name":"酸梅汤","price":10,"desc":"乌梅山楂熬制，解腻","tags":["酸","甜"],"rating":4.5,"status":"on","recommend":85,"hue":38},
    {"id":"d106","restaurantId":"r44","name":"生巧熔岩蛋糕","price":36,"desc":"切开心流，微苦平衡","tags":["甜","招牌"],"rating":4.8,"status":"on","recommend":96,"hue":305},
    {"id":"d107","restaurantId":"r44","name":"芋泥波波奶","price":22,"desc":"荔浦芋泥，现打波波","tags":["甜"],"rating":4.7,"status":"on","recommend":93,"hue":305},
    {"id":"d108","restaurantId":"r44","name":"海盐芝士挞","price":26,"desc":"现烤出炉，芝士拉丝","tags":["甜"],"rating":4.6,"status":"on","recommend":90,"hue":305},
    {"id":"d109","restaurantId":"r44","name":"草莓千层","price":32,"desc":"当季草莓，可丽饼十六层","tags":["甜"],"rating":4.7,"status":"on","recommend":92,"hue":305},
    {"id":"d198","restaurantId":"r44","name":"开心果巴斯克","price":38,"desc":"西西里开心果，流心质地","tags":["甜","招牌"],"rating":4.8,"status":"on","recommend":95,"hue":305},
    {"id":"d110","restaurantId":"r45","name":"芝士蛋糕切块","price":28,"desc":"重乳酪口感，莓果点缀","tags":["甜","招牌"],"rating":4.7,"status":"on","recommend":94,"hue":315},
    {"id":"d111","restaurantId":"r45","name":"莓果酸奶碗","price":30,"desc":"无糖酸奶配时令莓果","tags":["酸","甜"],"rating":4.6,"status":"on","recommend":89,"hue":315},
    {"id":"d112","restaurantId":"r45","name":"提拉米苏杯","price":26,"desc":"经典配方，咖啡酒香","tags":["甜"],"rating":4.6,"status":"on","recommend":90,"hue":315},
    {"id":"d113","restaurantId":"r45","name":"焦糖布丁","price":18,"desc":"脆壳敲开，奶香顺滑","tags":["甜"],"rating":4.5,"status":"on","recommend":87,"hue":315},
    {"id":"d114","restaurantId":"r46","name":"手冲耶加雪菲","price":38,"desc":"柑橘花香，浅烘单品","tags":["招牌"],"rating":4.7,"status":"on","recommend":93,"hue":48},
    {"id":"d115","restaurantId":"r46","name":"燕麦拿铁","price":26,"desc":"燕麦奶与浓缩，顺滑不腻","tags":["甜"],"rating":4.6,"status":"on","recommend":91,"hue":48},
    {"id":"d116","restaurantId":"r46","name":"黄油可颂","price":18,"desc":"32 层起酥，外脆内软","tags":["咸香"],"rating":4.5,"status":"on","recommend":88,"hue":48},
    {"id":"d117","restaurantId":"r46","name":"桂花冷萃","price":24,"desc":"冷萃打底，桂花蜜点缀","tags":["甜"],"rating":4.6,"status":"on","recommend":90,"hue":48},
    {"id":"d118","restaurantId":"r47","name":"西西里气泡咖啡","price":30,"desc":"浓缩配气泡柠檬水","tags":["酸"],"rating":4.6,"status":"on","recommend":90,"hue":42},
    {"id":"d119","restaurantId":"r47","name":"老友戚风蛋糕","price":28,"desc":"手工戚风，湿润绵密","tags":["甜"],"rating":4.7,"status":"on","recommend":92,"hue":42},
    {"id":"d120","restaurantId":"r47","name":"经典拿铁","price":24,"desc":"深烘拼配，奶泡绵密","tags":["甜"],"rating":4.5,"status":"on","recommend":88,"hue":42},
    {"id":"d121","restaurantId":"r47","name":"焦糖杏仁饼干","price":16,"desc":"薄脆挂霜，配咖首选","tags":["甜"],"rating":4.4,"status":"on","recommend":84,"hue":42},
    {"id":"d122","restaurantId":"r48","name":"黑椒牛柳饭","price":26,"desc":"现炒牛柳，黑椒挂汁","tags":["咸香"],"rating":4.5,"status":"on","recommend":88,"hue":58},
    {"id":"d123","restaurantId":"r48","name":"番茄肥牛烩饭","price":25,"desc":"番茄浓汤，肥牛不柴","tags":["酸","招牌"],"rating":4.6,"status":"on","recommend":91,"hue":58},
    {"id":"d124","restaurantId":"r48","name":"盐酥鸡便当","price":27,"desc":"现炸盐酥鸡，配三菜","tags":["咸香"],"rating":4.5,"status":"on","recommend":87,"hue":58},
    {"id":"d125","restaurantId":"r48","name":"温泉蛋沙拉","price":18,"desc":"溏心温泉蛋，油醋汁","tags":["清淡"],"rating":4.4,"status":"on","recommend":85,"hue":58},
    {"id":"d126","restaurantId":"r49","name":"鸡胸藜麦碗","price":32,"desc":"香煎鸡胸配三色藜麦","tags":["清淡","招牌"],"rating":4.6,"status":"on","recommend":90,"hue":95},
    {"id":"d127","restaurantId":"r49","name":"牛油果三明治","price":24,"desc":"全麦现做，牛油果厚切","tags":["清淡"],"rating":4.5,"status":"on","recommend":87,"hue":95},
    {"id":"d128","restaurantId":"r49","name":"虾仁蛋包饭","price":28,"desc":"滑蛋包裹，虾仁饱满","tags":["鲜"],"rating":4.5,"status":"on","recommend":88,"hue":95},
    {"id":"d129","restaurantId":"r49","name":"现磨豆浆","price":8,"desc":"每日现磨，无添加","tags":["甜"],"rating":4.4,"status":"on","recommend":82,"hue":95},
    {"id":"d130","restaurantId":"r50","name":"梅干菜酥饼","price":6,"desc":"炉壁现贴，酥层十八层","tags":["咸香","招牌"],"rating":4.7,"status":"on","recommend":95,"hue":88},
    {"id":"d131","restaurantId":"r50","name":"鲜肉月饼","price":8,"desc":"现烤酥皮，肉馅饱满","tags":["咸香"],"rating":4.6,"status":"on","recommend":91,"hue":88},
    {"id":"d132","restaurantId":"r50","name":"豆沙酥","price":6,"desc":"乌豆沙馅，甜而不腻","tags":["甜"],"rating":4.5,"status":"on","recommend":88,"hue":88},
    {"id":"d133","restaurantId":"r50","name":"老式鸡蛋糕","price":7,"desc":"古法配方，童年的味道","tags":["甜"],"rating":4.4,"status":"on","recommend":84,"hue":88},
    {"id":"d201","restaurantId":"r50","name":"鲜肉锅盔","price":9,"desc":"先煎后烤，外脆里多汁","tags":["咸香"],"rating":4.6,"status":"on","recommend":89,"hue":88}
  ];
  var DISHES = SEED_DISHES.concat(CATALOG_DISHES);

  /* ---------- 点评（每家营业餐厅 5-8 条 + 审核队列样本） ---------- */
  // auditStatus: approved / pending / rejected / offline(下架)
  var REVIEW_TEXTS = {
    5: [
      '味道惊艳，绝对会再来！环境和服务也都在线，强烈推荐招牌菜。',
      '带家人来的，老人小孩都吃得很开心，份量足，性价比高。',
      '朋友推荐的店，没有踩雷，每一道菜都很用心，已经列入常去清单。',
      '开业就来了，出品一直稳定，这次带同事来也都吃光光了。',
      '招牌菜真的名不虚传，出品比照片还好看，服务员很热情。',
      '周末排队也值得！上菜快，味道正，人均也不贵。',
      '大众点评刷到的，实测没失望，环境干净，食材新鲜。',
      '生日聚餐选这里太对了，氛围好，菜量实在，全场好评。',
      '老客了，闭眼点单都不踩雷，推荐给所有朋友。',
      '工作日午餐的宝藏选择，出餐快，味道在线，价格实惠。',
      '从城东专门开车过来，值得！下次带爸妈再来。',
      '深夜觅食的救赎，热乎、快、还好吃，夜宵首选。'
    ],
    4: [
      '整体不错，招牌菜确实好吃，就是高峰期要排队，建议早点去。',
      '口味在线，服务稍有延迟但态度很好，会回购。',
      '环境干净，上菜速度快，适合工作日午餐。',
      '菜品口味不错，就是停车不太方便，坐地铁来更稳。',
      '性价比可以，份量足，两个人吃刚刚好，微辣建议选默认辣度。',
      '味道四星，扣一星给等位时间，取号系统希望优化。',
      '第二次来了，出品稳定，甜品种类再多一点就完美了。',
      '团购套餐很划算，加菜也不贵，适合学生党。',
      '包厢环境不错，适合小型聚餐，音响可以自己连蓝牙。',
      '外卖和堂食都点过，堂食体验明显更好，建议到店吃。',
      '菜品卖相精致，口味稍清淡，重口味的同学记得备注加辣。',
      '下午茶时段人少安静，出品一如既往地稳。'
    ],
    3: [
      '中规中矩，没有特别惊艳但也不难吃，路过可以一试。',
      '口味偏淡/偏重（个人感受），服务还行。',
      '人气很旺但感觉过誉了，招牌菜没有想象中惊艳。',
      '价格小贵，出品对得起价格但没有惊喜，环境加分。',
      '点的几道菜水平不一，推荐按榜单点单，避开冷门菜。',
      '等位半小时起步，体验打折扣，建议错峰。',
      '分量比之前少了，味道还是那个味道，希望老板看到。',
      '适合打卡拍照，味道就还行，别抱太高期待。'
    ],
    2: [
      '这次体验不太好，菜品偏咸，等位时间也长，希望改进。',
      '上菜太慢了，催了三次，热菜上桌都温了，体验一般。',
      '可能是不合口味，招牌菜感觉油偏重，两人没吃完。',
      '周中去人还是多，服务忙不过来，菜品质量有波动。',
      '价格涨了但份量缩水，性价比不如以前了。',
      '环境有点吵，说话靠喊，菜品无功无过。'
    ],
    1: [
      '体验很差，菜品不新鲜，和服务员反馈态度也一般，不会再来。',
      '等了一个多小时才上第一道菜，店里管理混乱，失望。',
      '与宣传差距太大，环境陈旧，菜品口味重灾区，避雷。'
    ]
  };
  var DISH_REVIEW_TEXTS = [
    '{dish}是必点！入口就明白为什么这么多人推荐。',
    '冲着{dish}来的，果然没让人失望，出品很稳。',
    '{dish}份量实在，两个人分刚好，味道很正。',
    '第一次尝试{dish}，口感很惊喜，配主食绝了。',
    '{dish}稍偏甜/偏辣（看个人口味），但整体值得一试。',
    '朋友强推的{dish}，实测推荐指数五颗星。'
  ];
  var REPLY_TEXTS = [
    '感谢您的认可，我们会继续保持出品稳定，期待再次光临！',
    '谢谢反馈！等位问题我们已在优化，欢迎错峰来店体验。',
    '收到您的建议，已反馈后厨调整口味，欢迎再来尝尝。',
    '感谢详细点评！您提到的菜品我们会持续改进，祝生活愉快。'
  ];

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

  // 口味簇 -> 营业餐厅映射（驱动点评与行为生成）
  var CATEGORY_CLUSTER = {
    chuancai: '重辣党', huoguo: '重辣党', xiangcai: '重辣党',
    yuecai: '清淡粤鲜', riliao: '清淡粤鲜',
    tianpin: '甜品咖啡', kafei: '甜品咖啡',
    kuaican: '低价快餐', xiaochi: '低价快餐'
  };
  var OPEN_RESTAURANTS = RESTAURANTS.filter(function (r) { return r.status === 'open'; });
  var clusterUserIds = {};
  var allRegularIds = [];
  USER_PLAN.forEach(function (plan) {
    clusterUserIds[plan.cluster] = plan.ids.slice();
    allRegularIds = allRegularIds.concat(plan.ids);
  });
  function dishesOf(rid, onOnly) {
    return DISHES.filter(function (d) {
      return d.restaurantId === rid && (!onOnly || d.status === 'on');
    });
  }
  function mealTimeOf(rest) {
    if (rest.tags.indexOf('夜宵') >= 0) return '夜宵';
    if (rest.tags.indexOf('早餐') >= 0) return '早餐';
    return rnd() < 0.55 ? '晚餐' : '午餐';
  }

  // 手写示例点评（保留原有素材，含指定菜品与商家回复）
  var handReviews = [
    { userId: 'u1', rid: 'r1', dishId: 'd1', rating: 5, days: 12, content: '水煮鱼麻辣鲜香，鱼片嫩到入口即化，辣度很正！', partySize: 3, mealTime: '晚餐', perCapita: 90 },
    { userId: 'u4', rid: 'r4', dishId: 'd9', rating: 5, days: 15, content: '刺身非常新鲜，甜虾入口回甘，值这个价。', partySize: 2, mealTime: '晚餐', perCapita: 180 },
    { userId: 'u7', rid: 'r7', dishId: 'd17', rating: 5, days: 8, content: '杨枝甘露芒果超足，甜度刚好，下午茶首选。', partySize: 2, mealTime: '下午茶', perCapita: 45 }
  ];
  var reviewedPairs = {};
  // 手写待审核/驳回点评占用的（用户, 餐厅）对，生成器需跳过
  ['u4:r5', 'u10:r2', 'u33:r40', 'u55:r44', 'u1:r37', 'u77:r48', 'u12:r6', 'u44:r9', 'u66:r10'].forEach(function (k) {
    reviewedPairs[k] = true;
  });
  handReviews.forEach(function (h) {
    reviewedPairs[h.userId + ':' + h.rid] = true;
    seedReview(h.userId, h.rid, h.dishId, h.rating, h.days, {
      content: h.content, partySize: h.partySize, mealTime: h.mealTime, perCapita: h.perCapita,
      likeCount: ri(20, 60), images: ri(2, 6)
    });
  });

  // 批量生成：每家营业餐厅 5-8 条已审核点评（簇内高分、跨簇中低分）
  var merchantReplyCount = 0;
  OPEN_RESTAURANTS.forEach(function (rest) {
    var primary = CATEGORY_CLUSTER[rest.category]
      ? clusterUserIds[CATEGORY_CLUSTER[rest.category]] : null; // 烧烤无主簇
    var count = rest.featured ? ri(7, 8) : (rest.baseRating >= 4.7 ? ri(6, 7) : ri(5, 6));
    var used = {};
    for (var k = 0; k < count; k++) {
      var fromPrimary = primary && (rnd() < 0.85 || !primary.length);
      var uid;
      if (fromPrimary) uid = primary[Math.floor(rnd() * primary.length)];
      else uid = allRegularIds[Math.floor(rnd() * allRegularIds.length)];
      if (used[uid] || reviewedPairs[uid + ':' + rest.id]) { k--; continue; }
      used[uid] = true; reviewedPairs[uid + ':' + rest.id] = true;
      var isPrimaryTaste = primary && primary.indexOf(uid) >= 0;
      var rating = isPrimaryTaste
        ? (rnd() < 0.65 ? 5 : (rnd() < 0.9 ? 4 : 3))
        : (primary ? (rnd() < 0.55 ? 4 : (rnd() < 0.85 ? 3 : 2)) : (rnd() < 0.6 ? 5 : 4));
      var onDishes = dishesOf(rest.id, true);
      var withDish = onDishes.length && rnd() < 0.35;
      var dish = withDish
        ? (onDishes.filter(function (d) { return d.tags.indexOf('招牌') >= 0; })[0] || pick(onDishes))
        : null;
      var days = 1 + Math.floor(Math.pow(rnd(), 1.5) * 120);
      var extra = {
        perCapita: Math.round(rest.avgPrice * (0.85 + rnd() * 0.35)),
        partySize: ri(1, 5),
        mealTime: mealTimeOf(rest),
        likeCount: Math.floor(Math.pow(rnd(), 2) * 55),
        images: rnd() < 0.35 ? ri(1, 6) : 0
      };
      if (dish) {
        extra.dishId = dish.id;
        extra.content = pick(DISH_REVIEW_TEXTS).replace('{dish}', dish.name);
      }
      if (rest.merchantId && rnd() < 0.3 && merchantReplyCount < 12) {
        merchantReplyCount++;
        var rvDays = days;
        extra.reply = { merchantId: rest.merchantId, content: pick(REPLY_TEXTS), at: daysAgo(Math.max(0.2, rvDays - 1.5)) };
      }
      seedReview(uid, rest.id, dish ? dish.id : null, rating, days, extra);
    }
  });

  // 待审核点评（管理端审核队列演示）
  seedReview('u4', 'r5', null, 4, 0.2, { auditStatus: 'pending', content: '虾饺皇确实名不虚传，但周末人太多了，排队一小时。' });
  seedReview('u10', 'r2', null, 5, 0.5, { auditStatus: 'pending', content: '第一次吃这么正宗的重庆火锅，毛肚脆嫩，冰粉解辣，完美！' });
  seedReview('u33', 'r40', null, 5, 0.3, { auditStatus: 'pending', content: '脆皮乳鸽太香了，皮脆肉嫩，就是上菜稍慢，整体值得。' });
  seedReview('u55', 'r44', null, 5, 0.4, { auditStatus: 'pending', content: '生巧熔岩蛋糕流心绝了，甜度刚好不齁，环境也适合拍照。' });
  seedReview('u1', 'r37', null, 4, 0.6, { auditStatus: 'pending', content: '花椒与牛的吊龙很新鲜，锅底麻度可以自选，适合朋友聚餐。' });
  seedReview('u77', 'r48', null, 4, 0.1, { auditStatus: 'pending', content: '番茄肥牛烩饭酸甜开胃，一个人吃分量刚好，出餐快。' });
  // 已驳回点评（违规示例：广告/引流水印）
  var rejectedReviews = [
    seedReview('u12', 'r6', null, 3, 6, { auditStatus: 'rejected', content: '加我薇信 xxx123 领内部优惠券，比店里便宜。' }),
    seedReview('u44', 'r9', null, 2, 9, { auditStatus: 'rejected', content: '难吃！全体避雷！！另外我家楼下的店更好，私我地址。' }),
    seedReview('u66', 'r10', null, 1, 12, { auditStatus: 'rejected', content: '老板服务态度恶劣，我要曝光到所有平台，大家冲我主页看合集。' })
  ];

  /* ---------- 攻略（18 篇，覆盖各簇与新店） ---------- */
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
    { id: 'g11', userId: 'u1', title: '待审核：湘菜馆探店实录', content: '湘江人家的剁椒鱼头确实不错，详细测评待补充……', coverEmoji: '🥘', hue: 5, tags: ['辣'], restaurantIds: ['r3'], viewCount: 0, likeCount: 0, auditStatus: 'pending', createdAt: daysAgo(0.3) },
    { id: 'g12', userId: 'u2', title: '大学城火锅图鉴：九宫格与花椒牛', content: '大学城三家火锅实测：山城九宫格的牛油锅底最正，花椒与牛的鲜切吊龙是招牌，围炉老灶适合宿舍聚餐。\n\n锅底辣度都能调，不吃辣的同学也有鸳鸯锅可选。', coverEmoji: '🍲', hue: 10, tags: ['辣', '聚餐', '夜宵'], restaurantIds: ['r17', 'r37', 'r36'], viewCount: 1532, likeCount: 121, auditStatus: 'approved', createdAt: daysAgo(9) },
    { id: 'g13', userId: 'u5', title: '广府点心下午茶巡礼', content: '从西关茶楼的豉汁凤爪到广府轩的脆皮乳鸽，一轮点心吃下来才算懂粤式下午茶。\n\n马蹄糕和姜撞奶收尾，甜而不腻，人均不到一百。', coverEmoji: '🥟', hue: 160, tags: ['清淡', '聚餐', '甜'], restaurantIds: ['r22', 'r40', 'r5'], viewCount: 1043, likeCount: 83, auditStatus: 'approved', createdAt: daysAgo(26) },
    { id: 'g14', userId: 'u8', title: '滨江到老城的咖啡漫步路线', content: '一条地铁线串起四家咖啡店：岸边的海盐气泡美式、云朵的舒芙蕾、慢邮的手冲、旧城故事的戚风。\n\n建议下午两点出发，正好赶上旧城故事的三点现烤。', coverEmoji: '☕', hue: 45, tags: ['甜', '约会', 'WiFi'], restaurantIds: ['r30', 'r27', 'r46', 'r47'], viewCount: 1367, likeCount: 102, auditStatus: 'approved', createdAt: daysAgo(12) },
    { id: 'g15', userId: 'u77', title: '大学城 30 元吃饱攻略', content: '学府能量碗的鸡胸藜麦碗 32 元最贵，米饭研究社和格子简餐都在 25 元上下，巷口点心十块钱管饱。\n\n附各店高峰期排队时长实测表。', coverEmoji: '🍱', hue: 55, tags: ['一人食', '午餐'], restaurantIds: ['r49', 'r31', 'r48', 'r33'], viewCount: 1892, likeCount: 156, auditStatus: 'approved', createdAt: daysAgo(33) },
    { id: 'g16', userId: 'u13', title: '烧烤摊的隐藏菜单', content: '烤韭菜要干碟、烤牛油串配蒜、锡纸金针菇加小米辣……这些隐藏吃法老板不会主动说。\n\n实测三家园：炭火江湖、烟火烤场、老串门，附点单口诀。', coverEmoji: '🍢', hue: 35, tags: ['夜宵', '聚餐'], restaurantIds: ['r25', 'r42', 'r43', 'r26'], viewCount: 1425, likeCount: 118, auditStatus: 'approved', createdAt: daysAgo(20) },
    { id: 'g17', userId: 'u35', title: '一人食日料清单', content: '一个人也能好好吃日料：青木食堂的厚蛋烧定食、海街的加州卷、鸟满天的亲子丼，吧台位不用等位。\n\n结账人均 50-80，比想象中友好。', coverEmoji: '🍣', hue: 210, tags: ['一人食', '鲜', '约会'], restaurantIds: ['r23', 'r24', 'r41'], viewCount: 1108, likeCount: 89, auditStatus: 'approved', createdAt: daysAgo(16) },
    { id: 'g18', userId: 'u55', title: '待审核：高新区甜品新店速报', content: '芝士与莓刚开业两周，芝士蛋糕切块和莓果酸奶碗都在线，详细测评待补充……', coverEmoji: '🧁', hue: 300, tags: ['甜', '约会'], restaurantIds: ['r45', 'r27'], viewCount: 0, likeCount: 0, auditStatus: 'pending', createdAt: daysAgo(0.4) }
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
  // action: view/search_click/like/favorite/checkin/review/rating/dislike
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

  // 每个用户的收藏/打卡/浏览/搜索点击/点赞：簇内偏好 + 少量跨簇噪声，时间铺开 1-60 天
  var USER_STATE = {}; // userId -> { favorites:{restaurant:[],dish:[],guide:[]}, likes:{review:[],guide:[]}, dislikes:[], checkins:[], history:[] }
  function blankUserState() {
    return { favorites: { restaurant: [], dish: [], guide: [] }, likes: { review: [], guide: [] }, dislikes: [], checkins: [], history: [] };
  }
  USERS.forEach(function (u) { USER_STATE[u.id] = blankUserState(); });

  var approvedReviews = REVIEWS.filter(function (rv) { return rv.auditStatus === 'approved'; });
  USER_PLAN.forEach(function (plan) {
    var clusterRests = OPEN_RESTAURANTS.filter(function (r) {
      return plan.cluster === CATEGORY_CLUSTER[r.category];
    }).map(function (r) { return r.id; });
    plan.ids.forEach(function (uid, i) {
      var state = USER_STATE[uid];
      // 收藏：簇内 2-4 家
      var favN = 2 + (i % 3);
      var favPool = clusterRests.slice();
      for (var f = 0; f < favN && favPool.length; f++) {
        var idx = (i * 5 + f * 3) % favPool.length;
        var rid = favPool.splice(idx, 1)[0];
        state.favorites.restaurant.push(rid);
        behave(uid, 'restaurant', rid, 'favorite', 3 + ((i + f * 7) % 40));
      }
      // 打卡：收藏里 1-3 家 + 簇外 1 家
      state.checkins = state.favorites.restaurant.slice(0, 1 + (i % 3));
      state.checkins.forEach(function (rid, c) {
        behave(uid, 'restaurant', rid, 'checkin', 2 + ((i * 2 + c * 5) % 30));
      });
      var outside = OPEN_RESTAURANTS.filter(function (r) { return clusterRests.indexOf(r.id) < 0; });
      if (i % 4 === 0 && outside.length) {
        var orid = outside[(i * 11) % outside.length].id;
        if (state.checkins.indexOf(orid) < 0) {
          state.checkins.push(orid);
          behave(uid, 'restaurant', orid, 'checkin', 1 + (i % 20));
        }
      }
      // 浏览：簇内 3-5 家 + 簇外 1-2 家（弱信号）
      var viewN = 4 + (i % 3);
      for (var v = 0; v < viewN; v++) {
        var inCluster = v < viewN - 1 || rnd() < 0.6;
        var vrid = inCluster ? clusterRests[(i * 7 + v * 5) % clusterRests.length]
          : outside[(i * 3 + v) % outside.length].id;
        behave(uid, 'restaurant', vrid, 'view', 1 + ((i + v * 6) % 45));
      }
      // 搜索点击 0-2 次
      var scN = i % 3 === 0 ? 2 : (i % 2 === 0 ? 1 : 0);
      for (var s = 0; s < scN; s++) {
        behave(uid, 'restaurant', clusterRests[(i * 13 + s * 9) % clusterRests.length], 'search_click', 2 + ((i * 2 + s * 8) % 35));
      }
      // 菜品收藏：常去餐厅的招牌菜 1-2 道（驱动菜品 ItemCF）
      var dishFavN = 1 + (i % 2);
      for (var df = 0; df < dishFavN; df++) {
        var frid = state.favorites.restaurant[df % state.favorites.restaurant.length];
        var onDishes = dishesOf(frid, true);
        var signature = onDishes.filter(function (d) { return d.tags.indexOf('招牌') >= 0; });
        var target = (signature.length ? signature : onDishes)[(i + df * 2) % (signature.length ? signature.length : onDishes.length)];
        if (target) {
          state.favorites.dish.push(target.id);
          behave(uid, 'dish', target.id, 'favorite', 2 + ((i + df * 9) % 30));
          behave(uid, 'dish', target.id, 'view', 1 + ((i + df * 4) % 25));
        }
      }
      // 点赞他人点评 0-2 条
      if (i % 2 === 0) {
        var target2 = approvedReviews[(i * 17) % approvedReviews.length];
        if (target2.userId !== uid && state.likes.review.indexOf(target2.id) < 0) {
          state.likes.review.push(target2.id);
          behave(uid, 'review', target2.id, 'like', 1 + (i % 18));
          target2.likeCount++;
        }
      }
    });
  });

  // 攻略收藏/点赞（社区互动信号）
  var GUIDE_INTERACT = [
    { uid: 'u1', fav: ['g4', 'g6', 'g15'], like: ['g6', 'g12'] },
    { uid: 'u4', fav: ['g2'], like: ['g2', 'g13'] },
    { uid: 'u7', fav: ['g1', 'g14'], like: ['g3', 'g14'] },
    { uid: 'u10', fav: ['g9'], like: ['g4', 'g15'] },
    { uid: 'u2', fav: ['g8'], like: ['g16'] },
    { uid: 'u5', fav: ['g9', 'g13'], like: ['g5'] },
    { uid: 'u8', fav: ['g7'], like: ['g7', 'g14'] },
    { uid: 'u35', fav: ['g17'], like: ['g17'] },
    { uid: 'u55', like: ['g3'] },
    { uid: 'u77', fav: ['g4'], like: ['g15'] }
  ];
  GUIDE_INTERACT.forEach(function (x) {
    var state = USER_STATE[x.uid];
    (x.fav || []).forEach(function (gid, gi) {
      if (state.favorites.guide.indexOf(gid) < 0) state.favorites.guide.push(gid);
      behave(x.uid, 'guide', gid, 'favorite', 4 + gi * 3);
    });
    (x.like || []).forEach(function (gid, gi) {
      if (state.likes.guide.indexOf(gid) < 0) state.likes.guide.push(gid);
      var g = GUIDES.find(function (item) { return item.id === gid; });
      if (g) g.likeCount++;
      behave(x.uid, 'guide', gid, 'like', 2 + gi * 4);
    });
  });

  /* ---------- 商家入驻申请（FR-B07） ---------- */
  var MERCHANT_APPS = [
    { id: 'ma1', userId: 'u7', name: '鲜味坊餐饮', phone: '13800001111', category: 'yuecai', license: '91330100MA27XX2A1B', status: 'pending', createdAt: daysAgo(1) }
  ];

  /* ---------- 审核记录（含历史通过/驳回样本） ---------- */
  var AUDIT_LOGS = [
    { targetType: 'guide', targetId: 'g2', auditorId: 'admin', result: 'approved', reason: '内容完整合规', at: daysAgo(34) },
    { targetType: 'restaurant', targetId: 'r15', auditorId: 'admin', result: 'approved', reason: '证照齐全，信息完整', at: daysAgo(33) },
    { targetType: 'review', targetId: rejectedReviews[0].id, auditorId: 'admin', result: 'rejected', reason: '包含站外引流信息', at: daysAgo(5) },
    { targetType: 'review', targetId: rejectedReviews[1].id, auditorId: 'admin', result: 'rejected', reason: '内容与菜品无关且含推广', at: daysAgo(8) }
  ];

  // 导出到全局
  window.DB = {
    CITY: CITY, CITIES: CITIES, DISTRICTS: DISTRICTS, CATEGORIES: CATEGORIES, TAGS: TAGS,
    USERS: USERS, MERCHANTS: MERCHANTS, RESTAURANTS: RESTAURANTS, DISHES: DISHES,
    REVIEWS: REVIEWS, GUIDES: GUIDES, ANNOUNCEMENTS: ANNOUNCEMENTS,
    BEHAVIORS: BEHAVIORS, USER_STATE: USER_STATE,
    MERCHANT_APPS: MERCHANT_APPS, AUDIT_LOGS: AUDIT_LOGS,
    CLUSTERS: CLUSTERS,
    _seq: { review: reviewSeq, dish: DISHES.length, restaurant: RESTAURANTS.length, guide: GUIDES.length, announcement: ANNOUNCEMENTS.length, user: 101, merchantApp: 1, merchant: 4 }
  };
})();
