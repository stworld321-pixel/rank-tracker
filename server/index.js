import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "crypto";

dotenv.config();

const app = express();
const port = process.env.PORT || 5000;
const mongoUri = process.env.MONGODB_URI || "";
const jwtSecret = process.env.JWT_SECRET || "change-me-in-env";
const browserbaseApiKey = process.env.BROWSERBASE_API_KEY || "";
const browserbaseProjectId = process.env.BROWSERBASE_PROJECT_ID || "";
const browserbaseWsEndpoint = process.env.BROWSERBASE_WS_ENDPOINT || "";
const googleGl = process.env.GOOGLE_GL || "in";
const googleHl = process.env.GOOGLE_HL || "en";

app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: "1mb" }));

let useMemoryStore = false;
const mem = { users: [], analyses: [], rankings: [], projects: [] };

const userSchema = new mongoose.Schema({ name: { type: String, required: true }, email: { type: String, required: true, unique: true }, passwordHash: { type: String, required: true }, plan: { type: String, default: "free" } }, { timestamps: true });
const projectSchema = new mongoose.Schema({ userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true }, name: { type: String, required: true }, domain: { type: String, required: true } }, { timestamps: true });
const analysisSchema = new mongoose.Schema({ userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true }, url: { type: String, required: true }, status: { type: String, enum: ["processing", "completed", "failed"], default: "completed" }, overallScore: { type: Number, required: true }, categories: Object, loadTime: Number, pageSize: Number, wordCount: Number, metaData: Object, headings: Object, links: Object, images: Object, keywords: Array, issues: Array }, { timestamps: true });
const rankingSchema = new mongoose.Schema({ userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true }, projectId: { type: mongoose.Schema.Types.ObjectId, ref: "Project", index: true }, keyword: { type: String, required: true }, url: { type: String, required: true }, domain: { type: String, required: true }, location: { type: String, default: googleGl }, currentPosition: Number, currentPage: Number, bestPosition: Number, positionChange: { type: Number, default: 0 }, active: { type: Boolean, default: true }, lastChecked: String, status: { type: String, default: "completed" }, rankHistory: { type: Array, default: [] }, competitors: { type: Array, default: [] } }, { timestamps: true });

const User = mongoose.model("User", userSchema);
const Project = mongoose.model("Project", projectSchema);
const Analysis = mongoose.model("Analysis", analysisSchema);
const Ranking = mongoose.model("Ranking", rankingSchema);

