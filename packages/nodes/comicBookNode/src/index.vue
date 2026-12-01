<template>
  <nodeSkeleton
    v-bind="nodeProps"
    :titleDetail="pages.length ? `${current + 1} / ${pages.length}` : ''"
    :processing="exporting"
    v-model:bottomVisible="node.selected"
    bottomWidth="max-content"
    :mediaAspect="currentUrl ? pageAspect : 0">
    <div class="bookPage nopan">
      <img v-if="currentUrl" :src="currentUrl" :alt="`第 ${current + 1} 页`" draggable="false" @load="resizePage" @error="showNodeError('无法预览该页图片', '漫画页预览失败')" />
      <span v-else-if="pages.length && !pages[current]" class="missingMark"><icon-photo-off :size="36" stroke="1.25" />未出图</span>
      <icon-book v-else class="emptyIcon" :size="48" stroke="1.25" role="img" aria-label="暂无漫画页" />
      <template v-if="pages.length > 1">
        <el-button class="pageButton prevButton nodrag nopan" :icon="IconChevronLeft" circle :disabled="!canFlip('left')" :title="sideLabel('left')" :aria-label="sideLabel('left')" @dblclick.stop @click.stop="flipPage('left')" />
        <el-button class="pageButton nextButton nodrag nopan" :icon="IconChevronRight" circle :disabled="!canFlip('right')" :title="sideLabel('right')" :aria-label="sideLabel('right')" @dblclick.stop @click.stop="flipPage('right')" />
      </template>
    </div>
    <template #bottom>
      <el-card class="pageCard" shadow="never" :bodyStyle="{ padding: '8px' }">
        <el-button :icon="IconLayoutGrid" :disabled="!pages.length" @click="overviewVisible = true">总览</el-button>
        <el-button :icon="IconBook2" :disabled="!pages.some(Boolean)" @click="readerVisible = true">阅读</el-button>
        <el-popover trigger="click" placement="bottom" :width="240">
          <template #reference>
            <el-button :icon="IconAdjustments">设置</el-button>
          </template>
          <div class="readingSettings nodrag nopan nowheel">
            <el-radio-group v-model="readingDirection" size="small" aria-label="阅读方向">
              <el-radio-button value="ltr">从左往右</el-radio-button>
              <el-radio-button value="rtl">从右往左</el-radio-button>
            </el-radio-group>
            <el-switch v-model="spread" activeText="双页跨页" />
            <el-switch v-model="coverAlone" :disabled="!spread" activeText="首页单独显示" />
          </div>
        </el-popover>
        <el-button type="primary" :icon="IconFolderShare" :loading="exporting" :disabled="!pages.length" @click="exportFromButton">导出</el-button>
      </el-card>
    </template>
  </nodeSkeleton>
  <el-dialog v-model="overviewVisible" :title="`${nodeProps.label} · 共 ${pages.length} 页`" width="min(1200px, calc(100vw - 32px))" alignCenter appendToBody>
    <vue-draggable
      v-model="refList"
      class="overviewGrid nodrag nopan nowheel"
      :class="{ rtl }"
      aria-label="漫画页总览，拖动调整页序"
      :animation="180"
      ghostClass="overviewGhost"
      @pointerdown.stop
      @mousedown.stop
      @dblclick.stop>
      <div
        v-for="(item, index) in refList"
        :key="`${item.source}\n${item.sourceHandle}`"
        class="overviewPage"
        :class="{ missing: !pages[index], current: index === current }"
        role="button"
        tabindex="0"
        :title="`第 ${index + 1} 页：${sourceLabel(item.source)}`"
        :aria-label="`第 ${index + 1} 页：${sourceLabel(item.source)}${pages[index] ? '' : '，未出图'}`"
        aria-keyshortcuts="Enter Alt+ArrowLeft Alt+ArrowRight"
        @click="openPage(index)"
        @keydown.enter.prevent="openPage(index)"
        @keydown.alt.left.stop.prevent="movePage(index, index + (rtl ? 1 : -1))"
        @keydown.alt.right.stop.prevent="movePage(index, index + (rtl ? -1 : 1))">
        <div class="pageThumb">
          <img v-if="pageUrl(index)" :src="pageUrl(index)" alt="" draggable="false" />
          <span v-else-if="!pages[index]" class="missingMark"><icon-photo-off :size="28" />未出图</span>
        </div>
        <div class="pageInfo">
          <span class="pageNumber">{{ index + 1 }}</span>
          <span class="pageLabel">{{ sourceLabel(item.source) }}</span>
        </div>
      </div>
    </vue-draggable>
  </el-dialog>
  <spreadReader
    v-if="readerVisible && pages.length && spread"
    v-model:index="spreadIndex"
    :spreads="spreads"
    :rtl="rtl"
    :total="pages.length"
    @close="readerVisible = false" />
  <!-- 从右往左时倒序传入，查看器的左键（上一张）对应下一页。 -->
  <el-image-viewer
    v-else-if="readerVisible && pages.length"
    :urlList="rtl ? [...readerUrls].reverse() : readerUrls"
    :initialIndex="rtl ? pages.length - 1 - current : current"
    :infinite="false"
    showProgress
    teleported
    @switch="current = rtl ? pages.length - 1 - $event : $event"
    @close="readerVisible = false">
    <template #progress="{ activeIndex, total }">{{ rtl ? total - activeIndex : activeIndex + 1 }} / {{ total }}</template>
  </el-image-viewer>
