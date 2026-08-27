import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { startLogin } from "@/const";
import { trpc } from "@/lib/trpc";
import { createDefaultEditPlan, editPlanSchema, serializeEditPlan, type EditPlan } from "@shared/editPlan";
import {
  AlertCircle,
  AudioLines,
  Check,
  ChevronDown,
  CircleCheckBig,
  Clapperboard,
  FileJson,
  FolderPlus,
  Frame,
  Layers3,
  Loader2,
  MonitorPlay,
  MoreHorizontal,
  Pause,
  Play,
  RefreshCw,
  Sparkles,
  WandSparkles,
} from "lucide-react";
import { type ChangeEvent, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

const previewImage = "/manus-storage/wildlife-reel-preview_0d6bfe4d.jpg";

const providerLabels = { gemini: "Gemini", claude: "Claude", gpt: "GPT" } as const;
const compositionLabels = { remotion: "Remotion", hyperframes: "HyperFrames" } as const;
type UploadEvent = { id: string; name: string; kind: "footage" | "voiceover"; status: "preparing" | "uploading" | "complete" | "failed"; message?: string };

function getUploadAuthorization(): Record<string, string> {
  try {
    const raw = sessionStorage.getItem("manus-cookie");
    const token = raw?.split(";").find((value) => value.trim().startsWith("manus-cookie="))?.trim().slice("manus-cookie=".length);
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}

async function uploadMediaThroughApp(file: File, projectId: number, kind: "footage" | "voiceover") {
  const response = await fetch(`/api/media-upload?projectId=${projectId}&kind=${kind}`, {
    method: "POST",
    headers: { ...getUploadAuthorization(), "Content-Type": file.type || (kind === "footage" ? "video/mp4" : "audio/mpeg"), "X-Upload-Filename": file.name },
    credentials: "include",
    body: file,
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => null) as { error?: string } | null;
    throw new Error(payload?.error || `อัปโหลดไม่สำเร็จ (${response.status})`);
  }
  return response.json() as Promise<{ key: string; storageUrl: string }>;
}

function formatTime(milliseconds: number) {
  const seconds = Math.floor(milliseconds / 1000);
  return `00:${String(seconds).padStart(2, "0")}`;
}

function SegmentTrack({ plan, selectedId, onSelect }: { plan: EditPlan; selectedId: string; onSelect: (id: string) => void }) {
  return (
    <div className="relative mt-4 h-28 overflow-hidden rounded-xl border border-white/10 bg-[#0a0d13] px-4 pt-8">
      <div className="absolute inset-x-4 top-3 flex justify-between font-mono-ui text-[10px] text-slate-500">
        {[0, 7, 14, 21, 28].map((point) => <span key={point}>{`00:${String(point).padStart(2, "0")}`}</span>)}
      </div>
      <div className="flex h-12 overflow-hidden rounded-lg border border-white/5 bg-white/[.025]">
        {plan.segments.map((segment) => {
          const ratio = (segment.durationMs / plan.durationMs) * 100;
          const label = segment.kind === "title_card" ? "TITLE" : segment.source?.label.split(" / ")[0] || "SHOT";
          return (
            <button
              key={segment.id}
              onClick={() => onSelect(segment.id)}
              style={{ width: `${ratio}%` }}
              className={`group relative border-r border-[#0a0d13] px-2 py-2 text-left last:border-r-0 ${segment.kind === "title_card" ? "bg-amber-300/75 text-slate-950" : "bg-emerald-300/65 text-slate-950"} ${selectedId === segment.id ? "ring-2 ring-inset ring-white/90" : "opacity-85 hover:opacity-100"}`}
            >
              <p className="truncate text-[10px] font-bold tracking-[.08em]">{label}</p>
              <p className="mt-0.5 hidden truncate font-mono-ui text-[9px] opacity-80 sm:block">{(segment.durationMs / 1000).toFixed(1)} sec</p>
            </button>
          );
        })}
      </div>
      <div className="absolute bottom-3 left-[31%] top-7 w-px bg-white shadow-[0_0_12px_2px_rgba(255,255,255,.65)]">
        <div className="-ml-1.5 -mt-1.5 h-3 w-3 rounded-full border-2 border-[#10131b] bg-white" />
      </div>
      <div className="mt-2 flex justify-between font-mono-ui text-[10px] text-slate-500">
        <span>VOICEOVER / narration_master.wav</span>
        <span>{formatTime(plan.durationMs)}</span>
      </div>
    </div>
  );
}

function UploadActivity({ items }: { items: UploadEvent[] }) {
  if (!items.length) return null;
  return <div className="mt-3 space-y-1.5 border-t border-white/8 pt-3">{items.map((item) => <div key={item.id} className="flex items-center gap-2 rounded-md bg-white/[.025] px-2 py-1.5"><span className={`h-1.5 w-1.5 shrink-0 rounded-full ${item.status === "complete" ? "bg-emerald-300" : item.status === "failed" ? "bg-rose-300" : "bg-amber-300"}`} /><span className="min-w-0 flex-1 truncate text-[10px] text-slate-300">{item.name}</span><span className={`max-w-24 truncate font-mono-ui text-[9px] ${item.status === "failed" ? "text-rose-300" : item.status === "complete" ? "text-emerald-200" : "text-amber-200"}`}>{item.message || item.status.toUpperCase()}</span></div>)}</div>;
}

function VoiceoverDropZone({ isDragging, disabled, onBrowse, onDrop, onDragChange }: { isDragging: boolean; disabled: boolean; onBrowse: () => void; onDrop: (file: File) => void; onDragChange: (dragging: boolean) => void }) {
  return <div role="button" tabIndex={0} onClick={onBrowse} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") onBrowse(); }} onDragOver={(event) => { event.preventDefault(); onDragChange(true); }} onDragLeave={() => onDragChange(false)} onDrop={(event) => { event.preventDefault(); onDragChange(false); const file = event.dataTransfer.files[0]; if (file) onDrop(file); }} className={`mt-3 flex cursor-pointer items-center justify-between rounded-lg border border-dashed px-3 py-2 transition ${isDragging ? "border-violet-300 bg-violet-300/[.10]" : "border-violet-300/20 bg-violet-300/[.035] hover:border-violet-300/45"} ${disabled ? "pointer-events-none opacity-50" : ""}`}><span className="text-[10px] text-violet-100">ลากเสียงพากมาวาง หรือคลิกเพื่อเลือก</span><span className="font-mono-ui text-[9px] text-violet-300">WAV · MP3 · M4A</span></div>;
}

function SourceCard({ label, detail, active = false, onClick, actionLabel, onAction }: { label: string; detail: string; active?: boolean; onClick?: () => void; actionLabel?: string; onAction?: () => void }) {
  return (
    <div role={onClick ? "button" : undefined} tabIndex={onClick ? 0 : undefined} onClick={onClick} onKeyDown={(event) => { if (onClick && (event.key === "Enter" || event.key === " ")) onClick(); }} className={`group flex w-full items-center gap-3 rounded-xl border p-2 text-left transition-all duration-200 ${active ? "border-emerald-300/40 bg-emerald-300/[.08]" : "border-white/7 bg-white/[.025] hover:border-white/15 hover:bg-white/[.05]"}`}>
      <div className="relative h-11 w-9 shrink-0 overflow-hidden rounded-md bg-slate-800">
        <img src={previewImage} alt="ภาพตัวอย่างช็อตสัตว์" className="h-full w-full object-cover opacity-80" />
        {active && <span className="absolute inset-0 grid place-items-center bg-emerald-400/20"><Play className="h-3 w-3 fill-white text-white" /></span>}
      </div>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs font-medium text-slate-100">{label}</span>
        <span className="mt-0.5 block font-mono-ui text-[10px] text-slate-500">{detail}</span>
      </span>
      {actionLabel ? onAction ? <button type="button" onClick={(event) => { event.stopPropagation(); onAction(); }} className="shrink-0 rounded border border-emerald-300/20 bg-emerald-300/10 px-1.5 py-1 font-mono-ui text-[8px] tracking-[.06em] text-emerald-200 transition hover:bg-emerald-300/20">{actionLabel}</button> : <span className="shrink-0 rounded border border-emerald-300/15 bg-emerald-300/[.06] px-1.5 py-1 font-mono-ui text-[8px] tracking-[.06em] text-emerald-200">{actionLabel}</span> : <MoreHorizontal className="h-4 w-4 shrink-0 text-slate-600 group-hover:text-slate-300" />}
    </div>
  );
}

export default function Home() {
  const { user, isAuthenticated } = useAuth();
  const [plan, setPlan] = useState<EditPlan>(() => createDefaultEditPlan());
  const [edlText, setEdlText] = useState(() => serializeEditPlan(createDefaultEditPlan()));
  const [title, setTitle] = useState("Wild Moments · Batch 04");
  const [provider, setProvider] = useState<keyof typeof providerLabels>("gemini");
  const [compositionMode, setCompositionMode] = useState<keyof typeof compositionLabels>("remotion");
  const [selectedSegmentId, setSelectedSegmentId] = useState("shot-02");
  const [validationMessage, setValidationMessage] = useState("พร้อมอนุมัติสำหรับการเรนเดอร์");
  const [projectId, setProjectId] = useState<number | null>(null);
  const [queued, setQueued] = useState(false);
  const [uniquenessThreshold, setUniquenessThreshold] = useState(65);
  const [isUploadingFootage, setIsUploadingFootage] = useState(false);
  const [isFootageDragging, setIsFootageDragging] = useState(false);
  const [isUploadingVoiceover, setIsUploadingVoiceover] = useState(false);
  const [isVoiceoverDragging, setIsVoiceoverDragging] = useState(false);
  const [uploadEvents, setUploadEvents] = useState<UploadEvent[]>([]);
  const [analyzingFootageId, setAnalyzingFootageId] = useState<number | null>(null);
  const [activeBatchId, setActiveBatchId] = useState<number | null>(null);
  const [activeCandidateId, setActiveCandidateId] = useState<number | null>(null);
  const [creativeProviderId, setCreativeProviderId] = useState<number | null>(null);
  const footageInputRef = useRef<HTMLInputElement>(null);
  const voiceoverInputRef = useRef<HTMLInputElement>(null);
  const utils = trpc.useUtils();
  const projectList = trpc.reels.list.useQuery(undefined, { enabled: isAuthenticated });
  const rendererStatus = trpc.renderer.status.useQuery(undefined, { enabled: isAuthenticated, refetchInterval: 10_000 });
  const renderJobs = trpc.reels.renderJobs.useQuery(
    { id: projectId ?? 0 },
    { enabled: isAuthenticated && projectId !== null, refetchInterval: 4000 },
  );
  const footageList = trpc.reels.footage.useQuery(
    { id: projectId ?? 0 },
    { enabled: isAuthenticated && projectId !== null },
  );
  const voiceoverList = trpc.reels.voiceovers.useQuery(
    { id: projectId ?? 0 },
    { enabled: isAuthenticated && projectId !== null },
  );
  const batchList = trpc.reels.batches.useQuery(
    { id: projectId ?? 0 },
    { enabled: isAuthenticated && projectId !== null },
  );
  const configuredProviders = trpc.reels.providerConfigs.useQuery(undefined, { enabled: isAuthenticated });
  const candidateQueryInput = useMemo(() => ({ projectId: projectId ?? 0, batchId: activeBatchId ?? 0 }), [projectId, activeBatchId]);
  const candidateList = trpc.reels.batchCandidates.useQuery(candidateQueryInput, { enabled: isAuthenticated && projectId !== null && activeBatchId !== null });
  const createProject = trpc.reels.create.useMutation();
  const updateEditPlan = trpc.reels.updateEditPlan.useMutation();
  const queueRender = trpc.reels.queueRender.useMutation();
  const createBatch = trpc.reels.createBatch.useMutation();
  const planBatchCandidates = trpc.reels.planBatchCandidates.useMutation();
  const updateBatchCandidate = trpc.reels.updateBatchCandidate.useMutation();
  const registerFootage = trpc.reels.registerFootage.useMutation();
  const analyzeFootage = trpc.reels.analyzeFootage.useMutation();
  const registerVoiceover = trpc.reels.registerVoiceover.useMutation();

  useEffect(() => {
    const storedProject = projectList.data?.[0];
    if (!storedProject || projectId) return;
    loadProject(storedProject);
  }, [projectId, projectList.data]);

  const latestRender = renderJobs.data?.[0];
  const renderState = latestRender?.status ?? (queued ? "queued" : undefined);
  const renderProgress = latestRender?.progress ?? (queued ? 18 : 0);
  const status = useMemo(() => {
    if (renderState === "complete") return "เรนเดอร์เสร็จแล้ว";
    if (renderState === "failed") return "เรนเดอร์ไม่สำเร็จ";
    if (renderState === "queued" || renderState === "rendering") return "กำลังรอเรนเดอร์";
    return validationMessage.includes("ไม่") ? "ต้องตรวจสอบ" : "ร่างพร้อมอนุมัติ";
  }, [renderState, validationMessage]);
  const selectedSegment = plan.segments.find((segment) => segment.id === selectedSegmentId) ?? plan.segments[0]!;
  const hasFootageSegments = plan.segments.some((segment) => segment.kind === "shot");

  function updateUploadEvent(id: string, patch: Partial<UploadEvent>) {
    setUploadEvents((current) => current.map((event) => event.id === id ? { ...event, ...patch } : event));
  }

  function selectCompositionMode(nextMode: keyof typeof compositionLabels) {
    if (nextMode === "hyperframes" && hasFootageSegments) {
      toast.error("โปรเจกต์ที่มี footage ต้องใช้ Remotion + FFmpeg", {
        description: "HyperFrames แบบ local/free ใช้เฉพาะ title card และ motion graphic HTML/CSS/GSAP ที่ไม่มี source footage",
      });
      return;
    }
    setCompositionMode(nextMode);
  }

  function loadProject(project: { id: number; title: string; edlJson: string; analysisProvider: keyof typeof providerLabels; compositionMode: keyof typeof compositionLabels; status: string }) {
    try {
      const parsed = editPlanSchema.safeParse(JSON.parse(project.edlJson));
      if (!parsed.success) throw new Error("invalid plan");
      setProjectId(project.id);
      setTitle(project.title);
      setProvider(project.analysisProvider);
      setCompositionMode(project.compositionMode);
      setPlan(parsed.data);
      setEdlText(serializeEditPlan(parsed.data));
      setSelectedSegmentId(parsed.data.segments[0]?.id ?? "");
      setQueued(project.status === "rendering");
      setActiveBatchId(null);
      setActiveCandidateId(null);
      setValidationMessage("EDL ถูกต้อง พร้อมอนุมัติสำหรับการเรนเดอร์");
    } catch {
      toast.error("เปิดโปรเจกต์นี้ไม่ได้ เพราะ EDL ไม่สมบูรณ์");
    }
  }

  function createNewProject() {
    const newPlan = createDefaultEditPlan();
    setProjectId(null);
    setTitle("Untitled Reels · New Batch");
    setProvider("gemini");
    setCompositionMode("remotion");
    setPlan(newPlan);
    setEdlText(serializeEditPlan(newPlan));
    setSelectedSegmentId(newPlan.segments[0]!.id);
    setQueued(false);
    setActiveBatchId(null);
    setActiveCandidateId(null);
    setValidationMessage("แผนใหม่พร้อมแก้ไขและบันทึก");
    toast.success("สร้างพื้นที่สำหรับแบตช์ใหม่แล้ว");
  }

  function createProductionBatch(requestedCount: number) {
    if (!projectId) {
      toast.error("บันทึกโปรเจกต์และ EDL ก่อนเริ่ม batch production");
      return;
    }
    const activeProjectId = projectId;
    createBatch.mutate({ projectId: activeProjectId, requestedCount, uniquenessThreshold }, {
      onSuccess: (batch) => {
        setActiveBatchId(batch.id);
        planBatchCandidates.mutate({ projectId: activeProjectId, batchId: batch.id, providerConfigId: creativeProviderId ?? undefined }, {
          onSuccess: (result) => {
            void utils.reels.batches.invalidate({ id: activeProjectId });
            void utils.reels.batchCandidates.invalidate({ projectId: activeProjectId, batchId: batch.id });
            toast.success(`สร้าง candidate EDL ได้ ${result.accepted}/${result.requested} คลิป`, { description: result.rejected ? `คัดออก ${result.rejected} คลิปที่ซ้ำเกินเกณฑ์` : "ผ่าน uniqueness gate ทุกคลิป" });
          },
          onError: (error) => {
            void utils.reels.batches.invalidate({ id: activeProjectId });
            toast.error("ยังสร้าง candidate EDL ไม่ได้", { description: error.message });
          },
        });
      },
      onError: (error) => toast.error("สร้าง batch ไม่สำเร็จ", { description: error.message }),
    });
  }

  async function readVideoMetadata(file: File) {
    return new Promise<{ durationMs: number; width: number; height: number }>((resolve, reject) => {
      const preview = document.createElement("video");
      const objectUrl = URL.createObjectURL(file);
      preview.preload = "metadata";
      preview.onloadedmetadata = () => {
        URL.revokeObjectURL(objectUrl);
        resolve({ durationMs: Math.round(preview.duration * 1000), width: preview.videoWidth, height: preview.videoHeight });
      };
      preview.onerror = () => { URL.revokeObjectURL(objectUrl); reject(new Error("ไม่สามารถอ่าน metadata ของวิดีโอได้")); };
      preview.src = objectUrl;
    });
  }

  async function uploadFootageFiles(files: File[]) {
    if (!files.length) return;
    if (!isAuthenticated) { toast.message("เข้าสู่ระบบก่อนอัปโหลด footage"); return; }
    setIsUploadingFootage(true);
    try {
      const activeProjectId = projectId ?? await persistPlan(plan);
      for (const file of files) {
        const eventId = crypto.randomUUID();
        const uploadEvent: UploadEvent = { id: eventId, name: file.name, kind: "footage", status: "preparing" };
        setUploadEvents((current) => [uploadEvent, ...current].slice(0, 6));
        try {
          if (!file.type.startsWith("video/")) throw new Error("ไม่ใช่ไฟล์วิดีโอ");
          const metadata = await readVideoMetadata(file);
          updateUploadEvent(eventId, { status: "uploading", message: "กำลังส่งไฟล์ไปยัง library" });
          const target = await uploadMediaThroughApp(file, activeProjectId, "footage");
          await registerFootage.mutateAsync({ projectId: activeProjectId, filename: file.name, storageKey: target.key, storageUrl: target.storageUrl, ...metadata });
          updateUploadEvent(eventId, { status: "complete", message: "เพิ่มใน Footage Library แล้ว" });
        } catch (error) {
          updateUploadEvent(eventId, { status: "failed", message: error instanceof Error ? error.message : "อัปโหลดไม่สำเร็จ" });
        }
      }
      await utils.reels.footage.invalidate({ id: activeProjectId });
      await utils.reels.list.invalidate();
      toast.success(`ประมวลผลอัปโหลด footage ${files.length} ไฟล์แล้ว`, { description: "ดูผลรายไฟล์ด้านล่าง จากนั้นกด ANALYZE เพื่อแตก usable segments" });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "อัปโหลด footage ไม่สำเร็จ");
    } finally {
      setIsUploadingFootage(false);
    }
  }

  async function handleFootageSelection(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    await uploadFootageFiles(files);
  }

  async function readAudioMetadata(file: File) {
    return new Promise<number>((resolve, reject) => {
      const preview = document.createElement("audio");
      const objectUrl = URL.createObjectURL(file);
      preview.preload = "metadata";
      preview.onloadedmetadata = () => { URL.revokeObjectURL(objectUrl); resolve(Math.round(preview.duration * 1000)); };
      preview.onerror = () => { URL.revokeObjectURL(objectUrl); reject(new Error("ไม่สามารถอ่าน metadata ของเสียงได้")); };
      preview.src = objectUrl;
    });
  }

  async function uploadVoiceoverFile(file: File) {
    if (!isAuthenticated) { toast.message("เข้าสู่ระบบก่อนอัปโหลดเสียงพาก"); return; }
    const eventId = crypto.randomUUID();
    const uploadEvent: UploadEvent = { id: eventId, name: file.name, kind: "voiceover", status: "preparing" };
    setUploadEvents((current) => [uploadEvent, ...current].slice(0, 6));
    setIsUploadingVoiceover(true);
    try {
      if (!file.type.startsWith("audio/")) throw new Error(`${file.name} ไม่ใช่ไฟล์เสียง`);
      const activeProjectId = projectId ?? await persistPlan(plan);
      const durationMs = await readAudioMetadata(file);
      updateUploadEvent(eventId, { status: "uploading", message: "กำลังส่ง master audio" });
      const target = await uploadMediaThroughApp(file, activeProjectId, "voiceover");
      const created = await registerVoiceover.mutateAsync({ projectId: activeProjectId, label: file.name, source: "uploaded", storageKey: target.key, storageUrl: target.storageUrl, durationMs });
      const nextPlan: EditPlan = { ...plan, voiceover: { ...plan.voiceover, assetId: String(created.id), assetName: file.name, durationMs, url: target.storageUrl } };
      setPlan(nextPlan);
      setEdlText(serializeEditPlan(nextPlan));
      setValidationMessage("เชื่อมเสียงพากจริงแล้ว · ปรับ story beats ให้ตรงกับความยาวใหม่ก่อนเรนเดอร์");
      await utils.reels.voiceovers.invalidate({ id: activeProjectId });
      updateUploadEvent(eventId, { status: "complete", message: "ตั้งเป็น master audio แล้ว" });
      toast.success("อัปโหลดและตั้งเสียงพากเป็น master audio แล้ว");
    } catch (error) {
      updateUploadEvent(eventId, { status: "failed", message: error instanceof Error ? error.message : "อัปโหลดเสียงพากไม่สำเร็จ" });
      toast.error(error instanceof Error ? error.message : "อัปโหลดเสียงพากไม่สำเร็จ");
    } finally {
      setIsUploadingVoiceover(false);
    }
  }

  async function handleVoiceoverSelection(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) await uploadVoiceoverFile(file);
  }

  function assignFootageToSelectedShot(asset: { id: number; filename: string; storageUrl: string; durationMs: number }) {
    if (selectedSegment.kind !== "shot") {
      toast.message("เลือก shot ใน Timeline ก่อน แล้วจึงเลือก footage ที่ต้องการใช้");
      return;
    }
    const nextPlan: EditPlan = {
      ...plan,
      segments: plan.segments.map((segment) => segment.id === selectedSegment.id ? {
        ...segment,
        source: {
          assetId: String(asset.id),
          label: asset.filename,
          inMs: 0,
          outMs: Math.min(asset.durationMs, segment.durationMs),
          url: asset.storageUrl,
        },
      } : segment),
    };
    setPlan(nextPlan);
    setEdlText(serializeEditPlan(nextPlan));
    setValidationMessage("ผูก footage จริงกับ shot แล้ว · บันทึก EDL เพื่อใช้เรนเดอร์");
    toast.success(`ใช้ ${asset.filename} สำหรับช็อตที่เลือกแล้ว`);
  }

  function requestFootageAnalysis(footageId: number) {
    if (!projectId || analyzingFootageId !== null) return;
    setAnalyzingFootageId(footageId);
    analyzeFootage.mutate({ projectId, footageId }, {
      onSuccess: (analysis) => {
        void utils.reels.footage.invalidate({ id: projectId });
        toast.success(`วิเคราะห์ footage แล้ว · พบ ${analysis.segments.length} usable segments`);
      },
      onError: (error) => toast.error("AI วิเคราะห์ footage ไม่สำเร็จ", { description: error.message }),
      onSettled: () => setAnalyzingFootageId(null),
    });
  }

  function nudgeSelectedSegment(deltaMs: number) {
    const index = plan.segments.findIndex((segment) => segment.id === selectedSegment.id);
    const previous = plan.segments[index - 1];
    const next = plan.segments[index + 1];
    const minStart = previous ? previous.timelineStartMs + previous.durationMs : 0;
    const maxStart = next ? next.timelineStartMs - selectedSegment.durationMs : plan.durationMs - selectedSegment.durationMs;
    const nextStart = Math.min(maxStart, Math.max(minStart, selectedSegment.timelineStartMs + deltaMs));
    if (nextStart === selectedSegment.timelineStartMs) {
      toast.message("ไม่สามารถขยับ segment เกินขอบเขตของช็อตที่ติดกันได้");
      return;
    }
    const updatedPlan: EditPlan = {
      ...plan,
      segments: plan.segments.map((segment) => segment.id === selectedSegment.id
        ? { ...segment, timelineStartMs: nextStart, voiceoverRange: segment.voiceoverRange ? { startMs: nextStart, endMs: nextStart + segment.durationMs } : null }
        : segment),
    };
    setPlan(updatedPlan);
    setEdlText(serializeEditPlan(updatedPlan));
    setValidationMessage("มีการแก้ไข timeline ที่ยังไม่ได้บันทึก");
  }

  function validateAndApply() {
    try {
      const candidate = JSON.parse(edlText);
      const result = editPlanSchema.safeParse(candidate);
      if (!result.success) {
        const issue = result.error.issues[0];
        setValidationMessage(`พบข้อผิดพลาด: ${issue?.message || "รูปแบบ EDL ไม่ถูกต้อง"}`);
        toast.error("ตรวจสอบ JSON EDL ไม่ผ่าน");
        return null;
      }
      setPlan(result.data);
      setEdlText(serializeEditPlan(result.data));
      setValidationMessage("EDL ถูกต้อง พร้อมอนุมัติสำหรับการเรนเดอร์");
      toast.success("ตรวจสอบ EDL แล้ว");
      return result.data;
    } catch {
      setValidationMessage("พบข้อผิดพลาด: JSON ไม่สมบูรณ์");
      toast.error("JSON ไม่สมบูรณ์");
      return null;
    }
  }

  function openBatchCandidate(candidate: { id: number; sequenceNumber: number; editPlanJson: string }) {
    const parsed = editPlanSchema.safeParse(JSON.parse(candidate.editPlanJson));
    if (!parsed.success) { toast.error("candidate EDL ไม่ถูกต้อง"); return; }
    setPlan(parsed.data);
    setEdlText(serializeEditPlan(parsed.data));
    setSelectedSegmentId(parsed.data.segments[0]?.id ?? "");
    setActiveCandidateId(candidate.id);
    setValidationMessage(`กำลังแก้ไข Candidate ${candidate.sequenceNumber} · บันทึกเพื่ออนุมัติและใช้แทน EDL หลัก`);
  }

  async function persistPlan(approvedPlan: EditPlan) {
    let id = projectId;
    if (!id) {
      const created = await createProject.mutateAsync({ title, analysisProvider: provider, compositionMode });
      id = created.id;
      setProjectId(id);
    }
    await updateEditPlan.mutateAsync({ id, edl: approvedPlan, analysisProvider: provider, compositionMode });
    if (activeCandidateId) await updateBatchCandidate.mutateAsync({ projectId: id, candidateId: activeCandidateId, edl: approvedPlan });
    await utils.reels.list.invalidate();
    return id;
  }

  async function savePlan() {
    const approvedPlan = validateAndApply();
    if (!approvedPlan) return;
    if (!isAuthenticated) {
      toast.message("เข้าสู่ระบบเพื่อบันทึกแผนตัดต่อ");
      return;
    }
    try {
      await persistPlan(approvedPlan);
      toast.success("บันทึกแผนตัดต่อแล้ว");
    } catch {
      toast.error("บันทึกแผนตัดต่อไม่สำเร็จ");
    }
  }

  async function approveAndQueue() {
    const approvedPlan = validateAndApply();
    if (!approvedPlan) return;
    if (!isAuthenticated) {
      toast.message("เข้าสู่ระบบเพื่ออนุมัติและส่งงานเข้าคิว");
      return;
    }
    try {
      const id = await persistPlan(approvedPlan);
      await queueRender.mutateAsync({ id });
      setQueued(true);
      await renderJobs.refetch();
      toast.success("อนุมัติแผนและส่งงานเข้าคิวแล้ว");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "ไม่สามารถส่งงานเข้าคิวได้");
    }
  }

  return (
    <div className="min-h-screen bg-[#0b0e14] text-slate-100 selection:bg-emerald-300 selection:text-slate-950">
      <div className="flex min-h-screen">
        <aside className="hidden w-[228px] shrink-0 flex-col border-r border-white/8 bg-[#0e1119] lg:flex">
          <div className="flex h-[76px] items-center gap-3 border-b border-white/8 px-6">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-300 text-[#0b0e14] shadow-[0_0_26px_rgba(110,231,183,.2)]"><Frame className="h-5 w-5" /></span>
            <span><strong className="block text-sm tracking-tight">FRAMEFLOW</strong><small className="font-mono-ui text-[9px] tracking-[.15em] text-emerald-300">REELS STUDIO</small></span>
          </div>

          <div className="px-4 pt-7">
            <p className="px-3 font-mono-ui text-[10px] font-medium tracking-[.14em] text-slate-500">WORKSPACE</p>
            <nav className="mt-3 space-y-1">
              <button onClick={() => toast.message("คุณอยู่ในพื้นที่โปรเจกต์แล้ว")} className="flex w-full items-center gap-3 rounded-lg bg-emerald-300/[.12] px-3 py-2.5 text-sm font-medium text-emerald-200"><Layers3 className="h-4 w-4" />โปรเจกต์</button>
              <button onClick={() => document.querySelector("textarea")?.scrollIntoView({ behavior: "smooth", block: "center" })} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-slate-400 transition hover:bg-white/[.04] hover:text-slate-200"><FileJson className="h-4 w-4" />แผนตัดต่อ</button>
              <button onClick={() => document.getElementById("render-status")?.scrollIntoView({ behavior: "smooth", block: "center" })} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-slate-400 transition hover:bg-white/[.04] hover:text-slate-200"><MonitorPlay className="h-4 w-4" />งานเรนเดอร์</button>
              <a href="/settings/ai" className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-slate-400 transition hover:bg-white/[.04] hover:text-slate-200"><Sparkles className="h-4 w-4" />ตั้งค่า AI</a>
            </nav>
          </div>

          <div className="mx-4 mt-7 rounded-xl border border-white/8 bg-gradient-to-br from-white/[.055] to-transparent p-4">
            <div className="flex items-center gap-2 text-amber-200"><Sparkles className="h-4 w-4" /><span className="text-xs font-semibold">โหมดแบตช์</span></div>
            <p className="mt-2 text-xs leading-5 text-slate-400">จัดการหลายคลิปในมาตรฐานเดียวกันด้วยแผนตัดต่อที่ตรวจสอบได้</p>
            <button className="mt-3 text-xs font-medium text-emerald-300 hover:text-emerald-200">ดูคู่มือ workflow →</button>
          </div>

          <div className="mt-auto border-t border-white/8 p-4">
            <button onClick={() => !isAuthenticated && startLogin()} className="flex w-full items-center gap-3 rounded-xl p-2 text-left transition hover:bg-white/[.04]">
              <span className="grid h-8 w-8 place-items-center rounded-full bg-gradient-to-br from-violet-400 to-pink-400 text-xs font-bold text-slate-950">{user?.name?.slice(0, 1).toUpperCase() || "F"}</span>
              <span className="min-w-0"><span className="block truncate text-xs font-medium">{user?.name || "พื้นที่ทดลอง"}</span><span className="block truncate text-[10px] text-slate-500">{user?.email || "เข้าสู่ระบบเพื่อบันทึกงาน"}</span></span>
            </button>
          </div>
        </aside>

        <main className="flex min-w-0 flex-1 flex-col">
          <header className="flex min-h-[76px] items-center justify-between gap-3 border-b border-white/8 bg-[#0e1119]/80 px-5 backdrop-blur md:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-300 text-[#0b0e14] lg:hidden"><Frame className="h-5 w-5" /></div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs text-slate-500"><span>โปรเจกต์</span><span className="text-slate-700">/</span><select aria-label="เลือกโปรเจกต์" value={projectId ?? "new"} onChange={(event) => { const project = projectList.data?.find((item) => item.id === Number(event.target.value)); if (project) loadProject(project); }} className="max-w-40 truncate border-0 bg-transparent p-0 text-xs text-slate-300 outline-none sm:max-w-64"><option value="new">{title}</option>{projectList.data?.map((project) => <option key={project.id} value={project.id}>{project.title}</option>)}</select></div>
                <div className="mt-1 flex items-center gap-2"><h1 className="truncate text-base font-semibold tracking-tight">พื้นที่ตัดต่อ</h1><Badge className={`border-0 px-2 py-0 text-[10px] font-medium ${queued ? "bg-amber-300/15 text-amber-200" : "bg-emerald-300/15 text-emerald-200"}`}>{status}</Badge></div>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {!isAuthenticated && <Button variant="ghost" onClick={() => startLogin()} className="hidden h-9 text-xs text-slate-300 hover:bg-white/[.06] hover:text-white sm:inline-flex">เข้าสู่ระบบ</Button>}
              <Button onClick={createNewProject} variant="ghost" className="hidden h-9 px-2 text-xs text-slate-300 hover:bg-white/[.06] hover:text-white md:inline-flex"><FolderPlus className="mr-1.5 h-3.5 w-3.5" />แบตช์ใหม่</Button>
              <Button onClick={savePlan} variant="outline" className="hidden h-9 border-white/12 bg-white/[.025] px-3 text-xs text-slate-200 hover:bg-white/[.07] hover:text-white sm:inline-flex"><Check className="mr-1.5 h-3.5 w-3.5" />บันทึก EDL</Button>
              <Button onClick={approveAndQueue} disabled={createProject.isPending || updateEditPlan.isPending || queueRender.isPending} className="h-9 bg-emerald-300 px-3 text-xs font-semibold text-[#0a1614] shadow-[0_0_24px_rgba(110,231,183,.14)] hover:bg-emerald-200">
                {createProject.isPending || updateEditPlan.isPending || queueRender.isPending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <WandSparkles className="mr-1.5 h-3.5 w-3.5" />}อนุมัติ &amp; เรนเดอร์
              </Button>
            </div>
          </header>

          <div className="studio-grid flex-1 overflow-auto p-4 md:p-6 lg:p-8">
            {!isAuthenticated && <div className="mb-5 flex flex-col justify-between gap-3 rounded-xl border border-emerald-300/15 bg-emerald-300/[.055] px-4 py-3 sm:flex-row sm:items-center"><p className="text-xs text-emerald-100/80"><span className="font-semibold text-emerald-200">พื้นที่สาธิต:</span> ลองแก้ไข EDL และ timeline ได้ทันที จากนั้นเข้าสู่ระบบเพื่อบันทึกและส่งเรนเดอร์</p><button onClick={() => startLogin()} className="shrink-0 text-xs font-semibold text-emerald-300 hover:text-emerald-200">เข้าสู่ระบบ →</button></div>}

            <section className="mb-6 flex flex-col justify-between gap-4 xl:flex-row xl:items-end">
              <div><p className="font-mono-ui text-[10px] tracking-[.18em] text-emerald-300">BATCH · 04 / 12</p><div className="mt-2 flex items-center gap-2"><input aria-label="ชื่อโปรเจกต์" value={title} onChange={(event) => setTitle(event.target.value)} className="w-full max-w-lg border-0 bg-transparent p-0 text-2xl font-semibold tracking-tight outline-none placeholder:text-slate-600 focus:ring-0 md:text-3xl" /><ChevronDown className="h-4 w-4 shrink-0 text-slate-600" /></div><p className="mt-2 text-sm text-slate-400">รวม 3 ช็อตและ voiceover 28 วินาทีไว้ในแนวตั้ง 9:16</p></div>
              <div className="flex items-center gap-2 rounded-xl border border-white/9 bg-[#141925]/80 p-1.5">
                <button className="rounded-lg bg-white/[.075] px-3 py-1.5 text-xs font-medium text-white"><Clapperboard className="mr-1.5 inline h-3.5 w-3.5 text-emerald-300" />Timeline</button>
                <button className="rounded-lg px-3 py-1.5 text-xs text-slate-500 transition hover:text-slate-200"><FileJson className="mr-1.5 inline h-3.5 w-3.5" />JSON EDL</button>
              </div>
            </section>

            <div className="grid gap-5 xl:grid-cols-[245px_minmax(420px,1fr)_300px]">
              <section className="space-y-4 xl:order-1">
                <div className="rounded-2xl border border-white/9 bg-[#121721]/90 p-4 shadow-2xl shadow-black/10">
                  <div className="flex items-center justify-between"><div><p className="text-sm font-semibold">แหล่งวิดีโอ</p><p className="mt-1 text-[11px] text-slate-500">{footageList.data?.length ? `${footageList.data.length} ไฟล์จาก footage library` : "เพิ่ม footage จริงเพื่อเริ่มวิเคราะห์"}</p></div><input ref={footageInputRef} onChange={handleFootageSelection} type="file" accept="video/*" multiple className="hidden" /></div>
                  <div role="button" tabIndex={0} onClick={() => footageInputRef.current?.click()} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") footageInputRef.current?.click(); }} onDragOver={(event) => { event.preventDefault(); setIsFootageDragging(true); }} onDragLeave={() => setIsFootageDragging(false)} onDrop={(event) => { event.preventDefault(); setIsFootageDragging(false); void uploadFootageFiles(Array.from(event.dataTransfer.files)); }} className={`mt-4 flex cursor-pointer items-center gap-3 rounded-xl border border-dashed px-3 py-3 transition ${isFootageDragging ? "border-emerald-300 bg-emerald-300/[.09]" : "border-white/12 bg-white/[.025] hover:border-emerald-300/45 hover:bg-emerald-300/[.045]"}`}><span className={`grid h-9 w-9 place-items-center rounded-lg ${isFootageDragging ? "bg-emerald-300 text-slate-950" : "bg-emerald-300/10 text-emerald-300"}`}>{isUploadingFootage ? <Loader2 className="h-4 w-4 animate-spin" /> : <FolderPlus className="h-4 w-4" />}</span><span className="min-w-0 flex-1"><span className="block text-xs font-semibold text-slate-200">{isUploadingFootage ? "กำลังอัปโหลดเข้าสู่ Footage Library…" : isFootageDragging ? "ปล่อยไฟล์ที่นี่เพื่อเพิ่ม footage" : "ลากวิดีโอมาวาง หรือคลิกเพื่อเลือก"}</span><span className="mt-0.5 block text-[10px] text-slate-500">MP4, MOV, WebM · เลือกได้หลายไฟล์</span></span></div>
                  <div className="mt-4 space-y-2">{footageList.isLoading ? <div className="rounded-xl border border-white/8 bg-white/[.025] px-3 py-4 text-center text-xs text-slate-500">กำลังโหลด Footage Library…</div> : footageList.data?.length ? footageList.data.slice(0, 4).map((asset, index) => <SourceCard key={asset.id} onClick={() => assignFootageToSelectedShot(asset)} onAction={asset.status === "uploaded" ? () => requestFootageAnalysis(asset.id) : undefined} actionLabel={asset.status === "uploaded" ? (analyzeFootage.isPending ? "WAIT" : "ANALYZE") : asset.status === "analyzed" ? "READY" : undefined} active={index === 0} label={asset.filename} detail={`${(asset.durationMs / 1000).toFixed(1)}s · ${asset.status}`} />) : isAuthenticated ? <div className="rounded-xl border border-dashed border-emerald-300/20 bg-emerald-300/[.035] px-3 py-4 text-center"><p className="text-xs font-medium text-emerald-100">ยังไม่มี footage ในโปรเจกต์นี้</p><p className="mt-1 text-[10px] leading-4 text-slate-500">ลาก MP4, MOV หรือ WebM มาวางด้านบน แล้วสถานะการเพิ่มไฟล์จะแสดงตรงนี้</p></div> : <><SourceCard active label="Establishing / golden hour" detail="ตัวอย่าง EDL · 06.2s" /><SourceCard label="Detail / slow movement" detail="ตัวอย่าง EDL · 07.8s" /><SourceCard label="Closing / eye contact" detail="ตัวอย่าง EDL · 12.2s" /></>}</div>
                  <div className="mt-4 border-t border-white/8 pt-4"><div className="flex items-center gap-2"><span className="grid h-7 w-7 place-items-center rounded-lg bg-violet-400/15 text-violet-300"><AudioLines className="h-3.5 w-3.5" /></span><span className="min-w-0 flex-1"><span className="block truncate text-xs font-medium">{voiceoverList.data?.[0]?.label || plan.voiceover.assetName}</span><span className="font-mono-ui text-[10px] text-slate-500">{formatTime(voiceoverList.data?.[0]?.durationMs || plan.voiceover.durationMs)} · master voiceover</span></span><button onClick={() => voiceoverInputRef.current?.click()} disabled={isUploadingVoiceover} className="font-mono-ui text-[9px] text-violet-300 hover:text-violet-200 disabled:opacity-50">{isUploadingVoiceover ? "UPLOADING" : "UPLOAD"}</button><input ref={voiceoverInputRef} onChange={handleVoiceoverSelection} type="file" accept="audio/mpeg,audio/wav,audio/ogg,audio/webm,audio/mp4" className="hidden" /></div><div className="mt-3 flex h-5 items-center gap-px overflow-hidden opacity-55">{Array.from({ length: 34 }).map((_, index) => <span key={index} style={{ height: `${20 + ((index * 17) % 75)}%` }} className="w-1 rounded-full bg-violet-300" />)}</div></div>
                </div>

                <VoiceoverDropZone isDragging={isVoiceoverDragging} disabled={isUploadingVoiceover} onBrowse={() => voiceoverInputRef.current?.click()} onDrop={(file) => { void uploadVoiceoverFile(file); }} onDragChange={setIsVoiceoverDragging} />
                {analyzingFootageId !== null ? <div className="mt-3 flex items-center gap-2 rounded-lg border border-amber-300/20 bg-amber-300/[.06] px-3 py-2"><Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-amber-200" /><p className="min-w-0 truncate text-[10px] leading-4 text-amber-100">AI กำลังวิเคราะห์ {footageList.data?.find((asset) => asset.id === analyzingFootageId)?.filename || "footage ที่เลือก"} · ปุ่ม ANALYZE จะพร้อมใช้อีกครั้งเมื่อเสร็จ</p></div> : null}
                <UploadActivity items={uploadEvents} />
                <div className="rounded-2xl border border-white/9 bg-[#121721]/90 p-4"><p className="font-mono-ui text-[10px] tracking-[.13em] text-slate-500">OUTPUT PRESET</p><div className="mt-3 flex items-center justify-between"><span className="text-sm font-semibold">MP4 แนวตั้ง 9:16</span><CircleCheckBig className="h-4 w-4 text-emerald-300" /></div><p className="mt-1 font-mono-ui text-[10px] text-slate-500">1080 × 1920 · H.264 · 30 FPS</p></div>
              </section>

              <section className="min-w-0 space-y-5 xl:order-2">
                <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#121721] shadow-[0_24px_80px_rgba(0,0,0,.28)]">
                  <div className="flex items-center justify-between border-b border-white/8 px-4 py-3"><div className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-emerald-300 shadow-[0_0_10px_rgba(110,231,183,.9)]" /><span className="font-mono-ui text-[10px] tracking-[.12em] text-slate-400">PROGRAM MONITOR</span></div><span className="font-mono-ui text-[10px] text-slate-500">1080 × 1920</span></div>
                  <div className="relative flex min-h-[410px] items-center justify-center overflow-hidden bg-[#080b10] p-8 sm:min-h-[480px]">
                    <div className="absolute inset-0 opacity-30" style={{ background: "radial-gradient(circle at 50% 45%, rgba(72,187,150,.23), transparent 38%)" }} />
                    <div className="relative aspect-[9/16] h-[340px] overflow-hidden rounded-xl border border-white/20 bg-slate-900 shadow-[0_20px_70px_rgba(0,0,0,.48)] sm:h-[400px]">
                      <img src={previewImage} alt="ตัวอย่างคลิปแนวตั้งสัตว์ป่า" className="h-full w-full object-cover brightness-[.78] saturate-[.86]" />
                      <div className="absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-black/60 to-transparent" />
                      <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
                      <div className="absolute left-4 right-4 top-5"><p className="font-mono-ui text-[8px] tracking-[.18em] text-emerald-200">FIELD NOTE 04</p><p className="mt-1 text-xl font-bold leading-[.95] tracking-[-.07em] text-white">A QUIET<br />KIND OF WILD</p></div>
                      <div className="absolute inset-x-5 bottom-7"><div className="h-px bg-white/25" /><p className="mt-3 text-center text-[10px] font-medium leading-4 text-white">A small moment in the wild<br /><span className="rounded bg-emerald-300 px-1 text-[#10221e]">can carry</span> the whole story.</p></div>
                      <div className="absolute bottom-2 left-2 right-2 h-1 rounded-full bg-white/25"><span className="block h-full w-[32%] rounded-full bg-emerald-300" /></div>
                    </div>
                    <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between text-slate-300"><button className="grid h-8 w-8 place-items-center rounded-full border border-white/12 bg-white/[.08] hover:bg-white/[.14]"><Pause className="h-3.5 w-3.5 fill-current" /></button><span className="font-mono-ui text-[10px] text-slate-500">00:08:14 / 00:28:00</span><button className="text-[10px] font-medium text-slate-400 hover:text-white">SAFE AREA</button></div>
                  </div>
                </div>

                <div className="rounded-2xl border border-white/9 bg-[#121721]/90 p-4 shadow-xl shadow-black/10"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-sm font-semibold">Timeline</p><p className="mt-0.5 text-[11px] text-slate-500">คลิก segment เพื่อเลือก แล้วขยับตำแหน่งได้ทีละ 0.1 วินาที</p></div><div className="flex items-center gap-2"><Button onClick={validateAndApply} variant="ghost" className="h-7 px-2 text-xs text-slate-400 hover:bg-white/[.05] hover:text-white"><RefreshCw className="mr-1 h-3 w-3" />ซิงก์ EDL</Button><Button onClick={() => toast.message("ตัวอย่าง playback จะใช้ EDL ล่าสุดที่ตรวจสอบแล้ว")} className="h-7 bg-white/[.09] px-2 text-xs text-white hover:bg-white/[.15]"><Play className="mr-1 h-3 w-3 fill-current" />ดูตัวอย่าง</Button></div></div><SegmentTrack plan={plan} selectedId={selectedSegmentId} onSelect={setSelectedSegmentId} /><div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/7 bg-white/[.02] px-3 py-2"><div><p className="text-xs font-medium text-slate-200">{selectedSegment.kind === "title_card" ? selectedSegment.titleCard?.headline : selectedSegment.source?.label}</p><p className="font-mono-ui text-[10px] text-slate-500">เริ่ม {formatTime(selectedSegment.timelineStartMs)} · voice {selectedSegment.voiceoverRange ? `${formatTime(selectedSegment.voiceoverRange.startMs)}–${formatTime(selectedSegment.voiceoverRange.endMs)}` : "—"}</p></div><div className="flex gap-1"><Button onClick={() => nudgeSelectedSegment(-100)} variant="outline" className="h-7 border-white/10 bg-transparent px-2 text-xs text-slate-300 hover:bg-white/[.06]">−0.1s</Button><Button onClick={() => nudgeSelectedSegment(100)} variant="outline" className="h-7 border-white/10 bg-transparent px-2 text-xs text-slate-300 hover:bg-white/[.06]">+0.1s</Button></div></div></div>
              </section>

              <section className="space-y-5 xl:order-3">
                <div className="rounded-2xl border border-sky-300/15 bg-sky-300/[.035] p-4"><p className="font-mono-ui text-[10px] tracking-[.12em] text-sky-200">RENDER ROUTING · LOCAL / FREE</p><div className="mt-3 space-y-2 text-[11px] leading-4"><p className="text-slate-200"><strong className="text-emerald-200">Remotion + FFmpeg</strong> ใช้ตัด footage จริง, source ranges และ mix voiceover บน worker ของคุณ</p><p className="text-slate-400"><strong className="text-sky-200">HyperFrames local</strong> ใช้กับ title card หรือ motion graphic HTML/CSS/GSAP ที่ไม่มี footage; รันบน worker เดียวกันแบบ self-hosted และไม่ใช้ HeyGen Cloud หรือ API key</p></div></div>
                <div className="rounded-2xl border border-white/9 bg-[#121721]/90 p-4 shadow-xl shadow-black/10"><div className="flex items-center justify-between"><div><p className="text-sm font-semibold">Edit Decision List</p><p className="mt-1 text-[11px] text-slate-500">แก้ไข JSON ได้โดยตรง</p></div><FileJson className="h-4 w-4 text-emerald-300" /></div><textarea value={edlText} onChange={(event) => { setEdlText(event.target.value); setValidationMessage("มีการแก้ไขที่ยังไม่ได้ตรวจสอบ"); }} spellCheck={false} className="font-mono-ui mt-4 h-64 w-full resize-y rounded-xl border border-white/8 bg-[#090c12] p-3 text-[10px] leading-5 text-slate-300 outline-none transition placeholder:text-slate-600 focus:border-emerald-300/45 focus:ring-1 focus:ring-emerald-300/20" /><div className="mt-3 flex items-start gap-2"><span className={`mt-0.5 ${validationMessage.includes("พร้อม") ? "text-emerald-300" : "text-amber-300"}`}>{validationMessage.includes("พร้อม") ? <Check className="h-3.5 w-3.5" /> : <AlertCircle className="h-3.5 w-3.5" />}</span><p className="text-[11px] leading-4 text-slate-400">{validationMessage}</p></div><Button onClick={validateAndApply} variant="outline" className="mt-4 h-9 w-full border-white/10 bg-white/[.025] text-xs text-slate-200 hover:bg-white/[.07] hover:text-white">ตรวจสอบและอัปเดต Timeline</Button></div>

                <div className="rounded-2xl border border-white/9 bg-[#121721]/90 p-4">
                  <p className="text-sm font-semibold">การประมวลผล</p>
                  <div className="mt-4 space-y-3">
                    <label className="block"><span className="mb-1.5 block font-mono-ui text-[10px] tracking-[.12em] text-slate-500">AI ANALYZER</span><select value={provider} onChange={(event) => setProvider(event.target.value as keyof typeof providerLabels)} className="h-9 w-full appearance-none rounded-lg border border-white/10 bg-[#0b0e14] px-3 text-xs text-slate-100 outline-none focus:border-emerald-300/45"><option value="gemini">Gemini · วิเคราะห์ภาพและโครงเรื่อง</option><option value="claude">Claude · วางลำดับการเล่าเรื่อง</option><option value="gpt">GPT · สร้างคำบรรยายและ EDL</option></select></label>
                    <label className="block"><span className="mb-1.5 block font-mono-ui text-[10px] tracking-[.12em] text-slate-500">COMPOSITION ENGINE</span><select value={compositionMode} onChange={(event) => selectCompositionMode(event.target.value as keyof typeof compositionLabels)} className="h-9 w-full appearance-none rounded-lg border border-white/10 bg-[#0b0e14] px-3 text-xs text-slate-100 outline-none focus:border-emerald-300/45"><option value="remotion">Remotion + FFmpeg · ตัด footage และ render หลัก</option><option value="hyperframes" disabled={hasFootageSegments}>HyperFrames local · motion graphic ฟรีบนเครื่อง</option></select></label>
                  </div>
                  <div className="mt-4 rounded-lg border border-dashed border-white/10 bg-white/[.018] p-3"><p className="text-[11px] font-medium text-slate-300">{compositionMode === "remotion" ? "Remotion + FFmpeg · Local worker" : "HyperFrames · Local worker · Free / self-hosted"}</p><p className="mt-1 text-[10px] leading-4 text-slate-500">{compositionMode === "remotion" ? "ตัดต่อ footage, mix voiceover และ encode MP4 ตาม EDL ที่อนุมัติ" : "ใช้เฉพาะ title card และ motion graphic HTML/CSS/GSAP ที่ไม่มี source footage · ไม่ส่งไป HeyGen Cloud และไม่ต้องใช้ API key"}</p>{hasFootageSegments ? <p className="mt-2 text-[10px] leading-4 text-amber-200">พบ source footage ใน EDL นี้ · HyperFrames local ถูกล็อกไว้ เพื่อป้องกันส่งงานตัดต่อไปผิด renderer</p> : null}</div>
                  <div className={`mt-3 flex items-center gap-2 rounded-lg border px-3 py-2 ${rendererStatus.data?.online ? "border-emerald-300/15 bg-emerald-300/[.06]" : "border-white/8 bg-white/[.025]"}`}><span className={`h-1.5 w-1.5 rounded-full ${rendererStatus.data?.online ? "bg-emerald-300 shadow-[0_0_10px_rgba(110,231,183,.8)]" : "bg-slate-600"}`} /><span className="min-w-0 flex-1 truncate font-mono-ui text-[10px] text-slate-400">{rendererStatus.data?.online ? `WORKER ONLINE · ${rendererStatus.data.label}` : "WORKER OFFLINE · รอเครื่องรับงาน"}</span></div>
                </div>

                <div className="rounded-2xl border border-white/9 bg-[#121721]/90 p-4"><div className="flex items-center justify-between"><div><p className="text-sm font-semibold">Batch Production</p><p className="mt-0.5 text-[10px] leading-4 text-slate-500">เริ่ม 10 คลิปเพื่อทดสอบคุณภาพ แล้วขยายอย่างควบคุมได้</p></div><span className="rounded bg-emerald-300/10 px-2 py-1 font-mono-ui text-[9px] tracking-[.1em] text-emerald-200">REAL FOOTAGE</span></div><div className="mt-4 grid grid-cols-3 gap-2">{[10, 50, 100].map((count) => <Button key={count} onClick={() => createProductionBatch(count)} disabled={createBatch.isPending || !projectId} variant="outline" className={`h-10 border-white/10 bg-white/[.025] text-xs text-slate-300 hover:bg-white/[.07] hover:text-white ${count === 10 ? "border-emerald-300/25 text-emerald-100" : ""}`}>{count === 10 ? "Pilot 10" : `${count} คลิป`}</Button>)}</div><div className="mt-4"><div className="flex justify-between font-mono-ui text-[9px] tracking-[.08em] text-slate-500"><span>UNIQUENESS THRESHOLD</span><span className="text-emerald-200">{uniquenessThreshold}%</span></div><input type="range" min="10" max="95" value={uniquenessThreshold} onChange={(event) => setUniquenessThreshold(Number(event.target.value))} className="mt-2 h-1 w-full cursor-pointer accent-emerald-300" /><p className="mt-1 text-[10px] leading-4 text-slate-500">ระบบจะคัดทิ้ง candidate ที่ซ้ำกับคลิปก่อนหน้าเกินระดับนี้ โดยดู opening, segments, pacing และ narration</p></div>{batchList.data?.length ? <div className="mt-3 space-y-1.5 border-t border-white/8 pt-3">{batchList.data.slice(0, 3).map((batch) => <div key={batch.id} className="flex items-center justify-between text-[10px]"><span className="text-slate-300">{batch.label}</span><span className="font-mono-ui text-slate-500">{batch.acceptedCount}/{batch.requestedCount} · {batch.status}</span></div>)}</div> : <p className="mt-3 border-t border-white/8 pt-3 text-[10px] leading-4 text-slate-500">ยังไม่มี batch · เก็บ metadata ของ footage และผูกกับเสียงพากก่อนสร้าง candidate EDL</p>}</div>

                <div id="render-status" className={`rounded-2xl border p-4 ${renderState === "failed" ? "border-rose-300/20 bg-rose-300/[.055]" : renderState === "complete" ? "border-emerald-300/20 bg-emerald-300/[.055]" : renderState ? "border-amber-300/20 bg-amber-300/[.055]" : "border-emerald-300/15 bg-emerald-300/[.04]"}`}><div className="flex items-center gap-2"><span className={`grid h-7 w-7 place-items-center rounded-full ${renderState === "failed" ? "bg-rose-300/15 text-rose-200" : renderState === "complete" ? "bg-emerald-300/15 text-emerald-200" : renderState ? "bg-amber-300/15 text-amber-200" : "bg-emerald-300/15 text-emerald-200"}`}>{renderState === "queued" || renderState === "rendering" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : renderState === "failed" ? <AlertCircle className="h-3.5 w-3.5" /> : <CircleCheckBig className="h-3.5 w-3.5" />}</span><div><p className="text-xs font-semibold">{renderState === "complete" ? "MP4 พร้อมดาวน์โหลด" : renderState === "failed" ? "งานเรนเดอร์หยุดทำงาน" : renderState ? "อยู่ในคิวเรนเดอร์" : "พร้อมสร้าง MP4"}</p><p className="text-[10px] text-slate-500">{renderState === "complete" ? "ไฟล์ผลลัพธ์ถูกจัดเก็บและพร้อมส่งมอบ" : renderState === "failed" ? latestRender?.errorMessage || "ตรวจสอบ EDL หรือ renderer แล้วลองใหม่" : renderState ? latestRender?.stage || "รอ worker รับงานและประมวลผล" : "บันทึก EDL แล้วอนุมัติเมื่อพร้อม"}</p></div></div>{renderState === "queued" || renderState === "rendering" ? <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-amber-100/10"><div style={{ width: `${Math.max(6, renderProgress)}%` }} className="h-full rounded-full bg-amber-300 transition-[width] duration-300" /></div> : null}{renderState === "complete" && latestRender?.outputUrl ? <a href={latestRender.outputUrl} download className="mt-3 flex h-9 items-center justify-center rounded-lg bg-emerald-300 px-3 text-xs font-semibold text-[#0a1614] transition hover:bg-emerald-200">ดาวน์โหลด MP4</a> : null}</div>
              </section>
            </div>
            {isAuthenticated && configuredProviders.data?.length ? <section className="mt-5 flex flex-col justify-between gap-3 rounded-2xl border border-sky-300/15 bg-sky-300/[.035] p-4 sm:flex-row sm:items-center"><div><p className="font-mono-ui text-[10px] tracking-[.13em] text-sky-200">CREATIVE AI BRAIN</p><p className="mt-1 text-xs text-slate-300">เลือก connection เพื่อสร้าง title card และ caption variations ตอนสร้าง batch; เว้นว่างเพื่อใช้ deterministic planner จาก footage analysis</p></div><select aria-label="เลือก custom AI สำหรับ batch planning" value={creativeProviderId ?? ""} onChange={(event) => setCreativeProviderId(event.target.value ? Number(event.target.value) : null)} className="h-9 shrink-0 rounded-lg border border-sky-300/20 bg-[#0b0e14] px-3 text-xs text-slate-200 outline-none focus:border-sky-300/55"><option value="">ไม่ใช้ external AI</option>{configuredProviders.data.filter((config) => config.status === "ready" && (config.adapterType === "openai_compatible" || config.adapterType === "oauth")).map((config) => <option key={config.id} value={config.id}>{config.displayName}</option>)}</select></section> : null}
            {isAuthenticated && batchList.data?.length ? <section className="mt-5 rounded-2xl border border-white/9 bg-[#121721]/90 p-4 shadow-xl shadow-black/10"><div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center"><div><p className="font-mono-ui text-[10px] tracking-[.13em] text-emerald-300">CANDIDATE REVIEW</p><h2 className="mt-1 text-sm font-semibold">เปิดและแก้ไข Candidate EDL</h2><p className="mt-1 text-[11px] text-slate-500">เลือกแผนที่ไม่ซ้ำจาก AI-analyzed footage แล้วแก้ JSON หรือ timeline ก่อนอนุมัติ</p></div><select aria-label="เลือก batch สำหรับตรวจ candidate" value={activeBatchId ?? ""} onChange={(event) => { setActiveBatchId(event.target.value ? Number(event.target.value) : null); setActiveCandidateId(null); }} className="h-9 rounded-lg border border-white/10 bg-[#0b0e14] px-3 text-xs text-slate-200 outline-none focus:border-emerald-300/45"><option value="">เลือก batch</option>{batchList.data.map((batch) => <option key={batch.id} value={batch.id}>{batch.label} · {batch.acceptedCount}/{batch.requestedCount}</option>)}</select></div>{activeBatchId ? <div className="mt-4 grid gap-2 md:grid-cols-2 xl:grid-cols-3">{candidateList.isLoading ? <p className="text-xs text-slate-500">กำลังโหลด candidate EDL…</p> : candidateList.data?.length ? candidateList.data.map((candidate) => <button key={candidate.id} onClick={() => openBatchCandidate(candidate)} className={`rounded-xl border p-3 text-left transition ${activeCandidateId === candidate.id ? "border-emerald-300/45 bg-emerald-300/[.075]" : "border-white/8 bg-black/15 hover:border-white/18 hover:bg-white/[.035]"}`}><div className="flex items-center justify-between"><span className="font-mono-ui text-[10px] text-emerald-200">CANDIDATE {String(candidate.sequenceNumber).padStart(2, "0")}</span><span className="font-mono-ui text-[9px] text-slate-500">SIM {candidate.similarityScore}%</span></div><p className="mt-2 text-xs font-medium text-slate-200">{candidate.status === "approved" ? "อนุมัติแล้ว" : "พร้อมตรวจ edit plan"}</p><p className="mt-1 text-[10px] text-slate-500">เลือกเพื่อเปิดใน EDL และ timeline</p></button>) : <p className="text-xs text-slate-500">batch นี้ยังไม่มี candidate ที่ผ่าน uniqueness gate</p>}</div> : <p className="mt-4 border-t border-white/8 pt-3 text-xs text-slate-500">สร้างหรือเลือก batch เพื่อเปิด candidate EDL ที่ AI จัดจาก footage analysis</p>}</section> : null}
          </div>
        </main>
      </div>
    </div>
  );
}
