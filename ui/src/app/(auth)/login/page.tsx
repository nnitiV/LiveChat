"use client";
import Button from "@/components/form/Button";
import CheckboxInput from "@/components/form/CheckboxInput";
import ErrorDiv from "@/components/form/ErrorDiv";
import TextInputDiv from "@/components/form/TextInputDiv";
import { useLoginMutation } from "@/hooks/useAuthMutation";
import { useDeviceId } from "@/hooks/useDeviceId";
import { getErrorMessage } from "@/utils/validator";
import Link from "next/link";
import { useState } from "react";

export default function Login() {
  const [login, setLogin] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [rememberMe, setRememberMe] = useState<boolean>(false);
  const { mutate: loginUser, isPending, isError, error} = useLoginMutation();
  const errorMessage = getErrorMessage(error);
  const deviceIdRef = useDeviceId();

  const submitForm = (e: React.SubmitEvent) => {
    e.preventDefault();
    const deviceId = deviceIdRef.current;
    loginUser({ login, password, rememberMe, deviceId });
  };
  return (
    <div className="mx-auto w-full max-w-lg rounded-lg bg-white px-5 py-6 shadow-2xl sm:px-6 sm:py-8 md:w-2/5">
      <h1 className="text-center text-2xl font-bold mb-6">Login</h1>
      <ErrorDiv isError={isError} errorMessage={errorMessage} />
      <form action="#" className="flex flex-col gap-5" onSubmit={submitForm}>
        <TextInputDiv
          label="Login:"
          value={login}
          changeValue={setLogin}
          id="email"
          type="text"
        />
        <TextInputDiv
          label="Password:"
          value={password}
          changeValue={setPassword}
          id="password"
          type="password"
        />
        <CheckboxInput
          label="Remember me"
          id="remember-me"
          checked={rememberMe}
          setChecked={setRememberMe}
          className="remember-me-container w-fit ps-1"
        />
        <Button
          text={isPending ? "Logging in..." : "Login"}
          className="mt-5"
          disabled={isPending}
        />
      </form>
      <hr className="my-4" />
      <div className="text-center flex flex-col gap-2">
        <p>Don&#39;t have an account?</p>
        <Link
          href="register"
          className="text-blue-500 cursor-pointer transition-all hover:underline"
        >
          Register
        </Link>
      </div>
    </div>
  );
}
