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

  test("dark --secondary is a hex fill visible on page and card and readable", () => {
    const value = dark["--secondary"] ?? "";
    expect(value).toMatch(/^#[0-9a-f]{6}$/i);
    expect(contrast(value, dark["--background"]!)).toBeGreaterThanOrEqual(1.12);
    expect(contrast(value, dark["--card"]!)).toBeGreaterThanOrEqual(1.12);
    expect(contrast(dark["--foreground"]!, value)).toBeGreaterThanOrEqual(4.5);
  });

  // Vexton's dark --muted is a recessed well: darker than the card it sits
  // on, close to the page. It must stay visible against the card surface.
  test("dark --muted is recessed below the card and readable", () => {
    const value = dark["--muted"] ?? "";
    expect(value).toMatch(/^#[0-9a-f]{6}$/i);
    expect(luminance(value)).toBeLessThan(luminance(dark["--card"]!));
    expect(contrast(value, dark["--card"]!)).toBeGreaterThanOrEqual(1.12);
    expect(contrast(dark["--muted-foreground"]!, value)).toBeGreaterThanOrEqual(
      4.5,
    );
    expect(contrast(dark["--foreground"]!, value)).toBeGreaterThanOrEqual(4.5);
  });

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

  // Values from the Vexton design system (vexton-ai tooling/tailwind/theme.css).
  const prodLight = {
    "--muted": "#f8fafc",
    "--destructive-foreground": "#ffffff",
    "--success": "#047857",
    "--success-foreground": "#ffffff",
    "--warning": "#a35209",
    "--warning-foreground": "#ffffff",
    "--info": "#0e7490",
    "--info-foreground": "#ffffff",
    "--purple": "#7c3aed",
    "--purple-foreground": "#ffffff",
    "--highlight": "#e5a158",
    "--highlight-foreground": "#ffffff",
    "--switch-track": "#7c8899",
    "--switch-track-checked": "#1d4ed8",
    "--switch-thumb": "#ffffff",
    "--elevation-inset": "inset 0 1px 2px 0 rgba(16, 16, 16, 0.06)",
    "--layer-sticky": "10",
    "--layer-nav": "20",
    "--layer-overlay": "40",
    "--layer-modal": "50",
    "--layer-popover": "60",
    "--layer-tooltip": "70",
    "--layer-toast": "80",
  };
  const prodDark = {
    "--muted": "#020817",
    "--destructive-foreground": "#020617",
    "--success": "#34d399",
    "--success-foreground": "#020617",
    "--warning": "#fbbf24",
    "--warning-foreground": "#020617",
    "--info": "#22d3ee",
    "--info-foreground": "#020617",
    "--purple": "#a78bfa",
    "--purple-foreground": "#020617",
    "--highlight": "#e5a158",
    "--highlight-foreground": "#ffffff",
    "--switch-track": "#64748b",
    "--switch-track-checked": "#2563eb",
    "--switch-thumb": "#f8fafc",
    "--elevation-inset": "inset 0 1px 2px 0 rgba(0, 0, 0, 0.4)",
  };

  for (const [mode, tokens, expected] of [
    ["light", light, prodLight],
    ["dark", dark, prodDark],
  ] as const) {
    test(`${mode} tokens match the Vexton design system`, () => {
      const actual = Object.fromEntries(
        Object.keys(expected).map((name) => [name, tokens[name]]),
      );
      expect(actual).toEqual(expected);
    });

    test(`${mode} floating and toolbar elevations are defined`, () => {
      expect(tokens["--elevation-floating"]).toContain("0px 9px 25px");
      expect(tokens["--elevation-toolbar"]).toContain("0px 16px 24px 0px");
    });
  }

  test("light selected elevation rings in the Vexton blue", () => {
    expect(light["--elevation-selected"]).toBe("0 0 0 1px var(--brand)");
  });

  test("the sidebar sits on the page background in both modes", () => {
    expect(light["--sidebar"]).toBe("var(--background)");
    expect(dark["--sidebar"]).toBe("var(--background)");
  });

  test("active nav rows are a card chip with a hairline", () => {
    const rule =
      /\[data-sidebar="menu-button"\]\[data-active="true"\]\s*\{([^}]*)\}/.exec(
        css,
      )?.[1] ?? "";
    expect(rule).toContain("background-color: var(--card)");
    expect(rule).toContain("inset 0 0 0 1px var(--border)");
    expect(rule).toContain("font-weight: 600");
  });

  test("dark mode keeps the regular text weight", () => {
    expect(/\.dark\s*\{[^}]*font-weight/.test(css)).toBe(false);
  });

  const inlineTheme = parseTokens(
    /@theme inline\s*\{([\s\S]*?)\n\}/.exec(css)?.[1] ?? "",
  );

  test("radius scale is proportional to --radius, as in Vexton", () => {
    expect(inlineTheme).toMatchObject({
      "--radius-sm": "calc(var(--radius) * 0.6)",
      "--radius-md": "calc(var(--radius) * 0.8)",
      "--radius-lg": "var(--radius)",
      "--radius-xl": "calc(var(--radius) * 1.4)",
      "--radius-2xl": "calc(var(--radius) * 1.8)",
      "--radius-3xl": "calc(var(--radius) * 2.2)",
      "--radius-4xl": "calc(var(--radius) * 2.6)",
    });
  });

  test("Tailwind exposes the Vexton status, elevation, motion and type tokens", () => {
    for (const name of [
      "destructive-foreground",
      "success",
      "success-foreground",
      "warning",
      "warning-foreground",
      "info",
      "info-foreground",
      "purple",
      "purple-foreground",
      "highlight",
      "highlight-foreground",
      "switch-track",
      "switch-track-checked",
      "switch-thumb",
    ]) {
      expect(inlineTheme[`--color-${name}`]).toBe(`var(--${name})`);
    }
    expect(inlineTheme).toMatchObject({
      "--shadow-inset-surface": "var(--elevation-inset)",
      "--shadow-selected": "var(--elevation-selected)",
      "--shadow-floating": "var(--elevation-floating)",
      "--shadow-toolbar": "var(--elevation-toolbar)",
      "--duration-instant": "100ms",
      "--duration-fast": "200ms",
      "--duration-normal": "300ms",
      "--duration-moderate": "500ms",
      "--duration-slow": "800ms",
      "--duration-dramatic": "1200ms",
      "--ease-default": "cubic-bezier(0.16, 1, 0.3, 1)",
      "--ease-gentle": "cubic-bezier(0.25, 0.1, 0.25, 1)",
      "--text-2xs": "0.625rem",
      "--text-2xs--line-height": "0.875rem",
    });
  });

  test("the Vexton type utilities exist", () => {
    for (const name of ["display", "body", "micro", "eyebrow"]) {
      expect(css).toContain(`@utility type-${name} {`);
    }
  });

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