</template>

<script setup lang="ts">
import { computed, nextTick, onScopeDispose, reactive, ref, watch } from "vue";
import { useVueFlow } from "@vue-flow/core";
import { ElButton, ElCard, ElDialog, ElImageViewer, ElMessage, ElPopover, ElRadioButton, ElRadioGroup, ElSwitch } from "element-plus";
import { IconAdjustments, IconBook, IconBook2, IconChevronLeft, IconChevronRight, IconFolderShare, IconLayoutGrid, IconPhotoOff } from "@tabler/icons-vue";
import { VueDraggable } from "vue-draggable-plus";
import spreadReader from "./components/spreadReader.vue";
import { nodeSkeleton, nodeTools, useNode, z, type NodeData, type NodeHandle, type NodeMediaValue } from "@toonflow/nodes-scaffold/runtime";
import { showNodeError } from "@toonflow/node-shared/showNodeError";
import { useNodeReferences } from "@toonflow/node-shared/useNodeReferences";

defineOptions({
  inheritAttrs: false,
  icon: IconBook,
  handles: [{ id: "pages", type: "target", dataType: "IMAGE", label: "漫画页" }] satisfies NodeHandle[],
});
const { node, nodeProps, nodeEvent, files, previewReady, updateNodeInternals } = useNode({ label: "漫画书" });
const { findNode } = useVueFlow();
// 连线顺序即页码；拖动排序写入 referenceOrder，随画布保存。
const { refList } = useNodeReferences("pages");
const bookData = computed(() => node.data as NodeData & { currentPage?: number; readingDirection?: "ltr" | "rtl"; spread?: boolean; coverAlone?: boolean });
// 当前页与阅读设置随画布保存，重新打开画布时保持不变。
const current = computed({
  get: () => Math.min(bookData.value.currentPage ?? 0, Math.max(0, pages.value.length - 1)),
  set: (value: number) => { bookData.value.currentPage = value; },
});
const readingDirection = computed({
  get: () => bookData.value.readingDirection ?? "ltr",
  set: (value: "ltr" | "rtl") => { bookData.value.readingDirection = value; },
});
const rtl = computed(() => readingDirection.value === "rtl");
const spread = computed({
  get: () => bookData.value.spread ?? false,
  set: (value: boolean) => { bookData.value.spread = value; },
});
// 首页单独显示时按实体书排版：第 1 页单独，之后 2–3、4–5 成对。
const coverAlone = computed({
  get: () => bookData.value.coverAlone ?? true,
  set: (value: boolean) => { bookData.value.coverAlone = value; },
});
const readerVisible = ref(false);
const overviewVisible = ref(false);
const exporting = ref(false);
const pageAspect = ref(0);
const pageUrls = reactive(new Map<string, string>());
const heldUrls = new Map<string, { release(): void }>();

