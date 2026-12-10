(() => {
  "use strict";

  const client = window.examplugSupabase;
  const list = document.getElementById("publicAnnouncementsList");
  const message = document.getElementById("publicAnnouncementsMessage");
  const refreshButton = document.getElementById("refreshAnnouncements");

  if (!list) return;

  if (!client) {
    list.textContent = "Announcements are temporarily unavailable.";
    return;
  }

  function formatDate(value) {
    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "";

    return date.toLocaleDateString("en-NG", {
      day: "numeric",
      month: "short",
      year: "numeric"
    });
  }

  function createCard(item) {
    const card = document.createElement("article");
    card.className = "announcement-card";

    const category = document.createElement("span");
    category.className = "announcement-category";
    category.textContent = item.category || "General";

    const title = document.createElement("h3");
    title.textContent = item.title;

    const content = document.createElement("p");
    content.textContent = item.content;

    const date = document.createElement("time");
    date.className = "announcement-date";
    date.dateTime = item.created_at;
    date.textContent = formatDate(item.created_at);

    card.append(category, title, content, date);
    return card;
  }

  async function loadAnnouncements() {
    list.replaceChildren();

    const loading = document.createElement("div");
    loading.className = "announcement-loading";

    const spinner = document.createElement("span");
    spinner.className = "announcement-spinner";

    const text = document.createElement("span");
    text.textContent = "Loading announcements...";

    loading.append(spinner, text);
    list.appendChild(loading);

    message.textContent = "";

    const { data, error } = await client
      .from("announcements")
      .select("id, title, content, category, created_at")
      .eq("is_published", true)
      .order("created_at", { ascending: false })
      .limit(6);

    if (error) {
      console.error("Announcement loading failed:", error);
      list.replaceChildren();
      message.textContent =
        "We couldn't load announcements. Please try again shortly.";
      return;
    }

    list.replaceChildren();

    if (!data || data.length === 0) {
      message.textContent = "No announcements have been published yet.";
      return;
    }

    data.forEach(item => list.appendChild(createCard(item)));
  }

  if (refreshButton) {
    refreshButton.addEventListener("click", event => {
      event.preventDefault();
      loadAnnouncements();
    });
  }

  loadAnnouncements();

  // Refresh the announcements when the browser tab becomes active again.
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) loadAnnouncements();
  });
})();
