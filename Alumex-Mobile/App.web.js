import React, { useState } from "react";

const {
  stages,
  actions,
  fleet,
  create,
  busy,
  advance,
} = require("./workflow");

const logo = require("./assets/logo.webp");

const css = `

* {
  box-sizing: border-box;
}

html, body, #root {
  margin: 0;
  min-height: 100%;
  background: #ffffff;
}

body {
  font-family: -apple-system, BlinkMacSystemFont,
    "Segoe UI", sans-serif;
  color: #102d48;
}

button, input, select, textarea {
  font-family: inherit;
}

button {
  cursor: pointer;
}

.app {
  width: 100%;
  max-width: 920px;
  margin: auto;
  padding: 20px 16px 50px;
}

.header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 25px;
}

.logo {
  width: clamp(100px, 19vw, 145px);
  height: auto;
}

.header-buttons {
  display: flex;
  gap: 8px;
  align-items: center;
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

.tag {
  color: #226782;
  font-size: 11px;
  font-weight: 750;
  letter-spacing: .14em;
  margin-bottom: 10px;
}

h1 {
  font-size: clamp(28px, 5vw, 48px);
  line-height: 1.1;
  letter-spacing: -.045em;
  margin: 0 0 24px;
  color: #102d48;
}

.grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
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
  transition: transform .18s ease,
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
  z-index: 1;
}

.tile small {
  font-size: 14px;
  line-height: 1.5;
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
  animation: gradientMove 9s ease-in-out
    infinite alternate;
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
}

.card {
  border-radius: 20px;
  padding: clamp(17px, 3vw, 28px);
  border: 1px solid #cadbe7;
  margin-bottom: 16px;
  box-shadow: 0 5px 16px #1b476908;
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

.form-card {
  background: linear-gradient(
    160deg,
    #f1f7fc,
    #ffffff 260px
  );
  border: 1px solid #d4e2ed;
  border-top: 4px solid #227d9b;
}

.field {
  margin-bottom: 17px;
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
  padding: 13px;
  border-radius: 12px;
  border: 1px solid #c4d8e2;
  background: #ffffff;
  color: #102d48;
  font-size: 16px;
}

input:focus,
select:focus,
textarea:focus {
  outline: 2px solid #227d9b;
  outline-offset: 2px;
}

.form-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
}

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

.selected {
  background: #103e60;
  color: white;
}

.selected:hover {
  background: #145987;
}

button:disabled {
  opacity: .45;
  cursor: not-allowed;
}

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

.details {
  display: grid;
  grid-template-columns: 1fr 1fr;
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
  font-size: 14px;
  font-weight: 600;
  padding: 8px 0;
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

.role-button {
  display: flex;
  align-items: center;
  justify-content: space-between;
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
}

.role-button:hover {
  filter: brightness(.97);
}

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

@media (max-width: 560px) {

  .app {
    padding: 15px 12px 35px;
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
    overflow-wrap: anywhere;
  }

  .icon {
    font-size: 23px;
  }

  .tracking label {
    font-size: 12px;
  }

  .inline input {
    padding: 8px;
    font-size: 14px;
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

  .header-buttons {
    gap: 5px;
  }

  .quiet {
    padding: 9px;
    font-size: 13px;
  }
}

@media (max-width: 340px) {
  .grid,
  .form-grid {
    grid-template-columns: 1fr;
  }
}

@media (prefers-reduced-motion: reduce) {
  * {
    animation: none !important;
    transition: none !important;
  }
}

`;

function tomorrow() {
  const d = new Date();

  d.setDate(d.getDate() + 1);

  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}

function defaultForm() {
  return {
    department: "Finance",
    destination: "",
    purpose: "",
    date: tomorrow(),
    start: "09:00",
    end: "11:00",
  };
}

function getStatus(row) {
  if (row.step === -1) {
    return "Rejected";
  }

  if (row.step === 8) {
    return "Completed";
  }

  return stages[row.step] || "Pending";
}

function Card({ title, color, children }) {
  return (
    <div className={"card " + color}>
      {title && <h2>{title}</h2>}
      {children}
    </div>
  );
}

