import { useState, useEffect, useRef, useCallback } from "react";
import { useParams, Link } from "react-router-dom";
import { ArrowLeft, Target, Globe, Clock, TrendingUp, TrendingDown, Minus, RefreshCw, AlertCircle, ExternalLink, Trophy, Users, Calendar, Loader2 } from "lucide-react";
import { api } from "../lib/api";

interface RankHistoryEntry { date: string; position: number | null; page: number | null; title: string; snippet: string }
interface Competitor { position: number; url: string; domain: string; title: string; snippet: string }
interface TrackingData {
    _id: string; keyword: string; url: string; domain: string; currentPosition: number | null; currentPage: number | null; bestPosition: number | null; positionChange: number; rankHistory: RankHistoryEntry[]; competitors: Competitor[]; active: boolean; lastChecked: string | null; status: string; createdAt: string;
}

export default function RankDetail() {
    const { id } = useParams();
    const [tracking, setTracking] = useState<TrackingData | null>(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [activeTab, setActiveTab] = useState("overview");
    const chartRef = useRef<HTMLCanvasElement>(null);

    const fetchTracking = useCallback(async () => {
        if (!id) return;
        const { ranking } = await api.rankings.getById(id);
        setTracking(ranking);
        setLoading(false);
    }, [id]);

    const handleRefresh = async () => {
        if (!tracking) return;
        setRefreshing(true);
        await api.rankings.refresh(tracking._id);
        await fetchTracking();
        setRefreshing(false);
    };

    const drawChart = useCallback(() => {
        const canvas = chartRef.current;
        if (!canvas || !tracking) return;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        const history = tracking.rankHistory.filter((h) => h.position !== null).sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
        if (history.length === 0) return;
        const dpr = window.devicePixelRatio || 1;
        const rect = canvas.getBoundingClientRect();
        canvas.width = rect.width * dpr;
        canvas.height = rect.height * dpr;
        ctx.scale(dpr, dpr);
        const w = rect.width; const h = rect.height;
        const padding = { top: 30, right: 30, bottom: 50, left: 50 };
        const chartW = w - padding.left - padding.right;
        const chartH = h - padding.top - padding.bottom;
        ctx.clearRect(0, 0, w, h);
        const positions = history.map((h) => h.position!);
        const minPos = Math.max(1, Math.min(...positions) - 2);
        const maxPos = Math.max(...positions) + 2;
        const styles = getComputedStyle(document.documentElement);
        const borderColor = styles.getPropertyValue("--border").trim() || "rgba(128,128,128,0.2)";
        const primaryColor = styles.getPropertyValue("--accent").trim() || "#3b82f6";
        const textColor = styles.getPropertyValue("--muted-foreground").trim() || "rgba(128,128,128,0.5)";
        const bgColor = styles.getPropertyValue("--background").trim() || "#ffffff";
        ctx.strokeStyle = borderColor; ctx.lineWidth = 1;
        for (let i = 0; i <= 5; i++) {
            const y = padding.top + (chartH / 5) * i;
            ctx.beginPath(); ctx.moveTo(padding.left, y); ctx.lineTo(w - padding.right, y); ctx.stroke();
            const posVal = Math.round(minPos + ((maxPos - minPos) / 5) * i);
            ctx.fillStyle = textColor; ctx.font = "11px Outfit"; ctx.textAlign = "right"; ctx.fillText(`#${posVal}`, padding.left - 8, y + 4);
        }
        ctx.fillStyle = textColor; ctx.font = "10px Outfit"; ctx.textAlign = "center";
        const step = Math.max(1, Math.floor(history.length / Math.min(history.length, 7)));
        for (let i = 0; i < history.length; i += step) {
            const x = padding.left + (chartW / Math.max(history.length - 1, 1)) * i;
            const date = new Date(history[i].date);
            ctx.fillText(`${date.getMonth() + 1}/${date.getDate()}`, x, h - padding.bottom + 20);
        }
        ctx.beginPath(); ctx.strokeStyle = primaryColor; ctx.lineWidth = 2.5;
        history.forEach((entry, i) => {
            const x = padding.left + (chartW / Math.max(history.length - 1, 1)) * i;
            const y = padding.top + ((entry.position! - minPos) / (maxPos - minPos)) * chartH;
            if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        });
        ctx.stroke();
        history.forEach((entry, i) => {
            const x = padding.left + (chartW / Math.max(history.length - 1, 1)) * i;
            const y = padding.top + ((entry.position! - minPos) / (maxPos - minPos)) * chartH;
            ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fillStyle = primaryColor; ctx.fill();
            ctx.beginPath(); ctx.arc(x, y, 2, 0, Math.PI * 2); ctx.fillStyle = bgColor; ctx.fill();
        });
    }, [tracking]);

    const getChangeIndicator = (change: number) => {
        if (change > 0) return { icon: <TrendingUp size={16} />, text: `+${change}`, class: "text-emerald-500" };
        if (change < 0) return { icon: <TrendingDown size={16} />, text: `${change}`, class: "text-danger" };
        return { icon: <Minus size={16} />, text: "-", class: "text-muted-foreground" };
    };

    const getPositionColor = (pos: number | null) => (pos === null ? "text-muted-foreground" : pos <= 3 ? "text-emerald-500" : pos <= 10 ? "text-primary" : pos <= 20 ? "text-accent" : "text-danger");

    useEffect(() => { void fetchTracking(); }, [fetchTracking]);
    useEffect(() => { if (tracking && tracking.rankHistory.length > 0 && chartRef.current) drawChart(); }, [tracking, activeTab, drawChart]);

    if (loading) return <div className="min-h-screen bg-background flex items-center justify-center"><div className="size-8 border-2 border-primary border-t-transparent rounded-full animate-spin" /></div>;
    if (!tracking) return <div className="min-h-screen bg-background flex items-center justify-center"><div className="text-center glass-strong rounded-2xl p-10"><AlertCircle size={48} className="mx-auto text-danger mb-4" /><h2 className="text-xl font-bold text-foreground mb-2">Tracking Not Found</h2><Link to="/rank-tracker" className="bg-primary px-5 py-2.5 rounded-xl text-sm font-semibold text-primary-foreground mt-4 inline-block" style={{ color: "var(--background)" }}>Back to Rank Tracker</Link></div></div>;

    const change = getChangeIndicator(tracking.positionChange);
    const tabs = [{ id: "overview", label: "Overview" }, { id: "competitors", label: `Competitors (${tracking.competitors.length})` }, { id: "history", label: "History" }];

    return (
        <div className="min-h-screen pt-16 md:pt-24 bg-background"><div className="max-w-7xl mx-auto px-4 sm:px-6 py-8"><div className="mb-8"><Link to="/rank-tracker" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-4 transition-colors"><ArrowLeft size={16} />Back to Rank Tracker</Link><div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4"><div><h1 className="text-2xl sm:text-3xl font-medium text-foreground">"<span className="gradient-text">{tracking.keyword}</span>"</h1><div className="flex items-center gap-2 mt-1 text-sm text-muted-foreground"><Globe size={14} /><span>{tracking.domain}</span><a href={tracking.url} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline flex items-center gap-1">Visit <ExternalLink size={12} /></a></div></div><button onClick={() => void handleRefresh()} disabled={refreshing || tracking.status === "checking"} className="glass px-4 py-2.5 rounded-xl text-sm font-medium flex items-center gap-2 hover:bg-muted/50 transition-all disabled:opacity-50 self-start text-foreground"><RefreshCw size={16} className={refreshing ? "animate-spin" : ""} />Refresh Now</button></div></div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6" style={{ animationDelay: "100ms" }}><div className="glass-strong rounded-2xl p-6 text-center"><p className="text-xs text-muted-foreground mb-2 flex items-center justify-center gap-1"><Target size={14} />Current Position</p>{tracking.status === "checking" ? <Loader2 size={32} className="animate-spin mx-auto text-primary" /> : <p className={`text-4xl font-bold ${getPositionColor(tracking.currentPosition)}`}>{tracking.currentPosition ? `#${tracking.currentPosition}` : "Not Ranked"}</p>}</div><div className="glass rounded-2xl p-6 text-center"><p className="text-xs text-muted-foreground mb-2 flex items-center justify-center gap-1"><TrendingUp size={14} />Position Change</p><div className={`text-3xl font-bold flex items-center justify-center gap-2 ${change.class}`}>{change.icon}{change.text}</div></div><div className="glass rounded-2xl p-6 text-center"><p className="text-xs text-muted-foreground mb-2 flex items-center justify-center gap-1"><Trophy size={14} />Best Position</p><p className={`text-3xl font-bold ${getPositionColor(tracking.bestPosition)}`}>{tracking.bestPosition ? `#${tracking.bestPosition}` : "-"}</p></div><div className="glass rounded-2xl p-6 text-center"><p className="text-xs text-muted-foreground mb-2 flex items-center justify-center gap-1"><Calendar size={14} />Data Points</p><p className="text-3xl font-bold text-accent">{tracking.rankHistory.length}</p><p className="text-xs text-muted-foreground mt-1">{tracking.lastChecked ? `Last: ${new Date(tracking.lastChecked).toLocaleDateString()}` : "Never checked"}</p></div></div>
        <div className="flex gap-1 mb-6 overflow-x-auto pb-1" style={{ animationDelay: "200ms" }}>{tabs.map((tab) => <button key={tab.id} onClick={() => setActiveTab(tab.id)} className={`px-5 py-2.5 rounded-xl text-sm font-medium transition-all whitespace-nowrap ${activeTab === tab.id ? "bg-primary text-primary-foreground" : "glass text-muted-foreground hover:text-foreground hover:bg-muted/50"}`} style={activeTab === tab.id ? { color: "var(--background)" } : {}}>{tab.label}</button>)}</div>
        <div key={activeTab}>{activeTab === "overview" && <div className="glass rounded-2xl p-6"><h3 className="text-lg font-semibold text-foreground mb-4 flex items-center gap-2"><TrendingUp size={20} className="text-primary" />Ranking History</h3>{tracking.rankHistory.filter((h) => h.position !== null).length > 0 ? <div className="relative" style={{ height: "300px" }}><canvas ref={chartRef} style={{ width: "100%", height: "100%" }} className="rounded-xl" /></div> : <div className="text-center py-12 text-muted-foreground"><Calendar size={32} className="mx-auto mb-2 opacity-50" /><p className="text-sm">No ranking data yet.</p></div>}</div>}{activeTab === "competitors" && <div className="glass rounded-2xl p-6"><h3 className="text-lg font-semibold text-foreground mb-4 flex items-center gap-2"><Users size={20} className="text-accent" />Competitors</h3>{tracking.competitors.length === 0 ? <p className="text-sm text-muted-foreground">No competitor data available yet.</p> : tracking.competitors.map((comp, i) => <div key={i} className="glass rounded-xl p-4 mb-2"><p className="text-sm font-medium text-foreground">#{comp.position} {comp.domain}</p></div>)}</div>}{activeTab === "history" && <div className="glass rounded-2xl p-6"><h3 className="text-lg font-semibold text-foreground mb-4 flex items-center gap-2"><Clock size={20} className="text-accent" />Ranking History</h3>{tracking.rankHistory.map((entry, i) => <div key={i} className="glass rounded-xl p-4 mb-2 flex justify-between"><span>{new Date(entry.date).toLocaleDateString()}</span><span className={getPositionColor(entry.position)}>{entry.position || "N/R"}</span></div>)}</div>}</div>
        </div></div>
    );
}

