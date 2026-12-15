// 初回インストールでは再読込しない。更新待機中の版だけを明示操作で有効化する。
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const status = $("sw-status");
  let installEvent;
  let waiting;
  let updating = false;

  function connection() {
    $("network-status").textContent = navigator.onLine ? "オンラインで利用中" : "オフラインで利用中";
  }
  connection();
  window.addEventListener("online", connection);
  window.addEventListener("offline", connection);
  $("reconnect").onclick = () => {
    connection();
    if (navigator.onLine) location.reload();
    else $("network-status").textContent = "接続できません。ネットワーク設定をご確認ください。";
  };
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    installEvent = event;
    $("install").hidden = false;
  });
  $("install").onclick = async () => {
    $("install").hidden = true;
    await installEvent?.prompt();
    installEvent = null;
  };

  if (!("serviceWorker" in navigator) || !window.isSecureContext) return;
  function notify(worker) {
    waiting = worker;
    status.textContent = "新しいバージョンがあります。更新すると再読み込みします。保存した地点・設定は維持されます。";
    $("update-ready").hidden = $("update-now").hidden = false;
  }
  $("update-later").onclick = () => { $("update-ready").hidden = true; };
  $("update-now").onclick = () => {
    if (!waiting) return;
    updating = true;
    waiting.postMessage("ACTIVATE");
  };
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (updating) location.reload();
  });
  navigator.serviceWorker.register("./sw.js", { scope: "./", updateViaCache: "none" }).then((registration) => {
    function watch() {
      const worker = registration.installing;
      if (!worker) return;
      worker.addEventListener("statechange", () => {
        if (worker.state === "installed" && navigator.serviceWorker.controller) notify(worker);
        if (worker.state === "redundant") status.textContent = "更新に失敗しました。接続後に再読み込みしてください。";
      });
    }
    watch();
    registration.addEventListener("updatefound", watch);
    if (registration.waiting) notify(registration.waiting);
    navigator.serviceWorker.ready.then(() => {
      if (!waiting) status.textContent = "オフライン起動の準備ができました。";
    });
  }).catch(() => {
    status.textContent = "オフライン起動の準備ができませんでした。オンラインでご利用ください。";
  });
})();
