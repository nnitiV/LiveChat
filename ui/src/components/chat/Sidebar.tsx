import { Room } from "@/types/chat.type";
import SidebarHeader from "./SidebarHeader";
import SidebarRoomActions from "./SidebarRoomActions";
import RoomList from "./RoomList";

type SidebarProps = {
  isSidebarOpen: boolean;
  setIsSidebarOpen: (isOpen: boolean) => void;
  getRoomDisplayName: (room: Room) => string;
  setIsIdCopied: (isCopied: boolean) => void;
  setIsMembersMenuOpen: (isOpen: boolean) => void;
  setIsSearchModalOpen: (isOpen: boolean) => void;
};

export default function Sidebar({
  isSidebarOpen,
  setIsSidebarOpen,
  getRoomDisplayName,
  setIsIdCopied,
  setIsMembersMenuOpen,
  setIsSearchModalOpen
}: SidebarProps) {
  return (
    <>
      {/* Mobile Overlay */}
      {isSidebarOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40 md:hidden"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      {/* Sidebar (Responsive Drawer) */}
      <aside
        className={`
        fixed inset-y-0 left-0 z-50 w-[min(18rem,88vw)] bg-orange-950 text-white shadow-xl md:w-72
        transform transition-transform duration-300 ease-in-out flex flex-col
        md:relative md:translate-x-0
        ${isSidebarOpen ? "translate-x-0" : "-translate-x-full"}
        `}
      >
        {/* Sidebar Header */}
        <SidebarHeader />

        {/* Room Actions */}
        <SidebarRoomActions setIsSearchModalOpen={setIsSearchModalOpen} />

        {/* Room List */}
        <RoomList
          setIsSidebarOpen={setIsSidebarOpen}
          setIsMembersMenuOpen={setIsMembersMenuOpen}
          setIsIdCopied={setIsIdCopied}
          getRoomDisplayName={getRoomDisplayName}
        />
      </aside>
    </>
  );
}
