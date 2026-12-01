# 《雨停之前》制作记录（可复现信息）

- 项目：任意工作目录（本机制作时在 Toonflow 项目里），画布：`雨停之前.json`；下文的 `assets/...` 是相对工作目录的路径
- 技能：comic 1.5.1、comfyuiLocal、canvas
- 出页方式：整本 Moss 一步出图（`comfyuiLocal / comfyuiImage`，Moss V6），1K，2:3（832×1280）→ SeedVR2 两倍超分（`comfyuiUpscale`，1664×2560）→ 漫画气泡节点
- 公共采样参数（工作流默认，未改）：steps 25，CFG 3，sampler `euler`，scheduler `beta`，UNet `Moody-Moss-Mix-V6_00001__clean-fp8.safetensors`，CLIP `qwen3.5_9b_int8_convrot.safetensors`，VAE `flux2-vae.safetensors`
- LoRA（全部 Moss 节点）：`moss_arknights_v5.safetensors`、`moss-masterpieces-moss-timestep.safetensors`，共用强度 0.8
- 超分节点提示词：`两倍超分`（不起作用）

## 公共片段

- 全局正面 G：`masterpiece, best quality, very aesthetic, @guweiz, @wlop, painterly, oil painting \(medium\), impasto, visible brushstrokes, textured canvas`
- 全局负面 N：`worst quality, low quality, blurry, jpeg artifacts, sepia, signature, sketch, artist name, bad anatomy, artistic error, bad hands, bad proportions, 3d, photorealistic, anime screenshot`
- 司 角色标签 SI：`si \(arknights\), arknights: endfield, dragon girl, eastern dragon horns, eastern dragon tail, green hair, streaked hair, black streaks, very long hair, double bun, very low bun, hairband, pointy ears, blue eyes, red eyeliner, blue hands, white dress, sleeveless dress, detached sleeves, bare shoulders, bead bracelet, thigh strap, barefoot`
- 庄方宜 角色标签 ZF（按定妆图校对后）：`zhuang fangyi \(arknights\), arknights: endfield, dragon girl, gradient hair, green hair, red hair, long hair, half updo, braid, long sidelocks, blunt bangs, pointy ears, yellow eyes, red horns, dragon horns, dragon tail, bare shoulders, white shirt, sleeveless, detached sleeves, black gloves, green skirt, long skirt, backless outfit, jewelry, multiple rings`

下文每页“完整提示词”均为实际写入节点的全文。

## 角色·庄方宜（定妆图）

- 节点：「角色·庄方宜」 `3b98bdd9-e9c1-4983-a7a9-16432a53d4ba`，种子 2026，1K 2:3
- 提示词：`masterpiece, best quality, very aesthetic, @guweiz, @wlop, painterly, oil painting \(medium\), impasto, visible brushstrokes, textured canvas, zhuang fangyi \(arknights\), arknights: endfield, dragon girl, gradient hair, green hair, red hair, long hair, half updo, braid, long sidelocks, blunt bangs, pointy ears, red horns, dragon horns, dragon tail, black tail, white dress, backless dress, backless outfit, black sleeves, detached sleeves, black gloves, jewelry, multiple rings, 1girl, solo, full body, standing, front view, looking at viewer, light smile, simple background, white background, 角色设定图，单人全身正面站立，纯白背景。龙族少女神情温柔从容，嘴角带着浅浅的微笑。`
- 负面：N + `, multiple girls, text, watermark`
- 结果：`assets/3b98bdd9-e9c1-4983-a7a9-16432a53d4ba/imagef291fb5ea7014f50a5fc9d4039880ed80.png`，一次通过。LoRA 画成白色无袖上衣 + 绿色渐变长裙、青色龙尾带红色尾鳍、深绿发发梢挑红、黄眼、红角、深色手套、靴子。据此把 `white dress, backless dress` 改为 `white shirt, sleeveless, green skirt, long skirt`，删 `black tail, black sleeves`，补 `yellow eyes, bare shoulders`（即上面的 ZF）。
- 角色·司：沿用图片 `assets/b7e0a80e-0fe1-46d4-907b-dfa9d8431ba6/image9f64ac476a6a44f1b6b15649a52b252f0.png`（图片节点 `1083619e-282d-4dd2-bcc8-7cb72ab8c31b`）

## 分页

