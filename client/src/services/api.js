import axios from "axios";
const api = axios.create({ baseURL: "/api" });
api.interceptors.request.use((c) => {
  const t = localStorage.getItem("vendora_token");
  if (t) c.headers.Authorization = `Bearer ${t}`;
  return c;
});
api.interceptors.response.use((r) => r, (e) => {
  if (e.response?.status === 401 && localStorage.getItem("vendora_token") && !e.config.url.includes("/auth/")) {
    localStorage.removeItem("vendora_token");
    window.location.href = "/login";
  }
  return Promise.reject(e);
});
export const errMsg = (e) => e.response?.data?.message || e.message || "Something went wrong";
export default api;
