<script setup lang="ts">
import Apple from "~icons/mdi/apple";
import ZipFolder from "~icons/mdi/folder-zip-outline";
import Linux from "~icons/mdi/linux";
import Windows from "~icons/mdi/microsoft-windows";
defineProps<{ icon: string }>();
</script>
<template>
  <ZipFolder v-if="icon === 'zip'" class="icon" aria-hidden="true" />
  <Apple v-else-if="icon === 'apple'" class="icon" aria-hidden="true" />
  <Windows v-else-if="icon === 'windows'" class="icon" aria-hidden="true" />
  <Linux v-else-if="icon === 'linux'" class="icon" aria-hidden="true" />
  <i v-else-if="icon === 'folder'" class="icon pi pi-folder" aria-hidden="true" />
  <img v-else-if="icon === 'mark'" class="icon mark" src="/mark.png" alt="" />
  <img v-else class="icon" :src="'/providers/' + icon" alt="" />
</template>
<style scoped>
.mark {
  filter: brightness(1.7);
}
</style>
