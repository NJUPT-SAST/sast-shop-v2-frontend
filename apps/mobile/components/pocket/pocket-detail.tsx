"use client";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import Link from "@/components/mobile-link";
import { toast } from "sonner";
import {
  cancelPocket,
  confirmBill,
  getBill,
  getPocket,
  remindPocketMembers,
  rejectPocketPayment,
  retryPocketJob,
  updatePocket,
  type PocketMember,
  type PocketDetail,
  type WestPocket,
} from "@sast-shop/api";
import { Button } from "@workspace/ui/components/button";
import { Badge } from "@workspace/ui/components/badge";
import { Empty } from "@workspace/ui/components/empty";
import { Alert, AlertDescription } from "@workspace/ui/components/alert";
import { Input } from "@workspace/ui/components/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@workspace/ui/components/input-group";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@workspace/ui/components/field";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@workspace/ui/components/avatar";
import { CopyButton } from "@workspace/ui/components/copy-button";
import { PaymentCodeHelp } from "@workspace/ui/components/payment-code-help";
import { Spinner } from "@workspace/ui/components/spinner";
import {
  RiWechatPayLine,
  RiAlipayLine,
  RiEditLine,
  RiUser3Line,
} from "@remixicon/react";
import { cn } from "@workspace/ui/lib/utils";
import { MobileHeaderActions } from "../mobile-header-actions";
import { MobileFixedFooter } from "../mobile-fixed-footer";
import { Textarea } from "@workspace/ui/components/textarea";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@workspace/ui/components/drawer";
import {
  parsePocketAmount,
  pocketMoney,
  pocketPaymentBadgeVariant,
  pocketPaymentLabel,
  pocketStatusBadgeVariant,
  pocketStatusLabel,
} from "@/lib/pocket";
import { PocketAlbum } from "./pocket-album";
import { PocketMembersDrawer } from "./members-drawer";
import { PocketPaymentSection } from "./pocket-payment";
import {
  PocketConsent,
  PocketError,
  PocketHeading,
  PocketInlineError,
  PocketJobProgress,
  PocketLoading,
  PocketPerson,
  usePocketAction,
  usePocketOptions,
  usePocketPolling,
  usePocketResource,
} from "./shared";

export function PocketDetailPage({
  pocketId,
  refreshKey,
  initialPaymentOpen = false,
  paymentRound,
}: {
  pocketId: string;
  refreshKey?: string;
  initialPaymentOpen?: boolean;
  paymentRound?: string;
}) {
  const options = usePocketOptions();
  const result = usePocketResource(
    useCallback(() => getPocket(pocketId, options), [pocketId, options]),
  );
  const previousRefreshKey = useRef(refreshKey);
  const refresh = result.refresh;
  useEffect(() => {
    if (previousRefreshKey.current === refreshKey) return;
    previousRefreshKey.current = refreshKey;
    void refresh();
  }, [refreshKey, refresh]);
  const detail = result.data?.pocket.id === pocketId ? result.data : null;
  usePocketPolling(
    result.refresh,
    Boolean(
      detail &&
      ["publishing", "collecting", "cancelling"].includes(detail.pocket.status),
    ),
  );
  if (!detail)
    return (
      <div className="flex min-w-0 flex-col gap-3 pt-3 pb-0">
        <PocketHeading title="Pocket" />
        <PocketError message={result.error} retry={result.refresh} />
        {!result.error ? <PocketLoading /> : null}
      </div>
    );
  return (
    <PocketDetailContent
      key={`${pocketId}:${detail.pocket.lifecycleRound ?? "1"}`}
      pocketId={pocketId}
      detail={detail}
      result={result}
      initialPaymentOpen={initialPaymentOpen}
      paymentRound={paymentRound}
    />
  );
}

