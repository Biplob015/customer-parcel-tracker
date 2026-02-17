import { useState } from "react";
import { Search, Shield, Package, Truck, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import logo from "@/assets/logo.png";

interface CourierResult {
  total: number;
  delivered: number;
  returned: number;
}

interface SearchResponse {
  pathao: CourierResult;
  steadfast: CourierResult;
  totalSummary: CourierResult;
}

const CourierSection = ({ title, data }: { title: string; data: CourierResult }) => {
  const successRate = data.total > 0 ? Math.round((data.delivered / data.total) * 100) : 0;
  return (
    <div className="space-y-3 p-4 rounded-lg border bg-card">
      <h4 className="font-semibold text-foreground">{title}</h4>
      <div className="grid grid-cols-3 gap-2 text-center">
        <div>
          <p className="text-2xl font-bold text-foreground">{data.total}</p>
          <p className="text-xs text-muted-foreground">মোট পার্সেল</p>
        </div>
        <div>
          <p className="text-2xl font-bold text-green-600">{data.delivered}</p>
          <p className="text-xs text-muted-foreground">ডেলিভারি</p>
        </div>
        <div>
          <p className="text-2xl font-bold text-red-500">{data.returned}</p>
          <p className="text-xs text-muted-foreground">রিটার্ন</p>
        </div>
      </div>
      <div className="space-y-1">
        <div className="flex justify-between text-sm">
          <span className="text-muted-foreground">সাকসেস রেট</span>
          <span className="font-medium text-foreground">{successRate}%</span>
        </div>
        <Progress value={successRate} className="h-2" />
      </div>
    </div>
  );
};

const Index = () => {
  const [phone, setPhone] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const { toast } = useToast();

  const mutation = useMutation({
    mutationFn: async (phoneNum: string) => {
      const { data, error } = await supabase.functions.invoke("courier-search", {
        body: { phone: phoneNum },
      });
      if (error) throw error;
      return data as SearchResponse;
    },
  });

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
    setDialogOpen(true);
    mutation.mutate(cleaned);
  };

  const result = mutation.data;
  const totalSuccessRate = result?.totalSummary.total
    ? Math.round((result.totalSummary.delivered / result.totalSummary.total) * 100)
    : 0;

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
                <Button
                  onClick={handleSearch}
                  size="lg"
                  className="h-12 px-8 text-base font-semibold"
                  disabled={mutation.isPending}
                >
                  {mutation.isPending ? <Loader2 className="h-5 w-5 animate-spin" /> : "সার্চ করুন"}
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

      {/* Results Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>সার্চ রেজাল্ট</DialogTitle>
            <DialogDescription>ফোন: {phone.replace(/\s|-/g, "")}</DialogDescription>
          </DialogHeader>

          {mutation.isPending ? (
            <div className="space-y-4">
              <Skeleton className="h-32 w-full" />
              <Skeleton className="h-32 w-full" />
              <Skeleton className="h-24 w-full" />
            </div>
          ) : mutation.isError ? (
            <div className="text-center py-6 text-destructive">
              <p className="font-medium">সমস্যা হয়েছে</p>
              <p className="text-sm text-muted-foreground mt-1">আবার চেষ্টা করুন</p>
            </div>
          ) : result ? (
            <div className="space-y-4">
              <CourierSection title="🚀 Pathao" data={result.pathao} />
              <CourierSection title="📦 Steadfast" data={result.steadfast} />

              {/* Total Summary */}
              <div className="p-4 rounded-lg border-2 border-primary bg-primary/5 space-y-3">
                <h4 className="font-bold text-foreground text-center">📊 মোট সারসংক্ষেপ</h4>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div>
                    <p className="text-3xl font-bold text-foreground">{result.totalSummary.total}</p>
                    <p className="text-xs text-muted-foreground">মোট পার্সেল</p>
                  </div>
                  <div>
                    <p className="text-3xl font-bold text-green-600">{result.totalSummary.delivered}</p>
                    <p className="text-xs text-muted-foreground">ডেলিভারি</p>
                  </div>
                  <div>
                    <p className="text-3xl font-bold text-red-500">{result.totalSummary.returned}</p>
                    <p className="text-xs text-muted-foreground">রিটার্ন</p>
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">সাকসেস রেট</span>
                    <span className="font-bold text-foreground">{totalSuccessRate}%</span>
                  </div>
                  <Progress value={totalSuccessRate} className="h-3" />
                </div>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Index;
