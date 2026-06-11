import { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import ScoreGauge from "../components/ScoreGauge";
import IssueCard from "../components/IssueCard";
import { ArrowLeft, Globe, Clock, FileText,  Tag, AlertCircle, ExternalLink, Type, Search } from "lucide-react";
import { api } from "../lib/api";

interface AnalysisData {
    _id: string;
    url: string;
    overallScore: number;
    status: string;
    createdAt: string;
    loadTime: number;
    pageSize: number;
    wordCount: number;
    categories: { seo: number; performance: number; accessibility: number; bestPractices: number };
    metaData: { title: string; description: string; canonical: string; robots: string; ogTitle: string; ogDescription: string; ogImage: string; twitterCard: string; viewport: string; charset: string };
    headings: { h1: number; h2: number; h3: number; h4: number; h5: number; h6: number; h1Texts: string[] };
    links: { internal: number; external: number; total: number };
    images: { total: number; missingAlt: number; withAlt: number };
    keywords: { word: string; count: number; density: number }[];
    issues: { severity: string; category: string; message: string; recommendation: string }[];
}

export default function Report() {
    const { id } = useParams();
    const [analysis, setAnalysis] = useState<AnalysisData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [activeTab, setActiveTab] = useState("overview");

    useEffect(() => {
        const fetchAnalysis = async () => {
            if (!id) return;
            try {
                const { analysis } = await api.analyses.getById(id);
                setAnalysis(analysis);
            } catch (err) {
                setError(err instanceof Error ? err.message : "Failed to load report");
            } finally {
                setLoading(false);
            }
        };
        void fetchAnalysis();
    }, [id]);

    const getScoreClass = (s: number) => (s >= 80 ? "score-good" : s >= 50 ? "score-medium" : "score-poor");
    const getScoreBgClass = (s: number) => (s >= 80 ? "score-bg-good" : s >= 50 ? "score-bg-medium" : "score-bg-poor");
    const tabs = [{ id: "overview", label: "Overview" }, { id: "meta", label: "Meta Tags" }, { id: "content", label: "Content" }, { id: "issues", label: "Issues" }];

    if (loading) return <div className="min-h-screen bg-background flex items-center justify-center"><div className="text-center"><div className="size-7 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4" /><p className="text-muted-foreground text-sm">Loading report...</p></div></div>;

    if (error || !analysis) return <div className="min-h-screen bg-background flex items-center justify-center"><div className="text-center bg-card border border-border rounded-2xl p-10"><AlertCircle size={48} className="mx-auto text-danger mb-4" /><h2 className="text-xl font-bold text-foreground mb-2">Report Not Found</h2><p className="text-muted-foreground text-sm mb-6">{error || "This analysis doesn't exist."}</p><Link to="/dashboard" className="bg-primary px-5 py-2.5 rounded-xl text-sm font-semibold text-primary-foreground inline-block" style={{ color: "var(--background)" }}>Back to Dashboard</Link></div></div>;

    const criticalCount = analysis.issues.filter((i) => i.severity === "critical").length;
    const warningCount = analysis.issues.filter((i) => i.severity === "warning").length;
    const infoCount = analysis.issues.filter((i) => i.severity === "info").length;

    return (
        <div className="min-h-screen pt-16 md:pt-24 bg-background">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
                <div className="mb-8">
                    <Link to="/dashboard" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-4 transition-colors"><ArrowLeft size={16} />Back to Dashboard</Link>
                    <div className="flex flex-col sm:flex-row sm:items-center gap-3"><div className="flex-1 min-w-0"><h1 className="text-2xl font-medium text-foreground truncate">{new URL(analysis.url).hostname}</h1><div className="flex items-center gap-3 mt-1"><a href={analysis.url} target="_blank" rel="noopener noreferrer" className="text-sm text-muted-foreground hover:text-primary truncate flex items-center gap-1 transition-colors">{analysis.url}<ExternalLink size={12} /></a><span className="text-xs text-muted-foreground">{new Date(analysis.createdAt).toLocaleDateString()} at {new Date(analysis.createdAt).toLocaleTimeString()}</span></div></div></div>
                </div>
                <div className="bg-card border border-border rounded-2xl p-6 sm:p-8 mb-6" style={{ animationDelay: "100ms" }}>
                    <div className="flex flex-col md:flex-row items-center gap-8">
                        <ScoreGauge score={analysis.overallScore} size={160} strokeWidth={12} label="Overall Score" />
                        <div className="flex-1 w-full"><div className="grid grid-cols-2 sm:grid-cols-4 gap-4">{[{ label: "SEO", value: analysis.categories.seo, icon: <Search size={18} /> }, { label: "Performance", value: analysis.categories.performance, icon: <Clock size={18} /> }, { label: "Accessibility", value: analysis.categories.accessibility, icon: <Globe size={18} /> }, { label: "Best Practices", value: analysis.categories.bestPractices, icon: <Tag size={18} /> }].map((cat) => <div key={cat.label} className={`rounded-xl p-4 border text-center ${getScoreBgClass(cat.value)}`}><div className="flex items-center justify-center gap-1.5 mb-2 text-muted-foreground/80">{cat.icon}<span className="text-xs font-medium">{cat.label}</span></div><p className={`text-2xl font-bold ${getScoreClass(cat.value)}`}>{cat.value}</p></div>)}</div></div>
                    </div>
                </div>
                <div className="flex gap-1 mb-6 overflow-x-auto pb-1" style={{ animationDelay: "200ms" }}>{tabs.map((tab) => <button key={tab.id} onClick={() => setActiveTab(tab.id)} className={`px-5 py-2.5 rounded-xl text-sm font-medium transition-all whitespace-nowrap ${activeTab === tab.id ? "bg-primary text-primary-foreground" : "bg-card border border-border text-muted-foreground hover:text-foreground hover:bg-muted/50"}`} style={activeTab === tab.id ? { color: "var(--background)" } : {}}>{tab.label}{tab.id === "issues" && analysis.issues.length > 0 && <span className="ml-1.5 px-1.5 py-0.5 rounded-full text-[10px] bg-danger/20 text-danger">{analysis.issues.length}</span>}</button>)}</div>

                <div key={activeTab}>
                    {activeTab === "overview" && <div className="grid grid-cols-1 lg:grid-cols-2 gap-6"><div className="bg-card border border-border rounded-2xl p-6"><h3 className="text-lg font-semibold text-foreground mb-4 flex items-center gap-2"><AlertCircle size={20} className="text-danger" />Issues Summary</h3><div className="grid grid-cols-3 gap-3"><div className="severity-critical rounded-xl p-4 text-center"><p className="text-2xl font-bold">{criticalCount}</p><p className="text-xs mt-1">Critical</p></div><div className="severity-warning rounded-xl p-4 text-center"><p className="text-2xl font-bold">{warningCount}</p><p className="text-xs mt-1">Warnings</p></div><div className="severity-info rounded-xl p-4 text-center"><p className="text-2xl font-bold">{infoCount}</p><p className="text-xs mt-1">Info</p></div></div>{analysis.issues.slice(0, 3).map((issue, i) => <IssueCard key={i} issue={issue} />)}</div><div className="bg-card border border-border rounded-2xl p-6"><h3 className="text-lg font-semibold text-foreground mb-4 flex items-center gap-2"><Type size={20} className="text-warning" />Top Keywords</h3>{analysis.keywords.map((kw, i) => <div key={kw.word} className="flex items-center gap-3"><span className="text-xs text-gray-500 w-4">{i + 1}</span><span className="flex-1 text-sm font-medium">{kw.word}</span><span className="text-xs text-gray-400">{kw.count}x</span></div>)}</div></div>}
                    {activeTab === "meta" && <div className="bg-card border border-border rounded-2xl p-6 shadow-sm"><h3 className="text-lg font-semibold text-foreground mb-6 flex items-center gap-2"><FileText size={20} className="text-primary" />Meta Tags Analysis</h3><div className="space-y-4">{[{ label: "Title", value: analysis.metaData.title }, { label: "Description", value: analysis.metaData.description }, { label: "Canonical URL", value: analysis.metaData.canonical }, { label: "Robots", value: analysis.metaData.robots }, { label: "Viewport", value: analysis.metaData.viewport }, { label: "Charset", value: analysis.metaData.charset }, { label: "OG Title", value: analysis.metaData.ogTitle }, { label: "OG Description", value: analysis.metaData.ogDescription }, { label: "OG Image", value: analysis.metaData.ogImage }, { label: "Twitter Card", value: analysis.metaData.twitterCard }].map((meta) => <div key={meta.label} className="bg-muted/50 border border-border rounded-xl p-4"><span className="text-sm font-medium text-foreground">{meta.label}</span><p className="text-sm text-muted-foreground break-all">{meta.value || "Missing"}</p></div>)}</div></div>}
                    {activeTab === "content" && <div className="bg-card border border-border rounded-2xl p-6"><h3 className="text-lg font-semibold text-foreground mb-4">Content Stats</h3><div className="space-y-2"><div className="flex justify-between"><span>Word Count</span><span>{analysis.wordCount}</span></div><div className="flex justify-between"><span>Total Links</span><span>{analysis.links.total}</span></div><div className="flex justify-between"><span>Total Images</span><span>{analysis.images.total}</span></div></div></div>}
                    {activeTab === "issues" && <div className="space-y-3">{analysis.issues.map((issue, i) => <IssueCard key={i} issue={issue} />)}</div>}
                </div>
            </div>
        </div>
    );
}
