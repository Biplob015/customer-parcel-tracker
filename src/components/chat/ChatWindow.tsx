import { useState, useRef, useEffect } from "react";
import { Send, ArrowLeft, CheckCheck, Check, Paperclip, X, FileText, Download, Smile } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { ChatMessage, ChatUser, uploadChatFile } from "@/hooks/useChat";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { toast } from "@/hooks/use-toast";
import EmojiPicker, { EmojiClickData, Theme } from "emoji-picker-react";
import { useTheme } from "next-themes";

interface ChatWindowProps {
  currentUserId: string;
  otherUser: ChatUser;
  messages: ChatMessage[];
  onSend: (content: string, fileUrl?: string, fileName?: string, fileType?: string) => void;
  isSending: boolean;
  onBack: () => void;
}

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB
const ALLOWED_TYPES = [
  "image/jpeg", "image/png", "image/webp", "image/gif",
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "text/plain",
];

function isImageType(type: string) {
  return type.startsWith("image/");
}

function FilePreviewBubble({ url, name, type }: { url: string; name: string; type: string }) {
  if (isImageType(type)) {
    return (
      <a href={url} target="_blank" rel="noopener noreferrer" className="block">
        <img
          src={url}
          alt={name}
          className="max-w-[200px] max-h-[200px] rounded-xl object-cover border border-white/20 shadow-md hover:opacity-90 transition-opacity cursor-zoom-in"
          loading="lazy"
        />
        <p className="text-[10px] mt-1 opacity-70 truncate max-w-[200px]">{name}</p>
      </a>
    );
  }
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="flex items-center gap-2 bg-white/10 hover:bg-white/20 transition-colors rounded-xl px-3 py-2 max-w-[220px]"
    >
      <FileText className="h-5 w-5 flex-shrink-0 opacity-80" />
      <span className="text-xs truncate flex-1">{name}</span>
      <Download className="h-3.5 w-3.5 flex-shrink-0 opacity-70" />
    </a>
  );
}

