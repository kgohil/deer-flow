import { afterEach, expect, test } from "@rstest/core";
import { cleanup, render, screen } from "@testing-library/react";

import { BrandLogo } from "@/components/brand-logo";

afterEach(() => {
  cleanup();
});

function logoImages(container: HTMLElement) {
  return [...container.querySelectorAll("img")];
}

test("shows the Vexton symbol and name, with the name read once", () => {
  const { container } = render(<BrandLogo size={32} />);

  expect(screen.getByText("Vexton")).toBeTruthy();
  // The visible label names the logo, so the images stay silent.
  expect(screen.queryAllByRole("img", { name: "Vexton" })).toHaveLength(0);
  const images = logoImages(container);
  expect(images.map((image) => image.getAttribute("src"))).toEqual([
    "/images/vexton-logo-light.svg",
    "/images/vexton-logo-dark.svg",
  ]);
  for (const image of images) {
    expect(image.getAttribute("alt")).toBe("");
    expect(image.getAttribute("width")).toBe("32");
    expect(image.getAttribute("height")).toBe("32");
  }
});

test("names the symbol itself when the label is hidden", () => {
  const { container } = render(<BrandLogo withLabel={false} />);

  expect(screen.queryByText("Vexton")).toBeNull();
  for (const image of logoImages(container)) {
    expect(image.getAttribute("alt")).toBe("Vexton");
  }
});

test("a caller's className never changes which file each theme shows", () => {
  const { container } = render(<BrandLogo className="inline-block" />);

  const [light, dark] = logoImages(container);
  // The dark-ink file shows by default and the white file only in dark mode.
  expect(light!.className.split(" ").sort()).toEqual(["block", "dark:hidden"]);
  expect(dark!.className.split(" ").sort()).toEqual(["dark:block", "hidden"]);
});
