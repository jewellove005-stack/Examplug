
(() => {
  "use strict";

  const supabaseClient = window.examplugSupabase || null;

  const STUDENT_DASHBOARD = "Pages/Student-dashboard.html";
  const ADMIN_DASHBOARD = "Pages/admin-dashboard.html";

  function showMessage(message, type = "error") {
    const box = document.getElementById("auth-message");
    if (!box) return;

    box.textContent = message;
    box.className = `auth-message is-visible is-${type}`;
  }

  function setLoading(button, loading, normalText) {
    if (!button) return;

    button.disabled = loading;
    button.textContent = loading
      ? "Connecting to Google..."
      : normalText;
  }

  function getClient() {
    if (!supabaseClient) {
      showMessage(
        "ExamPlug could not connect to Supabase. Please refresh and try again."
      );
      return null;
    }

    return supabaseClient;
  }

  function getFriendlyError(error) {
    const message = String(error?.message || "");

    if (/popup|blocked/i.test(message)) {
      return "Google sign-in could not open. Please allow the sign-in redirect and try again.";
    }

    if (/network|fetch/i.test(message)) {
      return "Network error. Check your internet connection and try again.";
    }

    if (/provider is not enabled/i.test(message)) {
      return "Google sign-in is not currently available. Please contact the administrator.";
    }

    if (/access_denied/i.test(message)) {
      return "Google sign-in was cancelled.";
    }

    if (/rate limit|too many requests/i.test(message)) {
      return "Too many attempts. Please wait a little before trying again.";
    }

    return "Google sign-in failed. Please try again.";
  }

  // ------------------------------------------
  // PROFILE VERIFICATION AND DASHBOARD ROUTING
  // ------------------------------------------

  async function verifyProfileAndRedirect(client, user) {
    if (!user?.id) {
      throw new Error("Authentication could not be verified.");
    }

    const { data: profile, error } = await client
      .from("profiles")
      .select("role, approval_status")
      .eq("id", user.id)
      .maybeSingle();

    if (error) {
      console.error("ExamPlug profile lookup error:", error);
      await client.auth.signOut();

      throw new Error(
        "We couldn't verify your ExamPlug profile. Please try again later."
      );
    }

    if (!profile) {
      await client.auth.signOut();

      throw new Error(
        "Your ExamPlug profile is not ready. Please contact the administrator."
      );
    }

    if (profile.approval_status !== "approved") {
      await client.auth.signOut();

      if (profile.approval_status === "rejected") {
        throw new Error(
          "Your account access has been restricted. Please contact the administrator."
        );
      }

      throw new Error(
        "Your account is not currently approved for access."
      );
    }

    if (profile.role === "admin") {
      window.location.replace(ADMIN_DASHBOARD);
      return;
    }

    if (profile.role === "student") {
      window.location.replace(STUDENT_DASHBOARD);
      return;
    }

    await client.auth.signOut();

    throw new Error(
      "Your account role is not recognised. Please contact the administrator."
    );
  }

  // ------------------------------------------
  // GOOGLE OAUTH
  // ------------------------------------------

  async function signInWithGoogle(button, normalText) {
  const client = getClient();
  if (!client) return;

  setLoading(button, true, normalText);

  try {
    const redirectTo = `${window.location.origin}/login.html`;

    const { data, error } = await client.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo,
        skipBrowserRedirect: true
      }
    });

    if (error) throw error;

    if (!data?.url) {
      throw new Error("Google sign-in URL could not be generated.");
    }

    window.location.assign(data.url);

  } catch (error) {
    console.error("ExamPlug Google authentication error:", error);

    showMessage(getFriendlyError(error));
    setLoading(button, false, normalText);
  }
}

  // ------------------------------------------
  // LOGIN BUTTON
  // ------------------------------------------

  const loginButton = document.getElementById(
    "google-login-button"
  );

  if (loginButton) {
    loginButton.addEventListener("click", () => {
      signInWithGoogle(
        loginButton,
        "Continue with Google"
      );
    });
  }

  // ------------------------------------------
  // REGISTRATION BUTTON
  // ------------------------------------------

  const registerButton = document.getElementById(
    "google-register-button"
  );

  if (registerButton) {
    registerButton.addEventListener("click", () => {
      signInWithGoogle(
        registerButton,
        "Sign up with Google"
      );
    });
  }

  // ------------------------------------------
  // HANDLE GOOGLE OAUTH CALLBACK
  // ------------------------------------------

  async function handleExistingSession() {
    const client = getClient();
    if (!client) return;

    try {
      const { data, error } = await client.auth.getSession();

      if (error) throw error;

      if (data.session?.user) {
        await verifyProfileAndRedirect(
          client,
          data.session.user
        );
      }
    } catch (error) {
      console.error("ExamPlug session verification error:", error);

      showMessage(
        error.message || "Unable to verify your session. Please try again."
      );
    }
  }

  handleExistingSession();

})();
