import "server-only";

import type { DataSource } from "@sast-shop/api";
import {
  resolveFeedbackFormUrl,
  resolveShopDiscussionGroupUrl,
} from "@sast-shop/domain";
import { getServerAuthMode } from "./auth-mode";

const supportedMobileDataSources = new Set<DataSource>([
  "mock",
  "local",
  "remote",
]);
const dataSourceEnv = process.env.NEXT_PUBLIC_DATA_SOURCE;
const appOriginEnv = process.env.NEXT_PUBLIC_APP_ORIGIN;

function isMobileDataSource(value: string | undefined): value is DataSource {
  return (
    value !== undefined && supportedMobileDataSources.has(value as DataSource)
  );
}

export function resolveMobileDataSource(value: string | undefined): DataSource {
  if (value === undefined) return "local";
  if (isMobileDataSource(value)) return value;
  throw new Error(
    `NEXT_PUBLIC_DATA_SOURCE 必须是 mock、local 或 remote，当前值为 ${JSON.stringify(value)}`,
  );
}

const authMode = getServerAuthMode();
const appOrigin = (appOriginEnv ?? "https://m.sast-shop.example.com").replace(
  /\/$/,
  "",
);

export const mobileAppConfig = {
  appName: "SAST 商城",
  dataSource: resolveMobileDataSource(dataSourceEnv),
  appOrigin,
  connectBaseUrl: `${appOrigin}/api/connect`,
  feedbackFormUrl: resolveFeedbackFormUrl(
    process.env.NEXT_PUBLIC_FEEDBACK_FORM_URL,
  ),
  shopDiscussionGroupUrl: resolveShopDiscussionGroupUrl(
    process.env.NEXT_PUBLIC_SHOP_DISCUSSION_GROUP_URL,
  ),
  authMode,
};
