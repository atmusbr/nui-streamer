import { MaskInput } from "maska";

const instances = new WeakMap();

/**
 * Diretiva de máscara (lib `maska`). Aceita a máscara como string
 * (`v-maska="'###.###'"`) ou um objeto de opções. Reaproveita uma `MaskInput`
 * por elemento. Registrada como `maska` no main.js.
 *
 * @param {HTMLElement} el
 * @param {{ value?: string | object }} binding
 */
export const maska = (el, binding) => {
  const input = el instanceof HTMLInputElement ? el : el.querySelector("input");
  if (input == null || input.type === "file") return;

  let options = {};
  if (binding.value != null)
    options =
      typeof binding.value === "string"
        ? { mask: binding.value }
        : { ...binding.value };

  if (instances.has(input)) instances.get(input)?.update(options);
  else instances.set(input, new MaskInput(input, options));
};
