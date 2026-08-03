import { createApp } from "vue";
import { createPinia } from "pinia";
import App from "./App.vue";
import router from "@router";
import "./style.css";
import { maska } from "@directives/maska";
import isBrowser from "@utils/isBrowser";

async function bootstrap() {
  if (import.meta.env.DEV && isBrowser()) {
    await import("./mock/browser");
  }

  createApp(App)
    .use(createPinia())
    .use(router)
    .directive("maska", maska)
    .mount("#app");
}

bootstrap();
