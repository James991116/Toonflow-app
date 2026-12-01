<template>
  <teleport to="body">
    <div ref="reader" class="spreadReader" role="dialog" aria-modal="true" aria-label="双页阅读" tabindex="-1" @keydown="handleKey">
      <div class="spreadPages" :class="{ rtl }">
        <template v-for="item in spreads[index] ?? []" :key="item.page">
          <img v-if="item.url" :src="item.url" :alt="`第 ${item.page} 页`" draggable="false" />
          <div v-else class="pageLoading" :aria-label="`第 ${item.page} 页加载中`" />
        </template>
      </div>
      <el-button class="flipButton leftButton" :icon="IconChevronLeft" circle size="large" :disabled="!canFlip('left')" :title="sideLabel('left')" :aria-label="sideLabel('left')" @click="flip('left')" />
      <el-button class="flipButton rightButton" :icon="IconChevronRight" circle size="large" :disabled="!canFlip('right')" :title="sideLabel('right')" :aria-label="sideLabel('right')" @click="flip('right')" />
      <el-button class="closeButton" :icon="IconX" circle size="large" title="关闭" aria-label="关闭" @click="emit('close')" />
      <div class="spreadProgress" aria-live="polite">{{ progressText }}</div>
    </div>
  </teleport>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { ElButton } from "element-plus";
import { IconChevronLeft, IconChevronRight, IconX } from "@tabler/icons-vue";

const props = defineProps<{ spreads: { page: number; url: string }[][]; rtl: boolean; total: number }>();
const index = defineModel<number>("index", { required: true });
const emit = defineEmits<{ close: [] }>();
const reader = ref<HTMLElement>();

const progressText = computed(() => {
  const pages = props.spreads[index.value]?.map(item => item.page) ?? [];
  return `第 ${pages.join("–")} 页 / 共 ${props.total} 页`;
});

onMounted(() => reader.value?.focus());

function step(side: "left" | "right") {
  return (side === "right") !== props.rtl ? 1 : -1;
}

function canFlip(side: "left" | "right") {
  const target = index.value + step(side);
  return target >= 0 && target < props.spreads.length;
}

function sideLabel(side: "left" | "right") {
  return step(side) > 0 ? "下一页" : "上一页";
}

function flip(side: "left" | "right") {
  if (canFlip(side)) index.value += step(side);
}

function handleKey(event: KeyboardEvent) {
  const actions: Record<string, () => void> = {
    ArrowLeft: () => flip("left"),
    ArrowRight: () => flip("right"),
    Home: () => { index.value = 0; },
    End: () => { index.value = Math.max(0, props.spreads.length - 1); },
    Escape: () => emit("close"),
  };
  const action = actions[event.key];
  if (!action) return;
  event.preventDefault();
  event.stopPropagation();
  action();
}
</script>

<style scoped lang="scss">
.spreadReader {
  position: fixed;
  inset: 0;
  z-index: 3000;
  background: rgb(0 0 0 / 0.9);
  outline: none;

  .spreadPages {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 100%;
    padding: 48px 72px;
    box-sizing: border-box;

    &.rtl { flex-direction: row-reverse; }

    img {
      display: block;
      min-width: 0;
      max-width: 50%;
      max-height: 100%;
      object-fit: contain;
    }

    .pageLoading {
      width: 30%;
      height: 100%;
      background: rgb(255 255 255 / 0.06);
    }
  }

  .flipButton {
    position: absolute;
    top: 50%;
    transform: translateY(-50%);
  }

  .leftButton { left: 16px; }
  .rightButton { right: 16px; }

  .closeButton {
    position: absolute;
    top: 16px;
    right: 16px;
  }

  .spreadProgress {
    position: absolute;
    bottom: 16px;
    left: 50%;
    padding: 4px 12px;
    border-radius: 12px;
    background: rgb(0 0 0 / 0.6);
    color: #fff;
    font-size: 13px;
    transform: translateX(-50%);
  }
}
</style>
