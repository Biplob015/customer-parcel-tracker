import { useEffect } from "react";
import { Sparkles } from "lucide-react";
import { useAIChat } from "@/hooks/useAIChat";
import { ChatHeader } from "@/components/ai-assistant/ChatHeader";
import { ChatHistory } from "@/components/ai-assistant/ChatHistory";
import { ChatMessages } from "@/components/ai-assistant/ChatMessages";
import { ChatInput } from "@/components/ai-assistant/ChatInput";
import { useState } from "react";

export default function AIAssistant() {
  const [open, setOpen] = useState(false);
  const {
    messages, input, setInput, isLoading, conversations, showHistory, setShowHistory,
    scrollRef, user, send, startNewChat, loadConversations, loadConversation, deleteConversation,
  } = useAIChat();

  useEffect(() => {
    if (open) loadConversations();
  }, [open, loadConversations]);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages, open, scrollRef]);

  if (!user) return null;

  const toggleHistory = () => {
    setShowHistory(!showHistory);
    if (!showHistory) loadConversations();
  };

  return (
    <>
      {!open && (
        <button
          onClick={() => setOpen(true)}
          className="fixed bottom-6 right-6 z-50 h-14 w-14 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 text-white shadow-xl hover:shadow-2xl hover:scale-105 transition-all flex items-center justify-center"
          aria-label="AI অ্যাসিস্ট্যান্ট"
        >
          <Sparkles className="h-6 w-6" />
        </button>
      )}

      {open && (
        <div className="fixed bottom-6 right-6 z-50 w-[380px] max-w-[calc(100vw-2rem)] h-[520px] max-h-[calc(100vh-3rem)] rounded-2xl border border-border bg-background shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-bottom-4 fade-in duration-300">
          <ChatHeader
            showHistory={showHistory}
            onToggleHistory={toggleHistory}
            onNewChat={startNewChat}
            onClose={() => setOpen(false)}
          />

          {showHistory ? (
            <ChatHistory
              conversations={conversations}
              onLoad={loadConversation}
              onDelete={deleteConversation}
            />
          ) : (
            <>
              <ChatMessages
                messages={messages}
                isLoading={isLoading}
                scrollRef={scrollRef}
                onSend={send}
              />
              <ChatInput
                input={input}
                setInput={setInput}
                isLoading={isLoading}
                onSend={send}
              />
            </>
          )}
        </div>
      )}
    </>
  );
}
