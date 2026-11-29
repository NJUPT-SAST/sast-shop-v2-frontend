"use client";

import Link from "next/link";
import { Button } from "@workspace/ui/components/button";
import { LoadFailure } from "@workspace/ui/components/load-failure";

export default function AdminErrorPage({ reset }: { reset: () => void }) {
  return (
    <LoadFailure
      variant="page"
      title="管理页面加载失败"
      description="网络异常或后台状态已更新，请重新加载"
      onRetry={reset}
      secondaryAction={
        <Button variant="outline" asChild>
          <Link href="/admin">返回运营概览</Link>
        </Button>
      }
    />
  );
}
