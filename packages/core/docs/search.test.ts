// @vitest-environment node
import { describe, expect, it } from "vitest";
import { manifestToSearchEntries, searchDocsIndex, tokenizeDocsQuery } from "./search";
import type { DocsSearchEntry } from "./types";

const SAMPLE_ENTRIES: DocsSearchEntry[] = [
  {
    slug: "environment-variables",
    group: "部署与运维",
    title: "环境变量",
    description: "自托管 Multica 常用的服务端、存储、集成和运行时配置。",
    section: null,
    anchor: null,
    depth: 1,
    content: "Multica 在进程启动时读取环境变量。",
  },
  {
    slug: "environment-variables",
    group: "部署与运维",
    title: "环境变量",
    section: "API 与数据库",
    anchor: "api-与数据库",
    depth: 2,
    content: "DATABASE_URL PostgreSQL 连接地址 JWT_SECRET 必填 MULTICA_AGENT_TEMP_BASE 临时目录",
  },
  {
    slug: "daemon-runtimes",
    group: "运行时",
    title: "守护进程与运行时",
    description: "管理本地和远程执行环境。",
    section: "自定义运行时配置",
    anchor: "自定义运行时配置",
    depth: 2,
    content: "守护进程支持 poll_interval 轮询间隔以及 Docker 容器隔离。",
  },
  {
    slug: "offline-upgrade",
    group: "部署与运维",
    title: "离线升级",
    section: "升级步骤",
    anchor: "升级步骤",
    depth: 2,
    content: "在内网环境通过 scripts/offline-upgrade.sh 完成版本升级。",
  },
];

describe("tokenizeDocsQuery", () => {
  it("splits whitespace and mixed CJK/ASCII boundaries without breaking CJK phrases", () => {
    expect(tokenizeDocsQuery("docker配置")).toEqual(["docker", "配置"]);
    expect(tokenizeDocsQuery("守护进程 超时")).toEqual(["守护进程", "超时"]);
    expect(tokenizeDocsQuery("MULTICA_AGENT_TEMP_BASE")).toEqual(["multica_agent_temp_base"]);
  });
});

describe("searchDocsIndex", () => {
  it("ranks title and section matches above body matches and extracts snippets", () => {
    const results = searchDocsIndex(SAMPLE_ENTRIES, "环境变量");
    expect(results.map((r) => [r.entry.slug, r.entry.anchor])).toEqual([
      ["environment-variables", null],
      ["environment-variables", "api-与数据库"],
    ]);
    expect(results[0]?.snippet).toContain("Multica 在进程启动时读取环境变量");
  });

  it("matches exact env vars and builds a centered context snippet", () => {
    const results = searchDocsIndex(SAMPLE_ENTRIES, "MULTICA_AGENT_TEMP_BASE");
    expect(results).toHaveLength(1);
    expect(results[0]?.entry.slug).toBe("environment-variables");
    expect(results[0]?.entry.anchor).toBe("api-与数据库");
    expect(results[0]?.snippet).toContain("MULTICA_AGENT_TEMP_BASE");
  });

  it("matches mixed CJK + ASCII queries across section title and content", () => {
    const results = searchDocsIndex(SAMPLE_ENTRIES, "docker配置");
    expect(results).toHaveLength(1);
    expect(results[0]?.entry.slug).toBe("daemon-runtimes");
    expect(results[0]?.highlightQuery).toBe("docker 配置");
  });

  it("supports optional pinyin matcher on title and section", () => {
    const results = searchDocsIndex(SAMPLE_ENTRIES, "lixianshengji", {
      matchesPinyin: (text, q) => text.includes("离线升级") && q === "lixianshengji",
    });
    expect(results).toHaveLength(1);
    expect(results[0]?.entry.slug).toBe("offline-upgrade");
  });

  it("respects result limit", () => {
    const results = searchDocsIndex(SAMPLE_ENTRIES, "配置", { limit: 2 });
    expect(results).toHaveLength(2);
  });
});

describe("manifestToSearchEntries", () => {
  it("synthesizes page-level fallback entries from a manifest", () => {
    const entries = manifestToSearchEntries({
      title: "文档",
      groups: [
        { label: "开始使用", items: [{ slug: "index", title: "欢迎", description: "起点" }] },
      ],
      assets: [],
      serverVersion: "1.0.0",
    });
    expect(entries).toEqual([
      {
        slug: "index",
        group: "开始使用",
        title: "欢迎",
        description: "起点",
        section: null,
        anchor: null,
        depth: 1,
        content: "",
      },
    ]);
  });
});
