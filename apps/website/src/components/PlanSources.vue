<script setup lang="ts">
import { useId } from "vue";
import { releasePlans } from "@/data/releasePlans";

const selected = defineModel<number>({ required: true });
const group = useId();
</script>

<template>
  <div class="sources" role="radiogroup" aria-label="Game source">
    <label v-for="(plan, index) in releasePlans" :key="plan.name">
      <input type="radio" :name="group" :value="index" v-model="selected" />
      <img :src="plan.overview.icon" width="17" height="17" alt="" />
      {{ plan.name }}
    </label>
  </div>
</template>

<style scoped>
.sources {
  display: flex;
  width: min(100%, 390px);
  padding: 3px;
  background: #0e0e25f5;
  border: 1px solid #625788;
  border-radius: 11px;
}
label {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 1 0 auto;
  gap: 7px;
  min-height: 38px;
  padding: 0 10px;
  font:
    550 14px "Public Sans",
    Arial,
    sans-serif;
  letter-spacing: -0.02em;
  color: #c8c3dc;
  border: 1px solid transparent;
  border-radius: 7px;
  cursor: pointer;
  white-space: nowrap;
}
input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  margin: 0;
  opacity: 0;
  cursor: pointer;
}
img {
  object-fit: contain;
}
label:hover {
  background: #29254a;
  color: white;
}
label:has(:checked) {
  background: #44367d;
  border-color: #9381df;
  color: white;
}
label:has(:focus-visible) {
  outline: 2px solid white;
  outline-offset: 1px;
}
@media (max-width: 480px) {
  label {
    padding: 0 4px;
    gap: 5px;
    font-size: 13px;
    min-height: 42px;
  }
}
@media (max-width: 360px) {
  label {
    font-size: 12px;
    padding: 0 2px;
    gap: 3px;
  }
  img {
    width: 15px;
    height: 15px;
  }
}
</style>
