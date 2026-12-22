import { useMutation } from "@tanstack/react-query";
import { LoginCredentials, LoginResponse, RegisterCredentials, RegisterResponse } from "@/types/auth.type"
import { AxiosError } from "axios";
import { authService } from "@/services/authService";
import { useRouter } from "next/navigation";
import { ErrorResponsePayload } from "@/types/error.type";
import { jwtDecode } from "jwt-decode";
import { useAuthStore } from "@/store/useAuthStore";
import { useUserStore } from "@/store/useUserStore";

export function useLoginMutation() {
  const router = useRouter();
  const setAccessToken = useAuthStore((state) => state.setAuthData);
  const setUser = useUserStore(state => state.setUser);

  return useMutation<
    LoginResponse,
    AxiosError<ErrorResponsePayload>,
    LoginCredentials
  >({
    mutationFn: authService.login,
    onSuccess: (data: LoginResponse) => {
      const decodedToken = jwtDecode<{ exp: number }>(data.accessToken);
      const expirationTimestamp = decodedToken.exp * 1000;
      setAccessToken(data.accessToken, expirationTimestamp);
      setUser(data.user);
      router.push("/");
    },
  });
}

export function useRegisterMutation() {
  const router = useRouter();

  return useMutation<
    RegisterResponse,
    AxiosError<{ message: string }>,
    RegisterCredentials
  >({
    mutationFn: authService.register,
    onSuccess: () => {
      router.push("/login");
    },
    onError: (error) => {
      const serverMessage =
        error.response?.data?.message || "An error has occure";
      console.error("Backend Error:", serverMessage);
    },
  });
}

export function useLogoutMutation() {
  const router = useRouter();
  const logoutStore = useAuthStore((state) => state.logout);

  return useMutation<
    { message: string },
    AxiosError<{ message: string }>,
    void
  >({
    mutationFn: authService.logout,
    onSuccess: () => {
      logoutStore();
      window.cookieStore.delete("is_logged_in");
      router.push("/login");
    },
    onError: (error) => {
      const serverMessage =
        error.response?.data?.message || "An unknownn error has occurred.";
      console.error("Backend Error:", serverMessage);
    },
  });
}
