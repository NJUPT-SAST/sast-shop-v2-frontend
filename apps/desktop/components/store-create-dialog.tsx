"use client";

import {
  type ChangeEvent,
  type ReactNode,
  useMemo,
  useRef,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import {
  RiCheckboxCircleLine,
  RiDeleteBinLine,
  RiStore2Line,
  RiUpload2Line,
} from "@remixicon/react";
import { toast } from "sonner";
import {
  createStore,
  ValidationError,
  type DataSource,
  type ServiceOptions,
} from "@sast-shop/api";
import {
  resolveStoreCreateReturnPath,
  validateStoreCreateFields,
} from "@sast-shop/domain";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@workspace/ui/components/avatar";
import { Button } from "@workspace/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@workspace/ui/components/dialog";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@workspace/ui/components/field";
import { Input } from "@workspace/ui/components/input";
import { Spinner } from "@workspace/ui/components/spinner";
import { Textarea } from "@workspace/ui/components/textarea";

import { uploadProductImage } from "@/lib/product-image-upload";

const STORE_THEME_COLOR = "#c9431f";

export function StoreCreateDialog({
  children,
  open: controlledOpen,
  onOpenChange,
  dataSource,
  connectBaseUrl,
  returnTo,
}: {
  children?: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  dataSource: DataSource;
  connectBaseUrl: string;
  returnTo: string;
}) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const addressInputRef = useRef<HTMLTextAreaElement>(null);
  const serviceOptions: ServiceOptions = useMemo(
    () => ({ dataSource, connectBaseUrl }),
    [connectBaseUrl, dataSource],
  );
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [logoError, setLogoError] = useState<string | null>(null);
  const fieldValidation = validateStoreCreateFields({ name, address });
  const fieldErrors =
    hasSubmitted && !fieldValidation.ok ? fieldValidation.errors : {};

  function resetForm() {
    setName("");
    setAddress("");
    setLogoUrl("");
    setHasSubmitted(false);
    setError(null);
    setLogoError(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function handleOpenChange(nextOpen: boolean) {
    if (submittingRef.current || submitting || uploading) return;
    if (!nextOpen) resetForm();
    if (controlledOpen === undefined) setInternalOpen(nextOpen);
    onOpenChange?.(nextOpen);
  }

  function closeAfterSuccess() {
    resetForm();
    if (controlledOpen === undefined) setInternalOpen(false);
    onOpenChange?.(false);
  }

  async function handleLogoChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setUploading(true);
    setError(null);
    setLogoError(null);
    try {
      setLogoUrl(await uploadProductImage(file));
      toast.success("店铺 Logo 已上传");
    } catch (caught) {
      const message =
        caught instanceof Error ? caught.message : "图片上传失败";
      setLogoError(message);
      toast.error(message);
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current || submitting || uploading) return;

    setHasSubmitted(true);
    if (!fieldValidation.ok) {
      if (fieldValidation.errors.name) nameInputRef.current?.focus();
      else addressInputRef.current?.focus();
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setError(null);
    try {
      const store = await createStore(
        {
          ...fieldValidation.fields,
          logoUrl,
          themeColor: STORE_THEME_COLOR,
        },
        serviceOptions,
      );
      toast.success("店铺已创建");
      closeAfterSuccess();
      const nextPath = resolveStoreCreateReturnPath(
        returnTo,
        store.id,
        window.location.origin,
      );
      const currentPath = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      if (nextPath === currentPath) {
        router.refresh();
      } else if (
        new URL(nextPath, window.location.origin).pathname ===
        window.location.pathname
      ) {
        router.replace(nextPath);
      } else {
        router.push(nextPath);
      }
    } catch (caught) {
      setError(
        caught instanceof ValidationError
          ? caught.message
          : "创建失败，请稍后再试",
      );
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  const busy = submitting || uploading;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      {children ? <DialogTrigger asChild>{children}</DialogTrigger> : null}
      <DialogContent
        className="flex max-h-[85dvh] flex-col overflow-hidden sm:max-w-lg"
        showCloseButton={!busy}
      >
        <DialogHeader className="shrink-0">
          <DialogTitle>创建店铺</DialogTitle>
          <DialogDescription className="sr-only">
            填写并保存店铺资料
          </DialogDescription>
        </DialogHeader>

        <form
          id="desktop-store-create-dialog-form"
          className="min-h-0 flex-1 overflow-y-auto pr-1"
          noValidate
          onSubmit={handleSubmit}
        >
          <FieldGroup>
            <Field data-invalid={Boolean(logoError)}>
              <FieldLabel>店铺 Logo</FieldLabel>
              <div className="flex items-center gap-4">
                <Avatar className="size-20 rounded-lg border">
                  <AvatarImage src={logoUrl} alt="店铺 Logo 预览" />
                  <AvatarFallback className="rounded-lg">
                    <RiStore2Line className="size-7" aria-hidden="true" />
                  </AvatarFallback>
                </Avatar>
                <div
                  role="group"
                  aria-label="店铺 Logo 操作"
                  className="flex min-w-0 flex-wrap items-center gap-2"
                >
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    {uploading ? (
                      <Spinner data-icon="inline-start" />
                    ) : (
                      <RiUpload2Line
                        data-icon="inline-start"
                        aria-hidden="true"
                      />
                    )}
                    {logoUrl ? "更换 Logo" : "上传 Logo"}
                  </Button>
                  {logoUrl ? (
                    <Button
                      type="button"
                      variant="destructive"
                      size="icon"
                      aria-label="移除店铺 Logo"
                      title="移除 Logo"
                      disabled={busy}
                      onClick={() => {
                        setLogoUrl("");
                        setLogoError(null);
                      }}
                    >
                      <RiDeleteBinLine aria-hidden="true" />
                    </Button>
                  ) : null}
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  disabled={busy}
                  onChange={handleLogoChange}
                />
              </div>
              {logoError ? (
                <FieldError role="alert">{logoError}</FieldError>
              ) : null}
            </Field>

            <Field data-invalid={Boolean(fieldErrors.name)}>
              <FieldLabel htmlFor="desktop-dialog-store-name">
                店铺名称
              </FieldLabel>
              <Input
                ref={nameInputRef}
                id="desktop-dialog-store-name"
                value={name}
                maxLength={100}
                autoComplete="organization"
                disabled={busy}
                aria-required="true"
                aria-invalid={Boolean(fieldErrors.name)}
                aria-describedby={
                  fieldErrors.name
                    ? "desktop-dialog-store-name-error"
                    : undefined
                }
                onChange={(event) => setName(event.target.value)}
              />
              <FieldError id="desktop-dialog-store-name-error">
                {fieldErrors.name ? "请输入店铺名称" : null}
              </FieldError>
            </Field>

            <Field data-invalid={Boolean(fieldErrors.address)}>
              <FieldLabel htmlFor="desktop-dialog-store-address">
                店铺地址
              </FieldLabel>
              <Textarea
                ref={addressInputRef}
                id="desktop-dialog-store-address"
                value={address}
                maxLength={200}
                rows={3}
                autoComplete="street-address"
                disabled={busy}
                aria-required="true"
                aria-invalid={Boolean(fieldErrors.address)}
                aria-describedby={
                  fieldErrors.address
                    ? "desktop-dialog-store-address-error"
                    : undefined
                }
                onChange={(event) => setAddress(event.target.value)}
              />
              <FieldError id="desktop-dialog-store-address-error">
                {fieldErrors.address ? "请输入店铺地址" : null}
              </FieldError>
            </Field>

            {error ? (
              <Alert variant="destructive">
                <AlertTitle>店铺创建失败</AlertTitle>
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            ) : null}
          </FieldGroup>
        </form>

        <DialogFooter className="shrink-0">
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() => handleOpenChange(false)}
          >
            取消
          </Button>
          <Button
            type="submit"
            form="desktop-store-create-dialog-form"
            disabled={busy}
          >
            {submitting ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <RiCheckboxCircleLine
                data-icon="inline-start"
                aria-hidden="true"
              />
            )}
            {submitting ? "正在创建" : "创建店铺"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
