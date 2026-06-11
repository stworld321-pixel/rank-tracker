export const authStorage = {
    tokenKey: "rankpilot-token",
    userKey: "rankpilot-user",
    setSession(token: string, user: unknown) {
        localStorage.setItem(this.tokenKey, token);
        localStorage.setItem(this.userKey, JSON.stringify(user));
    },
    clearSession() {
        localStorage.removeItem(this.tokenKey);
        localStorage.removeItem(this.userKey);
    },
    getToken() {
        return localStorage.getItem(this.tokenKey);
    },
    getUser<T>() {
        const raw = localStorage.getItem(this.userKey);
        if (!raw) return null;
        try {
            return JSON.parse(raw) as T;
        } catch {
            return null;
        }
    },
};
