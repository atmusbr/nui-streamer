<script setup>
/**
 * Casca do painel de streamers. Overlay full-viewport (mesmo padrão dos demais
 * painéis do projeto). O modo é decidido no SERVIDOR e vem em `IsAdmin` — o
 * client só obedece; todo callback é revalidado do outro lado.
 *
 * Streamer vê candidatura/dashboard; admin vê a fila de candidaturas, o
 * monitoramento ao vivo, a lista de streamers e as configurações.
 */
import { onMounted } from "vue";
import registerTheme from "@utils/registerTheme";
import fetchNui from "@utils/fetchNui";
import { theme } from "@stores/theme";
import { panel, setData } from "@stores/panel";
import { useNuiEvent } from "@composables/useNuiEvent";
import { useKeyboard } from "@composables/useKeyboard";
import Creative from "@icons/Creative.vue";
import StreamerView from "@components/StreamerView.vue";
import AdminView from "@components/AdminView.vue";
import Toasts from "@components/Toasts.vue";

useNuiEvent("Open", (payload) => {
  setData(payload);
  panel.screen = "applications";
  panel.isOpen = true;
});

useNuiEvent("Close", () => {
  panel.isOpen = false;
});

function close() {
  panel.isOpen = false;
  fetchNui("Close", {});
}

useKeyboard("Escape", () => {
  // Não fecha o painel por cima de um dialog local — o dialog filho é fechado
  // pelo X ou clique fora.
  if (panel.isOpen && panel.openDialogs === 0) close();
});

onMounted(() => {
  registerTheme({
    main: {
      rgb: true,
      fromTo: true,
      hover: true,
      grayscaleCheck: true,
      default: "#5865f2",
    },
    mainText: { rgb: true, default: "#ffffff" },
    // Catálogo completo de itens do vRP (Theme.items = ListItem no server) — usado pelo ItemSelect
    // da loja, sem precisar de um callback dedicado: o Theme que todo painel já busca traz de graça.
    items: { variable: "items", default: {} },
    currency: { variable: "currency", default: "R$" },
  });
});
</script>

<template>
  <div
    :class="[
      'absolute inset-0 size-full flex items-center justify-center',
      panel.isOpen ? 'pointer-events-auto' : 'pointer-events-none',
    ]"
  >
    <Transition name="fade">
      <div
        v-if="panel.isOpen"
        class="absolute z-0 top-0 left-0 size-full bg-default pointer-events-none"
      >
        <div class="opacity-50">
          <Creative
            :class="[
              'absolute -top-[25rem] -left-[17.5rem] w-[50rem] h-[50rem] opacity-5',
              theme.grayscale ? 'text-white' : 'text-main',
            ]"
          />
          <div
            :class="[
              'absolute -top-[34.5rem] -left-[30rem] w-[60rem] h-[60rem] opacity-40',
              theme.grayscale ? 'bg-shadow-circle-grayscale' : 'bg-shadow-circle',
            ]"
          />
          <Creative
            :class="[
              'absolute -top-[29.5rem] -left-[25rem] w-[50rem] h-[50rem]',
              theme.grayscale ? 'text-white opacity-50' : 'text-main',
            ]"
          />
          <div
            :class="[
              'absolute -top-[17.5rem] -left-[15.5rem] w-[60rem] h-[60rem] opacity-20',
              theme.grayscale ? 'bg-shadow-circle-grayscale' : 'bg-shadow-circle',
            ]"
          />
          <Creative
            :class="[
              'absolute -bottom-[14.5rem] -right-[12rem] w-[50rem] h-[50rem] opacity-5',
              theme.grayscale ? 'text-white' : 'text-main',
            ]"
          />
          <div
            :class="[
              'absolute -bottom-[15rem] -right-[8.25rem] w-[46rem] h-[45rem] opacity-40',
              theme.grayscale ? 'bg-shadow-circle-grayscale' : 'bg-shadow-circle',
            ]"
          />
          <Creative
            :class="[
              'absolute -bottom-[12.5rem] -right-[5.75rem] w-[36rem] h-[35rem]',
              theme.grayscale ? 'text-white opacity-50' : 'text-main',
            ]"
          />
          <div
            :class="[
              'absolute -bottom-[20.5rem] -right-[17.5rem] w-[60rem] h-[60rem] opacity-20',
              theme.grayscale ? 'bg-shadow-circle-grayscale' : 'bg-shadow-circle',
            ]"
          />
        </div>
      </div>
    </Transition>

    <Transition name="zoom">
      <div
        v-if="panel.isOpen"
        class="relative w-[87rem] h-[51rem] rounded-2xl p-10 flex items-stretch gap-8 bg-from/90 ring-1 ring-white/10"
      >
        <AdminView v-if="panel.isAdmin" />
        <StreamerView v-else />
      </div>
    </Transition>

    <Toasts />
  </div>
</template>
