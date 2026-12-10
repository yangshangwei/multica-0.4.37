// @vitest-environment node
import { describe, expect, it } from "vitest";
import { buildSearchIndex, extractPageSearchSections } from "./search-index.mjs";

describe("extractPageSearchSections", () => {
  it("splits intro and H2/H3 sections with github-slugger anchors", () => {
    const body = [
      "页面导语介绍。",
      "",
      "## 概览",
      "",
      "这是概览正文，包含 [运行时](/daemon-runtimes) 与 **加粗** 和 `JWT_SECRET`。",
      "",
      "### 详细配置",
      "",
      "子小节说明。",
      "",
      "## 概览",
      "",
      "第二个同名小节。",
    ].join("\n");

    expect(extractPageSearchSections(body)).toEqual([
      {
        section: null,
        anchor: null,
        depth: 1,
        content: "页面导语介绍。",
      },
      {
        section: "概览",
        anchor: "概览",
        depth: 2,
        content: "这是概览正文，包含 运行时 与 加粗 和 JWT_SECRET。",
      },
      {
        section: "详细配置",
        anchor: "详细配置",
        depth: 3,
        content: "子小节说明。",
      },
      {
        section: "概览",
        anchor: "概览-1",
        depth: 2,
        content: "第二个同名小节。",
      },
    ]);
  });

  it("ignores headings inside fenced code blocks and skips mermaid source", () => {
    const body = [
      "## 示例",
      "",
      "```bash",
      "# 这是注释不是标题",
      "## 也不是标题",
      "multica config set poll_interval 10s",
      "```",
      "",
      "```mermaid",
      "flowchart TD",
      "  A --> B",
      "```",
      "",
      "后续说明。",
    ].join("\n");

    const sections = extractPageSearchSections(body);
    expect(sections).toHaveLength(2);
    expect(sections[1]).toEqual({
      section: "示例",
      anchor: "示例",
      depth: 2,
      content: "# 这是注释不是标题 ## 也不是标题 multica config set poll_interval 10s 后续说明。",
    });
  });

  it("strips directives, table separators, and image URLs while preserving readable text", () => {
    const body = [
      ":::warning",
      "注意设置 `MULTICA_AGENT_TEMP_BASE`。",
      ":::",
      "",
      "::video-embed{provider=\"bilibili\" id=\"BV1\" title=\"快速演示\"}",
      "::community-links{discordDescription=\"加入 Discord\"}",
      "",
      "![工作区截图](/images/docs/workspace.webp)",
      "",
      "| 变量 | 默认值 | 说明 |",
      "| --- | :---: | --- |",
      "| `PORT` | `8080` | 监听端口 |",
    ].join("\n");

    expect(extractPageSearchSections(body)).toEqual([
      {
        section: null,
        anchor: null,
        depth: 1,
        content: "注意设置 MULTICA_AGENT_TEMP_BASE。 快速演示 工作区截图 变量 默认值 说明 PORT 8080 监听端口",
      },
    ]);
  });
});

describe("buildSearchIndex", () => {
  it("builds entries in manifest navigation order with group and description", () => {
    const nav = {
      title: "Multica 文档",
      groups: [
        { label: null, items: [{ slug: "index", title: "欢迎", description: "快速起点" }] },
        { label: "运维", items: [{ slug: "env", title: "环境变量" }] },
      ],
    };
    const pages = new Map([
      ["index", { title: "欢迎", description: "快速起点", body: "介绍正文。\n\n## 开始\n\n步骤。" }],
      ["env", { title: "环境变量", body: "## 数据库\n\nDATABASE_URL 说明。" }],
    ]);

    expect(buildSearchIndex(nav, pages)).toEqual({
      entries: [
        {
          slug: "index",
          group: null,
          title: "欢迎",
          description: "快速起点",
          section: null,
          anchor: null,
          depth: 1,
          content: "介绍正文。",
        },
        {
          slug: "index",
          group: null,
          title: "欢迎",
          section: "开始",
          anchor: "开始",
          depth: 2,
          content: "步骤。",
        },
        {
          slug: "env",
          group: "运维",
          title: "环境变量",
          section: null,
          anchor: null,
          depth: 1,
          content: "",
        },
        {
          slug: "env",
          group: "运维",
          title: "环境变量",
          section: "数据库",
          anchor: "数据库",
          depth: 2,
          content: "DATABASE_URL 说明。",
        },
      ],
    });
  });
});