function id() { return crypto.randomUUID(); }
function now() { return new Date().toISOString(); }
function createToken(user) { return jwt.sign({ id: user._id.toString(), email: user.email }, jwtSecret, { expiresIn: "7d" }); }
function auth(req, res, next) { const header = req.headers.authorization || ""; const token = header.startsWith("Bearer ") ? header.slice(7) : ""; if (!token) return res.status(401).json({ message: "Unauthorized" }); try { req.user = jwt.verify(token, jwtSecret); next(); } catch { res.status(401).json({ message: "Invalid token" }); } }
function clamp(val, min, max) { return Math.max(min, Math.min(max, val)); }
function randomInt(min, max) { return Math.floor(Math.random() * (max - min + 1)) + min; }
function normalizeDomain(input) {
  const host = input.replace(/^https?:\/\//, "").split("/")[0].toLowerCase();
  return host.replace(/^www\./, "");
}
function buildBrowserbaseWsEndpoint() {
  if (browserbaseWsEndpoint) return browserbaseWsEndpoint;
  if (!browserbaseApiKey || !browserbaseProjectId) return "";
  return `wss://connect.browserbase.com?apiKey=${encodeURIComponent(browserbaseApiKey)}&projectId=${encodeURIComponent(browserbaseProjectId)}`;
}
async function tryRealGoogleRank(keyword, targetDomain, location = googleGl) {
  const wsEndpoint = buildBrowserbaseWsEndpoint();
  if (!wsEndpoint) return null;

  const { chromium } = await import("playwright").catch(() => ({ chromium: null }));
  if (!chromium) return null;

  const browser = await chromium.connectOverCDP(wsEndpoint);
  let page;
  try {
    const context = browser.contexts()[0] || (await browser.newContext());
    page = await context.newPage();
    const rows = [];
    for (let start = 0; start < 100; start += 10) {
      const googleUrl = `https://www.google.com/search?q=${encodeURIComponent(keyword)}&hl=${encodeURIComponent(googleHl)}&gl=${encodeURIComponent(location)}&num=10&start=${start}&pws=0&nfpr=1`;
      await page.goto(googleUrl, { waitUntil: "domcontentloaded", timeout: 45000 });
      await page.waitForTimeout(1200);

      const pageRows = await page.evaluate(() => {
        // Target likely organic result cards only.
        const cards = Array.from(document.querySelectorAll("div#search div.g, div#search div[data-sokoban-container]"));
        const out = [];
        for (const card of cards) {
          const titleNode = card.querySelector("h3");
          if (!titleNode) continue;
          const linkNode = titleNode.closest("a") || card.querySelector("a[href]");
          const href = linkNode?.getAttribute("href") || "";
          const title = titleNode.textContent?.trim() || "";
          if (!href.startsWith("http")) continue;
          if (!title) continue;
          out.push({ href, title });
        }
        return out;
      });

      if (!pageRows.length) break;
      rows.push(...pageRows);
      if (rows.length >= 100) break;
    }

    const normalizedTarget = normalizeDomain(targetDomain);
    let foundPosition = null;
    const competitors = [];
    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i];
      let host = "";
      try {
        host = normalizeDomain(new URL(row.href).hostname);
      } catch {
        continue;
      }
      const position = i + 1;
      if (host === normalizedTarget || host.endsWith(`.${normalizedTarget}`) || normalizedTarget.endsWith(`.${host}`)) {
        if (!foundPosition) foundPosition = position;
      } else if (competitors.length < 10) {
        competitors.push({ position, url: row.href, domain: host, title: row.title, snippet: "" });
      }
      if (position >= 50 && foundPosition) break;
    }

    return {
      currentPosition: foundPosition,
      currentPage: foundPosition ? Math.ceil(foundPosition / 10) : null,
      competitors,
    };
  } finally {
    if (page) await page.close().catch(() => undefined);
    await browser.close().catch(() => undefined);
  }
}

function generateMockAnalysis(url) {
  const seo = randomInt(60, 96); const performance = randomInt(45, 95); const accessibility = randomInt(55, 98); const bestPractices = randomInt(60, 96);
  const overallScore = Math.round((seo + performance + accessibility + bestPractices) / 4);
  const safeUrl = url.startsWith("http") ? url : `https://${url}`;
  return { url: safeUrl, status: "completed", overallScore, categories: { seo, performance, accessibility, bestPractices }, loadTime: randomInt(700, 5200), pageSize: randomInt(120000, 2400000), wordCount: randomInt(200, 2600), metaData: { title: "Sample title", description: "Sample description generated by mock analyzer.", canonical: safeUrl, robots: "index,follow", ogTitle: "Sample OG title", ogDescription: "Sample OG description", ogImage: `${safeUrl}/og-image.png`, twitterCard: "summary_large_image", viewport: "width=device-width, initial-scale=1", charset: "utf-8" }, headings: { h1: 1, h2: randomInt(2, 8), h3: randomInt(3, 14), h4: randomInt(0, 6), h5: randomInt(0, 4), h6: randomInt(0, 2), h1Texts: ["Welcome"] }, links: { internal: randomInt(10, 90), external: randomInt(0, 15), total: randomInt(20, 120) }, images: { total: randomInt(3, 35), missingAlt: randomInt(0, 5), withAlt: randomInt(3, 30) }, keywords: [{ word: "seo", count: randomInt(6, 20), density: 1.4 }, { word: "analysis", count: randomInt(4, 18), density: 1.1 }, { word: "ranking", count: randomInt(3, 15), density: 0.9 }], issues: [{ severity: "warning", category: "performance", message: "Consider reducing image payload.", recommendation: "Compress large images and serve modern formats." }, { severity: "info", category: "meta", message: "Meta description can be more specific.", recommendation: "Include unique value proposition in 150-160 chars." }] };
}

