<script setup>
import { computed, onMounted, ref } from "vue";
import fetchNui from "@utils/fetchNui";
import PageTitle from "@components/PageTitle.vue";
import Container from "@components/Container.vue";
import Select from "@components/Select.vue";
import Input from "@components/Input.vue";
import Badge from "@components/Badge.vue";
import Empty from "@components/Empty.vue";
import Loading from "@components/Loading.vue";
import Dialog from "@components/Dialog.vue";
import ActionButton from "@components/ActionButton.vue";
import Users from "@icons/Users.vue";
import UserAdd from "@icons/UserAdd.vue";
import Plus from "@icons/Plus.vue";
import Minus from "@icons/Minus.vue";
import Eye from "@icons/Eye.vue";
import Spinner from "@icons/Spinner.vue";

const numberFormat = new Intl.NumberFormat("pt-BR");
const formatNumber = (value) => numberFormat.format(value);
const platforms = [
  { Value: "Twitch", Label: "Twitch" },
  { Value: "Kick", Label: "Kick" },
  { Value: "Youtube", Label: "YouTube" },
];
const badgeTypes = { Kick: "success", Twitch: "purple", Youtube: "danger" };

const loading = ref(true);
const adding = ref(false);
const streamers = ref([]);
const form = ref({ Platform: "Twitch", Passport: null, Code: "" });
const canAdd = computed(
  () =>
    !!form.value.Platform && !!form.value.Passport && !!form.value.Code.trim(),
);

async function load() {
  loading.value = true;
  const response = await fetchNui("List");
  streamers.value = Array.isArray(response) ? response : [];
  loading.value = false;
}

async function add() {
  if (!canAdd.value || adding.value) return;
  adding.value = true;
  const success = await fetchNui("Add", {
    Platform: form.value.Platform,
    Passport: form.value.Passport,
    Code: form.value.Code.trim(),
  });
  if (success) {
    form.value.Passport = null;
    form.value.Code = "";
    await load();
  }
  adding.value = false;
}

async function remove(streamer) {
  streamer.removing = true;
  if (await fetchNui("Remove", { Id: streamer.Id })) await load();
  else streamer.removing = false;
}

const dialog = ref({ show: false, mode: "Add", streamer: null, amount: "" });
const adjusting = ref(false);

function openPoints(streamer, mode) {
  dialog.value = { show: true, mode, streamer, amount: "" };
}

function closePoints() {
  if (!adjusting.value) dialog.value.show = false;
}

function setAmount(value) {
  dialog.value.amount = value.replace(/[^0-9]/g, "");
}

async function adjustPoints() {
  const amount = parseInt(dialog.value.amount, 10);
  if (!amount || amount <= 0 || adjusting.value) return;
  adjusting.value = true;
  const success = await fetchNui("AdjustPoints", {
    Mode: dialog.value.mode,
    Passport: dialog.value.streamer.Passport,
    Amount: amount,
  });
  adjusting.value = false;
  if (success) {
    dialog.value.show = false;
    await load();
  }
}

onMounted(load);
</script>

