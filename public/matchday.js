const $ = (id) => document.getElementById(id);
function still() {
  return (
    matchMedia("(prefers-reduced-motion: reduce)").matches ||
    $("pitch-motion")?.getAttribute("aria-pressed") === "false"
  );
}
export function flash(el) {
  if (el?.animate && !still())
    el.animate(
      [
        { opacity: 0.58, transform: "translateY(4px)" },
        { opacity: 1, transform: "translateY(0)" },
      ],
      { duration: 320, easing: "ease-out" },
    );
}
export function cheer(emoji, n) {
  const layer = $("cheers");
  if (!layer || document.hidden) return;
  const quiet = still();
  for (
    let j = 0;
    j < (quiet ? 1 : Math.min(5, n + 2)) && layer.childElementCount < 16;
    j++
  ) {
    const el = document.createElement("span");
    el.textContent = emoji;
    el.style.left = (quiet ? 82 : 58 + Math.random() * 32) + "%";
    layer.append(el);
    if (!quiet && el.animate) {
      const dx = Math.random() * 95 - 48;
      el.animate(
        [
          { transform: "translate(0,0) scale(.5)", opacity: 0 },
          {
            transform: "translate(0,-44px) scale(1.25)",
            opacity: 1,
            offset: 0.18,
          },
          {
            transform: "translate(" + dx + "px,-30vh)",
            opacity: 1,
            offset: 0.72,
          },
          {
            transform: "translate(" + dx / 2 + "px,-45vh) scale(.8)",
            opacity: 0,
          },
        ],
        { duration: 1550, delay: j * 70, fill: "both" },
      );
    }
    setTimeout(() => el.remove(), quiet ? 680 : 2000);
  }
}
export function authSetup() {
  const canvas = $("auth-ground");
  canvas
    .getContext("2d")
    .drawImage($("stadium"), 720, 0, 1680, 600, 0, 0, 900, 280);
  const pass = $("pass"),
    btn = $("reveal");
  btn.onclick = () => {
    pass.type = pass.type === "password" ? "text" : "password";
    btn.textContent = pass.type === "password" ? "Show" : "Hide";
    btn.setAttribute("aria-pressed", pass.type === "text");
  };
  pass.oninput = () => {
    const s = pass.value;
    const level =
      s.length < 8
        ? 0
        : 1 +
          Number(s.length >= 12) +
          Number(s.length >= 16) +
          Number(/[0-9]/.test(s) && /[^a-z0-9]/i.test(s));
    $("strength").querySelector("progress").value = level;
    $("strength-label").textContent = [
      "Use at least 8 characters",
      "Try a longer passphrase",
      "Fair · add more length or variety",
      "Good length and variety",
      "Strong length and variety",
    ][level];
  };
  $("modal").addEventListener("close", () => {
    pass.value = "";
    pass.oninput();
  });
}
export function authMode(signup, user) {
  $("modal").classList.toggle("member", user);
  $("auth-hint").textContent = user
    ? ""
    : signup
      ? "Join the fan zone and make your first prediction."
      : "Sign in to predict, vote and chat.";
  $("name-label").hidden = !signup;
  $("pass").autocomplete = signup ? "new-password" : "current-password";
  $("pass").type = "password";
  $("reveal").textContent = "Show";
  $("reveal").setAttribute("aria-pressed", "false");
  $("strength").hidden = !signup;
  $("pass").oninput();
  flash($("auth"));
}
