try {
  const raw = decodeURIComponent(location.hash.slice(1));
  if (raw.length <= 8192) {
    const target = new URL(raw);
    if (["https:", "http:"].includes(target.protocol) && !target.username && !target.password) {
      document.getElementById("url").textContent = target.href;
      const button = document.getElementById("go");
      button.href = target.href;
      button.textContent = "Continue to " + target.hostname;
      button.hidden = false;
    }
  }
} catch { /* Keep navigation disabled. */ }
