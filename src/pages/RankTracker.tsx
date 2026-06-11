import { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import { Target, Plus, RefreshCw, Trash2, TrendingUp, TrendingDown, Minus, ExternalLink, Clock, Loader2, X, Search, Globe, AlertCircle, Eye, EyeOff, Filter, ArrowUpDown } from "lucide-react";
import { api } from "../lib/api";
import toast from "react-hot-toast";

interface KeywordItem {
    _id: string;
    keyword: string;
    url: string;
    domain: string;
    location?: string;
    currentPosition: number | null;
    currentPage: number | null;
    bestPosition: number | null;
    positionChange: number;
    active: boolean;
    lastChecked: string | null;
    status: string;
    competitors: { position: number; url: string; domain: string; title: string; snippet: string }[];
}
interface ProjectItem {
    _id: string;
    name: string;
    domain: string;
}

export default function RankTracker() {
    const [keywords, setKeywords] = useState<KeywordItem[]>([]);
    const [projects, setProjects] = useState<ProjectItem[]>([]);
    const [selectedProjectId, setSelectedProjectId] = useState<string>("");
    const [showProjectModal, setShowProjectModal] = useState(false);
    const [newProjectName, setNewProjectName] = useState("");
    const [newProjectDomain, setNewProjectDomain] = useState("");
    const [loading, setLoading] = useState(true);
    const [showAddModal, setShowAddModal] = useState(false);
    const [newKeyword, setNewKeyword] = useState("");
    const [newUrl, setNewUrl] = useState("");
    const [newLocation, setNewLocation] = useState("in");
    const [adding, setAdding] = useState(false);
    const [addError, setAddError] = useState("");
    const [refreshing, setRefreshing] = useState<string | null>(null);
    const [deleting, setDeleting] = useState<string | null>(null);
    const [searchQuery, setSearchQuery] = useState("");
    const [statusFilter, setStatusFilter] = useState("all");
    const [sortBy, setSortBy] = useState("newest");

    const fetchProjects = useCallback(async () => {
        const { projects } = await api.projects.list();
        setProjects(projects);
        if (!selectedProjectId && projects.length > 0) setSelectedProjectId(projects[0]._id);
    }, [selectedProjectId]);

    const fetchKeywords = useCallback(async () => {
        const { rankings } = await api.rankings.list(selectedProjectId);
        setKeywords(rankings);
        setLoading(false);
    }, [selectedProjectId]);

    const handleAdd = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            setAdding(true);
            setAddError("");
            if (!selectedProjectId) throw new Error("Create/select a project first");
            const result = await api.rankings.create({ projectId: selectedProjectId, keyword: newKeyword, url: newUrl, location: newLocation }) as { mode?: string; reason?: string };
            if (result.mode === "browserbase") toast.success("Real Google position fetched");
            if (result.mode === "mock") toast("Started with mock position. Use Refresh for another attempt.");
            setShowAddModal(false);
            setNewKeyword("");
            setNewUrl("");
            setNewLocation("in");
            await fetchKeywords();
        } catch (err) {
            setAddError(err instanceof Error ? err.message : "Failed to add keyword");
        } finally {
            setAdding(false);
        }
    };

    const handleRefresh = async (id: string) => {
        setRefreshing(id);
        const result = await api.rankings.refresh(id) as { mode?: string; reason?: string };
        if (result.mode === "browserbase") toast.success("Realtime position updated");
        if (result.mode === "mock") toast.error(result.reason || "Using mock fallback (realtime failed)");
        await fetchKeywords();
        setRefreshing(null);
    };
    const handleCreateProject = async (e: React.FormEvent) => {
        e.preventDefault();
        const { project } = await api.projects.create({ name: newProjectName, domain: newProjectDomain });
        setShowProjectModal(false);
        setNewProjectName("");
        setNewProjectDomain("");
        await fetchProjects();
        setSelectedProjectId(project._id);
        toast.success("Project created");
    };

    const handleDelete = async (id: string) => {
        if (!confirm("Delete this keyword tracking?")) return;
        setDeleting(id);
        await api.rankings.remove(id);
        await fetchKeywords();
        setDeleting(null);
    };

    const handleToggle = async (id: string) => {
        await api.rankings.toggle(id);
        await fetchKeywords();
    };

    const getPositionBadge = (pos: number | null) => {
        if (pos === null) return { class: "text-muted-foreground bg-muted/50" };
        if (pos <= 3) return { class: "text-emerald-400 bg-emerald-500/15 border border-emerald-500/30" };
        if (pos <= 10) return { class: "text-primary bg-primary/15 border border-primary/30" };
        if (pos <= 20) return { class: "text-accent bg-accent/15 border border-accent/30" };
        return { class: "text-danger bg-danger/15 border border-danger/30" };
    };

    const getChangeIndicator = (change: number) => {
        if (change > 0) return { icon: <TrendingUp size={14} />, text: `+${change}`, class: "text-emerald-500" };
        if (change < 0) return { icon: <TrendingDown size={14} />, text: `${change}`, class: "text-danger" };
        return { icon: <Minus size={14} />, text: "0", class: "text-muted-foreground" };
    };

    let processedData = [...keywords];

    if (searchQuery) processedData = processedData.filter((k) => k.keyword.toLowerCase().includes(searchQuery.toLowerCase()) || k.domain.toLowerCase().includes(searchQuery.toLowerCase()));
    if (statusFilter === "active") processedData = processedData.filter((k) => k.active);
    if (statusFilter === "paused") processedData = processedData.filter((k) => !k.active);

    processedData.sort((a, b) => {
        if (sortBy === "newest") return new Date((b as { createdAt?: string }).createdAt || 0).getTime() - new Date((a as { createdAt?: string }).createdAt || 0).getTime();
        if (sortBy === "rank_asc") return (a.currentPosition || 999) - (b.currentPosition || 999);
        if (sortBy === "rank_desc") return (b.currentPosition || 0) - (a.currentPosition || 0);
        if (sortBy === "change") return (b.positionChange || 0) - (a.positionChange || 0);
        return 0;
    });

    useEffect(() => {
        void fetchProjects();
    }, [fetchProjects]);
    useEffect(() => {
        if (!selectedProjectId) return;
        void fetchKeywords();
    }, [selectedProjectId, fetchKeywords]);

    return (
        <div className="min-h-scree pt-16 md:pt-24 bg-background">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
                    <div><h1 className="text-2xl sm:text-3xl font-medium text-foreground"><span className="gradient-text">Rank Tracker</span></h1><p className="text-muted-foreground text-sm mt-1">Track your keyword rankings on Google.</p></div>
                    <div className="flex items-center gap-2">
                        <button onClick={() => setShowProjectModal(true)} className="glass px-4 py-2.5 rounded-xl text-sm">New Project</button>
                        <button onClick={() => setShowAddModal(true)} className="bg-primary px-5 py-2.5 rounded-xl text-sm font-semibold text-primary-foreground hover:opacity-90 transition-opacity flex items-center gap-2 self-start" id="add-keyword-btn" style={{ color: "var(--background)" }}><Plus size={18} />Track Keyword</button>
                    </div>
                </div>
                <div className="mb-4 flex items-center gap-3">
                    <span className="text-sm text-muted-foreground">Project:</span>
                    <select value={selectedProjectId} onChange={(e) => setSelectedProjectId(e.target.value)} className="glass rounded-xl px-3 py-2 text-sm min-w-60">
                        {projects.length === 0 && <option value="">No projects</option>}
                        {projects.map((p) => <option key={p._id} value={p._id}>{p.name} ({p.domain})</option>)}
                    </select>
                </div>
                <div className="mb-6 flex flex-col md:flex-row gap-3" style={{ animationDelay: "100ms" }}>
                    <div className="glass rounded-xl px-4 py-2.5 flex items-center gap-2 flex-1"><Search size={18} className="text-muted-foreground" /><input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search keywords or domains..." className="bg-transparent text-sm text-foreground placeholder-muted-foreground outline-none flex-1" id="rank-search-input" /></div>
                    <div className="flex gap-3"><div className="glass rounded-xl px-4 py-2.5 flex items-center gap-2"><Filter size={16} className="text-muted-foreground" /><select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="bg-transparent text-sm text-foreground outline-none appearance-none pr-4 cursor-pointer"><option value="all" className="bg-background">All Status</option><option value="active" className="bg-background">Active</option><option value="paused" className="bg-background">Paused</option></select></div><div className="glass rounded-xl px-4 py-2.5 flex items-center gap-2"><ArrowUpDown size={16} className="text-muted-foreground" /><select value={sortBy} onChange={(e) => setSortBy(e.target.value)} className="bg-transparent text-sm text-foreground outline-none appearance-none pr-4 cursor-pointer"><option value="newest" className="bg-background">Newest First</option><option value="rank_asc" className="bg-background">Highest Ranked</option><option value="rank_desc" className="bg-background">Lowest Ranked</option><option value="change" className="bg-background">Biggest Gain</option></select></div></div>
                </div>

                {loading ? <div className="flex items-center justify-center py-30"><div className="size-7 border-2 border-primary border-t-transparent rounded-full animate-spin" /></div> : processedData.length === 0 ? <div className="glass rounded-2xl p-12 text-center"><Target size={48} className="mx-auto text-muted-foreground mb-4 opacity-50" /><h3 className="text-lg font-semibold text-foreground mb-2">No keywords tracked yet</h3></div> : <div className="space-y-3" style={{ animationDelay: "200ms" }}>{processedData.map((kw) => { const posBadge = getPositionBadge(kw.currentPosition); const change = getChangeIndicator(kw.positionChange); return <div key={kw._id} className={`glass rounded-xl p-5 hover:bg-muted/50 transition-all ${!kw.active ? "opacity-50" : ""}`}><div className="flex flex-col lg:flex-row lg:items-center gap-4"><div className="flex items-center gap-4 lg:w-32 shrink-0">{kw.status === "checking" ? <div className="w-16 h-16 rounded-xl glass flex items-center justify-center"><Loader2 size={24} className="text-primary animate-spin" /></div> : <div className={`w-16 h-16 rounded-xl flex items-center justify-center text-lg font-bold ${posBadge.class}`}>{kw.currentPosition ? `#${kw.currentPosition}` : "-"}</div>}{kw.status === "completed" && kw.currentPosition && <div className="text-center mt-1"><div className={`flex items-center justify-center gap-1 text-sm font-medium ${change.class}`}>{change.icon}{change.text}</div><p className="text-[10px] text-muted-foreground mt-0.5">change</p></div>}</div><div className="flex-1 min-w-0"><Link to={`/rank/${kw._id}`} className="text-base font-semibold text-foreground hover:text-primary transition-colors block truncate">"{kw.keyword}"</Link><div className="flex items-center gap-2 mt-1"><Globe size={12} className="text-muted-foreground" /><span className="text-sm text-muted-foreground truncate">{kw.domain}</span><span className="text-xs text-muted-foreground bg-muted px-2 py-0.5 rounded-full uppercase">{kw.location || "in"}</span>{kw.currentPage && <span className="text-xs text-muted-foreground bg-muted px-2 py-0.5 rounded-full">Page {kw.currentPage}</span>}</div>{kw.lastChecked && <div className="flex items-center gap-1 mt-1 text-xs text-muted-foreground"><Clock size={10} />Last checked: {new Date(kw.lastChecked).toLocaleString()}</div>}</div><div className="flex items-center gap-1.5 shrink-0"><Link to={`/rank/${kw._id}`} className="p-2 rounded-lg hover:bg-muted text-muted-foreground hover:text-primary transition-all" title="View Details"><ExternalLink size={16} /></Link><button onClick={() => void handleRefresh(kw._id)} disabled={refreshing === kw._id || kw.status === "checking"} className="p-2 rounded-lg hover:bg-muted text-muted-foreground hover:text-primary transition-all disabled:opacity-30" title="Refresh Ranking"><RefreshCw size={16} className={refreshing === kw._id ? "animate-spin" : ""} /></button><button onClick={() => void handleToggle(kw._id)} className={`p-2 rounded-lg hover:bg-muted transition-all ${kw.active ? "text-success hover:text-success" : "text-muted-foreground hover:text-foreground"}`} title={kw.active ? "Pause Tracking" : "Resume Tracking"}>{kw.active ? <Eye size={16} /> : <EyeOff size={16} />}</button><button onClick={() => void handleDelete(kw._id)} disabled={deleting === kw._id} className="p-2 rounded-lg hover:bg-danger/10 text-muted-foreground hover:text-danger transition-all disabled:opacity-50" title="Delete">{deleting === kw._id ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}</button></div></div></div>; })}</div>}
            </div>

            {showAddModal && <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"><div className="bg-background border border-border rounded-2xl p-6 w-full max-w-md"><div className="flex items-center justify-between mb-6"><h2 className="text-lg font-bold text-foreground">Track New Keyword</h2><button onClick={() => { setShowAddModal(false); setAddError(""); }} className="text-muted-foreground hover:text-foreground"><X size={20} /></button></div>{addError && <div className="mb-4 px-4 py-3 rounded-xl severity-critical text-sm flex items-center gap-2"><AlertCircle size={16} className="shrink-0" />{addError}</div>}<form onSubmit={handleAdd} className="space-y-4"><div><label className="block text-sm font-medium text-foreground mb-1.5">Project</label><div className="text-xs text-muted-foreground bg-muted rounded-lg px-3 py-2">{projects.find((p) => p._id === selectedProjectId)?.name || "No project selected"}</div></div><div><label htmlFor="modal-keyword" className="block text-sm font-medium text-foreground mb-1.5">Keyword</label><div className="relative"><Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" /><input id="modal-keyword" type="text" value={newKeyword} onChange={(e) => setNewKeyword(e.target.value)} placeholder='e.g., "best seo tools"' required className="w-full pl-11 pr-4 py-3 rounded-xl bg-muted border border-border text-foreground placeholder-muted-foreground outline-none focus:border-primary/50 transition-colors text-sm" /></div></div><div><label htmlFor="modal-url" className="block text-sm font-medium text-foreground mb-1.5">Website URL</label><div className="relative"><Globe size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" /><input id="modal-url" type="text" value={newUrl} onChange={(e) => setNewUrl(e.target.value)} placeholder="e.g., example.com" required className="w-full pl-11 pr-4 py-3 rounded-xl bg-muted border border-border text-foreground placeholder-muted-foreground outline-none focus:border-primary/50 transition-colors text-sm" /></div></div><div><label htmlFor="modal-location" className="block text-sm font-medium text-foreground mb-1.5">Location</label><select id="modal-location" value={newLocation} onChange={(e) => setNewLocation(e.target.value)} className="w-full px-4 py-3 rounded-xl bg-muted border border-border text-foreground outline-none focus:border-primary/50 transition-colors text-sm"><option value="in">India (IN)</option><option value="us">United States (US)</option><option value="gb">United Kingdom (GB)</option><option value="ae">UAE (AE)</option><option value="au">Australia (AU)</option><option value="ca">Canada (CA)</option><option value="sg">Singapore (SG)</option></select></div><button type="submit" disabled={adding || !selectedProjectId} className="w-full py-3 rounded-xl bg-primary font-semibold text-sm text-primary-foreground flex items-center justify-center gap-2 hover:opacity-90 transition-opacity disabled:opacity-50" style={{ color: "var(--background)" }}>{adding ? <Loader2 size={18} className="animate-spin" /> : <><Target size={18} />Start Tracking</>}</button></form></div></div>}
            {showProjectModal && <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"><div className="bg-background border border-border rounded-2xl p-6 w-full max-w-md"><div className="flex items-center justify-between mb-6"><h2 className="text-lg font-bold text-foreground">Create Project</h2><button onClick={() => setShowProjectModal(false)} className="text-muted-foreground hover:text-foreground"><X size={20} /></button></div><form onSubmit={handleCreateProject} className="space-y-4"><div><label className="block text-sm font-medium text-foreground mb-1.5">Project Name</label><input value={newProjectName} onChange={(e) => setNewProjectName(e.target.value)} required className="w-full px-4 py-3 rounded-xl bg-muted border border-border text-sm" placeholder="e.g., Client A - Blog" /></div><div><label className="block text-sm font-medium text-foreground mb-1.5">Primary Domain</label><input value={newProjectDomain} onChange={(e) => setNewProjectDomain(e.target.value)} required className="w-full px-4 py-3 rounded-xl bg-muted border border-border text-sm" placeholder="e.g., example.com" /></div><button type="submit" className="w-full py-3 rounded-xl bg-primary text-sm font-semibold" style={{ color: "var(--background)" }}>Create Project</button></form></div></div>}
        </div>
    );
}

