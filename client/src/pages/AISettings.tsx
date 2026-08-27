import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { trpc } from "@/lib/trpc";
import { ArrowLeft, BrainCircuit, CheckCircle2, ChevronRight, KeyRound, Link2, LockKeyhole, Plus, PlugZap, ServerCog, ShieldCheck, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Link } from "wouter";

type AdapterType = "openai_compatible" | "oauth" | "local_bridge" | "mcp";
type Protocol = "openai" | "anthropic" | "custom";
type Model = { id: string; label: string };

const providerMeta = {
  builtin: { icon: BrainCircuit, tone: "emerald", title: "AI ในระบบ", subtitle: "พร้อมเริ่มวิเคราะห์ footage", description: "ใช้ model ที่รองรับ multimodal และ structured JSON ผ่าน backend ของแอป" },
  openai: { icon: PlugZap, tone: "sky", title: "OpenAI API", subtitle: "API key เมื่อพร้อม", description: "เหมาะกับ story beats, captions และ EDL แบบมีโครงสร้าง" },
  anthropic: { icon: ServerCog, tone: "amber", title: "Anthropic API", subtitle: "API key เมื่อพร้อม", description: "เหมาะกับ editorial reasoning และการตรวจ narrative" },
  google: { icon: Link2, tone: "violet", title: "Google Gemini API", subtitle: "API key เมื่อพร้อม", description: "เหมาะกับ multimodal analysis และ context ที่ยาว" },
  mcp: { icon: LockKeyhole, tone: "slate", title: "Custom MCP adapter", subtitle: "ขึ้นกับ connector ที่ตั้งค่า", description: "ใช้กับ remote endpoint ของคุณ ไม่ใช่ MCP ส่วนตัวของบัญชีโดยอัตโนมัติ" },
} as const;

const toneStyles = {
  emerald: "border-emerald-300/20 bg-emerald-300/[.05] text-emerald-200",
  sky: "border-sky-300/20 bg-sky-300/[.05] text-sky-200",
  amber: "border-amber-300/20 bg-amber-300/[.05] text-amber-200",
  violet: "border-violet-300/20 bg-violet-300/[.05] text-violet-200",
  slate: "border-white/10 bg-white/[.025] text-slate-300",
} as const;

const adapterLabels: Record<AdapterType, string> = {
  openai_compatible: "OpenAI-compatible API",
  oauth: "OAuth connection",
  local_bridge: "Local companion bridge",
  mcp: "Remote MCP adapter",
};

function ProviderCard({ id, meta, ready }: { id: string; meta: (typeof providerMeta)[keyof typeof providerMeta]; ready: boolean }) {
  const Icon = meta.icon;
  return <article className={`rounded-2xl border p-5 ${toneStyles[meta.tone]}`}>
    <div className="flex items-start justify-between gap-4"><span className="grid h-10 w-10 place-items-center rounded-xl bg-black/20"><Icon className="h-5 w-5" /></span><span className={`rounded-full border px-2.5 py-1 font-mono-ui text-[9px] tracking-[.08em] ${ready ? "border-emerald-300/25 bg-emerald-300/10 text-emerald-200" : "border-white/10 bg-black/15 text-slate-400"}`}>{ready ? "READY" : id === "mcp" ? "OPTIONAL" : "NOT CONFIGURED"}</span></div>
    <h2 className="mt-5 text-base font-semibold text-white">{meta.title}</h2><p className="mt-1 text-xs font-medium opacity-75">{meta.subtitle}</p><p className="mt-3 min-h-10 text-xs leading-5 text-slate-300/80">{meta.description}</p>
    {id === "builtin" ? <div className="mt-5 flex items-center gap-2 text-xs font-medium text-emerald-200"><CheckCircle2 className="h-4 w-4" />พร้อมใช้จาก AI Analyzer</div> : <p className="mt-5 border-t border-white/10 pt-4 text-[11px] leading-5 text-slate-400">เพิ่มผ่าน form ด้านล่าง แล้วเลือกวิธี auth ที่ provider รองรับ</p>}
  </article>;
}

