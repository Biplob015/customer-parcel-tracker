import { useState, useRef, useEffect } from "react";
import { Send, ArrowLeft, CheckCheck, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { ChatMessage, ChatUser } from "@/hooks/useChat";
import { format } from "date-fns";
import { cn } from "@/lib/utils";

interface ChatWindowProps {
  currentUserId: string;
  otherUser: ChatUser;
  messages: ChatMessage[];
  onSend: (content: string) => void;
  isSending: boolean;
  onBack: () => void;
}

export function ChatWindow({ currentUserId, otherUser, messages, onSend, isSending, onBack }: ChatWindowProps) {
  const [input, setInput] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    inputRef.current?.focus();
  }, [otherUser]);

  const handleSend = () => {
    if (!input.trim() || isSending) return;
    onSend(input.trim());
    setInput("");
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const getRoleLabel = (role: string) => {
    if (role === "rider_incharge") return "রাইডার ইনচার্জ";
    if (role === "admin") return "অ্যাডমিন";
    return "এমপ্লয়ি";
  };

  return (
    <div className="flex flex-col h-full">
      {/* Chat Header */}
      <div className="flex items-center gap-3 p-3 border-b border-border/50 bg-gradient-to-r from-primary/5 to-accent/5 flex-shrink-0">
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 rounded-full hover:bg-primary/10"
          onClick={onBack}
        >
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <Avatar className="h-9 w-9 ring-2 ring-primary/20">
          <AvatarFallback className="bg-gradient-to-br from-primary/20 to-accent/20 text-primary font-bold text-sm">
            {otherUser.name.charAt(0).toUpperCase()}
          </AvatarFallback>
        </Avatar>
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-foreground text-sm truncate">{otherUser.name}</p>
          <p className="text-xs text-muted-foreground">{getRoleLabel(otherUser.role)}</p>
        </div>
        <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
      </div>

      {/* Messages */}
      <ScrollArea className="flex-1 px-3 py-2">
        {messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-40 gap-2">
            <div className="text-3xl">💬</div>
            <p className="text-xs text-muted-foreground text-center">কথোপকথন শুরু করুন</p>
          </div>
        ) : (
          <div className="space-y-1.5 pb-2">
            {messages.map((msg, idx) => {
              const isMine = msg.sender_id === currentUserId;
              const prevMsg = messages[idx - 1];
              const showTime = !prevMsg || 
                new Date(msg.created_at).getTime() - new Date(prevMsg.created_at).getTime() > 5 * 60 * 1000;

              return (
                <div key={msg.id}>
                  {showTime && (
                    <div className="flex justify-center my-2">
                      <span className="text-[10px] text-muted-foreground bg-muted/60 px-2 py-0.5 rounded-full">
                        {format(new Date(msg.created_at), "hh:mm a")}
                      </span>
                    </div>
                  )}
                  <div className={cn("flex", isMine ? "justify-end" : "justify-start")}>
                    <div
                      className={cn(
                        "max-w-[78%] px-3 py-2 rounded-2xl text-sm leading-relaxed shadow-sm",
                        isMine
                          ? "bg-gradient-to-br from-primary to-primary/80 text-primary-foreground rounded-br-sm"
                          : "bg-muted/80 text-foreground rounded-bl-sm border border-border/30"
                      )}
                    >
                      <p className="break-words">{msg.content}</p>
                      <div className={cn("flex items-center gap-0.5 mt-0.5", isMine ? "justify-end" : "justify-start")}>
                        <span className={cn("text-[10px]", isMine ? "text-primary-foreground/60" : "text-muted-foreground")}>
                          {format(new Date(msg.created_at), "hh:mm a")}
                        </span>
                        {isMine && (
                          msg.is_read
                            ? <CheckCheck className="h-3 w-3 text-primary-foreground/70" />
                            : <Check className="h-3 w-3 text-primary-foreground/50" />
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
            <div ref={bottomRef} />
          </div>
        )}
      </ScrollArea>

      {/* Input */}
      <div className="p-3 border-t border-border/50 bg-background/60 flex-shrink-0">
        <div className="flex items-center gap-2 bg-muted/50 rounded-2xl px-3 py-1.5 border border-border/30 focus-within:border-primary/40 focus-within:bg-background transition-all">
          <input
            ref={inputRef}
            type="text"
            placeholder="মেসেজ লিখুন..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            className="flex-1 bg-transparent text-sm outline-none text-foreground placeholder:text-muted-foreground"
          />
          <Button
            size="icon"
            onClick={handleSend}
            disabled={!input.trim() || isSending}
            className={cn(
              "h-8 w-8 rounded-full transition-all",
              input.trim()
                ? "bg-primary hover:bg-primary/90 text-primary-foreground shadow-md scale-100"
                : "bg-muted text-muted-foreground scale-90"
            )}
          >
            <Send className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </div>
  );
}
