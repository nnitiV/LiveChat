import { Router } from "express";
import { getAttachmentUrl } from "../controller/storageController.js";

const storageRoutes = Router();

storageRoutes.post(`/rooms/:roomId/attachments/upload-urls`, getAttachmentUrl);

export default storageRoutes;