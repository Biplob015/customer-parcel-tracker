import { useState, useEffect } from "react";
import { Search, Shield, Package, Truck, Loader2, CheckCircle2, XCircle, Phone, StickyNote } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import logo from "@/assets/logo.png";

const fetchCourierData = async (phoneNum: string) => {
  const { data, error } = await supabase.functions.invoke("courier-search", {
    body: { phone: phoneNum },
  });
  if (error) throw error;
  return data as SearchResponse;
};

interface CourierResult {
  total: number;
  delivered: number;
  returned: number;
}

interface BdCourierItem {
  name: string;
  logo: string;
  status: string;
  total_parcel?: number;
  success_parcel?: number;
  cancel_parcel?: number;
}

interface SearchResponse {
  pathao: CourierResult;
  steadfast: CourierResult;
  bdcourier: { couriers: BdCourierItem[] } | null;
  totalSummary: CourierResult;
}

const AnimatedNumber = ({ value, className }: { value: number; className?: string }) => (
  <span className={className}>{value}</span>
);

const CourierSection = ({ title, data, emoji, delay }: { title: string; data: CourierResult; emoji: string; delay: string }) => {
  const successRate = data.total > 0 ? Math.round((data.delivered / data.total) * 100) : 0;
  const rateColor = successRate >= 70 ? "text-success" : successRate >= 40 ? "text-warning" : "text-destructive";

  return (
    <div
      className="space-y-3 p-5 rounded-xl border bg-card shadow-sm hover:shadow-md transition-all duration-300 animate-fade-in"
      style={{ animationDelay: delay }}
    >
      <div className="flex items-center gap-2">
        <span className="text-xl">{emoji}</span>
        <h4 className="font-semibold text-foreground text-base">{title}</h4>
      </div>
      <div className="grid grid-cols-3 gap-3 text-center">
        <div className="p-2 rounded-lg bg-secondary/50">
          <AnimatedNumber value={data.total} className="text-2xl font-bold text-foreground block" />
          <p className="text-[11px] text-muted-foreground mt-0.5">মোট পার্সেল</p>
        </div>
        <div className="p-2 rounded-lg bg-success/10">
          <div className="flex items-center justify-center gap-1">
            <CheckCircle2 className="h-3.5 w-3.5 text-success" />
            <AnimatedNumber value={data.delivered} className="text-2xl font-bold text-success" />
          </div>
          <p className="text-[11px] text-muted-foreground mt-0.5">ডেলিভারি</p>
        </div>
        <div className="p-2 rounded-lg bg-destructive/10">
          <div className="flex items-center justify-center gap-1">
            <XCircle className="h-3.5 w-3.5 text-destructive" />
            <AnimatedNumber value={data.returned} className="text-2xl font-bold text-destructive" />
          </div>
          <p className="text-[11px] text-muted-foreground mt-0.5">রিটার্ন</p>
        </div>
      </div>
      <div className="space-y-1.5">
        <div className="flex justify-between text-sm">
          <span className="text-muted-foreground">সাকসেস রেট</span>
          <span className={`font-semibold ${rateColor}`}>{successRate}%</span>
        </div>
        <Progress value={successRate} className="h-2" />
      </div>
    </div>
  );
};

const LoadingSkeleton = () => (
  <div className="space-y-4">
    {[0, 1, 2].map((i) => (
      <div key={i} className="p-5 rounded-xl border space-y-3 animate-fade-in" style={{ animationDelay: `${i * 100}ms` }}>
        <Skeleton className="h-5 w-32" />
        <div className="grid grid-cols-3 gap-3">
          <Skeleton className="h-16 rounded-lg" />
          <Skeleton className="h-16 rounded-lg" />
          <Skeleton className="h-16 rounded-lg" />
        </div>
        <Skeleton className="h-2 w-full" />
      </div>
    ))}
  </div>
);