export function ChatWindow({ currentUserId, otherUser, messages, onSend, isSending, onBack }: ChatWindowProps) {
  const [input, setInput] = useState("");
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [pendingPreviewUrl, setPendingPreviewUrl] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const emojiPickerRef = useRef<HTMLDivElement>(null);
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    inputRef.current?.focus();
  }, [otherUser]);

  // Cleanup object URL on unmount
  useEffect(() => {
    return () => {
      if (pendingPreviewUrl) URL.revokeObjectURL(pendingPreviewUrl);
    };
  }, [pendingPreviewUrl]);

  // Close emoji picker on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (emojiPickerRef.current && !emojiPickerRef.current.contains(e.target as Node)) {
        setShowEmojiPicker(false);
      }
    };
    if (showEmojiPicker) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [showEmojiPicker]);

  const handleEmojiClick = (emojiData: EmojiClickData) => {
    setInput((prev) => prev + emojiData.emoji);
    inputRef.current?.focus();
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > MAX_FILE_SIZE) {
      toast({ title: "ফাইল অনেক বড়", description: "সর্বোচ্চ ১০ MB ফাইল পাঠানো যাবে", variant: "destructive" });
      return;
    }
    if (!ALLOWED_TYPES.includes(file.type)) {
      toast({ title: "এই ফাইল টাইপ সাপোর্ট করে না", description: "ছবি, PDF বা টেক্সট ফাইল পাঠান", variant: "destructive" });
      return;
    }

    setPendingFile(file);
    if (isImageType(file.type)) {
      setPendingPreviewUrl(URL.createObjectURL(file));
    } else {
      setPendingPreviewUrl(null);
    }
    // Reset input
    e.target.value = "";
  };

  const removePendingFile = () => {
    if (pendingPreviewUrl) URL.revokeObjectURL(pendingPreviewUrl);
    setPendingFile(null);
    setPendingPreviewUrl(null);
  };

  const handleSend = async () => {
    const hasText = input.trim().length > 0;
    const hasFile = !!pendingFile;
    if ((!hasText && !hasFile) || isSending || isUploading) return;

    if (hasFile) {
      setIsUploading(true);
      try {
        const { url, name, type } = await uploadChatFile(pendingFile!, currentUserId);
        onSend(input.trim(), url, name, type);
        removePendingFile();
        setInput("");
      } catch (err) {
        toast({ title: "আপলোড ব্যর্থ হয়েছে", description: "আবার চেষ্টা করুন", variant: "destructive" });
      } finally {
        setIsUploading(false);
      }
    } else {
      onSend(input.trim());
      setInput("");
    }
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

  const isBusy = isSending || isUploading;

  return (
    <div className="flex flex-col h-full relative">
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
                      {/* File/Image attachment */}
                      {msg.file_url && msg.file_name && msg.file_type && (
                        <div className="mb-1.5">
                          <FilePreviewBubble url={msg.file_url} name={msg.file_name} type={msg.file_type} />
                        </div>
                      )}
                      {/* Text content (only if not just filename) */}
                      {msg.content && msg.content !== msg.file_name && (
                        <p className="break-words">{msg.content}</p>
                      )}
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

      {/* Pending file preview bar */}
      {pendingFile && (
        <div className="mx-3 mb-1 flex items-center gap-2 bg-muted/60 border border-border/40 rounded-xl px-3 py-2">
          {pendingPreviewUrl ? (
            <img src={pendingPreviewUrl} alt="preview" className="h-10 w-10 rounded-lg object-cover border border-border/30" />
          ) : (
            <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
              <FileText className="h-5 w-5 text-primary" />
            </div>
          )}
          <div className="flex-1 min-w-0">
            <p className="text-xs font-medium truncate text-foreground">{pendingFile.name}</p>
            <p className="text-[10px] text-muted-foreground">
              {(pendingFile.size / 1024).toFixed(0)} KB
            </p>
          </div>
          <button
            onClick={removePendingFile}
            className="p-1 rounded-full hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Input */}
      <div className="p-3 border-t border-border/50 bg-background/60 flex-shrink-0">
        {/* Hidden file input */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif,application/pdf,.doc,.docx,text/plain"
          className="hidden"
          onChange={handleFileSelect}
        />

        {/* Emoji Picker */}
        {showEmojiPicker && (
          <div ref={emojiPickerRef} className="absolute bottom-20 right-3 z-50 shadow-2xl rounded-2xl overflow-hidden border border-border/30">
            <EmojiPicker
              onEmojiClick={handleEmojiClick}
              theme={resolvedTheme === "dark" ? Theme.DARK : Theme.LIGHT}
              width={300}
              height={380}
              searchPlaceholder="Emoji খুঁজুন..."
              lazyLoadEmojis
            />
          </div>
        )}

        <div className="flex items-center gap-2 bg-muted/50 rounded-2xl px-3 py-1.5 border border-border/30 focus-within:border-primary/40 focus-within:bg-background transition-all">
          {/* Attachment button */}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isBusy}
            className="text-muted-foreground hover:text-primary transition-colors flex-shrink-0 disabled:opacity-40"
            title="ফাইল/ছবি যোগ করুন"
          >
            <Paperclip className="h-4 w-4" />
          </button>

          <input
            ref={inputRef}
            type="text"
            placeholder={pendingFile ? "ক্যাপশন লিখুন (ঐচ্ছিক)..." : "মেসেজ লিখুন..."}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={isBusy}
            className="flex-1 bg-transparent text-sm outline-none text-foreground placeholder:text-muted-foreground disabled:opacity-60"
          />

          {/* Emoji button */}
          <button
            type="button"
            onClick={() => setShowEmojiPicker((v) => !v)}
            disabled={isBusy}
            className={cn(
              "transition-colors flex-shrink-0 disabled:opacity-40",
              showEmojiPicker ? "text-primary" : "text-muted-foreground hover:text-primary"
            )}
            title="Emoji যোগ করুন"
          >
            <Smile className="h-4 w-4" />
          </button>

          <Button
            size="icon"
            onClick={handleSend}
            disabled={(!input.trim() && !pendingFile) || isBusy}
            className={cn(
              "h-8 w-8 rounded-full transition-all flex-shrink-0",
              (input.trim() || pendingFile) && !isBusy
                ? "bg-primary hover:bg-primary/90 text-primary-foreground shadow-md scale-100"
                : "bg-muted text-muted-foreground scale-90"
            )}
          >
            {isUploading ? (
              <div className="h-3.5 w-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" />
            ) : (
              <Send className="h-3.5 w-3.5" />
            )}
          </Button>
        </div>
        <p className="text-[10px] text-muted-foreground mt-1 px-2">
          ছবি, PDF, Word ফাইল পাঠানো যাবে (সর্বোচ্চ ১০ MB)
        </p>
      </div>
    </div>
  );
}
