import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { createAssistantMessageEventStream, type AssistantMessage, type Context } from "@earendil-works/pi-ai";
import { mkdir, writeAtomic } from "@toonflow/file";
import { getRuntimePlatform } from "@/lib/platform";
import conf from "@/utils/conf";
import { runTerminal } from "@/utils/media/provider";
import { isEnabled } from "@/utils/multiTenant/mode";

type CliEvent = {
  type?: string; text?: string; phase?: string; message?: string;
  usage?: { inputTokens?: number; outputTokens?: number; cacheReadTokens?: number; cacheWriteTokens?: number };
  reason?: { kind?: string; error?: { message?: string } } | null;
};

function fail(message: string, status = 400): never {
  throw Object.assign(new Error(message), { status });
}

// ACT: CLI 只接收一段任务文本，系统提示与历史对话按角色拼成一段；图片与工具调用尚未转译，遇到时明确报错而不是悄悄丢弃。
function cliPrompt(context: Context, references: { dataType: string; value: string }[]) {
  if (context.tools?.length) fail("CLI 供应商暂不支持工具调用");
  if (references.some(item => item.dataType !== "STRING")) fail("CLI 供应商暂不支持图片或视频参考");
  const sections = context.systemPrompt?.trim() ? [`【系统指令】\n${context.systemPrompt}`] : [];
  for (const message of context.messages) {
    if (message.role === "toolResult") fail("CLI 供应商暂不支持工具调用");
    const parts = typeof message.content === "string" ? [{ type: "text" as const, text: message.content }] : message.content;
    if (parts.some(part => part.type === "image" || part.type === "toolCall")) fail("CLI 供应商暂不支持图片输入或工具调用");
    const text = parts.flatMap(part => part.type === "text" ? [part.text] : []).join("\n");
    sections.push(`${message.role === "user" ? "【用户】" : "【助手】"}\n${text}`);
  }
  references.forEach((item, index) => sections.push(`{{ref ${index + 1}}}\n${item.value}`));
  const only = context.messages[0];
  // 单条纯文本输入原样发送，不附加角色标记。
  return sections.length === 1 && only?.role === "user" && typeof only.content === "string" ? only.content : sections.join("\n\n");
}

// ACT: 目前只适配 dsh headless 的参数与 --json 事件；接入其他 CLI 时在这里按命令分派各自的参数与解析。
// ACT: dsh 按步骤提交文本而非逐 token 输出，且每次调用新起进程（实测约 10 秒），因此整段返回；需要降低延迟时改用常驻的 dsh sdk。
export function streamCli(modelId: string, context: Context, signal: AbortSignal, references: { dataType: string; value: string }[] = []) {
  const stream = createAssistantMessageEventStream();
  const message: AssistantMessage = {
    role: "assistant", content: [], api: "cli", provider: "toonflow", model: modelId,
    usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, totalTokens: 0, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } },
    stopReason: "stop", timestamp: Date.now(),
  };
  void (async () => {
    try {
      // 与媒体供应商的 terminal 能力同一边界：只在本机单用户模式启动命令行。
      if (!getRuntimePlatform().local || isEnabled()) fail("只有桌面端或本机开发模式才能使用 CLI 供应商，多租户模式不可用", 403);
      const prompt = cliPrompt(context, references);
      // 模型 ID 可写成“dsh 路由/模型”；省略路由时使用已登录的 DeepSeek 账号。
      const separator = modelId.indexOf("/");
      const patch = JSON.stringify([
        // dsh headless 默认停用凭据存储与账号登录，按其文档恢复后才能读取已保存的登录状态。
        { id: "credentials", disabled: false }, { id: "authorization", disabled: false }, { id: "deepseek-account", disabled: false },
        { id: "agent-default-model", config: separator > 0
          ? { provider: modelId.slice(0, separator), model: modelId.slice(separator + 1) }
          : { provider: "deepseek-account", model: modelId } },
      ]);
      const directory = join(dirname(conf.path), "cli");
      // 命令行在独立的空目录内以只读权限运行，不接触工作区文件。
      const workspace = join(directory, "workspace");
      await mkdir(workspace, { recursive: true });
      // 覆盖层是合法 YAML 的 JSON 数组，内容相同则文件名相同，可重复写入。
      const patchPath = join(directory, `${createHash("sha256").update(patch).digest("hex").slice(0, 16)}.yml`);
      await writeAtomic(patchPath, patch);
      const { exitCode, stdout, stderr } = await runTerminal(
        ["dsh", "headless", "--patch", patchPath, "--json", "--permission-mode", "read-only", "--approval-policy", "never", "-"],
        { stdin: prompt }, signal, workspace,
      );
      const events = stdout.split("\n").flatMap(line => {
        try { return line.trim() ? [JSON.parse(line) as CliEvent] : []; } catch { return []; }
      });
      const final = events.filter(event => event.type === "final").pop();
      if (exitCode !== 0 || final?.reason?.kind !== "completed") {
        throw new Error(final?.reason?.error?.message || events.filter(event => event.type === "error").pop()?.message
          || stderr.trim().split("\n").pop() || "CLI 运行失败");
      }
      for (const { usage } of events) {
        if (!usage) continue;
        message.usage.input += usage.inputTokens ?? 0;
        message.usage.output += usage.outputTokens ?? 0;
        message.usage.cacheRead += usage.cacheReadTokens ?? 0;
        message.usage.cacheWrite += usage.cacheWriteTokens ?? 0;
      }
      message.usage.totalTokens = message.usage.input + message.usage.output + message.usage.cacheRead + message.usage.cacheWrite;
      stream.push({ type: "start", partial: message });
      const thinking = events.flatMap(event => event.type === "thinking" && event.text ? [event.text] : []).join("\n");
      if (thinking) {
        message.content.push({ type: "thinking", thinking });
        stream.push({ type: "thinking_start", contentIndex: 0, partial: message });
        stream.push({ type: "thinking_delta", contentIndex: 0, delta: thinking, partial: message });
        stream.push({ type: "thinking_end", contentIndex: 0, content: thinking, partial: message });
      }
      const text = final.text ?? "";
      const contentIndex = message.content.length;
      message.content.push({ type: "text", text });
      stream.push({ type: "text_start", contentIndex, partial: message });
      stream.push({ type: "text_delta", contentIndex, delta: text, partial: message });
      stream.push({ type: "text_end", contentIndex, content: text, partial: message });
      stream.push({ type: "done", reason: "stop", message });
    } catch (cause) {
      message.stopReason = signal.aborted ? "aborted" : "error";
      message.errorMessage = cause instanceof Error ? cause.message : String(cause);
      stream.push({ type: "error", reason: message.stopReason, error: message });
    }
    stream.end();
  })();
  return stream;
}
