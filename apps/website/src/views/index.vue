<script setup lang="ts">
import { ref } from "vue";
import "primeflex/primeflex.css";
import "primeicons/primeicons.css";
import Github from "~icons/simple-icons/github";
import Discord from "~icons/simple-icons/discord";
import Mastodon from "~icons/simple-icons/mastodon";
import Bluesky from "~icons/simple-icons/bluesky";
import X from "~icons/simple-icons/x";

const open = ref(false);
const socials = [
  { name: "GitHub", icon: Github, url: "https://github.com/CynToolkit/v2" },
  { name: "Discord", icon: Discord, url: "https://discord.gg/MzNw26cBb5" },
  { name: "Bluesky", icon: Bluesky, url: "https://bsky.app/profile/pipelab.bsky.social" },
  { name: "Mastodon", icon: Mastodon, url: "https://mastodon.gamedev.place/@pipelab" },
  { name: "X", icon: X, url: "https://x.com/pipelabapp" },
];
</script>
<template>
  <header @keydown.esc="open = false">
    <div class="shell">
      <RouterLink to="/" class="brand" @click="open = false"
        ><img src="/mark.png" alt="" width="34" />Pipelab</RouterLink
      >
      <button
        type="button"
        class="toggle"
        aria-controls="navigation"
        :aria-expanded="open"
        aria-label="Toggle navigation"
        @click="open = !open"
      >
        <i :class="open ? 'pi pi-times' : 'pi pi-bars'" />
      </button>
      <nav id="navigation" :class="{ open }" @click="open = false">
        <RouterLink to="/construct3">For Construct 3</RouterLink>
        <a href="https://docs.pipelab.app">Docs <i class="pi pi-arrow-up-right" /></a>
        <div class="socials">
          <a
            v-for="item in socials.slice(0, 2)"
            :key="item.name"
            :href="item.url"
            :aria-label="item.name"
            ><component :is="item.icon"
          /></a>
        </div>
      </nav>
    </div>
  </header>
  <main><RouterView /></main>
  <footer>
    <div class="shell">
      <small>© 2026 Pipelab</small>
      <a id="integrations" href="https://docs.pipelab.app/guide/integrations/">Integrations</a>
      <RouterLink v-if="$route.name === 'Privacy' || $route.name === 'Terms'" to="/download"
        >Download Pipelab</RouterLink
      >
      <RouterLink to="/privacy">Privacy</RouterLink>
      <RouterLink to="/terms">Terms</RouterLink>
      <a href="mailto:contact@pipelab.app">Contact</a>
      <div class="socials">
        <a v-for="item in socials" :key="item.name" :href="item.url" :aria-label="item.name"
          ><component :is="item.icon"
        /></a>
      </div>
    </div>
  </footer>
</template>
<style>
body {
  margin: 0;
}
:root {
  --primary-color: #4f46e5;
  --primary-color_hover: #4f46e51a;
  --surface-ground: #f9fafb;
  --surface-section: white;
  --text-color: #1f2937;
  --surface-card: white;
}
</style>
<style scoped>
header,
footer {
  background: #07081a;
  color: #c2c1d3;
  font:
    500 14px "Public Sans",
    Arial,
    sans-serif;
}
header {
  position: relative;
  z-index: 5;
  border-bottom: 1px solid #ffffff14;
}
.shell,
nav,
.socials,
.brand {
  display: flex;
  align-items: center;
}
.shell {
  max-width: 1220px;
  margin: auto;
  padding: 0 5%;
  height: 76px;
  gap: 26px;
  box-sizing: content-box;
}
a {
  color: inherit;
  text-decoration: none;
}
a:hover {
  color: white;
}
.brand {
  font-size: 24px;
  letter-spacing: -1px;
  font-weight: 750;
  color: white;
  gap: 9px;
}
.brand img {
  border: 1.5px solid white;
  border-radius: 50%;
  filter: brightness(1.55);
}
nav {
  margin-left: auto;
  gap: 32px;
}
.socials {
  gap: 20px;
  margin-left: auto;
  font-size: 19px;
}
.socials a {
  display: flex;
}
.pi {
  font-size: 0.85em;
}
.toggle:hover {
  background: #ffffff20;
}
.toggle {
  display: none;
}
footer {
  border-top: 1px solid #ffffff1a;
}
footer .shell {
  min-height: 84px;
  flex-wrap: wrap;
  height: auto;
  padding-block: 25px;
  box-sizing: border-box;
  max-width: 1350px;
}
main {
  min-height: 70vh;
}
@media (max-width: 800px) {
  .shell {
    gap: 16px;
    height: 66px;
  }
  .brand {
    font-size: 21px;
    gap: 6px;
  }
  .brand img {
    width: 29px;
  }
  .toggle {
    display: block;
    margin-left: auto;
    border: 0;
    background: none;
    color: white;
    font-size: 21px;
    padding: 6px;
  }

  nav {
    display: none;
    position: absolute;
    inset: 100% 0 auto;
    background: #0d0e24;
    padding: 24px 6%;
    margin: 0;
    gap: 24px;
    box-shadow: 0 20px 30px #0005;
  }
  nav.open {
    display: grid;
  }
  .socials {
    margin: 0;
  }
  footer .shell {
    font-size: 13px;
    gap: 14px;
  }
}
</style>
