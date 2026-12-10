(() => {
  "use strict";

  const supabaseClient = window.examplugSupabase || null;

  function showMessage(message, type = "error") {
    const box = document.getElementById("auth-message");
    if (!box) return;

    box.textContent = message;
    box.className = `auth-message is-visible is-${type}`;
  }

  function setLoading(button, loading, normalText) {
    if (!button) return;
    button.disabled = loading;
    button.textContent = loading ? "Please wait..." : normalText;
  }

  function getFriendlyError(error) {
    const message = String(error?.message || "");

    if (/invalid login credentials/i.test(message)) {
      return "Email or password is incorrect. Please check and try again.";
    }

    if (/already registered|user already exists/i.test(message)) {
      return "An account with this email may already exist. Try logging in.";
    }

    if (/password/i.test(message) && /least|short|weak/i.test(message)) {
      return "Please choose a stronger password.";
    }

    if (/rate limit|too many requests/i.test(message)) {
      return "Too many attempts. Please wait a little before trying again.";
    }

    return message || "Something went wrong. Please try again.";
  }

  function getClient() {
    if (!supabaseClient) {
      showMessage(
        "ExamPlug could not connect to Supabase. Check the Supabase library and js/config.js script order."
      );
      return null;
    }

    return supabaseClient;
  }

  // ------------------------------------------
  // STUDENT REGISTRATION
  // ------------------------------------------

  const registerForm = document.getElementById("register-form");

  if (registerForm) {
    registerForm.addEventListener("submit", async (event) => {
      event.preventDefault();

      const client = getClient();
      if (!client) return;

      const fullName = document
        .getElementById("full-name")
        ?.value.trim();

      const email = document
        .getElementById("email")
        ?.value.trim()
        .toLowerCase();

      const password = document
        .getElementById("password")
        ?.value;

      const confirmPassword = document
        .getElementById("confirm-password")
        ?.value;

      const button = document.getElementById("register-button");

      if (!fullName || fullName.length < 2) {
        showMessage("Please enter your full name.");
        return;
      }

      if (!email) {
        showMessage("Please enter a valid email address.");
        return;
      }

      if (!password || password.length < 8) {
        showMessage("Your password must contain at least 8 characters.");
        return;
      }

      if (password !== confirmPassword) {
        showMessage("Your passwords do not match.");
        return;
      }

      setLoading(button, true, "Create account");

      try {
        const { data, error } = await client.auth.signUp({
          email,
          password,
          options: {
            data: {
              full_name: fullName
            }
          }
        });

        if (error) throw error;

        if (!data.user) {
          throw new Error("Your account could not be created. Please try again.");
        }

        if (data.session) {
          showMessage(
            "Your account has been created. Your student account is awaiting administrator approval.",
            "success"
          );
        } else {
          showMessage(
            "Registration submitted! Check your email for a confirmation link if requested. After confirming, your account will still need administrator approval.",
            "success"
          );
        }

        registerForm.reset();
      } catch (error) {
        console.error("ExamPlug registration error:", error);
        showMessage(getFriendlyError(error));
      } finally {
        setLoading(button, false, "Create account");
      }
    });
  }

  // ------------------------------------------
  // LOGIN
  // ------------------------------------------

  const loginForm = document.getElementById("login-form");

  if (loginForm) {
    loginForm.addEventListener("submit", async (event) => {
      event.preventDefault();

      const client = getClient();
      if (!client) return;

      const email = document
        .getElementById("email")
        ?.value.trim()
        .toLowerCase();

      const password = document
        .getElementById("password")
        ?.value;

      const button = document.getElementById("login-button");

      if (!email || !password) {
        showMessage("Enter your email address and password.");
        return;
      }

      setLoading(button, true, "Log in");

      try {
        const { data, error } = await client.auth.signInWithPassword({
          email,
          password
        });

        if (error) throw error;

        const user = data.user;

        const { data: profile, error: profileError } = await client
          .from("profiles")
          .select("full_name, role, approval_status")
          .eq("id", user.id)
          .maybeSingle();

        if (profileError) {
          console.error("ExamPlug profile lookup error:", profileError);
          await client.auth.signOut();
          throw new Error(
            "We couldn't verify your account approval. Please try again later."
          );
        }

        console.log("PROFILE CHECK:", {
  userId: user.id,
  profileFound: !!profile,
  profile: profile,
  profileError: profileError
});

        if (!profile) {
          await client.auth.signOut();
          throw new Error(
            "Your profile is not ready yet. Please contact the ExamPlug administrator."
          );
        }

        console.log("ExamPlug login profile:", {
  id: user.id,
  email: user.email,
  profile: profile
});

        if (profile.approval_status !== "approved") {
          await client.auth.signOut();

          if (profile.approval_status === "rejected") {
            throw new Error(
              "Your registration has not been approved. Please contact the administrator."
            );
          }

          throw new Error(
            "Your account is awaiting administrator approval. Please try again after it has been approved."
          );
        }

        if (profile.role === "admin") {
          window.location.href = "Pages/admin-dashboard.html";
        } else {
          window.location.href = "Pages/student-dashboard.html";
        }
      } catch (error) {
        console.error("ExamPlug login error:", error);
        showMessage(getFriendlyError(error));
      } finally {
        setLoading(button, false, "Log in");
      }
    });
  }


  // ------------------------------------------
  // PASSWORD VISIBILITY
  // ------------------------------------------

  document.querySelectorAll("[data-password-toggle]").forEach((toggle) => {
    toggle.addEventListener("click", () => {
      const inputId = toggle.dataset.passwordToggle;
      const input = document.getElementById(inputId);

      if (!input) return;

      const isHidden = input.type === "password";

      input.type = isHidden ? "text" : "password";

      toggle.setAttribute("aria-pressed", String(isHidden));
      toggle.setAttribute(
        "aria-label",
        isHidden ? "Hide password" : "Show password"
      );

      toggle.innerHTML = isHidden ? "&#128065;" : "&#128065;";
    });
  });


})();
