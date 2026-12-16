import { toast } from "./ui.js";
let installEvent,
  waiting,
  updating = false;
export function watchUpdates() {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    installEvent = event;
  });
  if (!navigator.serviceWorker || !window.isSecureContext) return;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (updating) location.reload();
  });
  navigator.serviceWorker
    .register("./sw.js", { scope: "./", updateViaCache: "none" })
    .then((reg) => {
      function notify(worker) {
        waiting = worker;
        toast("新しいバージョンがあります。設定のお知らせから更新できます。");
      }
      function watch() {
        const worker = reg.installing;
        worker?.addEventListener("statechange", () => {
          if (worker.state === "installed" && navigator.serviceWorker.controller) notify(worker);
        });
      }
      watch();
      reg.addEventListener("updatefound", watch);
      if (reg.waiting) notify(reg.waiting);
    })
    .catch(() => toast("オフライン起動の準備ができませんでした。"));
}
export const hasUpdate = () => Boolean(waiting);
export async function update() {
  if (!waiting) {
    const reg = await navigator.serviceWorker?.getRegistration();
    await reg?.update();
    if (!reg?.waiting) return toast("現在、適用できる更新はありません。");
    waiting = reg.waiting;
  }
  updating = true;
  waiting.postMessage("ACTIVATE");
}
export async function install() {
  if (!installEvent)
    return toast(
      "ブラウザの共有またはメニューから「ホーム画面に追加」や「アプリをインストール」を選んでください。",
    );
  await installEvent.prompt();
  installEvent = null;
}
