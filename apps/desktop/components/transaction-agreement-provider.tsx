"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import {
  TransactionAgreementProvider as SharedTransactionAgreementProvider,
  useTransactionAgreement,
} from "@workspace/ui/components/transaction-agreement";
import { useMainTab } from "./main-tab-context";

export { useTransactionAgreement };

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
    <SharedTransactionAgreementProvider
      resetKey={resetKey}
      presentation="dialog"
      requireUserIdentity={requireUserIdentity}
    >
      {children}
    </SharedTransactionAgreementProvider>
  );
}
