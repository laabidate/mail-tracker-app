// @ts-check
(() => {
  "use strict";

  /** @param {string} id */
  function element(id) {
    const node = document.getElementById(id);
    if (!node) throw new Error("Missing element: " + id);
    return node;
  }
  const dialog = /** @type {HTMLDialogElement} */ (element("guide"));
  const picker = /** @type {HTMLSelectElement} */ (element("guide-browser"));
  const download = /** @type {HTMLAnchorElement} */ (element("download-file"));
  const choices = /** @type {NodeListOf<HTMLInputElement>} */ (document.querySelectorAll('.choices input'));
  const next = element("next");
  const back = /** @type {HTMLButtonElement} */ (element("back"));
  const error = element("download-error");
  const visual = element("visual");
  const extra = element("step-extra");
  const progress = /** @type {HTMLElement} */ (dialog.querySelector(".progress"));

  const browsers = {
    chrome: { name: "Chrome", address: "chrome://extensions", mode: [91,30], load: [29,70] },
    brave: { name: "Brave", address: "brave://extensions/", mode: [89,31], load: [28,70] },
    opera: { name: "Opera", address: "opera:extensions", mode: ".switch", load: ".sim-button" },
    edge: { name: "Edge", address: "edge://extensions", mode: [81,46], load: [34,49] },
  };
  /** @typedef {keyof typeof browsers} BrowserName */
  /** @param {string | null} key @returns {key is BrowserName} */
  const supported = key => key !== null && Object.hasOwn(browsers, key);
  /** @param {string} name */
  const icon = name => '<svg class="icon" aria-hidden="true"><use href="#' + name + '"/></svg>';
  const logo = '<img src="brand/mail-tracker-icon.svg" width="25" height="25" alt="">';
  const folder = '<svg width="27" height="23" viewBox="0 0 27 23"><path fill="#e4a623" d="M1 3q0-2 2-2h8l3 3h10q2 0 2 2v14H1Z"/><path fill="#ffcf55" d="M1 9h25v11q0 2-2 2H3q-2 0-2-2Z"/></svg>';
  const pin = '<svg viewBox="0 0 24 24" class="icon"><path d="M7 3h10l-2 3v6l3 3H6l3-3V6Zm5 12v6"/></svg>';
  const eye = '<svg viewBox="0 0 24 24" class="icon"><path d="M2 12q10-15 20 0-10 15-20 0Z"/><circle cx="12" cy="12" r="3"/></svg>';
  const puzzle = '<svg class="icon" viewBox="0 0 24 24"><path d="M4 4h5a3 3 0 0 1 6 0h5v5a3 3 0 0 1 0 6v5h-5a3 3 0 0 0-6 0H4v-5a3 3 0 0 0 0-6Z"/></svg>';
  const cursor = '<span class="cursor"><svg viewBox="0 0 32 36"><path d="m3 2 25 17-11 2-5 11Z" fill="#18161e" stroke="white" stroke-width="2" stroke-linejoin="round"/></svg></span>';

  // Only the selected browser and its step number stay in this tab.
  /** @param {string} key */
  function recall(key) {
    try { return sessionStorage.getItem("mt-guide-" + key); } catch { return null; }
  }
  /** @param {string} key @param {string} value */
  function remember(key, value) {
    try { sessionStorage.setItem("mt-guide-" + key, value); } catch { /* Storage is optional. */ }
  }
  const saved = recall("browser");
  /** @type {BrowserName} */
  let current = supported(saved) ? saved : "chrome";
  let position = 0;
  let busy = false;
  let filename = download.href.split("/").pop() || "";
  let digest = "";
  const localFile = location.protocol === "file:";
  let releaseDownload = false;
  const releases = "https://github.com/laabidate/mail-tracker-app/releases";

  /** @param {string} version */
  async function showDownloads(version) {
    const total = /** @type {HTMLAnchorElement} */ (element("download-total"));
    const tag = "v" + version;
    total.href = releases + "/tag/" + tag;
    try {
      const response = await fetch("https://api.github.com/repos/laabidate/mail-tracker-app/releases/tags/" + tag, {
        credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(6000),
      });
      if (!response.ok) return;
      const release = await response.json();
      if (release.tag_name !== tag || release.draft || !Array.isArray(release.assets)) return;
      const names = new Set([filename, "pulsemail-firefox-" + tag + ".zip", "pulsemail-safari-" + tag + ".zip"]);
      let count = 0;
      let matched = false;
      for (const asset of release.assets) {
        if (asset.state !== "uploaded" || !names.delete(asset.name)) continue;
        if (!Number.isSafeInteger(asset.download_count) || asset.download_count < 0) return;
        count += asset.download_count;
        if (asset.name === filename && asset.digest === "sha256:" + digest) matched = true;
      }
      if (!matched) return;
      total.textContent = count.toLocaleString("en") + " GitHub download" + (count === 1 ? "" : "s") + " · " + tag;
      total.title = "All browser packages for this version. Repeat downloads count.";
      download.href = releases + "/download/" + tag + "/" + filename;
      download.target = "_blank";
      download.rel = "noopener noreferrer";
      releaseDownload = true;
    } catch { /* Keep the verified mirror and the GitHub link on API errors. */ }
  }

  // Use the local release digest to authenticate mirrored files. The extension also uses version.json for remote updates.
  async function loadRelease() {
    if (localFile) return;
    try {
      const response = await fetch("version.json", { cache: "no-cache", signal: AbortSignal.timeout(4500) });
      if (!response.ok) return;
      const release = /** @type {unknown} */ (await response.json());
      if (!release || typeof release !== "object" || !("version" in release) || !("sha256" in release)) return;
      if (typeof release.version !== "string" || !/^\d+\.\d+\.\d+(?:\.\d+)?$/.test(release.version)) return;
      if (typeof release.sha256 !== "string" || !/^[a-f0-9]{64}$/i.test(release.sha256)) return;
      filename = "omnitrack-extension-v" + release.version + ".zip";
      digest = release.sha256.toLowerCase();
      download.href = "downloads/" + filename;
      void showDownloads(release.version);
      element("version").textContent = "v" + release.version;
      document.querySelectorAll("[data-release]").forEach(node => {
        node.textContent = "v" + release.version;
      });
      if (dialog.open && !position) render();
    } catch { /* The static download link is the packaged fallback. */ }
  }

  /** @param {BrowserName} browser */
  function guideSteps(browser) {
    const { name, address, mode, load } = browsers[browser];
    const edge = browser === "edge";
    const opera = browser === "opera";
    const button = opera ? "Load Unpacked Extension" : "Load unpacked";
    const browserIcon = '<img src="brand/' + browser + '.png" width="24" height="24" alt="">';
    const operaUI = '<div class="scene opera-ui"><div class="line">' + browserIcon +
      ' <strong>Extensions</strong></div><div class="line"><span>Developer Mode</span><b class="switch"></b></div>';
    const settingsShot = (/** @type {string} */ stage) =>
      '<img class="shot" src="guide/' + browser + '-' + stage + '.png" alt="">';
    return [
      {
        title: "Unzip the extension",
        text: "Open Downloads. On Windows, right-click the ZIP and choose <strong>Extract All…</strong> On Mac, double-click the ZIP. Keep the extracted folder in a permanent location.",
        picture: '<div class="scene files"><b>Downloads</b><div class="line"><span class="zip">ZIP</span><span>' + filename + '</span></div><div class="file-menu">Extract All…</div><div class="line">' + folder + ' Extracted folder</div></div>',
        point: ".file-menu", action: "download",
      },
      {
        title: "Open " + name + " extensions",
        text: "Copy the address below. Open a new tab in <strong>" + name + "</strong>, paste it into the address bar and press <strong>Enter</strong>. Keep this guide open.",
        picture: '<div class="scene new-tab"><div class="line">' + browserIcon + '<span>New tab</span><b>＋</b></div><div class="address"><span>←</span><strong>' + address + '</strong><b>↵</b></div></div>',
        point: ".address strong", action: "copy",
      },
      {
        title: "Turn on Developer mode",
        text: edge
          ? "Look near the bottom of the left sidebar. If it’s hidden, open the menu beside <strong>Extensions</strong>. Switch on <strong>Developer mode</strong>."
          : "In the upper-right corner of the Extensions page, turn on <strong>Developer mode</strong>. A row of extra controls will appear.",
        picture: opera ? operaUI + "</div>" : settingsShot("mode"), point: mode, screenshot: !opera,
      },
      {
        title: "Click “" + button + "”",
        text: (edge ? "In the <strong>Developer options</strong> row, select " : "Near the top of the page, select ") +
          "<strong>" + button + "</strong>. " + name + " will open a folder picker. Only load extensions from sources you trust.",
        picture: opera ? operaUI.replace('class="switch"', 'class="switch on"') + '<div class="line"><b class="sim-button">' + button + '…</b></div></div>' : settingsShot("load"),
        point: load, screenshot: !opera,
      },
      {
        title: "Choose the extracted folder",
        text: "Select the extracted folder containing <strong>manifest.json</strong>. If the files are inside a second folder, select that one. Click <strong>Select Folder</strong> or <strong>Open</strong>.",
        picture: '<div class="scene files"><b>Select Folder</b><div class="line chosen">' + folder + ' ' + filename.slice(0,-4) + '</div><div class="line nested">↳ &nbsp; manifest.json</div><div class="line end"><b class="sim-button">Select Folder</b></div></div>',
        point: ".sim-button",
      },
      {
        title: edge ? "Show Mail Tracker" : "Pin Mail Tracker",
        text: "Click the <strong>Extensions</strong> puzzle icon near the address bar. Find <strong>Mail Tracker</strong> and " +
          (edge ? "select the eye icon or <strong>Show in toolbar</strong>." : "select the pin beside its name.") + " If the icon is already visible, you’re ready.",
        picture: '<div class="scene tools"><div class="line end">' + puzzle + '<span>⋮</span></div><div class="menu"><strong>Extensions</strong><div class="line">' + logo + ' Mail Tracker <span class="tool">' + (edge ? eye : pin) + '</span> ⋮</div></div></div>',
        point: ".tool",
      },
      {
        title: "Sign in to Mail Tracker",
        text: "Open Mail Tracker and select <strong>Continue with Google</strong>. Choose your Gmail or Google Workspace account. Once your administrator approves access, select <strong>Check status</strong>.",
        picture: '<div class="scene results"><div class="line">' + logo + '<strong>Mail Tracker</strong></div><b>Sign in</b><div class="line"><span class="sim-button">Continue with Google</span></div></div>', point: ".sim-button",
        tip: "One email works in one browser profile. Contact your administrator before changing browsers, switching computers or reinstalling.",
      },
      {
        title: "Send a tracked email",
        text: "Open or refresh Gmail and select <strong>Compose</strong>. Add a recipient and a subject you’ll recognize. If you see <strong>Untracked</strong> beside Send, click it to switch to <strong>Tracked</strong>. Then send your message.",
        picture: '<div class="scene compose"><div class="line"><b>New Message</b><span>– &nbsp; ×</span></div><div class="line">alex@example.com</div><div class="line">Project brief</div><div class="line"><b class="send">Send &nbsp; ▾</b><b class="tracked">' + icon("checks") + ' Tracked &nbsp;⌄</b></div></div>',
        point: ".tracked", action: "gmail",
      },
      {
        title: "Check your first send",
        text: "Open Mail Tracker again. Look for your subject under <strong>Last 3 emails</strong>. <strong>Sent</strong> means no receipt or matching reply has confirmed an open yet.",
        picture: '<div class="scene results"><div class="line">' + logo + '<strong>Mail Tracker</strong></div><b>Last 3 emails</b><div class="result"><strong>Project brief</strong><span>Sent</span><small>alex@example.com</small></div></div>',
        point: [47,69],
        tip: "If a message is queued, select Retry sync. You don’t need to send the email again.",
      },
    ];
  }

  function render() {
    const steps = guideSteps(current);
    const step = steps[position];
    element("counter").textContent = "Step " + (position + 1) + " of " + steps.length;
    element("step-title").textContent = step.title;
    // Template markup uses fixed guide copy and the validated local version only.
    element("step-text").innerHTML = step.text;
    visual.className = current;
    visual.innerHTML = '<div class="frame">' + step.picture + '</div><small>' +
      (step.screenshot ? "Screenshot" : "Illustration") + ' · ' + browsers[current].name + '</small>';
    // Attach the pointer to the illustrated control at every width. Screenshots use percentages.
    const target = visual.querySelector(typeof step.point === "string" ? step.point : ".frame");
    if (typeof step.point === "string") {
      target?.classList.add("target");
    } else {
      visual.style.setProperty("--x", step.point[0] + "%");
      visual.style.setProperty("--y", step.point[1] + "%");
    }
    target?.insertAdjacentHTML("beforeend", cursor);
    extra.replaceChildren();
    if (step.action === "copy") {
      const addr = browsers[current].address;
      extra.innerHTML = '<div class="copy-row"><code>' + addr + '</code><button>' + icon("copy") + ' <span>Copy address</span></button></div>';
      const button = /** @type {HTMLButtonElement} */ (extra.querySelector("button"));
      button.onclick = async () => {
        const label = /** @type {HTMLElement} */ (button.querySelector("span"));
        try {
          await navigator.clipboard.writeText(addr);
          label.textContent = "Copied!";
        } catch {
          const range = document.createRange();
          range.selectNodeContents(/** @type {HTMLElement} */ (extra.querySelector("code")));
          const selection = window.getSelection();
          selection?.removeAllRanges();
          selection?.addRange(range);
          label.textContent = "Press Ctrl/Cmd + C";
        }
      };
    } else if (step.action === "download") {
      extra.innerHTML = '<button class="text-action">Download ZIP</button>';
      const button = /** @type {HTMLButtonElement} */ (extra.querySelector("button"));
      button.onclick = () => download.click();
    } else if (step.action === "gmail") {
      extra.innerHTML = '<a class="text-action" href="https://mail.google.com/" target="_blank" rel="noopener noreferrer">Open Gmail ↗</a>';
    } else if (step.tip) {
      extra.textContent = step.tip;
    }
    progress.innerHTML = steps.map((_,i) => i <= position ? '<span class="filled"></span>' : '<span></span>').join("");
    back.disabled = position === 0;
    element("restart").hidden = position === 0;
    next.innerHTML = position === steps.length - 1 ? "Done " + icon("checks") : "Next " + icon("arrow");
    element("guide-body").scrollTop = 0;
    remember(current, String(position));
  }

  /** @param {string} value */
  function choose(value) {
    if (!supported(value)) return;
    current = value;
    picker.value = current;
    for (const radio of choices) radio.checked = radio.value === current;
    element("guide-logo").setAttribute("src", "brand/" + current + ".png");
    element("download-text").textContent = "Download for " + browsers[current].name;
    remember("browser", current);
    const previous = Number(recall(current));
    position = Number.isInteger(previous) && previous >= 0 && previous < guideSteps(current).length ? previous : 0;
    if (dialog.open) render();
  }

  function showGuide() {
    render();
    if (!dialog.open) dialog.showModal();
  }
  for (const radio of choices) radio.onchange = () => choose(radio.value);
  picker.onchange = () => choose(picker.value);
  document.querySelectorAll("[data-guide]").forEach(button => button.addEventListener("click", showGuide));
  element("close-guide").onclick = () => dialog.close();
  dialog.onclick = event => { if (event.target === dialog) dialog.close(); };
  back.onclick = () => { if (position > 0) { position--; render(); if (back.disabled) next.focus(); } };
  element("restart").onclick = () => { position = 0; render(); next.focus(); };
  next.onclick = () => {
    if (position === guideSteps(current).length - 1) {
      position = 0;
      remember(current, "0");
      dialog.close();
    } else {
      position++;
      render();
    }
  };

  choose(current);
  const ready = loadRelease();
  download.addEventListener("click", async event => {
    if (localFile || releaseDownload) {
      showGuide();
      return;
    }
    event.preventDefault();
    if (busy) return;
    busy = true;
    download.setAttribute("aria-busy", "true");
    error.hidden = true;
    extra.querySelector('[role="alert"]')?.remove();
    const status = document.createElement("p");
    status.className = "download-note";
    status.setAttribute("role", "status");
    status.textContent = "Preparing download…";
    if (dialog.open) extra.append(status);
    else element("download").append(status);
    try {
      await ready;
      /** @param {string} url @param {number} timeout */
      async function verified(url, timeout) {
      const response = await fetch(url, { signal: AbortSignal.timeout(timeout), credentials:"omit", redirect:"error", referrerPolicy:"no-referrer" });
      if (!response.ok) throw new Error("File unavailable");
      const bytes = await response.arrayBuffer();
      if (new DataView(bytes).getUint32(0) !== 0x504b0304) throw new Error("Invalid ZIP");
      if (digest && window.crypto.subtle) {
        const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
        const actual = Array.from(hash, byte => byte.toString(16).padStart(2,"0")).join("");
        if (actual !== digest) throw new Error("Release mismatch");
      }
      return bytes;
      }
      const fallback = () => verified("downloads/" + filename, 30000);
      const bytes = digest && window.crypto.subtle
        ? await verified("https://mail-tracker-releases.pages.dev/downloads/" + filename, 8000).catch(fallback)
        : await fallback();
      const file = document.createElement("a");
      file.href = URL.createObjectURL(new Blob([bytes], {type:"application/zip"}));
      file.download = filename;
      document.body.append(file);
      file.click();
      file.remove();
      setTimeout(() => URL.revokeObjectURL(file.href), 60000);
      showGuide();
    } catch {
      error.textContent = "We couldn’t load a valid ZIP. Refresh this page and try downloading again.";
      error.hidden = false;
      if (dialog.open) {
        const warning = error.cloneNode(true);
        if (warning instanceof HTMLElement) warning.removeAttribute("id");
        extra.append(warning);
      }
    } finally {
      status.remove();
      busy = false;
      download.removeAttribute("aria-busy");
    }
  });
})();