### P01
- 成稿 `eec8c1b6-20cb-4f20-89fb-8fb0b19c77c3`，种子 1001；高清 `0e8a461e-3947-4dee-8f47-960d32a70928`；气泡 `32bdcd39-8d23-4fa7-8d62-5a02406edc60`
- 提示词：`G, SI, 1girl, solo, sitting, on water, legs straight, full body, from above, looking at viewer, looking up, lotus, lily pad, pond, ripples, rain, dusk, blue theme, cold colors, 黄昏的小雨里，司独自坐在莲池的水面上，双腿向前伸直，四周漂着荷叶和莲花，她抬头看向镜头。从高处俯视的全身构图，冷青色调，雨丝细密；画面左上角和她身旁留出空白的水面。`
- 负面：N + `, multiple girls`
- 成稿：`assets/eec8c1b6-20cb-4f20-89fb-8fb0b19c77c3/image8dd79ef4ad794b4d8d3a29145456a7f50.png`；高清：`assets/0e8a461e-3947-4dee-8f47-960d32a70928/imagee1deb30884444408b60e1e35d590d6f00.png`
- 气泡：`[{"text":"雨下了三天。","x":0.08,"y":0.11,"shape":"caption","vertical":true,"font":"kai"},{"text":"（还要下多久\n呢……）","x":0.15,"y":0.5,"shape":"thought","vertical":true,"font":"hei"}]`
- 气泡图：`assets/32bdcd39-8d23-4fa7-8d62-5a02406edc60/47e54a07-2dac-4521-8baa-12372e10be0f.png`
- 重做：无（1 次通过）。备注：竖排时开括号「（」未转成竖排标点，闭括号转了，左右不对称。

### P02（改脚本迁就画面）
- 成稿 `ae1ac0a1-2da6-465c-9fbf-9755b4f0f37b`，种子 1202；高清 `0c687ba4-a9f2-44c9-9bfa-2599085bc357`；气泡 `e646c503-6c08-43b6-89f5-513a3a8847c8`
- 最终提示词：`G, SI, 1girl, solo, sitting, on water, upper body, close-up, looking up, looking to the side, surprised, parted lips, ripples, lotus, lily pad, pond, rain, dusk, blue theme, cold colors, 近景：黄昏小雨的莲池，司坐在水面上，占画面左半边，抬头望向画面右上方的画外，略带惊讶；画面右侧的水面上荡开一圈圈涟漪，像是有人从那边走近。画面里只有司一个人。画面右侧留出空白。`
- 负面：N + `, multiple girls`
- 成稿：`assets/ae1ac0a1-2da6-465c-9fbf-9755b4f0f37b/imagecb3ddd4bacc34ed996975f4eab5504610.png`；高清：`assets/0c687ba4-a9f2-44c9-9bfa-2599085bc357/image6de6a529c24149b0aad1e0c65e5829d10.png`
- 气泡：`[{"text":"一个人淋雨，\n不冷吗？","x":0.9,"y":0.24,"vertical":true,"font":"hei"}]` → `assets/e646c503-6c08-43b6-89f5-513a3a8847c8/e258f9dd-bfe9-4bc1-adf5-943394ce5b78.png`
- 重做 2 次：
  1. 「P02·成稿·弃用」`17871eb9-…`，种子 1002，提示词含 `dragon tail` 与“一条末端带红色尾鳍的青色龙尾从画面右下边缘伸进来扫过水面……这条龙尾属于画外的人”。结果：红色尾鳍长在了司自己的尾巴末端（庄方宜的特征串到司身上），读者会以为是司的尾巴。
  2. 「P02·成稿·弃用2」`ffa81eef-…`，种子 1102，去掉页面标签里的 `dragon tail`，中文改成“司自己的深色龙尾收在身后左侧。另一条不属于司的青色龙尾从画面右侧边缘外伸进来，末端是红色尾鳍……”，加 `splashing, water drop`。结果同样是司的尾巴绕到右下角并带红色尾鳍。
  - 关键动作两次画不出 → 按技能改脚本迁就画面：P02 改为“画面右侧水面荡开涟漪（像有人走近），司抬头望向画外”，不画庄方宜的尾巴；同步改了「分页脚本」与成稿提示词。

