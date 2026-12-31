import React, {
  useEffect,
  useRef,
  useState,
} from "react";

import { supabase } from "./supabase.web";

import BookingCalendar from "./BookingCalendar.web";


function today() {

  const parts = new Intl.DateTimeFormat(

    "en-CA",

    {
      timeZone: "Asia/Colombo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }

  ).formatToParts(new Date());

  const get = type =>
    parts.find(part => part.type === type).value;

  return (
    get("year") +
    "-" +
    get("month") +
    "-" +
    get("day")
  );

}


function overlaps(booking, request) {

  return (

    booking.travel_date === request.travel_date &&

    booking.status !== "Completed" &&

    booking.start_time.slice(0, 5) <
      request.end_time.slice(0, 5) &&

    booking.end_time.slice(0, 5) >
      request.start_time.slice(0, 5)

  );

}


export default function VehicleAllocator({

  language = "en",

  calendarOnly = false,

  onCalendar,

}) {

  const t = (english, sinhala) =>
    language === "si" ? sinhala : english;


  const [requests, setRequests] = useState([]);

  const [vehicles, setVehicles] = useState([]);

  const [drivers, setDrivers] = useState([]);

  const [bookings, setBookings] = useState([]);

  const [date, setDate] = useState(today);

  const [loadedDate, setLoadedDate] =
    useState("");

  const [selectedId, setSelectedId] =
    useState("");

  const [vehicle, setVehicle] = useState("");

  const [driver, setDriver] = useState("");

  const [loading, setLoading] = useState(true);

  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");

  const [success, setSuccess] = useState("");

  const version = useRef(0);

  const lock = useRef(false);


  const selected = requests.find(
    request => request.request_id === selectedId
  );


  async function loadData(day) {

    const currentVersion = ++version.current;

    setLoading(true);

    setError("");

    setLoadedDate("");

    try {

      const { data, error } = await supabase.rpc(

        "vehicle_allocator_portal",

        {
          p_action: "list",
          p_request_id: null,
          p_vehicle: null,
          p_driver: null,
          p_date: day,
        }

      );

      if (currentVersion !== version.current) {
        return;
      }

      if (error) throw error;

      if (!data?.success) {
        throw new Error("Invalid response.");
      }

      setRequests(data.requests || []);

      setVehicles(data.vehicles || []);

      setDrivers(data.drivers || []);

      setBookings(data.bookings || []);

      setLoadedDate(day);

    } catch (err) {

      if (currentVersion !== version.current) {
        return;
      }

      console.error(
        "Allocator loading:",
        err.message
      );

      setBookings([]);

      setRequests([]);

      setVehicles([]);

      setDrivers([]);

      setError(

        t(
          "Unable to load allocation information.",
          "වාහන වෙන්කිරීමේ තොරතුරු ලබා ගැනීමට නොහැකි විය."
        )

      );

    } finally {

      if (currentVersion === version.current) {
        setLoading(false);
      }

    }

  }


  useEffect(() => {

    loadData(date);

    return () => {
      version.current += 1;
    };

  }, [date]);


  function selectRequest(request) {

    setSelectedId(request.request_id);

    setDate(request.travel_date);

    setVehicle("");

    setDriver("");

    setError("");

    setSuccess("");

  }


  const availableVehicles = selected

    ? vehicles.filter(item =>

        !bookings.some(booking =>

          booking.vehicle_number ===
            item.vehicle_number &&

          overlaps(booking, selected)

        )

      )

    : [];


  const availableDrivers = selected

    ? drivers.filter(item =>

        item.available &&

        !bookings.some(booking =>

          booking.driver_username ===
            item.username &&

          overlaps(booking, selected)

        )

      )

    : [];


  function changeVehicle(number) {

    setVehicle(number);

    const item = vehicles.find(
      vehicle =>
        vehicle.vehicle_number === number
    );

    const defaultDriver = availableDrivers.find(

      driver =>
        driver.username === item?.driver_username

    );

    setDriver(defaultDriver?.username || "");

  }


  async function allocate() {

    if (
      lock.current ||
      !selected ||
      loading ||
      saving
    ) {
      return;
    }

    if (!vehicle || !driver) {

      setError(

        t(
          "Please select a vehicle and driver.",
          "වාහනයක් සහ රියදුරෙකු තෝරන්න."
        )

      );

      return;

    }

    if (
      loadedDate !== selected.travel_date ||
      !availableVehicles.some(
        item => item.vehicle_number === vehicle
      ) ||
      !availableDrivers.some(
        item => item.username === driver
      )
    ) {

      setError(
        t(
          "Please refresh availability.",
          "ලබාගත හැකි තොරතුරු නැවත ලබාගන්න."
        )
      );

      return;

    }

    const confirmed = window.confirm(

      t(
        "Confirm this vehicle allocation?",
        "මෙම වාහන වෙන්කිරීම තහවුරු කරන්නද?"
      )

    );

    if (!confirmed) return;

    lock.current = true;

    setSaving(true);

    setError("");

    setSuccess("");

    try {

      const { data, error } = await supabase.rpc(

        "vehicle_allocator_portal",

        {
          p_action: "allocate",

          p_request_id: selected.request_id,

          p_vehicle: vehicle,

          p_driver: driver,

          p_date: selected.travel_date,
        }

      );

      if (error) throw error;

      if (!data?.success) {

        throw new Error(
          "Allocation could not be confirmed."
        );

      }

      setSuccess(

        t(
          "Vehicle allocated successfully. Forwarded for HR approval.",
          "වාහනය සාර්ථකව වෙන් කර HR අනුමැතිය සඳහා යොමු කරන ලදී."
        )

      );

      setSelectedId("");

      setVehicle("");

      setDriver("");

      await loadData(date);

    } catch (err) {

      console.error(
        "Allocation error:",
        err.message
      );

      setError(

        language === "si"

          ? "වාහනය වෙන් කිරීමට නොහැකි විය. ලබාගත හැකි තොරතුරු නැවත පරීක්ෂා කරන්න."

          : err.code === "P0001"

          ? err.message

          : "Unable to confirm allocation. Refresh and check the request."

      );

    } finally {

      lock.current = false;

      setSaving(false);

    }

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

            {calendarOnly

              ? t(
                  "Vehicle Booking Calendar",
                  "වාහන වෙන්කිරීම් දින දර්ශනය"
                )

              : t(
                  "Vehicle Allocator",
                  "වාහන වෙන් කිරීම"
                )

            }

          </h2>

        </div>

        <button

          type="button"

          className="secondary"

          disabled={loading || saving}

          onClick={() => {

            setVehicle("");

            setDriver("");

            setSuccess("");

            loadData(date);

          }}

        >

          {loading

            ? t("Loading…", "පූරණය වෙමින්…")

            : t("↻ Refresh", "↻ නැවත ලබාගන්න")

          }

        </button>

      </div>


      {error && (

        <div style={styles.error} role="alert">
          {error}
        </div>

      )}


      {success && (

        <div style={styles.success} role="status">
          ✓ {success}
        </div>

      )}


      {calendarOnly ? (

        <BookingCalendar

          language={language}

          date={date}

          setDate={setDate}

          drivers={drivers}

          bookings={bookings}

          loading={
            loading ||
            (!error && loadedDate !== date)
          }

        />

      ) : (

        <>

          <div style={styles.grid}>

            <div style={styles.summary}>

              <div style={styles.caption}>

                {t(
                  "PENDING ALLOCATIONS",
                  "වෙන් කිරීමට ඇති ඉල්ලීම්"
                )}

              </div>

              <div style={styles.number}>

                {loading ? "—" : requests.length}

              </div>

            </div>


            <button

              type="button"

              style={styles.calendar}

              onClick={onCalendar}

              disabled={saving}

            >

              <div style={{ fontSize: 29 }}>
                📅
              </div>

              <strong>

                {t(
                  "Vehicle Booking Calendar",
                  "වාහන වෙන්කිරීම් දින දර්ශනය"
                )}

              </strong>

              <div style={{ marginTop: 10 }}>

                {t(
                  "Daily & Weekly →",
                  "දෛනික සහ සතිපතා →"
                )}

              </div>

            </button>

          </div>


          {!loading &&
            !error &&
            requests.length === 0 && (

            <div style={styles.empty}>

              {t(
                "No requests awaiting allocation.",
                "වාහන වෙන් කිරීමට ඉල්ලීම් නොමැත."
              )}

            </div>

          )}


          {requests.map(request => (

            <div

              key={request.request_id}

              style={styles.card}

            >

              <div style={styles.requestHeader}>

                <div>

                  <div style={styles.id}>
                    {request.request_id}
                  </div>

                  <h3 style={styles.destination}>
                    {request.destination}
                  </h3>

                  <div>

                    {request.requisitioner_name}

                    {" · "}

                    {request.department}

                    {" · "}

                    {request.plant}

                  </div>

                </div>

                <div style={styles.badge}>

                  {t(
                    "Manager Approved",
                    "කළමනාකරු අනුමත කර ඇත"
                  )}

                </div>

              </div>


              <div style={styles.time}>

                📅 {request.travel_date}

                {"  ·  "}

                {request.start_time}

                {" – "}

                {request.end_time}

              </div>


              <p>

                <strong>

                  {t("Purpose", "අරමුණ")}

                  {" — "}

                </strong>

                {request.purpose}

              </p>


              {request.companions && (

                <p>

                  {t(
                    "Companions",
                    "සමඟ ගමන් කරන අය"
                  )}

                  {" — "}

                  {request.companions}

                </p>

              )}


              {selectedId !== request.request_id ? (

                <button

                  type="button"

                  className="primary"

                  disabled={saving || loading}

                  onClick={() =>
                    selectRequest(request)
                  }

                >

                  {t(
                    "Allocate Vehicle →",
                    "වාහනය වෙන් කරන්න →"
                  )}

                </button>

              ) : loading ||
                  loadedDate !== request.travel_date ? (

                <p>

                  {t(
                    "Checking availability…",
                    "ලබාගත හැකි තොරතුරු පරීක්ෂා කරමින්…"
                  )}

                </p>

              ) : (

                <div style={styles.form}>

                  <div className="field">

                    <label htmlFor="allocate-vehicle">

                      {t(
                        "Available Vehicles",
                        "ලබාගත හැකි වාහන"
                      )}

                    </label>

                    <select

                      id="allocate-vehicle"

                      value={vehicle}

                      disabled={saving}

                      onChange={event =>
                        changeVehicle(
                          event.target.value
                        )
                      }

                    >

                      <option value="">

                        {t(
                          "Select Vehicle",
                          "වාහනය තෝරන්න"
                        )}

                      </option>

                      {availableVehicles.map(item => (

                        <option

                          key={item.vehicle_number}

                          value={item.vehicle_number}

                        >

                          {item.vehicle_number}

                          {" — "}

                          {item.vehicle_type}

                        </option>

                      ))}

                    </select>

                  </div>


                  <div className="field">

                    <label htmlFor="allocate-driver">

                      {t(
                        "Available Drivers",
                        "ලබාගත හැකි රියදුරන්"
                      )}

                    </label>

                    <select

                      id="allocate-driver"

                      value={driver}

                      disabled={saving}

                      onChange={event =>
                        setDriver(
                          event.target.value
                        )
                      }

                    >

                      <option value="">

                        {t(
                          "Select Driver",
                          "රියදුරු තෝරන්න"
                        )}

                      </option>

                      {availableDrivers.map(item => (

                        <option

                          key={item.username}

                          value={item.username}

                        >

                          {item.driver_name}

                        </option>

                      ))}

                    </select>

                  </div>


                  {(
                    availableVehicles.length === 0 ||
                    availableDrivers.length === 0
                  ) && (

                    <div style={styles.warning}>

                      {t(
                        "No available vehicle or driver for the requested time.",
                        "ඉල්ලූ වේලාවට වාහනයක් හෝ රියදුරෙකු ලබාගත නොහැක."
                      )}

                    </div>

                  )}


                  <div style={styles.actions}>

                    <button

                      type="button"

                      className="primary"

                      disabled={
                        saving ||
                        !vehicle ||
                        !driver
                      }

                      onClick={allocate}

                    >

                      {saving

                        ? t(
                            "Allocating…",
                            "වෙන් කරමින්…"
                          )

                        : t(
                            "✓ Confirm Allocation",
                            "✓ වෙන්කිරීම තහවුරු කරන්න"
                          )

                      }

                    </button>


                    <button

                      type="button"

                      className="secondary"

                      disabled={saving}

                      onClick={() => {

                        setSelectedId("");

                        setDriver("");

                        setVehicle("");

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

          ))}

        </>

      )}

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

  title: {
    fontSize: "clamp(25px,5vw,38px)",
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
      "repeat(auto-fit,minmax(min(100%,260px),1fr))",
    gap: 16,
    marginBottom: 24,
  },

  summary: {
    background:
      "linear-gradient(120deg,#14577e,#263c70)",
    color: "#ffffff",
    padding: 25,
    borderRadius: 23,
  },

  caption: {
    fontSize: 13,
    fontWeight: 800,
    letterSpacing: 1.2,
  },

  number: {
    fontSize: 46,
    fontWeight: 800,
    marginTop: 10,
  },

  calendar: {
    background: "#dff3ee",
    border: "1px solid #c6e5dc",
    color: "#134d48",
    padding: 24,
    textAlign: "left",
    borderRadius: 23,
    fontSize: 18,
    cursor: "pointer",
  },

  card: {
    background: "#edf5fa",
    border: "1px solid #d5e3eb",
    padding: 22,
    borderRadius: 22,
    marginBottom: 18,
    overflowWrap: "anywhere",
  },

  requestHeader: {
    display: "flex",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 12,
    marginBottom: 15,
  },

  id: {
    color: "#24617e",
    fontWeight: 800,
    fontSize: 13,
  },

  destination: {
    fontSize: 23,
    margin: "8px 0",
    color: "#102e43",
  },

  badge: {
    background: "#d9f3e6",
    color: "#126344",
    fontWeight: 700,
    borderRadius: 24,
    padding: "9px 15px",
    fontSize: 13,
    alignSelf: "flex-start",
  },

  time: {
    background: "#dbeaf6",
    color: "#163e59",
    padding: 15,
    borderRadius: 13,
    fontWeight: 700,
  },

  form: {
    background: "#ffffff",
    padding: 18,
    borderRadius: 16,
    marginTop: 15,
  },

  actions: {
    display: "flex",
    flexWrap: "wrap",
    gap: 12,
    marginTop: 18,
  },

  success: {
    background: "#dcf5e8",
    color: "#116140",
    padding: 18,
    borderRadius: 16,
    marginBottom: 18,
    fontWeight: 700,
  },

  error: {
    background: "#ffe7e7",
    color: "#a42d35",
    padding: 18,
    borderRadius: 16,
    marginBottom: 18,
    fontWeight: 700,
  },

  warning: {
    background: "#fff0d7",
    color: "#865600",
    padding: 16,
    borderRadius: 14,
    marginTop: 14,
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