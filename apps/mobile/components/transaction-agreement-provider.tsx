"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { TransactionAgreementProvider as AgreementProvider } from "@workspace/ui/components/transaction-agreement";
import { useMainTab } from "./main-tab-context";

export { useTransactionAgreement } from "@workspace/ui/components/transaction-agreement";

export function TransactionAgreementProvider({
  children,
  requireUserIdentity = false,
}: {
  children: ReactNode;
  requireUserIdentity?: boolean;
}) {
  const pathname = usePathname();
  const mainTab = useMainTab();
  const resetKey =
    pathname === "/" && mainTab ? `/${mainTab.activeTab}` : pathname;
  return (
    <AgreementProvider
      resetKey={resetKey}
      requireUserIdentity={requireUserIdentity}
    >
      {children}
    </AgreementProvider>
  );
}
