import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Mail, Lock, User } from "lucide-react";
import logo from "@/assets/logo.png";
import { ThemeToggle } from "@/components/ThemeToggle";

const Auth = () => {
  const [mode, setMode] = useState<"login" | "signup" | "forgot">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      if (mode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        toast({
          title: "ইমেইল পাঠানো হয়েছে ✅",
          description: "পাসওয়ার্ড রিসেট লিংক আপনার ইমেইলে পাঠানো হয়েছে।",
        });
        setMode("login");
      } else if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        navigate("/notes");
      } else {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { name },
            emailRedirectTo: window.location.origin,
          },
        });
        if (error) throw error;
        toast({
          title: "অ্যাকাউন্ট তৈরি হয়েছে ✅",
          description: "ইমেইল ভেরিফাই করুন, তারপর লগইন করুন।",
        });
        setMode("login");
      }
    } catch (error: any) {
      toast({
        title: "সমস্যা হয়েছে",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen mesh-bg flex items-center justify-center p-4">
      <div className="fixed inset-0 overflow-hidden pointer-events-none z-0">
        <div className="absolute top-[-20%] left-[-10%] w-[500px] h-[500px] rounded-full bg-primary/[0.05] animate-blob" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[400px] h-[400px] rounded-full bg-accent/[0.05] animate-blob" style={{ animationDelay: "3s" }} />
      </div>

      <div className="absolute top-4 right-4 z-20">
        <ThemeToggle />
      </div>

      <Card className="w-full max-w-md glass-strong border-white/30 rounded-2xl relative z-10">
        <CardHeader className="text-center space-y-3">
          <div className="flex justify-center">
            <div className="relative">
              <img src={logo} alt="Quick-Shop" className="h-12 w-12 relative z-10" />
              <div className="absolute inset-0 bg-primary/20 rounded-full blur-lg" />
            </div>
          </div>
          <CardTitle className="gradient-text text-2xl">
            {mode === "login" ? "লগইন করুন" : mode === "signup" ? "অ্যাকাউন্ট তৈরি করুন" : "পাসওয়ার্ড রিসেট"}
          </CardTitle>
          <CardDescription>
            {mode === "forgot" ? "আপনার ইমেইল দিন, রিসেট লিংক পাঠানো হবে" : "কুরিয়ার নোট সিস্টেমে অ্যাক্সেস করতে লগইন করুন"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === "signup" && (
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">নাম</label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    type="text"
                    placeholder="আপনার নাম"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="pl-9 input-glow bg-white/50 border-white/40"
                    required
                  />
                </div>
              </div>
            )}
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">ইমেইল</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  type="email"
                  placeholder="email@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="pl-9 input-glow bg-white/50 border-white/40"
                  required
                />
              </div>
            </div>
            {mode !== "forgot" && (
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">পাসওয়ার্ড</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    type="password"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="pl-9 input-glow bg-white/50 border-white/40"
                    required
                    minLength={6}
                  />
                </div>
              </div>
            )}
            <Button type="submit" disabled={loading} className="w-full gradient-btn rounded-xl h-11">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : mode === "login" ? "লগইন" : mode === "signup" ? "সাইনআপ" : "রিসেট লিংক পাঠান"}
            </Button>
          </form>
          <div className="mt-4 text-center space-y-2">
            {mode === "login" && (
              <button type="button" onClick={() => setMode("forgot")} className="text-sm text-muted-foreground hover:text-primary hover:underline block w-full">
                পাসওয়ার্ড ভুলে গেছেন?
              </button>
            )}
            <button
              type="button"
              onClick={() => setMode(mode === "signup" ? "login" : mode === "forgot" ? "login" : "signup")}
              className="text-sm text-primary hover:underline"
            >
              {mode === "login" ? "অ্যাকাউন্ট নেই? সাইনআপ করুন" : "অ্যাকাউন্ট আছে? লগইন করুন"}
            </button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default Auth;
