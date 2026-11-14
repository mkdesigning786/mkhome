export const API_BASE_URL = "https://iot.mkdesigning.in/api/v1";
export async function apiRequest(endpoint, options = {}) {
  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options
  });
  let data;
  try { data = await response.json(); } catch { throw new Error("Invalid server response"); }
  if (!response.ok) throw new Error(data.message || "Something went wrong");
  return data;
}