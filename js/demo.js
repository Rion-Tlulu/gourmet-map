// 架空店舗の座標は駅を基準に固定。中心を移しても同じ店が移動しない。
(function (GM) {
  "use strict";
  const origin = { lat: 34.74, lng: 135.5 };
  const menu = [
    ["洋食こはる", "洋食", "オムライスが人気", "omelet"],
    ["喫茶つむぎ", "カフェ", "フレンチトーストが名物", "toast"],
    ["和食さくら", "和食", "季節の小鉢と炊きたてご飯", "meal"],
    ["中華みどり", "中華", "手づくりの点心と定食", "meal"],
    ["トラットリア空", "イタリアン", "ふたりで楽しむコース料理", "grill"],
    ["なごみ食堂", "和食", "本日のおすすめ定食", "meal"],
  ];
  const prices = [
    "〜1,000円",
    "1,001〜1,500円",
    "1,501〜2,000円",
    "2,001〜3,000円",
    "3,001〜4,000円",
    "4,001〜5,000円",
  ];
  const costs = [
    1500,
    1200,
    900,
    1800,
    2800,
    1000,
    2100,
    1350,
    3000,
    1600,
    3400,
    2000,
    1500,
    1300,
    2500,
    3700,
    5000,
    1900,
    1200,
    2100,
    3900,
    2450,
    1850,
    null,
  ];
  const distances = [
    240, 400, 400, 400, 460, 510, 580, 630, 740, 790, 870, 920, 1040, 1130, 1170, 1260, 1370, 1440, 1580,
    1690, 1980, 2250, 2550, 2870,
  ];
  const otherNames = [
    "キッチン日和",
    "喫茶なぎさ",
    "食事処あおば",
    "桃花楼",
    "リストランテ月",
    "おばんざい楓",
    "洋食のひだまり",
    "珈琲しずく",
    "和膳すみれ",
    "中華料理あかり",
    "パスタ小路",
    "ごはん処結",
    "グリル青空",
    "カフェ木かげ",
    "旬菜こよみ",
    "飲茶ほのか",
    "洋食堂みなと",
    "台所たより",
  ];
  function service(index, yes, unknown, positive = "あり", negative = "なし") {
    return index < yes ? positive : index < yes + unknown ? "" : negative;
  }
  const shops = distances.map((meters, i) => {
    const [name, genre, catchCopy, photo] = menu[i % menu.length];
    const branch = Math.floor(i / 6);
    const angle = i * 2.4 - 1.1;
    const degrees = ((meters - 0.1) * 180) / Math.PI / GM.Config.EARTH_RADIUS_M;
    const cost = costs[i];
    const price = [1000, 1500, 2000, 3000, 4000, 5000].findIndex((n) => cost <= n);
    return {
      id: "demo-" + i,
      name: otherNames[i - menu.length] || name,
      genre: i === 23 ? "" : i === 22 ? "洋食" : genre,
      catchCopy,
      demoImage: "./assets/images/demo-" + photo + ".png",
      lat: origin.lat + degrees * Math.cos(angle),
      lng: origin.lng + (degrees * Math.sin(angle)) / Math.cos((origin.lat * Math.PI) / 180),
      address: "みどり市みどり台" + (i === 0 ? "1-8-3" : i === 1 ? "2-4-12" : branch + 1 + "-3-" + i),
      stationName: "みどり駅",
      access: "駅から徒歩" + Math.ceil(meters / 80) + "分",
      budget: cost ? cost.toLocaleString("ja-JP") + "円" : "",
      budgetCode: cost ? "D" + price : "",
      budgetName: cost ? prices[price] : "",
      open: ["17:00〜21:30", "17:00〜21:00", "11:00〜20:00"][i % 3],
      close: "月火水木金土日"[i % 7] + "曜日",
      capacity: String(30 + i) + "席",
      lunch: service((i * 5) % 24, 16, 2),
      card: service((i * 19) % 24, 18, 3, "利用可", "不可"),
      wifi: service((i * 11 + 13) % 24, 12, 5),
      nonSmoking: i % 2 ? "禁煙席あり" : "全席禁煙",
      child: service((i * 7) % 24, 14, 4, "お子様連れ歓迎", "不可"),
      parking: i % 5 === 4 ? "あり" : "なし",
      barrierFree: service((i * 13) % 24, 7, 6),
      privateRoom: service((i * 17) % 24, 11, 1),
      freeFood: i % 4 === 2 ? "あり" : "なし",
      freeDrink: i % 3 === 1 ? "ソフトドリンク飲み放題あり" : "",
      tatami: i % 3 ? "なし" : "あり",
      horigotatsu: i % 5 === 2 ? "あり" : "なし",
      pet: ["不可", "要相談", "可"][i % 3],
      english: i % 2 ? "" : "あり",
      openAir: i % 3 === 2 ? "あり" : "",
    };
  });

  function initialData() {
    const data = GM.Storage.defaultData();
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    data.locations = [
      ["みどり駅", "みどり台1丁目", "station"],
      ["みどり公園", "みどり台2丁目", "map"],
      ["市立図書館", "さくら町3丁目", "address"],
    ].map(([label, address, source], i) => ({
      ...origin,
      lat: origin.lat + i * 0.003,
      label,
      source,
      id: i ? crypto.randomUUID() : id,
      address: "みどり市" + address,
      createdAt: now,
      updatedAt: now,
    }));
    data.appSettings.activeLocationId = id;
    data.appSettings.autoRefreshEnabled = false;
    data.presets = [
      ["いつものランチ", { radiusM: 1000, genreNames: ["和食", "洋食"], conditions: ["lunch"] }],
      ["近くのカフェ", { rangeMode: "walk", walkMinutes: 10, genreNames: ["カフェ"], conditions: ["wifi"] }],
      ["家族で食事", { conditions: ["child", "tatami", "card"] }],
    ].map(([name, filters]) => ({
      name,
      presetId: crypto.randomUUID(),
      locationId: id,
      filters: { ...GM.Storage.defaultFilters(), ...filters },
    }));
    return data;
  }

  function nearby(location) {
    const list = shops
      .map((s) => GM.Search.withDistance(s, location))
      .filter((s) => s.distanceM <= GM.Config.MAX_RADIUS_M);
    return {
      shops: list,
      total: list.length,
      received: list.length,
      complete: true,
      limited: false,
      fetchedAt: new Date().toISOString(),
      errorCode: null,
    };
  }
  GM.Demo = Object.freeze({ initialData, nearby, origin: Object.freeze(origin) });
})(window.GourmetMap);
