import { defineManifest } from "@crxjs/vite-plugin";

export default defineManifest({
  manifest_version: 3,
  name: "Trial Guard",
  version: "0.1.0",
  description: "Catches free-trial signups and warns you before they auto-charge. Fully local.",
  permissions: ["storage", "alarms", "notifications", "tabs"],
  host_permissions: ["<all_urls>"],
  background: { service_worker: "src/background/service-worker.ts", type: "module" },
  action: { default_popup: "src/popup/index.html" },
  options_page: "src/options/index.html",
  content_scripts: [
    {
      matches: ["<all_urls>"],
      js: ["src/content/content-script.ts"],
      run_at: "document_idle",
    },
  ],
  icons: { "16": "icons/icon16.png", "48": "icons/icon48.png", "128": "icons/icon128.png" },
});
