import React, {
  useEffect,
  useRef,
  useState,
} from "react";

import { supabase } from "./supabase.web";


export default function HRManager({
  language = "en",
}) {

  const t = (english, sinhala) =>
    language === "si" ? sinhala : english;

  const [requests, setRequests] = useState([]);

  const [loading, setLoading] = useState(true);

  const [assigned, setAssigned] = useState(null);

  const [selected, setSelected] = useState(null);

  const [reason, setReason] = useState("");

  const [processing, setProcessing] = useState(false);

  const [error, setError] = useState("");

  const [success, setSuccess] = useState("");

  const [rejectMode, setRejectMode] = useState(false);

  const lock = useRef(false);

  const version = useRef(0);


  async function loadRequests() {

    const currentVersion = ++version.current;

    setLoading(true);

    setError("");

    try {

      const { data, error } = await supabase.rpc(
        "hr_manager_requests",
        {
          p_action: "list",
          p_request_id: null,
          p_reason: null,
        }
      );

      if (currentVersion !== version.current) {
        return;
      }

      if (error) {
        throw error;
      }

      if (!data?.success ||
          !Array.isArray(data.requests)) {

        throw new Error("Invalid response.");

      }

      setRequests(data.requests);

      setAssigned(data.assigned === true);

    } catch (err) {

      if (currentVersion !== version.current) {
        return;
      }

      console.error(
        "HR requests:",
        err.message
      );

      setRequests([]);

      setAssigned(null);

      setError(
        t(
          "Unable to load approval requests.",
          "අනුමැති ඉල්ලීම් ලබා ගැනීමට නොහැකි විය."
        )
      );

    } finally {

      if (currentVersion === version.current) {
        setLoading(false);
      }

    }

  }


  useEffect(() => {

    loadRequests();

    return () => {
      version.current += 1;
    };

  }, []);


  async function processRequest(request, action) {

    if (lock.current || loading) return;

    if (
      action === "reject" &&
      !reason.trim()
    ) {

      setError(
        t(
          "Please enter a rejection reason.",
          "ප්‍රතික්ෂේප කිරීමට හේතුව ඇතුළත් කරන්න."
        )
      );

      return;
    }

    const confirmed = window.confirm(

      action === "approve"

        ? t(
            "Approve this vehicle request and forward it to Security?",
            "මෙම ඉල්ලීම අනුමත කර ආරක්ෂක අංශය වෙත යොමු කරන්නද?"
          )

        : t(
            "Reject this request and release the vehicle booking?",
            "මෙම ඉල්ලීම ප්‍රතික්ෂේප කර වෙන්කිරීම අවලංගු කරන්නද?"
          )

    );

    if (!confirmed) return;

    lock.current = true;

    setProcessing(true);

    setError("");

    setSuccess("");

    try {

      const { data, error } = await supabase.rpc(

        "hr_manager_requests",

        {
          p_action: action,

          p_request_id: request.request_id,

          p_reason:
            action === "reject"
              ? reason.trim()
              : null,
        }

      );

      if (error) throw error;

      if (!data?.success) {

        throw new Error(
          "Decision could not be confirmed."
        );

      }

      setRequests(previous =>

        previous.filter(item =>
          item.request_id !== request.request_id
        )

      );

      setSelected(null);

      setReason("");

      setRejectMode(false);

      setSuccess(

        action === "approve"

          ? t(
              "Request approved and forwarded to Security.",
              "ඉල්ලීම අනුමත කර ආරක්ෂක අංශය වෙත යොමු කරන ලදී."
            )

          : t(
              "Request rejected. The booking has been released.",
              "ඉල්ලීම ප්‍රතික්ෂේප කර වෙන්කිරීම අවලංගු කරන ලදී."
            )

      );

    } catch (err) {

      console.error(
        "HR decision:",
        err.message
      );

      setError(

        t(
          err.code === "P0001"
            ? err.message
            : "Unable to confirm the HR decision. Refresh the requests before trying again.",
          "තීරණය තහවුරු කළ නොහැක. නැවත උත්සාහ කිරීමට පෙර ඉල්ලීම් නැවත ලබාගන්න."
        )

      );

    } finally {

      lock.current = false;

      setProcessing(false);

    }

  }


  function detail(label, value) {

    return (

      <div style={styles.detail}>

        <div style={styles.label}>
          {label}
        </div>

        <div style={styles.value}>
          {value || "—"}
        </div>

      </div>

    );

  }


  return (

    <div className="page">

      <div style={styles.header}>

        <div>

          <div style={styles.tag}>

            {t(
              "APPROVALS & ALLOCATION",
              "අනුමැතිය සහ වාහන වෙන් කිරීම"
            )}

          </div>

          <h2 style={styles.title}>

            {t(
              "HR Manager",
              "මානව සම්පත් කළමනාකරු"
            )}

          </h2>

        </div>

        <button

          type="button"

          className="secondary"

          disabled={loading || processing}

          onClick={() => {

            setSelected(null);

            setRejectMode(false);

            setReason("");

            setSuccess("");

            loadRequests();

          }}

        >

          {loading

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


      <div style={styles.summary}>

        <div>

          <div style={styles.summaryLabel}>

            {t(
              "PENDING HR APPROVALS",
              "අනුමැතිය බලාපොරොත්තුවෙන්"
            )}

          </div>

          <div style={styles.count}>

            {loading || assigned === null
              ? "—"
              : requests.length}

          </div>

          <div style={styles.summaryText}>

            {t(
              "Allocated vehicle requests awaiting HR approval",
              "මානව සම්පත් අනුමැතිය සඳහා වාහන ඉල්ලීම්"
            )}

          </div>

        </div>

        <div style={styles.largeIcon}>
          ✓
        </div>

      </div>


      {success && (

        <div
          role="status"
          style={styles.success}
        >

          ✓ {success}

        </div>

      )}


      {error && (

        <div
          role="alert"
          style={styles.error}
        >

          {error}

        </div>

      )}


      {!loading &&
        !error &&
        assigned === false && (

        <div style={styles.empty}>

          {t(
            "HR approval access is unavailable.",
            "මානව සම්පත් අනුමැති ප්‍රවේශය ලබාගත නොහැක."
          )}

        </div>

      )}


      {!loading &&
        !error &&
        assigned === true &&
        requests.length === 0 && (

        <div style={styles.empty}>

          <strong>

            {t(
              "No pending HR approvals",
              "අනුමැතිය සඳහා ඉල්ලීම් නොමැත"
            )}

          </strong>

        </div>

      )}


      {!loading && requests.map(request => (

        <div

          key={request.request_id}

          style={styles.requestCard}

        >

          <div style={styles.requestHeader}>

            <div>

              <div style={styles.requestNumber}>

                {request.request_id}

              </div>

              <h3 style={styles.destination}>

                {request.destination}

              </h3>

              <div style={styles.employee}>

                {request.requisitioner_name}

                {" · "}

                {request.department}

              </div>

            </div>

            <span style={styles.badge}>

              {t(
                "Pending",
                "අපේක්ෂිතයි"
              )}

            </span>

          </div>


          
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: 12,
              background: "#dff3eb",
              padding: 14,
              borderRadius: 14,
              marginBottom: 14,
              color: "#12543f",
              fontWeight: 700
            }}
          >

            <span>

              🚐 {request.vehicle_number || "—"}

            </span>

            <span>

              👤 {request.driver_name || "—"}

            </span>

          </div>

          <div style={styles.dateBox}>

            {request.travel_date}

            {"  ·  "}

            {request.start_time}

            {" – "}

            {request.end_time}

          </div>


          <button

            type="button"

            className="secondary"

            disabled={processing}

            onClick={() => {

              setSelected(

                selected === request.request_id

                  ? null

                  : request.request_id

              );

              setReason("");

              setRejectMode(false);

              setError("");

              setSuccess("");

            }}

          >

            {selected === request.request_id

              ? t(
                  "Hide Details ↑",
                  "විස්තර සඟවන්න ↑"
                )

              : t(
                  "View Request →",
                  "ඉල්ලීම බලන්න →"
                )

            }

          </button>


          {selected === request.request_id && (

            <div style={styles.expanded}>

              <div style={styles.detailsGrid}>

                {detail(
                  t(
                    "Requisitioner",
                    "ඉල්ලුම්කරු"
                  ),
                  request.requisitioner_name
                )}

                {detail(
                  t(
                    "Email",
                    "විද්‍යුත් තැපෑල"
                  ),
                  request.requisitioner_email
                )}

                {detail(
                  t(
                    "Department",
                    "දෙපාර්තමේන්තුව"
                  ),
                  request.department
                )}

                {detail(
                  t(
                    "Plant",
                    "කර්මාන්තශාලාව"
                  ),
                  request.plant
                )}

                {detail(
                  t(
                    "Destination",
                    "ගමනාන්තය"
                  ),
                  request.destination
                )}

                {detail(
                  t(
                    "Travel Date",
                    "ගමන් දිනය"
                  ),
                  request.travel_date
                )}

                {detail(
                  t(
                    "Departure Time",
                    "පිටත්වන වේලාව"
                  ),
                  request.start_time
                )}

                {detail(
                  t(
                    "Return Time",
                    "ආපසු පැමිණෙන වේලාව"
                  ),
                  request.end_time
                )}

                {detail(
                  t(
                    "Duration (Minutes)",
                    "ගමන් කාලය (මිනිත්තු)"
                  ),
                  request.duration_minutes
                )}

                {detail(
                  t(
                    "Companions",
                    "සමඟ ගමන් කරන අය"
                  ),
                  request.companions
                )}

              </div>


              
              <div
                style={{
                  background: "#dff4ec",
                  border: "1px solid #c4e6d8",
                  borderRadius: 18,
                  padding: 20,
                  marginTop: 18
                }}
              >

                <h3
                  style={{
                    color: "#155d48",
                    marginTop: 0,
                    marginBottom: 16,
                    fontSize: 19
                  }}
                >

                  {t(
                    "Allocated Vehicle & Driver",
                    "වෙන් කළ වාහනය සහ රියදුරු"
                  )}

                </h3>

                <div style={styles.detailsGrid}>

                  {detail(
                    t(
                      "Vehicle Number",
                      "වාහන අංකය"
                    ),
                    request.vehicle_number
                  )}

                  {detail(
                    t(
                      "Driver Name",
                      "රියදුරුගේ නම"
                    ),
                    request.driver_name
                  )}

                </div>

              </div>


              <div
                style={{
                  background: "#e4effb",
                  border: "1px solid #cfdfef",
                  borderRadius: 18,
                  padding: 20,
                  marginTop: 18
                }}
              >

                <h3
                  style={{
                    color: "#183f68",
                    marginTop: 0,
                    marginBottom: 16,
                    fontSize: 19
                  }}
                >

                  {t(
                    "Department Approval",
                    "දෙපාර්තමේන්තු අනුමැතිය"
                  )}

                </h3>

                <div style={styles.detailsGrid}>

                  {detail(
                    t(
                      "Manager Decision",
                      "කළමනාකරුගේ තීරණය"
                    ),
                    request.manager_decision === "Approved"
                      ? t("Approved", "අනුමතයි")
                      : request.manager_decision
                  )}

                  {detail(
                    t(
                      "Approved By",
                      "අනුමත කළ නිලධාරියා"
                    ),
                    request.manager_approved_by
                  )}

                  {detail(
                    t(
                      "Approval Date & Time",
                      "අනුමත කළ දිනය සහ වේලාව"
                    ),
                    request.manager_approved_at
                  )}

                </div>

              </div>

              <div style={styles.purpose}>

                <strong>

                  {t(
                    "Purpose of Travel",
                    "ගමනේ අරමුණ"
                  )}

                </strong>

                <p style={{ marginBottom: 0 }}>

                  {request.purpose}

                </p>

              </div>


              {!rejectMode && (

                <div style={styles.actions}>

                  <button

                    type="button"

                    style={styles.approve}

                    disabled={processing}

                    onClick={() =>
                      processRequest(
                        request,
                        "approve"
                      )
                    }

                  >

                    {processing

                      ? t(
                          "Processing…",
                          "සකසමින්…"
                        )

                      : t(
                          "✓ Approve & Forward to Security",
                          "✓ අනුමත කර ආරක්ෂක අංශයට යවන්න"
                        )

                    }

                  </button>


                  <button

                    type="button"

                    style={styles.reject}

                    disabled={processing}

                    onClick={() =>
                      setRejectMode(true)
                    }

                  >

                    {t(
                      "✕ Reject Request",
                      "✕ ඉල්ලීම ප්‍රතික්ෂේප කරන්න"
                    )}

                  </button>

                </div>

              )}


              {rejectMode && (

                <div style={styles.rejectBox}>

                  <label
                    htmlFor="hr-reason"
                    style={styles.label}
                  >

                    {t(
                      "Rejection Reason *",
                      "ප්‍රතික්ෂේප කිරීමට හේතුව *"
                    )}

                  </label>

                  <textarea

                    id="hr-reason"

                    rows={4}

                    maxLength={1000}

                    value={reason}

                    disabled={processing}

                    onChange={event =>
                      setReason(event.target.value)
                    }

                    placeholder={t(
                      "Enter the reason for rejection",
                      "ප්‍රතික්ෂේප කිරීමට හේතුව ඇතුළත් කරන්න"
                    )}

                    style={styles.textarea}

                  />

                  <div style={styles.actions}>

                    <button

                      type="button"

                      style={styles.reject}

                      disabled={
                        processing ||
                        !reason.trim()
                      }

                      onClick={() =>
                        processRequest(
                          request,
                          "reject"
                        )
                      }

                    >

                      {processing

                        ? t(
                            "Processing…",
                            "සකසමින්…"
                          )

                        : t(
                            "Confirm Rejection",
                            "ප්‍රතික්ෂේප කිරීම තහවුරු කරන්න"
                          )

                      }

                    </button>

                    <button

                      type="button"

                      className="secondary"

                      disabled={processing}

                      onClick={() => {

                        setRejectMode(false);

                        setReason("");

                        setError("");

                      }}

                    >

                      {t(
                        "Cancel",
                        "අවලංගු කරන්න"
                      )}

                    </button>

                  </div>

                </div>

              )}

            </div>

          )}

        </div>

      ))}

    </div>

  );

}


