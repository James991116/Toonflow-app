# 本地 ComfyUI 接入指南

[返回文档目录](../readme.md)

用 [comfyuiLocal.ts](./comfyuiLocal.ts) 这个自定义媒体供应商，让 Toonflow 的图片生成、视频生成节点直接调用你自己部署的 ComfyUI。不需要 API Key，工作流和模型都留在本机。

> **先看这里：模型要自己下载。** 供应商不会替你下载任何模型。默认的两套工作流共需要约 44 GB 的模型文件，清单见[默认工作流和需要下载的模型](#默认工作流和需要下载的模型)。请先在 ComfyUI 里把对应的官方模板跑通，再回 Toonflow 生成。

## 能做什么

| 能力 | 说明 |
| --- | --- |
| 默认图片工作流 | 自带一套 MOSS-Image 文生图工作流，装好模型就能用，不用粘贴。 |
| 自己的图片工作流 | 也可以换成你在 ComfyUI 里跑通的任意文生图工作流，尺寸、比例、提示词、种子由 Toonflow 填入。 |
| 视频工作流 | 接入视频工作流，支持参考图、首尾帧、时长和分辨率。 |
| 内置图生图 | 自带一套 Qwen-Image-Edit 2511 工作流，不用粘贴：换角色、换场景、加对话气泡。 |
| 内置超分 | 自带一套 SeedVR2 工作流，不用粘贴：把一张图放大到两倍，适合作为出图的最后一步。 |
| 在 Toonflow 里换模型 | 工作流里的 UNet、CLIP、VAE、Checkpoint、LoRA 可以在生成节点的设置里切换。 |
| 全局提示词 | 给图片工作流设一段固定的正面、负面提示词，每次出图自动带上。 |

## 默认工作流和需要下载的模型

供应商文件里内置了三套工作流，[workflows/](./workflows/) 目录下有它们的副本，内容一致：

| 工作流 | 文件 | 对应模型 | 来源 |
| --- | --- | --- | --- |
| MOSS-Image 文生图 | [mossImage.json](./workflows/mossImage.json) | `comfyuiImage`，没粘贴图片工作流时使用 | 连线和参数取自 ComfyUI 官方模板「MOSS-Image：文本生图」：25 步、CFG 2.5、er_sde / simple、开启跳层引导；去掉了模板里的提示词增强，加了一个默认不用的 LoRA 节点 |
| Qwen-Image-Edit 2511 图生图 | [qwenImageEdit.json](./workflows/qwenImageEdit.json) | `comfyuiEdit`，固定使用 | 取自官方模板「Qwen Image Edit 2511 - 材质替换」，开启 Lightning 4 步 LoRA（4 步、CFG 1），支持 1 到 3 张参考图 |
| SeedVR2 两倍超分 | [seedvr2Upscale.json](./workflows/seedvr2Upscale.json) | `comfyuiUpscale`，固定使用 | 用自定义节点 [ComfyUI-SeedVR2_VideoUpscaler](https://github.com/numz/ComfyUI-SeedVR2_VideoUpscaler) 放大单张图：短边放大到原图两倍、比例不变，7B fp8 模型，分块编解码，lab 校色，种子固定 |

视频没有默认工作流，要用视频模型需要自己粘贴，见[使用自己的工作流](#使用自己的工作流)。

### 需要下载的模型

前两组的文件名、目录和下载地址来自上面两个官方模板，SeedVR2 一组来自它的自定义节点。只用其中一个模型时，只下它那一组。

**MOSS-Image 文生图，共约 13 GB**

| 文件 | 放到 | 大小 |
| --- | --- | --- |
| [moss_image_sft_int8_convrot.safetensors](https://huggingface.co/Comfy-Org/MOSS-Image/resolve/main/diffusion_models/moss_image_sft_int8_convrot.safetensors) | `models/diffusion_models` | 5.4 GB |
| [qwen3.5_9b_w4a8_gptq.safetensors](https://huggingface.co/Comfy-Org/MOSS-Image/resolve/main/text_encoders/qwen3.5_9b_w4a8_gptq.safetensors) | `models/text_encoders` | 7.3 GB |
| [flux2-vae_small.safetensors](https://huggingface.co/Comfy-Org/MOSS-Image/resolve/main/vae/flux2-vae_small.safetensors) | `models/vae` | 0.25 GB |

**Qwen-Image-Edit 2511 图生图，共约 31 GB**

| 文件 | 放到 | 大小 |
| --- | --- | --- |
| [qwen_image_edit_2511_fp8mixed.safetensors](https://huggingface.co/Comfy-Org/Qwen-Image-Edit_ComfyUI/resolve/main/split_files/diffusion_models/qwen_image_edit_2511_fp8mixed.safetensors) | `models/diffusion_models` | 20.5 GB |
| [qwen_2.5_vl_7b_fp8_scaled.safetensors](https://huggingface.co/Comfy-Org/HunyuanVideo_1.5_repackaged/resolve/main/split_files/text_encoders/qwen_2.5_vl_7b_fp8_scaled.safetensors) | `models/text_encoders` | 9.4 GB |
| [qwen_image_vae.safetensors](https://huggingface.co/Comfy-Org/Qwen-Image_ComfyUI/resolve/main/split_files/vae/qwen_image_vae.safetensors) | `models/vae` | 0.25 GB |
| [Qwen-Image-Edit-2511-Lightning-4steps-V1.0-bf16.safetensors](https://huggingface.co/lightx2v/Qwen-Image-Edit-2511-Lightning/resolve/main/Qwen-Image-Edit-2511-Lightning-4steps-V1.0-bf16.safetensors) | `models/loras` | 0.85 GB |

**SeedVR2 两倍超分，共约 9 GB**

先在 ComfyUI 里安装自定义节点 [ComfyUI-SeedVR2_VideoUpscaler](https://github.com/numz/ComfyUI-SeedVR2_VideoUpscaler)。下面两个文件没有时，节点第一次运行会自己下载到 `models/SEEDVR2`，也可以手动下载：

| 文件 | 放到 | 大小 |
| --- | --- | --- |
| [seedvr2_ema_7b_fp8_e4m3fn_mixed_block35_fp16.safetensors](https://huggingface.co/AInVFX/SeedVR2_comfyUI/resolve/main/seedvr2_ema_7b_fp8_e4m3fn_mixed_block35_fp16.safetensors) | `models/SEEDVR2` | 8.5 GB |
| [ema_vae_fp16.safetensors](https://huggingface.co/numz/SeedVR2_comfyUI/resolve/main/ema_vae_fp16.safetensors) | `models/SEEDVR2` | 0.5 GB |

`models/...` 是相对 ComfyUI 根目录的路径。

### 推荐做法：在 ComfyUI 里用官方模板配置

不用手动一个个下载，让 ComfyUI 自己提示：

1. 打开 ComfyUI 的模板库，在“图像”分类里找到「MOSS-Image：文本生图」（模板名 `image_moss_image_t2i`）并打开。
2. 模板里带着模型清单和下载地址，缺模型时 ComfyUI 会提示，按提示下载。要下的就是上表那三个文件。
3. 在 ComfyUI 里运行一次，确认能出图。
4. 对「Qwen Image Edit 2511 - 材质替换」（模板名 `image_qwen_image_edit_2511`）重复一遍，要下的是上表四个文件。模板默认关着 4 步 LoRA 的开关，但模型清单里包含这个 LoRA；Toonflow 的内置工作流固定用它，所以它也要下。

模板库里找不到这两个模板，说明 ComfyUI 版本太旧，先升级 ComfyUI。

### 装的是别的版本

官方仓库里同一模型有多个精度版本（如 `moss_image_sft_bf16.safetensors`、`qwen3.5_9b_int8_convrot.safetensors`、`flux2-vae.safetensors`）。装的是这些时不用重新下载：导入供应商后点「获取模型」，再到生成节点的设置里把 UNet、CLIP、VAE 改选成你装的文件。

图生图的四个文件是固定的，不能改选。

### 缺文件时会怎样

生成时如果 ComfyUI 里缺文件，Toonflow 会报错并**一次列出所有缺的文件**，例如：

```text
这台 ComfyUI 里缺少模型文件：moss_image_sft_int8_convrot.safetensors（UNETLoader 的 unet_name）、qwen3.5_9b_w4a8_gptq.safetensors（CLIPLoader 的 clip_name）、flux2-vae_small.safetensors（VAELoader 的 vae_name）。请先下载并放进 ComfyUI 对应的 models 目录……
```

不会生成到一半才失败，也不会自动下载。

## 准备

1. ComfyUI 已启动，并且**运行 Toonflow 服务端的那台机器**能访问它的地址。
   - Toonflow 和 ComfyUI 在同一台电脑：`http://127.0.0.1:8188`。
   - Toonflow 跑在 Docker 里：`127.0.0.1` 指的是容器自己，改用宿主机地址，例如 `http://host.docker.internal:8188`。
   - ComfyUI 在另一台机器：用那台机器的局域网地址，并让 ComfyUI 监听外部地址。
2. 要用的工作流已经在 ComfyUI 里**手动跑通过一次**：用默认工作流就把上面两个官方模板跑通；用自己的工作流就把它跑通，用到的模型和自定义节点都装好。
3. 「获取模型」按钮需要宿主支持供应商的 `getModels`，本仓库已包含这项支持。在不包含这项支持的 Toonflow 版本上没有验证过这个供应商文件。

## 第一步：导入供应商

1. 打开 Toonflow：设置 → 媒体模型 → 添加供应商 → 自定义供应商。
2. 选「文件导入」，选择 `docs/providers/comfyuiLocal.ts`；或选「粘贴代码」，粘贴整个文件的内容。
3. 点「添加供应商」。

导入时会提示这个供应商**包含命令行调用**。那是给“和本机 LM Studio、Strata 共用显卡”准备的可选功能，对应的两个开关默认关闭，不打开就不会执行任何命令，见[和本地语言模型共用显卡](#和本地语言模型共用显卡可选)。

导入后列表里出现「本地 ComfyUI」，带三个模型：

| 模型 ID | 默认名称 | 类型 | 用的工作流 |
| --- | --- | --- | --- |
| `comfyuiImage` | MOSS-Image 文生图（本地 ComfyUI） | 图片，文生图 | 默认的 MOSS-Image 工作流；粘贴了图片工作流就用你的 |
| `comfyuiEdit` | Qwen-Image-Edit 2511 图生图（本地 ComfyUI） | 图片，1 到 3 张参考图 | 内置，不用粘贴 |
| `comfyuiVideo` | MiniMax H3 参考生视频（本地 ComfyUI） | 视频 | 你粘贴的视频工作流，没有默认 |

你接入的是别的模型时，在「编辑模型」里把名称改成自己的，模型 ID 不要改。

**只用默认工作流的话，第二步可以跳过**，直接到[第三步](#第三步填写配置)。

## 第二步：准备工作流

<a id="使用自己的工作流"></a>

想用自己的图片工作流，或者要接视频工作流时才需要这一步。

### 导出 API 格式

在 ComfyUI 里打开能正常出图的工作流，用菜单里的「导出（API）」得到 JSON。普通的「保存」得到的是带节点坐标的布局文件，不能用：API 格式以节点 ID 为键，每个节点只有 `class_type` 和 `inputs`。

### 把要由 Toonflow 填的值改成占位符

用文本编辑器打开导出的 JSON，把下面这些输入的值换成占位符。**占位符要带引号**，写成字符串。

| 占位符 | 填入的内容 | 适用 |
| --- | --- | --- |
| `{{prompt}}` | 提示词。必填。可以写在文本中间，如 `"masterpiece, {{prompt}}"`。 | 图片、视频 |
| `{{negativePrompt}}` | 负面提示词。工作流里没有这个占位符时，填了负面提示词会报错。 | 图片、视频 |
| `{{seed}}` | 种子。节点里填 -1 时每次随机。 | 图片、视频 |
| `{{width}}`、`{{height}}` | 按节点里选的尺寸和比例算出的宽高。 | 图片、视频 |
| `{{image1}}`、`{{image2}}`… | 第几张参考图，放在 `LoadImage` 节点的 `image` 输入。 | 图片、视频 |
| `{{firstFrame}}`、`{{lastFrame}}` | 首帧、尾帧，同样放在 `LoadImage` 节点。 | 视频 |
| `{{duration}}` | 时长，单位秒。 | 视频 |
| `{{fps}}` | 配置里填的帧率。 | 视频 |
| `{{frames}}` | 帧数，等于 时长 × 帧率 + 1。 | 视频 |

几条规则：

- **整个值就是占位符时按数字写入**，所以宽高、种子、帧数直接写 `"{{width}}"` 即可。
- **工作流里没写的占位符不生效**：没有 `{{width}}`、`{{height}}` 时，节点里选的尺寸和比例不起作用，出图大小以工作流里的固定值为准；没有 `{{seed}}` 时，每次都用工作流里那个固定种子，同一段提示词会出同一张图。
- **本次没提供的参考图会被自动移除**：读取它的节点和连到这个节点的输入一起删掉，所以同一份工作流可以带图用，也可以不带图用。被删的如果是必填输入，ComfyUI 会报校验错误。
- 出现上表以外的占位符会报错。

### 示例：标准文生图工作流

这是 ComfyUI 默认文生图工作流的 API 格式，已经换好占位符，可以对照着改自己的工作流。`ckpt_name` 换成你装的模型文件。

```json
{
  "3": { "class_type": "KSampler", "inputs": { "seed": "{{seed}}", "steps": 20, "cfg": 7, "sampler_name": "euler", "scheduler": "normal", "denoise": 1, "model": ["4", 0], "positive": ["6", 0], "negative": ["7", 0], "latent_image": ["5", 0] } },
  "4": { "class_type": "CheckpointLoaderSimple", "inputs": { "ckpt_name": "your_model.safetensors" } },
  "5": { "class_type": "EmptyLatentImage", "inputs": { "width": "{{width}}", "height": "{{height}}", "batch_size": 1 } },
  "6": { "class_type": "CLIPTextEncode", "inputs": { "text": "{{prompt}}", "clip": ["4", 1] } },
  "7": { "class_type": "CLIPTextEncode", "inputs": { "text": "{{negativePrompt}}", "clip": ["4", 1] } },
  "8": { "class_type": "VAEDecode", "inputs": { "samples": ["3", 0], "vae": ["4", 2] } },
  "9": { "class_type": "SaveImage", "inputs": { "filename_prefix": "toonflow", "images": ["8", 0] } }
}
```

### 输出要用保存节点

结果只读取**保存节点**写到 ComfyUI `output` 目录的文件（如 `SaveImage`、视频合成节点）。预览节点的临时文件不算。视频要输出 MP4 或 WebM，GIF 不算视频。

## 第三步：填写配置

在「本地 ComfyUI」上点「编辑模型」，填写配置后保存。

| 配置项 | 默认值 | 说明 |
| --- | --- | --- |
| ComfyUI 地址 | `http://127.0.0.1:8188` | 必填。Toonflow 服务端能访问到的地址。 |
| 图片工作流（API 格式 JSON） | 空 | 留空使用默认的 MOSS-Image 工作流。要用自己的工作流时粘贴上一步改好的 JSON。 |
| 图片输出节点 ID | 空 | 工作流里有多个保存节点时，填其中一个的节点 ID，只取它的结果。留空读取全部。 |
| 图片全局正面提示词 | 空 | 每次图片工作流出图都放在提示词**前面**，适合放画风、质量词。 |
| 图片全局负面提示词 | 空 | 每次图片工作流出图都带上，节点里填的负面提示词接在它后面。 |
| 视频工作流（API 格式 JSON） | 空 | 粘贴视频工作流。不用视频模型可以不填。 |
| 视频输出节点 ID | 空 | 同图片输出节点 ID。 |
| 视频帧率 | 16 | 填入 `{{fps}}`，并用来计算 `{{frames}}`。按你的视频模型改，例如 24。 |
| 视频尺寸倍数 | 32 | 视频宽高取这个数的整数倍。按模型要求填，例如 16 或 32。 |
| 图片参考标记格式 | 空 | 见[参考图和参考标记](#参考图和参考标记)。 |
| 视频参考标记格式 | `<Picture {n}>` | 同上。 |
| 等待超时（分钟） | 30 | 单次生成最长等待时间，1 到 1440。 |
| 生成后把 ComfyUI 模型移出显存 | 开 | 任务结束且队列为空时调用 ComfyUI 的 `/free`，把模型移到内存缓存。 |
| 生成时临时卸载 LM Studio 模型 | 关 | 见[和本地语言模型共用显卡](#和本地语言模型共用显卡可选)。 |
| 生成前停掉 Strata | 关 | 同上。 |

全局提示词只作用于图片工作流（`comfyuiImage`），不影响内置图生图和视频。

## 第四步：获取模型

保存配置后，在「本地 ComfyUI」上点一次「获取模型」。供应商会读取这台 ComfyUI 的节点定义，把工作流里**值为模型文件名的输入**变成下拉选项，之后在生成节点的设置里就能直接切换，不用回 ComfyUI 改工作流：

- **UNet、CLIP、VAE、Checkpoint 等**：单选，列出这台 ComfyUI 当前安装的文件。
- **LoRA**：可以不选，也可以选多个。
  - 标准加载节点（`LoraLoader`、`LoraLoaderModelOnly`）：不选时从工作流里跳过这个节点，多选时按所选顺序串联，强度都用工作流里这个节点的值。工作流里把它的 `lora_name` 留空（`""`），表示默认不用 LoRA，默认的 MOSS-Image 工作流就是这样写的。
  - Pixaroma 的 LoRAs 节点：按所选改写它的列表，原来就在列表里的保留各自强度，新选的强度为 1。
- 采样器、步数、CFG 等其他参数仍以工作流为准。

**换了工作流，或在 ComfyUI 里装了新模型之后，要再点一次「获取模型」**，下拉选项才会更新。没点之前，节点设置里只有负面提示词和种子两项。

用默认工作流也要点一次：这样才能选 LoRA，或者把模型文件改成你装的版本。

## 在画布里使用

1. 添加图片生成或视频生成节点，在节点的模型下拉里选「本地 ComfyUI」的模型。
2. 选尺寸和比例，写提示词，生成。
3. 负面提示词、种子、模型文件和 LoRA 在节点的设置弹层里。

### 图片的尺寸

| 尺寸 | 像素量 | 例：2:3 |
| --- | --- | --- |
| 1K | 约 100 万 | 832 × 1280 |
| 2K | 约 420 万 | 1664 × 2496 |

比例可选 1:1、16:9、9:16、4:3、3:4、3:2、2:3、21:9。宽高按比例算出后取 64 的整数倍。

### 视频的尺寸和时长

- 分辨率 480p、720p 指短边；长边按比例算出，宽高都取「视频尺寸倍数」的整数倍。
- 时长可选 4、5、6、8、10、12、15 秒。实际帧数由工作流里的 `{{frames}}` 或 `{{duration}}` 决定，工作流没用这些占位符时时长不生效。
- 是否带声音由工作流决定。
- 模型声明里的时长、分辨率、比例和参考图数量上限（4 张）是按 MiniMax H3 写的。你的视频模型不同时，在「编辑代码」里改 `comfyuiVideo` 的 `durationResolutionMap` 和 `mode`。

### 参考图和参考标记

把图片节点连到生成节点，或在提示词里 @ 素材，参考图会上传到 ComfyUI 的 `input` 目录（文件名形如 `toonflow_<内容哈希>.png`，同一张图只传一次），再填进 `{{image1}}`、`{{image2}}`… 对应的 `LoadImage` 节点。支持 PNG、JPEG、WebP、GIF、BMP。

Toonflow 会把提示词里 @ 的第 N 个参考素材写成 `{{ref N}}`。「参考标记格式」决定它最后变成什么：

- 填 `<Picture {n}>`：变成 `<Picture 1>`、`<Picture 2>`，`{n}` 是第几张**图片**。适合 MiniMax H3 这类用固定标签指代参考图的模型。
- 留空：原样把 `{{ref N}}` 传给模型。
- 指向文本参考的标记会变成“参考 N”。

单图模式下只传了一张图、而工作流只有 `{{firstFrame}}` 没有 `{{image1}}` 时，这张图会被当作首帧。

## 内置图生图：Qwen-Image-Edit 2511

模型 `comfyuiEdit` 使用写在供应商文件里的工作流，不用粘贴，也不受图片工作流配置影响。Lightning 4 步 LoRA 固定开启，不开放模型文件和 LoRA 切换。

### 需要的文件

四个模型文件见[需要下载的模型](#需要下载的模型)。工作流只用 ComfyUI 自带的节点（`TextEncodeQwenImageEditPlus`、`FluxKontextImageScale`、`FluxKontextMultiReferenceLatentMethod`、`CFGNorm` 等），需要较新的 ComfyUI。最简单的确认办法：先在 ComfyUI 里把官方的 Qwen-Image-Edit 2511 模板跑通。

### 用法

- **必须连 1 到 3 张参考图**，不连图不能生成。提示词写成一条修改指令，说清“改什么”和“什么不变”。
- **出图尺寸跟随第 1 张参考图**，缩放到约 100 万像素。节点里的比例和尺寸对它不起作用。
  - 修改一张图（加气泡、换背景）：把这张图排在第 1 张。
  - 让角色出现在新画面：第 1 张用和目标画面同比例的图。
- 提示词里的 `{{ref N}}` 会变成“图N”。
- 没有负面提示词，只有种子一个参数。
- 提交时会自动在提示词末尾加一句“参考图中已有的文字、标签与 logo 保持原样”，避免招牌、气泡里的字被擦掉。要改已有的字，在指令里明确写出改哪一处。

### 常见指令

```text
把图1中的短发少女替换成图2的角色：脸、发型、发饰和服装都按图2，保持图1的姿势、构图、背景和画风不变，画面里只有这一个人
```

```text
图1的角色坐在教室靠窗的课桌前，单手托腮看向窗外，午后阳光从窗户斜照进来，中景，黑白漫画画风。保持图1角色的脸、发型、发饰和服装不变
```

```text
在图1画面右上角的空白处加一个白色圆形漫画对话气泡，气泡尾巴指向少女，气泡里用黑色字写「终于找到你了」，其余画面保持不变
```

更多写法和注意事项见[单页漫画技能的提示词模板](../../packages/skills/comic/references/prompts.md)。

## 配套技能

仓库的 `packages/skills/` 里有两个配合这个供应商的技能，随桌面版构建成为内置技能：

- [comfyuiLocal](../../packages/skills/comfyuiLocal/SKILL.md)：告诉 AI 助手这三个模型各自的能力范围和提示词写法。其中文生图和视频两节是按 MOSS-Image、MiniMax H3 写的，你接入别的模型时按自己的模型改写这两节。
- [comic](../../packages/skills/comic/SKILL.md)：单页漫画工作流。跟助手说“我想做一本漫画”，它会按“对齐需求 → 锁定画风 → 角色定妆图 → 分页脚本 → 逐页出图 → 两倍超分 → 加对话气泡”带着你做：角色有自己的 LoRA 时 Moss 直接出页，没有时 Qwen-Image-Edit 把草稿里的人换成定妆角色；气泡用「漫画气泡」节点按原话绘制。用到的全部模型、参数和复现步骤见[单页漫画工作流文档](../comic/readme.md)。

## 和本地语言模型共用显卡（可选）

对话模型也跑在同一块显卡上时，生成图片、视频会和它抢显存。下面三个开关用来错开，**不需要就保持默认**。

- **生成后把 ComfyUI 模型移出显存**（默认开）：只调用 ComfyUI 自己的接口，不执行命令。还有任务排队时不释放，留给后面的任务直接用。
- **生成时临时卸载 LM Studio 模型**（默认关）：提交前等 LM Studio 连续 3 秒没有进行中的请求，记下已加载的模型和上下文长度后执行 `lms unload --all`，生成结束后按原来的设置加载回来。最多等 5 分钟，仍在使用就不卸载。需要桌面版 Toonflow，并且 `lms` 命令可用；不在 PATH 里时在「lms 命令路径」填完整路径。
- **生成前停掉 Strata**（默认关）：提交前查 Strata 配置档的状态，在运行就执行 `strata runtime stop`。只停不重启，回到对话时要手动启动。需要在「Strata 命令路径」填 `strata.cmd` 的完整路径。

打开后两个开关，供应商才会在你的电脑上执行对应的命令行程序；对应的程序没装时生成会直接报错。

## 排错

| 报错或现象 | 原因和处理 |
| --- | --- |
| 这台 ComfyUI 里缺少模型文件：… | 列出的文件没装。按[需要下载的模型](#需要下载的模型)下载，或在 ComfyUI 里打开官方模板按提示下载；装了别的版本就点「获取模型」后在节点设置里改选。 |
| Node 'X' not found. The custom node may not be installed. | 工作流用到的节点这台 ComfyUI 没有：升级 ComfyUI，或安装对应的自定义节点。默认工作流只用 ComfyUI 自带节点，出现这个报错说明 ComfyUI 版本太旧。 |
| 无法连接 ComfyUI | ComfyUI 没启动，或地址不是 Toonflow 服务端能访问的地址。Docker 里不能用 `127.0.0.1`。 |
| 工作流不是 API 格式 | 粘贴的是普通保存的布局文件。在 ComfyUI 里用「导出（API）」重新导出。 |
| 工作流中缺少 `{{prompt}}` 占位符 | 没把提示词节点的文本改成 `"{{prompt}}"`。 |
| 工作流中缺少 `{{negativePrompt}}` 占位符 | 填了负面提示词（包括全局负面提示词），但工作流里没有对应占位符。加上占位符，或清空负面提示词。 |
| 工作流中缺少 `{{imageN}}` 占位符 | 连的参考图比工作流里的 `LoadImage` 占位符多。减少参考图，或在工作流里加节点。 |
| 提交工作流失败，后面带“节点 X：…” | ComfyUI 的校验错误，按节点号回 ComfyUI 检查：通常是模型文件不存在，或移除了必填的参考图。 |
| 工作流没有输出图片或视频文件 | 用了预览节点，或视频输出成了 GIF。改用保存节点，视频输出 MP4 或 WebM。 |
| 不支持的参数：nodeXxx | 换过工作流后，节点里还留着旧工作流的模型选项。重新点「获取模型」。 |
| 节点设置里没有模型和 LoRA 下拉 | 还没点「获取模型」；或工作流里没有值为模型文件名的输入。 |
| 选的尺寸、比例、时长没生效 | 工作流里没有 `{{width}}`、`{{height}}`、`{{frames}}` 等占位符。 |
| 等待 ComfyUI 超过 N 分钟 | 超过了「等待超时」。任务可能仍在 ComfyUI 里运行，调大超时或到 ComfyUI 查看。 |
| ComfyUI 中找不到该任务 | 等待期间 ComfyUI 重启过，或历史记录被清除。重新生成。 |
| LM Studio 或 Strata 命令失败 | 打开了共用显卡的开关，但对应程序没装或路径不对。关掉开关，或填对命令路径。 |

其他限制：

- 不支持遮罩、一次生成多张、画质和输出格式参数；视频不支持参考视频、参考音频和水印。
- 在 Toonflow 里停止等待，**不会**停止 ComfyUI 里已经提交的任务。
- 同一台 ComfyUI 一次只跑一个任务，多个节点同时生成时按提交顺序排队。

## 验证范围

- 默认的 MOSS-Image 工作流：在 Windows、ComfyUI 0.46.4 上实际出图验证过，包括不选 LoRA 和选一个 LoRA 两种情况。验证时用的是 `moss_image_sft_bf16`、`qwen3.5_9b_int8_convrot`、`flux2-vae` 这组文件（通过节点设置改选）；默认写的 int8、w4a8、small 这组文件没有在本机装过，没有实际跑过。
- 缺模型文件时的报错：实际触发过，三个缺失文件一次列全。
- 内置 Qwen-Image-Edit 2511 图生图：实际出图验证过。
- 七个模型下载地址：写文档时逐个请求过，都能访问，表里的大小来自返回的文件长度。
- 在 ComfyUI 模板库里打开官方模板、按提示下载模型这一步：没有实际操作过，模板名称和模型清单是从 ComfyUI 自带的模板文件里读出来的。
- 自己粘贴的图片工作流（含全局提示词和 LoRA 切换）：实际出图验证过。
- 视频工作流：写这份文档时没有重新验证。
- 上面的标准文生图示例只用来说明占位符写法，没有用这份示例实际跑过。
- Docker、远程 ComfyUI 的地址写法没有实际验证。
