export type BubbleShape = "speech" | "thought" | "shout" | "caption";
export type BubbleFont = "hei" | "round" | "kai" | "song";

export type Bubble = {
  text: string;
  x: number;
  y: number;
  tailX?: number;
  tailY?: number;
  shape?: BubbleShape;
  vertical?: boolean;
  size?: number;
  font?: BubbleFont;
};

export type BubbleBox = { left: number; top: number; right: number; bottom: number };

// 都用系统自带字体，按 Windows、macOS、Linux 常见字体依次回退。
const fontFamilies: Record<BubbleFont, string> = {
  hei: "\"Microsoft YaHei\", \"PingFang SC\", \"Noto Sans CJK SC\", \"Source Han Sans SC\", \"Hiragino Sans\", sans-serif",
  round: "\"YouYuan\", \"Yuanti SC\", \"Hiragino Maru Gothic ProN\", \"Microsoft YaHei\", sans-serif",
  kai: "\"KaiTi\", \"STKaiti\", \"Kaiti SC\", \"AR PL UKai CN\", serif",
  song: "\"SimSun\", \"Songti SC\", \"Noto Serif CJK SC\", serif",
};
// 竖排时横着的标点和括号转 90° 画；句读点挪到右上角。
const rotatedChars = /[…‥—―～~\-()（）「」『』〈〉《》【】:：;；]/;
const cornerChars = /[。，、．,.]/;

// 所有气泡节点共用一个队列逐个绘制：工作区文件锁把父子路径视为冲突，几个节点同时读写 assets 会报“文件正在使用”。
let renderTail: Promise<unknown> = Promise.resolve();
export function runSerially<T>(task: () => Promise<T>) {
  const result = renderTail.then(task, task);
  renderTail = result.catch(() => undefined);
  return result;
}

// 在原图上画出全部气泡，返回 PNG 和每个气泡占画面的比例范围。
export async function drawBubbles(source: Blob, bubbles: Bubble[], grayscale = false) {
  const bitmap = await createImageBitmap(source);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("浏览器不支持画布绘制");
  // 黑白漫画整页去色：Qwen 等模型偶尔会把尾灯、红绿灯画成彩色。
  if (grayscale) ctx.filter = "grayscale(1)";
  ctx.drawImage(bitmap, 0, 0);
  ctx.filter = "none";
  bitmap.close();
  const { width, height } = canvas;
  const boxes: BubbleBox[] = [];
  for (const bubble of bubbles) {
    const fontPx = Math.max(12, Math.round(Math.min(width, height) * (bubble.size ?? 0.035)));
    ctx.font = `bold ${fontPx}px ${fontFamilies[bubble.font ?? "hei"]}`;
    await document.fonts.load(ctx.font, bubble.text);
    const lines = bubble.text.split("\n");
    const lineGap = fontPx * 1.3;
    const charGap = fontPx * 1.05;
    const textWidth = bubble.vertical ? lines.length * lineGap : Math.max(...lines.map(line => ctx.measureText(line).width));
    const textHeight = bubble.vertical ? Math.max(...lines.map(line => Array.from(line).length)) * charGap : lines.length * lineGap;
    const shape = bubble.shape ?? "speech";
    const pad = fontPx * 0.7;
    // 椭圆要包住文字矩形，半径约为矩形半边长乘 √2；这里取略小的系数让气泡更紧凑。
    const spread = shape === "caption" ? 1 : shape === "shout" ? 1.45 : 1.3;
    const rx = textWidth / 2 * spread + pad;
    const ry = textHeight / 2 * spread + pad;
    const margin = fontPx * 0.4;
    const cx = clamp(bubble.x * width, rx + margin, width - rx - margin);
    const cy = clamp(bubble.y * height, ry + margin, height - ry - margin);
    let tail = bubble.tailX === undefined || bubble.tailY === undefined ? undefined
      : { x: bubble.tailX * width, y: bubble.tailY * height };
    const hasTail = !!tail && ((tail.x - cx) / rx) ** 2 + ((tail.y - cy) / ry) ** 2 > 1.1;
    if (tail && hasTail) {
      // 尾巴太长会横穿画面、压住人物：尖端仍朝向说话人，但离气泡边缘最多约 4 个字高。
      const dx = tail.x - cx;
      const dy = tail.y - cy;
      const distance = Math.hypot(dx, dy);
      const limit = distance / Math.sqrt((dx / rx) ** 2 + (dy / ry) ** 2) + fontPx * 4;
      if (distance > limit) tail = { x: cx + dx * limit / distance, y: cy + dy * limit / distance };
    }

    ctx.lineWidth = Math.max(2, fontPx * 0.09);
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#000";
    ctx.fillStyle = "#fff";
    if (shape === "caption") {
      ctx.fillRect(cx - rx, cy - ry, rx * 2, ry * 2);
      ctx.strokeRect(cx - rx, cy - ry, rx * 2, ry * 2);
    } else if (shape === "thought") {
      drawThought(ctx, cx, cy, rx, ry, fontPx, hasTail ? tail : undefined);
    } else {
      const path = shape === "shout" ? shoutPath(cx, cy, rx, ry, hasTail ? tail : undefined) : speechPath(cx, cy, rx, ry, hasTail ? tail : undefined);
      ctx.fill(path);
      ctx.stroke(path);
    }

    ctx.fillStyle = "#000";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    lines.forEach((line, index) => {
      if (!bubble.vertical) return ctx.fillText(line, cx, cy - textHeight / 2 + lineGap * (index + 0.5));
      // 竖排从右往左排列。
      const columnX = cx + textWidth / 2 - lineGap * (index + 0.5);
      Array.from(line).forEach((char, row) => {
        const charY = cy - textHeight / 2 + charGap * (row + 0.5);
        ctx.save();
        ctx.translate(columnX, charY);
        if (rotatedChars.test(char)) ctx.rotate(Math.PI / 2);
        // 横排字形的句读点落在字格左下角，竖排要挪到右上角。
        if (cornerChars.test(char)) ctx.translate(fontPx * 0.55, -fontPx * 0.55);
        ctx.fillText(char, 0, 0);
        ctx.restore();
      });
    });
    const left = Math.min(cx - rx, tail && hasTail ? tail.x : Infinity);
    const right = Math.max(cx + rx, tail && hasTail ? tail.x : -Infinity);
    const top = Math.min(cy - ry, tail && hasTail ? tail.y : Infinity);
    const bottom = Math.max(cy + ry, tail && hasTail ? tail.y : -Infinity);
    boxes.push({ left: round(left / width), top: round(top / height), right: round(right / width), bottom: round(bottom / height) });
  }
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("气泡图导出失败");
  return { blob, width, height, boxes };
}

