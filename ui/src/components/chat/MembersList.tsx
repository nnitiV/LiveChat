import { useGlobalSocket } from "@/providers/SocketProvider";
import { rolePriority, Room, TargetUserForChatType } from "@/types/chat.type";
import { User } from "@/types/user.type";

type MembersListProps = {
    activeRoom: Room;
    user: User | null;
    setTargetUserForChat: (user: TargetUserForChatType) => void;
    updateRoom: (room: Room) => void;
    setActiveRoom: (room: Room) => void;
}

export default function MembersList({ activeRoom, user, setTargetUserForChat, updateRoom, setActiveRoom }: MembersListProps) {
    const socket = useGlobalSocket();
    const myRole =
    activeRoom?.members?.find((m) => m.userId === user?.id)?.role || "MEMBER";

  const kickUser = (userId: string) => {
    socket?.emit(
      "kick_user",
      user?.id,
      userId,
      activeRoom?.id,
      (response: Room | { error: string }) => {
        if ("error" in response) {
          alert(response.error);
          return;
        }
        updateRoom(response);
        if (activeRoom?.id === response.id) {
          setActiveRoom(response);
        }
      },
    );
  };
const promoteUser = (userId: string) => {
    socket?.emit("promote_user", userId, activeRoom?.id);
  };

  const demoteUser = (userId: string) => {
    socket?.emit("demote_user", userId, activeRoom?.id);
  };
  return (
    <ul className="max-h-64 overflow-y-auto">
      {activeRoom.members
        ?.slice()
        ?.sort((a, b) => {
          const roleA = rolePriority[a.role] || 4;
          const roleB = rolePriority[b.role] || 4;
          return roleA - roleB;
        })
        ?.map((member, index) => {
          const isMe = member.userId === user?.id;

          const canPromote = myRole === "OWNER" && member.role === "MEMBER";

          const canDemote =
            myRole === "OWNER" && member.role === "ADMIN" && !isMe;

          const canKick =
            (myRole === "OWNER" && !isMe) ||
            (myRole === "ADMIN" && member.role === "MEMBER");

          return (
            <li
              key={index}
              className="flex items-center justify-between p-3 hover:bg-orange-50/50 border-b border-gray-50 last:border-0 group"
            >
              {/* Clicking the member info triggers the private chat confirmation modal (if not yourself) */}
              <div
                className="flex flex-col cursor-pointer flex-1"
                onClick={() => {
                  if (isMe) return;
                  // Set the target user to open the modal
                  setTargetUserForChat({
                    id: member.userId,
                    username: member.user?.username || member.userId,
                  });
                }}
              >
                <span className="font-semibold text-sm text-gray-800 hover:text-orange-600 transition-colors">
                  {member.user?.username || member.userId}
                  {isMe && (
                    <span className="ml-1 text-gray-400 font-normal">
                      (You)
                    </span>
                  )}
                  <span
                    className={`inline-block ms-2 h-2.5 w-2.5 shrink-0 rounded-full ${
                      member.user?.status === "ONLINE"
                        ? "bg-emerald-500"
                        : "bg-rose-500"
                    }`}
                    title={
                      member.user?.status === "ONLINE" ? "Online" : "Offline"
                    }
                  />
                </span>

                {/* Status Dot */}

                {activeRoom.type !== "PRIVATE" && (
                  <span
                    className={`text-[10px] uppercase font-bold tracking-wide ${member.role === "OWNER" ? "text-red-600" : member.role === "ADMIN" ? "text-blue-600" : "text-orange-600"}`}
                  >
                    {member.role}
                  </span>
                )}
              </div>

              {/* Admin Actions */}
              {activeRoom.type !== "PRIVATE" && (
                <div className="hidden group-hover:flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  {canPromote && (
                    <button
                      className="p-1.5 text-blue-600 hover:bg-blue-100 rounded"
                      title="Promote to Admin"
                      onClick={() => promoteUser(member.userId)}
                    >
                      <svg
                        className="w-4 h-4"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M5 10l7-7m0 0l7 7m-7-7v18"
                        />
                      </svg>
                    </button>
                  )}

                  {canDemote && (
                    <button
                      className="p-1.5 text-amber-600 hover:bg-amber-100 rounded"
                      title="Demote to Member"
                      onClick={() => demoteUser(member.userId)}
                    >
                      <svg
                        className="w-4 h-4"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M19 14l-7 7m0 0l-7-7m7 7V3"
                        />
                      </svg>
                    </button>
                  )}

                  {canKick && (
                    <button
                      className="p-1.5 text-red-600 hover:bg-red-100 rounded"
                      title="Remove User"
                      onClick={() => kickUser(member.userId)}
                    >
                      <svg
                        className="w-4 h-4"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                        />
                      </svg>
                    </button>
                  )}
                </div>
              )}
            </li>
          );
        })}
    </ul>
  );
}
