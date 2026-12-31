"use client";

import Button from "@/components/form/Button";
import DateInput from "@/components/form/DateInput";
import ErrorDiv from "@/components/form/ErrorDiv";
import TextInputDiv from "@/components/form/TextInputDiv";
import { useRegisterMutation } from "@/hooks/useAuthMutation";
import {
  getErrorMessage,
  isStrongPassword,
  isValidEmail,
} from "@/utils/validator";
import Link from "next/link";
import { useState } from "react";

export default function Register() {
  const [email, setEmail] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [dateOfBirth, setDateOfBirth] = useState<string>("");
  const [confirmPassword, setConfirmPassword] = useState<string>("");
  const [username, setUsername] = useState<string>("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [isLocalError, setIsLocalError] = useState<boolean>(false);
  const { mutate: register, isPending, isError, error } = useRegisterMutation();
  const errorMessage = getErrorMessage(error);

  const submitForm = (e: React.SubmitEvent) => {
    e.preventDefault();
    setIsLocalError(false);
    setLocalError(null);
    if (!email || !username || !password || !dateOfBirth || !confirmPassword) {
      setIsLocalError(true);
      setLocalError("Please, provide value for all fields.");
      return;
    }
    if (!isValidEmail(email)) {
      setIsLocalError(true);
      setLocalError("Please, provide a valid email.");
      return;
    }
    if (!isStrongPassword(password)) {
      setIsLocalError(true);
      setLocalError(
        "Please, provide a strong password (Bigger than 8 characters, lowercase, uppercase and a number).",
      );
      return;
    }
    if (password !== confirmPassword) {
      setIsLocalError(true);
      setLocalError("Passwords do not match. Please try again.");
      return;
    }
    register({ email, password, username, dateOfBirth });
  };
  return (
    <div className="mx-auto w-full max-w-2xl rounded-lg bg-white px-5 py-6 shadow-2xl sm:px-6 sm:py-8 md:w-2/5">
      <h1 className="text-center text-2xl font-bold mb-6">Register</h1>
      <ErrorDiv
        isError={isError || isLocalError}
        errorMessage={localError || errorMessage}
      />
      <form action="#" className="grid grid-cols-1 gap-5 sm:grid-cols-2" onSubmit={submitForm}>
        <TextInputDiv
          label="Email:"
          value={email}
          changeValue={setEmail}
          id="email"
          type="text"
        />
        <TextInputDiv
          label="Username:"
          value={username}
          changeValue={setUsername}
          id="username"
          type="text"
        />
        <DateInput
          label="Date of birth:"
          placeholder="dd/mm/yyyy"
          id="dateOfBirth"
          value={dateOfBirth}
          onChange={(e) => setDateOfBirth(e.target.value)}
          className="col-span-full mb-4 flex flex-col gap-2"
        />
        <TextInputDiv
          label="Password:"
          value={password}
          changeValue={setPassword}
          id="password"
          type="password"
        />
        <TextInputDiv
          label="Confirm Password:"
          value={confirmPassword}
          changeValue={setConfirmPassword}
          id="confirmPassword"
          type="password"
        />
        <Button disabled={isPending} text={isPending ? "Regitering..." : "Register"} className="col-span-full mt-5" />
      </form>
      <hr className="my-4" />
      <div className="text-center flex flex-col gap-2">
        <p>Already have an account?</p>
        <Link
          href="login"
          className="text-blue-500 cursor-pointer transition-all hover:underline"
        >
          Login
        </Link>
      </div>
    </div>
  );
}
