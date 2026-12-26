export function connectionMessage(time, saved) {
  if (!saved)
    return {
      title: "Waiting for live scores",
      detail:
        "Check your internet connection. We will keep trying automatically.",
    };
  const updated =
    Number.isFinite(time) && time > 0
      ? new Date(time).toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        })
      : null;
  return {
    title: "Showing saved scores",
    detail:
      (updated ? "Last saved delivery at " + updated + ". " : "") +
      "Live scores will resume when the connection returns.",
  };
}
let timer;
export function announceDelivery(event, delivery) {
  const impact = document.getElementById("impact");
  impact.className = "";
  impact.dataset.kind = delivery.wicket
    ? "wicket"
    : delivery.x === 6
      ? "six"
      : delivery.x === 4
        ? "four"
        : "milestone";
  impact.textContent = event;
  document.getElementById("event-announcer").textContent = event;
  clearTimeout(timer);
  // No synchronous layout flush. Start a fresh CSS animation on the next frame.
  requestAnimationFrame(() => {
    impact.className = "show";
    timer = setTimeout(() => {
      impact.className = "";
    }, 1500);
  });
}
export function initPolish() {
  const links = Array.from(
    document.querySelectorAll(
      ".mobile-dock a[href^='#'], header nav a[href^='#']",
    ),
  );
  const active = () => {
    const target = location.hash || "#top";
    for (const link of links) {
      if (link.getAttribute("href") === target)
        link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    }
  };
  window.addEventListener("hashchange", active);
  active();
}
