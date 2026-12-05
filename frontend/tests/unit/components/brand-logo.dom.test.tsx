import { afterEach, expect, test } from "@rstest/core";
import { cleanup, render, screen } from "@testing-library/react";

import { BrandLogo } from "@/components/brand-logo";

afterEach(() => {
  cleanup();
});

test("shows the Vexton logo for light and dark themes", () => {
  render(<BrandLogo size={32} />);

  const logos = screen.getAllByRole("img", { name: "Vexton" });
  expect(logos.map((logo) => logo.getAttribute("src"))).toEqual([
    "/images/vexton-logo-light.svg",
    "/images/vexton-logo-dark.svg",
  ]);
  // The dark-ink file shows by default and the white file only in dark mode.
  expect(logos[0]!.className).toContain("dark:hidden");
  expect(logos[1]!.className).toContain("hidden");
  expect(logos[1]!.className).toContain("dark:block");
  for (const logo of logos) {
    expect(logo.getAttribute("width")).toBe("32");
    expect(logo.getAttribute("height")).toBe("32");
  }
});
