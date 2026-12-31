// Local rehearsal only. No production credentials or authorization in this model.
const stages = [
  "Department Manager",
  "Vehicle Allocator",
  "HR Manager",
  "Security",
  "Driver",
  "Security",
  "Driver",
  "Security",
];
const actions = [
  "Approve",
  "Allocate vehicle",
  "Approve",
  "Release vehicle",
  "Submit start reading",
  "Verify start reading",
  "Submit end reading",
  "Verify and close trip",
];
const fleet = [
  "Van 01 · Driver A",
  "Car 02 · Driver B",
  "Van 03 · Driver C",
  "Car 04 · Driver D",
  "Van 05 · Driver E",
  "Car 06 · Driver F",
];
function minutes(s) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(s))
    throw Error("Use 24-hour time, for example 09:30.");
  return Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
}
function create(form, seq) {
  const { date, start, end, department, destination, purpose } = form;
  const day = new Date(date + "T00:00:00Z");
  if (
    !/^\d{4}-\d\d-\d\d$/.test(date) ||
    isNaN(day.getTime()) ||
    day.toISOString().slice(0, 10) !== date
  )
    throw Error("Enter a valid date in YYYY-MM-DD format.");
  if (minutes(start) >= minutes(end))
    throw Error("Return must be after departure on the same day.");
  if (!destination.trim() || !purpose.trim() || !department)
    throw Error("Enter a destination, purpose and department.");
  return {
    date,
    start,
    end,
    department,
    destination: destination.trim(),
    purpose: purpose.trim(),
    step: 0,
    id: "DEMO-" + String(seq).padStart(3, "0"),
  };
}
function busy(rows, r, car) {
  return rows.some(
    (t) =>
      t.id !== r.id &&
      t.step >= 2 &&
      t.step < 8 &&
      t.car === car &&
      t.date === r.date &&
      t.start < r.end &&
      t.end > r.start,
  );
}
function advance(rows, r, input = {}, reject = false) {
  if (!stages[r.step]) throw Error("Trip already closed.");
  if (reject) {
    if (![0, 2].includes(r.step) || !input.reason?.trim())
      throw Error("Enter a reason for rejection.");
    return { ...r, step: -1, rejectedAt: r.step, reason: input.reason.trim() };
  }
  const next = { ...r, step: r.step + 1 };
  if (r.step === 1) {
    if (!fleet.includes(input.car) || busy(rows, r, input.car))
      throw Error("Select an available vehicle.");
    next.car = input.car;
  }
  if ([4, 6].includes(r.step)) {
    if (!/^\d{1,7}$/.test(input.km || ""))
      throw Error("Enter the odometer reading in whole kilometres.");
    const n = Number(input.km);
    if (r.step === 6 && n < r.from)
      throw Error("End reading cannot be below start reading.");
    next[r.step === 4 ? "from" : "to"] = n;
  }
  return next;
}
module.exports = { stages, actions, fleet, create, busy, advance };
