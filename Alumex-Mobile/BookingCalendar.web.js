import React, { useState } from "react";


function addDays(date, days) {

  const result = new Date(
    date + "T12:00:00Z"
  );

  result.setUTCDate(
    result.getUTCDate() + days
  );

  return result.toISOString().slice(0, 10);
}


function minutes(time) {

  const parts = String(time).split(":");

  return Number(parts[0]) * 60 +
    Number(parts[1]);
}


function timeLabel(hour) {

  const number = hour % 12 || 12;

  return (
    number +
    ":00 " +
    (hour >= 12 ? "PM" : "AM")
  );
}


function bookingColour(status) {

  switch (status) {

    case "Pending HR":
    case "Pending HR Manager":

      return {
        background: "#e9e5ff",
        color: "#5038a3",
      };

    case "Pending Security":

      return {
        background: "#dceeff",
        color: "#185a94",
      };

    case "Vehicle Released":
    case "Trip In Progress":
    case "Pending Security Start Mileage Verification":

      return {
        background: "#d7f4e4",
        color: "#146442",
      };

    case "Pending Security Verification":

      return {
        background: "#ffe7c2",
        color: "#995309",
      };

    case "Completed":

      return {
        background: "#e5e9ed",
        color: "#53606c",
      };

    default:

      return {
        background: "#e6eff7",
        color: "#164667",
      };

  }

}


export default function BookingCalendar({

  date,

  setDate,

  drivers,

  bookings,

  language,

  loading,

}) {

  const [weekly, setWeekly] =
    useState(false);

  const [fullDay, setFullDay] =
    useState(false);


  const t = (english, sinhala) =>
    language === "si" ? sinhala : english;


  const days = Array.from(

    { length: weekly ? 7 : 1 },

    (_, index) => addDays(date, index)

  );


  const hours = Array.from(

    { length: fullDay ? 24 : 15 },

    (_, index) => index + (fullDay ? 0 : 6)

  );


  const columns = [...drivers];

  bookings.forEach(booking => {

    if (
      booking.driver_username &&
      !columns.some(
        driver =>
          driver.username ===
          booking.driver_username
      )
    ) {

      columns.push({

        username:
          booking.driver_username,

        driver_name:
          booking.driver_name ||
          booking.driver_username,

        available: false,

      });

    }

  });


  return (

    <div style={styles.container}>

      <div style={styles.tools}>

        <button

          type="button"

          className={
            !weekly ? "primary" : "secondary"
          }

          onClick={() => setWeekly(false)}

        >

          {t("Daily", "දෛනික")}

        </button>


        <button

          type="button"

          className={
            weekly ? "primary" : "secondary"
          }

          onClick={() => setWeekly(true)}

        >

          {t("Weekly", "සතිපතා")}

        </button>


        <button

          type="button"

          className="secondary"

          onClick={() =>
            setDate(
              addDays(date, weekly ? -7 : -1)
            )
          }

        >

          ←

        </button>


        <input

          type="date"

          value={date}

          style={styles.date}

          onChange={event => {

            if (event.target.value) {
              setDate(event.target.value);
            }

          }}

        />


        <button

          type="button"

          className="secondary"

          onClick={() =>
            setDate(
              addDays(date, weekly ? 7 : 1)
            )
          }

        >

          →

        </button>


        <button

          type="button"

          className="secondary"

          onClick={() =>
            setFullDay(previous => !previous)
          }

        >

          {fullDay

            ? t(
                "Working Hours",
                "වැඩ කරන වේලාවන්"
              )

            : t(
                "24 Hours",
                "පැය 24"
              )

          }

        </button>

      </div>


      <div style={styles.legend}>

        <span>
          🟣 {t("Pending HR", "HR අනුමැතිය")}
        </span>

        <span>
          🔵 {t("Security", "ආරක්ෂක අංශය")}
        </span>

        <span>
          🟢 {t("Released / Travelling", "ගමන් කරමින්")}
        </span>

        <span>
          🟠 {t("Return verification", "ආපසු පැමිණීම")}
        </span>

        <span>
          ⚪ {t("Completed", "සම්පූර්ණයි")}
        </span>

      </div>


      {loading ? (

        <p>
          {t(
            "Loading bookings…",
            "වෙන්කිරීම් ලබාගනිමින්…"
          )}
        </p>

      ) : columns.length === 0 ? (

        <p>
          {t(
            "No drivers registered.",
            "රියදුරන් ලියාපදිංචි කර නොමැත."
          )}
        </p>

      ) : (

        days.map(day => {

          const dailyBookings =
            bookings.filter(
              booking =>
                booking.travel_date === day
            );

          return (

            <div
              key={day}
              style={styles.day}
            >

              <h3 style={styles.heading}>

                {new Date(
                  day + "T12:00:00Z"
                ).toLocaleDateString(

                  language === "si"
                    ? "si-LK"
                    : "en-GB",

                  {
                    weekday: "long",
                    year: "numeric",
                    month: "long",
                    day: "numeric",
                    timeZone: "Asia/Colombo",
                  }

                )}

              </h3>


              <div style={styles.scroll}>

                <table style={styles.table}>

                  <thead>

                    <tr>

                      <th
                        style={{
                          ...styles.header,
                          left: 0,
                          zIndex: 4,
                        }}
                      >

                        {t("Time", "වේලාව")}

                      </th>

                      {columns.map(driver => (

                        <th

                          key={driver.username}

                          style={styles.header}

                        >

                          {driver.driver_name}

                          {!driver.available && (

                            <div
                              style={{
                                fontSize: 11,
                                marginTop: 5,
                                color: "#ffd49d",
                              }}
                            >

                              {t(
                                "Unavailable",
                                "ලබාගත නොහැක"
                              )}

                            </div>

                          )}

                        </th>

                      ))}

                    </tr>

                  </thead>


                  <tbody>

                    {hours.map(hour => (

                      <tr key={hour}>

                        <td style={styles.time}>

                          {timeLabel(hour)}

                        </td>


                        {columns.map(driver => {

                          const matches =
                            dailyBookings.filter(

                              booking =>

                                booking.driver_username ===
                                  driver.username &&

                                minutes(
                                  booking.start_time
                                ) < (hour + 1) * 60 &&

                                minutes(
                                  booking.end_time
                                ) > hour * 60

                            );

                          return (

                            <td

                              key={driver.username}

                              style={styles.cell}

                            >

                              {matches.length === 0

                                ? (

                                  <span
                                    style={styles.free}
                                  >

                                    {driver.available

                                      ? t(
                                          "Free",
                                          "හිස්"
                                        )

                                      : "—"

                                    }

                                  </span>

                                )

                                : matches.map(booking => (

                                  <div

                                    key={booking.request_id}

                                    style={{

                                      ...styles.booking,

                                      ...bookingColour(
                                        booking.status
                                      ),

                                    }}

                                  >

                                    <strong>
                                      {booking.vehicle_number}
                                    </strong>

                                    <div>
                                      {booking.destination}
                                    </div>

                                    <small>

                                      {booking.start_time}

                                      {" – "}

                                      {booking.end_time}

                                    </small>

                                    <div
                                      style={{
                                        fontSize: 10,
                                        marginTop: 4,
                                      }}
                                    >

                                      {booking.request_id}

                                    </div>

                                  </div>

                                ))

                              }

                            </td>

                          );

                        })}

                      </tr>

                    ))}

                  </tbody>

                </table>

              </div>

            </div>

          );

        })

      )}

    </div>

  );

}