async function findUserByEmail(email) { return useMemoryStore ? mem.users.find((u) => u.email === email) || null : User.findOne({ email }); }
async function findUserById(userId) { return useMemoryStore ? mem.users.find((u) => u._id === userId) || null : User.findById(userId).select("_id name email plan passwordHash"); }
async function createUser({ name, email, passwordHash }) { if (useMemoryStore) { const u = { _id: id(), name, email, passwordHash, plan: "free", createdAt: now(), updatedAt: now() }; mem.users.push(u); return u; } return User.create({ name, email, passwordHash }); }

async function createAnalysis(userId, payload) { if (useMemoryStore) { const a = { _id: id(), userId, ...payload, createdAt: now(), updatedAt: now() }; mem.analyses.push(a); return a; } return Analysis.create({ userId, ...payload }); }
async function listAnalyses(userId) { return useMemoryStore ? mem.analyses.filter((a) => a.userId === userId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)) : Analysis.find({ userId }).sort({ createdAt: -1 }); }
async function getAnalysis(userId, analysisId) { return useMemoryStore ? mem.analyses.find((a) => a.userId === userId && a._id === analysisId) || null : Analysis.findOne({ _id: analysisId, userId }); }
async function deleteAnalysis(userId, analysisId) { if (useMemoryStore) { mem.analyses = mem.analyses.filter((a) => !(a.userId === userId && a._id === analysisId)); return; } await Analysis.deleteOne({ _id: analysisId, userId }); }

async function createProject(userId, payload) { if (useMemoryStore) { const p = { _id: id(), userId, ...payload, createdAt: now(), updatedAt: now() }; mem.projects.push(p); return p; } return Project.create({ userId, ...payload }); }
async function listProjects(userId) { return useMemoryStore ? mem.projects.filter((p) => p.userId === userId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)) : Project.find({ userId }).sort({ createdAt: -1 }); }
async function getProject(userId, projectId) { return useMemoryStore ? mem.projects.find((p) => p.userId === userId && p._id === projectId) || null : Project.findOne({ _id: projectId, userId }); }
async function deleteProject(userId, projectId) { if (useMemoryStore) { mem.projects = mem.projects.filter((p) => !(p.userId === userId && p._id === projectId)); mem.rankings = mem.rankings.filter((r) => !(r.userId === userId && r.projectId === projectId)); return; } await Project.deleteOne({ _id: projectId, userId }); await Ranking.deleteMany({ userId, projectId }); }

async function createRanking(userId, payload) { if (useMemoryStore) { const r = { _id: id(), userId, ...payload, createdAt: now(), updatedAt: now() }; mem.rankings.push(r); return r; } return Ranking.create({ userId, ...payload }); }
async function listRankings(userId, projectId) {
  if (useMemoryStore) {
    let rows = mem.rankings.filter((r) => r.userId === userId);
    if (projectId && projectId !== "all") rows = rows.filter((r) => r.projectId === projectId);
    return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  const query = { userId };
  if (projectId && projectId !== "all") query.projectId = projectId;
  return Ranking.find(query).sort({ createdAt: -1 });
}
async function getRanking(userId, rankingId) { return useMemoryStore ? mem.rankings.find((r) => r.userId === userId && r._id === rankingId) || null : Ranking.findOne({ _id: rankingId, userId }); }
async function saveRanking(ranking) { if (useMemoryStore) { ranking.updatedAt = now(); return ranking; } await ranking.save(); return ranking; }
async function deleteRanking(userId, rankingId) { if (useMemoryStore) { mem.rankings = mem.rankings.filter((r) => !(r.userId === userId && r._id === rankingId)); return; } await Ranking.deleteOne({ _id: rankingId, userId }); }

app.get("/api/health", (_req, res) => res.json({ ok: true, mode: useMemoryStore ? "memory" : "mongodb" }));
app.get("/api/projects", auth, async (req, res) => res.json({ projects: await listProjects(req.user.id) }));
app.post("/api/projects", auth, async (req, res) => {
  const { name, domain } = req.body;
  if (!name || !domain) return res.status(400).json({ message: "Project name and domain are required" });
  const project = await createProject(req.user.id, { name: String(name).trim(), domain: normalizeDomain(String(domain).trim()) });
  res.status(201).json({ project });
});
app.delete("/api/projects/:id", auth, async (req, res) => { await deleteProject(req.user.id, req.params.id); res.json({ ok: true }); });

app.post("/api/auth/register", async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password) return res.status(400).json({ message: "Missing fields" });
  const normalizedEmail = String(email).toLowerCase();
  if (await findUserByEmail(normalizedEmail)) return res.status(409).json({ message: "Email already exists" });
  const user = await createUser({ name, email: normalizedEmail, passwordHash: await bcrypt.hash(password, 10) });
  const token = createToken(user);
  res.status(201).json({ token, user: { id: user._id, name: user.name, email: user.email, plan: user.plan } });
});