export default function AISettings() {
  const { isAuthenticated } = useAuth();
  const utils = trpc.useUtils();
  const providers = trpc.reels.aiProviders.useQuery(undefined, { enabled: isAuthenticated });
  const configs = trpc.reels.providerConfigs.useQuery(undefined, { enabled: isAuthenticated });
  const saveConfig = trpc.reels.createProviderConfig.useMutation();
  const startOpenRouterOAuth = trpc.reels.startOpenRouterOAuth.useMutation();
  const [displayName, setDisplayName] = useState("");
  const [adapterType, setAdapterType] = useState<AdapterType>("openai_compatible");
  const [protocol, setProtocol] = useState<Protocol>("openai");
  const [baseUrl, setBaseUrl] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [headerName, setHeaderName] = useState("");
  const [headerValue, setHeaderValue] = useState("");
  const [models, setModels] = useState<Model[]>([{ id: "", label: "" }]);
  const configured = new Map((providers.data ?? []).map((provider) => [provider.id, provider]));
  const needsUrl = adapterType !== "oauth";

  const updateModel = (index: number, patch: Partial<Model>) => setModels((current) => current.map((model, modelIndex) => modelIndex === index ? { ...model, ...patch } : model));
  const saveMetadata = () => {
    const validModels = models.filter((model) => model.id.trim() && model.label.trim());
    const headers = headerName.trim() && headerValue.trim() ? { [headerName.trim()]: headerValue.trim() } : {};
    if (!displayName.trim()) return toast.error("กรุณาระบุชื่อ provider");
    if (needsUrl && !baseUrl.trim()) return toast.error("กรุณาระบุ Base URL");
    if (adapterType === "openai_compatible" && validModels.length === 0) return toast.error("เพิ่มอย่างน้อยหนึ่ง model ID");
    saveConfig.mutate({ displayName: displayName.trim(), adapterType, protocol, baseUrl: baseUrl.trim() || undefined, models: validModels, apiKey: apiKey.trim() || undefined, headers }, {
      onSuccess: () => { toast.success("บันทึก provider แล้ว", { description: "credential ถูกเข้ารหัสและไม่แสดงกลับมายังหน้าเว็บ" }); setDisplayName(""); setBaseUrl(""); setApiKey(""); setHeaderName(""); setHeaderValue(""); setModels([{ id: "", label: "" }]); void utils.reels.providerConfigs.invalidate(); },
      onError: (error) => toast.error("บันทึก provider ไม่สำเร็จ", { description: error.message }),
    });
  };
  const connectOpenRouter = () => startOpenRouterOAuth.mutate(undefined, { onSuccess: ({ authorizeUrl }) => window.location.assign(authorizeUrl), onError: (error) => toast.error("เริ่มการเชื่อม OpenRouter ไม่สำเร็จ", { description: error.message }) });

  return <main className="studio-grid min-h-screen bg-[#0b0e14] px-4 py-6 text-slate-100 md:px-8 md:py-10"><div className="mx-auto max-w-6xl">
    <Link href="/"><Button variant="ghost" className="-ml-3 h-9 text-xs text-slate-400 hover:bg-white/[.05] hover:text-white"><ArrowLeft className="mr-1.5 h-3.5 w-3.5" />กลับสู่พื้นที่ตัดต่อ</Button></Link>
    <header className="mt-8 flex flex-col justify-between gap-5 border-b border-white/10 pb-7 md:flex-row md:items-end"><div><p className="font-mono-ui text-[10px] tracking-[.18em] text-emerald-300">AI CONTROL PLANE</p><h1 className="mt-2 text-3xl font-semibold tracking-tight md:text-4xl">ตั้งค่า AI Analysis</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-slate-400">กำหนด brain สำหรับทำความเข้าใจ footage, แตก usable segments, วาง story beats และสร้าง EDL ที่แก้ไขได้</p></div><div className="rounded-xl border border-white/10 bg-[#121721]/85 px-4 py-3"><p className="font-mono-ui text-[9px] tracking-[.13em] text-slate-500">SECURITY RULE</p><p className="mt-1 text-xs text-slate-300">credential ไม่แสดงหลังบันทึก</p></div></header>
    <section className="mt-7 grid gap-4 md:grid-cols-2">{Object.entries(providerMeta).map(([id, meta]) => <ProviderCard key={id} id={id} meta={meta} ready={configured.get(id)?.ready ?? id === "builtin"} />)}</section>
    <section className="mt-7 grid gap-6 lg:grid-cols-[1.25fr_.75fr]"><article className="rounded-2xl border border-white/10 bg-[#121721]/95 p-5 md:p-6"><div className="flex items-start justify-between"><div><p className="font-mono-ui text-[10px] tracking-[.14em] text-emerald-300">CUSTOM CONNECTION</p><h2 className="mt-1 text-lg font-semibold">เพิ่ม AI Provider</h2></div><span className="rounded-lg border border-white/10 bg-black/20 px-2.5 py-1 font-mono-ui text-[9px] text-slate-400">CONNECTION SETUP</span></div><p className="mt-2 text-xs leading-5 text-slate-400">กำหนด endpoint, protocol, credential และ model IDs แบบเดียวกับ form ตัวอย่างของคุณ</p>
      <div className="mt-6 grid gap-4"><div><Label htmlFor="provider-name" className="text-xs text-slate-300">Display name</Label><Input id="provider-name" value={displayName} onChange={(event) => setDisplayName(event.target.value)} placeholder="เช่น OpenRouter งานวิเคราะห์" className="mt-2 border-white/10 bg-black/25 text-slate-100 placeholder:text-slate-600" /></div><div className="grid gap-4 sm:grid-cols-2"><div><Label htmlFor="adapter-type" className="text-xs text-slate-300">Connection type</Label><select id="adapter-type" value={adapterType} onChange={(event) => setAdapterType(event.target.value as AdapterType)} className="mt-2 h-10 w-full rounded-md border border-white/10 bg-black/25 px-3 text-sm text-slate-100 outline-none focus:border-emerald-300/45"><option value="openai_compatible">OpenAI-compatible API</option><option value="oauth">OAuth connection</option><option value="local_bridge">Local companion bridge</option><option value="mcp">Remote MCP adapter</option></select></div><div><Label htmlFor="protocol" className="text-xs text-slate-300">Protocol</Label><select id="protocol" value={protocol} onChange={(event) => setProtocol(event.target.value as Protocol)} className="mt-2 h-10 w-full rounded-md border border-white/10 bg-black/25 px-3 text-sm text-slate-100 outline-none focus:border-emerald-300/45"><option value="openai">OpenAI compatible</option><option value="anthropic">Anthropic compatible</option><option value="custom">Custom / adapter-specific</option></select></div></div>{needsUrl && <div><Label htmlFor="base-url" className="text-xs text-slate-300">Base URL</Label><Input id="base-url" value={baseUrl} onChange={(event) => setBaseUrl(event.target.value)} placeholder={adapterType === "local_bridge" ? "เช่น https://bridge.yourdomain.com/v1" : "เช่น https://api.provider.com/v1"} className="mt-2 border-white/10 bg-black/25 font-mono-ui text-xs text-slate-100 placeholder:text-slate-600" /><p className="mt-1.5 text-[10px] leading-4 text-slate-500">ห้ามใส่ `localhost` ใน public web app; สำหรับ OpenCode/9Router ใช้ companion bridge ที่ poll จากเครื่องคุณ</p></div>}<div className="rounded-xl border border-dashed border-white/12 bg-black/15 p-3.5"><div className="flex items-center justify-between"><div><p className="text-xs font-medium text-slate-200">API key / custom header</p><p className="mt-0.5 text-[11px] text-slate-500">optional · ส่งผ่าน HTTPS และเข้ารหัสทันทีฝั่ง server</p></div><KeyRound className="h-4 w-4 text-emerald-300" /></div><div className="mt-3 grid gap-2"><Input type="password" autoComplete="new-password" value={apiKey} onChange={(event) => setApiKey(event.target.value)} placeholder="API key (เว้นว่างได้ หากใช้ header หรือ OAuth)" className="border-white/10 bg-black/25 font-mono-ui text-xs text-slate-100 placeholder:text-slate-600" /><div className="grid grid-cols-2 gap-2"><Input value={headerName} onChange={(event) => setHeaderName(event.target.value)} placeholder="Header name เช่น X-API-Key" className="border-white/10 bg-black/25 font-mono-ui text-xs text-slate-100 placeholder:text-slate-600" /><Input type="password" autoComplete="new-password" value={headerValue} onChange={(event) => setHeaderValue(event.target.value)} placeholder="Header value" className="border-white/10 bg-black/25 font-mono-ui text-xs text-slate-100 placeholder:text-slate-600" /></div></div><p className="mt-2 text-[10px] leading-4 text-emerald-200/75">ระบบไม่แสดง key หลังบันทึก; เปลี่ยน key ได้โดยสร้างการเชื่อมต่อใหม่</p></div><div><div className="flex items-center justify-between"><Label className="text-xs text-slate-300">Models</Label><button onClick={() => setModels((current) => [...current, { id: "", label: "" }])} className="flex items-center gap-1 text-[11px] font-medium text-emerald-200 hover:text-emerald-100"><Plus className="h-3.5 w-3.5" />เพิ่ม model</button></div><div className="mt-2 space-y-2">{models.map((model, index) => <div key={index} className="grid grid-cols-[1fr_1fr_auto] gap-2"><Input value={model.id} onChange={(event) => updateModel(index, { id: event.target.value })} placeholder="model-id" className="border-white/10 bg-black/25 font-mono-ui text-xs text-slate-100 placeholder:text-slate-600" /><Input value={model.label} onChange={(event) => updateModel(index, { label: event.target.value })} placeholder="ชื่อที่แสดง" className="border-white/10 bg-black/25 text-xs text-slate-100 placeholder:text-slate-600" /><button type="button" disabled={models.length === 1} onClick={() => setModels((current) => current.filter((_, modelIndex) => modelIndex !== index))} className="grid h-10 w-10 place-items-center rounded-md border border-white/10 text-slate-500 disabled:opacity-30 hover:bg-white/[.05] hover:text-rose-300"><Trash2 className="h-3.5 w-3.5" /></button></div>)}</div></div><Button onClick={saveMetadata} disabled={saveConfig.isPending || !isAuthenticated} className="mt-1 bg-emerald-300 text-slate-950 hover:bg-emerald-200">{saveConfig.isPending ? "กำลังบันทึก…" : "บันทึก Provider connection"}<ChevronRight className="ml-1 h-4 w-4" /></Button></div></article>
      <aside className="rounded-2xl border border-white/10 bg-black/20 p-5"><div className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-emerald-300" /><h2 className="text-sm font-semibold">สถานะการเชื่อมต่อ</h2></div><div className="mt-4 space-y-2">{configs.data?.length ? configs.data.map((config) => <div key={config.id} className="rounded-xl border border-white/8 bg-white/[.025] p-3"><div className="flex items-center justify-between gap-3"><p className="truncate text-xs font-medium text-slate-200">{config.displayName}</p><span className="font-mono-ui text-[9px] text-slate-500">{config.status.toUpperCase()}</span></div><p className="mt-1 text-[11px] text-slate-500">{adapterLabels[config.adapterType]} · {config.protocol}</p>{config.baseUrl && <p className="mt-1 truncate font-mono-ui text-[10px] text-slate-600">{config.baseUrl}</p>}</div>) : <div className="rounded-xl border border-dashed border-white/10 p-4 text-center"><p className="text-xs text-slate-400">ยังไม่มี custom provider</p><p className="mt-1 text-[11px] leading-5 text-slate-600">AI ในระบบพร้อมใช้งานแล้ว หรือเพิ่ม endpoint ด้านซ้าย</p></div>}</div><div className="mt-5 border-t border-white/10 pt-4"><p className="font-mono-ui text-[9px] tracking-[.12em] text-slate-500">WHAT TO USE</p><dl className="mt-3 space-y-3 text-[11px] leading-5"><div><dt className="font-medium text-slate-300">OpenRouter / Z.ai API</dt><dd className="text-slate-500">เลือก OpenAI-compatible, ใส่ base URL, API key และ model IDs</dd></div><div><dt className="font-medium text-slate-300">OpenCode / 9Router บนเครื่อง</dt><dd className="text-slate-500">เลือก Local companion bridge; bridge เป็นฝ่าย poll ออกจากเครื่องคุณ</dd></div><div><dt className="font-medium text-slate-300">บัญชีแบบ subscription</dt><dd className="text-slate-500">ใช้ OAuth เฉพาะ provider ที่ออก OAuth flow อย่างเป็นทางการ</dd></div></dl></div><div className="mt-5 rounded-xl border border-sky-300/15 bg-sky-300/[.045] p-3"><p className="text-xs font-semibold text-sky-100">OpenRouter OAuth</p><p className="mt-1 text-[11px] leading-5 text-slate-400">ยืนยันสิทธิ์กับ OpenRouter โดยตรงผ่าน PKCE แล้วเข้ารหัส key ก่อนบันทึก</p><Button onClick={connectOpenRouter} disabled={!isAuthenticated || startOpenRouterOAuth.isPending} variant="outline" className="mt-3 h-8 w-full border-sky-300/20 bg-sky-300/10 text-xs text-sky-100 hover:bg-sky-300/20 hover:text-white">{startOpenRouterOAuth.isPending ? "กำลังเปิด OpenRouter…" : "เชื่อม OpenRouter ด้วย OAuth"}</Button></div></aside>
    </section>
  </div></main>;
}
