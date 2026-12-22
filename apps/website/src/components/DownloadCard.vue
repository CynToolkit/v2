<script setup lang="ts">
import Apple from "~icons/mdi/apple";
import Windows from "~icons/mdi/microsoft-windows";
import Linux from "~icons/mdi/linux";

const icons = { macOS: Apple, Windows, Linux };
interface DownloadOption {
  label: string;
  value: string | undefined;
}
defineProps<{ os: keyof typeof icons; options: DownloadOption[] }>();
</script>
<template>
  <section>
    <h2><component :is="icons[os]" />{{ os }}</h2>
    <a
      v-for="option in options"
      :key="option.label"
      :href="option.value"
      :aria-disabled="!option.value"
      :aria-label="'Download ' + os + ' ' + option.label"
    >
      {{ option.label }} <i class="pi pi-download" />
    </a>
  </section>
</template>
<style scoped>
section {
  border: 1px solid #393656;
  background: #111127;
  border-radius: 12px;
  padding: 24px;
  width: min(290px, 88vw);
}
h2,
a {
  display: flex;
  align-items: center;
  gap: 12px;
}
h2 {
  margin: 0 0 20px;
}
a {
  justify-content: space-between;
  color: #c5b7ff;
  text-decoration: none;
  padding: 14px 0;
  border-top: 1px solid #ffffff20;
}
a[href]:hover {
  color: white;
}
a[aria-disabled="true"] {
  opacity: 0.6;
}
</style>
