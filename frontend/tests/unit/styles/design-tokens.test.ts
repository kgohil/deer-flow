import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, test } from "@rstest/core";

const css = readFileSync(
  resolve(__dirname, "../../../src/styles/globals.css"),
  "utf-8",
);

function tokenBlocks(selector: ":root" | ".dark") {
  const escaped = selector.replace(".", "\\.");
  const pattern = new RegExp(`(?:^|\\n)${escaped}\\s*\\{([^}]*)\\}`, "g");
  return [...css.matchAll(pattern)]
    .map((match) => match[1]!)
    .filter((body) => /--background\s*:/.test(body));
}

function parseTokens(body: string) {
  const tokens: Record<string, string> = {};
  for (const [, name, value] of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
    tokens[name!] = value!.trim();
  }
  return tokens;
}

function luminance(hex: string) {
  const match = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!match) throw new Error(`Expected a 6-digit hex color, got "${hex}"`);
  const [r, g, b] = [0, 2, 4].map((i) => {
    const channel = parseInt(match[1]!.slice(i, i + 2), 16) / 255;
    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

const light = parseTokens(tokenBlocks(":root")[0] ?? "");
const dark = parseTokens(tokenBlocks(".dark")[0] ?? "");

describe("Vexton design tokens in globals.css", () => {
  test("exactly one :root block and one .dark block define the color tokens", () => {
    expect(tokenBlocks(":root")).toHaveLength(1);
    expect(tokenBlocks(".dark")).toHaveLength(1);
  });

  test("brand values match Vexton", () => {
    // Vexton's default button is its ink solid, so that fills --primary.
    expect(light["--primary"]).toBe("#292b35");
    expect(dark["--primary"]).toBe("#f8fafc");
    // The Vexton blue lives in --brand for tints and accents.
    expect(light["--brand"]).toBe("#1d4ed8");
    expect(dark["--brand"]).toBe("#60a5fa");
    expect(light["--background"]).toBe("#fafafe");
    expect(dark["--background"]).toBe("#020617");
    expect(light["--radius"]).toBe("0.75rem");
  });

  // A browser can drop the hue of an oklch color-mix of two near-grey colors
  // and paint the fill pink, so the light fills are plain cool hex values.
  for (const fill of ["--secondary", "--muted"] as const) {
    test(`light ${fill} is a cool hex fill distinct from page and card`, () => {
      const value = light[fill] ?? "";
      expect(value).toMatch(/^#[0-9a-f]{6}$/i);
      const [red, , blue] = [1, 3, 5].map((i) =>
        parseInt(value.slice(i, i + 2), 16),
      );
      expect(blue!).toBeGreaterThan(red!);
      expect(value).not.toBe(light["--background"]);
      expect(value).not.toBe(light["--card"]);
      expect(
        contrast(light["--muted-foreground"]!, value),
      ).toBeGreaterThanOrEqual(4.5);
      expect(contrast(light["--foreground"]!, value)).toBeGreaterThanOrEqual(
        4.5,
      );
    });
  }

  for (const fill of ["--secondary", "--muted"] as const) {
    test(`dark ${fill} is a hex fill visible on page and card and readable`, () => {
      const value = dark[fill] ?? "";
      expect(value).toMatch(/^#[0-9a-f]{6}$/i);
      expect(contrast(value, dark["--background"]!)).toBeGreaterThanOrEqual(
        1.12,
      );
      expect(contrast(value, dark["--card"]!)).toBeGreaterThanOrEqual(1.12);
      expect(
        contrast(dark["--muted-foreground"]!, value),
      ).toBeGreaterThanOrEqual(4.5);
      expect(contrast(dark["--foreground"]!, value)).toBeGreaterThanOrEqual(
        4.5,
      );
    });
  }

  const pairs = [
    ["--foreground", "--background"],
    ["--card-foreground", "--card"],
    ["--popover-foreground", "--popover"],
    ["--muted-foreground", "--background"],
    ["--muted-foreground", "--card"],
    ["--muted-foreground", "--accent"],
    ["--primary-foreground", "--primary"],
    ["--accent-foreground", "--accent"],
  ] as const;

  for (const [mode, tokens] of [
    ["light", light],
    ["dark", dark],
  ] as const) {
    for (const [text, surface] of pairs) {
      test(`${mode}: ${text} on ${surface} meets WCAG AA (4.5:1)`, () => {
        expect(
          contrast(tokens[text] ?? "", tokens[surface] ?? ""),
        ).toBeGreaterThanOrEqual(4.5);
      });
    }
  }

  test("--font-sans leads with Figtree and keeps the system stack", () => {
    const theme = /@theme\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
    const fontSans = parseTokens(theme)["--font-sans"] ?? "";
    expect(fontSans.startsWith("var(--font-figtree),")).toBe(true);
    expect(fontSans).toContain("ui-sans-serif, system-ui, sans-serif");
  });

  test("the Figtree font file ships with the app", () => {
    expect(
      existsSync(
        resolve(__dirname, "../../../src/app/fonts/figtree-variable.ttf"),
      ),
    ).toBe(true);
  });
});
