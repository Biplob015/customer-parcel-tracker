import { useState, useEffect, useCallback } from "react";
import { Search, Shield, Package, Truck, Loader2, CheckCircle2, XCircle, Phone, PackageSearch, Wallet, AlertTriangle } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useUserRole } from "@/hooks/useUserRole";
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
import { ThemeToggle } from "@/components/ThemeToggle";

const fetchCourierData = async (phoneNum: string) => {
  const { data, error } = await supabase.functions.invoke("courier-search", {
    body: { phone: phoneNum },
  });
  if (error) throw error;
  return data as SearchResponse;
};

// Generate possible valid BD numbers from wrong digit count
const generatePossibleNumbers = (input: string): string[] => {
  const cleaned = input.replace(/\s|-/g, "");
  const isValidBd = (n: string) => /^01[3-9]\d{8}$/.test(n);

  if (cleaned.length === 10) {
    // Add each digit 0-9 at each position, but smart: try prefix first
    const results: string[] = [];
    for (let d = 0; d <= 9; d++) {
      const candidate = d + cleaned;
      if (isValidBd(candidate)) results.push(candidate);
    }
    // Also try inserting at other positions
    for (let pos = 1; pos <= 10; pos++) {
      for (let d = 0; d <= 9; d++) {
        const candidate = cleaned.slice(0, pos) + d + cleaned.slice(pos);
        if (isValidBd(candidate) && !results.includes(candidate)) {
          results.push(candidate);
        }
      }
    }
    return results;
  }

  if (cleaned.length === 12) {
    // Remove each digit one at a time
    const results: string[] = [];
    for (let i = 0; i < 12; i++) {
      const candidate = cleaned.slice(0, i) + cleaned.slice(i + 1);
      if (isValidBd(candidate) && !results.includes(candidate)) {
        results.push(candidate);
      }
    }
    return results;
  }

  return [];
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
      className="space-y-3 p-5 rounded-xl glass card-hover animate-fade-in"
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
      <div key={i} className="p-5 rounded-xl glass space-y-3 animate-fade-in" style={{ animationDelay: `${i * 100}ms` }}>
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
  const { user } = useAuth();
  const { isAdmin } = useUserRole(user?.id);

  const [searchPhone, setSearchPhone] = useState<string | null>(null);
  const [bulkMode, setBulkMode] = useState(false);
  const [bulkNumbers, setBulkNumbers] = useState<string[]>([]);
  const [bulkResults, setBulkResults] = useState<Record<string, SearchResponse>>({});
  const [bulkLoading, setBulkLoading] = useState(false);
  const [bulkProgress, setBulkProgress] = useState(0);
  const queryClient = useQueryClient();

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
    enabled: !!searchPhone && dialogOpen && !bulkMode,
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
  });

  const validatePhone = (num: string) => /^01[3-9]\d{8}$/.test(num);

  const runBulkSearch = useCallback(async (numbers: string[]) => {
    setBulkLoading(true);
    setBulkProgress(0);
    setBulkResults({});
    const results: Record<string, SearchResponse> = {};

    // Search in batches of 3 for speed
    for (let i = 0; i < numbers.length; i += 3) {
      const batch = numbers.slice(i, i + 3);
      const batchResults = await Promise.allSettled(
        batch.map(async (num) => {
          const data = await fetchCourierData(num);
          return { num, data };
        })
      );
      for (const r of batchResults) {
        if (r.status === "fulfilled") {
          results[r.value.num] = r.value.data;
        }
      }
      setBulkResults({ ...results });
      setBulkProgress(Math.min(100, Math.round(((i + batch.length) / numbers.length) * 100)));
    }
    setBulkLoading(false);
  }, []);

  const handleSearch = () => {
    const cleaned = phone.replace(/\s|-/g, "");

    // Exact 11 digit valid number
    if (validatePhone(cleaned)) {
      setBulkMode(false);
      setSearchPhone(cleaned);
      setDialogOpen(true);
      return;
    }

    // 10 or 12 digit - generate possibilities
    if (cleaned.length === 10 || cleaned.length === 12) {
      const possibilities = generatePossibleNumbers(cleaned);
      if (possibilities.length > 0) {
        setBulkMode(true);
        setBulkNumbers(possibilities);
        setBulkResults({});
        setDialogOpen(true);
        runBulkSearch(possibilities);
        return;
      }
    }

    toast({
      title: "ভুল ফোন নম্বর",
      description: "সঠিক বাংলাদেশি ফোন নম্বর দিন (01XXXXXXXXX)",
      variant: "destructive",
    });
  };

  const totalSuccessRate = result?.totalSummary.total
    ? Math.round((result.totalSummary.delivered / result.totalSummary.total) * 100)
    : 0;
  const totalRateColor = totalSuccessRate >= 70 ? "text-success" : totalSuccessRate >= 40 ? "text-warning" : "text-destructive";

  return (
    <div className="min-h-screen mesh-bg">
      {/* Animated background blobs */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none z-0">
        <div className="absolute top-[-20%] left-[-10%] w-[500px] h-[500px] rounded-full bg-primary/[0.05] animate-blob" />
        <div className="absolute top-[20%] right-[-10%] w-[400px] h-[400px] rounded-full bg-accent/[0.05] animate-blob" style={{ animationDelay: "3s" }} />
        <div className="absolute bottom-[-10%] left-[30%] w-[450px] h-[450px] rounded-full bg-[hsla(330,80%,60%,0.04)] animate-blob" style={{ animationDelay: "6s" }} />
      </div>

      {/* Header */}
      <header className="sticky top-0 z-50 glass-strong border-b border-white/20">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="relative">
              <img src={logo} alt="Quick-Shop" className="h-9 w-9 relative z-10" />
              <div className="absolute inset-0 bg-primary/20 rounded-full blur-lg" />
            </div>
            <h1 className="text-xl font-bold gradient-text">Quick-Shop</h1>
          </div>
          <div className="flex items-center gap-2">
            <Link to={user ? "/notes" : "/auth"}>
              <Button variant="outline" size="sm" className="gap-2 glass border-primary/20 hover:border-primary/40 transition-all group">
                <div className="relative p-1 rounded-lg bg-gradient-to-br from-primary/20 to-accent/20 group-hover:from-primary/30 group-hover:to-accent/30 transition-all">
                  <PackageSearch className="h-3.5 w-3.5 text-primary" />
                </div>
                কুরিয়ার নোট
              </Button>
            </Link>
            {isAdmin && (
              <Link to="/fund-flow">
                <Button variant="outline" size="sm" className="gap-2 glass border-primary/20 hover:border-primary/40 transition-all group">
                  <div className="relative p-1 rounded-lg bg-gradient-to-br from-primary/20 to-accent/20 group-hover:from-primary/30 group-hover:to-accent/30 transition-all">
                    <Wallet className="h-3.5 w-3.5 text-primary" />
                  </div>
                  ফান্ড ফ্লো
                </Button>
              </Link>
            )}
            <ThemeToggle />
          </div>
        </div>
      </header>

      {/* Hero */}
      <main className="container mx-auto px-4 py-16 md:py-24 relative z-10">
        <div className="max-w-2xl mx-auto text-center space-y-8">
          <div className="space-y-4 animate-slide-up">
            <h2 className="text-3xl md:text-5xl font-bold leading-tight">
              <span className="gradient-text">কাস্টমার হিস্টোরি</span>
              <br />
              <span className="text-foreground">যাচাই করুন</span>
            </h2>
            <p className="text-lg text-muted-foreground">
              ফোন নম্বর দিয়ে Pathao ও Steadfast কুরিয়ারের পার্সেল হিস্টোরি দেখুন
            </p>
          </div>

          {/* Search */}
          <div className="animate-slide-up" style={{ animationDelay: "0.15s" }}>
            <Card className="glass-strong shadow-xl border-white/30">
              <CardContent className="p-6">
                <div className="flex flex-col sm:flex-row gap-3">
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
                    <Input
                      type="tel"
                      placeholder="ফোন নম্বর লিখুন (01XXXXXXXXX)"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); handleSearch(); } }}
                      className="pl-10 h-12 text-lg input-glow bg-white/50 dark:bg-white/5 border-white/40 dark:border-white/10"
                      maxLength={12}
                    />
                  </div>
                  <Button
                    onClick={handleSearch}
                    size="lg"
                    className="h-12 px-8 text-base font-semibold gradient-btn rounded-xl animate-pulse-glow"
                    disabled={isLoading}
                  >
                    {isLoading ? <Loader2 className="h-5 w-5 animate-spin" /> : "সার্চ করুন"}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Features */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-8">
            {[
              { icon: Package, title: "পার্সেল হিস্টোরি", desc: "সম্পূর্ণ ডেলিভারি রেকর্ড", delay: "0.25s" },
              { icon: Shield, title: "ফ্রড চেক", desc: "প্রতারণার রিপোর্ট যাচাই", delay: "0.35s" },
              { icon: Truck, title: "Pathao ও Steadfast", desc: "দুই কুরিয়ারের রিপোর্ট একসাথে", delay: "0.45s" },
            ].map(({ icon: Icon, title, desc, delay }) => (
              <Card key={title} className="glass card-hover border-white/30 animate-slide-up" style={{ animationDelay: delay }}>
                <CardContent className="flex flex-col items-center gap-3 p-6">
                  <div className="p-3 rounded-2xl bg-gradient-to-br from-primary/10 to-accent/10">
                    <Icon className="h-7 w-7 text-primary" />
                  </div>
                  <span className="font-semibold text-foreground">{title}</span>
                  <span className="text-sm text-muted-foreground text-center">{desc}</span>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </main>

      {/* Results Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto p-0 gap-0 rounded-2xl border-0 shadow-2xl glass-strong">
          {/* Dialog Header with gradient */}
          <div className="bg-gradient-to-r from-primary via-accent to-primary-glow p-5 rounded-t-2xl">
            <DialogHeader>
              <DialogTitle className="text-primary-foreground text-lg">
                {bulkMode ? "নম্বর কারেকশন সার্চ" : "সার্চ রেজাল্ট"}
              </DialogTitle>
              <DialogDescription className="text-primary-foreground/80 flex items-center gap-1.5">
                <Phone className="h-3.5 w-3.5" />
                {phone.replace(/\s|-/g, "")}
                {bulkMode && (
                  <span className="ml-2 bg-white/20 px-2 py-0.5 rounded-full text-xs">
                    {phone.replace(/\s|-/g, "").length} ডিজিট → {bulkNumbers.length}টি সম্ভাব্য নম্বর
                  </span>
                )}
              </DialogDescription>
            </DialogHeader>
          </div>

          <div className="p-5 space-y-4">
            {bulkMode ? (
              /* Bulk search mode */
              <div className="space-y-4">
                {bulkLoading && (
                  <div className="space-y-2 animate-fade-in">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-muted-foreground flex items-center gap-1.5">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        সার্চ চলছে...
                      </span>
                      <span className="font-semibold text-foreground">{bulkProgress}%</span>
                    </div>
                    <Progress value={bulkProgress} className="h-2" />
                  </div>
                )}

                {/* Show numbers with data */}
                {Object.entries(bulkResults)
                  .filter(([, res]) => res.totalSummary.total > 0)
                  .sort((a, b) => b[1].totalSummary.total - a[1].totalSummary.total)
                  .map(([num, res]) => {
                    const rate = res.totalSummary.total > 0 
                      ? Math.round((res.totalSummary.delivered / res.totalSummary.total) * 100) 
                      : 0;
                    const rateColor = rate >= 70 ? "text-success" : rate >= 40 ? "text-warning" : "text-destructive";
                    return (
                      <div key={num} className="p-4 rounded-xl glass animate-fade-in space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-bold text-foreground text-base">{num}</span>
                          <span className={`text-sm font-bold ${rateColor}`}>{rate}%</span>
                        </div>
                        <div className="grid grid-cols-3 gap-2 text-center">
                          <div className="p-2 rounded-lg bg-secondary/50">
                            <span className="text-lg font-bold text-foreground block">{res.totalSummary.total}</span>
                            <p className="text-[10px] text-muted-foreground">মোট</p>
                          </div>
                          <div className="p-2 rounded-lg bg-success/10">
                            <span className="text-lg font-bold text-success block">{res.totalSummary.delivered}</span>
                            <p className="text-[10px] text-muted-foreground">ডেলিভারি</p>
                          </div>
                          <div className="p-2 rounded-lg bg-destructive/10">
                            <span className="text-lg font-bold text-destructive block">{res.totalSummary.returned}</span>
                            <p className="text-[10px] text-muted-foreground">রিটার্ন</p>
                          </div>
                        </div>
                        <Progress value={rate} className="h-1.5" />
                        {/* Courier breakdown */}
                        <div className="flex gap-3 text-xs text-muted-foreground">
                          {res.pathao.total > 0 && <span>🚀 Pathao: {res.pathao.total}</span>}
                          {res.steadfast.total > 0 && <span>📦 Steadfast: {res.steadfast.total}</span>}
                        </div>
                      </div>
                    );
                  })}

                {/* No results found */}
                {!bulkLoading && Object.values(bulkResults).every(r => r.totalSummary.total === 0) && (
                  <div className="text-center py-8 animate-fade-in">
                    <AlertTriangle className="h-12 w-12 text-warning mx-auto mb-3" />
                    <p className="font-medium text-foreground">কোনো রেকর্ড পাওয়া যায়নি</p>
                    <p className="text-sm text-muted-foreground mt-1">
                      {bulkNumbers.length}টি সম্ভাব্য নম্বরে কোনো কুরিয়ার ডাটা নেই
                    </p>
                  </div>
                )}

                {/* Summary of checked numbers */}
                {!bulkLoading && (
                  <div className="p-3 rounded-lg bg-muted/50 text-xs text-muted-foreground">
                    <span className="font-semibold text-foreground">
                      {Object.values(bulkResults).filter(r => r.totalSummary.total > 0).length}
                    </span>
                    /{bulkNumbers.length}টি নম্বরে রেকর্ড পাওয়া গেছে
                  </div>
                )}
              </div>
            ) : (
              /* Normal single search mode */
              <>
                {isLoading ? (
                  <LoadingSkeleton />
                ) : isError ? (
                  <div className="text-center py-8 animate-fade-in">
                    <XCircle className="h-12 w-12 text-destructive mx-auto mb-3" />
                    <p className="font-medium text-foreground">সমস্যা হয়েছে</p>
                    <p className="text-sm text-muted-foreground mt-1">আবার চেষ্টা করুন</p>
                    <Button variant="outline" className="mt-4" onClick={() => refetch()}>
                      পুনরায় চেষ্টা
                    </Button>
                  </div>
                ) : result ? (
                  <div className="space-y-4">
                    <CourierSection title="Pathao" data={result.pathao} emoji="🚀" delay="0ms" />
                    <CourierSection title="Steadfast" data={result.steadfast} emoji="📦" delay="100ms" />
                    {result.bdcourier?.couriers && result.bdcourier.couriers.length > 0 && (
                      <div className="p-5 rounded-xl glass animate-fade-in space-y-3" style={{ animationDelay: "150ms" }}>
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
                    <div className="p-5 rounded-xl glass glow space-y-3 animate-fade-in" style={{ animationDelay: "200ms" }}>
                      <h4 className="font-bold text-foreground text-center text-base flex items-center justify-center gap-2">
                        <span className="text-xl">📊</span> <span className="gradient-text">মোট সারসংক্ষেপ</span>
                      </h4>
                      <div className="grid grid-cols-3 gap-3 text-center">
                        <div className="p-2.5 rounded-lg bg-white/50 shadow-sm">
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
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Index;
