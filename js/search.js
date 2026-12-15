/**
 * 店舗の取得・距離計算・絞り込み・並び替え（画面に依存しない処理）
 *
 * - 店舗検索は登録地点から近い順に最大100件を1回だけ取得する（API-01〜06）。
 * - 絞り込みは取得済みの店舗のみを対象にし、追加の通信は行わない（SR-09）。
 * - 設備条件は自由記述を「あり／なし／不明」に分類し、不明は条件に合致させない（SR-07）。
 * 依存：config.js・api.js
 */
(function (GM) {
  "use strict";

  const C = GM.Config;

  // 詳細条件（SR-06）。キーは保存データでも使用するため変更しない
  const CONDITIONS = Object.freeze({
    lunch: "ランチあり",
    card: "カード可",
    parking: "駐車場あり",
    nonSmoking: "禁煙席あり",
    smoking: "喫煙可",
    barrierFree: "バリアフリー",
    privateRoom: "個室あり",
    wifi: "Wi-Fiあり",
    child: "お子様連れOK",
    freeFood: "食べ放題あり",
    softDrinkPlan: "ノンアルコール飲料プラン",
    tatami: "座敷",
    horigotatsu: "掘りごたつ",
    pet: "ペット同伴",
    english: "英語メニュー",
    openAir: "オープンエア",
  });

  // 条件名と店舗データの項目名が異なるのは、喫煙と飲料プランのみ。
  const CONDITION_FIELDS = Object.freeze({
    ...Object.fromEntries(Object.keys(CONDITIONS).map((key) => [key, key])),
    smoking: "nonSmoking",
    softDrinkPlan: "freeDrink",
  });

  /* ====================================
       01. 距離計算（SR-01／SR-02）
    ==================================== */

  function toRadians(value) {
    return (value * Math.PI) / 180;
  }

  // ハーバーサイン公式。丸め前の値を返す
  function distance(lat1, lng1, lat2, lng2) {
    if (
      ![lat1, lng1, lat2, lng2].every(Number.isFinite) ||
      Math.abs(lat1) > 90 ||
      Math.abs(lat2) > 90 ||
      Math.abs(lng1) > 180 ||
      Math.abs(lng2) > 180
    ) {
      throw new Error("ERR_LOCATION");
    }

    const dLat = toRadians(lat2 - lat1);
    const dLng = toRadians(lng2 - lng1);

    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRadians(lat1)) *
        Math.cos(toRadians(lat2)) *
        Math.sin(dLng / 2) ** 2;

    const safeA = Math.max(0, Math.min(1, a));

    return (
      C.EARTH_RADIUS_M * 2 * Math.atan2(Math.sqrt(safeA), Math.sqrt(1 - safeA))
    );
  }

  // 概算徒歩時間＝直線距離÷80m/分 を切り上げ
  function walkingMinutes(distanceM) {
    if (!Number.isFinite(distanceM) || distanceM < 0) return null;

    return Math.max(1, Math.ceil(distanceM / C.WALK_SPEED_M_PER_MIN));
  }

  function formatDistance(distanceM) {
    if (!Number.isFinite(distanceM)) {
      return "距離情報なし";
    }

    if (distanceM < 1000) {
      return `${Math.round(distanceM)}m`;
    }

    // 1.0km → 1km、1.5km → 1.5km
    const text = (distanceM / 1000).toFixed(1);

    return `${text.endsWith(".0") ? text.slice(0, -2) : text}km`;
  }

  /**
   * 営業時間の原文を読みやすく整形する（表示専用。文言は変えず区切りだけを補う）
   * - API の原文は「11:30～14:0017:30～23:00」のように時間帯が連結される場合があるため、
   *   時刻の直後に別の時刻が続く箇所へ「、」を入れる。
   * - 「…）祝前日: 」「…20:00土、日」のように次の曜日区分が続く箇所で改行する。
   */
  function formatOpenHours(text) {
    if (typeof text !== "string") {
      return "";
    }

    return text
      .replace(/(\d{1,2}:\d{2})(?=翌?\d{1,2}:\d{2})/g, "$1、")
      .replace(/([）)]|\d:\d{2})[ \u3000]*(?=[月火水木金土日祝](?:[～〜、・:：]|曜|前日|日))/g, "$1\n")
      .trim();
  }

  function withDistance(shop, location) {
    if (
      !location ||
      !Number.isFinite(shop.lat) ||
      !Number.isFinite(shop.lng) ||
      Math.abs(shop.lat) > 90 ||
      Math.abs(shop.lng) > 180
    ) {
      return {
        ...shop,
        distanceM: null,
        walkingMinutes: null,
      };
    }

    const distanceM = distance(location.lat, location.lng, shop.lat, shop.lng);

    return {
      ...shop,
      distanceM,
      walkingMinutes: walkingMinutes(distanceM),
    };
  }

  /* ====================================
       02. 店舗取得（近い順に最大100件・重複排除）
    ==================================== */

  /**
   * 登録地点から近い順に最大100件を1回の呼び出しで取得する
   * （ホットペッパーは位置検索時に距離順で返すため、近い100件になる）
   *
   * complete：単回取得が正常に完了した（SYS-03。全掲載店舗の網羅ではない）
   * limited ：API総件数が100件を超え、近い順の100件で上限に達した（正常）
   */
  async function fetchNearby(location, options = {}) {
    if (options.signal?.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }

    const failed = (errorCode, requestId = null) => ({
      shops: [],
      received: 0,
      total: null,
      complete: false,
      limited: false,
      fetchedAt: null,
      errorCode,
      requestId,
    });

    let result;

    try {
      result = await GM.Api.request(
        "search",
        {
          lat: location.lat,
          lng: location.lng,
          force: options.force === true,
        },
        options,
      );
    } catch (error) {
      if (error.name === "AbortError") {
        throw error;
      }

      return failed(error.message, error.requestId || null);
    }

    if (
      !result ||
      !Array.isArray(result.shops) ||
      !Number.isInteger(result.total) ||
      result.total < 0 ||
      !Number.isFinite(Date.parse(result.fetchedAt))
    ) {
      return failed("ERR_API");
    }

    // 店舗IDで重複排除
    const shops = new Map();

    for (const shop of result.shops.slice(0, C.MAX_SHOPS)) {
      if (shop && typeof shop.id === "string" && shop.id && !shops.has(shop.id)) {
        shops.set(shop.id, withDistance(shop, location));
      }
    }

    const received = shops.size;
    const total = result.total;
    const expected = Math.min(total, C.MAX_SHOPS);

    options.onProgress?.({ received, total: expected });

    // 取得後に直線距離で3,000m以下を対象にする
    const nearby = [...shops.values()].filter(
      (shop) => Number.isFinite(shop.distanceM) && shop.distanceM <= C.MAX_RADIUS_M,
    );

    // 想定件数に届かない・サーバーが不完全と判定した場合は部分取得（欠損）
    const missing = received < expected || result.complete === false;

    return {
      shops: nearby,
      received,
      total,
      complete: !missing,
      limited: total > C.MAX_SHOPS,
      fetchedAt: result.fetchedAt,
      errorCode: missing ? "ERR_PARTIAL" : null,
      requestId: null,
    };
  }

  /* ====================================
       03. 文字列正規化
    ==================================== */

  // NFKC → 小文字 → カタカナをひらがなへ → 空白除去
  function normalize(value) {
    return String(value ?? "")
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[ァ-ヶ]/g, (character) =>
        String.fromCharCode(character.charCodeAt(0) - 0x60),
      )
      .replace(/\s+/g, "")
      .trim();
  }

  /* ====================================
       04. ジャンル（SR-04）
    ==================================== */

  function getGenres(shops) {
    return [...new Set(shops.map((shop) => shop.genre).filter(Boolean))].sort(
      (a, b) => a.localeCompare(b, "ja"),
    );
  }

  /* ====================================
       05. 設備条件判定（SR-07）
       自由記述を yes / no / unknown に分類する。
       unknown は指定条件に合致させない。
    ==================================== */

  const AMBIGUOUS = /要相談|要確認|要問合|問い合わせ|問合せ|未確認|不明|条件付|曜日による|時期による|要予約|事前|のみ|限定|場合|条件|応相談|要連絡|に限|要問|相談|確認が必要|別途|ただし|除く|制限|によって|次第/;

  function headOf(text) {
    // 「あり ：提携駐車場あり」→「あり」
    return text.split(/[:：(（/／、,]/)[0].trim();
  }

  function classify(value, condition) {
    const text = normalize(value);

    if (!text) {
      return "unknown";
    }

    const head = headOf(text);
    if (AMBIGUOUS.test(text)) return "unknown";
    if (["tatami", "horigotatsu", "pet", "english", "openAir"].includes(condition)) {
      if (/なし|無し|不可|非対応|できません|お断り|禁止|ng/.test(text)) return "no";
      return /^(?:ぺっと同伴|同伴|英語めにゅー|おーぷんえあ|座敷|掘りごたつ)?(?:あり|有り|有|可|利用可|対応|対応可|ok|歓迎|可能|利用可能)[。!]*$/.test(text)
        ? "yes" : "unknown";
    }

    // 禁煙・喫煙情報
    if (condition === "nonSmoking") {
      if (/禁煙席なし|全面喫煙|全席喫煙/.test(text)) return "no";

      if (/^(全面禁煙|全席禁煙|一部禁煙|禁煙席あり|分煙)/.test(text)) {
        return "yes";
      }

      return "unknown";
    }

    if (condition === "smoking") {
      if (/^(全面禁煙|全席禁煙|喫煙不可|喫煙禁止)/.test(text)) return "no";
      if (/^(全面喫煙可|全席喫煙可|喫煙可|分煙|一部禁煙)/.test(text) && !AMBIGUOUS.test(text)) return "yes";
      return "unknown";
    }

    // お子様連れ対応
    if (condition === "child") {
      if (/不可|お断り|ng/.test(text)) return "no";

      if (/^お子様連れ(歓迎|ok|可)/.test(text) || head === "あり") {
        return AMBIGUOUS.test(text) ? "unknown" : "yes";
      }

      return "unknown";
    }

    // 非アルコール提供が明示された飲料プランのみ肯定
    if (condition === "softDrinkPlan") {
      if (/なし|無し|不可|非対応|除外|ありません/.test(text)) return "no";

      // normalize() でカタカナはひらがなに変換済み
      if (/そふとどりんく|のんある/.test(text)) {
        return "yes";
      }

      return "unknown";
    }

    // 一般設備条件
    if (/^(なし|無し|無|不可|利用不可|非対応|利用できません)$/.test(head)) {
      return "no";
    }

    if (/^(あり|有り|有|利用可|対応可|可|ok|対応)$/.test(head)) {
      return AMBIGUOUS.test(text) ? "unknown" : "yes";
    }

    return "unknown";
  }

  function conditionValue(shop, condition) {
    return shop[CONDITION_FIELDS[condition]];
  }

  /* ====================================
       06. 絞り込み・並び替え（SR-07／SR-08）
    ==================================== */

  const collator = new Intl.Collator("ja");

  function radius(filters) {
    if (filters.rangeMode !== "walk") return filters.radiusM;
    return filters.walkMinutes ? filters.walkMinutes * C.WALK_SPEED_M_PER_MIN : C.MAX_RADIUS_M;
  }

  function rangeText(filters) {
    if (filters.rangeMode !== "walk") return formatDistance(radius(filters)) + "以内";
    return filters.walkMinutes ? "概算徒歩" + filters.walkMinutes + "分以内" : "概算徒歩・指定なし";
  }

  function budgets(shops) {
    const items = new Map();
    for (const { budgetCode: code, budgetName: name } of shops) {
      if (code && name) items.set(code, { code, name });
    }
    return [...items.values()].sort((a, b) => a.code.localeCompare(b.code));
  }

  function hasCondition(shop, key) {
    return classify(conditionValue(shop, key), key) === "yes";
  }

  // 全店舗に共通の条件は、絞り込みの開始時に一度だけ準備する。
  function createMatcher(filters, favoriteIds) {
    const keyword = normalize(filters.keyword);
    const maxDistance = radius(filters);
    const favorites = new Set(favoriteIds);
    const budgets = new Set(filters.budgets?.map((item) => item.code));

    return (shop) => {
      if (!Number.isFinite(shop.distanceM) || shop.distanceM > maxDistance) return false;
      if (filters.favoriteOnly && !favorites.has(shop.id)) return false;

      // ジャンルと予算は各グループ内でOR。ジャンルの null は全選択、空配列は0件。
      if (filters.genreNames !== null && !filters.genreNames.includes(shop.genre)) return false;
      if (budgets.size && (!shop.budgetName || !budgets.has(shop.budgetCode))) return false;

      if (keyword && !normalize(shop.name).includes(keyword) && !normalize(shop.nameKana).includes(keyword)) {
        return false;
      }
      return filters.conditions.every((key) => hasCondition(shop, key));
    };
  }

  function sortShops(shops, sort) {
    return shops.sort((a, b) => {
      let value;

      switch (sort) {
        case "distanceDesc":
          value = b.distanceM - a.distanceM;
          break;

        case "nameAsc":
          value = collator.compare(a.nameKana || a.name, b.nameKana || b.name);
          break;

        case "nameDesc":
          value = collator.compare(b.nameKana || b.name, a.nameKana || a.name);
          break;

        default:
          value = a.distanceM - b.distanceM;
      }

      // 同値時は店舗IDで安定化
      return value || a.id.localeCompare(b.id);
    });
  }

  function filter(shops, filters, favoriteIds = []) {
    const result = shops.filter(createMatcher(filters, favoriteIds));
    return sortShops(result, filters.sort);
  }

  // ジャンルは複数選択できるので、ジャンル以外の条件で絞り込んでから数える。
  function genreCounts(shops, filters, favoriteIds = []) {
    const matches = createMatcher({ ...filters, genreNames: null }, favoriteIds);
    const counts = new Map();
    for (const shop of shops) {
      if (!shop.genre || !matches(shop)) continue;
      counts.set(shop.genre, (counts.get(shop.genre) || 0) + 1);
    }
    return counts;
  }

  // 設備はAND条件。現在の該当店舗のうち、追加の条件を満たす店舗だけを数える。
  function conditionCounts(shops, filters, favoriteIds = []) {
    const matched = shops.filter(createMatcher(filters, favoriteIds));
    const counts = new Map();
    for (const key of Object.keys(CONDITIONS)) {
      const count = filters.conditions.includes(key)
        ? matched.length
        : matched.filter((shop) => hasCondition(shop, key)).length;
      counts.set(key, count);
    }
    return counts;
  }

  /* ====================================
       07. 条件の要約
    ==================================== */

  function isDefaultFilters(filters) {
    return countActiveFilters(filters) === 0;
  }

  function countActiveFilters(filters) {
    return (
      (filters.keyword ? 1 : 0) +
      (filters.rangeMode === "walk" || filters.radiusM !== C.MAX_RADIUS_M ? 1 : 0) +
      (filters.budgets?.length ? 1 : 0) +
      (filters.genreNames !== null ? 1 : 0) +
      filters.conditions.length +
      (filters.favoriteOnly ? 1 : 0)
    );
  }

  // 条件を表示用の短い文字列の配列で返す（距離・ジャンル・店名・設備・お気に入りの順）
  function filterParts(filters) {
    const descriptions = [rangeText(filters)];
    if (filters.budgets?.length) descriptions.push("ディナー予算 " + filters.budgets.map((b) => b.name).join("・"));

    if (filters.genreNames === null) {
      descriptions.push("全ジャンル");
    } else if (filters.genreNames.length === 0) {
      descriptions.push("ジャンル未選択");
    } else {
      descriptions.push(filters.genreNames.join("・"));
    }

    if (filters.keyword) {
      descriptions.push(`店名：${filters.keyword}`);
    }

    for (const condition of filters.conditions) {
      if (CONDITIONS[condition]) {
        descriptions.push(CONDITIONS[condition]);
      }
    }

    if (filters.favoriteOnly) {
      descriptions.push("お気に入りのみ");
    }

    return descriptions;
  }

  function describeFilters(filters) {
    return filterParts(filters).join(" / ");
  }

  /* ====================================
       08. お気に入り店舗取得（FAV-02）
    ==================================== */

  async function fetchFavorites(location, ids, options = {}) {
    const shops = [];
    const missingIds = [];
    const failedIds = [];

    let errorCode = null;

    for (let i = 0; i < ids.length; i += 20) {
      const batch = ids.slice(i, i + 20);

      try {
        const result = await GM.Api.request("favorites", { ids: batch }, options);
        if (!Array.isArray(result?.shops) || !Array.isArray(result.missingIds)) {
          throw new Error("ERR_API");
        }

        shops.push(...result.shops.map((shop) => withDistance(shop, location)));

        missingIds.push(...result.missingIds);
      } catch (error) {
        if (error.name === "AbortError") {
          throw error;
        }

        errorCode = error.message;

        failedIds.push(...ids.slice(i));

        break;
      }

      if (i + 20 < ids.length) {
        await GM.Api.wait(C.PAGE_INTERVAL_MS, options.signal);
      }
    }

    return {
      shops,
      missingIds,
      failedIds,
      errorCode,
      fetchedAt: new Date().toISOString(),
    };
  }

  GM.Search = Object.freeze({
    radius, rangeText, budgets,
    CONDITIONS,
    CONDITION_FIELDS,
    distance,
    walkingMinutes,
    formatDistance,
    formatOpenHours,
    withDistance,
    fetchNearby,
    normalize,
    getGenres,
    classify,
    conditionValue,
    sortShops,
    filter,
    genreCounts,
    conditionCounts,
    isDefaultFilters,
    countActiveFilters,
    describeFilters,
    filterParts,
    fetchFavorites,
  });
})(window.GourmetMap);
