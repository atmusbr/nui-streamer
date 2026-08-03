<script setup>
import { onMounted } from "vue";
import { useRouter } from "vue-router";
import registerTheme from "@utils/registerTheme";
import { useSettingsStore } from "@stores/settings";
import { theme } from "@stores/theme";
import { notify } from "@stores/notifications";
import { useNuiEvent } from "@composables/useNuiEvent";
import { useKeyboard } from "@composables/useKeyboard";
import Toasts from "@components/Toasts.vue";

const router = useRouter();
const settings = useSettingsStore();

useNuiEvent("Open", (payload) => {
  router.push({ name: "Home" });
  settings.isAdmin = !!payload?.IsAdmin;
  settings.display = true;
});

useNuiEvent("Close", () => {
  settings.display = false;
});

useNuiEvent("Notify", (payload) => {
  const { Title, Message, Type } = payload ?? {};
  notify({ type: Type, title: Title, text: Message });
});

useKeyboard("Escape", () => {
  if (settings.display) settings.close();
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
    "accept-background": { rgb: true, default: "#3fa466" },
    "accept-letter": { rgb: true, default: "#dcffe9" },
    "reject-background": { rgb: true, default: "#ad4443" },
    "reject-letter": { rgb: true, default: "#ffe8e8" },
  });
});
</script>

<template>
  <div class="size-full flex items-center justify-center">
    <Transition name="zoom" appear>
      <div
        v-if="settings.display"
        class="relative z-10 w-[60rem] h-[42rem] bg-default rounded-2xl p-6 overflow-hidden"
      >
        <div
          class="absolute top-0 left-0 size-full z-0 pointer-events-none opacity-50 overflow-hidden rounded-2xl"
        >
          <div
            :class="[
              'absolute -top-[34.5rem] -left-[30rem] w-[60rem] h-[60rem] opacity-40',
              theme.grayscale
                ? 'bg-shadow-circle-grayscale'
                : 'bg-shadow-circle',
            ]"
          />
          <div
            :class="[
              'absolute -bottom-[20.5rem] -right-[17.5rem] w-[60rem] h-[60rem] opacity-20',
              theme.grayscale
                ? 'bg-shadow-circle-grayscale'
                : 'bg-shadow-circle',
            ]"
          />
        </div>
        <div class="relative z-10 size-full flex flex-col">
          <router-view v-slot="{ Component }">
            <Transition name="fade" mode="out-in">
              <component :is="Component" class="size-full flex flex-col" />
            </Transition>
          </router-view>
        </div>
      </div>
    </Transition>
    <Toasts />
  </div>
</template>