app.post("/api/auth/login", async (req, res) => {
  const { email, password } = req.body;
  const user = await findUserByEmail(String(email || "").toLowerCase());
  if (!user || !(await bcrypt.compare(password || "", user.passwordHash))) return res.status(401).json({ message: "Invalid credentials" });
  const token = createToken(user);
  res.json({ token, user: { id: user._id, name: user.name, email: user.email, plan: user.plan } });
});

app.get("/api/auth/me", auth, async (req, res) => {
  const user = await findUserById(req.user.id);
  if (!user) return res.status(404).json({ message: "User not found" });
  res.json({ user: { id: user._id, name: user.name, email: user.email, plan: user.plan } });
});

app.post("/api/analyses", auth, async (req, res) => {
  const { url } = req.body;
  if (!url) return res.status(400).json({ message: "URL is required" });
  const analysis = await createAnalysis(req.user.id, generateMockAnalysis(url));
  res.status(201).json({ analysis });
});

app.get("/api/analyses", auth, async (req, res) => res.json({ analyses: await listAnalyses(req.user.id) }));
app.get("/api/analyses/recent", auth, async (req, res) => res.json({ analyses: (await listAnalyses(req.user.id)).slice(0, 6) }));

app.get("/api/analyses/:id", auth, async (req, res) => {
  const analysis = await getAnalysis(req.user.id, req.params.id);
  if (!analysis) return res.status(404).json({ message: "Analysis not found" });
  res.json({ analysis });
});

app.delete("/api/analyses/:id", auth, async (req, res) => { await deleteAnalysis(req.user.id, req.params.id); res.json({ ok: true }); });

app.post("/api/rankings", auth, async (req, res) => {
  const { keyword, url, location, projectId } = req.body;
  if (!keyword || !url || !projectId) return res.status(400).json({ message: "Project, keyword and URL are required" });
  const project = await getProject(req.user.id, projectId);
  if (!project) return res.status(404).json({ message: "Project not found" });
  const normalizedLocation = String(location || googleGl).toLowerCase();
  const normalized = url.startsWith("http") ? url : `https://${url}`;
  const domain = new URL(normalized).hostname;
  const hasRealConfig = Boolean(buildBrowserbaseWsEndpoint());
  let mode = hasRealConfig ? "browserbase" : "mock";
  let reason = "";
  let currentPosition = null;
  let currentPage = null;
  let competitors = [];

  if (hasRealConfig) {
    try {
      const real = await tryRealGoogleRank(keyword, domain, normalizedLocation);
      if (real) {
        currentPosition = real.currentPosition;
        currentPage = real.currentPage;
        competitors = real.competitors || [];
      } else {
        reason = "Real lookup unavailable or no organic match found";
      }
    } catch (err) {
      reason = err instanceof Error ? err.message : "Real lookup failed";
      mode = "mock";
    }
  } else {
    mode = "mock";
    reason = "Browserbase is not configured";
  }

  if (mode === "mock") {
    // Keep old demo behavior only when real tracking is unavailable.
    if (currentPosition === null) {
      currentPosition = randomInt(1, 50);
      currentPage = Math.ceil(currentPosition / 10);
      if (!reason) reason = "Using mock position";
    } else {
      currentPage = currentPage ?? Math.ceil(currentPosition / 10);
    }
  }

  const ranking = await createRanking(req.user.id, { projectId, keyword, url: normalized, domain, location: normalizedLocation, currentPosition, currentPage, bestPosition: currentPosition, positionChange: 0, active: true, lastChecked: now(), status: "completed", rankHistory: [{ date: now(), position: currentPosition, page: currentPage, title: mode === "browserbase" ? "Google SERP check" : "Current result", snippet: "" }], competitors });
  res.status(201).json({ ranking, mode, reason });
});

