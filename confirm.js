const el = id => document.getElementById(id);
const params = new URLSearchParams(location.hash.slice(1));
const token = params.get("token");
const sender = params.get("sender");
const statusText = message => { el("status").textContent = message; };
const client = "550781119248-shrsbgioq8bhdbhc6k16jshtobjssr6n.apps.googleusercontent.com";
async function setup() {
  if (window.top !== window.self || !token || !sender ||
      !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(token) ||
      !/^[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(sender)) {
    statusText("Invalid link. Open the original email and try again.");
    return;
  }
  el("sender").textContent = sender;
  el("details").hidden = false;
  statusText("Loading Google sign-in…");
  const digest = await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token+"|"+sender));
  const nonce = Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
  const script = document.createElement("script");
  script.src = "https://accounts.google.com/gsi/client";
  script.onerror = () => statusText("Google sign-in is unavailable. Use the email reply instead.");
  script.onload = () => {
    const googleId = window.google.accounts.id;
    googleId.initialize({client_id:client, nonce, auto_select:false,callback:({credential})=>{
      const submit = el("submit");
      submit.hidden = false;
      el("google").hidden = true;
      statusText("Ready to confirm. Nothing has been sent yet.");
      submit.onclick = async event => {
        if (!event.isTrusted || submit.disabled || window.top !== window.self) return;
        submit.disabled = true;
        statusText("Checking your account…");
        try {
          const res = await fetch("https://yxouxdswmqonjqdiutum.supabase.co/functions/v1/google-receipt",{
            method:"POST",credentials:"omit",redirect:"error",headers:{"Content-Type":"application/json"},
            body:JSON.stringify({credential,token,sender,confirm:true}),
          });
          if (!res.ok || (await res.json()).ok !== true) throw new Error();
          el("details").hidden = true;
          document.querySelector("h1").textContent = "Reading confirmed";
          statusText("Confirmation recorded. You can close this page.");
        } catch {
          statusText("Could not confirm. Check the recipient account and the 30-day limit, or use the email reply.");
          el("google").hidden = false;
        } finally {
          submit.onclick = null;
          submit.hidden = true;
          submit.disabled = false;
        }
      };
    }});
    googleId.renderButton(el("google"),{theme:"outline",size:"large",shape:"pill"});
    statusText("Google sign-in is in testing. If unavailable, use the email reply.");
  };
  document.head.append(script);
}
setup().catch(()=>statusText("Use the reply option in your email."));
