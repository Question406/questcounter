// Never cache board pages, files or API responses. Serve a small retry page
// only when a navigation fails, so reconnecting always reads live data.
self.addEventListener("activate", (event) =>
  event.waitUntil(self.clients.claim()),
);
self.addEventListener("fetch", (event) => {
  const req = event.request,
    url = new URL(req.url);
  if (
    req.mode !== "navigate" ||
    req.method !== "GET" ||
    url.origin !== self.location.origin ||
    url.pathname !== "/"
  )
    return;
  event.respondWith(
    fetch(req).catch(() => {
      const zh = /^zh/i.test(
        req.headers.get("Accept-Language") || self.navigator.language,
      );
      const traditional = /^zh-(TW|HK|Hant)/i.test(
        req.headers.get("Accept-Language") || self.navigator.language,
      );
      return new Response(
        `<!doctype html><html lang="${zh ? "zh" : "en"}"><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>QuestCounter</title><style>body{color-scheme:light dark;background:Canvas;color:CanvasText;font:15px system-ui;padding:18vh 10vw}a{color:#878aea}</style><h1>QuestCounter</h1><p>${zh ? (traditional ? "無法連線至看板。" : "无法连接到看板。") : "The board is offline."}</p><a href="">${zh ? (traditional ? "重新連線" : "重新连接") : "Reconnect"}</a></html>`,
        {
          headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Cache-Control": "no-store",
          },
        },
      );
    }),
  );
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const { projectId, taskId, ruleId } = event.notification.data || {};
  const url = new URL("/", self.location.origin);
  if (Number.isSafeInteger(projectId))
    url.searchParams.set("project", projectId);
  if (Number.isSafeInteger(taskId)) url.searchParams.set("task", taskId);
  else if (Number.isSafeInteger(ruleId)) {
    url.searchParams.set("view", "reminders");
    url.searchParams.set("rule", ruleId);
  }
  // Opening the target separately keeps any unsaved editor intact.
  event.waitUntil(self.clients.openWindow(url.href));
});
