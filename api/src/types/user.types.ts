import { z } from "zod";

export const RegisterUserSchema = z.object({
    email: z.string().email("Invalid email format."),
    username: z.string().min(2, "Username must be at least 3 characters."),
    password: z.string().min(6, "Password must be at least 6 characters."),
    dateOfBirth: z.string().refine((date) => !isNaN(Date.parse(date)), {
        message: "Invalid date format for date of birth.",
    }).transform(date => new Date(date))
});

export type RegisterUser = z.infer<typeof RegisterUserSchema>;

export const LoginUserSchema = z.object({
  login: z.string(),
  password: z.string().min(6, "Password must be at least 6 characters"),
  rememberMe: z.boolean().default(false),
  deviceId: z.string().min(1, "Device ID is required"), 
});

export type LoginUser = z.infer<typeof LoginUserSchema>;        

export const SubscriptionSchema = z.object({
  endpoint: z.string().url("Invalid URL format for endpoint."),
  keys: z.object({
    p256dh: z.string().min(1, "p256dh key is required."),
    auth: z.string().min(1, "auth key is required."),
  }),
});

export type Subscription = z.infer<typeof SubscriptionSchema>;