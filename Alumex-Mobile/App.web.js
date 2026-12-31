import DepartmentManager from "./DepartmentManager.web";
import { getMyRequests, getRequestById } from "./requestStatus.web";
import { saveVehicleRequest } from "./submitRequest.web";
import { getRequestOptions } from "./requestOptions.web";
import React, {
  useState,
  useRef,
} from "react";

import { Image } from "react-native";

import {
  canAccess,
} from "./roleAccess.web";

const {
  stages,
  actions,
  fleet,
  create,
  busy,
  advance,
} = require("./workflow");

const logo = require("./assets/logo.webp");

const logoSource =
  typeof logo === "number"
    ? Image.resolveAssetSource(logo).uri
    : typeof logo === "string"
    ? logo
    : logo.default || logo.uri;


// =====================================================
// APPLICATION STYLES
// =====================================================

const css = `

* {
  box-sizing: border-box;
}

html,
body,
#root {
  margin: 0;
  padding: 0;
  width: 100%;
  height: 100%;
  background: #ffffff;
  overflow: hidden;
}

body {
  font-family: -apple-system,
    BlinkMacSystemFont,
    "Segoe UI",
    sans-serif;
  color: #102d48;
}

button,
input,
select,
textarea {
  font-family: inherit;
}

button {
  cursor: pointer;
  transition:
    transform .18s ease,
    box-shadow .18s ease,
    background .18s ease;
}

button:disabled {
  opacity: .45;
  cursor: not-allowed;
}


/* MAIN SCROLLING */

.app-scroll {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow-y: auto !important;
  overflow-x: hidden;
  background: #ffffff;
  -webkit-overflow-scrolling: touch;
  touch-action: pan-y pinch-zoom;
  overscroll-behavior-y: contain;
}

.app {
  width: 100%;
  max-width: 920px;
  margin: 0 auto;
  padding: 20px 16px 90px;
  min-height: 100%;
}

.app-scroll::-webkit-scrollbar {
  width: 8px;
}

.app-scroll::-webkit-scrollbar-track {
  background: #f1f5f9;
}

.app-scroll::-webkit-scrollbar-thumb {
  background: #a6c1d4;
  border-radius: 10px;
}

.app-scroll::-webkit-scrollbar-thumb:hover {
  background: #227d9b;
}


/* HEADER */

.header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 25px;
  background: #ffffff;
}

.logo {
  width: clamp(100px, 19vw, 145px);
  height: auto;
  display: block;
}

.header-buttons {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 8px;
}

.quiet {
  background: #eef4f8;
  color: #173e69;
  border: none;
  border-radius: 10px;
  min-height: 42px;
  padding: 10px 15px;
  font-size: 14px;
  font-weight: 650;
}

.quiet:hover {
  background: #dceaf4;
}

.quiet:active {
  transform: scale(.96);
}


/* BACK BUTTON */

.back-button {
  background: #e2f2f1;
  color: #145c63;
  border: 1px solid #c8e4e1;
  border-radius: 10px;
  font-weight: 650;
  min-height: 42px;
  padding: 10px 15px;
}

.back-button:hover {
  background: #cce8e5;
  transform: translateY(-1px);
}

.back-button:active {
  transform: scale(.96);
}


/* DASHBOARD BUTTON */

.dashboard-button {
  background: #e7f3fa;
  color: #103e60;
}

.dashboard-button:hover {
  background: #d1e9f6;
}


/* SIGN OUT BUTTON */

.logout {
  background: #eef4f8;
  color: #173e69;
}

.logout:hover {
  background: #ffe7eb;
  color: #96233d;
}


/* DASHBOARD TITLE */

.tag {
  color: #226782;
  font-size: 11px;
  font-weight: 750;
  letter-spacing: .14em;
  margin-bottom: 10px;
}

.app h1 {
  font-size: clamp(28px, 5vw, 48px);
  line-height: 1.1;
  letter-spacing: -.045em;
  margin: 0 0 12px;
  color: #102d48;
}

.identity {
  color: #587187;
  font-size: 14px;
  margin-bottom: 22px;
  overflow-wrap: anywhere;
}


/* DASHBOARD TILES */

.grid {
  display: grid;
  grid-template-columns:
    repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.tile {
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  align-items: flex-start;
  text-align: left;
  border: 1px solid #cadbe7;
  border-radius: 20px;
  padding: clamp(15px, 2.5vw, 25px);
  min-height: 185px;
  gap: 5px;
  color: #102d48;
  overflow: hidden;
  min-width: 0;

  transition:
    transform .18s ease,
    box-shadow .18s ease;
}

.tile:hover {
  transform: translateY(-3px);
  box-shadow: 0 8px 22px #1b47691c;
}

.tile:active {
  transform: scale(.98);
}

.tile strong {
  font-size: clamp(17px, 2.8vw, 26px);
  line-height: 1.15;
  letter-spacing: -.025em;
  overflow-wrap: anywhere;
  max-width: 100%;
  z-index: 1;
}

.tile small {
  font-size: 14px;
  line-height: 1.5;
  max-width: 100%;
  overflow-wrap: anywhere;
  z-index: 1;
}

.icon {
  font-size: 27px;
  font-weight: 600;
  margin-bottom: auto;
  z-index: 1;
}

.arrow {
  position: absolute;
  top: 16px;
  right: 18px;
  font-size: 23px;
  z-index: 1;
}

.wide {
  grid-column: 1 / -1;
}


/* REQUISITIONER BLUE GRADIENT */

.feature {
  background: linear-gradient(
    125deg,
    #092b50,
    #115c83,
    #145987,
    #243b73,
    #0b344e
  );

  background-size: 240% 240%;
  color: white;
  border-color: transparent;

  animation: gradientMove 9s
    ease-in-out infinite alternate;
}

.feature::after {
  content: "";
  position: absolute;
  inset: 0 -10% 0 60%;
  transform: skew(-27deg);

  background: repeating-linear-gradient(
    90deg,
    transparent 0 10px,
    #ffffff16 10px 13px
  );

  pointer-events: none;
}

@keyframes gradientMove {
  from {
    background-position: 0% 50%;
  }

  to {
    background-position: 100% 50%;
  }
}


/* DASHBOARD COLOURS */

.tracking {
  background: #e7f3fa;
}

.approvals {
  background: #ecedfa;
}

.operations {
  background: #e2f2f1;
}

.admin {
  background: #eef4f8;
  grid-column: 1 / -1;
  min-height: 145px;
}

.tracking label {
  font-size: 13px;
  font-weight: 650;
  margin-top: 6px;
}

.inline {
  display: flex;
  width: 100%;
  gap: 6px;
}

.inline input {
  flex: 1;
  min-width: 0;
  width: 100%;
  padding: 11px;
  border: 1px solid #b9d0df;
  border-radius: 10px;
  background: white;
  font-size: 16px;
  color: #102d48;
}

.track-button {
  min-width: 44px;
  min-height: 44px;
  border: none;
  background: #103e60;
  color: white;
  font-size: 19px;
  border-radius: 10px;
}

.track-button:hover {
  background: #126784;
}


/* SECTION HEADINGS */

.section-title {
  position: relative;

  background: linear-gradient(
    125deg,
    #092b50,
    #115c83,
    #243b73
  );

  color: white;
  border-radius: 20px;
  padding: 24px;
  font-size: clamp(21px, 3.5vw, 30px);
  font-weight: 750;
  margin-bottom: 18px;
  overflow: hidden;
}

.section-title::after {
  content: "";
  position: absolute;
  inset: 0 -10% 0 65%;
  transform: skew(-27deg);

  background: repeating-linear-gradient(
    90deg,
    transparent 0 10px,
    #ffffff16 10px 13px
  );

  pointer-events: none;
}


/* COLOURFUL CARDS */

.card {
  border-radius: 20px;
  padding: clamp(17px, 3vw, 28px);
  border: 1px solid #cadbe7;
  margin-bottom: 16px;
  box-shadow: 0 5px 16px #1b476908;
  overflow-wrap: anywhere;
}

.card h2 {
  margin: 0 0 18px;
  font-size: clamp(20px, 3.1vw, 26px);
  color: #102d48;
  letter-spacing: -.025em;
}

.blue {
  background: #e7f3fa;
}

.purple {
  background: #ecedfa;
}

.green {
  background: #e2f2f1;
}

.yellow {
  background: #fff3d8;
}

.white {
  background: #ffffff;
}

.red {
  background: #ffe7eb;
}

.form-card {
  background: linear-gradient(
    160deg,
    #f1f7fc,
    #ffffff 260px
  );

  border: 1px solid #d4e2ed;
  border-top: 4px solid #227d9b;
}


/* FORM ELEMENTS */

.field {
  margin-bottom: 17px;
  min-width: 0;
}

.field label {
  display: block;
  font-size: 14px;
  font-weight: 650;
  margin-bottom: 7px;
  color: #173e69;
}

.field input,
.field select,
.field textarea {
  width: 100%;
  min-width: 0;
  padding: 13px;
  border-radius: 12px;
  border: 1px solid #c4d8e2;
  background: #ffffff;
  color: #102d48;
  font-size: 16px;
}

.field textarea {
  resize: vertical;
}

input:focus,
select:focus,
textarea:focus {
  outline: 2px solid #227d9b;
  outline-offset: 2px;
}

.form-grid {
  display: grid;
  grid-template-columns:
    repeat(2, minmax(0, 1fr));
  gap: 14px;
}


/* BUTTONS */

.primary {
  width: 100%;
  min-height: 48px;
  border: none;
  border-radius: 12px;

  background: linear-gradient(
    115deg,
    #103960,
    #126784
  );

  color: white;
  font-weight: 700;
  font-size: 15px;
  padding: 13px;
  margin-top: 10px;
}

.primary:hover {
  filter: brightness(1.12);
}

.secondary {
  width: 100%;
  border: 1px solid #cadbe7;
  border-radius: 13px;
  background: white;
  color: #103960;
  min-height: 48px;
  padding: 13px;
  font-size: 15px;
  font-weight: 650;
  margin-top: 10px;
  text-align: left;
}

.secondary:hover {
  background: #f1f7fc;
}

.danger {
  background: #ffe0e6;
  color: #96233d;
  border: 1px solid #f4bec8;
}

.danger:hover {
  background: #ffd0da;
}

.selected {
  background: #103e60;
  color: white;
}

.selected:hover {
  background: #145987;
}


/* APPROVAL PROGRESS */

.progress-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  padding: 13px 0;
  gap: 8px;
  border-bottom: 1px solid #142a5b16;
}

.progress-row:last-child {
  border-bottom: none;
}

.progress-name {
  font-size: 15px;
  font-weight: 600;
}

.badge {
  padding: 6px 13px;
  border-radius: 24px;
  font-size: 13px;
  font-weight: 700;
}

.approved {
  background: #cbf3e4;
  color: #07583e;
}

.pending {
  background: #fff1cb;
  color: #774400;
}

.rejected {
  background: #ffe0e6;
  color: #96233d;
}

.stopped {
  background: #ffffff;
  color: #617384;
}


/* GATE PASS DETAILS */

.details {
  display: grid;
  grid-template-columns:
    repeat(2, minmax(0, 1fr));
  gap: 18px;
}

.detail-label {
  font-size: 13px;
  color: #426079;
  margin-bottom: 5px;
}

.detail-value {
  font-size: 16px;
  font-weight: 650;
  overflow-wrap: anywhere;
}

.error {
  color: #96233d;
  background: #ffe7eb;
  border-radius: 10px;
  font-size: 14px;
  font-weight: 600;
  padding: 12px;
  margin-top: 10px;
  margin-bottom: 16px;
  width: 100%;
}

.note {
  color: #526d82;
  font-size: 13px;
  margin-top: 15px;
}

.recent {
  margin-top: 22px;
}

.recent h3 {
  margin-bottom: 5px;
}

.empty-state {
  text-align: center;
  padding: 20px 10px;
  color: #426079;
  font-size: 15px;
}


/* ROLE SELECTION BUTTONS */

.role-button {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  text-align: left;
  width: 100%;
  min-height: 68px;
  padding: 18px;
  border: 1px solid #cadbe7;
  border-radius: 17px;
  font-size: 17px;
  font-weight: 650;
  color: #102d48;
  margin-bottom: 12px;
  overflow-wrap: anywhere;
}

.role-button:hover {
  filter: brightness(.97);
  transform: translateY(-2px);
  box-shadow: 0 6px 18px #173e6910;
}


/* PAGE ANIMATIONS */

.page {
  animation: arrive .28s ease-out;
}

@keyframes arrive {

  from {
    opacity: 0;
    transform: translateY(7px);
  }

  to {
    opacity: 1;
    transform: translateY(0);
  }

}


/* MOBILE RESPONSIVE DESIGN */

@media (max-width: 560px) {

  .app {
    padding: 15px 12px 100px;
  }

  .grid {
    gap: 9px;
  }

  .tile {
    min-height: 165px;
    padding: 13px;
  }

  .tile small {
    font-size: 12px;
  }

  .tile strong {
    font-size: 17px;
  }

  .icon {
    font-size: 23px;
  }

  .tracking label {
    font-size: 12px;
  }

  .inline input {
    padding: 8px;
    font-size: 16px;
  }

  .track-button {
    min-width: 37px;
    min-height: 40px;
  }

  .details {
    grid-template-columns: 1fr;
    gap: 15px;
  }

  .admin {
    min-height: 125px;
  }

  .header {
    flex-wrap: wrap;
    gap: 12px;
    margin-bottom: 20px;
  }

  .header-buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .quiet,
  .back-button {
    padding: 9px 11px;
    font-size: 13px;
  }

  .logo {
    width: 105px;
  }

  .section-title {
    padding: 20px;
  }

  .progress-name {
    font-size: 14px;
  }

  .badge {
    font-size: 12px;
  }

  .identity {
    font-size: 13px;
  }

}

@media (max-width: 350px) {

  .grid,
  .form-grid {
    grid-template-columns: 1fr;
  }

  .header-buttons {
    justify-content: flex-start;
  }

}

@media (prefers-reduced-motion: reduce) {

  * {
    animation: none !important;
    transition: none !important;
  }

}

`;


