import api from "@/lib/axios"
import { User } from "@/types/user.type";

export const userService = {
    getUserProfile: async (): Promise<User> => {
        const { data } = await api.get("/user/me");
        return data.user;
    },
    savePushSubscription: async (subscription: PushSubscription): Promise<void> => {
        await api.post("/user/push/subscribe", subscription);
    }
}