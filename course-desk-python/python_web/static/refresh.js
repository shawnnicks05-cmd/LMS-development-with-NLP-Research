let loading = false;
let filterRequest;
async function refreshTickets() {
  if (document.hidden || loading || filterRequest) return;
  const list = document.querySelector("#ticket-list");
  const thread = document.querySelector(".thread");
  if (!list && !thread) return;
  const url = location.href;
  loading = true;
  try {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) return;
    const updated = new DOMParser().parseFromString(await response.text(), "text/html");
    if (url !== location.href || filterRequest) return;
    for (const selector of ["#ticket-list", ".thread", ".analysis", ".thread-title", "[data-mark-read]", ".unread-count"]) {
      const current = document.querySelector(selector);
      const replacement = updated.querySelector(selector);
      if (current && replacement && current.innerHTML !== replacement.innerHTML) {
        current.replaceWith(replacement);
      }
    }
    void markDisplayedMessagesRead();
  } catch {
    // The current inbox remains visible until the next check.
  } finally {
    loading = false;
  }
}
setInterval(refreshTickets, 4000);

const coursesToggle = document.querySelector("#courses-toggle");
const courseDrawer = document.querySelector("#course-navigation");
if (coursesToggle && courseDrawer) {
  coursesToggle.addEventListener("click", () => {
    courseDrawer.showModal();
    coursesToggle.setAttribute("aria-expanded", "true");
  });
  courseDrawer.addEventListener("close", () => {
    coursesToggle.setAttribute("aria-expanded", "false");
    coursesToggle.focus();
  });
  courseDrawer.addEventListener("click", event => {
    if (event.target !== courseDrawer) return;
    const bounds = courseDrawer.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right ||
        event.clientY < bounds.top || event.clientY > bounds.bottom) courseDrawer.close();
  });
}
const roleSelect = document.querySelector("#role-switch select");
roleSelect?.addEventListener("change", () => roleSelect.form.requestSubmit());

const filters = document.querySelector("#inbox-filters");
if (filters) {
  let debounce;
  async function applyFilters() {
    clearTimeout(debounce);
    filterRequest?.abort();
    const controller = new AbortController();
    filterRequest = controller;
    const url = new URL(location.pathname, location.origin);
    url.search = new URLSearchParams(new FormData(filters)).toString();
    try {
      const response = await fetch(url, { cache: "no-store", signal: controller.signal });
      if (!response.ok) return;
      const page = new DOMParser().parseFromString(await response.text(), "text/html");
      if (controller.signal.aborted) return;
      for (const selector of ["#ticket-list", ".tabs[aria-label='Ticket categories']", "#professor-context", ".unread-count"]) {
        const current = document.querySelector(selector);
        const updated = page.querySelector(selector);
        if (current && updated) current.replaceWith(updated);
      }
      document.querySelector(".detail")?.remove();
      history.replaceState(null, "", url);
    } catch {
      // Keep the current results when a filter request is cancelled or fails.
    } finally {
      if (filterRequest === controller) filterRequest = undefined;
    }
  }
  filters.addEventListener("submit", event => {
    event.preventDefault();
    void applyFilters();
  });
  filters.addEventListener("change", event => {
    if (event.target.matches("select")) void applyFilters();
  });
  filters.querySelector("[name='q']").addEventListener("input", () => {
    clearTimeout(debounce);
    filterRequest?.abort();
    debounce = setTimeout(applyFilters, 250);
  });
}

const chat = document.querySelector("details.chat");
document.querySelector("[data-close-chat]")?.addEventListener("click", () => {
  chat.open = false;
  chat.querySelector("summary").focus();
});
document.querySelector("[data-cancel-compose]")?.addEventListener("click", event => {
  const composer = event.target.closest("details");
  composer.open = false;
  composer.querySelector("summary").focus();
});

let markingRead = false;
async function markDisplayedMessagesRead() {
  const form = document.querySelector("[data-mark-read]");
  if (!form || Number(form.dataset.unread) === 0 || markingRead || document.hidden) return;
  const panel = form.closest("details.chat");
  if (panel && !panel.open) return;
  markingRead = true;
  try {
    const body = new FormData(form);
    body.set("background", "1");
    const result = await fetch(form.action, { method: "POST", body });
    if (result.status === 204) {
      form.dataset.unread = "0";
      if (!loading) void refreshTickets();
    }
  } catch {
    // Retry on the next inbox refresh.
  } finally {
    markingRead = false;
  }
}
document.addEventListener("visibilitychange", markDisplayedMessagesRead);
chat?.addEventListener("toggle", markDisplayedMessagesRead);
void markDisplayedMessagesRead();
