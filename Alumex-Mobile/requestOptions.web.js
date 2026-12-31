import { supabase } from "./supabase.web";

export async function getRequestOptions() {
  const { data, error } = await supabase.rpc(
    "get_request_options"
  );

  if (error) {
    console.error("Request options error:", error.message);

    throw new Error(
      "Unable to load departments and plants. Please try again."
    );
  }

  if (
    !data ||
    !Array.isArray(data.departments) ||
    !Array.isArray(data.plants)
  ) {
    throw new Error(
      "Invalid department or plant information received."
    );
  }

  return {
    departments: data.departments,
    plants: data.plants,
  };
}