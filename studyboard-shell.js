const appShell = document.querySelector("#appShell");
const menuToggle = document.querySelector("#menuToggle");
const sidebarBackdrop = document.querySelector("#sidebarBackdrop");
const sidebar = document.querySelector("#sidebarPanel");
const mobileLayout = window.matchMedia("(max-width: 920px)");

function setSidebarOpen(isOpen) {
  appShell.classList.toggle("sidebar-open", isOpen);
  menuToggle.setAttribute("aria-expanded", String(isOpen));
  menuToggle.setAttribute("aria-label", isOpen ? "Hide navigation menu" : "Show navigation menu");
  sidebarBackdrop.hidden = !isOpen || !mobileLayout.matches;
}

setSidebarOpen(false);

menuToggle.addEventListener("click", () => {
  setSidebarOpen(!appShell.classList.contains("sidebar-open"));
});

sidebarBackdrop.addEventListener("click", () => setSidebarOpen(false));

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && mobileLayout.matches && appShell.classList.contains("sidebar-open")) {
    setSidebarOpen(false);
    menuToggle.focus();
  }
});

mobileLayout.addEventListener("change", () => {
  setSidebarOpen(appShell.classList.contains("sidebar-open"));
});

sidebar.querySelectorAll("a[href]").forEach((link) => {
  link.addEventListener("click", () => {
    if (mobileLayout.matches) setSidebarOpen(false);
  });
});
