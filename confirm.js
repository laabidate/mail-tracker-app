const el = id => document.getElementById(id);
const params = new URLSearchParams(location.hash.slice(1));
const token = (params.get("token") ?? "").trim();
const sender = (params.get("sender") ?? "").trim();
const statusText = message => { el("status").textContent = message; };
const client = "550781119248-shrsbgioq8bhdbhc6k16jshtobjssr6n.apps.googleusercontent.com";
const UUID_RE = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const EMAIL_RE = /^[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i;

const BIDI_MARKS_RE = /[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;

function normalizeMailbox(raw) {
  const trimmed = String(raw ?? "").replace(BIDI_MARKS_RE, "").trim().toLowerCase();
  const angle = /^(?:[^<>"]|"[^"]*")*<([^<>\s@]+@[^<>\s@]+)>(?:\s*\([^()]*\))*$/.exec(trimmed);
  const bare = (angle ? angle[1] : trimmed).replace(BIDI_MARKS_RE, "").trim();
  const parts = /^([^@\s]+)@([^@\s]+)$/.exec(bare);
  if (!parts) return bare;
  const local = parts[1];
  const domain = parts[2];
  if (domain === "gmail.com" || domain === "googlemail.com") {
    const base = local.split("+")[0].replace(/\./g, "");
    return base + "@gmail.com";
  }
  return local + "@" + domain;
}

function sameMailbox(a, b) {
  const na = normalizeMailbox(a);
  const nb = normalizeMailbox(b);
  return Boolean(na && nb && /^[^@\s]+@[^@\s]+$/.test(na) && na === nb);
}

// Preview only. The server independently verifies the Google signature, nonce,
// audience, mailbox and original recipient before accepting any confirmation.
function previewAccount(credential) {
  try {
    const parts = String(credential || "").split(".");
    if (parts.length !== 3) return "";
    const b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = b64.padEnd(Math.ceil(b64.length / 4) * 4, "=");
    const claims = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(padded), c => c.charCodeAt(0))));
    return typeof claims.email === "string" && claims.email_verified === true ? claims.email.trim() : "";
  } catch { return ""; }
}

async function setup() {
  if (window.top !== window.self || !token || !sender || !UUID_RE.test(token) || !EMAIL_RE.test(sender)) {
    statusText("Invalid link. Open the original email and try again.");
    return;
  }
  el("sender").textContent = sender;
  el("details").hidden = false;
  statusText("Loading Google sign-in…");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token + "|" + sender));
  const nonce = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
  const script = document.createElement("script");
  script.src = "https://accounts.google.com/gsi/client";
  script.onerror = () => statusText("Google sign-in is unavailable. Use the email reply instead.");
  script.onload = () => {
    const googleId = window.google.accounts.id;
    const submit = el("submit");
    const change = el("switch");
    let timer;
    let done = false;
    function reset(message) {
      clearTimeout(timer);
      submit.onclick = null;
      el("account").textContent = "";
      el("review").hidden = true;
      el("google").hidden = false;
      statusText(message);
    }
    change.onclick = () => {
      if (!submit.disabled) reset("Choose the Google account that received the message.");
    };
    googleId.initialize({
      client_id: client,
      nonce,
      auto_select: false,
      callback: ({ credential }) => {
        if (done || submit.disabled) return;
        const account = previewAccount(credential);
        if (!account) return reset("Could not read the account. Try signing in again.");
        if (sameMailbox(account, sender)) {
          return reset("Choose the recipient Google account, not the sender account.");
        }
        el("account").textContent = account;
        el("review").hidden = false;
        el("google").hidden = true;
        clearTimeout(timer);
        timer = setTimeout(() => reset("Session expired. Sign in again to confirm."), 270000);
        statusText("Check both addresses before confirming. No receipt has been sent.");
        submit.onclick = async event => {
          if (!event.isTrusted || submit.disabled || window.top !== window.self) return;
          submit.disabled = true;
          change.disabled = true;
          clearTimeout(timer);
          statusText("Checking your account…");
          try {
            const res = await fetch("https://yxouxdswmqonjqdiutum.supabase.co/functions/v1/google-receipt", {
              method: "POST",
              credentials: "omit",
              redirect: "error",
              signal: AbortSignal.timeout(15000),
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ credential, token, sender, confirm: true }),
            });
            if (res.status === 403) return reset("Check the recipient account and the 30-day limit, or use the email reply.");
            if (res.status === 401) return reset("Please sign in again to confirm.");
            const payload = await res.json().catch(() => null);
            if (!res.ok || payload?.ok !== true) throw new Error("confirmation_failed");
            done = true;
            el("account").textContent = "";
            el("details").hidden = true;
            document.querySelector("h1").textContent = "Reading confirmed";
            statusText("Confirmation recorded. You can close this page.");
          } catch {
            reset("Could not verify the result. You can safely try again or use the email reply.");
          } finally {
            submit.onclick = null;
            change.disabled = false;
            submit.disabled = false;
          }
        };
      },
    });
    googleId.renderButton(el("google"), { theme: "outline", size: "large", shape: "pill" });
    statusText("Signing in alone does not send a receipt.");
  };
  document.head.append(script);
}
setup().catch(() => statusText("Use the reply option in your email."));
