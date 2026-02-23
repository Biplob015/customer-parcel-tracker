import { useState, RefObject } from "react";
import { Sparkles, Volume2, VolumeX } from "lucide-react";
import ReactMarkdown from "react-markdown";
import type { Msg } from "@/hooks/useAIChat";

const QUICK_PROMPTS = [
  "এই মাসের ফান্ড ফ্লো সামারি দাও",
  "কুরিয়ার নোটের রিপোর্ট দাও",
  "এই মাসের বেতন সামারি দাও",
];

const ttsSupported = typeof window !== "undefined" && "speechSynthesis" in window;

interface ChatMessagesProps {
  messages: Msg[];
  isLoading: boolean;
  scrollRef: RefObject<HTMLDivElement>;
  onSend: (text: string) => void;
}

export function ChatMessages({ messages, isLoading, scrollRef, onSend }: ChatMessagesProps) {
  const [speakingIndex, setSpeakingIndex] = useState<number | null>(null);

  const speak = (text: string, index: number) => {
    if (speakingIndex === index) {
      window.speechSynthesis.cancel();
      setSpeakingIndex(null);
      return;
    }
    window.speechSynthesis.cancel();
    const stripped = text.replace(/[#*_`~>\-|]/g, "").replace(/\[.*?\]\(.*?\)/g, "");
    const utterance = new SpeechSynthesisUtterance(stripped);
    utterance.lang = "bn-BD";
    utterance.onend = () => setSpeakingIndex(null);
    utterance.onerror = () => setSpeakingIndex(null);
    setSpeakingIndex(index);
    window.speechSynthesis.speak(utterance);
  };

  return (
    <div ref={scrollRef} className="flex-1 overflow-y-auto p-3 space-y-3">
      {messages.length === 0 && (
        <div className="text-center pt-6 space-y-4">
          <div className="mx-auto h-12 w-12 rounded-full bg-gradient-to-br from-indigo-100 to-purple-100 dark:from-indigo-900/30 dark:to-purple-900/30 flex items-center justify-center">
            <Sparkles className="h-6 w-6 text-indigo-500" />
          </div>
          <div>
            <p className="font-semibold text-foreground text-sm">আসসালামু আলাইকুম! 👋</p>
            <p className="text-xs text-muted-foreground mt-1">আমি Quick AI, আপনার ব্যবসায়িক সহকারী।</p>
          </div>
          <div className="space-y-2">
            {QUICK_PROMPTS.map((p) => (
              <button key={p} onClick={() => onSend(p)} className="w-full text-left text-xs px-3 py-2 rounded-lg border border-border hover:bg-accent transition text-foreground">
                💡 {p}
              </button>
            ))}
          </div>
        </div>
      )}

      {messages.map((m, i) => (
        <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
          <div className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${m.role === "user" ? "bg-indigo-500 text-white rounded-br-md" : "bg-muted text-foreground rounded-bl-md"}`}>
            {m.role === "assistant" ? (
              <div className="prose prose-sm dark:prose-invert max-w-none [&>p]:m-0 [&>ul]:m-0 [&>ol]:m-0">
                <ReactMarkdown>{m.content}</ReactMarkdown>
                {ttsSupported && (
                  <button
                    onClick={() => speak(m.content, i)}
                    className="mt-1 p-1 rounded hover:bg-accent text-muted-foreground hover:text-foreground transition inline-flex items-center gap-1 text-xs"
                    title={speakingIndex === i ? "থামান" : "শুনুন"}
                  >
                    {speakingIndex === i ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                    <span>{speakingIndex === i ? "থামান" : "শুনুন"}</span>
                  </button>
                )}
              </div>
            ) : m.content}
          </div>
        </div>
      ))}

      {isLoading && messages[messages.length - 1]?.role !== "assistant" && (
        <div className="flex justify-start">
          <div className="bg-muted rounded-2xl rounded-bl-md px-4 py-2">
            <div className="flex gap-1">
              <span className="h-2 w-2 bg-indigo-400 rounded-full animate-bounce [animation-delay:0ms]" />
              <span className="h-2 w-2 bg-indigo-400 rounded-full animate-bounce [animation-delay:150ms]" />
              <span className="h-2 w-2 bg-indigo-400 rounded-full animate-bounce [animation-delay:300ms]" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
