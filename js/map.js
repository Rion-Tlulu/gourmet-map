/**
 * 地図表示（Leaflet + OpenStreetMap）
 *
 * - 店舗地図、登録地点の確認、地点登録用の地図を管理する。
 * - 店舗名などの外部データは DOM 要素として渡し、HTML 文字列として扱わない
 *   （bindPopup・bindTooltip に文字列を渡さないこと。XSS 対策）。
 * - 地図タイルは表示中のみ取得し、先読み・一括取得はしない（OSM タイルポリシー）。
 * 依存：config.js・storage.js・search.js・Leaflet（同梱）
 */
(function (GM) {
  "use strict";

  const C = GM.Config;

  let restaurantMap = null;
  let restaurantResizeObserver = null;
  let restaurantMarkers = null;
  let originMarker = null;
  let radiusCircle = null;
  let homeBounds = null;
  let detailMap = null;
  let overviewMap = null;
  let overviewLayers = null;

  let locationMap = null;
  let pickerMarker = null;
  let pickerCircle = null;
  let pickerSelect = null;

  /* ========================================
       01. Leaflet利用可否
    ======================================== */

  function getLeaflet() {
    if (!window.L) {
      throw new Error("ERR_MAP");
    }

    return window.L;
  }

  function isAvailable() {
    return Boolean(window.L);
  }

  /* ========================================
       02. 地図通信状態の表示
    ======================================== */

  function setMapMessage(container, message) {
    if (!container?.parentElement) return;

    const id = container.id + "-status";

    let status = document.getElementById(id);

    if (!status) {
      status = document.createElement("p");
      status.id = id;
      status.className = "gm-map-status";
      status.setAttribute("role", "status");
      container.after(status);
    }

    status.textContent = message;
    status.hidden = !message;
  }

  /* ========================================
       03. 地図タイル（閲覧時のみ取得・先読みしない）
    ======================================== */

  function addTiles(map) {
    const L = getLeaflet();

    if (GM.Storage.isDemo()) {
      map.setMaxZoom(19);
      map.setMinZoom(10);
      map.attributionControl.setPrefix(false);
      map.attributionControl.addAttribution("架空の街・模式図");
      L.tileLayer("./assets/images/demo-map.svg", { minZoom: 10, maxZoom: 19,
        tileSize: 640, maxNativeZoom: 13 }).addTo(map);
      // 駅を基準に模式図を固定して、拡大や移動でも同じ街を表示する。
      L.imageOverlay("./assets/images/demo-map.svg", L.latLng(GM.Demo.origin).toBounds(8850)).addTo(map);
      return;
    }
    const tiles = L.tileLayer(C.MAP_TILE_URL, {
      maxZoom: 19,
      // OSMタイルポリシー：帰属表示を常に表示
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>',
      crossOrigin: false,
    });

    let failed = false;

    tiles.on("loading", () => {
      failed = false;
      setMapMessage(map.getContainer(), "地図を読み込んでいます。");
    });

    tiles.on("load", () => {
      if (!failed) setMapMessage(map.getContainer(), "");
    });

    tiles.on("tileerror", () => {
      failed = true;
      setMapMessage(
        map.getContainer(),
        "地図の一部を取得できませんでした。一覧表示や座標入力をご利用ください。",
      );
    });

    tiles.addTo(map);
  }

  function setupMapA11y(map, label) {
    const container = map.getContainer();

    container.setAttribute("role", "region");
    container.setAttribute("aria-label", label);
  }

  /* ========================================
       04. マーカー
    ======================================== */

  function iconNode(name, extraClass) {
    const node = document.createElement("span");

    node.className = "gm-marker " + extraClass;

    const icon = document.createElement("i");

    icon.textContent = name === "heart" ? "♥" : "";
    icon.setAttribute("aria-hidden", "true");

    node.append(icon);

    return node;
  }

  // お気に入りは色だけでなく形（ハート）でも区別（MAP-03）
  function createShopIcon(isFavorite, number) {
    const L = getLeaflet();

    const pin = isFavorite ? iconNode("heart", "gm-marker-favorite") : iconNode("utensils", "gm-marker-shop");
    if (number && !isFavorite) {
      const label = document.createElement("strong");
      label.textContent = String(number);
      pin.replaceChildren(label);
    }
    return L.divIcon({
      className: "gm-marker-wrapper",
      html: pin,
      iconSize: [36, 36],
      iconAnchor: [18, 36],
      popupAnchor: [0, -32],
    });
  }

  function createOriginIcon(source) {
    const L = getLeaflet();

    return L.divIcon({
      className: "gm-marker-wrapper",
      html: iconNode(source === "station" ? "train-subway" : "location-dot", "gm-marker-origin"),
      iconSize: [40, 40],
      iconAnchor: [20, 40],
    });
  }

  /* ========================================
       05. 店舗ポップアップ
    ======================================== */

  function createPopup(shop, onSelect) {
    const popup = document.createElement("div");
    popup.className = "gm-popup";

    const title = document.createElement("strong");
    title.textContent = shop.name || "店舗名なし";

    const genre = document.createElement("p");
    genre.textContent = shop.genre || "ジャンル情報なし";

    const distance = document.createElement("p");
    distance.textContent =
      GM.Search.formatDistance(shop.distanceM) +
      (Number.isFinite(shop.walkingMinutes)
        ? `（徒歩約${shop.walkingMinutes}分・目安）`
        : "");

    const details = document.createElement("button");
    details.type = "button";
    details.className = "gm-btn gm-btn-primary gm-btn-sm";
    details.textContent = "店舗詳細を見る";

    details.addEventListener("click", () => {
      onSelect(shop, details);
    });

    popup.append(title, genre, distance, details);

    return popup;
  }

  /* ========================================
       06. 店舗地図
    ======================================== */

  function initializeRestaurantMap(location) {
    if (restaurantMap) {
      return restaurantMap;
    }

    const L = getLeaflet();

    restaurantMap = L.map("restaurant-map", {
      zoomControl: true,
      zoomAnimation: false,
      zoomSnap: 0.25,
      scrollWheelZoom: false,
      keyboard: true,
    }).setView([location.lat, location.lng], C.MAP_ZOOM);

    setupMapA11y(restaurantMap, "店舗地図");
    restaurantMap.on("moveend", ({ target }) => {
      // リサイズ直後の画面遷移では、破棄した地図のイベントが遅れて届く。
      if (target !== restaurantMap) return;
      const moved = originMarker && restaurantMap.getCenter().distanceTo(originMarker.getLatLng()) > 15;
      const around = document.getElementById("around");
      if (around) around.hidden = !moved && !around.hasAttribute("data-always");
      target.getContainer().classList.toggle("is-moved", Boolean(moved));
    });
    document.getElementById("map-toolbar").append(
      restaurantMap.zoomControl.getContainer(),
      addRecenterControl(restaurantMap).getContainer(),
    );
    if (typeof ResizeObserver === "function") {
      restaurantResizeObserver = new ResizeObserver(() => {
        restaurantMap?.invalidateSize({ debounceMoveend: true });
      });
      restaurantResizeObserver.observe(restaurantMap.getContainer());
    }

    addTiles(restaurantMap);

    // クラスタリングで描画負荷を軽減（PER-04）
    restaurantMarkers =
      typeof L.markerClusterGroup === "function"
        ? L.markerClusterGroup({
            animate: false,
            maxClusterRadius: 39,
            spiderfyOnMaxZoom: true,
            showCoverageOnHover: false,
          })
        : L.layerGroup();

    restaurantMarkers.addTo(restaurantMap);

    return restaurantMap;
  }

  // 登録地点（距離フィルターの円）を中心に戻すボタン
  function addRecenterControl(map) {
    const L = getLeaflet();

    const Recenter = L.Control.extend({
      options: { position: "bottomright" },

      onAdd() {
        const bar = L.DomUtil.create("div", "gm-recenter-control");
        const button = L.DomUtil.create("button", "gm-recenter gm-btn gm-btn-outline-primary gm-btn-sm", bar);
        button.type = "button";
        const icon = L.DomUtil.create("i", "fa-solid fa-location-crosshairs", button);
        icon.setAttribute("aria-hidden", "true");
        button.setAttribute("aria-label", "中心に戻す");
        const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        const use = document.createElementNS(svg.namespaceURI, "use");
        svg.classList.add("icon");
        svg.setAttribute("viewBox", "0 0 24 24");
        use.setAttribute("href", "./assets/vendor/icons.svg#locate-fixed");
        svg.append(use);
        button.append(svg);

        L.DomEvent.disableClickPropagation(bar);

        L.DomEvent.on(button, "click", (event) => {
          L.DomEvent.preventDefault(event);

          if (homeBounds || radiusCircle) {
            map.fitBounds(homeBounds || radiusCircle.getBounds(), { padding: [24, 24], animate: false });
          }
        });

        return bar;
      },
    });

    return new Recenter().addTo(map);
  }

  function showRestaurants(location, shops, radiusM, favoriteIds, onSelect, fit = true, onPreview = null, diagramIndex = null) {
    if (!location) {
      throw new Error("ERR_LOCATION");
    }

    const L = getLeaflet();

    const map = initializeRestaurantMap(location);

    restaurantMarkers.clearLayers();

    originMarker?.remove();
    radiusCircle?.remove();

    const center = [location.lat, location.lng];

    // 登録地点は店舗と別のマーカー（MAP-02）
    originMarker = L.marker(center, {
      icon: createOriginIcon(location.source),
      title: "検索起点：" + location.label,
      alt: "検索起点：" + location.label,
      keyboard: true,
      zIndexOffset: 1000,
    }).addTo(map);

    const originLabel = document.createElement("span");
    originLabel.textContent = location.label;

    originMarker.bindTooltip(originLabel, {
      permanent: false,
      direction: "bottom",
      offset: [0, 4],
      className: "gm-origin-tooltip",
    });

    // 距離フィルターの円
    radiusCircle = searchCircle(center, radiusM).addTo(map);

    const favorites = new Set(favoriteIds);

    const markers = [];

    for (const shop of shops) {
      if (
        !Number.isFinite(shop.lat) ||
        !Number.isFinite(shop.lng) ||
        Math.abs(shop.lat) > 90 ||
        Math.abs(shop.lng) > 180
      ) {
        continue;
      }

      const isFavorite = favorites.has(shop.id);

      // デモ一覧の模式図では、画面内のカードに対応する2本のピンを離して描く。
      // 店舗地図や通常検索の位置、距離・集計の計算には元の座標を使う。
      let position = [shop.lat, shop.lng];
      if (diagramIndex !== null) {
        const point = map.project(center, 15);
        const scale = map.project(L.latLng(center).toBounds(radiusM * 2).getNorthEast(), 15).x - point.x;
        position = map.unproject(point.add(markers.length ? [scale*.53, -scale*.27] : [-scale*.66, scale*.38]),15);
      }
      const marker = L.marker(position, {
        icon: createShopIcon(isFavorite, (diagramIndex || 0) + markers.length + 1),
        title: shop.name,
        alt: shop.name + (isFavorite ? "（お気に入り）" : ""),
        keyboard: true,
      });

      // プレビューカードがある場合はマーカー選択でカード表示、ない場合はポップアップ
      if (typeof onPreview === "function") {
        marker.on("click", () => onPreview(shop));
      } else {
        marker.bindPopup(createPopup(shop, onSelect));
      }

      markers.push(marker);
    }

    if (typeof restaurantMarkers.addLayers === "function") {
      restaurantMarkers.addLayers(markers);
    } else {
      markers.forEach((marker) => restaurantMarkers.addLayer(marker));
    }

    map.invalidateSize();

    // 初期表示は「登録地点＋表示中の店舗」が収まる範囲（検索円の内側）に合わせる。
    // 近い100件が狭い範囲に集まる地域でも、円全体を表示してピンが重なりすぎないようにする。
    homeBounds = radiusCircle.getBounds();

    if (markers.length && !GM.Storage.isDemo()) {
      const shopBounds = L.latLngBounds([center, ...markers.map((marker) => marker.getLatLng())]).pad(0.12);

      if (homeBounds.contains(shopBounds)) {
        homeBounds = shopBounds;
      }
    }

    if (fit) {
      map.fitBounds(homeBounds, {
        padding: diagramIndex !== null ? [0, 0] : [24, 24],
        animate: false,
      });
    }
  }

  function hideRestaurants() {
    if (!restaurantMap) return;

    document.getElementById("around").hidden = true;
    restaurantResizeObserver?.disconnect();
    restaurantResizeObserver = null;
    setMapMessage(restaurantMap.getContainer(), "");

    restaurantMap.remove();

    restaurantMap = null;
    restaurantMarkers = null;
    originMarker = null;
    radiusCircle = null;
    homeBounds = null;
  }

  /* ========================================
       07. 地点選択用地図（LOC-05）
    ======================================== */

  function showLocationPicker(center, onSelect) {
    const L = getLeaflet();

    if (!GM.Storage.validCoordinates(center.lat, center.lng)) {
      throw new Error("ERR_LOCATION");
    }

    if (locationMap) {
      pickerSelect = onSelect;
      setPickerPosition(center.lat, center.lng, true);
      locationMap.invalidateSize();
      return;
    }

    pickerSelect = onSelect;

    locationMap = L.map("location-map", {
      scrollWheelZoom: false,
      keyboard: true,
    }).setView([center.lat, center.lng], C.MAP_ZOOM - 1);

    setupMapA11y(locationMap, "地点選択地図。地図をクリックするかマーカーを移動して地点を選択");

    addTiles(locationMap);

    pickerMarker = L.marker([center.lat, center.lng], {
      draggable: true,
      keyboard: true,
      icon: createOriginIcon(),
      title: "選択中の地点（ドラッグで移動）",
      alt: "選択中の地点",
      autoPan: true,
    }).addTo(locationMap);

    // 半径3kmの確認用の円
    pickerCircle = L.circle([center.lat, center.lng], {
      radius: C.MAX_RADIUS_M,
      color: "#c2410c",
      fillColor: "#f97316",
      fillOpacity: 0.08,
      weight: 2,
      dashArray: "6 6",
      interactive: false,
    }).addTo(locationMap);

    function selectPosition(lat, lng) {
      const roundedLat = Math.round(lat * 1e6) / 1e6;
      const roundedLng = Math.round(lng * 1e6) / 1e6;

      if (!GM.Storage.validCoordinates(roundedLat, roundedLng)) {
        const current = pickerCircle.getLatLng();

        pickerMarker.setLatLng(current);

        setMapMessage(
          locationMap.getContainer(),
          "日本国内の範囲で地点を選択してください。",
        );

        return;
      }

      setMapMessage(locationMap.getContainer(), "");

      setPickerPosition(roundedLat, roundedLng, false);

      pickerSelect?.({
        lat: roundedLat,
        lng: roundedLng,
        source: "map",
      });
    }

    locationMap.on("click", (event) => {
      selectPosition(event.latlng.lat, event.latlng.lng);
    });

    pickerMarker.on("dragend", () => {
      const position = pickerMarker.getLatLng();
      selectPosition(position.lat, position.lng);
    });

    locationMap.invalidateSize();

    locationMap.fitBounds(pickerCircle.getBounds(), {
      padding: [8, 8],
      animate: false,
    });
  }

  // 座標入力・候補選択に合わせてマーカーを移動
  function setPickerPosition(lat, lng, recenter = true) {
    if (!locationMap || !GM.Storage.validCoordinates(lat, lng)) return;

    pickerMarker.setLatLng([lat, lng]);
    pickerCircle.setLatLng([lat, lng]);

    if (recenter) {
      locationMap.fitBounds(pickerCircle.getBounds(), {
        padding: [8, 8],
        animate: false,
      });
    }
  }

  function hideLocationPicker() {
    if (!locationMap) return;

    setMapMessage(locationMap.getContainer(), "");

    locationMap.remove();

    locationMap = null;
    pickerMarker = null;
    pickerCircle = null;
    pickerSelect = null;
  }

  function searchCircle(center, radius) {
    return getLeaflet().circle(center, {
      radius,
      color: "#c34318",
      fillColor: "#f59a47",
      fillOpacity: GM.Storage.isDemo() ? 0.015 : 0.09,
      dashArray: "7 5",
      weight: 2,
      interactive: false,
    });
  }

  function hideDetail() {
    if (detailMap) {
      setMapMessage(detailMap.getContainer(), "");
      detailMap.remove();
      detailMap = null;
    }
    const node = document.getElementById("detail-map");
    if (node) node.hidden = true;
  }

  function showDetail(origin, shop) {
    hideDetail();
    if (![origin, shop].every((p) => p && GM.Storage.validCoordinates(p.lat, p.lng))) return;
    const L = getLeaflet();
    const container = document.getElementById("detail-map");
    container.hidden = false;
    detailMap = L.map(container, { scrollWheelZoom: false, zoomSnap: 0.25 });
    detailMap.zoomControl.setPosition("bottomright");
    setupMapA11y(detailMap, "検索起点と店舗の位置");
    addTiles(detailMap);
    const start = [origin.lat, origin.lng];
    const end = [shop.lat, shop.lng];
    const map = detailMap;
    L.polyline([start, end], {
      color: "#793721", dashArray: "4 7", weight: 3, interactive: false,
    }).addTo(map);
    // 近接する2地点でもラベルが重ならないよう、北側を上、南側を下に出す。
    const mark = (point, label, title, type, above) => {
      const tag = document.createElement("b");
      tag.className = "stop-" + type;
      tag.textContent = label;
      const pin = L.divIcon({
        className: "stop-pin " + (above ? "above" : "below"),
        html: tag, iconSize: [54, 34], iconAnchor: [27, above ? 34 : 0],
      });
      L.marker(point, { icon: pin, title: label + " " + title, interactive: false }).addTo(map);
    };
    mark(start, "出発", origin.label, "start", origin.lat >= shop.lat);
    mark(end, "店舗", shop.name, "end", origin.lat < shop.lat);
    const fit = () => map.fitBounds([start, end], {
      paddingTopLeft: [40, 47],
      paddingBottomRight: [85, 57],
      maxZoom: GM.Storage.isDemo() ? 15.5 : 17,
      animate: false,
    });
    const reset = document.createElement("button");
    reset.type = "button";
    reset.className = "stop-reset";
    reset.textContent = "両地点を表示";
    reset.onclick = fit;
    container.parentElement.querySelector(".shop-map-caption").append(reset);
    map.on("resize", fit);
    fit();
  }

  function showLocationOverview(location, resetView, radius = C.MAX_RADIUS_M) {
    const L = getLeaflet();
    const center = [location.lat, location.lng];

    if (!overviewMap) {
      overviewMap = L.map("location-overview-map", { scrollWheelZoom: false })
        .setView(center, C.MAP_ZOOM);
      overviewMap.zoomControl.setPosition("bottomright");
      setupMapA11y(overviewMap, "選択中の登録地点");
      addTiles(overviewMap);
      overviewLayers = L.layerGroup().addTo(overviewMap);
    }

    overviewLayers.clearLayers();
    const circle = searchCircle(center, radius).addTo(overviewLayers);
    const marker = L.marker(center, { icon: createOriginIcon(location.source), title: location.label });
    const label = document.createElement("span");
    label.textContent = location.label;
    marker.bindTooltip(label, {
      permanent: true, direction: "bottom", offset: [0, 4], className: "gm-origin-tooltip",
    }).addTo(overviewLayers);
    overviewMap.invalidateSize();
    if (resetView) overviewMap.fitBounds(circle.getBounds(), { padding: [14, 14], animate: false });
  }

  function hideLocationOverview() {
    if (!overviewMap) return;
    setMapMessage(overviewMap.getContainer(), "");
    overviewMap.remove();
    overviewMap = null;
    overviewLayers = null;
  }

  function invalidate() {
    restaurantMap?.invalidateSize();
    locationMap?.invalidateSize();
    overviewMap?.invalidateSize();
  }

  /* ========================================
       08. 公開関数
    ======================================== */

  GM.Map = Object.freeze({
    showDetail, hideDetail,
    center: () => restaurantMap?.getCenter(),
    isAvailable,
    showRestaurants,
    hideRestaurants,
    showLocationPicker,
    setPickerPosition,
    hideLocationPicker,
    showLocationOverview,
    hideLocationOverview,
    invalidate,
  });
})(window.GourmetMap);
