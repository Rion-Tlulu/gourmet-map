// 架空店舗の座標は駅を基準に固定。中心を移しても同じ店が移動しない。
(function (GM) {
  "use strict";
  const origin = { lat: 34.74, lng: 135.5 };
  const menu = [
    ["そよかぜ食堂", "和食", "ほっとする、手づくりの定食", "meal", 280],
    ["ひなたカレー", "カレー", "スパイス香る、やさしいカレー", "curry", 450],
    ["こもれびカフェ", "カフェ", "木のぬくもり、くつろぎの時間", "cafe", 720],
    ["まどか洋食店", "洋食", "昔ながらの、やさしい洋食", "grill", 880],
    ["なごみ麺房", "ラーメン", "日替わりの小鉢とお昼のセット", "meal", 940],
    ["夕凪キッチン", "その他", "旬の野菜を彩り豊かに", "grill", 1020],
  ];
  const prices = ["～500円", "501〜1,000円", "1,001〜1,500円", "1,501〜2,000円", "2,001〜3,000円"];
  const areas = ["", " 南口店", " 並木通り店", " 川沿い店", " 公園前店", " 丘の上店"];
  const shops = Array.from({ length: 36 }, (_, i) => {
    const [name, genre, catchCopy, photo, distance] = menu[i % menu.length];
    const branch = Math.floor(i / 6);
    const meters = branch ? 1060 + (i - 6) * 63 : distance;
    const angle = i * 2.4 - 1.1;
    const degrees = (meters - 0.1) * 180 / Math.PI / GM.Config.EARTH_RADIUS_M;
    const price = [3, 2, 3, 4, 1, 0][(i + branch) % 6];
    return {
      id: "demo-" + i, name: name + areas[branch] + "（架空）", genre, catchCopy,
      demoImage: "./assets/images/demo-" + photo + ".png",
      lat: origin.lat + degrees * Math.cos(angle),
      lng: origin.lng + degrees * Math.sin(angle) / Math.cos(origin.lat * Math.PI / 180),
      address: "ひなた町" + (branch + 1) + "丁目（架空）", stationName: "ひなた駅（架空）",
      access: "駅から徒歩" + Math.ceil(meters / 80) + "分（例）",
      budget: i === 35 ? "" : prices[price],
      budgetCode: i === 35 ? "" : "D" + price, budgetName: i === 35 ? "" : prices[price],
      open: ["11:00〜21:00", "11:00〜22:00", "11:00〜20:00"][i % 3],
      close: "日水火木月金土"[i % 7] + "曜日", capacity: String(30 + i) + "席",
      lunch: i % 5 === 4 ? "なし" : "あり", card: i % 4 === 3 ? "不可" : "利用可",
      wifi: i % 6 < 3 ? "あり" : "", nonSmoking: i % 2 ? "禁煙席あり" : "全席禁煙",
      child: i % 2 ? "" : "お子様連れ歓迎", parking: i % 4 === 3 ? "あり" : "なし",
      barrierFree: ["", "なし", "あり"][i % 3], privateRoom: i % 3 ? "あり" : "なし",
      freeFood: i % 4 === 2 ? "あり" : "なし", freeDrink: i % 3 === 1 ? "ソフトドリンク飲み放題あり" : "",
      tatami: i % 3 ? "なし" : "あり", horigotatsu: i % 5 === 2 ? "あり" : "なし",
      pet: ["不可", "要相談", "可"][i % 3], english: i % 2 ? "" : "あり",
      openAir: i % 3 === 2 ? "あり" : "",
    };
  });

  function initialData() {
    const data = GM.Storage.defaultData();
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    data.locations.push({ ...origin, id, label: "ひなた駅（架空）", source: "station",
      address: "ひなた町（架空）", createdAt: now, updatedAt: now });
    data.appSettings.activeLocationId = id;
    data.appSettings.autoRefreshEnabled = false;
    data.presets = [
      ["いつものランチ", { radiusM: 1000, genreNames: ["和食", "洋食"], conditions: ["lunch"] }],
      ["近くのカフェ", { rangeMode: "walk", walkMinutes: 10, genreNames: ["カフェ"], conditions: ["wifi"] }],
      ["家族で食事", { conditions: ["child", "tatami", "card"] }],
    ].map(([name, filters]) => ({ name, presetId: crypto.randomUUID(), locationId: id,
      filters: { ...GM.Storage.defaultFilters(), ...filters } }));
    return data;
  }

  function nearby(location) {
    const list = shops.map((s) => GM.Search.withDistance(s, location))
      .filter((s) => s.distanceM <= GM.Config.MAX_RADIUS_M);
    return { shops: list, total: list.length, received: list.length, complete: true,
      limited: false, fetchedAt: new Date().toISOString(), errorCode: null };
  }
  GM.Demo = Object.freeze({ initialData, nearby });
})(window.GourmetMap);
