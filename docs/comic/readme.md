# 单页漫画工作流：安装、模型与复现

这份文档说明 Toonflow 里「单页漫画工作流」（`comic` 技能）用到的全部软件、模型、参数和节点，照着做可以在另一台电脑上复现同样的流程和画面。

流程一句话：**Moss 文生图定画风、画定妆图、直接出页 → SeedVR2 放大两倍 → 漫画气泡节点按原话画气泡 → 漫画书节点装订。** 角色没有角色 LoRA 时，中间加一步 Qwen-Image-Edit 换角色。

## 一、运行环境

| 组件 | 版本 / 说明 |
| --- | --- |
| Toonflow | 本仓库的桌面版；需要包含 `comfyuiLocal` 供应商 2.0.18 及以上、漫画气泡节点 `comicBubbleNode`、漫画书节点 `comicBookNode`，技能 `comic` 1.6.3、`comfyuiLocal`、`canvas` |
| ComfyUI | 0.46.4（本机实测版本），和 Toonflow 在同一台电脑上，默认地址 `http://127.0.0.1:8188` |
| ComfyUI 自定义节点 | 只需要 [ComfyUI-SeedVR2_VideoUpscaler](https://github.com/numz/ComfyUI-SeedVR2_VideoUpscaler)（实测 2.5.24），用于两倍超分；其余节点都是 ComfyUI 内置节点 |
| 显卡 | 实测 RTX 5090 32 GB。Moss 1K 一张约 12 秒（首张含加载约 24 秒），Qwen 编辑约 24 秒，SeedVR2 放大约 20 到 25 秒 |
| 对话模型 | 任意能调用工具的模型都可以当 Agent：Toonflow 内置 Agent、通过 MCP 接入的 Claude Code、DeepSeek Harness 等 |

## 二、模型清单

文件名就是工作流里写的名字；放进 ComfyUI 对应的 `models/` 子目录。

### Moss 文生图（定画风、定妆图、页面）

本 demo 用的是社区融合模型 Moody Moss Mix V6；没有它时可以用官方 MOSS-Image SFT（供应商内置的默认工作流就是官方版本，见 [本地 ComfyUI 接入指南](../providers/readme.md)）。

| 文件 | 目录 | 来源 |
| --- | --- | --- |
| `Moody-Moss-Mix-V6_00001__clean-fp8.safetensors` | `diffusion_models` | Civitai [Moody Moss Mix](https://civitai.com/models/3007871)，版本「V6.0 25 STEPS CFG3」 |
| `qwen3.5_9b_int8_convrot.safetensors` | `text_encoders` | [Comfy-Org/MOSS-Image](https://huggingface.co/Comfy-Org/MOSS-Image/resolve/main/text_encoders/qwen3.5_9b_int8_convrot.safetensors) |
| `flux2-vae.safetensors` | `vae` | FLUX.2 VAE；也可以用 [Comfy-Org/MOSS-Image 的 flux2-vae_small](https://huggingface.co/Comfy-Org/MOSS-Image/resolve/main/vae/flux2-vae_small.safetensors)，在节点设置里改选 |
| `moss_arknights_v5.safetensors` | `loras` | Civitai [Arknights: Endfield | Operators Collection](https://civitai.com/models/2425904)，版本「v5.0 [moss]」（作者 motimalu）。角色 LoRA，触发标签如 `si \(arknights\), arknights: endfield` |
| `moss-masterpieces-moss-timestep.safetensors` | `loras` | Civitai [Aesthetic Quality Modifiers - Masterpiece](https://civitai.com/models/929497)，版本「v6.0 [moss]」（作者 motimalu）。画质 LoRA，提示词格式 `masterpiece, best quality, very aesthetic, {{tags}}, {{natural language}}` |

两个 LoRA 都要选 **[moss]** 版本；同名系列里的 `anima-base-1-*`、`krea2-*` 是给别的底模用的，挂在 Moss 上没有效果。

### Qwen-Image-Edit 2511 图生图（换角色、补小物件；角色有 LoRA 时用不到）

| 文件 | 目录 | 来源 |
| --- | --- | --- |
| `qwen_image_edit_2511_fp8mixed.safetensors` | `diffusion_models` | [Comfy-Org/Qwen-Image-Edit_ComfyUI](https://huggingface.co/Comfy-Org/Qwen-Image-Edit_ComfyUI/resolve/main/split_files/diffusion_models/qwen_image_edit_2511_fp8mixed.safetensors) |
| `qwen_2.5_vl_7b_fp8_scaled.safetensors` | `text_encoders` | [Comfy-Org](https://huggingface.co/Comfy-Org/HunyuanVideo_1.5_repackaged/resolve/main/split_files/text_encoders/qwen_2.5_vl_7b_fp8_scaled.safetensors) |
| `qwen_image_vae.safetensors` | `vae` | [Comfy-Org/Qwen-Image_ComfyUI](https://huggingface.co/Comfy-Org/Qwen-Image_ComfyUI/resolve/main/split_files/vae/qwen_image_vae.safetensors) |
| `Qwen-Image-Edit-2511-Lightning-4steps-V1.0-bf16.safetensors` | `loras` | [lightx2v/Qwen-Image-Edit-2511-Lightning](https://huggingface.co/lightx2v/Qwen-Image-Edit-2511-Lightning/resolve/main/Qwen-Image-Edit-2511-Lightning-4steps-V1.0-bf16.safetensors) |

### SeedVR2 两倍超分

| 文件 | 目录 | 来源 |
| --- | --- | --- |
| `seedvr2_ema_7b_fp8_e4m3fn_mixed_block35_fp16.safetensors` | `SEEDVR2` | 第一次运行时 SeedVR2 节点自动下载 |
| `ema_vae_fp16.safetensors` | `SEEDVR2` | 同上 |

## 三、Toonflow 设置

1. 「设置 → 媒体模型」添加「本地 ComfyUI」供应商（`docs/providers/comfyuiLocal.ts`），地址填 ComfyUI 的地址。
2. 「图片工作流」粘贴 [mossMoodyWorkflow.json](mossMoodyWorkflow.json)（本 demo 用的工作流，API 格式，已带 `{{prompt}}`、`{{negativePrompt}}`、`{{seed}}`、`{{width}}`、`{{height}}` 占位符）。不粘贴时使用供应商内置的官方 MOSS-Image 工作流。
3. 点「获取模型」。生成节点的设置里会出现：模型文件下拉（UNet、CLIP、VAE）、LoRA 多选、LoRA 强度，以及采样器、调度器、步数、CFG。
4. 「设置 → 通用设置 → 节点菜单管理」确认「漫画气泡」「漫画书」在节点菜单里（没装时到「设置 → 插件市场」安装）。
5. 想让外部 Agent（Claude Code、DeepSeek Harness）操作画布时，在设置里开启 MCP，用 `mcp/stdio.js --runtime <数据目录>/mcpRuntime<端口>.json` 接入；Toonflow 重启后桥会自动重连。

本 demo 的 Moss 采样参数（即工作流默认值）：

| 参数 | 值 | 说明 |
| --- | --- | --- |
| 步数 | 25 | Moody V6 推荐值 |
| CFG | 3 | 官方、底模作者、LoRA 作者共同取值 |
| 采样器 / 调度器 | `euler` / `beta` | 笔触和颗粒感最强，适合厚涂；想要更干净的线条换 `er_sde` / `simple`，速度相同 |
| shift | 5（`ModelSamplingAuraFlow`） | MOSS 默认值 |
| LoRA 强度 | 0.8 | 两个 LoRA 共用 |
| 尺寸 | `1K`，2:3 | 实际 832×1280，放大后 1664×2560 |

## 四、流程与每一步用的模型

Agent 按 `comic` 技能一步步做，每一步先给用户看成果并确认。画布上的节点名和用途：

| 步骤 | 画布节点 | 节点类型 / 模型 | 说明 |
| --- | --- | --- | --- |
| 对齐需求 | 「漫画设定」 | 文本节点 | 页数、画幅、画风、角色来源、气泡（语言、横竖排、字体）、出页方式 |
| 锁定画风 | 「全局提示词」 | 文本节点 | 正面（质量词 + 画风标签）、负面、LoRA 一段；每条 Moss 提示词自动带上 |
| 画风样张 | 「画风样张」 | 图片生成 · Moss | 只出一张，确认画风；不当资产用 |
| 剧本 | 「剧本」 | 文本节点 | 按场景写节拍和关键台词，列角色表，末尾写每场页数；小说先列关键事件和取舍 |
| 定妆图 | 「角色·名字」 | 图片生成 · Moss | 全身、纯白背景、页面同比例；出图后用它校对角色标签 |
| 场景表、场景板 | 「漫画设定」、「场景·地点名」 | 文本 / 图片生成 · Moss | 每个场景一段固定描述，同场景每页逐字复用；场景板只在场景板合成时画 |
| 分页脚本（分镜） | 「分页脚本」 | 文本节点 | 每页一个瞬间：场景、出场角色、画面、台词、气泡位置；每场首页远景，相邻页换景别 |
| 成稿 | 「P01·成稿」 | 图片生成 · Moss | 角色有 LoRA 时 Moss 一步出图；没有时先「P01·草稿」再用 Qwen 换人 |
| 高清 | 「P01·高清」 | 图片生成 · SeedVR2 | 两倍超分，提示词写“两倍超分” |
| 气泡 | 「P01·气泡」 | 漫画气泡节点 | Agent 用 `node:setBubbles` 写入；用户可在节点面板里改台词、形状、字体、横竖排，点画面放位置；黑白漫画打开「整页转黑白」 |
| 装订 | 「书名」 | 漫画书节点 | 按页序连入每页成品，总览、阅读、导出 P01、P02… |

### 标签格式提示词

用了角色 LoRA 和画质 LoRA 时，Moss 提示词按“全局提示词正面, 角色标签, 画面标签, 一两句中文”拼接：

```text
masterpiece, best quality, very aesthetic, @guweiz, @wlop, painterly, oil painting \(medium\), impasto, visible brushstrokes, textured canvas,
si \(arknights\), arknights: endfield, dragon girl, eastern dragon horns, eastern dragon tail, green hair, streaked hair, black streaks, very long hair, double bun, very low bun, hairband, pointy ears, blue eyes, red eyeliner, blue hands, white dress, sleeveless dress, detached sleeves, bare shoulders, bead bracelet, thigh strap, barefoot,
standing, stone bridge, holding umbrella, oil-paper umbrella, from side, cowboy shot, looking down, rain, night, river, east asian architecture, paper lantern,
雨夜的江南古镇，司撑着一把油纸伞站在石拱桥上，低头看着桥下的河水，画面左上角留出空白。
```

负面：`worst quality, low quality, blurry, jpeg artifacts, sepia, signature, sketch, artist name, bad anatomy, artistic error, bad hands, bad proportions, 3d, photorealistic, anime screenshot`

括号写成 `\(` `\)`；角色标签每页逐字复制。

## 五、实测结论（决定了上面的做法）

都是在本机、同一角色（终末地「司」）、厚涂画风下测的，样本是一到几张，属于方向性结论。

- **画风标签压不过 LoRA 时用画师标签。** 只写 `oil painting \(medium\), impasto` 出来的是半写实 CG；加 `@guweiz, @wlop`、负面加 `3d, photorealistic` 后，同一种子出现明显的厚涂笔触。
- **Qwen-Image-Edit 每过一遍都会抹平笔触。** 只加一个气泡，气泡以外的细笔触纹理（边缘能量）少了约 60%；按定妆图出新页面时，它把厚涂画成西式油画，角、手的颜色、肩甲也会走样。
- **角色有 LoRA 时，Moss 一步出图最好**：画风和样张一致，角色标志每页都在。两次都画不出的特定动作（如“尾巴卷着荷叶”），改脚本迁就画面。
- **Qwen 的「只保留改动处」（`keepUnchanged`）**：做局部小改时，改动区以外逐像素贴回原图（实测改动区外 PSNR 为无穷大）。换角色、换背景不能开。
- **Moss 低重绘回炉**：Qwen 出图后再用 Moss 图生图，denoise 0.6 时有角色 LoRA 能把画风拉回来；没有角色 LoRA 时没有可用的取值（0.5 已经改坏服装）。目前没有做成功能。
- **气泡改用矢量绘制**：Qwen 画一个气泡约 24 秒、会抹平画面、字可能写错、画完不能挪；漫画气泡节点约 1 秒、逐字精确、原图像素不变、随时可改。
- **采样器**：`euler/beta` 笔触最重，`er_sde/simple` 最干净；50 步比 25 步细节略多、耗时翻倍。
- **原创角色（没有角色 LoRA）**：角色标签写细时，Moss 两人同框草稿已经很像定妆图，Qwen 换人后几乎没变化；所以先看草稿，不像再换人。场景板合成、按定妆图直接出页在黑白画风下角色都对得上，没有把网点抹掉。
- **黑白漫画会漏色**：提示词写了“保持黑白”，直接出页的公交尾灯仍是红色；漫画气泡节点的「整页转黑白」去色后整页色度为 0。
- **空镜画成照片**：标签格式下把场景标签写在画风标签前面、只写 `no humans, scenery`，赛璐璐画风的场景板整张变成写实照片；画风标签放回最前面、加 `anime background, illustration`、负面加 `photo, realistic` 后恢复。后两项只适用于动画、插画类画风，写实画风不加，技能里按画风决定。
- **场景板合成不适合肢体互动**：“把冰汽水贴到对方脸上”这页，场景板合成的背景和场景板一致、人物也像定妆图，但动作错了（男生自己在喝）、还多出一只手；同页 Moss 草稿互动自然。
- **小说改编**：剧本一步先列出原文关键事件、逐条标出画成一页或旁白带过，用户改一处取舍后再写剧本；页数预算和分页脚本都能对上。

## 六、复现 demo《雨停之前》

demo 在项目的画布「雨停之前」上：15 页，三个场景各 5 页，角色是终末地的「司」和「庄方宜」。每页成稿的完整提示词、负面提示词、种子、LoRA 和采样参数都保存在对应的「P··成稿」节点里；下表汇总了复现需要的信息。

| 项 | 内容 |
| --- | --- |
| 页数与场景 | 15 页：莲池（黄昏雨）P01–P05、古镇（雨夜）P06–P10、山亭（雨后日出）P11–P15 |
| 出页方式 | 全部 Moss 一步出图（两个角色都有角色 LoRA），1K 2:3 → SeedVR2 → 漫画气泡（竖排；对白黑体，旁白楷体） |
| 模型与参数 | 第三节的 Moody V6 工作流和默认采样参数；两个 LoRA 共用强度 0.8；每页种子写在节点里 |
| 生成次数 | 37 次（Moss 22、SeedVR2 15），约 35 分钟 |
| 重做 | P02、P04、P06、P13 共 6 次：别的角色的尾巴接到画面里唯一角色身上、远景两人服装串色、道具标签叠加画出两把伞；处理办法已写进技能 |

每页的完整提示词、负面提示词、种子、气泡参数和弃用图的原因见 [demoRecord.md](demoRecord.md)。复现时按第二、三节装好模型和工作流，在画布上新建同样的节点、填入记录里的提示词和种子即可；采样器、显卡或 ComfyUI 版本不同时，画面细节会略有差异。

## 七、已知限制

- 多个 LoRA 共用一个强度，不能分别设置。
- Moss 对特定肢体动作（尾巴拿东西、哪只手拿什么）靠提示词控制不稳定。
- 没有角色 LoRA 的自创角色，跨页一致只能靠 Qwen 换人，画风会被抹平一些；依赖笔触的画风受影响最大。
- 气泡字体使用系统字体（Windows 为微软雅黑、幼圆、楷体、宋体），换到别的系统时字形会不同。
- 漫画书只按页导出图片，不拼长图、不出 PDF。
