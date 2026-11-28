"use client";

import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type MainTab = "shop" | "group" | "orders" | "profile";

interface MainTabContextValue {
  activeTab: MainTab;
  setActiveTab: (tab: MainTab) => void;
}

const MainTabContext = createContext<MainTabContextValue | null>(null);

export function routeToMainTab(pathname: string): MainTab | null {
  if (pathname === "/shop") return "shop";
  if (pathname === "/group") return "group";
  if (pathname === "/orders") return "orders";
  if (pathname === "/profile") return "profile";
  return null;
}

export function MainTabProvider({ children }: { children: ReactNode }) {
  const [activeTab, setActiveTab] = useState<MainTab>("shop");
  const value = useMemo(() => ({ activeTab, setActiveTab }), [activeTab]);

  return (
    <MainTabContext.Provider value={value}>{children}</MainTabContext.Provider>
  );
}

export function useMainTab(): MainTabContextValue | null {
  return useContext(MainTabContext);
}
