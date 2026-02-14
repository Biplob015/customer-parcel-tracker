import { useParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Shield, Package, CheckCircle, XCircle, TrendingUp, AlertTriangle, Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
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
  totalSummary: CourierResult;
}

const fetchResults = async (phone: string): Promise<SearchResponse> => {
  const { data, error } = await supabase.functions.invoke("courier-search", {
    body: { phone },
  });
  if (error) throw new Error(error.message || "সার্চ ব্যর্থ হয়েছে");
  return data;
};

const successRate = (d: CourierResult) =>
  d.total > 0 ? Math.round((d.delivered / d.total) * 100) : 0;

const CourierSection = ({
  data,
  name,
  color,
}: {
  data: CourierResult;
  name: string;
  color: "primary" | "success";
}) => {
  const rate = successRate(data);
  const colorClasses = color === "primary"
    ? "border-l-primary"
    : "border-l-green-500";

  return (
    <Card className={`border-l-4 ${colorClasses} shadow-md`}>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Truck className="h-5 w-5 text-muted-foreground" />
            <CardTitle className="text-lg">{name}</CardTitle>
          </div>
          <Badge variant={data.total > 0 ? "default" : "secondary"}>
            {data.total > 0 ? `${rate}% সাকসেস` : "ডাটা নেই"}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-3 gap-3">
          <div className="text-center p-3 rounded-lg bg-muted/50">
            <Package className="h-4 w-4 mx-auto mb-1 text-primary" />
            <p className="text-2xl font-bold">{data.total}</p>
            <p className="text-xs text-muted-foreground">মোট পার্সেল</p>
          </div>
          <div className="text-center p-3 rounded-lg bg-muted/50">
            <CheckCircle className="h-4 w-4 mx-auto mb-1 text-green-600" />
            <p className="text-2xl font-bold text-green-600">{data.delivered}</p>
            <p className="text-xs text-muted-foreground">ডেলিভারি</p>
          </div>
          <div className="text-center p-3 rounded-lg bg-muted/50">
            <XCircle className="h-4 w-4 mx-auto mb-1 text-destructive" />
            <p className="text-2xl font-bold text-destructive">{data.returned}</p>
            <p className="text-xs text-muted-foreground">রিটার্ন</p>
          </div>
        </div>
        {data.total > 0 && (
          <div className="space-y-1">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">সাকসেস রেট</span>
              <span className="font-semibold">{rate}%</span>
            </div>
            <Progress value={rate} className="h-2" />
          </div>
        )}
      </CardContent>
    </Card>
  );
};

const LoadingSkeleton = () => (
  <div className="space-y-4">
    <Skeleton className="h-48" />
    <Skeleton className="h-48" />
    <Skeleton className="h-32" />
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
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
  });

  const totalRate = data ? successRate(data.totalSummary) : 0;

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b bg-gradient-to-r from-primary/10 to-primary/5">
        <div className="container mx-auto px-4 py-4 flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => navigate("/")}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <Shield className="h-6 w-6 text-primary" />
          <h1 className="text-lg font-bold text-foreground">কুরিয়ার চেকার</h1>
          <Badge variant="outline" className="ml-auto font-mono">{phone}</Badge>
        </div>
      </header>

      <main className="container mx-auto px-4 py-6 max-w-2xl space-y-5">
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
            {/* Pathao */}
            <CourierSection data={data.pathao} name="Pathao" color="primary" />

            {/* Steadfast */}
            <CourierSection data={data.steadfast} name="Steadfast" color="success" />

            {/* Total Summary */}
            <Card className="border-2 border-primary/30 bg-gradient-to-br from-primary/5 to-primary/10 shadow-lg">
              <CardHeader className="pb-3">
                <div className="flex items-center gap-2">
                  <TrendingUp className="h-5 w-5 text-primary" />
                  <CardTitle className="text-lg">সর্বমোট সামারি</CardTitle>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-3 gap-3">
                  <div className="text-center p-3 rounded-lg bg-background/60">
                    <p className="text-3xl font-bold text-primary">{data.totalSummary.total}</p>
                    <p className="text-xs text-muted-foreground">মোট পার্সেল</p>
                  </div>
                  <div className="text-center p-3 rounded-lg bg-background/60">
                    <p className="text-3xl font-bold text-green-600">{data.totalSummary.delivered}</p>
                    <p className="text-xs text-muted-foreground">ডেলিভারি</p>
                  </div>
                  <div className="text-center p-3 rounded-lg bg-background/60">
                    <p className="text-3xl font-bold text-destructive">{data.totalSummary.returned}</p>
                    <p className="text-xs text-muted-foreground">রিটার্ন</p>
                  </div>
                </div>
                {data.totalSummary.total > 0 && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">সাকসেস রেট</span>
                      <span className="font-bold text-primary">{totalRate}%</span>
                    </div>
                    <Progress value={totalRate} className="h-3" />
                  </div>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </main>
    </div>
  );
};

export default Results;