### P03
- 成稿 `aa6a6629-cf51-4307-a47d-b3ebd8df62d5`，种子 1003；高清 `68c98a4b-55bd-48b3-9f81-0a652a387300`；气泡 `c28159f7-7bb6-4406-8547-3a550a10ee37`
- 提示词：`G, ZF, 1girl, solo, standing on water, holding umbrella, oil-paper umbrella, from side, looking back, looking at viewer, light smile, cowboy shot, lotus, lily pad, pond, rain, dusk, blue theme, cold colors, 黄昏小雨的莲池，庄方宜撑着一把油纸伞站在水面的荷叶间，侧身回眸，浅浅微笑，中景，人物偏画面右侧；画面左上方留出空白。`
- 负面：N + `, multiple girls`
- 成稿：`assets/aa6a6629-cf51-4307-a47d-b3ebd8df62d5/imagee68a2c31abb44cf49647231b716506c50.png`；高清：`assets/68c98a4b-55bd-48b3-9f81-0a652a387300/imageec98491e06fe41a2826567c31ab28cb10.png`
- 气泡：`[{"text":"我叫庄方宜。","x":0.2,"y":0.24,"tailX":0.41,"tailY":0.32,"vertical":true,"font":"hei"}]` → `assets/c28159f7-7bb6-4406-8547-3a550a10ee37/aa88a192-1605-460f-bced-e09b8544244a.png`
- 重做：无。

### P04（两人同框；改脚本迁就画面）
- 成稿 `edc14429-6fd0-4b4c-a4af-f19d9e1a2cf1`，种子 1004；高清 `525ef7c8-b927-4be9-9cb1-a4a1510992d8`；气泡 `2ea2889b-bba6-4020-8758-90e3a215b72d`
- 生成时实际使用的提示词：`G, 2girls, SI, ZF, sitting, standing, holding umbrella, oil-paper umbrella, looking up, looking down, light smile, eye contact, rain, water drop, lotus, lily pad, pond, dusk, blue theme, cold colors, 黄昏小雨的莲池。画面左侧，司坐在水面上抬头看着庄方宜，司是浅绿长发双低丸子头、蓝色的手、白色短裙、赤脚；画面右侧，庄方宜站着低头浅笑，把油纸伞倾向司为她遮雨，庄方宜是深绿长发发梢挑红、红色龙角、黑手套、绿色长裙。雨水从伞沿落下。司的头顶上方留出空白。`
- 迁就画面后节点里的提示词（只改中文句，未重新生成）：`……画面左侧，司坐在水边的石头上抬头看着庄方宜……画面右侧，庄方宜撑着油纸伞站在司身旁，低头浅笑看她……`
- 负面：N
- 成稿：`assets/edc14429-6fd0-4b4c-a4af-f19d9e1a2cf1/image31cbeb570b3b47059104329b6355bb5a0.png`；高清：`assets/525ef7c8-b927-4be9-9cb1-a4a1510992d8/imageba595f80c5234e6186cb971606272da20.png`
- 气泡：`[{"text":"……司。","x":0.27,"y":0.13,"tailX":0.31,"tailY":0.31,"vertical":true,"font":"hei"},{"text":"要一起\n走走吗？","x":0.46,"y":0.25,"tailX":0.55,"tailY":0.19,"vertical":true,"font":"hei"}]` → `assets/2ea2889b-bba6-4020-8758-90e3a215b72d/ff185a8b-a864-42c8-a599-311fe9897244.png`
- 同框效果：第一次两人特征完全分开（司蓝眼、蓝手、白短裙、赤脚；庄方宜红角、黑手套、绿长裙、青尾带红鳍），无串色。但伞撑在庄方宜自己头顶，没有“倾向司”。
- 重做 1 次：「P04·成稿·弃用2」`01867ab1-ec5c-4f79-b373-4189678e5c6d`，种子 1104，加 `sharing umbrella, leaning forward`，中文改为“庄方宜站着微微弯腰……把油纸伞向左倾斜，伞面遮在司的头顶上方，自己半边肩膀露在雨里”，结果：弯腰、对视更好，但伞仍主要在庄方宜头上；且司的眼睛被画成琥珀色、裙摆带绿色（庄方宜的黄眼、绿裙串过去）。
  - 两次都没画出“伞倾向司”，按技能改脚本迁就第一张：P04 改为“庄方宜撑伞站在司身旁低头看她”。选第一张是因为它没有特征串色。

