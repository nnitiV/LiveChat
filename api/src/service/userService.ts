import { UserStatus } from "@prisma/client";
import { userRepository } from "../repository/userRepository.js";
import { Subscription } from "../types/user.types.js";

export const userService = {
  getUserById: async (userId: string) => {
    return await userRepository.getUserById(userId);
  },

  getUserByEmail: async (email: string) => {
    return await userRepository.getUserByEmail(email);
  },

  getUserByUsername: async (username: string) => {
    return await userRepository.getUserByUsername(username);
  },
  
  updateUserStatus: async (userId: string, status: UserStatus) => {
    return await userRepository.updateUserStatus(userId, status);
  },

  savePushSubscription: async (userId: string, subscription: Subscription) => {
    // Validate the payload
    if (!subscription || !subscription.endpoint || !subscription.keys) {
      throw new Error("Invalid subscription payload");
    }
    // Save or update the subscription in the database
    return await userRepository.savePushSubscription(userId, subscription);
  }
};