<template>
  <div class="h-full flex flex-col gap-5 overflow-hidden">
    <PageTitle
      :icon="Users"
      title="Streamers"
      description="Gerencie os streamers parceiros da cidade."
    />

    <Container class="p-5">
      <div class="flex items-stretch gap-3">
        <div class="w-40">
          <Select
            v-model="form.Platform"
            label="Plataforma"
            :options="platforms"
            hide-search
          />
        </div>
        <div class="flex-1">
          <Select
            v-model="form.Passport"
            label="Streamer"
            placeholder="Buscar jogador..."
            search-placeholder="Nome ou passaporte..."
          />
        </div>
        <div class="w-56">
          <Input v-model="form.Code" label="Canal" placeholder="Ex: meucanal" />
        </div>
        <button
          type="button"
          class="shrink-0 rounded-md font-medium transition-all px-6 flex items-center justify-center gap-2 bg-accept-background text-accept-letter not-disabled:cursor-pointer not-disabled:hover:brightness-110 not-disabled:active:scale-95 disabled:opacity-50"
          :disabled="!canAdd || adding"
          @click="add"
        >
          <Spinner v-if="adding" class="size-4 min-w-4" />
          <UserAdd v-else class="size-4 min-w-4" />
          Adicionar
        </button>
      </div>
    </Container>

    <Container class="flex-1 flex flex-col overflow-hidden">
      <div
        class="grid grid-cols-[6rem_1fr_6rem_6rem_7rem_8.5rem] gap-3 px-5 py-3 text-xs font-bold text-white/40 tracking-wider uppercase border-b border-white/5"
      >
        <span class="text-center">Plataforma</span>
        <span>Streamer</span>
        <span class="text-center">Passaporte</span>
        <span class="text-center">Pontos</span>
        <span class="text-center">Ao Vivo</span>
        <span />
      </div>

      <div v-if="loading" class="flex-1 flex items-center justify-center">
        <Loading text="Carregando streamers..." />
      </div>
      <Empty
        v-else-if="streamers.length === 0"
        text="Nenhum streamer cadastrado."
        class="flex-1"
      />
      <div
        v-else
        class="flex-1 overflow-y-auto scrollbar-hide divide-y divide-white/5"
      >
        <div
          v-for="streamer in streamers"
          :key="streamer.Id"
          class="grid grid-cols-[6rem_1fr_6rem_6rem_7rem_8.5rem] items-center gap-3 px-5 py-3"
        >
          <div class="flex justify-center">
            <Badge
              :type="badgeTypes[streamer.Platform] || 'default'"
              :text="streamer.Platform"
            />
          </div>
          <div class="min-w-0">
            <p class="font-semibold truncate">{{ streamer.Name }}</p>
            <p class="text-xs text-white/40 truncate">@{{ streamer.Code }}</p>
          </div>
          <p class="text-sm text-white/60 text-center">
            {{ streamer.Passport }}
          </p>
          <p class="font-bold text-accept-background text-center">
            {{ formatNumber(streamer.Points) }}
          </p>
          <div class="flex items-center justify-center">
            <span
              v-if="streamer.Online"
              class="inline-flex items-center gap-1.5 text-sm font-semibold text-green-400"
            >
              <span class="relative flex size-2">
                <span
                  class="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"
                />
                <span
                  class="relative inline-flex rounded-full size-2 bg-green-500"
                />
              </span>
              <Eye class="size-4" />
              {{ formatNumber(streamer.Viewers) }}
            </span>
            <span v-else class="text-sm text-white/30">Offline</span>
          </div>
          <div class="flex items-center justify-center gap-1.5">
            <button
              type="button"
              class="w-7 h-7 min-w-7 rounded-md flex items-center justify-center transition-colors bg-accept-background/15 text-accept-background hover:bg-accept-background hover:text-accept-letter"
              title="Adicionar pontos"
              @click="openPoints(streamer, 'Add')"
            >
              <Plus class="size-4" />
            </button>
            <button
              type="button"
              class="w-7 h-7 min-w-7 rounded-md flex items-center justify-center transition-colors bg-reject-background/15 text-reject-background hover:bg-reject-background hover:text-reject-letter"
              title="Remover pontos"
              @click="openPoints(streamer, 'Remove')"
            >
              <Minus class="size-4" />
            </button>
            <ActionButton
              type="destroy"
              tooltip="Remover streamer"
              :disabled="streamer.removing"
              @click="remove(streamer)"
            />
          </div>
        </div>
      </div>
    </Container>

    <Dialog
      :show="dialog.show"
      :title="`${dialog.mode === 'Add' ? 'Adicionar' : 'Remover'} Pontos`"
      :icon="dialog.mode === 'Add' ? Plus : Minus"
      :confirm-text="dialog.mode === 'Add' ? 'Adicionar' : 'Remover'"
      :loading="adjusting"
      @close="closePoints"
      @confirm="adjustPoints"
    >
      <div class="space-y-4 text-sm text-white/70">
        <p>
          Streamer:
          <span class="font-semibold text-white">{{
            dialog.streamer?.Name
          }}</span>
        </p>
        <Input
          type="number"
          label="Quantidade"
          placeholder="Ex: 10"
          :model-value="dialog.amount"
          @update:model-value="setAmount"
        />
      </div>
    </Dialog>
  </div>
</template>
