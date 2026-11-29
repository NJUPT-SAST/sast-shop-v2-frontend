import Link from "next/link";
import { Button } from "@workspace/ui/components/button";
import { Empty } from "@workspace/ui/components/empty";

export default function AdminSectionNotFound() {
  return (
    <Empty
      title="未找到该管理模块"
      description="模块地址可能已调整，或链接路径不正确"
      action={
        <Button asChild>
          <Link href="/admin">返回运营概览</Link>
        </Button>
      }
    />
  );
}
