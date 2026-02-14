import { useParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Shield, Package, CheckCircle, XCircle, Clock, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";

interface CourierResult {
  total: number;
  delivered: number;
  returned: number;
}

interface SearchResponse {
  pathao: CourierResult;
  steadfast: CourierResult;
  redx: CourierResult;
  totalSummary: CourierResult;
}

const fetchResults = async (phone: string): Promise<SearchResponse> => {
  const { data, error } = await supabase.functions.invoke("courier-search", {
    body: { phone },
  });
  if (error) throw new Error(error.message || "সার্চ ব্যর্থ হয়েছে");
  return data;
};

const SummaryCards = ({ data, label }: { data: CourierResult; label?: string }) => (
  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
    <Card>
      <CardContent className="p-4 text-center">
        <Package className="h-5 w-5 mx-auto text-primary mb-1" />
        <p className="text-2xl font-bold">{data.total}</p>
        <p className="text-xs text-muted-foreground">মোট পার্সেল</p>
      </CardContent>
    </Card>
    <Card>
      <CardContent className="p-4 text-center">
        <CheckCircle className="h-5 w-5 mx-auto text-green-600 mb-1" />
        <p className="text-2xl font-bold">{data.delivered}</p>
        <p className="text-xs text-muted-foreground">ডেলিভারি</p>
      </CardContent>
    </Card>
    <Card>
      <CardContent className="p-4 text-center">
        <XCircle className="h-5 w-5 mx-auto text-destructive mb-1" />
        <p className="text-2xl font-bold">{data.returned}</p>
        <p className="text-xs text-muted-foreground">রিটার্ন/ক্যান্সেল</p>
      </CardContent>
    </Card>
    <Card>
      <CardContent className="p-4 text-center">
        <Clock className="h-5 w-5 mx-auto text-muted-foreground mb-1" />
        <p className="text-2xl font-bold">
          {data.total > 0 ? Math.round((data.delivered / data.total) * 100) : 0}%
        </p>
        <p className="text-xs text-muted-foreground">সাকসেস রেট</p>
      </CardContent>
    </Card>
  </div>
);

const LoadingSkeleton = () => (
  <div className="space-y-4">
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
      {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-24" />)}
    </div>
    <Skeleton className="h-40" />
  </div>
);

const Results = () => {
  const { phone } = useParams<{ phone: string }>();
  const navigate = useNavigate();

  const { data, isLoading, error } = useQuery({
    queryKey: ["courier-search", phone],
    queryFn: () => fetchResults(phone!),
    enabled: !!phone,
    retry: 1,
  });

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="container mx-auto px-4 py-4 flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => navigate("/")}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <Shield className="h-6 w-6 text-primary" />
          <h1 className="text-lg font-bold text-foreground">কুরিয়ার চেকার</h1>
          <span className="ml-auto text-sm text-muted-foreground font-mono">{phone}</span>
        </div>
      </header>

      <main className="container mx-auto px-4 py-6 max-w-4xl space-y-6">
        {error && (
          <Card className="border-destructive">
            <CardContent className="p-6 text-center text-destructive">
              <AlertTriangle className="h-8 w-8 mx-auto mb-2" />
              <p className="font-medium">ত্রুটি হয়েছে</p>
              <p className="text-sm">{(error as Error).message}</p>
              <Button variant="outline" className="mt-4" onClick={() => navigate("/")}>
                আবার সার্চ করুন
              </Button>
            </CardContent>
          </Card>
        )}

        {isLoading && <LoadingSkeleton />}

        {data && (
          <>
            {/* Total Summary */}
            {data.totalSummary && data.totalSummary.total > 0 && (
              <div>
                <h2 className="text-lg font-semibold mb-3 text-foreground">সর্বমোট সামারি</h2>
                <SummaryCards data={data.totalSummary} />
              </div>
            )}

            {/* Courier Tabs */}
            <Tabs defaultValue="pathao">
              <TabsList className="w-full">
                <TabsTrigger value="pathao" className="flex-1">Pathao ({data.pathao?.total || 0})</TabsTrigger>
                <TabsTrigger value="steadfast" className="flex-1">Steadfast ({data.steadfast?.total || 0})</TabsTrigger>
                <TabsTrigger value="redx" className="flex-1">RedX ({data.redx?.total || 0})</TabsTrigger>
              </TabsList>

              <TabsContent value="pathao" className="pt-4">
                <SummaryCards data={data.pathao} />
              </TabsContent>

              <TabsContent value="steadfast" className="pt-4">
                <SummaryCards data={data.steadfast} />
              </TabsContent>

              <TabsContent value="redx" className="pt-4">
                <SummaryCards data={data.redx} />
              </TabsContent>
            </Tabs>
          </>
        )}
      </main>
    </div>
  );
};

export default Results;
