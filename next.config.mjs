import withPWAInit from "@ducanh2912/next-pwa";

const withPWA = withPWAInit({
  dest: "public",
  disable: process.env.NODE_ENV === "development",
  cacheStartUrl: false,
  dynamicStartUrl: false,
  // Reloading on reconnect would discard a half-filled form.
  reloadOnOnline: false,
  fallbacks: { document: "/offline" },
  workboxOptions: {
    // These functions are copied into the service worker, so they cannot use outside names.
    // Company records are never written to the device cache: /api has no rule here.
    runtimeCaching: [
      {
        urlPattern: ({ request, url, sameOrigin }) => sameOrigin && request.mode === "navigate" && !url.pathname.startsWith("/api/"),
        handler: "NetworkOnly",
        // Required: the plugin adds the /offline fallback only to rules that have options.
        options: {},
      },
      {
        urlPattern: ({ url, sameOrigin }) => sameOrigin && /^\/(_next\/static|icon|apple-icon|favicon)/.test(url.pathname),
        handler: "StaleWhileRevalidate",
        options: { cacheName: "app-files", expiration: { maxEntries: 200 } },
      },
    ],
  },
});

/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
};

export default withPWA(nextConfig);
