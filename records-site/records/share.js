(() => {
  "use strict";
  const status = document.getElementById("share-feedback");
  if (!status || !navigator.clipboard || typeof navigator.clipboard.writeText !== "function") return;
  for (const button of document.querySelectorAll("[data-copy-from]")) {
    const link = document.getElementById(button.dataset.copyFrom);
    if (!(link instanceof HTMLAnchorElement)) continue;
    button.hidden = false;
    button.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(link.href);
        status.textContent = button.dataset.copyLabel + " link copied.";
      } catch {
        status.textContent = "Copy unavailable. Use your browser’s Copy link action on the link above.";
      }
    });
  }
})();
