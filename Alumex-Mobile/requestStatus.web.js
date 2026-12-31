import { supabase } from "./supabase.web";

function mileage(value) {

  if (
    value === null ||
    value === undefined ||
    String(value).trim() === ""
  ) {
    return null;
  }

  const number = Number(value);

  return Number.isFinite(number)
    ? number
    : null;
}

function getStep(status) {

  const value = String(status || "")
    .trim()
    .toLowerCase();

  const stages = {

    "pending department manager": 0,

    "pending vehicle allocation": 1,

    "pending hr": 2,

    "pending hr manager": 2,

    "pending security": 3,

    "vehicle released": 4,

    "pending security start mileage verification": 5,

    "trip in progress": 6,

    "pending security verification": 7,

    "completed": 8,

    "rejected by department manager": -1,

    "rejected by hr": -1,

    "rejected by hr manager": -1,

  };

  return Object.prototype.hasOwnProperty.call(
    stages,
    value
  )
    ? stages[value]
    : null;
}

function convertRequest(row) {

  const status = String(row.status || "").trim();

  const step = getStep(status);

  const rejectedAt =
    step === -1
      ? status.toLowerCase().includes("hr")
        ? 2
        : 0
      : null;

  return {

    id: row.request_id,

    createdAt: row.created_at,

    requisitionerName:
      row.requisitioner_name || "",

    requisitionerEmail:
      row.requisitioner_email || "",

    department:
      row.department || "",

    plant:
      row.plant || "",

    destination:
      row.destination || "",

    purpose:
      row.purpose || "",

    companions:
      row.companions || "",

    duration:
      row.duration_minutes || "",

    date:
      row.travel_date || "",

    start:
      row.start_time || "",

    end:
      row.end_time || "",

    car:
      row.vehicle_number || "",

    driver:
      row.driver_name || "",

    status,

    step,

    rejectedAt,

    reason:
      row.rejection_reason || "",

    from:
      mileage(row.start_mileage),

    to:
      mileage(row.end_mileage),

    distance:
      mileage(row.distance_km),

    managerDecision:
      row.manager_decision || "",

    managerApprovedAt:
      row.manager_approved_at || "",

    hrDecision:
      row.hr_decision || "",

    hrApprovedAt:
      row.hr_approved_at || "",

    securityReleasedAt:
      row.security_released_at || "",

    updatedAt:
      row.updated_at || "",

    savedToSupabase: true,

  };
}

export async function getMyRequests(
  requestId = null
) {

  const { data, error } = await supabase.rpc(
    "get_my_vehicle_requests",
    {
      p_request_id: requestId
        ? requestId.trim()
        : null,
    }
  );

  if (error) {

    console.error(
      "Request status error:",
      error.message
    );

    throw new Error(
      "Unable to load vehicle requests. Please try again."
    );

  }

  if (!Array.isArray(data)) {

    throw new Error(
      "Invalid vehicle request information."
    );

  }

  return data.map(convertRequest);
}

export async function getRequestById(
  requestId
) {

  if (!requestId?.trim()) {

    throw new Error(
      "Please enter your request number."
    );

  }

  const requests = await getMyRequests(
    requestId
  );

  if (!requests.length) {

    throw new Error(
      "Request not found or you do not have permission to view it."
    );

  }

  return requests[0];
}