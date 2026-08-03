<script setup>
import { computed, ref, watch } from "vue";
import { useSettingsStore } from "@stores/settings";
import Tabs from "@components/Tabs.vue";
import Bank from "@icons/Bank.vue";
import Trophy from "@icons/Trophy.vue";
import Users from "@icons/Users.vue";
import ShopPanel from "./ShopPanel.vue";
import RankingPanel from "./RankingPanel.vue";
import StreamersPanel from "./StreamersPanel.vue";

const settings = useSettingsStore();
const activeTab = ref("shop");
const tabs = computed(() => {
  const items = [
    { Value: "shop", Label: "Loja", icon: Bank },
    { Value: "ranking", Label: "Ranking", icon: Trophy },
  ];
  if (settings.isAdmin)
    items.push({ Value: "streamers", Label: "Streamers", icon: Users });
  return items;
});

watch(
  () => settings.isAdmin,
  (isAdmin) => {
    activeTab.value = isAdmin ? "streamers" : "shop";
  },
  { immediate: true },
);
</script>

<template>
  <div class="h-full flex flex-col gap-4 overflow-hidden">
    <Tabs v-model="activeTab" :tabs="tabs" />
    <ShopPanel v-if="activeTab === 'shop'" class="flex-1 min-h-0" />
    <RankingPanel v-if="activeTab === 'ranking'" class="flex-1 min-h-0" />
    <StreamersPanel
      v-if="settings.isAdmin && activeTab === 'streamers'"
      class="flex-1 min-h-0"
    />
  </div>
</template>
