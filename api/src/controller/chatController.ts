import { Request, Response } from "express";
import { RoomSchema } from "../types/chat.types.js";
import { joinRoom as joinRoomService } from "../service/roomService.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const joinRoom = asyncHandler(async (req: Request, res: Response) => {
  const room = RoomSchema.parse(req.body);
  const joinedRoom = await joinRoomService(room);
  res
    .status(200)
    .json({ message: "Successfully joined room", room: joinedRoom });
});
