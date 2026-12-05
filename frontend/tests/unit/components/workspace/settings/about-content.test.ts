import { afterEach, expect, test, rs } from "@rstest/core";

const original = process.env.NEXT_PUBLIC_APP_VERSION;

afterEach(() => {
  rs.resetModules();
  if (original === undefined) {
    delete process.env.NEXT_PUBLIC_APP_VERSION;
  } else {
    process.env.NEXT_PUBLIC_APP_VERSION = original;
  }
});

test("aboutMarkdown heading interpolates the app version", async () => {
  process.env.NEXT_PUBLIC_APP_VERSION = "9.9.9-test";
  const { aboutMarkdown } =
    await import("@/components/workspace/settings/about-content");
  // The heading link text carries the version stamp.
  expect(aboutMarkdown).toContain("[About DeerFlow 9.9.9-test]");
  // Milestone copy in the acknowledgments refers to the 1.0/2.0 product
  // generations and must NOT be parameterized.
  expect(aboutMarkdown).toContain("DeerFlow 1.0 and 2.0");
});

test("aboutMarkdown heading reflects the package version when env is unset", async () => {
  delete process.env.NEXT_PUBLIC_APP_VERSION;
  const { APP_VERSION } = await import("@/version");
  const { aboutMarkdown } =
    await import("@/components/workspace/settings/about-content");
  // Positive: the heading carries the real resolved version. This catches an
  // empty or undefined APP_VERSION interpolation (`About DeerFlow ]` /
  // `About DeerFlow undefined]`), not just removal of the old literal.
  expect(aboutMarkdown).toContain(`[About DeerFlow ${APP_VERSION}]`);
});

test("aboutMarkdown opens with the Vexton attribution and keeps the MIT notice", async () => {
  const { aboutMarkdown } =
    await import("@/components/workspace/settings/about-content");
  expect(aboutMarkdown.split("\n")[0]).toBe(
    "Vexton is built on DeerFlow, an open-source agent harness (MIT License).",
  );
  expect(aboutMarkdown).toContain(
    "DeerFlow is proudly open source and distributed under the **MIT License**.",
  );
});