const styles = {

  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 15,
    marginBottom: 22,
  },

  tag: {
    fontSize: 12,
    fontWeight: 800,
    letterSpacing: 1.6,
    color: "#23617a",
    marginBottom: 8,
  },

  title: {
    fontSize: "clamp(26px, 5vw, 38px)",
    color: "#102e43",
    fontWeight: 800,
    margin: 0,
  },

  summary: {
    background:
      "linear-gradient(120deg,#14577e,#263c70)",
    color: "#ffffff",
    borderRadius: 24,
    padding: 26,
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 24,
  },

  summaryLabel: {
    fontSize: 12,
    fontWeight: 800,
    letterSpacing: 1.4,
    color: "#c3eaf8",
  },

  count: {
    fontSize: 48,
    fontWeight: 800,
    margin: "8px 0",
  },

  summaryText: {
    fontSize: 15,
    lineHeight: 1.5,
  },

  largeIcon: {
    fontSize: 60,
    opacity: 0.4,
  },

  requestCard: {
    background: "#f0f6fa",
    border: "1px solid #d5e3eb",
    borderRadius: 22,
    padding: 22,
    marginBottom: 18,
    overflowWrap: "anywhere",
  },

  requestHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    flexWrap: "wrap",
    gap: 12,
    marginBottom: 16,
  },

  requestNumber: {
    color: "#24617e",
    fontWeight: 800,
    fontSize: 13,
  },

  destination: {
    margin: "8px 0",
    color: "#102e43",
    fontSize: 23,
    fontWeight: 800,
  },

  employee: {
    color: "#476077",
    fontSize: 15,
  },

  badge: {
    background: "#fff0cc",
    color: "#8d5700",
    borderRadius: 30,
    padding: "8px 14px",
    fontSize: 13,
    fontWeight: 700,
  },

  dateBox: {
    background: "#e3edf7",
    color: "#163f59",
    borderRadius: 13,
    padding: 14,
    fontWeight: 700,
    marginBottom: 16,
  },

  expanded: {
    marginTop: 20,
  },

  detailsGrid: {
    display: "grid",
    gridTemplateColumns:
      "repeat(auto-fit,minmax(min(100%,230px),1fr))",
    gap: 12,
  },

  detail: {
    background: "#ffffff",
    borderRadius: 14,
    padding: 14,
  },

  label: {
    color: "#526d80",
    fontSize: 13,
    fontWeight: 700,
    marginBottom: 7,
    display: "block",
  },

  value: {
    color: "#102e43",
    fontSize: 16,
    fontWeight: 700,
    overflowWrap: "anywhere",
  },

  purpose: {
    background: "#ececfa",
    color: "#243c5a",
    padding: 18,
    borderRadius: 16,
    marginTop: 16,
    lineHeight: 1.6,
  },

  actions: {
    display: "flex",
    gap: 12,
    flexWrap: "wrap",
    marginTop: 18,
  },

  approve: {
    background: "#087b59",
    color: "#ffffff",
    padding: "15px 20px",
    border: "none",
    borderRadius: 14,
    fontSize: 15,
    fontWeight: 700,
    cursor: "pointer",
    flex: 1,
  },

  reject: {
    background: "#b83741",
    color: "#ffffff",
    padding: "15px 20px",
    border: "none",
    borderRadius: 14,
    fontSize: 15,
    fontWeight: 700,
    cursor: "pointer",
    flex: 1,
  },

  rejectBox: {
    marginTop: 18,
    background: "#fff0f0",
    borderRadius: 16,
    padding: 18,
  },

  textarea: {
    width: "100%",
    boxSizing: "border-box",
    padding: 14,
    borderRadius: 12,
    border: "1px solid #d8b7bc",
    fontSize: 16,
    resize: "vertical",
    fontFamily: "inherit",
  },

  success: {
    background: "#def4eb",
    color: "#096343",
    borderRadius: 16,
    padding: 18,
    marginBottom: 18,
    fontWeight: 700,
  },

  error: {
    background: "#ffe7e7",
    color: "#a42d35",
    borderRadius: 16,
    padding: 18,
    marginBottom: 18,
    fontWeight: 700,
  },

  empty: {
    background: "#e4f3fb",
    color: "#19455e",
    borderRadius: 18,
    padding: 24,
    textAlign: "center",
  },

};