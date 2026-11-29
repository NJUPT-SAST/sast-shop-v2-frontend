"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  Suspense,
  type ReactNode,
} from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  AuthRequiredError,
  isLarkClientEnvironment,
  requestLarkAuthorizationCode,
  subscribeLarkEnvironment,
  type DataSource,
  validateSessionUser,
  waitForLarkReady,
} from "@sast-shop/api";
import { Button } from "@workspace/ui/components/button";
import { Spinner } from "@workspace/ui/components/spinner";
import { BrandIllustration } from "@/components/brand-illustration";
import { getFeishuLoginRedirect } from "../../../config/feishu-redirect-uri";
import {
  getFeishuAppLink,
  openFeishuAppOnce,
} from "../../../config/feishu-app-link";

type AuthState =
  "checking" | "authenticating" | "authenticated" | "unsupported" | "error";
const sdkNotReadyMessage = "飞书登录组件尚未就绪，请稍后重试";
const staleRequestWindowMs = 15_000;
const sessionProbeIntervalMs = 30_000;
const sessionProbeEventName = "sast-shop:probe-session";

export function AuthBootstrap({
  enabled,
  appId,
  redirectUri,
  dataSource,
  connectBaseUrl,
  children,
}: {
  enabled: boolean;
  appId: string;
  redirectUri?: string;
  dataSource: DataSource;
  connectBaseUrl: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [state, setState] = useState<AuthState>(
    enabled ? "checking" : "authenticated",
  );
  const [error, setError] = useState("");
  const [retryAfter, setRetryAfter] = useState(0);
  const startedRef = useRef(false);
  const authenticatingRef = useRef(false);
  const recoveringRef = useRef(false);
  const recoveredAtRef = useRef(0);
  const retryAfterRef = useRef(0);
  const sessionUserIdRef = useRef<string | null>(null);
  const sessionCheckRef = useRef<Promise<boolean> | null>(null);
  const sessionGenerationRef = useRef(0);
  const verifiedPathRef = useRef<string | null>(null);
  const isInLark = useSyncExternalStore(
    subscribeLarkEnvironment,
    () => !enabled || isLarkClientEnvironment(window.h5sdk),
    () => true,
  );
  const unsupported = enabled && (state === "unsupported" || !isInLark);
  const feishuAppLink =
    enabled && !isInLark ? getFeishuAppLink(appId, window.location.href) : null;

  useEffect(() => {
    if (!enabled || isInLark || isLarkClientEnvironment(window.h5sdk)) return;
    openFeishuAppOnce(appId, window);
  }, [appId, enabled, isInLark, pathname]);

  const verifyCurrentSession = useCallback(() => {
    if (sessionCheckRef.current) return sessionCheckRef.current;
    const generation = sessionGenerationRef.current;
    const check = (async () => {
      const status = await fetch("/api/auth/session", { cache: "no-store" });
      const current = (await status.json()) as {
        authenticated?: boolean;
        user?: { id?: string } | null;
      };
      if (generation !== sessionGenerationRef.current) return true;
      if (!status.ok || !current.authenticated || !current.user?.id)
        return false;
      await validateSessionUser(current.user.id, {
        dataSource,
        connectBaseUrl,
      });
      if (generation !== sessionGenerationRef.current) return true;
      if (sessionUserIdRef.current !== current.user.id) {
        sessionUserIdRef.current = current.user.id;
        window.dispatchEvent(new Event("sast-shop:session-changed"));
      }
      return true;
    })()
      .catch((reason: unknown) => {
        if (generation !== sessionGenerationRef.current) return true;
        throw reason;
      })
      .finally(() => {
        if (sessionCheckRef.current === check) sessionCheckRef.current = null;
      });
    sessionCheckRef.current = check;
    return check;
  }, [connectBaseUrl, dataSource]);

  const authenticate = useCallback(
    async (clearSession = false) => {
      if (authenticatingRef.current) return false;
      if (retryAfterRef.current > 0) return false;
      authenticatingRef.current = true;
      setError("");
      setState("checking");
      try {
        if (!isLarkClientEnvironment(window.h5sdk)) {
          setState("unsupported");
          return false;
        }
        if (clearSession) {
          sessionGenerationRef.current += 1;
          sessionCheckRef.current = null;
          sessionUserIdRef.current = null;
          window.dispatchEvent(new Event("sast-shop:session-changing"));
          const cleared = await fetch("/api/auth/session", {
            method: "DELETE",
          });
          if (!cleared.ok) throw new Error("旧登录会话清理失败，请重新登录");
        }
        if (!clearSession) {
          try {
            if (await verifyCurrentSession()) {
              window.dispatchEvent(new Event("sast-shop:session-resumed"));
              setState("authenticated");
              return true;
            }
          } catch (reason) {
            if (!(reason instanceof AuthRequiredError)) throw reason;
          }
        }

        if (redirectUri) {
          const loginEntry = getFeishuLoginRedirect(
            window.location.href,
            redirectUri,
          );
          if (loginEntry) {
            window.location.replace(loginEntry);
            return false;
          }
        }

        if (!appId)
          throw new Error("缺少飞书应用 ID，请联系管理员完成部署配置");
        if (!window.h5sdk?.ready || !window.tt) {
          throw new Error(sdkNotReadyMessage);
        }

        const sdk = window.h5sdk;
        const client = window.tt;
        setState("authenticating");
        await waitForLarkReady(sdk);
        const code = await requestLarkAuthorizationCode(client, appId);
        const response = await fetch("/api/auth/session", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ code }),
        });
        if (response.status === 429) {
          const seconds = parseRetryAfter(response.headers.get("retry-after"));
          retryAfterRef.current = seconds;
          setRetryAfter(seconds);
          throw new Error(`登录请求过于频繁，请 ${seconds} 秒后重试`);
        }
        if (!response.ok) throw new Error("登录会话建立失败，请重新授权");
        try {
          const payload = (await response.json()) as {
            user?: { id?: string } | null;
          };
          if (payload?.user?.id) {
            sessionUserIdRef.current = payload.user.id;
          }
        } catch {
          // Response body is optional; session probe will populate user ID.
        }
        window.dispatchEvent(new Event("sast-shop:session-changed"));
        setState("authenticated");
        router.refresh();
        return true;
      } catch (reason) {
        setError(
          reason instanceof Error ? reason.message : "登录失败，请稍后重试",
        );
        setState("error");
        return false;
      } finally {
        authenticatingRef.current = false;
      }
    },
    [appId, redirectUri, router, verifyCurrentSession],
  );

  useEffect(() => {
    if (retryAfter <= 0) return;
    const timeout = window.setTimeout(() => {
      const next = Math.max(0, retryAfterRef.current - 1);
      retryAfterRef.current = next;
      setRetryAfter(next);
      setError(next > 0 ? `登录请求过于频繁，请 ${next} 秒后重试` : "");
    }, 1000);
    return () => window.clearTimeout(timeout);
  }, [retryAfter]);

  useEffect(() => {
    if (!enabled || startedRef.current) return;
    startedRef.current = true;
    void authenticate();
  }, [authenticate, enabled]);

  useEffect(() => {
    if (
      !enabled ||
      (state !== "unsupported" &&
        !(state === "error" && error === sdkNotReadyMessage))
    )
      return;
    const retryWhenReady = () => {
      if (
        isLarkClientEnvironment(window.h5sdk) &&
        window.h5sdk?.ready &&
        window.tt
      )
        void authenticate();
    };
    const unsubscribe = subscribeLarkEnvironment(retryWhenReady);
    retryWhenReady();
    return unsubscribe;
  }, [authenticate, enabled, error, state]);

  useEffect(() => {
    if (!enabled || state !== "authenticated") return;
    const verify = async () => {
      if (!isLarkClientEnvironment(window.h5sdk)) {
        setState("unsupported");
        return;
      }
      try {
        if (!(await verifyCurrentSession())) {
          window.dispatchEvent(new Event(AuthRequiredError.browserEventName));
        }
      } catch (reason) {
        if (!(reason instanceof AuthRequiredError)) return;
        window.dispatchEvent(new Event(AuthRequiredError.browserEventName));
      }
    };
    if (verifiedPathRef.current !== pathname) {
      verifiedPathRef.current = pathname;
      void verify();
    }
    const handleVisibility = () => {
      if (document.visibilityState === "visible") void verify();
    };
    window.addEventListener("focus", verify);
    window.addEventListener(sessionProbeEventName, verify);
    document.addEventListener("visibilitychange", handleVisibility);
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void verify();
    }, sessionProbeIntervalMs);
    return () => {
      window.removeEventListener("focus", verify);
      window.removeEventListener(sessionProbeEventName, verify);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.clearInterval(interval);
    };
  }, [enabled, pathname, state, verifyCurrentSession]);

  useEffect(() => {
    if (!enabled) return;

    const handleSessionExpired = async () => {
      if (recoveringRef.current) return;
      if (Date.now() - recoveredAtRef.current < staleRequestWindowMs) {
        window.dispatchEvent(new Event("sast-shop:session-resumed"));
        return;
      }
      recoveringRef.current = true;
      try {
        if (await authenticate(true)) recoveredAtRef.current = Date.now();
      } finally {
        recoveringRef.current = false;
      }
    };
    window.addEventListener(
      AuthRequiredError.browserEventName,
      handleSessionExpired,
    );
    return () =>
      window.removeEventListener(
        AuthRequiredError.browserEventName,
        handleSessionExpired,
      );
  }, [authenticate, enabled]);

  if (unsupported) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-muted/40 px-6 py-10">
        <section className="flex w-full max-w-sm flex-col items-center text-center">
          <BrandIllustration
            name="feishu-required"
            size={176}
            className="size-36 sm:size-44"
          />
          <h1 className="mt-6 text-xl font-semibold">请在飞书中打开应用</h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            {appId.trim()
              ? "通过飞书打开 SAST 商城，继续访问当前页面"
              : "应用暂时无法打开，请联系管理员"}
          </p>
          {feishuAppLink && (
            <Button asChild className="mt-5">
              <a href={feishuAppLink}>在飞书中打开</a>
            </Button>
          )}
        </section>
      </main>
    );
  }

  if (state === "authenticated") {
    return (
      <>
        <Suspense fallback={null}>
          <SearchParamsSessionProbe />
        </Suspense>
        {children}
      </>
    );
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-muted/40 px-6 py-10">
      <section className="flex w-full max-w-sm flex-col items-center text-center">
        <BrandIllustration
          name="login"
          size={176}
          className="size-36 sm:size-44"
        />
        <h1 className="mt-6 text-xl font-semibold">
          {state === "error" ? "暂时无法登录" : "正在进入 SAST 商城"}
        </h1>
        <div
          role={state === "error" ? "alert" : "status"}
          className="mt-2 flex items-center justify-center gap-2 text-sm leading-6 text-muted-foreground"
        >
          {state !== "error" && (
            <Spinner
              className="size-4 shrink-0 text-primary"
              aria-hidden="true"
            />
          )}
          <p className="tabular-nums">
            {state === "error"
              ? error
              : state === "checking"
                ? "正在检查登录状态"
                : "正在通过飞书登录"}
          </p>
        </div>
        {state === "error" && (
          <Button
            className="mt-5 tabular-nums"
            disabled={retryAfter > 0}
            onClick={() => {
              startedRef.current = true;
              void authenticate();
            }}
          >
            {retryAfter > 0 ? `${retryAfter} 秒后重试` : "重新登录"}
          </Button>
        )}
      </section>
    </main>
  );
}

function SearchParamsSessionProbe() {
  const searchParams = useSearchParams().toString();
  const previousRef = useRef<string | null>(null);
  useEffect(() => {
    if (previousRef.current === null) {
      previousRef.current = searchParams;
      return;
    }
    if (previousRef.current === searchParams) return;
    previousRef.current = searchParams;
    window.dispatchEvent(new Event(sessionProbeEventName));
  }, [searchParams]);
  return null;
}

function parseRetryAfter(value: string | null): number {
  const seconds = Number(value);
  return Number.isFinite(seconds)
    ? Math.min(60, Math.max(1, Math.ceil(seconds)))
    : 1;
}
