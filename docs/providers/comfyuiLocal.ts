type MediaInput =
  | { type: "url"; url: string; mimeType?: string; name?: string }
  | { type: "base64"; data: string; mimeType: string; name?: string }
  | { type: "binary"; data: Uint8Array; mimeType: string; name?: string };
type MediaKind = "image" | "video";
// edit 是内置的 Qwen-Image-Edit 图生图工作流，upscale 是内置的 SeedVR2 超分工作流，都产出图片。
type BuiltinKind = "edit" | "upscale";
type WorkflowKind = MediaKind | BuiltinKind;
type MediaAsset = { mediaType: MediaKind; type: "binary"; data: Uint8Array; mimeType: string };
type TaskData = { promptId: string; mediaType: MediaKind; kind?: BuiltinKind };
type Config = {
  baseUrl?: unknown;
  imageWorkflow?: unknown;
  imageOutputNode?: unknown;
  globalPositivePrompt?: unknown;
  globalNegativePrompt?: unknown;
  videoWorkflow?: unknown;
  videoOutputNode?: unknown;
  videoFps?: unknown;
  videoSizeMultiple?: unknown;
  imageRefFormat?: unknown;
  videoRefFormat?: unknown;
  timeoutMinutes?: unknown;
  unloadLmStudio?: unknown;
  lmsCommand?: unknown;
  releaseComfyVram?: unknown;
  stopStrata?: unknown;
  strataCommand?: unknown;
  strataProfile?: unknown;
};
type Context = {
  config: Config;
  signal?: AbortSignal;
  saveTaskData?: (data: TaskData) => Promise<void>;
  tool: {
    fetch: typeof fetch;
    hash: (data: Uint8Array) => number | bigint;
    terminal: (command: string[], options?: { timeout?: number }) => Promise<{ exitCode: number; stdout: string; stderr: string }>;
  };
};
type ImageRequest = {
  model: string;
  prompt: string;
  images?: MediaInput[];
  mask?: MediaInput;
  n?: number;
  ratio?: string;
  size?: string;
  quality?: string;
  outputFormat?: string;
  other?: Record<string, unknown>;
};
type VideoRequest = {
  model: string;
  prompt: string;
  images?: MediaInput[];
  videos?: MediaInput[];
  audios?: MediaInput[];
  firstFrame?: MediaInput;
  lastFrame?: MediaInput;
  duration?: number;
  ratio?: string;
  resolution?: string;
  generateAudio?: boolean;
  watermark?: boolean;
  other?: Record<string, unknown>;
};
type Values = Record<string, string | number>;
type LoadedLlm = { type: "llm"; modelKey: string; identifier: string; contextLength: number; status: string; queued: number; lastUsedTime: number };

type WorkflowNode = { class_type: string; inputs: Record<string, unknown>; _meta?: unknown };

