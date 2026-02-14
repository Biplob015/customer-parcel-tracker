import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search, Shield, Package, Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import logo from "@/assets/logo.png";

const Index = () => {
  const [phone, setPhone] = useState("");
  const navigate = useNavigate();
  const { toast } = useToast();

  const validatePhone = (num: string) => /^01[3-9]\d{8}$/.test(num);

  const handleSearch = () => {
    const cleaned = phone.replace(/\s|-/g, "");
    if (!validatePhone(cleaned)) {
      toast({
        title: "ভুল ফোন নম্বর",
        description: "সঠিক বাংলাদেশি ফোন নম্বর দিন (01XXXXXXXXX)",
        variant: "destructive",
      });
      return;
    }
    navigate(`/results/${cleaned}`);
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b bg-gradient-to-r from-primary/10 to-primary/5">
        <div className="container mx-auto px-4 py-4 flex items-center gap-3">
          <img src={logo} alt="Quick-Shop" className="h-8 w-8" />
          <h1 className="text-xl font-bold text-foreground">Quick-Shop</h1>
        </div>
      </header>

      {/* Hero */}
      <main className="container mx-auto px-4 py-16 md:py-24">
        <div className="max-w-2xl mx-auto text-center space-y-8">
          <div className="space-y-4">
            <h2 className="text-3xl md:text-5xl font-bold text-foreground leading-tight">
              কাস্টমার হিস্টোরি যাচাই করুন
            </h2>
            <p className="text-lg text-muted-foreground">
              ফোন নম্বর দিয়ে Pathao ও Steadfast কুরিয়ারের পার্সেল হিস্টোরি দেখুন
            </p>
          </div>

          {/* Search */}
          <Card className="border-2 border-primary/20 shadow-lg">
            <CardContent className="p-6">
              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
                  <Input
                    type="tel"
                    placeholder="ফোন নম্বর লিখুন (01XXXXXXXXX)"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleSearch()}
                    className="pl-10 h-12 text-lg"
                    maxLength={11}
                  />
                </div>
                <Button onClick={handleSearch} size="lg" className="h-12 px-8 text-base font-semibold">
                  সার্চ করুন
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Features */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-8">
            <Card className="border shadow-sm">
              <CardContent className="flex flex-col items-center gap-2 p-6">
                <Package className="h-8 w-8 text-primary" />
                <span className="font-medium text-foreground">পার্সেল হিস্টোরি</span>
                <span className="text-sm text-muted-foreground text-center">সম্পূর্ণ ডেলিভারি রেকর্ড</span>
              </CardContent>
            </Card>
            <Card className="border shadow-sm">
              <CardContent className="flex flex-col items-center gap-2 p-6">
                <Shield className="h-8 w-8 text-primary" />
                <span className="font-medium text-foreground">ফ্রড চেক</span>
                <span className="text-sm text-muted-foreground text-center">প্রতারণার রিপোর্ট যাচাই</span>
              </CardContent>
            </Card>
            <Card className="border shadow-sm">
              <CardContent className="flex flex-col items-center gap-2 p-6">
                <Truck className="h-8 w-8 text-primary" />
                <span className="font-medium text-foreground">Pathao ও Steadfast</span>
                <span className="text-sm text-muted-foreground text-center">দুই কুরিয়ারের রিপোর্ট একসাথে</span>
              </CardContent>
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
};

export default Index;
