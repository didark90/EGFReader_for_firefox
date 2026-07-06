// background.js - Firefox MV3
// Intercepts .egf URLs and redirects them to the embedded reader

const pendingEgf = new Map(); // id -> ArrayBuffer

// Intercept navigation to .egf files
browser.webRequest.onBeforeRequest.addListener(
  async (details) => {
    // Only handle main frame navigation (user clicking a link or typing URL)
    if (details.type !== "main_frame") {
      return {};
    }

    const url = details.url.toLowerCase();
    if (!url.endsWith(".egf")) {
      return {};
    }

    console.log("[EGF Reader] Intercepting .egf file:", details.url);

    try {
      const response = await fetch(details.url, {
        credentials: "omit", // avoid sending cookies if not needed
        cache: "no-store"
      });

      if (!response.ok) {
        console.error("[EGF Reader] Failed to fetch EGF:", response.status);
        return {};
      }

      const arrayBuffer = await response.arrayBuffer();

      const id = crypto.randomUUID();
      pendingEgf.set(id, arrayBuffer);

      // Auto-clean after 3 minutes (in case the tab is closed)
      setTimeout(() => {
        pendingEgf.delete(id);
      }, 3 * 60 * 1000);

      const readerUrl = browser.runtime.getURL("reader/index.html") + "?egfId=" + encodeURIComponent(id);

      // Redirect this tab to our reader
      return { redirectUrl: readerUrl };

    } catch (err) {
      console.error("[EGF Reader] Error loading EGF file:", err);
      return {};
    }
  },
  {
    urls: ["<all_urls>"],
    types: ["main_frame"]
  },
  ["blocking"]
);

// Handle requests from the reader page to get the EGF data
browser.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "getEgfData" && message.id) {
    const data = pendingEgf.get(message.id);

    if (data) {
      // Send the ArrayBuffer back
      sendResponse({ success: true, arrayBuffer: data });

      // Clean up immediately after sending
      pendingEgf.delete(message.id);
    } else {
      sendResponse({
        success: false,
        error: "EGF data not found or has expired. Please try opening the link again."
      });
    }

    return true; // Indicate we will respond asynchronously
  }

  return false;
});

console.log("[EGF Reader] Background script loaded");