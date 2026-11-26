// Login, registration and password reset. The data lives on the server (MongoDB).
// The real login is an httpOnly cookie set by the server. The "session" item in the
// browser only remembers the name and email so the pages can show them quickly.
const SESSION_KEY = "session";

// Talks to the backend. Always returns { ok, status, data }, never throws.
async function api(path, method, body) {
  try {
    const r = await fetch("/api/" + path, {
      method: method || "GET",
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
      credentials: "same-origin",
    });
    let data = null;
    try { data = await r.json(); } catch (e) { /* empty body */ }
    return { ok: r.ok, status: r.status, data };
  } catch (e) {
    return { ok: false, status: 0, data: { error: "Cannot reach the server. Start it with npm start and open http://localhost:3000" } };
  }
}
function apiError(r, fallback) {
  return (r.data && r.data.error) || fallback;
}

// Password-er niyom (register ar reset duto jaygay use hoy)
function pwChecks(p) {
  return [
    p.length >= 8,
    /[a-z]/.test(p) && /[A-Z]/.test(p),
    /\d/.test(p),
    /[^A-Za-z0-9]/.test(p),
  ];
}
function pwValid(p) {
  const c = pwChecks(p);
  return c[0] && c[1] && c[2];     // symbol optional
}

function validEmail(e) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim());
}

// Success hole null, error hole error message ferot dey
async function register(name, email, password) {
  email = email.trim().toLowerCase();
  if (name.trim().length < 2) return "Enter your full name.";
  if (!validEmail(email)) return "Enter a valid email address.";
  if (!pwValid(password)) return "Password does not meet the requirements.";
  const r = await api("auth/register", "POST", { name: name.trim(), email, password });
  return r.ok ? null : apiError(r, "Could not create the account.");
}

// remember = true hole browser bondho korleo login thake (cookie 30 din)
async function login(email, password, remember) {
  email = email.trim().toLowerCase();
  const r = await api("auth/login", "POST", { email, password, remember: !!remember });
  if (!r.ok) return apiError(r, "Could not log in.");
  cacheUser(r.data, remember);
  return null;
}

// Step 1: ask the server to email a reset link. Returns { err, msg }.
async function requestReset(email) {
  email = email.trim().toLowerCase();
  if (!validEmail(email)) return { err: "Enter a valid email address." };
  const r = await api("auth/forgot", "POST", { email });
  return r.ok ? { msg: r.data.message } : { err: apiError(r, "Could not send the reset link.") };
}

// Step 2: choose the new password using the token from the emailed link.
async function resetPassword(token, password) {
  if (!pwValid(password)) return "Password does not meet the requirements.";
  const r = await api("auth/reset", "POST", { token, password });
  return r.ok ? null : apiError(r, "Could not change the password.");
}

// ---------- account (profile, password, delete) ----------
async function updateProfile(name) {
  if (name.trim().length < 2) return "Enter your full name.";
  const r = await api("account/profile", "PATCH", { name: name.trim() });
  if (!r.ok) return apiError(r, "Could not save the name.");
  cacheUser(r.data, !!localStorage.getItem(SESSION_KEY));
  return null;
}
async function changePassword(current, next) {
  if (!current) return "Enter your current password.";
  if (!pwValid(next)) return "The new password does not meet the requirements.";
  const r = await api("account/password", "POST", { currentPassword: current, newPassword: next });
  return r.ok ? null : apiError(r, "Could not change the password.");
}
async function deleteAccount(password) {
  if (!password) return "Enter your password to confirm.";
  const r = await api("account", "DELETE", { password });
  if (!r.ok) return apiError(r, "Could not delete the account.");
  clearCache();
  return null;
}

function cacheUser(u, remember) {
  clearCache();
  (remember ? localStorage : sessionStorage).setItem(SESSION_KEY, JSON.stringify({ name: u.name, email: u.email, role: u.role || "user" }));
}
function clearCache() {
  sessionStorage.removeItem(SESSION_KEY);
  localStorage.removeItem(SESSION_KEY);
}
function currentUser() {
  return JSON.parse(sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY) || "null");
}
async function logout() {
  await api("auth/logout", "POST");
  clearCache();
  location.href = "login.html";
}
// Asks the server if the cookie is still valid. Sends the user to the login page if not.
async function requireLogin() {
  const r = await api("auth/me");
  if (r.status === 401 || (!r.ok && !currentUser())) {
    clearCache();
    location.replace("login.html");
    return null;
  }
  if (r.ok) cacheUser(r.data, !!localStorage.getItem(SESSION_KEY));
  return r.ok ? r.data : currentUser();
}

// ---------- page helpers ----------
function wirePw() {
  document.querySelectorAll(".pw button").forEach(b => {
    b.onclick = () => {
      const i = b.previousElementSibling;
      i.type = i.type === "password" ? "text" : "password";
      b.textContent = i.type === "password" ? "Show" : "Hide";
    };
  });
}
function setErr(id, text) {
  document.getElementById(id + "Err").textContent = text || "";
  document.getElementById(id).classList.toggle("bad", !!text);
}
function showRules(p) {
  const c = pwChecks(p);
  document.querySelectorAll(".rules li").forEach((li, i) => li.classList.toggle("ok", c[i]));
}
function busy(btn, on, text) {
  btn.disabled = on;
  btn.textContent = text;
}
