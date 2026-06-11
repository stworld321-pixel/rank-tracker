const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000";

function getToken() {
    return localStorage.getItem("rankpilot-token");
}

async function request(path: string, options: RequestInit = {}) {
    const token = getToken();
    const res = await fetch(`${API_BASE_URL}${path}`, {
        ...options,
        headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(options.headers || {}),
        },
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || "Request failed");
    return data;
}

export const api = {
    auth: {
        register: (payload: { name: string; email: string; password: string }) => request("/api/auth/register", { method: "POST", body: JSON.stringify(payload) }),
        login: (payload: { email: string; password: string }) => request("/api/auth/login", { method: "POST", body: JSON.stringify(payload) }),
        me: () => request("/api/auth/me"),
    },
    analyses: {
        create: (payload: { url: string }) => request("/api/analyses", { method: "POST", body: JSON.stringify(payload) }),
        list: () => request("/api/analyses"),
        recent: () => request("/api/analyses/recent"),
        getById: (id: string) => request(`/api/analyses/${id}`),
        remove: (id: string) => request(`/api/analyses/${id}`, { method: "DELETE" }),
    },
    projects: {
        create: (payload: { name: string; domain: string }) => request("/api/projects", { method: "POST", body: JSON.stringify(payload) }),
        list: () => request("/api/projects"),
        remove: (id: string) => request(`/api/projects/${id}`, { method: "DELETE" }),
    },
    rankings: {
        create: (payload: { projectId: string; keyword: string; url: string; location?: string }) => request("/api/rankings", { method: "POST", body: JSON.stringify(payload) }),
        list: (projectId?: string) => request(`/api/rankings${projectId ? `?projectId=${encodeURIComponent(projectId)}` : ""}`),
        getById: (id: string) => request(`/api/rankings/${id}`),
        toggle: (id: string) => request(`/api/rankings/${id}/toggle`, { method: "PATCH" }),
        refresh: (id: string) => request(`/api/rankings/${id}/refresh`, { method: "PATCH" }),
        remove: (id: string) => request(`/api/rankings/${id}`, { method: "DELETE" }),
    },
};
