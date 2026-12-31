type SearchModalProps = {
    searchQuery: string;
    searchError: string | null;
    closeSearchModal: () => void;
    setSearchQuery: (query: string) => void;
    handleStartPrivateChat: () => void;
}

export default function SearchModal({
  searchQuery,
  searchError,
  closeSearchModal,
  setSearchQuery,
  handleStartPrivateChat,
}: SearchModalProps) {
  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
      <div className="max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-xl bg-white shadow-2xl animate-in fade-in zoom-in-95 duration-200">
        {/* Modal Header */}
        

        <div className="p-5 flex flex-col gap-4">
          <p className="text-sm text-gray-500">
            Enter the exact username or user ID to start a direct message.
          </p>

          <div>
            <input
              type="text"
              placeholder="Username or ID..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleStartPrivateChat();
              }}
              className={`w-full bg-gray-100 focus:bg-white focus:ring-2 rounded-lg px-4 py-3 outline-none transition-all text-gray-800 ${
                searchError
                  ? "border-red-500 focus:border-red-500 focus:ring-red-200 bg-red-50"
                  : "border-transparent focus:border-orange-500 focus:ring-orange-200"
              }`}
              autoFocus
            />
            {/* Error Display */}
            {searchError && (
              <p className="text-red-500 text-sm mt-1.5">{searchError}</p>
            )}
          </div>

          <div className="flex gap-3 justify-end mt-2">
            {/* Modal Cancel Button */}
            <button
              onClick={closeSearchModal}
              className="px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleStartPrivateChat}
              disabled={!searchQuery.trim()}
              className="bg-orange-600 hover:bg-orange-700 disabled:bg-gray-300 disabled:text-gray-500 text-white px-5 py-2 rounded-lg font-semibold transition-colors"
            >
              Start Chat
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
