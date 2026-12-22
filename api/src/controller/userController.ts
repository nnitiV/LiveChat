import { Response } from "express";
import { userService } from "../service/userService.js";
import { AuthRequest } from "../types/express.types.js";
import AppError from "../utils/AppError.js";

export const userController = {
  getUserById: async (req: AuthRequest, res: Response) => {
    const id = req.user?.id;
    if (!id) {
      throw new AppError("User context missing from request.", 401);
    }
    const user = await userService.getUserById(id);
    return res.status(200).json({ message: "User profile retrieved.", user });
  },
  savePushSubscription: async (req: AuthRequest, res: Response) => {
    try {
      // req.user is populated by your protect middleware
      const userId = req.user?.id;
      
      if (!userId) {
        throw new AppError("User context missing from request.", 401);
      }
      
      const subscription = req.body;
      
      await userService.savePushSubscription(userId, subscription);

      res.status(200).json({ success: true, message: "Subscription saved!" });
    } catch (error) {
      console.error("Failed to save push subscription:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  },
};