// =====================================================
// COMMON FUNCTIONS
// =====================================================

function tomorrow() {

  const d = new Date();

  d.setDate(d.getDate() + 1);

  return [

    d.getFullYear(),

    String(
      d.getMonth() + 1
    ).padStart(2, "0"),

    String(
      d.getDate()
    ).padStart(2, "0"),

  ].join("-");

}


function defaultForm() {

  return {

    department: "", plant: "",

    destination: "",

    purpose: "",

    date: tomorrow(),

    start: "09:00",

    end: "11:00",

  };

}


function getStatus(row) {

  if (row.step === null) {
    return row.status || "Status unavailable";
  }


  if (row.step === -1) {
    return "Rejected";
  }

  if (row.step === 8) {
    return "Completed";
  }

  return stages[row.step] || "Pending";

}


// =====================================================
// REUSABLE CARD
// =====================================================

function Card({
  title,
  color = "blue",
  children,
}) {

  return (

    <div className={"card " + color}>

      {title && (

        <h2>{title}</h2>

      )}

      {children}

    </div>

  );

}


// =====================================================
// REUSABLE DETAIL
// =====================================================

function Detail({ title, value }) {

  return (

    <div>

      <div className="detail-label">

        {title}

      </div>

      <div className="detail-value">

        {value ?? "—"}

      </div>

    </div>

  );

}


