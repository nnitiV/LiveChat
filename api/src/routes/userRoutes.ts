import { Router } from "express";
import {userController} from "../controller/userController.js";

const userRoutes = Router();

userRoutes.get("/me", userController.getUserById);
userRoutes.post("/push/subscribe", userController.savePushSubscription);

export default userRoutes;