const pages = computed(() => refList.value.map(item => item.dataType === "IMAGE" ? item.value : undefined));
const currentUrl = computed(() => {
  const page = pages.value[current.value];
  return page ? pageUrls.get(page.url) ?? "" : "";
});
// 缺图页在阅读器里显示占位图，翻到这一页时阅读器不关闭。
const readerUrls = computed(() => pages.value.map((page, index) => page ? pageUrls.get(page.url) ?? "" : missingPageImage(index + 1)));
const spreads = computed(() => {
  const items = readerUrls.value.map((url, index) => ({ page: index + 1, url }));
  const start = coverAlone.value && items.length ? 1 : 0;
  const result = start ? [items.slice(0, 1)] : [];
  for (let index = start; index < items.length; index += 2) result.push(items.slice(index, index + 2));
  return result;
});
const spreadIndex = computed({
  get: () => Math.max(0, spreads.value.findIndex(items => items.some(item => item.page === current.value + 1))),
  set: (value: number) => { current.value = (spreads.value[value]?.[0]?.page ?? 1) - 1; },
});

// ACT: 平时只持有当前页前后几页的图片地址（双页时多留一对）；打开总览时读取全部页面，关闭后释放。页数上百时总览会一次读入全部原图，届时改为按可见区域加载。
watch(() => {
  const radius = spread.value ? 5 : 2;
  return overviewVisible.value ? pages.value
    : previewReady.value ? pages.value.slice(Math.max(0, current.value - radius), current.value + radius + 1) : [];
}, window => {
  const media = window.filter((page): page is NodeMediaValue => !!page);
  const keep = new Set(media.map(page => page.url));
  for (const [path, held] of heldUrls) {
    if (keep.has(path)) continue;
    held.release();
    heldUrls.delete(path);
    pageUrls.delete(path);
  }
  for (const page of media) {
    if (heldUrls.has(page.url)) continue;
    const held = acquirePageUrl(page);
    heldUrls.set(page.url, held);
    held.url.then(
      url => { if (heldUrls.get(page.url) === held) pageUrls.set(page.url, url); },
      error => { if (heldUrls.get(page.url) === held) showNodeError(error, "漫画页读取失败"); },
    );
  }
}, { immediate: true });
onScopeDispose(() => {
  for (const held of heldUrls.values()) held.release();
  heldUrls.clear();
});

nodeEvent.on("save", reason => {
  if (reason === "reload" && exporting.value) throw new Error("漫画导出中，请完成后再刷新节点");
});

nodeTools.register({
  name: "getPages",
  description: "按页码顺序列出连接到漫画书的页面：页码、来源节点 ID、来源节点名称和图片的工作区相对路径；还没有图片的页面 path 为空字符串",
  parameters: z.strictObject({}),
  execute: () => listPages(),
});

nodeTools.register({
  name: "setPageOrder",
  description: "按页码顺序重排已连接的漫画页。sources 依次填写每一页的来源节点 ID，必须恰好包含当前全部已连接的来源节点、不能重复；新连接的页面默认排在最后，替换某页后用它调整回原页码",
  parameters: z.strictObject({ sources: z.array(z.string().min(1)).min(1).max(500) }),
  execute({ sources }) {
    const items = refList.value;
    const ordered = sources.flatMap(source => items.filter(item => item.source === source));
    if (new Set(sources).size !== sources.length || ordered.length !== items.length || sources.length !== items.length) {
      throw new Error(`sources 必须恰好包含当前已连接的 ${items.length} 个来源节点：${items.map(item => item.source).join("、")}`);
    }
    refList.value = ordered;
    return listPages();
  },
});

