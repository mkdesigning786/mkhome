import { apiRequest } from "./api";

export async function getHomes() {
  return apiRequest("/homes/list.php");
}