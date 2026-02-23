import { Trash2 } from "lucide-react";
import type { Conversation } from "@/hooks/useAIChat";

interface ChatHistoryProps {
  conversations: Conversation[];
  onLoad: (id: string) => void;
  onDelete: (id: string) => void;
}

export function ChatHistory({ conversations, onLoad, onDelete }: ChatHistoryProps) {
  if (conversations.length === 0) {
    return <p className="text-center text-muted-foreground text-sm pt-8">কোনো চ্যাট হিস্ট্রি নেই</p>;
  }

  return (
    <div className="flex-1 overflow-y-auto p-3 space-y-2">
      {conversations.map((c) => (
        <div
          key={c.id}
          className="flex items-center gap-2 p-2.5 rounded-lg border border-border hover:bg-accent transition cursor-pointer group"
          onClick={() => onLoad(c.id)}
        >
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium truncate text-foreground">{c.title}</p>
            <p className="text-xs text-muted-foreground">{new Date(c.created_at).toLocaleDateString("bn-BD")}</p>
          </div>
          <button
            onClick={(e) => { e.stopPropagation(); onDelete(c.id); }}
            className="p-1 rounded hover:bg-destructive/20 text-muted-foreground hover:text-destructive opacity-0 group-hover:opacity-100 transition"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