const placeholderPattern = /\{\{(\w+)\}\}/g;
const modelFilePattern = /\.(safetensors|sft|ckpt|pt|pth|gguf|bin|onnx)$/i;
// 每个模型固定提供的参数；「获取模型」时在其后追加工作流里的模型文件下拉。
const fixedRules: Record<string, unknown>[] = [
  { type: "input", field: "negativePrompt", title: "负面提示词", value: "", required: false, props: { type: "textarea", rows: 2 } },
  { type: "inputNumber", field: "seed", title: "种子（-1 随机）", value: -1, props: { min: -1, precision: 0 } },
];
const editRules = [...fixedRules.filter(rule => rule.field === "seed"), { type: "switch", field: "keepUnchanged", title: "只保留改动处（其余贴回原图）", value: false }];
// 默认图片工作流：配置里没粘贴图片工作流时使用。连线和参数取自 ComfyUI 官方模板「MOSS-Image：文本生图」
// （25 步、CFG 2.5、er_sde/simple、开启跳层引导），去掉了模板里的提示词增强；模型文件名与官方模板提示下载的一致。
// LoRA 节点留空表示默认不用，「获取模型」后可在生成节点里选，没选时这个节点会从工作流里跳过。
const imageWorkflow = {
  "1": { class_type: "UNETLoader", inputs: { unet_name: "moss_image_sft_int8_convrot.safetensors", weight_dtype: "default" } },
  "2": { class_type: "CLIPLoader", inputs: { clip_name: "qwen3.5_9b_w4a8_gptq.safetensors", type: "moss_image", device: "default" } },
  "3": { class_type: "VAELoader", inputs: { vae_name: "flux2-vae_small.safetensors" } },
  "4": { class_type: "LoraLoaderModelOnly", inputs: { lora_name: "", strength_model: 1, model: ["1", 0] } },
  "5": { class_type: "SkipLayerGuidanceDiTSimple", inputs: { double_layers: "", single_layers: "22", start_percent: 0, end_percent: 0.5, model: ["4", 0] } },
  "6": { class_type: "CLIPTextEncode", inputs: { text: "{{prompt}}", clip: ["2", 0] } },
  "7": { class_type: "CLIPTextEncode", inputs: { text: "{{negativePrompt}}", clip: ["2", 0] } },
  "8": { class_type: "EmptyFlux2LatentImage", inputs: { width: "{{width}}", height: "{{height}}", batch_size: 1 } },
  "9": { class_type: "KSampler", inputs: { seed: "{{seed}}", steps: 25, cfg: 2.5, sampler_name: "er_sde", scheduler: "simple", denoise: 1, model: ["5", 0], positive: ["6", 0], negative: ["7", 0], latent_image: ["8", 0] } },
  "10": { class_type: "VAEDecode", inputs: { samples: ["9", 0], vae: ["3", 0] } },
  "11": { class_type: "SaveImage", inputs: { filename_prefix: "toonflow_moss", images: ["10", 0] } },
};
// Qwen-Image-Edit 2511 图生图：Lightning 4 步 LoRA 固定开启，不开放模型文件和 LoRA 切换。
// 出图尺寸跟随第一张参考图（缩放到约 100 万像素）；第 2、3 张参考图只作参考，没提供时连同读取节点一起移除。
const editWorkflow = {
  "1": { class_type: "UNETLoader", inputs: { unet_name: "qwen_image_edit_2511_fp8mixed.safetensors", weight_dtype: "default" } },
  "2": { class_type: "CLIPLoader", inputs: { clip_name: "qwen_2.5_vl_7b_fp8_scaled.safetensors", type: "qwen_image", device: "default" } },
  "3": { class_type: "VAELoader", inputs: { vae_name: "qwen_image_vae.safetensors" } },
  "4": { class_type: "ModelSamplingAuraFlow", inputs: { shift: 3.1, model: ["1", 0] } },
  "5": { class_type: "CFGNorm", inputs: { strength: 1, model: ["4", 0] } },
  "6": { class_type: "LoraLoaderModelOnly", inputs: { lora_name: "Qwen-Image-Edit-2511-Lightning-4steps-V1.0-bf16.safetensors", strength_model: 1, model: ["5", 0] } },
  "10": { class_type: "LoadImage", inputs: { image: "{{image1}}" } },
  "11": { class_type: "LoadImage", inputs: { image: "{{image2}}" } },
  "12": { class_type: "LoadImage", inputs: { image: "{{image3}}" } },
  "13": { class_type: "FluxKontextImageScale", inputs: { image: ["10", 0] } },
  "20": { class_type: "TextEncodeQwenImageEditPlus", inputs: { prompt: "{{prompt}}", clip: ["2", 0], vae: ["3", 0], image1: ["13", 0], image2: ["11", 0], image3: ["12", 0] } },
  "21": { class_type: "TextEncodeQwenImageEditPlus", inputs: { prompt: "", clip: ["2", 0], vae: ["3", 0], image1: ["13", 0], image2: ["11", 0], image3: ["12", 0] } },
  "22": { class_type: "FluxKontextMultiReferenceLatentMethod", inputs: { reference_latents_method: "index_timestep_zero", conditioning: ["20", 0] } },
  "23": { class_type: "FluxKontextMultiReferenceLatentMethod", inputs: { reference_latents_method: "index_timestep_zero", conditioning: ["21", 0] } },
  "24": { class_type: "VAEEncode", inputs: { pixels: ["13", 0], vae: ["3", 0] } },
  "30": { class_type: "KSampler", inputs: { seed: "{{seed}}", steps: 4, cfg: 1, sampler_name: "euler", scheduler: "simple", denoise: 1, model: ["6", 0], positive: ["22", 0], negative: ["23", 0], latent_image: ["24", 0] } },
  "31": { class_type: "VAEDecode", inputs: { samples: ["30", 0], vae: ["3", 0] } },
  "32": { class_type: "SaveImage", inputs: { filename_prefix: "toonflow_qwen_edit", images: ["31", 0] } },
};
// 「只保留改动处」开启时追加到图生图工作流：输出（31）与原图（13，同一画框、同一尺寸）逐像素做差，
// 三通道差值相加后阈值 0.35，先腐蚀 6px 去掉全图细碎的笔触差异，再膨胀 24px 盖住改动边缘；
// 腐蚀会把气泡尾巴这类细尖部分吃掉，所以在这块区域外 32px 内再补回超过阈值的像素。最后只把这块区域的输出贴回原图，其余像素与原图一致。
// ComfyUI 的 difference 是有符号相减后截断到 0，所以正反各减一次，六个通道相加才是三通道绝对差之和。
// ACT: 只适合加气泡、加小物件这类局部改动；换角色、换背景等全局改动开启后，改动会被丢掉或只留下一部分。
// 阈值与腐蚀、膨胀量按厚涂画风的一页实测，画风更平或更碎时可能要调；输出尺寸仍是节点 13 的尺寸（约 100 万像素，居中裁剪）。
const keepUnchangedNodes = {
  "40": { class_type: "ImageBlend", inputs: { image1: ["13", 0], image2: ["31", 0], blend_factor: 1, blend_mode: "difference" } },
  "41": { class_type: "ImageBlend", inputs: { image1: ["31", 0], image2: ["13", 0], blend_factor: 1, blend_mode: "difference" } },
  "42": { class_type: "ImageToMask", inputs: { image: ["40", 0], channel: "red" } },
  "43": { class_type: "ImageToMask", inputs: { image: ["40", 0], channel: "green" } },
  "44": { class_type: "ImageToMask", inputs: { image: ["40", 0], channel: "blue" } },
  "45": { class_type: "ImageToMask", inputs: { image: ["41", 0], channel: "red" } },
  "46": { class_type: "ImageToMask", inputs: { image: ["41", 0], channel: "green" } },
  "47": { class_type: "ImageToMask", inputs: { image: ["41", 0], channel: "blue" } },
  "48": { class_type: "MaskComposite", inputs: { destination: ["42", 0], source: ["43", 0], x: 0, y: 0, operation: "add" } },
  "49": { class_type: "MaskComposite", inputs: { destination: ["48", 0], source: ["44", 0], x: 0, y: 0, operation: "add" } },
  "50": { class_type: "MaskComposite", inputs: { destination: ["49", 0], source: ["45", 0], x: 0, y: 0, operation: "add" } },
  "51": { class_type: "MaskComposite", inputs: { destination: ["50", 0], source: ["46", 0], x: 0, y: 0, operation: "add" } },
  "52": { class_type: "MaskComposite", inputs: { destination: ["51", 0], source: ["47", 0], x: 0, y: 0, operation: "add" } },
  "53": { class_type: "ThresholdMask", inputs: { mask: ["52", 0], value: 0.35 } },
  "54": { class_type: "GrowMask", inputs: { mask: ["53", 0], expand: -6, tapered_corners: true } },
  "55": { class_type: "GrowMask", inputs: { mask: ["54", 0], expand: 24, tapered_corners: true } },
  "56": { class_type: "GrowMask", inputs: { mask: ["55", 0], expand: 32, tapered_corners: true } },
  "57": { class_type: "MaskComposite", inputs: { destination: ["56", 0], source: ["53", 0], x: 0, y: 0, operation: "multiply" } },
  "58": { class_type: "MaskComposite", inputs: { destination: ["55", 0], source: ["57", 0], x: 0, y: 0, operation: "add" } },
  "59": { class_type: "ImageCompositeMasked", inputs: { destination: ["13", 0], source: ["31", 0], x: 0, y: 0, resize_source: false, mask: ["58", 0] } },
};
// SeedVR2 两倍超分：短边放大到原图的两倍，长边按比例跟随。参数沿用 SeedVR2 自定义节点的单图用法（7B fp8、分块编解码、lab 校色），
// 种子固定，同一张图的结果可以复现。不开放模型文件切换。
const upscaleWorkflow = {
  "1": { class_type: "LoadImage", inputs: { image: "{{image1}}" } },
  "2": { class_type: "GetImageSize", inputs: { image: ["1", 0] } },
  "3": { class_type: "ComfyMathExpression", inputs: { expression: "min(a, b) * 2", "values.a": ["2", 0], "values.b": ["2", 1] } },
  "4": { class_type: "SeedVR2LoadDiTModel", inputs: { model: "seedvr2_ema_7b_fp8_e4m3fn_mixed_block35_fp16.safetensors", device: "cuda:0", blocks_to_swap: 0, swap_io_components: false, offload_device: "cpu", cache_model: false, attention_mode: "sdpa" } },
  "5": { class_type: "SeedVR2LoadVAEModel", inputs: { model: "ema_vae_fp16.safetensors", device: "cuda:0", encode_tiled: true, encode_tile_size: 1024, encode_tile_overlap: 128, decode_tiled: true, decode_tile_size: 1024, decode_tile_overlap: 128, tile_debug: "false", offload_device: "cpu", cache_model: false } },
  "6": { class_type: "SeedVR2VideoUpscaler", inputs: { image: ["1", 0], dit: ["4", 0], vae: ["5", 0], seed: 42, resolution: ["3", 1], max_resolution: 0, batch_size: 1, uniform_batch_size: false, color_correction: "lab", temporal_overlap: 0, prepend_frames: 0, input_noise_scale: 0, latent_noise_scale: 0, offload_device: "cpu", enable_debug: false } },
  "7": { class_type: "SaveImage", inputs: { filename_prefix: "toonflow_seedvr2", images: ["6", 0] } },
};
// 编辑模型没有负面通道，文字只能靠正面指令保住，否则招牌、气泡里已有的字会被当成噪声擦掉。
const editSuffix = "\n参考图中已有的文字、标签与 logo 保持原样（除非上面的指令明确要求改动），不要擦除或改写。";
const mimeTypes: Record<string, string> = {
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif",
  mp4: "video/mp4", webm: "video/webm", mov: "video/quicktime", mkv: "video/x-matroska",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function apiUrl(config: Config, path: string) {
  const base = String(config.baseUrl ?? "").trim().replace(/\/+$/, "");
  if (!URL.canParse(base) || !["http:", "https:"].includes(new URL(base).protocol)) {
    throw new Error("ComfyUI 地址无效，应类似 http://127.0.0.1:8188");
  }
  return base + path;
}

function errorText(data: unknown): string {
  if (!isRecord(data)) return String(data ?? "").slice(0, 500) || "无返回内容";
  const message = isRecord(data.error) ? data.error.message : undefined;
  const nodeErrors = isRecord(data.node_errors) ? Object.entries(data.node_errors).flatMap(([id, node]) =>
    isRecord(node) && Array.isArray(node.errors)
      ? node.errors.map(item => `节点 ${id}：${isRecord(item) ? item.details || item.message : item}`)
      : []) : [];
  return [message, ...nodeErrors].filter(Boolean).join("；") || JSON.stringify(data).slice(0, 500);
}

async function send(ctx: Context, path: string, init: RequestInit, action: string) {
  let response: Response;
  try {
    response = await ctx.tool.fetch(apiUrl(ctx.config, path), init);
  } catch (error) {
    if (init.signal?.aborted) throw error;
    throw new Error(`${action}失败：无法连接 ComfyUI，请确认地址正确且 ComfyUI 已启动（${error instanceof Error ? error.message : String(error)}）`);
  }
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    let data: unknown = text;
    try { data = JSON.parse(text); } catch { /* 保留原始文本 */ }
    throw new Error(`${action}失败（HTTP ${response.status}）：${errorText(data)}`);
  }
  return response;
}