nodeTools.register({
  name: "exportPages",
  description: "按当前页序把漫画页复制到工作区「漫画/<节点名称>-<导出时间>/」，文件名为 P01、P02…，扩展名沿用原图；每次新建文件夹，不覆盖旧导出。有页面没有图片时报错不导出。只在用户明确要求导出时调用",
  parameters: z.strictObject({}),
  execute: () => exportPages(),
});

function listPages() {
  return refList.value.map((item, index) => ({
    page: index + 1,
    source: item.source,
    label: findNode<NodeData>(item.source)?.data.label ?? "",
    path: pages.value[index]?.url ?? "",
  }));
}

function missingPageImage(page: number) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="600"><rect width="400" height="600" fill="#2b2b2b"/><text x="200" y="300" fill="#f56c6c" font-size="28" text-anchor="middle" font-family="sans-serif">第 ${page} 页 未出图</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

// 从右往左时左侧按钮是下一页。
function pageStep(side: "left" | "right") {
  return (side === "right") !== rtl.value ? 1 : -1;
}

function canFlip(side: "left" | "right") {
  const target = current.value + pageStep(side);
  return target >= 0 && target < pages.value.length;
}

function sideLabel(side: "left" | "right") {
  return pageStep(side) > 0 ? "下一页" : "上一页";
}

function flipPage(side: "left" | "right") {
  if (canFlip(side)) current.value += pageStep(side);
}

function sourceLabel(source: string) {
  return findNode<NodeData>(source)?.data.label?.trim() || source;
}

function pageUrl(index: number) {
  const page = pages.value[index];
  return page ? pageUrls.get(page.url) ?? "" : "";
}

function openPage(index: number) {
  current.value = index;
  if (!pages.value[index]) return;
  overviewVisible.value = false;
  readerVisible.value = true;
}

function movePage(from: number, to: number) {
  const items = [...refList.value];
  const [item] = items.splice(from, 1);
  if (!item || to < 0 || to > items.length) return;
  items.splice(to, 0, item);
  refList.value = items;
  if (current.value === from) current.value = to;
}

function acquirePageUrl(page: NodeMediaValue) {
  const workspace = files.getWorkspaceFiles();
  const shared = workspace.acquireUrl?.(page.url, page.mimeType);
  if (shared) return shared;
  let objectUrl = "";
  let released = false;
  return {
    url: workspace.read(page.url).then(content => {
      objectUrl = URL.createObjectURL(new Blob([content], { type: page.mimeType }));
      if (released) URL.revokeObjectURL(objectUrl);
      return objectUrl;
    }),
    release() {
      released = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    },
  };
}

async function resizePage(event: Event) {
  const image = event.currentTarget as HTMLImageElement;
  if (!image.naturalWidth || !image.naturalHeight) return;
  pageAspect.value = image.naturalWidth / image.naturalHeight;
  await nextTick();
  updateNodeInternals();
}