// =====================================================
// REUSABLE INPUT FIELD
// =====================================================

function Field({
  label,
  value,
  onChange,
  type = "text",
}) {

  return (

    <div className="field">

      <label>

        {label}

      </label>

      <input

        type={type}

        aria-label={label}

        value={value ?? ""}

        onChange={(e) =>
          onChange(e.target.value)
        }

      />

    </div>

  );

}


// =====================================================
// MAIN APPLICATION
// =====================================================

export default function App({

  user,

  role,

  onLogout,

  initialLanguage = "en",

}) {

  // SCROLL POSITION

  const scrollRef = useRef(null);


  // NAVIGATION HISTORY

  const navigationHistory = useRef([]);


  // APPLICATION STATES

  const [screen, setScreen] =
    useState("Home");

  const [language, setLanguage] =
    useState(initialLanguage);

  const [rows, setRows] =
    useState([]);

  const [currentId, setCurrentId] =
    useState("");

  const [requestNumber, setRequestNumber] =
    useState("");

  const [form, setForm] =
    useState(defaultForm);

  const [input, setInput] =
    useState({});

  const [error, setError] =
    useState("");

  const [signingOut, setSigningOut] =
    useState(false);


  const current = rows.find(

    (item) => item.id === currentId

  );


  const t = (english, sinhala) =>

    language === "si"
      ? sinhala
      : english;


  // ===================================================
  // USER ROLE PERMISSIONS
  // ===================================================

  const showRequest =
    canAccess(role, "request");

  const showStatus =
    canAccess(role, "status");

  const showManager =
    canAccess(role, "manager");

  const showAllocator =
    canAccess(role, "allocator");

  const showHR =
    canAccess(role, "hr");

  const showSecurity =
    canAccess(role, "security");

  const showDriver =
    canAccess(role, "driver");

  const showAdmin =
    canAccess(role, "admin");

  const showApprovals =
    showManager ||
    showAllocator ||
    showHR;

  const showOperations =
    showSecurity ||
    showDriver;


  const permittedRoles = {

    "Department Manager":
      showManager,

    "Vehicle Allocator":
      showAllocator,

    "HR Manager":
      showHR,

    Security:
      showSecurity,

    Driver:
      showDriver,

    Requisitioner:
      showRequest,

  };


  // ===================================================
  // LANGUAGE TRANSLATIONS
  // ===================================================

  function translateRole(value) {

    const translations = {

      Requisitioner:
        "වාහන ඉල්ලුම්කරු",

      "Department Manager":
        "දෙපාර්තමේන්තු කළමනාකරු",

      "Vehicle Allocator":
        "වාහන වෙන් කරන්නා",

      "HR Manager":
        "මානව සම්පත් කළමනාකරු",

      Security:
        "ආරක්ෂක අංශය",

      Driver:
        "රියදුරු",

      Administrator:
        "පරිපාලක",

      "Approvals & Allocation":
        "අනුමැති සහ වාහන වෙන් කිරීම",

      "Gate Operations":
        "ගේට්ටු මෙහෙයුම්",

      "User & Role Management":
        "පරිශීලක සහ භූමිකා කළමනාකරණය",

      Completed:
        "සම්පූර්ණයි",

      Rejected:
        "ප්‍රතික්ෂේපයි",

      Pending:
        "අපේක්ෂිතයි",

      Approve:
        "අනුමත කරන්න",

      "Allocate vehicle":
        "වාහනය වෙන් කරන්න",

      "Release vehicle":
        "වාහනය නිදහස් කරන්න",

      "Submit start reading":
        "ආරම්භක දුර ඉදිරිපත් කරන්න",

      "Verify start reading":
        "ආරම්භක දුර තහවුරු කරන්න",

      "Submit end reading":
        "අවසන් දුර ඉදිරිපත් කරන්න",

      "Verify and close trip":
        "තහවුරු කර ගමන අවසන් කරන්න",

    };

    return language === "si"

      ? translations[value] || value

      : value;

  }


  // ===================================================
  // CHECK PAGE ACCESS
  // ===================================================

  function pageAllowed(page, row) {

    const selectedRow = row || current;

    const allowedPages = {

      Home: true,

      Request:
        showRequest,

      Pass:
        showStatus ||
        showSecurity ||
        showDriver,

      Calendar:
        showAllocator,

      "Approvals & Allocation":
        showApprovals,

      "Gate Operations":
        showOperations,

      "User & Role Management":
        showAdmin,

      "Department Manager":
        showManager,

      "Vehicle Allocator":
        showAllocator,

      "HR Manager":
        showHR,

      Security:
        showSecurity,

      Driver:
        showDriver,

      Action:

        permittedRoles[
          stages[selectedRow?.step]
        ] === true,

    };

    return allowedPages[page] === true;

  }


  // ===================================================
  // SCROLL TO POSITION
  // ===================================================

  function scrollToPosition(position = 0) {

    requestAnimationFrame(() => {

      if (scrollRef.current) {

        scrollRef.current.scrollTo({

          top: position,

          left: 0,

          behavior: "auto",

        });

      }

    });

  }


  // ===================================================
  // OPEN A PAGE
  // ===================================================

  function go(
    page,
    row,
    replace = false
  ) {

    if (!pageAllowed(page, row)) {

      setError(

        t(
          "You do not have access to this section.",
          "මෙම කොටසට ප්‍රවේශ වීමට අවසර නොමැත."
        )

      );

      return;

    }


    // CLEAR HISTORY WHEN RETURNING HOME

    if (page === "Home") {

      navigationHistory.current = [];

    } else if (

      !replace &&

      page !== screen

    ) {

      // REMEMBER PREVIOUS PAGE

      navigationHistory.current.push({

        screen: screen,

        currentId: currentId,

        input: { ...input },

        scrollPosition:

          scrollRef.current?.scrollTop || 0,

      });

    }


    // PREVENT DUPLICATE HISTORY ENTRIES

    if (replace) {

      const previous =

        navigationHistory.current[
          navigationHistory.current.length - 1
        ];

      if (

        previous &&

        previous.screen === page &&

        previous.currentId ===
          (row?.id || currentId)

      ) {

        navigationHistory.current.pop();

      }

    }


    if (row) {

      setCurrentId(row.id);

    }


    setScreen(page);

    setInput({});

    setError("");

    scrollToPosition(0);

  }


  // ===================================================
  // BACK BUTTON
  // ===================================================

  function goBack() {

    while (
      navigationHistory.current.length > 0
    ) {

      const previous =
        navigationHistory.current.pop();

      const previousRow = rows.find(

        (item) =>
          item.id === previous.currentId

      );

      if (

        !pageAllowed(
          previous.screen,
          previousRow
        )

      ) {

        continue;

      }

      if (

        ["Action", "Pass"].includes(
          previous.screen
        ) &&

        !previousRow

      ) {

        continue;

      }

      setScreen(previous.screen);

      setCurrentId(previous.currentId);

      setInput(previous.input || {});

      setError("");

      scrollToPosition(
        previous.scrollPosition || 0
      );

      return;

    }

    go("Home");

  }


  // ===================================================
  // SIGN OUT
  // ===================================================

  async function handleLogout() {

    if (signingOut) {
      return;
    }

    setSigningOut(true);

    try {

      if (
        typeof onLogout === "function"
      ) {

        navigationHistory.current = [];

        await onLogout();

      } else {

        setError(

          "Sign-out function is unavailable."

        );

      }

    } catch (err) {

      setError(

        err.message ||

        "Unable to sign out."

      );

    } finally {

      setSigningOut(false);

    }

  }


  // ===================================================
  // UPDATE REQUEST FORM
  // ===================================================


  const [options, setOptions] = useState(null);
  const [retry, setRetry] = useState(0);

  React.useEffect(() => {

    if (screen !== "Request" || !showRequest) return;

    let active = true;

    setOptions(null);

    getRequestOptions()
      .then(data => {

        if (!active) return;

        setForm(old => ({
          ...old,

          department:
            data.departments.includes(old.department)
              ? old.department
              : "",

          plant:
            data.plants.includes(old.plant)
              ? old.plant
              : ""
        }));

        setOptions(data);

      })
      .catch(() => {

        if (active) {
          setOptions({ failed: true });
        }

      });

    return () => {
      active = false;
    };

  }, [screen, showRequest, retry]);

  const validOptions =
    options?.departments?.includes(form.department)
    && options?.plants?.includes(form.plant);

  function updateForm(key, value) {

    setForm((previous) => ({

      ...previous,

      [key]: value,

    }));

    setError("");

  }


  // ===================================================
  // UPDATE ACTION FORM
  // ===================================================

  function updateInput(key, value) {

    setInput((previous) => ({

      ...previous,

      [key]: value,

    }));

    setError("");

  }


  // ===================================================
  // SUBMIT VEHICLE REQUEST
  // ===================================================


  const [submitting, setSubmitting] = useState(false);

  const submissionRef = useRef(null);

  const submissionLock = useRef(false);

  async function submitRequest() {

    if (submissionLock.current) return;

    if (!showRequest) {
      setError("Access denied.");
      return;
    }

    if (!validOptions) {

      setError(
        t(
          "Please select a department and plant.",
          "කරුණාකර දෙපාර්තමේන්තුව සහ කර්මාන්තශාලාව තෝරන්න."
        )
      );

      return;
    }

    submissionLock.current = true;
    setSubmitting(true);
    setError("");

    try {

      const item = create(
        form,
        rows.length + 1
      );

      const fingerprint = JSON.stringify(form);

      if (
        !submissionRef.current ||
        submissionRef.current.fingerprint !== fingerprint
      ) {

        submissionRef.current = {
          id: crypto.randomUUID(),
          fingerprint
        };

      }

      const saved = await saveVehicleRequest(
        form,
        submissionRef.current.id
      );

      const newRequest = {

        ...item,

        id: saved.request_id,

        plant: form.plant,

        requisitionerEmail:
          user?.email || "",

        step: 0,

        savedToSupabase: true,

        status: "Pending Department Manager",

      };

      setRows(previous => [

        newRequest,

        ...previous.filter(
          row => row.id !== newRequest.id
        )

      ]);

      setRequestNumber(
        newRequest.id
      );

      submissionRef.current = null;

      setForm(defaultForm());

      go(
        "Pass",
        newRequest,
        true
      );

    } catch (err) {

      setError(
        err.message ||
        t(
          "Unable to save your request.",
          "ඉල්ලීම සුරැකීමට නොහැකි විය."
        )
      );

    } finally {

      submissionLock.current = false;
      setSubmitting(false);

    }

  }

  // CHECK GATE PASS STATUS


  // LIVE SUPABASE REQUEST STATUS

  const [loadingRequests, setLoadingRequests] =
    useState(false);

  const [checkingStatus, setCheckingStatus] =
    useState(false);

  const [requestLoadError, setRequestLoadError] =
    useState("");

  const listVersion = useRef(0);

  const lookupVersion = useRef(0);

  async function loadMyRequests() {

    if (!showStatus || !user?.email) return;

    const version = ++listVersion.current;

    setLoadingRequests(true);

    setRequestLoadError("");

    try {

      const records = await getMyRequests();

      if (version !== listVersion.current) return;

      setRows(records);

    } catch (err) {

      if (version !== listVersion.current) return;

      setRequestLoadError(

        t(
          "Unable to refresh your requests. Please try again.",
          "ඉල්ලීම් ලබා ගැනීමට නොහැකි විය. නැවත උත්සාහ කරන්න."
        )

      );

    } finally {

      if (version === listVersion.current) {
        setLoadingRequests(false);
      }

    }

  }

  React.useEffect(() => {

    if (
      screen === "Home" &&
      showStatus &&
      user?.email
    ) {

      loadMyRequests();

    }

    return () => {
      listVersion.current += 1;
      lookupVersion.current += 1;
    };

  }, [screen, user?.id, showStatus]);

  React.useEffect(() => {

    setCheckingStatus(false);

    if (screen !== "Home") {
      setLoadingRequests(false);
    }

  }, [screen]);

  async function openLiveRequest(
    requestId,
    refreshOnly = false
  ) {

    if (!showStatus || !user?.email) return;

    if (!requestId?.trim()) {

      setError(
        t(
          "Please enter your request number.",
          "කරුණාකර ඉල්ලීම් අංකය ඇතුළත් කරන්න."
        )
      );

      return;
    }

    const version = ++lookupVersion.current;

    setCheckingStatus(true);

    setError("");

    try {

      const record = await getRequestById(
        requestId
      );

      if (version !== lookupVersion.current) return;

      listVersion.current += 1;
      setLoadingRequests(false);

      setRows(previous => [

        record,

        ...previous.filter(
          row => row.id !== record.id
        )

      ]);

      setRequestNumber(record.id);

      if (!refreshOnly) {

        go(
          "Pass",
          record
        );

      }

    } catch (err) {

      if (version !== lookupVersion.current) return;

      setError(
        t(
          err.message,
          "ඉල්ලීම සොයාගත නොහැක හෝ දත්ත ලබා ගැනීමට නොහැකි විය."
        )
      );

    } finally {

      if (version === lookupVersion.current) {

        setCheckingStatus(false);

      }

    }

  }

  async function checkStatus(event) {

    event.preventDefault();

    await openLiveRequest(
      requestNumber
    );

  }

  function performAction(reject = false) {

    if (current?.savedToSupabase) {

      setError(
        t(
          "Live approval processing is not connected yet.",
          "අනුමැතිය ලබාදීම තවම සම්බන්ධ කර නොමැත."
        )
      );

      return;
    }


    if (!current) {
      return;
    }

    const requiredRole =
      stages[current.step];

    if (

      permittedRoles[requiredRole] !== true

    ) {

      setError(

        t(
          "You are not authorized to perform this action.",
          "මෙම ක්‍රියාව සඳහා ඔබට අවසර නොමැත."
        )

      );

      return;

    }

    try {

      const updated = advance(

        rows,

        current,

        input,

        reject

      );

      setRows((previous) =>

        previous.map((row) =>

          row.id === current.id

            ? updated

            : row

        )

      );


      // DO NOT REOPEN COMPLETED ACTION FORMS

      go(
        "Pass",
        updated,
        true
      );

    } catch (err) {

      setError(err.message);

    }

  }


  // ===================================================
  // MAIN DASHBOARD
  // ===================================================

  function renderDashboard() {

    const approvalRoles = [

      showManager
        ? "Department Manager"
        : null,

      showAllocator
        ? "Vehicle Allocator"
        : null,

      showHR
        ? "HR Manager"
        : null,

    ].filter(Boolean);


    const operationRoles = [

      showSecurity
        ? "Security"
        : null,

      showDriver
        ? "Driver"
        : null,

    ].filter(Boolean);


    const myRequests = rows.filter(

      (row) =>

        String(row.requisitionerEmail || "").trim().toLowerCase()
        === String(user?.email || "").trim().toLowerCase()

    );


    return (

      <div className="page">

        <div className="tag">

          {t(
            "EMPLOYEE WORKSPACE",
            "සේවක වැඩ අවකාශය"
          )}

        </div>


        <h1>

          {t(
            "Gate pass dashboard",
            "ගේට් පාස් පාලක පුවරුව"
          )}

        </h1>


        <div className="identity">

          {user?.email || user?.username}

          {" · "}

          {translateRole(role)}

        </div>


        <div className="grid">


          {/* REQUISITIONER */}

          {showRequest && (

            <button

              className="tile feature"

              onClick={() => {

                setForm(defaultForm());

                go("Request");

              }}

            >

              <span className="icon">
                ↗
              </span>

              <strong>

                {t(
                  "Requisitioner",
                  "වාහන ඉල්ලුම්කරු"
                )}

              </strong>

              <small>

                {t(
                  "Request a vehicle",
                  "වාහනයක් ඉල්ලන්න"
                )}

              </small>

              <span className="arrow">
                →
              </span>

            </button>

          )}


          {/* CHECK GATE PASS STATUS */}

          {showStatus && (

            <form

              className="tile tracking"

              onSubmit={checkStatus}

            >

              <span className="icon">
                ◎
              </span>

              <strong>

                {t(
                  "Check Gate Pass Status",
                  "ගේට් පාස් තත්ත්වය"
                )}

              </strong>

              <label htmlFor="request-number">

                {t(
                  "Request number",
                  "ඉල්ලීම් අංකය"
                )}

              </label>

              <div className="inline">

                <input

                  id="request-number"

                  placeholder="VGP-..."

                  value={requestNumber}

                  required

                  onChange={(e) => {

                    setRequestNumber(
                      e.target.value
                    );

                    setError("");

                  }}

                />

                <button

                  className="track-button"

                  disabled={checkingStatus} type="submit"

                  aria-label="Check status"

                >
                  →
                </button>

              </div>

            </form>

          )}


          {/* APPROVALS AND ALLOCATION */}

          {showApprovals && (

            <button

              className={

                "tile approvals" +

                (!showOperations
                  ? " wide"
                  : "")

              }

              onClick={() => {

                if (
                  approvalRoles.length === 1
                ) {

                  go(approvalRoles[0]);

                } else {

                  go("Approvals & Allocation");

                }

              }}

            >

              <span className="icon">
                ✓
              </span>

              <strong>

                {t(
                  "Approvals & Allocation",
                  "අනුමැති සහ වාහන වෙන් කිරීම"
                )}

              </strong>

              <small>

                {approvalRoles
                  .map(translateRole)
                  .join(" · ")}

              </small>

              <span className="arrow">
                →
              </span>

            </button>

          )}


          {/* GATE OPERATIONS */}

          {showOperations && (

            <button

              className={

                "tile operations" +

                (!showApprovals
                  ? " wide"
                  : "")

              }

              onClick={() => {

                if (
                  operationRoles.length === 1
                ) {

                  go(operationRoles[0]);

                } else {

                  go("Gate Operations");

                }

              }}

            >

              <span className="icon">
                ⇄
              </span>

              <strong>

                {t(
                  "Gate Operations",
                  "ගේට්ටු මෙහෙයුම්"
                )}

              </strong>

              <small>

                {operationRoles
                  .map(translateRole)
                  .join(" · ")}

              </small>

              <span className="arrow">
                →
              </span>

            </button>

          )}


          {/* USER AND ROLE MANAGEMENT */}

          {showAdmin && (

            <button

              className="tile admin"

              onClick={() =>

                go("User & Role Management")

              }

            >

              <span className="icon">
                ⚙
              </span>

              <strong>

                {t(
                  "User & Role Management",
                  "පරිශීලක සහ භූමිකා කළමනාකරණය"
                )}

              </strong>

              <small>

                {t(
                  "Administrator",
                  "පරිපාලක"
                )}

              </small>

              <span className="arrow">
                →
              </span>

            </button>

          )}

        </div>


        
        {/* LIVE MY REQUESTS */}

        {showStatus && (

          <div className="recent">

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
                flexWrap: "wrap",
                marginBottom: 12
              }}
            >

              <h3 style={{ margin: 0 }}>

                {t(
                  "My Requests",
                  "මගේ ඉල්ලීම්"
                )}

              </h3>

              <button
                type="button"
                className="secondary"
                disabled={
                  loadingRequests || checkingStatus
                }
                onClick={loadMyRequests}
              >

                {loadingRequests

                  ? t(
                      "Loading…",
                      "පූරණය වෙමින්…"
                    )

                  : t(
                      "↻ Refresh",
                      "↻ නැවත ලබාගන්න"
                    )

                }

              </button>

            </div>

            {requestLoadError && (

              <div className="error">

                {requestLoadError}

              </div>

            )}

            {!loadingRequests &&
              !requestLoadError &&
              myRequests.length === 0 && (

              <div className="note">

                {t(
                  "You have not submitted any vehicle requests yet.",
                  "ඔබ තවම වාහන ඉල්ලීම් ඉදිරිපත් කර නැත."
                )}

              </div>

            )}

            {myRequests.map(row => (

              <button

                key={row.id}

                className="secondary"

                disabled={checkingStatus}

                onClick={() =>
                  openLiveRequest(row.id)
                }

                style={{
                  width: "100%",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  textAlign: "left",
                  gap: 10,
                  padding: 16,
                  marginBottom: 10
                }}

              >

                <span>

                  <strong>
                    {row.id}
                  </strong>

                  <br />

                  <small>

                    {row.destination}

                    {" · "}

                    {row.date}

                  </small>

                </span>

                <span

                  style={{

                    fontWeight: 700,

                    color:
                      row.step === -1
                        ? "#b42318"
                        : row.step === 8
                        ? "#08794d"
                        : "#18547c"

                  }}

                >

                  {row.step === null
                    ? row.status
                    : translateRole(getStatus(row))}

                  {" →"}

                </span>

              </button>

            ))}

          </div>

        )}


      </div>

    );

  }


  // ===================================================
  // REQUISITIONER PAGE
  // ===================================================

  function renderRequestForm() {

    return (

      <div className="page">

        <div className="section-title">

          {t(
            "Submit a New Vehicle Request",
            "නව වාහන ඉල්ලීමක් ඉදිරිපත් කරන්න"
          )}

        </div>


        <Card color="form-card">

          <div className="field">

            <label>

              {t(
                "Employee Email",
                "සේවක විද්‍යුත් තැපෑල"
              )}

            </label>

            <input

              value={user?.email || ""}

              readOnly

              style={{
                background: "#eef4f8",
              }}

            />

          </div>


          
          {!options ? (

            <p role="status">
              {t(
                "Loading departments and plants…",
                "දෙපාර්තමේන්තු සහ කර්මාන්තශාලා පූරණය වෙමින් පවතී…"
              )}
            </p>

          ) : options.failed ||
              !options.departments.length ||
              !options.plants.length ? (

            <div role="alert">

              <p>
                {options.failed
                  ? t(
                      "Could not load departments and plants.",
                      "දත්ත ලබා ගැනීමට නොහැකි විය."
                    )
                  : t(
                      "No active departments or plants available. Contact the administrator.",
                      "සක්‍රිය දෙපාර්තමේන්තු හෝ කර්මාන්තශාලා නොමැත. පරිපාලක අමතන්න."
                    )
                }
              </p>

              <button
                type="button"
                onClick={() => setRetry(n => n + 1)}
              >
                {t("Retry", "නැවත උත්සාහ කරන්න")}
              </button>

            </div>

          ) : (

            <>

              {[
                [
                  "department",
                  t("Department", "දෙපාර්තමේන්තුව"),
                  options.departments
                ],
                [
                  "plant",
                  t("Plant", "කර්මාන්තශාලාව"),
                  options.plants
                ]
              ].map(([key, label, items]) => (

                <div className="field" key={key}>

                  <label htmlFor={key}>
                    {label}
                  </label>

                  <select
                    id={key}
                    required
                    value={form[key] || ""}
                    onChange={e =>
                      updateForm(key, e.target.value)
                    }
                  >

                    <option value="">
                      {t("Select…", "තෝරන්න…")}
                    </option>

                    {items.map(name => (

                      <option
                        key={name}
                        value={name}
                      >
                        {name}
                      </option>

                    ))}

                  </select>

                </div>

              ))}

            </>

          )}

          <Field

            label={t(
              "Destination",
              "ගමනාන්තය"
            )}

            value={form.destination}

            onChange={(v) =>
              updateForm("destination", v)
            }

          />


          <div className="field">

            <label>

              {t(
                "Purpose",
                "අරමුණ"
              )}

            </label>

            <textarea

              rows={3}

              value={form.purpose}

              onChange={(e) =>

                updateForm(
                  "purpose",
                  e.target.value
                )

              }

            />

          </div>


          <Field

            type="date"

            label={t(
              "Travel Date",
              "ගමන් දිනය"
            )}

            value={form.date}

            onChange={(v) =>
              updateForm("date", v)
            }

          />


          <div className="form-grid">

            <Field

              type="time"

              label={t(
                "Departure Time",
                "පිටත්වීමේ වේලාව"
              )}

              value={form.start}

              onChange={(v) =>
                updateForm("start", v)
              }

            />


            <Field

              type="time"

              label={t(
                "Return Time",
                "ආපසු පැමිණීමේ වේලාව"
              )}

              value={form.end}

              onChange={(v) =>
                updateForm("end", v)
              }

            />

          </div>


          <button

            className="primary"

            disabled={!validOptions || submitting}
            style={{
              opacity: validOptions && !submitting ? 1 : 0.55
            }}
            onClick={submitRequest}

          >

            {t(
              submitting ? "Submitting…" : "Submit Request",
              submitting ? "ඉදිරිපත් කරමින්…" : "ඉල්ලීම ඉදිරිපත් කරන්න"
            )}

          </button>

        </Card>

      </div>

    );

  }


  // ===================================================
  // CHECK GATE PASS STATUS PAGE
  // ===================================================

  function renderPass() {

    if (!current) {
      return null;
    }

    const progress = [

      t(
        "Department Manager",
        "දෙපාර්තමේන්තු කළමනාකරු"
      ),

      t(
        "Vehicle Allocation",
        "වාහන වෙන් කිරීම"
      ),

      t(
        "HR Manager",
        "මානව සම්පත් කළමනාකරු"
      ),

      t(
        "Security",
        "ආරක්ෂක අංශය"
      ),

    ];


    return (

      <div className="page">


        {/* APPROVAL PROGRESS */}

        <Card

          title={t(
            "Approval Progress",
            "අනුමැතියේ ප්‍රගතිය"
          )}

          color="purple"

        >

          
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 10,
              marginBottom: 18
            }}
          >

            <strong>
              {current.id}
            </strong>

            {showStatus && current.savedToSupabase && (

              <button

                type="button"

                className="secondary"

                disabled={checkingStatus}

                onClick={() =>
                  openLiveRequest(
                    current.id,
                    true
                  )
                }

              >

                {checkingStatus
                  ? t(
                      "Checking…",
                      "පරීක්ෂා කරමින්…"
                    )
                  : t(
                      "↻ Refresh Status",
                      "↻ තත්ත්වය පරීක්ෂා කරන්න"
                    )
                }

              </button>

            )}

          </div>

          {current.step === null && (

            <div className="note">

              {current.status ||
                t(
                  "Status unavailable",
                  "තත්ත්වය ලබාගත නොහැක"
                )
              }

            </div>

          )}

          {current.step !== null && progress.map((name, index) => {

            let status = t(
              "Pending",
              "අපේක්ෂිතයි"
            );

            let badge = "pending";


            if (current.step === -1) {

              if (
                index < current.rejectedAt
              ) {

                status =
                  index === 1

                    ? t(
                        "Allocated",
                        "වෙන් කර ඇත"
                      )

                    : t(
                        "Approved",
                        "අනුමතයි"
                      );

                badge = "approved";

              } else if (

                index === current.rejectedAt

              ) {

                status = t(
                  "Rejected",
                  "ප්‍රතික්ෂේපයි"
                );

                badge = "rejected";

              } else {

                status = t(
                  "Stopped",
                  "නවතා ඇත"
                );

                badge = "stopped";

              }

            } else if (

              index < current.step

            ) {

              if (index === 1) {

                status = t(
                  "Allocated",
                  "වෙන් කර ඇත"
                );

              } else if (index === 3) {

                status = t(
                  "Released",
                  "නිදහස් කර ඇත"
                );

              } else {

                status = t(
                  "Approved",
                  "අනුමතයි"
                );

              }

              badge = "approved";

            }


            return (

              <div

                className="progress-row"

                key={name}

              >

                <span className="progress-name">

                  {name}

                </span>

                <span

                  className={
                    "badge " + badge
                  }

                >

                  {status}

                </span>

              </div>

            );

          })}


          {current.reason && (

            <div className="error">

              {t(
                "Reason",
                "හේතුව"
              )}

              {": "}

              {current.reason}

            </div>

          )}


          {current.step === 8 && (

            <p>

              <strong>

                {t(
                  "Trip completed",
                  "ගමන සම්පූර්ණයි"
                )}

                {" · "}

                {current.distance ??
                  (
                    current.to != null &&
                    current.from != null
                      ? current.to - current.from
                      : "—"
                  )}

                {" km"}

              </strong>

            </p>

          )}


          {!current.savedToSupabase && stages[current.step] &&

            permittedRoles[
              stages[current.step]
            ] === true && (

              <button

                className="primary"

                onClick={() =>
                  go("Action", current)
                }

              >

                {t(
                  "Continue as",
                  "ඉදිරියට යන්න"
                )}

                {" "}

                {translateRole(
                  getStatus(current)
                )}

                {" →"}

              </button>

            )}

        </Card>


        {/* VEHICLE AVAILABILITY */}

        <Card

          title={t(
            "Vehicle Availability",
            "වාහන ලබාගත හැකි බව"
          )}

          color="green"

        >

          <strong>

            {current.step === -1

              ? t(
                  "Request rejected",
                  "ඉල්ලීම ප්‍රතික්ෂේප කර ඇත"
                )

              : !current.car

              ? t(
                  "Vehicle not allocated yet",
                  "තවම වාහනයක් වෙන් කර නැත"
                )

              : current.car}

          </strong>


          {current.car &&
            current.step !== null && current.step >= 0 && (

            <p>

              {current.step < 4

                ? t(
                    "Awaiting vehicle release",
                    "වාහනය නිදහස් කිරීමට බලාපොරොත්තුවෙන්"
                  )

                : current.step === 8

                ? t(
                    "Vehicle returned",
                    "වාහනය ආපසු පැමිණ ඇත"
                  )

                : current.step >= 7

                ? t(
                    "Returned for verification",
                    "තහවුරු කිරීම සඳහා ආපසු පැමිණ ඇත"
                  )

                : t(
                    "Vehicle released",
                    "වාහනය නිදහස් කර ඇත"
                  )}

            </p>

          )}

        
          {current.driver && current.step !== -1 && (

            <div
              style={{
                marginTop: 16,
                fontWeight: 600
              }}
            >

              {t(
                "Assigned Driver",
                "වෙන් කළ රියදුරු"
              )}

              {": "}

              {current.driver}

            </div>

          )}

        </Card>


        {/* GATE PASS DETAILS */}

        <Card

          title={t(
            "Gate Pass Details",
            "ගේට් පාස් විස්තර"
          )}

          color="blue"

        >

          <div className="details">

            <Detail

              title={t(
                "Request ID",
                "ඉල්ලීම් අංකය"
              )}

              value={current.id}

            />

            <Detail

              title={t(
                "Department",
                "දෙපාර්තමේන්තුව"
              )}

              value={current.department}

            />

            <Detail

              title={t(
                "Plant",
                "කර්මාන්තශාලාව"
              )}

              value={current.plant}

            />

            <Detail

              title={t(
                "Destination",
                "ගමනාන්තය"
              )}

              value={current.destination}

            />

            <Detail

              title={t(
                "Purpose",
                "අරමුණ"
              )}

              value={current.purpose}

            />

            <Detail

              title={t(
                "Travel Date",
                "ගමන් දිනය"
              )}

              value={current.date}

            />

            <Detail

              title={t(
                "Vehicle Time",
                "වාහන වේලාව"
              )}

              value={

                current.start +

                " - " +

                current.end

              }

            />

            <Detail

              title={t(
                "Vehicle",
                "වාහනය"
              )}

              value={

                current.car ||

                t(
                  "Not allocated yet",
                  "තවම වෙන් කර නැත"
                )

              }

            />

            <Detail

              title={t(
                "Current Stage",
                "වත්මන් අදියර"
              )}

              value={

                translateRole(
                  getStatus(current)
                )

              }

            />


            {current.from != null && (

              <Detail

                title={t(
                  "Starting Mileage",
                  "ආරම්භක දුර"
                )}

                value={
                  current.from + " km"
                }

              />

            )}


            {current.to != null && (

              <Detail

                title={t(
                  "Ending Mileage",
                  "අවසන් දුර"
                )}

                value={
                  current.to + " km"
                }

              />

            )}

          </div>

        </Card>

      </div>

    );

  }


  // ===================================================
  // ROLE SELECTION MENU
  // ===================================================

  function renderRoleMenu() {

    let roles = [];


    if (

      screen === "Approvals & Allocation"

    ) {

      roles = [

        "Department Manager",

        "Vehicle Allocator",

        "HR Manager",

      ].filter(

        (name) =>
          permittedRoles[name] === true

      );

    }


    if (screen === "Gate Operations") {

      roles = [

        "Security",

        "Driver",

      ].filter(

        (name) =>
          permittedRoles[name] === true

      );

    }


    return (

      <div className="page">

        <div className="section-title">

          {translateRole(screen)}

        </div>


        {roles.map((roleName, index) => (

          <button

            key={roleName}

            className={

              "role-button " +

              ["blue", "purple", "green"][
                index % 3
              ]

            }

            onClick={() =>
              go(roleName)
            }

          >

            <span>

              {translateRole(roleName)}

            </span>

            <span>
              →
            </span>

          </button>

        ))}

      </div>

    );

  }


  // ===================================================
  // ADMINISTRATOR PAGE
  // ===================================================

  function renderAdministration() {

    if (!showAdmin) {
      return null;
    }


    return (

      <div className="page">

        <div className="section-title">

          {t(
            "User & Role Management",
            "පරිශීලක සහ භූමිකා කළමනාකරණය"
          )}

        </div>


        <Card

          color="blue"

          title={t(
            "Employee Accounts",
            "සේවක ගිණුම්"
          )}

        >

          <div className="note">

            {t(
              "Live employee management will be connected to Supabase.",
              "සේවක ගිණුම් කළමනාකරණය Supabase සමඟ සම්බන්ධ කිරීමට නියමිතය."
            )}

          </div>

        </Card>


        <Card

          color="green"

          title={t(
            "Driver Accounts",
            "රියදුරු ගිණුම්"
          )}

        >

          <div className="note">

            {t(
              "Driver registration and password management are pending integration.",
              "රියදුරු ලියාපදිංචිය සහ මුරපද කළමනාකරණය සම්බන්ධ කිරීමට නියමිතය."
            )}

          </div>

        </Card>


        <Card

          color="purple"

          title={t(
            "Available Roles",
            "පවතින භූමිකා"
          )}

        >

          {[

            "Requisitioner",

            "Department Manager",

            "Vehicle Allocator",

            "HR Manager",

            "Security",

            "Driver",

            "Administrator",

          ].map((name) => (

            <div

              key={name}

              className="progress-row"

            >

              <span className="progress-name">

                {translateRole(name)}

              </span>

            </div>

          ))}

        </Card>

      </div>

    );

  }


  // ===================================================
  // INDIVIDUAL ROLE PAGES
  // ===================================================

  function renderRolePage() {

    if (

      permittedRoles[screen] !== true

    ) {

      return (

        <Card color="red">

          {t(
            "Access denied.",
            "ප්‍රවේශය ප්‍රතික්ෂේප කර ඇත."
          )}

        </Card>

      );

    }



    // LIVE DEPARTMENT MANAGER APPROVALS

    if (screen === "Department Manager") {

      return (

        <DepartmentManager

          key={user?.id}

          language={language}

        />

      );

    }


    const pending = rows.filter(

      (row) =>
        stages[row.step] === screen

    );


    return (

      <div className="page">

        <div className="section-title">

          {translateRole(screen)}

        </div>


        {screen === "Vehicle Allocator" &&

          showAllocator && (

            <button

              className="role-button green"

              onClick={() =>
                go("Calendar")
              }

            >

              <span>

                {t(
                  "Vehicle Booking Calendar",
                  "වාහන වෙන්කිරීම් දින දර්ශනය"
                )}

              </span>

              <span>
                →
              </span>

            </button>

          )}


        {pending.length === 0 && (

          <Card color="blue">

            <div className="empty-state">

              {t(
                "No pending requests.",
                "පොරොත්තුවෙන් ඇති ඉල්ලීම් නොමැත."
              )}

            </div>

          </Card>

        )}


        {pending.map((row) => (

          <button

            key={row.id}

            className="role-button purple"

            onClick={() =>
              go("Action", row)
            }

          >

            <span>

              {row.id}

              {" · "}

              {row.destination}

              {" · "}

              {row.date}

            </span>

            <span>
              →
            </span>

          </button>

        ))}

      </div>

    );

  }


  // ===================================================
  // APPROVE, REJECT, ALLOCATE AND VERIFY
  // ===================================================

  function renderAction() {

    if (!current) {
      return null;
    }


    if (

      permittedRoles[
        stages[current.step]
      ] !== true

    ) {

      return (

        <Card color="red">

          {t(
            "Access denied.",
            "ප්‍රවේශය ප්‍රතික්ෂේප කර ඇත."
          )}

        </Card>

      );

    }


    return (

      <div className="page">

        <div className="section-title">

          {translateRole(
            getStatus(current)
          )}

        </div>


        <Card color="blue">

          <div className="details">

            <Detail

              title={t(
                "Request ID",
                "ඉල්ලීම් අංකය"
              )}

              value={current.id}

            />

            <Detail

              title={t(
                "Department",
                "දෙපාර්තමේන්තුව"
              )}

              value={current.department}

            />

            <Detail

              title={t(
                "Plant",
                "කර්මාන්තශාලාව"
              )}

              value={current.plant}

            />

            <Detail

              title={t(
                "Destination",
                "ගමනාන්තය"
              )}

              value={current.destination}

            />

            <Detail

              title={t(
                "Purpose",
                "අරමුණ"
              )}

              value={current.purpose}

            />

            <Detail

              title={t(
                "Travel Date",
                "ගමන් දිනය"
              )}

              value={current.date}

            />

            <Detail

              title={t(
                "Time",
                "වේලාව"
              )}

              value={

                current.start +

                " - " +

                current.end

              }

            />

          </div>

        </Card>


        {/* VEHICLE ALLOCATION */}

        {current.step === 1 && (

          <Card

            color="green"

            title={t(
              "Allocate Vehicle",
              "වාහනය වෙන් කරන්න"
            )}

          >

            {fleet.map((car) => {

              const unavailable = busy(

                rows,

                current,

                car

              );


              return (

                <button

                  key={car}

                  disabled={unavailable}

                  className={

                    "secondary " +

                    (input.car === car
                      ? "selected"
                      : "")

                  }

                  onClick={() =>

                    updateInput("car", car)

                  }

                >

                  {car}

                  {unavailable

                    ? t(
                        " · Booked",
                        " · වෙන් කර ඇත"
                      )

                    : ""}

                </button>

              );

            })}

          </Card>

        )}


        {/* ALLOCATED VEHICLE */}

        {current.car && (

          <Card

            color="green"

            title={t(
              "Allocated Vehicle",
              "වෙන් කළ වාහනය"
            )}

          >

            <strong>

              {current.car}

            </strong>

          </Card>

        )}


        {/* ODOMETER INFORMATION */}

        {(current.from != null ||

          current.to != null) && (

          <Card

            color="purple"

            title={t(
              "Odometer Details",
              "ධාවන දුර විස්තර"
            )}

          >

            <div className="details">

              {current.from != null && (

                <Detail

                  title={t(
                    "Starting Mileage",
                    "ආරම්භක දුර"
                  )}

                  value={
                    current.from + " km"
                  }

                />

              )}


              {current.to != null && (

                <Detail

                  title={t(
                    "Ending Mileage",
                    "අවසන් දුර"
                  )}

                  value={
                    current.to + " km"
                  }

                />

              )}


              {current.from != null &&

                current.to != null && (

                  <Detail

                    title={t(
                      "Distance Travelled",
                      "ගමන් කළ දුර"
                    )}

                    value={

                      (current.to -
                        current.from) +

                      " km"

                    }

                  />

                )}

            </div>

          </Card>

        )}


        {/* ACTION FORM */}

        <Card color="white">

          {[4, 6].includes(
            current.step
          ) && (

            <Field

              type="number"

              label={t(
                "Odometer reading (km)",
                "ධාවන දුර (කි.මී.)"
              )}

              value={input.km}

              onChange={(v) =>
                updateInput("km", v)
              }

            />

          )}


          {[0, 2].includes(
            current.step
          ) && (

            <div className="field">

              <label>

                {t(
                  "Remarks / rejection reason",
                  "සටහන් / ප්‍රතික්ෂේප කිරීමට හේතුව"
                )}

              </label>

              <textarea

                rows={3}

                value={
                  input.reason || ""
                }

                onChange={(e) =>

                  updateInput(
                    "reason",
                    e.target.value
                  )

                }

              />

            </div>

          )}


          <button

            className="primary"

            onClick={() =>
              performAction(false)
            }

          >

            {translateRole(
              actions[current.step]
            )}

          </button>


          {[0, 2].includes(
            current.step
          ) && (

            <button

              className="secondary danger"

              onClick={() =>
                performAction(true)
              }

            >

              {t(
                "Reject Request",
                "ඉල්ලීම ප්‍රතික්ෂේප කරන්න"
              )}

            </button>

          )}

        </Card>

      </div>

    );

  }


  // ===================================================
  // VEHICLE BOOKING CALENDAR
  // ===================================================

  function renderCalendar() {

    if (!showAllocator) {
      return null;
    }


    return (

      <div className="page">

        <div className="section-title">

          {t(
            "Vehicle Booking Calendar",
            "වාහන වෙන්කිරීම් දින දර්ශනය"
          )}

        </div>


        {fleet.map((car, index) => {

          const bookings = rows

            .filter(

              (row) =>

                row.car === car &&

                row.step >= 2 &&

                row.step < 8

            )

            .sort((a, b) =>

              (
                a.date + a.start
              ).localeCompare(

                b.date + b.start

              )

            );


          return (

            <Card

              key={car}

              title={car}

              color={

                ["green", "blue", "purple"][
                  index % 3
                ]

              }

            >

              {bookings.length === 0 ? (

                <p>

                  {t(
                    "No active bookings.",
                    "සක්‍රිය වෙන්කිරීම් නොමැත."
                  )}

                </p>

              ) : (

                bookings.map((row) => (

                  <button

                    key={row.id}

                    className="secondary"

                    onClick={() =>
                      go("Pass", row)
                    }

                  >

                    {row.date}

                    {" · "}

                    {row.start}

                    {" - "}

                    {row.end}

                    {" · "}

                    {row.id}

                  </button>

                ))

              )}

            </Card>

          );

        })}

      </div>

    );

  }


  // ===================================================
  // INVALID ACCOUNT PROTECTION
  // ===================================================

  const validRoles = [

    "Requisitioner",

    "Department Manager",

    "Vehicle Allocator",

    "HR Manager",

    "Security",

    "Driver",

    "Administrator",

  ];


  if (

    !user ||

    !role ||

    !validRoles.includes(role)

  ) {

    return (

      <>

        <style>{css}</style>

        <div className="app-scroll">

          <div className="app">

            <Card

              title={t(
                "Access unavailable",
                "ප්‍රවේශය ලබාගත නොහැක"
              )}

              color="red"

            >

              <p>

                {t(
                  "Please sign in again to access your dashboard.",
                  "පාලක පුවරුවට පිවිසීමට නැවත පුරනය වන්න."
                )}

              </p>

              <button

                className="primary"

                onClick={handleLogout}

              >

                {t(
                  "Sign out",
                  "පිටවන්න"
                )}

              </button>

            </Card>

          </div>

        </div>

      </>

    );

  }


  // ===================================================
  // FINAL APPLICATION DISPLAY
  // ===================================================

  return (

    <>

      <style>{css}</style>


      <div

        className="app-scroll"

        ref={scrollRef}

      >

        <div className="app">


          {/* APPLICATION HEADER */}

          <header className="header">

            <img

              className="logo"

              src={logoSource}

              alt="Alumex"

            />


            <div className="header-buttons">


              {/* LANGUAGE BUTTON */}

              <button

                className="quiet"

                onClick={() =>

                  setLanguage(

                    language === "en"

                      ? "si"

                      : "en"

                  )

                }

              >

                {language === "en"

                  ? "සිංහල"

                  : "English"}

              </button>


              {/* BACK BUTTON */}

              {screen !== "Home" && (

                <button

                  className="quiet back-button"

                  onClick={goBack}

                >

                  {t(
                    "← Back",
                    "← ආපසු"
                  )}

                </button>

              )}


              {/* DASHBOARD BUTTON */}

              {screen !== "Home" && (

                <button

                  className="quiet dashboard-button"

                  onClick={() =>
                    go("Home")
                  }

                >

                  {t(
                    "Dashboard",
                    "පාලක පුවරුව"
                  )}

                </button>

              )}


              {/* SIGN OUT BUTTON */}

              <button

                className="quiet logout"

                disabled={signingOut}

                onClick={handleLogout}

              >

                {signingOut

                  ? t(
                      "Signing out...",
                      "පිටවෙමින්..."
                    )

                  : t(
                      "Sign out",
                      "පිටවන්න"
                    )}

              </button>

            </div>

          </header>


          {/* ERROR MESSAGES */}

          {error && (

            <div

              className="error"

              role="alert"

            >

              {error}

            </div>

          )}


          {/* MAIN DASHBOARD */}

          {screen === "Home" &&

            renderDashboard()}


          {/* REQUISITIONER */}

          {screen === "Request" &&

            showRequest &&

            renderRequestForm()}


          {/* CHECK GATE PASS STATUS */}

          {screen === "Pass" &&

            (

              showStatus ||

              showSecurity ||

              showDriver

            ) &&

            renderPass()}


          {/* APPROVAL ACTIONS */}

          {screen === "Action" &&

            renderAction()}


          {/* VEHICLE CALENDAR */}

          {screen === "Calendar" &&

            showAllocator &&

            renderCalendar()}


          {/* APPROVALS MENU */}

          {screen ===
            "Approvals & Allocation" &&

            showApprovals &&

            renderRoleMenu()}


          {/* OPERATIONS MENU */}

          {screen === "Gate Operations" &&

            showOperations &&

            renderRoleMenu()}


          {/* ADMINISTRATOR */}

          {screen ===
            "User & Role Management" &&

            showAdmin &&

            renderAdministration()}


          {/* INDIVIDUAL ROLE PAGES */}

          {stages.includes(screen) &&

            permittedRoles[screen] === true &&

            renderRolePage()}


        </div>

      </div>

    </>

  );

}