function sleep(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted();
    const onAbort = () => { clearTimeout(timer); reject(signal.reason); };
    const timer = setTimeout(() => { signal.removeEventListener("abort", onAbort); resolve(); }, ms);
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

async function guarded<T>(ctx: Context, action: (signal: AbortSignal) => Promise<T>) {
  const minutes = Number(ctx.config.timeoutMinutes);
  if (!(minutes >= 1 && minutes <= 1440)) throw new Error("等待超时须在 1 到 1440 分钟之间");
  const timeout = AbortSignal.timeout(minutes * 60000);
  const signal = ctx.signal ? AbortSignal.any([ctx.signal, timeout]) : timeout;
  try {
    return await action(signal);
  } catch (error) {
    if (timeout.aborted && !ctx.signal?.aborted) throw new Error(`等待 ComfyUI 超过 ${minutes} 分钟，任务可能仍在 ComfyUI 中运行`);
    throw error;
  }
}

function parseWorkflow(source: unknown, kind: WorkflowKind) {
  const label = { image: "图片", edit: "图生图", upscale: "超分", video: "视频" }[kind];
  if (typeof source !== "string" || !source.trim()) throw new Error(`请先在供应商配置中粘贴${label}工作流（API 格式）`);
  let workflow: unknown;
  try { workflow = JSON.parse(source); } catch { throw new Error(`${label}工作流不是有效的 JSON`); }
  // 每次解析都得到新对象，并发请求不会共用模板。
  const nodes = isRecord(workflow) ? Object.values(workflow) : [];
  if (!nodes.length || !nodes.every(node => isRecord(node) && typeof node.class_type === "string" && isRecord(node.inputs))) {
    throw new Error(`${label}工作流不是 API 格式，请在 ComfyUI 中使用「导出（API）」重新导出后粘贴`);
  }
  return workflow as Record<string, unknown>;
}

// 采样参数和 LoRA 强度也开放给 Toonflow 调整：只认工作流里直接写了值（不是连线、不是占位符）的输入。
const paramInputs: Record<string, Record<string, string>> = {
  KSampler: { sampler_name: "采样器", scheduler: "调度器", steps: "步数", cfg: "CFG" },
  KSamplerAdvanced: { sampler_name: "采样器", scheduler: "调度器", steps: "步数", cfg: "CFG" },
  LoraLoaderModelOnly: { strength_model: "LoRA 强度" },
  LoraLoader: { strength_model: "LoRA 强度" },
};

function modelFields(workflow: Record<string, unknown>) {
  // ACT: 开放模型文件、Pixaroma 的 LoRA 列表，以及 paramInputs 里列出的采样参数和 LoRA 强度；其他参数仍以工作流为准，需要时再按输入名扩展。
  const fields = Object.entries(workflow).flatMap(([id, node]) => {
    const { class_type: classType, inputs, _meta: meta } = node as WorkflowNode;
    const nodeTitle = isRecord(meta) && typeof meta.title === "string" && meta.title.trim() ? meta.title.trim() : classType;
    return Object.entries(inputs).flatMap(([name, value]) => {
      const state = classType === "PixaromaLoraLoader" && name === "LoraLoaderState" ? loraState(value) : undefined;
      const file = typeof value === "string" && modelFilePattern.test(value);
      // LoRA 可以不选或选多个：标准加载节点按所选数量串联，Pixaroma 的列表式加载器改写它的列表。
      // 标准加载节点的文件名留空表示默认不用 LoRA。
      const chain = name === "lora_name" && (classType === "LoraLoaderModelOnly" || classType === "LoraLoader") && (file || value === "");
      const label = paramInputs[classType]?.[name];
      const param = !!label && (typeof value === "number" || (typeof value === "string" && !!value && !value.includes("{{")));
      if (!state && !file && !chain && !param) return [];
      return [{
        // 字段名由节点 id 与输入名组成，生成时据此写回；子图节点 id 里的冒号写作 Sub。
        field: `node${id.replace(/[^a-zA-Z0-9]+/g, "Sub")}${name.split(/[^a-zA-Z0-9]+/).filter(Boolean).map(part => part[0]!.toUpperCase() + part.slice(1)).join("")}`,
        id, name, classType, nodeTitle, label: label ?? "",
        kind: state ? "loraList" as const : chain ? "loraChain" as const : param ? "param" as const : "file" as const,
        value: state ? state.loras.filter(item => item.on).map(item => String(item.name)) : chain ? (file ? [value as string] : []) : value as string | number,
      }];
    });
  });
  // 同名节点的同一个输入（如两个「加载VAE」的 vae_name）带上节点 id 以便区分。
  return fields.map(item => ({
    ...item,
    title: `${item.nodeTitle}${fields.filter(other => other.nodeTitle === item.nodeTitle && other.name === item.name).length > 1 ? ` #${item.id}` : ""}（${item.kind === "file" ? item.name : item.kind === "param" ? item.label : "可多选，留空不用"}）`,
  }));
}

function loraState(value: unknown) {
  // Pixaroma 把 LoRA 列表存成 JSON 文本：{ loras: [{ name, on, sm, sc, triggers }] }。
  try {
    const state: unknown = JSON.parse(String(value));
    if (isRecord(state) && Array.isArray(state.loras) && state.loras.every(item => isRecord(item) && typeof item.name === "string")) {
      return state as Record<string, unknown> & { loras: Record<string, unknown>[] };
    }
  } catch { /* 不是 LoRA 列表 */ }
  return undefined;
}

function applyLoraChain(workflow: Record<string, unknown>, id: string, names: string[]) {
  const node = workflow[id] as WorkflowNode;
  // 输出依次为 MODEL、CLIP（仅模型的加载节点只有 MODEL），不用 LoRA 时下游改接到对应的上游。
  const upstream = [node.inputs.model, node.inputs.clip];
  const last = names.length > 1 ? `${id}_lora${names.length}` : id;
  // 先改接下游，再串联新增的加载节点，避免把串联内部的连线也改掉。
  for (const other of Object.values(workflow) as WorkflowNode[]) {
    for (const [key, value] of Object.entries(other.inputs)) {
      if (Array.isArray(value) && String(value[0]) === id) other.inputs[key] = names.length ? [last, value[1]] : upstream[Number(value[1])];
    }
  }
  if (!names.length) { delete workflow[id]; return; }
  node.inputs.lora_name = names[0];
  // ACT: 多选的 LoRA 共用工作流里这个节点的强度；需要分别设置强度时再为每个 LoRA 增加强度项。
  names.slice(1).forEach((name, index) => {
    const previous = index ? `${id}_lora${index + 1}` : id;
    workflow[`${id}_lora${index + 2}`] = {
      ...node,
      inputs: { ...node.inputs, lora_name: name, model: [previous, 0], ...(node.inputs.clip === undefined ? {} : { clip: [previous, 1] }) },
    };
  });
}

function applyModelFields(workflow: Record<string, unknown>, options: Record<string, unknown>) {
  const fields = modelFields(workflow);
  const targets = Object.entries(options).map(([field, value]) => {
    const target = fields.find(item => item.field === field);
    if (!target) throw new Error(`不支持的参数：${field}（更换过工作流时，请在媒体模型设置中重新点「获取模型」）`);
    return { target, value };
  });
  // 采样参数和强度先写：串联多个 LoRA 时新节点复制原节点的输入，强度要先改好。
  for (const { target, value } of targets.filter(item => item.target.kind === "param")) {
    const node = workflow[target.id] as WorkflowNode;
    if (typeof target.value === "number") {
      if (typeof value !== "number" || !Number.isFinite(value)) throw new Error(`${target.title}须为数字`);
      // KSamplerAdvanced 按 end_at_step 截止，原来跑满全部步数时跟着新步数走，避免改了步数却在半路停下。
      if (target.classType === "KSamplerAdvanced" && target.name === "steps" && typeof node.inputs.end_at_step === "number" && node.inputs.end_at_step >= target.value) {
        node.inputs.end_at_step = value;
      }
    } else if (typeof value !== "string" || !value.trim()) throw new Error(`${target.title}须选择一项`);
    node.inputs[target.name] = value;
  }
  for (const { target, value } of targets.filter(item => item.target.kind !== "param")) {
    const node = workflow[target.id] as WorkflowNode;
    if (target.kind === "file") {
      if (typeof value !== "string" || !value.trim()) throw new Error(`${target.title}须选择一个模型文件`);
      node.inputs[target.name] = value;
      continue;
    }
    // 兼容改成多选之前保存的单个文件名。
    const names = [...new Set(Array.isArray(value) ? value : [value])];
    if (!names.every((name): name is string => typeof name === "string" && !!name.trim())) throw new Error(`${target.title}须为 LoRA 文件名`);
    if (target.kind === "loraChain") { applyLoraChain(workflow, target.id, names); continue; }
    const state = loraState(node.inputs[target.name])!;
    // 原列表里已有的保留各自强度，新选的按强度 1 加入，没选的去掉。
    node.inputs[target.name] = JSON.stringify({
      ...state,
      loras: names.map(name => ({ ...(state.loras.find(item => item.name === name) ?? { sm: 1, sc: 1, triggers: [] }), name, on: true })),
    });
  }
  // 工作流里留空、本次也没选的 LoRA 加载节点直接跳过，空文件名过不了 ComfyUI 的校验。
  for (const item of fields) {
    if (item.kind === "loraChain" && !item.value.length && !(item.field in options)) applyLoraChain(workflow, item.id, []);
  }
}

async function missingFiles(ctx: Context, workflow: Record<string, unknown>, signal: AbortSignal) {
  // 提交被拒绝时才查一次：把工作流里每个模型文件和这台 ComfyUI 实际安装的文件对一遍，一次列全缺的文件。
  const info: unknown = await (await send(ctx, "/object_info", { signal }, "读取 ComfyUI 节点定义")).json();
  if (!isRecord(info)) return [];
  return modelFields(workflow).flatMap(item => {
    if (item.kind === "loraList" || item.kind === "param") return [];
    const choices = inputChoices(info, item.classType, item.name);
    const names = Array.isArray(item.value) ? item.value : [item.value];
    // 没有该节点或读不到可选文件时不判断，交给 ComfyUI 自己的报错。
    return choices.length ? names.filter(name => !choices.includes(name)).map(name => `${name}（${item.nodeTitle} 的 ${item.name}）`) : [];
  });
}

// 数字输入在节点定义里写成 ["INT" 或 "FLOAT", { min, max, step }]。
function inputRange(info: Record<string, unknown>, classType: string, name: string) {
  const nodeInfo = info[classType];
  const input = isRecord(nodeInfo) ? nodeInfo.input : undefined;
  const definition = isRecord(input)
    ? [input.required, input.optional].map(group => isRecord(group) ? group[name] : undefined).find(item => Array.isArray(item))
    : undefined;
  const extra = Array.isArray(definition) && isRecord(definition[1]) ? definition[1] : {};
  return Object.fromEntries(["min", "max", "step"].flatMap(key => typeof extra[key] === "number" ? [[key, extra[key]]] : []));
}

function inputChoices(info: Record<string, unknown>, classType: string, name: string) {
  const nodeInfo = info[classType];
  const input = isRecord(nodeInfo) ? nodeInfo.input : undefined;
  const definition = isRecord(input)
    ? [input.required, input.optional].map(group => isRecord(group) ? group[name] : undefined).find(item => Array.isArray(item))
    : undefined;
  // 旧格式首项就是选项数组，新格式为 ["COMBO", { options }]。
  const [first, extra] = Array.isArray(definition) ? definition : [];
  const list = Array.isArray(first) ? first : isRecord(extra) ? extra.options : undefined;
  return Array.isArray(list) ? list.filter((item): item is string => typeof item === "string") : [];
}

function placeholders(value: unknown, found = new Set<string>()) {
  if (typeof value === "string") for (const match of value.matchAll(placeholderPattern)) found.add(match[1]!);
  else if (Array.isArray(value)) value.forEach(item => placeholders(item, found));
  else if (isRecord(value)) Object.values(value).forEach(item => placeholders(item, found));
  return found;
}

function fill(value: unknown, values: Values): unknown {
  if (typeof value === "string") {
    // 整个值就是占位符时保留数字类型，否则按文本替换。
    const whole = /^\{\{(\w+)\}\}$/.exec(value);
    if (whole) return values[whole[1]!];
    return value.replace(placeholderPattern, (_, name: string) => String(values[name]));
  }
  if (Array.isArray(value)) return value.map(item => fill(item, values));
  if (isRecord(value)) return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, fill(item, values)]));
  return value;
}

