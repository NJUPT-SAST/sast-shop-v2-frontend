import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import Script from "next/script";
import { Toaster } from "@workspace/ui/components/sonner";
import { desktopAppConfig } from "@/lib/app-config";
import { getServerAuthMode } from "@/lib/auth-mode";
import "./globals.css";

export const metadata: Metadata = {
  title: desktopAppConfig.appName,
  description: "SAST 商城桌面端运营工作台",
};

export const viewport: Viewport = {
  colorScheme: "light dark",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  const authRequired = getServerAuthMode() === "required";
  return (
    <html lang="zh-CN" className="h-full antialiased">
      <body className="min-h-full">
        {authRequired ? (
          <Script
            src="https://lf-scm-cn.feishucdn.com/lark/op/h5-js-sdk-1.5.34.js"
            strategy="beforeInteractive"
          />
        ) : null}
        {children}
        <Toaster />
      </body>
    </html>
  );
}
