import { Bot, X, History, Plus, ChevronLeft } from "lucide-react";

interface ChatHeaderProps {
  showHistory: boolean;
  onToggleHistory: () => void;
  onNewChat: () => void;
  onClose: () => void;
}

export function ChatHeader({ showHistory, onToggleHistory, onNewChat, onClose }: ChatHeaderProps) {
  return (
    <div className="flex items-center justify-between px-4 py-3 bg-gradient-to-r from-indigo-500 to-purple-600 text-white">
      <div className="flex items-center gap-2">
        {showHistory && (
          <button onClick={onToggleHistory} className="p-1 rounded-lg hover:bg-white/20 transition">
            <ChevronLeft className="h-4 w-4" />
          </button>
        )}
        <Bot className="h-5 w-5" />
        <span className="font-bold text-sm">{showHistory ? "চ্যাট হিস্ট্রি" : "Quick AI"}</span>
      </div>
      <div className="flex items-center gap-1">
        <button onClick={onToggleHistory} className="p-1.5 rounded-lg hover:bg-white/20 transition" title="হিস্ট্রি">
          <History className="h-4 w-4" />
        </button>
        <button onClick={onNewChat} className="p-1.5 rounded-lg hover:bg-white/20 transition" title="নতুন চ্যাট">
          <Plus className="h-4 w-4" />
        </button>
        <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/20 transition">
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
