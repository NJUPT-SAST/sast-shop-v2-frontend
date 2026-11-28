export function resolveFeedbackFormUrl(
  value: string | undefined,
): string | null {
  return resolveFeishuExternalUrl(value);
}

export function resolveShopDiscussionGroupUrl(
  value: string | undefined,
): string | null {
  return resolveFeishuExternalUrl(value);
}

export function isFeishuAppLinkUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      url.hostname === "applink.feishu.cn" ||
      url.hostname === "applink.larksuite.com"
    );
  } catch {
    return false;
  }
}

function resolveFeishuExternalUrl(value: string | undefined): string | null {
  const candidate = value?.trim();
  if (!candidate) return null;

  try {
    const url = new URL(candidate);
    if (url.protocol !== "https:" || url.username || url.password) return null;
    if (!isFeishuHost(url.hostname)) return null;
    return url.toString();
  } catch {
    return null;
  }
}

function isFeishuHost(hostname: string) {
  return ["feishu.cn", "larksuite.com"].some(
    (root) => hostname === root || hostname.endsWith(`.${root}`),
  );
}
