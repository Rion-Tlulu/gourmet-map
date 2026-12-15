// 検索セッション。店舗本体の複製を持たず、選択したIDを最新の結果に照合する。
(function (GM) {
  "use strict";
  const { Storage: S, Map: M, UI, Insights: I } = GM;
  const { el, icon } = UI;
  const $ = (id) => document.getElementById(id);

  GM.createDiscovery = function (state, actions) {
    let comparison = [];
    let lastId = null;
    let expiryTimer;
    let temporary = null;
    const current = () => temporary || S.getActiveLocation();

    function clearDraw() {
      lastId = null;
      $("random-dialog").close();
      $("random-choice").replaceChildren();
    }

    function reset() {
      clearTimeout(expiryTimer);
      comparison = [];
      clearDraw();
      I.clear();
      actions.hideMapPreview();
      if (UI.isOpen("shop-modal")) UI.hideModal("shop-modal");
      $("share-summary").replaceChildren();
    }

    function scheduleExpiry() {
      clearTimeout(expiryTimer);
      if (S.isDemo() || !state.result) return;
      const remaining = Date.parse(state.result.fetchedAt) + GM.Config.DATA_TTL_MS - Date.now();
      expiryTimer = setTimeout(() => actions.renderResults(false), Math.max(0, remaining + 1));
    }

    function refreshSelection(buttonsOnly = false) {
      const selected = I.select(state.filtered, comparison);
      if (comparison.length !== selected.length) {
        UI.toast("検索結果から外れた店舗を比較から除きました。", "info");
        comparison = selected.map((s) => s.id);
      }
      $("compare").querySelector("span").textContent = comparison.length + "/3";
      $("compare").setAttribute("aria-label", `店舗比較（${comparison.length}/3）`);
      $("compare").classList.toggle("gm-btn-primary", comparison.length >= 2);
      $("compare").classList.toggle("gm-btn-outline", comparison.length < 2);
      $("draw").disabled = !state.filtered.length;
      $("around").disabled = state.loading;
      document.querySelectorAll("[data-compare-id]").forEach((btn) => {
        const active = comparison.includes(btn.dataset.compareId);
        btn.classList.toggle("gm-btn-outline-primary", active);
        btn.setAttribute("aria-pressed", String(active));
        btn.replaceChildren(icon(active ? "check" : "plus"), active ? "比較に追加済み" : "比較に追加");
        btn.closest("article")?.classList.toggle("is-compared", active);
      });
      if (buttonsOnly) return;
      I.clear();
      if (state.page === "compare") {
        $("comparison-count").textContent = "（" + comparison.length + "/3）";
        $("clear-compare").disabled = !comparison.length;
        I.renderCompare(selected, actions.shopImage, actions.openShop, toggle);
      }
      if (state.page === "stats") I.renderStats(state.filtered, state.result, S.isDemo());
    }

    function toggle(id) {
      if (!actions.valid()) return actions.renderResults();
      if (comparison.includes(id)) comparison = comparison.filter((item) => item !== id);
      else if (comparison.length >= 3) return UI.toast("比較は3店舗までです。先に1店舗解除してください。", "warning");
      else if (state.filtered.some((s) => s.id === id)) comparison.push(id);
      refreshSelection();
      UI.announce("比較対象は" + comparison.length + "店舗です。");
    }

    function compareButton(shop) {
      return el("button", { className: "gm-btn gm-btn-outline gm-btn-sm",
        attrs: { type: "button", "aria-label": shop.name + "を比較対象に追加・解除" },
        dataset: { compareId: shop.id }, on: { click: () => toggle(shop.id) } });
    }

    function draw() {
      if (!actions.valid()) return actions.renderResults();
      const shop = I.draw(state.filtered, lastId);
      if (!shop) return;
      lastId = shop.id;
      $("random-choice").replaceChildren(
        icon("shuffle", "solid", "gm-state-icon"),
        el("h3", { text: "今日の候補はこのお店！" }),
        el("p", { className: "gm-help", text: "全" + state.filtered.length + "件の絞り込み結果から1件を選択" }),
        actions.shopImage(shop, "hero"), el("h3", { text: shop.name }),
        el("p", { text: (shop.genre || "情報なし") + "｜" + actions.distanceText(shop) }),
        el("p", { text: "ディナー予算：" + (shop.budget || shop.budgetName || "情報なし") }));
      $("redraw").disabled = state.filtered.length === 1;
      $("draw-note").textContent = state.filtered.length > 1
        ? "再選択では直前の店舗を除外します。追加のAPI通信は行いません。" : "現在の条件に該当するのはこの1店舗です。";
      if (!$("random-dialog").open) $("random-dialog").showModal();
    }

    async function useTemporary(place) {
      if (!S.validCoordinates(place.lat, place.lng)) throw new Error("ERR_COORD_AREA");
      temporary = { ...place, id: "temporary", label: place.label || "一時検索地点" };
      state.locationKey = null;
      if (state.page !== "results") actions.go("results");
      await actions.changeLocation();
    }

    function clearTemporary() {
      temporary = null;
    }

    function setMode(demo) {
      if (demo === S.isDemo()) return actions.go("results");
      state.statusController?.abort();
      state.locationController?.abort();
      state.locationGeneration++;
      state.serverStatus = null;
      state.serverFavoritesEnabled = false;
      state.sessionFavorites.clear();
      actions.clearError();
      M.hideRestaurants();
      M.hideLocationOverview();
      M.hideLocationPicker();
      S.setDemo(demo ? GM.Demo.initialData() : null);
      clearTemporary();
      state.locationKey = undefined;
      actions.applyAppearance();
      actions.renderSettings();
      $("maintenance-banner").hidden = true;
      $("demo-banner").hidden = !demo;
      $("demo-banner").open = false;
      document.body.classList.toggle("is-demo", demo);
      $("mode").querySelector("span").textContent = demo ? "通常に戻る" : "デモで試す";
      $("method-gps").disabled = demo;
      document.querySelector('[data-setting-target="settings-storage-title"]').hidden = demo;
      $("offline-banner").hidden = demo || navigator.onLine;
      $("backup-file").value = "";
      $("import-backup").disabled = true;
      $("backup-preview").textContent = "";
      $("location-candidates").replaceChildren();
      $("address-query").value = "";
      $("location-name").value = $("latitude").value = $("longitude").value = "";
      $("location-address").textContent = "";
      state.selectedCandidate = null;
      state.draft = null;
      for (const id of ["genre-options", "budget-options", "location-list", "preset-list"]) $(id).replaceChildren();
      for (const link of document.querySelectorAll("a[href^='https:'], a[data-external]")) {
        if (demo) {
          link.dataset.external = link.href;
          link.removeAttribute("href");
        } else if (link.dataset.external) {
          link.href = link.dataset.external;
          delete link.dataset.external;
        }
      }
      // 切替前の店舗で描画しないよう、画面遷移の前に検索状態を破棄。
      const loading = actions.changeLocation();
      actions.go("results");
      if (!demo && navigator.onLine) actions.checkStatus();
      return loading;
    }

    function bind() {
      const on = (id, handler) => $(id).addEventListener("click", (e) => actions.run(() => handler(e)));
      on("mode", () => setMode(!S.isDemo()));
      on("start-normal", () => setMode(false));
      document.querySelectorAll("[data-demo]").forEach((b) =>
        b.addEventListener("click", () => actions.run(() => setMode(true))));
      on("temporary", (e) => actions.editor(null, e.currentTarget, true));
      on("promote", (e) => actions.editor(temporary, e.currentTarget, false, true));
      on("restore-location", () => {
        clearTemporary();
        actions.go("results");
        return actions.changeLocation();
      });
      on("around", () => {
        const point = M.center();
        if (!point || state.loading) return;
        return useTemporary({ lat: point.lat, lng: point.lng, label: "地図の中心", source: "map" });
      });
      on("compare", () => comparison.length < 2
        ? UI.toast("店舗カードの「比較に追加」で2〜3店舗を選択してください。", "info")
        : actions.go("compare"));
      on("clear-compare", () => {
        comparison = [];
        actions.go("results");
      });
      on("draw", draw);
      on("redraw", draw);
      on("close-random", () => $("random-dialog").close());
      on("random-detail", () => {
        const shop = state.filtered.find((s) => s.id === lastId);
        $("random-dialog").close();
        if (shop) actions.openShop(shop, $("draw"));
      });
      document.addEventListener("click", (event) => {
        if ((S.isDemo() || !navigator.onLine) && event.target.closest("a[href^='https:']")) {
          event.preventDefault();
          UI.toast("外部リンクはオンラインの通常モードで利用できます。", "info");
        }
      }, true);
    }
    return { current, reset, bind, clearDraw, compareButton, refreshSelection, scheduleExpiry,
      isTemporary: () => Boolean(temporary), clearTemporary, useTemporary,
      demo: () => setMode(true) };
  };
})(window.GourmetMap);
