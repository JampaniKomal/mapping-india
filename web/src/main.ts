import { mount } from "svelte";
import App from "./App.svelte";
import "./app.css";

const target = document.getElementById("app");
if (!target) throw new Error("#app is missing from index.html");
export default mount(App, { target });

// The service worker (web/sw.js, PLAN 3.7) only in the built site: the dev server's files change on
// every edit. It sits beside index.html, also for the share pages (whose <base> points there).
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  addEventListener("load", () => {
    navigator.serviceWorker.register(new URL("sw.js", document.baseURI)).catch(() => {
      // no service worker (a private window, an old browser): the site works the same, just not offline
    });
  });
}