function speechPath(cx: number, cy: number, rx: number, ry: number, tail?: { x: number; y: number }) {
  const path = new Path2D();
  if (!tail) {
    path.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    return path;
  }
  // 沿椭圆从尾巴一侧绕一圈到另一侧，再连到尾巴尖，整条轮廓一笔画成，接缝处没有断线。
  const angle = Math.atan2((tail.y - cy) / ry, (tail.x - cx) / rx);
  const half = 0.22;
  path.ellipse(cx, cy, rx, ry, 0, angle + half, angle - half + Math.PI * 2);
  path.lineTo(tail.x, tail.y);
  path.closePath();
  return path;
}

function shoutPath(cx: number, cy: number, rx: number, ry: number, tail?: { x: number; y: number }) {
  const spikes = 16;
  const tailAngle = tail && Math.atan2((tail.y - cy) / ry, (tail.x - cx) / rx);
  let nearest = -1;
  const points = Array.from({ length: spikes * 2 }, (_, index) => {
    const angle = index * Math.PI / spikes;
    // ACT: 用固定的长短交替代替随机，同一组参数每次画出来一样。
    const factor = index % 2 ? 0.88 : 1.12 + (index % 4 ? 0.06 : 0);
    if (tailAngle !== undefined && index % 2 === 0 && (nearest < 0 || angleGap(angle, tailAngle) < angleGap(nearest * Math.PI / spikes, tailAngle))) nearest = index;
    return { x: cx + rx * factor * Math.cos(angle), y: cy + ry * factor * Math.sin(angle) };
  });
  if (tail && nearest >= 0) points[nearest] = tail;
  const path = new Path2D();
  points.forEach((point, index) => index ? path.lineTo(point.x, point.y) : path.moveTo(point.x, point.y));
  path.closePath();
  return path;
}

function drawThought(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, fontPx: number, tail?: { x: number; y: number }) {
  const radius = fontPx * 0.75;
  const perimeter = Math.PI * (3 * (rx + ry) - Math.sqrt((3 * rx + ry) * (rx + 3 * ry)));
  const count = Math.max(10, Math.round(perimeter / (radius * 1.4)));
  const bumps = Array.from({ length: count }, (_, index) => {
    const angle = index / count * Math.PI * 2;
    return { x: cx + rx * Math.cos(angle), y: cy + ry * Math.sin(angle) };
  });
  // 先描所有小圆的边，再用白色盖住内部，只留下外圈的云朵轮廓。
  for (const bump of bumps) circle(ctx, bump.x, bump.y, radius, "stroke");
  for (const bump of bumps) circle(ctx, bump.x, bump.y, radius - ctx.lineWidth / 2, "fill");
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  if (!tail) return;
  const angle = Math.atan2((tail.y - cy) / ry, (tail.x - cx) / rx);
  const edge = { x: cx + (rx + radius) * Math.cos(angle), y: cy + (ry + radius) * Math.sin(angle) };
  [0.45, 0.3, 0.2].forEach((size, index) => {
    const step = (index + 1) / 3;
    circle(ctx, edge.x + (tail.x - edge.x) * step, edge.y + (tail.y - edge.y) * step, fontPx * size, "both");
  });
}

function circle(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, mode: "fill" | "stroke" | "both") {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  if (mode !== "stroke") ctx.fill();
  if (mode !== "fill") ctx.stroke();
}

function angleGap(a: number, b: number) {
  const gap = Math.abs(a - b) % (Math.PI * 2);
  return Math.min(gap, Math.PI * 2 - gap);
}

function clamp(value: number, min: number, max: number) {
  return min > max ? (min + max) / 2 : Math.min(Math.max(value, min), max);
}

function round(value: number) {
  return Math.round(value * 1000) / 1000;
}
