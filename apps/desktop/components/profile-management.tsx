"use client";

import {
  type ChangeEvent,
  useSyncExternalStore,
  useMemo,
  useRef,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ListedGoodsIcon } from "@workspace/ui/components/listed-goods-icon";
import { Separator } from "@workspace/ui/components/separator";
import {
  RiAddLine,
  RiAlipayLine,
  RiDeleteBinLine,
  RiEditLine,
  RiArrowRightSLine,
  RiMapPinLine,
  RiStarLine,
  RiUpload2Line,
  RiWechatPayLine,
} from "@remixicon/react";
import { toast } from "sonner";
import {
  AuthRequiredError,
  createAddress,
  deleteAddress,
  isLarkClientEnvironment,
  listAddresses,
  listPaymentQrCodes,
  ResourceNotFoundError,
  updateAddress,
  updatePaymentQrCode,
  ValidationError,
  type DataSource,
  type PaymentQrChannel,
  type PaymentQrCode,
  type ProfileOverview,
  type ServiceOptions,
  type ShippingAddress,
  type ShippingAddressInput,
} from "@sast-shop/api";
import {
  isFeishuAppLinkUrl,
  validatePaymentQrContent,
  type PaymentQrContentValidationReason,
} from "@sast-shop/domain";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@workspace/ui/components/avatar";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import { Card, CardContent } from "@workspace/ui/components/card";
import {
  RadioGroup,
  RadioGroupItem,
} from "@workspace/ui/components/radio-group";
import { Label } from "@workspace/ui/components/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog";
import { Empty } from "@workspace/ui/components/empty";
import { Field, FieldError, FieldLabel } from "@workspace/ui/components/field";
import { Input } from "@workspace/ui/components/input";
import { LoadFailure } from "@workspace/ui/components/load-failure";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select";
import { Spinner } from "@workspace/ui/components/spinner";
import { Switch } from "@workspace/ui/components/switch";

import {
  getCityOptions,
  getDistrictOptions,
  getProvinceOptions,
} from "@/lib/mainland-address-regions";
import { decodePaymentQrImage } from "@/lib/qr-image-decoder";
import {
  DEFAULT_PAYMENT_PLATFORM,
  isPaymentPlatform,
  readDefaultPaymentPlatform,
  writeDefaultPaymentPlatform,
  subscribePaymentPreference,
} from "@/lib/payment-preferences";
import { BrandIllustration } from "./brand-illustration";
import { useTransactionAgreement } from "./transaction-agreement-provider";

type AddressDraft = Omit<ShippingAddressInput, "isDefault"> & {
  isDefault: boolean;
};

