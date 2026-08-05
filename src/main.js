import { createApp } from "vue";
import App from "./App.vue";
import isBrowser from "@utils/isBrowser";
import { maska } from "@directives/maska";
import tooltip from "@directives/tooltip";
import "./style.css";

async function bootstrap() {
  if (import.meta.env.DEV && isBrowser()) {
    await import("./mock/browser"); // patch de fetch ativo ANTES do mount
  }
  // `tooltip` era importado só dentro do ActionButton. Como agora vários lugares trocam texto por
  // ícone, registrar global evita repetir o import em cada tela — e o `title` nativo não serve:
  // demora ~1s para aparecer e ignora o tema.
  createApp(App).directive("maska", maska).directive("tooltip", tooltip).mount("#app");
}

bootstrap();