function PocketDetailContent({
  pocketId,
  detail,
  result,
  initialPaymentOpen,
  paymentRound,
}: {
  pocketId: string;
  detail: PocketDetail;
  result: ReturnType<typeof usePocketResource<PocketDetail>>;
  initialPaymentOpen: boolean;
  paymentRound?: string;
}) {
  const options = usePocketOptions();
  const activePocketId = useRef<string | null>(pocketId);
  useEffect(() => {
    activePocketId.current = pocketId;
    return () => {
      activePocketId.current = null;
    };
  }, [pocketId]);
  const action = usePocketAction({
    transaction: true,
    reconcile: async () => Boolean(await result.refreshFresh()),
  });
  const [membersOpen, setMembersOpen] = useState(false);
  const [confirming, setConfirming] = useState<PocketMember | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [editingTitleId, setEditingTitleId] = useState<string | null>(null);
  const [draftState, setDraftState] = useState({
    pocketId,
    blocked: false,
    saving: false,
    dirty: false,
  });
  const onDraftState = useCallback(
    (state: { blocked: boolean; saving: boolean; dirty: boolean }) =>
      setDraftState({ pocketId, ...state }),
    [pocketId],
  );
  const draftBlocked = draftState.pocketId === pocketId && draftState.blocked;
  const draftSaving = draftState.pocketId === pocketId && draftState.saving;
  const draftDirty = draftState.pocketId === pocketId && draftState.dirty;
  const { pocket, isOwner, members, jobs, notifications } = detail;
  const draft = pocket.status === "draft";
  const showPayment =
    !isOwner &&
    ["collecting", "settled", "cancelling", "cancelled"].includes(
      pocket.status,
    );
  const completed = members.filter(
    (member) => !member.isOwner && member.billStatus === "completed",
  );
  const submitted = members.filter(
    (member) => !member.isOwner && member.billStatus === "submitted",
  );
  const unpaid = members.filter(
    (member) => !member.isOwner && member.billStatus === "unpaid",
  );
  const hasPayment = members.some((member) =>
    ["submitted", "completed"].includes(member.billStatus),
  );
  const canCancel =
    isOwner &&
    ["draft", "publishing", "collecting"].includes(pocket.status) &&
    !hasPayment;
  const paymentNotifications = new Map<string, boolean | undefined>();
  for (const notification of notifications) {
    if (
      notification.kind === "payment" &&
      notification.recipientUserId !== pocket.ownerId
    ) {
      paymentNotifications.set(
        notification.recipientUserId,
        notification.isRead,
      );
    }
  }
  const readStatuses = [...paymentNotifications.values()];
  const unreadCount = readStatuses.filter((read) => read === false).length;
  const unknownReadCount = readStatuses.filter(
    (read) => read === undefined,
  ).length;
  return (
    <div className="flex min-w-0 flex-col gap-3 pt-3 pb-0">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-1">
          <h1 className="min-w-0 break-words text-lg font-semibold leading-snug">
            {pocket.title || "Pocket"}
          </h1>
          {draft && isOwner ? (
            <Button
              variant="ghost"
              size="icon-xs"
              className="relative size-8 shrink-0 text-muted-foreground after:absolute after:-inset-1.5 md:size-8 [&_svg]:size-4"
              aria-label="修改聚餐名称"
              disabled={draftSaving || action.busy || Boolean(result.error)}
              onClick={() => setEditingTitleId(pocket.id)}
            >
              <RiEditLine />
            </Button>
          ) : null}
        </div>
        <Badge
          variant={pocketStatusBadgeVariant(pocket.status)}
          className="shrink-0"
        >
          {pocketStatusLabel(pocket.status)}
        </Badge>
      </div>
      <PocketError
        message={result.error || action.error}
        retry={action.pending ? action.recover : result.refresh}
      />
      <section aria-label="分摊汇总" className="rounded-lg border bg-card px-4">
        <dl className="divide-y divide-border/70">
          {!draft || !isOwner ? (
            <div className="flex min-h-10 items-center justify-between gap-4 py-1.5">
              <dt className="shrink-0 text-sm text-muted-foreground">
                聚餐总金额
              </dt>
              <dd className="text-lg font-semibold tabular-nums text-primary">
                {pocketMoney(pocket.totalCents)}
              </dd>
            </div>
          ) : null}
          <div className="flex min-h-10 items-center justify-between gap-4 py-1.5">
            <dt className="shrink-0 text-sm text-muted-foreground">分摊人数</dt>
            <dd className="text-sm tabular-nums">
              {pocket.participantCount} 人
            </dd>
          </div>
          <div className="flex min-h-10 items-center justify-between gap-4 py-1.5">
            <dt className="shrink-0 text-sm text-muted-foreground">收款人</dt>
            <dd className="flex min-w-0 items-center gap-2 text-sm">
              <Avatar className="size-6 shrink-0">
                <AvatarImage src={pocket.owner.avatarUrl} alt="" />
                <AvatarFallback>
                  {Array.from(pocket.owner.name)[0] || (
                    <RiUser3Line className="size-4" />
                  )}
                </AvatarFallback>
              </Avatar>
              <span className="min-w-0 break-words text-right font-medium">
                {pocket.owner.name}
              </span>
            </dd>
          </div>
          {isOwner && !draft ? (
            <>
              <div className="flex min-h-10 items-center justify-between gap-4 py-1.5 text-sm">
                <dt className="shrink-0 text-muted-foreground">自己承担</dt>
                <dd className="text-right tabular-nums">
                  {pocketMoney(pocket.ownerShareCents)}
                </dd>
              </div>
              <div className="flex min-h-10 items-center justify-between gap-4 py-1.5 text-sm">
                <dt className="shrink-0 text-muted-foreground">应收合计</dt>
                <dd className="text-right tabular-nums">
                  {pocketMoney(pocket.receivableCents)}
                </dd>
              </div>
              <div className="flex min-h-10 items-center justify-between gap-4 py-1.5 text-sm">
                <dt className="shrink-0 text-muted-foreground">已确认到账</dt>
                <dd className="text-right tabular-nums">
                  {pocketMoney(
                    completed.reduce(
                      (sum, member) => sum + member.shareCents,
                      0,
                    ),
                  )}
                </dd>
              </div>
              {submitted.length > 0 ? (
                <div className="flex min-h-10 items-center justify-between gap-4 py-1.5 text-sm">
                  <dt className="shrink-0 text-muted-foreground">待确认到账</dt>
                  <dd className="text-right">
                    <Badge variant="review" className="tabular-nums">
                      {submitted.length} 笔待核对
                    </Badge>
                  </dd>
                </div>
              ) : null}
            </>
          ) : null}
        </dl>
        {draft && isOwner ? (
          <DraftPocketForm
            key={pocket.id}
            pocket={pocket}
            titleOpen={editingTitleId === pocket.id}
            onTitleClose={() => setEditingTitleId(null)}
            paused={
              cancelOpen || membersOpen || action.busy || Boolean(result.error)
            }
            onStateChange={onDraftState}
            onSaved={async (updated) => {
              if (activePocketId.current !== pocket.id) return null;
              if (updated) result.setData({ ...detail, pocket: updated });
              return result.refreshFresh();
            }}
          />
        ) : null}
      </section>
      {draft && isOwner ? (
        <MobileFixedFooter>
          {draftDirty ? (
            <p className="w-full text-center text-xs leading-4 text-muted-foreground">
              请先保存金额修改
            </p>
          ) : null}
          {draftBlocked ? (
            <Button size="touch" className="flex-1" variant="outline" disabled>
              拍照 / 补拍
            </Button>
          ) : (
            <Button asChild size="touch" className="flex-1" variant="outline">
              <Link href={`/pocket/${pocketId}/capture`}>拍照 / 补拍</Link>
            </Button>
          )}
          <Button
            size="touch"
            className="flex-1"
            disabled={draftBlocked}
            onClick={() => setMembersOpen(true)}
          >
            选择分摊人
          </Button>
        </MobileFixedFooter>
      ) : null}
      {showPayment ? (
        <PocketPaymentSection
          key={`${pocketId}:${pocket.lifecycleRound ?? "1"}:${initialPaymentOpen}`}
          pocketId={pocketId}
          initiallyOpen={initialPaymentOpen}
          lifecycleRound={pocket.lifecycleRound}
          paymentRound={paymentRound}
          hideCancelledAlert
          onChanged={result.refresh}
        />
      ) : (
        <section>
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-base font-semibold">
              {draft ? "分摊名单" : isOwner ? "收款清单" : "我的分摊"}
            </h2>
          </div>
          <div className="divide-y rounded-lg border bg-card px-4">
            {!members.length ? <Empty title="还未选择分摊人" /> : null}
            {members.map((member) => (
              <PocketPerson
                key={member.userId}
                user={member.user}
                detail={
                  member.isOwner ? (
                    "自身份额"
                  ) : draft ? undefined : (
                    <Badge
                      variant={pocketPaymentBadgeVariant(member.billStatus)}
                    >
                      {pocketPaymentLabel(member.billStatus)}
                    </Badge>
                  )
                }
                action={
                  <div className="flex shrink-0 flex-col items-end gap-2 text-right">
                    <p
                      className={cn(
                        "font-semibold tabular-nums",
                        draft
                          ? "text-muted-foreground"
                          : member.isOwner
                            ? "text-foreground"
                            : "text-primary",
                      )}
                    >
                      {draft ? "待分摊" : pocketMoney(member.shareCents)}
                    </p>
                    {isOwner &&
                    pocket.status === "collecting" &&
                    member.billStatus === "submitted" &&
                    member.paymentBillId ? (
                      <Button
                        size="touch"
                        variant="outline"
                        disabled={action.busy}
                        onClick={() => setConfirming(member)}
                      >
                        核对到账
                      </Button>
                    ) : null}
                  </div>
                }
              />
            ))}
          </div>
        </section>
      )}
      {jobs
        .filter(
          (job) => job.status !== "succeeded" && job.status !== "completed",
        )
        .map((job) => (
          <PocketJobProgress
            key={job.id}
            job={job}
            busy={action.busy}
            retry={() =>
              void action.run(`retry:${job.id}`, async (requestId) => {
                await retryPocketJob(
                  {
                    jobId: job.id,
                    lifecycleRound: job.lifecycleRound,
                    requestId,
                  },
                  options,
                );
                result.refresh();
              })
            }
          />
        ))}
      {isOwner && readStatuses.length > 0 ? (
        <Alert>
          <AlertDescription className="leading-6 tabular-nums">
            {unknownReadCount === readStatuses.length
              ? `飞书通知已读状态待确认（${unknownReadCount} 人）`
              : `飞书通知未读 ${unreadCount} 人${unknownReadCount ? `，${unknownReadCount} 人状态待确认` : ""}`}
          </AlertDescription>
        </Alert>
      ) : null}
      {isOwner && pocket.status === "collecting" && unpaid.length > 0 ? (
        <Button
          size="touch"
          variant="outline"
          className="w-full tabular-nums"
          disabled={action.busy || !unpaid.length}
          onClick={() =>
            void action.run(
              `remind:${unpaid.map((member) => member.id).join(",")}`,
              async (requestId) => {
                await remindPocketMembers(
                  {
                    pocketId,
                    lifecycleRound: pocket.lifecycleRound,
                    memberIds: unpaid.map((member) => member.id),
                    requestId,
                  },
                  options,
                );
                toast.success("已发送飞书付款提醒");
                result.refresh();
              },
            )
          }
        >
          提醒 {unpaid.length} 位待付款成员
        </Button>
      ) : null}
      {!draft && pocket.status !== "cancelled" ? (
        <PocketAlbum
          pocketId={pocketId}
          lifecycleRound={pocket.lifecycleRound}
          isOwner={isOwner}
          ownerParticipates={members.some((member) => member.isOwner)}
          initiallyAccepted={
            (isOwner ? members.find((member) => member.isOwner) : members[0])
              ?.albumAccess === "accepted"
          }
        />
      ) : null}
      <MobileHeaderActions>
        {canCancel ? (
          <Button
            type="button"
            variant="destructive-text"
            size="touch"
            className="min-w-11 px-2"
            disabled={action.busy || draftSaving || Boolean(result.error)}
            onClick={() => setCancelOpen(true)}
          >
            取消
          </Button>
        ) : null}
      </MobileHeaderActions>
      {pocket.status === "cancelled" ? (
        <Alert>
          <AlertDescription className="leading-6">
            活动已取消，账单已关闭；线下转账不会撤回
            {pocket.cancelReason ? `；原因：${pocket.cancelReason}` : ""}
          </AlertDescription>
        </Alert>
      ) : null}
      {membersOpen ? (
        <PocketMembersDrawer
          detail={detail}
          onClose={() => setMembersOpen(false)}
          onChanged={result.refresh}
        />
      ) : null}
      {confirming?.paymentBillId ? (
        <ConfirmPocketPayment
          billId={confirming.paymentBillId}
          onClose={() => setConfirming(null)}
          onConfirmed={result.refresh}
        />
      ) : null}
      <Drawer
        open={cancelOpen}
        onOpenChange={(open) => {
          if (!action.busy) setCancelOpen(open);
        }}
        dismissible={!action.busy}
      >
        <DrawerContent className="overflow-clip sm:mx-auto sm:max-w-lg">
          <DrawerHeader className="shrink-0">
            <DrawerTitle>取消本次 Pocket</DrawerTitle>
            <DrawerDescription className="sr-only">
              取消后关闭账单和提醒
            </DrawerDescription>
          </DrawerHeader>
          <div
            data-vaul-no-drag
            className="app-scrollbar flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pb-2"
          >
            <FieldGroup className="gap-3">
              <Field>
                <FieldLabel htmlFor="pocket-cancel-reason">
                  取消原因（选填）
                </FieldLabel>
                <Textarea
                  id="pocket-cancel-reason"
                  placeholder="例如：账单金额填错了"
                  value={cancelReason}
                  maxLength={500}
                  disabled={action.busy}
                  onChange={(event) => setCancelReason(event.target.value)}
                />
                <FieldDescription>
                  取消不会退款，请先确认无人已转账
                </FieldDescription>
              </Field>
            </FieldGroup>
            <PocketInlineError
              message={action.error}
              retry={action.pending ? action.recover : undefined}
            />
          </div>
          <DrawerFooter className="border-t">
            <Button
              variant="outline"
              disabled={action.busy}
              onClick={() => setCancelOpen(false)}
            >
              继续保留
            </Button>
            <Button
              variant="destructive"
              disabled={action.busy || !canCancel || Boolean(result.error)}
              onClick={() =>
                void action.run(
                  `cancel:${pocket.revision}:${cancelReason}`,
                  async (requestId) => {
                    await cancelPocket(
                      {
                        pocketId,
                        expectedRevision: pocket.revision,
                        lifecycleRound: pocket.lifecycleRound,
                        reason: cancelReason,
                        requestId,
                      },
                      options,
                    );
                    await result.refreshFresh();
                    setCancelOpen(false);
                  },
                )
              }
            >
              {action.busy ? <Spinner data-icon="inline-start" /> : null}
              确认取消
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </div>
  );
}

