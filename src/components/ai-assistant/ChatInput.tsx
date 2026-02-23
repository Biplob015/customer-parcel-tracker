import { Mic, MicOff, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useSpeechToText } from "@/hooks/useSpeechToText";

interface ChatInputProps {
  input: string;
  setInput: (v: string) => void;
  isLoading: boolean;
  onSend: (text: string) => void;
}

export function ChatInput({ input, setInput, isLoading, onSend }: ChatInputProps) {
  const { isListening, isSupported: micSupported, startListening, stopListening } = useSpeechToText((text) => setInput(text));

  const submit = () => {
    if (isListening) stopListening();
    onSend(input);
  };

  return (
    <div className="p-3 border-t border-border">
      <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="flex gap-2">
        <Textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); } }}
          placeholder={isListening ? "🎤 শুনছি..." : "প্রশ্ন লিখুন..."}
          className={`min-h-[40px] max-h-[100px] resize-none text-sm ${isListening ? "border-destructive ring-1 ring-destructive" : ""}`}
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
        <Button type="submit" size="icon" disabled={!input.trim() || isLoading} className="shrink-0 bg-primary hover:bg-primary/90">
          <Send className="h-4 w-4" />
        </Button>
      </form>
    </div>
  );
}
