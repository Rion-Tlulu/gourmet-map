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

  const charts = [];
  function clear() {
    while (charts.length) charts.pop().destroy();
    for (const id of ["stats-content", "compare-content"]) document.getElementById(id).replaceChildren();
  }

  function renderStats(shops, result, demo) {
    const { el } = GM.UI;
    const root = document.getElementById("stats-content");
    const data = summarize(shops);
    const totals = [
      [demo ? "架空店舗数" : "API総店舗数", result?.total ?? "—"],
      ["取得済み店舗", result?.received ?? "—"],
      ["集計対象（全該当件数）", data.count],
    ];
    const cards = totals.map(([label, value]) =>
      el("div", { className: "gm-card" }, el("strong", { text: value }), label));
    root.append(
      el("div", { className: "gm-totals" }, cards),
      el("p", {
        className: "gm-notice",
        text: "取得済み店舗のうち条件に合う全件を集計しています。地域全体の統計ではありません。徒歩時間は直線距離換算（80m/分）の概算です。",
      }),
    );
    if (!data.count) {
      root.append(el("p", { className: "gm-state", text: "集計対象がありません。検索地点や条件を変更してください。" }));
      return;
    }

    const grid = el("div", { className: "gm-two" });
    root.append(grid);
    appendStatsPanel(grid, "ジャンル別店舗数", data.genres, "y");
    appendStatsPanel(grid, "ディナー予算区分別件数", data.budgets, "x");
    appendStatsPanel(grid, "概算徒歩時間帯別件数", data.walks, "x");
    appendStatsPanel(grid, "設備・サービス", data.features);
  }

  // グラフが使えない環境でも数値表は常に表示する。
  function appendStatsPanel(grid, title, rows, indexAxis) {
    const { el } = GM.UI;
    const headers = indexAxis ? ["区分", "件数"] : ["設備", "肯定", "不明"];
    const table = statsTable(title, headers, rows);
    const content = el("div", { className: indexAxis ? "gm-chart" : "" }, table);
    grid.append(el("section", { className: "gm-card" },
      el("h2", { className: "gm-card-title", text: title }), content));
    if (!indexAxis) return;

    const canvas = el("canvas", { attrs: { "aria-hidden": "true" } });
    const box = el("div", { className: "gm-plot" }, canvas);
    if (indexAxis === "y") box.style.height = Math.max(180, rows.length * 28) + "px";
    content.prepend(box);
    if (window.Chart) drawBarChart(canvas, rows, indexAxis);
  }

  function statsTable(title, headers, rows) {
    const { el } = GM.UI;
    const headings = headers.map((text) => el("th", { text, attrs: { scope: "col" } }));
    const body = rows.map(([label, ...values]) =>
      el("tr", {},
        el("th", { attrs: { scope: "row" }, text: label }),
        values.map((text) => el("td", { text })),
      ));
    return el("table", { className: "gm-values", attrs: { "aria-label": title } },
      el("thead", {}, el("tr", {}, headings)),
      el("tbody", {}, body),
    );
  }

  function drawBarChart(canvas, rows, indexAxis) {
    const style = getComputedStyle(canvas);
    const axis = {
      ticks: { color: style.getPropertyValue("--gm-text"), precision: 0 },
      grid: { color: style.getPropertyValue("--gm-border") },
    };
    charts.push(new window.Chart(canvas, {
      type: "bar",
      data: {
        labels: rows.map(([label]) => label),
        datasets: [{
          label: "店舗数",
          data: rows.map(([, count]) => count),
          backgroundColor: style.getPropertyValue("--gm-primary"),
          borderRadius: 4,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        indexAxis,
        plugins: { legend: { display: false } },
        scales: { x: { ...axis }, y: { ...axis } },
      },
    }));
  }

  function renderCompare(shops, image, detail, remove) {
    const { el } = GM.UI;
    const root = document.getElementById("compare-content");
    if (shops.length < 2) {
      root.append(el("p", { className: "gm-notice", text: "一覧で比較したい店舗を2〜3件選択してください。" }));
      if (!shops.length) return;
    }
    const fields = [
      ["ジャンル", (shop) => shop.genre],
      ["直線距離", (shop) => Q.formatDistance(shop.distanceM)],
      ["概算徒歩時間", (shop) => "約" + shop.walkingMinutes + "分"],
      ["ディナー予算（掲載情報）", (shop) => shop.budget || shop.budgetName],
      ["営業時間", (shop) => shop.open],
      ["定休日", (shop) => shop.close],
      ...comparisonFeatures(),
    ];

    const action = (label, fn, primary) => el("button", {
      className: "gm-btn gm-btn-sm " + (primary ? "gm-btn-primary" : "gm-btn-outline"),
      text: label, on: { click: fn },
    });
    const header = shops.map((shop) =>
      el("th", { attrs: { scope: "col" } },
        image(shop),
        el("div", { text: shop.name }),
        action("解除", () => remove(shop.id)), " ",
        action("詳細", (event) => detail(shop, event.currentTarget), true),
      ));
    const body = fields.map(([label, value]) => {
      const cells = shops.map((shop) =>
        el("td", {}, el("strong", { className: "gm-mobile-name", text: shop.name }), value(shop) || "情報なし"));
      return el("tr", {}, el("th", { attrs: { scope: "row" }, text: label }), cells);
    });
    root.append(el("table", { className: "gm-comparison" },
      el("thead", {}, el("tr", {}, el("th", { text: "比較項目" }), header)),
      el("tbody", {}, body),
    ));
  }

  function comparisonFeatures() {
    const labels = {
      nonSmoking: "禁煙・喫煙",
      lunch: "ランチ",
      card: "カード",
      child: "子連れ",
      wifi: "Wi-Fi",
      parking: "駐車場",
      privateRoom: "個室",
      freeFood: "食べ放題",
    };
    const fields = [];
    for (const [key, label] of Object.entries(Q.CONDITIONS)) {
      // 禁煙と喫煙は同じ掲載情報を使うので、比較表には一度だけ表示する。
      if (key === "smoking") continue;
      fields.push([labels[key] || label, (shop) => {
        const value = Q.conditionValue(shop, key);
        if (key === "softDrinkPlan" && Q.classify(value, key) !== "yes") return "";
        return value;
      }]);
    }
    return fields;
  }

  GM.Insights = Object.freeze({ draw, select, summarize, walkingUrl, clear, renderStats, renderCompare });
})(window.GourmetMap);