### P05（两人同框，背影）
- 成稿 `42f9c74e-2646-487b-b2a0-98c62c025b22`，种子 1005；高清 `cd323e33-2583-41ed-b949-f8ee53e6b685`；气泡 `6026b4aa-3192-47e3-b970-35dd6e5853fb`
- 提示词：`G, 2girls, SI, ZF, from behind, walking, sharing umbrella, oil-paper umbrella, wide shot, full body, stone stairs, stepping stones, lotus, lily pad, pond, rain, dusk, scenery, blue theme, cold colors, 远景：黄昏小雨，两人共撑一把油纸伞，背对镜头沿着水面上的石板路走向莲池深处的石阶，荷叶连片。左边是司（浅绿长发双低丸子头、白色短裙、赤脚），右边是庄方宜（深绿长发发梢挑红、红色龙角、绿色长裙）。人物在画面中上部，画面下方是大片水面，留出空白。`
- 负面：N
- 成稿：`assets/42f9c74e-2646-487b-b2a0-98c62c025b22/image5b74a89541a74f2784e37bac4de58e320.png`；高清：`assets/cd323e33-2583-41ed-b949-f8ee53e6b685/image6db5f7eb7a3c48b4a8a486c061cc4c060.png`
- 气泡：`[{"text":"雨没有停。\n但好像，\n没那么冷了。","x":0.84,"y":0.83,"shape":"caption","vertical":true,"font":"kai"}]` → `assets/6026b4aa-3192-47e3-b970-35dd6e5853fb/c869804e-7c05-4bb9-bb62-9aab9297b510.png`
- 重做：无。同框无串色（左司右庄，角色、尾巴、裙子各自正确）。

### P06（两人小人影远景）
- 成稿 `5cfbbb0b-1225-42ad-85e5-17210a7c2a00`，种子 1106；高清 `0e9b1080-96c4-467e-b1dd-bfb949d26554`；气泡 `f3ad1e2f-c50b-4952-8746-43a628429a22`
- 提示词：`G, 2girls, SI, ZF, very wide shot, scenery, sharing umbrella, oil-paper umbrella, walking, side-by-side, stone bridge, arch bridge, canal, river, reflection, east asian architecture, paper lantern, night, rain, 远景：江南水乡古镇的雨夜，石拱桥横跨河道，两岸白墙黑瓦挂着暖色灯笼，河面倒映着灯笼的光。两个小小的人影共撑一把油纸伞并肩走在桥上：左边是穿白色短裙、浅绿双丸子头、赤脚的司，右边是穿绿色长裙、红色龙角、深绿长发的庄方宜，两人的服装不同。人物在画面中只占很小的比例。暖色灯笼与冷色夜雨对比，画面上方夜空留出空白。`
- 负面：N
- 成稿：`assets/5cfbbb0b-1225-42ad-85e5-17210a7c2a00/imaged89ba2e2f6b04e27b464eff5590cfbad0.png`；高清：`assets/0e9b1080-96c4-467e-b1dd-bfb949d26554/image9b9ec387ea9b4af89780cdc24f87a54a0.png`
- 气泡：`[{"text":"古镇·雨夜","x":0.92,"y":0.11,"shape":"caption","vertical":true,"font":"kai"}]` → `assets/f3ad1e2f-c50b-4952-8746-43a628429a22/013e49e3-8c4e-44c6-a844-73b45637ee16.png`
- 重做 1 次：「P06·成稿·弃用」`f0603c5e-0fbe-4cdb-a69a-c401d911b15e`，种子 1006，提示词同上但中文只写“两个小小的人影共撑一把油纸伞走在桥上”（不写谁在哪边、穿什么）。结果：放大看两人都穿绿色长裙（司的白短裙被换成庄方宜的绿长裙），两人面对面站。补写“左边是穿白色短裙……的司，右边是穿绿色长裙……的庄方宜，两人的服装不同”后分开了。
  - 经验：人物很小的远景同样需要中文写明左右和各自最醒目的服装，否则角色标签会混。

### P07（两人同框）
- 成稿 `dbf6d2f4-249e-4353-bdee-853b2ca59907`，种子 1007；高清 `0b0045ae-71cb-4e13-b5f9-e6d9f26518e6`；气泡 `c6788153-1bed-490c-849e-444437e5c775`
- 提示词：`G, 2girls, SI, ZF, standing, pointing up, looking back, smile, cowboy shot, paper lantern, dragon lantern, eaves, east asian architecture, night, rain, warm lighting, 中景：古镇雨夜，两人站在挂满暖色纸灯笼的屋檐下。画面右侧是庄方宜（深绿长发发梢挑红、红色龙角、黑手套、绿色长裙），她抬手指着头顶上方一盏龙形的灯笼，回头笑着看向画面左侧的司；画面左侧是司（浅绿长发双低丸子头、蓝色的手、白色短裙、赤脚），抬头看着那盏灯笼。屋檐外下着冷色的夜雨，庄方宜头旁留出空白。`
- 负面：N
- 成稿：`assets/dbf6d2f4-249e-4353-bdee-853b2ca59907/imageb81eb59967c24619a656804341e62d390.png`；高清：`assets/0b0045ae-71cb-4e13-b5f9-e6d9f26518e6/image58aaa9ac275642538d1c4bfd5797187a0.png`
- 气泡：`[{"text":"看，\n像不像你？","x":0.89,"y":0.53,"tailX":0.74,"tailY":0.42,"vertical":true,"font":"hei"}]` → `assets/c6788153-1bed-490c-849e-444437e5c775/542190c1-31d0-4395-9bae-e373a382fddb.png`
- 重做：无。龙形灯笼画得很好；两人服装、角、尾巴各自正确。小瑕疵：司也跟着竖起了一根手指，两人都回头看向镜头而非庄方宜看司；司的瞳色偏紫粉（灯笼暖光下）。气泡被自动挪进画面后尾巴尖落在庄方宜脸右侧的头发上。