async function exportPages() {
  if (exporting.value) throw new Error("正在导出，请稍候");
  const list = pages.value;
  if (!list.length) throw new Error("请先连接漫画页");
  const media = list.flatMap(page => page ? [page] : []);
  if (media.length !== list.length) throw new Error(`第 ${list.findIndex(page => !page) + 1} 页还没有图片`);
  exporting.value = true;
  try {
    // ACT: 多步写入共用开始时的工作区，导出中切换项目也写回原项目。
    const workspace = files.getWorkspaceFiles();
    const directory = `漫画/${folderName()}`;
    for (const path of ["漫画", directory]) {
      await workspace.mkdir(path).catch((error: { response?: { data?: { data?: { code?: string } } } }) => {
        if (error.response?.data?.data?.code !== "EEXIST") throw error;
      });
    }
    const digits = Math.max(2, String(media.length).length);
    const paths: string[] = [];
    for (const [index, page] of media.entries()) {
      const extension = page.url.match(/\.[a-zA-Z0-9]{1,10}$/)?.[0].toLowerCase() ?? `.${page.mimeType.split("/")[1]?.split("+")[0] || "png"}`;
      const path = `${directory}/P${String(index + 1).padStart(digits, "0")}${extension}`;
      // 只新建不覆盖；中途失败保留已写入的页面，不自动删除。
      await workspace.write(path, await workspace.read(page.url), true);
      paths.push(path);
    }
    return { directory, files: paths };
  } finally {
    exporting.value = false;
  }
}

async function exportFromButton() {
  try {
    const result = await exportPages();
    ElMessage.success(`已导出 ${result.files.length} 页到 ${result.directory}`);
  } catch (error) {
    showNodeError(error, "漫画导出失败");
  }
}

function folderName() {
  const title = (nodeProps.value.label ?? "").replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").trim().replace(/[. ]+$/, "").slice(0, 60) || "漫画";
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${title}-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
}
</script>

<style scoped lang="scss">
.bookPage {
  .nodeSkeleton.resized & {
    height: 100%;
    min-height: 0;
  }

  position: relative;
  display: grid;
  place-items: center;
  min-height: 144px;
  overflow: hidden;
  border-radius: var(--el-border-radius-base);

  img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
  }

  .emptyIcon { color: var(--el-text-color-placeholder); }

  .missingMark {
    display: grid;
    justify-items: center;
    gap: 4px;
    color: var(--el-color-danger);
    font-size: 12px;
  }

  .pageButton {
    position: absolute;
    top: 50%;
    margin: 0;
    transform: translateY(-50%);
    opacity: 0.85;
  }

  .prevButton { left: 8px; }
  .nextButton { right: 8px; }
}

.pageCard {
  :deep(.el-card__body) {
    display: flex;
    gap: 8px;
  }

  .el-button { margin: 0; }
}

.readingSettings {
  display: grid;
  justify-items: start;
  gap: 10px;
}

.overviewGrid {
  &.rtl { direction: rtl; }

  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 16px;
  max-height: calc(100vh - 160px);
  overflow-y: auto;
  padding: 4px;

  .overviewPage {
    direction: ltr;
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 6px;
    border: 1px solid var(--el-border-color);
    border-radius: var(--el-border-radius-base);
    cursor: pointer;

    &:hover,
    &:focus-visible { border-color: var(--el-color-primary); }
    &:focus-visible { outline: 2px solid var(--el-color-primary); outline-offset: 2px; }
    &.current { border-color: var(--el-color-primary); box-shadow: 0 0 0 1px var(--el-color-primary); }
    &.missing { border-color: var(--el-color-danger); cursor: default; }

    .pageThumb {
      display: grid;
      place-items: center;
      aspect-ratio: 2 / 3;
      overflow: hidden;
      border-radius: var(--el-border-radius-small);
      background: var(--el-fill-color-light);

      img {
        width: 100%;
        height: 100%;
        object-fit: contain;
      }

      .missingMark {
        display: grid;
        justify-items: center;
        gap: 4px;
        color: var(--el-color-danger);
        font-size: 12px;
      }
    }

    .pageInfo {
      display: flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
      font-size: 12px;

      .pageNumber {
        flex: none;
        min-width: 22px;
        padding: 0 4px;
        border-radius: 4px;
        background: var(--el-fill-color);
        font-weight: 600;
        text-align: center;
      }

      .pageLabel {
        overflow: hidden;
        color: var(--el-text-color-regular);
        text-overflow: ellipsis;
        white-space: nowrap;
      }
    }
  }

  .overviewGhost { opacity: 0.4; }
}
</style>
