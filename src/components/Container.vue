<!-- `overflow-hidden` acompanha o Container do pause: sem ele, conteúdo mais largo que a caixa
     escapa por cima do arredondamento da borda em vez de ser cortado. -->
<template>
  <div class="overflow-hidden rounded-md bg-white/[0.025] ring-1 ring-white/5">
    <slot />
  </div>
</template>