function DraftPocketForm({
  pocket,
  onSaved,
  titleOpen,
  onTitleClose,
  paused,
  onStateChange,
}: {
  pocket: WestPocket;
  onSaved: (updated?: WestPocket) => Promise<PocketDetail | null>;
  titleOpen: boolean;
  onTitleClose: () => void;
  paused: boolean;
  onStateChange: (state: {
    blocked: boolean;
    saving: boolean;
    dirty: boolean;
  }) => void;
}) {
  const options = usePocketOptions();
  const mounted = useRef(true);
  const attempted = useRef("");
  const snapshot = useRef<{
    field: "title" | "totalCents";
    value: string | number;
  } | null>(null);
  const [amountDraft, setAmountDraft] = useState<string | null>(null);
  const [titleDraft, setTitleDraft] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const [attemptedAmount, setAttemptedAmount] = useState(false);
  const amount = amountDraft ?? (pocket.totalCents / 100).toFixed(2);
  const title = titleDraft ?? pocket.title;
  let amountCents: number | null = null;
  let amountError = "";
  try {
    if (!amount.trim()) throw new Error("请输入总金额");
    amountCents = parsePocketAmount(amount);
  } catch (reason) {
    amountError = reason instanceof Error ? reason.message : "请输入正确的金额";
  }
  const dirty = amountDraft !== null && amountCents !== pocket.totalCents;
  const invalidAmount = dirty && !focused && amountCents === null;
  const action = usePocketAction({
    transaction: true,
    reconcile: async () => {
      if (!mounted.current) return false;
      const latest = await onSaved();
      if (!latest || !mounted.current) return false;
      const current = snapshot.current;
      if (current && latest.pocket[current.field] === current.value) {
        action.clearError();
        if (current.field === "totalCents") {
          setAmountDraft(null);
          setAttemptedAmount(false);
        } else {
          setTitleDraft(null);
          onTitleClose();
        }
      }
      return true;
    },
  });
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    onStateChange({
      blocked: dirty || titleOpen || action.busy || paused,
      saving: action.busy,
      dirty,
    });
  }, [dirty, titleOpen, action.busy, paused, onStateChange]);
  const save = async (
    field: "title" | "totalCents",
    value: string | number,
  ) => {
    if (!mounted.current || action.busy || paused) return;
    snapshot.current = { field, value };
    if (field === "totalCents") setAttemptedAmount(true);
    await action.run(
      `update:${pocket.revision}:${field}:${value}`,
      async (requestId) => {
        const updated = await updatePocket(
          {
            pocketId: pocket.id,
            expectedRevision: pocket.revision,
            lifecycleRound: pocket.lifecycleRound,
            requestId,
            ...(field === "title"
              ? { title: value as string }
              : { totalCents: value as number }),
          },
          options,
        );
        if (!mounted.current) return;
        await onSaved(updated);
        if (!mounted.current) return;
        if (field === "totalCents") {
          setAmountDraft(null);
          setAttemptedAmount(false);
        } else {
          setTitleDraft(null);
          onTitleClose();
        }
      },
    );
  };
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  });
  useEffect(() => {
    const key = `${pocket.revision}:${amountCents}`;
    if (
      !dirty ||
      focused ||
      titleOpen ||
      paused ||
      action.busy ||
      action.error ||
      amountCents === null ||
      attempted.current === key
    )
      return;
    const timer = window.setTimeout(() => {
      attempted.current = key;
      void saveRef.current("totalCents", amountCents);
    }, 700);
    return () => window.clearTimeout(timer);
  }, [
    pocket.revision,
    amountCents,
    dirty,
    focused,
    titleOpen,
    paused,
    action.busy,
    action.error,
  ]);
  function closeTitleDrawer() {
    if (action.busy) return;
    setTitleDraft(null);
    action.clearError();
    onTitleClose();
  }
  function submitTitle(event: FormEvent) {
    event.preventDefault();
    const trimmed = title.trim();
    if (action.busy || !trimmed) return;
    if (trimmed === pocket.title) {
      closeTitleDrawer();
      return;
    }
    void save("title", trimmed);
  }
  return (
    <div className="flex flex-col gap-3 border-t border-border/70 py-3">
      <FieldGroup className="gap-3">
        <Field data-invalid={invalidAmount}>
          <div className="flex min-w-0 items-center justify-between gap-2">
            <FieldLabel
              htmlFor="draft-amount"
              className="shrink-0 font-normal text-muted-foreground"
            >
              总金额
            </FieldLabel>
            <div className="flex min-w-0 items-center gap-2">
              <InputGroup className="w-36 shrink-0">
                <InputGroupInput
                  id="draft-amount"
                  aria-label="总金额（元）"
                  className="min-w-0 text-right font-semibold tabular-nums text-primary md:text-base"
                  inputMode="decimal"
                  value={amount}
                  onFocus={() => setFocused(true)}
                  onBlur={() => setFocused(false)}
                  onChange={(event) => {
                    attempted.current = "";
                    setAttemptedAmount(false);
                    action.clearError();
                    setAmountDraft(event.target.value);
                  }}
                  disabled={action.busy || titleOpen || paused}
                  aria-invalid={invalidAmount}
                  aria-describedby={
                    invalidAmount ? "draft-amount-error" : undefined
                  }
                />
                <InputGroupAddon>
                  <InputGroupText aria-hidden="true">¥</InputGroupText>
                </InputGroupAddon>
                {!(dirty && amountCents !== null) ? (
                  <InputGroupAddon align="inline-end">
                    <RiEditLine aria-hidden="true" />
                  </InputGroupAddon>
                ) : null}
              </InputGroup>
              {dirty && amountCents !== null ? (
                <Button
                  type="button"
                  size="sm"
                  className="shrink-0 px-3"
                  disabled={action.busy || titleOpen || paused}
                  onClick={() => {
                    attempted.current = `${pocket.revision}:${amountCents}`;
                    void save("totalCents", amountCents);
                  }}
                >
                  {action.busy ? <Spinner data-icon="inline-start" /> : null}
                  保存
                </Button>
              ) : null}
            </div>
          </div>
          {invalidAmount ? (
            <FieldError id="draft-amount-error">{amountError}</FieldError>
          ) : null}
          {action.busy ? (
            <FieldDescription>正在保存或核实修改</FieldDescription>
          ) : null}
        </Field>
      </FieldGroup>
      <PocketInlineError
        message={
          action.error ||
          (dirty && attemptedAmount && !action.busy
            ? "金额尚未保存，请重试"
            : "")
        }
        retry={
          action.pending
            ? action.recover
            : amountCents !== null && dirty
              ? () => void save("totalCents", amountCents)
              : undefined
        }
      />
      <Drawer
        open={titleOpen}
        dismissible={!action.busy}
        onOpenChange={(open) => {
          if (!open) closeTitleDrawer();
        }}
      >
        <DrawerContent className="overflow-clip sm:mx-auto sm:max-w-lg">
          <DrawerHeader className="shrink-0">
            <DrawerTitle>修改聚餐名称</DrawerTitle>
            <DrawerDescription className="sr-only">
              修改当前 Pocket 的聚餐名称
            </DrawerDescription>
          </DrawerHeader>
          <form onSubmit={submitTitle} className="flex min-h-0 flex-1 flex-col">
            <div
              data-vaul-no-drag
              className="app-scrollbar flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pb-2"
            >
              <FieldGroup className="gap-3">
                <Field>
                  <FieldLabel htmlFor="draft-title">聚餐名称</FieldLabel>
                  <Input
                    id="draft-title"
                    value={title}
                    maxLength={100}
                    disabled={action.busy}
                    onChange={(event) => {
                      action.clearError();
                      setTitleDraft(event.target.value);
                    }}
                  />
                </Field>
              </FieldGroup>
              <PocketInlineError
                message={action.error}
                retry={action.pending ? action.recover : undefined}
              />
            </div>
            <DrawerFooter className="border-t">
              <Button
                type="button"
                variant="outline"
                disabled={action.busy}
                onClick={closeTitleDrawer}
              >
                取消
              </Button>
              <Button type="submit" disabled={action.busy || !title.trim()}>
                {action.busy ? <Spinner data-icon="inline-start" /> : null}
                完成
              </Button>
            </DrawerFooter>
          </form>
        </DrawerContent>
      </Drawer>
    </div>
  );
}

