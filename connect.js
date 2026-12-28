(() => {
  "use strict";
  const match = /^#(login|sync)\.([a-f0-9]{64})$/.exec(location.hash);
  if (!match || window.top !== window) return;
  const login = match[1] === "login";
  const client_id = "550781119248-shrsbgioq8bhdbhc6k16jshtobjssr6n.apps.googleusercontent.com";
  const scope = "https://www.googleapis.com/auth/gmail.metadata";
  const status = document.getElementById("status");
  const heading = document.getElementById("heading");
  const details = document.getElementById("details");
  const googleBox = document.getElementById("google");
  const connect = document.getElementById("connect");
  let step = "waiting";
  const failed =
    "Could not connect. Start again from the extension and select the same Gmail or Google Workspace account.";
  const outcomes = {
    approved: "Signed in. Open Mail Tracker to continue.",
    pending: "Request received. Open Mail Tracker to check for administrator approval.",
    bound:
      "This account is linked to another browser. Use that profile or contact the administrator.",
    rejected: "Access declined. Contact your administrator.",
    suspended: "This account is temporarily suspended.",
    mismatch: "Choose the same Google account you used to sign in. Start again from Settings.",
    push: "Connected. Mail Tracker will check for requested confirmations when Gmail reports changes.",
    poll: "Connected. Mail Tracker will check for requested confirmations every minute.",
    expired: "Gmail access has expired or was declined. Reconnect from Settings.",
    retry: "Connected. Mail Tracker will automatically retry the first check.",
    gap: "Connected. Older changes are unavailable. Open earlier confirmations in Gmail manually.",
  };
  function finish(message) {
    step = "done";
    googleBox.replaceChildren();
    connect.hidden = true;
    details.hidden = true;
    heading.textContent = login ? "Google sign-in" : "Gmail sync";
    status.textContent = message;
  }
  function relay(credential, expiresIn) {
    if (step !== "ready" || !credential) return finish(failed);
    step = "sending";
    googleBox.replaceChildren();
    connect.hidden = true;
    status.textContent = "Checking your account…";
    window.postMessage({ type: "mt-credential", credential, expiresIn }, location.origin);
  }
  function initialize() {
    const google = window.google;
    if (!google?.accounts) return finish(failed);
    step = "ready";
    status.textContent = "";
    if (login) {
      google.accounts.id.initialize({
        client_id,
        nonce: "mt_login_" + match[2],
        auto_select: false,
        callback: (response) => relay(response.credential, 0),
      });
      google.accounts.id.renderButton(googleBox, {
        theme: "outline",
        shape: "pill",
        size: "large",
        text: "continue_with",
      });
      return;
    }
    const access = google.accounts.oauth2.initTokenClient({
      client_id,
      scope,
      include_granted_scopes: false,
      callback: (response) => {
        if (response.error || !google.accounts.oauth2.hasGrantedAllScopes(response, scope))
          return finish(failed);
        relay(response.access_token, Number(response.expires_in));
      },
      error_callback: () => finish(failed),
    });
    connect.hidden = false;
    connect.addEventListener("click", () =>
      access.requestAccessToken({ prompt: "select_account" }),
    );
  }
  window.addEventListener("message", (event) => {
    if (
      event.origin !== location.origin ||
      event.source !== window ||
      event.data?.type !== "mt-result"
    )
      return;
    const code = event.data.status;
    if (step === "sending") return finish(Object.hasOwn(outcomes, code) ? outcomes[code] : failed);
    if (step !== "waiting") return;
    if (code !== "ready") {
      return finish("This request is invalid or expired. Start again from Mail Tracker.");
    }
    step = "loading";
    heading.textContent = login ? "Sign in to Mail Tracker" : "Sync requested replies";
    details.textContent = login
      ? "Use your Gmail or Google Workspace account. We verify your email with Google. New accounts go to your administrator for approval. Sign-in does not grant inbox access."
      : "Choose your Mail Tracker account. With your permission, the extension checks inbox senders and subjects for confirmation replies. It never requests message bodies. Gmail access stays in this browser session and usually expires after an hour. Disconnect in Settings.";
    status.textContent = "Loading Google…";
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.onload = initialize;
    script.onerror = () => finish(failed);
    document.head.append(script);
  });
  window.postMessage({ type: "mt-ready" }, location.origin);
  window.setTimeout(() => {
    if (step !== "done") finish("This request expired. Start again in Mail Tracker.");
  }, 300000);
})();
