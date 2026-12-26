const key = "kb-color-theme";
let dark = false;
try {
  dark = localStorage.getItem(key) === "dark";
} catch {}
function apply() {
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  const button = document.getElementById("theme-toggle");
  if (button) {
    button.setAttribute("aria-pressed", String(dark));
    button.textContent = dark ? "Light" : "Dark";
    button.title = dark ? "Switch to light mode" : "Switch to dark mode";
  }
}
apply();
document.addEventListener("DOMContentLoaded", () => {
  apply();
  document.getElementById("theme-toggle")?.addEventListener("click", () => {
    dark = !dark;
    apply();
    try {
      localStorage.setItem(key, dark ? "dark" : "light");
    } catch {}
  });
});
