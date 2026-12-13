// Shared browser-side helpers for the MOCK portal UI (not framework code).
window.portal = {
  token() { return localStorage.getItem('accessToken'); },
  async api(method, url, body) {
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.token()}` },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = res.status === 204 ? {} : await res.json();
    if (!res.ok) throw new Error(data.error ? data.error.message : `HTTP ${res.status}`);
    return data;
  },
  guard() { if (!this.token()) location.href = '/login.html'; },
  param(name) { return new URLSearchParams(location.search).get(name); },
  money(n) { return Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); },
  showError(msg) {
    const el = document.querySelector('[role="alert"]');
    el.textContent = msg; el.hidden = false;
  },
  // Simulates a slow backend so the UI shows a spinner (auto-wait practice)
  async withSpinner(fn) {
    const sp = document.getElementById('spinner');
    sp.hidden = false;
    await new Promise((r) => setTimeout(r, 400 + Math.random() * 600));
    try { return await fn(); } finally { sp.hidden = true; }
  },
};
