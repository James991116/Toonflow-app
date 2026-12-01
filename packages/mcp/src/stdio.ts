#!/usr/bin/env node
import { readFile, stat } from "@toonflow/file";
import { parseArgs } from "node:util";
import { Client, SdkHttpError, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { z } from "zod";
import { detectLocale, msg, translate } from "@toonflow/i18n";

const locale = detectLocale([Intl.DateTimeFormat().resolvedOptions().locale]);
function t(strings: TemplateStringsArray, ...values: unknown[]) { return translate(msg(strings, ...values), undefined, locale); }

type Schema = Record<string, unknown>;
const isSchema = (value: unknown): value is Schema => !!value && typeof value === "object" && !Array.isArray(value);
const matchesType = (type: string, value: unknown) => type === "null" ? value === null
  : type === "integer" ? Number.isInteger(value) : typeof value === type;

// ACT: DeepSeek Harness 只接受 type/oneOf/properties/required/additionalProperties/items/enum/const 与注解，
// 任一工具不合规就整批拒绝。--simple-schema 时把输入 schema 转成该子集：内联 $ref（递归处放宽），
// 去掉长度、格式、范围等约束，类型重叠的 anyOf 放宽为任意 JSON。被去掉的约束仍由 Toonflow 服务端 Zod 校验。
function simplifySchema(root: Schema) {
  const visit = (input: unknown, refs: string[]): Schema => {
    if (!isSchema(input)) return {};
    let node = input;
    if (typeof node.$ref === "string") {
      const ref = node.$ref;
      const target = ref.startsWith("#") && !refs.includes(ref)
        ? ref.slice(1).split("/").filter(Boolean).reduce<unknown>((value, key) => isSchema(value) ? value[key.replaceAll("~1", "/").replaceAll("~0", "~")] : undefined, root)
        : undefined;
      if (!isSchema(target)) return typeof node.description === "string" ? { description: node.description } : {};
      const { $ref: _ref, ...rest } = node;
      node = { ...target, ...rest };
      refs = [...refs, ref];
    }
    const result: Schema = {};
    for (const key of ["title", "description", "default"]) if (node[key] !== undefined) result[key] = node[key];
    const branches = Array.isArray(node.anyOf ?? node.oneOf) ? (node.anyOf ?? node.oneOf) as unknown[]
      : Array.isArray(node.type) ? node.type.map(type => ({ ...node, type })) : undefined;
    if (branches) {
      const variants = branches.map(item => visit(item, refs));
      const types = variants.map(item => item.type);
      // oneOf 要求恰好命中一项；只有分支类型互不重叠时才与原语义等价。
      const disjoint = types.every(type => typeof type === "string") && new Set(types).size === types.length && !(types.includes("integer") && types.includes("number"));
      if (disjoint) result.oneOf = variants;
      return result;
    }
    const values = Array.isArray(node.enum) ? node.enum : node.const !== undefined ? [node.const] : [];
    const type = typeof node.type === "string" ? node.type
      : ["string", "number", "boolean"].find(item => values.length > 0 && values.every(value => typeof value === item));
    if (!type) return result;
    result.type = type;
    if (type === "object") {
      if (isSchema(node.properties)) {
        const properties = Object.fromEntries(Object.entries(node.properties).map(([key, value]) => [key, visit(value, refs)]));
        result.properties = properties;
        if (Array.isArray(node.required)) result.required = node.required.filter(key => typeof key === "string" && Object.hasOwn(properties, key));
      }
      if (node.additionalProperties !== undefined) result.additionalProperties = node.additionalProperties !== false;
    } else if (type === "array") {
      if (isSchema(node.items)) result.items = visit(node.items, refs);
    } else {
      if (Array.isArray(node.enum) && node.enum.length > 0 && node.enum.every(value => matchesType(type, value))) result.enum = node.enum;
      if (node.const !== undefined && matchesType(type, node.const)) result.const = node.const;
    }
    return result;
  };
  return visit(root, []);
}

async function main() {
  const { values } = parseArgs({ options: {
    url: { type: "string" },
    "token-env": { type: "string", default: "TOONFLOW_MCP_TOKEN" },
    runtime: { type: "string" },
    "simple-schema": { type: "boolean" },
    help: { type: "boolean" },
  } });
  if (values.help) {
    process.stderr.write(t`toonflow-mcp --url <MCP URL> --token-env <环境变量名>\ntoonflow-mcp --runtime <运行信息文件>\n`);
    return;
  }
  if (Boolean(values.url) === Boolean(values.runtime)) throw new Error("请指定 --url 或 --runtime，二者只能选择一个");
  // 每次建立会话都重新读取运行信息：Toonflow 重启后进程号和凭证可能已经变化。
  async function connect() {
    let endpoint = values.url;
    let token = process.env[values["token-env"]];
    if (values.runtime) {
      const info = await stat(values.runtime);
      if (process.platform !== "win32" && ((info.mode & 0o077) !== 0 || info.uid !== process.getuid?.())) {
        throw new Error("运行信息文件必须属于当前用户，且仅允许当前用户访问（chmod 600）");
      }
      const runtime = z.object({ pid: z.number().int().positive(), url: z.url(), token: z.string().min(1) }).parse(JSON.parse(await readFile(values.runtime, "utf8")));
      process.kill(runtime.pid, 0);
      endpoint = runtime.url;
      token = runtime.token;
    }
    if (!token) throw new Error(t`未找到 MCP 访问凭证，请设置 ${values["token-env"]}`);
    const url = new URL(endpoint!);
    const local = ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
    if (!(["http:", "https:"].includes(url.protocol)) || (url.protocol === "http:" && !local)) {
      throw new Error("远程 MCP 必须使用 HTTPS；本机连接允许 HTTP");
    }
    if (values.runtime && !local) throw new Error("运行信息文件只允许指向本机 Toonflow");
    if (url.username || url.password) throw new Error("MCP URL 不允许包含账号或密码");
    const transport = new StreamableHTTPClientTransport(url, {
      requestInit: { headers: { Authorization: `Bearer ${token}`, "Accept-Language": locale } },
    });
    const client = new Client({ name: "toonflow-stdio", version: "0.0.0" });
    await client.connect(transport);
    if (!client.getServerCapabilities()?.tools) {
      await client.close();
      throw new Error("目标服务未提供 MCP 工具");
    }
    return { client, transport };
  }
  let connection = await connect();
  let reconnecting: Promise<unknown> | undefined;
  // Toonflow 重启后旧会话失效，服务端对未知会话返回 HTTP 404 且不执行请求；此时建立新会话后重试一次，不会重复执行操作。
  async function call<T>(run: (client: Client) => Promise<T>) {
    const current = connection;
    try {
      return await run(current.client);
    } catch (error) {
      if (!(error instanceof SdkHttpError && error.status === 404)) throw error;
      if (connection === current) {
        reconnecting ??= connect().then(next => {
          connection = next;
          void current.client.close().catch(() => undefined);
        }).finally(() => { reconnecting = undefined; });
      }
      await reconnecting;
      return run(connection.client);
    }
  }
  const bridge = serveStdio(() => {
    const resources = connection.client.getServerCapabilities()?.resources;
    const server = new McpServer({ name: "toonflow", version: "0.0.0" }, {
      capabilities: { tools: { listChanged: false }, ...(resources ? { resources: { subscribe: false, listChanged: false } } : {}) },
      instructions: connection.client.getInstructions(),
    });
    server.server.setRequestHandler("tools/list", async (request, context) => {
      const result = await call(client => client.listTools(request.params, { signal: context.mcpReq.signal, cacheMode: "refresh" }));
      if (!values["simple-schema"]) return result;
      return { ...result, tools: result.tools.map(tool => ({ ...tool, inputSchema: simplifySchema(tool.inputSchema) as typeof tool.inputSchema })) };
    });
    server.server.setRequestHandler("tools/call", (request, context) => call(client => client.callTool(request.params, { signal: context.mcpReq.signal, timeout: 30 * 60_000 })));
    if (resources) {
      server.server.setRequestHandler("resources/list", (request, context) => call(client => client.listResources(request.params, { signal: context.mcpReq.signal, cacheMode: "refresh" })));
      server.server.setRequestHandler("resources/read", (request, context) => call(client => client.readResource(request.params, { signal: context.mcpReq.signal, cacheMode: "refresh" })));
      server.server.setRequestHandler("resources/templates/list", (request, context) => call(client => client.listResourceTemplates(request.params, { signal: context.mcpReq.signal, cacheMode: "refresh" })));
    }
    return server;
  }, { onerror: error => console.error(error.message) });
  const close = async () => {
    await bridge.close();
    await connection.transport.terminateSession().catch(error => console.error(error instanceof Error ? error.message : String(error)));
    await connection.client.close();
  };
  process.stdin.once("end", () => void close());
  process.once("SIGINT", () => void close());
  process.once("SIGTERM", () => void close());
}

main().catch(error => {
  console.error(translate(error instanceof Error ? error.message : String(error), undefined, locale));
  process.exitCode = 1;
});
