import { apiGet, apiPost } from './api';

// Normalise the session user so the UI always sees { id, name, email, role }.
const pickUser = (data) => data?.user || data?.data?.user || null;

export async function login(email, password) {
  const data = await apiPost('/auth/login.php', { email, password });
  return pickUser(data);
}

export async function logout() {
  return apiPost('/auth/logout.php', {});
}

// Used on app load to check the PHP session.
export async function getCurrentUser() {
  const data = await apiGet('/auth/me.php');
  return pickUser(data);
}
