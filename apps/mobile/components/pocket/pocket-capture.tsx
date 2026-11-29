"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "@/components/mobile-link";
import { RiDeleteBinLine, RiSearchLine, RiUploadLine } from "@remixicon/react";
import {
  addPocketPhotos,
  getPocket,
  getPocketCapabilities,
  getPocketJob,
  retryPocketJob,
  startPocketRecognition,
  type PocketJob,
  type PocketDetail,
} from "@sast-shop/api";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card";
import { Empty } from "@workspace/ui/components/empty";
import {
  FieldDescription,
  FieldGroup,
  FieldLegend,
  FieldSet,
} from "@workspace/ui/components/field";
import { Spinner } from "@workspace/ui/components/spinner";
import { TextHighlight } from "@workspace/ui/components/text-highlight";
import {
  pocketJobError,
  pocketJobFinished,
  pocketMoney,
  pocketStatusLabel,
} from "@/lib/pocket";
import { uploadPocketPhoto, type PocketUpload } from "@/lib/pocket-upload";
import { BrandIllustration } from "../brand-illustration";
import { PocketPhotoDeleteDialog } from "./photo-delete-dialog";
import { ManagedImage } from "../managed-image";
import { MobileFixedFooter } from "../mobile-fixed-footer";
import { MobileHeaderActions } from "../mobile-header-actions";
import { PocketMembersDrawer } from "./members-drawer";
import { PocketPhotoPicker, type SelectedPocketPhoto } from "./photo-picker";
import {
  PocketConsent,
  PocketError,
  PocketHeading,
  PocketInlineError,
  PocketJobProgress,
  PocketLoading,
  PocketNotice,
  usePocketAction,
  usePocketOptions,
  usePocketPolling,
  usePocketResource,
} from "./shared";

