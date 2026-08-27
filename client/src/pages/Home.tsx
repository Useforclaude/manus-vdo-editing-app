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
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

const previewImage = "/manus-storage/wildlife-reel-preview_0d6bfe4d.jpg";

const providerLabels = { gemini: "Gemini", claude: "Claude", gpt: "GPT" } as const;
const compositionLabels = { remotion: "Remotion", hyperframes: "HyperFrames" } as const;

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

function SourceCard({ label, detail, active = false }: { label: string; detail: string; active?: boolean }) {
  return (
    <button className={`group flex w-full items-center gap-3 rounded-xl border p-2 text-left transition-all duration-200 ${active ? "border-emerald-300/40 bg-emerald-300/[.08]" : "border-white/7 bg-white/[.025] hover:border-white/15 hover:bg-white/[.05]"}`}>
      <div className="relative h-11 w-9 shrink-0 overflow-hidden rounded-md bg-slate-800">
        <img src={previewImage} alt="ภาพตัวอย่างช็อตสัตว์" className="h-full w-full object-cover opacity-80" />
        {active && <span className="absolute inset-0 grid place-items-center bg-emerald-400/20"><Play className="h-3 w-3 fill-white text-white" /></span>}
      </div>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs font-medium text-slate-100">{label}</span>
        <span className="mt-0.5 block font-mono-ui text-[10px] text-slate-500">{detail}</span>
      </span>
      <MoreHorizontal className="h-4 w-4 shrink-0 text-slate-600 group-hover:text-slate-300" />
    </button>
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
  const utils = trpc.useUtils();
  const projectList = trpc.reels.list.useQuery(undefined, { enabled: isAuthenticated });
  const renderJobs = trpc.reels.renderJobs.useQuery(
    { id: projectId ?? 0 },
    { enabled: isAuthenticated && projectId !== null, refetchInterval: 4000 },
  );
  const createProject = trpc.reels.create.useMutation();
  const updateEditPlan = trpc.reels.updateEditPlan.useMutation();
  const queueRender = trpc.reels.queueRender.useMutation();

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
    setValidationMessage("แผนใหม่พร้อมแก้ไขและบันทึก");
    toast.success("สร้างพื้นที่สำหรับแบตช์ใหม่แล้ว");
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

  async function persistPlan(approvedPlan: EditPlan) {
    let id = projectId;
    if (!id) {
      const created = await createProject.mutateAsync({ title, analysisProvider: provider, compositionMode });
      id = created.id;
      setProjectId(id);
    }
    await updateEditPlan.mutateAsync({ id, edl: approvedPlan, analysisProvider: provider, compositionMode });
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
                  <div className="flex items-center justify-between"><div><p className="text-sm font-semibold">แหล่งวิดีโอ</p><p className="mt-1 text-[11px] text-slate-500">3 ช็อตที่เลือกจาก AI Analyzer</p></div><button className="grid h-7 w-7 place-items-center rounded-lg border border-white/10 text-emerald-300 hover:bg-white/[.05]"><FolderPlus className="h-3.5 w-3.5" /></button></div>
                  <div className="mt-4 space-y-2"><SourceCard active label="Establishing / golden hour" detail="shot_01.mp4 · 06.2s" /><SourceCard label="Detail / slow movement" detail="shot_02.mp4 · 07.8s" /><SourceCard label="Closing / eye contact" detail="shot_03.mp4 · 12.2s" /></div>
                  <div className="mt-4 border-t border-white/8 pt-4"><div className="flex items-center gap-2"><span className="grid h-7 w-7 place-items-center rounded-lg bg-violet-400/15 text-violet-300"><AudioLines className="h-3.5 w-3.5" /></span><span><span className="block text-xs font-medium">narration_master.wav</span><span className="font-mono-ui text-[10px] text-slate-500">00:28 · voiceover</span></span></div><div className="mt-3 flex h-5 items-center gap-px overflow-hidden opacity-55">{Array.from({ length: 34 }).map((_, index) => <span key={index} style={{ height: `${20 + ((index * 17) % 75)}%` }} className="w-1 rounded-full bg-violet-300" />)}</div></div>
                </div>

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
                <div className="rounded-2xl border border-white/9 bg-[#121721]/90 p-4 shadow-xl shadow-black/10"><div className="flex items-center justify-between"><div><p className="text-sm font-semibold">Edit Decision List</p><p className="mt-1 text-[11px] text-slate-500">แก้ไข JSON ได้โดยตรง</p></div><FileJson className="h-4 w-4 text-emerald-300" /></div><textarea value={edlText} onChange={(event) => { setEdlText(event.target.value); setValidationMessage("มีการแก้ไขที่ยังไม่ได้ตรวจสอบ"); }} spellCheck={false} className="font-mono-ui mt-4 h-64 w-full resize-y rounded-xl border border-white/8 bg-[#090c12] p-3 text-[10px] leading-5 text-slate-300 outline-none transition placeholder:text-slate-600 focus:border-emerald-300/45 focus:ring-1 focus:ring-emerald-300/20" /><div className="mt-3 flex items-start gap-2"><span className={`mt-0.5 ${validationMessage.includes("พร้อม") ? "text-emerald-300" : "text-amber-300"}`}>{validationMessage.includes("พร้อม") ? <Check className="h-3.5 w-3.5" /> : <AlertCircle className="h-3.5 w-3.5" />}</span><p className="text-[11px] leading-4 text-slate-400">{validationMessage}</p></div><Button onClick={validateAndApply} variant="outline" className="mt-4 h-9 w-full border-white/10 bg-white/[.025] text-xs text-slate-200 hover:bg-white/[.07] hover:text-white">ตรวจสอบและอัปเดต Timeline</Button></div>

                <div className="rounded-2xl border border-white/9 bg-[#121721]/90 p-4"><p className="text-sm font-semibold">การประมวลผล</p><div className="mt-4 space-y-3"><label className="block"><span className="mb-1.5 block font-mono-ui text-[10px] tracking-[.12em] text-slate-500">AI ANALYZER</span><select value={provider} onChange={(event) => setProvider(event.target.value as keyof typeof providerLabels)} className="h-9 w-full appearance-none rounded-lg border border-white/10 bg-[#0b0e14] px-3 text-xs text-slate-100 outline-none focus:border-emerald-300/45"><option value="gemini">Gemini · วิเคราะห์ภาพและโครงเรื่อง</option><option value="claude">Claude · วางลำดับการเล่าเรื่อง</option><option value="gpt">GPT · สร้างคำบรรยายและ EDL</option></select></label><label className="block"><span className="mb-1.5 block font-mono-ui text-[10px] tracking-[.12em] text-slate-500">COMPOSITION ENGINE</span><select value={compositionMode} onChange={(event) => setCompositionMode(event.target.value as keyof typeof compositionLabels)} className="h-9 w-full appearance-none rounded-lg border border-white/10 bg-[#0b0e14] px-3 text-xs text-slate-100 outline-none focus:border-emerald-300/45"><option value="remotion">Remotion · sequence และ render หลัก</option><option value="hyperframes">HyperFrames · kinetic typography</option></select></label></div><div className="mt-4 rounded-lg border border-dashed border-white/10 bg-white/[.018] p-3"><p className="text-[11px] font-medium text-slate-300">{compositionMode === "remotion" ? "Remotion + FFmpeg" : "HyperFrames fallback"}</p><p className="mt-1 text-[10px] leading-4 text-slate-500">{compositionMode === "remotion" ? "จัดลำดับ ตัดต่อ และ encode MP4 ตาม EDL ที่อนุมัติ" : "ใช้เมื่อ title card และ motion graphic ต้องอาศัย HTML/CSS/GSAP"}</p></div></div>

                <div id="render-status" className={`rounded-2xl border p-4 ${renderState === "failed" ? "border-rose-300/20 bg-rose-300/[.055]" : renderState === "complete" ? "border-emerald-300/20 bg-emerald-300/[.055]" : renderState ? "border-amber-300/20 bg-amber-300/[.055]" : "border-emerald-300/15 bg-emerald-300/[.04]"}`}><div className="flex items-center gap-2"><span className={`grid h-7 w-7 place-items-center rounded-full ${renderState === "failed" ? "bg-rose-300/15 text-rose-200" : renderState === "complete" ? "bg-emerald-300/15 text-emerald-200" : renderState ? "bg-amber-300/15 text-amber-200" : "bg-emerald-300/15 text-emerald-200"}`}>{renderState === "queued" || renderState === "rendering" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : renderState === "failed" ? <AlertCircle className="h-3.5 w-3.5" /> : <CircleCheckBig className="h-3.5 w-3.5" />}</span><div><p className="text-xs font-semibold">{renderState === "complete" ? "MP4 พร้อมดาวน์โหลด" : renderState === "failed" ? "งานเรนเดอร์หยุดทำงาน" : renderState ? "อยู่ในคิวเรนเดอร์" : "พร้อมสร้าง MP4"}</p><p className="text-[10px] text-slate-500">{renderState === "complete" ? "ไฟล์ผลลัพธ์ถูกจัดเก็บและพร้อมส่งมอบ" : renderState === "failed" ? latestRender?.errorMessage || "ตรวจสอบ EDL หรือ renderer แล้วลองใหม่" : renderState ? latestRender?.stage || "รอ worker รับงานและประมวลผล" : "บันทึก EDL แล้วอนุมัติเมื่อพร้อม"}</p></div></div>{renderState === "queued" || renderState === "rendering" ? <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-amber-100/10"><div style={{ width: `${Math.max(6, renderProgress)}%` }} className="h-full rounded-full bg-amber-300 transition-[width] duration-300" /></div> : null}{renderState === "complete" && latestRender?.outputUrl ? <a href={latestRender.outputUrl} download className="mt-3 flex h-9 items-center justify-center rounded-lg bg-emerald-300 px-3 text-xs font-semibold text-[#0a1614] transition hover:bg-emerald-200">ดาวน์โหลด MP4</a> : null}</div>
              </section>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
