import { useState, useRef, useEffect, useCallback } from "react";
import { Bot, X, Send, Trash2, Sparkles, History, Plus, ChevronLeft, Mic, MicOff, Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import ReactMarkdown from "react-markdown";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { useSpeechToText } from "@/hooks/useSpeechToText";

type Msg = { role: "user" | "assistant"; content: string };
type Conversation = { id: string; title: string; created_at: string };

const CHAT_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/ai-assistant`;

const QUICK_PROMPTS = [
  "এই মাসের ফান্ড ফ্লো সামারি দাও",
  "কুরিয়ার নোটের রিপোর্ট দাও",
  "এই মাসের বেতন সামারি দাও",
];

export default function AIAssistant() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [speakingIndex, setSpeakingIndex] = useState<number | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const { isListening, isSupported: micSupported, startListening, stopListening } = useSpeechToText((text) => setInput(text));
  const { user } = useAuth();

  const ttsSupported = typeof window !== "undefined" && "speechSynthesis" in window;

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

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages, open]);

  // Load conversations list
  const loadConversations = useCallback(async () => {
    if (!user) return;
    const { data } = await supabase
      .from("ai_chat_conversations")
      .select("id, title, created_at")
      .eq("user_id", user.id)
      .order("updated_at", { ascending: false })
      .limit(20);
    if (data) setConversations(data);
  }, [user]);

  useEffect(() => { if (open) loadConversations(); }, [open, loadConversations]);

  // Load messages for a conversation
  const loadConversation = async (convId: string) => {
    const { data } = await supabase
      .from("ai_chat_messages")
      .select("role, content")
      .eq("conversation_id", convId)
      .order("created_at", { ascending: true });
    if (data) {
      setMessages(data as Msg[]);
      setConversationId(convId);
      setShowHistory(false);
    }
  };

  // Save a message to DB
  const saveMessage = async (convId: string, role: string, content: string) => {
    await supabase.from("ai_chat_messages").insert({ conversation_id: convId, role, content });
  };

  // Create new conversation
  const createConversation = async (firstMessage: string): Promise<string> => {
    const title = firstMessage.slice(0, 50) + (firstMessage.length > 50 ? "..." : "");
    const { data } = await supabase
      .from("ai_chat_conversations")
      .insert({ user_id: user!.id, title })
      .select("id")
      .single();
    return data!.id;
  };

  const startNewChat = () => {
    setMessages([]);
    setConversationId(null);
    setShowHistory(false);
  };

  const deleteConversation = async (convId: string) => {
    await supabase.from("ai_chat_conversations").delete().eq("id", convId);
    if (conversationId === convId) startNewChat();
    loadConversations();
  };

  const send = async (text: string) => {
    if (!text.trim() || isLoading) return;
    const userMsg: Msg = { role: "user", content: text.trim() };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setIsLoading(true);

    // Create or use existing conversation
    let convId = conversationId;
    if (!convId) {
      convId = await createConversation(text.trim());
      setConversationId(convId);
    }
    await saveMessage(convId, "user", text.trim());

    let assistantSoFar = "";
    try {
      const resp = await fetch(CHAT_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}`,
        },
        body: JSON.stringify({ messages: [...messages, userMsg] }),
      });

      if (!resp.ok || !resp.body) {
        const err = await resp.json().catch(() => ({ error: "সমস্যা হয়েছে" }));
        const errMsg = `❌ ${err.error || "সমস্যা হয়েছে"}`;
        setMessages((prev) => [...prev, { role: "assistant", content: errMsg }]);
        await saveMessage(convId, "assistant", errMsg);
        setIsLoading(false);
        return;
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let textBuffer = "";

      const upsertAssistant = (chunk: string) => {
        assistantSoFar += chunk;
        setMessages((prev) => {
          const last = prev[prev.length - 1];
          if (last?.role === "assistant") {
            return prev.map((m, i) => (i === prev.length - 1 ? { ...m, content: assistantSoFar } : m));
          }
          return [...prev, { role: "assistant", content: assistantSoFar }];
        });
      };

      let streamDone = false;
      while (!streamDone) {
        const { done, value } = await reader.read();
        if (done) break;
        textBuffer += decoder.decode(value, { stream: true });
        let newlineIndex: number;
        while ((newlineIndex = textBuffer.indexOf("\n")) !== -1) {
          let line = textBuffer.slice(0, newlineIndex);
          textBuffer = textBuffer.slice(newlineIndex + 1);
          if (line.endsWith("\r")) line = line.slice(0, -1);
          if (line.startsWith(":") || line.trim() === "") continue;
          if (!line.startsWith("data: ")) continue;
          const jsonStr = line.slice(6).trim();
          if (jsonStr === "[DONE]") { streamDone = true; break; }
          try {
            const parsed = JSON.parse(jsonStr);
            const content = parsed.choices?.[0]?.delta?.content as string | undefined;
            if (content) upsertAssistant(content);
          } catch {
            textBuffer = line + "\n" + textBuffer;
            break;
          }
        }
      }

      // Final flush
      if (textBuffer.trim()) {
        for (let raw of textBuffer.split("\n")) {
          if (!raw) continue;
          if (raw.endsWith("\r")) raw = raw.slice(0, -1);
          if (raw.startsWith(":") || raw.trim() === "") continue;
          if (!raw.startsWith("data: ")) continue;
          const jsonStr = raw.slice(6).trim();
          if (jsonStr === "[DONE]") continue;
          try {
            const parsed = JSON.parse(jsonStr);
            const content = parsed.choices?.[0]?.delta?.content as string | undefined;
            if (content) upsertAssistant(content);
          } catch { /* ignore */ }
        }
      }

      // Save complete assistant response
      if (assistantSoFar) {
        await saveMessage(convId, "assistant", assistantSoFar);
        await supabase.from("ai_chat_conversations").update({ updated_at: new Date().toISOString() }).eq("id", convId);
      }
    } catch (e) {
      console.error(e);
      const errMsg = "❌ নেটওয়ার্ক সমস্যা হয়েছে।";
      setMessages((prev) => [...prev, { role: "assistant", content: errMsg }]);
      await saveMessage(convId, "assistant", errMsg);
    }
    setIsLoading(false);
  };

  if (!user) return null;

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
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 bg-gradient-to-r from-indigo-500 to-purple-600 text-white">
            <div className="flex items-center gap-2">
              {showHistory && (
                <button onClick={() => setShowHistory(false)} className="p-1 rounded-lg hover:bg-white/20 transition">
                  <ChevronLeft className="h-4 w-4" />
                </button>
              )}
              <Bot className="h-5 w-5" />
              <span className="font-bold text-sm">{showHistory ? "চ্যাট হিস্ট্রি" : "Quick AI"}</span>
            </div>
            <div className="flex items-center gap-1">
              <button onClick={() => { setShowHistory(!showHistory); if (!showHistory) loadConversations(); }} className="p-1.5 rounded-lg hover:bg-white/20 transition" title="হিস্ট্রি">
                <History className="h-4 w-4" />
              </button>
              <button onClick={startNewChat} className="p-1.5 rounded-lg hover:bg-white/20 transition" title="নতুন চ্যাট">
                <Plus className="h-4 w-4" />
              </button>
              <button onClick={() => setOpen(false)} className="p-1.5 rounded-lg hover:bg-white/20 transition">
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* History View */}
          {showHistory ? (
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {conversations.length === 0 ? (
                <p className="text-center text-muted-foreground text-sm pt-8">কোনো চ্যাট হিস্ট্রি নেই</p>
              ) : (
                conversations.map((c) => (
                  <div key={c.id} className="flex items-center gap-2 p-2.5 rounded-lg border border-border hover:bg-accent transition cursor-pointer group" onClick={() => loadConversation(c.id)}>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate text-foreground">{c.title}</p>
                      <p className="text-xs text-muted-foreground">{new Date(c.created_at).toLocaleDateString("bn-BD")}</p>
                    </div>
                    <button
                      onClick={(e) => { e.stopPropagation(); deleteConversation(c.id); }}
                      className="p-1 rounded hover:bg-destructive/20 text-muted-foreground hover:text-destructive opacity-0 group-hover:opacity-100 transition"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          ) : (
            <>
              {/* Messages */}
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
                        <button key={p} onClick={() => send(p)} className="w-full text-left text-xs px-3 py-2 rounded-lg border border-border hover:bg-accent transition text-foreground">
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

              {/* Input */}
              <div className="p-3 border-t border-border">
                <form onSubmit={(e) => { e.preventDefault(); if (isListening) stopListening(); send(input); }} className="flex gap-2">
                  <Textarea
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); if (isListening) stopListening(); send(input); } }}
                    placeholder={isListening ? "🎤 শুনছি..." : "প্রশ্ন লিখুন..."}
                    className={`min-h-[40px] max-h-[100px] resize-none text-sm ${isListening ? "border-red-400 ring-1 ring-red-400" : ""}`}
                    rows={1}
                  />
                  {micSupported && (
                    <Button
                      type="button"
                      size="icon"
                      variant={isListening ? "destructive" : "outline"}
                      onClick={() => isListening ? stopListening() : startListening()}
                      className="shrink-0"
                      title={isListening ? "বন্ধ করুন" : "কথা বলুন"}
                    >
                      {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                    </Button>
                  )}
                  <Button type="submit" size="icon" disabled={!input.trim() || isLoading} className="shrink-0 bg-indigo-500 hover:bg-indigo-600">
                    <Send className="h-4 w-4" />
                  </Button>
                </form>
              </div>
            </>
          )}
        </div>
      )}
    </>
  );
}
