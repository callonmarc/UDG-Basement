self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let note = {};
  try {
    note = event.data.json();
  } catch {
    /* still show something: phones drop apps that get a push and stay silent */
  }
  event.waitUntil(
    self.registration.showNotification(note.title || "UDG", {
      body: note.body || "Something new for you.",
      icon: "/icon-192.png",
      badge: "/badge.png",
      data: { url: note.url || "/inbox" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/inbox", self.location.origin);
  if (url.origin !== self.location.origin) return;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (windows) => {
      // Leave the studio alone: moving that page would throw away an unposted clip.
      const open = windows.find((client) => !new URL(client.url).pathname.startsWith("/studio"));
      if (open) {
        const moved = await open.navigate(url.href).catch(() => null);
        if (moved) return moved.focus();
      }
      return self.clients.openWindow(url.href);
    }),
  );
});
