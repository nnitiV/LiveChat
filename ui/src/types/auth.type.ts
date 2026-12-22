import { User } from "./user.type";

export type LoginCredentials = {
  login: string;
  password: string;
  rememberMe: boolean;
  deviceId: string;
};

export type LoginResponse = {
  message: string;
  user: User;
  accessToken: string;
};


export type RegisterCredentials = {
  email: string;
  password: string;
  username: string;
  dateOfBirth: string;
}

export type RegisterResponse = {
  message: string;
  user: User;
}