function Detail({ title, value }) {
  return (
    <div>
      <div className="detail-label">{title}</div>

      <div className="detail-value">
        {value || "—"}
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
}) {
  return (
    <div className="field">
      <label>{label}</label>

      <input
        type={type}
        value={value || ""}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

export default function App() {
  const [screen, setScreen] = useState("Home");

  const [language, setLanguage] = useState("en");

  const [rows, setRows] = useState([]);

  const [currentId, setCurrentId] = useState("");

  const [requestNumber, setRequestNumber] =
    useState("");

  const [form, setForm] = useState(defaultForm);

  const [input, setInput] = useState({});

  const [error, setError] = useState("");

  const current = rows.find(
    (item) => item.id === currentId
  );

  const t = (english, sinhala) =>
    language === "si" ? sinhala : english;

  function go(page, row) {
    if (row) {
      setCurrentId(row.id);
    }

    setScreen(page);
    setInput({});
    setError("");

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  }

  function updateForm(key, value) {
    setForm({
      ...form,
      [key]: value,
    });

    setError("");
  }

  function updateInput(key, value) {
    setInput({
      ...input,
      [key]: value,
    });

    setError("");
  }

  function submitRequest() {
    try {
      const item = create(
        form,
        rows.length + 1
      );

      setRows([item, ...rows]);
      setRequestNumber(item.id);

      go("Pass", item);
    } catch (err) {
      setError(err.message);
    }
  }

  function checkStatus(event) {
    event.preventDefault();

    const found = rows.find(
      (row) =>
        row.id.toUpperCase() ===
        requestNumber.trim().toUpperCase()
    );

    if (!found) {
      setError(
        t(
          "No matching request found.",
          "අදාළ ඉල්ලීම හමු නොවීය."
        )
      );

      return;
    }

    go("Pass", found);
  }

  function performAction(reject = false) {
    try {
      const updated = advance(
        rows,
        current,
        input,
        reject
      );

      setRows(
        rows.map((row) =>
          row.id === current.id
            ? updated
            : row
        )
      );

      go("Pass", updated);
    } catch (err) {
      setError(err.message);
    }
  }

  function renderDashboard() {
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

        <div className="grid">

          {/* REQUISITIONER */}

          <button
            className="tile feature"
            onClick={() => {
              setForm(defaultForm());
              go("Request");
            }}
          >
            <span className="icon">↗</span>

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

            <span className="arrow">→</span>
          </button>

          {/* CHECK GATE PASS STATUS */}

          <form
            className="tile tracking"
            onSubmit={checkStatus}
          >
            <span className="icon">◎</span>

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
                placeholder="DEMO-..."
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
                type="submit"
                aria-label="Check status"
              >
                →
              </button>
            </div>

            {error && (
              <div className="error">
                {error}
              </div>
            )}
          </form>

          {/* APPROVALS */}

          <button
            className="tile approvals"
            onClick={() =>
              go("Approvals & Allocation")
            }
          >
            <span className="icon">✓</span>

            <strong>
              {t(
                "Approvals & Allocation",
                "අනුමැති සහ වාහන වෙන් කිරීම"
              )}
            </strong>

            <small>
              {t(
                "Department Manager · Vehicle Allocator · HR Manager",
                "දෙපාර්තමේන්තු කළමනාකරු · වාහන වෙන් කරන්නා · මානව සම්පත් කළමනාකරු"
              )}
            </small>

            <span className="arrow">→</span>
          </button>

          {/* GATE OPERATIONS */}

          <button
            className="tile operations"
            onClick={() =>
              go("Gate Operations")
            }
          >
            <span className="icon">⇄</span>

            <strong>
              {t(
                "Gate Operations",
                "ගේට්ටු මෙහෙයුම්"
              )}
            </strong>

            <small>
              {t(
                "Security · Driver",
                "ආරක්ෂක අංශය · රියදුරු"
              )}
            </small>

            <span className="arrow">→</span>
          </button>

          {/* ADMINISTRATOR */}

          <button
            className="tile admin"
            onClick={() =>
              go("User & Role Management")
            }
          >
            <span className="icon">⚙</span>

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

            <span className="arrow">→</span>
          </button>
        </div>

        {rows.length > 0 && (
          <div className="recent">
            <h3>
              {t(
                "My Requests",
                "මගේ ඉල්ලීම්"
              )}
            </h3>

            {rows.map((row) => (
              <button
                key={row.id}
                className="secondary"
                onClick={() => go("Pass", row)}
              >
                {row.id} · {row.destination}
                {" · "}
                {getStatus(row)} →
              </button>
            ))}
          </div>
        )}

        <div className="note">
          {t(
            "Preview · Sample data resets on refresh",
            "පෙරදසුන · නැවුම් කළ විට ආදර්ශ දත්ත මැකේ"
          )}
        </div>
      </div>
    );
  }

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
                "Department",
                "දෙපාර්තමේන්තුව"
              )}
            </label>

            <select
              value={form.department}
              onChange={(e) =>
                updateForm(
                  "department",
                  e.target.value
                )
              }
            >
              <option>Finance</option>
              <option>Operations</option>
            </select>
          </div>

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
              {t("Purpose", "අරමුණ")}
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

          {error && (
            <div className="error">
              {error}
            </div>
          )}

          <button
            className="primary"
            onClick={submitRequest}
          >
            {t(
              "Submit Request",
              "ඉල්ලීම ඉදිරිපත් කරන්න"
            )}
          </button>
        </Card>
      </div>
    );
  }

  function renderPass() {
    if (!current) return null;

    const progress = [
      "Department Manager",
      "Vehicle Allocation",
      "HR Manager",
      "Security",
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
          {progress.map((name, index) => {
            let status = "Pending";
            let badge = "pending";

            if (current.step === -1) {
              if (
                index < current.rejectedAt
              ) {
                status = "Approved";
                badge = "approved";
              } else if (
                index === current.rejectedAt
              ) {
                status = "Rejected";
                badge = "rejected";
              } else {
                status = "Stopped";
              }
            } else if (
              index < current.step
            ) {
              status =
                index === 1
                  ? "Allocated"
                  : index === 3
                  ? "Released"
                  : "Approved";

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
                  className={"badge " + badge}
                >
                  {status}
                </span>
              </div>
            );
          })}

          {current.reason && (
            <p className="error">
              {current.reason}
            </p>
          )}

          {current.step === 8 && (
            <p>
              <strong>
                Trip completed ·{" "}
                {current.to - current.from} km
              </strong>
            </p>
          )}

          {stages[current.step] && (
            <button
              className="primary"
              onClick={() =>
                go("Action", current)
              }
            >
              Continue as{" "}
              {getStatus(current)} →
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
              ? "Request rejected"
              : !current.car
              ? "Vehicle not allocated yet"
              : current.car}
          </strong>

          {current.car &&
            current.step >= 0 && (
              <p>
                {current.step < 4
                  ? "Awaiting vehicle release"
                  : current.step === 8
                  ? "Vehicle returned"
                  : current.step >= 6
                  ? "Returned for verification"
                  : "Vehicle released"}
              </p>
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
              title="Request ID"
              value={current.id}
            />

            <Detail
              title="Department"
              value={current.department}
            />

            <Detail
              title="Destination"
              value={current.destination}
            />

            <Detail
              title="Purpose"
              value={current.purpose}
            />

            <Detail
              title="Travel Date"
              value={current.date}
            />

            <Detail
              title="Vehicle Time"
              value={
                current.start +
                " - " +
                current.end
              }
            />

            <Detail
              title="Vehicle"
              value={
                current.car ||
                "Not allocated yet"
              }
            />

            <Detail
              title="Current Stage"
              value={getStatus(current)}
            />
          </div>
        </Card>
      </div>
    );
  }

  function renderRoleMenu() {
    let roles = [];

    if (
      screen === "Approvals & Allocation"
    ) {
      roles = [
        "Department Manager",
        "Vehicle Allocator",
        "HR Manager",
      ];
    }

    if (screen === "Gate Operations") {
      roles = ["Security", "Driver"];
    }

    if (
      screen === "User & Role Management"
    ) {
      roles = [
        "Requisitioner",
        "Department Manager",
        "Vehicle Allocator",
        "HR Manager",
        "Security",
        "Driver",
      ];
    }

    return (
      <div className="page">

        <div className="section-title">
          {screen}
        </div>

        {screen ===
          "User & Role Management" && (
          <p className="note">
            Sample role preview. Live account
            management will be connected to
            Supabase.
          </p>
        )}

        {roles.map((role, index) => (
          <button
            key={role}
            className={
              "role-button " +
              ["blue", "purple", "green"][
                index % 3
              ]
            }
            onClick={() => {
              if (role === "Requisitioner") {
                setForm(defaultForm());
                go("Request");
              } else {
                go(role);
              }
            }}
          >
            <span>{role}</span>
            <span>→</span>
          </button>
        ))}
      </div>
    );
  }

  function renderRolePage() {
    const pending = rows.filter(
      (row) => stages[row.step] === screen
    );

    return (
      <div className="page">

        <div className="section-title">
          {screen}
        </div>

        {screen === "Vehicle Allocator" && (
          <button
            className="role-button green"
            onClick={() => go("Calendar")}
          >
            <span>
              Vehicle Booking Calendar
            </span>
            <span>→</span>
          </button>
        )}

        {pending.length === 0 && (
          <Card color="blue">
            No pending requests.
          </Card>
        )}

        {pending.map((row) => (
          <button
            key={row.id}
            className="role-button purple"
            onClick={() => go("Action", row)}
          >
            <span>
              {row.id} · {row.destination}
            </span>

            <span>→</span>
          </button>
        ))}
      </div>
    );
  }

  function renderAction() {
    if (!current) return null;

    return (
      <div className="page">

        <div className="section-title">
          {getStatus(current)}
        </div>

        <Card color="blue">

          <div className="details">

            <Detail
              title="Request ID"
              value={current.id}
            />

            <Detail
              title="Department"
              value={current.department}
            />

            <Detail
              title="Destination"
              value={current.destination}
            />

            <Detail
              title="Purpose"
              value={current.purpose}
            />

            <Detail
              title="Travel Date"
              value={current.date}
            />

            <Detail
              title="Time"
              value={
                current.start +
                " - " +
                current.end
              }
            />

          </div>

          {current.car && (
            <p>
              <strong>
                {current.car}
              </strong>
            </p>
          )}

          {current.step === 1 &&
            fleet.map((car) => {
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
                    ? " · Booked"
                    : ""}
                </button>
              );
            })}

          {current.from != null && (
            <p>
              Starting mileage:{" "}
              {current.from} km
            </p>
          )}

          {current.to != null && (
            <p>
              Ending mileage:{" "}
              {current.to} km
            </p>
          )}

          {[4, 6].includes(current.step) && (
            <Field
              type="number"
              label="Odometer reading (km)"
              value={input.km}
              onChange={(v) =>
                updateInput("km", v)
              }
            />
          )}

          {[0, 2].includes(current.step) && (
            <div className="field">
              <label>
                Remarks / rejection reason
              </label>

              <textarea
                rows={3}
                value={input.reason || ""}
                onChange={(e) =>
                  updateInput(
                    "reason",
                    e.target.value
                  )
                }
              />
            </div>
          )}

          {error && (
            <div className="error">
              {error}
            </div>
          )}

          <button
            className="primary"
            onClick={() =>
              performAction(false)
            }
          >
            {actions[current.step]}
          </button>

          {[0, 2].includes(current.step) && (
            <button
              className="secondary danger"
              onClick={() =>
                performAction(true)
              }
            >
              Reject Request
            </button>
          )}

          <button
            className="secondary"
            onClick={() =>
              go("Pass", current)
            }
          >
            Back to Progress
          </button>
        </Card>
      </div>
    );
  }

  function renderCalendar() {
    return (
      <div className="page">

        <div className="section-title">
          Vehicle Booking Calendar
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
              (a.date + a.start).localeCompare(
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
                <p>No active bookings</p>
              ) : (
                bookings.map((row) => (
                  <button
                    key={row.id}
                    className="secondary"
                    onClick={() =>
                      go("Pass", row)
                    }
                  >
                    {row.date} · {row.start}
                    {" - "}
                    {row.end} · {row.id}
                  </button>
                ))
              )}
            </Card>
          );
        })}
      </div>
    );
  }

  return (
    <>
      <style>{css}</style>

      <div className="app">

        <header className="header">

          <img
            className="logo"
            src={
              typeof logo === "number"
                ? require("react-native")
                    .Image.resolveAssetSource(logo)
                    .uri
                : typeof logo === "string"
                ? logo
                : logo.default || logo.uri
            }
            alt="Alumex"
          />

          <div className="header-buttons">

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

            {screen !== "Home" && (
              <button
                className="quiet"
                onClick={() => go("Home")}
              >
                {t(
                  "Dashboard",
                  "පාලක පුවරුව"
                )}
              </button>
            )}

          </div>
        </header>

        {screen === "Home" &&
          renderDashboard()}

        {screen === "Request" &&
          renderRequestForm()}

        {screen === "Pass" &&
          renderPass()}

        {screen === "Action" &&
          renderAction()}

        {screen === "Calendar" &&
          renderCalendar()}

        {[
          "Approvals & Allocation",
          "Gate Operations",
          "User & Role Management",
        ].includes(screen) &&
          renderRoleMenu()}

        {stages.includes(screen) &&
          renderRolePage()}

      </div>
    </>
  );
}