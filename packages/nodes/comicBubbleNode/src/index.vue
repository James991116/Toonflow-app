<template>
  <nodeSkeleton
    v-bind="nodeProps"
    :titleDetail="bubbles.length ? `${bubbles.length} 个气泡` : ''"
    :processing="rendering"
    :downloadUrl="outputUrl"
    :downloadName="outputFile?.url.split(/[\\/]/).at(-1)"
    v-model:bottomVisible="node.selected"
    :bottomWidth="560"
    :mediaAspect="outputUrl ? imageAspect : 0">
    <div class="bubblePreview nopan" :class="{ placing: !!placing, nodrag: !!placing }">
      <img v-if="outputUrl" :src="outputUrl" alt="气泡图" draggable="false" @load="resizeImage" @click="placeAt" @error="showNodeError('无法预览气泡图', '气泡图预览失败')" />
      <icon-message-circle v-else class="emptyIcon" :size="48" stroke="1.25" role="img" aria-label="暂无气泡图" />
    </div>
    <template #bottom>
      <el-card class="bubbleCard" shadow="never" :bodyStyle="{ padding: '12px 14px' }">
        <div v-for="(bubble, index) in draft" :key="index" class="bubbleRow" :class="{ active: index === activeIndex }" @click="activeIndex = index">
          <span class="bubbleIndex">{{ index + 1 }}</span>
          <el-input v-model="bubble.text" class="bubbleText nodrag" type="textarea" :autosize="{ minRows: 1, maxRows: 4 }" placeholder="台词，回车换行" aria-label="台词" />
          <el-select v-model="bubble.shape" class="bubbleShape nodrag" :teleported="false" aria-label="气泡形状">
            <el-option v-for="item in shapeOptions" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
          <el-select v-model="bubble.font" class="bubbleFont nodrag" :teleported="false" aria-label="字体">
            <el-option v-for="item in fontOptions" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
          <el-switch v-model="bubble.vertical" class="nodrag" activeText="竖排" />
          <el-button :icon="IconTrash" text title="删除气泡" aria-label="删除气泡" @click.stop="removeBubble(index)" />
        </div>
        <div class="bubbleFooter">
          <span v-if="placeHint" class="placeHint">{{ placeHint }}</span>
          <el-button :disabled="activeIndex < 0" @click="placing = 'bubble'">点画面放气泡</el-button>
          <el-button :disabled="activeIndex < 0" @click="placing = 'tail'">点画面放尾巴</el-button>
          <el-button :disabled="activeIndex < 0" @click="removeTail">去掉尾巴</el-button>
          <el-switch v-model="grayscale" class="nodrag" activeText="整页转黑白" />
          <el-button :icon="IconPlus" :disabled="draft.length >= 12" @click="addBubble">添加</el-button>
          <el-button type="primary" :loading="rendering" :disabled="!source" @click="applyDraft">重画</el-button>
        </div>
      </el-card>
    </template>
  </nodeSkeleton>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { ElButton, ElCard, ElInput, ElOption, ElSelect, ElSwitch } from "element-plus";
import { IconMessageCircle, IconPlus, IconTrash } from "@tabler/icons-vue";
import { nodeSkeleton, nodeTools, useNode, z, type NodeHandle, type NodeMediaValue } from "@toonflow/nodes-scaffold/runtime";
import { showNodeError } from "@toonflow/node-shared/showNodeError";
import { useNodeReferences } from "@toonflow/node-shared/useNodeReferences";
import { drawBubbles, runSerially, type Bubble } from "./drawBubbles";

defineOptions({
  inheritAttrs: false,
  icon: IconMessageCircle,
  handles: [
    { id: "in", type: "target", dataType: "IMAGE", label: "画面" },
    { id: "image", type: "source", dataType: "IMAGE", label: "气泡图" },
  ] satisfies NodeHandle[],
});
const { node, nodeProps, outputs, nodeEvent, files, updateNodeInternals } = useNode({ label: "漫画气泡" });
const data = computed(() => node.data as { bubbles: Bubble[]; grayscale?: boolean; renderedSource?: string });
data.value.bubbles ??= [];
const { refList } = useNodeReferences("in");
const rendering = ref(false);
const imageAspect = ref(0);