export function PocketCapture({ pocketId }: { pocketId: string }) {
  const options = usePocketOptions();
  const detail = usePocketResource(
    useCallback(() => getPocket(pocketId, options), [pocketId, options]),
  );
  usePocketPolling(detail.refresh, false);
  const current = detail.data?.pocket.id === pocketId ? detail.data : null;
  if (!current)
    return (
      <div className="flex flex-col gap-4 pt-4 pb-0">
        <PocketHeading title="选择分摊人" />
        <PocketError message={detail.error} retry={detail.refresh} />
        {!detail.error ? <PocketLoading /> : null}
      </div>
    );
  return (
    <PocketCaptureContent
      key={`${pocketId}:${current.pocket.lifecycleRound ?? "1"}`}
      pocketId={pocketId}
      detail={detail}
      current={current}
    />
  );
}
function PocketCaptureContent({
  pocketId,
  detail,
  current,
}: {
  pocketId: string;
  detail: ReturnType<typeof usePocketResource<PocketDetail>>;
  current: PocketDetail;
}) {
  const options = usePocketOptions();
  const [deletingPhoto, setDeletingPhoto] = useState<string | null>(null);
  const capabilities = usePocketResource(
    useCallback(() => getPocketCapabilities(options), [options]),
  );
  const [photos, setPhotos] = useState<SelectedPocketPhoto[]>([]);
  const [consented, setConsented] = useState(false);
  const [album, setAlbum] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
  const [job, setJob] = useState<PocketJob | null>(null);
  const [progress, setProgress] = useState("");
  const uploads = useRef(new Map<string, PocketUpload>());
  const action = usePocketAction({
    reconcile: async () => Boolean(await detail.refreshFresh()),
  });
  const refreshDetail = detail.refresh;
  const completed = useCallback(() => {
    refreshDetail();
    setMembersOpen(true);
  }, [refreshDetail]);
  if (!current.isOwner || current.pocket.status !== "draft")
    return (
      <div className="flex min-w-0 flex-1 flex-col gap-4 pt-4 pb-0">
        <PocketHeading title="选择分摊人" />
        <Empty
          className="flex-1"
          illustration={<BrandIllustration name="pocket" size={112} />}
          title={
            current.isOwner
              ? `活动${pocketStatusLabel(current.pocket.status)}`
              : "仅发起人可操作"
          }
          description={
            current.isOwner
              ? "当前状态无法修改分摊名单"
              : "仅发起人可修改名单和上传合照"
          }
          action={
            <Button asChild variant="outline" size="touch">
              <Link href={`/pocket/${pocketId}`}>查看活动</Link>
            </Button>
          }
        />
      </div>
    );
  const activeJob =
    (job && !pocketJobFinished(job.status) ? job : null) ??
    current.jobs.find(
      (item) => item.kind === "recognize" && !pocketJobFinished(item.status),
    ) ??
    job;
  const caps = capabilities.data;
  const canUpload = Boolean(
    caps?.photoUploadAvailable && caps.photoConsentVersion,
  );

  async function upload() {
    if (!caps || !current || !consented) return;
    await action.run(
      `upload:${photos.map((photo) => photo.id).join(",")}:${current.pocket.revision}:${album}`,
      async (requestId) => {
        try {
          const uploadIds: string[] = [];
          for (let index = 0; index < photos.length; index++) {
            const selected = photos[index]!;
            setProgress(`正在上传 ${index + 1} / ${photos.length} 张`);
            let uploaded = uploads.current.get(selected.id);
            if (!uploaded || Date.parse(uploaded.expiresAt) <= Date.now()) {
              uploaded = await uploadPocketPhoto(selected.file, {
                purpose: "group_photo",
                pocketId,
                consentVersion: caps.photoConsentVersion,
                requestId: uploaded ? crypto.randomUUID() : selected.id,
              });
              uploads.current.set(selected.id, uploaded);
            }
            uploadIds.push(uploaded.uploadId);
          }
          const result = await addPocketPhotos(
            {
              pocketId,
              uploadIds,
              retentionMode: album ? "keepsake" : "temporary",
              captureAuthorizationVersion: caps.photoConsentVersion,
              expectedRevision: current.pocket.revision,
              lifecycleRound: current.pocket.lifecycleRound,
              requestId,
            },
            options,
          );
          setPhotos([]);
          detail.setData(await getPocket(pocketId, options));
          if (caps.faceRecognitionAvailable) {
            const recognition = await startPocketRecognition(
              {
                pocketId,
                lifecycleRound: current.pocket.lifecycleRound,
                photoIds: result.photos
                  .filter(
                    (photo) =>
                      !current.photos.some(
                        (existing) => existing.id === photo.id,
                      ),
                  )
                  .map((photo) => photo.id),
                requestId,
              },
              options,
            );
            setJob(recognition);
          } else setMembersOpen(true);
        } finally {
          setProgress("");
        }
      },
    );
  }
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-4 pt-4 pb-0">
      <MobileHeaderActions>
        <Button asChild variant="text" size="touch" className="px-2">
          <Link href={`/pocket/${pocketId}`}>活动详情</Link>
        </Button>
      </MobileHeaderActions>
      <PocketHeading title="选择分摊人" />
      {!canUpload ? (
        <PocketNotice>
          {capabilities.error ||
            (caps ? "合照功能暂未开放" : "正在检查合照服务")}
        </PocketNotice>
      ) : null}
      <Card aria-label="聚餐信息">
        <CardHeader className="gap-1 p-4 pb-2">
          <CardTitle className="break-words text-base leading-6">
            {current.pocket.title || "Pocket"}
          </CardTitle>
        </CardHeader>
        <CardContent className="flex items-center justify-between gap-3 px-4 pb-4 text-sm">
          <span className="text-muted-foreground">总金额</span>
          <span className="shrink-0 font-semibold tabular-nums text-primary">
            {pocketMoney(current.pocket.totalCents)}
          </span>
        </CardContent>
      </Card>
      <PocketError message={detail.error} retry={detail.refresh} />
      <PocketInlineError
        message={action.error}
        retry={action.pending ? action.recover : undefined}
      />
      {canUpload ? (
        <>
          <FieldSet className="gap-3 border-t pt-4">
            <FieldLegend variant="label" className="mb-0">
              合照选人
            </FieldLegend>
            <FieldDescription className="leading-6">
              合照私密保存，腾讯云仅匹配已授权人脸，结果需核对。请先
              <TextHighlight>征得入镜者同意</TextHighlight>，并
              <TextHighlight>裁剪或遮挡旁人</TextHighlight>
            </FieldDescription>
            <FieldGroup className="gap-1">
              <PocketConsent
                checked={consented}
                onChange={setConsented}
                disabled={action.busy}
              >
                <span className="inline-flex flex-wrap items-center gap-1.5">
                  <Badge variant="attention">必选</Badge>
                  <span>入镜者均已知情同意用合照识别选人</span>
                </span>
              </PocketConsent>
              <div className="flex flex-col gap-0.5">
                <PocketConsent
                  checked={album}
                  onChange={setAlbum}
                  disabled={action.busy}
                >
                  <span className="inline-flex flex-wrap items-center gap-1.5">
                    <Badge variant="neutral">选填</Badge>
                    <span>保留为聚餐合照，仅同意访问的成员可查看</span>
                  </span>
                </PocketConsent>
                <p className="pl-7 text-xs leading-5 text-muted-foreground">
                  勾选后保留 30 天，不勾选 24 小时后自动删除
                </p>
              </div>
            </FieldGroup>
          </FieldSet>
          <PocketPhotoPicker
            photos={photos}
            onChange={setPhotos}
            disabled={action.busy}
            maxPhotos={Math.max(
              0,
              (caps?.maxPhotos ?? 10) - current.photos.length,
            )}
          />
          {!consented ? (
            <p className="text-xs leading-5 text-muted-foreground">
              请先勾选上方知情同意后再上传合照
            </p>
          ) : null}
          {progress ? (
            <p
              role="status"
              className="text-center text-sm tabular-nums text-muted-foreground"
            >
              {progress}
            </p>
          ) : null}
        </>
      ) : null}
      {activeJob ? (
        <RecognitionProgress
          jobId={activeJob.id}
          onCompleted={completed}
          onUpdate={setJob}
        />
      ) : null}
      {current.photos.length ? (
        <section className="flex min-w-0 flex-col gap-3">
          <h2 className="text-sm font-semibold tabular-nums">
            已上传 {current.photos.length} 张
          </h2>
          <div className="grid grid-cols-2 gap-3">
            {current.photos.map((photo, index) => (
              <div key={photo.id} className="flex min-w-0 flex-col gap-1.5">
                <div className="relative">
                  <ManagedImage
                    src={photo.previewUrl}
                    preview
                    sizes="(max-width: 640px) calc((100vw - 44px) / 2), 356px"
                    alt={`聚餐合照 ${index + 1}`}
                    className="aspect-[4/3] rounded-lg"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    className="absolute right-2 top-2 size-7 rounded-full bg-black/65 text-white backdrop-blur-[2px] hover:bg-black/80 hover:text-white active:bg-black/80 after:absolute after:-inset-2 md:size-7 [&_svg]:size-3.5"
                    aria-label={`删除合照 ${index + 1}`}
                    disabled={action.busy}
                    onClick={() => setDeletingPhoto(photo.id)}
                  >
                    <RiDeleteBinLine />
                  </Button>
                </div>
                <p className="text-xs leading-5 tabular-nums text-muted-foreground">
                  {photo.detectedFaceCount > 0
                    ? `检测到 ${photo.detectedFaceCount} 张人脸`
                    : "等待识别"}
                </p>
                {photo.errorCode ? (
                  <p className="text-xs leading-5 text-destructive">
                    {pocketJobError(photo.errorCode)}
                  </p>
                ) : null}
              </div>
            ))}
          </div>
          {caps?.faceRecognitionAvailable ? (
            <Button
              variant="outline"
              size="touch"
              className="w-full"
              disabled={
                action.busy ||
                Boolean(activeJob && !pocketJobFinished(activeJob.status))
              }
              onClick={() =>
                void action.run(
                  `recognize:${current.photos.map((photo) => photo.id).join(",")}`,
                  async (requestId) => {
                    setJob(
                      await startPocketRecognition(
                        {
                          pocketId,
                          lifecycleRound: current.pocket.lifecycleRound,
                          photoIds: current.photos.map((photo) => photo.id),
                          requestId,
                        },
                        options,
                      ),
                    );
                  },
                )
              }
            >
              重新识别
            </Button>
          ) : null}
        </section>
      ) : null}
      <MobileFixedFooter>
        <Button
          variant={canUpload ? "outline" : "default"}
          size="touch"
          className="min-w-0 flex-1"
          disabled={action.busy || Boolean(detail.error)}
          onClick={() => setMembersOpen(true)}
        >
          <RiSearchLine data-icon="inline-start" />
          {current.members.length > 0 ? "查看名单" : "手动选人"}
        </Button>
        {canUpload ? (
          <Button
            size="touch"
            className="min-w-0 flex-1"
            disabled={action.busy || !consented || !photos.length}
            onClick={() => void upload()}
          >
            {action.busy ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <RiUploadLine data-icon="inline-start" />
            )}
            {caps?.faceRecognitionAvailable ? "上传并识别" : "上传合照"}
          </Button>
        ) : null}
      </MobileFixedFooter>
      {deletingPhoto ? (
        <PocketPhotoDeleteDialog
          lifecycleRound={current.pocket.lifecycleRound}
          pocketId={pocketId}
          photoId={deletingPhoto}
          onClose={() => setDeletingPhoto(null)}
          onDeleted={() => {
            void detail.refreshFresh();
          }}
        />
      ) : null}
      {membersOpen ? (
        <PocketMembersDrawer
          detail={current}
          onClose={() => setMembersOpen(false)}
          onChanged={detail.refresh}
        />
      ) : null}
    </div>
  );
}