const styles = {

  container: {
    minWidth: 0,
    maxWidth: "100%",
  },

  tools: {
    display: "flex",
    flexWrap: "wrap",
    gap: 10,
    alignItems: "center",
    marginBottom: 18,
  },

  date: {
    padding: 12,
    borderRadius: 12,
    border: "1px solid #cbdce6",
    fontSize: 16,
    background: "#ffffff",
    color: "#163b55",
  },

  legend: {
    display: "flex",
    flexWrap: "wrap",
    gap: 16,
    marginBottom: 20,
    fontSize: 13,
    color: "#36556a",
    fontWeight: 600,
  },

  day: {
    marginBottom: 28,
  },

  heading: {
    fontSize: 19,
    fontWeight: 800,
    color: "#123c58",
  },

  scroll: {
    overflowX: "auto",
    overflowY: "auto",
    maxHeight: "65vh",
    borderRadius: 18,
    border: "1px solid #d8e4ec",
  },

  table: {
    width: "100%",
    borderSpacing: 0,
    fontSize: 13,
    background: "#ffffff",
  },

  header: {
    position: "sticky",
    top: 0,
    zIndex: 2,
    background: "#143e5b",
    color: "#ffffff",
    padding: 16,
    minWidth: 155,
    textAlign: "center",
  },

  time: {
    position: "sticky",
    left: 0,
    zIndex: 1,
    background: "#eaf2f8",
    color: "#163b55",
    fontWeight: 700,
    padding: 12,
    minWidth: 100,
    borderBottom: "1px solid #dae5ed",
    whiteSpace: "nowrap",
  },

  cell: {
    minWidth: 160,
    padding: 6,
    textAlign: "center",
    verticalAlign: "middle",
    borderRight: "1px solid #e3ebf1",
    borderBottom: "1px solid #e3ebf1",
    height: 60,
  },

  booking: {
    padding: 10,
    marginBottom: 4,
    borderRadius: 10,
    lineHeight: 1.5,
    overflowWrap: "anywhere",
  },

  free: {
    color: "#829aa7",
    fontSize: 12,
  },

};