const bubbles = computed(() => data.value.bubbles);
const source = computed(() => refList.value.flatMap(item => item.dataType === "IMAGE" && item.value ? [item.value as NodeMediaValue] : [])[0]);
const outputFile = computed(() => outputs.value.image?.dataType === "IMAGE" ? outputs.value.image.value : undefined);
const outputUrl = files.useFileUrl(outputFile, error => showNodeError(error, "气泡图读取失败"));
const fontOptions = [{ value: "hei", label: "黑体" }, { value: "round", label: "圆体" }, { value: "kai", label: "楷体" }, { value: "song", label: "宋体" }];
const shapeOptions = [{ value: "speech", label: "对话" }, { value: "thought", label: "心里话" }, { value: "shout", label: "喊叫" }, { value: "caption", label: "旁白" }];
// 面板里改的是草稿，点「重画」或在画面上放好位置后才写回节点并重画。
const draft = ref<Bubble[]>([]);
const activeIndex = ref(-1);
const placing = ref<"" | "bubble" | "tail">("");
const grayscale = computed({
  get: () => !!data.value.grayscale,
  set: value => {
    data.value.grayscale = value;
    applyDraft();
  },
});
const placeHint = computed(() => placing.value === "bubble" ? "点画面上气泡要放的位置" : placing.value === "tail" ? "点说话人嘴边，放尾巴尖" : activeIndex.value < 0 ? "选中一行再放位置" : "");
watch(bubbles, list => {
  draft.value = (JSON.parse(JSON.stringify(list)) as Bubble[]).map(bubble => ({ ...bubble, shape: bubble.shape ?? "speech", font: bubble.font ?? "hei" }));
  if (activeIndex.value >= draft.value.length) activeIndex.value = -1;
}, { immediate: true, deep: true });

// 上游画面重新生成后按原来的气泡重画；画布关闭期间上游变了，打开时也会补画。
watch(() => source.value?.url, url => {
  if (url && data.value.renderedSource && url !== data.value.renderedSource && !rendering.value) {
    render().catch(error => showNodeError(error, "气泡重画失败"));
  }
}, { immediate: true });

nodeEvent.on("save", reason => {
  if (reason === "reload" && rendering.value) throw new Error("气泡绘制中，请完成后再刷新节点");
});
nodeEvent.on("delete", () => {
  if (rendering.value) throw new Error("气泡绘制中，请稍后删除节点");
  return files.removeNodeFiles();
});

const bubbleSchema = z.strictObject({
  text: z.string().min(1).max(200).describe("气泡里的原话，用 \\n 手动换行；横排每行建议不超过 8 个字，竖排每列不超过 8 个字"),
  x: z.number().min(0).max(1).describe("气泡中心的横坐标，占画面宽度的比例，0 为最左"),
  y: z.number().min(0).max(1).describe("气泡中心的纵坐标，占画面高度的比例，0 为最上"),
  tailX: z.number().min(0).max(1).optional().describe("尾巴尖端的横坐标比例，指向说话人的嘴或头部附近；省略 tailX/tailY 则没有尾巴"),
  tailY: z.number().min(0).max(1).optional().describe("尾巴尖端的纵坐标比例"),
  shape: z.enum(["speech", "thought", "shout", "caption"]).optional().describe("speech 普通对话椭圆（默认）、thought 心里话云朵、shout 喊叫爆炸形、caption 旁白矩形框（不画尾巴）"),
  vertical: z.boolean().optional().describe("true 为竖排（从右往左换列），默认横排"),
  size: z.number().min(0.015).max(0.1).optional().describe("字号，占画面短边的比例，默认 0.035"),
  font: z.enum(["hei", "round", "kai", "song"]).optional().describe("字体：hei 黑体（默认，普通对白）、round 圆体（可爱、轻松）、kai 楷体（古风、旁白、书信）、song 宋体（正式、标题）"),
});

nodeTools.register({
  name: "setBubbles",
  description: "用给定的气泡列表整体替换本节点的气泡，并在输入画面上重新绘制、输出新图片（不调用生成模型，文字逐字照写，约一秒完成）。坐标都是占画面宽高的比例。返回输出图片路径、画面尺寸和每个气泡（含尾巴）实际占据的比例范围 boxes，以及互相重叠的气泡序号；气泡会被自动挪进画面内。传空数组表示不加气泡；grayscale 为 true 时整页先去色再画气泡（黑白漫画用），省略时保持节点原设置",
  parameters: z.strictObject({ bubbles: z.array(bubbleSchema).max(12), grayscale: z.boolean().optional().describe("整页转黑白，黑白漫画设为 true") }),
  async execute(args, { signal }) {
    signal?.throwIfAborted();
    data.value.bubbles = args.bubbles;
    if (args.grayscale !== undefined) data.value.grayscale = args.grayscale;
    return render();
  },
});

