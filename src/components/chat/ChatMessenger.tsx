import { useState, useEffect } from "react";
import { MessageCircle, X, ChevronLeft } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { useChat, ChatUser } from "@/hooks/useChat";
import { ChatWindow } from "./ChatWindow";

interface ChatMessengerProps {
  currentUserId: string;
  currentUserRole: string;
}

const getRoleLabel = (role: string) => {
  if (role === "rider_incharge") return "রাইডার ইনচার্জ";
  if (role === "admin") return "অ্যাডমিন";
  return "এমপ্লয়ি";
};

const getRoleBadgeClass = (role: string) => {
  if (role === "rider_incharge") return "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/20";
  if (role === "admin") return "bg-primary/10 text-primary border-primary/20";
  return "bg-muted text-muted-foreground border-border/40";
};

export function ChatMessenger({ currentUserId, currentUserRole }: ChatMessengerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  const {
    chatUsers,
    messages,
    unreadCounts,
    totalUnread,
    activeConversationUserId,
    setActiveConversationUserId,
    sendMessage,
    markAsRead,
  } = useChat(currentUserId, currentUserRole);

  useEffect(() => {
    setMounted(true);
  }, []);

  const activeUser = chatUsers.find((u) => u.id === activeConversationUserId) || null;

  const handleSelectUser = (user: ChatUser) => {
    setActiveConversationUserId(user.id);
    markAsRead(user.id);
  };

  const handleBack = () => {
    setActiveConversationUserId(null);
  };

  const handleSend = (content: string, fileUrl?: string, fileName?: string, fileType?: string) => {
    if (!activeConversationUserId) return;
    sendMessage.mutate({ content, receiverId: activeConversationUserId, fileUrl, fileName, fileType });
  };

  if (!mounted) return null;

  return (
    <>
      {/* Floating Button */}
      <div className="fixed bottom-6 right-6 z-50">
        <button
          onClick={() => setIsOpen((prev) => !prev)}
          className={cn(
            "relative h-14 w-14 rounded-full shadow-2xl transition-all duration-300 flex items-center justify-center",
            "bg-gradient-to-br from-primary to-primary/80",
            "hover:scale-110 active:scale-95",
            isOpen && "rotate-0 scale-95"
          )}
          aria-label="চ্যাট খুলুন"
        >
          <div className="absolute inset-0 rounded-full bg-primary/30 animate-ping opacity-60" />
          {isOpen ? (
            <X className="h-6 w-6 text-primary-foreground relative z-10" />
          ) : (
            <MessageCircle className="h-6 w-6 text-primary-foreground relative z-10" />
          )}
          {!isOpen && totalUnread > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[20px] h-5 rounded-full bg-destructive text-destructive-foreground text-[11px] font-bold flex items-center justify-center px-1 shadow-md z-20">
              {totalUnread > 99 ? "99+" : totalUnread}
            </span>
          )}
        </button>
      </div>

      {/* Messenger Popup */}
      <div
        className={cn(
          "fixed bottom-24 right-6 z-50 w-[360px] max-h-[520px] rounded-2xl shadow-2xl border border-border/40 overflow-hidden",
          "bg-background/95 backdrop-blur-xl",
          "transition-all duration-300 origin-bottom-right",
          isOpen
            ? "opacity-100 scale-100 translate-y-0"
            : "opacity-0 scale-90 translate-y-4 pointer-events-none"
        )}
        style={{ boxShadow: "0 25px 60px -12px rgba(0,0,0,0.35), 0 0 0 1px rgba(255,255,255,0.05)" }}
      >
        {/* Header */}
        <div className="relative flex items-center gap-3 px-4 py-3 bg-gradient-to-r from-primary to-primary/80 text-primary-foreground flex-shrink-0">
          {activeUser && (
            <button
              onClick={handleBack}
              className="p-1 rounded-full hover:bg-white/20 transition-colors"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          )}
          <div className="flex-1">
            <h3 className="font-bold text-sm">
              {activeUser ? activeUser.name : "💬 মেসেঞ্জার"}
            </h3>
            {!activeUser && (
              <p className="text-xs text-primary-foreground/70">
                {chatUsers.length > 0 ? `${chatUsers.length} জন অনলাইন` : "কেউ নেই"}
              </p>
            )}
          </div>
          {totalUnread > 0 && !activeUser && (
            <span className="bg-white/20 text-primary-foreground text-xs font-semibold px-2 py-0.5 rounded-full">
              {totalUnread} নতুন
            </span>
          )}
          <button
            onClick={() => setIsOpen(false)}
            className="p-1.5 rounded-full hover:bg-white/20 transition-colors ml-auto"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Content */}
        <div className="h-[420px] flex flex-col">
          {activeUser ? (
          <ChatWindow
              currentUserId={currentUserId}
              otherUser={activeUser}
              messages={messages}
              onSend={handleSend}
              isSending={sendMessage.isPending}
              onBack={handleBack}
            />
          ) : (
            <>
              {/* Search / User List */}
              {chatUsers.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full gap-3 text-center px-6">
                  <div className="text-4xl">👥</div>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    {currentUserRole === "employee"
                      ? "কোনো রাইডার ইনচার্জ নেই। আপনি শুধু রাইডার ইনচার্জকে মেসেজ করতে পারবেন।"
                      : "কোনো ইউজার পাওয়া যায়নি।"}
                  </p>
                </div>
              ) : (
                <ScrollArea className="flex-1">
                  <div className="p-2 space-y-1">
                    {chatUsers.map((user) => {
                      const unread = unreadCounts[user.id] || 0;
                      return (
                        <button
                          key={user.id}
                          onClick={() => handleSelectUser(user)}
                          className={cn(
                            "w-full flex items-center gap-3 p-3 rounded-xl transition-all duration-150 text-left group",
                            "hover:bg-primary/5 active:bg-primary/10",
                            unread > 0 && "bg-primary/5"
                          )}
                        >
                          <div className="relative flex-shrink-0">
                            <Avatar className="h-10 w-10 ring-2 ring-border/40 group-hover:ring-primary/30 transition-all">
                              <AvatarFallback className="bg-gradient-to-br from-primary/20 to-accent/20 text-primary font-bold">
                                {user.name.charAt(0).toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                            {unread > 0 && (
                              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] rounded-full bg-destructive text-destructive-foreground text-[10px] font-bold flex items-center justify-center px-0.5">
                                {unread}
                              </span>
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-1">
                              <p className={cn("font-medium text-sm truncate", unread > 0 ? "text-foreground" : "text-foreground/80")}>
                                {user.name}
                              </p>
                            </div>
                            <span className={cn(
                              "inline-flex items-center text-[10px] font-medium px-1.5 py-0.5 rounded-full border mt-0.5",
                              getRoleBadgeClass(user.role)
                            )}>
                              {getRoleLabel(user.role)}
                            </span>
                          </div>
                          {unread > 0 && (
                            <div className="w-2 h-2 rounded-full bg-primary animate-pulse flex-shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </ScrollArea>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
}
