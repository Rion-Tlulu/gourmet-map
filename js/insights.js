// 比較・抽選・集計は表示件数で切る前の検索結果だけを参照する。
(function (GM) {
  "use strict";
  const Q = GM.Search;
  const WALK_BANDS = [
    [5, "5分以内"],
    [10, "6〜10分"],
    [15, "11〜15分"],
    [20, "16〜20分"],
    [30, "21〜30分"],
    [Infinity, "31分以上"],
  ];

  function walkBand(distance) {
    const minutes = Q.walkingMinutes(distance);
    if (minutes === null) return "不明";
    return WALK_BANDS.find(([limit]) => minutes <= limit)[1];
  }

  function draw(shops, lastId, random = Math.random) {
    const pool = shops.length > 1 ? shops.filter((s) => s.id !== lastId) : shops;
    return pool[Math.floor(random() * pool.length)] || null;
  }

  function select(shops, ids) {
    const byId = new Map(shops.map((s) => [s.id, s]));
    return [...new Set(ids)].map((id) => byId.get(id)).filter(Boolean).slice(0, 3);
  }

  function summarize(shops) {
    const unique = [...new Map(shops.map((s) => [s.id, s])).values()];
    const genres = new Map();
    const budgets = new Map(Q.budgets(unique).map((b) => [b.name, 0]));
    const walks = new Map(WALK_BANDS.map(([, label]) => [label, 0]));
    const add = (group, key) => group.set(key, (group.get(key) || 0) + 1);
    for (const shop of unique) {
      add(genres, shop.genre || "不明");
      add(budgets, (shop.budgetCode && shop.budgetName) || "不明");
      add(walks, walkBand(shop.distanceM));
    }

    return {
      count: unique.length,
      genres: [...genres].sort((a, b) => b[1] - a[1]),
      budgets: [...budgets],
      walks: [...walks],
      features: summarizeFeatures(unique),
    };
  }

  function summarizeFeatures(shops) {
    return Object.entries(Q.CONDITIONS).map(([key, label]) => {
      const counts = { yes: 0, no: 0, unknown: 0 };
      for (const shop of shops) {
        const value = Q.conditionValue(shop, key);
        counts[Q.classify(value, key)]++;
      }
      return [label, counts.yes, counts.unknown];
    });
  }

  function walkingUrl(origin, shop) {
    if (![origin, shop].every((p) => p && GM.Storage.validCoordinates(p.lat, p.lng))) return null;
    const pair = (p) => encodeURIComponent(p.lat + "," + p.lng);
    return "https://www.google.com/maps/dir/?api=1&origin=" + pair(origin) +
      "&destination=" + pair(shop) + "&travelmode=walking";
  }

  GM.Insights = Object.freeze({ draw, select, summarize, walkingUrl });
})(window.GourmetMap);