### P08
- 成稿 `6bcab3dc-66a4-43f5-836c-fd121b9cf4b5`，种子 1008；高清 `86d9f6cc-00ae-437f-bcab-580c66c429a7`；气泡 `bcb053af-2fd7-4b57-a9c8-6f9d28ceb5b1`
- 提示词：`G, SI, 1girl, solo, close-up, upper body, blush, embarrassed, looking away, looking to the side, closed mouth, hand up, holding own sleeve, paper lantern, night, bokeh, warm lighting, 古镇雨夜的灯笼下，司的脸部特写，脸颊微红，把视线别向画面左侧，嘴唇轻抿；她用一只蓝色的手抓着另一只手臂的袖口，手举在胸前。人物偏画面右侧，背景是虚化的暖色灯笼光斑，脸左侧留出空白。`
- 负面：N + `, multiple girls`
- 成稿：`assets/6bcab3dc-66a4-43f5-836c-fd121b9cf4b5/image9576f81b95ca486c8970b09f339807600.png`；高清：`assets/86d9f6cc-00ae-437f-bcab-580c66c429a7/imageaa049a4502cb4c97b7fad213d00745c30.png`
- 气泡：`[{"text":"……不像。","x":0.13,"y":0.3,"tailX":0.31,"tailY":0.37,"vertical":true,"font":"hei"}]` → `assets/bcb053af-2fd7-4b57-a9c8-6f9d28ceb5b1/95337994-463d-4a02-baee-6d822dbf6627.png`
- 重做：无。蓝手攥的是领口而不是袖口（差别小，已接受，脚本注明）。人物居中而非偏右。

### P09
- 成稿 `ebe579da-74ee-427b-9622-66b209b68224`，种子 1009；高清 `d624305b-bcea-4afb-9a96-dba99383432d`；气泡 `a71e119e-2eb3-4e54-9d37-4bffec318a9b`
- 提示词：`G, ZF, 1girl, solo, upper body, covering own mouth, hand over mouth, laughing, closed eyes, smile, ring, paper lantern, night, bokeh, warm lighting, 古镇雨夜的灯笼下，庄方宜半身，用戴着戒指的黑手套轻轻掩着嘴，眉眼弯弯地轻笑。人物偏画面右侧，背景是虚化的暖色灯笼光斑，画面左上方留出空白。`
- 负面：N + `, multiple girls`
- 成稿：`assets/ebe579da-74ee-427b-9622-66b209b68224/image63383491ac7242909a6797934c8ee9260.png`；高清：`assets/d624305b-bcea-4afb-9a96-dba99383432d/imageaf49d3cdd2e4435aa962a7169fced3ca0.png`
- 气泡：`[{"text":"（嘴硬。）","x":0.17,"y":0.22,"tailX":0.33,"tailY":0.3,"shape":"thought","vertical":true,"font":"hei"}]` → `assets/a71e119e-2eb3-4e54-9d37-4bffec318a9b/4fa43235-c6b1-46c4-912d-b41a817db778.png`
- 重做：无。戒指、黑手套都在。气泡节点竖排时「（」保持横排写法、「）」被转成竖排，左右括号不对称（P01 同样问题）。

