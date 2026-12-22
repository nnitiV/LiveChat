import { Prisma } from "@prisma/client";
import { prisma } from "../config/db.js";
import { RegisterUser } from "../types/user.types.js";

export const authRepository = {
  registerUser: async (data: RegisterUser, tx?: Prisma.TransactionClient) => {
  const client = tx || prisma;
    return await client.user.create({ data });
  },
};