function inputLabel(name: string) {
  if (name === "firstFrame") return "首帧";
  if (name === "lastFrame") return "尾帧";
  return `第 ${name.slice(5)} 张参考图`;
}

function convertRefs(prompt: string, format: unknown, imageCount: number) {
  if (typeof format !== "string" || !format.includes("{n}")) return prompt;
  // 文本参考会以「参考 N：」段落附在提示词末尾，其余参考按顺序对应参考图。
  const textRefs = [...prompt.matchAll(/^参考 (\d+)：$/gm)].map(match => Number(match[1]));
  // ACT: 自定义供应商拿不到宿主的引用顺序，只能按上面的规则推算；内容为空的文本参考不会出现在提示词里，排在图片前面时编号会错位。
  return prompt.replace(/\{\{ref (\d+)\}\}/g, (marker, value: string) => {
    const index = Number(value);
    if (textRefs.includes(index)) return `参考 ${index}`;
    const picture = index - textRefs.filter(item => item < index).length;
    if (picture < 1 || picture > imageCount) throw new Error(`提示词中的 ${marker} 没有对应的参考图`);
    return format.replaceAll("{n}", String(picture));
  });
}

function globalText(value: unknown, title: string) {
  if (value !== undefined && value !== null && typeof value !== "string") throw new Error(`${title}须为文本`);
  return (value ?? "").trim();
}

function promptValues(found: Set<string>, prompt: string, other: unknown, globalNegative = ""): Values {
  const { negativePrompt: localNegative = "", seed = -1 } = isRecord(other) ? other : {};
  if (typeof localNegative !== "string") throw new Error("负面提示词须为文本");
  // 全局负面提示词在前，本次填写的接在后面。
  const negativePrompt = [globalNegative, localNegative.trim()].filter(Boolean).join(", ");
  if (typeof seed !== "number" || !Number.isSafeInteger(seed) || seed < -1) throw new Error("种子须为 -1 或非负整数");
  if (!found.has("prompt")) throw new Error("工作流中缺少 {{prompt}} 占位符，提示词无法写入");
  if (negativePrompt && !found.has("negativePrompt")) throw new Error("工作流中缺少 {{negativePrompt}} 占位符，负面提示词无法写入");
  if (seed >= 0 && !found.has("seed")) throw new Error("工作流中缺少 {{seed}} 占位符，指定的种子无法写入");
  return { prompt, negativePrompt, seed: seed >= 0 ? seed : Math.floor(Math.random() * 2 ** 48) };
}

function mediaInputs(found: Set<string>, images: MediaInput[], firstFrame?: MediaInput, lastFrame?: MediaInput) {
  const inputs: Record<string, MediaInput> = {};
  if (firstFrame) inputs.firstFrame = firstFrame;
  if (lastFrame) inputs.lastFrame = lastFrame;
  // ACT: 单图模式可能只传 images；工作流只有首帧占位符时把这一张当首帧。
  if (!firstFrame && images.length === 1 && found.has("firstFrame") && !found.has("image1")) inputs.firstFrame = images[0]!;
  else images.forEach((image, index) => { inputs[`image${index + 1}`] = image; });
  for (const name of Object.keys(inputs)) {
    if (!found.has(name)) throw new Error(`工作流中缺少 {{${name}}} 占位符，无法使用${inputLabel(name)}`);
  }
  return inputs;
}

async function readInput(ctx: Context, input: MediaInput, signal: AbortSignal) {
  if (input.type === "binary") return { data: input.data, mimeType: input.mimeType };
  if (input.type === "base64") return { data: new Uint8Array(Buffer.from(input.data, "base64")), mimeType: input.mimeType };
  const response = await ctx.tool.fetch(input.url, { signal });
  if (!response.ok) throw new Error(`读取参考图失败（HTTP ${response.status}）`);
  return {
    data: new Uint8Array(await response.arrayBuffer()),
    mimeType: input.mimeType ?? response.headers.get("content-type")?.split(";")[0]?.trim() ?? "",
  };
}

async function upload(ctx: Context, name: string, input: MediaInput, signal: AbortSignal) {
  const { data, mimeType } = await readInput(ctx, input, signal);
  if (!/^image\/(png|jpeg|webp|gif|bmp)$/.test(mimeType)) throw new Error(`${inputLabel(name)}格式不受支持：${mimeType || "未知"}`);
  // 同内容同名：ComfyUI 发现同名同内容会直接复用，不同内容会自动改名，不会覆盖已有文件。
  const fileName = `toonflow_${ctx.tool.hash(data).toString(16)}.${mimeType.slice(6).replace("jpeg", "jpg")}`;
  const boundary = `----toonflow${Math.random().toString(16).slice(2)}`;
  const encoder = new TextEncoder();
  const body = new Blob([
    encoder.encode(`--${boundary}\r\nContent-Disposition: form-data; name="image"; filename="${fileName}"\r\nContent-Type: ${mimeType}\r\n\r\n`),
    data,
    encoder.encode(`\r\n--${boundary}\r\nContent-Disposition: form-data; name="type"\r\n\r\ninput\r\n--${boundary}--\r\n`),
  ]);
  const response = await send(ctx, "/upload/image", {
    method: "POST",
    headers: { "Content-Type": `multipart/form-data; boundary=${boundary}` },
    body,
    signal,
  }, `上传${inputLabel(name)}`);
  const result: unknown = await response.json();
  if (!isRecord(result) || typeof result.name !== "string") throw new Error(`上传${inputLabel(name)}后 ComfyUI 未返回文件名`);
  return typeof result.subfolder === "string" && result.subfolder ? `${result.subfolder}/${result.name}` : result.name;
}

function executionError(messages: unknown) {
  const item = Array.isArray(messages)
    ? messages.find(entry => Array.isArray(entry) && (entry[0] === "execution_error" || entry[0] === "execution_interrupted"))
    : undefined;
  if (item?.[0] === "execution_interrupted") return "任务在 ComfyUI 中被中断";
  const detail = item?.[1];
  return isRecord(detail) ? `节点 ${detail.node_id}（${detail.node_type}）执行出错：${detail.exception_message}` : "ComfyUI 执行失败";
}

