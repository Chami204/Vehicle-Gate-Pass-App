import React, {
  useState,
  useEffect,
} from "react";

import { Image } from "react-native";

import { supabase } from "./supabase.web";

import Dashboard from "./App.web";

import {
  getUserRole,
} from "./roleAccess.web";

const logo = require("./assets/logo.webp");

const logoSource =
  typeof logo === "number"
    ? Image.resolveAssetSource(logo).uri
    : typeof logo === "string"
    ? logo
    : logo.default || logo.uri;

// =====================================================
// LOGIN PAGE DESIGN
// =====================================================

const loginCSS = `

* {
  box-sizing: border-box;
}

.login-scroll {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow-y: auto !important;
  overflow-x: hidden;
  background: white;
  -webkit-overflow-scrolling: touch;
  font-family: -apple-system,
    BlinkMacSystemFont,
    "Segoe UI",
    sans-serif;
  color: #102d48;
}

.login-main {
  width: 100%;
  max-width: 920px;
  margin: auto;
  padding: 25px 16px 80px;
}

.login-logo {
  width: clamp(110px, 19vw, 145px);
  height: auto;
  display: block;
  margin-bottom: 25px;
}

.login-card {
  display: grid;
  grid-template-columns: .9fr 1.1fr;
  border: 1px solid #dbe6ed;
  border-radius: 24px;
  overflow: hidden;
  background: white;
  box-shadow: 0 12px 35px #173e6910;
  animation: loginEnter .35s ease-out;
}

@keyframes loginEnter {
  from {
    opacity: 0;
    transform: translateY(10px);
  }

  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.login-cover {
  position: relative;
  overflow: hidden;

  background: linear-gradient(
    125deg,
    #092b50,
    #115c83,
    #145987,
    #243b73,
    #0b344e
  );

  background-size: 240% 240%;
  animation: loginGradient 10s
    ease-in-out infinite alternate;

  color: white;
  padding: 40px;
  min-height: 480px;

  display: flex;
  flex-direction: column;
  justify-content: center;
}

@keyframes loginGradient {

  from {
    background-position: 0% 50%;
  }

  to {
    background-position: 100% 50%;
  }

}

.login-rails {
  position: absolute;
  inset: -5% -25% 25% 40%;
  transform: skew(-27deg);

  background: repeating-linear-gradient(
    90deg,
    transparent 0 10px,
    #ffffff16 10px 13px
  );

  pointer-events: none;
}

.login-cover-content {
  position: relative;
  z-index: 1;
}

.login-tag {
  font-size: 11px;
  font-weight: 750;
  letter-spacing: .15em;
  color: #bde8fa;
  margin-bottom: 15px;
}

.login-cover h1 {
  color: white;
  font-size: clamp(36px, 5vw, 55px);
  line-height: 1.07;
  letter-spacing: -.045em;
  margin: 0 0 20px;
}

.login-cover p {
  font-size: 16px;
  line-height: 1.65;
  color: #deedf7;
  margin: 0;
}

.login-entry {
  padding: clamp(22px, 4vw, 38px);
  display: flex;
  flex-direction: column;
  justify-content: center;
}

.login-controls {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 20px;
}

.login-tabs {
  display: inline-flex;
  background: #eef4f8;
  border-radius: 12px;
  padding: 4px;
  gap: 3px;
}

.login-tabs button {
  border: none;
  background: transparent;
  color: #426079;
  border-radius: 9px;
  padding: 10px 13px;
  font-size: 13px;
  font-weight: 650;
  cursor: pointer;
  min-height: 40px;
}

.login-tabs button.active {
  background: #ffffff;
  color: #103e60;
  box-shadow: 0 2px 6px #173e691c;
}

.login-account-tabs {
  margin-bottom: 22px;
}

.login-entry h2 {
  margin: 0 0 10px;
  color: #102d48;
  font-size: 27px;
  font-weight: 750;
  letter-spacing: -.035em;
}

.login-description {
  color: #587187;
  font-size: 14px;
  line-height: 1.6;
  margin: 0 0 22px;
}

.login-field {
  margin-bottom: 16px;
}

.login-field label {
  display: block;
  font-size: 14px;
  font-weight: 650;
  margin-bottom: 8px;
  color: #173e69;
}

.login-field input {
  width: 100%;
  border: 1px solid #c4d8e2;
  border-radius: 12px;
  background: #ffffff;
  color: #102d48;
  min-height: 49px;
  padding: 13px;
  font-size: 16px;
  outline: none;
}

.login-field input:focus {
  border-color: #227d9b;
  box-shadow: 0 0 0 3px #227d9b18;
}

.login-primary {
  width: 100%;
  min-height: 50px;
  border: none;
  border-radius: 12px;

  background: linear-gradient(
    115deg,
    #103960,
    #126784
  );

  color: white;
  font-size: 15px;
  font-weight: 700;
  padding: 14px;
  cursor: pointer;
  margin-top: 5px;
  transition: transform .15s ease;
}

.login-primary:hover {
  filter: brightness(1.1);
}

.login-primary:active {
  transform: scale(.98);
}

.login-scroll button:disabled {
  opacity: .55;
  cursor: not-allowed;
}

.login-link {
  background: transparent;
  border: none;
  color: #126784;
  font-size: 14px;
  font-weight: 650;
  margin-top: 18px;
  padding: 5px;
  cursor: pointer;
  width: 100%;
}

.login-error {
  background: #ffe7eb;
  color: #96233d;
  border-radius: 12px;
  padding: 13px;
  font-size: 14px;
  margin-top: 15px;
  line-height: 1.5;
}

.login-success {
  background: #e2f2f1;
  color: #07583e;
  border-radius: 12px;
  padding: 15px;
  font-size: 14px;
  margin-top: 15px;
  line-height: 1.6;
}

.login-info {
  background: #e7f3fa;
  color: #103e60;
  border-radius: 15px;
  padding: 18px;
  margin-top: 15px;
  line-height: 1.6;
  font-size: 14px;
}

.login-otp {
  letter-spacing: 5px;
  text-align: center;
  font-size: 23px !important;
  font-weight: 700;
}

@media (max-width: 650px) {

  .login-main {
    padding: 16px 12px 60px;
  }

  .login-card {
    grid-template-columns: 1fr;
  }

  .login-cover {
    min-height: 180px;
    padding: 28px;
  }

  .login-cover h1 {
    font-size: 35px;
    margin-bottom: 12px;
  }

  .login-cover h1 br {
    display: none;
  }

  .login-cover p {
    font-size: 14px;
  }

  .login-entry {
    padding: 22px;
  }

  .login-logo {
    width: 115px;
    margin-bottom: 18px;
  }

  .login-tabs button {
    padding: 9px 11px;
    font-size: 13px;
  }

  .login-controls {
    gap: 10px;
  }

}

@media (prefers-reduced-motion: reduce) {

  .login-card,
  .login-cover {
    animation: none;
  }

}

`;

