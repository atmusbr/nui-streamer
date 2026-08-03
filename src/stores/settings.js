import { defineStore } from "pinia";
import { ref } from "vue";
import fetchNui from "@utils/fetchNui";

/**
 * Store de estado da interface — STUB genérico.
 *
 * Cada resource normalmente substitui/expande este arquivo: campos do player,
 * permissões, dados do grupo, etc. O que está aqui é o mínimo usado pelos
 * componentes compartilhados:
 *   - `display`   → controla a montagem da UI (toggle via evento NUI).
 *   - `close`     → fecha a UI (chama o callback "Close" no client).
 *   - `searchUser`→ usado como busca padrão do <Select> (autocomplete remoto).
 */
export const useSettingsStore = defineStore("settings", () => {
  const display = ref(false);
  const isAdmin = ref(false);

  return {
    display,
    isAdmin,
    close: () => {
      fetchNui("Close");
      display.value = false;
    },
    /**
     * Busca remota padrão do <Select>. Espera receber uma lista e devolver
     * `[{ Value, Label }]`. Ajuste o callback ("SearchUser") e o formato
     * conforme o seu resource.
     */
    searchUser: async function (search) {
      const result = await fetchNui("SearchUser", { Search: search });
      return Array.isArray(result)
        ? result.map((item) => ({
            Value: item.Value ?? item.Passport,
            Label: item.Label ?? item.Name,
          }))
        : [];
    },
  };
});