function ConfirmPocketPayment({
  billId,
  onClose,
  onConfirmed,
}: {
  billId: string;
  onClose: () => void;
  onConfirmed: () => void;
}) {
  const options = usePocketOptions();
  const result = usePocketResource(
    useCallback(() => getBill(billId, options), [billId, options]),
  );
  const action = usePocketAction({
    transaction: true,
    reconcile: async () => Boolean(await result.refreshFresh()),
  });
  const [checked, setChecked] = useState(false);
  const [returning, setReturning] = useState(false);
  const bill = result.data;
  return (
    <Drawer
      open
      onOpenChange={(open) => {
        if (!open && !action.busy) onClose();
      }}
      dismissible={!action.busy}
    >
      <DrawerContent className="overflow-clip sm:mx-auto sm:max-w-lg">
        <DrawerHeader className="shrink-0">
          <DrawerTitle>{returning ? "退回待付款" : "核对实际到账"}</DrawerTitle>
          <DrawerDescription className="sr-only">
            {returning
              ? "核对尚未到账，并先与付款人沟通"
              : "请核对支付账单中的付款人、金额和付款标识码"}
          </DrawerDescription>
        </DrawerHeader>
        <div
          data-vaul-no-drag
          className="app-scrollbar flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pb-2"
        >
          <PocketError message={result.error} retry={result.refresh} />
          <PocketInlineError
            message={action.error}
            retry={action.pending ? action.recover : undefined}
          />
          {!bill && !result.error ? <PocketLoading /> : null}
          {bill ? (
            <>
              <dl
                aria-label="到账核对信息"
                className="divide-y divide-border/70 rounded-lg bg-muted/70 px-3"
              >
                <div className="flex min-h-10 items-center justify-between gap-4 py-1.5">
                  <dt className="shrink-0 text-sm text-muted-foreground">
                    付款人
                  </dt>
                  <dd className="flex min-w-0 items-center justify-end gap-2 text-sm">
                    {bill.payer ? (
                      <>
                        <Avatar className="size-6 shrink-0">
                          <AvatarImage src={bill.payer.avatarUrl} alt="" />
                          <AvatarFallback>
                            {Array.from(bill.payer.name)[0] || (
                              <RiUser3Line className="size-4" />
                            )}
                          </AvatarFallback>
                        </Avatar>
                        <span className="min-w-0 break-words text-right font-medium">
                          {bill.payer.name}
                        </span>
                      </>
                    ) : (
                      "待核实"
                    )}
                  </dd>
                </div>
                {bill.channel ? (
                  <div className="flex min-h-10 items-center justify-between gap-4 py-1.5">
                    <dt className="shrink-0 text-sm text-muted-foreground">
                      支付方式
                    </dt>
                    <dd className="flex shrink-0 items-center gap-1.5 text-sm font-medium">
                      {bill.channel === "wechat" ? (
                        <RiWechatPayLine
                          className="size-5 text-[#07c160]"
                          aria-hidden="true"
                        />
                      ) : (
                        <RiAlipayLine
                          className="size-5 text-[#1677ff]"
                          aria-hidden="true"
                        />
                      )}
                      {bill.channel === "wechat" ? "微信支付" : "支付宝"}
                    </dd>
                  </div>
                ) : null}
                <div className="flex min-h-10 items-center justify-between gap-4 py-1.5">
                  <dt className="shrink-0 text-sm text-muted-foreground">
                    应收金额
                  </dt>
                  <dd className="text-lg font-semibold tabular-nums text-primary">
                    {pocketMoney(bill.amountCents)}
                  </dd>
                </div>
                <div className="flex min-h-12 items-center justify-between gap-4 py-1">
                  <dt className="flex shrink-0 items-center gap-1 text-sm text-muted-foreground">
                    付款标识码
                    <PaymentCodeHelp presentation="drawer" />
                  </dt>
                  <dd className="flex min-w-0 items-center justify-end gap-1">
                    <span className="break-all text-right font-mono font-semibold tabular-nums">
                      {bill.verifyCode}
                    </span>
                    {bill.verifyCode ? (
                      <CopyButton value={bill.verifyCode} label="付款标识码" />
                    ) : null}
                  </dd>
                </div>
                {bill.serialNumber ? (
                  <div className="flex min-h-10 items-center justify-between gap-4 py-1.5">
                    <dt className="shrink-0 text-sm text-muted-foreground">
                      支付流水号
                    </dt>
                    <dd className="flex min-w-0 items-center justify-end gap-1 text-sm">
                      <span className="break-all text-right font-mono font-medium tabular-nums">
                        {bill.serialNumber}
                      </span>
                      <CopyButton
                        value={bill.serialNumber}
                        label="支付流水号"
                      />
                    </dd>
                  </div>
                ) : null}
              </dl>
              <FieldGroup className="gap-3">
                <Field
                  data-disabled={
                    action.busy ||
                    Boolean(result.error) ||
                    bill.status !== "submitted"
                  }
                >
                  <PocketConsent
                    checked={checked}
                    onChange={setChecked}
                    disabled={
                      action.busy ||
                      Boolean(result.error) ||
                      bill.status !== "submitted"
                    }
                  >
                    {returning
                      ? "我已核对尚未到账，并与付款人确认"
                      : "我已核对这笔款项确实到账"}
                  </PocketConsent>
                  {returning ? (
                    <FieldDescription>
                      退回仅修改应用内状态，不会退款或撤销转账
                    </FieldDescription>
                  ) : null}
                </Field>
              </FieldGroup>
              <Button
                variant="ghost"
                size="touch"
                className="self-start"
                disabled={
                  action.busy ||
                  Boolean(result.error) ||
                  bill.status !== "submitted"
                }
                onClick={() => {
                  setReturning(!returning);
                  setChecked(false);
                }}
              >
                {returning ? "返回核对到账" : "未收到，退回待付"}
              </Button>
            </>
          ) : null}
        </div>
        <DrawerFooter className="border-t">
          <Button
            type="button"
            variant="outline"
            disabled={action.busy}
            onClick={onClose}
          >
            取消
          </Button>
          <Button
            variant={returning ? "destructive" : "default"}
            disabled={
              action.busy ||
              Boolean(result.error) ||
              !checked ||
              bill?.status !== "submitted" ||
              !bill.updatedAt
            }
            onClick={() =>
              void action.run(
                `${returning ? "return" : "confirm"}:${bill?.id}:${bill?.updatedAt}`,
                async () => {
                  if (!bill?.updatedAt || result.error) return;
                  await (returning ? rejectPocketPayment : confirmBill)(
                    {
                      billId: bill.id,
                      lifecycleRound: bill.lifecycleRound,
                      updatedAt: bill.updatedAt,
                    },
                    options,
                  );
                  onConfirmed();
                  onClose();
                },
              )
            }
          >
            {action.busy ? <Spinner data-icon="inline-start" /> : null}
            {returning ? "确认未到账，退回待付" : "确认已到账"}
          </Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