async function download(ctx: Context, task: TaskData, outputs: unknown, signal: AbortSignal): Promise<MediaAsset[]> {
  // 内置的图生图、超分工作流只有一个保存节点，不读输出节点配置。
  const outputNode = task.kind ? "" : String((task.mediaType === "image" ? ctx.config.imageOutputNode : ctx.config.videoOutputNode) ?? "").trim();
  if (!isRecord(outputs)) throw new Error("ComfyUI 未返回输出结果");
  if (outputNode && !(outputNode in outputs)) throw new Error(`输出节点 ${outputNode} 没有产生文件`);
  // 只取保存节点写入 output 目录的文件，预览节点的 temp 文件不算最终结果。
  const files = Object.entries(outputs)
    .filter(([id]) => !outputNode || id === outputNode)
    .flatMap(([, output]) => isRecord(output) ? Object.values(output).flat() : [])
    .filter((file): file is { filename: string; subfolder?: string; type: string } =>
      isRecord(file) && typeof file.filename === "string" && file.type === "output")
    .map(file => ({ ...file, mimeType: mimeTypes[file.filename.split(".").pop()?.toLowerCase() ?? ""] ?? "" }))
    .filter(file => file.mimeType.startsWith(`${task.mediaType}/`));
  if (!files.length) {
    throw new Error(`工作流没有输出${task.mediaType === "image" ? "图片" : "视频（GIF 不算视频，请输出 MP4/WebM）"}文件，请使用保存节点而不是预览节点`);
  }
  const assets: MediaAsset[] = [];
  for (const file of files) {
    const query = new URLSearchParams({ filename: file.filename, subfolder: file.subfolder ?? "", type: "output" });
    const response = await send(ctx, `/view?${query}`, { signal }, "下载结果");
    assets.push({ mediaType: task.mediaType, type: "binary", data: new Uint8Array(await response.arrayBuffer()), mimeType: file.mimeType });
  }
  return assets;
}

async function waitResult(ctx: Context, task: TaskData, signal: AbortSignal) {
  while (true) {
    // 先查队列再查历史：ComfyUI 先写历史再移出队列，这个顺序不会漏掉刚完成的任务。
    const queue: unknown = await (await send(ctx, "/queue", { signal }, "查询队列")).json();
    const queued = isRecord(queue) && [queue.queue_running, queue.queue_pending].some(list =>
      Array.isArray(list) && list.some(item => Array.isArray(item) && item[1] === task.promptId));
    if (!queued) {
      const history: unknown = await (await send(ctx, `/history/${encodeURIComponent(task.promptId)}`, { signal }, "查询任务")).json();
      const entry = isRecord(history) ? history[task.promptId] : undefined;
      if (!isRecord(entry)) throw new Error("ComfyUI 中找不到该任务，可能已重启或清除了历史记录");
      const status = isRecord(entry.status) ? entry.status : {};
      if (status.status_str === "error") throw Object.assign(new Error(executionError(status.messages)), { code: "MEDIA_TASK_FAILED" });
      return download(ctx, task, entry.outputs, signal);
    }
    await sleep(2000, signal);
  }
}

async function lms(ctx: Context, args: string[], timeout = 60000) {
  const command = String(ctx.config.lmsCommand ?? "").trim() || "lms";
  const { exitCode, stdout, stderr } = await ctx.tool.terminal([command, ...args], { timeout });
  if (exitCode !== 0) throw new Error(`LM Studio 命令 ${args[0]} 失败（退出码 ${exitCode}）：${(stderr || stdout).trim().slice(0, 300)}`);
  return stdout;
}

async function loadedLlms(ctx: Context): Promise<LoadedLlm[]> {
  const stdout = await lms(ctx, ["ps", "--json"]);
  const list: unknown = JSON.parse(stdout.slice(stdout.indexOf("[")) || "[]");
  return Array.isArray(list) ? list.filter((item): item is LoadedLlm => isRecord(item) && item.type === "llm" && typeof item.modelKey === "string") : [];
}

async function releaseLmStudio(ctx: Context, signal: AbortSignal) {
  if (!ctx.config.unloadLmStudio) return [];
  // ACT: 等 LM Studio 连续 3 秒没有进行中的请求再卸载，不打断正在生成的回复；AI 助手可能在同一轮里继续等结果，LM Studio 开着自动加载时会把模型装回来。最多等 5 分钟，仍在忙就不卸载。
  const deadline = Date.now() + 5 * 60000;
  let stableSince = 0;
  let lastSeen = "";
  while (true) {
    const models = await loadedLlms(ctx);
    if (!models.length) return [];
    const snapshot = JSON.stringify(models.map(model => [model.identifier, model.status, model.queued, model.lastUsedTime]));
    const idle = models.every(model => model.status === "idle" && !model.queued);
    if (!idle || snapshot !== lastSeen) stableSince = idle ? Date.now() : 0;
    lastSeen = snapshot;
    if (stableSince && Date.now() - stableSince >= 3000) {
      await lms(ctx, ["unload", "--all"]);
      return models;
    }
    if (Date.now() > deadline) return [];
    await sleep(1000, signal);
  }
}

async function strata(ctx: Context, args: string[], timeout: number) {
  const command = String(ctx.config.strataCommand ?? "").trim() || "strata";
  const profile = String(ctx.config.strataProfile ?? "").trim() || "app-1";
  const { exitCode, stdout, stderr } = await ctx.tool.terminal([command, ...args, "--profile", profile, "--output", "json"], { timeout });
  let result: unknown;
  try { result = JSON.parse(stdout.slice(stdout.indexOf("{"), stdout.lastIndexOf("}") + 1)); } catch { /* 下面按失败处理 */ }
  if (exitCode !== 0 || !isRecord(result) || result.ok !== true) {
    const message = isRecord(result) && isRecord(result.error) ? result.error.message : isRecord(result) ? result.error : undefined;
    throw new Error(`Strata 命令 ${args.join(" ")} 失败（退出码 ${exitCode}）：${String(message ?? (stderr || stdout).trim()).slice(0, 300)}`);
  }
  return result;
}

async function stopStrata(ctx: Context) {
  if (!ctx.config.stopStrata) return;
  const status = await strata(ctx, ["runtime", "status"], 60000);
  // 只有就绪、启动中、启动失败的实例能停；已经停了就不用管。
  if (!["ready", "starting", "failed"].includes(String(status.state))) return;
  // ACT: 只停不重启，Strata 没有按请求自动加载，回到写作阶段时在 Strata 里手动启动（约 1 分钟）。
  await strata(ctx, ["runtime", "stop", "--wait", "120"], 180000);
}

async function queueBusy(ctx: Context, signal: AbortSignal) {
  const queue: unknown = await (await send(ctx, "/queue", { signal }, "查询队列")).json();
  return isRecord(queue) && [queue.queue_running, queue.queue_pending].some(list => Array.isArray(list) && list.length > 0);
}

async function restoreLmStudio(ctx: Context, models: LoadedLlm[], signal: AbortSignal) {
  if (!models.length) return;
  // 同时提交多张时，等 ComfyUI 把排队的任务都跑完再加载，避免语言模型和后面的任务抢显存。
  while (await queueBusy(ctx, signal)) await sleep(3000, signal);
  await freeComfyVram(ctx, signal);
  const current = await loadedLlms(ctx);
  for (const model of models) {
    const loaded = current.find(item => item.identifier === model.identifier);
    if (loaded?.contextLength === model.contextLength) continue;
    // 生成期间被对话按默认设置自动加载的，换回原来的上下文长度。
    // ACT: 加载回来的模型不设闲置自动卸载，LM Studio 关闭自动加载（JIT）时对话才不会因模型被闲置卸载而失败。
    if (loaded) await lms(ctx, ["unload", model.identifier]);
    await lms(ctx, ["load", model.modelKey, "--identifier", model.identifier, "--context-length", String(model.contextLength), "-y"], 600000);
  }
}

async function waitAndRelease(ctx: Context, task: TaskData, signal: AbortSignal) {
  try {
    return await waitResult(ctx, task, signal);
  } finally {
    // ACT: 还有任务排队时不释放，留给后面的任务直接用；释放失败不影响本次结果，取消后也不再请求。
    if (!signal.aborted && !(await queueBusy(ctx, signal).catch(() => false))) await freeComfyVram(ctx, signal);
  }
}

async function freeComfyVram(ctx: Context, signal: AbortSignal) {
  // 只把模型移出显存、留在内存缓存，下次生成装回较快。
  if (!ctx.config.releaseComfyVram) return;
  await send(ctx, "/free", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ unload_models: true }),
    signal,
  }, "释放 ComfyUI 显存").catch(() => undefined);
}

function workflowSource(config: Config, kind: WorkflowKind) {
  if (kind === "edit") return JSON.stringify(editWorkflow);
  if (kind === "upscale") return JSON.stringify(upscaleWorkflow);
  if (kind === "video") return config.videoWorkflow;
  // 没粘贴图片工作流时用内置的默认工作流。
  return String(config.imageWorkflow ?? "").trim() ? config.imageWorkflow : JSON.stringify(imageWorkflow);
}

