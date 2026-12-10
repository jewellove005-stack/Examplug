// ExamPlug Service Worker Registration
if ("serviceWorker" in navigator) {
  window.addEventListener("load", async () => {
    try {
      const registration = await navigator.serviceWorker.register(
        "/pwabuilder-adv-sw.js"
      );

      console.log(
        "ExamPlug SW registered:",
        registration.scope
      );
    } catch (error) {
      console.error(
        "ExamPlug SW registration failed:",
        error
      );
    }
  });
}


(() => {
  "use strict";

  const list = document.getElementById("publicAnnouncementsList");
  if (!list) return;

  const message = document.getElementById("publicAnnouncementsMessage");
  const refreshButton = document.getElementById("refreshAnnouncements");
  const client = window.examplugSupabase;

  function showMessage(text) {
    if (message) message.textContent = text;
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

  function makeCard(item) {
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
    if (!client) {
      list.replaceChildren();
      showMessage("Announcements are temporarily unavailable. Please try again later.");
      console.error("ExamPlug Supabase client is unavailable.");
      return;
    }

    list.replaceChildren();

    const loading = document.createElement("p");
    loading.textContent = "Loading announcements...";
    list.appendChild(loading);
    showMessage("");

    try {
      const { data, error } = await client
        .from("announcements")
        .select("id, title, content, category, created_at")
        .eq("is_published", true)
        .order("created_at", { ascending: false })
        .limit(6);

      if (error) throw error;

      list.replaceChildren();

      if (!data || data.length === 0) {
        showMessage("No announcements have been published yet.");
        return;
      }

      data.forEach(item => list.appendChild(makeCard(item)));
    } catch (error) {
      console.error("ExamPlug announcements error:", error);
      list.replaceChildren();
      showMessage("We couldn't load announcements. Please refresh and try again.");
    }
  }

  if (refreshButton) {
    refreshButton.addEventListener("click", event => {
      event.preventDefault();
      loadAnnouncements();
    });
  }

  loadAnnouncements();

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) loadAnnouncements();
  });
})();


let deferredInstallPrompt = null;

const installAppBtn = document.getElementById("installAppBtn");

window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();

    deferredInstallPrompt = event;

    if (installAppBtn) {
        installAppBtn.hidden = false;
    }
});

if (installAppBtn) {
    installAppBtn.addEventListener("click", async () => {
        if (!deferredInstallPrompt) return;

        deferredInstallPrompt.prompt();

        const choice = await deferredInstallPrompt.userChoice;

        console.log("ExamPlug installation:", choice.outcome);

        deferredInstallPrompt = null;
        installAppBtn.hidden = true;
    });
}

window.addEventListener("appinstalled", () => {
    console.log("ExamPlug installed successfully.");

    if (installAppBtn) {
        installAppBtn.hidden = true;
    }
});