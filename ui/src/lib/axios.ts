import { useAuthStore } from "@/store/useAuthStore";
import axios from "axios";
import { jwtDecode } from "jwt-decode";
import { redirect } from "next/navigation";

const api = axios.create({
  baseURL: process.env.BASE_URL || "http://localhost:3000/api",
  withCredentials: true,
});

api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;

      try {
        const { data } = await axios.post(
          `${process.env.NEXT_PUBLIC_BASE_URL}/auth/refresh`,
          {},
          { withCredentials: true },
        );
        const accessToken = data.accessToken;
        const decodedToken = jwtDecode<{ exp: number }>(accessToken);
        const expirationTimeInMs = decodedToken.exp * 1000;
        useAuthStore
          .getState()
          .setAuthData(data.accessToken, expirationTimeInMs);

        originalRequest.headers.Authorization = `Bearer ${data.accessToken}`;
        return api(originalRequest);
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      } catch (_) {
        useAuthStore.getState().logout();
        // await authService.logout();
        redirect("/login");
      }
    }
    return Promise.reject(error);
  },
);

export default api;