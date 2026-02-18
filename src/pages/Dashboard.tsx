import { useEffect, useMemo, useState, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { format, subDays, startOfDay, endOfDay, startOfMonth, endOfMonth, subMonths } from "date-fns";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell,
  PieChart, Pie, LineChart, Line, CartesianGrid, Legend,
} from "recharts";
import {
  ArrowLeft, Package, CheckCircle2, RotateCcw, TrendingUp, Users, AlertCircle, Truck, Download, CalendarIcon,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useUserRole } from "@/hooks/useUserRole";
import { ThemeToggle } from "@/components/ThemeToggle";
import logo from "@/assets/logo.png";
import { cn } from "@/lib/utils";

const RETURN_REASONS = [
  "কল ধরে না",
  "পছন্দ হয় নাই",
  "প্রোডাক্টে সমস্যা",
  "ঠিকানায় পাওয়া যায়নি",
  "মূল্য বেশি মনে হয়েছে",
];

const COLORS = [
  "hsl(var(--destructive))",
  "hsl(var(--primary))",
  "hsl(var(--accent))",
  "hsl(var(--warning, 38 92% 50%))",
  "hsl(var(--success))",
];

const Dashboard = () => {
  const { user, loading: authLoading } = useAuth();
  const { isAdmin } = useUserRole(user?.id);
  const navigate = useNavigate();
  const { toast } = useToast();

  // Month selector for report: last 12 months
  const monthOptions = useMemo(() => {
    const options = [];
    for (let i = 0; i < 12; i++) {
      const date = subMonths(new Date(), i);
      options.push({ value: format(date, "yyyy-MM"), label: format(date, "MMMM yyyy") });
    }
    return options;
  }, []);
  const [selectedMonth, setSelectedMonth] = useState(monthOptions[0].value);

  useEffect(() => {
    if (!authLoading && (!user || !isAdmin)) {
      navigate("/notes");
    }
  }, [authLoading, user, isAdmin, navigate]);

  // All notes
  const { data: allNotes = [] } = useQuery({
    queryKey: ["dashboard-all-notes"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("courier_notes")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!user && isAdmin,
  });

  // Last 7 days trend
  const trendData = useMemo(() => {
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const date = subDays(new Date(), i);
      const dayStart = startOfDay(date);
      const dayEnd = endOfDay(date);
      const dayNotes = allNotes.filter((n) => {
        const created = new Date(n.created_at);
        return created >= dayStart && created <= dayEnd;
      });
      const delivered = allNotes.filter((n) => {
        if (n.status !== "delivered" || !n.resolved_at) return false;
        const resolved = new Date(n.resolved_at);
        return resolved >= dayStart && resolved <= dayEnd;
      });
      const returned = allNotes.filter((n) => {
        if (n.status !== "returned" || !n.resolved_at) return false;
        const resolved = new Date(n.resolved_at);
        return resolved >= dayStart && resolved <= dayEnd;
      });
      days.push({
        date: format(date, "dd MMM"),
        এন্ট্রি: dayNotes.length,
        ডেলিভারি: delivered.length,
        রিটার্ন: returned.length,
      });
    }
    return days;
  }, [allNotes]);

  const stats = useMemo(() => {
    const total = allNotes.length;
    const pending = allNotes.filter((n) => n.status === "pending").length;
    const delivered = allNotes.filter((n) => n.status === "delivered").length;
    const returned = allNotes.filter((n) => n.status === "returned").length;
    const deliveryRate = total > 0 ? ((delivered / total) * 100).toFixed(1) : "0";
    const returnRate = total > 0 ? ((returned / total) * 100).toFixed(1) : "0";

    // Return reasons breakdown
    const reasonBreakdown = RETURN_REASONS.map((reason) => ({
      name: reason,
      value: allNotes.filter((n) => n.return_reason === reason).length,
    })).filter((d) => d.value > 0);

    // Provider breakdown
    const steadfast = allNotes.filter((n) => n.courier_provider === "steadfast").length;
    const pathao = allNotes.filter((n) => n.courier_provider === "pathao").length;

    // High attempt notes (3+)
    const highAttempt = allNotes.filter((n) => n.attempt_count >= 3 && n.status === "pending").length;

    return { total, pending, delivered, returned, deliveryRate, returnRate, reasonBreakdown, steadfast, pathao, highAttempt };
  }, [allNotes]);

  const downloadReport = useCallback(() => {
    const [year, month] = selectedMonth.split("-").map(Number);
    const monthStart = startOfMonth(new Date(year, month - 1));
    const monthEnd = endOfMonth(new Date(year, month - 1));
    const monthNotes = allNotes.filter((n) => {
      const created = new Date(n.created_at);
      return created >= monthStart && created <= monthEnd;
    });
    if (monthNotes.length === 0) {
      toast({ title: "এই মাসে কোনো ডাটা নেই", variant: "destructive" });
      return;
    }
    const headers = ["তারিখ", "ফোন নম্বর", "সমস্যা", "স্ট্যাটাস", "কুরিয়ার", "অ্যাটেম্পট", "রিটার্ন কারণ", "রিটার্ন নোট"];
    const rows = monthNotes.map((n) => [
      format(new Date(n.created_at), "dd/MM/yyyy hh:mm a"),
      n.customer_phone,
      `"${(n.issue || "").replace(/"/g, '""')}"`,
      n.status === "pending" ? "পেন্ডিং" : n.status === "delivered" ? "ডেলিভারি" : "রিটার্ন",
      n.courier_provider === "steadfast" ? "স্টেডফাস্ট" : "পাঠাও",
      n.attempt_count,
      n.return_reason || "",
      `"${(n.return_note || "").replace(/"/g, '""')}"`,
    ]);
    const delivered = monthNotes.filter((n) => n.status === "delivered").length;
    const returned = monthNotes.filter((n) => n.status === "returned").length;
    const pending = monthNotes.filter((n) => n.status === "pending").length;
    const summary = [
      "", "সারসংক্ষেপ",
      `মোট এন্ট্রি,${monthNotes.length}`,
      `ডেলিভারি,${delivered} (${monthNotes.length > 0 ? ((delivered / monthNotes.length) * 100).toFixed(1) : 0}%)`,
      `রিটার্ন,${returned} (${monthNotes.length > 0 ? ((returned / monthNotes.length) * 100).toFixed(1) : 0}%)`,
      `পেন্ডিং,${pending}`,
    ];
    const BOM = "\uFEFF";
    const csv = BOM + [headers.join(","), ...rows.map((r) => r.join(",")), ...summary].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `report-${selectedMonth}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast({ title: "রিপোর্ট ডাউনলোড হয়েছে ✅" });
  }, [allNotes, selectedMonth, toast]);

  const pieData = [
    { name: "ডেলিভারি", value: stats.delivered, color: "hsl(var(--success))" },
    { name: "রিটার্ন", value: stats.returned, color: "hsl(var(--destructive))" },
    { name: "পেন্ডিং", value: stats.pending, color: "hsl(var(--warning, 38 92% 50%))" },
  ].filter((d) => d.value > 0);

  if (authLoading) {
    return (
      <div className="min-h-screen mesh-bg flex items-center justify-center">
        <p className="text-muted-foreground">লোড হচ্ছে...</p>
      </div>
    );
  }

  if (!user || !isAdmin) return null;

  return (
    <div className="min-h-screen mesh-bg">
      <div className="fixed inset-0 overflow-hidden pointer-events-none z-0">
        <div className="absolute top-[-10%] right-[-10%] w-[400px] h-[400px] rounded-full bg-primary/[0.05] animate-blob" />
        <div className="absolute bottom-[-10%] left-[-5%] w-[350px] h-[350px] rounded-full bg-accent/[0.05] animate-blob" style={{ animationDelay: "4s" }} />
      </div>

      <header className="sticky top-0 z-50 glass-strong border-b border-white/20">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link to="/notes" className="flex items-center gap-2 group">
              <ArrowLeft className="h-5 w-5 text-muted-foreground group-hover:text-primary transition-colors" />
              <div className="relative">
                <img src={logo} alt="Quick-Shop" className="h-8 w-8 relative z-10" />
                <div className="absolute inset-0 bg-primary/20 rounded-full blur-lg" />
              </div>
            </Link>
            <h1 className="text-xl font-bold gradient-text">অ্যাডমিন ড্যাশবোর্ড</h1>
          </div>
          <ThemeToggle />
        </div>
      </header>

      <main className="container mx-auto px-4 py-6 max-w-4xl space-y-6 relative z-10">
        {/* Stat Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 animate-slide-up">
          <StatCard icon={Package} label="মোট এন্ট্রি" value={stats.total} color="text-primary" />
          <StatCard icon={CheckCircle2} label="ডেলিভারি" value={stats.delivered} subtitle={`${stats.deliveryRate}%`} color="text-success" />
          <StatCard icon={RotateCcw} label="রিটার্ন" value={stats.returned} subtitle={`${stats.returnRate}%`} color="text-destructive" />
          <StatCard icon={AlertCircle} label="পেন্ডিং" value={stats.pending} color="text-warning" />
        </div>

        {/* Extra info cards */}
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3 animate-slide-up" style={{ animationDelay: "0.05s" }}>
          <Card className="glass border-white/30">
            <CardContent className="p-4 flex items-center gap-3">
              <div className="p-2 rounded-xl bg-primary/10"><Truck className="h-5 w-5 text-primary" /></div>
              <div>
                <p className="text-xs text-muted-foreground">স্টেডফাস্ট</p>
                <p className="text-lg font-bold text-foreground">{stats.steadfast}</p>
              </div>
            </CardContent>
          </Card>
          <Card className="glass border-white/30">
            <CardContent className="p-4 flex items-center gap-3">
              <div className="p-2 rounded-xl bg-accent/10"><Truck className="h-5 w-5 text-accent" /></div>
              <div>
                <p className="text-xs text-muted-foreground">পাঠাও</p>
                <p className="text-lg font-bold text-foreground">{stats.pathao}</p>
              </div>
            </CardContent>
          </Card>
          <Card className="glass border-white/30">
            <CardContent className="p-4 flex items-center gap-3">
              <div className="p-2 rounded-xl bg-destructive/10"><AlertCircle className="h-5 w-5 text-destructive" /></div>
              <div>
                <p className="text-xs text-muted-foreground">৩+ অ্যাটেম্পট (পেন্ডিং)</p>
                <p className="text-lg font-bold text-destructive">{stats.highAttempt}</p>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* 7-day trend */}
        <Card className="glass border-white/30 animate-slide-up" style={{ animationDelay: "0.1s" }}>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-primary" /> গত ৭ দিনের ট্রেন্ড
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={trendData}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip contentStyle={{ borderRadius: 12, border: "none", boxShadow: "0 4px 20px rgba(0,0,0,0.15)" }} />
                <Legend />
                <Line type="monotone" dataKey="এন্ট্রি" stroke="hsl(var(--primary))" strokeWidth={2} dot={{ r: 4 }} />
                <Line type="monotone" dataKey="ডেলিভারি" stroke="hsl(var(--success))" strokeWidth={2} dot={{ r: 4 }} />
                <Line type="monotone" dataKey="রিটার্ন" stroke="hsl(var(--destructive))" strokeWidth={2} dot={{ r: 4 }} />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Pie + Return Reasons side by side */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-slide-up" style={{ animationDelay: "0.15s" }}>
          {/* Status Pie */}
          <Card className="glass border-white/30">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold">স্ট্যাটাস অনুপাত</CardTitle>
            </CardHeader>
            <CardContent>
              {pieData.length > 0 ? (
                <ResponsiveContainer width="100%" height={200}>
                  <PieChart>
                    <Pie
                      data={pieData}
                      cx="50%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={80}
                      paddingAngle={4}
                      dataKey="value"
                      label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                    >
                      {pieData.map((entry, index) => (
                        <Cell key={index} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <p className="text-center text-muted-foreground py-8 text-sm">কোনো ডাটা নেই</p>
              )}
            </CardContent>
          </Card>

          {/* Return Reasons Bar */}
          <Card className="glass border-white/30">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold">রিটার্ন কারণ বিশ্লেষণ</CardTitle>
            </CardHeader>
            <CardContent>
              {stats.reasonBreakdown.length > 0 ? (
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={stats.reasonBreakdown} layout="vertical" margin={{ left: 0, right: 16 }}>
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                    <YAxis type="category" dataKey="name" width={120} tick={{ fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{ borderRadius: 12, border: "none", boxShadow: "0 4px 20px rgba(0,0,0,0.15)" }}
                      formatter={(value: number) => [`${value}টি`, "রিটার্ন"]}
                    />
                    <Bar dataKey="value" radius={[0, 8, 8, 0]}>
                      {stats.reasonBreakdown.map((_, index) => (
                        <Cell key={index} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <p className="text-center text-muted-foreground py-8 text-sm">কোনো রিটার্ন ডাটা নেই</p>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Monthly Report Download */}
        <Card className="glass border-white/30 animate-slide-up" style={{ animationDelay: "0.2s" }}>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <Download className="h-4 w-4 text-primary" /> মাসিক রিপোর্ট ডাউনলোড
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex gap-3 items-center">
              <Select value={selectedMonth} onValueChange={setSelectedMonth}>
                <SelectTrigger className="w-[200px] glass border-white/30">
                  <CalendarIcon className="h-4 w-4 mr-2 text-muted-foreground" />
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="glass-strong">
                  {monthOptions.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button onClick={downloadReport} className="gap-2 gradient-btn rounded-xl">
                <Download className="h-4 w-4" /> CSV ডাউনলোড
              </Button>
            </div>
            <p className="text-xs text-muted-foreground mt-2">সিলেক্ট করা মাসের সব নোটের রিপোর্ট CSV ফাইলে ডাউনলোড হবে</p>
          </CardContent>
        </Card>
      </main>
    </div>
  );
};

const StatCard = ({ icon: Icon, label, value, subtitle, color }: {
  icon: any; label: string; value: number; subtitle?: string; color: string;
}) => (
  <Card className="glass border-white/30 card-hover">
    <CardContent className="p-4">
      <div className="flex items-center justify-between mb-2">
        <Icon className={cn("h-5 w-5", color)} />
        {subtitle && <span className={cn("text-xs font-bold", color)}>{subtitle}</span>}
      </div>
      <p className="text-2xl font-bold text-foreground">{value}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </CardContent>
  </Card>
);

export default Dashboard;
