export type User = {
    id: string;
    email: string;
    username: string;
    password: string;
    status: "ONLINE" | "OFFLINE" | "AWAY" | "BUSY";
}