const Index = () => {
  const [phone, setPhone] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const { toast } = useToast();

  const [searchPhone, setSearchPhone] = useState<string | null>(null);
  const queryClient = useQueryClient();

  // Prefetch: 11 ডিজিট ভ্যালিড নম্বর হলেই ব্যাকগ্রাউন্ডে API কল শুরু
  useEffect(() => {
    const cleaned = phone.replace(/\s|-/g, "");
    if (/^01[3-9]\d{8}$/.test(cleaned)) {
      queryClient.prefetchQuery({
        queryKey: ["courier-search", cleaned],
        queryFn: () => fetchCourierData(cleaned),
        staleTime: 5 * 60 * 1000,
      });
    }
  }, [phone, queryClient]);

  const { data: result, isLoading, isError, refetch } = useQuery({
    queryKey: ["courier-search", searchPhone],
    queryFn: () => fetchCourierData(searchPhone!),
    enabled: !!searchPhone && dialogOpen,
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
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
    setSearchPhone(cleaned);
    setDialogOpen(true);
  };

  const totalSuccessRate = result?.totalSummary.total
    ? Math.round((result.totalSummary.delivered / result.totalSummary.total) * 100)
    : 0;
  const totalRateColor = totalSuccessRate >= 70 ? "text-success" : totalSuccessRate >= 40 ? "text-warning" : "text-destructive";

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b bg-gradient-to-r from-primary/10 to-primary/5">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img src={logo} alt="Quick-Shop" className="h-8 w-8" />
            <h1 className="text-xl font-bold text-foreground">Quick-Shop</h1>
          </div>
          <Link to="/notes">
            <Button variant="outline" size="sm" className="gap-1.5">
              <StickyNote className="h-4 w-4" /> কুরিয়ার নোট
            </Button>
          </Link>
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
                  disabled={isLoading}
                >
                  {isLoading ? <Loader2 className="h-5 w-5 animate-spin" /> : "সার্চ করুন"}
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Features */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-8">
            <Card className="border shadow-sm hover-scale">
              <CardContent className="flex flex-col items-center gap-2 p-6">
                <Package className="h-8 w-8 text-primary" />
                <span className="font-medium text-foreground">পার্সেল হিস্টোরি</span>
                <span className="text-sm text-muted-foreground text-center">সম্পূর্ণ ডেলিভারি রেকর্ড</span>
              </CardContent>
            </Card>
            <Card className="border shadow-sm hover-scale">
              <CardContent className="flex flex-col items-center gap-2 p-6">
                <Shield className="h-8 w-8 text-primary" />
                <span className="font-medium text-foreground">ফ্রড চেক</span>
                <span className="text-sm text-muted-foreground text-center">প্রতারণার রিপোর্ট যাচাই</span>
              </CardContent>
            </Card>
            <Card className="border shadow-sm hover-scale">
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
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto p-0 gap-0 rounded-2xl border-0 shadow-2xl">
          {/* Dialog Header with gradient */}
          <div className="bg-gradient-to-r from-primary to-primary/80 p-5 rounded-t-2xl">
            <DialogHeader>
              <DialogTitle className="text-primary-foreground text-lg">সার্চ রেজাল্ট</DialogTitle>
              <DialogDescription className="text-primary-foreground/80 flex items-center gap-1.5">
                <Phone className="h-3.5 w-3.5" />
                {phone.replace(/\s|-/g, "")}
              </DialogDescription>
            </DialogHeader>
          </div>

          <div className="p-5 space-y-4">
            {isLoading ? (
              <LoadingSkeleton />
            ) : isError ? (
              <div className="text-center py-8 animate-fade-in">
                <XCircle className="h-12 w-12 text-destructive mx-auto mb-3" />
                <p className="font-medium text-foreground">সমস্যা হয়েছে</p>
                <p className="text-sm text-muted-foreground mt-1">আবার চেষ্টা করুন</p>
                <Button
                  variant="outline"
                  className="mt-4"
                  onClick={() => refetch()}
                >
                  পুনরায় চেষ্টা
                </Button>
              </div>
            ) : result ? (
              <div className="space-y-4">
                <CourierSection title="Pathao" data={result.pathao} emoji="🚀" delay="0ms" />
                <CourierSection title="Steadfast" data={result.steadfast} emoji="📦" delay="100ms" />

                {/* BD Courier Data */}
                {result.bdcourier?.couriers && result.bdcourier.couriers.length > 0 && (
                  <div className="p-5 rounded-xl border bg-card shadow-sm animate-fade-in space-y-3" style={{ animationDelay: "150ms" }}>
                    <div className="flex items-center gap-2">
                      <span className="text-xl">🔍</span>
                      <h4 className="font-semibold text-foreground text-base">BD Courier Check</h4>
                    </div>
                    <div className="space-y-2">
                      {result.bdcourier.couriers.map((c, i) => (
                        <div key={i} className="flex items-center gap-3 p-2 rounded-lg bg-secondary/50">
                          {c.logo && <img src={c.logo} alt={c.name} className="h-6 w-6 rounded" />}
                          <span className="font-medium text-foreground text-sm">{c.name}</span>
                          <span className={`ml-auto text-xs font-semibold px-2 py-0.5 rounded-full ${c.status === 'active' ? 'bg-success/20 text-success' : 'bg-muted text-muted-foreground'}`}>
                            {c.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Total Summary - highlighted */}
                <div
                  className="p-5 rounded-xl border-2 border-primary/30 bg-gradient-to-br from-primary/5 to-primary/10 space-y-3 animate-fade-in shadow-sm"
                  style={{ animationDelay: "200ms" }}
                >
                  <h4 className="font-bold text-foreground text-center text-base flex items-center justify-center gap-2">
                    <span className="text-xl">📊</span> মোট সারসংক্ষেপ
                  </h4>
                  <div className="grid grid-cols-3 gap-3 text-center">
                    <div className="p-2.5 rounded-lg bg-background/80 shadow-sm">
                      <AnimatedNumber value={result.totalSummary.total} className="text-3xl font-bold text-foreground block" />
                      <p className="text-[11px] text-muted-foreground mt-0.5">মোট পার্সেল</p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-success/10 shadow-sm">
                      <div className="flex items-center justify-center gap-1">
                        <CheckCircle2 className="h-4 w-4 text-success" />
                        <AnimatedNumber value={result.totalSummary.delivered} className="text-3xl font-bold text-success" />
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-0.5">ডেলিভারি</p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-destructive/10 shadow-sm">
                      <div className="flex items-center justify-center gap-1">
                        <XCircle className="h-4 w-4 text-destructive" />
                        <AnimatedNumber value={result.totalSummary.returned} className="text-3xl font-bold text-destructive" />
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-0.5">রিটার্ন</p>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">সাকসেস রেট</span>
                      <span className={`font-bold ${totalRateColor}`}>{totalSuccessRate}%</span>
                    </div>
                    <Progress value={totalSuccessRate} className="h-3" />
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Index;
