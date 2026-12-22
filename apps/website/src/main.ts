import "./assets/main.css";

import { createApp } from "vue";
import { createPinia } from "pinia";

import App from "./App.vue";
import router from "./router";
import { loadThirdPartyScripts } from "./utils/third-party-scripts";

const app = createApp(App);

app.use(createPinia());
app.use(router);

app.mount("#app");

void router.isReady().then(() => {
  loadThirdPartyScripts();
});