async function run(ctx: Context, kind: WorkflowKind, request: { prompt: string; other?: unknown }, sizes: Values,
  images: MediaInput[], firstFrame?: MediaInput, lastFrame?: MediaInput) {
  const workflow = parseWorkflow(workflowSource(ctx.config, kind), kind);
  // 先写入所选的模型文件，再处理占位符；其余未声明的参数在这里被拒绝。
  const { negativePrompt: _negativePrompt, seed: _seed, keepUnchanged, ...options } = isRecord(request.other) ? request.other : {};
  if ((kind === "edit" || kind === "upscale") && Object.keys(options).length) {
    throw new Error(`${kind === "edit" ? "图生图" : "超分"}不支持的参数：${Object.keys(options).join("、")}`);
  }
  if (kind === "edit" && keepUnchanged === true) {
    // 供应商脚本运行在受限环境里，没有 structuredClone，用 JSON 复制节点。
    Object.assign(workflow, JSON.parse(JSON.stringify(keepUnchangedNodes)));
    (workflow["32"] as WorkflowNode).inputs.images = ["59", 0];
  }
  applyModelFields(workflow, options);
  const found = placeholders(workflow);
  let values: Values = { ...sizes };
  // 超分只放大参考图，提示词不进工作流。
  if (kind !== "upscale") {
    // ACT: Qwen-Image-Edit 的文本编码器把参考图依次标成 Picture 1、2、3，中文提示词里写「图1」同样能识别。
    const refFormat = kind === "image" ? ctx.config.imageRefFormat : kind === "video" ? ctx.config.videoRefFormat : "图{n}";
    let prompt = convertRefs(request.prompt, refFormat, images.length);
    let globalNegative = "";
    if (kind === "image") {
      // 全局提示词只用于图片工作流（MOSS），正面的放在本次提示词前面。
      prompt = [globalText(ctx.config.globalPositivePrompt, "全局正面提示词"), prompt].filter(Boolean).join("\n");
      globalNegative = globalText(ctx.config.globalNegativePrompt, "全局负面提示词");
    }
    if (kind === "edit") prompt += editSuffix;
    values = { ...promptValues(found, prompt, request.other, globalNegative), ...sizes };
  }
  const inputs = mediaInputs(found, images, firstFrame, lastFrame);
  const missing = [...found].filter(name => !(name in values) && !(name in inputs));
  const unknown = missing.find(name => !/^(image\d+|firstFrame|lastFrame)$/.test(name));
  if (unknown) throw new Error(`工作流中的占位符 {{${unknown}}} 不受支持`);
  // ACT: 没提供的参考图按可选输入处理：删掉读取它的节点和连到这些节点的输入；若删掉的是必填输入，由 ComfyUI 校验报错。
  const removed = Object.keys(workflow).filter(id => missing.some(name => placeholders(workflow[id]).has(name)));
  for (const id of removed) delete workflow[id];
  for (const node of Object.values(workflow) as { inputs: Record<string, unknown> }[]) {
    for (const [key, value] of Object.entries(node.inputs)) {
      if (Array.isArray(value) && removed.includes(String(value[0]))) delete node.inputs[key];
    }
  }
  return guarded(ctx, async signal => {
    await stopStrata(ctx);
    const released = await releaseLmStudio(ctx, signal);
    try {
      for (const [name, input] of Object.entries(inputs)) values[name] = await upload(ctx, name, input, signal);
      const response = await send(ctx, "/prompt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: fill(workflow, values), client_id: "toonflow" }),
        signal,
      }, removed.length ? `提交工作流（未提供的${missing.map(inputLabel).join("、")}已从工作流移除）` : "提交工作流").catch(async (error: unknown) => {
        // ComfyUI 的校验报错一次只说一个节点，缺模型文件时改成一次列全，并告诉用户去哪里补。
        const files = signal.aborted ? [] : await missingFiles(ctx, workflow, signal).catch(() => []);
        if (!files.length) throw error;
        throw new Error(`这台 ComfyUI 里缺少模型文件：${files.join("、")}。请先下载并放进 ComfyUI 对应的 models 目录（清单和下载地址见供应商说明里的「需要先下载的模型」），在 ComfyUI 里把对应的官方模板跑通后再生成；已经装了别的版本时，在「设置 → 媒体模型」点本供应商的「获取模型」，再到生成节点的设置里改选。`);
      });
      const result: unknown = await response.json();
      if (!isRecord(result) || typeof result.prompt_id !== "string") throw new Error("ComfyUI 未返回任务编号");
      const task: TaskData = kind === "edit" || kind === "upscale" ? { promptId: result.prompt_id, mediaType: "image", kind } : { promptId: result.prompt_id, mediaType: kind };
      await ctx.saveTaskData?.(task);
      return await waitAndRelease(ctx, task, signal);
    } finally {
      // ACT: 加载失败不影响已生成的结果，下次对话时 LM Studio 会按默认设置自动加载；取消后宿主也会中止命令行，此时同样交给自动加载。
      if (!signal.aborted) await restoreLmStudio(ctx, released, signal).catch(() => undefined);
    }
  });
}

function ratioParts(ratio: string) {
  const [width, height] = ratio.split(":").map(Number);
  if (!width || !height) throw new Error(`比例无效：${ratio}`);
  return [width, height] as const;
}