function RecognitionProgress({
  jobId,
  onCompleted,
  onUpdate,
}: {
  jobId: string;
  onCompleted: () => void;
  onUpdate: (job: PocketJob) => void;
}) {
  const options = usePocketOptions();
  const result = usePocketResource(
    useCallback(() => getPocketJob(jobId, options), [jobId, options]),
  );
  const action = usePocketAction();
  const notified = useRef("");
  usePocketPolling(
    result.refresh,
    !result.data || !pocketJobFinished(result.data.status),
  );
  useEffect(() => {
    const updated = result.data;
    if (!updated) return;
    const timer = window.setTimeout(() => {
      onUpdate(updated);
      if (
        ["succeeded", "completed"].includes(updated.status) &&
        notified.current !== updated.id
      ) {
        notified.current = updated.id;
        onCompleted();
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [result.data, onCompleted, onUpdate]);
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <PocketError
        message={result.error || action.error}
        retry={action.pending ? action.recover : result.refresh}
      />
      {result.data ? (
        <PocketJobProgress
          job={result.data}
          busy={action.busy}
          retry={() =>
            void action.run(`retry:${jobId}`, async (requestId) => {
              result.setData(
                await retryPocketJob(
                  {
                    jobId,
                    lifecycleRound: result.data?.lifecycleRound,
                    requestId,
                  },
                  options,
                ),
              );
            })
          }
        />
      ) : !result.error ? (
        <div
          role="status"
          className="flex items-center gap-2 text-sm text-muted-foreground"
        >
          <Spinner />
          正在加载识别进度
        </div>
      ) : null}
    </div>
  );
}
