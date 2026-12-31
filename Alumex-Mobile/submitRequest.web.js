import { supabase } from "./supabase.web";

export async function saveVehicleRequest(
  form,
  submissionId
) {

  if (!form.department) {
    throw new Error("Please select a department.");
  }

  if (!form.plant) {
    throw new Error("Please select a plant.");
  }

  if (!form.destination?.trim()) {
    throw new Error("Please enter the destination.");
  }

  if (!form.purpose?.trim()) {
    throw new Error("Please enter the purpose.");
  }

  if (!form.date || !form.start || !form.end) {
    throw new Error("Please enter the travel date and times.");
  }

  if (form.end <= form.start) {
    throw new Error(
      "Return time must be after departure time."
    );
  }

  const { data, error } = await supabase.rpc(
    "submit_vehicle_request",
    {
      p_submission_id: submissionId,
      p_department: form.department,
      p_plant: form.plant,
      p_destination: form.destination.trim(),
      p_purpose: form.purpose.trim(),
      p_travel_date: form.date,
      p_start_time: form.start,
      p_end_time: form.end,
    }
  );

  if (error) {

    console.error(
      "Vehicle request error:",
      error.message
    );

    if (error.code === "P0001") {
      throw new Error(error.message);
    }

    throw new Error(
      "Unable to confirm submission. Please retry without changing the form."
    );
  }

  if (!data?.success || !data?.request_id) {
    throw new Error(
      "Request confirmation was not received. Please retry."
    );
  }

  return data;
}