
/* =====================================================
   EXAMPLUG — MAIN APPLICATION
   Homepage authentication, announcements and PWA
===================================================== */

(() => {
  "use strict";

  const CONFIG = {
    studentDashboard: "Pages/Student-dashboard.html",
    adminDashboard: "Pages/admin-dashboard.html",
    loginPage: "login.html",
    registerPage: "register.html",
    serviceWorker: "/pwabuilder-adv-sw.js",
    announcementLimit: 6
  };

  const client = window.examplugSupabase || null;

  let currentUserRoute = null;
  let deferredInstallPrompt = null;

  /* =====================================================
     1. GENERAL HELPERS
  ===================================================== */

  function logError(message, error) {
    console.error(`[ExamPlug] ${message}`, error || "");
  }

  function isApprovedProfile(profile) {
    return (
      profile &&
      profile.approval_status === "approved" &&
      ["student", "admin"].includes(profile.role)
    );
  }

  function getDashboard(profile) {
    if (profile.role === "admin") {
      return CONFIG.adminDashboard;
    }

    return CONFIG.studentDashboard;
  }

  /* =====================================================
     2. HOMEPAGE NAVIGATION
  ===================================================== */

  function updateHomepageLinks(route) {
    currentUserRoute = route || null;

    const authenticated = Boolean(route);

    const navActions = document.querySelector(".nav-actions");

    if (navActions) {
      const loginLink = navActions.querySelector(
        'a[href="login.html"]'
      );

      const registerLink = navActions.querySelector(
        'a[href="register.html"]'
      );

      if (loginLink) {
        if (authenticated) {
          loginLink.textContent = "Dashboard";
          loginLink.href = route;
          loginLink.setAttribute(
            "aria-label",
            "Open your ExamPlug dashboard"
          );
        } else {
          loginLink.textContent = "Log in";
          loginLink.href = CONFIG.loginPage;
        }
      }

      if (registerLink) {
        if (authenticated) {
          registerLink.textContent = "Open dashboard";
          registerLink.href = route;
        } else {
          registerLink.textContent = "Get started";
          registerLink.href = CONFIG.registerPage;
        }
      }
    }

    const homepageCTAs = document.querySelectorAll(
      '.hero-actions a[href="register.html"], ' +
      '.cta-section a[href="register.html"], ' +
      'a[href="register.html"].start-preparing'
    );

    homepageCTAs.forEach(link => {
      if (authenticated) {
        link.href = route;
        link.setAttribute("aria-label", "Open your ExamPlug dashboard");
      } else {
        link.href = CONFIG.registerPage;
        link.removeAttribute("aria-label");
      }
    });
  }

  /* =====================================================
     3. AUTHENTICATION AND PROFILE VERIFICATION
  ===================================================== */

  async function getVerifiedUserRoute(user) {
    if (!user?.id || !client) return null;

    try {
      const { data: profile, error } = await client
        .from("profiles")
        .select("role, approval_status")
        .eq("id", user.id)
        .maybeSingle();

      if (error) {
        logError("Profile verification failed.", error);
        return null;
      }

      if (!isApprovedProfile(profile)) {
        return null;
      }

      return getDashboard(profile);

    } catch (error) {
      logError("Unexpected profile verification error.", error);
      return null;
    }
  }

  async function syncHomepageSession() {
    if (!client) {
      logError("Supabase client is unavailable.");
      updateHomepageLinks(null);
      return;
    }

    try {
      const { data, error } = await client.auth.getSession();

      if (error) throw error;

      const user = data?.session?.user;

      if (!user) {
        updateHomepageLinks(null);
        return;
      }

      const route = await getVerifiedUserRoute(user);

      if (!route) {
        // Do not expose dashboard navigation to an
        // account whose profile could not be verified.
        updateHomepageLinks(null);
        return;
      }

      updateHomepageLinks(route);

    } catch (error) {
      logError("Could not check the current session.", error);
      updateHomepageLinks(null);
    }
  }

  function listenForAuthenticationChanges() {
    if (!client) return;

    client.auth.onAuthStateChange((event, session) => {
      // Defer the profile query outside the auth callback.
      Promise.resolve().then(async () => {
        if (!session?.user) {
          updateHomepageLinks(null);
          return;
        }

        const route = await getVerifiedUserRoute(session.user);
        updateHomepageLinks(route);
      });
    });
  }

  /* =====================================================
     4. PUBLIC ANNOUNCEMENTS
  ===================================================== */

  function initAnnouncements() {
    const list = document.getElementById(
      "publicAnnouncementsList"
    );

    if (!list) return;

    const message = document.getElementById(
      "publicAnnouncementsMessage"
    );

    const refreshButton = document.getElementById(
      "refreshAnnouncements"
    );

    let loading = false;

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
      title.textContent = item.title || "Announcement";

      const content = document.createElement("p");
      content.textContent = item.content || "";

      const date = document.createElement("time");
      date.className = "announcement-date";
      date.dateTime = item.created_at || "";
      date.textContent = formatDate(item.created_at);

      card.append(category, title, content, date);

      return card;
    }

    async function loadAnnouncements() {
      if (loading) return;

      if (!client) {
        list.replaceChildren();
        showMessage(
          "Announcements are temporarily unavailable."
        );
        return;
      }

      loading = true;

      list.replaceChildren();

      const loadingText = document.createElement("p");
      loadingText.textContent = "Loading announcements...";
      list.appendChild(loadingText);

      showMessage("");

      try {
        const { data, error } = await client
          .from("announcements")
          .select(
            "id, title, content, category, created_at"
          )
          .eq("is_published", true)
          .order("created_at", { ascending: false })
          .limit(CONFIG.announcementLimit);

        if (error) throw error;

        list.replaceChildren();

        if (!data || data.length === 0) {
          showMessage(
            "No announcements have been published yet."
          );
          return;
        }

        data.forEach(item => {
          list.appendChild(makeCard(item));
        });

      } catch (error) {
        logError("Announcement loading failed.", error);

        list.replaceChildren();

        showMessage(
          "We couldn't load announcements. Please refresh and try again."
        );

      } finally {
        loading = false;
      }
    }

    if (refreshButton) {
      refreshButton.addEventListener("click", event => {
        event.preventDefault();
        loadAnnouncements();
      });
    }

    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) {
        loadAnnouncements();
      }
    });

    loadAnnouncements();
  }

  /* =====================================================
     5. SERVICE WORKER
  ===================================================== */

  function registerServiceWorker() {
    if (!("serviceWorker" in navigator)) return;

    window.addEventListener("load", async () => {
      try {
        const registration =
          await navigator.serviceWorker.register(
            CONFIG.serviceWorker
          );

        console.log(
          "[ExamPlug] Service worker registered:",
          registration.scope
        );

      } catch (error) {
        logError("Service worker registration failed.", error);
      }
    });
  }

  /* =====================================================
     6. PWA INSTALLATION
  ===================================================== */

  function initInstallation() {
    const installButton = document.getElementById(
      "installAppBtn"
    );

    window.addEventListener(
      "beforeinstallprompt",
      event => {
        event.preventDefault();

        deferredInstallPrompt = event;

        if (installButton) {
          installButton.hidden = false;
        }
      }
    );

    if (installButton) {
      installButton.addEventListener("click", async () => {
        if (!deferredInstallPrompt) return;

        try {
          deferredInstallPrompt.prompt();

          const choice =
            await deferredInstallPrompt.userChoice;

          console.log(
            "[ExamPlug] Installation:",
            choice.outcome
          );

        } catch (error) {
          logError("Installation prompt failed.", error);

        } finally {
          deferredInstallPrompt = null;
          installButton.hidden = true;
        }
      });
    }

    window.addEventListener("appinstalled", () => {
      console.log("[ExamPlug] App installed.");

      if (installButton) {
        installButton.hidden = true;
      }
    });
  }

  /* =====================================================
     7. INITIALISE APPLICATION
  ===================================================== */

  async function init() {
    updateHomepageLinks(null);

    registerServiceWorker();

    initAnnouncements();

    initInstallation();

    await syncHomepageSession();

    listenForAuthenticationChanges();
  }

  init();

})();