export default {
  id: "comfyuiLocal",
  label: "本地 ComfyUI",
  version: "2.0.18",
  readme: "## 本地 ComfyUI\n\n通过 HTTP 调用自己部署的 ComfyUI，无需 API Key。\n\n### 需要先下载的模型\n本供应商不会替你下载模型。生成前先在 ComfyUI 里把下面的模型装好并跑通，缺文件时生成会报错并列出缺的文件。最省事的办法是在 ComfyUI 的模板库里打开对应的官方模板，它会提示下载缺少的模型。\n\n**MOSS-Image 文生图（默认图片工作流，官方模板「MOSS-Image：文本生图」，共约 13 GB）**\n- `models/diffusion_models/moss_image_sft_int8_convrot.safetensors`（约 5.4 GB）\n- `models/text_encoders/qwen3.5_9b_w4a8_gptq.safetensors`（约 7.3 GB）\n- `models/vae/flux2-vae_small.safetensors`（约 0.25 GB）\n\n**Qwen-Image-Edit 2511 图生图（内置工作流，官方模板「Qwen Image Edit 2511 - 材质替换」，共约 31 GB）**\n- `models/diffusion_models/qwen_image_edit_2511_fp8mixed.safetensors`（约 20.5 GB）\n- `models/text_encoders/qwen_2.5_vl_7b_fp8_scaled.safetensors`（约 9.4 GB）\n- `models/vae/qwen_image_vae.safetensors`（约 0.25 GB）\n- `models/loras/Qwen-Image-Edit-2511-Lightning-4steps-V1.0-bf16.safetensors`（约 0.85 GB）\n\n**SeedVR2 两倍超分（内置工作流，需要先安装自定义节点 ComfyUI-SeedVR2_VideoUpscaler，共约 9 GB）**\n- `models/SEEDVR2/seedvr2_ema_7b_fp8_e4m3fn_mixed_block35_fp16.safetensors`（约 8.5 GB）\n- `models/SEEDVR2/ema_vae_fp16.safetensors`（约 0.5 GB）\n\n这两个文件没有时，SeedVR2 节点第一次运行会自己下载。\n\n装的是同一模型的其他版本（如 bf16）时，点「获取模型」后在生成节点的设置里改选即可。视频没有默认工作流，需要自己粘贴。\n\n### 使用自己的工作流\n1. 在 ComfyUI 中打开能正常出图的工作流，菜单选择「导出（API）」得到 JSON。\n2. 用文本编辑器打开 JSON，把需要由 Toonflow 填入的值改成占位符（带引号的字符串），例如 `\"text\": \"{{prompt}}\"`、`\"seed\": \"{{seed}}\"`。\n3. 把整份 JSON 粘贴到对应的「图片工作流」或「视频工作流」配置中保存。\n\n### 占位符\n- `{{prompt}}`：提示词（必填，可写在文本中间，如 `\"masterpiece, {{prompt}}\"`）\n- `{{negativePrompt}}`：负面提示词\n- `{{seed}}`：种子，节点设置为 -1 时每次随机\n- `{{width}}`、`{{height}}`：按所选尺寸/比例或分辨率/比例计算的宽高（图片取 64 的倍数，视频按「视频尺寸倍数」取整，MiniMax H3 等模型需设为 32）\n- `{{image1}}`、`{{image2}}`…：参考图，放在 LoadImage 节点的 `image` 输入；本次没提供的参考图会连同读取它的节点和对应连线一起移除\n- 视频额外支持 `{{firstFrame}}`、`{{lastFrame}}`（首尾帧）、`{{duration}}`（秒）、`{{fps}}`（配置的帧率）、`{{frames}}`（时长×帧率+1）\n\n整个值就是占位符时会按数字写入，因此宽高、种子、帧数可以直接写成 `\"{{width}}\"`。\n\n### 参考标记\n填写「参考标记格式」（如 `<Picture {n}>`）后，提示词里的 `{{ref N}}` 会换成第几张参考图对应的标记；指向文本参考的标记换成「参考 N」。留空则原样传递。\n\n### 在 Toonflow 里切换模型文件\n工作流里值为模型文件名的输入（UNet、CLIP、VAE、LoRA、Checkpoint 等）可以在生成节点的设置里直接切换，不用回 ComfyUI 改工作流。粘贴或更换工作流、在 ComfyUI 里安装了新模型之后，在「设置 → 媒体模型」里点本供应商的「获取模型」，下拉选项会按这台 ComfyUI 当前安装的文件刷新。LoRA 可以不选，也可以选多个：标准的 LoRA 加载节点（LoraLoader、LoraLoaderModelOnly）不选时会从工作流里跳过（工作流里把它的文件名留空，表示默认不用），多选时按所选顺序串联，强度都用工作流里这个节点的值；Pixaroma 的 LoRAs 节点按所选改写列表，原来就在列表里的保留各自强度，新选的强度为 1。工作流里写死数值的 KSampler（含高级版）的采样器、调度器、步数、CFG，以及 LoRA 加载节点的强度，也会出现在生成节点的设置里，默认值取自工作流；高级版改步数时，原来跑满全部步数的结束步数会跟着改。其他参数仍以工作流为准。\n\n### 全局提示词（图片工作流）\n配置里的「图片全局正面提示词」「图片全局负面提示词」会自动带到每一次图片工作流出图：正面的放在本次提示词前面，负面的放在节点里填的负面提示词前面。只作用于图片工作流，不影响图生图和视频。\n\n### Qwen-Image-Edit 2511 图生图（内置）\n模型「Qwen-Image-Edit 2511 图生图」使用内置工作流，不用粘贴：Lightning 4 步 LoRA 固定开启，不开放模型文件和 LoRA 切换。需要 ComfyUI 里有 `qwen_image_edit_2511_fp8mixed.safetensors`、`qwen_2.5_vl_7b_fp8_scaled.safetensors`、`qwen_image_vae.safetensors` 和 `Qwen-Image-Edit-2511-Lightning-4steps-V1.0-bf16.safetensors`。\n- 需要 1 到 3 张参考图（@ 角色、场景或要修改的原图），提示词里 @ 的参考图会写成「图1」「图2」「图3」。\n- 出图尺寸跟随第一张参考图（缩放到约 100 万像素），节点里的比例和尺寸不生效。加气泡、改局部时把原图放在第一张；要出新的单页，就把同比例的图放在第一张。\n- 会自动追加一句「参考图中已有的文字保持原样」，避免已有文字被擦掉；要改字时在提示词里明确写出。\n\n### SeedVR2 两倍超分（内置）\n模型「SeedVR2 两倍超分」使用内置工作流，不用粘贴：连接 1 张图片，输出短边和长边都是原图的两倍，比例不变（如 832×1248 → 1664×2496）。提示词不起作用，节点里的比例和尺寸也不生效；种子固定，同一张图每次放大的结果相同。适合作为出图的最后一步，放大 Qwen 图生图约 100 万像素的成品；放在图生图之前没有意义，图生图会把尺寸缩回 100 万像素。在 32 GB 显存的显卡上，放大一张 832×1248 的图约 25 秒。\n\n### 注意\n- 工作流没有写宽高、帧数占位符时，界面上选的尺寸、比例、分辨率和时长不会生效，以工作流里的固定值为准。\n- 结果只读取保存节点（如 SaveImage、视频合成节点）写到 output 目录的文件；有多个保存节点时可填写「输出节点 ID」只取其中一个。\n- 地址是 Toonflow 服务端能访问的地址；Toonflow 运行在 Docker 或另一台机器时不能填 127.0.0.1。\n- 在 Toonflow 中停止等待不会停止 ComfyUI 中已提交的任务。\n\n### 和本地 LM Studio 共用显卡\n- 「生成时临时卸载 LM Studio 模型」：提交前等 LM Studio 连续 3 秒没有进行中的请求，记下已加载的模型和上下文长度后执行 `lms unload --all`；生成结束后按原来的上下文长度加载回来。最多等 5 分钟，仍在使用就不卸载。生成期间和 AI 助手对话会让 LM Studio 按默认设置提前加载模型，生成结束后会换回原设置。需要桌面版 Toonflow，安装时会提示本供应商包含命令行调用。\n- 「生成后把 ComfyUI 模型移出显存」：任务结束后让 ComfyUI 把模型移到内存缓存，给语言模型腾出显存；下次生成从内存装回。\n\n### 和本地 Strata 共用显卡\n- 「生成前停掉 Strata」：提交前查 Strata 配置档的状态，在运行就执行 `strata runtime stop`，释放它占的显存和内存（约 20 GB 显存、55 GB 内存）。只停不重启：Strata 不会按请求自动加载，回到写作阶段时在 Strata 桌面程序里点启动（约 1 分钟）。\n- 让 AI 助手生成前，先把对话模型切到 LM Studio 的模型（最好开新对话）。如果对话模型就是 Strata，它在生成时被停掉，助手拿到结果后无法接着回复，但画面照样会生成出来。",
  rules: [
    {
      type: "input", field: "baseUrl", title: "ComfyUI 地址", value: "http://127.0.0.1:8188",
      validate: [{ required: true, message: "请填写 ComfyUI 地址" }],
    },
    {
      type: "input", field: "imageWorkflow", title: "图片工作流（API 格式 JSON）", value: "", required: false,
      props: { type: "textarea", rows: 6, placeholder: "留空使用内置的 MOSS-Image 默认工作流；要用自己的工作流时粘贴带 {{prompt}} 等占位符的 API 格式 JSON" },
    },
    {
      type: "input", field: "imageOutputNode", title: "图片输出节点 ID（可选）", value: "", required: false,
      props: { placeholder: "留空则读取所有保存节点的图片" },
    },
    {
      type: "input", field: "globalPositivePrompt", title: "图片全局正面提示词（可选）", value: "", required: false,
      props: { type: "textarea", rows: 3, placeholder: "每次图片工作流出图都放在提示词前面，如画风、质量词；不用于图生图和视频" },
    },
    {
      type: "input", field: "globalNegativePrompt", title: "图片全局负面提示词（可选）", value: "", required: false,
      props: { type: "textarea", rows: 3, placeholder: "每次图片工作流出图都带上，节点里填的负面提示词接在后面；不用于图生图和视频" },
    },
    {
      type: "input", field: "videoWorkflow", title: "视频工作流（API 格式 JSON）", value: "", required: false,
      props: { type: "textarea", rows: 6, placeholder: "粘贴带 {{prompt}} 等占位符的 API 格式工作流" },
    },
    {
      type: "input", field: "videoOutputNode", title: "视频输出节点 ID（可选）", value: "", required: false,
      props: { placeholder: "留空则读取所有保存节点的视频" },
    },
    {
      type: "inputNumber", field: "videoFps", title: "视频帧率", value: 16,
      props: { min: 1, max: 120, precision: 0 },
    },
    {
      type: "inputNumber", field: "videoSizeMultiple", title: "视频尺寸倍数", value: 32,
      props: { min: 1, max: 128, precision: 0 },
    },
    {
      type: "input", field: "imageRefFormat", title: "图片参考标记格式（可选）", value: "", required: false,
      props: { placeholder: "如 <Picture {n}>；留空则原样传递 {{ref N}}" },
    },
    {
      type: "input", field: "videoRefFormat", title: "视频参考标记格式（可选）", value: "<Picture {n}>", required: false,
      props: { placeholder: "如 <Picture {n}>；留空则原样传递 {{ref N}}" },
    },
    {
      type: "inputNumber", field: "timeoutMinutes", title: "等待超时（分钟）", value: 30,
      props: { min: 1, max: 1440, precision: 0 },
    },
    {
      type: "switch", field: "unloadLmStudio", title: "生成时临时卸载 LM Studio 模型", value: false,
    },
    {
      type: "input", field: "lmsCommand", title: "lms 命令路径", value: "lms",
      props: { placeholder: "lms 不在 PATH 中时填写 lms.exe 的完整路径" },
    },
    {
      type: "switch", field: "releaseComfyVram", title: "生成后把 ComfyUI 模型移出显存", value: true,
    },
    {
      type: "switch", field: "stopStrata", title: "生成前停掉 Strata", value: false,
    },
    {
      type: "input", field: "strataCommand", title: "Strata 命令路径", value: "",
      props: { placeholder: "strata.cmd 的完整路径" },
    },
    {
      type: "input", field: "strataProfile", title: "Strata 配置档名", value: "app-1",
      props: { placeholder: "strata profile list 里显示的名字" },
    },
  ],
  models: [
    {
      "id": "comfyuiImage",
      "label": "MOSS-Image 文生图（本地 ComfyUI）",
      "type": "image",
      "rules": [
        {
          "type": "input",
          "field": "negativePrompt",
          "title": "负面提示词",
          "value": "",
          "required": false,
          "props": {
            "type": "textarea",
            "rows": 2
          }
        },
        {
          "type": "inputNumber",
          "field": "seed",
          "title": "种子（-1 随机）",
          "value": -1,
          "props": {
            "min": -1,
            "precision": 0
          }
        }
      ],
      "imageSizes": [
        "1K",
        "2K"
      ],
      "imageRatios": [
        "1:1",
        "16:9",
        "9:16",
        "4:3",
        "3:4",
        "3:2",
        "2:3",
        "21:9"
      ],
      "mode": [
        "text"
      ]
    },
    {
      "id": "comfyuiEdit",
      "label": "Qwen-Image-Edit 2511 图生图（本地 ComfyUI）",
      "type": "image",
      "rules": [
        {
          "type": "inputNumber",
          "field": "seed",
          "title": "种子（-1 随机）",
          "value": -1,
          "props": {
            "min": -1,
            "precision": 0
          }
        }
      ],
      "imageSizes": [
        "跟随参考图"
      ],
      "imageRatios": [
        "1:1"
      ],
      "mode": [
        "singleImage",
        "multiReference"
      ]
    },
    {
      "id": "comfyuiUpscale",
      "label": "SeedVR2 两倍超分（本地 ComfyUI）",
      "type": "image",
      "rules": [],
      "imageSizes": [
        "原图两倍"
      ],
      "imageRatios": [
        "1:1"
      ],
      "mode": [
        "singleImage"
      ]
    },
    {
      "id": "comfyuiVideo",
      "label": "MiniMax H3 参考生视频（本地 ComfyUI）",
      "type": "video",
      "rules": [
        {
          "type": "input",
          "field": "negativePrompt",
          "title": "负面提示词",
          "value": "",
          "required": false,
          "props": {
            "type": "textarea",
            "rows": 2
          }
        },
        {
          "type": "inputNumber",
          "field": "seed",
          "title": "种子（-1 随机）",
          "value": -1,
          "props": {
            "min": -1,
            "precision": 0
          }
        }
      ],
      "durationResolutionMap": [
        {
          "duration": [
            4,
            5,
            6,
            8,
            10,
            12,
            15
          ],
          "resolution": [
            "480p",
            "720p"
          ],
          "ratio": [
            "1:1",
            "16:9",
            "9:16",
            "4:3",
            "3:4",
            "3:2",
            "2:3",
            "21:9"
          ]
        }
      ],
      "mode": [
        "text",
        [
          "imageReference:4"
        ]
      ],
      "audio": true
    }
  ],
  async getModels(this: Context) {
    // 图片有内置的默认工作流，总会返回；视频没粘贴工作流时不返回，原有模型保持不变。
    const kinds = (["image", "video"] as const).filter(kind => kind === "image" || String(this.config.videoWorkflow ?? "").trim());
    const info: unknown = await (await send(this, "/object_info", { signal: this.signal }, "读取 ComfyUI 节点定义")).json();
    if (!isRecord(info)) throw new Error("ComfyUI 返回的节点定义无效");
    // 返回的类型会整体替换，所以带上内置的图生图和超分模型。图生图按原工作流固定参数，只刷新种子表单，不开放模型文件和 LoRA；超分没有可调参数。
    return [{ id: "comfyuiEdit", rules: editRules }, { id: "comfyuiUpscale", rules: [] }, ...kinds.map(kind => ({
      id: kind === "image" ? "comfyuiImage" : "comfyuiVideo",
      rules: [...fixedRules, ...modelFields(parseWorkflow(workflowSource(this.config, kind), kind)).flatMap(item => {
        if (item.kind === "param" && typeof item.value === "number") {
          const precision = item.name === "steps" ? 0 : 2;
          return [{ type: "inputNumber", field: item.field, title: item.title, value: item.value, props: { ...inputRange(info, item.classType, item.name), precision } }];
        }
        // 列表式加载器自身没有下拉，LoRA 文件列表取自标准加载节点。
        const choices = item.kind === "loraList" ? inputChoices(info, "LoraLoaderModelOnly", "lora_name") : inputChoices(info, item.classType, item.name);
        // 这台 ComfyUI 没有该节点或没有可选文件时不提供下拉，继续使用工作流里的原值。
        return choices.length ? [{
          type: "select", field: item.field, title: item.title, value: item.value,
          options: choices.map(choice => ({ label: choice, value: choice })),
          // 下拉渲染在设置弹层内部，否则点选项会被当成点击弹层外部而把弹层关掉。
          props: item.kind === "file" || item.kind === "param" ? { filterable: true, teleported: false } : { multiple: true, filterable: true, clearable: true, placeholder: "不使用 LoRA", teleported: false },
        }] : [];
      })],
    }))];
  },
  async generateImage(this: Context, request: ImageRequest): Promise<MediaAsset[]> {
    this.signal?.throwIfAborted();
    if (!["comfyuiImage", "comfyuiEdit", "comfyuiUpscale"].includes(request.model)) throw new Error(`未知模型：${request.model}`);
    if (request.mask || (request.n ?? 1) !== 1 || request.quality !== undefined || request.outputFormat !== undefined) {
      throw new Error("ComfyUI 适配器不支持遮罩、多张生成、画质或输出格式参数");
    }
    if (request.model === "comfyuiEdit") {
      const images = request.images ?? [];
      if (!images.length || images.length > 3) throw new Error("Qwen-Image-Edit 需要 1 到 3 张参考图，出图尺寸跟随第一张");
      // 尺寸跟随第一张参考图，忽略节点里选的比例和尺寸。
      return run(this, "edit", request, {}, images);
    }
    if (request.model === "comfyuiUpscale") {
      if (request.images?.length !== 1) throw new Error("SeedVR2 超分需要连接 1 张要放大的图片");
      // 输出尺寸是这张图的两倍，忽略节点里选的比例和尺寸。
      return run(this, "upscale", request, {}, request.images);
    }
    const base = ({ "1K": 1024, "2K": 2048 } as Record<string, number>)[request.size ?? "1K"];
    if (!base) throw new Error(`不支持的尺寸：${request.size}`);
    const [ratioWidth, ratioHeight] = ratioParts(request.ratio ?? "1:1");
    const width = Math.round(base * Math.sqrt(ratioWidth / ratioHeight) / 64) * 64;
    const height = Math.round(base * Math.sqrt(ratioHeight / ratioWidth) / 64) * 64;
    return run(this, "image", request, { width, height }, request.images ?? []);
  },
  async generateVideo(this: Context, request: VideoRequest): Promise<MediaAsset[]> {
    this.signal?.throwIfAborted();
    if (request.model !== "comfyuiVideo") throw new Error(`未知模型：${request.model}`);
    if (request.videos?.length || request.audios?.length || request.watermark) {
      throw new Error("ComfyUI 适配器不支持参考视频、参考音频或水印");
    }
    // ACT: 是否有声音由工作流决定（H3 总是输出音轨），generateAudio 不影响提交内容。
    const base = ({ "480p": 480, "720p": 720 } as Record<string, number>)[request.resolution ?? "480p"];
    if (!base) throw new Error(`不支持的分辨率：${request.resolution}`);
    const multiple = Number(this.config.videoSizeMultiple);
    if (!Number.isInteger(multiple) || multiple < 1 || multiple > 128) throw new Error("视频尺寸倍数须为 1 到 128 的整数");
    const [ratioWidth, ratioHeight] = ratioParts(request.ratio ?? "16:9");
    const short = Math.round(base / multiple) * multiple;
    const long = Math.round(base * Math.max(ratioWidth, ratioHeight) / Math.min(ratioWidth, ratioHeight) / multiple) * multiple;
    const fps = Number(this.config.videoFps);
    if (!Number.isInteger(fps) || fps < 1 || fps > 120) throw new Error("视频帧率须为 1 到 120 的整数");
    const duration = request.duration ?? 5;
    if (!(duration > 0)) throw new Error("视频时长无效");
    const sizes = {
      width: ratioWidth >= ratioHeight ? long : short,
      height: ratioWidth >= ratioHeight ? short : long,
      duration,
      fps,
      frames: Math.round(duration * fps) + 1,
    };
    return run(this, "video", request, sizes, request.images ?? [], request.firstFrame, request.lastFrame);
  },
  async resumeTask(this: Context, data: unknown): Promise<MediaAsset[]> {
    if (!isRecord(data) || typeof data.promptId !== "string" || !data.promptId || (data.mediaType !== "image" && data.mediaType !== "video")) {
      throw new Error("任务恢复数据无效");
    }
    const kind = data.kind === "edit" || data.kind === "upscale" ? data.kind : undefined;
    const task: TaskData = { promptId: data.promptId, mediaType: data.mediaType, ...(kind ? { kind } : {}) };
    return guarded(this, signal => waitAndRelease(this, task, signal));
  },
};