app.get("/api/rankings", auth, async (req, res) => res.json({ rankings: await listRankings(req.user.id, req.query.projectId) }));

app.get("/api/rankings/:id", auth, async (req, res) => {
  const ranking = await getRanking(req.user.id, req.params.id);
  if (!ranking) return res.status(404).json({ message: "Ranking not found" });
  res.json({ ranking });
});

app.patch("/api/rankings/:id/toggle", auth, async (req, res) => {
  const ranking = await getRanking(req.user.id, req.params.id);
  if (!ranking) return res.status(404).json({ message: "Ranking not found" });
  ranking.active = !ranking.active;
  await saveRanking(ranking);
  res.json({ ranking });
});

app.patch("/api/rankings/:id/refresh", auth, async (req, res) => {
  const ranking = await getRanking(req.user.id, req.params.id);
  if (!ranking) return res.status(404).json({ message: "Ranking not found" });

  let usedRealRank = false;
  let reason = "";
  try {
    const real = await tryRealGoogleRank(ranking.keyword, ranking.domain, ranking.location || googleGl);
    if (real) {
      usedRealRank = true;
      const oldPosition = ranking.currentPosition || 50;
      const next = real.currentPosition;
      ranking.positionChange = next ? oldPosition - next : 0;
      ranking.currentPosition = next;
      ranking.currentPage = real.currentPage;
      ranking.bestPosition = next ? (ranking.bestPosition ? Math.min(ranking.bestPosition, next) : next) : ranking.bestPosition;
      ranking.competitors = real.competitors;
      ranking.lastChecked = now();
      ranking.rankHistory.unshift({ date: now(), position: next, page: real.currentPage, title: "Google SERP check", snippet: "" });
    }
  } catch {
    usedRealRank = false;
    reason = "Browserbase/Playwright real lookup failed";
  }

  if (!usedRealRank) {
    const oldPosition = ranking.currentPosition || 50;
    const next = clamp(oldPosition + randomInt(-5, 5), 1, 60);
    ranking.positionChange = oldPosition - next;
    ranking.currentPosition = next;
    ranking.currentPage = Math.ceil(next / 10);
    ranking.bestPosition = ranking.bestPosition ? Math.min(ranking.bestPosition, next) : next;
    ranking.lastChecked = now();
    ranking.rankHistory.unshift({ date: now(), position: next, page: ranking.currentPage, title: "Refreshed result (mock fallback)", snippet: "" });
  }

  await saveRanking(ranking);
  if (!usedRealRank && !reason) reason = "Real lookup unavailable or no organic match found";
  res.json({ ranking, mode: usedRealRank ? "browserbase" : "mock", reason });
});

app.delete("/api/rankings/:id", auth, async (req, res) => { await deleteRanking(req.user.id, req.params.id); res.json({ ok: true }); });

async function start() {
  if (!mongoUri) {
    useMemoryStore = true;
    console.warn("MONGODB_URI missing. Running in memory mode.");
  } else {
    try {
      await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 7000 });
      console.log("Connected to MongoDB");
    } catch (err) {
      useMemoryStore = true;
      console.warn(`MongoDB connection failed (${err.message}). Falling back to memory mode.`);
    }
  }

  app.listen(port, () => {
    console.log(`Server running on port ${port} [mode=${useMemoryStore ? "memory" : "mongodb"}]`);
  });
}

start().catch((err) => {
  console.error("Server start failed:", err.message);
  process.exit(1);
});