export function ProfileManagement({
  initialOverview,
  error,
  initialAddressError = null,
  initialQrError = null,
  dataSource,
  connectBaseUrl,
  feedbackFormUrl,
  onRetry,
}: {
  initialOverview: ProfileOverview | null;
  error: string | null;
  initialAddressError?: string | null;
  initialQrError?: string | null;
  dataSource: DataSource;
  connectBaseUrl: string;
  feedbackFormUrl: string | null;
  onRetry?: () => void;
}) {
  const router = useRouter();
  const { openAgreement } = useTransactionAgreement();
  const serviceOptions: ServiceOptions = useMemo(
    () => ({ dataSource, connectBaseUrl }),
    [connectBaseUrl, dataSource],
  );
  const [addresses, setAddresses] = useState(initialOverview?.addresses ?? []);
  const [qrCodes, setQrCodes] = useState(initialOverview?.paymentQrCodes ?? []);
  const [addressError, setAddressError] = useState(initialAddressError);
  const [qrError, setQrError] = useState(initialQrError);
  const [loadingSection, setLoadingSection] = useState<
    "addresses" | "qr" | null
  >(null);
  const loadingRef = useRef(false);
  const actionRef = useRef(false);
  const defaultPlatform = useSyncExternalStore(
    subscribePaymentPreference,
    readDefaultPaymentPlatform,
    () => DEFAULT_PAYMENT_PLATFORM,
  );
  const [addressFormOpen, setAddressFormOpen] = useState(false);
  const [editingAddress, setEditingAddress] = useState<ShippingAddress | null>(
    null,
  );
  const [addressDraft, setAddressDraft] =
    useState<AddressDraft>(emptyAddress());
  const [deleteTarget, setDeleteTarget] = useState<ShippingAddress | null>(
    null,
  );
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<AddressFieldErrors>({});
  const [addressNeedsVerification, setAddressNeedsVerification] =
    useState(false);
  const unverifiedAddress = useRef<{
    draft: AddressDraft;
    id: string | null;
    knownIds: string[];
  } | null>(null);

  const [addressSnapshot, setAddressSnapshot] = useState({
    addresses: initialOverview?.addresses,
    error: initialAddressError,
  });
  const [qrSnapshot, setQrSnapshot] = useState({
    qrCodes: initialOverview?.paymentQrCodes,
    error: initialQrError,
  });
  if (
    !addressFormOpen &&
    !deleteTarget &&
    !pendingAction &&
    !loadingSection &&
    !addressNeedsVerification &&
    (addressSnapshot.addresses !== initialOverview?.addresses ||
      addressSnapshot.error !== initialAddressError)
  ) {
    setAddressSnapshot({
      addresses: initialOverview?.addresses,
      error: initialAddressError,
    });
    setAddresses(initialOverview?.addresses ?? []);
    setAddressError(initialAddressError);
  }
  if (
    !pendingAction &&
    !loadingSection &&
    (qrSnapshot.qrCodes !== initialOverview?.paymentQrCodes ||
      qrSnapshot.error !== initialQrError)
  ) {
    setQrSnapshot({
      qrCodes: initialOverview?.paymentQrCodes,
      error: initialQrError,
    });
    setQrCodes(initialOverview?.paymentQrCodes ?? []);
    setQrError(initialQrError);
  }

  const user = initialOverview?.user;
  const cityOptions = getCityOptions(addressDraft.province);
  const districtOptions = getDistrictOptions(
    addressDraft.province,
    addressDraft.city,
  );

  function openAddressForm(address?: ShippingAddress) {
    if (actionRef.current || loadingRef.current || addressError) return;
    if (unverifiedAddress.current) {
      setAddressFormOpen(true);
      return;
    }
    setEditingAddress(address ?? null);
    setAddressDraft(address ? { ...address } : emptyAddress());
    setFormError(null);
    setFieldErrors({});
    setAddressFormOpen(true);
  }

  async function saveAddress() {
    if (actionRef.current || addressNeedsVerification) return;
    const errors = validateAddressFields(addressDraft);
    setFieldErrors(errors);
    const firstInvalidField = addressFieldOrder.find((field) => errors[field]);
    if (firstInvalidField) {
      document.getElementById(addressFieldIds[firstInvalidField])?.focus();
      return;
    }
    const action = editingAddress ? `edit-${editingAddress.id}` : "add";
    actionRef.current = true;
    setPendingAction(action);
    setFormError(null);
    try {
      const saved = editingAddress
        ? await updateAddress(editingAddress.id, addressDraft, serviceOptions)
        : await createAddress(addressDraft, serviceOptions);
      setAddresses((current) => applySavedAddress(current, saved));
      setAddressFormOpen(false);
      toast.success(editingAddress ? "地址已更新" : "地址已添加");
    } catch (caught) {
      setFormError(caught instanceof Error ? caught.message : "地址保存失败");
      if (
        caught instanceof ValidationError ||
        caught instanceof AuthRequiredError ||
        caught instanceof ResourceNotFoundError
      ) {
        return;
      }
      unverifiedAddress.current = {
        draft: addressDraft,
        id: editingAddress?.id ?? null,
        knownIds: addresses.map((address) => address.id),
      };
      setAddressNeedsVerification(true);
      await verifyAddressSave();
    } finally {
      actionRef.current = false;
      setPendingAction(null);
    }
  }

  async function verifyAddressSave() {
    const pending = unverifiedAddress.current;
    if (!pending || loadingRef.current) return;
    loadingRef.current = true;
    setLoadingSection("addresses");
    try {
      const latest = await listAddresses(serviceOptions);
      const saved = latest.find(
        (address) =>
          (pending.id
            ? address.id === pending.id
            : !pending.knownIds.includes(address.id)) &&
          address.recipientName === pending.draft.recipientName &&
          address.recipientPhone === pending.draft.recipientPhone &&
          address.province === pending.draft.province &&
          address.city === pending.draft.city &&
          address.district === pending.draft.district &&
          address.detailAddress === pending.draft.detailAddress &&
          address.isDefault === pending.draft.isDefault,
      );
      setAddresses(latest);
      setAddressError(null);
      if (saved) {
        setAddressNeedsVerification(false);
        unverifiedAddress.current = null;
        setFormError(null);
        setAddressFormOpen(false);
        toast.success(pending.id ? "地址已更新" : "地址已添加");
      }
    } catch {
      setFormError(
        (current) =>
          `${current ?? "保存结果待核实"}；暂时无法确认地址是否保存，请核实后再重试`,
      );
      setAddressError("保存结果待核实，请重新加载地址簿");
    } finally {
      loadingRef.current = false;
      setLoadingSection(null);
    }
  }

  async function removeAddress() {
    if (!deleteTarget || actionRef.current || addressNeedsVerification) return;
    actionRef.current = true;
    setPendingAction(`delete-${deleteTarget.id}`);
    try {
      await deleteAddress(deleteTarget.id, serviceOptions);
      setAddresses((current) =>
        current.filter((address) => address.id !== deleteTarget.id),
      );
      setDeleteTarget(null);
      toast.success("地址已删除");
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : "地址删除失败");
    } finally {
      actionRef.current = false;
      setPendingAction(null);
    }
  }

  async function makeDefault(address: ShippingAddress) {
    if (address.isDefault || actionRef.current || addressNeedsVerification)
      return;
    actionRef.current = true;
    setPendingAction(`default-${address.id}`);
    try {
      const saved = await updateAddress(
        address.id,
        { ...address, isDefault: true },
        serviceOptions,
      );
      setAddresses((current) => applySavedAddress(current, saved));
      toast.success("默认地址已更新");
    } catch (caught) {
      toast.error(
        caught instanceof Error ? caught.message : "默认地址设置失败",
      );
    } finally {
      actionRef.current = false;
      setPendingAction(null);
    }
  }

  async function saveQrCode(channel: PaymentQrChannel, file: File) {
    if (actionRef.current) return;
    actionRef.current = true;
    setPendingAction(`qr-${channel}`);
    try {
      const content = await decodePaymentQrImage(file);
      const validation = validatePaymentQrContent(channel, content);
      const label = channel === "wechat" ? "微信支付" : "支付宝";
      if (!validation.ok) {
        toast.error(getQrContentValidationMessage(label, validation.reason));
        return;
      }
      const saved = await updatePaymentQrCode(
        { channel, content: validation.content },
        serviceOptions,
      );
      setQrCodes((current) => upsertQrCode(current, saved));
      toast.success(`${channel === "wechat" ? "微信" : "支付宝"}收款码已保存`);
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : "收款码保存失败");
    } finally {
      actionRef.current = false;
      setPendingAction(null);
    }
  }

  async function reloadSection(section: "addresses" | "qr") {
    if (loadingRef.current || actionRef.current) return;
    if (section === "addresses" && unverifiedAddress.current) {
      await verifyAddressSave();
      return;
    }
    loadingRef.current = true;
    setLoadingSection(section);
    try {
      if (section === "addresses") {
        setAddresses(await listAddresses(serviceOptions));
        setAddressError(null);
      } else {
        setQrCodes(await listPaymentQrCodes(serviceOptions));
        setQrError(null);
      }
    } catch (caught) {
      const message =
        caught instanceof Error ? caught.message : "加载失败，请重试";
      if (section === "addresses") setAddressError(message);
      else setQrError(message);
    } finally {
      loadingRef.current = false;
      setLoadingSection(null);
    }
  }

  function closeAddressForm(open: boolean) {
    if (actionRef.current) return;
    setAddressFormOpen(open);
  }

  function closeDeleteDialog(open: boolean) {
    if (open || actionRef.current) return;
    setDeleteTarget(null);
  }

  return (
    <div className="flex flex-col gap-6">
      <section className="flex items-center justify-between gap-6">
        <h1 className="text-3xl font-semibold tracking-tight">我的</h1>
        {user ? (
          <div className="flex min-w-0 items-center gap-3">
            <Avatar className="size-11">
              <AvatarImage src={user.avatarUrl} alt={user.name} />
              <AvatarFallback className="text-base font-semibold">
                {user.name.slice(0, 1)}
              </AvatarFallback>
            </Avatar>
            <p className="truncate text-lg font-semibold">{user.name}</p>
          </div>
        ) : null}
      </section>

      {error ? (
        <LoadFailure
          variant="compact"
          title="资料加载失败"
          description={error}
          onRetry={() => {
            if (onRetry) onRetry();
            else router.refresh();
          }}
        />
      ) : null}

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(21rem,1fr)]">
        <Card className="min-w-0">
          <CardContent className="flex flex-col gap-4 p-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <BrandIllustration name="address" size={28} />
                <span className="font-semibold">地址簿</span>
                {!addressError ? (
                  <Badge variant="neutral" className="tabular-nums">
                    {addresses.length}
                  </Badge>
                ) : null}
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={
                  !initialOverview ||
                  pendingAction !== null ||
                  loadingSection !== null ||
                  Boolean(addressError)
                }
                onClick={() => openAddressForm()}
              >
                <RiAddLine data-icon="inline-start" aria-hidden="true" />
                {addressNeedsVerification ? "继续核实保存" : "添加地址"}
              </Button>
            </div>

            {addressError ? (
              <LoadFailure
                variant="compact"
                title="地址簿加载失败"
                description={addressError}
                onRetry={() => void reloadSection("addresses")}
                aria-busy={loadingSection === "addresses"}
                retryLabel={
                  loadingSection === "addresses" ? "正在加载" : "重新加载"
                }
              />
            ) : addresses.length === 0 ? (
              <Empty
                icon={<RiMapPinLine className="size-5" aria-hidden="true" />}
                title="暂无收货地址"
                className="py-8"
              />
            ) : (
              <div className="divide-y rounded-lg border">
                {addresses.map((address) => (
                  <div
                    key={address.id}
                    className="flex min-w-0 items-center gap-3 px-4 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="truncate font-medium">
                          {address.recipientName}
                        </p>
                        <span className="text-sm tabular-nums text-muted-foreground">
                          {address.recipientPhone}
                        </span>
                        {address.isDefault ? <Badge>默认</Badge> : null}
                      </div>
                      <p className="mt-1 truncate text-sm text-muted-foreground">
                        {formatAddress(address)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      {!address.isDefault ? (
                        <Button
                          type="button"
                          size="icon-sm"
                          variant="ghost"
                          aria-label={`将${address.recipientName}的地址设为默认`}
                          title="设为默认"
                          disabled={
                            pendingAction !== null || addressNeedsVerification
                          }
                          onClick={() => void makeDefault(address)}
                        >
                          <RiStarLine aria-hidden="true" />
                        </Button>
                      ) : null}
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="ghost"
                        aria-label={`编辑${address.recipientName}的地址`}
                        title="编辑"
                        disabled={
                          pendingAction !== null || addressNeedsVerification
                        }
                        onClick={() => openAddressForm(address)}
                      >
                        <RiEditLine aria-hidden="true" />
                      </Button>
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="ghost"
                        className="text-destructive"
                        title="删除"
                        disabled={
                          pendingAction !== null || addressNeedsVerification
                        }
                        aria-label={`删除${address.recipientName}的地址`}
                        onClick={() => setDeleteTarget(address)}
                      >
                        <RiDeleteBinLine aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="flex min-w-0 flex-col gap-6">
          <Card className="min-w-0">
            <CardContent className="flex flex-col gap-5 p-5">
              <div className="flex flex-col gap-3">
                <div className="flex items-center gap-2.5">
                  <BrandIllustration name="wallet" size={28} />
                  <span className="font-semibold">默认支付方式</span>
                </div>
                <RadioGroup
                  value={defaultPlatform}
                  aria-label="默认支付方式"
                  className="grid grid-cols-2 gap-3"
                  onValueChange={(value) => {
                    if (!isPaymentPlatform(value)) return;
                    if (!writeDefaultPaymentPlatform(value)) {
                      toast.error("浏览器无法保存设置，请检查存储权限");
                      return;
                    }
                    toast.success("默认支付方式已更新");
                  }}
                >
                  <Label
                    htmlFor="default-payment-wechat"
                    className="flex cursor-pointer items-center gap-2.5 rounded-lg border px-3.5 py-3 transition-colors hover:border-primary/40 has-data-[state=checked]:border-primary has-data-[state=checked]:bg-accent/60"
                  >
                    <RadioGroupItem
                      id="default-payment-wechat"
                      value="wechat"
                    />
                    <RiWechatPayLine
                      aria-hidden="true"
                      className="size-5 shrink-0 text-[#07c160]"
                    />
                    <span>微信支付</span>
                  </Label>
                  <Label
                    htmlFor="default-payment-alipay"
                    className="flex cursor-pointer items-center gap-2.5 rounded-lg border px-3.5 py-3 transition-colors hover:border-primary/40 has-data-[state=checked]:border-primary has-data-[state=checked]:bg-accent/60"
                  >
                    <RadioGroupItem
                      id="default-payment-alipay"
                      value="alipay"
                    />
                    <RiAlipayLine
                      aria-hidden="true"
                      className="size-5 shrink-0 text-[#1677ff]"
                    />
                    <span>支付宝</span>
                  </Label>
                </RadioGroup>
              </div>

              <Separator />

              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <BrandIllustration name="collection" size={28} />
                    <span className="font-semibold">收款码</span>
                  </div>
                  {!qrError ? (
                    <span className="text-xs tabular-nums text-muted-foreground">
                      {qrCodes.length}/2 已上传
                    </span>
                  ) : null}
                </div>
                {qrError ? (
                  <LoadFailure
                    variant="compact"
                    title="收款码加载失败"
                    description={qrError}
                    onRetry={() => void reloadSection("qr")}
                    aria-busy={loadingSection === "qr"}
                    retryLabel={
                      loadingSection === "qr" ? "正在加载" : "重新加载"
                    }
                  />
                ) : (
                  <div className="grid gap-2.5 2xl:grid-cols-2">
                    <QrCodeRow
                      channel="wechat"
                      label="微信支付"
                      icon={RiWechatPayLine}
                      iconClassName="text-[#07c160]"
                      uploaded={qrCodes.some(
                        (code) => code.channel === "wechat",
                      )}
                      disabled={!initialOverview || pendingAction !== null}
                      pending={pendingAction === "qr-wechat"}
                      onSelect={saveQrCode}
                    />
                    <QrCodeRow
                      channel="alipay"
                      label="支付宝"
                      icon={RiAlipayLine}
                      iconClassName="text-[#1677ff]"
                      uploaded={qrCodes.some(
                        (code) => code.channel === "alipay",
                      )}
                      disabled={!initialOverview || pendingAction !== null}
                      pending={pendingAction === "qr-alipay"}
                      onSelect={saveQrCode}
                    />
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          <Card className="min-w-0 overflow-hidden">
            <CardContent className="p-0">
              <Button
                variant="ghost"
                className="h-auto min-h-14 w-full justify-start gap-3 rounded-none px-4 py-3"
                asChild
              >
                <Link href="/profile/goods">
                  <span className="flex size-8 shrink-0 items-center justify-center">
                    <ListedGoodsIcon />
                  </span>
                  <span className="min-w-0 flex-1 text-left font-medium">
                    我上架的商品
                  </span>
                  <RiArrowRightSLine
                    aria-hidden="true"
                    className="text-muted-foreground"
                  />
                </Link>
              </Button>
              <Separator />
              <Button
                type="button"
                variant="ghost"
                className="h-auto min-h-14 w-full justify-start gap-3 rounded-none px-4 py-3"
                onClick={openAgreement}
              >
                <BrandIllustration name="transaction-agreement" size={28} />
                <span className="min-w-0 flex-1 text-left font-medium">
                  交易协议
                </span>
                <RiArrowRightSLine
                  aria-hidden="true"
                  className="text-muted-foreground"
                />
              </Button>
              {feedbackFormUrl ? (
                <>
                  <Separator />
                  <Button
                    variant="ghost"
                    className="h-auto min-h-14 w-full justify-start gap-3 rounded-none px-4 py-3"
                    asChild
                  >
                    <a
                      href={feedbackFormUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(event) => {
                        if (
                          !isLarkClientEnvironment(window.h5sdk) ||
                          event.metaKey ||
                          event.ctrlKey ||
                          event.shiftKey ||
                          event.altKey
                        )
                          return;
                        event.preventDefault();
                        window.location.assign(
                          isFeishuAppLinkUrl(feedbackFormUrl)
                            ? feedbackFormUrl
                            : `https://applink.feishu.cn/client/web_url/open?mode=window&url=${encodeURIComponent(feedbackFormUrl)}`,
                        );
                      }}
                    >
                      <BrandIllustration name="help" size={28} />
                      <span className="min-w-0 flex-1 text-left font-medium">
                        帮助与反馈
                      </span>
                      <RiArrowRightSLine
                        aria-hidden="true"
                        className="text-muted-foreground"
                      />
                    </a>
                  </Button>
                </>
              ) : null}
            </CardContent>
          </Card>
        </div>
      </div>

      <Dialog open={addressFormOpen} onOpenChange={closeAddressForm}>
        <DialogContent
          className="flex max-h-[min(90dvh,48rem)] flex-col overflow-hidden sm:max-w-2xl"
          showCloseButton={pendingAction === null}
        >
          <DialogHeader className="shrink-0">
            <DialogTitle>
              {editingAddress ? "编辑地址" : "添加地址"}
            </DialogTitle>
            <DialogDescription className="sr-only">
              填写收货地址
            </DialogDescription>
          </DialogHeader>
          <form
            id="desktop-address-form"
            aria-describedby={formError ? "desktop-address-error" : undefined}
            aria-busy={pendingAction !== null}
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              void saveAddress();
            }}
            className="min-h-0 flex-1 overflow-y-auto px-1 py-0.5"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <fieldset
                disabled={pendingAction !== null || addressNeedsVerification}
                className="contents"
              >
                <Field data-invalid={Boolean(fieldErrors.recipientName)}>
                  <FieldLabel htmlFor="address-recipient">收件人</FieldLabel>
                  <Input
                    id="address-recipient"
                    name="recipientName"
                    autoComplete="name"
                    enterKeyHint="next"
                    aria-invalid={Boolean(fieldErrors.recipientName)}
                    aria-describedby={
                      fieldErrors.recipientName
                        ? "address-recipient-error"
                        : undefined
                    }
                    value={addressDraft.recipientName}
                    onChange={(event) => {
                      setAddressDraft((current) => ({
                        ...current,
                        recipientName: event.target.value,
                      }));
                      setFieldErrors((current) => ({
                        ...current,
                        recipientName: undefined,
                      }));
                    }}
                  />
                  <FieldError id="address-recipient-error">
                    {fieldErrors.recipientName}
                  </FieldError>
                </Field>
                <Field data-invalid={Boolean(fieldErrors.recipientPhone)}>
                  <FieldLabel htmlFor="address-phone">手机号</FieldLabel>
                  <Input
                    id="address-phone"
                    name="recipientPhone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    enterKeyHint="next"
                    aria-invalid={Boolean(fieldErrors.recipientPhone)}
                    aria-describedby={
                      fieldErrors.recipientPhone
                        ? "address-phone-error"
                        : undefined
                    }
                    value={addressDraft.recipientPhone}
                    onChange={(event) => {
                      setAddressDraft((current) => ({
                        ...current,
                        recipientPhone: event.target.value,
                      }));
                      setFieldErrors((current) => ({
                        ...current,
                        recipientPhone: undefined,
                      }));
                    }}
                  />
                  <FieldError id="address-phone-error">
                    {fieldErrors.recipientPhone}
                  </FieldError>
                </Field>
                <RegionSelect
                  id="address-province"
                  label="省份"
                  value={addressDraft.province}
                  options={getProvinceOptions()}
                  error={fieldErrors.province}
                  disabled={pendingAction !== null}
                  onValueChange={(province) => {
                    setAddressDraft((current) => ({
                      ...current,
                      province,
                      city: "",
                      district: "",
                    }));
                    setFieldErrors((current) => ({
                      ...current,
                      province: undefined,
                    }));
                  }}
                />
                <RegionSelect
                  id="address-city"
                  label="城市"
                  value={addressDraft.city}
                  options={cityOptions}
                  error={fieldErrors.city}
                  disabled={!addressDraft.province || pendingAction !== null}
                  onValueChange={(city) => {
                    setAddressDraft((current) => ({
                      ...current,
                      city,
                      district: "",
                    }));
                    setFieldErrors((current) => ({
                      ...current,
                      city: undefined,
                    }));
                  }}
                />
                <RegionSelect
                  id="address-district"
                  label="区县"
                  value={addressDraft.district}
                  options={districtOptions}
                  error={fieldErrors.district}
                  disabled={!addressDraft.city || pendingAction !== null}
                  onValueChange={(district) => {
                    setAddressDraft((current) => ({ ...current, district }));
                    setFieldErrors((current) => ({
                      ...current,
                      district: undefined,
                    }));
                  }}
                />
                <Field
                  data-invalid={Boolean(fieldErrors.detailAddress)}
                  className="sm:col-span-2"
                >
                  <FieldLabel htmlFor="address-detail">详细地址</FieldLabel>
                  <Input
                    id="address-detail"
                    name="detailAddress"
                    autoComplete="street-address"
                    enterKeyHint="done"
                    aria-invalid={Boolean(fieldErrors.detailAddress)}
                    aria-describedby={
                      fieldErrors.detailAddress
                        ? "address-detail-error"
                        : undefined
                    }
                    value={addressDraft.detailAddress}
                    onChange={(event) => {
                      setAddressDraft((current) => ({
                        ...current,
                        detailAddress: event.target.value,
                      }));
                      setFieldErrors((current) => ({
                        ...current,
                        detailAddress: undefined,
                      }));
                    }}
                  />
                  <FieldError id="address-detail-error">
                    {fieldErrors.detailAddress}
                  </FieldError>
                </Field>
                <label className="flex items-center justify-between gap-4 rounded-lg border px-4 py-3 sm:col-span-2">
                  <span className="text-sm font-medium">默认地址</span>
                  <Switch
                    disabled={pendingAction !== null}
                    checked={addressDraft.isDefault}
                    onCheckedChange={(isDefault) =>
                      setAddressDraft((current) => ({ ...current, isDefault }))
                    }
                  />
                </label>
              </fieldset>
              {formError ? (
                <FieldError
                  id="desktop-address-error"
                  role="alert"
                  className="sm:col-span-2"
                >
                  {formError}
                </FieldError>
              ) : null}
              {addressNeedsVerification ? (
                <Button
                  type="button"
                  variant="outline"
                  className="sm:col-span-2"
                  disabled={loadingSection !== null}
                  onClick={() => void verifyAddressSave()}
                >
                  {loadingSection === "addresses" ? <Spinner /> : null}
                  核实保存结果
                </Button>
              ) : null}
            </div>
          </form>
          <DialogFooter className="shrink-0">
            <Button
              type="button"
              variant="outline"
              disabled={pendingAction !== null}
              onClick={() => closeAddressForm(false)}
            >
              取消
            </Button>
            <Button
              type="submit"
              form="desktop-address-form"
              disabled={pendingAction !== null || addressNeedsVerification}
            >
              {pendingAction?.startsWith("edit-") || pendingAction === "add" ? (
                <Spinner />
              ) : null}
              保存
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(deleteTarget)} onOpenChange={closeDeleteDialog}>
        <DialogContent showCloseButton={pendingAction === null}>
          <DialogHeader>
            <DialogTitle>删除地址？</DialogTitle>
            <DialogDescription>删除后无法恢复</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={pendingAction !== null}
              onClick={() => closeDeleteDialog(false)}
            >
              取消
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={pendingAction !== null}
              onClick={() => void removeAddress()}
            >
              {pendingAction?.startsWith("delete-") ? <Spinner /> : null}
              删除
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function QrCodeRow({
  channel,
  label,
  icon: Icon,
  iconClassName,
  uploaded,
  pending,
  disabled,
  onSelect,
}: {
  channel: PaymentQrChannel;
  label: string;
  icon: typeof RiWechatPayLine;
  iconClassName?: string;
  uploaded: boolean;
  pending: boolean;
  disabled: boolean;
  onSelect: (channel: PaymentQrChannel, file: File) => Promise<void>;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) void onSelect(channel, file);
  }
  return (
    <button
      type="button"
      className="flex min-h-14 items-center gap-2.5 rounded-lg border px-3.5 text-left transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50"
      disabled={disabled}
      onClick={() => inputRef.current?.click()}
    >
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="sr-only"
        tabIndex={-1}
        aria-label={`上传${label}收款码`}
        onChange={handleChange}
      />
      <Icon
        aria-hidden="true"
        className={`size-5 shrink-0 ${iconClassName ?? ""}`}
      />
      <span className="min-w-0 flex-1 truncate font-medium">{label}</span>
      {pending ? (
        <Spinner />
      ) : uploaded ? (
        <Badge variant="success">已上传</Badge>
      ) : (
        <RiUpload2Line
          aria-hidden="true"
          className="size-4 text-muted-foreground"
        />
      )}
    </button>
  );
}

function RegionSelect({
  id,
  label,
  value,
  options,
  error,
  disabled = false,
  onValueChange,
}: {
  id: string;
  label: string;
  value: string;
  options: Array<{ code: string; label: string }>;
  error?: string;
  disabled?: boolean;
  onValueChange: (value: string) => void;
}) {
  return (
    <Field data-invalid={Boolean(error)}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Select value={value} disabled={disabled} onValueChange={onValueChange}>
        <SelectTrigger
          id={id}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
        >
          <SelectValue placeholder={`选择${label}`} />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {options.map((option) => (
              <SelectItem key={option.code} value={option.label}>
                {option.label}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
      <FieldError id={`${id}-error`}>{error}</FieldError>
    </Field>
  );
}

type AddressField = Exclude<keyof AddressDraft, "isDefault">;
type AddressFieldErrors = Partial<Record<AddressField, string>>;

const addressFieldIds: Record<AddressField, string> = {
  recipientName: "address-recipient",
  recipientPhone: "address-phone",
  province: "address-province",
  city: "address-city",
  district: "address-district",
  detailAddress: "address-detail",
};

const addressFieldOrder: AddressField[] = [
  "recipientName",
  "recipientPhone",
  "province",
  "city",
  "district",
  "detailAddress",
];

function emptyAddress(): AddressDraft {
  return {
    recipientName: "",
    recipientPhone: "",
    province: "",
    city: "",
    district: "",
    detailAddress: "",
    isDefault: false,
  };
}

function validateAddressFields(address: AddressDraft): AddressFieldErrors {
  return {
    recipientName: address.recipientName.trim() ? undefined : "请输入收件人",
    recipientPhone: /^1[3-9]\d{9}$/.test(address.recipientPhone)
      ? undefined
      : "请输入正确的手机号",
    province: address.province ? undefined : "请选择省份",
    city: address.city ? undefined : "请选择城市",
    district: address.district ? undefined : "请选择区县",
    detailAddress: address.detailAddress.trim() ? undefined : "请输入详细地址",
  };
}

function applySavedAddress(
  addresses: ShippingAddress[],
  saved: ShippingAddress,
): ShippingAddress[] {
  const normalized = saved.isDefault
    ? addresses.map((address) => ({ ...address, isDefault: false }))
    : addresses;
  const exists = normalized.some((address) => address.id === saved.id);
  return exists
    ? normalized.map((address) => (address.id === saved.id ? saved : address))
    : [saved, ...normalized];
}

function upsertQrCode(qrCodes: PaymentQrCode[], saved: PaymentQrCode) {
  const exists = qrCodes.some((qrCode) => qrCode.channel === saved.channel);
  return exists
    ? qrCodes.map((qrCode) =>
        qrCode.channel === saved.channel ? saved : qrCode,
      )
    : [...qrCodes, saved];
}

function getQrContentValidationMessage(
  label: string,
  reason: PaymentQrContentValidationReason,
) {
  if (reason === "too-long") {
    return "二维码内容过长，请换一个收款码";
  }
  if (reason === "control-character") {
    return "二维码内容包含不支持的字符";
  }
  return `这不是${label}收款码，请重新上传`;
}

function formatAddress(address: ShippingAddress): string {
  return `${address.province}${address.city}${address.district}${address.detailAddress}`;
}
