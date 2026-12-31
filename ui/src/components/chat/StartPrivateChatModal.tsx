import { TargetUserForChatType } from "@/types/chat.type";
import MessageIcon from "../icons/MessageIcon";

type StartPrivateChatModalProps = {
    targetUserForChat: TargetUserForChatType | null;
    setTargetUserForChat: (user: TargetUserForChatType | null) => void;
    handleStartPrivateChat: () => void;
};

export default function StartPrivateChatModal({ targetUserForChat, setTargetUserForChat, handleStartPrivateChat }: StartPrivateChatModalProps) {
  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="max-h-[calc(100dvh-2rem)] w-full max-w-sm overflow-y-auto rounded-xl bg-white p-5 text-center shadow-2xl sm:p-6 flex flex-col gap-4">
        <div className="w-12 h-12 bg-orange-100 text-orange-600 rounded-full flex items-center justify-center mx-auto mb-1">
          <MessageIcon />
        </div>

        <div>
          <h3 className="font-bold text-gray-800 text-lg">
            Start Private Chat
          </h3>
          <p className="text-sm text-gray-500 mt-1">
            Do you want to open a direct message with{" "}
            <span className="font-semibold text-gray-700">
              {targetUserForChat?.username}
            </span>
            ?
          </p>
        </div>

        <div className="flex gap-3 justify-center mt-2">
          <button
            onClick={() => setTargetUserForChat(null)}
            className="flex-1 px-4 py-2.5 text-sm font-semibold text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-xl transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleStartPrivateChat}
            className="flex-1 px-4 py-2.5 text-sm font-semibold text-white bg-orange-600 hover:bg-orange-700 rounded-xl transition-colors shadow-sm"
          >
            Chat
          </button>
        </div>
      </div>
    </div>
  );
}