### P10（两人同框，背影）
- 成稿 `08693e72-89b4-4fc1-ba65-0814bf1dcdf2`，种子 1010；高清 `58af40b3-b820-4c0d-94d0-a35106054366`；气泡 `06ccb6ac-b809-4a19-aa46-d1862f405375`
- 提示词：`G, 2girls, SI, ZF, from behind, sitting, sitting on railing, side-by-side, stone bridge, canal, river, reflection, paper lantern, closed umbrella, oil-paper umbrella, night, drizzle, wide shot, 古镇雨夜，细雨渐小。两人背对镜头并肩坐在石桥的栏杆上，看着河面上灯笼暖色的倒影：左边是司（浅绿长发双低丸子头、白色短裙、赤脚），右边是庄方宜（深绿长发发梢挑红、红色龙角、绿色长裙），两人的服装不同。一把收起的油纸伞斜靠在栏杆旁。人物在画面下半部，画面上方夜空留出空白。`
- 负面：N
- 成稿：`assets/08693e72-89b4-4fc1-ba65-0814bf1dcdf2/image041bf5000b44400facc64685461c9a3e0.png`；高清：`assets/58af40b3-b820-4c0d-94d0-a35106054366/imaged1d12f5fad944dc59b3bc362c834242f0.png`
- 气泡：`[{"text":"你为什么\n也一个人？","x":0.33,"y":0.13,"tailX":0.36,"tailY":0.35,"vertical":true,"font":"hei"},{"text":"……在等\n一场雨停。","x":0.86,"y":0.25,"tailX":0.7,"tailY":0.36,"vertical":true,"font":"hei"}]` → `assets/06ccb6ac-b809-4a19-aa46-d1862f405375/61ab68a5-dc9a-4d00-84a2-d247df8e9b4c.png`
- 重做：无。两人无串色。小瑕疵：画面里有两把伞（左侧一把收起、右侧一把撑开靠着），脚本只要一把。司的气泡放得比庄方宜高，保证竖排漫画先读司的台词。

### P11（两人同框）
- 成稿 `f8c71464-d1ae-40ee-8fd4-9ced4276d17c`，种子 1011；高清 `de3c5bf5-60c0-4f32-9d8c-9704a789a3f7`；气泡 `c7f7c2a6-cf0f-48ed-a15c-29caf7c5e040`
- 提示词：`G, 2girls, SI, ZF, very wide shot, scenery, from behind, walking, stone stairs, pavilion, mountain, mountain top, sea of clouds, sunrise, morning, golden hour, 远景：雨后清晨，山顶上有一座飞檐的亭子，脚下是翻涌的云海，天边泛起金色和粉色的朝霞。两个小小的人影背对镜头刚走上石阶顶端：左边是穿白色短裙、浅绿双丸子头、赤脚的司，右边是穿绿色长裙、红色龙角、深绿长发的庄方宜，两人的服装不同。人物在画面中只占很小的比例，暖金色调，画面上方天空留出空白。`
- 负面：N
- 成稿：`assets/f8c71464-d1ae-40ee-8fd4-9ced4276d17c/image9adc2e65e4ff4db09a84c609517dcb370.png`；高清：`assets/de3c5bf5-60c0-4f32-9d8c-9704a789a3f7/image28b29e8edc0c46b7936bd05985522cf00.png`
- 气泡：`[{"text":"雨，停了。","x":0.88,"y":0.13,"shape":"caption","vertical":true,"font":"kai"}]` → `assets/c7f7c2a6-cf0f-48ed-a15c-29caf7c5e040/15a8120d-debc-4fb8-ad7d-2ee55e41e98c.png`
- 重做：无。人物没有画成“很小的人影”，而是前景背影（占画面下半），亭子在左侧中景；日出、云海、天空留白都对，已接受。两人无串色。

### P12
- 成稿 `d466fa61-2586-48cd-b242-ae2992e2a0a0`，种子 1012；高清 `873a7afc-7587-47c2-ba29-076462d9365a`；气泡 `3433c20b-a9ee-4c16-b107-d9f08416eb6e`
- 提示词：`G, SI, 1girl, solo, standing, from side, cowboy shot, outstretched arms, reaching, water drop, smile, open mouth, happy, sunlight, light rays, pavilion, railing, sea of clouds, sunrise, morning, golden hour, 雨后清晨的山顶亭子边，司站在亭边的栏杆前，向着右侧的朝阳伸出双手，蓝色的指尖挂着晶莹的水珠，脸上第一次露出明亮的笑容。侧面中景，身后是云海和金色晨光，人物偏画面下方，画面上方天空留出空白。`
- 负面：N + `, multiple girls`
- 成稿：`assets/d466fa61-2586-48cd-b242-ae2992e2a0a0/imagecdbe5901365e424ba7601d4d378ea3f70.png`；高清：`assets/873a7afc-7587-47c2-ba29-076462d9365a/image43b6209bae0742c7a9aa8c19648e78f60.png`
- 气泡：`[{"text":"好亮……","x":0.6,"y":0.14,"tailX":0.52,"tailY":0.31,"vertical":true,"font":"hei"}]` → `assets/3433c20b-a9ee-4c16-b107-d9f08416eb6e/4f45260d-e6f2-4347-a799-a47c33daa0b8.png`
- 重做：无。蓝手、指尖水珠、手镯、腿环都画出来了。