// =====================================================
// LOGIN COMPONENT
// =====================================================

export default function Login() {

  const [language, setLanguage] =
    useState("en");

  const [loginType, setLoginType] =
    useState("employee");

  const [mode, setMode] =
    useState("login");

  const [email, setEmail] =
    useState("");

  const [otp, setOtp] =
    useState("");

  const [codeSent, setCodeSent] =
    useState(false);

  const [loading, setLoading] =
    useState(false);

  const [checking, setChecking] =
    useState(true);

  const [user, setUser] =
    useState(null);

  const [userRole, setUserRole] =
    useState(null);

  const [roleLoading, setRoleLoading] =
    useState(false);

  const [roleError, setRoleError] =
    useState("");

  useEffect(() => {

    let active = true;

    async function loadRole() {

      if (!user) {

        setUserRole(null);
        setRoleError("");
        setRoleLoading(false);

        return;
      }

      setRoleLoading(true);
      setRoleError("");
      setUserRole(null);

      try {

        const role = await getUserRole();

        if (active) {
          setUserRole(role);
        }

      } catch (err) {

        if (active) {

          setRoleError(
            err.message ||
            "Unable to load your role."
          );

        }

      } finally {

        if (active) {
          setRoleLoading(false);
        }

      }

    }

    loadRole();

    return () => {
      active = false;
    };

  }, [user]);

  const [error, setError] =
    useState("");

  const [message, setMessage] =
    useState("");

  const t = (english, sinhala) =>
    language === "si"
      ? sinhala
      : english;

  // ===================================================
  // CHECK EXISTING LOGIN
  // ===================================================

  useEffect(() => {

    let active = true;

    async function checkLogin() {

      try {

        const {
          data: { session },
          error: sessionError,
        } = await supabase.auth.getSession();

        if (sessionError) {
          throw sessionError;
        }

        if (session) {

          const {
            data,
            error: userError,
          } = await supabase.auth.getUser();

          if (userError) {
            throw userError;
          }

          const verifiedUser = data.user;

          if (
            active &&
            verifiedUser?.email_confirmed_at &&
            verifiedUser.email
              ?.toLowerCase()
              .endsWith("@alumexgroup.com")
          ) {
            setUser(verifiedUser);
          }
        }

      } catch (err) {

        if (active) {
          setError(
            "Unable to restore session. Please sign in again."
          );
        }

      } finally {

        if (active) {
          setChecking(false);
        }

      }

    }

    checkLogin();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(
      (event) => {

        if (
          active &&
          event === "SIGNED_OUT"
        ) {
          setUser(null);
        }

      }
    );

    return () => {
      active = false;
      subscription.unsubscribe();
    };

  }, []);

  // ===================================================
  // RESET LOGIN FORM
  // ===================================================

  function resetForm() {

    setOtp("");
    setCodeSent(false);
    setError("");
    setMessage("");

  }

  // ===================================================
  // SEND EMAIL VERIFICATION CODE
  // ===================================================

  async function sendCode(event) {

    event.preventDefault();

    if (loading) return;

    const address =
      email.trim().toLowerCase();

    const validEmail =
      /^[a-z0-9._%+-]+@alumexgroup[.]com$/i;

    if (
      !validEmail.test(address) ||
      address.includes("..") ||
      address.startsWith(".") ||
      address.includes(".@")
    ) {

      setError(
        t(
          "Please enter your valid Alumex email address.",
          "කරුණාකර ඔබගේ නිවැරදි Alumex විද්‍යුත් තැපෑල ඇතුළත් කරන්න."
        )
      );

      return;
    }
    setError("");
    setMessage("");

    try {

      const { error: authError } =
        await supabase.auth.signInWithOtp({

          email: address,

          options: {
            shouldCreateUser:
              mode === "register",
          },

        });

      if (authError) {
        throw authError;
      }

      setEmail(address);
      setCodeSent(true);

      setMessage(
        t(
          "Check your email for the verification code.",
          "තහවුරු කිරීමේ කේතය සඳහා ඔබගේ විද්‍යුත් තැපෑල පරීක්ෂා කරන්න."
        )
      );

    } catch (err) {

      setError(
        err.message ||
          "Unable to send verification code."
      );

    } finally {

      setLoading(false);

    }

  }

  // ===================================================
  // VERIFY EMAIL CODE
  // ===================================================

  async function verifyCode(event) {

    event.preventDefault();

    if (loading) return;

    if (!otp.trim()) {

      setError(
        t(
          "Enter your verification code.",
          "තහවුරු කිරීමේ කේතය ඇතුළත් කරන්න."
        )
      );

      return;
    }

    setLoading(true);
    setError("");
    setMessage("");

    try {

      const {
        data,
        error: verifyError,
      } = await supabase.auth.verifyOtp({

        email: email.trim().toLowerCase(),

        token: otp.trim(),

        type: "email",

      });

      if (verifyError) {
        throw verifyError;
      }

      if (
        !data.user?.email_confirmed_at ||
        !data.user.email
          ?.toLowerCase()
          .endsWith("@alumexgroup.com")
      ) {

        await supabase.auth.signOut({
          scope: "local",
        });

        throw new Error(
          "Invalid employee account."
        );

      }

      setUser(data.user);
      setOtp("");
      setCodeSent(false);

    } catch (err) {

      setError(
        err.message ||
          "Invalid or expired verification code."
      );

    } finally {

      setLoading(false);

    }

  }

  // ===================================================
  // SIGN OUT
  // ===================================================

  async function logout() {

    setLoading(true);

    try {

      const { error: logoutError } =
        await supabase.auth.signOut({
          scope: "local",
        });

      if (logoutError) {
        throw logoutError;
      }

      setUser(null);
      setEmail("");
      resetForm();

    } catch (err) {

      setError(err.message);

    } finally {

      setLoading(false);

    }

  }

  // ===================================================
  // DISPLAY LOGIN PAGE
  // ===================================================

  // ==========================================
  // AUTOMATIC DASHBOARD ACCESS
  // ==========================================

  if (user && roleLoading) {

    return (

      <div
        style={{
          position: "fixed",
          inset: 0,
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          background: "#ffffff",
          color: "#103960",
          fontSize: 18,
          fontWeight: 650,
          fontFamily: "Segoe UI, sans-serif",
        }}
      >

        {language === "si"
          ? "පාලක පුවරුව විවෘත කරමින්..."
          : "Opening your workspace..."}

      </div>

    );

  }

  if (user && roleError) {

    return (

      <div
        style={{
          position: "fixed",
          inset: 0,
          background: "#ffffff",
          padding: 25,
          overflowY: "auto",
          fontFamily: "Segoe UI, sans-serif",
        }}
      >

        <div
          style={{
            maxWidth: 500,
            margin: "80px auto",
            padding: 25,
            background: "#ffe7eb",
            borderRadius: 20,
            color: "#96233d",
          }}
        >

          <h2>Access unavailable</h2>

          <p>{roleError}</p>

          <button
            onClick={logout}
            style={{
              background: "#103960",
              color: "white",
              border: "none",
              borderRadius: 12,
              padding: 15,
              cursor: "pointer",
              width: "100%",
            }}
          >

            Sign out

          </button>

        </div>

      </div>

    );

  }

  if (user && userRole) {

    return (

      <Dashboard
        key={user.id}
        user={user}
        role={userRole}
        onLogout={logout}
        initialLanguage={language}
      />

    );

  }

  return (

    <>

      <style>{loginCSS}</style>

      <div className="login-scroll">

        <div className="login-main">

          <img
            className="login-logo"
            src={logoSource}
            alt="Alumex"
          />

          <div className="login-card">

            {/* LEFT SIDE */}

            <div className="login-cover">

              <div className="login-rails" />

              <div className="login-cover-content">

                <div className="login-tag">

                  {loginType === "employee"
                    ? t(
                        "EMPLOYEE ACCESS",
                        "සේවක ප්‍රවේශය"
                      )
                    : t(
                        "DRIVER ACCESS",
                        "රියදුරු ප්‍රවේශය"
                      )}

                </div>

                <h1>
                  Vehicle{" "}
                  <br />
                  Gate Pass
                </h1>

                <p>

                  {t(
                    "Your requests, approvals and gate operations in one place.",
                    "ඔබගේ ඉල්ලීම්, අනුමැති සහ ගේට්ටු මෙහෙයුම් එකම ස්ථානයකින්."
                  )}

                </p>

              </div>

            </div>

            {/* RIGHT SIDE */}

            <div className="login-entry">

              <div className="login-controls">

                {/* LANGUAGE */}

                <div className="login-tabs">

                  <button
                    className={
                      language === "en"
                        ? "active"
                        : ""
                    }
                    onClick={() =>
                      setLanguage("en")
                    }
                  >
                    English
                  </button>

                  <button
                    className={
                      language === "si"
                        ? "active"
                        : ""
                    }
                    onClick={() =>
                      setLanguage("si")
                    }
                  >
                    සිංහල
                  </button>

                </div>

                {/* LOGIN TYPE */}

                {!user && (

                  <div className="login-tabs">

                    <button
                      disabled={loading}
                      className={
                        loginType === "employee"
                          ? "active"
                          : ""
                      }
                      onClick={() => {
                        setLoginType("employee");
                        resetForm();
                      }}
                    >

                      {t("Employee", "සේවක")}

                    </button>

                    <button
                      disabled={loading}
                      className={
                        loginType === "driver"
                          ? "active"
                          : ""
                      }
                      onClick={() => {
                        setLoginType("driver");
                        resetForm();
                      }}
                    >

                      {t("Driver", "රියදුරු")}

                    </button>

                  </div>

                )}

              </div>

              {/* SESSION CHECK */}

              {checking && (

                <p className="login-description">

                  {t(
                    "Checking your account...",
                    "ඔබගේ ගිණුම පරීක්ෂා කරමින්..."
                  )}

                </p>

              )}

              {/* SUCCESSFULLY LOGGED IN */}

              {!checking && user && (

                <div>

                  <h2>
                    {t(
                      "Welcome back",
                      "නැවත සාදරයෙන් පිළිගනිමු"
                    )}
                  </h2>

                  <div className="login-success">

                    ✓{" "}

                    {t(
                      "Email verified successfully",
                      "විද්‍යුත් තැපෑල සාර්ථකව තහවුරු කරන ලදී"
                    )}

                    <br />
                    <br />

                    <strong>
                      {user.email}
                    </strong>

                  </div>

                  <button
                    className="login-primary"
                    disabled={loading}
                    onClick={logout}
                  >

                    {t(
                      "Sign out",
                      "පිටවන්න"
                    )}

                  </button>

                </div>

              )}

              {/* EMPLOYEE LOGIN */}

              {!checking &&
                !user &&
                loginType === "employee" &&
                !codeSent && (

                <div>

                  <div className="login-account-tabs">

                    <div className="login-tabs">

                      <button
                        disabled={loading}
                        className={
                          mode === "login"
                            ? "active"
                            : ""
                        }
                        onClick={() => {
                          setMode("login");
                          resetForm();
                        }}
                      >

                        {t(
                          "Log in",
                          "පිවිසෙන්න"
                        )}

                      </button>

                      <button
                        disabled={loading}
                        className={
                          mode === "register"
                            ? "active"
                            : ""
                        }
                        onClick={() => {
                          setMode("register");
                          resetForm();
                        }}
                      >

                        {t(
                          "Register",
                          "ලියාපදිංචිය"
                        )}

                      </button>

                    </div>

                  </div>

                  <h2>

                    {mode === "login"

                      ? t(
                          "Welcome back",
                          "නැවත සාදරයෙන් පිළිගනිමු"
                        )

                      : t(
                          "Create your account",
                          "ඔබගේ ගිණුම සාදන්න"
                        )}

                  </h2>

                  <p className="login-description">

                    {mode === "login"

                      ? t(
                          "Use your Alumex work email to receive a sign-in code.",
                          "පිවිසුම් කේතයක් ලබා ගැනීමට ඔබගේ Alumex විද්‍යුත් තැපෑල භාවිත කරන්න."
                        )

                      : t(
                          "Verify your Alumex work email to register.",
                          "ලියාපදිංචි වීමට ඔබගේ Alumex විද්‍යුත් තැපෑල තහවුරු කරන්න."
                        )}

                  </p>

                  <form onSubmit={sendCode}>

                    <div className="login-field">

                      <label htmlFor="work-email">

                        {t(
                          "Work email",
                          "කාර්යාල විද්‍යුත් තැපෑල"
                        )}

                      </label>

                      <input
                        id="work-email"
                        type="email"
                        placeholder="name@alumexgroup.com"
                        value={email}
                        autoComplete="email"
                        required
                        disabled={loading}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          setError("");
                        }}
                      />

                    </div>

                    <button
                      className="login-primary"
                      type="submit"
                      disabled={loading}
                    >

                      {loading

                        ? t(
                            "Sending...",
                            "යවමින්..."
                          )

                        : mode === "login"

                        ? t(
                            "Send login code",
                            "පිවිසුම් කේතය යවන්න"
                          )

                        : t(
                            "Send registration code",
                            "ලියාපදිංචි කේතය යවන්න"
                          )}

                    </button>

                  </form>

                </div>

              )}

              {/* EMAIL VERIFICATION */}

              {!checking &&
                !user &&
                loginType === "employee" &&
                codeSent && (

                <div>

                  <h2>

                    {t(
                      "Check your inbox",
                      "ඔබගේ විද්‍යුත් තැපෑල පරීක්ෂා කරන්න"
                    )}

                  </h2>

                  <p className="login-description">
                    {email}
                  </p>

                  <form onSubmit={verifyCode}>

                    <div className="login-field">

                      <label htmlFor="email-code">

                        {t(
                          "Email verification code",
                          "විද්‍යුත් තැපැල් තහවුරු කිරීමේ කේතය"
                        )}

                      </label>

                      <input
                        id="email-code"
                        className="login-otp"
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        value={otp}
                        required
                        disabled={loading}
                        onChange={(e) => {
                          setOtp(
                            e.target.value
                              .replace(/[^0-9]/g, "")
                          );

                          setError("");
                        }}
                      />

                    </div>

                    <button
                      className="login-primary"
                      type="submit"
                      disabled={loading}
                    >

                      {loading

                        ? t(
                            "Verifying...",
                            "තහවුරු කරමින්..."
                          )

                        : t(
                            "Verify and continue",
                            "තහවුරු කර ඉදිරියට යන්න"
                          )}

                    </button>

                  </form>

                  <button
                    className="login-link"
                    disabled={loading}
                    onClick={resetForm}
                  >

                    {t(
                      "Change email or request another code",
                      "විද්‍යුත් තැපෑල වෙනස් කරන්න හෝ නැවත කේතයක් ඉල්ලන්න"
                    )}

                  </button>

                </div>

              )}

              {/* DRIVER SECTION */}

              {!checking &&
                !user &&
                loginType === "driver" && (

                <div>

                  <h2>

                    {t(
                      "Driver login",
                      "රියදුරු පිවිසුම"
                    )}

                  </h2>

                  <p className="login-description">

                    {t(
                      "Sign in using your assigned driver account.",
                      "ඔබට ලබා දී ඇති රියදුරු ගිණුම භාවිත කරන්න."
                    )}

                  </p>

                  <div className="login-info">

                    {t(
                      "Driver authentication will be connected in the next development stage.",
                      "රියදුරු පිවිසුම මීළඟ අදියරේදී සම්බන්ධ කෙරේ."
                    )}

                  </div>

                </div>

              )}

              {/* MESSAGES */}

              {error && (

                <div
                  className="login-error"
                  role="alert"
                >
                  {error}
                </div>

              )}

              {message && (

                <div
                  className="login-success"
                  role="status"
                >
                  {message}
                </div>

              )}

            </div>

          </div>

        </div>

      </div>

    </>

  );

}