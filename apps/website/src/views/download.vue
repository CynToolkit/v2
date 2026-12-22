<template>
  <div class="downloads flex flex-column align-items-center text-center">
    <h1 class="text-4xl font-bold mb-2">
      Download Pipelab
      <span v-if="release">(v{{ version }})</span>
    </h1>
    <p class="text-color-secondary mb-8">Choose a download for your computer.</p>
    <div class="flex flex-wrap justify-content-center gap-4">
      <DownloadCard os="macOS" :options="macOptions" />
      <DownloadCard os="Windows" :options="windowsOptions" />
      <DownloadCard os="Linux" :options="linuxOptions" />
    </div>
    <div class="flex flex-column text-center justify-content-center mt-8">
      <p>
        {{ unavailable ? "Could not load the latest release." : "Looking for another version?" }}
      </p>
      <a href="https://github.com/CynToolkit/v2/releases">Check the releases page</a>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import DownloadCard from "@/components/DownloadCard.vue";

interface Release {
  tag_name: string;
  draft: boolean;
  assets: { name: string; browser_download_url: string }[];
}

const tagPrefix = "@pipelab/app@";
const release = ref<Release>();
const version = computed(() => release.value?.tag_name.slice(tagPrefix.length));
const unavailable = ref(false);

function download(label: string, suffix: string) {
  const name = `pipelab-desktop-v${version.value}-${suffix}`;
  const asset = release.value?.assets.find((file) => file.name === name);
  return { label, value: asset?.browser_download_url };
}

const macOptions = computed(() => [
  download("Apple silicon · DMG", "mac-arm64.dmg"),
  download("Apple silicon · ZIP", "mac-arm64.zip"),
  download("Intel · DMG", "mac-x64.dmg"),
  download("Intel · ZIP", "mac-x64.zip"),
]);

const windowsOptions = computed(() => [download("x64 · EXE", "win-x64.exe")]);

const linuxOptions = computed(() => [
  download("x64 · AppImage", "linux-x86_64.AppImage"),
  download("x64 · ZIP", "linux-x64.zip"),
]);

// GitHub's /latest endpoint excludes prereleases, including the v2 beta.
fetch("https://api.github.com/repos/CynToolkit/v2/releases?per_page=10")
  .then((response) => {
    if (!response.ok) throw new Error("Release unavailable");
    return response.json();
  })
  .then((releases: Release[]) => {
    release.value = releases.find(
      (item) => !item.draft && item.tag_name.startsWith(tagPrefix) && item.assets.length > 0,
    );
    unavailable.value = !release.value;
  })
  .catch(() => {
    unavailable.value = true;
  });
</script>
<style scoped>
.downloads {
  background: #07081a;
  color: white;
  min-height: 80vh;
  padding: 64px 10px;
}
.downloads p {
  color: #c6c3db !important;
}
a {
  color: #b29bff;
}
</style>
