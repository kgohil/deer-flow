import { describe, expect, it } from "@rstest/core";

import { enUS, zhCN } from "@/core/i18n/locales";
import { loadTranslations } from "@/core/i18n/translations";

describe("core copy loading", () => {
  it("loads only the requested overseas and domestic copy", async () => {
    const [english, chinese] = await Promise.all([
      loadTranslations("en-US"),
      loadTranslations("zh-CN"),
    ]);
    expect(english.inputBox.disclaimer).toBe(
      "Vexton is AI and can make mistakes",
    );
    expect(chinese.inputBox.disclaimer).toBe(
      "内容由AI生成，重要信息请务必核查",
    );
    expect(english.channels.descriptions.buzz).toBe(
      "Buzz channels and direct messages through your Vexton agent.",
    );
    expect(chinese.channels.descriptions.buzz).toBe(
      "通过 Vexton 智能体接收 Buzz 频道消息和私聊。",
    );
    expect(chinese.knowledge.scope.title).toBe("知识库范围");
  });
});

describe("product name in copy", () => {
  // These strings name or link to the DeerFlow open-source project itself
  // (its website, its GitHub repository and the About attribution page).
  const deerFlowAttribution = new Set([
    "workspace.officialWebsite",
    "workspace.githubTooltip",
    "workspace.visitGithub",
    "workspace.about",
  ]);

  function pathsContaining(
    text: string,
    value: unknown,
    path: string[] = [],
  ): string[] {
    if (typeof value === "string" || typeof value === "function") {
      // A function's source holds its template literal copy.
      return String(value).includes(text) ? [path.join(".")] : [];
    }
    if (value && typeof value === "object") {
      return Object.entries(value).flatMap(([key, child]) =>
        pathsContaining(text, child, [...path, key]),
      );
    }
    return [];
  }

  it.each([
    ["en-US", enUS],
    ["zh-CN", zhCN],
  ])("%s calls the product Vexton outside DeerFlow attribution", (_, copy) => {
    const named = pathsContaining("DeerFlow", copy).filter(
      (path) => !deerFlowAttribution.has(path),
    );
    expect(named).toEqual([]);
  });

  it.each([
    ["en-US", enUS],
    ["zh-CN", zhCN],
  ])("%s drops the deer emoji", (_, copy) => {
    expect(pathsContaining("🦌", copy)).toEqual([]);
  });
});
