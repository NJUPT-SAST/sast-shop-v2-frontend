import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "..");
const dockerfile = readFileSync(resolve(root, "Dockerfile"), "utf8");
const entrypoint = readFileSync(resolve(root, "docker/entrypoint.sh"), "utf8");
const publishWorkflow = readFileSync(
  resolve(root, ".github/workflows/publish.yml"),
  "utf8",
);

describe("optional Feishu public URL deployment configuration", () => {
  it("does not require optional public URLs while building or starting images", () => {
    for (const key of [
      "NEXT_PUBLIC_FEEDBACK_FORM_URL",
      "NEXT_PUBLIC_SHOP_DISCUSSION_GROUP_URL",
    ]) {
      expect(dockerfile).not.toContain(`test -n "$${key}"`);
      expect(dockerfile).toContain(`ARG ${key}`);
      expect(dockerfile).toContain(`ENV ${key}=$${key}`);
      expect(entrypoint).not.toContain(`${key} is required`);
    }
  });

  it("only validates optional Feishu URLs when configured", () => {
    expect(entrypoint).toContain("if (feedbackFormUrl)");
    expect(entrypoint).toContain("if (shopDiscussionGroupUrl)");
    expect(entrypoint).toContain(
      'const allowedHosts = ["feishu.cn", "larksuite.com"]',
    );
  });

  it("publishes images when optional repository variables are empty", () => {
    expect(publishWorkflow).not.toContain(
      "vars.NEXT_PUBLIC_FEEDBACK_FORM_URL != ''",
    );
    expect(publishWorkflow).not.toContain(
      "vars.NEXT_PUBLIC_SHOP_DISCUSSION_GROUP_URL != ''",
    );
    expect(publishWorkflow).not.toContain('test -n "$FEEDBACK_FORM_URL"');
    expect(publishWorkflow).not.toContain(
      'test -n "$SHOP_DISCUSSION_GROUP_URL"',
    );
    expect(publishWorkflow).toContain("process.env.FEEDBACK_FORM_URL");
    expect(publishWorkflow).toContain("process.env.SHOP_DISCUSSION_GROUP_URL");
    expect(publishWorkflow).toContain(
      "NEXT_PUBLIC_SHOP_DISCUSSION_GROUP_URL=${{ vars.NEXT_PUBLIC_SHOP_DISCUSSION_GROUP_URL }}",
    );
  });
});
