(() => {
  const root = document.querySelector("#templates");
  if (!root) return;
  const templates = [...root.querySelectorAll("template[data-kind]")];
  const groups = root.querySelectorAll("[data-group]");
  const list = root.querySelector("#design-list");
  const view = root.querySelector("#design-view");
  const phone = root.querySelector("#phone-preview");
  phone.addEventListener("click", () => {
    const narrow = phone.getAttribute("aria-pressed") !== "true";
    phone.setAttribute("aria-pressed", String(narrow));
    view.classList.toggle("phone", narrow);
  });
  const status = root.querySelector("#design-status");
  const fallback = root.querySelector("#manual-copy");
  const examples = {
    "Your name": "Alex Rivera",
    Name: "Morgan",
    Topic: "urban gardens",
    Event: "Design Night",
    Location: "Studio 12",
    "Date and time": "Friday, 6 June · 6 PM",
    "Project name": "City in bloom  /  01",
    Date: "Thursday at 2 PM",
    Course: "Visual Culture",
    Exercise: "a one-page visual diary",
    Assignment: "Final project",
    Major: "graphic design",
    University: "North College",
    Organization: "Studio June",
    Period: "this summer",
  };
  let current;
  function preview(template, button) {
    current = template;
    status.textContent = "";
    fallback.hidden = true;
    for (const item of list.children) item.setAttribute("aria-pressed", String(item === button));
    const content = template.content.cloneNode(true);
    const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      node.nodeValue = node.nodeValue.replace(
        /\{\{([^}]+)\}\}/g,
        (match, key) => examples[key] || match,
      );
    }
    for (const img of content.querySelectorAll("img")) {
      img.referrerPolicy = "no-referrer";
      img.loading = "lazy";
    }
    view.replaceChildren(content);
    root.querySelector("#design-caption").textContent =
      template.dataset.style +
      "  /  " +
      (template.dataset.kind === "template" ? "Email" : "Signature");
    root.querySelector(".sample-panel").style.setProperty("--sample", template.dataset.tint);
  }
  function filter(kind) {
    for (const group of groups)
      group.setAttribute("aria-pressed", String(group.dataset.group === kind));
    list.replaceChildren();
    for (const template of templates.filter((item) => item.dataset.kind === kind)) {
      const button = document.createElement("button");
      const swatch = document.createElement("span");
      swatch.style.background = template.dataset.tint;
      swatch.textContent = String(list.childElementCount + 1).padStart(2, "0");
      button.append(swatch, template.dataset.name);
      button.addEventListener("click", () => preview(template, button));
      list.append(button);
    }
    list.firstElementChild?.click();
  }
  for (const group of groups) group.addEventListener("click", () => filter(group.dataset.group));
  root.querySelector("#copy-design").addEventListener("click", async () => {
    const design = current;
    try {
      await navigator.clipboard.writeText(design.innerHTML);
      if (current === design)
        status.textContent =
          design.dataset.kind === "template"
            ? "Copied with editable fields. Paste in Email studio → HTML code."
            : "Copied. Replace the example name and contact details before sending.";
    } catch {
      if (current !== design) return;
      fallback.value = design.innerHTML;
      fallback.hidden = false;
      fallback.select();
      status.textContent = "Copy the selected HTML below.";
    }
  });
  filter("template");
})();
