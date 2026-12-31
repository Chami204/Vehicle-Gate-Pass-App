import React, {
  useEffect,
  useRef,
  useState,
} from "react";

import { supabase } from "./supabase.web";


export default function Security({
  language = "en",
}) {

  const t = (english, sinhala) =>
    language === "si" ? sinhala : english;


  const [requests, setRequests] = useState([]);

  const [loading, setLoading] = useState(true);

  const [processing, setProcessing] =
    useState(false);

  const [section, setSection] =
    useState("release");

  const [search, setSearch] = useState("");

  const [selected, setSelected] = useState("");

  const [confirmed, setConfirmed] =
    useState(false);

  const [error, setError] = useState("");

  const [success, setSuccess] = useState("");

  const version = useRef(0);

  const lock = useRef(false);


  const sections = [

    {
      id: "release",

      title: t(
        "Awaiting Release",
        "පිටත්වීමට නියමිතයි"
      ),

      icon: "🚐",

      background: "#e1f1fc",

      color: "#15557b",

      statuses: [
        "Pending Security"
      ],
    },

    {
      id: "start",

      title: t(
        "Starting Mileage",
        "ආරම්භක කිලෝමීටර්"
      ),

      icon: "📷",

      background: "#ebe7fc",

      color: "#59419b",

      statuses: [
        "Pending Security Start Mileage Verification"
      ],
    },

    {
      id: "active",

      title: t(
        "Active Trips",
        "ක්‍රියාත්මක ගමන්"
      ),

      icon: "🚗",

      background: "#def3e9",

      color: "#156447",

      statuses: [
        "Vehicle Released",
        "Trip In Progress"
      ],
    },

    {
      id: "return",

      title: t(
        "Return Verification",
        "ආපසු පැමිණීම තහවුරු කිරීම"
      ),

      icon: "🏁",

      background: "#fff0d9",

      color: "#925512",

      statuses: [
        "Pending Security Verification"
      ],
    },

  ];


  async function loadRequests() {

    const current = ++version.current;

    setLoading(true);

    setError("");

    try {

      const { data, error } = await supabase.rpc(

        "security_gate_operations",

        {
          p_action: "list",
          p_request_id: null,
          p_version: null,
        }

      );

      if (current !== version.current) return;

      if (error) throw error;

      if (
        !data?.success ||
        !Array.isArray(data.requests)
      ) {

        throw new Error("Invalid response.");

      }

      setRequests(data.requests);

    } catch (err) {

      if (current !== version.current) return;

      console.error(
        "Security loading:",
        err.message
      );

      setRequests([]);

      setError(

        t(
          "Unable to load gate passes.",
          "ගේට් පාස් ලබා ගැනීමට නොහැකි විය."
        )

      );

    } finally {

      if (current === version.current) {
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


  function changeSection(id) {

    setSection(id);

    setSelected("");

    setConfirmed(false);

    setError("");

    setSuccess("");

    setSearch("");

  }


  async function processRequest(request, action) {

    if (lock.current || !confirmed) return;

    const accepted = window.confirm(

      t(
        "Confirm this security operation?",
        "මෙම ආරක්ෂක ක්‍රියාව තහවුරු කරන්නද?"
      ) +

      "\n\n" +

      request.request_id +

      "\n" +

      request.vehicle_number

    );

    if (!accepted) return;

    lock.current = true;

    setProcessing(true);

    setError("");

    setSuccess("");

    try {

      const { data, error } = await supabase.rpc(

        "security_gate_operations",

        {
          p_action: action,

          p_request_id:
            request.request_id,

          p_version:
            request.record_version,
        }

      );

      if (error) throw error;

      if (!data?.success) {

        throw new Error(
          "Operation could not be confirmed."
        );

      }

      setSelected("");

      setConfirmed(false);

      if (action === "release") {

        setSuccess(

          t(
            "Vehicle released successfully.",
            "වාහනය පිටත්වීම අනුමත කරන ලදී."
          )

        );

      }

      if (action === "verify_start") {

        setSuccess(

          t(
            "Starting mileage verified.",
            "ආරම්භක කිලෝමීටර් තහවුරු කරන ලදී."
          )

        );

      }

      if (action === "verify_return") {

        setSuccess(

          t(
            "Trip completed successfully.",
            "ගමන සාර්ථකව අවසන් කරන ලදී."
          ) +

          " " +

          data.distance_km +

          " km"

        );

      }

      await loadRequests();

    } catch (err) {

      console.error(
        "Security operation:",
        err.message
      );

      setError(

        language === "si"

          ? "ක්‍රියාව සම්පූර්ණ කළ නොහැක. තොරතුරු නැවත පරීක්ෂා කරන්න."

          : err.code === "P0001"

          ? err.message

          : "Unable to confirm the operation. Please refresh."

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

        <strong>
          {value || "—"}
        </strong>

      </div>

    );

  }


  function photoLink(id, label) {

    if (
      !id ||
      !/^[A-Za-z0-9_-]+$/.test(id)
    ) {

      return (

        <div style={styles.warning}>

          {t(
            "Photograph unavailable",
            "ඡායාරූපය ලබාගත නොහැක"
          )}

        </div>

      );

    }

    return (

      <a

        href={
          "https://drive.google.com/file/d/" +
          encodeURIComponent(id) +
          "/view"
        }

        target="_blank"

        rel="noopener noreferrer"

        style={styles.photo}

      >

        📷 {label}

      </a>

    );

  }


  const currentSection = sections.find(
    item => item.id === section
  );


  const filtered = requests.filter(request => {

    if (
      !currentSection.statuses.includes(
        request.status
      )
    ) {
      return false;
    }

    const text = [

      request.request_id,

      request.vehicle_number,

      request.driver_name,

      request.requisitioner_name,

      request.destination,

    ].join(" ").toLowerCase();

    return text.includes(
      search.trim().toLowerCase()
    );

  });


  return (

    <div className="page">

      <div style={styles.header}>

        <div>

          <div style={styles.tag}>

            {t(
              "GATE OPERATIONS",
              "ගේට්ටු මෙහෙයුම්"
            )}

          </div>

          <h2 style={styles.title}>

            {t(
              "Security",
              "ආරක්ෂක අංශය"
            )}

          </h2>

        </div>


        <button

          type="button"

          className="secondary"

          disabled={loading || processing}

          onClick={() => {

            setSelected("");

            setConfirmed(false);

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


      <div style={styles.grid}>

        {sections.map(item => {

          const count = requests.filter(

            request =>
              item.statuses.includes(
                request.status
              )

          ).length;

          return (

            <button

              key={item.id}

              type="button"

              disabled={processing}

              onClick={() =>
                changeSection(item.id)
              }

              style={{

                ...styles.tile,

                background: item.background,

                color: item.color,

                border:

                  section === item.id

                    ? "2px solid " + item.color

                    : "2px solid transparent",

              }}

            >

              <div style={styles.icon}>
                {item.icon}
              </div>

              <div style={styles.count}>
                {loading ? "—" : count}
              </div>

              <strong>
                {item.title}
              </strong>

            </button>

          );

        })}

      </div>


      <input

        type="search"

        value={search}

        disabled={processing}

        onChange={event =>
          setSearch(event.target.value)
        }

        placeholder={t(
          "Search gate pass, vehicle, driver or employee",
          "ගේට් පාස්, වාහනය, රියදුරු හෝ සේවකයා සොයන්න"
        )}

        style={styles.search}

      />


      {success && (

        <div role="status" style={styles.success}>
          ✓ {success}
        </div>

      )}


      {error && (

        <div role="alert" style={styles.error}>
          {error}
        </div>

      )}


      {!loading &&
        !error &&
        filtered.length === 0 && (

        <div style={styles.empty}>

          {t(
            "No matching gate passes.",
            "අදාළ ගේට් පාස් නොමැත."
          )}

        </div>

      )}


      {filtered.map(request => {

        const isOpen =
          selected === request.request_id;

        const hasStart =
          String(request.start_mileage || "")
            .trim() !== "";

        const hasEnd =
          String(request.end_mileage || "")
            .trim() !== "";

        const distance =

          hasStart && hasEnd

            ? Number(request.end_mileage) -
              Number(request.start_mileage)

            : null;


        return (

          <div

            key={request.request_id}

            style={styles.card}

          >

            <div style={styles.requestHeader}>

              <div>

                <div style={styles.id}>
                  {request.request_id}
                </div>

                <h3 style={styles.vehicle}>

                  {request.vehicle_number}

                </h3>

                <strong>

                  👤 {request.driver_name}

                </strong>

              </div>


              <span style={{

                ...styles.badge,

                background:
                  currentSection.background,

                color:
                  currentSection.color,

              }}>

                {currentSection.title}

              </span>

            </div>


            <div style={styles.time}>

              📅 {request.travel_date}

              {" · "}

              {request.start_time}

              {" – "}

              {request.end_time}

            </div>


            <p>

              {request.requisitioner_name}

              {" · "}

              {request.department}

            </p>


            <p>

              📍 {request.destination}

            </p>


            <button

              type="button"

              className="secondary"

              disabled={processing}

              onClick={() => {

                setSelected(

                  isOpen

                    ? ""

                    : request.request_id

                );

                setConfirmed(false);

                setError("");

                setSuccess("");

              }}

            >

              {isOpen

                ? t(
                    "Hide Details ↑",
                    "විස්තර සඟවන්න ↑"
                  )

                : t(
                    "View Gate Pass →",
                    "ගේට් පාස් බලන්න →"
                  )

              }

            </button>


            {isOpen && (

              <div style={styles.expanded}>

                <div style={styles.detailsGrid}>

                  {detail(
                    t("Plant", "කර්මාන්තශාලාව"),
                    request.plant
                  )}

                  {detail(
                    t("Purpose", "අරමුණ"),
                    request.purpose
                  )}

                  {detail(
                    t(
                      "Companions",
                      "සමඟ ගමන් කරන අය"
                    ),
                    request.companions
                  )}

                  {detail(
                    t(
                      "HR Approval Time",
                      "HR අනුමැති වේලාව"
                    ),
                    request.hr_approved_at
                  )}

                  {request.security_released_at &&

                    detail(
                      t(
                        "Release Time",
                        "පිටත්වූ වේලාව"
                      ),
                      request.security_released_at
                    )

                  }

                </div>


                {hasStart && (

                  <div style={styles.mileage}>

                    <strong>

                      {t(
                        "Starting Mileage",
                        "ආරම්භක කිලෝමීටර්"
                      )}

                    </strong>

                    <div style={styles.reading}>

                      {request.start_mileage} km

                    </div>

                    {photoLink(

                      request.start_photo_id,

                      t(
                        "View Starting Photograph",
                        "ආරම්භක ඡායාරූපය බලන්න"
                      )

                    )}

                  </div>

                )}


                {hasEnd && (

                  <div style={styles.mileage}>

                    <strong>

                      {t(
                        "Ending Mileage",
                        "අවසන් කිලෝමීටර්"
                      )}

                    </strong>

                    <div style={styles.reading}>

                      {request.end_mileage} km

                    </div>

                    {photoLink(

                      request.end_photo_id,

                      t(
                        "View Returning Photograph",
                        "අවසන් ඡායාරූපය බලන්න"
                      )

                    )}

                  </div>

                )}


                {distance !== null && (

                  <div style={styles.distance}>

                    <strong>

                      {t(
                        "Total Distance",
                        "මුළු ගමන් දුර"
                      )}

                    </strong>

                    <div style={styles.reading}>

                      {Number.isFinite(distance) &&
                        distance >= 0

                        ? Number(
                            distance.toFixed(2)
                          ) + " km"

                        : t(
                            "Invalid mileage",
                            "වැරදි කිලෝමීටර් අගය"
                          )

                      }

                    </div>

                  </div>

                )}


                {section === "active" && (

                  <div style={styles.info}>

                    {request.status ===
                      "Vehicle Released"

                      ? t(
                          "Awaiting driver starting mileage.",
                          "රියදුරුගේ ආරම්භක කිලෝමීටර් බලාපොරොත්තුවෙන්."
                        )

                      : t(
                          "Trip currently in progress.",
                          "ගමන සිදුවෙමින් පවතී."
                        )

                    }

                  </div>

                )}


                {section !== "active" && (

                  <>

                    <label style={styles.confirm}>

                      <input

                        type="checkbox"

                        checked={confirmed}

                        disabled={processing}

                        onChange={event =>
                          setConfirmed(
                            event.target.checked
                          )
                        }

                        style={{
                          width: 20,
                          height: 20,
                          flexShrink: 0,
                        }}

                      />


                      {section === "release"

                        ? t(
                            "I have checked the gate pass, vehicle and driver.",
                            "ගේට් පාස්, වාහනය සහ රියදුරු පරීක්ෂා කළෙමි."
                          )

                        : t(
                            "I have checked the mileage and odometer photograph.",
                            "කිලෝමීටර් අගය සහ ඡායාරූපය පරීක්ෂා කළෙමි."
                          )

                      }

                    </label>


                    <button

                      type="button"

                      disabled={

                        !confirmed ||

                        processing ||

                        loading ||

                        (
                          section === "start" &&
                          (
                            !hasStart ||
                            !request.start_photo_id
                          )
                        ) ||

                        (
                          section === "return" &&
                          (
                            !hasStart ||
                            !hasEnd ||
                            !request.start_photo_id ||
                            !request.end_photo_id ||
                            !Number.isFinite(distance) ||
                            distance < 0
                          )
                        )

                      }

                      style={{

                        ...styles.action,

                        opacity:
                          confirmed && !processing
                            ? 1
                            : 0.5,

                      }}

                      onClick={() =>

                        processRequest(

                          request,

                          section === "release"

                            ? "release"

                            : section === "start"

                            ? "verify_start"

                            : "verify_return"

                        )

                      }

                    >

                      {processing

                        ? t(
                            "Processing…",
                            "සකසමින්…"
                          )

                        : section === "release"

                        ? t(
                            "✓ Release Vehicle",
                            "✓ වාහනය පිටත් කරන්න"
                          )

                        : section === "start"

                        ? t(
                            "✓ Verify Starting Mileage",
                            "✓ ආරම්භක කිලෝමීටර් තහවුරු කරන්න"
                          )

                        : t(
                            "✓ Complete Trip",
                            "✓ ගමන අවසන් කරන්න"
                          )

                      }

                    </button>

                  </>

                )}

              </div>

            )}

          </div>

        );

      })}

    </div>

  );

}


const styles = {

  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 14,
    marginBottom: 22,
  },

  title: {
    fontSize: "clamp(28px,5vw,40px)",
    fontWeight: 800,
    color: "#102e43",
    margin: 0,
  },

  tag: {
    color: "#23617a",
    fontWeight: 800,
    fontSize: 12,
    letterSpacing: 1.5,
    marginBottom: 8,
  },

  grid: {
    display: "grid",
    gridTemplateColumns:
      "repeat(auto-fit,minmax(min(100%,155px),1fr))",
    gap: 14,
    marginBottom: 22,
  },

  tile: {
    padding: 20,
    borderRadius: 21,
    textAlign: "left",
    cursor: "pointer",
    fontSize: 15,
  },

  icon: {
    fontSize: 25,
  },

  count: {
    fontSize: 34,
    fontWeight: 800,
    margin: "8px 0",
  },

  search: {
    width: "100%",
    boxSizing: "border-box",
    padding: 16,
    borderRadius: 15,
    border: "1px solid #cbdce7",
    fontSize: 16,
    marginBottom: 20,
    background: "#ffffff",
    color: "#163b55",
  },

  card: {
    background: "#eff6fa",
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
  },

  id: {
    fontSize: 13,
    fontWeight: 800,
    color: "#24617e",
  },

  vehicle: {
    fontSize: 25,
    fontWeight: 800,
    margin: "8px 0",
    color: "#102e43",
  },

  badge: {
    padding: "9px 14px",
    borderRadius: 24,
    fontSize: 12,
    fontWeight: 700,
  },

  time: {
    background: "#dcebf6",
    padding: 14,
    borderRadius: 13,
    color: "#163f59",
    fontWeight: 700,
    marginTop: 16,
  },

  expanded: {
    marginTop: 18,
  },

  detailsGrid: {
    display: "grid",
    gridTemplateColumns:
      "repeat(auto-fit,minmax(min(100%,220px),1fr))",
    gap: 12,
  },

  detail: {
    background: "#ffffff",
    padding: 16,
    borderRadius: 14,
    color: "#163b55",
  },

  label: {
    fontSize: 13,
    color: "#547184",
    marginBottom: 7,
    fontWeight: 700,
  },

  mileage: {
    background: "#e8e5fc",
    color: "#443581",
    borderRadius: 18,
    padding: 20,
    marginTop: 15,
  },

  reading: {
    fontSize: 27,
    fontWeight: 800,
    margin: "10px 0",
  },

  distance: {
    background: "#d9f3e5",
    color: "#116143",
    borderRadius: 18,
    padding: 20,
    marginTop: 15,
  },

  photo: {
    display: "inline-block",
    background: "#ffffff",
    padding: "12px 16px",
    borderRadius: 12,
    color: "#184a6b",
    textDecoration: "none",
    fontWeight: 700,
  },

  action: {
    background: "#087b59",
    border: "none",
    color: "#ffffff",
    borderRadius: 15,
    padding: 17,
    fontSize: 16,
    fontWeight: 700,
    cursor: "pointer",
    width: "100%",
  },

  confirm: {
    display: "flex",
    alignItems: "center",
    gap: 12,
    margin: "20px 0",
    fontSize: 15,
    fontWeight: 600,
    color: "#163b55",
  },

  success: {
    padding: 18,
    background: "#dcf5e8",
    color: "#116140",
    borderRadius: 16,
    marginBottom: 18,
    fontWeight: 700,
  },

  error: {
    padding: 18,
    background: "#ffe7e7",
    color: "#a42d35",
    borderRadius: 16,
    marginBottom: 18,
    fontWeight: 700,
  },

  warning: {
    padding: 15,
    background: "#fff0d7",
    color: "#82520a",
    borderRadius: 14,
    marginTop: 12,
  },

  info: {
    padding: 18,
    background: "#dff3ee",
    color: "#135d48",
    borderRadius: 16,
    marginTop: 15,
    fontWeight: 700,
  },

  empty: {
    background: "#e4f3fb",
    color: "#19455e",
    padding: 25,
    borderRadius: 18,
    textAlign: "center",
    fontWeight: 700,
  },

};