### P13
- 成稿 `97141205-eb81-45e5-8430-26f9109ec205`，种子 1013；高清 `28536cc3-d899-43b2-8fdc-cc961cc07d30`；气泡 `9e8cad04-d312-4e35-a191-784043bf011a`
- 最终提示词：`G, ZF, 1girl, solo, standing, from side, looking back, looking at viewer, light smile, closed umbrella, backlighting, rim light, sunrise, morning, golden hour, pavilion, sea of clouds, cowboy shot, 雨后清晨的山顶亭子里，庄方宜侧身站着回眸微笑，手里只有一把刚刚收拢的油纸伞，伞尖朝下垂在身侧；画面里没有撑开的伞。晨光从她身后照来，勾出发丝的金色轮廓。中景，人物偏画面右侧，画面左上方天空留出空白。`
- 负面：N + `, multiple girls, open umbrella`
- 成稿：`assets/97141205-eb81-45e5-8430-26f9109ec205/imaged32f873857744959ac4d0ee53e672d9a0.png`；高清：`assets/28536cc3-d899-43b2-8fdc-cc961cc07d30/image960e8e84148743ca8a6ae87d4b45c81e0.png`
- 气泡：`[{"text":"那么，\n我也该走了。","x":0.16,"y":0.2,"tailX":0.36,"tailY":0.3,"vertical":true,"font":"hei"}]` → `assets/9e8cad04-d312-4e35-a191-784043bf011a/c7c8aba7-764d-4eef-a39c-5c4f45166ea1.png`
- 重做 2 次（同一问题：画面里出现两把伞）：
  1. 「P13·成稿·弃用」`ef34b363-7574-4bc3-8d7e-2b559a7bd0ce`，提示词含 `holding umbrella, closed umbrella, oil-paper umbrella`，中文“双手把油纸伞收拢、伞尖朝下”，负面 N + `, multiple girls`。种子 1013：`assets/ef34b363-…/imagee3427934d1e04714920892e90e7d57090.png`，手里一把收起的伞，身后还有一把撑开的伞。
  2. 同一节点只改种子 1113（小重试，提示词不变）：`assets/ef34b363-…/image74e057e23d8e4fcca02abfa5cbf6fdf90.png`，同样两把伞。
  - 判断是 `holding umbrella` + `oil-paper umbrella` + `closed umbrella` 三个标签叠加导致多画一把，新建节点改提示词：去掉 `holding umbrella, oil-paper umbrella`，中文加“手里只有一把……画面里没有撑开的伞”，负面加 `open umbrella`，种子回到 1013 → 只剩一把收起的伞（握法略怪，伞骨朝上）。

### P14（两人同框）
- 成稿 `b6a1786d-3426-4b92-ba3a-7596344ca01a`，种子 1014；高清 `3181d38f-4243-4fdc-a7ad-7102eaa3a9fa`；气泡 `6a378ad3-b336-4240-9317-789206f17146`
- 提示词：`G, 2girls, SI, ZF, standing, sleeve grab, reaching, looking back, looking at another, surprised, pavilion, sunrise, morning, golden hour, cowboy shot, 雨后清晨的山顶亭子里。画面右侧，庄方宜（深绿长发发梢挑红、红色龙角、黑手套、绿色长裙）正要向右离开，回过头来略带惊讶地看着司；画面左侧，司（浅绿长发双低丸子头、蓝色的手、白色短裙、赤脚）伸出一只蓝色的手，紧紧抓住庄方宜的袖子，低着头。两人的服装不同。暖金色晨光，司的头顶上方留出空白。`
- 负面：N
- 成稿：`assets/b6a1786d-3426-4b92-ba3a-7596344ca01a/image47d6ce60567a40959194f89b38cf129f0.png`；高清：`assets/3181d38f-4243-4fdc-a7ad-7102eaa3a9fa/image14add0744e3c40838a7da3d65bcb18970.png`
- 气泡（第二版）：`[{"text":"下次\n下雨——","x":0.43,"y":0.12,"tailX":0.37,"tailY":0.3,"vertical":true,"font":"hei","size":0.045}]` → `assets/6a378ad3-b336-4240-9317-789206f17146/c67b002c-5c80-4d2d-af32-7fdc2b77942f.png`
  - 第一版单列 `下次下雨——`（x 0.42, y 0.15）气泡下缘压到司的角，改成两列。