nodeTools.register({
  name: "getBubbles",
  description: "读取本节点当前的气泡列表、输入画面路径和输出图片路径",
  parameters: z.strictObject({}),
  execute: () => ({ bubbles: data.value.bubbles, grayscale: !!data.value.grayscale, source: source.value?.url ?? "", output: outputFile.value?.url ?? "" }),
});

async function render() {
  if (rendering.value) throw new Error("正在绘制气泡，请稍候");
  const media = source.value;
  if (!media) throw new Error("请先把要加气泡的画面连到本节点的输入");
  rendering.value = true;
  try {
    return await runSerially(() => drawOutput(media));
  } finally {
    rendering.value = false;
  }
}

async function drawOutput(media: NodeMediaValue) {
  const list = data.value.bubbles;
  if (!list.length && !data.value.grayscale) {
    outputs.value.image = { dataType: "IMAGE", value: media };
    data.value.renderedSource = media.url;
    return { output: media.url, boxes: [], overlaps: [] };
  }
  const content = await files.getWorkspaceFiles().read(media.url);
  const result = await drawBubbles(new Blob([content], { type: media.mimeType }), list, !!data.value.grayscale);
  // ACT: 每次重画都新建文件、不删旧图，复制出的节点可能还引用旧图；旧图随节点删除一起清理。
  const url = await files.uploadFile(new File([result.blob], "bubbles.png", { type: "image/png" }));
  outputs.value.image = { dataType: "IMAGE", value: { url, mimeType: "image/png" } };
  data.value.renderedSource = media.url;
  const overlaps = result.boxes.flatMap((a, i) => result.boxes.slice(i + 1).flatMap((b, offset) =>
    a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom ? [[i + 1, i + offset + 2]] : []));
  return { output: url, width: result.width, height: result.height, boxes: result.boxes, overlaps };
}

function applyDraft() {
  data.value.bubbles = JSON.parse(JSON.stringify(draft.value.filter(bubble => bubble.text.trim())));
  render().catch(error => showNodeError(error, "气泡重画失败"));
}

function addBubble() {
  draft.value.push({ text: "台词", x: 0.5, y: 0.15, shape: "speech" });
  activeIndex.value = draft.value.length - 1;
}

function removeBubble(index: number) {
  draft.value.splice(index, 1);
  activeIndex.value = -1;
}

function removeTail() {
  const bubble = draft.value[activeIndex.value];
  if (!bubble) return;
  delete bubble.tailX;
  delete bubble.tailY;
  applyDraft();
}

// 预览图按 contain 缩放，点击位置要扣掉留白再换算成占画面的比例；画布缩放已含在元素尺寸里。
function placeAt(event: MouseEvent) {
  const bubble = draft.value[activeIndex.value];
  if (!placing.value || !bubble) return;
  const image = event.currentTarget as HTMLImageElement;
  const rect = image.getBoundingClientRect();
  const scale = Math.min(rect.width / image.naturalWidth, rect.height / image.naturalHeight);
  const width = image.naturalWidth * scale;
  const height = image.naturalHeight * scale;
  const x = Math.round((event.clientX - rect.left - (rect.width - width) / 2) / width * 1000) / 1000;
  const y = Math.round((event.clientY - rect.top - (rect.height - height) / 2) / height * 1000) / 1000;
  if (x < 0 || x > 1 || y < 0 || y > 1) return;
  if (placing.value === "bubble") Object.assign(bubble, { x, y });
  else Object.assign(bubble, { tailX: x, tailY: y });
  placing.value = "";
  applyDraft();
}

async function resizeImage(event: Event) {
  const image = event.currentTarget as HTMLImageElement;
  if (!image.naturalWidth || !image.naturalHeight) return;
  imageAspect.value = image.naturalWidth / image.naturalHeight;
  await nextTick();
  updateNodeInternals();
}
</script>

<style scoped lang="scss">
.bubblePreview {
  .nodeSkeleton.resized & {
    height: 100%;
    min-height: 0;
  }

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

  &.placing img { cursor: crosshair; }
}

.bubbleCard {
  .bubbleRow {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    padding: 6px;
    border-radius: var(--el-border-radius-base);
    cursor: pointer;

    &.active { background: var(--el-fill-color-light); }

    .bubbleIndex {
      width: 18px;
      padding-top: 5px;
      color: var(--el-text-color-secondary);
      text-align: right;
    }

    .bubbleText { flex: 1; }
    .bubbleShape { width: 88px; }
    .bubbleFont { width: 76px; }
    .el-button { margin: 0; }
  }

  .bubbleFooter {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 10px;

    .placeHint {
      flex-basis: 100%;
      color: var(--el-text-color-secondary);
      font-size: 12px;
    }

    .el-button { margin: 0; }
  }
}
</style>
