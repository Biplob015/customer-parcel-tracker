import { useParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Shield, Package, AlertTriangle, CheckCircle, XCircle, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";

interface ParcelItem {
  id: string;
  status: string;
  date: string;
  amount: number;
  invoice?: string;
}

interface CourierResult {
  parcels: ParcelItem[];
  total: number;
  delivered: number;
  returned: number;
  fraud_reports: string[];
}

interface SearchResponse {
  pathao: CourierResult;
  steadfast: CourierResult;
}

const fetchResults = async (phone: string): Promise<SearchResponse> => {
  const { data, error } = await supabase.functions.invoke("courier-search", {
    body: { phone },
  });
  if (error) throw new Error(error.message || "সার্চ ব্যর্থ হয়েছে");
  return data;
};

const statusBadge = (status: string) => {
  const lower = status.toLowerCase();
  if (lower.includes("deliver")) return <Badge className="bg-green-600 text-white">{status}</Badge>;
  if (lower.includes("return") || lower.includes("cancel")) return <Badge variant="destructive">{status}</Badge>;
  if (lower.includes("pending") || lower.includes("transit")) return <Badge variant="secondary">{status}</Badge>;
  return <Badge variant="outline">{status}</Badge>;
};

const ParcelTable = ({ parcels, total }: { parcels: ParcelItem[]; total: number }) => {
  if ((!parcels || parcels.length === 0) && total === 0) {
    return <p className="text-muted-foreground text-center py-8">কোনো পার্সেল পাওয়া যায়নি</p>;
  }
  if ((!parcels || parcels.length === 0) && total > 0) {
    return <p className="text-muted-foreground text-center py-8 italic">পার্সেল ডিটেইলস গোপন রাখা হয়েছে, তবে সামারি চেক করুন</p>;
  }
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>পার্সেল আইডি</TableHead>
          <TableHead>স্ট্যাটাস</TableHead>
          <TableHead>তারিখ</TableHead>
          <TableHead className="text-right">মূল্য (৳)</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {parcels.map((p) => (
          <TableRow key={p.id}>
            <TableCell className="font-mono text-sm">{p.id}</TableCell>
            <TableCell>{statusBadge(p.status)}</TableCell>
            <TableCell>{p.date}</TableCell>
            <TableCell className="text-right">৳{p.amount?.toLocaleString("bn-BD")}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
};

const SummaryCards = ({ data }: { data: CourierResult }) => (
  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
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
        <p className="text-xs text-muted-foreground">রিটার্ন</p>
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

const FraudSection = ({ pathao, steadfast }: { pathao: string[]; steadfast: string[] }) => {
  const allReports = [...(pathao || []), ...(steadfast || [])];
  if (allReports.length === 0) {
    return (
      <Card className="border-green-200 bg-green-50 dark:bg-green-950/20">
        <CardContent className="p-6 text-center">
          <CheckCircle className="h-10 w-10 mx-auto text-green-600 mb-3" />
          <p className="font-medium text-green-800 dark:text-green-300">কোনো ফ্রড রিপোর্ট নেই</p>
          <p className="text-sm text-green-600 dark:text-green-400">এই নম্বরে কোনো প্রতারণার রিপোর্ট পাওয়া যায়নি</p>
        </CardContent>
      </Card>
    );
  }
  return (
    <Card className="border-destructive/50 bg-red-50 dark:bg-red-950/20">
      <CardHeader>
        <CardTitle className="text-destructive flex items-center gap-2">
          <AlertTriangle className="h-5 w-5" />
          ফ্রড রিপোর্ট ({allReports.length})
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {allReports.map((r, i) => (
          <div key={i} className="p-3 bg-destructive/10 rounded-md text-sm text-destructive">
            {r}
          </div>
        ))}
      </CardContent>
    </Card>
  );
};

const LoadingSkeleton = () => (
  <div className="space-y-4">
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
      {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-24" />)}
    </div>
    <Skeleton className="h-64" />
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
            {/* Fraud Section */}
            <FraudSection pathao={data.pathao?.fraud_reports} steadfast={data.steadfast?.fraud_reports} />

            {/* Courier Tabs */}
            <Tabs defaultValue="pathao">
              <TabsList className="w-full">
                <TabsTrigger value="pathao" className="flex-1">Pathao ({data.pathao?.total || 0})</TabsTrigger>
                <TabsTrigger value="steadfast" className="flex-1">Steadfast ({data.steadfast?.total || 0})</TabsTrigger>
              </TabsList>

              <TabsContent value="pathao" className="space-y-4">
                {data.pathao && <SummaryCards data={data.pathao} />}
                <Card>
                  <CardContent className="p-0">
                    <ParcelTable parcels={data.pathao?.parcels || []} total={data.pathao?.total || 0} />
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="steadfast" className="space-y-4">
                {data.steadfast && <SummaryCards data={data.steadfast} />}
                <Card>
                  <CardContent className="p-0">
                    <ParcelTable parcels={data.steadfast?.parcels || []} total={data.steadfast?.total || 0} />
                  </CardContent>
                </Card>
              </TabsContent>
            </Tabs>
          </>
        )}
      </main>
    </div>
  );
};

export default Results;