- 重做：无。抓袖子这个关键动作一次画对（司的蓝手抓住庄方宜的黑色长袖），两人无串色。

### P15（两人同框，背影）
- 成稿 `bed5442c-60d4-44f0-95a4-231b96220587`，种子 1015；高清 `eb6a3376-9ae4-4209-b3b9-59f09430cbd8`；气泡 `4169b37e-4af4-42bb-a354-12da294d8dae`
- 提示词：`G, 2girls, SI, ZF, from behind, standing, side-by-side, wide shot, scenery, pavilion, railing, rainbow, sunrise, sea of clouds, mountain, morning, golden hour, 远景：雨后清晨，两人背对镜头并肩站在山顶亭子边的栏杆前，望着云海尽头升起的太阳和一道横跨天空的彩虹：左边是司（浅绿长发双低丸子头、白色短裙、赤脚），右边是庄方宜（深绿长发发梢挑红、红色龙角、绿色长裙），两人的服装不同。人物在画面下方中间，暖金色调，画面上方天空和右下角留出空白。`
- 负面：N
- 成稿：`assets/bed5442c-60d4-44f0-95a4-231b96220587/imagec6238dcbd4834d70bf067e5587bb4c9d0.png`；高清：`assets/eb6a3376-9ae4-4209-b3b9-59f09430cbd8/imagecd4f86cacb6646e68ae3eba913a120200.png`
- 气泡：`[{"text":"下次下雨，\n我来找你。","x":0.8,"y":0.22,"tailX":0.67,"tailY":0.37,"vertical":true,"font":"hei"},{"text":"完","x":0.9,"y":0.93,"shape":"caption","font":"song","size":0.045}]` → `assets/4169b37e-4af4-42bb-a354-12da294d8dae/c1f27b0f-6fc0-44e2-a6b2-5e24e66bd91c.png`
- 重做：无。彩虹、日出、云海都有，两人无串色。

## 生成次数统计

- Moss 生图 22 次 = 定妆图 1 + 正式页 15 + 重做 6（P02×2、P04×1、P06×1、P13×2）
- SeedVR2 超分 15 次（每页一次，没有重新放大）
- 合计 37 次（上限 70）；气泡节点不调用模型，不计入。P14 气泡重画 1 次。

## 装订

- 漫画书节点「雨停之前」`8b9cf4e3-3967-417c-9226-48cee7e24a8d`，按 P01–P15 连接 15 个「P··气泡」节点，`node:getPages` 核对页码与来源一致。未导出。
- 弃用节点（保留在画布上方 y<0 处）：P02·成稿·弃用 / 弃用2、P04·成稿·弃用2、P06·成稿·弃用、P13·成稿·弃用。

## 画布布局

- 第 0 行：全局提示词、漫画设定、分页脚本、角色·司、角色·庄方宜
- 每页一列（x = (页号-1)×420）：y=700 成稿、y=1400 高清、y=2100 气泡；漫画书在 (2940, 2900)

## 经验（写文档用）

1. 有角色 LoRA 的两人同框，“2girls + 两套角色标签 + 一句中文写明左右和各自最醒目的服装”基本可靠；15 页里 8 页同框，只有 2 次出现串色（P04 第二版司的眼睛变琥珀色、P06 第一版两人都穿绿长裙），都在中文没写服装区分或动作描述过强时出现。
2. 人物很小的远景（P06）同样要写左右和服装，否则串色概率更高。
3. 描述“另一个角色的身体局部入画”（P02 庄方宜的尾巴）基本做不到：LoRA 会把它接到画面里唯一那个角色身上，并把对方的特征（红色尾鳍）带过去。
4. 道具标签叠加会多画道具：`holding umbrella, closed umbrella, oil-paper umbrella` 两个种子都画出两把伞；只留 `closed umbrella`、中文写“只有一把”、负面加 `open umbrella` 后解决。P10 也出现过两把伞（`closed umbrella, oil-paper umbrella`）。
5. 竖排气泡：全角左括号「（」不转竖排写法、右括号「）」会转，左右不对称；「——」「……」「，」「？」正常。
