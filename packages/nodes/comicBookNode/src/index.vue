<template>
  <nodeSkeleton
    v-bind="nodeProps"
    :titleDetail="pages.length ? `${current + 1} / ${pages.length}` : ''"
    :processing="exporting"
    v-model:bottomVisible="node.selected"
    :bottomWidth="560"
    :mediaAspect="currentUrl ? pageAspect : 0">
    <div class="bookPage nopan">
      <img v-if="currentUrl" :src="currentUrl" :alt="`第 ${current + 1} 页`" draggable="false" @load="resizePage" @error="showNodeError('无法预览该页图片', '漫画页预览失败')" />
      <icon-book v-else class="emptyIcon" :size="48" stroke="1.25" role="img" aria-label="暂无漫画页" />
      <template v-if="pages.length > 1">
        <el-button class="pageButton prevButton nodrag nopan" :icon="IconChevronLeft" circle :disabled="current === 0" title="上一页" aria-label="上一页" @dblclick.stop @click.stop="current--" />
        <el-button class="pageButton nextButton nodrag nopan" :icon="IconChevronRight" circle :disabled="current >= pages.length - 1" title="下一页" aria-label="下一页" @dblclick.stop @click.stop="current++" />
      </template>
    </div>
    <template #bottom>
      <el-card class="pageCard" shadow="never" :bodyStyle="{ padding: '12px 14px' }">
        <referenceItem v-if="pages.length" v-model="refList" @remove="removeReference" />
        <div class="pageFooter">
          <el-button :icon="IconBook2" :disabled="!currentUrl" @click="readerVisible = true">阅读</el-button>
          <el-button type="primary" :icon="IconFolderShare" :loading="exporting" :disabled="!pages.length" @click="exportFromButton">导出</el-button>
        </div>
      </el-card>
    </template>
  </nodeSkeleton>
  <el-image-viewer
    v-if="readerVisible && currentUrl"
    :urlList="readerUrls"
    :initialIndex="current"
    :infinite="false"
    showProgress
    teleported
    @switch="current = $event"
    @close="readerVisible = false" />
</template>

<script setup lang="ts">
import { computed, nextTick, onScopeDispose, reactive, ref, watch } from "vue";
import { useVueFlow } from "@vue-flow/core";
import { ElButton, ElCard, ElImageViewer, ElMessage } from "element-plus";
import { IconBook, IconBook2, IconChevronLeft, IconChevronRight, IconFolderShare } from "@tabler/icons-vue";
import { nodeSkeleton, nodeTools, useNode, z, type NodeData, type NodeHandle, type NodeMediaValue } from "@toonflow/nodes-scaffold/runtime";
import referenceItem from "@toonflow/node-shared/referenceItem";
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
const { refList, removeReference } = useNodeReferences("pages");
const current = ref(0);
const readerVisible = ref(false);
const exporting = ref(false);
const pageAspect = ref(0);
const pageUrls = reactive(new Map<string, string>());
const heldUrls = new Map<string, { release(): void }>();

const pages = computed(() => refList.value.map(item => item.dataType === "IMAGE" ? item.value : undefined));
const currentUrl = computed(() => {
  const page = pages.value[current.value];
  return page ? pageUrls.get(page.url) ?? "" : "";
});
const readerUrls = computed(() => pages.value.map(page => page ? pageUrls.get(page.url) ?? "" : ""));

watch(() => pages.value.length, length => {
  current.value = Math.min(current.value, Math.max(0, length - 1));
});

// ACT: 只持有当前页前后各两页的图片地址，几十页也不会一次读入全部图片；跳页较远时新页需要重新读取。
watch(() => previewReady.value ? pages.value.slice(Math.max(0, current.value - 2), current.value + 3) : [], window => {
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
  .pageFooter {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 10px;

    .el-button { margin: 0; }
  }
}
</style>
