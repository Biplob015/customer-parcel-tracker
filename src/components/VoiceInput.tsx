import { useCallback, useRef } from "react";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Mic, MicOff } from "lucide-react";
import { useSpeechToText } from "@/hooks/useSpeechToText";
import { cn } from "@/lib/utils";

interface VoiceInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  rows?: number;
  className?: string;
}

export function VoiceInput({ value, onChange, placeholder, rows = 3, className }: VoiceInputProps) {
  const baseTextRef = useRef("");

  const onResult = useCallback(
    (text: string) => {
      onChange(baseTextRef.current + text);
    },
    [onChange]
  );

  const { isListening, isSupported, startListening, stopListening } = useSpeechToText(onResult);

  const toggleListening = () => {
    if (isListening) {
      stopListening();
    } else {
      // Save current text so voice appends after it
      baseTextRef.current = value ? value + " " : "";
      startListening();
    }
  };

  return (
    <div className="relative">
      <Textarea
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={rows}
        className={cn(isListening && "ring-2 ring-destructive/50", className)}
      />
      {isSupported && (
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className={cn(
            "absolute bottom-2 right-2 h-8 w-8 rounded-full transition-all",
            isListening
              ? "bg-destructive text-destructive-foreground animate-pulse hover:bg-destructive/90"
              : "text-muted-foreground hover:text-primary hover:bg-primary/10"
          )}
          onClick={toggleListening}
          title={isListening ? "ভয়েস বন্ধ করুন" : "ভয়েস টাইপিং শুরু করুন"}
        >
          {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
        </Button>
      )}
    </div>
  );
}
